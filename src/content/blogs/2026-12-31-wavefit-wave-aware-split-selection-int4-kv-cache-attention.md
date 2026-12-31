---
title: "WaveFit: Wave-Aware Split Selection for INT4 KV-Cache Decode Attention on Hopper"
seoTitle: "WaveFit: Wave-Aware INT4 KV-Cache Attention on H200"
seoDescription: "WaveFit reaches 2.87x median speedup and 3.89 TB/s effective KV bandwidth on H200 by pairing smaller thread blocks with wave-aware split selection."
date: "2026-12-31"
description: "Quantizing KV cache to 4 bits shrinks memory traffic by 3.76x, yet FOSCAR achieves only 1.46x over FA3 BF16 on mixed-length batches because one-wave scheduling starves long sequences of SMs. WaveFit doubles H200 wave capacity from 264 to 528 CTAs and selects multi-wave splits with a latency model, lifting median effective KV bandwidth from 1.56 to 3.89 TB/s (2.87x kernel speedup over FOSCAR, 1.65 to 1.85x vLLM throughput)."
tags: ["CUDA", "KV Cache", "INT4", "FlashAttention-3", "vLLM", "Hopper", "Inference"]
author: "Abrar Akhunji"
heroImage: "/images/blog/wavefit-wave-aware-split-selection-int4-kv-cache-attention/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["kv4-hopper-4bit-kv-cache-decoding-cuda-kernels", "triattention-sparse-mixed-precision-attention-tile-routing-llm-inference"]
faq:
  - question: "Why do 4-bit KV-cache kernels stall far below their theoretical 3.7x speedup on mixed-length batches?"
    answer: "On an NVIDIA H200 (132 SMs), FOSCAR fits 2 CTAs per SM, capping one execution wave at 264 CTAs. At batch size 32 with 8 KV heads (Llama-3.1-8B), 31 sequences already occupy 248 CTA slots, leaving at most 2 splits for the longest sequence. Short sequences finish quickly and leave SMs idle while the longest sequence drips through HBM. Median effective KV bandwidth drops to 1.56 TB/s for FOSCAR versus 3.55 TB/s for FlashAttention-3 BF16."
  - question: "How does WaveFit beat FOSCAR by 2.87x if its kernel alone only gives 1.10x?"
    answer: "WaveFit's ablation on 94 mixed-length H200 batches shows the exact breakdown: smaller single-warpgroup thread blocks running FOSCAR's old splits yield only 1.10x median speedup (and slow down 27 of 94 batches). Adding proportional length-based splits at the minimum wave budget lifts speedup to 1.85x. Letting the execution time model pick multi-wave budgets jumps cumulative speedup to 2.62x. Selecting between 4 vs 5 CTAs/SM, INT8 vs FP16 paths, and in-place vs separate merge reaches 2.87x."
  - question: "What is WaveFit's memory layout and exact KV-cache overhead per token?"
    answer: "At head dimension d=128, a BF16 KV cache stores 512 bytes per token per KV head, FOSCAR INT4 stores 152 bytes, and WaveFit INT4 stores 136 bytes (with 8 bytes of shared per-channel key scale and minimum metadata per page). That cuts traffic by 512/136 = 3.76x versus BF16. On Llama-3.1-8B with an 80 GiB KV cache at ~120K tokens per sequence, WaveFit fits 20 concurrent sequences versus 18 for FOSCAR and cuts step time from 41.8 ms to 25.0 ms (799 vs 431 tok/s)."
  - question: "Does WaveFit drop model accuracy or require hardware changes outside Hopper?"
    answer: "Across 94 mixed-length batches, median relative L2 error against FP64 attention is 0.25% for WaveFit versus 5.67% for Zhang FP4. In vLLM, GSM8K shifts by less than 1 point, LongBench F1 moves by at most 0.03 points, RULER 120K dips 0.2 points on Qwen2.5-7B (98.40 to 98.20) and 0.4 on Llama-3.1-8B (91.00 to 90.60), and WikiText-2 rises under 1%. The current CuTe DSL kernel targets NVIDIA Hopper (H200), and porting to another GPU requires recalibrating the six GQA timing coefficients."
---

:::eli5
*Written by Abrar Akhunji*

Picture four grocery checkout lanes handling one huge cart full of groceries and three baskets with a carton of milk each.

