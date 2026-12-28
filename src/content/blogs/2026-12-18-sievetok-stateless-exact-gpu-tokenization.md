---
title: "SieveTok: Stateless, Exact GPU Tokenization via L2 Sieves and Feed-Idle SM Harvesting"
date: "2026-12-18"
description: "CPU tokenizers saturate host memory channels with unbounded word caches, while prior exact GPU BPE kernels stall at 7.5 GB/s because hits and looping misses share lockstep warps. SieveTok (arXiv:2612.28884) separates ~94% vocabulary hits into an offline-verified L2 sieve, deduplicates misses per batch, and harvests two-thirds of feed-idle SMs into isolated request lanes, hitting 145.6 GB/s per GPU and 326 GB/s across eight GPUs with bit-for-bit Hugging Face parity."
seoTitle: "SieveTok: Exact, Stateless GPU Tokenization at 145.6 GB/s"
seoDescription: "How SieveTok splits vocabulary hits from misses to tokenize at 145.6 GB/s per GPU and 326 GB/s across eight, with bit-for-bit Hugging Face parity."
tags: ["SieveTok", "Tokenization", "CUDA", "SGLang", "Green Contexts", "Inference Systems", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/sievetok-stateless-exact-gpu-tokenization/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["miso-cuda-graph-internal-state-monitoring-vllm", "cokv-multi-agent-serving-kv-page-ownership"]
faq:
  - question: "What is SieveTok and what specific engineering bottleneck does it resolve?"
    answer: "SieveTok (arXiv:2612.28884, Arizona State University, December 17, 2026) resolves the three-stage bottleneck cascade in exact byte-level BPE tokenization: warp-instruction divergence on GPUs, host DRAM byte amplification on CPUs, and intra-GPU tail latency under mixed batch/online traffic. By splitting text with bit-parallel regex masks, resolving ~94% single-token pieces via an offline-verified L2 vocabulary sieve, and deduplicating misses into length-grouped warps, SieveTok drops GPU cost to 5.2-5.3 warp instructions per input byte and reaches 100.9-145.6 GB/s per GPU (13.5-19.5x faster than the prior exact GPU kernel)."
  - question: "How does SieveTok keep L2 vocabulary lookups bit-for-bit exact for merge-all BPE families?"
    answer: "Hit-terminating families like Llama-3.1 emit a token immediately if a regex piece exists in the vocabulary. Merge-all families like GPT-2, Qwen3, and DeepSeek-V4.1-Flash merge raw bytes greedily by rank, so a vocabulary string can theoretically split differently if an intermediate pair outranks surrounding merges. SieveTok runs the greedy byte-merge loop offline across every vocabulary entry at table build time and omits non-fixed-point entries from the L2 sieve. Across tested merge-all vocabularies, every regular text entry except GPT-2's unused end-of-text token is a fixed point, yielding bit-for-bit parity with Hugging Face tokenizers 0.22.2 across 1.03 TB of FineWeb."
  - question: "What are the GPU VRAM requirements and host data-plane transfer overheads?"
    answer: "On a dedicated tokenization worker running dual-pipeline 192 MiB CUDA graphs, SieveTok pre-allocates roughly 33 bytes of device scratch per batch byte (~13 GiB VRAM total across two pipelines) plus 13.8 MB of read-only tables (5.4 MB L2 sieve and 8.4 MB merge table for Llama-3.1). When embedded in-process inside SGLang 1.0.0 with a 4 MiB request cap, it adds 0.8-0.9 GB of VRAM. On host memory, GPU offload cuts host DRAM traffic from 7-10 bytes per input byte on cold CPU runs down to 1.86 bytes/byte (1.0 B input read + ~0.86 B 32-bit token ID writeback) or 1.0 byte/byte when token IDs remain on device."
  - question: "How does SieveTok isolate low-latency online requests from 192 MiB bulk batches on the same GPU?"
    answer: "Because PCIe 5.0 x16 feeds ~45 GB/s host-to-host while the GPU kernel runs near 139 GB/s, only 64 SMs (via 8-SM CUDA Green Context alignment) saturate the link on a 188-SM RTX PRO 6000. SieveTok harvests 112 of the remaining 124 SMs into fourteen 8-SM request lanes and removes three distinct tail hazards: SM preemption blocking via Green Contexts, batch-graph queue blocking by raising per-process work-queue connections from 8 to 32, and shared DMA copy-engine queuing via direct SM-mapped host I/O. One GPU sustains ~40,000 4 KiB requests/s at sub-millisecond p99 beside a full-rate batch stream."
---

:::eli5
*Written by Abrar Akhunji*

Think of tokenization as the front gate of a massive automated warehouse.

Before an LLM touches a single floating-point weight, every incoming prompt, chat turn, or web document has to be chopped up into integer token IDs. Even when your KV cache already holds 96% of a 77,000-token coding session, the serving router and the cache index still hash those integer IDs to find the stored memory blocks. Skip or mis-chop even one space or digit, and every downstream cache lookup misses silently.

For years, engineering teams ran that front gate on CPUs. Fast CPU tokenizers like Gigatoken keep massive lookup tables and per-worker word caches in RAM. That works for one prompt on one core, until you scale up. On a 128-core server, dozens of worker threads hammer the same host memory channels for every lookup, burning 7 to 10 bytes of RAM traffic for every 1 byte of text and hoarding tens of gigabytes of un-evicted word caches.

Moving tokenization onto a GPU looks like an easy win. GPUs have terabytes per second of memory bandwidth. Yet previous exact GPU tokenizers actually ran **slower** than a multi-core CPU, stalling at roughly 7.5 GB/s.

Why? Imagine 32 workers standing on a conveyor belt that advances only when **all 32 workers** finish their current package. Roughly 30 of those workers get standard words like ` the` or `return` that already exist in the dictionary and finish in one second. Meanwhile, two workers catch rare compound words or long typos that take 10 rounds of manual glueing. Because the GPU runs those 32 workers in lockstep inside one **warp**, 30 workers sit completely idle staring at the ceiling while waiting on the slowest two.

```
PRIOR EXACT GPU TOKENIZER (Lockstep Warp Divergence)
  [Piece 1: " the"  --> Hit! (1 step)     ] --- waiting ---\
  [Piece 2: " is"   --> Hit! (1 step)     ] --- waiting ----+--> Warp stalls at 7.5 GB/s
  [Piece 3: "Tokenizers" --> 9 merge loops ] --- working --/    (Only 4.5 / 32 threads active)

SIEVETOK (Sieve Fast Path + Deduplicated Slow Path + Feed-Idle SM Lanes)
  UTF-8 Text --> Bitwise Regex Split (16 KiB tiles)
                    |
                    +--> ~94% Hits  --> 1-step L2 Vocabulary Sieve --> Coalesced Emit
                    |
                    +--> ~6% Misses --> Per-Batch Dedup (drops ~78% repeats)
                                           |
                                           +--> <1.5% Unique --> Length-Grouped Warps

  GPU SM Budget (188 SMs on PCIe 5.0):
  [ 64 SMs: Bulk Batch Lane (45 GB/s PCIe saturated) ]
  [ 14 x 8-SM Lanes: Online Requests (Direct Host I/O, <0.5 ms p99) ]
```

**SieveTok** (published December 17, 2026 by Zhenyu Zhang and Zhichao Cao at Arizona State University) fixes both the warp stall and the server bottleneck with two simple observations:

1. **Separate the fast lane from the repair shop.** Over 90% of regex-split text pieces are already single tokens sitting in the model's vocabulary. SieveTok puts an offline-verified hash table (the **L2 sieve**) in front of the merger. Hits exit in one lookup with zero loops. The remaining ~6% misses get deduplicated inside the current batch (dropping another 76-79% of repeated misses) and grouped by length so threads doing real merges actually stay busy together.
2. **Put the idle floor space to work.** Once the kernel stops stalling, a single server GPU tokenizes text at 126 to 145 GB/s, roughly **3x faster than a PCIe 5.0 slot can feed it** (~45 GB/s). Because only a third of the GPU's cores (64 out of 188 SMs) are needed to max out the PCIe wire, SieveTok fences off the remaining two-thirds into fourteen tiny, isolated express lanes. Those express lanes read short online prompts straight out of host memory without waiting behind massive multi-megabyte batch transfers.

On an eight-GPU server, that architecture hits **195 to 326 GB/s** (42 to 71 billion tokens per second) with zero cross-batch state, matching Hugging Face tokenizers bit-for-bit across six major model families while serving ~40,000 short requests per second per GPU in under a millisecond.
:::

:::interactive concept
{
  "title": "SieveTok Five-Stage Stateless GPU Engine & Three-Layer Lane Isolation",
  "steps": [
    {
      "label": "Stage 01: Pre-Tokenize",
      "title": "Bit-Parallel Regex Masks & Decoupled Tile Seams",
      "content": "Threads load 32-64 UTF-8 bytes into registers over 16 KiB tiles, classifying bytes via boolean shifts instead of per-character state arrays. Each tile summarizes edge classes, digit counts mod 3, and trailing spaces; a decoupled look-back scan reconciles tile cuts and resets state on multi-request seam bitmaps.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Fast Path",
      "title": "Offline-Verified Register-Keyed L2 Vocabulary Sieve",
      "content": "Approximately 94% of pieces hit the vocabulary directly, with 84% fitting in 8 bytes or less. SieveTok packs <=8 B pieces into 64-bit registers and 9-16 B into 128-bit registers to probe flat open-addressed tables resident in L2 cache (13.8 MB total for Llama-3.1) without pointer chasing.",
      "icon": "Zap"
    },
    {
      "label": "Stage 03: Slow Path",
      "title": "Stateless Per-Batch CAS Dedup & Even-Parity Merges",
      "content": "The ~6% sieve misses hash into a cleared per-batch scratch table via atomic CAS (76-79% deduplicate within the batch). Unique <=128 B misses group by length into low-divergence warps; >128 B outliers run even-parity parallel merges across 16,384-position windows on a side stream.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Co-Residency",
      "title": "Feed-Idle SM Green Contexts & Direct SM-Mapped I/O",
      "content": "CUDA Green Contexts pin PCIe-saturated batch graphs to 64 SMs and carve 112 feed-idle SMs into fourteen 8-SM request lanes. Raising queue connections from 8 to 32 eliminates graph launch stalls, while SM-mapped pinned host reads/writes bypass shared DMA copy engines for <0.5 ms p99 latency.",
      "icon": "Activity"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## 1. The Three-Stage Bottleneck Cascade in Exact Tokenization

Every token-indexed subsystem in a modern LLM serving stack assumes bit-for-bit deterministic BPE IDs. Prefix-aware routers (`sgl-router`, `llm-d`, NVIDIA Dynamo), distributed KV stores (`LMCache`, `Mooncake`, vLLM Automatic Prefix Caching), API billing gateways, and disaggregated prefill schedulers all hash token-ID sequences directly. Even when KV cache hit rates reach 96% on 77K-token prompts (as reported in DeepSeek's October 2026 production cluster processing 155 trillion tokens/day, roughly 7.2 GB/s single-pass or 36 GB/s across five stack hops), the tokenizer still sits on the unbypassable critical path before any KV lookup can start.

Moving that workload off host CPUs onto GPUs fails unless you solve three coupled bottlenecks in order:

1. **The Warp-Instruction and Divergence Wall (CPU vs. Prior GPU Kernels):**
   On a dual-socket 128-core AMD EPYC 7763 (Zen 3, 8 DDR4-3200 channels/socket) server, Python-bound libraries (`Hugging Face tokenizers 0.22.2`, `tiktoken`) stall under **0.15 GB/s**. Fast table-driven CPU engines (`Gigatoken 0.10.0`) eliminate backtracking regexes but probe megabyte tables across host DRAM, moving **~10 B of DRAM traffic per input byte** in a single 128-thread call (plateauing at **15.3-19.3 GB/s**). Splitting into 128 independent single-threaded processes avoids shared-buffer contention and reaches **24.1 GB/s** (`DeepSeek-V4.1-Flash`) to **35.9 GB/s** (`Llama-3.1`), yet replicates unbounded per-worker word caches across all 128 processes, consuming **47 to 69.4 GB** of anonymous RSS memory (40-80 B per distinct unseen word).

   Porting exact BPE naively to a GPU hits an even worse wall. The prior exact GPU kernel (`TokTier`, `arXiv:2607.29678`) keeps regex semantics exact, yet materializes 32-bit code points and offsets per character (38% of runtime, **62.8 DRAM B/input B**) and assigns every short piece to one thread in a shared warp. On an RTX 5090 (192 MiB OpenWebText batch), it issues **43.3 warp instructions/B** and moves **103 DRAM B/B** (108 DRAM B/B on GH200), stalling at **7.48 GB/s** (RTX 5090), **7.46 GB/s** (GH200), and **7.67 GB/s** (H200). Despite a 2.6x spread in device memory bandwidth, lockstep merge loops leave only **4.5 of 32 warp threads active** on average while early-finishing vocabulary hits wait on the longest miss chain.

2. **The Host Data-Plane Wall:**
   Once a GPU kernel drops into a single-digit instruction budget per byte and outruns 100 GB/s, the PCIe bus and host memory controller become the ceiling. Moving UTF-8 input to the device and 32-bit token IDs back to pinned host memory transfers $b \approx 1.86\text{ B}$ per input byte (~4.6 bytes/token on web text adds ~0.86 B/B of 4-byte IDs). Any unpinned OS page-cache copy adds 1.7 to 3.9 B/B of extra host DRAM reads and writes.

3. **Intra-GPU Tail Interference:**
   Co-locating 4 KiB online prompts with 192 MiB bulk batch CUDA graphs inside one GPU exposes three unpartitioned hardware queues: SM occupancy, work-queue connections, and asynchronous DMA copy engines.

## 2. Roofline Model and Natural-Text Skew

A GH200 sustains **0.80 tera warp instructions/s** in integer microbenchmarks (where one warp instruction issues across 32 threads). On the input-byte roofline, clearing **100 GB/s** caps the entire kernel pipeline at roughly **8 warp instructions per input byte**:

$$\text{Budget}_{\text{inst/B}} \leq \frac{0.80 \times 10^{12}\ \text{warp inst/s}}{100 \times 10^9\ \text{B/s}} = 8.0\ \text{warp inst/B}$$

The prior GPU kernel spends **19.6 warp instructions/B** on the short-piece lookup-and-merge stage alone, more than double the budget for the entire tokenizer.

**SieveTok** (`arXiv:2612.28884v1`, Zhenyu Zhang and Zhichao Cao, Arizona State University, December 17, 2026) breaks this budget using two empirical distributions measured across 192 MiB FineWeb and OpenWebText batches (~40M regex pieces, 5.0 B mean piece length):

- **~94% single-token vocabulary hits:** Within 1 percentage point across `Llama-3.1`, `DeepSeek-V4.1-Flash`, and `Kimi K3`, 94% of pre-tokenized pieces already exist as single entries in the 128K-164K vocabulary, and **84%** of all pieces are $\le 8\text{ B}$ (fitting inside one 64-bit general-purpose register).
- **76-79% intra-batch miss duplication:** The remaining ~6% misses are short (median 8 B, p95 13 B; median 6 merges, p95 10-11 merges), and **76-79%** duplicate an earlier miss inside the same 192 MiB batch. Deduplicating misses per batch in bounded scratch memory leaves **fewer than 1.5%** of pieces needing unique short merges.

| Pipeline Stage (192 MiB OpenWebText, GH200, Llama-3.1) | Target Budget (warp inst/B) | Measured (warp inst/B) | Issue Ceiling Util. | DRAM Traffic (B/input B) | Kernel Time (ms) | Time Share |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Stage 1: Bit-Parallel Pre-Tokenizer | 3.50 | **1.41** | 67% | 1.71 | 0.53 | 23% |
| Stage 2+3: L2 Vocabulary Sieve + CAS Dedup | 1.50 | **2.40** | 83% | 3.24 | 0.74 | 32% |
| Stage 4a: Length-Grouped Merges ($\le 128\text{ B}$) | 1.50 | **0.76** | 47% | 0.44 | 0.41 | 18% |
| Stage 4b: Parallel Long Pieces ($>128\text{ B}$) | -- | **0.004** | -- | 0.001 | 0.28 | 12% |
| Stage 5: Coalesced Tile-Scan Emission | 1.00 | **0.74** | 59% | 2.78 | 0.32 | 14% |
| Bookkeeping Reserve (folded above) | 1.50 | -- | -- | -- | -- | -- |
| **Total Whole Batch (CUDA Graph Replay)** | **9.00** | **5.31** | **74%** | **8.17** | **1.81** (2.29 summed) | **100%** |

On RTX 5090 and RTX PRO 6000 Blackwell cards, the exact same 192 MiB batch drops to **5.22 warp instructions/B** (`1.29` pre-tokenizer + `2.35` sieve/dedup + `0.89` merges + `0.69` emission) and **6.1 DRAM B/input B**, completing graph replay in **1.36 ms** (RTX 5090) and **1.52 ms** (RTX PRO 6000) versus **24.9 ms** and **27.0 ms** for the prior exact GPU kernel.

```
INPUT-BYTE ROOFLINE (RTX 5090 & GH200)
Kernel Rate K (GB/s)
 200 |                                          * SieveTok RTX 5090: 145.6 GB/s (5.2 inst/B, 6.1 DRAM B/B)
 100 |                * SieveTok GH200: 100.9 GB/s (5.31 inst/B, 8.17 DRAM B/B, <25% HBM BW)
  40 |    [Host CPU 128-core per-core pool ceiling: 24-42 GB/s, 7-10 DRAM B/B]
  10 |  * Prior Exact GPU Kernel: 7.46-7.67 GB/s (42.2-43.3 inst/B, 103-108 DRAM B/B)
     +---------------------------------------------------------------------------
       1      5       10      20              40      50  Warp Instructions / Byte
```

The cleanest hardware confirmation of this roofline comes from comparing **GH200** against **H200**. Both chips share identical clocks and integer issue rates (~7,970-7,983 G dependent integer steps/s), while H200 delivers **+17.5% higher HBM bandwidth** (4,472 GB/s vs 3,806 GB/s). SieveTok speeds up by only **+3.3%** (`100.9` to `104.2 GB/s`), proving that exact GPU tokenization tracks SM integer instruction-issue rate rather than memory bandwidth.

## 3. Five-Stage Stateless GPU Engine Architecture

SieveTok executes all five stages inside a single pre-captured CUDA graph per batch-size class over pre-allocated scratch buffers (~33 B per batch byte, or ~13 GiB across two 192 MiB alternating pipelines), holding zero state across batches.

### Stage 1: Bit-Parallel Pre-Tokenization and Seam Reconciliation

Inspired by SIMD JSON lexing (`simdjson`), each thread loads **32 to 64 UTF-8 bytes** into registers across **16 KiB tiles** and builds 1-bit character-class masks using bitwise shifts, boolean algebra, and a compact lookup table for non-ASCII UTF-8 bytes. Chained regex rules such as `DeepSeek-V4.1-Flash`'s three sequential split patterns fuse into one bitwise pass. For `Kimi K3`'s regex that absorbs trailing combining and numeral marks leftward, SieveTok bounds look-behind walks at **1,024 UTF-8 steps**; if a pathological input exceeds 1,024 steps or contains malformed UTF-8, a per-request fault bit routes only that request to CPU fallback while keeping all co-batched requests exact.

Because cutting text into 16 KiB tiles could break digit triples (e.g., `\p{N}{1,3}`) or trailing-space rules across tile edges, each tile emits a compact boundary summary containing edge character classes, the digit-run length modulo 3, and pending trailing-space cuts. Combining adjacent summaries is associative, so a single-pass **decoupled look-back** parallel prefix scan reconciles every tile boundary identically to a sequential regex scan. When online requests share a gathered batch, a **request-start bitmap** forces the pre-tokenizer to terminate the active piece and reset cross-byte run state at every request seam.

### Stage 2: Offline-Verified L2 Vocabulary Sieve (Fast Path)

BPE families follow two distinct encoding rules:
- **Hit-terminating families** (`Llama-3.1`, `GLM-5.3-Flash`, `Kimi K3`): immediately emit a single token ID if the full regex piece appears in the vocabulary.
- **Merge-all families** (`GPT-2`, `Qwen3`, `DeepSeek-V4.1-Flash`): initialize every piece as raw UTF-8 bytes and greedily merge the lowest-rank adjacent pair left-to-right. On a vocabulary entry `ABC`, if pair `BC` has lower rank than `AB` and `A+BC` is absent from the merge table, greedy merging splits `ABC` into two tokens instead of returning the single entry `ABC`.

SieveTok eliminates blind lookup errors on merge-all families without runtime overhead by running a **static offline fixed-point verifier** over every vocabulary entry at table build time. Whether a piece survives greedy byte merging depends solely on the vocabulary and merge ranks, never on surrounding text. Any entry that fails to reconstruct itself from raw bytes is omitted from the sieve and forced down the slow path. Across all tested merge-all vocabularies, every regular text entry except `GPT-2`'s unused `<|endoftext|>` token proved to be a byte-merge fixed point.

To avoid pointer chasing on variable-length strings, SieveTok packs pieces up to 8 bytes into **64-bit integer keys** and 9 to 16 byte pieces into **128-bit integer keys**, probing flat open-addressed hash tables directly in registers (plus a tiny overflow table for $>16\text{ B}$ hits). For `Llama-3.1`, the **5.4 MB sieve** and **8.4 MB merge table** (**13.8 MB total**) remain resident in GPU L2 cache on every tested card except the 6 MiB-L2 A40. Comparing on-chip alternatives on Hopper confirmed L2's edge: L2 lookups finish a 192 MiB batch in **0.50 ms**, beating shared-memory hot caching (**0.60 ms**), thread-block cluster distributed shared memory (**0.74 ms**), and Tensor-Core matching (**2.5x slower** per query).

### Stages 3 & 4: Stateless CAS Deduplication and Even-Parity Parallel Merges

Pieces missing the L2 sieve (~6%) hash into a per-batch scratch table cleared before every graph launch. The first thread claiming a distinct $\le 128\text{ B}$ miss writes a 28-bit input offset key (capping batch capacity at $2^{28} - 4\text{ KiB}$) via `atomicCAS` with up to 64 linear probes; duplicate misses verify byte equality and record the representative's offset. Unique representatives then bin by byte length so threads inside a warp execute similar merge counts together with minimal SIMT divergence.

Pieces longer than 128 bytes (tens per 192 MiB batch, plus adversarial runs of spaces or unpunctuated CJK) risk stalling an entire warp if merged serially. SieveTok parallelizes each merge round across a piece using an **even-parity run invariant**: non-overlapping minimum-rank candidate pairs commute, while overlapping candidates occur exclusively inside homogeneous runs of identical tokens (e.g., `a a a a`). Leftmost-first BPE merges a candidate pair if and only if an **even number of consecutive candidates** precedes it:

```cpp
// Parallel BPE merge round inside a 16,384-position window (Stage 4b)
// cand_mask[i] = 1 iff rank(tok[i], tok[i+1]) == min_rank_in_piece
uint32_t nearest_non_cand = scan_max_left(cand_mask ? -1 : pos);
uint32_t run_len = pos - nearest_non_cand - 1;
bool do_merge = cand_mask[pos] && ((run_len & 1) == 0);
```

One prefix scan locates each position's nearest non-candidate to the left to resolve run parity in closed form; a second prefix scan compacts surviving tokens. Pieces from **129 B to 1 KiB** run one warp per piece (removing this tier drops overall throughput by **22-25%**), while **$>1\text{ KiB}$** outliers execute across **16,384-position windows** with a thread block per piece on a side stream, adding only **4 to 6 µs/KiB** (`0.45 ms` on RTX 5090 and `0.71 ms` on GH200 for a 126 KiB outlier injected into a 32 MiB batch).

### Stage 5: Coalesced Tile-Scan Emission

Output compaction consumes **35%** of kernel runtime in `TokTier` (6.7 ms on RTX 5090) due to per-token serialization. Exploiting the BPE invariant that UTF-8 text emits at most one token per byte, each piece writes its output tokens and token count directly at its input byte offset in scratch memory. Stage 5 copies duplicate-miss results from representatives, computes tile offsets via an exclusive scan on HBM devices (or fuses the scan directly into the write kernel via decoupled look-back on GDDR7 cards, worth **+7%** on RTX PRO 6000), and emits 32-bit token IDs with coalesced global stores and zero per-token atomics.

:::interactive chart
{
  "title": "Single-GPU Kernel Throughput Across 7 GPUs: Prior Exact GPU Kernel vs SieveTok (GB/s)",
  "description": "Measured single-GPU CUDA graph replay throughput (GB/s of UTF-8 input) on 192 MiB OpenWebText batches with Llama-3.1 vocabulary (Table S5 of arXiv:2612.28884v1).",
  "type": "bar",
  "xKey": "gpu",
  "series": [
    { "name": "Prior Exact GPU Kernel (TokTier)", "dataKey": "prior_gpu" },
    { "name": "SieveTok (GB/s)", "dataKey": "sievetok" }
  ],
  "data": [
    { "gpu": "RTX 5090", "prior_gpu": 7.48, "sievetok": 145.6 },
    { "gpu": "RTX PRO 6000", "prior_gpu": 6.78, "sievetok": 126.3 },
    { "gpu": "H200", "prior_gpu": 7.67, "sievetok": 104.2 },
    { "gpu": "GH200", "prior_gpu": 7.46, "sievetok": 100.9 },
    { "gpu": "RTX 4090", "prior_gpu": 5.28, "sievetok": 90.2 },
    { "gpu": "A100-40GB", "prior_gpu": 3.34, "sievetok": 50.0 },
    { "gpu": "A40", "prior_gpu": 2.33, "sievetok": 40.5 }
  ]
}
:::

## 4. Multi-GPU Host Data Plane and Feed-Idle SM Harvesting

Across a multi-GPU server, aggregate tokenization throughput $B_{\mathrm{server}}$ is bounded by PCIe switch uplinks $R_u$ and total host DRAM DMA bandwidth $B_{\mathrm{host}}$ divided by the host byte-amplification factor $b$:

$$B_{\mathrm{server}} \leq \min\left(\sum_{\mathrm{uplinks}\ u} R_u,\; \frac{B_{\mathrm{host}}}{b}\right)$$

With inputs and 32-bit outputs staged directly in NUMA-pinned memory (`pinned -> pinned`), $b \approx 1.86$ (`1.0 B` H2D input + `~0.86 B` D2H token IDs); keeping token IDs on GPU for downstream embedding or prefill kernels (`pinned -> GPU`) sets $b = 1.0$. Even on coherent NVLink-C2C systems (`GH200`), staging inputs into HBM (**103.3 GB/s**) beats direct zero-copy host reads (**79.8 GB/s**, -23%) because Stages 1, 2, and 3 re-read the input bytes three times across the chip.

Each GPU worker alternates two CUDA graph pipelines so H2D input copies, kernel execution, and D2H ID copies overlap. A subtle stream-ordering trap appears here: Pipeline A cannot seal its output or launch its next batch until the host reads Pipeline A's tiny completion-metadata block (output token count). Returning that metadata on Pipeline A's own stream stalls Pipeline A's next graph launch behind Pipeline B's multi-megabyte D2H copy holding the copy engine. Moving metadata D2H onto a **dedicated stream** boosts single-GPU PCIe throughput by **21%** (`48.3` vs `39.9 GB/s` on S3).

### Harvesting Feed-Idle SMs with Three-Layer Isolation

On a PCIe 5.0 x16 server GPU (`N = 188` SMs on RTX PRO 6000 SE/WS), two-pipeline kernel throughput ($T \approx 139\text{ GB/s}$) outpaces the host-to-host link ceiling ($F \approx 44.9\text{ GB/s}$) by roughly 3x. The number of SMs needed to saturate the link (`N_thr`) and the maximum count of $k$-SM online request lanes (`n_req`) are governed by:

$$N_{\mathrm{thr}} = \min\left(N,\; \left\lceil\frac{NF}{T}(1 + \delta)\right\rceil\right),\qquad n_{\mathrm{req}} \leq \left\lfloor\frac{N - N_{\mathrm{thr}}}{k}\right\rfloor$$

Here $\delta \leq 0.025$ captures minor link/cache interference from active lanes. Plugging in $N = 188$, $F = 44.9$, and $T = 139$ yields $N_{\mathrm{thr}} = 61\text{ SMs}$. Respecting **CUDA Green Context** 8-SM allocation granularity ($k = 8$), SieveTok assigns **64 SMs** to the bulk batch lane and harvests **112 of the remaining 124 SMs** (leaving 12 ungrouped) into **14 stateless 8-SM request lanes**.

Partitioning SMs alone fails to protect P99 latency beside 192 MiB batch graphs. SieveTok's ablations isolate three distinct hardware bottlenecks:

| Isolation Layer Removed (188-SM RTX PRO 6000 SE, 4 KiB Online Requests Beside Batch) | Failure Mechanism | Measured 4 KiB Latency Impact |
| :--- | :--- | :--- |
| **1. No SM Partitioning** (even on highest-priority CUDA streams) | Stream priority only orders pending launches; running batch blocks never preempt | 4 KiB P99 rises **3.4-4.1x** (`0.99 ms` PCIe / `1.71 ms` on-GPU vs `0.21-0.29 ms` partitioned) |
| **2. Default 8 Work-Queue Connections** | Request launches serialize behind multi-ms 192 MiB batch graphs | Arrival P99 spikes to **4.1-6.3 ms** (max **~250 ms**, dropping requests); raising to **32 connections** cuts P99 to **360-375 µs** |
| **3. Shared DMA Copy Engines** | 4 KiB H2D/D2H transfers queue behind multi-MB batch DMA copies | Service P99 reaches **10.9 ms**; **direct SM-mapped pinned host I/O** cuts P99 to **0.33-0.35 ms** |

Because UTF-8 byte length (after any NFC normalization) upper-bounds the BPE token count, requests $\le 64\text{ KiB}$ bypass batching windows, run immediately on the next idle 8-SM lane, and write token IDs, token count, and fault flag back over PCIe in a single host synchronization. Prompts $>64\text{ KiB}$ or overflow bursts gather over window $W$ onto the 64-SM seam-isolated batch lane.

## 5. Production Telemetry & Empirical Benchmarks

### Family Generality & Bit-for-Bit Verification

SieveTok verified **zero token-ID mismatches** against `Hugging Face tokenizers 0.22.2` across all six production BPE families on OpenWebText (`11.9 GB`) and `1.03 TB` of FineWeb (`1.35 x 10^12` tokens across 5,389 batches per family, tested with deduplication both on and off), plus `1.67 x 10^7` gathered seam-isolated pre-tokenizer requests and `4.56 x 10^6` full-engine gathered requests.

| Tokenizer Family | BPE Rule | SieveTok Kernel Rate $K$ (GB/s, RTX PRO 6000 SE) | 1 MiB Prompt p50 (µs) | Gigatoken 128-Core 1-Call (GB/s) | HF `0.22.2` 128T (GB/s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **DeepSeek-V4.1-Flash** | Merge-all (3-split) | **121.9** | **201** | 15.3 | 0.025 |
| **GLM-5.3-Flash** | Hit-terminating | **125.4** | **203** | 14.6 | 0.052 |
| **Kimi K3** | Hit-term + mark-absorb | **134.7** (RTX 5090) | **257** | Fails (`0.10.0`) | 0.038 |
| **Qwen3** | Merge-all + host NFC | **125.2** | **336** | 14.9 | 0.027 |
| **Llama-3.1** | Hit-terminating | **126.3** | **202** | 16.9 | 0.047 |
| **GPT-2** | Merge-all | **120.9** | **209** | 16.4 | 0.025 |

### Multi-GPU Server Scaling, SGLang 1.0.0 TTFT, and Bimodal Capacity

Across multi-GPU nodes serving `DeepSeek-V4.1-Flash` on OpenWebText, topology controls verify every term of the host data-plane equation:

| Server Configuration | Contract | 1 GPU (GB/s) | 4 GPUs (GB/s) | 8 GPUs (GB/s) | Key Scaling Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S1: 8x RTX PRO 6000 WS** (12/12 DDR5 ch., 659 GB/s DMA) | `pinned -> pinned` | 48.1 | 188.3 | **326.1** (burst) / **194.8** (cont.) | 42-71B tok/s; **8.1-13.5x** 128-core CPU node |
| **S4: 8x RTX 5090** (12/12 DDR5 ch., 656 GB/s DMA) | `pinned -> pinned` | 43.9 | -- | **336.4** | Dedicated PCIe 5.0 x16 per card |
| **S2: 8x RTX PRO 6000 WS** (8/12 DDR5 ch., 363 GB/s DMA) | `pinned -> pinned` | 45.4 | -- | **221.6** | Under-populated host memory channels cap scaling |
| **S5: 8x RTX PRO 6000 SE** (4 Gen5 switches, 2 cards/sw) | `pinned -> pinned` | 45.6 | 177.0 | **198.2** | Shared PCIe switch uplinks saturate at 4 cards |
| **S1: 8x RTX PRO 6000 WS** (`b = 1.0`) | `pinned -> GPU` | 56.7 | 226.2 | **449.5** (burst) / **377.6** (cont.) | Energy: **4-5 J/GB** vs **13-25 J/GB** on 128c CPU |
| **G1: 4x GH200** (NVLink-C2C, `b = 1.0`) | `pinned -> GPU` | 100.9 | **406.8** | -- | Scales linearly with per-superchip LPDDR5X |

In live serving benchmarks:
- **Co-resident bimodal capacity:** On a single S1 GPU, fourteen 8-SM lanes sustain **37,898-40,390 req/s** of 4 KiB prompts at **470-591 µs arrival P99** alongside a **49.3-50.8 GB/s** batch stream (97-100% of solo 64-SM rate). On a mixed 4 KiB to 1 MiB stream (`<=1 ms` short / `<=10 ms` long SLO), dual-path routing lifts single-GPU goodput **4x** over single-window batching (`24 GB/s` vs `6 GB/s`) and reaches **165.0 GB/s** across eight cards (**6.6x** a 128-core DeepSeek CPU worker pool).
- **Single-request size crossover (S3 RTX PRO 6000 SE):** At **4 KiB**, one warm Zen 5 `Gigatoken` thread finishes faster (**27 µs** p50 vs **73 µs** whole-GPU or **223 µs** co-resident 8-SM lane). At **64 KiB**, a co-resident 8-SM lane matches the warm CPU thread (**228 µs** vs **219 µs**), and by **1 MiB**, the co-resident GPU lane overtakes CPU threads by **4.9-10x** (**0.55 ms** vs **2.69 ms** warm / **5.75 ms** cold / **296 ms** HF).
- **SGLang 1.0.0 integration (RTX 5090):** Replacing SGLang's synchronous HF tokenizer in-process (adding 0.8-0.9 GB VRAM for a 4 MiB cap) cuts unloaded `Qwen3-8B` 32K cached-prefix median TTFT from **46.2-48.0 ms** down to **25.2-25.4 ms** (`0.70 ms` tokenize). Under open-loop **40 req/s** arrivals on `Qwen3-1.7B` with 32K cached prefixes, SGLang's single HF `TokenizerManager` thread pegs at 98% CPU and collapses to **1,634 ms P50 / 9,154 ms P99 TTFT**, whereas SieveTok holds **29.8 ms P50 / 60.3 ms P99 TTFT** with zero persistent word cache.

## 6. Architectural Dilemmas and Production Rules of Thumb

SieveTok exposes four concrete engineering boundaries for teams deploying tokenization in production:

1. **Respect the 64 KiB CPU/GPU crossover when you have spare host cores.** If your inference node has idle Zen 4/Zen 5 cores and can tolerate bounded CPU cache churn, keep sub-64 KiB prompts on a fast CPU tokenizer (`27 µs` warm at 4 KiB) and route $\ge 64\text{ KiB}$ contexts and bulk corpus shards to GPU. Only move sub-64 KiB turns onto Green-Context 8-SM lanes when you want stateless bounded memory, zero CPU core contention, or dedicated hardware isolation from noisy neighbors.
2. **Expect SM harvesting to vanish on coherent NVLink-C2C superchips.** Feed-idle SM harvesting relies on $F \ll T$ (`45 GB/s` PCIe vs `139 GB/s` kernel). On Grace Hopper (`G1`), NVLink-C2C delivers `88.8 GB/s` pinned-to-pinned (`100.9 GB/s` on-GPU), pushing $N_{\mathrm{thr}} \to N$. Every SM assigned to a request lane on NVLink-C2C subtracts proportionally from batch throughput.
3. **Budget for multi-minute host DMA saturation on PCIe multi-GPU boxes.** In 14-minute burst tests (0.85 s bursts at 24% duty), 8x RTX PRO 6000 WS (`S1`) holds **337.4 GB/s** without decay. Under continuous multi-minute queue saturation, however, host-to-host rate drops after ~75 seconds from **349.6 GB/s** to **194.8 GB/s** (`360-380 GB/s` aggregate H2D+D2H DMA), with four cards already saturating the host ceiling while GPU clocks and thermal flags stay nominal. Provision multi-card ingress servers around the continuous host DMA floor rather than short-burst peak numbers.
4. **Watch out for adversarial unpunctuated spans.** Because SieveTok's L2 sieve targets short regex pieces, inputs dominated by unbroken runs of spaces or unpunctuated CJK text bypass Stage 2 completely and fall back to Stage 4's long-piece merger at **0.4-0.7 GB/s**. Always pair the GPU runtime with request-length caps and admission timeouts on untrusted text streams.

The core lesson for inference infrastructure teams is clear: **stop treating tokenization as free CPU glue**. On long-context, prefix-cached serving clusters, a single un-isolated CPU tokenizer thread turns a 25 ms prefill into a 9-second tail cliff, while fixing warp divergence and PCIe feeding lets one GPU server tokenize 42 to 71 billion tokens per second without keeping a single cross-batch cache entry in RAM.
:::

---

### Sources
- Primary Research Paper (SieveTok): [arXiv:2612.28884](https://arxiv.org/abs/2612.28884)
- Full Technical HTML Preprint: [arXiv HTML 2612.28884v1](https://arxiv.org/html/2612.28884v1)
- Prior Exact GPU Tokenizer Baseline (TokTier): [arXiv:2607.29678](https://arxiv.org/abs/2607.29678)
- Fast CPU BPE Baseline (Gigatoken): [github.com/marcelroed/gigatoken](https://github.com/marcelroed/gigatoken)
- NVIDIA CUDA Green Contexts Driver API: [docs.nvidia.com/cuda/cuda-driver-api](https://docs.nvidia.com/cuda/cuda-driver-api/group__CUDA__GREEN__CONTEXTS.html)
- Hugging Face Reference Tokenizers: [github.com/huggingface/tokenizers](https://github.com/huggingface/tokenizers)
