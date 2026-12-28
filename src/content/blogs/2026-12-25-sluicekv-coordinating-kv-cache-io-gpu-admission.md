---
title: "SluiceKV: Coordinating Tiered KV Cache I/O, Tensor-Parallel Cancellation, and GPU Admission in SGLang"
date: "2026-12-25"
description: "Systems analysis of SluiceKV (arXiv:2612.39579), a non-intrusive control plane for SGLang v0.5.23 that tracks KV page lifecycles across SSD, DRAM, and HBM, stops slow reads across tensor-parallel ranks via StreamRelease, slices background writes with zero pause, and gates cross-class GPU promotion on observed evictions."
seoTitle: "SluiceKV: Tiered KV Cache I/O and GPU Admission in SGLang"
seoDescription: "How SluiceKV tracks KV pages across SSD, DRAM and HBM in SGLang, stops slow reads across tensor-parallel ranks, and gates GPU promotion on observed evictions."
tags: ["SluiceKV", "KV Cache", "SGLang", "Inference", "Systems Engineering", "LLM Serving", "Storage I/O"]
author: "Abrar Akhunji"
heroImage: "/images/blog/sluicekv-coordinating-kv-cache-io-gpu-admission/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["cokv-multi-agent-serving-kv-page-ownership", "xpool-zero-redundancy-multi-tier-kv-pool-sparse-attention", "saria-persistence-aware-kv-cache-dram-ssd-llm-agents"]
faq:
  - question: "What is SluiceKV and what serving bottleneck does it solve?"
    answer: "SluiceKV (arXiv:2612.39579, December 23, 2026) is an asynchronous storage-to-GPU control plane for SGLang v0.5.23. It resolves a blind spot in tiered KV cache serving where scalar hit rates and aggregate read amplification treat discarded slow SSD reads (DropXfr) and DRAM evictions before first use (EvictUn) identically, even though they require opposite scheduling fixes."
  - question: "How does SluiceKV differ from SGLang's native write-through policy and Cake-Split?"
    answer: "SGLang's native write-through (WT) uses a blocking prefetch timeout that can still pull discarded bytes off disk (0.92 GB/block on Llama 3.1 8B) and flushes coarse background writes that stall foreground reads. Cake-Split chooses a fixed load-vs-recompute split at launch time, whereas SluiceKV monitors live page-level progress inside batch_get, cancels slow tail reads cooperatively across tensor-parallel ranks via StreamRelease, and slices writes into 4- or 16-page chunks with zero active yield pause."
  - question: "What are the measured gains and trade-offs across Llama 3.1 8B, Qwen3-14B, and Qwen3-32B?"
    answer: "On Llama 3.1 8B (4x A100 80 GB PCIe server, 1 GPU, Intel enterprise SATA SSD, 2.0 req/s), SluiceKV raises mean TTFT target attainment from 91.46% (WT) to 94.38% (+2.92 pp), lowers class U P95 TTFT from 2,067 ms to 1,697 ms, and cuts device reads by 37.4% (4.11 to 2.58 GB/block), while raising backend writes (13.73 to 15.41 GB) and P95 ITL_max (1,049.0 to 1,315.5 ms under SLRU). On Qwen3-14B SATA SSD (1.3 req/s), attainment rises from 84.77% to 89.65% (+4.88 pp) and P95 ITL_max drops from 1,653.7 to 1,600.1 ms. On Qwen3-32B (TP=2, 0.50 GB/s/rank emulated storage), attainment rises from 58.20% (WT) to 66.02% (and 68.36% with TENURE+SluiceKV)."
  - question: "Does partial KV prefix prefetching preserve exact greedy token output?"
    answer: "Not always. On Qwen3-32B (TP=2, 16,512-token prompt), a forced 140-page prefix differed from a cold run at the 3rd generated token (max abs log-prob gap 0.0185, logit gaps 0.000 to 0.125), likely from bfloat16 reduction-order shifts near the 8,192-token prefill boundary. Native SGLang seeded with the exact same 140 pages reproduced the identical shift (0.000000 max abs log-prob difference vs SluiceKV)."
---

:::eli5
*Written by Abrar Akhunji*

Picture a restaurant kitchen with a giant walk-in freezer down the hall (an SSD), a prep counter right next to the stove (host DRAM), and the hot burners (GPU HBM).

Most LLM servers track one sloppy number: *did we find the dish in the freezer?* That number hides two totally different disasters.

