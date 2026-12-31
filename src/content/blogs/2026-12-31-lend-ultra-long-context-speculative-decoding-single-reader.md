---
title: "LEND: Ultra-Long-Context Speculative Decoding With One Borrowed Reader Head"
seoTitle: "LEND: 1M-Token Speculative Decoding With One Reader"
seoDescription: "LEND lets 4K-trained parallel drafters hit 4.91 accepted tokens and 3.1-3.4x SGLang speedup up to 1M tokens using one frozen target head group."
date: "2026-12-31"
description: "LEND (Learn Near, Borrow Far) cuts parallel drafter KV cache on Qwen3.5-4B from 20 GiB to 2.5 MiB at 1M tokens by borrowing one frozen target head group for far reads, reaching 4.91 accepted tokens per step and 3.1 to 3.4x SGLang decoding speedup without long-context drafter training."
tags: ["Speculative Decoding", "Long Context", "SGLang", "FlashAttention-3", "KV Cache", "Inference", "CUDA"]
author: "Abrar Akhunji"
heroImage: "/images/blog/lend-ultra-long-context-speculative-decoding-single-reader/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["headstart-verifier-guided-parallel-drafting-speculative-decoding", "forespark-work-conserving-speculative-decoding-vllm"]
faq:
  - question: "What is LEND and what specific bottleneck does it solve in long-context speculative decoding?"
    answer: "LEND (Learn Near, Borrow Far, arXiv:2612.45079) decouples local token continuation from long-range context retrieval in parallel speculative drafters like DFlash and DSpark. Instead of forcing the drafter to build its own full-history KV cache (which adds 20 GiB at 1M tokens on Qwen3.5-4B) or train on expensive 64K sequences, every draft layer attends locally to a 128-token near window (2.5 MiB) and borrows frozen copies of one high-scoring attention head group from the target model to read the target's existing KV cache."
  - question: "How does LEND compare to sliding-window drafters and long-context DSpark training?"
    answer: "On Qwen3.5-4B across 20 long-input benchmarks from 32K to 1M tokens, DSpark trained at 4K averages 1.87 accepted tokens per step, DSpark restricted to a 4K sliding window averages 2.83, and DSpark given three extra epochs of LongAlign-10K training (up to 64K) averages 3.73 before dropping to 3.09 at 128K and 2.79 at 1M. LendSpark, trained only on sequences up to 4K tokens, averages 4.91 across 32K to 1M and still holds 4.13 at 1M tokens."
  - question: "How much GPU memory and round latency overhead does LEND add in production?"
    answer: "On Qwen3.5-4B in BF16, the target holds 32 KiB per token across 8 full-attention layers (plus fixed linear-attention state across 24 layers). DFlash and DSpark add 20 KiB per token (a 62.5% KV cache increase), reaching 2.5 GiB at 128K and 20 GiB at 1M. LEND keeps only a 128-token near window, fixing its own KV cache at 2.5 MiB regardless of prompt length. With fused FlashAttention-3 block scoring selecting 1,024 tokens per round, selection adds 0.6% to 1.1% to a round and keeps draft time at 1.89 to 1.97 ms from 4K to 1M tokens."
  - question: "How does LEND integrate into serving engines like SGLang without relocating KV blocks?"
    answer: "During the target model's verification pass, the reader's heads already attend over the KV cache for the last 8 accepted tokens. LEND modifies the FlashAttention-3 kernel to sum attention weights over 64-token blocks inside that pass, then keeps the 2 most recent blocks plus the top 14 highest-scoring blocks (1,024 positions total). Because the drafter runs frozen copies of the target's query projection against the target's keys and values at their original RoPE or YaRN positions, no blocks are copied or re-indexed."
---

:::eli5
*Written by Abrar Akhunji*

Picture a novelist and a fast typist sharing one long research binder. The binder holds a million tokens of source code, tool logs, and chat transcripts.

