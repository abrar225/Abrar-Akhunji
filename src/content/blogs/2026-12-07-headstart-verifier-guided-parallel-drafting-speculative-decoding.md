---
title: "HeadStart: Verifier-Guided Parallel Drafting with CUDA Green Contexts"
date: "2026-12-07"
description: "Parallel block drafters like DFlash and DSpark still stall after every verification pass waiting for the next anchor token. HeadStart (arXiv:2612.06227) taps intermediate verifier hidden states at four-fifths depth to overlap packed multi-branch drafting on a 64-SM CUDA green context, delivering 1.03x to 1.11x end-to-end speedups over paired sequential DFlash/DSpark baselines on one H200, and 1.51x over a one-GPU JetSpec++ run on an H100."
seoTitle: "HeadStart: Verifier-Guided Parallel Speculative Drafting"
seoDescription: "How HeadStart overlaps parallel drafting with verification on a CUDA green context, for 1.03x to 1.11x end-to-end speedups over DFlash and DSpark on one H200."
tags: ["HeadStart", "Speculative Decoding", "DFlash", "CUDA Graphs", "Inference Systems", "vLLM", "CUDA"]
author: "Abrar Akhunji"
heroImage: "/images/blog/headstart-verifier-guided-parallel-drafting-speculative-decoding/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 9
  prerequisites: ["dflash-block-diffusion-speculative-decoding", "forespark-work-conserving-speculative-decoding-vllm"]
faq:
  - question: "What is HeadStart and what specific engineering bottleneck does it resolve?"
    answer: "HeadStart (arXiv:2612.06227, Georgia Tech, December 2026) resolves the inter-round serialization bottleneck in speculative decoding with parallel block drafters like DFlash and DSpark. Even when a drafter fills an entire 8-token or 16-token block in one forward pass, it still sits idle for 84% to 87% of each cycle waiting for the target verifier to finish and reveal the next accepted prefix length and anchor token. HeadStart taps intermediate verifier hidden states around four-fifths depth (for example Layer 28 of 36 on Qwen3-4B) to predict top verification outcomes and execute a packed multi-branch draft concurrently on the same GPU."
  - question: "How does HeadStart differ from JetSpec++ and DPara?"
    answer: "JetSpec++ adds a 12-layer foresight adapter (2.32B trainable parameters on Qwen3-8B) and a 2-layer decoder (38 extra layer passes per cycle at J=1) and places the drafter on a second GPU in its primary configuration. DPara fine-tunes the DSpark backbone to precompute draft logits across boundaries, which reduces Qwen3-8B block-8 acceptance length by roughly 17% (from 5.36 to 4.43 tokens). HeadStart keeps both the verifier and drafter frozen, adds only 4.72M learned parameters on Qwen3-8B (0.21% of the drafter checkpoint), overlaps execution on a single GPU via CUDA green contexts, and limits acceptance-length change to -1.69% on average at an 8+4 budget."
  - question: "What are the exact hardware requirements and GPU contention overheads?"
    answer: "HeadStart runs on a single GPU (evaluated on one NVIDIA H200 and one 80 GB NVIDIA H100) without extra devices. To prevent the packed drafter pass from starving the finishing target layers, the runtime binds the drafter stream to 64 Streaming Multiprocessors (SMs) using a CUDA green context while giving the verifier full GPU access. On GSM8K, this shared-GPU contention lengthens the verifier pass by 0.38 to 1.20 ms (2.7% to 5.7%, averaging ~4.6%), while shrinking critical-path draft exposure from 2.40-3.42 ms down to 0.25-0.53 ms and cutting total cycle time by 7.2% to 10.7%."
  - question: "How does HeadStart guarantee lossless output equivalence and CUDA Graph compatibility?"
    answer: "Predicted outcomes only select which speculative continuations are prepared in advance and never authorize token emission. When the verifier completes, an on-device match node checks whether the true boundary and correction/bonus token match a prepared branch (happening on 82.1% to 84.9% of cycles at an 8+4 budget). If it matches, the prepared block is reused and still undergoes normal target verification in the next round; if it misses, a device-conditional fallback drafts sequentially. Fixed branch budgets (Kc+Kb) and static buffers allow the verifier tail, side-stream packed draft, match check, and conditional fallback to live inside one whole-cycle CUDA graph."
---

:::eli5
*Written by Abrar Akhunji*

Picture two chefs working at a single prep counter.

Chef A (the **drafter**) can chop an entire tray of eight vegetables in one fast sweep. Chef B (the **verifier**) inspects every piece on the tray, keeps the good cuts, tosses the first bad slice, and hands back one replacement ingredient.

