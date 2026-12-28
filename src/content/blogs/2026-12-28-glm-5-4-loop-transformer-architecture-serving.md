---
title: "GLM-5.4 Open Weights: Loop Transformer Architecture, Two-Bank Sparse MLA, vLLM/SGLang Serving, and December 2026 Chinese Model Update"
seoTitle: "GLM-5.4: Loop Transformer, Serving & China Model Update"
date: "2026-12-28"
description: "Complete architectural teardown of Z.ai's GLM-5.4 (zai-org/GLM-5.4, open weights dropped December 23, 2026): 754B Loop Transformer MoE (78 stored layers running 106 passes), Damp Gates, Two-Bank Sparse MLA with SWA-128, exact H200/B300/GB200/MI350X/Ascend/Zhenwu recipes, Clause 2 license rules, plus the late-December Chinese model tracker (Kimi K3.2 Flash, DeepSeek-V4.1-Flash-1214, MiniMax M4, Qwen4-35B-A3B)."
seoDescription: "Z.ai's 754B GLM-5.4 Loop Transformer open weights (Dec 23): 106 passes, Two-Bank Sparse MLA, vLLM/SGLang recipes, plus Kimi K3.2 Flash and DeepSeek 1214."
tags: ["GLM-5.4", "Loop Transformer", "MoE", "SGLang", "vLLM", "Open Weights", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/glm-5-4-loop-transformer-architecture-serving/hero.jpg"
techTree:
  branch: "LLMs"
  level: 10
  prerequisites: ["glm-5-3-flash-kda-mhc-moe-ox-alpha", "deepseek-v4-1-flash-ced-csa2-engram", "kimi-k3"]
faq:
  - question: "What is the latest major Chinese open-weights model release as of December 28, 2026?"
    answer: "Z.ai (Zhipu AI) published open weights for zai-org/GLM-5.4 on Hugging Face on December 23, 2026 (753,985,860,610 parameters, 780.25 GB in MXFP8). Days earlier, Moonshot AI launched Kimi K3.2 Flash (December 22, 2026), DeepSeek updated V4.1-Flash-1214 (December 14, with Ascend 950DT training disclosure December 21 and Search API image search December 25), MiniMax shipped MiniMax M4 (December 3), and Alibaba dropped Qwen4-35B-A3B (December 3)."
  - question: "How does GLM-5.4's Loop Transformer achieve 106 layer passes from 78 stored layers without doubling 1M KV cache memory?"
    answer: "GLM-5.4 splits its 78 decoder layers into 26 prelude layers (L1-26), 28 weight-shared loop layers (L27-54) executed twice, and 24 coda layers (L55-78). Loop Pass 1 writes full sparse KV latents (kv_lora_rank=512) and computes Top-k=2048 indices via 7 full indexers. Loop Pass 2 adds zero indexers, reuses Pass 1's Top-k sparse KV bank, and stores only a 128-token sliding-window KV bank (loop_swa_window=128) attended jointly in a single Two-Bank Sparse MLA softmax."
  - question: "What hardware is required to self-host GLM-5.4 with vLLM or SGLang?"
    answer: "The default MXFP8 checkpoint (780.25 GB / ~727 GiB) runs on 1x GB300 NVL4 tray (TP4), 1x 8-GPU B300 node (TP8), 2x GB200 trays (TP8), 1x 8-GPU AMD MI350X/MI355X node (DP8+EP8), or 1x 8-GPU H200 node (TP8 via Humming W8A16; FP8 checkpoint zai-org/GLM-5.4-FP8 is faster there at 1,386 tok/s). The 441 GB Inferact/GLM-5.4-NVFP4 checkpoint fits a single 4x GB200 tray. SGLang and vLLM also ship recipes for Huawei Ascend 950DT/A3/A2, T-HEAD Zhenwu M890/810E, and Google Cloud TPU7x."
  - question: "Is GLM-5.4 MIT or Apache 2.0 licensed, and how much does the API cost?"
    answer: "No. GLM-5.4 uses a custom GLM-5.4 License. It is free for research, modification, and commercial use unless you or your affiliates operate a Model-as-a-Service business exceeding US$1 billion in revenue over 12 consecutive months, in which case Clause 2 requires passing Z.ai's security review before commercial use. On OpenRouter and Z.ai's API, z-ai/glm-5.4 costs $1.40/1M input, $4.40/1M output, and $0.26/1M cached input."
---

:::eli5
*Written by Abrar Akhunji*

Chinese AI labs pushed five notable drops in December 2026. The newest open-weights release on Hugging Face is **GLM-5.4** (`zai-org/GLM-5.4`), published by **Z.ai (Zhipu AI)** on **December 23, 2026**.

Think of a normal LLM like a factory assembly line with 78 stations. A token rides the belt once from station 1 to station 78 and drops out the end. If you want deeper thinking, you normally have to build a bigger factory with 106 stations, buy more GPUs, and store way more weights in VRAM.

**GLM-5.4 takes a different shortcut.** It keeps 78 physical stations on disk (`754B` total parameters, `780 GB` in MXFP8), then loops the middle 28 stations **twice** before sending the result to the last 24 stations. That gives **106 layer passes** of reasoning depth without adding a single extra MoE expert weight.

Two clever tricks stop that loop from blowing up memory or crashing the model:

```text
NAIVE LOOP TRANSFORMER (breaks at 750B scale)
[Prelude L1-26] -> [L27-54 Pass 1] --(raw overwrite)--> [L27-54 Pass 2] -> [Coda L55-78]
Problem 1: Activation norms explode when Pass 2 overwrites Pass 1 states.
Problem 2: Storing a full 1M-token KV cache for Pass 2 DOUBLES HBM usage.

GLM-5.4 LOOP TRANSFORMER (open weights, Dec 23, 2026)
[Prelude L1-26] -> [L27-54 Pass 1] -> [Damp Gate 1] -> [L27-54 Pass 2] -> [Damp Gate 2] -> [Coda L55-78]
                   saves sparse KV       scales delta     NO indexer;          refines local
                   + Top-k (2048)        by token         reuses Pass 1 KV     state before
                   indices               difficulty       + 128-tok SWA only   final logits
```

On Z.ai's own controlled 30B test (same parameter count, roughly 10% more training compute), looping cut explicit chain-of-thought length by **2% to 14.9%** while lifting **AIME25** from `19.17` to `30.42` (`+11.3`), **GPQA-Diamond** from `47.58` to `56.26` (`+8.7`), and **AA-LCR** from `40.33` to `47.67` (`+7.3`). More thinking moves *inside* the silent depth of the network instead of spilling out as billed tokens.

<figure class="my-6">
  <img src="/images/blog/glm-5-4-loop-transformer-architecture-serving/glm-5-4-loop-architecture.png" alt="Official Z.ai GLM-5.4 Loop Transformer architecture diagram showing Prelude, Loop Pass 1, Damp Gate 1, Per-Layer Cache, Loop Pass 2 with Two-Bank Sparse MLA, Damp Gate 2, and Coda" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official GLM-5.4 Loop Architecture diagram from Z.ai (zai-org/GLM-5/resources/model_54.png). Notice Pass 2 drops indexers completely and pairs Pass 1's sparse KV bank with a 128-token local sliding window.</figcaption>
</figure>

---

## Late-December 2026 Chinese Model Tracker

Before zooming into GLM-5.4's internals, here is every verified late-December update from major Chinese labs with live pricing pulled directly from OpenRouter (`openrouter.ai/api/v1/models`):

| Model & Lab | Timeline (Dec 2026) | Context | Live API Price (In / Out / Cache Read per 1M) | What Actually Changed |
| :--- | :--- | :--- | :--- | :--- |
| **`zai-org/GLM-5.4`** (Z.ai) | Chat Nov 23, API Dec 2, **Open weights Dec 23** | 1M | **\$1.40 / \$4.40 / \$0.26** | First 754B commercial **Loop Transformer MoE** (`78 --> 106` layer passes), native vision + video, 128K max output, day-0 vLLM/SGLang recipes, custom \$1B MaaS license. |
| **`moonshotai/kimi-k3.2-flash`** (Moonshot AI) | **Launched Dec 22** | 1M | **\$0.30 / \$1.20 / \$0.006** | First Flash-tier Kimi model; multimodal text/image/video, ~88% cheaper output than K3.1 Pro, ties K3.1 Pro on AA v5.1 (`43`), tuned for **Huawei Ascend 950DT** & **T-HEAD Zhenwu M890**. |
| **`deepseek/deepseek-v4.1-flash-1214`** (DeepSeek) | Checkpoint **Dec 14**, model card **Dec 21**, Search API **Dec 25** | 1M | **\$0.02 / \$0.10 / \$0.018** (OpenRouter low; TEE \$0.21 / \$1.10) | 763B total (`552B` MoE + `196.6B` Engram), MIT weights, **first frontier disclosure of hybrid NVIDIA + Huawei Ascend 950DT training**, faster parallel tools; Dec 25 added image search API. |
| **`minimax/minimax-m4`** (MiniMax) | **Released Dec 3** | 1M | **\$0.80 / \$3.10 / \$0.05** | Open-weight M4 flagship scaling up from M3/M3.1 under MiniMax Community License; runs on domestic and international clusters. |
| **`qwen/qwen4-35b-a3b`** (Alibaba) | **Released Dec 3** | 1M | **\$0.06 / \$0.36 / \$0.003** | First open-weight Qwen4 MoE (`35B` total, `3B` active, ~37 GB `q4_K_M` locally) complementing closed enterprise Qwen4-Max. |

*(Note: DeepSeek's \$0.02/\$0.10 rate reflects OpenRouter's lowest third-party route on Dec 28, 2026; verified TEE routes sit at \$0.21/\$1.10, and official off-peak pricing sits near \$0.15/1M input. No major Chinese lab shipped a new flagship specifically on Dec 26 to 28.)*

## How to Use GLM-5.4 Today

- **Chat & Coding Subscription:** Use [chat.z.ai](https://chat.z.ai/), **ZCode** ([zcode.z.ai](https://zcode.z.ai/en)), or the **GLM Coding Plan** ([z.ai/subscribe](https://z.ai/subscribe)).
- **API:** Hit `z-ai/glm-5.4` via Z.ai's API platform (`docs.z.ai/guides/llm/GLM-5.4`) or OpenRouter (`$1.40/$4.40` per 1M, `$0.26` cached). Thinking is **always on**; pass `reasoning_effort` as `"low"`, `"high"`, or `"max"` (default).
- **Self-Host:** Download `zai-org/GLM-5.4` (MXFP8, `780 GB`), `zai-org/GLM-5.4-FP8` (Hopper, `757 GB`), or `Inferact/GLM-5.4-NVFP4` / `RadixArk/GLM-5.4-NVFP4` (Blackwell, `441 GB` / `~434 GiB`). Note Clause 2 of the **GLM-5.4 License**: free for research and most commercial apps, unless a Model-as-a-Service business (plus affiliates) clears **US\$1B** in rolling 12-month revenue, which triggers Z.ai's mandatory security review.
:::

:::interactive concept
{
  "title": "GLM-5.4 Loop Transformer Forward Pass (78 Stored -> 106 Executed)",
  "steps": [
    {
      "label": "Stage 01: Prelude",
      "title": "Multimodal Input + Layers L1 to L26",
      "content": "Text tokens (vocab 154,880) join 24-layer ViT features (patch 14, merge 2x2, projected to hidden_size 6144). Layers L1-2 are dense SwiGLU (12,288) with dedicated full indexers; L3-26 are sparse MoE (8 of 256 routed + 1 shared expert) grouped into 6 blocks of 4 layers (1 full indexer + 3 shared). Total: 8 full indexers.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Loop Pass 1",
      "title": "Layers L27 to L54 + Damp Gate 1 + Prefix Cache",
      "content": "Executes 28 sparse MoE layers with 7 full indexers (1 per 4 layers). Saves full-context compressed KV latents (kv_lora_rank=512) and Top-k=2048 indices to the Per-Layer Cache. Applies Damp Gate 1: x1 = x0 + beta1 * (h1 - x0), keeping early residual scales conservative.",
      "icon": "Layers"
    },
    {
      "label": "Stage 03: Loop Pass 2",
      "title": "Shared L27 to L54 + Two-Bank Sparse MLA",
      "content": "Re-runs the exact same L27-54 weights with ZERO indexers. Each DSA block computes one softmax over two KV banks: Pass 1's sparse prefix (k=2048) plus Pass 2's fresh 128-token sliding window (loop_swa_window=128). Applies Damp Gate 2: x2 = x1 + beta2 * (h2 - x1) to commit final refinement.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 04: Coda & MTP",
      "title": "Layers L55 to L78 + Built-in NextN Draft Layer",
      "content": "Runs 24 sparse MoE coda layers (6 full indexers, 18 shared) into Final RMSNorm and un-tied LM Head. Physical layer 78 houses a 1-layer NextN MTP head (index_share_for_mtp_iteration=true) used by SGLang EAGLE (3/1/4 or 5/1/6) and vLLM MTP3 (3.3 to 3.4 mean acceptance length on GSM8K).",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Z.ai 30B Iso-Parameter Loop Ablation (Baseline vs +Loop)",
  "description": "Controlled comparison on Z.ai's 30B base model sharing identical architecture and parameter count as the 754B flagship (+~10% training compute, 200K long-context SFT, thinking mode enabled). Output lengths simultaneously dropped 2% to 14.9%.",
  "type": "bar",
  "xKey": "benchmark",
  "series": [
    { "name": "30B Baseline (No Loop)", "dataKey": "baseline" },
    { "name": "30B + Loop (2 Cycles)", "dataKey": "looped" }
  ],
  "data": [
    { "benchmark": "AIME25", "baseline": 19.17, "looped": 30.42 },
    { "benchmark": "GPQA-Diamond", "baseline": 47.58, "looped": 56.26 },
    { "benchmark": "AA-LCR", "baseline": 40.33, "looped": 47.67 },
    { "benchmark": "MMLU-Pro", "baseline": 71.65, "looped": 75.05 },
    { "benchmark": "IFBench", "baseline": 50.20, "looped": 53.47 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Every dimension, layer count, parameter breakdown, and kernel flag below comes directly from **`zai-org/GLM-5.4`** (`config.json`, `README.md`, `LICENSE`, Hugging Face API metadata modified `2026-12-23T15:32:13Z`), Z.ai's research post (`z.ai/blog/glm-5.4`), **vLLM Recipes** (`recipes.vllm.ai/zai-org/GLM-5.4`, updated `2026-12-24`), and the **SGLang Cookbook** (`cookbook.sglang.io/autoregressive/GLM/GLM-5.4`).

---

## 1. Exact Model Anatomy (`config.json` Verified)

`GlmLoopForConditionalGeneration` (`model_type: "glm_loop"`) stores **753,985,860,610 total parameters** on Hugging Face (**780,251,820,498 bytes**, ~726.7 GiB):

- **`F8_E4M3` (MXFP8):** `751,226,191,872` parameters (`scale_fmt: "ue8m0"`, `weight_block_size: [1, 32]`, `activation_scheme: "dynamic"`).
- **`BF16`:** `2,759,649,282` parameters (893 unquantized modules including `embed_tokens`, `lm_head`, norms, routers, indexer projections, and the 24-block ViT encoder).
- **`F32`:** `19,456` parameters.

### Exact Geometry Table

| Component / Field | Verified Value | Engineering Consequence |
| :--- | :--- | :--- |
| **`num_hidden_layers`** | **78** (`3` dense + `75` sparse) | `loop_prelude_layers=26`, `loop_layers=28` (`loop_cycles=2`), `loop_coda_layers=24`. |
| **Executed layer slots** | **106** | $26 + 2 \times 28 + 24 = 106$ forward passes per token without extra weight storage. |
| **Active params / token** | **~32B to 42B** physical (~56B compute-eq) | vLLM reports ~32B active (non-MTP text); SGLang reports ~42B physical / ~56B compute-equivalent across the looped pass. |
| **`hidden_size` / `vocab_size`** | `6144` / `154880` | `tie_word_embeddings: false`; `eos_token_id: [154820, 154827, 154829]`. |
| **Dense / MoE MLP** | `12288` / `2048` | `first_k_dense_replace=3`; **256 routed experts**, **top-8**, **1 shared expert**. |
| **MoE Router** | `sigmoid`, `noaux_tc`, `float32` | `norm_topk_prob=true`, `routed_scaling_factor=2.5`, `n_group=1`. |
| **MLA Attention** | `64` Q/KV heads, `kv_lora_rank=512` | `q_lora_rank=2048`, `qk_nope=192`, `qk_rope=64`, `v_head_dim=256`. |
| **DSA Sparse Indexer** | `full: 21`, `shared: 57` | `index_n_heads=32`, `index_head_dim=128`, **`index_topk=2048`**. |
| **Loop SWA Window** | **`loop_swa_window=128`** | Pass 2 keeps only a 128-token local KV bank per looped layer. |
| **RoPE & Context** | `rope_theta=8000000`, `1,048,576` ctx | Interleaved MRoPE `mrope_section=[8, 12, 12]`; `num_nextn_predict_layers=1` (MTP layer 78, `index_share_for_mtp_iteration=true`). |
| **Vision (`glm_loop_vision`)** | `24` blocks, `1024` dim, `16` heads | `image_size=448`, `patch_size=14`, `spatial_merge=2`, `temporal_patch=2`, `out_hidden_size=6144`. |

### Verifying the `21` Full / `57` Shared Indexer Count

In `model_54.png`, GLM-5.4 partitions DSA Top-k indexers across the 78 physical layers cleanly:

- **Prelude (`L1-26`):** `L1` and `L2` each own a full indexer (`2`). `L3-26` form `6` groups of 4 layers (1 full + 3 shared) = `6` full.
- **Loop Pass 1 (`L27-54`):** `7` groups of 4 layers (1 full + 3 shared) = `7` full.
- **Loop Pass 2 (`L27-54`):** **0 indexers** (reuses Pass 1 indices verbatim).
- **Coda (`L55-78`):** `6` groups of 4 layers (1 full + 3 shared) = `6` full.

Sum: $2 + 6 + 7 + 6 = 21$ full indexers, $78 - 21 = 57$ shared indexers. Exact match to `config.json`.

---

## 2. The Three Engineering Changes That Make 754B Looping Work

### 2.1 Damp Gates (Gated Progressive Updates)

Naive weight-shared looping destabilizes residual stream norms when passing middle-layer outputs back into the same layers. GLM-5.4 inserts independent per-token **Damp Gates** after each loop pass (`L27-54`):

$$\beta_k = \sigma\big(W_k \,\text{RMSNorm}(x_{k-1})\big), \qquad x_k = x_{k-1} + \beta_k \odot (h_k - x_{k-1}), \qquad k \in \{1, 2\}$$

After continued pre-training from the GLM-5 base, Pass 1 learns smaller $\beta_1$ gates (conservative global representation building), while Pass 2 opens $\beta_2$ to commit refined updates. Z.ai reports that harder tokens automatically drive higher $\beta_1$ values so complex reasoning benefits early.

### 2.2 Two-Bank Sparse MLA (Bounding the 1M-Context KV Cache)

A standard MLA layer caches a compressed latent vector $c_t^{KV} \in \mathbb{R}^{512}$ plus decoupled RoPE key $k_t^{R} \in \mathbb{R}^{64}$ (**576 elements/token/layer**). Without sharing, running `L27-54` twice at 1M context would add $28 \times 576 \times 1\text{M}$ extra elements per sequence.

Instead, Loop Pass 2 executes **Two-Bank Sparse MLA** inside a single softmax:
- **Bank A (Global Prefix):** Reuses Pass 1's Top-$k$ ($k = 2048$) compressed KV latents and indices. **Marginal cache cost: 0 bytes.**
- **Bank B (Local Window):** Stores Pass 2's fresh KV latents strictly over the trailing **128 tokens** (`loop_swa_window = 128`).

Notice the memory ratio for `L27-54` at $L = 1{,}048{,}576$ tokens:

$$\frac{M_{\text{Pass2}}}{M_{\text{Pass1}}} = \frac{128}{1{,}048{,}576} \approx 0.0122\%$$

Even factoring in SGLang's allocator headroom (`--swa-full-tokens-ratio 0.1`, or `0.15` on 4P prefill workers), Pass 2 KV memory drops by roughly an order of magnitude compared with unshared looping while letting tokens attend simultaneously to Pass 1 global context and Pass 2 local refinements at overlapping positions.

For one `FP8` byte per latent element ($576\text{ B/tok/layer}$, ignoring scale bytes):
- Full 78-layer context cache at 1M tokens: $78 \times 576 \times 1{,}048{,}576 \approx 47.1\text{ GB}$ (raw latent payload only, before scales/page padding).
- Pass 2 SWA-128 overhead (28 layers, active window): $28 \times 576 \times 128 \approx 2.06\text{ MB}$ per sequence!

### 2.3 Sparse Index Reuse & Latent Reasoning Shift

Reusing Pass 1's `2048` selected indices inside Pass 2 cuts indexer FLOPs by **100%** during the second pass (and `index_share_for_mtp_iteration: true` reuses indices again inside the MTP draft step).

<figure class="my-6">
  <img src="/images/blog/glm-5-4-loop-transformer-architecture-serving/glm-5-4-30b-loop-ablation.png" alt="Z.ai 30B iso-parameter Loop Transformer ablation table showing gains across AIME25, GPQA-Diamond, AA-LCR, MMLU-Pro, and IFBench with shorter average output lengths" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official Z.ai controlled 30B iso-parameter ablation (identical weights count, ~10% extra training compute, 200K long-context SFT). Reasoning moves from explicit CoT tokens into implicit loop depth.</figcaption>
</figure>

| Benchmark (30B Iso-Parameter) | Baseline | + Loop (2 Cycles) | Delta | Avg Output Length Change |
| :--- | :--- | :--- | :--- | :--- |
| **AIME25** | 19.17 | **30.42** | **+11.3** | `-635 tokens` (`-2%`) |
| **GPQA-Diamond** | 47.58 | **56.26** | **+8.7** | `-2,473 tokens` (`-11.7%`) |
| **AA-LCR** | 40.33 | **47.67** | **+7.3** | `-539 tokens` (`-9.7%`) |
| **MMLU-Pro** | 71.65 | **75.05** | **+3.4** | `-863 tokens` (`-14.9%`) |
| **IFBench** | 50.20 | **53.47** | **+3.3** | `-763 tokens` (`-13.0%`) |

Caveat from Z.ai's own notes: at 754B scale in production, `reasoning_effort="max"` can still enter long "marathon thinking" loops. Lowering effort to `"high"` or `"low"` trims latency on routine tasks (`enable_thinking=False` is ignored by `chat_template.jinja`; always use `reasoning_effort`).

---

## 3. Production Checkpoints, Hardware Matrix & Benchmarks

### Checkpoint Variants

| Checkpoint | Format | Footprint | Primary Targets |
| :--- | :--- | :--- | :--- |
| **`zai-org/GLM-5.4`** | MXFP8 (`1x32 UE8M0`) | **~727 GiB** (`780 GB`) | Blackwell (B300, GB300, B200, GB200), AMD MI350X/MI355X, Ascend 950DT |
| **`zai-org/GLM-5.4-FP8`** | Block-128 FP8 | **~705 GiB** (`757 GB`) | Hopper (8x H200, 2x8 H100), TPU7x (`2x2x2`), Zhenwu M890 |
| **`Inferact/GLM-5.4-NVFP4`** / **`RadixArk/GLM-5.4-NVFP4`** | NVFP4 (W4A4, routed experts) | **441 GB** / `~434 GiB` | Fits **1x 4-GPU GB200 tray** (`TP4`, ~1.6M NVFP4 KV tokens) |
| **`RadixArk/GLM-5.4-MXFP4-FP8`** | MXFP4 + per-ch FP8 | **~384 GiB** | T-HEAD Zhenwu M890 (`-45.5%` footprint vs FP8) |
| **`RadixArk/GLM-5.4-INT8`** | W8A8 per-channel INT8 | **~705 GiB** | 16x T-HEAD Zhenwu 810E (96 GiB HBM/card) |
| **`Eco-Tech/GLM-5.4-w8a8`** | W8A8 QuaRot | ModelScope | Huawei Ascend A3 (910C) and A2 (910B) |

### Measured Throughput & Accuracy (SGLang Cookbook + vLLM Recipes)

**SGLang (`8x B300 TP8 MXFP8`, 32K breakable prefill graphs, MTP `3/1/4`, random prompts, GSM8K `97.42%` = `1,285/1,319`):**

| Workload | TTFT (P50) | TPOT (P50) | Throughput / GPU | Interactivity (tok/s/user) |
| :--- | :--- | :--- | :--- | :--- |
| **`1024/256`, C=1** | **77.5 ms** | **2.01 ms** | 262.3 tok/s | **497.5 tok/s/user** |
| **`1024/256`, C=128** | 2,319.2 ms | 18.71 ms | **2,676.2 tok/s** | 53.4 tok/s/user |
| **`8192/512`, C=64** | 10,551.9 ms | 28.19 ms | **2,659.4 tok/s** | 35.5 tok/s/user |

*(Note: 419.7 output tok/s at C=1 and 4,282.0 output tok/s at 1K/256 C=128. On 991,232-token 3-needle exact recall with warm JIT: 46.93 s TTFT on `2x4 GB300 TP8+PCP8`, 49.05 s on `8x B300 TP8+PCP8`, and 59.96 s on `4x GB300 TP4+PCP4`.)*

**vLLM (`8x H200 TP8`, `zai-org/GLM-5.4-FP8`, BF16 KV vs FP8 KV via `FLASHMLA_SPARSE`):**

| Metric (8x H200 TP8, FP8 Weights) | BF16 KV (default) | FP8 KV (`fp8_ds_mla`) |
| :--- | :--- | :--- |
| **KV cache capacity** | 335K tokens | **568K tokens** |
| **1K/1K median TPOT (1 / 8 reqs)** | 17.0 / 23.0 ms | **14.2 / 20.9 ms** |
| **1K/1K output throughput (64 reqs)** | **1,386 tok/s** | 1,197 tok/s |
| **Mean TTFT (1K in, 8 / 64 reqs)** | **0.70 / 1.75 s** | 1.21 / 3.76 s |
| **8K-input output throughput (8 reqs)** | **175 tok/s** | 137 tok/s |
| **GSM8K (200) / 173K needle** | **98.5%** / 3 of 3 | 98.0% / 3 of 3 |

For comparison on the same 8x H200 node, running the **MXFP8** checkpoint through Humming W8A16 kernels drops 1K/1K C=64 throughput from **1,386** to **1,215 tok/s** (`50.8 ms` vs `44.5 ms` median TPOT) because Hopper lacks native MXFP8 tensor cores.

On **GB200** (`768 GB` per 4-GPU tray cannot hold the `780 GB` MXFP8 checkpoint), run either **2 trays (`TP8`)** or **`Inferact/GLM-5.4-NVFP4` (`441 GB`, 1 tray `TP4`)**. GSM8K (1,319 questions, 512 out): **94.5%** MXFP8 vs **93.3%** NVFP4 (**93.6%** with MTP, mean acceptance length **3.4**).

---

## 4. Exact Serving Commands (vLLM & SGLang)

### vLLM (Blackwell GB300 NVL4, MXFP8, NVFP4 KV)

```bash
docker run --gpus all \
  --privileged --ipc=host -p 8000:8000 \
  -v ~/.cache/huggingface:/root/.cache/huggingface \
  -e VLLM_USE_RUST_FRONTEND=1 \
  vllm/vllm-openai:glm54 zai-org/GLM-5.4 \
  --tensor-parallel-size 4 \
  --attention-backend FLASHINFER_MLA_SPARSE \
  --kv-cache-dtype nvfp4_ds_mla \
  --kernel-config '{"sparse_indexer_topk_backend":"flashinfer_gvr2"}' \
  --tool-call-parser glm47 \
  --enable-auto-tool-choice \
  --reasoning-parser glm47
```

*(Gotchas: on GB200 with MTP, cap `--max-num-seqs 16` or startup OOMs KV cache, and raise `VLLM_ENGINE_READY_TIMEOUT_S=3600` for ~24-minute compile. On AMD MI350X/MI355X, add `VLLM_ROCM_USE_AITER=1`, `--attention-backend ROCM_AITER_MLA_SPARSE`, `--kv-cache-dtype fp8`, and `"use_local_argmax_reduction":false` in MTP config.)*

### SGLang (8x B300 TP8, Built-In NextN MTP)

```bash
sglang serve \
  --model-path zai-org/GLM-5.4 \
  --trust-remote-code \
  --tp-size 8 \
  --speculative-algorithm EAGLE \
  --chunked-prefill-size 32768 \
  --max-running-requests 128 \
  --mem-fraction-static 0.88 \
  --reasoning-parser auto \
  --tool-call-parser auto \
  --host 0.0.0.0 \
  --port 30000
```

*(Gotchas: mount `$HOME/.cache/sglang/jit` persistently so `>512K` prefill does not recompile DeepGEMM and FlashInfer autotuning does not stall 5 to 8 minutes. For reproducible greedy evals above `2,048` tokens, set `SGLANG_DSA_TOPK_FLASHINFER_DETERMINISTIC=1` and pass both `--dsa-topk-backend flashinfer` and `--speculative-dsa-topk-backend flashinfer`.)*

---

## 5. Production Rules of Thumb (and License Reality)

1. **Match checkpoint format to tensor cores, not just bytes.** Hopper (`H200`) runs `GLM-5.4-FP8` faster (`1,386` vs `1,215 tok/s`) than MXFP8 through Humming W8A16. Blackwell (`B300`/`GB300`) runs native MXFP8 or `441 GB` NVFP4 (`TP4` fits one `GB200` tray).
2. **Expect marathon thinking at default `reasoning_effort="max"`.** Set `"high"` or `"low"` per route instead of passing `enable_thinking=False` (ignored by the chat template).
3. **Budget for the domestic-silicon shift.** December 2026 marks real production parity beyond NVIDIA: **GLM-5.4** ships verified SGLang/vLLM presets for **Huawei Ascend 950DT / 910C / 910B** and **T-HEAD Zhenwu M890 / 810E**, **Kimi K3.2 Flash** targets Ascend 950DT and Zhenwu M890, and **DeepSeek-V4.1-Flash-1214** disclosed hybrid NVIDIA + Ascend 950DT training.
4. **Check Clause 2 before wrapping `GLM-5.4` in a billion-dollar API.** Most teams qualify for free commercial use (embedded features and simple request relays are carved out). Only MaaS operators with over **US\$1B** in rolling 12-month revenue across affiliates must pass Z.ai's security review.

The real architectural bet GLM-5.4 puts on the table is clear: **stop paying HBM and storage rent for unshared depth on reasoning workloads** when a Damp Gate plus a `128`-token sliding-window KV bank delivers 106 passes out of 78 stored layers.
:::

---

### Sources
- Official Hugging Face Weights & Model Card: [zai-org/GLM-5.4](https://huggingface.co/zai-org/GLM-5.4)
- Official Model Config (`config.json`): [huggingface.co/zai-org/GLM-5.4/raw/main/config.json](https://huggingface.co/zai-org/GLM-5.4/raw/main/config.json)
- Official GLM-5.4 License: [huggingface.co/zai-org/GLM-5.4/raw/main/LICENSE](https://huggingface.co/zai-org/GLM-5.4/raw/main/LICENSE)
- Z.ai Research Blog: [GLM-5.4: Toward Generalized Coding with Our First Loop Transformer](https://z.ai/blog/glm-5.4)
- Official vLLM Serving Recipes: [recipes.vllm.ai/zai-org/GLM-5.4](https://recipes.vllm.ai/zai-org/GLM-5.4)
- Official SGLang Cookbook: [cookbook.sglang.io/autoregressive/GLM/GLM-5.4](https://cookbook.sglang.io/autoregressive/GLM/GLM-5.4)
- GLM-5 Technical Report: [arXiv:2602.15763](https://arxiv.org/abs/2602.15763)
- Companion Late-Dec Releases: [OpenRouter Models API](https://openrouter.ai/api/v1/models) | [DeepSeek API Changelog](https://api-docs.deepseek.com/) | [Kimi Platform](https://www.kimi.com/)
