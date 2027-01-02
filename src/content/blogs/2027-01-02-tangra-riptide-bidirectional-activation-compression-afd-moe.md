---
title: "Tangra and Riptide: Adaptive Bidirectional Activation Compression for AFD MoE Serving"
seoTitle: "Tangra & Riptide: Adaptive AFD MoE Compression"
seoDescription: "Tangra cuts AFD MoE median TPOT up to 2.2x and beats DeepEP by 1.76x at 6 bits with norm-fused Hadamard codecs and per-step rate control."
date: "2027-01-02"
description: "In attention-FFN disaggregated (AFD) MoE serving, boundary messages swing 32x between decode-only (0.5-1 MiB) and mixed prefill steps (16-32 MiB), and return paths are up to 5.92x more sensitive to quantization than forward paths. Tangra pairs Riptide (a norm-fused Hadamard codec with format-invariant weight folding) with a per-step Lagrangian rate controller, cutting median TPOT up to 2.2x over BF16 and up to 1.76x over DeepEP FP8."
tags: ["MoE", "Disaggregation", "Quantization", "vLLM", "Triton", "Networking", "Inference"]
author: "Abrar Akhunji"
heroImage: "/images/blog/tangra-riptide-bidirectional-activation-compression-afd-moe/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["fluidpd-in-place-elasticity-prefill-decode-disaggregated-serving", "rtp-llm-alibaba-scale-evolvable-inference-engine"]
faq:
  - question: "What is Tangra and why do static or forward-only AFD codecs leave latency behind?"
    answer: "Tangra (arXiv:2612.50965, Apache-2.0) splits attention and FFN MoE execution across GPU pools and picks forward/return activation precisions independently on every step ({16/16, 8/8, 6/8, 6/6}). Forward-only codecs like DeepEP-8 leave the return transfer in BF16, and static bit widths ignore two measured facts: mixed prefill steps carry 50% to 94% of boundary bytes (16-32 MiB vs 0.5-1 MiB decode), and return paths degrade PPL 1.75x to 5.92x more than forward paths at 4 bits on DeepSeek and Mixtral."
  - question: "How does Riptide switch between 16-bit, 8-bit, and 6-bit precision without duplicating FFN weights?"
    answer: "Riptide applies a fixed normalized Hadamard rotation H (H^T = H = H^-1) to activations on every mode, including 16/16 rotated BF16, and folds W' = W*H into the router, dense FFN, and expert gate/up weights once at load time in FP32 (stored in BF16). That single folded weight copy serves all four precision pairs, saving 19.89 GB (DS-V2-Lite) up to 60.13 GB (Mixtral-8x7B) across FFN GPUs compared with keeping an unfolded BF16 copy."
  - question: "How fast are Riptide's Triton codec kernels compared with DeepEP FP8?"
    answer: "By fusing residual addition, RMSNorm, Hadamard rotation, quantization, and packing into one Triton kernel on the attention side, Riptide avoids extra global memory round trips. At up to 2,048 tokens on H100, a Riptide codec kernel takes 14 to 22 microseconds versus 55 to 67 microseconds for DeepEP FP8. On FFN decode at 256 rows, weight folding skips inverse rotation completely, taking just 1.7 to 1.8 microseconds (d=2048) or 2.4 microseconds (d=4096)."
  - question: "How does the per-step rate controller avoid breaking latency under low load or quality budgets?"
    answer: "The controller maps each step to a bucket defined by step type (decode-only vs mixed) and max attention replica token count, learns online relative latency gaps t_hat_m = A * exp(g_m), and minimizes A*exp(g_m) + lambda*Q_m via a dual price update lambda = max(0, lambda + eta*(Q_m - B)). Host selection takes 43.0 to 45.2 microseconds (~0.05% of step time). On the Azure trace with DS-MoE-16B, it stays within 4% of fixed 6/6 latency at 7.8x lower calibrated quality cost."
---

:::eli5
*Written by Abrar Akhunji*