Here is the catch. Chef A refuses to touch the next tray until Chef B walks all the way to the end of the checklist, signs the clipboard, and hands over the exact replacement item. While Chef B spends 85% of the shift checking trays, Chef A leans against the wall doing nothing.

Parallel block drafters like **DFlash** and **DSpark** fixed half of that problem. Instead of guessing tokens one by one, they generate an entire 8-token or 16-token block in a single five-layer pass. Yet speculative decoding still runs in lockstep: draft, wait, verify, repeat. On an NVIDIA H200, target verification eats **84% to 87%** of each cycle while sequential drafting sits on the critical path for **12% to 15%** (2.40 to 3.42 milliseconds).

**HeadStart** stops waiting for the clipboard to be signed.

Around four-fifths of the way through Chef B's inspection (say, Layer 28 out of 36 on Qwen3-4B), the intermediate notes already telegraph where the tray is about to pass or fail. HeadStart reads those unfinished notes with a tiny probe, picks the most likely outcomes, and lets Chef A prep all of those next trays in one packed batch **while Chef B finishes the last few layers**.

```
SEQUENTIAL BLOCK DRAFTING (DFlash / DSpark)
  [Verifier Layers 0..L (84-87%)] --> Verdict (r, v) --> [Draft Next Block (12-15%)]
                                                          ^-- GPU sits serialized here

HEADSTART OVERLAPPED DRAFTING (Single GPU, Two Streams)
  Stream 1 (Full GPU):  [Verifier 0..e] ---> [Verifier e+1..L] ---> [On-Device Match]
                                 |                                         |
                                 v (Tap Layer e)                           v
  Stream 2 (64 SMs):       [Probe + Early Adapter] --> [Packed B*(Kc+Kb) Draft] --> Hit? Reuse!
                                                                                    Miss? Fallback
```

Nothing changes about the final quality check. Even when a pre-built tray matches the final verdict (which happens **82% to 85%** of the time), it still goes through full target verification in the very next round. If the probe guessed wrong, the GPU triggers a clean fallback draft right on the device.

Instead of adding a giant 14-layer neural network or buying a second GPU to run the drafter, HeadStart adds just **4.7 million parameters** (0.2% of a small drafter) and runs both jobs on one chip. On one H200, it runs **1.03x to 1.11x** as fast as paired sequential DFlash/DSpark runs across 49 configuration–suite combinations. The paper’s largest gain of **54 percentage points** measures the difference after both speeds are normalized to the same autoregressive baseline, not a 54% speedup over DFlash.
:::

