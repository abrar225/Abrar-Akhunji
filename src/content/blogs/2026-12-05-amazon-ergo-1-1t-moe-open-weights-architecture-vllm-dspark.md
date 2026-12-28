---
title: "Amazon Ergo: 1.1T MoE Open-Weights Architecture, DeepGEMM MegaMoE, and DSpark Serving"
date: "2026-12-05"
description: "Amazon Frontier Model Research released Amazon Ergo (1.1T total, 55B active, 1M context) on December 1, 2026 under open weights. Built with 256 non-gated ReLU-squared experts, per-expert output RMSNorm, 3:1 sliding-window to global NoPE attention, and a 3.24B DSpark speculator, Ergo hits 74.2% on DeepSWE, 301.9 tok/s single-user on 8x B300, and 2,200 tok/s on Trainium3SR."
seoTitle: "Amazon Ergo: Inside the 1.1T Open-Weights MoE"
seoDescription: "Inside Amazon Ergo, a 1.1T open-weights MoE with 55B active parameters and 1M context: its 256 experts, DSpark speculator, and 74.2% score on DeepSWE."
tags: ["Amazon Ergo", "Open Weights", "MoE", "vLLM", "DSpark", "MXFP4", "DeepGEMM", "AWS Trainium3"]
author: "Abrar Akhunji"
heroImage: "/images/blog/amazon-ergo-1-1t-moe-open-weights-architecture-vllm-dspark/hero.jpg"
techTree:
  branch: "LLMs"
  level: 10
  prerequisites: ["deepinfer-deepseek-production-inference-engine-dspark-kernels", "kv-cache-agentic-inference-vllm-sglang"]
faq:
  - question: "What is Amazon Ergo and what engineering problems does its architecture target?"
    answer: "Amazon Ergo (Amazon-FMR/Ergo, released December 1, 2026) is a 1.1056-trillion-parameter sparse Mixture-of-Experts (MoE) open-weights reasoning model activating 55B parameters per token with a 1,048,576-token context window and 131,072-token output cap. Engineered by Amazon Frontier Model Research (FMR) for multi-step coding agents and long-horizon software tasks, it replaces standard SwiGLU experts and full-context attention stacks with 256 non-gated ReLU-squared experts with per-expert output RMSNorm and a 3:1 sliding-window (512 tokens) to global NoPE attention ratio that cuts 1M-context KV storage by 4x."
  - question: "How does Ergo differ from standard DeepSeek-style MoE models in GPU kernel execution?"
    answer: "Unlike DeepSeek-style SwiGLU MoE blocks (three weight matrices per expert), Ergo uses a two-matrix non-gated ReLU-squared FFN and applies a learned per-expert RMSNorm to each active expert output before weighted summation. Because normalization sits between GEMM2 and the routing weight multiply, standard fused MoE kernels cannot fold routing weights ahead of reduction. On Blackwell (B300, GB200, GB300), vLLM solves this via a single-launch DeepGEMM MegaMoE kernel that fuses symmetric-memory EP dispatch/combine, MXFP4/MXFP8 routed experts, per-expert RMSNorm finalize, and the BF16 shared expert."
  - question: "What are the exact hardware, VRAM, and quantization requirements to self-host Ergo?"
    answer: "Routed experts account for 1,082.5B of Ergo's 1,105.6B parameters (97.9%). The default MXFP4 checkpoint (Amazon-FMR/Ergo) weighs 626 GB on disk (~980 GB runtime footprint in vLLM) and runs on a single 8x H200 node (141 GB HBM3e per GPU via Marlin W4A16) or an 8x B300 node (268 GB/GPU via DeepGEMM MegaMoE). MXFP8 (Amazon-FMR/Ergo-mxfp8, 1.17 TB download / ~1,627 GB runtime) and BF16 (2.22 TB) span two to four GB200/GB300 trays (8 to 16 GPUs) or two 8x H200 nodes. Selective FP8 KV caching on the 16 global layers and 5 DSpark draft layers expands GPU KV capacity by 1.91x."
  - question: "How fast does Ergo serve with DSpark speculative decoding and AWS Trainium3?"
    answer: "Ergo ships with a dedicated 3.24B-parameter 5-layer DSpark draft model (Amazon-FMR/Ergo-dspark, 6.48 GB BF16) using a 32,768-token sliding window and a rank-256 Markov confidence head proposing 8 tokens per step. On 8x NVIDIA B300 (TP8, EP8, MXFP4) running SPEED-Bench, DSpark lifts single-user decode from 101.4 to 300.9 tok/s (2.97x) and raises concurrency-256 aggregate throughput from 7,600 to 12,590 tok/s (1.66x), or 14,368 tok/s (1.89x) with adaptive verification. On Amazon Bedrock, Trainium3 serves Ergo above 400 OTPS ($1/M input, $0.03/M cached, $3/M output), while Trainium3SR Turbo mode reaches 2,200 OTPS."