The novelist is the target language model. Slow, careful, and paid to read the whole binder once. The typist is the speculative drafter. Cheap, fast, and tasked with guessing the next seven words so the novelist can check all seven in one glance instead of writing one word at a time.

Standard parallel drafters like DFlash and DSpark make a strange mistake. They force the typist to build a private photocopy of the entire million-token binder. On Qwen3.5-4B, that extra copy eats 20 GiB of GPU memory on top of the novelist's cache. Worse, if the typist only practiced on 4,000-token pamphlets during training, handing it a 1,000,000-token binder breaks its guesses. At 128K tokens, DSpark drops to 1.31 accepted tokens per step and actually runs slower than turning speculative decoding off.

Some teams try giving the typist blinders: "Only read the last 4,000 words." That stops the memory leak, but it blinds the typist whenever the answer depends on a variable name or log line from page three.

**LEND (Learn Near, Borrow Far)** fixes this with a simpler rule. The typist only reads the last 128 tokens itself. Whenever it needs something older from the binder, it borrows the novelist's own reading glasses: one single group of attention heads that already knows how to point straight at the right sentence in the binder.

```text
HOW DIFFERENT DRAFTERS READ A 1M-TOKEN PROMPT (Qwen3.5-4B)
==========================================================================

1. Standard Parallel Drafter (DSpark / DFlash)
   Draft cache: [===========================================] 20 GiB
   Draft time:  8.66 ms/round at 1M (slower than target alone)
   Trained on 4K -> falls off a cliff at 128K (1.31 tok/step)

2. Sliding-Window Drafter (DSpark 4K window)
   Draft cache: [==] ~80 MiB (fixed)
   Blind spot:  drops everything older than 4,096 tokens
   Long inputs: stalls at 2.65 to 2.94 tok/step

3. LEND (LendSpark)
   Own cache:   [=] 2.5 MiB (fixed 128-token near window)
   Far read:    frozen copy of 1 target head group (layer 19, KV head 3)
                reads 1,024 selected tokens from the target's KV cache
   Draft time:  1.97 ms/round at 1M (flat from 4K to 1M)
   Long inputs: 4.91 avg tok/step (32K-1M), 4.13 tok/step at 1M
```

Notice the mental model. Writing the next token blends two jobs: grammar and local flow (which only care about the last 128 tokens), and long-range facts (which the target already indexed). You do not need to pay a tiny drafter to re-learn long-context retrieval from scratch. You just let it borrow the one reader head group that already works at a million tokens.
:::

