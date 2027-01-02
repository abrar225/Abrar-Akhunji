---
title: "MXFP4-BP211: Progressive Bit-Plane Decomposition for Per-Request 2/3/4-Bit Blackwell MoEs"
seoTitle: "MXFP4-BP211: Bit-Plane MoE Scaling on Blackwell"
seoDescription: "MXFP4-BP211 slices 4-bit E2M1 weights into [hi2|mid1|fine1] planes for 0 B extra RAM, hitting 1.98x wire cap and +81% Kimi-K3.1-Pro 64K prefill."
date: "2027-01-02"
description: "Serving 2.78T Kimi-K3.1-Pro (1.35 TiB native MXFP4 experts) on dual DGX Station GB300 forces over half of routed experts into host RAM over NVLink-C2C. MXFP4-BP211 transposes E2M1 nibbles into three 64 KiB-page-disjoint bit planes ([hi2|mid1|fine1]) unpacked in 5 branchless SWAR ops into Blackwell FP4 Tensor Cores, reaching 1.94x on NVLink-C2C, 1.979x on PCIe Gen5, and +81.0% cold 64K prefill with 0 B extra RAM."
tags: ["Blackwell", "MXFP4", "MoE", "Quantization", "CUDA", "NVLink-C2C", "Inference"]
author: "Abrar Akhunji"
heroImage: "/images/blog/mxfp4-bp211-progressive-bit-plane-blackwell-moe/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["exllamav3-exl3-qtip-bitshift-trellis-quantization", "kv4-hopper-4bit-kv-cache-decoding-cuda-kernels"]
faq:
  - question: "What is MXFP4-BP211 and what bottleneck does it solve on unified-memory Blackwell clusters?"
    answer: "MXFP4-BP211 (arXiv:2612.50342) transposes native 4-bit OCP E2M1 MoE weights into three contiguous, 64 KiB OS-page- and 128 B cache-line-disjoint bit planes ([hi2 | mid1 | fine1]). A request asking for fast (2.04 bpw), balanced (3.04 bpw), or high (4.04 bpw) reads only the planes it needs over NVLink-C2C or PCIe Gen5, delivering up to 1.98x wire speedup with 0 B extra host RAM, 0 B extra disk, 0 extra CUDA graphs, and 0-ULP lossless 4-bit recovery."
  - question: "Why not compress 1.35 TiB of MXFP4 experts losslessly down to 2 or 3 bits per weight?"
    answer: "Auditing n=96 real Kimi-K3.1-Pro routed experts (3.17B weights across layers 1, 3, 47, and 87) establishes a block-32 lossless conditional entropy floor of 3.6400 bpw, with uncorrelated signs (1.000000 bit entropy, 49.9991% adjacent match). Even after reclaiming 0.12084 bpw (19.15 GiB/rank) from redundant signed zeros, lossless 2 to 3 bpw compression is information-theoretically impossible, and storing separate 2/3/4-bit copies overflows coherent host RAM."
  - question: "How does a single CUDA graph handle mixed batches of fast, balanced, and high requests safely?"
    answer: "Every request writes a scalar quality_mode in [0.0, 1.0] into a runtime parameter buffer inside the existing graph. Before unpacking cold experts, a warp-level reduction computes q_eff = max(quality_mode) across live rows. A co-batched fast request therefore never downgrades a concurrent balanced or high request, and the 8-SM persistent mover always reads all three planes to promote 0-ULP 4-bit experts into GPU HBM cache slots."
  - question: "Where does MXFP4-BP211 lose or fail to scale?"
    answer: "On single-stream (C=1) cold-prose decode of 2.78T Kimi-K3.1-Pro, un-fused cold-stream launch overhead plus speculative acceptance sensitivity makes fast slightly slower than high (59.81 vs 66.89 tok/s), even though C=1 cold TTFT drops 2.07x and C=8 E2E climbs +10.2%. In pure GDDR7 VRAM (1.65 TB/s), 3-stream bp211_high adds 1.09x to 1.54x overhead over flat MXFP4, and bp211_fast trades -0.0078 cosine similarity against static re-optimized 2-bit weights."
---

:::eli5
*Written by Abrar Akhunji*

