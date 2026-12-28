---
title: "XPool: Zero-Redundancy Multi-Tier KV Pooling for Sparse-Attention LLM Serving"
date: "2026-12-05"
description: "Host-backed KV offloaders duplicate GPU-resident entries in CPU DRAM, erasing HBM capacity gains on modern servers. XPool (arXiv:2612.05921) replaces GPU-as-Cache with a zero-redundancy C + G KV pool inside decode CUDA Graphs, expanding HY4 and DeepSeek-V3.2 decode batches up to 3.44x and throughput up to 62.6% over GPU-only serving."
seoTitle: "XPool: Zero-Redundancy KV Pooling for Sparse Attention"
seoDescription: "How XPool stops duplicating GPU KV entries in CPU DRAM, expanding HY4 and DeepSeek-V3.2 decode batches up to 3.44x and throughput up to 62.6%."
tags: ["XPool", "Sparse Attention", "KV Cache", "vLLM", "CUDA Graphs", "PD Disaggregation", "Inference Systems", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/xpool-zero-redundancy-multi-tier-kv-pool-sparse-attention/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["ulacache-unified-logical-addressing-sparse-llm-serving", "fluidpd-in-place-elasticity-prefill-decode-disaggregated-serving"]
faq:
  - question: "What is XPool and what specific engineering bottleneck does it resolve?"
    answer: "XPool (arXiv:2612.05921, Tencent and HKUST, December 2026) resolves the capacity-compute gap in long-context sparse-attention LLM serving. Native sparse attention such as DeepSeek Sparse Attention (DSA) reads only k = 2,048 selected KV entries per query, lowering per-step compute so larger batches are needed to saturate GPU cores, yet it must retain full token history in memory. Existing GPU-as-Cache offloaders (ECHO, HiSparse) keep duplicate copies of GPU-resident KV in host DRAM, capping distinct main KV capacity at host budget C. XPool enforces single-tier steady-state residency (GPU-as-Capacity), expanding distinct KV capacity from C to C + G and delivering up to 3.44x active decode batch size and 62.6% higher output throughput on HY4 and DeepSeek-V3.2."
  - question: "How does XPool differ from ECHO, SGLang HiSparse, and UlaCache?"
    answer: "ECHO and HiSparse use a host-backed multi-tier KV cache where GPU eviction only drops metadata because host DRAM already holds a duplicate copy. On an eight-GPU node where usable GPU HBM approaches host DRAM (G/C = 95.0%), that duplication leaves the GPU HBM tier uncounted as distinct capacity, giving XPool 1.18x to 2.51x higher throughput than SGLang + HiSparse and 2.79x to 7.82x over ECHO. Compared with concurrent zero-redundancy work UlaCache, XPool explicitly solves prefill-decode (PD) writeback contention via a pause-gated, 1 MiB chunked PCIe Manager and pairs in-graph bucket eviction with layer-specialized hiding across index-sharing MoE windows and fused index-computing attention kernels."
  - question: "What are the exact hardware and memory characteristics of XPool?"
    answer: "Evaluated on a dual-socket eight-GPU server node running DP8 and EP8 (attention TP1) with MTP = 3 and a 3P1D disaggregated topology over GPUDirect RDMA, usable GPU HBM after weights, indexer state, and metadata reaches 95.0% of host DRAM budget (G/C = 95.0%). Each GPU communicates with host DRAM over a 63 GB/s PCIe uplink. Combining both tiers yields 2.05x GPU-only distinct main KV capacity. On HY4 at 120k input tokens, XPool maintains over 98% GPU cache hit rate from token 64 through 8,191 generated tokens, limiting steady-state misses to roughly 2% (about 41 entries out of 2,048)."
  - question: "How does XPool integrate into CUDA-graphed vLLM runtimes under PD disaggregation?"
    answer: "XPool stores residency tables, logical access epochs, one hot class, and 32 cold buckets in GPU HBM so miss detection, victim selection, slot resolution, and mapping updates run inside decode CUDA Graphs without CPU synchronization. Under 3P1D PD disaggregation, prompt KV enters a Reception Buffer via GPUDirect RDMA, prefill-hot KV enters GPU storage, and prefill-cold KV drains over PCIe through a dual-stream, 1 MiB chunked PCIe Manager (40.38 GB/s ingestion, 11.12 us mean drain latency). A writeback-priority pause gate halts new ingestion chunks during urgent evictions, cutting exchange P99 tail latency by 1.59x to 1.74x and lifting 3P1D decode throughput by 14%."
---

:::eli5
*Written by Abrar Akhunji*

Picture a chef working at a compact prep table next to a massive walk-in pantry. Every dish only uses a handful of ingredients, yet the chef never throws any ingredient away because the next order might ask for something cooked an hour ago.

Native sparse attention works the same way inside modern LLMs. Models like DeepSeek-V3.2 and HY4 use a fast index to pick only 2,048 relevant past tokens on each decoding step instead of scanning 120,000 tokens. That cuts GPU math per user dramatically. The catch is that nobody knows which 2,048 tokens the next step will want, so the server must keep the entire conversation history alive in memory.

With less math per request, the GPU wants a much larger batch of concurrent users to stay busy. Instead, GPU High-Bandwidth Memory (HBM) fills up first. Compute units sit idle waiting on memory capacity.

To fix this, older offloading engines treat the GPU like a read-only cache in front of slower CPU RAM (`GPU-as-Cache`). That rule made sense years ago when CPU RAM was ten times larger than GPU memory. On modern eight-GPU AI servers, usable GPU HBM after loading model weights is almost as large as usable host DRAM. Keeping a backup copy in CPU RAM for every token already sitting in GPU HBM wastes nearly half your total memory.

```
GPU-AS-CACHE (ECHO / HiSparse):
  Host DRAM [ A | B | C | D ]  <-- Must keep duplicate backups of A and B
  GPU HBM   [ A | B ]          <-- Contributes ZERO extra distinct capacity (Total = C)

GPU-AS-CAPACITY (XPool):
  Host DRAM [ C | D ]          <-- Holds only cold entries absent from GPU
  GPU HBM   [ A | B ]          <-- Holds unique hot entries (Total = C + G, ~2x capacity)
```

**XPool** drops the backup copies completely. Every token entry lives in exactly one place at steady state: either in GPU HBM or in host CPU DRAM. Total usable capacity jumps from $C$ to $C + G$, nearly doubling distinct KV memory on an eight-GPU server.

Removing the backup copies creates two hard traffic jams:

1. **You cannot overwrite a GPU slot anymore.** Before bringing a cold token up from CPU RAM, you must first write the evicted GPU token down to CPU RAM (`writeback` before `recall`).
2. **Prefill workers flood the same cable.** Under prefill-decode disaggregation, separate prefill servers stream massive new prompts into the decode server over the network, and cold prompt tokens drain to CPU RAM over the exact same GPU-to-host PCIe wire needed by urgent evictions.

XPool clears both jams without slowing down token generation. During each decode step, it picks eviction victims in fast GPU age buckets instead of sorting tens of thousands of entries, pauses background prompt draining for 11 microseconds whenever an urgent eviction needs the PCIe wire, and hides those tiny transfers behind Mixture-of-Experts (MoE) math on the GPU.
:::

:::interactive concept
{
  "title": "XPool Zero-Redundancy Decode Worker Pipeline",
  "steps": [
    {
      "label": "Stage 01: Admission",
      "title": "GPUDirect RDMA & Prefill-Heat Placement",
      "content": "Disaggregated prefill workers push prompt KV over GPUDirect RDMA into the decode GPU Reception Buffer. Using attention heat computed during prefill, XPool places hot tokens directly into GPU KV Storage and hands prefill-cold tokens to the PCIe Manager for asynchronous Host DRAM draining. This establishes a 93.69% GPU hit rate from step one.",
      "icon": "Database"
    },
    {
      "label": "Stage 02: Bucket Evict",
      "title": "In-Graph Bucket-Based Victim Selection",
      "content": "Residency maps, logical access epochs, one hot class, and 32 cold buckets live inside GPU HBM. Captured CUDA Graph kernels scan cold buckets from oldest to newest and pair every miss (~41 out of 2,048 tokens at steady state) with a victim GPU slot, running 3.38x to 3.95x faster than full sorting with zero CPU intervention.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: PCIe Gate",
      "title": "Pause-Gated, 1 MiB Chunked Writeback",
      "content": "Before urgent bidirectional exchange begins, the Token-Level KV Manager asserts the PCIe Manager pause gate. Background prompt ingestion pauses at 1 MiB chunk boundaries (11.12 us mean drain latency) across dual CUDA copy streams without stalling incoming RDMA, preserving the 63 GB/s uplink and cutting exchange P99 latency by up to 1.74x.",
      "icon": "HardDrive"
    },
    {
      "label": "Stage 04: Compute Hide",
      "title": "MoE-Window Overlap & Fused Resolution",
      "content": "On index-sharing layers, XPool launches an 8-CTA side-stream exchange during the upstream MoE compute phase (170.8 us exchange inside a 199.0 us MoE window). On index-computing layers with no lookahead, XPool fuses local physical slot resolution directly into the attention kernel in registers and shared memory, accelerating resolution plus attention by up to 1.361x.",
      "icon": "Layers"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## The Capacity-Compute Gap in Native Sparse Attention

Long-context serving has hit an inversion point. Dense attention scales both memory reads and arithmetic linearly with sequence length $t$, keeping decoding memory-bandwidth bound at relatively modest concurrency. Native sparse attention breaks that coupling.

In DeepSeek Sparse Attention (DSA), deployed in production architectures such as `DeepSeek-V3.2`, `GLM-5.2/5.3`, and `HY4`, each historical token $s$ keeps a compressed Multi-Head Latent Attention (MLA) main KV vector $c_s$ paired with a compact index key $k_s^I$. At decode step $t$, a lightweight FP8 lightning indexer scores all historical positions across $H^I$ heads:

$$I_{t,s} = \sum_{j=1}^{H^I} w_{t,j}^I \, \operatorname{ReLU}\!\left(q_{t,j}^I \cdot k_s^I\right), \qquad S_{r,l,t} = \operatorname{Top\text{-}}k(I_{t,1:t})$$

Main attention then reads only $k = 2,048$ selected KV entries per query, shrinking per-step attention reads to $O(k)$. That reduction cuts per-request compute sharply. Because each step computes less work per request, the GPU requires a much larger active decode batch $b$ to saturate Tensor Cores and expert GEMMs.

Yet the selected set $S_{r,l,t}$ shifts dynamically from step to step. An entry ignored at step $t$ may re-enter the top-2,048 at step $t + 40$. The serving engine must retain the full main KV history for every active request, exhausting GPU HBM long before batch size $b$ reaches compute saturation.

On an eight-GPU server node running `HY4` (DP8, EP8, attention TP1, MTP = 0), Tencent and HKUST researchers (`arXiv:2612.05921`, December 2026) measured throughput across a four-layer compute-only prefix and confirmed that GPU compute continues scaling linearly through $4 b_{\max}$, where $b_{\max}$ is the largest full-model batch that fits in HBM. Memory capacity, not FLOPs, caps sparse decode throughput.

### Why GPU-as-Cache Fails on High-HBM Nodes

Mainstream sparse offloaders such as `ECHO` (OSDI '26) and `SGLang HiSparse` (`arXiv:2608.07009`) address HBM exhaustion with a host-backed multi-tier KV cache (`GPU-as-Cache`). Host DRAM holds the entire KV history while GPU HBM caches hot replicas. Let $C$ denote the usable host DRAM budget and $G$ denote the usable GPU HBM budget for main KV payload after reserving weights, persistent indexer keys, metadata, and runtime buffers.

Under `GPU-as-Cache`, every GPU-resident entry duplicates a host copy:

$$U_{\mathrm{cache}} = C$$

Under `GPU-as-Capacity`, each main KV entry resides in strictly one tier at steady state ($K = K_{\mathrm{GPU}} \cup K_{\mathrm{CPU}}$ with $K_{\mathrm{GPU}} \cap K_{\mathrm{CPU}} = \emptyset$):

$$U_{\mathrm{pool}} = C + G, \qquad \frac{U_{\mathrm{pool}} - U_{\mathrm{cache}}}{U_{\mathrm{cache}}} = \frac{G}{C}$$

When earlier accelerators paired 80 GB GPUs with terabytes of CPU RAM, $G / C$ was small and sacrificing $G$ to host mirroring mattered less. On the eight-GPU node evaluated in XPool, usable GPU HBM after weights and indexer state reaches **$G / C = 95.0\%$** of usable host DRAM. In that regime, `GPU-as-Cache` throws away nearly half of the server's active KV capacity, yielding zero HBM hardware scalability as accelerators add memory. XPool's zero-redundancy pool recovers $G$, reaching **$2.05\times$** GPU-only distinct capacity on the same node.

## Modeling Exposed Exchange Overhead

Zero-redundancy pooling turns evicted entries from silent metadata invalidations into physical D2H writebacks before GPU slots can be reused. For active decode batch size $b$, aggregate output throughput follows:

$$\operatorname{Throughput}(\mathrm{tok/s}) \approx \frac{b}{T_{\mathrm{base}}(b) + T_{\mathrm{exposed}}(b)}$$

Expanding $b$ increases throughput only if the exposed exchange latency $T_{\mathrm{exposed}}(b)$ stays near zero relative to base step latency $T_{\mathrm{base}}(b)$. XPool models critical-path exchange overhead as:

$$T_{\mathrm{exposed}} \approx (1 - \rho)\left(T_{\mathrm{decision}} + \frac{V_{\mathrm{writeback}}}{B_{\mathrm{D2H}}} + \frac{V_{\mathrm{recall}}}{B_{\mathrm{H2D}}}\right)$$

Here $T_{\mathrm{decision}}$ covers miss detection, victim selection, and physical GPU-slot resolution; $V_{\mathrm{writeback}}$ and $V_{\mathrm{recall}}$ are the D2H and H2D byte volumes; $B_{\mathrm{D2H}}$ and $B_{\mathrm{H2D}}$ are effective PCIe transfer bandwidths; and $\rho \in [0, 1]$ is the fraction of the decision-exchange chain overlapped with model compute.

On a 120k-token `HY4` decode step, even with high hit rates and in-graph management enabled, the bidirectional exchange chain consumes **28%** of decode step duration on the side stream. Exposing that chain serially ($\rho = 0$) inflates step time by 28% and drops throughput by 22%. Driving $T_{\mathrm{exposed}} \rightarrow 0$ requires two coupled attacks: shrinking the parenthesized chain first so it fits inside finite compute windows, then driving $\rho \rightarrow 1$.

```
+------------------------------------------------------------------------------------+
| XPOOL DECODE WORKER ARCHITECTURE (3P1D DISAGGREGATED SERVING)                      |
+------------------------------------------------------------------------------------+
|                                                                                    |
|  Prefill Workers ---> [GPUDirect RDMA] ---> GPU Reception Buffer                   |
|                                                  |                                 |
|                   +------------------------------+------------------------------+  |
|                   v (Prefill-Hot KV)             v (Prefill-Cold KV)            |  |
|           GPU KV Storage (G)            [PCIe Manager: Dual-Stream 1 MiB]       |  |
|           - HBM Residency Tables        [Pause Gate <=== Asserted by KV Mgr]    |  |
|           - 1 Hot Class + 32 Cold Buckets        | (63 GB/s Uplink)             |  |
|                   ^                              v                              |  |
|                   | D2H Writeback / H2D Recall   Host KV Storage (C)            |  |
|                   +----------------------------> (Distinct Capacity = C + G)    |  |
|                                                                                    |
|  IN-GRAPH EXECUTION (Zero CPU Sync inside Decode CUDA Graph):                      |
|  - Index-Sharing Layers (57/78 HY4): 8-CTA Side-Stream Exchange inside MoE Window  |
|  - Index-Computing Layers (21/78 HY4, all DS-V3.2): Fused Slot Resolution + Attn   |
+------------------------------------------------------------------------------------+
```

## Shortening the Bidirectional Exchange Chain

XPool attacks all three terms inside the exchange chain before attempting overlap.

### Locality-Aware Placement and Steady-State Hit Rates

For a single request, layer, and step selecting $k$ positions, host recall count scales directly with cache misses:

$$N_{\mathrm{recall}} = k \times (1 - \mathrm{hit\ rate})$$

Because GPU KV Storage remains full at steady state, each recall forces an equal-sized victim writeback ($V_{\mathrm{writeback}} \approx V_{\mathrm{recall}}$). XPool exploits DSA's strong cross-step temporal locality (persistent vertical token bands across consecutive steps plus dense recency at newly generated positions) across two phases:

1. **Cold-start prefill-heat placement:** When a request arrives in the Reception Buffer from a prefill worker, no decode access history exists. Rather than dumping the whole prompt to host DRAM or keeping a naive prefix/suffix slice in HBM, XPool uses attention heat scores computed during prefill to route hot tokens straight to GPU KV Storage while draining cold tokens asynchronously to Host KV Storage. On `HY4` at 120k input tokens, initial GPU hit rate starts at **93.69%**.
2. **Steady-state bucket-based eviction:** As decoding progresses, XPool tracks a logical `access_epoch` per GPU-resident entry, shielding recently used tokens in a hot class and assigning older entries to age-ordered cold buckets. Hit rate climbs to **98.09%** in the 64-255 output token window and remains above **98%** through 8,191 generated tokens. That holds steady-state misses around **2%** (~41 entries out of $k = 2,048$), bounding both $V_{\mathrm{recall}}$ and $V_{\mathrm{writeback}}$.

### In-Graph Bucket-Based Victim Selection

Sorting all resident GPU entries in $O(N \log N)$ inside a decode step adds unacceptable $T_{\mathrm{decision}}$ overhead and complicates static-shape CUDA Graph capture. XPool maintains all logical-to-physical mappings, access epochs, and bucket structures directly in GPU HBM.

Rather than full sorting, XPool partitions cold GPU-resident entries by age since last access into **32 cold buckets**, each spanning **8 logical access epochs**, alongside **1 hot class**. When misses occur, a captured kernel scans cold buckets from oldest to newest, stops as soon as enough non-protected cold victims match the miss count, enforces D2H writeback ordering before reusing the victim's GPU slot for H2D recall, and releases the source host slot once transfer completes.

Measured across 43,071 resident entries on `HY4` layers 6, 38, and 76 across Steady-state (~2% misses, 41 entries), Burst (10% misses, 205 entries), and Stress (50% misses, 1,024 entries) regimes, bucket-based selection inside CUDA Graphs runs **$3.38\times$ to $3.95\times$ faster** than stable full sorting, trading at most **6.40 percentage points** of 64-step future reuse across all tested regimes.

### PCIe Manager: Protecting $B_{\mathrm{D2H}}$ under PD Disaggregation

In a 3P1D disaggregated cluster, prefill nodes push prompts over per-GPU GPUDirect RDMA into the decode GPU's Reception Buffer, where prefill-cold KV drains down each GPU's **63 GB/s** GPU-to-host PCIe uplink into Host KV Storage. Zero-redundancy victim writebacks share that exact D2H PCIe uplink. Without arbitration, background cold-KV ingestion starves urgent victim writebacks, delaying GPU slot reuse past the MoE compute window.

XPool isolates latency-critical writebacks without stalling incoming network RDMA using three PCIe Manager mechanisms:

- **Writeback-priority pause gate:** Before entering an urgent exchange window, the captured CUDA Graph asserts a device-visible pause gate. The PCIe Manager checks the gate before submitting each ingestion chunk, pausing new local D2H submissions while letting already-in-flight DMA copies complete and keeping GPUDirect RDMA uninterrupted.
- **1 MiB software chunking:** Because CUDA DMA copies cannot be preempted mid-flight, chunk size governs drain latency after pause assertion. Across a sweep from 64 KiB to 4 MiB, `4 MiB` chunks hit 51.81 GB/s ingestion bandwidth with a **28.76 us** mean drain latency. XPool defaults to **1 MiB** chunks, sustaining **40.38 GB/s** ingestion bandwidth while cutting mean drain latency to **11.12 us**.
- **Dual-stream copy scheduling:** Checking the pause gate and submitting 1 MiB chunks on a single stream leaves the copy engine idle between chunks. Alternating submissions across two CUDA copy streams under a shared cap overlaps status checks on one stream with active DMA transfer on the other.

On single-GPU contention tests (batch 32, 4,096 context, 1 MiB chunks, 8 outstanding chunks), concurrent ingestion without pausing inflates exchange P99 latency by **$1.60\times$ to $1.73\times$**. Enabling the pause gate cuts P99 by **$1.59\times$ to $1.74\times$** (dropping 41-miss P99 from **67.39 us** to **38.82 us**), lifting end-to-end 3P1D decode throughput by **14%**.

```cpp
// In-graph decode step coordination (zero CPU sync inside captured CUDA Graph)
__device__ void xpool_step_layer(
    int layer_id, bool is_sharing_layer,
    const int32_t* selected_tokens, // Top-k=2048 indices from lightning indexer
    KVResidencyTable* gpu_table,    // HBM logical -> physical slot + access_epoch
    ColdBucketRing* cold_buckets,   // 32 age-ordered buckets (8 epochs each)
    volatile uint32_t* pause_gate   // Shared device flag polled by PCIe Manager
) {
  // 1. Protect 63 GB/s D2H uplink from background 1 MiB PD cold-KV chunks
  if (threadIdx.x == 0 && blockIdx.x == 0) {
    atomicExch((uint32_t*)pause_gate, 1U);
  }
  __threadfence_system();

  // 2. Scan 32 cold buckets oldest-to-newest (3.38x-3.95x faster than full sort)
  //    Enforce D2H victim writeback before reusing slot for H2D recall
  if (is_sharing_layer) {
    // Bound side-stream exchange to 8 CTAs inside upstream MoE compute window
    launch_side_stream_exchange(/*ctas=*/8, selected_tokens, gpu_table, cold_buckets);
  } else {
    // Index-computing layer: keep resolved physical slots in registers / SMEM
    fused_local_resolution_attention(selected_tokens, gpu_table);
  }

  // 3. Release gate so dual-stream 1 MiB PD ingestion resumes without RDMA stall
  if (threadIdx.x == 0 && blockIdx.x == 0) {
    atomicExch((uint32_t*)pause_gate, 0U);
  }
}
```

## Layer-Specialized Computation Hiding ($\rho \rightarrow 1$)

Once the exchange chain shrinks below a layer's compute window, XPool maximizes the hiding ratio $\rho$ differently depending on whether a layer shares or computes its sparse index.

### Index-Sharing Layers: MoE-Window Exchange

Models like `HY4` (78 layers: 21 index-computing, 57 index-sharing) and `GLM-5.2/5.3` reuse an earlier computing layer's selected token positions across downstream sharing layers. Because each sharing layer's required token IDs are known before its own attention block starts, the Token-Level KV Manager schedules the entire bidirectional exchange chain (decision, D2H writeback, H2D recall) onto a side stream during the preceding layer's MoE phase.

Launching too many exchange CTAs steals SMs and HBM bandwidth from expert GEMMs, stretching the MoE window itself; too few CTAs leave PCIe underutilized. XPool caps the exchange kernel at **8 CTAs** by default. On an eight-GPU W4A8 MoE benchmark (EP8, 32 exchange entries/rank, MoE batch 32-256/rank), MoE-overlapped exchange beats serial execution by **$1.157\times$ to $1.722\times$**, achieving complete hiding ($\rho \approx 1$) in the Steady-state regime and at MoE batches $\ge 128$/rank in the Burst regime.

### Index-Computing Layers: Fused Local Resolution-Attention

In index-computing layers (21 of 78 layers in `HY4`, and every layer in `DeepSeek-V3.2`), the lightning indexer produces $S_{r,l,t}$ immediately before that layer's own attention kernel. No cross-layer lookahead window exists. In a naive unfused pipeline, a resolution kernel translates logical token IDs to physical GPU slots, writes that address array to HBM, and forces the attention kernel to read the array back from HBM before fetching KV entries.

XPool fuses local slot resolution directly into the attention kernel, holding resolved physical slot addresses in registers or shared memory and overlapping local slot preparation with attention over resident entries. Across 128 to 512 queries per GPU on packed FP8 KV in the steady-state regime, fused resolution-attention delivers **$1.132\times$ to $1.361\times$** speedup over the unfused path.

## Roofline and Empirical Evaluation

Evaluated on a dual-socket eight-GPU server node (DP8, EP8, attention TP1, MTP = 3, FP8 MLA KV cache, 3P1D RDMA disaggregation) across `InfiniteBench Code.Debug` (80k-120k tokens) and `NarrativeQA` (50k+ tokens), XPool resolves the capacity-compute gap without trading away step efficiency.

| Serving Configuration | Architecture / Tier Model | Distinct KV Capacity | HY4 & DS-V3.2 Active Batch Gain | Output Throughput Gain vs Baseline |
|---|---|---|---|---|
| **SGLang (GPU-only)** | GPU HBM only | $G$ | Baseline ($< b_{\max}$ vs vLLM-Ours) | XPool delivers **$1.83\times$ to $3.37\times$** over SGLang |
| **ECHO (OSDI '26)** | GPU-as-Cache (HBM mirrors Host) | $C$ (No HBM scaling) | $1.16\times$ to $1.42\times$ smaller than XPool | XPool delivers **$2.79\times$ to $7.82\times$** over ECHO |
| **SGLang + HiSparse** | GPU-as-Cache (HBM mirrors Host) | $C$ (No HBM scaling) | $1.24\times$ to $1.46\times$ smaller than XPool | XPool delivers **$1.18\times$ to $2.51\times$** over HiSparse |
| **vLLM-Ours (GPU-only)** | GPU HBM only | $G$ | $1.0\times$ ($b_{\max}$) | **15,853 tok/s** on HY4 Code.Debug |
| **XPool (vLLM-based)** | **GPU-as-Capacity (Zero-Redundancy)** | **$C + G$ ($2.05\times$ GPU-only)** | **$2.40\times$ to $3.44\times$** (avg $2.86\times$) | **+42.0% to +62.6%** (**25,776 tok/s** on HY4 Code.Debug) |

The per-step execution breakdown on `HY4` at 120k context explains why arithmetic intensity rises cleanly when batch size expands **$2.53\times$**:

- **Step time grows only 24.5% for 2.53x concurrency:** Attention and indexing scale near-linearly with batch size because both read per-request state, whereas MoE active time grows by only **18.5%**. Under EP8 sparse decode, MoE expert GEMMs sit firmly in the memory-bandwidth-bound region of the roofline, gated by loading 4-bit expert weights from HBM; routing $2.53\times$ more tokens reuses expert weights already fetched.
- **Side-stream exchange stays completely hidden:** Side-stream bidirectional exchange finishes in **167.4 us** inside a **211.8 us** MoE window on index-computing layers, and **170.8 us** inside a **199.0 us** MoE window on index-sharing layers ($\rho \approx 1$, $T_{\mathrm{exposed}} \approx 0$).
- **GPU-as-Cache stalls on modern HBM ratios:** `SGLang + HiSparse` expands `DeepSeek-V3.2` Code.Debug batch size by $1.55\times$ yet nets only **10.2%** throughput gain because duplicate host capacity limits batch headroom while transfer overhead erodes step time. `ECHO` drops below GPU-only `SGLang` on all four tested workloads.

## Architectural Trade-Offs and Production Rules of Thumb

Zero-redundancy KV pooling changes where failure modes appear in production clusters:

- **Steady-state temporal locality is non-negotiable:** XPool's 8-CTA MoE overlap assumes a steady-state miss rate near 2% (~41 tokens out of 2,048). When workload patterns jump to a 50% stress miss regime (1,024 entries/step), bidirectional PCIe exchange outruns the MoE compute window and exposes latency on the critical path. Always profile per-layer token reuse heatmaps before sizing $G$ relative to active request working sets.
- **Keep indexer keys pinned in GPU HBM:** XPool excludes compact FP8 indexer keys ($k_s^I$) from the tiered pool. Offloading indexer keys would stall the `Top-k` scan on every step before attention or exchange scheduling can even begin; reserve HBM headroom for persistent indexer state first, then commit the remainder to $G$.
- **Treat PCIe D2H arbitration as a first-class PD primitive:** Moving to `GPU-as-Capacity` makes victim writebacks share the local PCIe uplink with disaggregated prefill admission. Running a zero-redundancy pool behind GPUDirect RDMA without software chunking (1 MiB) and a pause gate forfeits 14% of cluster decode throughput to head-of-line DMA blocking.

For infrastructure teams running long-context sparse models on high-HBM nodes: stop mirroring GPU-resident KV blocks in host DRAM when $G/C$ approaches 1:1. Partition steady-state entries strictly across $C + G$, run bucketed eviction inside CUDA Graphs, and gate background PD ingestion behind 1 MiB writeback-priority pauses.
:::

---

### Sources
- [XPool: A Zero-Redundancy, Near-Zero-Overhead Multi-Tier KV Pool for Sparse-Attention LLM Serving (arXiv:2612.05921)](https://arxiv.org/abs/2612.05921)
- [XPool HTML Full Text & Evaluation Details (arXiv:2612.05921v1)](https://arxiv.org/html/2612.05921v1)
- [DeepSeek-V3.2: Pushing the Frontier of Open Large Language Models (arXiv:2512.02556)](https://arxiv.org/abs/2512.02556)
- [HiSparse: Scaling Sparse-Attention Decoding with Hierarchical KV Cache Management (arXiv:2608.07009)](https://arxiv.org/abs/2608.07009)
- [UlaCache: Unified Logical Addressing for Sparse LLM Serving (arXiv:2610.29820)](https://arxiv.org/abs/2610.29820)
- [ECHO: Efficient KV Cache Offloading with Lossless Prefetching (USENIX OSDI '26)](https://www.usenix.org/conference/osdi26/presentation/liu-guangda)
- [vLLM Team: Hybrid HiSparse Offloading for Long-Context Sparse Models](https://vllm.ai/blog/2026-09-08-glm53-part1-hybrid-sparse-offloading)
