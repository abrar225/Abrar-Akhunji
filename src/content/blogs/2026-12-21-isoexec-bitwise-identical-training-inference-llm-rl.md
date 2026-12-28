---
title: "IsoExec: Bitwise-Identical Training and Inference Across Hopper and Blackwell for LLM RL"
date: "2026-12-21"
description: "A systems teardown of IsoExec (arXiv:2612.27534): expressing numerical determinism as region contracts and logical compute schedules to hit zero FP32 log-probability mismatch across vLLM, Megatron, SkyRL, veRL, Slime, and H100-to-B200 clusters while cutting RL step time by 4.1% to 28.7%."
seoTitle: "IsoExec: Bitwise-Identical Training and Inference for RL"
seoDescription: "How IsoExec reaches zero FP32 log-probability mismatch between training and inference across H100 and B200 clusters, cutting RL step time by 4.1% to 28.7%."
tags: ["IsoExec", "Reinforcement Learning", "vLLM", "Megatron-LM", "CUDA", "Inference", "Systems Engineering", "Determinism"]
author: "Abrar Akhunji"
heroImage: "/images/blog/isoexec-bitwise-identical-training-inference-llm-rl/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["deepseek-v4-1-flash-ced-csa2-engram", "glm-5-3-flash-kda-mhc-moe-ox-alpha", "miso-cuda-graph-internal-state-monitoring-vllm"]
faq:
  - question: "What is IsoExec and what specific engineering bottleneck does it resolve?"
    answer: "IsoExec (arXiv:2612.27534, December 2026) is a deterministic execution library built by researchers at UC Berkeley, Texas A&M, UW, CMU, Anyscale, and Tile-AI. It eliminates training-inference mismatch in LLM reinforcement learning, where the inference engine and trainer produce different token log-probabilities for identical weights, prefixes, and scoring settings. By encoding numerical requirements as region contracts and fixed logical compute schedules, IsoExec achieves zero mismatch across 220 RL steps in SkyRL, veRL, and Slime, and reduces normalized time per 1,000 generated tokens by 4.1% to 28.7%."
  - question: "How does IsoExec differ from batch-invariant kernels alone?"
    answer: "Fixing only single-GPU kernel batch invariance fails in real RL stacks because mismatch spans three coupled levels: algorithm (full-sequence vs chunked prefill or recurrent decode), runtime (continuous batching and TP/EP/CP/SP sharding), and kernel or collective reduction trees (plus compiler FMA contraction and Top-k tie-breaking). IsoExec binds all three levels to one hierarchical schedule indexed by logical coordinates while leaving numerics-neutral choices such as output tile shapes, warp roles, pipeline depth, and device placement free."
  - question: "What are the exact hardware requirements and communication overheads?"
    answer: "The open-source IsoExec release targets Linux x86_64 with CUDA 13.0 (NVIDIA driver 580.65.06+) on H100/H200 (SM90) and B200 (SM100) GPUs. Because partial results travel in schedule-declared dtypes such as FP32 before manual tree combination instead of relying on BF16 NVLink SHARP (NVLS) all-reduces, cross-GPU communication traffic can double. In a 2x H100 vLLM decode replay with 16 active requests, collectives accounted for 78% of extra generation time, with all-reduce plus residual add and RMSNorm taking 1.86 ms versus 0.83 ms on native vLLM."
  - question: "Can IsoExec run rollouts on H100 and score them on B200 with zero bit drift?"
    answer: "Yes for BF16 models. Hopper wgmma and Blackwell tcgen05.mma accumulate identically in BF16, and every MUFU instruction agrees on all 2^32 inputs. Using one shared numerical schedule with architecture-specific kernels and explicit PTX rounding (fma.rn, cvt.rn.bf16), Megatron on four B200 GPUs reproduced vLLM on four H100 GPUs bit-for-bit across all 106,008 sampled tokens on Qwen3.8-27B, delivering 3,557 tok/s rollout (0.88x native) and 47,995 tok/s scoring (1.93x native)."
---

:::eli5
*Written by Abrar Akhunji*

Imagine two accountants adding the exact same column of 1,000 receipts. One adds top to bottom. The other splits the stack into four piles, hands a pile to each intern, rounds each subtotal to the nearest penny, and sums the four subtotals. On paper, both followed arithmetic. On the balance sheet, the pennies disagree.