Imagine you run a giant library storing 82,432 art books (routed MoE experts) totaling 1.35 terabytes. Even with two massive reading desks (dual DGX Station GB300 GPUs plus RTX PRO 6000 sidecars), less than half the books fit on the desks. The rest sit in the basement (Grace host RAM), hauled up a slow dumbwaiter (NVLink-C2C) whenever a reader asks for one.

Each book uses high-resolution 4-bit ink. Some readers just want a quick rough sketch (fast mode: 2 bits). Others want a clean draft (balanced: 3 bits). Others need the exact museum print (high: 4 bits).

If you only have one dumbwaiter, storing three separate editions of every book in the basement overflows the building. You cannot compress the 4-bit books losslessly down to 2 bits either; the math hits a hard floor at **3.64 bits per weight**.

**MXFP4-BP211** solves this by cutting every 4-bit pixel across the whole book into three neat, separate binder folders aligned with the dumbwaiter's exact crate size (64 KiB OS pages and 128 B cache lines):
- **Folder 0 (`hi2`):** the top 2 bits (sign + main exponent). Half the weight, half the trip time.
- **Folder 1 (`mid1`):** the next 1 bit (sub-exponent). Brings the image to 3 bits.
- **Folder 2 (`fine1`):** the final 1 bit (mantissa detail). Brings back the exact original 4-bit print with zero rounding loss.

```text
ONE 16.67 MB KIMI-K3.1-PRO EXPERT SPLIT INTO 64 KiB-ALIGNED PLANES
===========================================================================

Flat MXFP4 (classic layout):
  [ n0 | n1 | n2 | n3 | ... ]  --> must haul all 252 pages (4.04 bpw)
                                   even when a request only wants 2 bits!

MXFP4-BP211 (transposed bit planes, 0 B extra RAM, 0 B extra disk):
  Plane 0 (hi2,   126 pages, 50%): [s, e1]   --> fast:     8.41 MB (1.98x cap)
  Plane 1 (mid1,   63 pages, 25%): [e0]      --> balanced: 12.54 MB (1.33x cap)
  Plane 2 (fine1,  63 pages, 25%): [m0]      --> high:     16.67 MB (0-ULP 4b)
  CSF Scales (separate tensor):     155.8 KB (0.0377 bpw)

  If a fast and high request share the same batch:
  warp max(quality_mode) upgrades THAT step safely to high.
  Zero extra CUDA graphs. Zero lossy pollution in HBM cache.
```

Think of progressive JPEGs, except engineered down to the individual CPU page table and Blackwell Tensor Core register. When you only need the silhouette, you leave folders 1 and 2 sitting in the basement.
:::