1. **The cook timed out, yet the runner kept walking.** The scheduler got tired of waiting for the SSD, gave up, and told the GPU to cook the prefix from scratch. Meanwhile, the blocking disk read kept pulling gigabytes off the SSD just to throw them in the trash. SluiceKV calls this **DropXfr** (transfer discard).
2. **The dish reached the prep counter, then got thrown out before plating.** The SSD delivered the KV pages in time. Host DRAM filled up with newer writes before the GPU got around to that request, so LRU threw the warm pages away unread. SluiceKV calls this **EvictUn** (eviction before use).

A naive fix fails half the time. On one Mooncake workload where slow reads time out (**DropXfr** dominates), canceling slow disk reads beats bumping ready requests to the front of the line by **+0.0913 req/s**. On a second workload where DRAM churn throws away arrived pages (**EvictUn** dominates), the sign flips: bumping ready requests beats stopping reads by **0.0642 req/s**.

```text
FAILURE MODE 1: Transfer Discard (DropXfr)
SSD ──[slow read]──> arrives AFTER scheduler timeout ──> tossed before DRAM insert
Fix: Stop the read mid-flight (StreamRelease) and recompute only the missing tail.

FAILURE MODE 2: Eviction Before Use (EvictUn)
SSD ──[on time]──> DRAM L2 Pool ──[evicted by cold writes]──> gone before GPU load
Fix: Promote ready requests sooner so the GPU consumes warm pages before eviction.

FAILURE MODE 3: Write Queue Blocking
Background L2->L3 flush (large burst) blocks foreground read behind it in SSD queue
Fix: Slice writes into 4/16-page chunks with ZERO artificial sleep pause.
```

**SluiceKV** (arXiv:2612.39579, published December 23, 2026) wires those three fixes directly into **SGLang v0.5.23** without touching attention kernels or KV layouts. A tiny bookkeeping layer called the **Page Lifecycle Ledger** counts where every single byte dies. Then the control plane pulls only the lever that matches the actual failure happening right now.

For systems engineers without a storage-internals background, keep one rule in mind: **read amplification tells you that bytes were wasted; it never tells you whether to cancel the disk read or hurry the GPU scheduler.** Knowing *where* the byte died changes the optimal policy.
:::