In LLM decoding, your GPU's streaming multiprocessors (SMs) are the checkout lanes. The long prompt in a batch is the overflowing cart. The short prompts are the quick baskets. Compressing the KV cache from 16 bits down to 4 bits makes every item smaller and easier to scan, so in theory the line should clear 3.76 times faster.

Now watch what happens with bad scheduling. If the store assigns one cashier per shopper, three cashiers scan milk in two seconds and spend the next minute staring at the ceiling while one lonely cashier grinds through the giant cart. Your four-lane store runs at 25% efficiency. Worse, if each cashier needs a huge counter space, you can only fit half as many cashiers on the floor.

That is literally what happens to INT4 KV-cache attention kernels like FOSCAR in large mixed-length batches. On an NVIDIA H200 with 132 SMs, FOSCAR's heavy thread blocks limit the whole GPU to 264 slots per wave. At batch size 32 on Llama-3.1-8B (8 KV heads), the 31 short sequences reserve 248 slots, leaving the giant sequence with **two** splits total. Your 4-bit compression cuts memory bytes by 3.76x, yet median effective bandwidth collapses to 1.56 TB/s. You end up barely 1.46x faster than uncompressed BF16.

**WaveFit** fixes the floor plan and the dispatcher at the same time:
1. Shrink each thread block to one warpgroup (128 threads), doubling concurrent H200 slots from **264 to 528** (up to 660 in the 5-CTA/SM variants).
2. Stop forcing every sequence into a single wave. Split long sequences proportionally across more lanes, and use a fast CPU time model to check whether adding a second wave or merging extra partial results actually finishes sooner.

```text
ONE-WAVE BOTTLENECK vs WAVEFIT (4-SM Toy Example, Pages = [A,B,C,D,E,F] + 2 short)
====================================================================================

1. FOSCAR (1 slot/SM, 1 wave max)
   SM0: [ Short 1 ] [ ---- idle ---- ]
   SM1: [ Short 2 ] [ ---- idle ---- ]
   SM2: [ Long: A  B  C ]               <-- finishes last (long tail)
   SM3: [ Long: D  E  F ]               <-- 50% of GPU idle after short finish

2. Naive Splitting (splits short too, pushes work to wave 2)
   Wave 1: [S1a][S1b][S2a][S2b] [A][B][C][D]
   Wave 2: [ E ][ F ][ idle ][ idle ] + 2 extra reductions  <-- slower

3. WaveFit (2 slots/SM via 1 warpgroup/CTA + wave-aware split model)
   SM0: [S1] [Long A]   SM1: [S2] [Long B]
   SM2: [Long C][Long D] SM3: [Long E][Long F]
   All 6 long chunks start immediately in wave 1. Zero idle cashiers.
```

Quantization only saves time if the GPU can read those smaller bytes in parallel. Shrinking the box does not help when one worker carries the whole pallet alone.
:::

