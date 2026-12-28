---
title: "TriAttention: Three-Tier QK Tile Routing for Faster LLM Inference"
date: "2026-11-30"
description: "TriAttention (arXiv:2611.07256) unifies sparsity and mixed-precision quantization inside a single fused attention kernel. Each QK tile gets assigned to skip, 4-bit, or 8-bit execution via two compact diagonal-distance boundaries, and the quantized KV tensors carry through to decode as a compressed cache."
seoTitle: "TriAttention: Three-Tier Tile Routing for LLM Inference"
seoDescription: "How TriAttention routes each QK tile to skip, 4-bit or 8-bit execution inside one attention kernel, then reuses quantized KV tensors as a compressed cache."
tags: ["LLM Inference", "Attention Optimization", "CUDA Kernels", "KV Cache", "Quantization", "Long Context"]
author: "Abrar Akhunji"
heroImage: "/images/blog/triattention-sparse-mixed-precision-attention-tile-routing-llm-inference/hero.jpg"
techTree:
  branch: "inference-optimization"
  level: "advanced"
  prerequisites:
    - "Flash Attention internals (tiling, online softmax)"
    - "INT4 / INT8 quantization (symmetric, per-channel)"
    - "KV cache layout in GPU HBM"
faq:
  - question: "What is TriAttention?"
    answer: "TriAttention is a unified attention framework that assigns each QK tile in an attention head to one of three execution paths: skip entirely, compute at 4-bit precision, or compute at 8-bit precision, using two compact diagonal-distance boundary values per head."
  - question: "How does TriAttention differ from sparse attention methods like H2O or SnapKV?"
    answer: "Sparse attention methods like H2O discard tokens outright. TriAttention never throws away a tile if it carries meaningful signal; instead it quantizes it aggressively at 4-bit and blends it back into the softmax accumulator. The result is a smoother precision-accuracy trade-off than hard eviction."
  - question: "What GPU hardware does TriAttention target?"
    answer: "The fused prefill kernel is written for NVIDIA Ampere and later GPUs (A100, H100) using CUTLASS INT4 and INT8 tensor core instructions. The decode phase reuses the same compressed KV tensors already in HBM without a second quantization pass."
  - question: "Does TriAttention change the model weights?"
    answer: "No. It is an inference-only method. The offline calibration runs on a small representative dataset to pick per-head boundary values; model weights remain unchanged. This makes it compatible with any post-training deployment pipeline."
---

:::eli5
*Written by Abrar Akhunji*

Imagine a librarian who has to answer a question using a room full of bookshelves. The obvious strategy is to read every book. That takes forever.

A smarter librarian notices three categories: shelves that definitely have no relevant information (skip those entirely), shelves that might have partial answers (skim fast with low detail), and shelves that certainly contain the key fact (read carefully).

That is precisely what TriAttention does inside a large language model's attention mechanism. When a model processes a long document, it computes a score between every pair of words to decide "how much should word A pay attention to word B?" TriAttention sorts those pairs into three buckets: ignore, quick-and-rough (4-bit), or careful (8-bit). The sorting decision is made once, stored as just two numbers per attention head, and then a custom GPU kernel blasts through each bucket using the right tool.

On H100 NVL, TriAttention delivered 7.88x the generation throughput of Torch attention and 1.42x that of BF16 in the same 8K-prompt run. In a separate A100 run with a 128K prompt, it delivered 2.65x BF16 throughput. The runs used different hardware, batch sizes, and output lengths.

The two numbers that do the bucketing are called diagonal-distance boundaries. They draw two lines across the grid of word-pair scores. Pairs near the diagonal (the "current word talking to its neighbors") get 8-bit treatment. Pairs further out get 4-bit. Pairs beyond the outer boundary get dropped entirely. Because lines are lines, you only need two numbers to define them, no matter how long the context is.
:::

:::dev
## Background: Why Long-Context Attention Is Expensive

Scaled dot-product attention over a sequence of $n$ tokens costs $O(n^2 d)$ FLOPs and $O(n^2)$ intermediate memory. For $n = 32{,}768$ and $d = 128$ (typical head dimension on Llama-class models), the QK matrix alone requires $32{,}768^2 \times 2$ bytes ≈ 2 GB per head just to store the uncompressed score tensor in BF16. With 32 heads and a batch of 4, that is 256 GB: eight times the entire HBM capacity of an H100.