Imagine two factories connected by a cargo bridge. One factory handles attention (reading recent context). The other runs giant expert networks (MoE FFNs). Every single layer, workers ship boxes of numbers over the bridge to the experts, wait for the experts to process them, and ship boxes of answers back.

Older systems make two clumsy choices on that bridge:
1. **Shrink only outbound boxes.** They pack outgoing trucks tightly in 8 bits, then send the return trucks back half-empty in full 16-bit BF16.
2. **Use one box size all day.** During tiny midnight deliveries (decode-only steps: `0.5` to `1 MiB`), the truck's fixed toll (`46.5 us` on InfiniBand) eats half the trip. Shrinking the box barely helps and can even slow you down because packing takes time. During rush-hour shipments (mixed prefill steps: `16` to `32 MiB`), payload size explodes `32x` and dominates `95%+` of the trip.

Making matters trickier, the two directions do not react the same way to rough packing. On DeepSeek and Mixtral models, squeezing the *return* shipment hurts accuracy up to **5.92x** more than squeezing the *forward* shipment.

**Tangra** adds two pieces: **Riptide**, a super-fast packing machine fused right into the factory's existing assembly step (residual add + RMSNorm), and a **smart dispatcher** that picks separate forward and return box sizes (`16/16`, `8/8`, `6/8`, `6/6`) before every single trip based on real stopwatch times.

```text
ATTENTION-FFN DISAGGREGATED (AFD) BRIDGE TRAFFIC PER MoE LAYER
===========================================================================

1. Native BF16 (baseline)
   Attention --[16b: 16-32 MiB]--> FFN --[16b: 16-32 MiB]--> Attention
   Attention GPUs stall 47-74% waiting on FFN (ShareGPT, H100)

2. Forward-Only Compression (e.g., DeepEP-8)
   Attention --[ 8b:  8-16 MiB]--> FFN --[16b: 16-32 MiB]--> Attention
   Return path stays bloated; separate codec kernel takes 55-67 us

3. Tangra + Riptide (per-direction, per-step, 1 folded weight copy)
   Small decode step (0.5 MiB):  pick 16/16 or 8/8  (avoid pack overhead)
   Mixed prefill step (32 MiB):  pick  6/8  or 6/6  (cut 95%+ byte-bound trip)
   Norm-fused Triton kernel: 14-22 us (vs DeepEP 55-67 us)
   FFN loads W' = W*H once:  saves 19.9 - 60.1 GB (no duplicate BF16 copy)
```

Even better: **asymmetric `6/8`** gives Mixtral nearly half the speed jump of `6/6` (`1.67x -> 1.82x`) while keeping the error bill almost flat (`0.008 -> 0.013`, compared with `0.468` for `6/6`).
:::