:::interactive concept
{
  "title": "WaveFit Execution Pipeline on NVIDIA H200",
  "steps": [
    {
      "label": "Stage 01: Candidate Grid",
      "title": "Proportional Page-Cap Binary Search",
      "content": "Whenever KV page counts change (1% to 39% of decode steps), the host binary-searches the smallest page limit P_max >= 2 fitting each wave budget K in {1,2,3,4,6,8,12,16} (plus 24 and 32 for mixed lengths). Longer sequences receive more splits S_i = ceil(P_i / P_max).",
      "icon": "Cpu"
    },
    {
      "label": "Stage 02: Wave Cost Model",
      "title": "Predict Fix + Wave Run + Reduction",
      "content": "The analytical model evaluates T_hat = T_fix + T_run + T_red across 1-warpgroup (528 CTAs/wave) and 2-warpgroup (264 CTAs/wave) layouts. Wave rounding n_wave = ceil(N_CTA / W) captures sudden latency cliffs. Candidates within 1.5% of minimum predicted time tie-break on fewest CTAs.",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: TMA & Affine Fold",
      "title": "One-Warpgroup INT4 Page Loop",
      "content": "Each 128-thread CTA asynchronously prefetches the next 128-token INT4 page (136 B/tok/head) via TMA while computing scores and affine-folded value products on the current page. INT8 mode multiplies query against raw INT4 key codes for <= 4 query heads per KV head.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Adaptive Merge",
      "title": "In-Place Last-CTA or Separate Reduce",
      "content": "Split outputs merge associatively using log-sum-exp rescaling. For proportional splits up to 40 rounds per sequence, the last arriving CTA reduces splits in place via atomic counter and fence, avoiding a second kernel launch. Longer reductions switch to a separate PDL-launched merge kernel.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "WaveFit Median Speedup Over Baselines on H200 (Table 1)",
  "description": "Median kernel speedup (higher favors WaveFit) across 144 equal-length batches and 94 large mixed-length batches (B = 32, 64, 128) on NVIDIA H200 from arXiv:2612.48034.",
  "type": "bar",
  "xKey": "baseline",
  "series": [
    { "name": "Equal Lengths (144 batches)", "dataKey": "equal" },
    { "name": "Mixed Lengths (94 batches)", "dataKey": "mixed" }
  ],
  "data": [
    { "baseline": "FA3 BF16", "equal": 2.97, "mixed": 3.90 },
    { "baseline": "FA3 FP8", "equal": 2.41, "mixed": 3.48 },
    { "baseline": "XQA FP8", "equal": 1.93, "mixed": 6.00 },
    { "baseline": "Zhang FP4", "equal": 1.12, "mixed": 2.43 },
    { "baseline": "FOSCAR INT4", "equal": 1.42, "mixed": 2.87 },
    { "baseline": "FlashInfer NVFP4", "equal": 4.14, "mixed": 11.75 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

### 1. The INT4 Bandwidth Paradox on Hopper

Compressing a transformer KV cache from BF16 to 4 bits cuts logical memory reads sharply. At head dimension $d = 128$ with full 128-token pages, each cached token consumes:
- **FA3 BF16:** `512 bytes` per token per KV head.
- **FOSCAR INT4:** `152 bytes` per token per KV head (`3.37x` lower traffic at equal bandwidth).
- **WaveFit INT4:** `136 bytes` per token per KV head (`3.76x` lower traffic at equal bandwidth; 8 bytes go to per-channel key scale and minimum metadata).

Yet on 94 large mixed-length batches ($B \in \{32, 64, 128\}$, sampled from Mooncake and SemiAnalysis production traces on an NVIDIA H200), FOSCAR beats FlashAttention-3 BF16 by a median of only **`1.46x`**, and actually runs *slower* than BF16 on 16 of the 94 batches.

Why? Compute is not the bottleneck. Effective KV bandwidth is. Defining effective bandwidth as logical KV bytes read (counted once, excluding padding and duplicate reads) divided by measured single-layer attention latency:

$$\text{BW}_{\text{eff}} = \frac{b \cdot H \sum_{i=1}^{B} L_i}{T_{\text{layer}}}$$

On those 94 mixed-length batches, **FA3 BF16 sustains `3.55 TB/s`** median effective KV bandwidth on H200. **FOSCAR sustains only `1.56 TB/s`**. Quantization saved bytes, then threw away more than half the memory controller's bandwidth through wave under-utilization.

WaveFit (`arXiv:2612.48034`, Hung-Wei Lai and Chih-Chung Hsu, National Yang Ming Chiao Tung University, submitted December 30, 2026) recovers that bandwidth, lifting median effective KV bandwidth from **`1.56 TB/s` to `3.89 TB/s`** and hitting **`3.90x`** median speedup over FA3 BF16 (`2.87x` over FOSCAR).

---

### 2. Wave Capacity Math and the One-Wave Trap

Under grouped-query attention (GQA), every KV-cache split requires one thread block (CTA) per KV head $H$. If sequence $i$ uses $S_i$ splits, the kernel launches $N_{\text{CTA}} = H \sum_{i=1}^{B} S_i$ CTAs. Given $N_{\text{SM}}$ streaming multiprocessors and register/shared-memory occupancy $c$ CTAs per SM, wave capacity and wave count are:

$$W = N_{\text{SM}} \cdot c, \qquad n_{\text{wave}} = \left\lceil \frac{N_{\text{CTA}}}{W} \right\rceil$$

On an NVIDIA H200 ($N_{\text{SM}} = 132$), FOSCAR's multi-warpgroup CTA design fits $c = 2$ CTAs per SM, capping a wave at $W = 264$ CTAs. That integer ceiling creates two sharp failure modes:

1. **Wave quantization cliffs.** With $H = 8$ KV heads (Llama-3.1-8B), a batch of $B = 33$ unsplit sequences uses $33 \times 8 = 264$ CTAs, exactly one full wave. Adding a 34th sequence adds just 8 CTAs (a 3% work increase) and pushes execution into a second wave, spiking latency by roughly **50%** at both 8K and 32K contexts.
2. **Long-sequence split starvation.** When a scheduler restricts total CTAs to one wave ($B H \le W$) and reserves at least one split for each sequence, the longest sequence gets at most:

$$S_{\max} = \lfloor W / H \rfloor - (B - 1)$$

Plug in Llama-3.1-8B at $B = 32, H = 8, W = 264$: $\lfloor 264 / 8 \rfloor = 33$, so $S_{\max} = 33 - 31 = \mathbf{2}$ splits. Even if one sequence spans 120K tokens while 31 others sit at 2K, FOSCAR can hand only two splits (16 CTAs out of 264) to the straggler. Qwen2.5-7B ($H = 4$) gets far more breathing room ($S_{\max} = 66 - 31 = 35$), which explains why WaveFit's vLLM step speedup at $B = 32$ mixed lengths is `1.76x` on Llama versus `1.12x` on Qwen.

---

### 3. Wave-Aware Split Selection and the Analytical Cost Model

Shrinking each CTA to a single 128-thread warpgroup lets WaveFit run **$c = 4$ FP16 CTAs per SM** ($W = 528$, doubling H200 wave capacity), and **$c = 5$ CTAs per SM** ($W = 660$) for its INT8 kernel and one FP16 variant.

Still, extra wave capacity alone does not fix skewed batches. Running FOSCAR's old splits on WaveFit's smaller CTAs gives only `1.10x` speedup and slows down 27 of 94 batches. WaveFit searches a structured candidate space $\theta = ((S_i)_{i=1}^{B}, g_{\text{CTA}}, \pi)$ spanning:
- Uniform split counts with $g_{\text{CTA}} \in \{1, 2\}$ warpgroups per CTA.
- Proportional split counts with $g_{\text{CTA}} = 1$ warpgroup per CTA.
- Wave budgets $K \in \{1, 2, 3, 4, 6, 8, 12, 16\}$ (plus `24` and `32` for mixed-length batches), starting from $K_{\min} = \lceil B / \lfloor W/H \rfloor \rceil$.

For each feasible wave budget $K$, WaveFit binary-searches the smallest integer page cap $P_{\max} \ge 2$ such that per-sequence page counts $P_i = \lceil L_i / 128 \rceil$ satisfy:

$$S_i = \left\lceil \frac{P_i}{P_{\max}} \right\rceil, \qquad \sum_{i=1}^{B} S_i \le K \lfloor W / H \rfloor$$

Each candidate $\theta$ is scored with a three-term execution time model calibrated once per GQA configuration on 120 batches (720 total calibration batches, excluded from evaluation):

$$\hat{T}(\theta) = T_{\text{fix}}(\theta) + T_{\text{run}}(\theta) + T_{\text{red}}(\theta)$$

- $T_{\text{fix}}(\theta)$: fixed launch and kernel overhead keyed by GQA shape, split policy, and warpgroups per CTA.
- $T_{\text{run}}(\theta)$: simulated SM execution until the final CTA completes. Waves overlap according to $\bar{u} + \beta(u_{\max} - \bar{u})$, where empirical fits across all six GQA configurations yielded $\beta \approx 0$ (wave start cadence tracks mean wave work, adjusted for partial final-wave SM occupancy).
- $T_{\text{red}}(\theta)$: zero for unsplit sequences; otherwise a base cost plus linear terms in total partial outputs and sequences requiring reduction.

WaveFit picks the candidate with the **fewest CTAs** among all candidates within **1.5%** of $\min_\theta \hat{T}(\theta)$.

**How accurate is the model?** Across 159 timed batches (4,536 total candidates, batch sizes 2 to 64), the model picked the exact fastest candidate on **89 of 159** batches and landed within 5% of optimal on **156 of 159**, with a median within-batch Spearman rank correlation of **`0.97`** (median predicted-to-measured ratio `1.16`). Removing wave rounding from Eq. (1) blows up the >5%-suboptimal failure rate from **`3.1%` (5/159)** to **`60.4%` (96/159)**, adding 57% latency on a single equal-length $B=23, H=8$ test batch.

**Host scheduling overhead:** The planner only re-runs when sequence page counts change (1% to 39% of decode steps) and overlaps planning with GPU execution. Planning averages `0.4` to `4.7 ms` per change, totaling at most **`1.1%`** of decode time (`0.24 ms/step` amortized host prep for WaveFit vs `0.15 ms/step` for FOSCAR).

---

### 4. Kernel Architecture: TMA Prefetch, Affine Folding, and Adaptive Reduction

WaveFit implements its Hopper kernel in **CuTe DSL**. Inside each 128-thread warpgroup CTA, one thread issues asynchronous Tensor Memory Accelerator (TMA) loads for the next 128-token INT4 page while the warpgroup computes on the current page.

**Quantization and dot products.** Keys share a scale $s_r^K$ and minimum $z_r^K$ per channel $r$ within each page; values share $s_t^V, z_t^V$ per token $t$:

$$k_{t,r} \approx s_r^K \hat{k}_{t,r} + z_r^K, \qquad v_{t,r} \approx s_t^V \hat{v}_{t,r} + z_t^V$$

For query $q$, the FP16 path dequantizes keys before scoring $a_t = q^\top k_t / \sqrt{d}$. The INT8 path folds the page-shared key parameters directly into the query **once per page**:

$$a_t \approx \frac{1}{\sqrt{d}} \left( \underbrace{\sum_r (q_r s_r^K) \hat{k}_{t,r}}_{\text{integer code dot}} + \underbrace{\sum_r q_r z_r^K}_{\text{once per page}} \right)$$

Because the INT8 path consumes two 8-bit operand rows per query head, it applies when there are at most 4 query heads per KV head (Llama-3.1-8B qualifies: 32 Q / 8 KV = 4; Qwen2.5-7B uses FP16: 28 Q / 4 KV = 7).

**Affine-folded value accumulation.** Within split $j$ covering tokens $\mathcal{T}_j$, with $\tilde{p}_t = e^{a_t - m_j}$, the CTA folds value scales into weights once and shares the zero-point correction across all output channels:

$$O_j \approx \sum_{t \in \mathcal{T}_j} (\tilde{p}_t s_t^V)\hat{v}_t + \left(\sum_{t \in \mathcal{T}_j} \tilde{p}_t z_t^V\right)(1, \dots, 1)^\top$$

Masking unused slots lets the same kernel handle partial trailing pages in INT4 instead of keeping tail pages in BF16 (as in KIVI), saving a median **`11%`** kernel latency on batches with partial final pages.

**Associative reduction and variant selection.** Partial outputs merge via standard online log-sum-exp rescaling:

$$m = \max_j m_j, \qquad (\ell, U) = \sum_j e^{m_j - m} (\ell_j, O_j), \qquad O = \frac{U}{\ell}$$

WaveFit chooses between two reduction paths:
- **In-place last-CTA reduction:** Each CTA writes its partial output, executes a memory fence, and atomically increments a `(seq, kv_head)` counter. The final CTA merges splits in place (two groups merging even/odd splits before normalizing once), saving a separate kernel launch.
- **Separate merge kernel (PDL):** For uniform splits or when the last CTA would exceed **40 merge rounds** per sequence (each round handles up to 8 query rows), WaveFit switches to FP16 with a separate merge kernel launched via NVIDIA Programmatic Dependent Launch (PDL).

```python
# Conceptual WaveFit dispatch & kernel variant policy (H200, Hopper CuTe DSL).

def plan_wavefit_step(page_counts, gqa_cfg, wave_caps=(528, 264), model_coeffs=None):
    # Only recompute when page_counts change (1-39% of decode steps)
    B = len(page_counts)
    H = gqa_cfg.num_kv_heads
    q_per_kv = gqa_cfg.num_q_heads // H
    best_candidates = []

    for g_cta, W in [(1, wave_caps[0]), (2, wave_caps[1])]:
        splits_per_wave = W // H
        k_min = (B + splits_per_wave - 1) // splits_per_wave
        policies = ["uniform", "proportional"] if g_cta == 1 else ["uniform"]
        budgets = [k for k in (1, 2, 3, 4, 6, 8, 12, 16, 24, 32) if k >= k_min]

        for pi in policies:
            if pi == "uniform":
                for K in budgets:
                    s_u = max(1, (K * splits_per_wave) // B)
                    S = [s_u] * B
                    best_candidates.append((S, g_cta, pi))
            else:
                for K in budgets:
                    # Binary search smallest page cap P_max >= 2 fitting K waves
                    S = binary_search_page_cap(page_counts, K * splits_per_wave)
                    best_candidates.append((S, g_cta, pi))

    # Score T_hat = T_fix + T_run(wave-rounded, beta~0) + T_red
    scored = [(predict_latency(c, page_counts, model_coeffs), c) for c in best_candidates]
    t_min = min(t for t, _ in scored)
    # Tie-break fewest CTAs within 1.5% of minimum predicted latency
    near_opt = [c for t, c in scored if t <= 1.015 * t_min]
    S, g_cta, pi = min(near_opt, key=lambda c: sum(c[0]))

    # Kernel variant selection (40-round cap prevents in-place bottleneck)
    max_rounds = max(S)
    if pi == "proportional" and max_rounds <= 40:
        dtype = "int8" if q_per_kv <= 4 else "fp16"
        return LaunchPlan(S, ctas_per_sm=5 if dtype == "int8" else 4, dtype=dtype, reduce="in_place")
    return LaunchPlan(S, ctas_per_sm=4, dtype="fp16", reduce="pdl_separate")
```

Notice the 40-round guard matters in practice: on a separate stress set of 236 mixed-length batches ($B = 32$ to $128$), WaveFit trailed the fixed 4-CTA/SM FP16 baseline on 30 batches. Removing the 40-round limit nearly tripled regressions to **87 batches**. Raising the minimum page threshold for the 5-CTA/SM FP16 variant from 16 to 32 pages cut regressions to **21 batches** and shrank worst-case slowdown from **47% to 10%**.

---

### 5. Ablation Breakdown and Full H200 Telemetry

The cumulative ablation across all 94 mixed-length batches shows where the speedup actually lives:

| Optimization Stage (Cumulative vs Default FOSCAR) | Median Speedup | Notes |
| :--- | :---: | :--- |
| WaveFit 1-warpgroup kernel only (FOSCAR's splits) | 1.10x | Slows down 27 of 94 mixed-length batches |
| + Proportional splits at minimum wave budget $K_{\min}$ | 1.85x | Eliminates single-sequence tail starvation |
| + Time-model wave budget selection (multi-wave) | 2.62x | Adds +0.77x via wave-rounding cost model |
| + Kernel variant selection (4/5 CTAs, INT8/FP16, in-place) | **2.87x** | Full WaveFit pipeline |

Even when baselines are **oracle-tuned per batch** across every valid split count (giving baselines unfair hindsight):
- Against tuned FOSCAR (`Best measured` across 15 split counts + eager/CUDA graph), WaveFit still leads by **`1.61x`** on mixed lengths (`1.53x` at $B=32$, `1.64x` at $B=64$, `1.66x` at $B=128$) and **`1.36x`** on equal lengths.
- Against tuned Zhang FP4 (12 split counts × 4 modes), WaveFit still leads on **all 94** mixed-length batches (`1.24x` median) and 118 of 144 equal-length batches.
- Energy per kernel call drops **39%** versus FOSCAR and **71%** versus FA3 BF16 (median across 94 batches), even though instantaneous GPU power is higher on 93 of 94 batches.

**Simple heuristic comparison:** On the 159-batch sweep, keeping proportional splits strictly at $K_{\min}$ matches WaveFit at the median yet suffers up to **`2.59x`** worst-case slowdown. Minimizing `longest_split * n_wave` (ignoring reduction costs) suffers up to **`1.46x`** slowdown.

---

### 6. End-to-End vLLM Throughput and Accuracy

Evaluated in **vLLM 0.28** with CUDA graphs (chunked prefill and prefix caching disabled) on an 80 GiB KV-cache budget:
- **Short context ($B=1$, 2K tokens):** Attention is under 10% of step time, so Amdahl's law caps step speedup at `1.03x` to `1.04x`.
- **Cache-filling long contexts (~120K tokens):** Attention nears 90% of step time. Step speedup hits **`1.68x` to `1.81x`** over FOSCAR.
- **Llama-3.1-8B @ ~120K, 80 GiB KV cache:** WaveFit holds **20 concurrent sequences** vs **18** for FOSCAR (`136 B` vs `152 B` per token per KV head), cuts step time from **`41.8 ms` to `25.0 ms`**, and raises throughput from **`431 tok/s` to `799 tok/s`** (**`1.85x`**). Forcing FOSCAR's splits onto WaveFit's kernel slows Llama mixed-length steps by **86%** at the median.
- **Across both models (Qwen2.5-7B-1M, Llama-3.1-8B) and distributions:** WaveFit delivers **`1.65x` to `1.85x`** FOSCAR's throughput (`30%` to `39%` lower GPU energy/token) and **`3.7x` to `5.4x`** FA3 BF16's throughput (mostly from ~4x batch capacity).

Accuracy deltas versus FA3 BF16 in vLLM (Table 3):

| Benchmark | Qwen2.5-7B BF16 | WaveFit (FP16 path) | Llama-3.1-8B BF16 | WaveFit (INT8 path) |
| :--- | :---: | :---: | :---: | :---: |
| GSM8K | 90.90 | 90.22 | 85.97 | 85.97 |
| MATH-500 | 72.08 | 72.16 | 48.60 | 46.07* |
| LongBench F1 (32K) | 42.47 | 42.50 | 41.40 | 41.39 |
| Needle retrieval | 74.91 | 73.91 | 78.38 | 77.55 |
| RULER 120K | 98.40 | 98.20 | 91.00 | 90.60 |
| WikiText-2 PPL (lower better) | 6.561 | 6.582 | 6.184 | 6.226 |

*Note on Llama MATH-500: the -2.53 point drop across 3 runs carries a 95% confidence interval spanning roughly -6 to 0+ points (including zero, though a real quantization drop up to ~6 points cannot be ruled out on multi-step math).*

---

### 7. Architectural Trade-Offs and Production Rules

Three concrete lessons apply to any team writing or tuning low-bit decode attention kernels:

1. **Measure effective KV bandwidth, not theoretical bit-width compression.** An INT4 cache delivering 1.56 TB/s on H200 loses half its headroom before a single dequantization instruction matters. In WaveFit's arithmetic ablation, stripping dequantization saved only `2.9%` and stripping matmuls saved `7.3%`. Scheduling, not bit-unpacking, ate the latency budget.
2. **Never trust a one-wave scheduler on high-H GQA models.** Whenever $H \ge 8$ and $B \ge 32$, one-wave caps silently pin long sequences to 1 or 2 CTAs while idle SMs wait on the straggler. Always model integer wave rounding $\lceil N_{\text{CTA}} / W \rceil$ alongside reduction cost $T_{\text{red}}$.
3. **Cap in-place atomic reductions.** Last-CTA merges erase a launch overhead win quickly when `max_splits` grows past ~40 rounds on heavily skewed batches. A hard round cap plus PDL-launched separate merge protects tail latency far better than unconditional fusion.

WaveFit exposes a sharp tension in serving-engine design: kernel teams spend months shaving 5% off PTX instructions, yet leaving split selection static or one-wave-capped throws away **2.3x** of real throughput on production skewed batches. Until vLLM, SGLang, and FlashInfer make multi-wave cost-aware split planning a first-class scheduler primitive (not a hardcoded per-kernel heuristic), low-precision KV caches will keep underperforming their memory roofline on every real mixed-length traffic trace.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.48034](https://arxiv.org/abs/2612.48034)
- Full Paper HTML (Tables 1 to 3, Equations 1 to 7): [arxiv.org/html/2612.48034v1](https://arxiv.org/html/2612.48034v1)
- Baseline Reference (FOSCAR): [github.com/FutureMLS-Lab/FOSCAR](https://github.com/FutureMLS-Lab/FOSCAR)
- Baseline Reference (KV4 Hopper): [github.com/thomaszhang2661/kv4-hopper](https://github.com/thomaszhang2661/kv4-hopper)
- Runtime Reference (vLLM): [docs.vllm.ai](https://docs.vllm.ai/)
