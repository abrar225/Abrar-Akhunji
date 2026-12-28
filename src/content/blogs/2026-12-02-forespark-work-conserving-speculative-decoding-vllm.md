---
title: "ForeSpark: Work-Conserving Speculative Decoding via Joint Draft and Verification Scheduling"
date: "2026-12-02"
description: "Parallel speculative drafters waste up to 40% of step time generating tokens that adaptive verification drops. ForeSpark (arXiv:2611.13442) couples a low-rank pre-draft survival estimator with a concave-envelope global sort scheduler in vLLM, cutting draft compute by up to 76% and lifting throughput 1.77x over DSpark."
seoTitle: "ForeSpark: Work-Conserving Speculative Decoding in vLLM"
seoDescription: "How ForeSpark schedules drafting and verification together in vLLM, cutting draft compute by up to 76% and lifting throughput 1.77x over DSpark."
tags: ["ForeSpark", "Speculative Decoding", "vLLM", "CUDA", "Triton", "Inference Systems", "LLM Serving"]
author: "Abrar Akhunji"
heroImage: "/images/blog/forespark-work-conserving-speculative-decoding-vllm/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["dflash-block-diffusion-speculative-decoding", "h-spec-parallel-speculative-decoding-drafter-kv-cache"]
faq:
  - question: "What is ForeSpark and what specific engineering bottleneck does it resolve?"
    answer: "ForeSpark is a work-conserving speculative decoding scheduler built on vLLM 0.30.0 (arXiv:2611.13442). Under high concurrency, parallel drafters like DFlash2 and DSpark still generate a full K=15 token block for every request even when adaptive verification only verifies 3 to 4 tokens per request. At 512 concurrent requests on Qwen3-14B, drafting consumes up to 40% of step time while 75% of drafted tokens are discarded unverified. ForeSpark sizes each request's draft width and the batch verification budget jointly before drafting runs."
  - question: "How does ForeSpark differ from DSpark and batch-wise length caps?"
    answer: "DSpark drafts all K tokens in full and applies adaptive verification afterward, treating drafting latency as a fixed constant. Batch-wise length caps (vLLM BW) shrink K uniformly across the batch, which starves predictable requests while still over-drafting high-entropy requests. ForeSpark uses a low-rank pre-draft estimator reading target context features to score every candidate draft width per request, builds concave reward envelopes, and selects both per-request draft lengths D and verification budget B via a single global sort in 88 microseconds."
  - question: "What are the exact hardware requirements and parameter overheads?"
    answer: "The pre-draft (Fore-D) and post-draft confidence estimators add only 0.1% to 0.2% parameters on top of the parallel drafter backbone (1.93B drafter parameters for Qwen3-14B on 8x H100 96GB TP8, 1.17B for GLM-5.3-Flash on 8x B200 180GB TP8+EP8, and 2.46B for GLM-5.3 on 8x B200 TP8+EP8). Because per-request widths pack contiguously without padding into CUDA graph buckets up to 8,192 tokens, drafting time drops by 67% to 76% at peak batch sizes."
  - question: "How does ForeSpark integrate into production serving runtimes like vLLM?"
    answer: "ForeSpark splits scheduling across the host CPU and GPU Triton kernels so the host never blocks on GPU synchronization. The host computes batch totals (D, B) from one-step-stale scores copied asynchronously, while Triton kernels (_query_prepare_kernel and selector kernels) pack variable-length request rows contiguously and rank candidates in one pass inside captured CUDA graphs. Rank 0 broadcasts scores and schedules across TP8 ranks to prevent collective stalls."
---

:::eli5
*Written by Abrar Akhunji*

Imagine running a busy restaurant kitchen with one head chef (the big target AI model) and one prep cook (the fast parallel drafter).

In standard speculative decoding, the prep cook guesses the next 15 ingredients a customer might order all at once, before asking the head chef to check them. When the dining room only has one table, that gamble works well. The head chef checks all 15 guesses in a single glance and accepts four or five of them.

Now pack 500 tables into the dining room. The head chef is buried in orders and only has time to inspect 3 or 4 guesses per table. Yet existing systems like DSpark still force the prep cook to chop and plate all 15 guesses for every single table before throwing 11 of them straight into the trash.