---

:::eli5
*Written by Abrar Akhunji*

Imagine hiring an engineering firm with 256 specialists on payroll, but assigning only eight of them plus one generalist lead to answer any single question. Most of the building stays dark while the small active team does the work.

That is how **Amazon Ergo** packs **1.1 trillion parameters** into a coding model while activating only **55 billion parameters** per generated word. Released on December 1, 2026 by Amazon Frontier Model Research (FMR), Ergo is Amazon's first frontier open-weights reasoning model, downloadable straight from Hugging Face alongside managed hosting on Amazon Bedrock.

Two design choices make Ergo fast over giant codebases without blowing up GPU memory.

First, a coding agent reading a 1-million-token repository normally builds an enormous short-term memory table (the KV cache) across every single layer of the network. Ergo avoids paying that full bill. Out of every four layers in its 64-layer stack, three layers only look backward across a tiny **512-token local window**, while only the fourth layer remembers the entire **1-million-token** history. That 3-to-1 ratio shrinks long-context memory by **4x** right out of the gate.

Second, instead of running one giant model step for every single output token, Ergo ships with a tiny 3.24-billion-parameter spotter model called **DSpark**. DSpark guesses the next **8 tokens** in one fast burst, and the full 1.1-trillion-parameter model checks all eight guesses in parallel.

```
STANDARD ALL-GLOBAL 64-LAYER TRANSFORMER (1M Context):
  Layers 1..64 ---> Store Full 1M Token History Every Layer ---> Memory Exhausted Early

AMAZON ERGO 3:1 HYBRID + SELECTIVE FP8 + DSPARK:
  3x Local Layers  [ SWA-512 Window (BF16) ] ---> Tiny Fixed Memory Footprint
  1x Global Layer  [ Full 1M NoPE (FP8 KV) ] ---> 4x Fewer Global Layers x 1.91x FP8 Packing
  DSpark 5-Layer   [ Drafts 8 Tokens/Step  ] ---> 2.97x Single-User Speedup (300+ tok/s on B300)
```

Notice why Amazon released weights in **MXFP4** (4-bit microscaling) at 626 GB alongside **MXFP8** (1.17 TB) and **BF16** (2.22 TB). Nearly 98% of Ergo's parameters sit inside those 256 routed specialists. Shrinking only the specialists to 4 bits lets an entire 1.1-trillion-parameter model fit inside a single 8-GPU H200 or B300 server, while leaving the attention layers, shared generalist, and word tables at full precision so code edits stay sharp.
:::