:::interactive concept
{
  "title": "LEND Execution Pipeline: Learn Near, Borrow Far",
  "steps": [
    {
      "label": "Stage 01: Near Read",
      "title": "Fixed 128-Token Local Window",
      "content": "Each of the 5 draft layers runs trainable Q, K, and V projections over the current 8-token block (last accepted token plus 7 mask tokens) and the last W = 128 tokens of fused target hidden states. Drafter KV cache stays fixed at 2.5 MiB on Qwen3.5-4B from 4K to 1M tokens.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 02: FA-3 Block Score",
      "title": "Fused Scoring During Verification",
      "content": "When the target verifies the previous block, its FlashAttention-3 kernel sums attention weights from the reader heads (layer 19, KV head 3 on Qwen3.5) across the last 8 accepted tokens for each 64-token block. This adds 0.001 ms at 4K and 0.084 ms at 1M (under 1.1% of the round including picking).",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: Borrowed Far Read",
      "title": "Frozen Target Query Against Original Cache",
      "content": "The picker keeps the 2 most recent 64-token blocks plus the top 14 scoring blocks (1,024 tokens total). All 5 draft layers run frozen copies of the reader's query projection against the target's existing KV cache at original RoPE or YaRN positions. Zero tokens are moved or re-indexed.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Near-Gated Fusion",
      "title": "Sigmoid Gate & 7-Token Block Emission",
      "content": "The far-read output (4 heads on Qwen3.5) is repeated to match the draft layer's 16 heads, scaled by a learned sigmoid gate computed from the near-read state, and added back to the near read. One pass emits 7 draft tokens for parallel target verification.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Accepted Tokens per Step: 4K-Trained LEND vs Baselines (Qwen3.5-4B)",
  "description": "Mean greedy acceptance length (target token included, max 8) across 20 long-input benchmarks from Table 5 of arXiv:2612.45079. Only DSpark + LongAlign trained on sequences above 4K (up to 64K).",
  "type": "bar",
  "xKey": "length",
  "series": [
    { "name": "DFlash (4K trained)", "dataKey": "dflash" },
    { "name": "DSpark (4K trained)", "dataKey": "dspark" },
    { "name": "DSpark + LongAlign (64K)", "dataKey": "longalign" },
    { "name": "LendSpark (4K trained)", "dataKey": "lendspark" }
  ],
  "data": [
    { "length": "32K", "dflash": 2.21, "dspark": 2.71, "longalign": 4.35, "lendspark": 4.88 },
    { "length": "64K", "dflash": 1.39, "dspark": 1.75, "longalign": 4.12, "lendspark": 5.18 },
    { "length": "128K", "dflash": 1.12, "dspark": 1.31, "longalign": 3.09, "lendspark": 5.10 },
    { "length": "1M", "dflash": 1.14, "dspark": 1.38, "longalign": 2.79, "lendspark": 4.13 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

### 1. Why Parallel Drafters Break Past 4K Tokens

Speculative decoding trades idle compute during verification for fewer memory-bound decode steps. Parallel block drafters like DFlash and DSpark execute a 5-layer draft network once per round to propose 7 tokens ahead (an 8-token verification block including the target's previous accepted token). That works well at 4K context. It collapses at 128K and 1M.

Two distinct failures happen together. First, distribution drift: a drafter trained on sequences capped at 4,096 tokens learns keys, values, and query patterns that fail to route attention over 32K to 1M positions. On Qwen3.5-4B, DSpark's greedy acceptance length drops from 4.52 on general-purpose short benchmarks down to 2.71 at 32K, 1.75 at 64K, and 1.31 at 128K. At 128K, DSpark accepts the first draft token in only 21% of rounds and all 7 draft tokens in 0% of rounds.

Second, memory and bandwidth overhead. Hybrid targets like Qwen3.5-4B cut target KV cache aggressively by using linear attention in 24 of 32 layers and full attention in only 8 layers (4 KV heads, head dimension $d_h = 256$, BF16). That puts the target KV cache at exactly:

$$\text{Target KV}_{\text{Qwen3.5-4B}} = 8 \times 2 \times 4 \times 256 \times 2\text{ B} = 32\text{ KiB/token}$$

A 5-layer parallel drafter (DFlash or DSpark) keeps full attention at every draft layer. Per Appendix D.2 of `arXiv:2612.45079`, the drafter allocates $20\text{ KiB/token}$ across those 5 layers: a **62.5% KV cache surcharge** on top of the hybrid target. At 128K tokens, the drafter alone occupies $2.5\text{ GiB}$. At 1M tokens, it balloons to $20\text{ GiB}$ per request. And because the drafter runs a full attention sweep over its own growing cache on every round, draft pass latency in SGLang climbs from `1.63 ms` at 4K tokens to `8.66 ms` at 1M tokens. DSpark stops speeding up the model and drops to `0.74x` to `0.92x` of target-alone speed at 128K to 1M.

LEND (**L**earn **N**ear, **B**orrow **F**ar), published December 28, 2026 by Xiaolin Lin, Jingcun Wang, Kai-Chiang Wu, Bing Li, and Grace Li Zhang at TU Darmstadt (`TUDa-HWAI/LEND`), removes both failures without adding long-context training.

---

### 2. One Reader Head Group Is Enough

The paper starts with an empirical measurement on the target model itself. Not every head needs to participate in long-range retrieval. Across RULER's three multi-key needle-in-a-haystack tasks at 128K tokens (inside every tested target's native window), the authors rank every key-value head group by the mean attention mass its best 4 query heads place on the answer-bearing sentence while predicting the answer.

Three results stand out from Appendix C.1 and Table 7:

- **Qwen3.5-4B** (262K native window, YaRN factor 4 for 1M): 0-indexed **layer 19, KV head 3** (all 4 query heads). Attention share on the needle averages `0.67` at 128K, `0.68` at 32K, and `0.49` at 1M (multi-key), or `0.79` at 128K and `0.71` at 1M (single needle).
- **Qwen3.5-9B** (262K native window, YaRN factor 4 for 1M): exact same slot, **layer 19, KV head 3**. Score is `0.63` at 128K, `0.66` at 32K, and `0.51` at 1M (multi-key).
- **MiniCPM5-15B-A2.5B** (524K native full-attention window, YaRN factor 2 for 1M): **layer 20, KV head 1**, taking the 4 highest-scoring query heads out of 16 (heads `21, 23, 25, 26`). Score is `0.89` at 128K, `0.90` at 4K, and `0.93` at 32K.

Calibration needs zero gradient steps and 21 to 30 needle prompts per target.

More surprising is Table 1 (1 epoch of training, Qwen3.5-4B): copying that **single** group into every draft layer beats assigning five different groups, beats borrowing both ranks 1 and 2 meaningfully, and beats copying five whole target layers with trained Q projections.

| Draft-layer far-read design (1 epoch, Qwen3.5-4B) | Short | 32K | 64K | 128K |
| :--- | :---: | :---: | :---: | :---: |
| Single reader (layer 19, KV head 3) in all 5 layers | 4.43 | 4.54 | 4.83 | 4.74 |
| Ranks 1 and 2 borrowed in all 5 layers | 4.44 | 4.57 | 4.85 | 4.75 |
| Five distinct groups (reader in layer 2) | 4.40 | 4.39 | 4.64 | 4.53 |
| Five distinct groups (reader in layer 1) | 4.37 | 4.22 | 4.42 | 4.30 |
| Five copied target layers (Q trained, no near window) | 4.23 | 3.94 | 4.10 | 4.00 |
| Five copied target layers (Q, K, V frozen) | 4.13 | 3.80 | 3.92 | 3.81 |
| Trained with no far read (128-token window only) | 4.23 | 3.24 | 3.34 | 3.19 |

Freezing beats fine-tuning too. When the reader's query projection is left trainable (still 1 epoch), acceptance falls from `4.51` to `4.81` down to `4.19` to `4.44` (and `4.38/4.44/4.79/4.64` in Table 6). Short-sequence training actively harms a long-range retrieval head if you let AdamW or Muon update its weights.

---

### 3. Mathematical Formulation of a LEND Draft Layer

Let $\mathbf{C} \in \mathbb{R}^{t \times d}$ denote the fused context features produced by projecting and RMS-normalizing hidden states from 5 target layers (layers `3, 11, 19, 23, 31` on Qwen3.5; layers `3, 10, 17, 20, 27` on MiniCPM5-15B-A2.5B). At draft layer $\ell \in \{1, \dots, 5\}$, let $\mathbf{Z}_\ell \in \mathbb{R}^{B \times d}$ be the block representations (size $B = 8$: last accepted token plus 7 mask tokens).

**Near read (learned, fixed window $W = 128$).** Concatenate the trailing window and the active block, $\mathbf{X}_\ell = [\mathbf{C}_{t-W+1:t};\, \mathbf{Z}_\ell]$:

$$\mathbf{Q}_\ell = \mathbf{Z}_\ell W_\ell^Q, \quad \mathbf{K}_\ell = \mathbf{X}_\ell W_\ell^K, \quad \mathbf{V}_\ell = \mathbf{X}_\ell W_\ell^V$$

$$\mathbf{h}_\ell^{\text{near}} = \operatorname{softmax}\!\left(\frac{\mathbf{Q}_\ell \mathbf{K}_\ell^\top}{\sqrt{d_h}}\right)\mathbf{V}_\ell \in \mathbb{R}^{B \times H d_h}$$

Here $W_\ell^Q, W_\ell^K, W_\ell^V$ are trained from scratch on sequences capped at 4,096 tokens. Because $W = 128$ never grows, the drafter stores exactly $128 \times 20\text{ KiB} = 2.5\text{ MiB}$ of KV cache on Qwen3.5-4B at any prompt length. Increasing $W$ to `256` or `512` shifts acceptance by at most `0.06` tokens per step (Table 6).

**Far read (borrowed, frozen).** Let $(s, g)$ be the calibrated target layer and KV head group, and let $\mathbf{K}_t^{(s,g)}, \mathbf{V}_t^{(s,g)}$ be the slice already sitting in the target's KV cache:

$$\mathbf{h}_\ell^{\text{far}} = \operatorname{softmax}\!\left(\frac{\mathbf{Z}_\ell W_{s,g}^Q \,\mathbf{K}_t^{(s,g)\top}}{\sqrt{d_h}}\right)\mathbf{V}_t^{(s,g)}$$

All 5 draft layers share the exact same frozen $W_{s,g}^Q$. Zero trainable weights live inside the far read. Because both query and key spaces come verbatim from the target model, RoPE/YaRN relative distances remain well-calibrated up to 1M tokens even though the drafter never saw a sequence longer than 4,096 tokens during training.

**Near-gated fusion.** The far read produces $H_g = 4$ heads, so $\operatorname{rep}(\cdot)$ broadcasts them to match the layer's $H = 16$ heads. A learned linear gate conditioned on the near read scales the far signal token by token:

$$\mathbf{o}_\ell = \operatorname{rep}\!\left(\mathbf{h}_\ell^{\text{far}}\right) \odot \sigma\!\left(\mathbf{h}_\ell^{\text{near}} W_\ell^G\right) + \mathbf{h}_\ell^{\text{near}}$$

That matrix $W_\ell^G \in \mathbb{R}^{H d_h \times H d_h}$ is the only trainable parameter matrix LEND adds to a draft layer. Output projection $W_\ell^O$, residual add, and MLP stay identical to DFlash or DSpark.

---

### 4. Dense Training, Sparse Selection, and the Fused FA-3 Kernel

Training uses **direct mode**: every draft layer reads all cached tokens of the reader head group across the 4K training sequence. No sparse indexers, no block masking, no long-context dataset required. The paper trains all drafters for 3 epochs over 1.35M Open-PerfectBlend sequences (self-distilled from each target with thinking off, capped at 4,096 tokens), optimizing weight matrices with Muon (weight decay `0.1`) and remaining parameters with AdamW (`lr` cosine `4%` warmup, batch size `512` sequences, up to `512` random 7-token blocks per sequence).

At inference on long prompts, **selection mode** activates with the exact same weights. Once per speculative round, during the target's verification pass, the reader's 4 query heads already compute attention scores over the entire KV cache for the trailing 8 accepted tokens. LEND fuses a 64-token block reduction directly into that FlashAttention-3 kernel pass, then picks:
1. The **2 most recent** 64-token blocks (128 tokens).
2. The **14 highest-scoring** older blocks (896 tokens).

Total far-read budget: $16 \times 64 = 1{,}024$ tokens, regardless of whether the prompt is 32K or 1M tokens. Unlike FreeLong, LEND never compacts or re-indexes selected blocks next to the cursor. They stay at their original target KV cache page addresses with their original rotary positions intact.

```python
# Conceptual SGLang / FlashAttention-3 integration for one speculative round.
# Reader slot on Qwen3.5-4B/9B: target_layer=19, kv_head=3, q_heads=[12,13,14,15].

def verify_and_select_blocks(target_model, input_ids, kv_pool, reader_cfg):
    # Inside target layer 19's modified FlashAttention-3 kernel:
    # For each K/V tile of 64 tokens across the last 8 accepted query positions,
    # accumulate block_score[b] += sum(softmax_weights[q_last8, reader_q_heads, b*64:(b+1)*64])
    logits, hidden_states_5l, block_scores = target_model.forward_verify_with_fa3_score(
        input_ids, kv_pool,
        score_layer=reader_cfg.layer,          # 19
        score_kv_head=reader_cfg.kv_head,      # 3
        score_q_heads=reader_cfg.q_heads,      # all 4 on Qwen3.5; [21,23,25,26] on MiniCPM5
        block_size=64,
        last_n_accepted=8,
    )
    num_blocks = block_scores.shape[-1]
    recent = [num_blocks - 2, num_blocks - 1]
    # Mask recent blocks, pick top-14 older blocks (total <= 1,024 tokens)
    older_scores = block_scores.clone()
    older_scores[recent] = float("-inf")
    top14 = torch.topk(older_scores, k=min(14, num_blocks - 2)).indices
    selected_blocks = torch.cat([top14, torch.tensor(recent, device=top14.device)])
    return logits, hidden_states_5l, selected_blocks


def lend_draft_layer_forward(layer, Z, C_near128, reader_kv_pool, selected_blocks, W_q_frozen):
    # 1. Near read: fixed W=128 window (2.5 MiB total across 5 layers)
    X = torch.cat([C_near128, Z], dim=0)       # shape: [128 + 8, d]
    Q_near = layer.w_q(Z)                      # [8, H * d_h]
    K_near, V_near = layer.w_k(X), layer.w_v(X)
    h_near = flash_attn_varlen(Q_near, K_near, V_near)

    # 2. Far read: gather 16 selected 64-tok pages in place (original RoPE/YaRN intact)
    Q_far = F.linear(Z, W_q_frozen)            # [8, 4 * d_h], zero trainable params
    K_far, V_far = gather_paged_kv(
        reader_kv_pool,
        layer=layer.reader_layer,
        kv_head=layer.reader_kv_head,
        block_indices=selected_blocks,         # <= 1,024 positions total
    )
    h_far = flash_attn_varlen(Q_far, K_far, V_far)

    # 3. Near-gated fusion (W_gate is the only added trainable matrix)
    gate = torch.sigmoid(layer.w_gate(h_near)) # [8, H * d_h]
    h_far_rep = h_far.repeat_interleave(layer.num_heads // 4, dim=-1)
    out = layer.w_o(h_far_rep * gate + h_near)
    return layer.mlp(out + Z)
```

Notice the quality impact of dropping from all 1M tokens down to 1,024 selected tokens: in Table 6, acceptance changes by `0.02` tokens per step or less across 32K, 64K, and 128K (`4.88/5.18/5.10` selected vs `4.89/5.16/5.08` dense).

---

### 5. Roofline Analysis and SGLang Round-Time Telemetry

Why does LendSpark hold flat draft latency while DSpark explodes? Check the HBM bytes moved by the drafter per round on a single NVIDIA H100 SXM5 (3.35 TB/s HBM3 bandwidth) at batch size 1 and prompt length $N = 1{,}000{,}000$:

- **DSpark (full private KV cache):** Reads $20\text{ GiB}$ of KV cache across 5 layers in BF16. Even at ideal sustained HBM utilization, transferring $20\text{ GiB}$ at $3.35\text{ TB/s}$ imposes a hard latency floor of $6.4\text{ ms}$ for KV traffic alone before counting weight loads, softmax, or sequential head compute. Measured SGLang draft pass: **`8.66 ms`**.
- **LendSpark (direct mode):** Reads $2.5\text{ MiB}$ near window plus **one** target KV head slice ($2 \times 256 \times 2\text{ B} = 1\text{ KiB/token} \approx 0.98\text{ GiB}$ across 1M tokens) shared across 5 draft layers. Measured draft pass: **`3.69 ms`**.
- **LendSpark (selection mode):** Reads $2.5\text{ MiB}$ near window plus $1{,}024\text{ tokens} \times 1\text{ KiB} = 1.0\text{ MiB}$ of far KV cache (resident in H100 L2 cache across all 5 layers since H100 L2 is `50 MB`). Arithmetic and HBM traffic stay flat from 4K to 1M. Measured draft pass: **`1.97 ms`**.

Table 23 of `arXiv:2612.45079` gives the full single-request SGLang breakdown on Qwen3.5-4B (RULER, 1x H100, greedy):

| Engine / Drafter | Draft 4K / 32K / 128K / 1M (ms) | Verify 4K / 32K / 128K / 1M (ms) | Tok/step (1M) | Time/tok @ 1M (ms) |
| :--- | :---: | :---: | :---: | :---: |
| Target alone | n/a | n/a | 1.00 | 15.80 |
| DFlash (4K trained) | 1.16 / 1.31 / 1.97 / 8.21 | 5.05 / 5.38 / 6.44 / 16.48 | 1.07 | 23.30 |
| DSpark (4K trained) | 1.63 / 1.78 / 2.44 / 8.66 | 5.01 / 5.36 / 6.42 / 16.49 | 1.18 | 21.37 |
| LongSpark | 2.27 / 2.31 / 2.33 / 2.26 | 5.01 / 5.39 / 6.49 / 16.57 | 2.75 | 6.85 |
| LendFlash (selection) | 1.43 / 1.49 / 1.50 / 1.53 | 5.06 / 5.46 / 6.56 / 16.64 | 3.72 | 4.88 |
| LendSpark (direct) | 1.86 / 1.96 / 2.15 / 3.69 | 5.05 / 5.45 / 6.55 / 16.57 | 3.83 | 5.27 |
| **LendSpark (selection)** | **1.89 / 1.92 / 1.94 / 1.97** | **5.05 / 5.42 / 6.52 / 16.61** | **4.06** | **4.56** |
| LendFly2 (selection) | 4.49 / 4.56 / 4.58 / 4.60 | 5.00 / 5.40 / 6.50 / 16.60 | 4.14 | 5.12 |

Breakdown of LEND's selection overhead on LendSpark (Table 23 bottom row):
- **FA-3 fused scoring:** `0.001 ms` (4K), `0.001 ms` (32K), `0.012 ms` (128K), `0.084 ms` (1M).
- **Top-14 block pick:** `0.04 ms` (4K), `0.04 ms` (32K), `0.06 ms` (128K), `0.12 ms` (1M).
- **Sparse far read:** `0.08 ms` flat across 4K, 32K, 128K, and 1M.
- **Total selection share of round:** `0.6%` at 4K/32K, `0.8%` at 128K, `1.1%` at 1M.

LendFly2 hits the highest acceptance (`4.92` to `5.00` avg on long inputs) yet loses on wall-clock decode (`2.12x` vs `2.88x` on Qwen3.5-4B short sets; `5.12 ms/tok` vs `4.56 ms/tok` at 1M) because its Hidden Correction module executes the LM head output distribution 7 times per draft round, inflating draft time to `4.49 to 4.60 ms`.

---

### 6. Long-Output Throughput, Concurrency, and Honest Caveats

On sustained 4,096-token generations (Table 24, Qwen3.5-4B, 1x H100, EOS ignored):

| Prompt Length | Target Decode (tok/s) | DSpark Decode (speedup) | LendSpark Decode (speedup) | LendSpark E2E w/ Prefill (speedup) | 4-Req Throughput (tok/s, speedup) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 32K | 219 | 461 (2.11x) | 742 (3.39x) | 668 (3.15x) | 1,756 (2.83x) |
| 64K | 203 | 259 (1.28x) | 755 (3.73x) | 596 (3.15x) | 1,235 (2.67x) |
| 128K | 177 | 145 (0.82x) | 679 (3.83x) | 422 (2.76x) | 673 (2.28x) |
| 1M | 71 | 50 (0.70x) | 313 (4.43x) | 38 (1.42x) | n/a |

And across concurrency on the 64K stream (Table 25, decoding speedup without prefill): LendSpark **climbs** with batch size, rising from `3.73x` at 1 request to `3.83x` (2 reqs), `3.97x` (4 reqs), `4.26x` (8 reqs), and `4.25x` (16 reqs), while total throughput (prefill included) stays `2.37x` at 16 concurrent requests (`2.37x` over target alone at `686 tok/s`).

**Where LEND is weak or constrained (do not ignore these):**
1. **Prefill dominates short-output 1M requests.** Like every speculative decoder, LEND never speeds up prefill. At 1M tokens on one H100, prefill takes **`94 seconds`**. Generating 4,096 tokens drops from `58 s` to `13 s` (`4.43x` decode speedup), which is only `1.42x` end to end (`1.76x` over 8,192 output tokens).
2. **Short-context full-attention parity.** On `MiniCPM5-15B-A2.5B` up to 4K tokens, DSpark decodes slightly faster than LendSpark (`1.92x` vs `1.81x`), even though on long inputs LendSpark dominates (`2.02x` vs `0.75x`, acceptance `3.94` vs `1.34`).
3. **Reader calibration & target coupling.** A LEND drafter is tied to one target's head dimension and calibrated reader slot. Each new target model family needs one offline needle-scoring pass (21 to 30 RULER multi-key prompts at 128K) before training. And if a model's retrieval heads degrade under aggressive YaRN scaling (MiniCPM5-15B-A2.5B answered only 1 of 30 multi-key prompts correctly at 512K), the drafter's far read degrades with them.
4. **Thinking-mode untested.** All reported benchmarks evaluate 4B to 15B targets with reasoning/thinking disabled. Models running extended internal chain-of-thought may need separate acceptance verification for non-copy reasoning segments (though LEND already scores `3.96` vs DSpark's `1.80` on non-copy rounds).

---

### 7. Architectural Trade-Offs and Production Rules of Thumb

For inference teams running long-context agents in SGLang or vLLM, four rules fall directly out of this data:

1. **Stop paying a 62.5% KV cache tax for drafters on hybrid models.** On Qwen3.5-like hybrids (75% linear attention, 25% full attention), a dense parallel drafter silently undoes most of the memory savings that made you pick a hybrid backbone. Borrow the target's KV cache instead of mirroring it.
2. **Freeze the borrowed reader head.** Never let short-context SFT gradients touch the query projection of your retrieval head group. Updating it costs `0.2` to `0.4` accepted tokens per step at 32K to 128K.
3. **Switch from direct to selection mode above ~16K to 32K tokens.** Direct single-head far reads still beat DSpark (`3.69 ms` vs `8.66 ms` at 1M), and you do not even need the custom FA-3 reduction kernel below 16K. Above 32K, fusing 64-token block scoring into FA-3 buys another `1.72 ms` per round at 1M for `1.1%` total overhead and zero acceptance loss.
4. **Audit prefill-to-decode ratio before chasing 1M speculative speedups.** If your 1M-token agent reads a massive codebase and emits 150 tokens of tool JSON, speculative decoding will barely move end-to-end latency behind a 94-second prefill wall. LEND pays off when you cache prefixes across multi-turn agent loops or generate 2K to 8K+ output tokens per prefill.

The real architectural question left open by LEND is whether future serving stacks should keep building custom speculative attention layers at all, or standardize a runtime primitive where every auxiliary head (drafters, reward verifiers, safety monitors, hallucination detectors) reads the target's existing paged KV cache through one calibrated frozen head group. Right now, copying KV caches per sidecar model is the easiest way to blow up HBM capacity for no gain in recall.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.45079](https://arxiv.org/abs/2612.45079)
- Full Paper HTML (Tables 1 to 30, Appendices C to G): [arxiv.org/html/2612.45079v1](https://arxiv.org/html/2612.45079v1)
- Official Code Repository: [github.com/TUDa-HWAI/LEND](https://github.com/TUDa-HWAI/LEND)
- Serving Runtime Reference: [SGLang Documentation](https://docs.sglang.ai/)