:::interactive chart
{
  "title": "Single-H200 Request-Time Speedup over Qwen3 Autoregressive Baseline (x AR)",
  "description": "Comparison of Sequential parallel block drafters vs HeadStart overlapped drafting across representative suites from Table 4 of arXiv:2612.06227 (BF16 greedy, batch size 1, CUDA graphs).",
  "type": "bar",
  "xKey": "config",
  "series": [
    { "name": "Sequential Block Drafter", "dataKey": "sequential" },
    { "name": "HeadStart Overlapped", "dataKey": "headstart" }
  ],
  "data": [
    { "config": "Qwen3-4B DFlash B16 (MATH-500)", "sequential": 6.080, "headstart": 6.615 },
    { "config": "Qwen3-4B DFlash B16 (AIME25)", "sequential": 5.559, "headstart": 6.041 },
    { "config": "Qwen3-8B DSpark B8 (MATH-500)", "sequential": 4.985, "headstart": 5.390 },
    { "config": "Qwen3-8B DSpark B8 (GSM8K)", "sequential": 4.874, "headstart": 5.310 },
    { "config": "Qwen3-14B DSpark B8 (GSM8K)", "sequential": 5.095, "headstart": 5.381 },
    { "config": "Qwen3-14B DFlash B8 (GSM8K)", "sequential": 4.786, "headstart": 5.110 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## The Serialization Tax in Parallel Block Drafting

Block-diffusion and semi-autoregressive drafters such as **DFlash** (`arXiv:2602.06036`) and **DSpark** (`arXiv:2607.05147`) compress proposal generation from $B - 1$ serial forward passes down to a single 5-layer transformer evaluation over one anchor token $a_t$ and $B - 1$ mask slots. That eliminates intra-block autoregressive latency. It does not remove the **inter-round barrier**.

Let $x_t$ denote the confirmed prefix, $a_t$ the current verified anchor, and $d_t = (d_{t,1}, \dots, d_{t,B-1})$ the proposed block. Target verification evaluates $[a_t, d_t]$ across $B$ positions and produces a greedy outcome $o_t = (r_t, v_t)$, where $r_t \in \{0, \dots, B - 1\}$ is the accepted draft prefix length and $v_t$ is the target's emitted token at position $r_t + 1$ (either the correction at the first rejection, or the bonus token when $r_t = B - 1$). Generating $d_{t+1}$ depends on two outputs that only exist after the verifier finishes layer $L$:

1. The outcome pair $o_t = (r_t, v_t)$ defining the next anchor $v_t$ and truncation boundary $r_t$.
2. The target hidden states over the newly accepted tokens $[d_{t,1}, \dots, d_{t,r_t}]$, including late-layer context taps $\ell_{\text{late}}$ near the top of the verifier.

Profiling on a single NVIDIA H200 shows how asymmetric this critical path is. Verification consumes **84% to 87%** of each speculative cycle (13.84 ms to 20.86 ms across Qwen3-4B, 8B, and 14B on GSM8K), while sequential drafting and auxiliary work take **12% to 15%** (2.40 ms to 3.42 ms). Hiding that drafting window cleanly lifts theoretical throughput by **14% to 17%** if verification time and acceptance length stay intact.

Earlier attempts to break this barrier fall into two expensive camps:
- **Heavy state forecasting (`JetSpec++`, `arXiv:2610.19792`)**: Inserts a 12-layer learned foresight adapter (2.32B trainable parameters for Qwen3-8B) and a 2-layer decoder alongside a 1.05B trained drafter. With one refresh ($J=1$), JetSpec++ runs $2 \times 14 + 2 \times 5 = 38$ speculative layer passes per cycle, matching the depth of an entire 36-layer Qwen3-8B verifier pass and placing the drafter on a second GPU in its flagship configuration.
- **Drafter backbone fine-tuning (`DPara`, `arXiv:2609.27396`)**: Retrains the DSpark backbone to prepare representations across acceptance boundaries, reducing Qwen3-8B block-8 acceptance length from **5.36 down to 4.43 tokens** (roughly a **17%** drop).

**HeadStart** (`arXiv:2612.06227`, Disha Maheshwari, Yong Liu, and Yingyan Celine Lin, Georgia Tech, December 2026) avoids both penalties. It keeps the target verifier and drafter transformer bodies **completely frozen**, taps intermediate hidden states already computed during the live verification pass, and runs a packed multi-branch draft on the same GPU via CUDA green contexts.

## Architecture: Predict, Prepare, Match

HeadStart partitions each cycle around a fixed intermediate verifier tap layer $e \approx 0.8 L$:
- **Qwen3-4B** (36 layers, block size 8 and 16): tap $e = 28$, missing late tap $\ell_{\text{late}} = 34$.
- **Qwen3-8B** (36 layers, block size 8): tap $e = 29$, missing late tap $\ell_{\text{late}} = 34$.
- **Qwen3-14B** (40 layers, block size 8): tap $e = 33$, missing late tap $\ell_{\text{late}} = 38$.

Once the verifier finishes layer $e$, it signals a second CUDA stream that executes three lightweight predictors and one packed pass of the frozen drafter while verifier layers $e+1 \dots L$ execute concurrently.

```
Verifier Stream (Full GPU):
  [Layers 0..e] --(CUDA Event)--> [Layers e+1..L] -----------------> [Match Gate]
                                        |                                  |
Draft Stream (64 SMs, Green Context):   v                                  v
  [Pre-staged C_i, E(v)] --> [Probe + Bonus + Adapter] --> [Packed Draft B*(Kc+Kb)]
                                                                           |
                                        o* in O (Hit: 82.1-84.9%) ---------+
                                        o* not in O (Miss) -----> [Fresh Draft Fallback]
```

Formally, the router builds a fixed-cardinality outcome set $\mathcal{O}$ of $K_c$ correction hypotheses and $K_b$ full-accept bonus anchors (written $K_c + K_b$, such as `8+4` or `4+4`). After verification completes with verdict $o^*$, the runtime selects:

$$\widehat{d} = \begin{cases} \widehat{d}^{(o^*)}, & o^* \in \mathcal{O} \quad \text{(hit)}, \\ \text{fresh sequential draft}, & \text{otherwise} \quad \text{(miss)}. \end{cases}$$

Because every reused branch $\widehat{d}^{(o^*)}$ still enters full target verification on the next step, HeadStart never delegates token commitment to the tap probe. Across all validated BF16 greedy evaluation trials on H200, generated outputs match sequential DFlash and DSpark token for token.

### 1. Probability-Aware Outcome Probe

Rather than spending transformer layers to forecast future hidden states, HeadStart probes the live layer-$e$ representation directly. To preserve autoregressive causality without extra verifier passes, position $i$ reads the layer-$e$ hidden state $h_i$ from the **preceding row** and scores each candidate token $v$ against the target's frozen input embeddings $E(v)$ using a rank-256 bilinear projection:

$$s_i(v) = \frac{\langle U V h_i, E(v) \rangle}{\sqrt{d}} + b, \qquad U \in \mathbb{R}^{d \times 256},\; V \in \mathbb{R}^{256 \times d}$$

To bound vocabulary readout cost, the probe restricts scoring at position $i$ to $C_i$, the drafter's **top eight** candidate alternatives to proposed token $d_i$. It then predicts per-position acceptance $a_i$ and conditional replacement score $p_i(v)$ by fusing probe logits with drafter confidence features:

$$a_i = \sigma(b_0 + w_m m_i + w_c^\top c_i + w_h^\top h_i)$$

$$p_i(v) = \frac{\exp(u_i(v))}{\sum_{v' \in C_i} \exp(u_i(v'))}, \qquad u_i(v) = s_i(v) + \alpha_i \log q_i(v)$$

Here $m_i = s_i(d_i) - \max_{v \in C_i^{(m)}} s_i(v)$ is the logit margin against the top-$m$ scored alternatives ($m = 4$ or $8$), and $c_i$ packs three scalar confidence statistics from the drafter distribution $q_i$:

$$c_i = \left[ \frac{\max(\log q_i(d_i), -20)}{5},\; \frac{H(q_i)}{5},\; q_{i,(1)} - q_{i,(2)} \right]$$

For the combination weight $\alpha_i$, HeadStart tests a shared scalar $\alpha$ (`combined`), a confidence-gated variant $\alpha_i^{\text{conf}} = \alpha + g \tanh(\ell_{i1} - \ell_{i2})$ using the drafter's top-2 log-probabilities (only 2,562 learned head parameters on 4B), and a position-indexed variant $\alpha_i^{\text{pos}} = \alpha + v_i$ (4,104 parameters on 8B, 5,128 on 14B).

Crucially, HeadStart does **not** divide $K_c$ equally across block positions. Instead, it scores the joint event that tokens $0 \dots i-1$ pass while position $i$ triggers the first rejection with correction token $v$:

$$\pi_i = (1 - a_i) \prod_{j < i} a_j, \qquad J(i, v) = \pi_i \, p_i(v), \quad v \in C_i$$

Sorting $J(i, v)$ globally across the entire $(B-1) \times 8$ grid lets high-uncertainty positions claim anywhere from zero to all eight candidate slots. Training optimizes a composite loss over recorded sequential trajectories (fitted exclusively on Nemotron Math and CodeAlpaca prompts, with zero benchmark contamination):

$$\mathcal{L} = \mathcal{L}_{\mathrm{BCE}}^{\text{agreement}} + \eta \, \mathcal{L}_{\mathrm{CE}}^{\text{correction}} + \zeta \, \mathbb{E}\operatorname{softplus}\!\left(0.3 + \log J_{(8)}^{-} - \log J_{\mathrm{true}}\right)$$

The margin ranking term pushes the ground-truth `(position, token)` pair above the eighth-highest competing hypothesis $J_{(8)}^{-}$ by at least $0.3$ in log-score space.

### 2. Bonus Selector for Full-Block Acceptance

When every draft token in the block passes ($r_t = B - 1$), no rejection boundary exists, and the next anchor is the verifier's bonus token at the final row. A dedicated bonus selector reads the layer-$e$ hidden vector $h$ at that final position, applies a rank-64 low-rank residual, and passes $\tilde{h}$ through the target's frozen final RMSNorm and LM head:

$$\tilde{h} = h + U_b V_b h, \qquad V_b \in \mathbb{R}^{64 \times d},\; U_b \in \mathbb{R}^{d \times 64}$$

The top $K_b$ vocabulary entries become the candidate bonus anchors. Across Qwen3-4B, 8B, and 14B, this rank-64 module adds just **0.33M, 0.52M, and 0.66M** parameters respectively.

| HeadStart Module (Qwen3-8B, B=8) | Low-Rank Structure | Parameter Count | Share of Drafter Checkpoint |
| :--- | :--- | :--- | :--- |
| **Early-Context Adapter** | Rank 256 residual | 2,097,152 | 0.09% |
| **Outcome Probe & Joint Head** | Rank 256 bilinear + $\alpha_i^{\text{pos}}$ | 2,101,262 | 0.09% |
| **Bonus Selector** | Rank 64 residual | 524,288 | 0.02% |
| **Total Added Parameters** | **All modules combined** | **4,722,702** | **0.21% (DFlash) / 0.20% (DSpark)** |

Compared against JetSpec++'s 2.32B-parameter foresight adapter on Qwen3-8B, HeadStart adds roughly **0.2%** as many parameters while touching zero weights inside the verifier or drafter backbones.

### 3. Early-Context Approximation and Packed Branch Isolation

Knowing $(r, v)$ is half the dependency; the drafter also needs projected target hidden states for any newly accepted draft tokens. Native DFlash/DSpark builds its conditioning feature tensor from multiple verifier taps $\ell_1, \dots, \ell_m$ plus a late tap $\ell_{\text{late}} > e$:

$$z_{\text{full}} = \sum_{k=1}^{m} W_k h^{(\ell_k)} + W_{\text{late}} h^{(\ell_{\text{late}})}$$

At tap $e$, $h^{(\ell_{\text{late}})}$ does not exist yet. HeadStart substitutes $h^{(e)}$ into the frozen projection $W_{\text{late}}$ and learns a low-rank residual $U_a V_a h^{(e)}$ (rank 128 on Qwen3-4B, rank 256 on 8B/14B) trained directly to regress $z_{\text{full}} - z_{\text{early}} = W_{\text{late}}(h^{(\ell_{\text{late}})} - h^{(e)})$:

$$F^{(e)} = \operatorname{Norm}\!\Bigl(\sum_{k=1}^{m} W_k h^{(\ell_k)} + W_{\text{late}} h^{(e)} + U_a V_a h^{(e)}\Bigr)$$

Crucially, only the hypothetical newly accepted prefix rows use $F^{(e)}$ during the speculative packed pass. Once verification finishes, committed prefix tokens overwrite those scratch entries with exact late-layer features.

All $K_c + K_b$ candidate blocks pack into one contiguous tensor of $B(K_c + K_b)$ rows (for example $8 \times 12 = 96$ rows at an `8+4` budget) and run through the 5-layer drafter in a single pass. Custom attention masks enforce **branch isolation**: each branch sees the shared committed history and its own accepted prefix up to $r$, while masking out tokens past its boundary and all sibling branches. For DSpark, only the shared transformer backbone executes inside the packed pass; its Markov readout runs solely on the single winning branch after the verifier's verdict lands.

## Single-GPU Contention Engineering: CUDA Green Contexts & Graph Capture

Running a packed $B(K_c + K_b)$-row transformer pass concurrently on the same GPU as the final verifier layers introduces immediate SM scheduling and L2/HBM bandwidth contention. Left unconstrained, a greedy packed draft stalls the verifier's tail layers, erasing the overlap savings.

HeadStart solves both launch overhead and SM contention at the CUDA runtime level:
1. **Pre-Tap Staging**: Candidate IDs $C_i$, confidence features $c_i$, and candidate embeddings $E(v)$ depend solely on the current proposal $d_t$, not on verifier states. The draft stream precomputes and stages them **before** the verifier reaches layer $e$.
2. **CUDA Green Context Isolation**: The drafter stream executes inside a **CUDA green context pinned to 64 SMs**, while the verifier retains access to the full H200 SM array. Combined with fused draft-layer kernels, this caps verifier slowdown at **2.7% to 5.7%** (**0.38 ms to 1.20 ms**, averaging **~4.6%** across GSM8K).
3. **Whole-Cycle Static CUDA Graph**: Fixed branch counts $(K_c, K_b)$ and static memory buffers let HeadStart capture the verifier tail, side-stream packed draft, on-device branch match, and device-conditional fallback inside **one unbroken CUDA graph** with zero host synchronization.

```python
# Structural illustration of HeadStart's Whole-Cycle Concurrent Graph
# (Reconstructed from Sections 3.1-3.5 and Appendix C of arXiv:2612.06227)

def headstart_cycle_graph(verifier, drafter, probe, bonus_sel, adapter,
                          x_committed, a_t, d_t, q_d, tap_e, Kc, Kb):
    # Stage 0 (Draft Stream, pre-tap): prepare candidate IDs & embeddings from d_t
    C_pool, conf_feats, E_cand = prepare_candidates_async(d_t, q_d, stream=draft_stream)

    # Stage 1 (Verifier Stream, Full GPU): execute target layers 0..tap_e
    h_early_taps, h_tap = verifier.forward_until(x_committed, a_t, d_t, end_layer=tap_e)
    tap_event.record(verifier_stream)

    # Stage 2a (Verifier Stream, Full GPU): finish layers tap_e+1..L
    h_late, logits_ver = verifier.forward_tail(start_layer=tap_e + 1)

    # Stage 2b (Draft Stream, 64-SM Green Context): overlap packed speculation
    with cuda_stream(draft_stream, wait_event=tap_event):
        # Rank top Kc (position, token) pairs & top Kb full-accept bonus anchors
        corr_branches = probe.top_k(h_tap, C_pool, conf_feats, E_cand, k=Kc)
        bonus_branches = bonus_sel.top_k(h_tap[-1], verifier.norm, verifier.lm_head, k=Kb)
        O_branches = concat(corr_branches, bonus_branches)

        # Approximate missing late tap & pack B*(Kc+Kb) rows with branch-isolated mask
        F_approx = adapter.compensate(h_early_taps, h_tap)
        packed_drafts = drafter.packed_backbone(F_approx, O_branches, mask="branch_isolated")
    draft_done.record(draft_stream)

    # Stage 3 (On-Device Match & Conditional Fallback, zero host round-trip)
    verifier_stream.wait_event(draft_done)
    o_star = greedy_verdict(logits_ver, d_t)  # (r_star, v_star)
    hit_idx = device_match(O_branches, o_star)

    if hit_idx >= 0:
        next_block = select_branch(packed_drafts, hit_idx)  # + DSpark Markov readout if used
    else:
        next_block = drafter.sequential_fallback(h_early_taps, h_late, o_star)
    return o_star, next_block
```

### Roofline & Cycle-Time Breakdown

Why does tap depth $e$ sit right at **4/5 of $L$** (H28/H29 on 36-layer models, H33 on 40-layer models)? At $B(K_c + K_b) = 8 \times 12 = 96$ rows, the 5-layer drafter switches from pure memory-bound decode toward moderate arithmetic intensity, taking **1.95 ms to 4.78 ms** depending on model width. Launching earlier than H28 increases contention overlap without improving speed once draft completion hits **100%** before verifier exit; launching at Layer 30+ leaves too few remaining verifier layers, causing the draft pass to spill past the verdict barrier.

| Model & Drafter (H200, GSM8K, 8+4) | Seq. Verifier (ms) | Ours Verifier (ms) | Contention $\Delta$ | Seq. Draft (ms) | Ours Overlap (ms) | Exposed Spill + Avg Fallback (ms) | Total Cycle Reduction | Live Branch Reuse |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3-4B DFlash (B8)** | 13.84 | 14.46 | +0.62 (+4.5%) | 2.40 | 2.20 | 0.00 + 0.25 | **9.4%** (16.25 $\rightarrow$ 14.71) | **84.8%** |
| **Qwen3-4B DSpark (B8)** | 13.91 | 14.29 | +0.38 (+2.7%) | 2.64 | 1.95 | 0.00 + 0.49 | **10.7%** (16.56 $\rightarrow$ 14.78) | **82.1%** |
| **Qwen3-8B DFlash (B8)** | 15.77 | 16.59 | +0.82 (+5.2%) | 2.76 | 2.81 | 0.00 + 0.30 | **8.8%** (18.53 $\rightarrow$ 16.90) | **83.8%** |
| **Qwen3-8B DSpark (B8)** | 15.87 | 16.70 | +0.83 (+5.2%) | 2.99 | 3.85 | 0.00 + 0.36 | **9.5%** (18.86 $\rightarrow$ 17.06) | **83.9%** |
| **Qwen3-14B DFlash (B8)** | 20.86 | 22.06 | +1.20 (+5.7%) | 3.21 | 4.78 | 0.01 + 0.28 | **7.2%** (24.08 $\rightarrow$ 22.35) | **84.9%** |
| **Qwen3-14B DSpark (B8)** | 20.80 | 21.82 | +1.02 (+4.9%) | 3.42 | 4.14 | 0.00 + 0.53 | **7.7%** (24.21 $\rightarrow$ 22.35) | **84.8%** |
| **Qwen3-4B DFlash (B16)** | 14.27 | 14.88 | +0.61 (+4.3%) | 2.45 | 2.66 | 0.00 + 0.29 | **9.3%** (16.72 $\rightarrow$ 15.16) | **82.4%** |

Notice two numbers in that table. First, **spill latency past verifier exit is 0.00 ms** on six of seven pairs (and 0.01 ms on 14B DFlash). Second, the entire 2.40 ms to 3.42 ms sequential drafting block collapses into **0.25 ms to 0.53 ms** of amortized fallback and commit readout overhead.

## Empirical Evaluation: Coverage, H200 Speedups, and H100 JetSpec++ Head-to-Head

### 1. Probe Coverage and Out-of-Domain Generalization

Evaluated across seven benchmark suites (**GSM8K**, **HumanEval**, **MATH-500**, **AIME25**, **MBPP**, **LiveCodeBench**, and out-of-domain **MT-Bench**), the rank-256 outcome probe achieves an average top-8 candidate-pool recall of **90.7%**. Joint correction coverage (requiring both the exact first-rejection boundary $r$ and the exact replacement token $v$) averages **68.1%** at $K_c = 4$, **79.9%** at $K_c = 8$, and **84.8%** at $K_c = 12$.

On math and code suites, $K_c = 8$ joint coverage sits between **72.5% and 89.9%**. On MT-Bench (which is entirely out-of-domain relative to the math/code fitting split), $K_c = 8$ coverage drops to **59.8% to 64.7%**, because open-ended dialogue shifts the verifier's top-8 token distribution more often than symbolic math or code syntax. Meanwhile, the rank-64 bonus selector hits **85.1%**, **89.8%**, and **91.8%** conditional coverage at $K_b = 4, 8,$ and $12$ across all 49 target-drafter-suite pairs.

### 2. Full Single-H200 Request-Time Speedups

Using fixed branch budgets tuned solely on GSM8K and HumanEval and held fixed across all remaining suites (BF16 greedy, batch size 1, CUDA graphs, 2,048-token cap), HeadStart achieves **1.03x to 1.11x** end-to-end speedup over Sequential DFlash/DSpark (**+12 to +54 percentage points** of AR-normalized speedup):

| Configuration (H200, Batch 1) | Budget | GSM8K (Seq $\rightarrow$ Ours) | MATH-500 (Seq $\rightarrow$ Ours) | AIME25 (Seq $\rightarrow$ Ours) | HumanEval (Seq $\rightarrow$ Ours) | LiveCodeBench (Seq $\rightarrow$ Ours) | MT-Bench (Seq $\rightarrow$ Ours) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3-4B DFlash (B8)** | `12+4` | 3.967x $\rightarrow$ **4.365x** (+40pp) | 4.684x $\rightarrow$ **5.118x** (+43pp) | 4.292x $\rightarrow$ **4.648x** (+36pp) | 3.959x $\rightarrow$ **4.347x** (+39pp) | 4.169x $\rightarrow$ **4.525x** (+36pp) | 2.179x $\rightarrow$ **2.393x** (+21pp) |
| **Qwen3-4B DSpark (B8)** | `4+8` | 4.948x $\rightarrow$ **5.330x** (+38pp) | 5.054x $\rightarrow$ **5.434x** (+38pp) | 4.527x $\rightarrow$ **4.867x** (+34pp) | 4.396x $\rightarrow$ **4.741x** (+35pp) | 4.447x $\rightarrow$ **4.744x** (+30pp) | 3.100x $\rightarrow$ **3.316x** (+22pp) |
| **Qwen3-8B DSpark (B8)** | `8+4` | 4.874x $\rightarrow$ **5.310x** (+44pp) | 4.985x $\rightarrow$ **5.390x** (+41pp) | 4.430x $\rightarrow$ **4.762x** (+33pp) | 4.416x $\rightarrow$ **4.797x** (+38pp) | 4.163x $\rightarrow$ **4.445x** (+28pp) | 2.894x $\rightarrow$ **3.089x** (+20pp) |
| **Qwen3-14B DSpark (B8)** | `8+4` | 5.095x $\rightarrow$ **5.381x** (+29pp) | 5.068x $\rightarrow$ **5.337x** (+27pp) | 4.578x $\rightarrow$ **4.766x** (+19pp) | 4.562x $\rightarrow$ **4.805x** (+24pp) | 4.223x $\rightarrow$ **4.402x** (+18pp) | 3.052x $\rightarrow$ **3.178x** (+13pp) |
| **Qwen3-4B DFlash (B16)** | `4+4` | 4.745x $\rightarrow$ **5.200x** (+46pp) | 6.080x $\rightarrow$ **6.615x** (+54pp) | 5.559x $\rightarrow$ **6.041x** (+48pp) | 5.010x $\rightarrow$ **5.428x** (+42pp) | 5.123x $\rightarrow$ **5.532x** (+41pp) | 2.651x $\rightarrow$ **2.877x** (+23pp) |

At the fixed `8+4` budget, early-context approximation reduces average acceptance length $\tau$ by only **-1.69%** across all 49 entries (worst-case -3.69% on Qwen3-4B DSpark MATH-500; Qwen3-4B DFlash MT-Bench actually gained +0.53%).

### 3. Head-to-Head Against JetSpec++ on One 80 GB H100

When evaluated inside JetSpec++'s own serving engine on a single 80 GB H100 GPU (Qwen3-8B, `8+4` budget, tap H29, block size 8), HeadStart outperforms JetSpec++'s 1-GPU foresight baseline by **1.43x to 1.51x**:

| Method (Qwen3-8B on H100) | GPUs | GSM8K Speedup | GSM8K vs 1-GPU JetSpec++ | GSM8K $\tau$ / Reuse | HumanEval Speedup | HumanEval vs 1-GPU JetSpec++ | HumanEval $\tau$ / Reuse |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen AR (baseline)** | 1 | 1.00x | -- | 1.00 / -- | 1.00x | -- | 1.00 / -- |
| **JetSpec++ (B16)** | 1 | 2.86x | 1.00x | 7.66 / 87.1% | 2.50x | 1.00x | 6.81 / 82.2% |
| **HeadStart + DFlash (B8)** | 1 | **4.08x** | **1.43x** | 5.94 / 85.3% | **3.61x** | **1.44x** | 5.28 / 81.7% |
| **HeadStart + DSpark (B8)** | 1 | **4.19x** | **1.47x** | 6.37 / 85.4% | **3.78x** | **1.51x** | 5.77 / 80.0% |
| **JetSpec++ (B16, 2-GPU)** | 2 | 5.30x | 1.85x | 7.65 / 87.1% | 4.65x | 1.86x | 6.92 / 82.5% |

Even though JetSpec++ generates longer 16-token blocks ($\tau = 7.66$), running 38 extra foresight adapter/decoder passes on a single GPU drags its effective decode throughput down to **2.50x-2.86x**. HeadStart keeps all computation on one H100 with a 4.7M-parameter probe and reaches **3.78x-4.19x**.

## Production Trade-Offs and Rules of Thumb

HeadStart exposes two genuine engineering boundaries that serving teams must account for before deploying it in vLLM or SGLang:

1. **Batch-1 Interactivity vs High-Concurrency Saturation**: HeadStart was evaluated strictly at batch size 1 under memory-bandwidth-bound low-concurrency decode, where spare GPU cycles and SMs exist for a 64-SM green context. As request batch size climbs past 16 or 32, the verifier itself becomes compute-bound across all SMs, pushing concurrent-stream contention past the 12% to 15% drafting margin.
2. **Greedy Equivalence vs Non-Greedy Sampling**: Reusing a single deterministic continuation for $(r, v)$ preserves exact greedy outputs, yet stochastic sampling ($T > 0$) requires evaluating target acceptance probabilities across candidate continuations and aligning random draws when branches miss.
3. **Domain Sensitivity of Candidate Pools**: Because the probe restricts corrections to the drafter's top 8 candidates $C_i$, out-of-domain prompts drop pool recall from **92%-96%** (math/code) down to **75%-81%** (MT-Bench). Teams running mixed chat and coding workloads should either widen $C_i$ cautiously or calibrate probes on a representative multi-domain trace corpus.

For low-latency single-user code completion and agentic tool loops where 12% to 15% of every speculative cycle currently evaporates between CUDA graph steps, tapping four-fifths of the verifier's own hidden state buys back that latency without adding a second GPU or retraining the drafter.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.06227: HeadStart: Verifier-Guided Parallel Drafting for Speculative Decoding](https://arxiv.org/abs/2612.06227)
- Block Diffusion Speculative Drafting: [arXiv:2602.06036: DFlash: Block Diffusion for Flash Speculative Decoding](https://arxiv.org/abs/2602.06036)
- Confidence-Scheduled Parallel Drafting: [arXiv:2607.05147: DSpark: Confidence-Scheduled Speculative Decoding](https://arxiv.org/abs/2607.05147)
- Concurrent Foresight Baseline: [arXiv:2610.19792: JetSpec++: Foresight Parallel Drafting with Self Refinements](https://arxiv.org/abs/2610.19792)
- CUDA Execution Isolation: [NVIDIA CUDA Driver API: Green Contexts](https://docs.nvidia.com/cuda/cuda-driver-api/group__CUDA__GREEN__CONTEXTS.html)
