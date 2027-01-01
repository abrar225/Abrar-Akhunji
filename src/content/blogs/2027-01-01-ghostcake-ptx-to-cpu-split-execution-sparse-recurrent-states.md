---
title: "GhostCake: PTX-to-CPU Split Execution for Bit-Exact Sparse Recurrent State Offloading"
seoTitle: "GhostCake: PTX-to-CPU Offloading for Sparse States"
seoDescription: "GhostCake compiles PTX kernels to bit-exact CPU updates for sparse recurrent states, lifting SDM-7B to 4.55x decode throughput and 7.55x goodput."
date: "2027-01-01"
description: "Sparse linear attention models like SDM-7B store 4.30 GB per request in fixed tables yet touch only 8.4 MB (0.20%) per token. GhostCake compiles each model's PTX kernel into bit-exact AVX2 C++ CPU updates inside one CUDA graph, lifting RTX 4090 decoding throughput to 4.55x and 25 ms queueing goodput to 7.55x (8.04x at 50 ms)."
tags: ["Offloading", "PTX", "CUDA", "Linear Attention", "Inference", "Systems Engineering", "SGLang"]
author: "Abrar Akhunji"
heroImage: "/images/blog/ghostcake-ptx-to-cpu-split-execution-sparse-recurrent-states/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["sluicekv-coordinating-kv-cache-io-gpu-admission", "isoexec-bitwise-identical-training-inference-llm-rl"]
faq:
  - question: "Why do standard KV-cache offloading engines fail on Sparse Delta Memory (SDM) and sparse linear attention?"
    answer: "KV-cache offloading assumes three traits: cached entries are append-only, each token reads many entries, and every model shares one attention operator. Sparse recurrent states break all three. SDM-7B holds a 4.30 GB table per request, mutates 4.2 MB of existing rows in place per token (8.4 MB total read plus write, or 0.20% of state), and ships a custom GPU kernel. Copying rows over PCIe doubles link traffic, and PyTorch CPU loops run slower than PCIe copying while altering 84% of FP32 outputs."
  - question: "How does GhostCake guarantee bit-exact parity between GPU and CPU state updates?"
    answer: "GhostCake intercepts the compiled PTX kernel at a small launch, executes every lane symbolically into a per-stream expression graph capturing exact operation order, fused multiply-adds, and rounding points, then emits AVX2 C++ kernels compiled with FMA and automatic contraction disabled. On one EPYC 7C13 core, offline codegen takes 699 ms for SDM, 398 ms for NSD, and 485 ms for base RAM-Net. Every generated variant is verified bit for bit against the live GPU kernel before serving."
  - question: "How much throughput and serving goodput does GhostCake gain on consumer and datacenter GPUs?"
    answer: "On an RTX 4090 (24 GB) with SDM-7B, full-GPU execution fits 2 requests in 17.91 ms; adding 8 host requests lifts GhostCake to 4.55x decoding throughput at 19.69 ms (copying rows gets 4.00x at 22.45 ms) and 7.55x queueing goodput at a 25 ms token target (8.04x at 50 ms). On SDM-1.4B (13 GPU slots), adding 24 host requests reaches 2.20x throughput at 7.04 ms (copying rows gets 1.53x at 10.15 ms). On a 96 GB H20, SDM-7B hits 1.53x throughput (18+32) and 1.42x 50 ms goodput, while SDM-1.4B drops to 1.01x goodput because prompts dominate GPU time."
  - question: "When does GhostCake refuse to offload or lose throughput?"
    answer: "GhostCake rejects dense linear attention models where every token mutates the full state. In evaluations, MoM-1.3B (touches 60% of state per token) drops to 0.71x and dense GLA drops to 0.83x under offloading. High-capacity GPUs also shrink gains because more states fit natively in VRAM. On a 96 GB H20, SDM-1.4B fits 60 GPU states and sees only 1.10x steady throughput and 1.01x 50 ms goodput."
---

:::eli5
*Written by Abrar Akhunji*

Think of a large kitchen working from a massive binder of customer files. Each binder weighs 4.3 gigabytes on the desk, even though every chef only reads and scribbles on two sticky notes per minute.