```
EXISTING ADAPTIVE VERIFICATION (DSpark / DFlash2):
  Every Request ---> [Draft Full K=15 Block] ---> [Score] ---> [Verify Top 3.8] ---> 75% Wasted

FORESPARK (Work-Conserving Speculation):
  Target Context ---> [Pre-Draft Forecast] ---> [Joint Budget Sort] ---> [Draft Only d_i] ---> [Verify B]
```

At 512 simultaneous users, that wasted prep work eats up to 40% of every decoding step. Worse, you cannot fix this with a simple rule like "use the same length as last turn." Token predictability flips on over 80% of steps, and whenever the chef only inspects the first 3 tokens, nobody knows whether token 4 would have been right anyway.

ForeSpark solves this by giving the prep cook a quick glance at the head chef's current kitchen notes before chopping anything. A tiny estimator reads the target model's latest internal state and forecasts how many tokens each user is likely to accept for every possible draft length from 1 to 15. A scheduler then ranks every potential token across the entire room in one fast sort and assigns each request its own draft width alongside the shared verification budget.

Easy, predictable requests (like boilerplate Python or JSON keys) still get long 12-token drafts. Unpredictable requests (like open-ended creative prose) get short 1-token or 2-token drafts, or zero draft tokens when the GPU is saturated. The result is lossless output identical to running the target model alone, with up to 1.77x higher serving throughput than DSpark and 2.49x higher throughput than standard decoding.
:::