That silent penny drift breaks modern LLM reinforcement learning.

In RL post-training (PPO, GRPO, REINFORCE), an **inference engine** like vLLM generates answers and records how likely each chosen token was. Seconds later, a **training engine** like Megatron reads those exact same tokens with the exact same weights and computes the likelihood again so it can run gradient updates. Standard GPU math is not associative. Because vLLM and Megatron group batches differently, split work across different GPU counts, and run different CUDA kernels, the two engines disagree on the log-probability at **100% of response positions**.

The RL math assumes the ratio $\pi_{\text{train}} / \pi_{\text{rollout}}$ equals `1.0` when weights have not moved. Silent floating-point drift makes that ratio wiggle away from `1.0`, poisoning gradients and forcing teams to invent patch losses like GLM-5's modified IcePop filter just to keep training from collapsing.

```
NATIVE RL PIPELINE (EVERY STEP DRIFTS)
  vLLM (rollout, TP=8, split-KV decode)   --> logP = -1.4283110
  Megatron (scoring, TP=4+SP, packed seq) --> logP = -1.4281947  <-- DIFFERENT BITS
  Importance ratio != 1.0000000  --> unstable gradients & reward drop

ISOEXEC RL PIPELINE (ONE SHARED LOGICAL SCHEDULE)
  Shared Model Library (regions + contracts + fixed reduction tree)
    |-- vLLM (H100, TP=4, continuous batch)  --> logP = -1.4282734
    |-- Megatron (B200, TP=4+SP, packed seq) --> logP = -1.4282734  <-- IDENTICAL BITS
  Importance ratio == 1.0000000  --> exact on-policy RL, 0/106,008 mismatches
```

**IsoExec** (`arXiv:2612.27534`, released December 16, 2026 by researchers from UC Berkeley, Texas A&M, UW, CMU, Anyscale, and Tile-AI, including Tianqi Chen and Ion Stoica) fixes the problem by treating math order as a **contract** rather than an accident.

Here is the core mental model for software engineers without a GPU kernel background:

- **Fix what changes the bits:** IsoExec assigns every addition a permanent "receipt pile" based on its logical position in the matrix or sequence. Even if vLLM runs 1 token at a time on 8 GPUs and Megatron runs 20,000 packed tokens on 4 GPUs, the numbers get added in the exact same tree order and rounded at the exact same checkpoints.
- **Leave everything else free:** Which GPU holds a pile, how many output rows fit in one thread block, and how memory loads overlap with math do not affect floating-point bits. Both engines stay free to optimize those choices for speed.
- **No slowdown overall:** Across six RL workloads in SkyRL, veRL, and Slime, IsoExec eliminated mismatch completely (zero differing bits across 220 training steps) and actually cut end-to-end step time by **4.1% to 28.7%**, because fusing its own forward operators removed thousands of tiny Python and CUDA kernel launches inside Megatron.
:::