If your kitchen desk (GPU VRAM) only fits two binders, ten chefs stand idle waiting for counter space. Every time the oven ticks, you still pay full electricity and rent for a kitchen that is only cooking two meals. Moving the extra binders onto a nearby filing cabinet (CPU host RAM) sounds obvious.

Old offloading tools built for append-only KV caches handle that filing cabinet badly. They yank the sticky notes off the binder, carry them across the hallway (PCIe) to the GPU, scribble on them, and carry them all the way back. Worse, if you try asking a clerk at the filing cabinet to do the scribbling using a handwritten Python recipe, tiny rounding mistakes snowball over hundreds of tokens until the chef writes a completely different answer depending on which room held the binder.

**GhostCake** puts a fast clerk right beside the filing cabinet and compiles the chef's exact machine instructions (PTX) into an identical CPU checklist.

```text
OFFLOADING A 4.30 GB SPARSE STATE (SDM-7B on RTX 4090, 24 GB VRAM)
===========================================================================

1. Full GPU Only (baseline)
   VRAM: [ State 1 ][ State 2 ]  <-- Full! 17.91 ms/step (97% fixed cost)
   Extra users sit in queue: 0.156 req/s goodput at 50 ms target

2. Copy Rows Over PCIe (classic KV-cache offloading)
   Host RAM --(4.2 MB read)--> PCIe --(GPU kernel)--> (4.2 MB write)--> Host
   Doubles link traffic on every token; collides with new prompt loads
   SDM-1.4B: 1.53x decode (10.15 ms) | 0.76x goodput at 16 ms target

3. GhostCake (In-place AVX2 CPU updates, PTX-compiled exact bits)
   GPU runs embeddings/FFN/layers in 1 single batch inside a CUDA graph
   GPU rings pinned host flag --> Pinned CPU threads update rows in place
   Output returned FIRST (0.6 ms); deferred row writes hide behind 3 layers
   SDM-7B (1+8): 4.55x decode (19.69 ms) | 7.55x goodput @ 25 ms (8.04x @ 50 ms)
```

One rule explains the entire system: when a request holds 4.30 GB of state and only touches 8.4 MB per token (`0.20%`), never haul the binder to the GPU. Send the two numbers to the CPU, let the CPU return the exact bit-identical answer first, and finish writing the updated row while the GPU runs the next three transformer layers.
:::