:::interactive concept
{
  "title": "ForeSpark Work-Conserving Speculation (WCS) Pipeline",
  "steps": [
    {
      "label": "Stage 01: Pre-Draft Forecast",
      "title": "Context-Aware Survival Estimation (Fore-D Head)",
      "content": "Instead of trusting noisy acceptance history, a low-rank MLP (rank r=256) fuses the target model's hidden context feature c_i and the anchor token embedding e_i via SiLU projection. For bidirectional parallel drafters, it emits K(K+1)/2 conditional acceptance logits covering every candidate draft width d from 1 to K.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 02: Joint Schedule",
      "title": "Concave Envelope & Global Sort Planner",
      "content": "Per-length expected rewards R_i(d) can be non-concave under bidirectional attention. The scheduler takes the upper concave envelope F_i(d) in O(K) time, pools marginal gains g_{i,d} across all n requests into one descending sort, and picks (D, B) over captured CUDA-graph latency buckets in 88 microseconds.",
      "icon": "Sliders"
    },
    {
      "label": "Stage 03: Packed Draft",
      "title": "Zero-Padding Variable-Length Triton Execution",
      "content": "Custom Triton kernels (_query_prepare_kernel) pack each request's anchor plus its assigned d_i mask tokens into contiguous rows with block-diagonal attention. Compute scales strictly with sum(d_i + 1) instead of n(K+1), cutting drafting latency by 67% to 76% at high batch sizes.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Distribute & Verify",
      "title": "Selector-Conditioned Post-Draft Verification",
      "content": "After DFlash2's path selector resolves candidate token edges, a lightweight linear confidence head re-scores realized tokens. The top B positions batch-wide enter standard lossless speculative verification alongside N non-speculative tokens, guaranteeing zero distribution shift.",
      "icon": "Activity"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## The Parallel Drafting Tax Under Load

Parallel speculative drafters such as DFlash, DFlash2, and DSpark changed the single-request latency equation by replacing $K$ sequential drafter passes with one bidirectional forward pass over $K$ mask tokens. On a single stream ($n = 1$), drafting $K = 15$ tokens in one pass keeps $T_{\text{draft}}$ nearly flat while lifting mean acceptance length $\tau$ past 4 tokens.

Production serving breaks that assumption. At high concurrency, verification transitions from memory-bandwidth bound to compute bound. Every verified draft token added to the target batch consumes tensor core FLOPs and slows down every co-running request. Goodput-aware systems such as DSpark and AdaFlash respond by introducing adaptive verification: after drafting all $K$ tokens per request, they score each candidate and truncate verification to the top $B$ tokens batch-wide.

That leaves half the pipeline unguarded. Adaptive verification bounds $T_{\text{verify}}(N + B)$, yet every request still pays the full compute and memory cost of drafting $n(K + 1)$ rows. On Qwen3-14B running ShareGPT-E2E across 8x H100 GPUs at load $n = 512$, DSpark's adaptive verification keeps an average of only 3.77 out of 15 drafted tokens per request. The other 75% of drafted tokens are never even sent to the target model for verification. Drafting alone swells to 40% of total step time.

```
+-----------------------------------------------------------------------------------+
| PARALLEL SPECULATIVE STEP ANATOMY AT HIGH CONCURRENCY (n = 512, K = 15)           |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  DSpark (Adaptive Verification Only):                                             |
|  |-- Draft 512 * 16 = 8,192 rows (~40% step) --|-- Verify 3.77/req --|            |
|                                                    ^ 75% of drafts dropped here   |
|                                                                                   |
|  ForeSpark (Work-Conserving Speculation):                                         |
|  |- Fore-D + Sort (88 us) -|- Packed Draft sum(d_i+1) -|- Verify Top B tokens -|  |
|                            ^ 67-76% less draft time                               |
+-----------------------------------------------------------------------------------+
```

### Why Autoregressive Length Control Fails Here

Adapting dynamic draft controllers from autoregressive drafters (SpecDec++, AdaSpec, or simple history heuristics) fails for three structural reasons:

1. **Pre-commit execution:** Autoregressive drafters inspect token confidence step by step and halt as soon as probability drops. A parallel drafter runs one forward pass over a fixed block; by the time post-draft logits exist, the FLOPs are already spent.
2. **History blindness and censoring:** Empirical traces across 1.48M Qwen3-14B drafts show accepted token counts change between consecutive steps in over 80% of cases, shifting by 3 or more tokens in roughly 40% of steps. Adaptive verification compounds this error by truncating verification prefixes, censoring the true acceptance length beyond the verified cutoff and causing feedback controllers to collapse toward zero.
3. **Non-prefix bidirectional drafts:** Inside a bidirectional block, mask position $j$ attends to all positions $1 \dots d$. Measurements on DFlash2 ($K = 15$) confirm that 4% to 38% of length-$d$ drafts differ in at least one token from the first $d$ tokens of a full $K=15$ draft. Truncating a block is not equivalent to drafting a shorter block.

## Work-Conserving Speculation Architecture

ForeSpark ([arXiv:2611.13442](https://arxiv.org/abs/2611.13442), Song et al., Meta, November 2026) introduces **work-conserving speculation (WCS)**, implemented on `vLLM 0.30.0` in roughly 4,000 lines of Python and Triton ([github.com/facebookresearch/ForeSpark](https://github.com/facebookresearch/ForeSpark)). Rather than treating drafting as sunk cost, WCS treats both per-request draft widths $\mathbf{D} = (d_1, \dots, d_n)$ and the batch verification quota $B$ as coupled scheduling variables selected at every decoding step.

The pipeline runs four stages per step:

1. **Pre-draft estimate (`Fore-D` head):** Predict expected acceptance curves across every candidate width $d \in \{1, \dots, K\}$ using target features from the anchor position.
2. **Joint schedule (`JointPlanner`):** Replace non-concave reward curves with their upper concave envelopes, pool marginal gains in one descending sort, and optimize step goodput over profiled CUDA-graph buckets.
3. **Variable-length packed drafting:** Pack each request's anchor and $d_i$ mask rows contiguously into a single ragged batch using Triton preparation kernels.
4. **Post-draft budget distribution:** Re-score realized tokens after DFlash2's candidate selector resolves edge dependencies, then allocate the verification budget $B$ batch-wide.

### Context-Aware Pre-Draft Survival Estimator

At the end of verification step $t-1$, the target model has already materialized two dense signals for request $i$ at anchor position $a_i$: the fused multi-layer hidden context vector $c_i = H_{\text{feat}}[a_i] \in \mathbb{R}^{d_h}$ and the anchor token embedding $e_i \in \mathbb{R}^{d_h}$. Because the pre-draft estimator sits directly on the critical path between target verification and drafter launch, ForeSpark compresses both vectors through a single low-rank bottleneck of dimension $r = 256 \ll d_h$:

$$u_i = \operatorname{SiLU}(W_c c_i + W_e e_i) \in \mathbb{R}^r$$

$$z_i = W_o u_i \in \mathbb{R}^{K(K+1)/2}$$

For a bidirectional drafter where shorter blocks are not strict prefixes of longer blocks, $z_i$ forms a lower-triangular table of $K(K+1)/2$ conditional acceptance logits (for $K=15$, just 120 scalars per request). Row $z_i^{(d)} \in \mathbb{R}^d$ models a draft of exact width $d$. The cumulative product of per-position sigmoids yields the calibrated survival probability at position $j \le d$:

$$S_{i,d,j} = \prod_{t=1}^{j} \sigma\left(a_{d,j} z_{i,t}^{(d)} + b_{d,j}\right) \approx \Pr(A_{i,d} \ge j)$$

where $(a_{d,j}, b_{d,j})$ are per-entry logistic scale and bias parameters fitted offline on held-out Alpaca traces. Summing survival across prefix $b \le d$ yields the expected accepted token reward:

$$\text{Reward}_i(d, b) = \sum_{j=1}^{b} S_{i,d,j}$$

If the drafter uses causal (directional) attention within the block instead of bidirectional attention, every shorter draft is a prefix of the length-$K$ draft, collapsing $W_o$ from $K(K+1)/2$ outputs down to $K$ outputs. On 1.48M Qwen3-14B drafts ($K=15$), this `Fore-D` head predicts acceptance within 1 token on 60% of drafts versus 41% for previous-step history, cutting mean absolute error from 2.80 tokens down to 1.82 tokens.

### Concave Envelope Reduction and Global Sort Scheduling

Jointly optimizing $\mathbf{D} = (d_1, \dots, d_n)$ and $B \le \sum_{i=1}^n d_i$ over a batch of $n$ requests spans a combinatorial space of $K^n$ draft configurations. Running an exhaustive search at $n = 192$ requests takes 8.2 milliseconds per step on CPU, wiping out the latency savings of speculative decoding.

ForeSpark collapses that search to $O(nK \log(nK))$ with a single global sort. First, define each request's full-verification reward curve $R_i(d) = \text{Reward}_i(d, d)$ with $R_i(0) = 0$. Under bidirectional drafting, drafting 6 tokens instead of 5 can retroactively improve the hidden states at positions 1 through 4, making $R_i(d)$ locally non-concave. A naive greedy rule checking only $R_i(d) - R_i(d-1)$ would stall prematurely.

To preserve monotonicity without losing multi-token lookahead, `JointPlanner` computes the upper concave envelope $F_i(d)$ over $\{0, \dots, K\}$ in $O(K)$ time and extracts marginal survival scores:

$$g_{i,d} = F_i(d) - F_i(d - 1)$$

Because $F_i$ is concave, $g_{i,d} \ge g_{i,d+1}$ strictly holds for every request. Pooling all $g_{i,d}$ scores across the batch and sorting them in descending order $g_{(1)} \ge g_{(2)} \ge \dots$ guarantees that any top-$D$ prefix of the sorted array forms a valid contiguous prefix $d_i$ for every request.

Given non-speculative tokens $N$ (one anchor per decode request plus any chunked prefill tokens) and profiled CUDA-graph latency tables $T_{\text{draft}}(\mathbf{D})$ and $T_{\text{verify}}(N + B)$, the planner maximizes expected goodput:

$$(\mathbf{D}, B) = \arg\max_{\mathbf{D},\, B \le \sum_i d_i} \frac{n + \sum_{r=1}^{B} g_{(r)}}{T_{\text{draft}}(\mathbf{D}) + T_{\text{verify}}(N + B)}$$

Notice the deliberate decoupling: $B$ can be strictly smaller than $D = \sum_i d_i$. When drafting is cheap relative to verification (small $n$ or low GPU utilization inside a CUDA graph bucket), ForeSpark intentionally over-drafts, paying a tiny drafting marginal cost so the post-draft estimator can inspect realized tokens and drop weak branches before paying target verification FLOPs. Because both drafter and target execute inside discrete captured CUDA-graph token buckets, the planner only evaluates one candidate pair per `(draft_bucket, verify_bucket)` intersection. At $n = 192$ requests on GLM-5.3-Flash, `JointPlanner` finishes in **88 microseconds** while staying within **0.01%** goodput of an exhaustive oracle.

### Roofline and Step-Latency Arithmetic

Consider why joint pricing matters on modern HBM3/HBM3e hardware. An 8x H100 SXM5 node (96 GB HBM3 per GPU, 3.35 TB/s aggregate per GPU) serving Qwen3-14B in BF16 (`TP8`) reads roughly 3.5 GB of target weights per rank per verification step. At $n = 1$, target verification is memory-bandwidth bound at ~1.1 ms regardless of whether $B = 1$ or $B = 15$; operational intensity sits near 1 FLOP/byte.

Push concurrency to $n = 512$ with $K = 15$. A full-block drafter processes $512 \times 16 = 8{,}192$ query tokens through a 5-layer, 5,120-hidden-dim transformer (`1.93B` parameters, ~480 MB per rank in TP8). At 8,192 tokens, the drafter's GEMMs hit an arithmetic intensity of roughly $2 \times 8{,}192 \approx 16{,}384$ ops per weight element, crossing the H100 FP16/BF16 Tensor Core ridge point (~295 FLOPs/byte on SXM5) deep into the **compute-bound** regime. Every unused draft row directly burns Tensor Core cycles.

By trimming the batch draft total $D$ down to match the verification budget $B$ (plus targeted over-drafting where bucket headroom is free), ForeSpark pulls the drafter back down to ~2,000 packed rows, cutting drafter step time by **76%** on Qwen3-14B (`TP8`), **68%** on GLM-5.3-Flash (`8x B200`, `TP8 + EP8`, NVFP4 experts, FP8 KV), and **67%** on GLM-5.3 (`8x B200`, `TP8 + EP8`).

## Kernel Co-Design and Asynchronous Host-GPU Split

Running a dynamic per-request scheduler inside a CUDA-graph-accelerated inference engine introduces two classic systems hazards: host-GPU synchronization stalls and graph pool fragmentation. ForeSpark's `forespark/fore_d/` runtime eliminates both.

### Zero-Sync Split Between Host Planner and Triton Kernels

Waiting for `Fore-D` logits on the CPU before launching the drafter would expose PCIe D2H copy latency and Python scheduling overhead inside the critical path. ForeSpark avoids this by splitting responsibilities:

- **Host (`forespark/fore_d/scheduler/planner.py`):** Copies the previous step's `Fore-D` envelope increments asynchronously. Using one-step-stale curves, it selects only the batch totals $(D, B)$ snapped to captured CUDA-graph bucket sizes. Newly admitted requests borrow the batch mean curve for their first step.
- **GPU Triton Kernels (`forespark/fore_d/kernels/`):** Once the current step's `Fore-D` head finishes in SRAM/HBM, a Triton selection kernel ranks the *live* scores in a single pass and slices exactly $D$ draft tokens across requests, writing per-request `widths` and `row_start` offsets directly to device memory.

Because stale scores only influence the scalar totals $(D, B)$ while live GPU scores determine which requests receive those tokens, host latency overlaps completely with GPU execution. For hybrid/sparse-MLA targets (GLM-5.3-Flash and GLM-5.3) whose kernels require host-side request lengths prior to launch, the host computes the full split from previous-step scores; because final verification uses standard speculative sampling, slight staleness never alters output correctness.

### Contiguous Packing and Sliced Top-K for CUDA Graphs

Upstream DFlash2 lays out `[n, 1 + K]` rows per request in one kernel tied to the longest prefill chunk. ForeSpark decouples preparation inside `forespark/fore_d/kernels/packed_prep.py` into two Triton kernels:

```python
# Conceptual flow matching forespark/fore_d/kernels/packed_prep.py & selector.py
@triton.jit
def _query_prepare_kernel(
    out_input_ids_ptr, out_positions_ptr, out_row_position_ptr,
    widths_ptr, row_start_ptr, sample_start_ptr,
    target_positions_ptr, idx_mapping_ptr, n_ptr,
    mask_token_id, QBLOCK: tl.constexpr,
):
    req = tl.program_id(0)
    if req >= tl.load(n_ptr):
        return
    width = tl.load(widths_ptr + req)       # Per-request d_i assigned on GPU
    row_start = tl.load(row_start_ptr + req)
    q = tl.arange(0, QBLOCK)
    is_query = q <= width
    # row_position = 0 (anchor), 1..width (mask tokens)
    # Prevents DFlash2's 2-tap convolution from bleeding across request boundaries
    tl.store(out_row_position_ptr + row_start + q, q, mask=is_query)
```

Two implementation details in `forespark/fore_d/kernels/selector.py` keep memory bounded under CUDA graphs:

1. **Sliced Vocab Top-K (`sliced_top_k`):** Projecting `[S, d_h]` hidden states against a 150K+ vocabulary LM head inside a single CUDA graph pool allocates a massive `[S, vocab]` tensor. ForeSpark slices the vocabulary into `LOGITS_BLOCK_BYTES = 256 MiB` chunks, maintaining a running deterministic top-k across slices and all-gathering across TP ranks so every tail CUDA graph reuses the same 256 MiB workspace buffer.
2. **TP Rank-0 Broadcast:** Floating-point non-associativity across TP8 ranks can cause two GPUs to pick slightly different $(d_i, B)$ allocations and hang in an all-reduce. ForeSpark broadcasts rank 0's scores, draft tokens, and acceptance masks at every step (at most $K(K+1)/2$ scalars per request) so all ranks execute identical schedules.

## Empirical Production Benchmarks

Evaluated on `vLLM 0.30.0` (`PyTorch 2.13`, `CUDA 13.0`) across `Qwen3-14B` (8x H100 96GB, BF16, TP8), `GLM-5.3-Flash` (320B/18B active, 8x B200 180GB, NVFP4 experts + FP8 KV, TP8+EP8), and `GLM-5.3` (744B/40B active, 8x B200 180GB, TP8+EP8) on 20,000 multi-turn ShareGPT conversations (`K = 15`, max 24,576 tokens/step):

| Metric / Workload | Qwen3-14B (8x H100) | GLM-5.3-Flash (8x B200) | GLM-5.3 (8x B200) |
|---|---|---|---|
| **ShareGPT-Decode vs. DSpark** | **1.77x** throughput | **1.40x** throughput | **1.34x** throughput |
| **ShareGPT-Decode vs. AR** | **1.61x** throughput | **2.49x** throughput | **2.39x** throughput |
| **ShareGPT-E2E vs. DSpark** | **1.53x** throughput | **1.21x** throughput | **1.18x** throughput |
| **ShareGPT-E2E vs. Best Baseline** | **1.34x** throughput | **1.21x** throughput | **1.18x** throughput |
| **SLO Capacity vs. DSpark (90% target)** | **1.51x** req/s | **1.13x** req/s | **1.17x** req/s |
| **Drafting Step-Time Reduction vs. DSpark** | **-76%** at max batch | **-68%** at max batch | **-67%** at max batch |
| **Math & Code Workload vs. DSpark** | **1.49x** throughput | **1.38x** throughput | **1.24x** throughput |

Under open-loop Poisson arrivals right above DSpark's saturation point (33, 23, and 16 req/s respectively, with TTFT SLO = 1 s and TPOT SLOs of 50 ms / 30 ms / 40 ms), ForeSpark holds **100% / 100% / 95%** SLO attainment compared to DSpark's **17% / 53% / 7%**. At `temperature = 1.0` sampling on Qwen3-14B ShareGPT-E2E, where lower acceptance widens the penalty of wasted drafts, ForeSpark's advantage over DSpark expands from 1.53x to **1.76x**.

:::interactive chart
{
  "title": "ForeSpark Serving Speedup Across Models and Workloads (vs. DSpark and AR)",
  "description": "Throughput multipliers at matched user interactivity and open-loop 90% SLO request-rate capacity across Qwen3-14B (8x H100 TP8), GLM-5.3-Flash (8x B200 TP8+EP8), and GLM-5.3 (8x B200 TP8+EP8).",
  "type": "bar",
  "xKey": "model",
  "xLabel": "Target Model & Hardware",
  "series": [
    { "name": "Decode vs DSpark (x)", "dataKey": "decodeVsDspark" },
    { "name": "Decode vs AR (x)", "dataKey": "decodeVsAr" },
    { "name": "E2E vs DSpark (x)", "dataKey": "e2eVsDspark" },
    { "name": "SLO Capacity vs DSpark (x)", "dataKey": "sloVsDspark" }
  ],
  "data": [
    { "model": "Qwen3-14B (8x H100)", "decodeVsDspark": 1.77, "decodeVsAr": 1.61, "e2eVsDspark": 1.53, "sloVsDspark": 1.51 },
    { "model": "GLM-5.3-Flash (8x B200)", "decodeVsDspark": 1.40, "decodeVsAr": 2.49, "e2eVsDspark": 1.21, "sloVsDspark": 1.13 },
    { "model": "GLM-5.3 (8x B200)", "decodeVsDspark": 1.34, "decodeVsAr": 2.39, "e2eVsDspark": 1.18, "sloVsDspark": 1.17 }
  ]
}
:::

### Generalization Beyond DFlash2

Because work-conserving speculation only requires a drafter latency table and a low-rank `Fore-D` head attached to target features, the authors also evaluate WCS on top of DSpark (retrained with causal intra-block attention), GLM-5.3-Flash's native MTP head ($K=5$), and EAGLE-3 ($K=5$). At matched user interactivity on ShareGPT-Decode, adding WCS lifts throughput by **1.27x** on DSpark, **1.30x** on MTP, and **1.26x** on EAGLE-3. Moreover, if you already own a trained parallel drafter checkpoint, you do not need a full 55-hour 8-GPU drafter retrain: training only the frozen `Fore-D` and post-draft confidence heads on extracted hidden states takes **1 hour on 8 GPUs**, landing within 0.011 cross-entropy loss of joint training (`0.522` vs `0.511`).

## Architectural Trade-offs and Production Rules of Thumb

ForeSpark resolves the compute-waste half of high-concurrency parallel speculation, yet it exposes two concrete operational trade-offs that infrastructure teams must manage before enabling it in multi-tenant clusters:

- **Global goodput vs. per-request fairness:** Because `JointPlanner` sorts marginal survival scores $g_{i,d}$ across the entire batch without per-request floors, a high-entropy request (e.g., creative fiction or noisy multilingual output) can be starved to $d_i = 0$ drafts whenever boilerplate code requests dominate the batch. Outputs remain lossless, but per-request TPOT variance widens. Production multi-tenant pools that sell per-user TPOT SLAs need a minimum per-request draft floor or age-weighted priority multiplier inside the global sort.
- **Calibration drift vs. workload shift:** The `Fore-D` scale/bias calibration and latency tables are fitted offline on Alpaca prompts. Under domain shift (for instance, deploying a general chat server into a pure SQL or repository-indexing workload), the offline survival estimates turn overly conservative, leaving throughput on the table relative to an online oracle.
- **Single-curve shortcut for directional drafters:** If your serving fleet runs a directional (causal-within-block) drafter or a DFlash2 backbone where `ForeSpark-SC` matches full triangular curves, skip the $K(K+1)/2$ calibration sweep (`15` forced-length passes) and fit only the length-$K$ curve. You cut calibration time by an order of magnitude and keep the `JointPlanner` scheduling path in 88 microseconds.

The rule of thumb for production inference fleets: never treat parallel speculative drafting as free compute once batch sizes cross 32 concurrent streams. If your drafter spends more than 15% of step time generating tokens that adaptive verification immediately truncates, move budget allocation ahead of the drafter pass and price every draft token against your verification CUDA-graph buckets.
:::

---

### Sources
- [ForeSpark: Joint Draft and Verification Budget Scheduling for Parallel Speculative Decoding (arXiv:2611.13442)](https://arxiv.org/abs/2611.13442)
- [Official ForeSpark Repository (facebookresearch/ForeSpark)](https://github.com/facebookresearch/ForeSpark)
- [DSpark: Confidence-Scheduled Speculative Decoding with Semi-Autoregressive Generation (arXiv:2607.05147)](https://arxiv.org/abs/2607.05147)
- [DFlash: Block Diffusion for Flash Speculative Decoding (ICML 2026)](https://proceedings.mlr.press/v306/chen26bv.html)
- [vLLM Dynamic Speculative Decoding Documentation](https://docs.vllm.ai/en/stable/features/speculative_decoding/dynamic_speculative_decoding/)