:::interactive concept
{
  "title": "Tangra & Riptide Bidirectional Execution Flow",
  "steps": [
    {
      "label": "Stage 01: Rate Pick",
      "title": "Step-Bucketed Lagrangian Mode Selection",
      "content": "Before each step, the controller maps (step_type, max_replica_tokens) to a bucket and scores {16/16, 8/8, 6/8, 6/6} via s_m = A * exp(g_m) + lambda * Q_m. Host scheduling takes 43.0 to 45.2 microseconds (~0.05% of step time) and selects a pre-captured CUDA graph with zero reallocation.",
      "icon": "Activity"
    },
    {
      "label": "Stage 02: Norm-Fused Encode",
      "title": "Residual + RMSNorm + Hadamard + INT6/8 Pack",
      "content": "On the attention GPU, one fused Triton kernel computes residual add, RMSNorm, normalized Tensor-Core Hadamard rotation (r = Hx), symmetric per-token quantization, and packed write directly to the NCCL send buffer. Saves a full global-memory BF16 write/read round trip.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Folded FFN",
      "title": "Unpack-Only Forward & Folded Matrix Multiply",
      "content": "Because W' = W*H was folded once at load time in FP32 (stored in BF16) for all four modes including rotated 16/16, the FFN GPU skips inverse rotation completely. Decoding takes 1.7 to 1.8 microseconds (d=2048) or 2.4 microseconds (d=4096) at 256 rows.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Asymmetric Return",
      "title": "Return Encode & Next-Layer Fused Decode",
      "content": "After expert sums finish, a standalone kernel rotates and packs the return activation y at the return bit width (often higher than forward, e.g., 6/8). Back on the attention GPU, inverse rotation H^T(s_r * q_r) fuses directly into residual add and the next layer's RMSNorm.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "H100 Median TPOT Speedup: DeepEP FP8 vs Riptide (Figure 13)",
  "description": "Verbatim median (p50) TPOT speedup over native BF16 on H100 (HDR 200 IB) from Section 6.1 of arXiv:2612.50965.",
  "type": "bar",
  "xKey": "config",
  "series": [
    { "name": "DeepEP-8/8 (FP8 bidir)", "dataKey": "deepep88" },
    { "name": "Riptide-8/8 (INT8 bidir)", "dataKey": "rip88" },
    { "name": "Riptide-6/6 (INT6 bidir)", "dataKey": "rip66" }
  ],
  "data": [
    { "config": "Qwen3-30B LB", "deepep88": 1.25, "rip88": 1.40, "rip66": 1.53 },
    { "config": "Mixtral-8x7B LB", "deepep88": 1.64, "rip88": 1.70, "rip66": 2.07 },
    { "config": "Mixtral-8x7B SG", "deepep88": 1.74, "rip88": 1.79, "rip66": 2.23 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

### 1. Characterizing AFD Traffic: Why Static Codecs Miss the Target

Attention-FFN disaggregation (AFD) places attention layers and MoE expert pools on separate GPU nodes. Every MoE layer ships a token's hidden state in both directions: $2d$ bytes per token per direction in BF16 (`4,096 B` for DS-V2-Lite, DS-MoE-16B, Qwen3-30B, Qwen3.6-35B at $d=2048$; `8,192 B` for Mixtral-8x7B at $d=4096$).

In **Tangra** (`arXiv:2612.50965`, Johnson Umeike, Lindsey Song, Shubh Sharma, Bahar Asgari, University of Maryland, submitted December 31, 2026, Apache-2.0 `CASL-UMD-CS/tangra`), profiling vLLM 0.26.0 + AFD plugin with dual-batch overlap (DBO) reveals four measurements that break static compression:

1. **Payload sizes swing 32x within one run.** Per micro-batch on H100, decode-only messages hit `0.5 MiB` (`d=2048`) to `1 MiB` (`d=4096`), while mixed steps containing prefill chunks jump to `16 MiB` and `32 MiB` (up to **`72 MiB`** aggregate input on `4A1F-DP`). Mixed steps are only `17%` to `21%` of steps on ShareGPT yet carry ~`50%` of bytes; on LongBench they are `35%` to `39%` of steps and carry **`91%` to `94%`** of transferred bytes.
2. **DBO does not hide boundary waits.** Attention GPUs spend **`47%` to `74%`** of step time awaiting FFN outputs on ShareGPT (`10%` to `65%` on LongBench). Even FFN GPUs stall **`26%` to `31%`** awaiting incoming activations (`4A1F-DP` DS-MoE-16B on H100; up to `30%` for Qwen3-30B on A100).
3. **Hockney crossover splits decode vs mixed steps.** Fitting one-way inter-node NCCL transfers to $t = \alpha + n / \beta$ (Table 2):

| Network Fabric | Fixed Overhead $\alpha$ ($\mu$s) | Bandwidth $\beta$ (GB/s) | Crossover $\alpha\beta$ (KiB) | Payload Share (0.5-1 MiB) | Payload Share (16-32 MiB) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| InfiniBand (HDR 200 Gb/s) | 46.5 | 18.5 | 843 | 38% to 55% | > 95% |
| RoCE ($2 \times 100$ GbE) | 42.2 | 4.95 | 204 | 72% to 83% | > 95% |
| TCP over IPoIB (200 Gb/s) | 61.3 | 1.97 | 118 | 81% to 90% | > 95% |
| TCP over Ethernet (10 GbE) | 63.7 | 1.01 | 63 | 89% to 94% | > 95% |

On HDR 200 IB, decode-only messages sit right near the `843 KiB` crossover: ~half of transfer latency is fixed overhead that compression cannot remove. Mixed-step messages exceed the crossover by `19x` to `39x`.

4. **Forward and return paths have asymmetric quantization tolerance.** At 4 bits after Hadamard rotation, return-path quantization increases perplexity **`1.75x` to `5.92x`** more than forward-path quantization on DS-V2-Lite, DS-MoE-16B, and Mixtral (non-overlapping 95% CIs across WikiText, ShareGPT, and GSM8K). Qwen3-30B and Qwen3.6-35B show overlapping intervals. At 6 bits, return remains harsher on DeepSeek and Mixtral (though single-direction increases stay under `0.6%`); at 8 bits, all changes stay within `0.5%`.

---

### 2. Riptide: Norm-Fused Hadamard Codec & Format-Invariant Folding

Riptide operates on four forward/return bit-width pairs: **`{16/16, 8/8, 6/8, 6/6}`**. It uses integer quantization (INT6/INT8) rather than FP8 so the same codec runs across A6000 (`H1`), A100 (`H2`), and H100 (`H3`).

**Tensor-Core Hadamard rotation & packing.** Each vector $x$ undergoes a fixed normalized Hadamard rotation $r = Hx$ ($H^\top H = I$, no random signs) computed via two stages of Tensor-Core matrix multiplication inside Triton 3.6.0 kernels. For bit width $b \in \{6, 8\}$:

$$s = \frac{\max(\|r\|_\infty, \epsilon)}{2^{b-1} - 1}, \qquad q = \operatorname{clip}\!\left(\operatorname{round}(r/s),\, -2^{b-1},\, 2^{b-1} - 1\right)$$

For $T$ token rows (including CUDA-graph padding rows) and hidden dimension $d$, each payload occupies exactly:

$$\text{Bytes}(T, d, b) = T \left(\frac{d b}{8} + 4\right)$$

At 8 bits, each value takes 1 byte; at 6 bits, values split into separate 4-bit and 2-bit fields, plus one 4-byte FP32 scale per row.

**Format-invariant weight folding (1 copy serves all 4 modes).** On the FFN side, Riptide avoids running an inverse transform $H^\top \hat{r}$ before routing and experts by folding $H$ into input projections once at load time (computed in FP32 to limit rounding error, stored in BF16). Because the normalized Hadamard transform is symmetric ($H^\top = H = H^{-1}$):

$$W' = W H \implies W'(Hx) = W x$$

Folding covers the router, routed and shared expert gate/up projections, shared-expert gate (Qwen3.6-35B), and dense FFN input projections (initial layers of DS-V2-Lite/DS-MoE-16B). Attention weights and FFN output projections stay untouched. `16/16` transmits **rotated BF16** (`s = 1`) rather than native BF16 so one single weight copy serves every precision mode. Table 9 reports the FFN memory saved across all FFN GPUs:

| Model | Shared Folded Set (GB) | Unshared w/ Unfolded Copy (GB) | Memory Saved (GB) |
| :--- | :---: | :---: | :---: |
| DS-V2-Lite | 29.83 | 49.72 | **19.89** |
| DS-MoE-16B | 30.97 | 51.62 | **20.65** |
| Qwen3-30B | 58.01 | 96.69 | **38.68** |
| Qwen3.6-35B | 64.72 | 107.88 | **43.16** |
| Mixtral-8x7B | 90.20 | 150.33 | **60.13** |

**Kernel fusion timing on H1 (A6000, 256 token rows, excluding network):**
- **Attention-side forward encode** (fuses residual add + RMSNorm + Hadamard + quant + pack directly into NCCL send buffer): `9.0` to `10.2 us` (`d=2048`), `13.6` to `15.9 us` (`d=4096`).
- **FFN-side forward decode** (unpack + scale only, no inverse rotation): **`1.7` to `1.8 us`** (`d=2048`), **`2.4 us`** (`d=4096`).
- **Return encode** (standalone after expert reduction): `8.0` to `8.9 us` (`d=2048`), `11.3` to `13.1 us` (`d=4096`). Switching from 8-bit to 6-bit adds at most `1.3 us` (`d=2048`) or `2.3 us` (`d=4096`) while cutting value bytes by 25%.
- **Comparison vs DeepEP FP8 at up to 2,048 tokens on H100:** Riptide codec kernel takes **`14` to `22 us`** versus **`55` to `67 us`** for DeepEP FP8, which dominates mixed steps running without CUDA graph replay.

Zero buffer reallocations occur on mode switches: send/receive buffers are preallocated per peer, direction, and DBO micro-batch slot for the widest format (`16/16`), lower-precision modes transmit only the filled prefix, and each `(mode, token_count)` pair maps to a pre-captured CUDA graph.

---

### 3. Step-Bucketed Adaptive Rate Controller

Each mode $m \in \{16/16, 8/8, 6/8, 6/6\}$ gets a fixed offline-calibrated quality cost $Q_m$ computed as mean PPL increase over WikiText, ShareGPT, and GSM8K relative to rotated BF16 (`16/16`), clipping negative deltas to zero and averaging out-of-order adjacent pairs (Table 10):

| Model | `16/16` Cost | `8/8` Cost | `6/8` Cost | `6/6` Cost |
| :--- | :---: | :---: | :---: | :---: |
| DS-MoE-16B | 0 | 0.0584 | 0.1851 | 0.5427 |
| Qwen3-30B | 0 | 0 | 0.331 | 0.331 |
| Mixtral-8x7B | 0 | 0.008 | 0.013 | 0.468 |

Notice why `6/8` matters on Mixtral: dropping forward bits from 8 to 6 raises calibrated cost from `0.008` to just `0.013` while lifting speedup from `1.67x` to `1.82x`; dropping return bits too (`6/6`) hits `2.01x` but explodes cost to `0.468` (36x higher!). On Qwen3-30B, symmetric sensitivity merges `6/8` and `6/6` to identical cost `0.331`, while `8/8` costs `0`.

Online, the controller solves the average-cost constrained latency minimization problem:

$$\min_{\{m_k\}} \frac{1}{N} \sum_{k=1}^{N} t_k(m_k) \qquad \text{subject to} \qquad \frac{1}{N} \sum_{k=1}^{N} Q_{m_k} \le B$$

via Lagrangian dual ascent per step bucket $u = (\text{step\_type}, \max_{\text{replicas}} T)$:

$$s_m = A \exp(g_m) + \lambda Q_m, \qquad \lambda \leftarrow \max\!\big(0,\, \lambda + \eta (Q_{m_k} - B)\big)$$

Here $A$ is the bucket anchor's smoothed latency (e.g., `8/8`) and $g_m$ is the tracked log-ratio latency gap of mode $m$ against recent anchor observations in bucket $u$. Default budget $B = 0.11$ matches the median half-width of the 95% PPL calibration CIs.

```python
# Conceptual Tangra per-step rate controller (median 43.0-45.2 us on host).
MODES = ("16/16", "8/8", "6/8", "6/6")

class TangraRateController:
    def __init__(self, costs_q, budget_b=0.11, eta=0.05, probe_prob=0.02):
        self.Q = costs_q                 # e.g., Mixtral: {16/16:0, 8/8:0.008, 6/8:0.013, 6/6:0.468}
        self.B = budget_b
        self.eta = eta
        self.probe_prob = probe_prob
        self.lam = 0.0
        self.buckets = {}                # bucket -> {anchor_mode, A, gaps g_m, var, explore_q}
        self.recent_q_avg = 0.0

    def observe(self, bucket, mode, latency_ms):
        b = self.buckets[bucket]
        if mode == b["anchor"]:
            b["A"] = ema(b["A"], latency_ms)
        else:
            b["gaps"][mode] = ema(b["gaps"][mode], math.log(latency_ms / b["A"]))
        self.recent_q_avg = ema(self.recent_q_avg, self.Q[mode])
        # Dual price update keeps average calibrated cost <= budget B
        self.lam = max(0.0, self.lam + self.eta * (self.Q[mode] - self.B))

    def select_mode(self, step_type, max_replica_tokens, rng):
        bucket = (step_type, bucketize(max_replica_tokens))
        b = self.ensure_bucket(bucket)
        if b["explore_queue"]:
            return b["explore_queue"].pop(0)  # alternate anchor vs alternatives
        if rng.random() < self.probe_prob:
            return rng.choice(MODES)          # 2% probe keeps latency gaps fresh
        scores = {m: b["A"] * math.exp(b["gaps"][m]) + self.lam * self.Q[m] for m in MODES}
        s_min = min(scores.values())
        tied = [m for m, s in scores.items() if s <= s_min + b["tol"]]
        # Under B/2 headroom pick fastest tied mode; otherwise pick lowest-cost tied mode
        if self.recent_q_avg < self.B / 2.0:
            chosen = min(tied, key=lambda m: b["A"] * math.exp(b["gaps"][m]))
        else:
            chosen = min(tied, key=lambda m: self.Q[m])
        b["anchor"] = chosen
        return chosen
```

Notice the host overhead: **`43.0` to `45.2 us`** median per step (~`0.05%` of step time). Mode switching itself adds zero measurable latency because all modes share weights and buffers.

---

### 4. Benchmark Telemetry: H100, A100, A6000, and DeepEP Comparison

Evaluated across `H1` (`A6000 48 GB`, RoCE), `H2` (`A100 40 GB`, HDR 200 IB), and `H3` (`H100 80 GB`, HDR 200 IB) on vLLM 0.26.0 + PyTorch 2.11.0 + Triton 3.6.0 (GPUDirect RDMA disabled so codecs are isolated cleanly):

- **Median TPOT speedup vs native BF16 (up to `2.2x` across platforms/workloads):**
  - **Mixtral-8x7B H3 ShareGPT (2,048 users):** `Riptide-6/6` reaches **`2.17x`** (`1.68x` over `Fwd-8`), climbing from `1.08x` at 256 users.
  - **Mixtral-8x7B H3 LongBench (64 users):** `Riptide-6/6` **`1.67x`** vs `Fwd-8` `1.21x` (mixed steps are `73.5%` of BF16 step time).
  - **Qwen3-30B H3 LongBench (224 users):** `Riptide-6/6` **`1.53x`** vs `Riptide-8/8` `1.40x`, `DeepEP-8/8` `1.25x`, `Fwd-8` `1.18x`, `DeepEP-8` `1.12x`.
  - **DP layouts:** `1.33x` DS-V2-Lite on H1 (RoCE), `1.34x` DS-MoE-16B on H3 (IB).
- **Output-token throughput (TPUT) vs BF16:** `1.52x` Qwen3-30B LB (224u), `1.63x` (64u) and **`2.03x`** (384u) Mixtral LB, `1.31x` in DP layouts.
- **Tail latency (p99 TPOT & p99 TTFT):** Even where median TPOT looks flat, p99 improves sharply because queued prefill chunks carry the largest boundary payloads. On DS-MoE-16B H3 ShareGPT (1,024u), `Riptide-8/8` records `0.98x` median TPOT yet cuts **p99 TPOT by `1.25x`** and **p99 TTFT by `1.43x`**. On Mixtral SG (2,048u), `Riptide-6/6` cuts **p99 TPOT by `2.11x`**. On Mixtral p99 TTFT, `Riptide-8/8` cuts **`1.66x` to `1.76x`** vs `Fwd-8` `1.22x` to `1.27x`.
- **DeepEP FP8 head-to-head on H3:** Relative to forward-only `DeepEP-8` FP8, Riptide cuts median TPOT up to **`1.42x` at 8 bits** and **`1.76x` at 6 bits**. On smaller ShareGPT messages (`Qwen3-30B`), `DeepEP-8` drops to `0.86x` and `DeepEP-8/8` drops to `0.80x` while `Riptide-8/8` stays at `0.99x` because Riptide's kernel is `3x` to `4x` faster (`14-22 us` vs `55-67 us`).
- **Azure production conversation trace (DS-MoE-16B):** The adaptive rate controller stays within **`4%`** of fixed `6/6` latency while reducing calibrated quality cost by **`7.8x`**.
- **Stepped load adaptation (DS-MoE-16B, 64 -> 416 -> 64 users, `B=0.11`):** As load climbs, the controller drops rotated BF16 share from **`59%` to `11%`** and raises `6/8` from **`7%` to `39%`**, matching fixed `6/8` (`1.12x`) at `41%` lower calibrated cost (`0.110` vs `0.185`).

**Honest limitations & failure cases:**
1. **Small-message overhead:** On Qwen3-30B H1 ShareGPT (256u), fixed `Riptide-6/6` drops to `0.99x`. On H3 Qwen3-30B LB (128u), `Riptide-8/8` (`1.21x`) beats `Riptide-6/6` (`1.05x`) despite sending more bytes because NCCL send/receive overhead eats 6-bit savings in mixed steps.
2. **Task accuracy exception:** Offline max PPL rise across all 5 models and 5 datasets is `0.30%` (`8/8`), `0.46%` (`6/8`), `1.16%` (`6/6`). On end-to-end GSM8K/HumanEval, only **Qwen3.6-35B** showed statistically significant drops against all three BF16 runs (`-2.4` to `-2.7 pp` on GSM8K at `Fwd-8` and `Riptide-8/8`, though `6/8` and `6/6` held `42.1%` and `40.3%` vs `41.1-41.3%` BF16).
3. **Cold bucket exploration:** On Mixtral at 64 users, mixed steps scatter across many token-count buckets, leaving `93%` to `97%` in exploration during short measurement windows (`1.16-1.17x` vs `1.46-1.65x` fixed).
4. **Equal-weight step budget:** Equation 3 weights every step equally regardless of token count, and finite runs can slightly overshoot `B` (`0.056` measured at `B=0.05`). Also, GPUDirect RDMA was disabled in the paper's benchmark setup, so RDMA-direct hardware may shift crossover sizes downward slightly.

---

### 5. Production Rules of Thumb for Disaggregated MoE Serving

1. **Always compress the return path too, just not always to the same bit width.** Forward-only codecs leave up to half your wire savings sitting on the bridge (`1.21x` vs `1.67x` on Mixtral). Asymmetric `6/8` captures nearly half the extra jump from `8/8` to `6/6` at a tiny fraction of the PPL cost on return-sensitive models.
2. **Fuse codec kernels into RMSNorm and fold Hadamard weights once at load.** A standalone `55-67 us` FP8 codec turns negative on small ShareGPT steps without graph replay (`0.80x` for DeepEP-8/8). Fused `14-22 us` Triton kernels + `W' = W*H` save both latency and `20-60 GB` of duplicate FFN weights.
3. **Never infer fastest precision from byte count alone.** When Qwen3-30B `8/8` beats `6/6` (`1.21x` vs `1.05x`), only online step-bucketed measurement catches the inversion without brittle per-model offline sweeps.
4. **Track p99 TTFT and p99 TPOT separately from median TPOT.** Prefill-heavy mixed steps blow up queue tails first; even a `0.98x` median decode change can slash p99 TTFT by `1.43x`.

The deeper lesson from Tangra is that disaggregated LLM networking should treat precision as a **control signal**, not a static deployment flag. Between a `0.5 MiB` decode step stuck behind InfiniBand's `46.5 us` latency floor and a `32 MiB` prefill chunk saturating the fabric, no single bit width is optimal twice in a row.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.50965](https://arxiv.org/abs/2612.50965)
- Full Paper HTML (Tables 1 to 11, Algorithm 1): [arxiv.org/html/2612.50965v1](https://arxiv.org/html/2612.50965v1)
- Official Code Repository (Apache-2.0): [github.com/CASL-UMD-CS/tangra](https://github.com/CASL-UMD-CS/tangra)
- Baseline Codec Reference (DeepEP): [github.com/deepseek-ai/DeepEP](https://github.com/deepseek-ai/DeepEP)
- Runtime Reference (vLLM): [docs.vllm.ai](https://docs.vllm.ai/)