:::interactive concept
{
  "title": "GhostCake Lifecycle: From PTX Kernel to Split Decode Step",
  "steps": [
    {
      "label": "Stage 01: PTX Trace",
      "title": "Symbolic Execution to Expression Graph",
      "content": "At install time, GhostCake intercepts the compiled GPU PTX kernel at a small launch, marks state rows, weights, and indices as symbolic, and records every FMA, rounding boundary, and control mask into a per-stream DAG. Offline codegen takes 699 ms (SDM), 398 ms (NSD), or 485 ms (base RAM-Net) on one EPYC 7C13 core.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Bit-Exact Codegen",
      "title": "Output-First Split AVX2 C++ Emission",
      "content": "The compiler slices output dependencies ahead of deferred writes, emits AVX2 + FMA C++ with automatic FP contraction disabled, and checks every loop variant bit for bit against the live GPU kernel. Up to 6 nondominated variants stay in one binary; load-time calibration picks the fastest per batch size.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Prompt Ring",
      "title": "3-Stage Single-Layer GPU Buffers",
      "content": "New host-tier requests cannot reserve a full 4.30 GB GPU slot during prefill. GhostCake cycles 3 single-layer GPU buffers (1.6 GB total for SDM-7B, 0.8 GB for SDM-1.4B): load M_0 for layer L+1, run prompt on layer L, and drain layer L-1's final state back to NUMA-local huge-page host RAM.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Graph Handover",
      "title": "Single CUDA Graph & Mapped Flag Polling",
      "content": "All GPU and host requests share one decode batch inside a captured CUDA graph using fixed-address slot tables. At each memory layer, the GPU flips a monotonically counted flag in mapped host memory. Pinned CPU threads finish disjoint column slices (outputs first), then defer writes behind the next 3 ordinary layers.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "RTX 4090 Decoding Throughput Multiplier vs Full-GPU Baseline",
  "description": "Steady decoding speedup over full-GPU execution (1.0x) on RTX 4090 (24 GB, EPYC 7C13, 25 GB/s link) from Section 6.2 of arXiv:2612.47987.",
  "type": "bar",
  "xKey": "model",
  "series": [
    { "name": "Two Batches (NEO-style)", "dataKey": "twobatch" },
    { "name": "Copy Rows (PCIe)", "dataKey": "copy" },
    { "name": "GhostCake (GPU-First)", "dataKey": "ghostcake" }
  ],
  "data": [
    { "model": "SDM-1.4B (12+24 vs 13)", "twobatch": 1.34, "copy": 1.53, "ghostcake": 2.20 },
    { "model": "SDM-7B (2+8 vs 2)", "twobatch": 2.43, "copy": 4.00, "ghostcake": 4.55 },
    { "model": "NSD-1.3B (5+12 vs 6)", "twobatch": 1.31, "copy": 2.40, "ghostcake": 2.47 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

### 1. Why Sparse Recurrent States Invert KV-Cache Offloading

Classic LLM offloading targets append-only key-value caches. Sparse linear attention models break every assumption those systems rely on. Table 1 of `arXiv:2612.47987` (Feiyang Wu, Zhuoran Li, Youwei Zhuo, submitted December 30, 2026) puts exact state size $S$ and per-token touched bytes $V$ side by side:

| Model Architecture | State Size $S$ (GB) | Grows w/ Len? | Read (MB/tok) | Mutated (MB/tok) | Total $V$ (MB/tok) | $V / S$ (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Full Attention (Llama-3-8B, 33K) | 4.30 | Yes | 4,300.0 | none | 4,300.0 | 100.00% |
| Sparse Attention (DeepSeek-V3.2, 33K) | 2.30 | Yes | 144.0 | none | 144.0 | 6.00% |
| **SDM-7B** (8 mem layers, 2 KB rows) | **4.30** | No | 4.2 | 4.2 | 8.4 | **0.20%** |
| **SDM-1.4B** (6 mem layers, 2 KB rows) | **1.60** | No | 1.6 | 1.6 | 3.1 | **0.20%** |
| **NSD-1.3B** (8 KiB session / 4 KiB base) | **3.20** | No | 0.8 | <= 0.8 | <= 1.6 | **0.05%** |
| **RAM-Net-1.3B** | **0.22** | No | 1.7 | 1.7 | 3.5 | **1.60%** |

Three hard workload shifts fall out of that table:
1. **Old rows mutate in place.** KV caches only append; SDM reads `4.2 MB` and overwrites `4.2 MB` per token (`8.4 MB` round-trip over PCIe if you pull rows to the GPU).
2. **Per-token working set is tiny and fixed.** Touching `0.05%` to `0.20%` of state means an x86-64 CPU computes the output dependency in sub-millisecond time while the GPU still runs dense projections and FFNs.
3. **Every model defines a custom GPU kernel.** There is no universal CPU operator equivalent to `flash_attn`. Writing a hand-ported PyTorch CPU fallback loses speed *and* corrupts floating-point parity: for SDM, a plain loop from source alters **45 outputs per million in BF16** and **84% in FP32**.

Even reversing only the sum order of 8 rows on trained `RAM-Net-340M` (64-token prompts) diverges logits on **all 55 prompts within 29 tokens**. Within 256 tokens, 13 of 33 greedy outputs diverge starting at token 6, and all 22 sampled outputs diverge starting at token 19 under fixed seeds.

---

### 2. The Offloading Breakeven Equation (Batch Five-Minute Rule)

A single decode step executing $g$ GPU-resident requests and $h$ host-resident requests takes:

$$T(g, h) = F + a(g + h) + s + h c$$

Here $F$ is the fixed per-step cost (reading weights, launching kernels), $a$ is incremental GPU compute per request, $s$ is the constant per-step CPU-GPU handover wait across all memory layers, and $c$ is the extra wait added per host request. When $G$ requests saturate GPU VRAM, each GPU slot amortizes $F / G$ of fixed cost. Adding a host request lifts throughput whenever its exposed marginal wait stays below that share:

$$c < \frac{F}{G}$$

On an RTX 4090 (24 GB VRAM), empirical measurements show how badly VRAM capacity starves compute:
- **SDM-1.4B:** Fits $G = 13$ requests in `5.60 ms` (`2,326 tok/s`) vs `4.28 ms` for 1 request. Linear fit gives $F = 4.95\text{ ms}$ (~`5.0 ms`, **89% of the full step**), so $F / G = 0.38\text{ ms/request}$.
- **SDM-7B:** Fits only $G = 2$ requests in `17.91 ms`, **97% fixed cost**.
- **SDM-1.4B on 96 GB H20:** Fits $G = 60$ requests, dropping fixed cost share to **51%** (where offloading headroom narrows fast).

In contrast, pulling rows over a PCIe link of bandwidth $B$ forces $c = V / B$ (plus host-GPU contention when new prompts prefill). On SDM-1.4B with host-in-place CPU updates on EPYC 7C13, one GPU request adds `0.05 ms` and one host request adds `0.06 ms`. On SDM-7B, they add `0.23 ms` and `0.22 ms`. In-place CPU work runs nearly as cheaply as on-GPU work at moderate host counts.

---

### 3. PTX-to-CPU Compiler: Bit-Exact Slicing and Verification

GhostCake's compiler (`1,930` lines of Python inside a `7,823`-line PyTorch/C++/CUDA library) never edits upstream model code. Given a compiled GPU PTX kernel and a short state descriptor (heads, rows, row size), it runs four phases:

1. **Symbolic PTX tracing.** Launches the kernel symbolically on a small shape. Row indices, weights, values, and state rows are symbolic expressions; lane IDs, dimensions, and in-block offsets are concrete integers. This emits a per-stream DAG recording exact operation order, `fma` instructions, and rounding boundaries (including subnormal/tiny-value flushes and `exp`/`rcp`/`div` intrinsics).
2. **Output-dependency slicing.** Splits the DAG into two phases: the minimum operations required to emit the GPU-visible layer output, and deferred row writebacks. Across 240 bit-identical SDM, 96 NSD, and 14 RAM-Net variants, omitting output slicing slows answer readiness by **`1.74x` to `2.19x`** when read and write rows are disjoint.
3. **Read-write overlap guard.** Within a token, any row both modified and read must receive its updated value before contributing to the output sum. At runtime, the CPU checks overlap per token: in SDM's example, only **3%** of read rows overlap with written rows, so 97% of tokens emit outputs immediately and defer all state writes.
4. **Coordinate search over safe loop transforms.** Varying column chunk size, row grouping, prefetching, and loop fusion without changing any scalar dependency order yields up to 6 nondominated AVX2 + FMA C++ variants per binary (`-ffp-contract=off` disables compiler reordering). Loop tuning alone adds `25%` to `36%` single-thread speedup on SDM (`0.64x` BF16, `0.75x` FP32) and `5%` to `9%` on NSD/RAM-Net.

Table 2 summarizes offline codegen times on a single EPYC 7C13 core (excluding PTX compilation, search, build, and calibration):

| Model Kernel | GPU Source | Special Ops | Scalar Temps | PTX / Expr Nodes | Codegen Time | Bit-Exact? |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| SDM | 1 Triton | `exp` | 1 scalar | 649 / 936 | 699 ms | Yes |
| NSD | 2 Triton | none | 0 | 387 / 567 | 398 ms | Yes |
| RAM-Net (base) | 1 CUDA | `exp, rcp` | 8 scalars | 708 / 190 | 485 ms | Yes |
| RAM-Net (mass) | 1 CUDA | `exp, rcp, div` | 17 + 1/row | n/r | n/r | Yes |

Before serving a single request, GhostCake runs every compiled variant against the live GPU kernel on random inputs and halts on a single-bit mismatch. It also explicitly refuses kernels with unrecognized PTX ops, data-dependent addresses, or dense linear attention layers (e.g., GLA).

---

### 4. Split Execution Inside One Captured CUDA Graph

Crossing back to Python or calling CUDA host callbacks (`cudaLaunchHostFunc`) adds heavy launch stalls (stretching steps `1.09x` on SDM-1.4B and `1.04x` on SDM-7B). GhostCake keeps all GPU and host requests in **one captured CUDA graph** using three primitives:

- **Fixed-address slots + indirection tables.** Every request owns a static slot address for its lifetime on its assigned tier (NUMA-local huge-page host slabs pre-allocated to prevent page faults). Arrivals and completions only update small GPU indirection tables, avoiding graph recapture.
- **Mapped-flag polling with monotonic sequence counters.** Each memory layer owns a pinned host control block carrying a monotonic step counter. GPU writes layer messages, bumps the counter, runs its own GPU-tier state updates, and hits a lightweight spin-poll kernel waiting on the CPU completion flag only if host outputs remain unfinished.
- **Disjoint column sharding across pinned CPU threads.** Worker threads own non-overlapping contiguous column slices per head, eliminating lock contention on state updates. When `host_reqs < num_threads`, one request splits across threads by column.

```cpp
// Conceptual split-execution handover inside GhostCake's single CUDA graph.
// Mapped pinned host control block prevents cross-step races across 6-8 mem layers.

struct LayerControlBlock {
    std::atomic<uint64_t> gpu_launch_seq;   // bumped by GPU after writing msgs
    std::atomic<uint64_t> cpu_output_seq;   // bumped once ALL output slices ready
    std::atomic<uint64_t> cpu_write_seq;    // bumped after deferred writes finish
    SlotMsg msgs[MAX_HOST_SLOTS];           // slot_id, row_indices, weights, values
};

void pinned_cpu_worker(int tid, int num_threads, LayerControlBlock* ctrl, StateBank* bank) {
    uint64_t seen = 0;
    while (running.load(std::memory_order_relaxed)) {
        // 1. Wait for GPU memory layer trigger (zero CUDA host-callback overhead)
        uint64_t seq = ctrl->gpu_launch_seq.load(std::memory_order_acquire);
        if (seq == seen) { _mm_pause(); continue; }
        seen = seq;

        // 2. Output-critical phase: disjoint column slices, zero state locks
        for (int r = 0; r < active_host_count; ++r) {
            const SlotMsg& m = ctrl->msgs[r];
            // Check exact read-write row overlap (only ~3% overlap in SDM example)
            if (has_rw_overlap(m)) {
                update_overlapping_rows_bit_exact(bank, m, tid, num_threads);
            }
            // Generated AVX2 + FMA kernel (-ffp-contract=off) matches PTX bits
            compute_output_slice_bit_exact(bank, m, tid, num_threads);
        }
        barrier_and_release_outputs(ctrl, seen); // GPU resumes next 3 ordinary layers!

        // 3. Deferred writeback phase: hidden behind GPU dense/FFN layers
        for (int r = 0; r < active_host_count; ++r) {
            commit_deferred_rows_bit_exact(bank, ctrl->msgs[r], tid, num_threads);
        }
        barrier_and_release_writes(ctrl, seen);
    }
}
```

On SDM-1.4B with 12 GPU and 24 host requests (`7.04 ms` total decode step), CPU outputs finish in **`0.6 ms`** and full deferred updates finish in **`1.2 ms`**, hiding cleanly inside the GPU step.

**Host-tier prompt starts (3-stage single-layer buffer ring).** Because a full GPU cannot hold a `4.30 GB` slot during prefill, GhostCake cycles three single-layer GPU buffers (`0.8 GB` for SDM-1.4B, `1.6 GB` for SDM-7B): prefetch $M_0$ for layer $\ell+1$, execute prompt on layer $\ell$, and drain layer $\ell-1$'s final state back to host RAM. During a new-state transfer on SDM-1.4B, active decode steps stretch only **`1.12x`** (versus **`1.78x`** under row-copying). On SDM-7B across 880 RTX 4090 starts (512-token prompts), median TTFT is **`0.24 s`** on host vs `0.17 s` queued on GPU; prompt execution stretches active steps by `4.5 ms`, bidirectional state transfer by `1.1 ms`, and writeback drain alone by `0.1 ms`.

**Why migration stays off by default.** Moving a `4.30 GB` SDM-7B state across a `25 GB/s` PCIe link takes **`172 ms`** (`64 ms` for SDM-1.4B's `1.60 GB`). Recovering that copy at `0.22 ms/token` savings needs ~800 tokens (and >1,000 tokens for SDM-1.4B at `0.06 ms/token`). Enabling migration yielded `1.03x` on SDM-1.4B and **regressed SDM-7B to `0.82x`**.

---

### 5. Empirical Benchmarks: RTX 4090, H20, and Serving Goodput

Evaluated on two machines:
- **RTX 4090 (24 GB VRAM):** AMD EPYC 7C13, 251.5 GiB RAM, 32 threads, `25 GB/s` link, `67 GB/s` CPU row BW.
- **H20 (96 GB VRAM):** Intel Xeon 8457C, 409.0 GiB RAM, 32 threads, `34 GB/s` link, `94 GB/s` CPU row BW.

**RTX 4090 steady decoding (non-shared real states):**
- **SDM-1.4B (GPU fits 13 @ 5.59 ms, 2,326 tok/s):** GhostCake (12+24) hits **`2.20x`** at `7.04 ms` (+26% step latency). Copy rows gets `1.53x` (`10.15 ms`); two batches gets `1.34x` (`11.50 ms`). Host-only (0+24) hits `1.59x` at `6.50 ms` using just **`3.0 GiB`** VRAM vs `22.2 GiB`.
- **SDM-7B (GPU fits 2 @ 17.91 ms):** GhostCake (2+8) hits **`4.55x`** at `19.69 ms` (+10% latency). Copy rows gets `4.00x` (`22.45 ms`); two batches gets `2.43x` (`36.88 ms`). With more RAM (2+16), GhostCake hits **`7.22x`** at `22.33 ms` vs `5.72x` for copy rows. Host-only (0+8) hits `3.70x` in `13.4 GiB` VRAM.
- **NSD-1.3B (GPU fits 6 @ 11.21 ms):** GhostCake (5+12, 32% open write gates) hits **`2.47x`** at `12.89 ms`, beating NSD's native PCIe link-access (`2.21x`, `14.37 ms`) and copy pages (`2.40x`, `13.22 ms`), within `1.7%` of a simulated larger GPU (`2.51x`).

**RTX 4090 queueing goodput (Table 4, no migration):**

| Model & Latency SLA | Policy & Slots (GPU+Host) | Goodput (req/s) | vs Full-GPU Queue |
| :--- | :--- | :---: | :---: |
| SDM-7B, 50 ms | Full-GPU Queue (2+0) | 0.156 | 1.00x |
| SDM-7B, 50 ms | Copy Rows (1+8) | 1.081 | 6.92x |
| SDM-7B, 50 ms | **GhostCake (1+8)** | **1.256** | **8.04x** |
| SDM-7B, 25 ms | Copy Rows (1+8) | 0.753 | 4.84x |
| SDM-7B, 25 ms | **GhostCake (1+8)** | **1.176** | **7.55x** |
| SDM-7B, 25 ms | Host-Only (0+8) | 1.031 | 6.62x |
| SDM-1.4B, 50 ms | Full-GPU Queue (13+0) | 6.758 / 7.310 | 1.00x |
| SDM-1.4B, 50 ms | Copy Rows (11+24) | 7.060 / 7.388 | 1.03x |
| SDM-1.4B, 50 ms | **GhostCake (11+24)** | **10.269 / 11.236** | **1.53x** |
| SDM-1.4B, 16 ms | Copy Rows (11+24) | 4.979 / 6.203 | **0.76x** (loses) |
| SDM-1.4B, 16 ms | **GhostCake (11+24)** | **10.017 / 11.749** | **1.48x** |

Across 2,000 measured SDM-7B `1+8` requests at `1.15 req/s` (`1,871` completed, `129` shed), TTFT P50/P95/P99 landed at **`247.7 / 660.0 / 978.2 ms`**, and mean inter-token latency P50/P95/P99 landed at **`21.0 / 23.7 / 26.6 ms`**. On the public Microsoft Azure LLM Inference Trace 2023 (`50 ms`), `1+16` slots reached **`9.57x`** queueing goodput (`1.617 req/s` vs `0.169 req/s`).

**Where offloading stalls or loses (Table 6 & Table 7 honesty check):**
- **Large VRAM shrinks headroom:** On a 96 GB H20, SDM-7B (`G=20`) gains `1.53x` steady decode (`18+32`, +63% step time) and `1.42x` 50 ms goodput. SDM-1.4B (`G=60`) sees only `1.10x` decode (`59+32`, copying rows loses at `0.88x`) and **`1.01x`** 50 ms goodput because prompts consume GPU compute.
- **Small rows or dense mutations lose outright:** In an RTX 4090 stress test, shrinking rows from `3 KB` to `240 bytes` raised overhead to `1.36x` to `1.38x` (`0.99x` net). **MoM-1.3B** (touches 60% of state per token) drops to **`0.71x`**; **dense GLA** drops to **`0.83x`**.
- **Model & cost-model limits:** The 3-cost batch model picked plans up to `7.3%` slower on RTX 4090 and `7.8%` slower on H20 than oracle best; auto host-count control reached `0.90x` to `0.98x` of the best fixed limit. Load-time calibration finishes in `1.9 s` (SDM-1.4B) to `5.1 s` (SDM-7B). Note that SDM and NSD benchmarks used random weights (only RAM-Net-1.3B used released trained weights), and the paper currently lists no public GitHub repository.

---

### 6. Production Rules of Thumb for Heterogeneous Tiering

1. **Check $V/S$ before writing a single line of offload code.** When a token mutates 60% to 100% of state (`MoM`, `GLA`), stay in VRAM. When $V/S \le 1.6\%$ and state sits in the gigabytes (`SDM`, `NSD`, `RAM-Net`), host memory becomes cheap decode concurrency whenever $c < F/G$.
2. **Never trust a hand-ported CPU reference loop for recurrent states.** Because recurrent mutations compound forever, any FMA reordering breaks placement transparency within 6 to 30 tokens. Derive the CPU update straight from PTX with `-ffp-contract=off` and gate startup on a bit-for-bit check against the GPU kernel.
3. **Disable live tier migration by default on PCIe.** Copying 1.6 to 4.3 GB states mid-request burns `64` to `172 ms` of link time and hurts tail latency (`0.82x` on SDM-7B). Use a 3-stage single-layer ring buffer only at prompt ingestion and keep requests pinned to their birth tier.
4. **Return outputs before deferred writes.** Checking token read-write row overlap (3% hit rate in SDM) lets 97% of tokens release the GPU immediately behind 3 ordinary transformer layers.

The bigger architectural choice ahead for inference runtimes is whether sparse recurrent memory belongs on HBM at all. As models trade dense KV caches for multi-gigabyte sparse state tables, buying extra HBM purely to park cold rows wastes 99.8% of the memory capacity on every decode step. Compiling the exact PTX kernel to run beside NUMA-local DDR5 flips the hardware equation from memory-capacity-bound back to compute-bound without changing a single output bit.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.47987](https://arxiv.org/abs/2612.47987)
- Full Paper HTML (Tables 1 to 7, Sections 2 to 6): [arxiv.org/html/2612.47987v1](https://arxiv.org/html/2612.47987v1)
- Related Serving Engine Reference: [SGLang Documentation](https://docs.sglang.ai/)
- Native Sparse DeltaNet Reference (NSD): [arXiv:2612.30355](https://arxiv.org/abs/2612.30355)
- Prior Offloading Benchmark Reference (NEO): [arXiv:2411.01142](https://arxiv.org/abs/2411.01142)