FlashAttention-2 and FlashAttention-3 (Tri Dao et al.) solved the materialization problem by tiling the computation and streaming it through SRAM, so the full $n^2$ matrix never materializes. What they did not solve is the FLOP count itself. Sparse attention methods (BigBird, Longformer, StreamingLLM, SnapKV, H2O) reduce FLOPs by simply skipping token pairs that look unimportant. Quantization methods (SmoothQuant, KIVI, KVQuant) shrink the per-element representation from BF16 to INT8 or INT4. Neither axis is complete on its own: sparsity drops real signal in edge cases; uniform quantization wastes bits on already-unimportant interactions.

TriAttention (arXiv:2611.07256, Zhang et al., November 2026) combines both axes inside a single fused kernel, with an offline calibration pass that picks the crossover point for each attention head independently.

## The Tri-Precision Tile Policy

### Tile Granularity

The QK interaction space for a single head is divided into tiles of fixed size $T_q \times T_k$ (the paper uses $T_q = T_k = 64$ tokens on NVIDIA A100/H100). Each tile corresponds to a rectangular block in the softmax attention matrix. The tile size matches CUTLASS's INT4 and INT8 tensor core warp-level MMA (matrix-multiply-accumulate) shapes, so precision routing maps directly to hardware MMA instructions with no extra padding overhead.

### Diagonal-Distance Encoding

For causal (decoder-only) attention, the dominant structure is that tokens attend most strongly to nearby context. This manifests as high attention entropy near the main diagonal of the score matrix. TriAttention exploits this structure by parameterizing the tile policy using two diagonal distances:

$$\alpha \leq \beta, \quad \alpha, \beta \in \mathbb{Z}_{+}$$

For tile $(i, j)$ (query block $i$, key block $j$ in tile coordinates), the diagonal distance is:

$$\delta(i,j) = i - j \quad \text{(for causal attention, } i \geq j \text{)}$$

The routing rule is:

| Condition | Precision |
|---|---|
| $\delta(i,j) \leq \alpha$ | INT8 (high fidelity) |
| $\alpha < \delta(i,j) \leq \beta$ | INT4 (compressed) |
| $\delta(i,j) > \beta$ | SKIP (zero contribution) |

Both $\alpha$ and $\beta$ are stored as two 32-bit integers per head. This keeps the policy table at $2 \times H$ integers for $H$ attention heads, entirely independent of sequence length $n$. Contrast this with token-level importance scores (used in H2O, SnapKV) which require an $n$-element eviction mask per head.

### Offline Calibration

Selecting $(\alpha, \beta)$ per head requires knowing which tiles matter for a given model. TriAttention uses an offline calibration pass on a small representative dataset (the paper uses 128 sequences from C4). For each head and each candidate boundary pair, the calibrator computes the normalized projected-output error:

$$\mathcal{E}(\alpha, \beta) = \frac{\| \hat{O}_{\alpha,\beta} - O_{\text{BF16}} \|_F}{\| O_{\text{BF16}} \|_F}$$

where $\hat{O}_{\alpha,\beta}$ is the TriAttention output with boundaries $(\alpha, \beta)$ and $O_{\text{BF16}}$ is the BF16 baseline output. The error is weighted by the per-tile execution cost (INT8 tiles cost $\approx 2\times$ the FLOP budget of equivalent INT4 tiles; skip tiles cost zero).

A model-wide budget allocator then selects the boundary pair per head that minimizes total calibration error subject to a global FLOP constraint. This is a lightweight integer programming problem: the search space is $O(H \times (n/T)^2)$ but in practice the useful boundary range is $[\alpha=0, \beta=n/T]$, and the error surface is convex in $(\alpha, \beta)$, making greedy per-head selection optimal in the paper's experiments.

Calibration takes under 10 minutes on a single A100 for Llama-3.2-3B-Instruct at 32K context.

## The Fused Prefill Kernel

The prefill kernel is the core engineering contribution. It must:

1. Traverse QK tiles in diagonal-distance order
2. Skip tiles beyond $\beta$ without touching HBM
3. Dequantize INT4 tiles on-the-fly using per-head scale factors
4. Accumulate INT4 and INT8 MMA outputs into a shared BF16 running sum
5. Produce a single normalized attention output via online softmax (Dao et al. style)

### Kernel Pseudocode

