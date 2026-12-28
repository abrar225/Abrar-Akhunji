---
title: "SealKV: Block-Sealed Trellis Coding and Register-Level KV Attention"
date: "2026-12-09"
description: "Low-bit KV cache quantizers normally trade away calibration freedom, 2-bit accuracy, or real decode throughput. SealKV (arXiv:2612.02036) pairs 16-token block-mean subtraction with short-window (L=10) trellis coding and fused register-level CUDA attention, cutting KV memory up to 6.6x while lifting 64K vLLM decode throughput to 2.81x to 3.44x BF16."
seoTitle: "SealKV: Trellis-Coded KV Cache Compression for vLLM"
seoDescription: "How SealKV combines block-mean subtraction, trellis coding and fused CUDA attention to cut KV memory up to 6.6x and speed up 64K vLLM decode 2.81x to 3.44x."
tags: ["SealKV", "KV Cache", "Trellis Quantization", "vLLM", "FlashAttention", "CUDA", "Inference Systems", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/sealkv-block-sealed-trellis-kv-cache-compression-vllm/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["kv4-hopper-4bit-kv-cache-decoding-cuda-kernels", "xpool-zero-redundancy-multi-tier-kv-pool-sparse-attention"]
faq:
  - question: "What is SealKV and what specific engineering bottleneck does it resolve?"
    answer: "SealKV (arXiv:2612.02036, Princeton University and Amazon Annapurna Labs, December 2026) resolves the trilemma in low-bit KV cache compression: existing methods sacrifice calibration freedom, accuracy at 2 to 3 bits, or actual serving speed. SealKV compresses continuously growing KV caches into sealed 16-token blocks using block-mean subtraction (BMS), short-window Computed Permutation Trellis Coding (CPTC, L=10), and fused dequantization-attention CUDA kernels. Integrated into vLLM 0.16 on an H100, it cuts sealed KV memory by 6.6x at 2.41 bits/value and raises peak 64K decode throughput to 2.81x (K4V4) and 3.44x (K2V2) over BF16 FlashAttention-3."
  - question: "How does SealKV differ from scalar INT4 quantizers (KIVI, SAW-INT4) and vector quantizers (TurboQuant, QTIP)?"
    answer: "Scalar quantizers like INT4 or KIVI code each coordinate independently, capping 4-bit Gaussian efficiency at 3.15 to 3.36 effective bits. Offline weight trellis quantizers like QTIP (L=16) reach 3.86 effective bits but use a 128 KiB codebook and expensive Viterbi search that stalls online KV writes. SealKV shortens CPTC to L=10 (3.79 effective bits, 64x less search work, 2 KiB table), seals completed 16-token blocks in batches, and strips shared per-channel offsets via BMS before encoding. Unlike TurboQuant, whose upstream vLLM 0.20.2 codec decodes at 0.24x BF16 speed at 64K context, SealKV reconstructs values in registers directly into tensor-core operands with zero HBM writeback."
  - question: "What are the exact memory footprint, hardware overhead, and SRAM/register layouts?"
    answer: "For head dimension D=128 and block size B=16, SealKV keeps the first 128 sink tokens and a 225 to 256 token sliding window in BF16, while sealing the interior to 141 bytes per token-head for K4V4 (4.41 bits/value, 3.63x smaller than 512-byte BF16), 109 bytes for K4V2 (3.41 bits/value), and 77 bytes for K2V2 (2.41 bits/value). Including the BF16 sink and window, whole-cache K2V2 achieves 6.44x savings at 64K context. The H100 decode kernel launches 12 warps per SM across 132 SMs, replicates a 2 KiB 1,024-entry BF16 codebook per lane in shared memory with 0.3% bank conflicts, and runs at 2.29 TB/s (68% of HBM peak) bound by instruction issue (72.5% slot utilization, IPC 2.90) rather than DRAM traffic."
  - question: "How does SealKV integrate into vLLM and handle prefill, CUDA graphs, and ragged continuous batches?"
    answer: "SealKV plugs into vLLM 0.16 with device-indexed slot mapping, dynamic device-memory sequence lengths, and full CUDA graph replay. During decode, layer 0 triggers one Triton block-mean gather and one batched Viterbi encoder launch every step for a single lagged row (t = N - 226) whose 16-token block is already complete in the 256-row BF16 ring buffer, never stalling on the newest token. Prefill seals completed blocks across a whole layer in one fused kernel launch (2.3x faster than native CPTC on H100), adding 1.24x to 1.27x to raw TTFT while delivering 2.22x to 2.53x end-to-end throughput on 64K prompts with 16K generated tokens."
---

:::eli5
*Written by Abrar Akhunji*

Imagine running a busy research library where every reader keeps a personal notepad that grows by one page every single second.

Before writing a new word, the reader must re-read every single page written so far. At 64,000 pages per reader, the bottleneck is not thinking speed. The bottleneck is hauling heavy binders off the warehouse shelves fast enough to read them.

In LLM serving, that notepad is the **Key-Value (KV) cache**. Every generated token adds a fresh Key and Value vector, and every next step drags the entire history from GPU High Bandwidth Memory (HBM) into the compute cores.

Engineers tried two fixes, and both broke in practice:
1. **Simple rounding (like 2-bit or 4-bit INT4)**: Shrinks each number on its own, which destroys accuracy on hard math and coding tasks once you drop below 4 bits.
2. **Smart pattern packing (like trellis coding or vector quantization)**: Packs groups of numbers together near the theoretical limit, yet takes so much math to pack and unpack that the GPU spends more time decoding the compressed notes than reading uncompressed ones. For example, TurboQuant shrinks KV storage, yet its upstream vLLM kernel runs **4x slower** than uncompressed BF16 at 64K context.

**SealKV** (December 2026, from researchers at Princeton University and Amazon Annapurna Labs, including FlashAttention creator Tri Dao) solves all three constraints at once: high accuracy, tiny memory, and faster real-world serving.

It relies on three simple engineering tricks:

```
STANDARD PER-TOKEN QUANTIZATION
  Token arrives --> Quantize immediately --> Misses shared drift across neighbors
  Decode step   --> Read packed codes --> Dequantize to memory --> Read again for attention

SEALKV (3-REGION FRAME + SEALED BLOCKS + REGISTER ATTENTION)
  [BF16 Sink: 0..128) | [Sealed Middle: 128..M) | [BF16 Window Ring: M..N)
        |                        ^                          |
        |                        |--- Seal 16-token block --| (Once full & lagged)
        |                             1. Subtract Block Mean (BMS)
        |                             2. Short L=10 Trellis Encode
        v
  Fused Attention Kernel: Read packed bits --> Tiny per-lane SMEM table --> Tensor Cores
                          (Zero dequantized writeback to GPU memory)
```

First, **do not compress everything right away**. SealKV leaves the first **128 tokens** (the attention sink, where tiny rounding errors blow up 38% to 42% of the output) and the newest **256-row sliding window** in crisp 16-bit BF16.

Second, **wait for a full crate of 16 tokens before packing**. Once 16 tokens sit safely inside the sliding window, they share a steady per-channel bias. Think of 16 books sitting on a crooked shelf: instead of writing down each book's exact height above the floor, measure the shelf height once, subtract it, and store only the small differences between books. SealKV subtracts that **16-token block mean** once, then packs the leftover residuals with a **short-window trellis code** ($L=10$) whose entire dictionary fits in **2 kilobytes** right inside on-chip shared memory.

Third, **never unpack the crates onto the warehouse floor**. SealKV's custom CUDA attention kernel pulls packed 2-bit or 4-bit codes into GPU warps, taps a private conflict-free copy of that 2 KiB table in registers, and feeds tensor cores directly. Nothing dequantized ever gets written back to HBM.

On an NVIDIA H100 running Qwen3-8B at 64K context, that turns a 6.6x smaller KV cache into **2.81x to 3.44x higher peak decode throughput** than standard BF16 FlashAttention-3, with zero offline calibration data.
:::

:::interactive concept
{
  "title": "The Four-Stage SealKV Lifecycle Inside a Single Decode Step",
  "steps": [
    {
      "label": "Stage 01: Frame & Rotate",
      "title": "Three-Region KV Partition & Hadamard Mixing",
      "content": "Each layer applies RoPE to query/key and multiplies (q, k, v) by a fixed orthogonal Randomized Hadamard Transform R = H_D * diag(s) using one BF16 tensor-core matmul. The newest token enters a 256-row BF16 sliding ring buffer [M, N), while positions [0, 128) remain permanently pinned in BF16 to prevent sink amplification error.",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: Lagged BMS",
      "title": "16-Token Block-Mean Subtraction",
      "content": "At layer 0, one Triton kernel gathers the completed 16-token block covering lagged position t = N - 226 across all layers and heads. It computes a shared per-channel mean mu_j, packs it into a 144-byte INT4 offset-binary record (0.28 to 0.41 bits/value amortized), and subtracts the exact quantized mean mu_hat_j from each residual row so rounding error stays absorbed inside the residual.",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: L=10 Viterbi",
      "title": "Short-Window CPTC Trellis Encoding",
      "content": "Each residual vector is normalized by its population standard deviation and encoded in one warp using Computed Permutation Trellis Coding (CPTC) at window L=10. Cutting L from 16 to 10 reduces Viterbi search transitions by 64x and shrinks the codebook from 128 KiB to 2 KiB, fitting entirely in registers while outputting 2-bit or 4-bit circular bitstreams.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 04: Fused Read",
      "title": "Register-Only Reconstruction & Rank-1 Mean Folding",
      "content": "During attention, warps stage 32-token blocks with cp.async, assemble 10-bit trellis windows via warp shuffles, and reconstruct BF16 values through a per-lane replicated 2 KiB SMEM table (0.3% bank conflicts) straight into mma.sync operands. Key and value block means fold in as one dot product and one rank-1 update per 16-token block inside a single online log2 softmax.",
      "icon": "Zap"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## The KV Compression Trilemma

Autoregressive decode is bounded by off-chip HBM bandwidth. In multi-turn coding agents and 64K+ reasoning traces, every generated token appends $2 \cdot H_{kv} \cdot D$ elements per layer, and every subsequent step streams the entire accumulated cache from HBM to the Streaming Multiprocessors (SMs).

Compressing that cache only pays off when three properties hold simultaneously:
1. **Zero offline calibration**: Production deployments swap checkpoints, LoRA adapters, and system prompts continuously; calibration corpora introduce operational drift and fail across model families.
2. **Accuracy at 2 to 4 bits**: Scalar formats such as INT4 or per-group KIVI code each coordinate independently, hitting a hard rate-distortion ceiling well below the Shannon bound.
3. **Measured end-to-end speedup**: Shrinking bytes in HBM fails if dequantization kernels burn more cycles or issue slots than the memory traffic they save.

That third constraint has tripped prior vector quantizers in production engines. **TurboQuant** (`ICLR 2026`), for example, achieves lower bit storage via online vector quantization, yet Kurtić et al. (2026) and the SealKV benchmarks show its upstream `vLLM 0.20.2` kernel decoding at **0.22x to 0.24x** of BF16 FlashAttention-3 throughput at 16K to 64K contexts. Storing fewer bytes accomplished nothing when the kernel missed its execution roofline.

In **SealKV** (`arXiv:2612.02036`, December 1, 2026, Lijie Yang, Tri Dao, Ravi Netravali, Rajarshi Saha, and Muhammed Fatih Balın across Princeton University and Amazon Annapurna Labs), the authors resolve all three constraints by co-designing **block-sealed trellis quantization** with **register-only fused attention kernels** in `vLLM 0.16`.

## Mathematical Foundations: Short-Window CPTC and Block-Mean Subtraction

### 1. Why Short Trellises Work Online

Trellis-coded quantization (TCQ) jointly encodes an entire $T$-element vector by searching paths through a finite-state machine rather than rounding individual scalars. Specifically, **Computed Permutation Trellis Coding (CPTC)** (Balın, 2026, `arXiv:2611.22019`) encodes a vector $z \in \mathbb{R}^T$ into a circular tail-biting bitstream $c \in \{0,1\}^{bT}$ where an $L$-bit sliding window advances by $b$ payload bits per element:

$$w_d(c) = \sum_{i=0}^{L-1} 2^i \, c\bigl[(bd + i) \bmod bT\bigr], \qquad \widehat{z}_d = \mathcal{C}_L\bigl[w_d(c)\bigr]$$

Wrapping the last $L/b - 1$ windows back to the start of the bitstream eliminates initial-state metadata entirely. A Viterbi pass finds the minimum-MSE path across $2^{L-b}$ states and $2^b$ outgoing branches per state, costing $O(T \cdot 2^L)$ transitions per vector.

For an i.i.d. unit-variance Gaussian source with distortion $\mathcal{D} = \mathbb{E}[\|z - \widehat{z}\|_2^2 / T]$, effective bit efficiency is $b_{\mathrm{eff}} = -\frac{1}{2}\log_2 \mathcal{D}$ (bounded by $b = 4.00$):

| 4-Bit Quantizer (Payload Only) | Reconstruction Mechanism | Effective Bits ($\uparrow$) | Table / Search Footprint ($T=128$) |
| :--- | :--- | :--- | :--- |
| **INT4** | Uniform scalar grid | 3.15 | Trivial arithmetic |
| **Lloyd-Max** | Non-uniform optimal scalar | 3.36 | 16-entry grid |
| **QTIP ($L=16$)** | Bitshift trellis + 1MAD/3INST | 3.86 | $2^{16} = 65,536$ transitions/dim |
| **RPTC ($L=16$)** | Random permutation trellis | 3.90 | 128 KiB LUT ($2^{16}$ BF16 entries) |
| **CPTC ($L=16$)** | Computed permutation trellis | 3.93 | 64-byte base LUT + arithmetic |
| **CPTC ($L=10$, SealKV)** | Expanded 1,024-entry BF16 LUT | **3.79** | **2 KiB LUT**, $64\times$ less Viterbi work |

Previous trellis quantizers such as **QTIP** targeted offline model weights, where $O(T \cdot 2^{16})$ search cost is amortized once across billions of requests. KV caches write new vectors every decode step. SealKV exploits an asymmetry in CPTC: cutting the window from $L=16$ to $L=10$ loses only **0.14 effective bits** ($3.93 \rightarrow 3.79$), yet reduces search transitions by $2^{16-10} = \mathbf{64\times}$ (to 1,024 transitions per coordinate) and shrinks the full expanded codebook 64-fold from **128 KiB down to 2 KiB**.

That 2 KiB footprint is the hardware hinge. At $L=10$, one CUDA warp holds all $2^{10} = 1,024$ BF16 codebook entries in registers during encoding, keeps the Viterbi traceback history in shared memory, and writes only packed codes and BF16 scales to HBM.

### 2. The Shared Channel Offset That Rotation Cannot Remove

CPTC assumes an isotropic $\mathcal{N}(0, \sigma_{\mathcal{C}}^2)$ input ($\sigma_{\mathcal{C}} = 2$). Raw Keys and Values violate this twice: outlier channels concentrate energy, and adjacent tokens share a persistent per-channel bias.

To spread coordinate-aligned outliers, SealKV applies a fixed **Randomized Hadamard Transform (RHT)** right after RoPE:

$$R = H_D \operatorname{diag}(s), \qquad R^{-1} = R^{\top} = \operatorname{diag}(s) H_D$$

$$(K', V', q') = (KR, VR, qR) \implies q' K'^{\top} = q K^{\top}, \quad \operatorname{softmax}(\cdot) V' = \bigl(\operatorname{softmax}(\cdot) V\bigr) R$$

Because $\sqrt{D}\,H_D$ is a $\pm 1$ matrix, rotation is a single BF16 tensor-core product, and $R^{\top}$ is applied once to the attention output $o'$.

Rotation alone fails on the second problem. Write $B$ consecutive rotated Key or Value vectors of one head as $X' = \mathbf{1}\mu + E$, where $\mu \in \mathbb{R}^{1 \times D}$ is the per-channel mean over the block. For channel $d$:

$$r_d^2 = \frac{1}{B}\sum_{t=1}^{B} X_{t,d}^{\prime 2} = \sigma_d^2 + \mu_d^2, \qquad \|X'\|_F^2 = \|E\|_F^2 + B\|\mu\|_2^2$$

Because $R$ is orthogonal ($R^\top R = I$), rotating the vectors preserves the norm of the mean vector identically: $\|\mu R\|_2 = \|\mu\|_2$. Rotation merely rotates the bias into a dense shared offset across all $D$ rotated channels. Profiling 24 AIME-25 traces on **Qwen3-8B** exposes this gap directly: raw Key RMS vs standard deviation sits at **1.618 / 1.307** (and **1.207 / 1.070** for Values); after RHT, Key RMS vs standard deviation widens to **2.394 / 1.542**.

Without removing $\mu$, every single token's 2-bit or 4-bit code wastes capacity re-encoding the same shared offset. Subtracting one sequence-wide key mean (as in SageAttention) requires future tokens unavailable during online decode and only removes **48%** of Key energy (and **9.5%** of Value energy) on Qwen3-8B, whereas local **16-token block means** remove **71%** of Key energy and **26%** of Value energy.

## Architecture: Three-Region Frames, Lagged Sealing, and Bit Accounting

SealKV partitions each KV head's logical context $[0, N)$ into three disjoint regions for any $N \ge 384$, where $S = 32 \lceil N / 32 \rceil$ and $M = S - 256$:

```
Context Position:  0            128                          M = S-256             N
                   +------------+----------------------------+-------------------+
Memory Region:     | BF16 Sink  |      Sealed Interior       |  BF16 Ring Window |
                   |  [0, 128)  |         [128, M)           |      [M, N)       |
                   +------------+----------------------------+-------------------+
Precision:         |    BF16    | CPTC Codes + 144B BMS/16tk |  BF16 (225..256)  |
Role:              | Protects   | 2.41 to 4.41 bits/value    | Staging area for  |
                   | 38-42% err | Read by fused mma kernel   | complete 16-tk blk|
```

Why keep 128 tokens at the start in BF16? Attention mass concentrates on prefix sinks. On Qwen3-8B running AIME-25 under 2-bit key quantization, the first **4 tokens** are **0.4%** of the cache yet cause **37%** of the attention-output error; **16 tokens** are **1.5%** of the cache and **38%** of the error; **128 tokens** cover **11.9%** of the trace and **42%** of the error.

The 256-row BF16 ring buffer at the tail serves two purposes: it preserves full precision for recency, and it acts as a staging buffer so a 16-token block completes before it is sealed. At decode length $N$, the backend seals lagged absolute position $t = N - 226$ (seal distance $\Delta = 226 = W - \tau + 2$ with stage size $\tau = 32$) into middle-store row $N - 354$. Because $t$ belongs to a block of $B=16$ tokens that already finished entering the ring, its block mean $\mu_j$ never changes again.

### Exact Mean Quantization and Bit Rate

SealKV computes $\mu_j$ with a pairwise FP32 summation tree and compresses the shared mean record to **INT4 offset-binary** ($\beta_\mu = 4$) with one BF16 scale $m_j$:

$$m_j = \operatorname{BF16}\!\left(\frac{\|\mu_j\|_\infty}{7}\right), \qquad u_{j,d} = \operatorname{clip}\!\left(\operatorname{round}\!\left(\frac{\mu_{j,d}}{\max(m_j, 10^{-30})}\right) + 8,\; 0,\; 15\right), \qquad \widehat{\mu}_{j,d} = m_j (u_{j,d} - 8)$$

Subtracting the quantized $\widehat{\mu}_j$ rather than FP32 $\mu_j$ guarantees that quantization remainder from the mean record is absorbed into the residual $e_t = x'_t - \widehat{\mu}_j$. The residual row is scaled by its population standard deviation $\rho_t = \max(\operatorname{std}(e_t), 10^{-12})$ into FP16 vector $2 e_t / \rho_t$ (matching $\sigma_{\mathcal{C}} = 2$), saving BF16 scale $a_t = \operatorname{BF16}(\rho_t / 2)$ alongside the $b$-bit Viterbi bitstream $c_t$.

At $D=128$ and $B=16$, each shared K+V mean record packs $64 + 64$ bytes of INT4 codes plus $4$ bytes of BF16 scales inside a 144-byte aligned slot (12 bytes padding, $\pi = 0.375$ bits/channel). The exact stored rate in the sealed interior is:

$$r_{\text{sealed}} = b + \frac{16}{D} + \frac{1}{B}\left(\beta_\mu + \frac{16}{D} + \pi\right) \text{ bits/value}$$

| SealKV Config | Payload ($b_K, b_V$) | Sealed Bits/Val | Bytes per Token-Head (vs 512 B BF16) | Whole-Cache Bits/Val @ 4K | Whole-Cache Bits/Val @ 64K | Whole-Cache Saving @ 64K |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **K4V4** | 4-bit K, 4-bit V | 4.41 | 141 B (**3.63x** smaller) | 5.49 | 4.47 | 3.58x |
| **K4V2** | 4-bit K, 2-bit V | 3.41 | 109 B (**4.70x** smaller) | 4.59 | 3.48 | 4.60x |
| **K2V2** | 2-bit K, 2-bit V | 2.41 | 77 B (**6.65x** smaller) | 3.68 | **2.49** | **6.44x** |

Notice how asymmetric precision (**K4V2**) matches **K3V3** at **3.41 bits/value**. Appendix E.1 proves why: Keys drive softmax attention weights exponentially, so shifting 1 bit from Values to Keys cuts WikiText-2 KL divergence from **15.0e-3** (K2V4) down to **4.6e-3** (K4V2) at identical memory cost.

## Fused Register-Level Attention Kernel & Roofline Analysis

Compressing HBM traffic by 3.6x to 6.6x creates a new architectural problem: bytes arrive faster than naive dequantization arithmetic can decode them. In SealKV's `FusedAttention` kernel, **reconstruction happens strictly in registers**, and **block means fold into tensor-core matrix products** as closed-form rank-1 terms.

Substituting $\widehat{x}'_{t,d} = a_t \, \mathcal{C}_{10}[w_d(c_t)] + \widehat{\mu}_{j(t),d}$ into attention logits $\ell_t$ and output $o'$ yields:

$$\ell_t = \frac{a_t^K (q' \cdot \bar{k}_t) + q' \cdot \widehat{\mu}_{j(t)}^K}{\sqrt{D}}$$

$$o' = \sum_{t \in \text{dense}} p_t v'_t + \sum_{t \in \text{sealed}} p_t a_t^V \bar{v}_t + \sum_{j} \left(\sum_{t \in \text{sealed}: j(t)=j} p_t\right) \widehat{\mu}_j^V$$

Both mean terms require zero per-token work inside the inner loop:
- **Key mean ($q' \cdot \widehat{\mu}_j^K$)**: Computed once across 8 blocks per tensor-core MMA pass and folded into the per-token multiply-add that applies scale $a_t^K$.
- **Value mean ($\widehat{\mu}_j^V$)**: Accumulated as a single $PV$-shaped MMA per 16-token block, weighted by the sum of softmax probabilities $\sum p_t$ already tracked by the online softmax.

### Low-Level CUDA Execution Mechanics (H100 SXM, Appendix H.1)

On an NVIDIA H100 (132 SMs, CUDA 12.8), SealKV launches **12 warps per SM** (1,584 resident warps) with double-buffered 32-token stages. To eliminate shared-memory bank conflicts and arithmetic dequantization bottlenecks, the kernel uses four structural tricks:

```cuda
// Structural reconstruction of SealKV's Register-Level K4V4/K2V2 Decode Kernel
// (Derived from Section 3.3 and Appendix H.1 of arXiv:2612.02036v1)

// 1. Replicated 2 KiB codebook per lane in SMEM: zero bank conflicts (0.3% in NCU)
//    addr(entry_idx, lane_id) = base + 128 * entry_idx + 4 * lane_id
__device__ __forceinline__ __nv_bfloat16 lut_lookup_lane(
    const __nv_bfloat16* __restrict__ smem_lut, uint32_t w10, uint32_t lane_id
) {
    // 3 hardware instructions: shift, mask (if packed), shared-memory bank-private load
    return smem_lut[(w10 << 5) + lane_id]; // stride 128B across entries, 4B per lane
}

// 2. Hardware bit-trick for INT4 offset-binary block means (u in [0..15])
//    0x4300 is BF16 exponent/mantissa encoding for 128.0f; OR-ing u yields BF16(128 + u).
//    Tensor cores evaluate (128 + u) directly, then subtract 136 * sum(q') or 136 * sum(p).
__device__ __forceinline__ __nv_bfloat16 decode_mean_nibble_bf16(uint32_t u4) {
    uint16_t raw_bf16 = static_cast<uint16_t>(0x4300u | (u4 & 0xFu));
    return *reinterpret_cast<__nv_bfloat16*>(&raw_bf16); // exact BF16(128 + u)
}

// 3. Per-stage decode loop (32 tokens staged via cp.async + XOR swizzle for ldmatrix)
__device__ void sealkv_stage_step(...) {
    // Load 4-bit or 2-bit symbols; exchange cross-lane boundary symbols via __shfl_sync
    // Assemble 10-bit window:
    //   4-bit K/V: w = sym[d] + 16*sym[(d+1)%D] + 256*(sym[(d+2)%D] % 4)
    //   2-bit V/K: w = sum_{i=0..4} (4^i) * sym[(d+i)%D]
    // Pack two looked-up BF16 values directly into one uint32_t mma.sync operand register.
    // Never write dequantized K or V back to shared or global memory.
    // Online softmax runs in log2 domain via ex2.approx.ftz; partial warps merge at epilogue.
}
```

### Why the Kernel Hits an Instruction-Issue Roofline

Nsight Compute (NCU) telemetry on Qwen3-8B (`batch=64`, `32K` context, `K4V4`) reveals why SealKV behaves completely differently from BF16 FlashAttention-3:

- **Memory bandwidth**: K4V4 reads **2.44 GB in 1,065 us**, hitting **2.29 TB/s** (**68% of H100 HBM peak**), compared to BF16 FA3 at **3.07 to 3.09 TB/s**.
- **Issue-slot saturation**: NCU reports **72.5% issue-slot utilization**, **IPC 2.90 out of 4**, and just **0.3% shared-memory bank conflicts**.
- **Instruction breakdown**: Each warp executes **1,314 instructions per 32-token stage**: **768 instructions (58%)** are the 3-instruction codebook lookups, **128** are BF16 register packs, and **58** are `mma.sync` tensor-core instructions.
- **Clock scaling signature**: Lock the H100 SM clock at **1,500 MHz** and FA3 barely moves because it is HBM-bound, whereas K4V4 throughput stays flat at **1.95 to 2.02 TB/s** from 4K to 256K because it is **instruction-issue bound**.

This explains a surprising empirical curve in the paper: **K2V2 reads 45% fewer bytes than K4V4**, yet their standalone decode kernel speedups over FA3 at batch 32 differ by **at most 12%** (e.g., at 64K x 32: **2.66x** for K4V4, **2.79x** for K4V2, **2.83x** for K2V2). Once HBM traffic shrinks past ~3.5x, every value still pays three lookup instructions in software.

## Empirical Benchmarks: Accuracy, Long Context, and vLLM Serving

:::interactive chart
{
  "title": "vLLM Peak Decode Throughput vs BF16 FA3 (Qwen3-8B on H100 80 GB)",
  "description": "End-to-end peak decode throughput normalized to each engine's strongest BF16 FlashAttention-3 baseline (220 tok/s at 64K, 482 tok/s at 32K, 985 tok/s at 16K). Data from Table 14 of arXiv:2612.02036v1.",
  "type": "bar",
  "xKey": "context",
  "series": [
    { "name": "TurboQuant K3V3 (vLLM 0.20.2)", "dataKey": "turboquant" },
    { "name": "SAW-INT4 (SGLang)", "dataKey": "saw" },
    { "name": "OSCAR (SGLang)", "dataKey": "oscar" },
    { "name": "SealKV K4V4 (4.41b)", "dataKey": "k4v4" },
    { "name": "SealKV K4V2 (3.41b)", "dataKey": "k4v2" },
    { "name": "SealKV K2V2 (2.41b)", "dataKey": "k2v2" }
  ],
  "data": [
    { "context": "16K Context", "turboquant": 0.22, "saw": 1.30, "oscar": 1.77, "k4v4": 2.35, "k4v2": 2.53, "k2v2": 2.65 },
    { "context": "32K Context", "turboquant": 0.22, "saw": 1.30, "oscar": 1.87, "k4v4": 2.47, "k4v2": 2.92, "k2v2": 3.10 },
    { "context": "64K Context", "turboquant": 0.24, "saw": 1.38, "oscar": 2.00, "k4v4": 2.81, "k4v2": 3.08, "k2v2": 3.44 }
  ]
}
:::

### 1. Reasoning, 64K RULER, and Multi-Turn Coding Agents

On Qwen3-4B, 8B, and 14B across six reasoning/coding/retrieval tasks (GPQA-D, HumanEval, AIME-25, AIME-26, MATH-500, 32K NIAH), **K4V4** and **K4V2** stay within **-0.60 to +0.68 points** of BF16, while **K2V2** loses only **0.37 points** on Qwen3-14B (77.66 vs 80.01 on 8B; 81.48 vs 81.85 on 14B).

At 64K context on **RULER** (Qwen3-8B, YaRN factor 4), SealKV exposes how brittle naive or unaligned low-bit codecs are under long-horizon retrieval:

| Method | Bits/Val | 64K RULER Mean (%) | Delta vs BF16 | Multi-Key NIAH | SQuAD QA |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BF16** | 16.00 | 86.5 | 0.0 | 77.0 | 76.3 |
| **SealKV K4V4** | 4.41 | **85.9** | **-0.6** | 78.0 | 75.0 |
| **SealKV K4V2** | 3.41 | 85.5 | -1.0 | 78.0 | 72.4 |
| **SealKV K2V2** | 2.41 | 85.6 | -0.9 | 78.0 | 75.1 |
| **SAW-INT4** | 4.25 | 84.3 | -2.2 | - | - |
| **OSCAR (Calibrated)** | 3.00 | 73.1 | -13.3 | - | - |
| **TurboQuant K3V3** | 3.25 | 10.9 | -75.6 | - | - |

In multi-turn agentic loops on **Qwen3-Coder-30B-A3B** (Table 2), **K4V4** resolves **22.6%** on SWE-bench Verified and passes **42.5%** (airline) and **35.5%** (retail) on $\tau^2$-bench against BF16's **23.2%**, **43.0%**, and **35.4%** at **3.6x** less KV cache memory. **K4V2** actually edges out BF16 on SWE-bench Verified (**23.4%**) and $\tau^2$-bench retail (**36.4%**).

Even more telling: BMS is not tied to trellis codes. On **GPT-OSS-120B** (Table 5), unmodified 4-bit baselines collapse on AIME-25 (70.0% to 73.3%) and 32K NIAH (48.2% to 61.1%), whereas SealKV scores **94.2%** and **83.0%** (BF16: 95.0% and 83.9%). Adding BMS (+0.25 bits/value) directly to SAW-INT4, TurboQuant-4bit, and NVFP4 rescues all three, lifting AIME-25 by **+16.7 to +18.3 points** and 32K retrieval by **+20.2 to +32.2 points**.

### 2. Kernel Sweep, Batch Size Scaling, and Prefill Overhead

SealKV is not faster at every single batch shape. At **batch size 1** and 32K context on H100, K4V4 attention runs at **0.68x** BF16 FA3 (still under 90 microseconds), because fixed warp dispatch and codebook staging outweigh HBM savings when a single sequence fits comfortably in L2/cache or small HBM slices. By **batch 4** at 32K, K4V4 reaches **1.82x** FA3; by **batch 64**, it hits **2.67x**.

In end-to-end `vLLM 0.16` serving (Qwen3-8B, H100 80 GB, 512 generated tokens):
- **Equal batch near BF16 OOM**: At batch 24 (16K) and batch 12 (32K), SealKV runs **1.60x to 1.70x** faster than BF16.
- **Peak throughput via expanded batch concurrency**: Because compressed KV frees HBM for much larger batches, peak decode hits **2.81x (K4V4)**, **3.08x (K4V2)**, and **3.44x (K2V2)** over BF16's 220 tokens/s at 64K context.

When prefill is included on an **NVIDIA H200** (Tables 17 and 18), sealing adds **15 us per prompt token**, stretching raw TTFT by **1.24x to 1.27x** (e.g., 4.53 s vs 3.56 s for one 64K prompt). That fixed prefill tax shifts the break-even point by output length:
- **64K prompt, 1K output tokens**: End-to-end throughput is **1.08x to 1.11x** BF16.
- **64K prompt, 4K output tokens**: **1.58x to 1.63x** BF16.
- **64K prompt, 16K output tokens**: **2.22x (K4V4)**, **2.38x (K4V2)**, and **2.53x (K2V2)** BF16.

## Architectural Dilemmas and Production Rules of Thumb

Deploying SealKV-style trellis KV compression forces three concrete infrastructure trade-offs:

1. **Default to K4V2 (3.41 bits/value) before K2V2 (2.41 bits/value) on H100/H200 clusters.** On current NVIDIA Hopper GPUs, software shared-memory lookups cap kernel decode speedups to a 12% gap between K4V2 and K2V2, while K4V2 matches or beats K4V4 accuracy across reasoning and coding traces. Reserve K2V2 for extreme concurrency walls where KV pool capacity, rather than decode latency, is the binding SLA limit.
2. **Gate compression on output-to-input ratio.** Paying a 1.26x prefill sealing penalty makes zero sense for 64K RAG prompts that emit 150-token summaries. Enable sealed KV compression for multi-turn agent loops, test-time reasoning traces, and long-generation workloads where output tokens exceed 2K per prompt or prefix cache reuse amortizes the initial sealing pass across turns.
3. **Track the silicon horizon: LUT-bound on Hopper, datapath-native on Trainium 4.** As Section 6 notes, SealKV's software speedup stalls near 2.8x to 2.9x at kernel level because 58% of warp instructions execute shared-memory codebook lookups. Hardware with native CPTC decompression in the memory datapath (such as AWS Trainium 4, which decodes CPTC at FP4 throughput) eliminates those 768 lookup instructions per stage, shifting decode back to pure bit-width scaling.

For serving engineers evaluating low-bit KV formats today, the hard rule holds: never ship a compressed KV layout without measuring its NCU issue-slot utilization and end-to-end TTFT-inclusive throughput under production sequence lengths.
:::

---

### Sources
- Primary Research Paper (SealKV): [arXiv:2612.02036](https://arxiv.org/abs/2612.02036)
- Full Technical HTML Preprint: [arXiv HTML 2612.02036v1](https://arxiv.org/html/2612.02036v1)
- Underlying Trellis Codec (CPTC): [arXiv:2611.22019](https://arxiv.org/abs/2611.22019)
- TurboQuant vLLM Serving Analysis: [vLLM Blog (2026-05-11)](https://vllm.ai/blog/2026-05-11-turboquant)
- SAW-INT4 KV Quantization: [arXiv:2604.19157](https://arxiv.org/abs/2604.19157)
- OSCAR Offline Rotation: [arXiv:2605.17757](https://arxiv.org/abs/2605.17757)
