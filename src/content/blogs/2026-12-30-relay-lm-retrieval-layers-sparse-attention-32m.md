---
title: "Retrieval Layers & ReLay-LM: End-to-End Latent Sparse Attention Over 32M Tokens Without RAG Prefill"
seoTitle: "ReLay-LM: Retrieval Layers to 32M Tokens Without RAG"
date: "2026-12-30"
description: "Deep systems teardown of Retrieval Layers / ReLay-LM (arXiv:2612.44477, Dec 28, 2026): inserting one learnable top-64 sparse cross-attention layer into Qwen3-4B with a Qwen3-Embedding-0.6B KV bank and GPU CAGRA search to beat SFT+RL RAG@20 by +7.08 pp at 3.29x lower TTFT, beat Claude Code compaction (5.6 vs 13.1 min), and hit 95.83% RULER at 32M tokens on 2x H100."
seoDescription: "ReLay-LM (arXiv:2612.44477) adds one sparse cross-attention layer to Qwen3-4B: 3.29x lower TTFT than RAG@20, 95.83% RULER at 32M tokens on 2x H100."
tags: ["ReLay-LM", "Retrieval Layers", "Sparse Attention", "CAGRA", "RAG", "vLLM", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/relay-lm-retrieval-layers-sparse-attention-32m/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["cacheblend-fast-rag-serving-cached-knowledge-fusion", "async-attention-critical-path-offload-cpu-hnsw"]
faq:
  - question: "What is a Retrieval Layer in ReLay-LM (arXiv:2612.44477)?"
    answer: "A Retrieval Layer is a single learnable multi-query top-k sparse cross-attention layer inserted after 0-indexed layer 34 (the 35th of Qwen3-4B's 36 attention layers). It reads directly from a pre-computed key-value bank produced by Qwen3-Embedding-0.6B over independent 256-token chunks, using 4 query heads, 1 KV head, d=1,024 keys/values, and top-64 lookup via GPU CAGRA or exact inner-product search."
  - question: "How does ReLay-LM compare to standard and post-trained RAG?"
    answer: "On multi-hop QA (HotpotQA, MuSiQue, 2WikiMultihopQA average), ReLay-LM reaches 70.49% accuracy at 17.51 ms TTFT and 178.5 tok/s decode, compared with 63.41% at 57.61 ms TTFT and 195.7 tok/s for SFT+RL RAG@20 (+7.08 pp accuracy, 3.29x lower TTFT, 8.8% lower decode throughput). RAG@20 still leads HotpotQA (82.94% vs 78.26%), while ReLay-LM dominates harder multi-hop reasoning on MuSiQue (+8.85 pp) and 2WikiMultihopQA (+17.06 pp)."
  - question: "How does ReLay-LM reach 32 million tokens on two H100 80 GB GPUs?"
    answer: "Instead of caching keys and values across all 36 Transformer layers (which OOMs Qwen3-4B past 1M tokens and Qwen3.5-4B past 4M tokens), ReLay-LM stores one key and one value per evidence token for a single layer. On RULER (TP=2), the bank is row-sharded across two H100 80 GB GPUs using INT8 keys with FP32 per-row scales and FP16 values, reaching 95.83% accuracy with exact top-k and 92.71% with CAGRA at 32M tokens."
  - question: "How does the ReLay Harness compare to Claude Code context compaction?"
    answer: "When a conversation fills Qwen3-4B's native window, the ReLay Harness encodes the finished window into the Retrieval Layer's KV bank and rebuilds the CAGRA index, then starts a fresh window. On BEAM 1M conversations, it achieves lower teacher-forced negative log-likelihood per assistant turn while spending 5.6 minutes updating memory compared with 13.1 minutes for summary compaction."
---

:::eli5
*Written by Abrar Akhunji*

Standard **RAG** (Retrieval-Augmented Generation) works like a rushed intern printing 20 Wikipedia pages and dumping them on a lawyer's desk before the lawyer reads the question. Two things go wrong immediately. First, the retriever cannot be trained directly by whether the final answer was right. Second, the LLM has to **prefill thousands of pasted tokens** before emitting word one, dragging down TTFT and clogging context.

**Retrieval Layers** (`arXiv:2612.44477`, published December 28, 2026) skip printing the pages altogether.

A smaller encoder (`Qwen3-Embedding-0.6B`) reads each 256-token document chunk **once** and files every token's key and value vector into a giant shared **KV bank**. Then one extra sparse cross-attention layer sits near the top of **`Qwen3-4B`** (layer 34 of 36). As the model thinks token by token, it reaches straight into that KV bank, grabs the **top 64** most relevant token vectors, and adds them directly into its residual stream.

```text
CLASSIC RAG (post-hoc scaffold)
[Query] -> [Frozen Embedding Lookup] -> paste 20 docs into prompt -> [Full 36-Layer Prefill] -> Answer
Failure: Can't train retriever end-to-end; prefilling docs jumps TTFT to 57.61 ms.

RELAY-LM (Retrieval Layer inside Qwen3-4B)
Corpus (chunks <= 256 tok) -> [Qwen3-Embedding-0.6B] -> [1-Layer KV Bank] (built once)
                                                               ^
[Query only] -> [Qwen3-4B L0..34] -> [Sparse Top-64 Cross-Attn]┘ -> [L35] -> Answer
Win: No pasted docs; TTFT = 17.51 ms (3.29x lower), 70.49% multi-hop QA, scales to 32M tokens.
```

The trick pays off hardest when an answer requires **chaining facts** across multiple hops or surviving **massive conversations**:

- On **MuSiQue**, accuracy climbs from **42.19%** (SFT+RL RAG@20) to **51.04%** (**+8.85 pp**).
- On **2WikiMultihopQA**, accuracy jumps from **65.10%** to **82.16%** (**+17.06 pp**).
- On **RULER 32M tokens**, full-context `Qwen3-4B` OOMs past `1M` and `Qwen3.5-4B` OOMs past `4M`. **`ReLay-LM`** fits on **two H100 80 GB GPUs** and scores **95.83%** (exact top-k) or **92.71%** (CAGRA).
- As a memory layer for long coding chats (**ReLay Harness**), appending finished windows to the KV bank beats Claude Code's summary compaction on per-turn accuracy while taking **5.6 minutes vs 13.1 minutes** total memory update time.

The mental model for systems engineers is simple: **treat external text as a single-layer, token-addressed latent database instead of prompt tokens.** You pay a small per-token lookup tax at decode (`-8.8%` tok/s) to erase prompt prefill scaling and unlock multi-hop retrieval inside every thinking step.
:::

:::interactive concept
{
  "title": "ReLay-LM End-to-End Architecture & Serving Flow",
  "steps": [
    {
      "label": "Stage 01: Chunk & Encode",
      "title": "Independent 256-Token Encoding with Local Positions",
      "content": "Split corpus documents into <=256-token chunks and encode once with Qwen3-Embedding-0.6B. Each chunk uses local positional embeddings instead of corpus-wide RoPE, preventing distance decay and avoiding re-encoding when serving subsets.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: KV Bank & Index",
      "title": "Single-Layer Bank + Sharded GPU CAGRA Graph",
      "content": "Project encoder states into 1 KV head of dim 1,024 (4 query heads). At 32M scale (TP=2 on 2x H100 80GB), row-shard INT8 keys + FP32 per-row scales + FP16 values across GPUs. Build NN-descent CAGRA graph (degree 64, intermediate 128).",
      "icon": "Layers"
    },
    {
      "label": "Stage 03: Top-64 Lookup",
      "title": "Layer-34 Sparse Cross-Attention + Exact Rerank",
      "content": "After 0-indexed layer 34 (35th of 36 layers), each of the 4 query heads fetches 256 CAGRA candidates, reranks them by exact inner product to top 64, runs temperature-scaled softmax, and merges values back into the residual stream.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 04: TP Reduction",
      "title": "Global Top-64 Gather & Layer-35 Integration",
      "content": "For row-sharded banks, GPUs all-gather only local top-64 scores to pick the global top 64 and compute softmax weights, then all-reduce weighted value sums. Layer 35 executes normally to integrate evidence before emission.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "ReLay-LM vs Full-Context Baselines on RULER SA1-SA3 (%)",
  "description": "Verified needle-in-a-haystack mean accuracy from arXiv:2612.44477 Table 6 (2x H100 80 GB). Zero represents GPU OOM on the plotted scale: Qwen3-4B OOMs at 2M tokens and Qwen3.5-4B OOMs at 8M tokens.",
  "type": "bar",
  "xKey": "context",
  "series": [
    { "name": "ReLay-LM (Exact Top-k)", "dataKey": "exact" },
    { "name": "ReLay-LM (CAGRA)", "dataKey": "cagra" },
    { "name": "Qwen3.5-4B (Hybrid)", "dataKey": "qwen35" },
    { "name": "Qwen3-4B (Dense)", "dataKey": "qwen3" }
  ],
  "data": [
    { "context": "64K", "exact": 95.83, "cagra": 96.35, "qwen35": 87.50, "qwen3": 95.83 },
    { "context": "128K", "exact": 97.40, "cagra": 97.40, "qwen35": 81.77, "qwen3": 91.15 },
    { "context": "256K", "exact": 97.40, "cagra": 97.92, "qwen35": 70.83, "qwen3": 36.46 },
    { "context": "512K", "exact": 96.35, "cagra": 96.35, "qwen35": 44.79, "qwen3": 0.00 },
    { "context": "1M", "exact": 96.35, "cagra": 95.31, "qwen35": 19.27, "qwen3": 0.00 },
    { "context": "4M", "exact": 93.75, "cagra": 94.79, "qwen35": 1.04, "qwen3": 0.00 },
    { "context": "32M", "exact": 95.83, "cagra": 92.71, "qwen35": 0.00, "qwen3": 0.00 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

**Retrieval Layers** (`arXiv:2612.44477`, submitted December 28, 2026 by Rohun Agrawal, Hongfei Zhang, Venkata Anoop Suhas Kumar Morisetty, Kuan Heng Lin, Mihir Agarwal, Aleksander Holynski, Davis Wertheimer, Naigang Wang, Pavel Izmailov, and Micah Goldblum; code at `github.com/rohunagrawal/retrieval-layers`) turns external corpus lookup into a differentiable, single-layer sparse cross-attention operator wired into a custom **vLLM** serving path.

Unlike post-hoc RAG or KV cache fusion (`CacheBlend`), `ReLay-LM` **never prefills retrieved text**. Every reasoning token dynamically issues a latent-space query across up to **32M bank tokens** on two **NVIDIA H100 80 GB** GPUs.

---

## 1. Mathematical Formulation & Architecture

Given a document corpus $\mathcal{D} = (\mathcal{D}_1, \dots, \mathcal{D}_D)$ chunked into segments of at most **256 tokens**, a bidirectional encoder $E_\phi$ (`Qwen3-Embedding-0.6B`) maps each chunk independently using **chunk-local positional embeddings** (avoiding corpus-wide RoPE drift):

$$\mathcal{B} = \bigoplus_{i=1}^{D} \big((\mathbf{W}_K \mathbf{h}_{i,s},\; \mathbf{W}_V \mathbf{h}_{i,s})\big)_{s=1}^{D_i} = \big((\mathbf{k}_j, \mathbf{v}_j)\big)_{j=1}^{M}, \qquad M = \sum_{i=1}^{D} D_i$$

The single **Retrieval Layer** sits after **0-indexed layer 34** (the 35th of `Qwen3-4B`'s 36 self-attention layers), configured with **$N = 4$ query heads**, **1 KV head**, **$d_k = d_v = 1{,}024$**, and **top-$k = 64$**. For residual state $\mathbf{x}_t$ and query head $n$:

$$\mathbf{q}_{t,n} = \mathrm{RMSNorm}\big(\mathbf{W}_{Q,n}\,\mathrm{RMSNorm}(\mathbf{x}_t)\big), \qquad a_{t,n,j} = \frac{\mathbf{q}_{t,n}^\top\,\mathrm{RMSNorm}(\mathbf{k}_j)}{\sqrt{d_k}}$$

$$\mathcal{I}_{t,n} = \operatorname*{SelectTopkIndices}_{j}\, a_{t,n,j}, \qquad \mathbf{r}_{t,n} = \sum_{j \in \mathcal{I}_{t,n}} \operatorname{softmax}_{j \in \mathcal{I}_{t,n}}\!\left(\frac{a_{t,n,j}}{T}\right)\mathbf{v}_j$$

$$\mathbf{x}_t \leftarrow \mathbf{x}_t + \mathbf{W}_O\,[\mathbf{r}_{t,1}; \dots; \mathbf{r}_{t,N}]$$

Discrete top-$k$ stops gradients through non-selected slots, yet gradients still flow through the softmax weights and the selected $(\mathbf{k}_j, \mathbf{v}_j)$ pairs directly back into $E_\phi$.

### Memory Footprint Check (Why 32M Fits on 2x H100 80 GB)

Compare raw KV payload per evidence token for `Qwen3-4B` full-context (`36` layers, GQA) vs `ReLay-LM` (`1` layer, `1` KV head, $d = 1{,}024$):

- **RULER INT8 Bank (`ReLay-LM`):** 1 byte key (INT8) + 2 bytes value (FP16) = **3 bytes/dim** $\times$ 1,024 dims $\approx$ **3,072 bytes/token** (plus 4 B FP32 per-row key scale).
- **At $M = 32\text{M}$ tokens ($33{,}554{,}432$ tokens):** raw KV bank payload $\approx$ **`96 GiB` total** (**`~48 GiB` per H100 80 GB GPU** under row-sharded `TP=2`), leaving ~32 GiB/GPU for `Qwen3-4B` weights (~8 GB BF16, ~4 GB/GPU sharded), activations, and the **CAGRA** graph index!
- **By contrast:** `Qwen3-4B` full-context runs **OOM beyond 1M tokens**; `Qwen3.5-4B` (hybrid linear/full attention) runs **OOM beyond 4M tokens** on the exact same two GPUs.

---

## 2. Two-Stage Training Recipe: Document-Access Loss + DAPO RL

Training a fresh Retrieval Layer directly on top of two pretrained backbones causes destructive gradient spikes, so the authors run a **5-stage staged recipe** (Table 2 and Table 3 of the paper) over **1.6M SFT rows** (**800.61M CoT+answer tokens**, **5.09B document tokens**, including 400K synthetic DBpedia 2022 random-walk multi-hop QA examples) with hard negatives mined by `Qwen3-Embedding-0.6B`:

| Stage | Algorithm | Steps | Trainable Params ($\psi$=Layer, $\phi$=Enc, $\theta$=LLM) | $\lambda_{\text{LM}}$ | $\lambda_{\text{acc}}$ | Bank Size |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | SFT / AdamW | 5K | $\psi$ only | `0` | `0.1` | <=4,096 doc tok/q |
| **2** | SFT / AdamW | 5K | $\psi, \phi$ | `0` | `0.1` | <=4,096 doc tok/q |
| **3** | SFT / AdamW | 5K | $\psi, \phi$ | `1` | `0.1` | <=4,096 doc tok/q |
| **4** | SFT / AdamW | 85K | $\psi, \phi, \theta$ (cosine decay) | `1` | `0.1` | <=4,096 doc tok/q |
| **5** | **DAPO RL** | 300 | $\psi, \phi_{\text{LoRA}}, \theta_{\text{LoRA}}$ (`r=64, alpha=32`) | N/A | **`0`** | **Full corpus** |

During SFT stages 1 to 4, the InfoNCE-inspired **document-access loss** supervises all bank tokens simultaneously (before top-$k$ truncation) over positive indices $\mathcal{P}_b$:

$$p^+_{b,t,n} = \frac{\sum_{j \in \mathcal{P}_b} \exp(a_{b,t,n,j})}{\sum_{j=1}^{M} \exp(a_{b,t,n,j})}, \qquad \mathcal{L}_{\text{access}} = -\frac{1}{N \sum_b |\mathcal{R}_b|} \sum_{b=1}^{B} \sum_{t \in \mathcal{R}_b} \sum_{n=1}^{N} \log p^+_{b,t,n}$$

In Stage 5 (**DAPO RL**), $\mathcal{L}_{\text{access}}$ turns **off** completely. The bank expands to the **full benchmark corpus** (HotpotQA 1.37M tok / 9,811 docs; MuSiQue 1.43M tok / 11,656 docs; 2WikiMultihopQA 727,652 tok / 6,119 docs), sampling **16 rollouts x 32 questions/step** with clipping `[0.2, 0.28]` and a **binary LLM-judge reward** on the final answer alone.

---

## 3. Custom vLLM Kernel Path & Row-Sharded CAGRA (`TP=2`)

Exact top-$k$ scans all $M$ keys on every decode step (`O(M)`), which stays flat for small banks but drops as $M$ grows toward 32M. `ReLay-LM` uses **CAGRA** (GPU-native NN-descent graph ANN, graph degree `64`, intermediate degree `128`, multi-CTA team size `16`) in a **two-step lookup**: fetch **256 candidates**, then **rerank by exact inner product** to keep the top **64**.

| Benchmark Configuration | Key / Value Format | Search Internal List / Width | Random Samplings | Rerank --> Top-$k$ |
| :--- | :--- | :--- | :--- | :--- |
| **Multi-hop QA & BEAM** | `BF16` keys/values, `FP16` search | `256` / width `14` | `1` | `256 --> 64` |
| **RULER (up to 32M)** | `INT8` keys + `FP32` row scales, `FP16` vals | `2,048` / width `4` | `180` | `256 --> 64` |

```python
# Row-sharded Retrieval Layer across TP=2 GPUs inside custom vLLM (Section A.3)
def sharded_retrieval_forward(x_t, layer, local_bank, local_cagra, rank):
    # Replicated Retrieval Layer weights & queries on both GPUs
    q = layer.q_norm(layer.w_q(layer.in_norm(x_t)))          # [N=4, d=1024]

    # Step 1: Each GPU searches only its contiguous half of the KV bank
    # Shared INT8 key quant scale computed as global max across both GPUs
    cand_idx = local_cagra.search(q, n_candidates=256)
    local_scores, local_vals = exact_rerank_topk(local_bank, q, cand_idx, k=64)

    # Step 2: All-gather ONLY 64 scalar scores per head (tiny NVLink payload!)
    all_scores = all_gather(local_scores)                    # [2, N, 64]
    global_weights, global_mask = global_topk_softmax(all_scores, k=64, temp=layer.T)

    # Step 3: Local weighted sum + single all-reduce across GPUs
    local_r = (global_weights[rank].unsqueeze(-1) * local_vals).sum(dim=-2)
    r = all_reduce_sum(local_r)                              # [N, d=1024]
    return x_t + layer.w_o(r.reshape(-1))
```

Notice the communication elegance: **zero KV vectors ever cross NVLink**. Only 64 scalar scores per head (`4 x 64 x 2 = 512` scalars) are all-gathered to compute global softmax weights, followed by one `[4, 1024]` value sum all-reduce.

---

## 4. Complete Verified Benchmarks & Honest Trade-Offs

### 4.1 Multi-Hop QA (Single H100 80 GB, Pre-Built Bank)

| Method | HotpotQA (%) | MuSiQue (%) | 2WikiMultihopQA (%) | Avg Acc (%) | Avg TTFT (ms) | Decode (tok/s) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3-4B RAG@20** | 82.55 | - | - | 57.55 | 57.63 | 195.8 |
| **SFT+RL RAG@20** | **82.94** | 42.19 | 65.10 | 63.41 | 57.61 | 195.7 |
| **ReLay-LM-SFT (no RL)** | 63.93 | 22.01 | 48.18 | 44.70 | **17.15** | 180.5 |
| **ReLay-LM (SFT+RL)** | 78.26 | **51.04** | **82.16** | **70.49** | **17.51** | 178.5 |

Look at two candid details hidden behind the headline:
1. **Before RL, `ReLay-LM-SFT` loses badly to RAG@20** (`44.70%` vs `63.41%`). RL is what teaches the model to chain hops via latent retrieval (**+25.79 pp jump** from SFT to SFT+RL; freezing the encoder during RL drops smoothed correctness reward by **13.11%**).
2. **RAG@20 still beats `ReLay-LM` on HotpotQA** (`82.94%` vs `78.26%`), and `ReLay-LM` gives up **8.8%** decode throughput (`178.5` vs `195.7 tok/s`) because every generated token queries the bank.

### 4.2 BEAM Long-Conversation Information Extraction (4x H100 80 GB, Bank Rebuilt Per Request!)

Even paying **full bank construction inside the timed request**:

| Length & Method | Accuracy (%) | TTFT (s) | Decode (s) | End-to-End (s) |
| :--- | :--- | :--- | :--- | :--- |
| **256K `ReLay-LM`** | 48.57 | 5.969 | 5.843 | 11.813 |
| **256K `Qwen3.5-4B`** | **57.14** | 4.020 | 13.442 | 17.461 |
| **1M `ReLay-LM`** | **42.86** | **10.067** | 5.563 | **15.630** |
| **1M `MSA-4B` (w/ harness)** | 31.43 | 20.027 | 3.369 | 23.678 |
| **1M `Qwen3.5-4B`** | 18.10 | 38.620 | 29.761 | 68.380 |
| **1M `SnapKV 32x` (`Qwen3-4B`)** | 1.43 | 155.251 | 46.639 | 201.890 |
| **1M `Qwen3-4B`** | 0.00 | 153.451 | 77.494 | 230.945 |

From 256K to 1M tokens, `Qwen3.5-4B` drops **39.05 pp**; `ReLay-LM` drops only **5.71 pp**. At 1M tokens, `ReLay-LM` beats the strongest baseline (`MSA-4B` with harness) by **+11.43 pp** at **34% lower end-to-end latency**.

### 4.3 Critical Ablations (Appendix F, 10K-Step SFT, 3 Seeds)

| Ablation Axis | Optimal Setting | What Breaks If You Change It |
| :--- | :--- | :--- |
| **Layer position (0-indexed)** | **Layer 34** (`21.1%`, `0.248` mass) | Layer 35 has slightly higher mass (`0.253`) but drops to **`18.7%`** accuracy (no block left to integrate evidence). Layer 18 crashes to `10.3%`. |
| **End-to-end gradients** | **Train $\psi + \phi + \theta$** (`21.1%`) | Freezing LLM drops to `17.0%` (`0.062` mass); freezing encoder drops to `14.1%` (`0.041` mass); freezing both hits `14.9%` (`0.019` mass). |
| **$\lambda_{\text{acc}}$ weight** | **`0.1`** (`21.1%`) | Removing it leaves positive mass **`< 0.001`** (`-7.2 pp`). Cranking to `1.0` boosts mass (`0.315`) but hurts accuracy (`16.9%`). |

---

## 5. Production Rules of Thumb

1. **Insert Retrieval Layers at `N_layers - 2`, not the final layer.** Leaving one Transformer block after cross-attention consistently beats the last layer (`+2.4 pp` at 10K steps) because the query is already deep enough while the model still has compute to fuse retrieved values.
2. **Never skip joint encoder + LLM training or stage-3/4 $\lambda_{\text{acc}}$.** Freezing either backbone collapses positive attention mass by **4x to 13x**, turning the layer into noisy random context.
3. **Budget CAGRA build cost explicitly for one-shot requests.** Pre-built corpora enjoy flat TTFT across 32M tokens. Single-use documents can run exact top-$k$ linearly for faster cold TTFT, while multi-query corpora amortize the CAGRA index quickly.
4. **Watch the `-8.8%` per-token decode cost.** As the authors note, retrieving at *every* decode step wastes GPU cycles on punctuation and boilerplate; adaptive "retrieve-or-skip" gating is the next obvious optimization.

The real architectural question `ReLay-LM` raises for agent builders is blunt: **why keep paying Claude-Code-style summary compaction tax (13.1 minutes and lossy summaries) when an append-only, single-layer KV bank updates in 5.6 minutes and keeps raw token-level recall alive to 32M tokens?**
:::

---

### Sources
- Primary Research Paper: [Retrieval Layers: Fast End-to-End Retrieval with Sparse Attention (arXiv:2612.44477)](https://arxiv.org/abs/2612.44477)
- Full HTML Paper (v1): [arxiv.org/html/2612.44477v1](https://arxiv.org/html/2612.44477v1)
- Official GitHub Repository: [github.com/rohunagrawal/retrieval-layers](https://github.com/rohunagrawal/retrieval-layers)
- Related GPU ANN Reference (CAGRA): [NVIDIA RAFT / CAGRA (Ootomo et al., 2024)](https://arxiv.org/abs/2308.15136)