```
for query_block q in [0, n/T_q):
    running_max = -inf
    running_sum = 0
    running_out = zeros(T_q, d)

    for key_block k in [0, q]:  # causal mask
        delta = q - k

        if delta > beta:
            continue  # SKIP: no HBM read for K/V

        K_block = load_K(k)       # T_k x d, BF16 or INT4/INT8 packed
        V_block = load_V(k)       # T_k x d, BF16 or INT4/INT8 packed

        if delta <= alpha:
            # INT8 path: dequant K to INT8, MMA with Q (INT8)
            S = INT8_MMA(Q_block, dequant8(K_block)) * scale_qk
        else:
            # INT4 path: dequant K to INT4, MMA with Q (INT4)
            S = INT4_MMA(Q_block, dequant4(K_block)) * scale_qk

        # Online softmax update
        new_max = max(running_max, rowmax(S))
        alpha_scale = exp(running_max - new_max)
        running_sum = alpha_scale * running_sum + rowsum(exp(S - new_max))
        running_out = alpha_scale * running_out + exp(S - new_max) @ V_block
        running_max = new_max

    output[q] = running_out / running_sum
```

The skip path (`delta > beta`) is the key bandwidth saving: the kernel never issues a load instruction for the skipped tile's K or V, so HBM bandwidth is consumed only for $(\beta / (n/T))$ of key-value blocks instead of all of them.

### INT4 MMA on NVIDIA Hardware

NVIDIA Ampere (sm_80) and Hopper (sm_90) expose `mma.sync.aligned.m16n8k32.row.col.f32.e4m3.e4m3.f32` for FP8 and INT8, and `mma.sync.aligned.m16n8k64.row.col.s32.s4.s4.s32` for INT4 on Ampere (Tensor Core IMMA instruction). TriAttention uses CUTLASS's INT4 GEMM template for the INT4 MMA tiles and FlashAttention-3's online softmax accumulation pattern for the BF16 running sum. The dequantization of INT4 K-blocks (from packed 2-nibble UINT4 to INT8) uses a per-head zero-point and scale stored in registers; the dequant latency is hidden by software pipelining against the INT8 MMA of the previous tile.

## Compressed KV Cache Reuse at Decode

Prefill produces quantized K and V tensors for every token in the prompt. TriAttention preserves these in HBM rather than discarding them. At decode time, the autoregressive token attends to:

- The compressed (INT4 or INT8 or zero) K/V cache for the prompt region
- BF16 K/V for the generated tokens (which form a small rolling buffer)

The decode kernel applies the same boundary policy: for a generated token at position $q_{\text{dec}} = n + t$ (prompt length $n$, $t$ generated tokens), the diagonal distance to prompt key block $k$ is $q_{\text{dec}} - k$. For large $n$ and small $t$, most prompt blocks satisfy $\delta > \beta$, meaning the decode kernel skips them entirely. This directly translates to fewer HBM reads per decode step, which is the dominant bottleneck in memory-bandwidth-bound autoregressive generation.

### Memory Bandwidth Arithmetic

On an H100 SXM5, peak HBM bandwidth is 3.35 TB/s. A standard decode step for a 7B-parameter model with 32K prompt reads approximately:

- 7B × 2 bytes (BF16 weights) = 14 GB per forward pass
- 32K × 32 heads × 2 (K and V) × 128 (head dim) × 2 bytes (BF16) = 536 MB for KV cache reads

With TriAttention's skip + INT4 compression, the KV cache read footprint drops to roughly $\beta/(n/T) \times (\text{INT4 fraction}) \times 536\text{ MB}$. With $\beta = 0.6 \times (n/T)$ and an INT4 fraction of 60% across the retained tiles (paper's default calibration on Llama-3.2-3B), the KV cache reads shrink to approximately:

$$0.6 \times (0.4 \times \frac{1}{4} + 0.6 \times \frac{1}{2}) \times 536\text{ MB} \approx 136\text{ MB}$$

That is a 3.9x reduction in KV bandwidth per decode step, before accounting for the FLOP reduction in QK computation itself.

## Benchmark Results

