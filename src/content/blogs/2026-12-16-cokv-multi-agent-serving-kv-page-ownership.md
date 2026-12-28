---
title: "CoKV: Pooling PCIe Links and Eliminating Affinity Lock-In via KV Page Ownership"
date: "2026-12-16"
description: "Data-parallel attention ranks manage private KV caches, capping prefix reloads to a single PCIe link and forcing schedulers to trade cache affinity for compute balance. CoKV (arXiv:2612.23532) decouples a consistent global radix directory from hash-assigned KV page ownership and pipelines layer-wise NVLink transfers, delivering 37% higher prefill throughput and 5x lower P95 TTFT on 8x NVIDIA B200 GPUs."
seoTitle: "CoKV: KV Page Ownership for Multi-Agent LLM Serving"
seoDescription: "How CoKV separates a global prefix directory from KV page ownership to pool PCIe links, with 37% higher prefill throughput and 5x lower P95 TTFT on 8x B200."
tags: ["CoKV", "KV Cache", "Multi-Agent Serving", "SGLang", "NVLink", "PCIe", "Inference Systems", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/cokv-multi-agent-serving-kv-page-ownership/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["xpool-zero-redundancy-multi-tier-kv-pool-sparse-attention", "ulacache-unified-logical-addressing-sparse-llm-serving"]
faq:
  - question: "What is CoKV and what specific engineering bottleneck does it resolve?"
    answer: "CoKV (arXiv:2612.23532, University of Washington, December 15, 2026) resolves the data-parallel KV cache isolation bottleneck in multi-agent LLM serving. When serving instances run data-parallel (DP) attention with expert parallelism (EP), existing engines like SGLang HiCache and LMCache keep GPU KV caches rank-private. A cache miss forces one rank to restore long prefixes over a single PCIe link while peer ranks sit idle, stalling all lockstep ranks and forcing schedulers into cache-affinity lock-in. CoKV replicates a consistent global radix directory across ranks, assigns each KV page a single deterministic owner, pools all eight PCIe links for host-to-device loading, and streams pages to the executor layer by layer over NVLink. On 8x NVIDIA B200 GPUs serving GLM-5.3 (753B) on AgentX and TraceLab coding traces, CoKV reaches 15.3 req/s peak prefill throughput (up to 37% higher) and cuts 95th-percentile TTFT by up to 5x."
  - question: "How does CoKV differ from SGLang HiCache and LMCache Multi-Process (MP) Mode?"
    answer: "SGLang HiCache gives every DP rank private GPU and host caches with write-back eviction, so concurrent subagents on different ranks duplicate shared prefixes and fetch each shared host page 2.5x on average over single PCIe links. Emulated LMCache MP Mode shares a host pool but writes through every page and duplicates GPU caches when requests load-balance across ranks, driving host restore traffic from 34.9% (sticky) up to 89.8% (load-balanced) and leaving 4M tokens duplicated in both GPU and CPU memory on AgentX. CoKV assigns one owner per page across GPU, host, and storage tiers: every shared prefix exists once, loads once over all 8 PCIe links in parallel (6.38x restore speedup on B200), and redistributes over 900 GB/s NVLink, cutting H2D traffic by 92.2% vs HiCache Sticky."
  - question: "What are the exact GPU memory overheads and hardware transfer trade-offs?"
    answer: "Instead of materializing an entire remote prefix across all L layers on the executor GPU, CoKV allocates two alternating single-layer KV staging buffers in PyTorch symmetric memory, requiring only 2/L of full-context KV memory. On 8x B200 (900 GB/s NVLink per GPU, 64 GB/s PCIe 5.0 x16 per GPU) and 8x H200 (450 GB/s NVLink), NVLink pushes consume SM cycles alongside prefill compute: pushing a 128K-token prefix runs at 150 GB/s in 57 ms, slowing a 2K prefill pass by 12.4% and a 4K prefill pass by 6.0%. At 384K prefix tokens, that interference reaches 39.9% and 18.5%."
  - question: "How does CoKV integrate into SGLang's scheduler and CUDA execution loop?"
    answer: "CoKV replaces SGLang's UnifiedRadixCache with GlobalRadixCache (3,700 lines of Python and 340 lines of CUDA C++), synchronizing radix-node additions and removals at batch boundaries via PyTorch gloo all-gather (37.61 ms mean CPU time overlapped with the prior batch). Custom CUDA IPC kernels assign one warp per page to push prefix pages (P_k) and pull newly computed KV pages (W_k) between symmetric memory buffers, using 32-bit device signals and a 4x CUDA command buffer so 382 ms of CPU batch prep overlaps cleanly with 481 ms median GPU execution."
---

:::eli5
*Written by Abrar Akhunji*

Picture eight senior engineers sitting around a single high-speed conference table, working on one giant codebase together.

Every time one engineer finishes inspecting a file, they lock their notes inside a private filing cabinet under their own desk. Whenever a teammate at the next chair needs to pick up that same coding task, they cannot reach across the table. They have to walk down to the basement archive, pull a 140,000-page binder through one narrow mail slot, and copy every single page onto their own desk before writing a single line of code.

Worse still, the team works in **lockstep**. Nobody at the table can start the next round of work until the slowest engineer finishes hauling binders up from the basement.

That is how modern LLM serving engines behave when running coding agents like Claude Code.

Production Mixture-of-Experts (MoE) servers split attention across multiple GPUs using **Data Parallelism (DP)** while sharing expert weights across all GPUs in lockstep. Each GPU manages its own private Key-Value (KV) cache. When an agent spawns four subagents in parallel, or when a busy GPU hands the next turn of a conversation to a less-loaded GPU, the system slams straight into two walls:
1. **Single-link starvation**: One GPU saturates its single PCIe wire to CPU memory (around 50 GB/s real throughput) while the other seven GPUs leave their PCIe links sitting completely idle.
2. **Duplicate hoarding**: Different GPUs store identical copies of the same 30,800-token tool definitions and repository context, shrinking effective cluster memory and forcing expensive cache misses.

```
RANK-PRIVATE KV CACHE (SGLang HiCache / LMCache MP)
  Subagent Turn --> Routed to GPU 3 --> Cache Miss on GPU 3!
  GPU 3 pulls 142K prefix ALONE over 1 PCIe link (~50 GB/s)
  GPUs 0,1,2,4,5,6,7 sit idle waiting in MoE lockstep!

COOPERATIVE KV OWNERSHIP (CoKV)
  Global Directory (all 8 GPUs): "Prefix lives on Owners 0..7"
  All 8 PCIe links pull their 1/8th share in parallel (~329 GB/s)
        |
        +---> Stream 1 layer at a time over NVLink (900 GB/s) ---> GPU 3 Compute Buffer
              (Only 2 layers buffered on GPU 3; zero duplicate copies anywhere)
```

**CoKV** (released December 15, 2026 by researchers at the University of Washington) tears down those private filing cabinets. Every GPU keeps an identical shared catalog of what prefixes exist across the machine, while each individual page of memory gets assigned to **exactly one owner GPU** via a deterministic hash.

When GPU 3 needs a 142,000-token history to prefill a tiny 1,600-token tool output, all eight GPUs pull their own 1/8th slice from host RAM over eight PCIe lanes at the same time. They then pass each slice across the ultra-fast NVLink fabric directly into GPU 3's temporary compute buffer, **one neural network layer at a time**.

Because every GPU can pull any prefix at full pooled speed without storing duplicate copies, the request scheduler stops worrying about where a conversation ran five seconds ago. It simply sends every incoming turn to whichever GPU has the lightest compute queue. On eight NVIDIA B200 GPUs serving GLM-5.3 on real coding-agent traces, that single architectural shift raises peak prefill throughput by **up to 37%** and slashes 95th-percentile Time-to-First-Token (TTFT) by **5x**.
:::

:::interactive concept
{
  "title": "Four-Stage CoKV Execution Lifecycle Across 8 Data-Parallel Ranks",
  "steps": [
    {
      "label": "Stage 01: Global Lookup",
      "title": "Load-Directed Dispatch & GlobalRadixCache Match",
      "content": "The controller estimates prefix reuse from dispatch history and routes the incoming turn solely by compute load argmin_w (L_w + T_r). At admission, the assigned worker walks its local replica of GlobalRadixCache to resolve the exact cached prefix and maps each logical page ID to a unique owner rank via deterministic hashing.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Pooled Offload",
      "title": "Parallel 8-Link PCIe Restore & 1-Layer-Ahead Swap",
      "content": "If prefix pages sit in host DRAM, all 8 owner ranks promote their hashed slices simultaneously across all 8 PCIe 5.0 x16 links, raising B200 restore bandwidth from 51.5 GB/s to 328.8 GB/s (6.38x). When GPU pools are full, owners demote layer k+1 of a cold page while promoting layer k of the incoming page so both PCIe directions run concurrently.",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: Layer Pipeline",
      "title": "Double-Buffered Symmetric Memory & NVLink Relay",
      "content": "The executor allocates two single-layer staging buffers (2/L of full KV size) in PyTorch symmetric memory. While attention computes layer k in Buffer A, page owners push layer k+1 prefix pages (P_{k+1}) into Buffer B via one-warp-per-page CUDA IPC over NVLink and pull newly computed layer k-1 KV (W_{k-1}) back to their persistent page stores.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Rebalance & Sync",
      "title": "Tail-Queue Redispatch & Gloo Directory Commit",
      "content": "If concurrent subagents invalidate an optimistic prefix estimate beyond step budget B, the overloaded rank releases tail-queue requests for immediate controller redispatch without copying KV state. At batch boundaries, ranks exchange small radix-node additions and removals via gloo all-gather overlapped with GPU execution.",
      "icon": "Zap"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## 1. Why Multi-Agent Coding Breaks Rank-Private Data-Parallel Attention

Production deployments of large Mixture-of-Experts (MoE) models separate attention parallelism from expert parallelism. Because MoE feed-forward weights dominate memory footprint, clusters shard routed experts across GPUs with **Expert Parallelism (EP)** while running attention layers in **Data Parallelism (DP)** across the same ranks. Every DP rank processes an independent request batch during attention, then participates in an all-to-all dispatch/combine barrier (`DeepEP`) through every MoE layer.

That barrier forces **lockstep execution**. If Rank 4 stalls while loading KV cache pages from host DRAM, Ranks 0 through 3 and 5 through 7 sit idle at the MoE boundary.

In **CoKV** (`arXiv:2612.23532v1`, December 15, 2026, Zezhou Wang, Chenxingyu Zhao, Xiangyu Gao, and Arvind Krishnamurthy at the University of Washington), the authors quantify exactly how severe this stall becomes using real coding-agent traces from **TraceLab** (`arXiv:2606.30560`) and SemiAnalysis **AgentX**:

1. **Long prefixes, short appends**: Coding sessions append tool outputs monotonically. Median input context reaches **142K tokens** in AgentX (median append: **1.6K tokens**) and **124K tokens** in TraceLab (median append: **875 tokens**).
2. **Heavy-tailed prefill compute**: Although median appends look small, **15.30%** of AgentX requests and **16.65%** of TraceLab requests append over **4K tokens**. Because attention compute scales with both prefix length $p$ and appended length $n - p$, per-request prefill cost varies by **3x** between P50 and P90.
3. **Structural subagent fan-out**: In AgentX, subagent calls make up **42.5%** of all traffic. Sibling subagents share tool schemas, project rules, and preloaded skills: the median shared prefix at subagent launch is **30.8K tokens**, covering **92.5%** of the launch prompt, followed by **1.5K** median appended tokens per turn.
4. **Bursty cache-miss cliffs**: Replaying 160 TraceLab sessions under SGLang HiCache shows **79%** of turns arrive within 10 seconds of the prior turn with an **87% GPU hit rate**. The remaining 21% drop to a **33% hit rate**, triggering massive host-to-device (H2D) transfers. Across the trace, the busiest DP rank pulls **5.4x** the mean PCIe traffic per second.

On an 8x NVIDIA B200 node serving **GLM-5.3 (753B)** with eight-way DP attention and eight-way EP, loading a missed prefix over a single PCIe 5.0 link (measured at ~50 GB/s effective) takes longer than prefill computation in **33.7%** of TraceLab requests and **21.1%** of AgentX requests.

Prior rank-private KV systems cannot escape this trap. **SGLang HiCache** assigns private GPU and host caches per rank with write-back eviction; routing a subagent turn to a different rank causes a miss or duplicate storage, forcing sticky routing. **LMCache Multi-Process (MP) Mode** shares a host cache across ranks, yet keeps GPU caches private and writes through every page. When load balancing spreads successive turns across ranks on B200, LMCache's fraction of input tokens restored from host DRAM jumps from **34.9%** (sticky) to **89.8%** (load-balanced), leaving **4M tokens** duplicated across GPU and CPU tiers plus **4M tokens** replicated across peer GPUs, capping throughput gains at **6.3%**.

## 2. Decoupled Directory and Single-Owner Page Placement

CoKV replaces rank-private prefix caches with two decoupled abstractions implemented in SGLang (`3,700` lines of Python and `340` lines of CUDA C++):

### GlobalRadixCache (Consistent Lookup Replica)

Every DP rank maintains an identical in-memory radix tree (`GlobalRadixCache`, implementing SGLang's `BasePrefixCache` interface). Every node tracks a sequence of logical prefix pages and instance-wide LRU recency metadata. Because all ranks hold the same tree, **any rank resolves the exact same longest cached prefix match** for an incoming request.

### OwnerCache (Single-Copy Multi-Tier Store)

Physical page backing is sharded by deterministic hashing. Given a logical page identifier $\text{pid}$ across $W$ DP ranks, its unique owner is:

$$\text{owner}(\text{pid}) = \mathcal{H}(\text{pid}) \bmod W$$

Only $\text{owner}(\text{pid})$ allocates physical slots in its `OwnerCache` (backed by SGLang HiCache's GPU `KVpool` and host DRAM tiers) and manages LRU promotion or demotion for that page. Non-owning ranks store zero persistent bytes for that page.

This split creates a subtle invariant during cache eviction. Instance-wide recency is uniform, yet physical pressure is local to each owner. If Rank $w$ evicts a page belonging to an internal non-leaf radix node, prefix contiguity breaks for downstream branches. CoKV enforces structural consistency by **cascade-evicting the subtree** rooted at that broken node. In practice, random hashing plus shared global recency keeps owner capacities balanced so cascade evictions remain rare.

At each scheduler batch boundary, ranks broadcast `ADD` and `REMOVE` radix-node deltas (typically $O(10\text{K})$ nodes averaging 30 pages per node) via PyTorch `gloo` all-gather and apply them in deterministic rank order.

## 3. Layer-Wise Double-Buffered Transfer Pipelining & Roofline Analysis

Storing each page on a single owner shifts a critical burden onto the executor rank: during prefill, the executor holds only $\sim 1/W$ of the matched prefix locally and must gather the missing $(W-1)/W$ slices from peer owners. Materializing the entire $L$-layer prefix in executor HBM would reintroduce the exact memory duplication CoKV eliminates.

CoKV solves this using an FSDP-style layer-wise staging buffer allocated in **PyTorch symmetric memory** on each rank.

### Memory Footprint and Synchronization Invariants

For a model with $L$ attention layers of equal KV dimension, each executor reserves exactly **two single-layer KV staging slots** (`Buf A` and `Buf B`), each partitioned into a prefix region and a newly computed KV output region:

$$M_{\text{buf}} = \frac{2}{L} \cdot M_{\text{KV}}(p_{\max} + \delta_{\max})$$

Execution advances through alternating buffers via three hardware-visible 32-bit CUDA IPC event signals per layer $k$:
- $P_k$: All $W$ owners have finished pushing their hashed slice of layer $k$'s prefix into the executor's staging slot.
- $C_k$: The executor's `FlashMLA` prefill kernel has produced the new KV tensors for appended tokens $\delta A$ at layer $k$.
- $W_k$: All $W$ owners have finished pulling their assigned slice of $\delta A$ back into their persistent `OwnerCache`.

To guarantee zero write-after-read or overwrite races while keeping both NVLink and compute pipelines full, layer $k$ attention obeys one barrier invariant:

$$\text{Ready}(\text{Attn}_k) \iff P_k \land W_{k-2}$$

While the executor computes layer $k$ inside `Buf A`, peer owners simultaneously:
1. Push layer $k+1$'s cached prefix into the prefix region of `Buf B` (`P_{k+1}`).
2. Pull layer $k-1$'s newly computed KV pages from the output region of `Buf B` (`W_{k-1}`).

```
Buffer A (Even Layers k, k+2)              Buffer B (Odd Layers k-1, k+1)
---------------------------------------------------------------------------
[Wait P_k & W_{k-2}]                       [Owners Pull delta KV W_{k-1}]
[Compute Attn_k on prefix + delta A]       [Owners Push prefix P_{k+1}]
   |--> Signal C_k                            |--> Wait P_{k+1} & W_{k-1}
[Owners Pull delta KV W_k]                 [Compute Attn_{k+1}]
[Owners Push prefix P_{k+2}]                  |--> Signal C_{k+1}
```

Each owner launches **one CUDA warp per page** over CUDA IPC (`340` lines of custom CUDA C++) to execute the NVLink gathers and scatters. Across batch boundaries, a stream wait protects physical `OwnerCache` slots until both compute and writeback complete so SGLang's overlap scheduler can prepare the next batch without stalling the GPU command queue.

### Roofline Mechanics: PCIe Pooling and 1-Layer-Ahead Swaps

Why does relaying over NVLink beat reading directly from host DRAM? Look at the interconnect asymmetry on modern HGX nodes:
- **NVIDIA B200**: `900 GB/s` unidirectional NVLink per GPU vs `64 GB/s` theoretical PCIe 5.0 x16 per GPU (**14.1x** scale-up to host ratio).
- **NVIDIA H200**: `450 GB/s` unidirectional NVLink per GPU vs `64 GB/s` theoretical PCIe 5.0 x16 (**7.0x** ratio).

For an $8$-GPU DP instance restoring a prefix of $B_{\text{pref}}$ bytes from host DRAM, single-rank restore time is bounded by one link:

$$T_{\text{single}} = \frac{B_{\text{pref}}}{B_{\text{PCIe}}}$$

Under CoKV, host restoration splits across all $W = 8$ PCIe links in parallel, followed by a $(W-1)/W$ NVLink fan-in overlapped per layer:

$$T_{\text{CoKV}} \approx \max_{w \in [0, W)} \left(\frac{B_{\text{pref}} / W + \epsilon_w}{B_{\text{PCIe}}}\right) + \text{tail}\left(\frac{(W-1) B_{\text{pref}}}{W \cdot B_{\text{NVLink}}}\right)$$

Because $B_{\text{NVLink}} \gg B_{\text{PCIe}}$, the first term shrinks by nearly $W\times$ while the second term hides behind layer computation and far exceeds PCIe throughput.

When an owner's GPU KV pool is full, CoKV must swap cold pages out to DRAM (D2H) to make room for incoming prefix pages (H2D). In isolated microbenchmarks on B200, SGLang HiCache hits **51.5 GB/s** restore and **52.3 GB/s** writeback, yet during concurrent swap, **D2H consumes 45.7 GB/s while H2D collapses to 22.0 GB/s** (**62.6 GB/s** aggregate) due to asymmetric SM contention between copy kernels.

CoKV pipelines swaps **one layer ahead** inside each owner's pool: while copying layer $k$ of the incoming page from host to GPU, the owner simultaneously demotes layer $k+1$ of the evicted cold page from GPU to host, freeing each layer slot deterministically before reuse and sustaining full-duplex PCIe transfers across all eight links.

:::interactive chart
{
  "title": "Single-Request KV Transfer Bandwidth: SGLang HiCache vs CoKV (GB/s)",
  "description": "Measured restore, writeback, and swap bandwidth (GB/s) for a single GLM-5.3 request across 8x H200 and 8x B200 nodes. Swap bandwidth equals total transferred bytes divided by full overlapped duration. Data from Table 1 of arXiv:2612.23532v1.",
  "type": "bar",
  "xKey": "primitive",
  "series": [
    { "name": "HiCache (H200)", "dataKey": "hicache_h200" },
    { "name": "CoKV (H200)", "dataKey": "cokv_h200" },
    { "name": "HiCache (B200)", "dataKey": "hicache_b200" },
    { "name": "CoKV (B200)", "dataKey": "cokv_b200" }
  ],
  "data": [
    { "primitive": "Restore (H2D)", "hicache_h200": 42.5, "cokv_h200": 231.1, "hicache_b200": 51.5, "cokv_b200": 328.8 },
    { "primitive": "Writeback (D2H)", "hicache_h200": 50.3, "cokv_h200": 337.8, "hicache_b200": 52.3, "cokv_b200": 258.9 },
    { "primitive": "Swap (Bidirectional)", "hicache_h200": 55.4, "cokv_h200": 326.0, "hicache_b200": 62.6, "cokv_b200": 294.8 }
  ]
}
:::

## 4. Load-Directed Scheduling and Tail-Queue Rebalancing

Once prefix transfer cost becomes uniform across all DP ranks, request placement becomes stateless. Let $L_w$ denote the estimated remaining attention time queued and in-flight on rank $w$, and let $T_r(p, n - p)$ denote the offline-calibrated attention runtime of request $r$ given matched prefix length $p$ and appended length $n - p$. The `DataParallelController` selects:

$$w^* = \arg\min_{w \in [0, W)} \bigl(L_w + T_r(p, n - p)\bigr)$$

and immediately updates $L_{w^*} \leftarrow L_{w^*} + T_r(p, n - p)$ before placing the next queued request.

At admission time, a rank verifies the actual matched prefix $p_{\text{actual}}$ in its `GlobalRadixCache` and uses binary search to admit the largest token chunk fitting within the per-rank step attention budget $B$.

One edge case breaks naive stateless dispatch: **concurrent subagent collisions**. When two subagents launch with the same 30.8K-token prefix within milliseconds of each other, the controller's lightweight dispatch tree can predict that request 2 will reuse request 1's prefix even though request 1 has not finished computing it. Request 2 then discovers a much shorter $p_{\text{actual}}$ at admission, inflating its true prefill compute.

CoKV handles this with **worker-triggered tail rebalancing**:
- Each rank periodically reports its remaining attention work and latest acknowledged dispatch sequence number.
- If a request's admission estimate exceeds its dispatch estimate by more than $B$, the worker holds the admitted request, keeps at least $B$ of work locally, and releases eligible requests from the **tail of its local queue**.
- The controller refreshes $L_w$ and redispatches the released requests in original order without touching any cached KV state (all pages stay pinned to their hash owners).

## 5. Implementation Telemetry, Coordination Cost, and Empirical Benchmarks

The authors evaluate CoKV on two 8-GPU servers running **GLM-5.3 (753B)** with BF16 base weights, blockwise FP8 dense/shared experts, MXFP4 routed experts, FP8 E4M3 KV cache, and `FlashMLA` sparse prefill:
- **B200 Node**: 8x B200 GPUs (1M GPU / 1.95M host KV tokens per rank), dual 56-core Intel Xeon Platinum 8570, 2 TiB DDR5, `DeepGEMM MegaMoE (W4A4)`.
- **H200 Node**: 8x H200 GPUs (0.58M GPU / 1.56M host KV tokens per rank), dual 64-core AMD EPYC 9534, 1.5 TiB DDR5, `FlashInfer Humming (W4A8)` + `DeepEP`.

### End-to-End Prefill Throughput and Tail Latency

Across both TraceLab and AgentX replays, CoKV removes the affinity-vs-balance dilemma:

| Configuration (8x B200, TraceLab 192 Sessions) | Throughput (req/s) | P95 TTFT Improvement | Host Restore Ratio / Behavior |
| :--- | :--- | :--- | :--- |
| **SGLang HiCache (Sticky)** | ~10.84 | Baseline | Single-PCIe restore; 5.4x rank imbalance |
| **Emulated LMCache MP (Sticky)** | ~10.02 | Baseline | 34.9% tokens restored from host |
| **Emulated LMCache MP (Load-Balanced)** | ~10.65 (+6.3%) | Degraded by misses | 89.8% restored from host; GPU duplication |
| **CoKV (Sticky)** | **13.12** (+21% vs HiCache) | **-45.1%** vs HiCache | Pooled 8-PCIe restore; zero duplication |
| **CoKV (Load-Balanced)** | **15.30** (+16.5% vs Sticky) | **-72.0%** vs CoKV Sticky | Up to **37%** throughput gain; **5x** lower P95 TTFT |

On **AgentX** (longer inter-turn gaps up to 240 s), `CoKV Load-balanced` holds P95 TTFT **below 3.1 seconds** from 32 through 128 concurrent sessions before capacity pressure at 160 sessions drops prefix reuse from **95.0%** to **87.3%**. On **8x H200** at 48 TraceLab sessions, CoKV cuts P95 TTFT by **11%** compared to emulated LMCache.

### Ablation Breakdown and Tail Forward Stability

Disabling individual mechanisms on B200 TraceLab isolates where every gain originates:
- **Remove Page Ownership** (one owner per session, single PCIe link for restore): Peak throughput drops **12.4%**; 192-session P95 TTFT rises **1.4x**.
- **Remove Peer Transfer** (reload from host DRAM on GPU miss): Peak throughput drops an additional **16.5%**.
- **Remove Load Balancing** (switch to sticky routing): Peak throughput drops **4.2%**, while P95 TTFT at 160 sessions jumps **more than 2x**.

At 192 TraceLab sessions on B200, pooling transfer work across links collapses the P95 transfer latency (max of H2D and D2H) from **750 ms down to 230 ms**, cutting P95 prefill forward latency from **860 ms to 550 ms** (keeping P95 within ~15% of the median forward step).

### AgentX 163-Subagent Footprint and H2D Traffic

Replaying 163 overlapping AgentX subagents exposes the physical memory tax of private caches:

| System | Physical KV Footprint (End of Replay) | Delta vs CoKV | Host-to-Device (H2D) Traffic |
| :--- | :--- | :--- | :--- |
| **CoKV (Load-Balanced)** | **14.38M tokens** (within 1% of distinct KV) | Baseline | **1x** per shared page (**-92.2%** vs HiCache) |
| **HiCache (Sticky)** | ~18.51M tokens | +28.7% (CoKV -22.3%) | **2.5x** per shared page; 47.3% more subagent prefill |
| **Emulated LMCache (Load-Balanced)** | ~21.69M tokens | +50.8% (CoKV -33.7%) | 4M tokens GPU+CPU duplicated; 4M cross-GPU duplicated |

Because CoKV discovers cross-rank shared prefixes immediately after `gloo` synchronization, initial subagent requests prefill **47.3% fewer tokens** than HiCache Sticky and transfer **92.2% fewer tokens** across PCIe during the full replay.

### CPU Coordination Overhead and NVLink SM Contention

CoKV's synchronization is not free, so hiding it inside CPU-GPU overlap is mandatory. On 8x B200 at 192 TraceLab sessions (Table 2 of the paper), mean per-step CPU timings are:

| Pipeline Phase | Operation | Mean CPU Time (ms) |
| :--- | :--- | :--- |
| `get_next_batch_to_run()` | Batch coordinate & admission | 11.62 |
| `get_next_batch_to_run()` | `prepare_forward()` (gather + plan + reserve) | **28.81** |
| `get_next_batch_to_run()` | `synchronize()` (`gloo` directory all-gather) | **37.61** |
| `run_batch()` | `model.forward()` host submission | 268.30 |
| `run_batch()` | Per-layer KV pipeline CUDA IPC signals | **32.09** |

Total scheduler preparation averages **382 ms** against a **481 ms** median GPU execution window. To prevent CPU command submission from blocking on GPU completion, the authors expand the CUDA command buffer to **4x** SGLang's default size and rely on megakernels (`DeepGEMM MegaMoE`) that collapse dozens of small operator launches into single host submissions.

Meanwhile, NVLink push kernels share SM resources with compute. Isolating push interference on B200 shows that pushing a **128K-token** prefix runs at **150 GB/s** and completes in **57 ms**, slowing a **2K-token** prefill forward pass by **12.4%** and a **4K-token** prefill by **6.0%**. Scaling the pushed prefix to **384K tokens** raises those slowdowns to **39.9%** and **18.5%**.

## 6. Architectural Dilemmas and Production Rules of Thumb

CoKV exposes three concrete trade-offs for teams operating multi-agent DP+EP clusters:

1. **Expect a slight low-concurrency tax on HBM-resident hits.** At very low concurrency where all sessions fit in a single rank's HBM, `HiCache Sticky` beats `CoKV Sticky` slightly on TTFT because CoKV still gathers remote pages over NVLink per layer. Switch to cooperative ownership once active session working sets cross ~50% of per-rank HBM or once subagent fan-out exceeds 15% of traffic.
2. **Oversize the CUDA command buffer and fuse MoE kernels before enabling layer-wise signals.** CoKV spends `69.7 ms` per step on `gloo` synchronization and per-layer IPC signals (`37.61 ms + 32.09 ms`), plus `28.81 ms` on transfer planning. Without megakernels (`MegaMoE`) and a 4x command buffer giving a 481 ms GPU runway, CPU scheduling jitter will leak directly into inter-step bubbles.
3. **Cap per-step prefix push ratios on multi-node NVLink/RDMA boundaries.** Even inside an 8x B200 NVLink domain, pushing 384K prefix tokens slows a 2K-token prefill forward pass by 39.9% due to SM contention. As you extend page ownership across an NVL72 rack or RDMA-backed prefill-decode disaggregation pools, pair CoKV's page-ownership hash with dedicated copy-engine streams or larger chunked-prefill token budgets ($B \ge 4\text{K}$) so attention compute amortizes transfer interference.

For infrastructure engineers building coding-agent fleets, the core lesson is straightforward: **stop forcing your scheduler to chase where KV bytes happened to land yesterday**. Hash page ownership across every GPU's PCIe lane, synchronize only the lightweight radix directory, and let NVLink stream one layer at a time so compute queues stay balanced.
:::

---

### Sources
- Primary Research Paper (CoKV): [arXiv:2612.23532](https://arxiv.org/abs/2612.23532)
- Full Technical HTML Preprint: [arXiv HTML 2612.23532v1](https://arxiv.org/html/2612.23532v1)
- TraceLab Coding-Agent Workload Trace: [arXiv:2606.30560](https://arxiv.org/abs/2606.30560)
- SemiAnalysis AgentX Benchmark Dataset: [inferencex.semianalysis.com/infx/agentx](https://inferencex.semianalysis.com/infx/agentx)
- SGLang HiCache Architecture: [LMSYS Blog (2025-09-10)](https://www.lmsys.org/blog/2025-09-10-sglang-hicache/)
- LMCache Multi-Tier KV Layer: [arXiv:2510.09665](https://arxiv.org/abs/2510.09665)