:::interactive concept
{
  "title": "SluiceKV Storage-to-GPU Control Plane",
  "steps": [
    {
      "label": "Stage 01: Write Slicing",
      "title": "Zero-Yield Read-Aware Write Chunking",
      "content": "Background L2-to-L3 write-through flushes are sliced into 4-page chunks (expanding to 16 pages only when the 2s read-bus duty cycle drops below 0.20) with max_yield_s = 0.0 and pressure_fast_chunk disabled. Cuts foreground read queue wait (ReadQ/op) by 64.9% to 66.0% on Qwen3-32B without inflating write age.",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: Read Truncation",
      "title": "StreamRelease & TP Consensus Watermark",
      "content": "Inside batch_get (up to 128 pages), workers update contiguous P_ready, P_started, and service time t_svc after each page. Rank 0 tests whether congestion-adjusted recomputation beats waiting and threatens 0.70 * SLO_c. Under TP > 1, ranks run one unconditional MAX _all_reduce every 16 progress checks to arm an identical stopping boundary P_target.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Byte Accounting",
      "title": "Page Lifecycle Ledger (Zero-Residual Audit)",
      "content": "Every prefetch record enforces R >= C >= P >= I and splits pre-insertion waste into DropXfr (R - C), Uncomm (C - P), and DupDrp (P - I). Inserted bytes satisfy I = U_use + E + S, isolating EvictUn (E) from pre-insertion drops. Audited SGLang runs maintain 0 B accounting residuals across all ranks.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Admission Gate",
      "title": "SLO Priority & Ledger-Gated Promotion",
      "content": "Within each SLO class, ready requests jump ahead of preparing ones. Cross-class promotion of less-urgent class W requests ahead of class U fires only when cumulative ledger EvictUn satisfies E > 0 and no ready class U request has waited 0.5 s or longer.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "TTFT SLO Attainment Across Three Models (%)",
  "description": "Measured mean TTFT target attainment from arXiv:2612.39579 (Tables 2 and 5). All SGLang runs measured on 4x A100 80 GB PCIe server (8B and 14B on physical Intel SATA SSD; 32B TP=2 on 0.50 GB/s/rank emulated storage).",
  "type": "bar",
  "xKey": "workload",
  "series": [
    { "name": "Native SGLang WT", "dataKey": "wt" },
    { "name": "Cascade-budget", "dataKey": "cascade" },
    { "name": "Cake-Split", "dataKey": "cake" },
    { "name": "SluiceKV", "dataKey": "sluicekv" },
    { "name": "L2-only (No SSD)", "dataKey": "l2only" }
  ],
  "data": [
    { "workload": "Llama 3.1 8B (SATA)", "wt": 91.46, "cascade": 90.00, "cake": 96.35, "sluicekv": 94.38, "l2only": 97.29 },
    { "workload": "Qwen3-14B (SATA)", "wt": 84.77, "cascade": 83.01, "cake": 91.21, "sluicekv": 89.65, "l2only": 80.66 },
    { "workload": "Qwen3-32B (0.5 GB/s)", "wt": 58.20, "cascade": 54.10, "cake": 65.43, "sluicekv": 66.02, "l2only": 74.41 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

**SluiceKV** (`arXiv:2612.39579`, submitted December 23, 2026 by Zhuofan Zhao, Yang Xu, Hongli Xu, and Yonghai Gong at USTC) is a storage-to-GPU asynchronous I/O control plane attached via `PYTHONPATH` hooks to **SGLang v0.5.23**. It leaves SGLang's attention kernels, KV page representation, and host eviction priority functions (SLRU, LRU, TENURE, Bidaw) untouched.

Why read this paper closely instead of another KV quantization preprint? Because it exposes a real failure mode on commodity tiered-inference boxes: **the physical coupling between SSD read latency, background write-through traffic, active decode stalling, and multi-rank synchronization**. Even better, the authors report exact regressions alongside wins, sample device counters directly from `/sys/block/sda/stat`, and audit post-response drain queues separately.

---

## 1. The Physical Bottleneck: Reading vs Recomputing on Contended Storage

Before looking at scheduling algorithms, check the roofline on the paper's hardware: **four NVIDIA A100 80 GB PCIe GPUs** paired with an **Intel SSDSC2KB019TZ enterprise SATA SSD** (`/dev/sda3`, no local NVMe). Each KV page is **8 MiB**, holding **64 tokens** at **128 KiB/token** (Llama 3.1 8B), **160 KiB/token** (Qwen3-14B), or tensor-parallel sharded pages across two ranks (Qwen3-32B, `TP=2`).

Note the file I/O subtlety: `real_direct` uses `open(buffering=0)`, `readinto`, `fdatasync`, and advisory `posix_fadvise(DONTNEED)` rather than `O_DIRECT`. To verify reads actually hit flash instead of Linux page cache, the authors compare backend bytes $R$ against kernel device reads $D_R$ from `/sys/block/sda/stat`. With OS page cache on, backend returns 8.46 GB while `/dev/sda` moves 0.000 to 0.030 GB. With `real_direct`, $D_R / R$ stays inside $[1.000, 1.012]$.

| SSD Concurrency Pattern (8 MiB Pages) | Per-Reader BW (GB/s) | Aggregate Read BW (GB/s) | Read Time / 1K Tokens (8B) | P95 Page Latency |
| :--- | :--- | :--- | :--- | :--- |
| **1R (single reader)** | 0.343 | 0.343 | ~382 ms | 25.84 ms (read) |
| **1R + 1W** | 0.259 (-24.4%) | 0.259 | ~506 ms | 41.46 ms (+60.5% read) |
| **2R (TP=2 readers)** | 0.231 | 0.462 | ~567 ms | N/A (1.742 s joint window) |
| **2R + 2W** | 0.198 | 0.396 | **~662 ms** | 299.8 ms (write, 0.075 GB/s/rank) |
| **Write-only ceiling** | N/A | 0.278 (write) | N/A | N/A |

Now compare that against idle GPU recomputation (cold prefill):

| Model & Parallelism | Idle Cold Prefill (ms / 1K tokens) | Decode Stall of 8 Active Streams (8,192-token prefill) | Note |
| :--- | :--- | :--- | :--- |
| **Llama 3.1 8B (`TP=1`)** | 75.9 to 81.3 ms (avg 78 ms) | **707.0 to 919.2 ms** | Recompute is ~4.9x faster than 1R SSD in isolation |
| **Qwen3-14B (`TP=1`)** | 140 ms | **1,181 ms** | KV state: 160 KiB/token |
| **Qwen3-32B (`TP=2`)** | 171.3 to 204.0 ms (avg 180 ms) | **1,521.5 ms** | New request TTFT hits 2,109.2 ms (>2.0 s target) |

That gap is the trap. On an idle A100, recomputing 8B tokens is **4.9x faster** than reading them from SATA. Under eight live decoding streams, the same 8,192-token prefill freezes every stream for nearly a full second (1.52 s on 32B). Neither "always recompute" nor "always wait for disk" survives load.

---

## 2. The Page Lifecycle Ledger: Byte-Exact Attribution

Existing metrics like L3 hit rate and aggregate read amplification blur two incompatible loss mechanisms. SluiceKV attaches a per-rank, per-prefetch byte ledger across the host staging lifecycle.

### Pre-Insertion Conservation

For each prefetch batch, backend returns $R$ bytes, controller copies $C$ bytes into host DRAM (L2), $P$ bytes belong to the contiguous cross-rank confirmed prefix, and $I$ bytes enter the host radix cache as new entries. Every complete record satisfies $R \ge C \ge P \ge I$:

$$\texttt{TrueDisc} = R - I = \underbrace{(R - C)}_{\text{DropXfr}} + \underbrace{(C - P)}_{\text{Uncomm}} + \underbrace{(P - I)}_{\text{DupDrp}}$$

- **`DropXfr` ($R - C$):** Returned bytes dropped before copying into host memory (for example, after a scheduler prefetch timeout).
- **`Uncomm` ($C - P$):** Copied bytes past the shortest confirmed prefix across ranks.
- **`DupDrp` ($P - I$):** Confirmed bytes rejected or already duplicated at radix insertion.

### Post-Insertion Fate & Read Amplification

Once inserted into host DRAM, every newly inserted byte ends the observation interval in exactly one state:

$$I = U_{\mathrm{use}} + E + S$$

Here $U_{\mathrm{use}}$ counts bytes at their first observed use (validated across 214 prefetches on 8B: 211 or **98.6%** were first consumed by the requesting query itself, 3.47 ms median lag from load to prefill start), $E$ (**`EvictUn`**) counts bytes evicted before any use, and $S$ counts bytes still resident without observed use. Combining both equations gives exact read amplification:

$$\frac{R}{U_{\mathrm{use}}} = 1 + \frac{(R - C) + (C - P) + (P - I) + E + S}{U_{\mathrm{use}}}$$

Every audited SGLang run in the paper enforces $\le 1\text{ B}$ discrepancy across raw hook sums and achieves **0 B residual** on the attribution experiments.

### Why Scalar Read Amplification Fails: The Sign Reversal

On Llama 3.1 8B (4 GB L2, short timeout, 24 counterbalanced runs across two disjoint Mooncake traces):

| Metric | Workload X (8-16 blk prefix, 1.65 req/s) | Workload E (W 2-4 blk + U cold write bursts, 3.40 req/s) |
| :--- | :--- | :--- |
| **Dominant Loss Under WT** | `DropXfr` = **100%** of $(R - I) + E$ | `EvictUn` = **62% to 86%** of $(R - I) + E$ |
| **Stop Only (`C10-10`) Goodput** | **1.475 req/s** (90.74% SLO) | 2.075 req/s (61.58% SLO, 0 stops) |
| **Admit Ready First (`C10-01`) Goodput** | 1.384 req/s (-4.32 pp vs WT) | **2.139 req/s** (63.42% SLO) |
| **Mean $\Delta = \text{C10-10} - \text{C10-01}$** | **`+0.0913` req/s** | **`-0.0642` req/s** |

The difference-in-differences is **`+0.1555 req/s`**. Even more telling: across eight held-out segments (`X` and `E`, blocks `b2-b5`, 72 runs), testing static offline rules built from the first 40% of each trace barely beat zero. Rule C (ledger-guided static selection) cut regret from 0.0184 to 0.0164 req/s, yet each static rule picked the winner on only **2 of 8 segments** because bursts shift mid-trace. Static rules lose. Control has to be online.

---

## 3. Core Architecture: Four Non-Intrusive Runtime Hooks

SluiceKV inserts four mechanisms around SGLang's scheduler, storage pool, and radix cache.

### 3.1 StreamRelease: Progressive Truncation & Single-Collective TP Consensus

Inside `batch_get` (up to **128 pages** per coarse batch), workers atomically update contiguous ready pages $P_{\text{ready}}$, started pages $P_{\text{started}}$, and pure service time $t_{\text{svc}}$ after each page completes.

When $P_{\min} \le P_{\text{ready}} < P_{\text{tot}}$ ($P_{\min} = 4$), per-page service latency $\tau_{\text{page}}$ equals $t_{\text{svc}} / P_{\text{ready}}$ once $P_{\text{ready}} \ge 8$, falling back to a **1.5 s live read-bandwidth EMA** earlier. For remaining pages $P_{\text{rem}} = P_{\text{tot}} - P_{\text{ready}}$, unmatched suffix $L_{\text{suf}}$, queued ahead uncached tokens $L_{\text{ahead}}$, and active decode streams $n_{\text{run}}$:

$$\widehat{T}_{\text{io}} = P_{\text{rem}} \cdot \tau_{\text{page}}, \qquad T_{\text{suf}} = L_{\text{suf}} \cdot c_{\text{recomp}}, \qquad T_{\text{rec}} = 64 P_{\text{rem}} \cdot c_{\text{recomp}}$$

$$T_{\text{gpu\_q}} = L_{\text{ahead}} \cdot c_{\text{recomp}} \cdot \big(1 + 0.15\min(8, n_{\text{run}})\big)$$

$$T_{\text{rec}}^{\text{sys}} = T_{\text{rec}} \cdot \big(1 + 0.45\min(8, n_{\text{run}})\big) + \mathbb{I}[q_{\text{write}} > 0] \cdot 0.25\,\frac{64 P_{\text{rem}} b_{\text{tok}}}{B_w}$$

Wait-vs-truncate then reduces to two predicted TTFT terms and one boolean predicate with frozen slack $\lambda = 0.70$:

$$\widehat{T}_{\text{wait}} = T_{\text{elapsed}} + \max(T_{\text{gpu\_q}},\, \widehat{T}_{\text{io}}) + T_{\text{suf}}, \qquad \widehat{T}_{\text{now}} = T_{\text{elapsed}} + T_{\text{gpu\_q}} + T_{\text{rec}}^{\text{sys}} + T_{\text{suf}}$$

$$\text{Stop} \iff \big(\widehat{T}_{\text{now}} < \widehat{T}_{\text{wait}}\big) \;\land\; \big(\widehat{T}_{\text{wait}} \ge 0.70 \cdot \text{SLO}_c\big)$$

Notice the decode-stall damping term $0.45 \min(8, n_{\text{run}})$. When eight streams are actively decoding, SluiceKV inflates recomputation cost by **4.6x** before allowing a premature cancel, preventing a panic-cancel from nuking active ITL.

**TP-Adaptive Consensus (`@rank_consensus`):** Evaluating that predicate independently per rank deadlocks NCCL/CPU collectives or splits prefix lengths. Polling every 4 progress checks (`stride=4`) burned **0.77 to 1.67 s per run** in CPU `_all_reduce` (1.12 to 2.20 ms per call) while **95.8% to 100%** of votes returned no-stop. SluiceKV sets `poll_stride = 1` on `TP=1` and `poll_stride = 16` on `TP > 1` (4x fewer collectives), running one unconditional `MAX` reduction on:

$$\mathbf{v}_r = \big[\text{trig}_r,\; \text{next\_boundary}_r,\; \text{not\_ready}_r,\; P_{\text{tot}, r}\big]$$

Rank 0 sets `trig_0` from the predicate; other ranks pass `0`. Each rank computes:

$$\text{next\_boundary}_r = \left(\left\lfloor \frac{\max(P_{\text{ready}, r}, P_{\text{started}, r})}{g} \right\rfloor + 1\right) g$$

with $g = 1$ page on `real_direct` and $g = 4$ pages on throttled storage. All ranks arm $P_{\text{target}} = v^*[1]$ iff $v^*[0] = 1$, $v^*[2] = 0$, and $0 < v^*[1] < v^*[3]$. Example: if rank 0 has 5 started/ready pages (boundary 6) and rank 1 has 4 (boundary 5), consensus locks $P_{\text{target}} = 6$; both finish up to page 6 and skip pages 7 onward with zero discarded tail transfers.

```python
# Conceptual lockstep @rank_consensus poll inside SluiceKV (s_poll=16 for TP>1)
def stream_release_vote(rank, op, p_ready, p_started, p_tot, g, tp_world):
    if tp_world > 1 and (op.poll_count % 16 != 0):
        return op.armed_target  # Avoid 1.12-2.20ms CPU _all_reduce overhead

    not_ready = 1 if (p_tot == 0 or not op.started) else 0
    next_boundary = ((max(p_ready, p_started) // g) + 1) * g
    trig = 1 if (rank == 0 and should_truncate(op)) else 0

    vec = [trig, next_boundary, not_ready, p_tot]
    if tp_world > 1:
        vec = cpu_all_reduce_max(vec)  # Unconditional across every rank

    v_trig, v_bound, v_not_ready, v_tot = vec
    if v_trig == 1 and v_not_ready == 0 and 0 < v_bound < v_tot:
        op.armed_target = v_bound
    return op.armed_target
```

### 3.2 Zero-Yield Read-Aware Write Chunking

On Qwen3-32B (`0.50 GB/s/rank` emulated storage, `DropXfr = EvictUn = 0`), splitting write-through flushes into **4-page chunks** (expanding to **16 pages** only when the 2 s read-bus duty cycle drops below `0.20`) with **`max_yield_s = 0.0`** cuts queueing wait per foreground read (`ReadQ/op`) by **64.9% to 66.0%** (207.3 to 72.8 ms on `orig`; 225.3 to 76.5 ms on `swap_scored_only`). Adding a `0.35 s` yield pause actually *hurt* attainment by 3.13 pp because the backup queue filled up and triggered 16-page `pressure_fast_chunk` bursts. Monotonic drain beats sleeping.

### 3.3 SLO-Aware Prefetching & Ledger-Gated Admission

On `TP=1`, prefetches order by **Smith virtual deadlines** using class urgency ($\text{SLO}_c$); on `TP > 1`, prefetch queues stay strict FIFO to prevent cross-rank deadlock. At GPU admission, ready requests jump ahead of preparing requests within each class. Cross-class promotion of less-urgent class `W` requests ahead of class `U` is gated by an $O(1)$ live ledger read: it activates **only** when cumulative `EvictUn` satisfies $E > 0$ **and** no ready class `U` request has waited $\ge 0.5\text{ s}$.

On Llama 3.1 8B (where `EvictUn` stays near 0.02 GB/block), that gate suppressed **14,278 cross-class promotion checks** and allowed exactly **1 promotion** across all eight held-out blocks, preventing the 1.79 to 2.23 pp penalty measured under unconditional reordering.

---

## 4. Full Empirical Evaluation & Honest Trade-Offs

### 4.1 Llama 3.1 8B on SATA SSD (2.0 req/s, 8 Held-Out Mooncake Blocks)

Targets: **1.5 s (class U)**, **3.0 s (class W)**. Traffic audited through **EP2** (full post-response cache drain, 0/8 undrained blocks).

| Policy | Feasible | Goodput (req/s) | All SLO (%) | U / W (%) | U TTFT P95 / P99 (ms) | `ITL_max` P95 (ms) | $R$ / Writes (GB) | $D_R$ / $D_W$ (GB) | `DropXfr` / `EvictUn` (GB) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **WT (SGLang native)** | 3/8 | 1.822 | 91.46 | 85.6 / 98.6 | 2,067 / 2,682 | 1,049.0 | 4.10 / 13.73 | 4.11 / 12.22 | 0.92 / 0.00 |
| **SluiceKV (SLRU)** | 5/8 | 1.877 | **94.38** | 89.8 / 100.0 | **1,697 / 2,033** | 1,315.5 | 2.55 / 15.41 | **2.58** / 13.32 | **0.00** / 0.02 |
| **Sel (selective WT)** | 7/8 | 1.936 | 96.98 | 94.7 / 100.0 | 1,425 / 1,640 | 1,250.1 | 0.00 / 5.01 | 0.02 / 5.12 | 0.00 / 0.00 |
| **L2-only** | 7/8 | 1.946 | 97.29 | 95.2 / 100.0 | 1,411 / 1,682 | 1,752.8 | 0.00 / 0.00 | 0.02 / 0.04 | 0.00 / 0.00 |
| **Cake-Split** | 7/8 | 1.921 | 96.35 | 93.4 / 100.0 | 1,620 / 2,079 | 1,240.5 | 1.33 / 17.29 | 1.34 / 13.02 | 0.02 / 0.00 |
| **Cascade-budget** | 2/8 | 1.790 | 90.00 | 83.1 / 98.6 | 1,986 / 2,361 | 1,376.8 | 3.46 / 14.78 | 3.48 / 12.66 | 0.16 / 0.07 |
| **WT-LRU** | 1/8 | 1.773 | 88.96 | 81.8 / 97.6 | 2,339 / 2,744 | 1,505.1 | 4.63 / 15.66 | 4.64 / 13.68 | 1.08 / 0.16 |
| **SluiceKV-LRU** | 5/8 | 1.890 | 94.90 | 91.2 / 99.5 | 1,640 / 1,974 | **1,125.9** | 2.93 / 17.38 | 2.95 / 14.39 | 0.09 / 0.05 |
| **TENURE** | 2/8 | 1.817 | 91.35 | 85.3 / 98.9 | 2,200 / 2,721 | 1,296.3 | 4.21 / 13.46 | 4.25 / 11.89 | 0.86 / 0.07 |
| **TENURE+SluiceKV** | 4/8 | 1.900 | **95.52** | 92.0 / 100.0 | 1,683 / 2,255 | 1,192.8 | 2.84 / 14.68 | 2.88 / 12.82 | 0.14 / 0.08 |
| **Bidaw** | 2/8 | 1.771 | 89.27 | 81.1 / 99.3 | 2,238 / 2,681 | 1,399.4 | 4.20 / 13.77 | 4.21 / 12.06 | 1.03 / 0.09 |
| **Bidaw+SluiceKV** | 5/8 | 1.864 | 93.54 | 88.6 / 99.8 | 1,730 / 2,102 | 1,227.1 | 2.54 / 15.31 | 2.56 / 12.94 | 0.08 / 0.05 |
| **vLLM 0.35 + LMCache 0.5.9** | 0/8 | 0.441 | 26.15 | 15.5 / 40.4 | 55,877 / 57,587 | 253.8 | N/A | 17.75 / 21.08 | N/A |

Read that table honestly:
- **Where SluiceKV wins cleanly:** Holding eviction policy fixed across all 4 eviction rules (SLRU, LRU, TENURE, Bidaw), SluiceKV delivered **31 gains, 0 ties, and 1 loss** across 32 paired comparisons. Against WT (SLRU), attainment rises **+2.92 pp** (95% CI `[0.39, 5.44]`), overall P95 TTFT falls **-427.4 ms**, and device reads drop **-37.4%** (4.11 to 2.58 GB). On a **1,250-request (627 s) sustained replay**, device reads fall from 30.07 to 16.95 GB (**-43.6%**), `DropXfr` falls from 9.21 to 0.59 GB (**-93.6%**), and class U P95 TTFT drops from 2,448 to 1,918 ms.
- **Where it pays a price:** Under SLRU on 8B, backend writes rise from 13.73 to 15.41 GB (total backend I/O change `+0.13 GB`, CI `[-1.18, 1.45]`, so read savings do *not* prove lower total SSD traffic) and P95 `ITL_max` climbs **+266.5 ms** (1,049.0 to 1,315.5 ms). Conversely, layering SluiceKV on **LRU**, **Bidaw**, and **TENURE** *cuts* P95 `ITL_max` by **-379.1 ms**, **-172.4 ms**, and **-103.5 ms**, respectively.
- **Why L2-only won 8B TTFT:** On an 8B model with cheap recompute (78 ms/1K tokens) and a 4 GB DRAM cache that holds most hot prefixes, skipping SATA entirely wins TTFT (`97.29%`) at the expense of the worst decode stalls (**1,752.8 ms** `ITL_max`). That flips completely once the model grows to 14B.
- **Context on `vLLM+LMCache`:** The external stack used `O_DIRECT`, a different scheduler, and read 17.75 GB/block (6.9x SluiceKV), causing 26.7% timeouts on `b7`. Disabling `O_DIRECT` dropped device reads to 5 MB. The paper notes this gap cannot be isolated to the cache controller alone.

### 4.2 High-Reuse Workloads: Qwen3-14B (SATA) & Qwen3-32B (TP=2, 0.50 GB/s/rank)

Four disjoint blocks per model, 128 scored requests/block, at least 4 turns/session. L1 capped at 32k tokens; L2 at 6 GB/rank.

| Model & Policy | Goodput (req/s) | All SLO (%) | U / W (%) | U TTFT P95 (ms) | `ITL_max` P95 (ms) | `DropXfr` (GB) | Key Metric |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **14B WT** | 1.097 | 84.77 | 76.7 / 92.4 | 3,206 | 1,653.7 | 4.14 | $D_R/D_W$: 10.38 / 21.38 GB |
| **14B SluiceKV** | 1.159 | 89.65 | 84.3 / 94.7 | 2,653 | 1,600.1 | 1.58 | **+4.88 pp** vs WT, `-53.6 ms` `ITL_max` |
| **14B Cake-Split** | 1.179 | 91.21 | 86.3 / 95.8 | 2,385 | 1,867.7 | 0.15 | +1.56 pp vs SluiceKV, **+267.5 ms** worse `ITL_max` |
| **14B L2-only** | 1.036 | **80.66** | 69.7 / 90.8 | 3,190 | **2,657.6** | 0.00 | Worst SLO and decode stall at 14B |
| **14B TENURE+SluiceKV** | **1.190** | **91.99** | 87.1 / 96.6 | 2,673 | 1,620.7 | 1.55 | Best overall 14B SLO |
| **32B WT** | 0.574 | 58.20 | 43.9 / 69.0 | 5,337 | 2,787.4 | 19.19 | Read wait: 57.8 s |
| **32B SluiceKV** | 0.651 | 66.02 | 49.7 / 78.3 | 4,494 | 2,302.5 | 9.82 | Read wait: **12.1 s** (-79%) |
| **32B Cake-Split** | 0.645 | 65.43 | 47.1 / 79.3 | 4,759 | 2,261.3 | 1.63 | Read wait: 46.3 s |
| **32B TENURE+SluiceKV** | **0.674** | **68.36** | 50.7 / 81.8 | 4,702 | **1,905.8** | 10.45 | Read wait: 14.7 s |
| **32B L2-only** | 0.739 | 74.41 | 62.4 / 83.5 | 4,487 | **3,659.1** | 0.00 | Highest TTFT, worst decode pause |

One more candid failure case: on **Qwen3-32B with light read traffic** on the physical SATA SSD (1.0 req/s), **Cake-Split beat SluiceKV** on both streams (95.77% vs 91.55% on A; 98.21% vs 95.54% on B). Why? Because `poll_stride=16` waits up to 16 progress checks between cross-rank votes, letting 2.97 GB (A) and 2.58 GB (B) slip past timeout as `DropXfr`, whereas a launch-time split never issues those tail reads at all. Across Streams A and B, 532 of 544 collective votes (**97.8%**) did not trigger, averaging **495.7 ms** of collective time per run.

---

## 5. Subtle Correctness Trap: Partial Prefetch & Greedy Divergence

The authors ran an exact greedy output check on Qwen3-32B (`TP=2`, 16,512-token prompt, 16 greedy tokens):
- Full 258-page L3 load (`full_l3`): **16/16 exact token match** vs cold reference.
- Normal 16-page partial load (`trunc_normal`): **16/16 exact token match**.
- Forced 140-page prefix (`trunc_force`): **diverged at token index 2** (IDs `198` vs `25`), max abs log-prob difference `0.0185`, logit gaps `0.000` to `0.125`.

Disabling SluiceKV and seeding native SGLang's SLRU cache with the exact same 140 pages reproduced the identical divergence (`0.000000` max abs log-prob delta vs SluiceKV). The likely culprit is `bfloat16` reduction-order shifts near the **8,192-token (128-page)** prefill chunk boundary. Preserving exact KV bytes does not guarantee bit-identical greedy trajectories across arbitrary prefix split points.

---

## 6. Production Rules of Thumb

1. **Instrument `DropXfr` and `EvictUn` separately before tuning your scheduler.** If `EvictUn = 0`, cross-class request promotion hurts SLO attainment by 1.8 to 2.2 pp; gate it strictly on observed live evictions and cap ready class `U` wait under `0.5 s`.
2. **Delete artificial write-yield sleeps.** Slicing background flushes into 4/16-page chunks with `max_yield_s = 0.0` eliminates ~65% of read queueing delay without creating pressure-burst cliffs.
3. **Choose launch-time prefix splitting (`Cake-Split`) over mid-batch voting on slow, lightly loaded TP links.** When per-rank read bandwidth sits near 0.23 GB/s and `poll_stride = 16` introduces blind intervals, omitting tail pages up front prevents 2.5 to 3.0 GB of wasted reads per stream.
4. **Always report `ITL_max` P95 and EP2 post-response drain alongside TTFT.** An `L2-only` policy can look unbeatable on 8B TTFT (`97.29%`) while wrecking active decode streams (`1,752.8 ms` on 8B, `3,659.1 ms` on 32B, `7,368 ms` at 1.4 req/s), and write-through policies routinely hide 9 to 11 GB of unfinished SSD drain past the last client token.

The core tension SluiceKV leaves open for NVMe-pooled clusters is clear: how aggressively should a server trade **higher write volume and tail decode stalls** for **lower first-token latency** when the storage bus is already shared across tensor-parallel ranks?
:::

---

### Sources
- Primary Research Paper: [SluiceKV: Coordinating KV Cache I/O and GPU Admission in LLM Serving (arXiv:2612.39579)](https://arxiv.org/abs/2612.39579)
- Full HTML Paper (v1): [arxiv.org/html/2612.39579v1](https://arxiv.org/html/2612.39579v1)
- Base Serving Engine (SGLang v0.5.23): [github.com/sgl-project/sglang/tree/v0.5.23](https://github.com/sgl-project/sglang/tree/v0.5.23)
- Companion December 2026 Research: [Prefix-Cache Thrashing: Stability Limits and Admission Control (arXiv:2612.29390)](https://arxiv.org/abs/2612.29390)
- Companion December 2026 Research: [Understanding and Preventing KV Capacity Driven Metastability / RampMeter (arXiv:2612.38927)](https://arxiv.org/abs/2612.38927)