:::interactive concept
{
  "title": "MXFP4-BP211 Progressive Bit-Plane Pipeline on Blackwell",
  "steps": [
    {
      "label": "Stage 01: Disjoint Layout",
      "title": "64 KiB Page & 128 B Cache-Line Plane Split",
      "content": "Each Kimi-K3.1-Pro routed expert (33,030,144 weights across w13 [6144,3584] and w2 [3584,3072]) splits into 126 exact 64 KiB pages for hi2, 63 for mid1, and 63 for fine1, plus a separate 155,776 B csf_tma_v2 scale tensor. Streaming loads in fast mode touch zero pages of mid1 or fine1.",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: Batch Safety",
      "title": "Single-Graph Warp-Max Quality Resolution",
      "content": "All three tiers execute inside one captured CUDA graph per serving shape (0 extra graphs, 0 allocations). Before cold unpack, a warp reduction computes q_eff = max(quality_mode) across live rows so a co-batched fast request never downgrades a balanced or high request.",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: SWAR Unpack",
      "title": "5 Branchless Ops Straight to FP4 Tensor Cores",
      "content": "Eight E2M1 nibbles reconstruct inside one uint32_t register via scatter_hi2, scatter_bit, shift, and bitwise OR (2 ops fast, 5 ops balanced, 6 ops high). Zero lookup tables, zero shared memory, and zero register spills across all 16 compiled sm_103a/sm_120a kernels.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 04: 0-ULP Promotion",
      "title": "Lossless HBM Hot-Tier Caching & Epilogue Scale",
      "content": "Frobenius variance-matching scales (0.52 MiB total HBM across 92 MoE layers: ~0.728 fast, ~0.803 balanced, 1.0 high) recenter active buckets in the epilogue. Meanwhile, an 8-SM persistent mover reads all three planes to promote 0-ULP 4-bit experts into HBM cache slots.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Kimi-K3.1-Pro Cold 64K Prefill Throughput on Dual GB300 (tok/s)",
  "description": "Live isolated cold prefill throughput (cached=0, defer_mode=0.0, 1M KV, n=3 mean, solo_all=true) on 2.78T Kimi-K3.1-Pro across Table 5 of arXiv:2612.50342.",
  "type": "bar",
  "xKey": "length",
  "series": [
    { "name": "BP211 high (4.04 bpw)", "dataKey": "high" },
    { "name": "BP211 balanced (3.04 bpw)", "dataKey": "balanced" },
    { "name": "BP211 fast (2.04 bpw)", "dataKey": "fast" }
  ],
  "data": [
    { "length": "Cold 4K (~5.3K)", "high": 2837, "balanced": 3076, "fast": 2634 },
    { "length": "Cold 32K (~35K)", "high": 4141, "balanced": 4336, "fast": 4842 },
    { "length": "Cold 64K (~70K)", "high": 2747, "balanced": 4530, "fast": 4973 },
    { "length": "Cold 128K (~139K)", "high": 2864, "balanced": 3974, "fast": 3647 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

### 1. The 2.78T Unified-Memory Entropy Wall

`moonshotai/Kimi-K3.1-Pro` puts `2.780T` total parameters (`104B` active, `1,454.00 GiB` upstream safetensors) into 93 layers: 92 Latent SiTU MoE layers, `896` routed experts per layer, top-16 routing, latent dimension `3,584`, intermediate dimension `3,072`. Its `82,432` routed experts are quantization-aware trained in OCP MXFP4 (4-bit E2M1 nibbles + block-32 UE8M0 scales): `1,347.12 GiB` raw (`4.2500 bpw`), or `1,279.8 GiB` (`639.92 GiB/rank` at `EP=2`) after lossless 1-bit Compressed Scale Factor encoding (`csf_tma_v2`, `4.0377 bpw`).

Even a dual DGX Station GB300 cluster paired with two RTX PRO 6000 Blackwell sidecars (`~690 GiB` aggregate GPU VRAM + `~989 GiB` coherent Grace LPDDR5X) runs out of fast memory. After filling `12,050` HBM3e slots and `7,628` RTX slots per rank, **`21,538` routed experts per rank** live in Grace LPDDR5X and stream over NVLink-C2C (`~250` to `450 GB/s` vs `6.8` to `8.0 TB/s` HBM3e).

Before designing a lossy scheme, Eduardo Fonseca (`arXiv:2612.50342`, submitted December 31, 2026, `ebfio/mxfp4-bp211`) audited `n = 96` real experts (`3.17B` weights across layers 1, 3, 47, 87):
- Raw 16-symbol entropy: $H_0 = 3.759\text{ to }3.769\text{ bpw}$.
- Signs are uncorrelated noise: $H(\text{sign}) = 1.000000\text{ bit}$, adjacent match rate `49.9991%`.
- Redundant signed zeros (`+0.0` and `-0.0` each appear `6.042%` of the time) reclaim `0.12084 bpw` (`19.15 GiB/rank`).
- **Hard block-32 lossless conditional entropy floor: `3.6400 bpw`.**

Lossless 2-bit or 3-bit compression is impossible. Dual-copy 2-bit + 4-bit storage blows past host RAM.

---

### 2. Native E2M1 Bit-Plane Stratification & 64 KiB Alignment

OCP E2M1 encodes a 4-bit nibble $n = [s, e_1, e_0, m_0]$ with one shared 8-bit UE8M0 scale per 32 elements:

$$v(s, e_1, e_0, m_0) = (-1)^s \cdot \begin{cases} 0.5\,m_0 & (e_1, e_0) = (0, 0), \\ 2^{2e_1 + e_0 - 1}(1 + 0.5\,m_0) & \text{else,} \end{cases}$$

spanning unsigned magnitudes $\{0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0\}$. Across `n = 64` real Kimi-K3.1-Pro experts (L1/L3, matching L47/L87 within `0.1 pp`), `68.12%` of weights carry $e_1 = 0$ (`0.0`: `12.084%`, `0.5`: `22.062%`, `1.0`: `18.966%`, `1.5`: `15.007%`) and `31.88%` carry $e_1 = 1$ (`2.0`: `14.916%`, `3.0`: `10.346%`, `4.0`: `5.373%`, `6.0`: `1.246%`).

One Kimi-K3.1-Pro expert holds fused gate/up `w13_packed` (`[6144, 3584]`, `11,010,048 B` = `168` exact 64 KiB pages) and down projection `w2_packed` (`[3584, 3072]`, `5,505,024 B` = `84` exact 64 KiB pages), totaling `33,030,144` weights (`16,515,072 B` = `252` exact 64 KiB pages) plus `155,776 B` of `csf_tma_v2` scale metadata (`129,024 B` 1-bit flags + `26,752 B` base anchors, exceptions, and 256 B TMA alignment padding).

MXFP4-BP211 stores `w13_packed`, `w2_packed`, and `csf_rows` as **separate contiguous tensors** transposed into three page-disjoint bit planes:
- **Plane 0 (`hi2`, `[s, e_1]`, 50%):** `8,257,536 B/exp` = `126` x 64 KiB OS pages (`64,512` x 128 B cache lines).
- **Plane 1 (`mid1`, `[e_0]`, 25%):** `4,128,768 B/exp` = `63` x 64 KiB OS pages (`32,256` x 128 B cache lines).
- **Plane 2 (`fine1`, `[m_0]`, 25%):** `4,128,768 B/exp` = `63` x 64 KiB OS pages (`32,256` x 128 B cache lines).
- **CSF scale tensor:** `155,776 B/exp` (`0.0377 bpw`).

Because Grace Linux maps **64 KiB OS pages** and Blackwell L2/C2C/GDDR7 transfers **128 B cache lines**, non-allocating streaming loads (`ld.global.cs.v4.u32` and `ld.global.cs.v2.u32`) in `fast` mode touch zero pages and zero cache lines of `mid1` or `fine1`. Storage overhead: **`0 B` extra host RAM, `0 B` extra disk, and `0.52 MiB` HBM** across all 92 MoE layers for per-matrix Frobenius variance-matching scales `alpha_modes`. Offline conversion uses a 32-thread GIL-released CPU packer (`21.03x` faster than single-threaded packing, 0-ULP round-trip parity).

---

### 3. Five-Op Branchless SWAR Unpack Into Blackwell FP4 Tensor Cores

Unlike Any-Precision LLM or BitStack (which rely on INT2/3/4 LUTs or FP16 dequantization), MXFP4-BP211 reconstructs eight native 4-bit E2M1 nibbles inside one `uint32_t` register with zero LUTs, zero shared memory, and zero register spills across all 16 compiled `sm_103a` (7/7) and `sm_120a` (9/9) kernels under `nvcc 13.3`:

```cpp
// Branchless SWAR unpack directly into Blackwell FP4 Tensor Core operands.
// scatter_hi2 deposits 16 [s, e1] bits into bits [3:2] of 8 E2M1 nibbles.
// scatter_bit deposits 8 packed bits into bit [0] of 8 E2M1 nibbles.

// fast (2.0377 bpw, q < 0.25): 2 logical ops -> {+-1.0, +-4.0} * alpha_vm (~0.728)
// Wire cap: 16,670,848 / 8,413,312 = 1.981x (-49.5% bytes)
uint32_t w_fast = scatter_hi2(hi2) | 0x22222222u;

// balanced (3.0377 bpw, 0.25 <= q < 0.75): 5 logical ops -> {+-0.5, +-1.5, +-3.0, +-6.0} * alpha (~0.803)
// Wire cap: 16,670,848 / 12,542,080 = 1.329x (-24.8% bytes)
uint32_t w_bal  = scatter_hi2(hi2) | (scatter_bit(mid1) << 1) | 0x11111111u;

// high (4.0377 bpw, q >= 0.75): 6 logical ops -> 0-ULP bit-exact native MXFP4 (alpha = 1.0)
uint32_t w_high = scatter_hi2(hi2) | (scatter_bit(mid1) << 1) | scatter_bit(fine1);
```

Look at `0x11111111u` in `balanced`: setting $m_0 = 1$ puts every normal octave at the upper endpoint ($\{\pm 1.5, \pm 3.0, \pm 6.0\}$). Because the midpoint-to-endpoint ratio is constant across every normal octave ($1.25/1.5 = 2.5/3.0 = 5.0/6.0 = 0.833$), one per-matrix Frobenius scale $\alpha_{\text{vm}} = \|W_{\text{MXFP4}}\|_F / \|W_{\text{mode}}\|_F \approx 0.803$ centers all active magnitude buckets simultaneously without a single lookup table.

**Single-CUDA-graph mixed-batch safety.** Maintaining separate CUDA graphs per precision tier would triple graph capture latency and workspace pools across >100 serving shapes. Instead, every request writes `quality_mode` $\in [0.0, 1.0]$ into a runtime parameter buffer, and a warp-level reduction computes:

$$q_{\text{eff}} = \max_{r \in \text{live\_rows}} \texttt{quality\_mode}[r]$$

before cold-expert unpack. A co-batched `fast` request never downgrades a concurrent `high` or `balanced` request. And when the 8-SM Green-Context persistent mover promotes hot experts from Grace RAM into Tier-0 HBM cache slots (`kLayerFlagBp211Host`), it **unconditionally reads all three planes** to write 0-ULP native 4-bit weights into HBM, preventing lossy pollution of the hot tier.

---

### 4. Real-Weight Accuracy (Table 1) and Live-Silicon Microbenchmarks

On `n = 16` real Kimi-K3.1-Pro experts (`48` matrices across L1, L24, L47, L87):

| Representation / Mode | Bytes / Exp | bpw | Wire Cap | Cosine Sim. | Rel. L2 Error | 0-ULP 4b? | FP4 TC? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **BP211 high** ($q \ge 0.75$) | 16,670,848 | 4.0377 | 1.00x | 1.000000 | 0.000000 | Yes | Yes |
| **BP211 balanced** ($[0.25, 0.75)$) | 12,542,080 | 3.0377 | 1.33x | 0.976738 | **0.215648** | Yes | Yes |
| Standalone `p3-trick-vm` (ref) | 12,540,576 | 3.0374 | 1.33x | 0.972947 | 0.232577 | No | Yes |
| **BP211 fast** ($q < 0.25$) | 8,413,312 | 2.0377 | 1.98x | 0.927544 | 0.380555 | Yes | Yes |
| Standalone `p2_05_20_reopt` (ref) | ~8.41 MB | ~2.04 | ~1.98x | 0.935309 | n/r | No | n/r |

`balanced` actually **beats** standalone 3-bit `p3-trick-vm` by **`-7.3%` relative L2 error** (`0.215648` vs `0.232577`) at identical `3.04 bpw` while keeping lossless 4-bit upgradeability. `fast` pays an honest `-0.0078` cosine penalty versus unconstrained static 2-bit (`0.935309`), which permanently destroys 3-bit and 4-bit recovery. Per-row FP16 centroids recover only `+0.0013` cosine while breaking native FP4 Tensor Core execution (`6x` lower peak MMA).

**Live-silicon interconnect roofline (Tables 2 & 3, `n = 20`):**

| Silicon & Interconnect | Workload | Mode (bpw) | Latency (median) | Eff. BW | Speedup | Cap Eff. |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **GB300 SM103** (NVLink-C2C) | Prefill 64-exp | `high` (4.04) | 4.122 ms | 258.85 GB/s | 1.00x | 100.0% |
| **GB300 SM103** (NVLink-C2C) | Prefill 64-exp | `balanced` (3.04) | 3.541 ms | n/r | 1.16x | 87.2% |
| **GB300 SM103** (NVLink-C2C) | Prefill 64-exp | **`fast` (2.04)** | **2.122 ms** | 253.78 GB/s | **1.94x** | **98.0%** |
| **GB300 SM103** (NVLink-C2C) | Decode 4-exp | `high` (4.04) | 250.7 us | 266.04 GB/s | 1.00x | 100.0% |
| **GB300 SM103** (NVLink-C2C) | Decode 4-exp | **`fast` (2.04)** | **136.7 us** | 246.18 GB/s | **1.83x** | **92.4%** |
| **RTX PRO 6000 SM120** (PCIe Gen5) | Prefill 64-exp | `high` (4.04) | 20.163 ms | 52.92 GB/s | 1.000x | 100.0% |
| **RTX PRO 6000 SM120** (PCIe Gen5) | Prefill 64-exp | `balanced` (3.04) | 15.173 ms | 52.90 GB/s | **1.329x** | **100.0%** |
| **RTX PRO 6000 SM120** (PCIe Gen5) | Prefill 64-exp | **`fast` (2.04)** | **10.190 ms** | 52.84 GB/s | **1.979x** | **99.9%** |
| **RTX PRO 6000 SM120** (PCIe Gen5) | Cold dec 4-exp | **`fast` (2.04)** | **0.639 ms** | 52.65 GB/s | **1.975x** | **99.7%** |

**Pure in-VRAM GDDR7 roofline (`1,647 GB/s`, SM120, `>10x` L2 cold working sets, Table 4):**
1. Scalar SIMT FMA (`cvt.rn.f16x2.e2m1x2` + FP32 FMA) hits an ALU ceiling at **`~490 GB/s`** (`1.00x` to `1.02x` at `M=4/8`).
2. Native SM120 `mxf4` Tensor Core (`mma.sync.aligned.kind::mxf4nvf4.block_scale.scale_vec::2X.m16n8k64`, 4-warp split-K, `0 B` SMEM in K-loop) saturates **`1,647 GB/s`** and lets `bp211_fast` beat even **flat MXFP4** straight out of GDDR7:
   - Dense 70B FFN (`1.86 GiB`, `M=1`): `0.0542 ms` vs `0.0758 ms` flat (**`1.40x`** vs flat, `2.15x` vs `bp211_high`).
   - Dense 32B FFN (`1.68 GiB`, `M=1`): `0.0295 ms` vs `0.0457 ms` flat (**`1.55x`** vs flat, `1.94x` vs `bp211_high`).
   - 1T MoE 4 Active (`1.39 GiB`, `M=1`): `0.0179 ms` vs `0.0288 ms` flat (**`1.61x`** vs flat, `1.75x` vs `bp211_high`).

Notice the bonus capability this unlocks: **zero-extra-VRAM self-speculative drafting**. Draft tokens at `1.40x` to `1.61x` from Plane 0 (`hi2`), then batch-verify (`M=8/16`) at 0-ULP lossless 4-bit from Planes 0+1+2 inside the exact same VRAM allocation.

---

### 5. Live 2.78T Kimi-K3.1-Pro Serving Results & Honest Caveats

Deployed end to end on dual DGX Station GB300 + RTX PRO 6000 over dual-rail 400GbE ConnectX-8 Data Direct (`TP=2` Attention/Dense + `EP=2` MoE, `1,048,576`-token KV cache, `defer_mode=0.0`, `cached=0`): **`973/973` requests, `0` errors, `4,778,564` identical cross-node RoCE RDMA checksums**, `5/5` 3D Blake2b prefix-cache isolation tests, warm 1-token TTFT `181.1 ms`.

- **Cold 64K prefill (`solo_all=true`, `n=3`):** `high` `2,747 +- 717 tok/s` -> `balanced` **`4,530 +- 133 tok/s` (`+64.9%`)** -> `fast` **`4,973 +- 38 tok/s` (`+81.0%`, peak `5,017` vs `v3.0a` flat peak `4,917 tok/s`)**.
- **Cold decode TTFT:** `C=1` drops **`2.07x`** (`1,172.0 -> 759.0 -> 565.1 ms`). `C=8` drops **`1.65x`** (`3,785.3 -> 3,214.1 -> 2,296.7 ms`).
- **10-problem coding/reasoning eval:** All three modes pass `10/10` with zero loops; `fast` lifts E2E throughput `+16.1%` (`88.65 -> 102.93 tok/s`, decode peak `175.24 tok/s`).
- **Cold-prose `C=8` E2E:** Climbs monotonically `161.65 -> 172.35 -> 178.10 tok/s` (`+10.2%`, peak `247.2 tok/s`; warm-SMR `C=8` `q=0.0` reaches `262.1 +- 8.6 tok/s`).
- **Monotonic decode KLD frontier (Table 7, Method B `T=1`, `n=120`):** `high` **`0.00805`** (`95.83%` top-1) -> `balanced` **`0.01058`** (`96.67%` top-1) -> `fast` **`0.02429`** (`94.17%` top-1). Method A (`n=378`): `0.02093 -> 0.02250 -> 0.02926`. (Extending BP211 from Grace cold experts to the Tier-1 RTX sidecar in `v3.2` drops `high` Method B KLD further to `0.00510`, `98.33%` top-1.)

**Where it does NOT win yet (read this carefully):**
1. **`C=1` cold-prose decode is a wash.** Throughput goes `66.89` (`high`) -> `60.96` (`balanced`) -> `59.81 tok/s` (`fast`). With only 1 to 2 cold misses per layer at `C=1`, un-fused cold-stream launch/sync overhead (`~8` to `11 ms/step`) plus speculative acceptance sensitivity erase the `1.83x` microkernel win. Fusing cold unpack straight into the active MoE kernel removes that floor.
2. **Pure GDDR7 `high` overhead.** If 100% of your weights fit in VRAM and every request demands `high` (no `fast`/`balanced`/self-speculative mode), 3-stream loads + SWAR cost `1.09x` to `1.54x` versus single-stream flat MXFP4. Stick with flat MXFP4 there.
3. **Conservative mixed-batch upcasting.** One `high` request inside a batch forces `q_eff = 1.0` for that shared step; precision-bucketed batching is left as future work.
4. **NVFP4 untested empirically.** Structurally, leaving scales untouched means `[hi2|mid1|fine1]` carries directly over to NVFP4 (`E4M3`, group-16), though empirical NVFP4 benchmarks are not included yet.

---

### 6. Production Rules of Thumb for Blackwell MoE Serving

1. **Always check entropy before promising lossless compression.** Real QAT MXFP4 weights sit at a `3.6400 bpw` block-32 floor. Progressive bit-plane slicing gives you 2/3/4-bit bandwidth scaling with zero duplicate storage instead of chasing impossible entropy codecs.
2. **Align bit planes to OS page and cache-line boundaries, not arbitrary bit offsets.** Splitting on exact 64 KiB multiples (`126 / 63 / 63` pages) is what converts logical bit dropping into `98.0%` NVLink-C2C and `99.9%` PCIe Gen5 wire efficiency.
3. **Keep SIMT out of the FP4 inner loop.** Scalar FP16 dequant stalls at `490 GB/s` on GDDR7; native Blackwell `mxf4` Tensor Core instructions (`m16n8k64`) hit `1,647 GB/s` with 0 SMEM and 0 spills.
4. **Never pollute Tier-0 HBM caches with lossy planes.** Unconditionally promote all three planes into HBM (`0-ULP` 4-bit) so hot experts stay exact for every subsequent request.

The real open question for trillion-parameter serving runtimes is whether static export bitwidths belong in production at all. When one transposed 4-bit layout delivers 2-bit prefill speed (`+81%`), a sharp 3-bit Pareto knee (`+64.9%` for `+0.0025` KLD), and 0-ULP 4-bit fidelity inside one CUDA graph, baking separate model checkpoints per latency SLA looks increasingly hard to justify.
:::

---

### Sources
- Primary Research Paper: [arXiv:2612.50342](https://arxiv.org/abs/2612.50342)
- Full Paper HTML (Tables 1 to 7, Listing 1): [arxiv.org/html/2612.50342v1](https://arxiv.org/html/2612.50342v1)
- Official Code Repository: [github.com/ebfio/mxfp4-bp211](https://github.com/ebfio/mxfp4-bp211)
- Orthogonal Runtime Reference (HyperFlare): [github.com/NVIDIA/hyperflare-inference](https://github.com/NVIDIA/hyperflare-inference)
- Orthogonal Runtime Reference (derpk31duo): [github.com/chronarion/derpk31duo](https://github.com/chronarion/derpk31duo)
