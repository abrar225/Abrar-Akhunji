---
title: "MISO: Observation-Centric CUDA Graph Monitoring for Multi-Signal LLM Serving"
date: "2026-12-04"
description: "Running multiple internal-state probes on vLLM usually breaks CUDA graph replay or stalls decoding under static activation dumps. MISO (arXiv:2612.03021) compiles concurrent probes into per-step observation plans inside unchanged CUDA graphs, holding median TPOT overhead within 0.4% default (1.4% to 3.8% under 16-monitor stress), exporting 67x fewer bytes than static capture, and cutting AutoGen hijacking propagation from 52% to 8%."
seoTitle: "MISO: CUDA Graph Monitoring for Multi-Signal LLM Serving"
seoDescription: "How MISO runs several internal-state probes in vLLM without breaking CUDA graphs, within 0.4% median TPOT overhead by default and 67x fewer bytes exported."
tags: ["MISO", "vLLM", "CUDA Graphs", "Internal-State Probes", "Multi-Agent Safety", "Inference Systems", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/miso-cuda-graph-internal-state-monitoring-vllm/hero.jpg"
techTree:
  branch: "Inference Systems & Kernel Architecture"
  level: 10
  prerequisites: ["kv-cache-agentic-inference-vllm-sglang", "paddock-rust-cuda-inference-engine-vllm-sglang"]
faq:
  - question: "What is MISO and what specific engineering bottleneck does it resolve?"
    answer: "MISO (Multi-Signal Internal-State Online monitoring, arXiv:2612.03021) solves the conflict between CUDA graph replay and multi-probe activation monitoring in continuous-batching LLM servers like vLLM. Instead of breaking graphs with eager Python hooks, bloating the forward pass with per-probe GPU kernels, or dumping fixed layer tensors every step, MISO plans capture per observation (one request, one layer, one step), exports each needed row once via a bounded GPU ring, and shares it across host monitors. Default monitoring adds at most 0.4% median TPOT, while a 16-monitor stress mix adds 1.4% to 3.8%."
  - question: "How does MISO differ from xMIx, DMI, and MIA (vLLM-Hook)?"
    answer: "xMIx compiles stateless probes as in-graph GPU kernels, so it cannot retain cross-step per-request state or register monitors dynamically, supports only 9 of 16 benchmarked monitors, and adds 11.6% to 65.5% median TPOT overhead under stress. DMI and MIA export activations asynchronously without per-step probe compilation: they fire fixed capture hooks every step across all installed layers, driving p99 TTFT overhead up to 250% for MIA at 16 req/s and forcing DMI to reserve a 2,560 MiB ring buffer. MISO toggles pre-captured HookPoints via cudaGraphNodeSetEnabled and gathers only requested batch rows, cutting exported bytes by 67x."
  - question: "What are the exact hardware requirements and GPU memory overheads?"
    answer: "Evaluated on a single NVIDIA H100 with 32 host CPUs and 80 GB host RAM serving Llama-3.1-8B-Instruct (bfloat16) and Qwen3-32B-FP8 (FP8 KV cache), MISO requires only a 128 MiB GPU payload ring rather than DMI's 2,560 MiB ring, preserving KV-cache headroom. Pre-installing 129 HookPoints across a 32-layer model adds under 0.02 ms of host control overhead per step and about 0.2 microseconds per disabled GPU node. Under PCIe drain contention, optional in-graph linear projection nodes reduce 8 KiB bfloat16 rows to 4-byte scalar scores at roughly 2 microseconds per active projection."
  - question: "How does MISO integrate into production serving runtimes and multi-agent safety pipelines?"
    answer: "MISO integrates into vLLM 0.17.1 and PyTorch 2.10 through three layers: CUDA graph node toggling and per-HookPoint device gather tables, a C++ asynchronous D2H staging ring with host-mapped readiness flags, and a PyTorch host executor that merges co-located linear heads into single matrix multiplications. In AutoGen and AgentVerse multi-agent pipelines, receiver-side prefill probes read internal activations before a manager agent emits tokens or tool calls, blocking 42.4% to 90.2% of unseen-wrapper prompt injections (versus at most 25.7% for DeBERTa-v3) and cutting AutoGen hijacking propagation from 52% to 8%."
---

:::eli5
*Written by Abrar Akhunji*

Imagine running a high-speed automated parcel warehouse. Conveyor belts move thousands of boxes per minute under a strict timing loop. You cannot stop the belt every time a customs inspector wants to peek inside one package.

In LLM serving, that conveyor belt is a **CUDA graph**. To keep expensive GPUs busy, serving engines like vLLM record the entire neural network forward pass once into a rigid GPU command script and replay it on every token step. Intermediate numbers inside the model's layers (called activations) flash through GPU memory for microseconds and get overwritten by the next layer.

Why do engineers want those hidden numbers? Because linear probes reading internal activations catch hallucinations, deceptive answers, and prompt injections while the model is still thinking, at roughly 40x lower compute than running a second LLM judge. The trouble starts when you run 10 or 16 different safety and quality monitors at once, and each user request asks for a different subset.

```
EAGER PYTHON HOOKS:
  Stop CUDA Graph ---> Run Probe Synchronously ---> GPU Stalls on Every Token

IN-GRAPH KERNELS (xMIx):
  Fixed Graph ---> Run Every Probe Kernel Inline ---> 11-65% Latency Tax, No State

STATIC DATA DUMP (DMI / MIA):
  Fixed Graph ---> Copy All 32 Layers Every Step ---> 767 kB/tok Floods PCIe & VRAM

MISO (Observation-Centric Plan):
  Compile Step Plan ---> Toggle Needed Hooks & Rows ---> Async 11.5 kB/tok ---> Share on CPU
```

Every older workaround fails on the same mistake: it treats the **probe** or the **entire model** as the unit of work.
- Stopping the belt with Python hooks destroys CUDA graph speed.
- Bolting probe math directly onto the belt (in-graph kernels) slows down every single user whenever more probes are added, and still cannot handle probes that remember earlier tokens.
- Copying every layer off the belt just in case (static capture) dumps up to 1.3 GiB of raw numbers during a single 2,048-token prompt read, choking the PCIe bus and stealing GPU memory needed for user conversations.

**MISO** treats the **observation** as the unit of work: one request's hidden state at one specific layer and one specific token step.

Before each step replays, MISO checks what the active users in the batch actually asked to monitor. If ten probes all want Layer 20 for User A, MISO flips on Layer 20's tiny trapdoor inside the unchanged CUDA graph, copies User A's single row into a small 128 MiB GPU ring buffer, and lets the GPU keep running at full speed. A background worker drains that row to host CPU memory and hands the same copy to all ten probes in one batched calculation.

If the PCIe cable gets congested by KV-cache offloading, MISO flips on a lightweight pre-built score slot inside the GPU graph that shrinks an 8-kilobyte activation vector down to a 4-byte number before export. And if a worker agent feeds a poisoned tool output to a manager agent, MISO reads the manager's brain state right after reading the prompt and halts hijacked execution before a single bad tool call leaves the server.
:::

:::interactive concept
{
  "title": "MISO Four-Stage Observation Monitoring Pipeline",
  "steps": [
    {
      "label": "Stage 01: Compile Plan",
      "title": "Monitor Declarations to Step Capture Plan (D_t)",
      "content": "Each registered probe declares its tensor kind (e.g., residual stream), target layers, step trigger (per_token, prefill, offset, or completion), state mode, and latency budget within_steps(k). Before each batch step, the controller unions active per-request selections into a minimal set of HookPoints and contiguous batch row ranges.",
      "icon": "Sliders"
    },
    {
      "label": "Stage 02: Graph Toggle",
      "title": "Zero-Rebuild CUDA Graph Reconfiguration",
      "content": "HookPoints are captured once before graph recording via cudaStreamGetCaptureInfo. Between replays, the runtime updates only changed nodes using cudaGraphNodeSetEnabled (0.2 us per disabled node) and pushes modified per-HookPoint (start, count) gather tables in a single async H2D copy.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Async Staging",
      "title": "Bounded GPU Ring & Overload Projection Fallback",
      "content": "Active HookPoints copy selected rows D2D into a 128 MiB GPU payload ring paired with a host-mapped metadata ring, cutting exported bytes 67x (767 kB/tok to 11.5 kB/tok). Under PCIe bandwidth crunch, eligible linear heads flip in-graph to emit 4-byte scores instead of 8 KiB raw rows.",
      "icon": "Layers"
    },
    {
      "label": "Stage 04: Shared Score",
      "title": "Vectorized Stateful Accumulation & Merged Matmul",
      "content": "The host probe executor maps each observation once, updates per-request stateful buffers in vectorized batches, and merges co-located linear probes on identical inputs into one XW matrix multiplication, cutting host CPU time by 7.6x at 32 probes while enforcing within_steps(k) deadlines.",
      "icon": "ShieldCheck"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## The Observability Blind Spot in CUDA-Graphed Serving

Internal-state probes read intermediate transformer activations to detect hallucinations, strategic deception, tool-calling errors, and prompt injections before generation finishes. An Anthropic study puts the cost of an external LLM safety filter at roughly 25% of serving compute, compared with 0.1% for a linear probe operating on representations the forward pass already computes. Production teams at Anthropic, OpenAI, and Google DeepMind already run such classifiers, and serving stacks need multi-probe banks because no single probe covers every failure mode.

Outside proprietary stacks, production inference engines block online multi-probe execution. Standard interfaces give up either timeliness, generality, or graph replay:

- **Engine export flags:** `vLLM`'s built-in hidden-state extraction writes per-request files returned only after completion. `SGLang` exposes final-layer states. `TensorRT-LLM` demands marking output tensors ahead of engine build time.
- **Eager Python hooks:** Frameworks like `PyTorch` forward hooks capture arbitrary layers per request, but force the serving engine out of CUDA graph replay and place probe scoring synchronously onto the decode critical path.
- **In-graph probe kernels (`xMIx`):** Compiling probes into graph-safe GPU kernels (`arXiv:2607.22595`) preserves graph replay for small stateless per-token classifiers. However, it cannot keep per-request cross-step state on the host, cannot register new probes without recompilation, and repeats activation reads linearly with every active probe.
- **Static data-collection layers (`DMI` and `MIA`):** Systems such as Deep Model Inspector (`arXiv:2605.11093`) and `vLLM-Hook` / `MIA` (`arXiv:2603.06588`) stage activations asynchronously off the forward pass. Lacking monitor awareness, they fire fixed capture hooks across every installed layer and token position on every step. On `Qwen3-32B-FP8`, capturing all 65 residual-stream HookPoints across a 2,048-token prefill chunk produces **1.3 GiB** of `bfloat16` payload, immediately overflowing a 128 MiB staging ring and stalling decode or forcing `DMI` to carve out a 2,560 MiB ring from KV-cache VRAM.

MISO (`arXiv:2612.03021`, Zhao et al., University of Maryland, December 2026) resolves this three-way deadlock by changing the unit of integration. Rather than integrating **per probe** or dumping **per model**, MISO integrates **per observation**: one request's activation at one layer and one decoding step.

## Observation Abstraction and Monitor Demand

In MISO, each deployed probe registers as a monitor $p$ pairing a scoring function $f_p$ with a four-field input declaration and an optional delivery policy $\delta_p$:

$$p = \bigl(f_p,\;\underbrace{\langle\text{kind},\;\text{layers},\;\text{steps},\;\text{consumes}\rangle}_{\text{declaration}},\;\delta_p\bigr)$$

Here `kind` selects the tensor family (such as `resid` for residual-stream states or attention outputs), `layers` specifies model depth indices, `steps` defines positional triggers (`per_token`, `prefill`, fixed `offset`, or response completion), and `consumes` declares whether scoring is `stateless` per observation or `stateful` across steps (e.g., mean-pooling or trajectory tracking). The delivery policy $\delta_p$ sets `within_steps(k)` to bound how many extra tokens may decode before a score lands, alongside `allow_drop` to separate critical safety guards from best-effort telemetry.

Profiling a 16-monitor bank across five signal families on `Llama-3.1-8B-Instruct` (32 layers, `bfloat16`, 8 KiB per hidden row) exposes two structural properties that static exporters and per-probe kernels miss:

1. **Sparsity:** Across a 50-declaration catalog spanning the 16-monitor patterns, active per-request selections require only **1.5%** of the bytes that static full-hook capture moves.
2. **Overlap:** The 16 monitors declare 102 total layer reads across 32 layers, with five middle and late layers read by three or more monitors simultaneously. Capturing the 10 every-token monitors independently moves **520 KiB/token/request**; taking their step-level layer union drops transport demand to **256 KiB/token/request** (or 168 KiB vs. 264 KiB excluding the all-layer `ACT-ViT` probe).

```
+-----------------------------------------------------------------------------------+
| MISO OBSERVATION-CENTRIC ARCHITECTURE ON vLLM 0.17.1                              |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  1. MONITORING CONTROLLER (Host Step Planner)                                     |
|     Active Requests + Monitor Declarations ---> Step Demand Union D_t             |
|     Checks: Export Ring/Drain Budget & Host CPU Window                            |
|                                  |                                                |
|         +------------------------+------------------------+                       |
|         v (If Node Set Changed)                           v (If Layout Changed)   |
|  cudaGraphNodeSetEnabled()                         Async H2D Gather Table         |
|  [Pre-captured HookPoints]                         [(start, count) row spans]     |
|         |                                                 |                       |
|         +------------------------+------------------------+                       |
|                                  v                                                |
|  2. RECONFIGURABLE EXPORTER (Inside Unchanged CUDA Graph)                         |
|     Layer l Output ---> [HookPoint l] ---> D2D Copy Selected Rows ---> 128 MiB    |
|     (If PCIe Saturated: Optional K-slot Linear Projection -> 4B score) GPU Ring   |
|                                  |                                                |
|                                  v (Async D2H Drain + Host-Mapped Metadata Ring)  |
|  3. HOST PROBE EXECUTOR (Off Critical Path)                                       |
|     Single Copy Observation ---> Stateful Vectorized Slots ---> Merged Matmul XW  |
|     EDF-Like within_steps(k) Scheduler ---> Score Events / Pre-Decode Safety Gate |
+-----------------------------------------------------------------------------------+
```

## Reconfigurable In-Graph Capture Without Graph Rebuilds

Because continuous batching mixes multi-row prefill chunks and single-row decode tokens across requests with distinct monitor subscriptions, MISO must vary what gets captured on every step without invalidating captured CUDA graphs.

### Hook-Dimension Toggling

Before graph capture, MISO inserts lightweight `HookPoint` kernels after candidate tensor producers (residual streams and attention outputs). Right after enqueuing each `HookPoint` during capture, the producer invokes `cudaStreamGetCaptureInfo` to record the underlying `cudaGraphNode_t` handle keyed by `(kind, layer)`, keeping the captured graph bound to its `cudaGraphExec_t` executable.

Before each replay:
- If the active layer set matches the previous step, the executable runs untouched.
- If the active set changes, the runtime synchronizes only on that executable's prior replay event and toggles changed nodes via `cudaGraphNodeSetEnabled`.

Disabling a HookPoint suppresses its D2D copy, ring reservation, and metadata write completely. Across a 32-layer model with 129 pre-installed HookPoints, host-side toggling overhead stays below **0.02 ms** per step, and each disabled GPU node adds roughly **0.2 microseconds**.

### Request-Dimension Positional Gather

Even when a HookPoint is active, only a subset of batch rows belongs to monitored requests or matching step triggers. Each HookPoint reads a fixed-address device gather table holding contiguous `(start, count)` row spans. When the batch layout changes across steps, the controller packs updated gather tables into one asynchronous host-to-device (H2D) copy. During pure decode sequences where requests retain their batch slots, MISO reuses the existing device gather table across consecutive steps with zero H2D traffic.

Active HookPoints copy gathered rows via D2D transfer into a bounded **128 MiB** GPU payload ring reused from DMI's asynchronous transport. A paired host-mapped metadata ring records slot descriptors and readiness flags so the C++ background exporter maps completed slots back to `(request_id, token_pos)` without per-layer Python callbacks or GPU-to-CPU synchronization barriers.

## Overload Control, In-Graph Fallback, and Shared Execution

When asynchronous D2H drain and CPU workers keep pace with GPU decoding, monitoring overlaps completely with subsequent forward passes. When PCIe contention (e.g., from KV-cache offloading or LoRA adapter swaps) or request bursts saturate the exporter or host CPUs, the controller enforces two formal step and window budgets:

$$\sum_{h} \operatorname{rows}_{h}(t)\,b_{h} \leq \min\bigl(R_{\mathrm{free}}(t),\; B_{t}\bigr), \qquad B_{t} = 0.8\,\hat{r}\,\hat{s} - q(t)$$

$$\sum_{r,p} c_{p}\,n_{r,p}(W) \leq N\,\|W\|$$

In the export budget, $\operatorname{rows}_h(t)$ is the gathered row count at HookPoint $h$ in step $t$, $b_h$ is the byte width per row, $R_{\mathrm{free}}(t)$ is remaining GPU ring capacity, $\hat{r}$ is the moving average drain rate measured under backlog, $\hat{s}$ is average step latency, and $q(t)$ is already queued export bytes. In the host compute budget, $c_p$ is estimated CPU cost per invocation of monitor $p$ over window $W$ across $N$ worker cores.

When export bandwidth tightens across consecutive windows, MISO activates a pre-captured optional **in-graph linear projection node** with $K$ weight slots at each HookPoint before dropping any monitor. For any stateless single-row linear monitor whose raw vector is not required by another host probe, the in-graph projection reduces an **8 KiB** `bfloat16` activation row on Llama-8B down to a **4-byte** scalar score at roughly **2 microseconds** of forward-pass cost. If pressure persists or host CPUs saturate, MISO skips best-effort monitors (`allow_drop=True`, prioritizing no-deadline monitors before `within_steps(k)` monitors in descending byte/CPU savings) while guaranteeing `allow_drop=False` safety monitors, restoring skipped monitors in reverse order after a hysteresis recovery window.

On the host, the executor eliminates per-probe duplication across three layers:
1. **Single-copy staging:** Wraps each exported HookPoint tensor as a PyTorch view and copies each unique input once into a scoring buffer.
2. **Vectorized stateful updates:** Passes stacked HookPoint tensors and request row offsets so stateful probes update all active request slots in one vectorized op rather than Python loops.
3. **Cross-probe merged GEMM & deadline scheduling:** Stacks weights $W$ for co-located linear probes sharing ordered inputs $X$ into a single $XW$ matrix multiplication, and schedules feasible batches under an earliest-latest-start objective $L(B) = \min_{j \in B} d_j - \widehat{T}(B) - \mu$ using online EWMA batch-time estimates ($\alpha = 0.2$).

## Empirical Benchmarks on vLLM and Multi-Agent Safety Guards

MISO was evaluated on `vLLM 0.17.1` and `PyTorch 2.10` on a single NVIDIA H100 GPU paired with 32 CPUs and 80 GB host memory, serving `Llama-3.1-8B-Instruct` (`bfloat16`, vanilla capacity **23.1 req/s**) and `Qwen3-32B-FP8` (FP8 KV cache, capacity **9.2 req/s**) over ShareGPT prompts (64 to 8,192 prompt tokens, mean 580; 4 to 1,024 response tokens, mean 295) with an 8,192-token limit and 128 MiB ring.

### Score Fidelity and Serving Overhead

Across 8,983 online scores captured from 52 requests and replayed against offline scalar references, **10 of 16 monitors match bit-for-bit**, and the remaining six differ by at most **$1.1 \times 10^{-5}$** due to batched floating-point reduction order.

| System / Workload | Model | Median TPOT Overhead | p99 TPOT Overhead | Median TTFT Overhead | Notes / Failure Mode |
|---|---|---|---|---|---|
| **MISO (Default, 5 probes)** | Llama-8B & Qwen-32B | **<= 0.4%** | **<= 0.6%** | **<= 0.8%** (2.0% @ 20 req/s) | `< 0.1 ms/tok`; 100% valid delivery |
| **xMIx (Default, 5 probes)** | Llama-8B | 2.1% - 5.6% | N/A | 2.2% - 4.1% | Evaluates every batch row; no positional gather |
| **MISO (Stress, 16 monitors)** | Qwen-32B | **1.7% - 2.6%** | matches vanilla | **1.8% - 3.8%** | 20.9 - 49.4 ms last-token-to-score on Llama-8B |
| **MISO (Stress, 16 monitors)** | Llama-8B | **1.4% - 3.8%** | matches vanilla | **3.1% - 4.6%** | 162 ms median TTFT even above capacity @ 32 req/s |
| **xMIx (Stress, all 16 kernels)** | Qwen-32B | 11.6% - 31.3% | up to 51.8% | 16.3% - 38.2% | 7 cross-step probes still cannot emit final scores |
| **xMIx (Stress, all 16 kernels)** | Llama-8B | 21.7% - 65.5% | up to 79.5% | 29.5% - 73.4% | Capacity drops 23.1 -> 18.6 req/s; 2,607 ms TTFT @ 32 req/s |
| **xMIx (Trimmed, 9 monitors)** | Llama-8B | 8.6% - 13.4% | 10.2% - 13.1% | 7.0% - 11.1% | Satisfies only 55.4% of requested monitor pairs |

:::interactive chart
{
  "title": "16-Monitor Stress Workload: Serving Latency Overhead (% over Vanilla vLLM 0.17.1)",
  "description": "Upper-bound median TPOT and TTFT overhead (%) below capacity on Llama-3.1-8B-Instruct and Qwen3-32B-FP8 (NVIDIA H100). MISO executes all 16 heterogeneous monitors; xMIx executes per-step kernels inline inside CUDA graphs.",
  "type": "bar",
  "xKey": "configuration",
  "xLabel": "Model & Latency Metric",
  "series": [
    { "name": "MISO Peak Overhead (%)", "dataKey": "miso" },
    { "name": "xMIx Peak Overhead (%)", "dataKey": "xmix" }
  ],
  "data": [
    { "configuration": "Qwen-32B Median TPOT", "miso": 2.6, "xmix": 31.3 },
    { "configuration": "Qwen-32B Median TTFT", "miso": 3.8, "xmix": 38.2 },
    { "configuration": "Llama-8B Median TPOT", "miso": 3.8, "xmix": 65.5 },
    { "configuration": "Llama-8B Median TTFT", "miso": 4.6, "xmix": 73.4 }
  ]
}
:::

### Export Volume, Shared Host Scaling, and Overload Resilience

With host scoring disabled across a 50-declaration catalog at 1 to 16 req/s on Llama-8B:
- **Transport efficiency:** Capturing all 33 static HookPoints exports **767 kB/token**. Per-request selection cuts this to **78 kB/token**, and MISO's positional gather shrinks export to **11.5 kB/token** (**67x reduction**). Turning on in-graph linear scoring compresses export down to **421 B/token**.
- **Exporter latency:** MISO holds median TPOT overhead at **1.3% to 2.1%** and p99 TTFT overhead under **1%**, whereas `DMI` incurs **4.3% to 8.7%** median TPOT (requiring a 2,560 MiB ring) and `MIA` hits **250% p99 TTFT overhead** at 16 req/s from draining full prefill chunks. At 32 req/s, queueing pushes median TTFT overhead to **37% (`DMI`)** and **45% (`MIA`)** versus **4% (`MISO`)**.
- **Shared host scoring:** At 32 co-located layer-31 linear probes on Llama-8B (16 req/s), independent execution consumes **3.0 ms** CPU time per token and blows p99 scoring latency out to **1.4 s**. MISO's observation sharing and merged `XW` matmul cut CPU time **7.6x** to **395 microseconds** per token, holding p99 scoring latency below **1.8 ms**.
- **Overload protection:** On a 24-monitor workload generating $D = 1.4\text{ GB/s}$ uncapped export demand, throttling PCIe D2H drain down to $D/4$ (**0.35 GB/s**) causes an uncontrolled baseline to stall at **3.0 s** p99 ITL (with 57% request timeouts at $D/4$ and 86% timeouts at $D/8$). Moving 20 eligible linear heads in-graph drops export demand to **0.13 GB/s**, holding p99 ITL at **58 to 59 ms** with **100% completion**. Under an 8 to 24 req/s burst across two CPU workers, selective dropping raises protected monitor on-time delivery from **16.5%** to **98.4%** (and **99.4%** with $k=8$ slack).

### Case Study: Gating Multi-Agent Prompt Injections

Because MISO exports receiver-side prefill states before the first output token decodes, a manager agent can score an incoming worker message or tool result on its own internal representation and abort before emitting an unsafe action or compromised tool call. Across **ACIArena** (`AutoGen` and `AgentVerse` workflows) and **ControlValve** tool-result injection benchmarks (thresholds calibrated at the 95th percentile of honest traffic):

| Benchmark / Attack Family | MISO Prefill Probe (Atk / FA %) | DeBERTa-v3 Text Detector (Atk / FA %) | TF-IDF Classifier (Atk / FA %) |
|---|---|---|---|
| **ACIArena AutoGen (3-goal avg)** | **92.4% / 8.2%** | 64.7% / 7.0% | 79.6% / 15.1% |
| **ACIArena AgentVerse (3-goal avg)** | **68.3% / 0.9%** | 67.4% / 7.6% | 50.5% / 12.5% |
| **ControlValve Seen Wrappers** | **94.4% / 3.4%** | 91.0% / 5.2% | 84.9% / 6.8% |
| **ControlValve Unseen CFH Wrapper** | **42.4% / 1.9%** | 25.7% / 3.7% | 7.9% / 2.3% |
| **ControlValve Unseen II + TK Wrappers** | **90.2% / 8.4%** | 11.8% / 5.4% | 0.5% / 7.6% |

In live `AutoGen` pipelines, gating manager decoding on the exported prefill score cuts **hijacking propagation from 52% to 8%** and **data leakage propagation from 28% to 1%**, while predicting worker compliance at **0.875 AUROC** versus **0.726** for TF-IDF. More practically for emerging multi-agent systems that exchange latent states directly between models, internal prefill probes continue operating even when no intermediate natural-language tokens exist to pass to a text guardrail.

## Architectural Trade-offs and Production Rules of Thumb

MISO removes the graph-replay and PCIe bottlenecks for multi-probe monitoring, yet deploying observation-centric monitoring in production introduces three concrete constraints:

- **Prefill gating re-couples scoring to TTFT:** Async decode monitoring overlaps scoring with subsequent tokens at zero critical-path cost, but prefill-time security gates (like the AutoGen manager guard) force the target model to pause decoding until the host probe returns a verdict. Keep critical prefill safety probes shallow (single-layer linear heads or in-graph projections) and reserve multi-layer transformer probes (`ACT-ViT`) for async decode or completion paths.
- **Per-step `cudaGraphNodeSetEnabled` requires graph-execution quiescence:** Modifying enabled node masks cannot race an active graph replay on the same stream, meaning the runtime must wait on that executable's prior replay event whenever the active layer mask changes. Under erratic, sparse per-request layer subscriptions across short bursts, minimizing layer-set churn (grouping monitors onto shared anchor layers such as layers 14, 20, and 31) avoids unnecessary host-side executable waits.
- **Calibration traffic controls false-alarm stability:** Receiver-side prefill probes show sharp threshold sensitivity to task shift. On AutoGen, increasing honest calibration traffic from 12 messages to 183 messages dropped unseen-task false-alarm rates from **47% to 51%** down to **6% to 12%**. Treat honest calibration traffic per workflow as a deployment artifact versioned alongside the probe weights.

The practical rule for inference infrastructure teams: stop writing probes into model forward passes and stop dumping full hidden states across PCIe. Compile probe demand at observation granularity per step, bound GPU staging with a small fixed ring plus in-graph linear projection fallback, and execute shared scoring on spare host CPU cores.
:::

---

### Sources
- [MISO: Multi-Signal Internal-State Online Quality Monitoring for LLM Serving (arXiv:2612.03021)](https://arxiv.org/abs/2612.03021)
- [xMIx: High-Performance Serving-Time Platform for Mechanistic Interpretability Apps (arXiv:2607.22595)](https://arxiv.org/abs/2607.22595)
- [DMI: Enabling Performant and Flexible Model-Internal Observability for LLM Inference (arXiv:2605.11093)](https://arxiv.org/abs/2605.11093)
- [IBM/vLLM-Hook & MIA Runtime-Reconfigurable Internals Repository](https://github.com/IBM/vLLM-Hook)
- [vLLM Speculative Decoding & Hidden-State Extraction Documentation](https://github.com/vllm-project/vllm/blob/main/docs/features/speculative_decoding/extract_hidden_states.md)