:::interactive concept
{
  "title": "Amazon Ergo Execution Architecture: From 1M-Token Input to Speculative Output",
  "steps": [
    {
      "label": "Stage 01: Hybrid Attn",
      "title": "3:1 Sliding-Window (512) & Global NoPE Attention",
      "content": "Ergo alternates three 512-token Sliding Window Attention (SWA-512, FP32 RoPE) layers with one global NoPE (No Positional Embedding) layer across its 64-layer stack. Only 16 global layers store long-range 1M-token context, cutting full-context KV cache memory by 4x before quantization.",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: ReLU2 MoE",
      "title": "256 Non-Gated ReLU-Squared Experts + Per-Expert RMSNorm",
      "content": "Layers 1 to 63 route each token to 8 of 256 non-gated ReLU-squared experts (sigmoid top-8 routing, scale 2.828) plus 1 BF16 shared expert. Each active expert output passes through its own learned RMSNorm before weighted summation, fused into one DeepGEMM MegaMoE launch on Blackwell.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Selective KV",
      "title": "Selective FP8 KV Cache & Variance-Preserving Residuals",
      "content": "vLLM quantizes KV entries to FP8 (e4m3) only on the 16 global layers and 5 DSpark draft layers while keeping all 48 SWA-512 layers and queries in BF16, expanding GPU KV capacity 1.91x at BF16 accuracy parity. Residual updates stay in FP32 via variance-preserving gated norms.",
      "icon": "Database"
    },
    {
      "label": "Stage 04: DSpark Loop",
      "title": "5-Layer DSpark Speculation & Trainium3SR Serving",
      "content": "Amazon-FMR/Ergo-dspark (3.24B, SWA-32K, reading target layers 1, 16, 31, 46, 61) drafts 8 tokens with a rank-256 Markov head into an isolated --draft-kv-pool. On 8x B300, DSpark hits 300.9 tok/s (c=1) and 14,368 tok/s (c=256 adaptive); on AWS Trainium3SR, Turbo mode hits 2,200 OTPS.",
      "icon": "Zap"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## Model Topology and Parameter Budget

On December 1, 2026 at AWS re:Invent, Amazon Frontier Model Research (FMR) released **Amazon Ergo** (`Amazon-FMR/Ergo`), an open-weights 1.1056-trillion-parameter sparse Mixture-of-Experts (MoE) transformer activating **55B parameters per token**, with a **1,048,576-token** context window and **131,072-token** output cap under the Amazon Ergo Open-Weights License.

Unlike dense-prefill-heavy coding models or all-global MLA stacks, Ergo's `config.json` (`ErgoForCausalLM`, `hidden_size = 8192`, `num_hidden_layers = 64`) strips unnecessary matrix count from the MoE FFN and long-range KV storage from three-quarters of the network:

| Architectural Component | Count / Shape | Exact Parameters | Serving Precision (`Amazon-FMR/Ergo`) |
|---|---|---|---|
| **Routed MoE Experts** (Layers 1 to 63) | 63 layers x 256 experts (`moe_intermediate_size = 4096`, top-8) | **1,082.5 B** (97.9%) | **MXFP4** (`1x32` block, `UE8M0` scale) or MXFP8 |
| **GQA Attention Blocks** (Layers 0 to 63) | 64 layers, 64Q / 8KV heads (`head_dim = 128`, QK-RMSNorm) | **9.7 B** | **BF16** (unquantized) |
| **Shared Experts** (Layers 1 to 63) | 1 per MoE layer (`shared_intermediate_size = 8192`) | **8.5 B** | **BF16** (unquantized) |
| **Embedding & LM Head** (Untied) | `vocab_size = 262144`, `hidden_size = 8192` | **4.3 B** | **FP32** |
| **Dense Layer 0 MLP & Norms** | `first_dense_intermediate_size = 32768`, RMSNorms (`eps = 1e-12`) | **0.67 B** | **BF16 / FP32** |
| **Total Model** | 64 layers (1 dense + 63 sparse MoE) | **1,105.6 B** (~55B active) | **626 GB** download (~980 GB runtime) |

### Variance-Preserving Gated FP32 Residuals and Sandwich Norms

Ergo keeps its residual stream in **FP32** across all 64 layers and wraps both attention and FFN blocks in FP32 pre- and post-RMSNorms ("sandwich norms"). Rather than a plain additive residual $h \leftarrow h + \operatorname{PostNorm}(x)$, each sub-layer mixes the normalized branch output using a learned per-channel sigmoid gate $\alpha = \sigma(s)$:

$$h \leftarrow \alpha \odot \operatorname{PostNorm}(x) + \sqrt{1 - \alpha^2} \odot h$$

Because $\alpha^2 + \left(\sqrt{1 - \alpha^2}\right)^2 = 1$ element-wise, the residual norm stays bounded across depth without activation drift. Amazon FMR notes this stabilization, paired with data and optimizer tuning on a bitwise-deterministic AWS cluster running at **96% goodput**, produced zero loss spikes across the entire pretraining run. Evaluated on held-out deduplicated snapshots, Ergo's base checkpoint achieved **0.1559 nats per byte (NPB)** on code (19.6x more compute-efficient than Kimi K2 Base at 0.1664 NPB) and **0.4301 NPB** on documents (5.9x over Kimi K2 Base at 0.4479 NPB), matching scaling-law extrapolations of 0.1562 and 0.4311 NPB across two orders of magnitude of compute.

### 3:1 Hybrid SWA-512 and Global NoPE Attention

Ergo uses 8:1 Grouped-Query Attention (`num_attention_heads = 64`, `num_key_value_heads = 8`, `head_dim = 128`) with per-head Q/K RMSNorm across all 64 layers, cycling every four layers (`global_attention_every_n_layers = 4`):

- **48 Local Layers (3 of every 4):** 512-token Sliding Window Attention (`local_attention_window = 512`) with FP32 RoPE (`rope_theta = 1,000,000.0`). Per request, KV state is capped at 512 tokens regardless of prompt length.
- **16 Global Layers (every 4th layer):** Full **1,048,576-token** causal attention with **NoPE** (no positional encoding), letting the network extrapolate over repository-scale contexts without rotary phase degradation while reducing total 1M-context KV allocation by **4x** compared with a 64-layer global stack.

### Non-Gated ReLU-Squared MoE with Per-Expert Output RMSNorm

Where DeepSeek-V3 and Qwen3 MoEs use three-matrix SwiGLU experts, Ergo uses **two-matrix non-gated $\mathrm{ReLU}^2$** FFNs for both routed and shared experts:

$$E_i(x) = \left(\max(0, x W_{\mathrm{up}, i})\right)^2 W_{\mathrm{down}, i}$$

Router logits use `sigmoid_topk` with DeepSeek-style bias load balancing (`moe_load_balance_strategy = "deepseek"`), picking $k = 8$ of 256 routed experts scaled by `moe_routed_scaling_factor = 2.8284271247461903` ($2\sqrt{2}$). Crucially for kernel authors, `moe_expert_output_rms_norm: true` applies a per-expert RMSNorm with learned scale $\gamma_i$ to each selected expert's output **before** multiplying by the routing weight $g_i$ and adding the BF16 shared expert:

$$y_{\mathrm{MoE}}(x) = \mathrm{RMSNorm}_{\mathrm{shared}}\!\left(E_{\mathrm{shared}}(x)\right) + \sum_{i \in \operatorname{Top\text{-}}8(x)} g_i \cdot \mathrm{RMSNorm}_i\!\left(E_i(x)\right)$$

Standard fused MoE kernels assume linear expert outputs so routing weights $g_i$ can be folded into $W_{\mathrm{down}}$ or applied prior to reduction. Putting a nonlinear RMSNorm between GEMM2 and the $g_i$ scaling breaks those kernels out of the box.

## Day-0 Kernel Engineering on Blackwell, Hopper, and Trainium3

Working directly with Amazon FMR, the vLLM team shipped dedicated day-0 execution paths (`vllm/vllm-openai:amazon-fmr-ergo`, multi-arch `x86_64` and `arm64`) tailored to Ergo's exact memory layout and non-standard MoE normalization.

```
+----------------------------------------------------------------------------------+
| AMAZON ERGO DAY-0 vLLM RUNTIME (BLACKWELL TP8 + EP8 / GB300 DP2xTP4 + EP8)       |
+----------------------------------------------------------------------------------+
|                                                                                  |
|  1. RUST FRONTEND & STICKY ROUTING                                               |
|     vllm-router (--policy sticky_least_loaded, X-Session-ID) ---> ~98% Prefix    |
|     VLLM_USE_RUST_FRONTEND=1 ---> 262K SentencePiece + Ergo Tool/Reason Parsers  |
|                                                                                  |
|  2. PREFILL BOUNDARIES & TOKEN-SHARDED RESIDUAL STREAM                           |
|     Rows >= 2048: All-Gather fused into wqkv GEMM                                |
|     Tokens >= 1024: Attention wo GEMM fused with NVSwitch Reduce-Scatter         |
|                                                                                  |
|  3. SINGLE-LAUNCH DEEPGEMM MEGAMOE (Zero MoE TP All-Reduce)                      |
|     Symmetric-Memory EP Dispatch ---> MXFP4/MXFP8 ReLU^2 Experts (32/GPU on EP8) |
|     + Fused BF16 Shared Expert ---> Per-Expert RMSNorm Finalize ---> Combine     |
|                                                                                  |
|  4. SELECTIVE KV POOL + DSPARK SPECULATOR                                        |
|     48 SWA-512 Layers: BF16 KV   |  16 Global NoPE + 5 DSpark Layers: FP8 (1.91x)|
|     DSpark (3.24B, layers 1,16,31,46,61) ---> Block Size 8 ---> --draft-kv-pool  |
+----------------------------------------------------------------------------------+
```

### Blackwell (`B300`, `GB200 NVL4`, `GB300 NVL4`)

1. **Single-Launch DeepGEMM MegaMoE:** On Blackwell (`SM100`), each MoE layer executes as one `deep_gemm_mega_moe` launch combining symmetric-memory EP dispatch/combine, `MXFP4` (`1x32`, `UE8M0`) or `MXFP8` non-gated $\mathrm{ReLU}^2$ routed experts (32 experts per rank under EP8), per-expert output RMSNorm finalize, and the replicated BF16 shared expert. Because the residual stream stays token-sharded across TP ranks, MoE layers incur zero TP all-reduce overhead.
2. **Prefill GEMM-Collective Fusion:** At attention boundaries during long-context prefill, `VLLM_ERGO_SP_FUSED_ALL_GATHER_MIN_ROWS=2048` fuses token-sharded all-gather directly into the `wqkv` projection, and `VLLM_ENABLE_GEMM_RS=1` fuses the `wo` projection with NVSwitch reduce-scatter starting at 1,024 tokens. Decode and speculative verification batches stay below both thresholds.
3. **Selective FP8 KV Cache + `--draft-kv-pool`:** Quantizing the 48 short-window SWA-512 layers saves little VRAM while hurting local attention precision. Instead, `--kv-cache-dtype fp8 --kv-cache-dtype-skip-layers sliding_window` quantizes only the **16 global NoPE layers** and **5 DSpark draft layers** to FP8 (`e4m3`, scale `1.0`), expanding usable GPU KV capacity by **1.91x** at BF16 accuracy parity. Queries remain in BF16 (`disable_flashinfer_q_quantization: true`) because FP8 queries degrade DSpark draft acceptance, and decode runs on `trtllm-gen` (`use_trtllm_attention: true`). Adding `--draft-kv-pool` isolates DSpark's 32K sliding-window KV cache from the 16-layer global target block pool so draft blocks are never padded to target dimensions.
4. **Balanced Decode and Batch-Sharded Sampling:** In mixed-length batches where one 1M-context agent trajectory shares a step with short requests, `flashinfer_balanced_decode` and `flash_attn_balanced_decode` split long requests across extra SMs so stragglers do not stall sibling ranks. Meanwhile, `--enable-batch-sharded-sampling` prevents all-gathering FP32 262,144-vocab logits across 8 verification positions by sharding sampling across TP ranks via all-to-all.

### Hopper (`8x H200`), AWS `Trainium3`, and `Trainium3SR`

On commodity Hopper clusters, the 626 GB MXFP4 checkpoint (`Amazon-FMR/Ergo`) fits inside a single **8x H200** node (`141 GB` HBM3e per GPU, `DP2 x TP4, EP8`). vLLM routes experts through **Marlin W4A16** paired with a fused Triton MXFP8 activation quantize-dequantize kernel to match reference numerics, running FlashInfer XQA decode on BF16 KV. Fronting DP ranks with `vllm-router --policy sticky_least_loaded` keyed on `X-Session-ID` yields roughly **98% prefix-cache hit rates** on multi-turn DeepSWE trajectories.

On AWS managed infrastructure (`Amazon Bedrock`), Ergo runs on **Trainium3** at **400+ output tokens per second** priced at **$1.00 / 1M input tokens**, **$0.03 / 1M cached input tokens**, and **$3.00 / 1M output tokens** under AWS Nitro System zero-data-retention isolation. In limited preview, **Turbo mode** pairs Trainium3 with **Trainium3SR**, a dedicated SRAM-resident inference accelerator built to take over memory-bandwidth-bound token decode, pushing Ergo to **2,200 output tokens per second** (roughly 5x standard Bedrock speed).

```bash
# Production single-node 8x B300 (TP8, EP8, MXFP4, Selective FP8 KV, DSpark K=8)
export VLLM_USE_RUST_FRONTEND=1
export VLLM_ERGO_SP_FUSED_ALL_GATHER_MIN_ROWS=2048
export VLLM_ENABLE_GEMM_RS=1

vllm serve Amazon-FMR/Ergo \
  --tensor-parallel-size 8 \
  --enable-expert-parallel \
  --moe-backend deep_gemm_mega_moe \
  --attention-backend FLASHINFER \
  --attention-config '{"disable_flashinfer_q_quantization":true,"use_trtllm_attention":true,"flashinfer_balanced_decode":true,"flash_attn_balanced_decode":true}' \
  --kv-cache-dtype fp8 \
  --kv-cache-dtype-skip-layers sliding_window \
  --draft-kv-pool \
  --enable-batch-sharded-sampling \
  --reasoning-parser ergo \
  --tool-call-parser ergo --enable-auto-tool-choice \
  --speculative-config '{"method":"dspark","model":"Amazon-FMR/Ergo-dspark","num_speculative_tokens":8,"attention_backend":"FLASH_ATTN","draft_sample_method":"probabilistic","rejection_sample_method":"block"}'
```

## DSpark Speculative Decoding and Day-0 LoRA RL

Amazon FMR released `Amazon-FMR/Ergo-dspark` alongside the main weights: a **3.24B-parameter** (`6.48 GB` BF16) 5-layer draft network (`hidden_size = 8192`, `ffn = 16384`, GQA 64Q / 8KV, **32,768-token** sliding window) tapping hidden states from target layers `1`, `16`, `31`, `46`, and `61`. A **rank-256 Markov confidence head** predicts acceptance probabilities over a block size of **8 tokens** using probabilistic drafting and lossless block rejection sampling.

Measured on **8x NVIDIA B300** (`TP8, EP8, MXFP4`) on SPEED-Bench:

| Concurrency | No Speculation | DSpark Fixed `K=8` | DSpark `K=8` + Adaptive Verification |
|---|---|---|---|
| **Single User (`c=1`)** | 101.4 tok/s/user | **300.9 tok/s/user** (`2.97x`) | **301.9 tok/s/user** (`2.98x`) |
| **High Concurrency (`c=256`)** | 7,600 tok/s aggregate | **12,590 tok/s** (`1.66x`, 69.6 tok/s/user) | **14,368 tok/s** (`1.89x`, **81.7 tok/s/user** / `2.01x`) |

At `c=256`, compute saturation penalizes verifying low-confidence tail draft tokens. Enabling adaptive verification (`"enable_adaptive_verification": true`) dynamically trims speculative depth using the Markov confidence head, lifting high-concurrency output by **+17.3% per user** and **+14.1% aggregate** over Fixed `K=8`.

For post-training teams, vLLM + **SkyRL** + **Megatron-Bridge** (`SkyRL PR #2841`) supports Day-0 LoRA reinforcement learning across 16 colocated GB200 trays (64 GPUs): four `DP4 x TP4` vLLM MXFP8 engines generate rollouts with `K=7` DSpark while Megatron-Bridge replays MoE routing (`R3`), applies token-level truncated importance sampling (`TIS`), and syncs LoRA deltas over NCCL. Over 50 steps on `DAPO-Math-17K`, `AIME-2024` (`mean@8`, 4K token limit) climbed from **30.4%** to **37.5%** (peaking at **38.8%** at step 40) with online train-inference log-probability MAE flat near **0.027**.

## Coding and Agentic Benchmark Standing

Amazon Ergo was tuned specifically for long-horizon repository editing and terminal tool loops rather than broad trivia or multimodal inputs.

:::interactive chart
{
  "title": "Public Agentic Coding & Automation Benchmarks: Amazon Ergo vs Open-Weights Peers",
  "description": "Comparison from the official Amazon-FMR/Ergo evaluation suite (higher is better; FrontierSWE v2 and AutomationBench-AA include independent public leaderboard entries).",
  "type": "bar",
  "xKey": "benchmark",
  "xLabel": "Benchmark",
  "series": [
    { "name": "Amazon Ergo (1.1T/55B)", "dataKey": "ergo" },
    { "name": "Kimi K3.1 Pro", "dataKey": "kimi" },
    { "name": "GLM 5.3", "dataKey": "glm" },
    { "name": "Inkling 2 Small", "dataKey": "inkling" },
    { "name": "Mistral Large 4", "dataKey": "mistral" }
  ],
  "data": [
    { "benchmark": "DeepSWE (pass@1)", "ergo": 74.2, "kimi": 77.9, "glm": 69.5, "inkling": 67.3, "mistral": 59.1 },
    { "benchmark": "FrontierSWE v2", "ergo": 31.5, "kimi": 29.3, "glm": 30.2, "inkling": 25.9, "mistral": 15.8 },
    { "benchmark": "Terminal-Bench 4.0", "ergo": 46.2, "kimi": 63.3, "glm": 36.9, "inkling": 12.9, "mistral": 30.1 },
    { "benchmark": "ProgramBench", "ergo": 23.5, "kimi": 24.1, "glm": 14.8, "inkling": 12.2, "mistral": 12.7 },
    { "benchmark": "AutomationBench-AA", "ergo": 70.0, "kimi": 73.3, "glm": 62.2, "inkling": 45.6, "mistral": 57.8 }
  ]
}
:::

On held-out internal `FMR-Bench` evaluations drawn from Amazon engineering workloads (retail through chip design), Ergo leads every tested open-weights model: **65.4% pass@1** on AI SWE (vs **58.6%** for Kimi K3.1 Pro, **51.3%** for Inkling 2 Small, and **44.3%** for GLM 5.3), **20.5%** on Ultra Long Horizon (vs **13.1%** for Kimi K3.1 Pro), and **32.1** on the Code Quality rubric, while averaging **14.3 minutes** and **$1.41 per AI SWE task** (50% faster and ~10% cheaper than Kimi K3.1 Pro's 21.7 minutes and $1.58). On `CWE-bench` (OpenCode runner, 131,072 output cap, 4 rollouts), Ergo posts a **55.5%** resolve rate.

## Architectural Trade-Offs and Production Rules of Thumb

Deploying `Amazon-FMR/Ergo` in self-hosted clusters surfaces three operational constraints directly documented in Amazon's model card and vLLM integration notes:

- **Fixed reasoning effort inflates simple prompts:** Ergo always enters its reasoning trace and ships with no reasoning-effort toggle. For short autocomplete or single-turn routing calls, token inflation erodes effective latency; route simple requests to smaller models and reserve Ergo for multi-file edits and test-verified agent loops.
- **Text-only modality:** Unlike multimodal MoEs (`HY4`, `Inkling 2`), Ergo accepts zero image inputs. Frontend debugging agents inspecting screenshots or architectural diagrams must pair Ergo with a separate vision-language preprocessor.
- **First-attempt accuracy trails closed frontier models:** On `FMR-Bench AI SWE`, closed models still lead single-shot pass@1 (`Opus 5.5` at **85.3%**, `GPT-6 Astra` at **80.8%**, `Fable 5.2` at **78.7%** vs Ergo's **65.4%**), and on `Terminal-Bench Science 0.1` Ergo scores **21.3%** versus Kimi K3.1 Pro's **35.7%** and GPT-6 Astra's **67.9%**. Always wrap Ergo inside a sandboxed verification loop where tests, compilers, or linters verify every patch iteratively rather than trusting one-shot generations.

For platform engineers choosing between managed APIs and open weights: if your cluster runs `8x H200` or `8x B300`, Ergo's 626 GB MXFP4 checkpoint, 3:1 SWA-512 KV layout, and native `DSpark` speculator pack 1.1T capacity into a single node with full data control. Wait until adaptive verification is profiled against your real traffic mix before turning it on alongside `flashinfer_balanced_decode` in long-context agent pools.
:::

---

### Sources
- [Introducing Amazon Ergo (Amazon Official Launch Blog)](https://www.aboutamazon.com/amazon-ergo)
- [Amazon-FMR/Ergo Open-Weights Model Card & MXFP4 Checkpoint (Hugging Face)](https://huggingface.co/Amazon-FMR/Ergo)
- [Amazon-FMR/Ergo Architecture config.json (Hugging Face)](https://huggingface.co/Amazon-FMR/Ergo/raw/main/config.json)
- [Amazon-FMR/Ergo-dspark Speculative Draft Model Card (Hugging Face)](https://huggingface.co/Amazon-FMR/Ergo-dspark)
- [Day 0 Support for Amazon Ergo on vLLM (vLLM Engineering Blog)](https://vllm.ai/blog/2026-12-01-amazon-ergo)
- [Amazon-FMR/Ergo Hardware Presets & Serving Recipes (vLLM Recipes)](https://recipes.vllm.ai/Amazon-FMR/Ergo)
- [Amazon Ergo Model Card on Amazon Bedrock (AWS Documentation)](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html)