:::interactive concept
{
  "title": "IsoExec Execution Pipeline: From Region Contracts to Bitwise Parity",
  "steps": [
    {
      "label": "Stage 01: Region Graph",
      "title": "Partition Model Into Regions & Contracts",
      "content": "A PyTorch FX graph built with isoexec.nn splits each layer into regions (Add+Norm, QKV proj, Attention, MoE router/experts, Output proj). Each region pins tensor/accumulator/merge dtypes and declares axis contracts: independent(a), divisible(a), and resumable(a).",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: Shared Schedule",
      "title": "Fix Numerics-Affecting Reduction Trees",
      "content": "One hierarchical compute schedule fixes logical segment boundaries, merge tree topology, Top-k tie breaking by expert index, and Gated DeltaNet fixed-size chunks from position 0. Numerics-neutral knobs (output tiling, warp roles, pipeline depth, placement) stay unconstrained.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: PTX & Verification",
      "title": "Explicit Rounding & Cross-Generation Build Digest",
      "content": "Forward kernels disable nvcc implicit FMA contraction, subnormal flushing, and approx div/sqrt, emitting explicit PTX (fma.rn, cvt.rn.bf16). On Hopper (wgmma) vs Blackwell (tcgen05.mma), distinct tuned kernels share one build-verified numerical schedule.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Thin Adapters",
      "title": "Host Inside vLLM, SGLang, and Megatron",
      "content": "StateSpec maps paged KV caches, MLA latent pools, and open-chunk GDN slots onto native serving managers while keeping CUDA graphs, chunked prefill, and prefix caching intact. Every RL step verifies zero bit drift before allowing optim_step.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "IsoExec Empirical Performance Ratios vs Native vLLM 0.33 (1.0x = Parity)",
  "description": "Kernel speedups reported in IsoExec (arXiv:2612.27534, Section 5.2) at RL deployment shapes on NVIDIA B200 and H100. Values above 1.0x mean IsoExec is faster than native vLLM 0.33.",
  "type": "bar",
  "xKey": "kernel",
  "series": [
    { "name": "Low End of Reported Range (x)", "dataKey": "low" },
    { "name": "High End of Reported Range (x)", "dataKey": "high" }
  ],
  "data": [
    { "metric": "B200 GLM-5.3 Sparse Attn", "kernel": "B200 GLM-5.3 Sparse Attn (dec)", "low": 1.16, "high": 1.61 },
    { "metric": "B200 V4.1 Window/Sparse", "kernel": "B200 V4.1 Attn (dec)", "low": 0.97, "high": 1.14 },
    { "metric": "B200 GLM-5.3 FP8 MoE", "kernel": "B200 GLM-5.3 FP8 MoE (fwd)", "low": 1.53, "high": 1.88 },
    { "metric": "B200 RMSNorm", "kernel": "B200 RMSNorm (dec)", "low": 1.10, "high": 1.26 },
    { "metric": "B200 GDN Prefill", "kernel": "B200 GDN (prefill)", "low": 0.27, "high": 0.32 },
    { "metric": "H100 Qwen3.5 GDN", "kernel": "H100 Qwen3.5 GDN (fwd)", "low": 2.75, "high": 4.62 },
    { "metric": "H100 Qwen3.5 Log-Probs", "kernel": "H100 Log-Probs (trainer)", "low": 2.26, "high": 2.26 },
    { "metric": "H100 Qwen3.5 MoE", "kernel": "H100 Qwen3.5 MoE (dec)", "low": 0.77, "high": 0.87 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Every post-training RL engineer eventually hits the same wall. You disable dropout. You kill MoE capacity limits and routing noise. You push the exact same BF16 weights over NCCL or CUDA IPC. Then you compare the rollout log-probabilities logged by vLLM against the scoring forward pass from Megatron-LM.

They disagree at **every single token position**.

In IsoExec's parallelism sweep on `Qwen3.5-35B-A3B` BF16 (single-GPU vLLM versus single-GPU Megatron), native runtimes mismatched on **606 of 606** response positions (**100%**) on GH200 and **558 of 558** (**100%**) on B200. That drift breaks the on-policy assumption of PPO, GRPO, and REINFORCE, injecting systematic importance-ratio error even on step zero. Prior fixes either patch the objective (GLM-5's modified IcePop loss clipping) or force trainer and inference engines to share identical batch sizes and parallelism degrees, throwing away serving throughput.

**IsoExec** (`arXiv:2612.27534`, December 16, 2026) solves the problem cleanly by decoupling *numerical invariance* from *execution topology*.

## 1. Taxonomy of the Three Coupled Nondeterminism Levels

Floating-point addition is non-associative. Rounding placement changes bits. IsoExec groups every source of training-inference divergence into three tightly coupled layers:

| Level | Concrete Mechanism | Why Fixing One Layer Fails |
| :--- | :--- | :--- |
| **1. Algorithm** | Full-sequence prefill/training vs incremental chunked prefill + single-token decode. Split-KV online softmax reorders rescaling. Gated DeltaNet (GDN) uses chunkwise parallel expansion in training vs token-by-token recurrence in decode. | Even identical batch-invariant kernels diverge if prefill executes a different algebraic factorization than decode. |
| **2. Runtime** | Continuous batching changes batch sizes and contents dynamically. In MoE layers, batch composition alters tokens routed per expert. Tensor/Expert/Sequence/Context parallelism (TP/EP/SP/CP) change local matrix shapes. | Changing TP from 8 (rollout) to 4 (trainer) shrinks the local reduction axis $K$, causing kernels to pick a different Split-K factor. |
| **3. Kernels & Collectives** | FlashAttention-3 / FlashInfer split keys differently. NVSwitch NVLink SHARP (`NVLS`) all-reduce fixes hardware reduction order outside kernel control. `nvcc` implicitly contracts FMAs, flushes subnormals, or uses approximate `rcp`/`rsqrt`. Block-scaled MXFP8/MXFP4/NVFP4 depend on fused Tensor Core scaling vs BF16 dequantization. Top-$k$ MoE routers break ties differently. | Even with identical shapes and batch sizes, a compiler-contracted FMA or an unpinned collective reduction flips low mantissa bits, cascading through subsequent layers and flipping argmax/Top-$k$ expert selection. |

Note the coupling: sharding changes local shapes, local shapes change Split-K heuristics, and Split-K changes reduction order. Fixing only one level (such as shipping batch-invariant GEMMs in vLLM) cannot establish end-to-end bitwise parity across heterogeneous runtimes.

## 2. Regions, Dtype Contracts, and Three Axis Contracts

IsoExec models a forward pass as a DAG of **regions**, captured once in PyTorch via `isoexec.nn` into an FX graph. Region boundaries sit at explicit materialization points (for example, `Add+Norm`, `QKV proj`, `Attention`, `MoE`, and `Output proj`).

For a linear output projection:

$$
y[m, n] = \sum_{k=0}^{K-1} X[m, k] \, W[n, k]
$$

The region attaches two kinds of contracts:

### Dtype Contracts
All precision and rounding boundaries originate strictly from the region definition. Schedules cannot invent casts or silently promote/demote intermediates.
- **Tensor dtypes:** bind inputs, outputs, and explicit intermediates (for example, BF16 for standard attention $Q, K, V, O$; FP8 vectors for DeepSeek Sparse Attention indexers; NVFP4 records for DeepSeek-V4.1-Flash compressed KV cache).
- **Reduction dtypes:** fix accumulator dtype, operand dtype inside a term, partial-result dtype exchanged across tiles, and merge dtype. For log-softmax, normalizers can explicitly merge in FP64. Exponentiated attention scores sum unrounded for the softmax denominator while rounding to BF16 operands where they multiply $V$.
- **Block-scaled microscaling:** MXFP8 (E4M3 with UE8M0 scales per 32 elements) and NVFP4 (blocks of 16 elements) fit without special IR extensions: each quantization block is simply a tile carrying a `(codes, scale)` dtype contract.

### Axis Contracts
IsoExec partitions every execution difference across three orthogonal mathematical invariants:

1. **`independent(a)` (Horizontal isolation):** Non-reduction axes (`batch`, column-parallel output features, attention `head`, token-wise `position` under SP/CP). Co-scheduled coordinates cannot influence an output element's reduction split or rounding. Padding placed on an independent axis leaves CUDA graphs exact.
2. **`divisible(a)` (Spatial parallel reduction):** Reduction axes (row-parallel input feature `k`, vocabulary log-prob reductions, attention key reduction). Regardless of how `a` is sharded across GPUs or CTAs, every assignment covers the exact same logical tiles and reconstructs the identical merge tree:

$$
\text{TreeMerge}\big(\{K_0, K_1, K_2, K_3\}\big) = \text{cvt.rn.bf16}\Big(\big(P_0 \oplus_{\text{FP32}} P_1\big) \oplus_{\text{FP32}} \big(P_2 \oplus_{\text{FP32}} P_3\big)\Big)
$$

where partial tiles $P_g$ are computed strictly in fixed logical offsets from origin `0`, serialized in FP32 to scratch buffers (zero floating-point atomics), and combined once at the root before the sole `cvt.rn.bf16` rounding.
3. **`resumable(a)` (Temporal incremental execution):** Causal sequence axes. Whether evaluated in one packed forward call or across chunked prefill + single-token decode calls, each position's output depends only on its absolute logical prefix and explicitly persisted `StateSpec` buffers (paged KV blocks, MLA latent slots, or GDN open-chunk state).

For discrete routing such as MoE `top-k`, ties at the cutoff break strictly by **logical expert index**, guaranteeing identical selected expert sets and ordering across runtimes.

## 3. Numerics-Affecting vs Numerics-Neutral Scheduling

IsoExec separates every schedule choice into two buckets:

```
COMPUTE SCHEDULE DECISION SPACE
+--------------------------------------+--------------------------------------+
| NUMERICS-AFFECTING (FIXED / SHARED)  | NUMERICS-NEUTRAL (FREE PER RUNTIME)  |
+--------------------------------------+--------------------------------------+
| Algorithm (chunkwise GDN everywhere) | Device / GPU placement               |
| Logical reduction tile boundaries    | Output tile shape (M, N)             |
| Reduction merge tree topology        | Warp specialization / roles          |
| Partial / accumulator / round dtypes | Software pipeline depth              |
| Explicit PTX (fma.rn, cvt.rn.bf16)   | Async TMA load / compute overlap     |
| Top-k tie-breaking (by expert index) | Communication-compute overlap        |
| Open-chunk boundary (fixed from 0)   | Batch packing & CUDA graph padding   |
+--------------------------------------+--------------------------------------+
```

This split is why IsoExec preserves kernel velocity: **output tiling along $M$ and $N$ is numerics-neutral**. Tuning column-parallel GEMM output tile shapes alone cut Qwen3.8-27B decode step time in vLLM (`TP=2`, H100, 65 active requests) by **11.1%** while preserving bitwise-identical sampled tokens.

### Chunked Linear Attention (Gated DeltaNet)
Standard stacks run Gated DeltaNet (GDN) chunkwise in training/prefill and token-by-token in decode. Those two formulations round differently. IsoExec enforces **fixed-size chunks starting at position 0 everywhere**:
- Training, prefill, and context parallelism evaluate each closed chunk in parallel.
- Decode updates the recurrent state once per chunk boundary; for tokens inside an open chunk, it replays the chunk math row-by-row from the stored open-chunk rows (`keys`, `values`, and delta intermediates) held in the engine's per-request hybrid `StateSpec` slot.
- Memory cost: one extra open chunk of per-token intermediates per active request, mitigated in serving by hierarchical cache offloading.

### Compiler Discipline & Cross-Generation GPU Parity
Silent compiler optimizations destroy determinism. IsoExec compiles forward kernels with implicit FMA contraction, subnormal flushing, and approximate division/square root **disabled**, emitting explicit PTX instructions (`fma.rn`, `cvt.rn.bf16`). A build digest over flags, headers, and source files guarantees both runtimes load identical binaries on the same GPU generation.

More remarkably, Hopper (SM90) and Blackwell (SM100) agree natively in BF16:
- `wgmma` (Hopper) and `tcgen05.mma` (Blackwell) accumulate identically in BF16.
- Every `MUFU` special-function instruction agrees across all **$2^{32}$** 32-bit inputs.

Writing one tuned kernel per generation (varying only numerics-neutral output tiles, warp roles, and pipeline depth) lets H100 rollouts and B200 training match down to the last bit.

## 4. Communication Cost & Roofline Trade-Off

IsoExec refuses to trust hardware collective reductions such as NVSwitch `NVLS` all-reduce because they hide reduction order inside switch fabric. Instead, collectives act strictly as **data transport**:

1. Each TP rank computes its logical reduction segment $P_r$ and writes it in the contract-declared partial dtype (often **FP32** rather than BF16).
2. NCCL gathers/transports partial buffers without fusing the summation.
3. A schedule-conforming IsoExec epilogue kernel merges partials in fixed tree order and applies the final `cvt.rn.bf16` rounding.

The bandwidth penalty is direct: transporting FP32 partials doubles collective payload bytes relative to a BF16 all-reduce ($2\times$ NVLink bytes per token per reduction site). In an H100 vLLM decode replay (`TP=2`, 16 active requests):

- **All-reduce + residual add + RMSNorm (native vLLM):** `0.83 ms` per decode step
- **All-reduce + residual add + RMSNorm (IsoExec):** `1.86 ms` per decode step (`2.24x` slower on this segment)
- **Share of extra generation latency:** Collectives account for **78%** of IsoExec's generation overhead per 1,000 tokens.

Meanwhile, on the **trainer side**, the exact opposite happens. On a single B200 scoring forward pass (2 sequences per microbatch):
- Actual GPU kernel execution time is ~`50 ms` on both native Megatron and IsoExec.
- Native Megatron wall-clock time is **`145 ms`** due to host-GPU synchronization and kernel launch overhead (`127 ms` after stripping redundant packed-sequence boundary checks).
- IsoExec's fused forward operators collapse launch count from **`2,577` --> `957`** per scoring pass, slashing wall-clock latency to **`51 ms`** (`2.84x` faster scoring pass).

## 5. Production Integration (`SkyRL`, `veRL`, `Slime`)

IsoExec ships as an Apache-2.0 standalone library (`github.com/FirstLight-org/IsoExec`) requiring Linux `x86_64`, Python 3.12, CUDA 13.0 (driver `580.65.06+`), and `nvcc` (plus GCC 13+ with C++20 `<format>` on SM100). Thin runtime adapters plug into vLLM Model Runner V2 (worker plugin with `FULL_AND_PIECEWISE` CUDA graphs by default), SGLang, and Megatron-LM. Backward kernels only need run-to-run determinism (no FP atomics), so IsoExec vendors FA4 SM100 backward and `flash-linear-attention` 0.5.2 GDN backward directly.

```bash
# Install IsoExec and build pinned runtime + CUTLASS headers
pip install isoexec
isoexec-setup

# Run inside SkyRL Megatron/vLLM GRPO with per-step full-vocabulary verification
python -m skyrl.train.entrypoints.main_base \
    'isoexec={"model_package":"isoexec.models.qwen3_5","full_logprob_comparison":true}' \
    trainer.strategy=megatron \
    trainer.remove_microbatch_padding=true
```

In SkyRL's colocated CUDA IPC mode with `full_logprob_comparison=true`, IsoExec even double-sends every parameter during weight sync and checks byte equality (`[ISOEXEC-WEIGHT-SYNC] PASS`), failing the step immediately on the first mismatched token log-probability. Notice current upstream limitations noted in the repo: LoRA, MTP, FP8 training-side opt-ins inside SkyRL's generic config, fused LM-head logprobs, and `torch.compile` are currently refused before worker startup on that integration path (though DeepSeek-V4.1-Flash's custom MXFP8 / FP8xFP4 / NVFP4 rollout kernels are reused directly for trainer forward passes with BF16 master weights and straight-through updates).

## 6. Empirical Benchmarks & Honest Kernel Regressions

### End-to-End RL Workloads (Section 5.1)
Evaluated across 6 workloads in **SkyRL**, **veRL**, and **Slime** (`Qwen3.8-27B` and `Qwen3.5-35B-A3B` on 1x 8-H100 node for 50 steps; `GLM-5.3-Flash` and `DeepSeek-V4.1-Flash` on 3x 8-B200 nodes for 10 steps):

- **Log-probability mismatch:** **0 mismatches across all 220 RL steps** (every native step had at least one discrepancy).
- **End-to-end normalized step time:** **4.1% to 28.7% lower** per 1,000 generated tokens.
- **DeepSeek-V4.1-Flash (3x 8-B200, SkyRL):** **`9.57 s`** native --> **`6.82 s`** IsoExec (**`-28.7%`**).
- **Qwen3.8-27B (8-H100, SkyRL):** trainer scoring **`-41.1%`**, actor update **`-15.4%`**, rollout generation **`+7.7%`**.

### Parallelism Sweep & Heterogeneous Cluster (Sections 5.3 & 5.4)

| Experiment | Hardware & Topology | Native Mismatches | IsoExec Mismatches | Throughput Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Single-GPU vLLM vs Megatron** | GH200 (`Qwen3.5-35B-A3B` BF16) | `606 / 606` (100%) | **`0 / 830` (0%)** | Full 248,320-vocab FP32 check |
| **Single-GPU vLLM vs Megatron** | B200 (`Qwen3.5-35B-A3B` BF16) | `558 / 558` (100%) | **`0 / 575` (0%)** | Full 248,320-vocab FP32 check |
| **23-Config Sweep (7 vLLM + 16 Megatron)** | 1-8x GH200 & B200 (TP/EP/DP/CP/SP) | N/A | **`0 / 22` pairs per GPU** | Exact FP32 bits across all 248,320 logits |
| **Cross-Arch Rollout --> Scoring** | 4x H100 vLLM --> 4x B200 Megatron (`Qwen3.8-27B`) | Drift | **`0 / 106,008` tokens** | Rollout: **3,557 tok/s** (0.88x native 4,029); Scoring: **47,995 tok/s** (1.93x native 24,930) |

### Kernel-Level Wins & Honest Regressions vs vLLM 0.33 (Section 5.2)

Not every kernel beats vLLM 0.33 yet, and the paper reports the regressions candidly:

| GPU | Workload / Kernel | Decode Ratio vs vLLM 0.33 | Prefill / Trainer Fwd Ratio vs vLLM 0.33 |
| :--- | :--- | :--- | :--- |
| **B200** | `GLM-5.3-Flash` Sparse Attn (TP=8) | **`1.16x - 1.61x`** | `0.19x - 0.55x` (vs dense masked vLLM path; **`1.00x - 1.37x`** vs vLLM's sparse kernel) |
| **B200** | `GLM-5.3-Flash` FP8 MoE (TP=8) | `0.85x` | **`1.53x - 1.88x`** |
| **B200** | `DeepSeek-V4.1-Flash` SWA / CSA (TP=4) | `0.97x - 1.14x` | SWA **`1.13x - 1.33x`**, CSA `0.61x - 0.78x` |
| **B200** | `DeepSeek-V4.1-Flash` FP4xFP8 MoE | `0.93x - 0.97x` | `0.83x - 1.19x` (incl. BF16 & RMSNorm) |
| **B200** | Gated DeltaNet (`Qwen3.5-35B-A3B`) | `0.80x` (64 req) / **`1.13x - 1.16x`** (256-512 req) | `0.27x - 0.32x` (agent-tuned for decode batches) |
| **H100** | `Qwen3.5-35B-A3B` Attention (TP=8 / TP=4) | `0.96x - 1.18x` | `0.95x` (10k prefill) / **`1.38x`** (20k trainer fwd) |
| **H100** | `Qwen3.5-35B-A3B` Gated DeltaNet | `0.87x` (64 req) / **`1.30x - 1.47x`** (256-512 req) | **`2.75x - 4.62x`** |
| **H100** | `Qwen3.5-35B-A3B` Log-Probs / RMSNorm | Log-probs **`1.17x - 1.51x`**, RMSNorm `0.99x - 1.22x` | Log-probs **`2.26x`**, RMSNorm `1.02x - 1.18x` |
| **H100** | `Qwen3.5-35B-A3B` MoE | `0.77x - 0.87x` | `0.56x - 0.58x` |

## 7. Production Rule of Thumb

If you operate a heterogeneous RL cluster (for example, surplus H100 nodes generating rollouts and B200 nodes running actor updates), IsoExec flips the cost-stability trade-off on its head. You pay a modest **~8% to 12%** generation penalty from FP32 partial transport across NVLink, collect a **1.5x to 1.9x** scoring speedup by eliminating Megatron launch bubbles, and delete every brittle mismatch workaround (`IcePop` clipping, forced identical TP degrees, and offline logprob re-scoring passes).

The architectural dilemma for infrastructure teams is straightforward: keep chasing `NVLS` BF16 all-reduce speed while debugging silent policy drift for weeks, or spend double the collective bytes once on FP32 partials and enforce exact bit equality at the compiler boundary. In multi-node RL post-training, deterministic step zero beats another 5% on a microbenchmark that diverges on step 40.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.27534 - IsoExec: Eliminating Training-Inference Mismatch in LLM Reinforcement Learning Systems](https://arxiv.org/abs/2612.27534)
- Full HTML Paper (Equations, Tables & Figures): [arxiv.org/html/2612.27534v1](https://arxiv.org/html/2612.27534v1)
- Official Open-Source Repository (Apache-2.0): [github.com/FirstLight-org/IsoExec](https://github.com/FirstLight-org/IsoExec)
- Integrated RL Frameworks: [SkyRL](https://github.com/skyrl-project/SkyRL), [veRL](https://github.com/volcengine/verl), [Slime](https://github.com/THUDM/slime)
- Underlying Attention & Linear Attention Kernels: [FlashMLA](https://github.com/deepseek-ai/FlashMLA), [FlashAttention](https://github.com/Dao-AILab/flash-attention), [flash-linear-attention](https://github.com/fla-org/flash-linear-attention)