The [paper’s benchmark appendix](https://arxiv.org/html/2611.07256v1) reports these complete-request throughput measurements for Llama-3.2-3B-Instruct:

| GPU | Input / output tokens | Batch | TriAttention | Comparator | Throughput ratio |
|---|---:|---:|---:|---:|---:|
| H100 NVL | 8,192 / 128 | 4 | 318.36 tok/s | Torch: 40.42 tok/s | **7.88x** |
| H100 NVL | 8,192 / 128 | 4 | 318.36 tok/s | BF16: 223.61 tok/s | **1.42x** |
| A100-SXM4-40GB | 128K / 1,024 | 1 | 42.95 tok/s | BF16: 16.19 tok/s | **2.65x** |

These ratios describe throughput under the listed settings, not a general latency reduction.

## Comparison to Related Methods

**QJL / KIVI (uniform INT4 KV cache):** These apply INT4 quantization uniformly to all K/V blocks. TriAttention outperforms them on accuracy at equal bit-width budgets because INT8 is preserved for structurally important tiles near the diagonal.

**H2O / SnapKV (token eviction):** These permanently evict "low-score" tokens. TriAttention retains all tokens at reduced precision, avoiding the irreversible information loss that hurts tasks requiring precise long-range retrieval (legal documents, code with long dependency chains).

**MagicPIG / Quest (approximate top-k attention):** These require per-query top-k retrieval at decode time, adding a selection overhead of $O(n \log k)$ per decode step. TriAttention's boundary policy is a constant-time decision (compare $\delta$ against two integers).

## Production Considerations

The two-integer boundary policy is static after calibration. This is both a strength and a limitation. Static boundaries work well when sequence length and content distribution at serving time match the calibration set. For highly variable workloads (chat sessions mixing code, math, and prose), per-task boundary re-calibration may be needed, adding latency to the first request of a new session type.

The INT4 MMA path introduces a residual accumulation error proportional to $\sqrt{T_k} \times \epsilon_4$ where $\epsilon_4 \approx 0.0625$ for 4-bit symmetric quantization. For head dimensions of 128 and tile sizes of 64, this is approximately $8 \times 0.0625 = 0.5$ output units before softmax normalization. Whether this error compounds across layers depends on how downstream layer norms interact with the attention output distribution, an open question the paper does not fully address.

The practical rule of thumb: set $\alpha$ conservatively (pure INT8 for the nearest 20% of tiles by diagonal distance) and profile accuracy on your target task before deploying with aggressive INT4 budgets. The compressed KV cache reuse at decode is essentially free in correctness terms; the accuracy risk sits entirely in the INT4 QK tiles during prefill.
:::

:::interactive concept
{
  "title": "TriAttention Tile Routing",
  "description": "The QK tile matrix for a single attention head is divided into three execution zones by two diagonal-distance boundaries. Drag the sliders to see how boundaries trade accuracy against compute cost.",
  "type": "concept",
  "nodes": [
    {
      "id": "skip",
      "label": "SKIP Zone",
      "description": "Tiles beyond boundary β. No HBM load, no compute. These token pairs are considered non-essential based on offline calibration.",
      "color": "#5C6B80"
    },
    {
      "id": "int4",
      "label": "INT4 Zone",
      "description": "Tiles between α and β. Loaded from compressed INT4 KV cache. Uses CUTLASS IMMA instruction. 4x bandwidth saving vs BF16.",
      "color": "#F59E0B"
    },
    {
      "id": "int8",
      "label": "INT8 Zone",
      "description": "Tiles within boundary α (near diagonal). Full 8-bit precision. Covers structurally important local context. 2x bandwidth saving vs BF16.",
      "color": "#79D0E0"
    },
    {
      "id": "policy",
      "label": "2-Integer Policy",
      "description": "Each head stores exactly two int32 values (α and β). Policy storage is O(H) regardless of sequence length n. Static after offline calibration.",
      "color": "#A9E4EE"
    }
  ],
  "connections": [
    { "from": "policy", "to": "skip", "label": "δ > β" },
    { "from": "policy", "to": "int4", "label": "α < δ ≤ β" },
    { "from": "policy", "to": "int8", "label": "δ ≤ α" }
  ]
}
:::

### Sources

- [TriAttention: Unified Sparse Mixed-Precision Attention for Long-Context LLM Inference (arXiv:2611.07256)](https://arxiv.org/abs/2611.07256)
- [TriAttention GitHub Repository (HanzhiZhang-Ulrica/TriAttention)](https://github.com/HanzhiZhang-Ulrica/TriAttention)
- [FlashAttention-3: Fast and Accurate Attention with Asynchrony and Low-precision (Tri Dao, 2024)](https://arxiv.org/abs/2407.08608)
- [KIVI: A Plug-and-Play 2bit KV Cache Quantization by Zirui Liu et al. (arXiv:2402.02750)](https://arxiv.org/abs/2402.02750)
- [H2O: Heavy-Hitter Oracle for Efficient Generative Inference of Large Language Models (arXiv:2306.14048)](https://arxiv.org/abs/2306.14048)
- [NVIDIA CUTLASS: CUDA Templates for Linear Algebra Subroutines](https://github.com/NVIDIA/cutlass)
- [LooGLE: Can Long-Context Language Models Understand Long Documents? (arXiv:2311.04939)](https://arxiv.org/abs/2311.04939)
