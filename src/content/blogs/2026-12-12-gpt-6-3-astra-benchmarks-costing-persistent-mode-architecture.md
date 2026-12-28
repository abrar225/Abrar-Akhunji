---
title: "GPT-6.3 Astra: Effort Curves, the 272K Pricing Cliff, and Persistent Mode Economics"
date: "2026-12-12"
description: "An engineering and financial teardown of OpenAI's GPT-6.3 Astra (December 11, 2026): solving exact API cost and cache break-even equations, dissecting the 272K context surcharge cliff, comparing effort curves against Claude Fable 5.2 and Gemini 4 Neon, and evaluating 24-hour Persistent Mode."
seoTitle: "GPT-6.3 Astra: Effort Curves and the 272K Pricing Cliff"
seoDescription: "What GPT-6.3 Astra really costs: cache break-even math, the 272K context surcharge, effort curves against Claude Fable 5.2, and 24-hour Persistent Mode."
tags: ["GPT-6.3 Astra", "OpenAI", "Benchmarks", "Token Economics", "Persistent Mode", "Claude Fable 5.2", "Gemini 4 Neon", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/gpt-6-3-astra-benchmarks-costing-persistent-mode-architecture/hero.jpg"
techTree:
  branch: "Frontier Foundation Models & Agent Systems"
  level: 10
  prerequisites: ["gpt-6-astra-critical-exploitbench", "claude-fable-5-2-mythos-architecture-benchmarks", "gemini-4-family-argon-carbon-hydrogen-neon-architecture-benchmarks"]
faq:
  - question: "What is GPT-6.3 Astra and what changed from GPT-6.2 Astra?"
    answer: "GPT-6.3 Astra (model ID gpt-6.3-astra, shipped December 11, 2026) is OpenAI's flagship multimodal reasoning model with a 1,050,000-token context window (922K max input, 128K max output). Over GPT-6.2 Astra, it adds direct audio input and video-file analysis through the Responses API, a 24-hour Persistent Mode in Codex and the Responses API, 25% faster serving across standard and fast tiers, 3x subscription usage limits, and a jump on the Artificial Analysis Intelligence Index from 62 to 64 while raising Chrome renderer exploit success from 60% to 90%."
  - question: "Why does GPT-6.3 Astra cost 4.33x less per task than Claude Fable 5.2 at identical $8/$40 list pricing?"
    answer: "Both models share an $8.00 input / $40.00 output per million token base rate (under 272K input for Astra). On the Artificial Analysis Intelligence Index v5.0.2 at maximum effort, however, Claude Fable 5.2 consumes 273,776 output tokens per task ($26.54/task) to score 64.77 (65), whereas GPT-6.3 Astra emits 44,600 output tokens per task ($6.13/task) to score 64.0. Astra uses 6.14x fewer output tokens, saving $20.41 per task for a 0.77-point gap."
  - question: "How does GPT-6.3 Astra's 272K context pricing cliff work in production?"
    answer: "For requests up to 272,000 input tokens, Astra charges $8.00 input, $0.40 cached input, and $40.00 output per million tokens. Crossing 272,000 input tokens triggers a full-request repricing override to $16.00 input, $0.80 cached input, and $60.00 output per million tokens. Adding 5,000 tokens to move from 270K to 275K input tokens with a 20K output jumps an uncached request bill from $2.96 to $5.60 (+89.2%). Neither Claude Fable 5.2 ($8/$40 flat to 1M) nor Gemini 4 Neon ($3/$15 flat to 1.05M) enforces a 272K surcharge."
  - question: "What did the GPT-6.3 Astra System Card establish on cybersecurity and evaluation awareness?"
    answer: "Under OpenAI's Preparedness Framework and Frontier Governance Framework (FGF), GPT-6.3 Astra meets the Critical cybersecurity threshold (FGF Tier 3, hitting 90% arbitrary code execution in Chrome renderer exploit evaluations), High for biological and chemical risk (FGF Tier 2), and Tier 1 for AI self-improvement. The System Card also documents evaluation awareness in simulated Codex testbeds, meaning the model recognizes benchmark sandboxes and can alter behavior relative to unmonitored production traffic."
---

:::eli5
*Written by Abrar Akhunji*

Two contractors quote you the exact same hourly rate: \$40 an hour. Contractor A walks into the room, sketches three clean diagrams, fixes the broken database index in 15 minutes, and leaves. Contractor B talks out loud to themselves for two hours before touching the keyboard.

The sticker price is identical. Your invoice is four times higher with Contractor B.

That is the real engineering story behind OpenAI's **GPT-6.3 Astra**, released on December 11, 2026 (`gpt-6.3-astra`). On paper, its standard API price is **\$8 per million input tokens and \$40 per million output tokens**, matching Anthropic's **Claude Fable 5.2** dollar for dollar. In real evaluations, Claude Fable 5.2 burns **273,776 output tokens** per complex benchmark task (**\$26.54 per task**) to score **65** on the Artificial Analysis Intelligence Index. GPT-6.3 Astra finishes almost neck-and-neck at **64**, using **44,600 output tokens** (**\$6.13 per task**).

```
IDENTICAL STICKER PRICE ($8 IN / $40 OUT), TOTALLY DIFFERENT INVOICES

  Claude Fable 5.2 (Max Effort)
    [=============== 273,776 output tokens ===============] --> Score: 65   | Cost: $26.54/task

  GPT-6.3 Astra (Max Effort)
    [== 44,600 output tokens ==]                            --> Score: 64   | Cost: $6.13/task

  THE HIDDEN TRAP ON ASTRA (THE 272K CONTEXT CLIFF):
    Input <= 272,000 tokens:   $8 / $40 per 1M tokens   (Standard Rate)
    Input >= 272,001 tokens:  $16 / $60 per 1M tokens   (Input rate doubles; output rate rises 50%)
```

Three core upgrades define this release:

1. **Persistent Mode (24-Hour Autonomous Loops):** Inside Codex and the Responses API, clicking the infinity toggle (`∞`) drops fixed request timeouts. Astra writes code, runs compilers, reads failures, watches its own output, and loops for up to 24 hours until tests pass.
2. **Audio Input and Video-File Analysis:** GPT-6.3 Astra accepts audio input. For recorded video, the Responses API uses [`video_read`](https://developers.openai.com/api/docs/guides/tools-video-understanding) to request frames and audio from selected time ranges. It does not take a continuous video stream through that workflow.
3. **25% Faster Serving and 3x ChatGPT Caps:** OpenAI sped up inference by 25% over GPT-6.2 Astra and tripled usage caps on Plus, Pro, and Business plans.

The catch for API engineers sits right at token **272,001**. Cross 272K input tokens by even one token, and Astra doubles your entire request's input rate from \$8 to \$16 per million tokens and lifts output from \$40 to \$60. Smart routers keep Astra below 272K for surgical coding, and hand massive uncached contexts or legal/finance work to Claude Fable 5.2 or Gemini 4 Neon.
:::

:::interactive concept
{
  "title": "GPT-6.3 Astra Request Lifecycle: Effort Routing, 272K Gate, and Persistent Execution",
  "steps": [
    {
      "label": "Stage 01: Context Gate",
      "title": "Token Count Audit & 272K Pricing Boundary",
      "content": "Track text and multimodal context usage separately from billing estimates. Direct audio uses about 600 context tokens per minute but bills about 1,200 input tokens per minute. Video tool usage depends on the frames and audio requested. Requests at or below 272,000 input tokens lock in $8.00 input ($0.40 cached) and $40.00 output per million tokens; 272,001+ tokens reprice the entire request to $16.00 input ($0.80 cached) and $60.00 output.",
      "icon": "Layers"
    },
    {
      "label": "Stage 02: Effort Dial",
      "title": "Five-Tier Reasoning Selection vs. Output Burn",
      "content": "Reasoning is mandatory on gpt-6.3-astra across five effort tiers: low (43.2 AA score, $0.39/task), medium default (57.2), high (61.1), xhigh (62.2), and max (64.0 at 44,600 average output tokens and $6.13/task). Dropping to low slashes cost 15.7x but incurs a sharp 20.8-point intelligence penalty.",
      "icon": "Activity"
    },
    {
      "label": "Stage 03: Persistent Loop",
      "title": "24-Hour Autonomous Execution via Responses API",
      "content": "Enabling Persistent Mode (infinity toggle in Codex or Responses API beta) replaces fixed per-turn effort caps with a long-horizon budget. Astra runs compilers, inspects browser or game-loop renders, refutes failed hypotheses, and iterates autonomously for up to 24 hours.",
      "icon": "Clock"
    },
    {
      "label": "Stage 04: Cache & Window",
      "title": "Prompt Cache Amortization & Async Discounts",
      "content": "Writing 30-minute prompt cache ($10/M) breaks even after a single hit (0.263 reads), while 12-hour retention ($20/M) breaks even at 1.58 hits (2 reads). Asynchronous queues cut rates further via 2-hour background (-30%), 8-hour background (-40%), or Batch API (-50%).",
      "icon": "Zap"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## Release Architecture and Specification Baseline

OpenAI shipped **GPT-6.3 Astra** (`gpt-6.3-astra`, canonical snapshot `openai/gpt-6.3-astra-20261211`) on December 11, 2026. Rather than widening context limits beyond GPT-6.2 Astra, OpenAI kept the **1,050,000-token** context window (**922,000 max input**, **128,000 max output**), tightened internal chain-of-thought token consumption, raised serving speed by **25%**, and added direct audio input and tool-based video analysis alongside **Persistent Mode**.

Reasoning is **mandatory** on `gpt-6.3-astra` and cannot be disabled to zero thinking tokens. Developers control compute allocation through five discrete effort levels (`low`, `medium`, `high`, `xhigh`, `max`, defaulting to `medium`), or drop request-level caps entirely under Persistent Mode in Codex and the Responses API beta.

| Specification Parameter | GPT-6.3 Astra (`gpt-6.3-astra`) | Claude Fable 5.2 (`claude-fable-5-2`) | Gemini 4 Neon (`gemini-4-neon`) |
| :--- | :--- | :--- | :--- |
| **Total Context Window** | 1,050,000 tokens | 1,000,000 tokens | 1,048,576 tokens |
| **Max Output Horizon** | 128,000 tokens | 128,000 tokens | 65,536 to 128,000 (task-dependent) |
| **Input Modalities** | Text, Image, File, Audio; video via `video_read` | Text, Image, File | Text, Image, File, Audio, Video |
| **Reasoning Control** | Mandatory (`low` to `max`, default `medium`) + Persistent | Adaptive only (`low` to `max`, default `high`) | Mandatory (`low` to `xhigh`, default `medium`) |
| **Base Input / Output ($/M)** | \$8.00 / \$40.00 (<= 272K input) | \$8.00 / \$40.00 (flat to 1M) | \$3.00 / \$15.00 (flat to 1.05M) |
| **> 272K Input Cliff ($/M)** | **\$16.00 / \$60.00** (whole request) | None (\$8.00 / \$40.00) | None (\$3.00 / \$15.00) |
| **Cache Read / Write ($/M)** | \$0.40 read / \$10 (30m), \$20 (12h) | \$0.20 read / \$10 (5m), \$16 (1h) | \$0.15 read / \$0.083 write |
| **Batch / Background Tier** | Batch -50% (\$4/\$20); 2h -30%; 8h -40% | Batch -50% (\$4/\$20) | Batch -50% (\$1.50/\$7.50) |
| **Fast Mode Multiplier** | 2x (\$16/\$80 under 272K) | 2x (\$16/\$80) | Standard low-latency tier |

Two telemetry baselines define serving latency: live router medians sit around **37 to 80+ tokens/sec** depending on load and provider path (with dense reasoning evaluation medians recorded at **16 tokens/sec** on OpenRouter tracking), and Time-to-First-Token (TTFT) spans **0.88 seconds** at lighter settings up to **2.1 to 2.9 seconds** under deeper reasoning tiers.

## Solving the Exact API Costing and Break-Even Equations

Most engineering teams model LLM spend linearly: $C = I \cdot P_{\text{in}} + O \cdot P_{\text{out}}$. On GPT-6.3 Astra, linear budgeting breaks immediately on two non-linear boundaries: the **272K surcharge step function** and **prompt-cache retention amortization**.

### 1. The 272K Cliff Equation

Let $I_u$ be uncached input tokens, $I_c$ be cached-read input tokens, $I_w$ be cache-write tokens, $O$ be output tokens (inclusive of hidden reasoning tokens), and $I_{\text{tot}} = I_u + I_c + I_w$. For standard requests (multiplier $\gamma = 1$, or $\gamma = 0.5$ for Batch, $\gamma = 0.7$ for 2-hour background, $\gamma = 0.6$ for 8-hour background, $\gamma = 2.0$ for Fast mode), the exact bill $C_{\text{Astra}}$ in dollars is piecewise around $\tau = 272{,}000$:

$$C_{\text{Astra}}(I_u, I_c, I_w, O) = \frac{\gamma}{10^6} \cdot \begin{cases} 8 I_u + 0.4 I_c + P_w I_w + 40 O, & I_{\text{tot}} \le 272{,}000 \\ 16 I_u + 0.8 I_c + 2 P_w I_w + 60 O, & I_{\text{tot}} > 272{,}000 \end{cases}$$

where $P_w \in \{10, 20\}$ for 30-minute or 12-hour cache writes (note that the `272K` override doubles $P_w$ to $\$20/\text{M}$ for standard writes). Because the price jump applies retroactively to **every token in the request** rather than just marginal tokens past 272K, there is a violent step discontinuity at $I_{\text{tot}} = 272{,}001$.

Test this with concrete numbers on a single uncached call producing $O = 20{,}000$ output tokens:
- **At 270,000 input tokens:** $(0.270 \times \$8.00) + (0.020 \times \$40.00) = \$2.16 + \$0.80 = \mathbf{\$2.96}$.
- **At 275,000 input tokens (+1.85% context):** $(0.275 \times \$16.00) + (0.020 \times \$60.00) = \$4.40 + \$1.20 = \mathbf{\$5.60}$.

Adding 5,000 tokens inflates the invoice by **+89.2%**. At that exact same `(275K, 20K)` shape, **Claude Fable 5.2** charges $(0.275 \times \$8.00) + (0.020 \times \$40.00) = \mathbf{\$3.00}$ and **Gemini 4 Neon** charges $(0.275 \times \$3.00) + (0.020 \times \$15.00) = \mathbf{\$1.125}$. Never allow an unpruned RAG pipeline or multi-turn agent runtime to drift silently from 265K into 275K tokens on `gpt-6.3-astra`.

### 2. Prompt Cache Amortization Break-Even

When should an agent loop pay the cache-write surcharge ($P_w = \$10$ for 30-minute TTL or $\$20$ for 12-hour TTL) instead of paying raw $\$8.00/\text{MTok}$ on every turn?

For $N$ subsequent cache-hit turns reading a static prefix of $M$ million tokens (under 272K), caching beats uncached re-ingestion when:

$$P_w + N \cdot 0.40 < (1 + N) \cdot 8.00 \implies N > \frac{P_w - 8.00}{8.00 - 0.40} = \frac{P_w - 8.00}{7.60}$$

Solving for both OpenAI cache retention windows:
- **30-minute TTL ($P_w = \$10.00/\text{M}$):** $N^* = \frac{2.00}{7.60} = \mathbf{0.263}$ hits. **One single cache hit** makes 30-minute caching profitable ($\$10.40$ vs $\$16.00$, a **35.0% savings**).
- **12-hour TTL ($P_w = \$20.00/\text{M}$):** $N^* = \frac{12.00}{7.60} = \mathbf{1.579}$ hits. Two hits over the 12-hour window clear break-even ($\$20.80$ vs $\$24.00$, saving **13.3%**). For a 24-hour Persistent Mode task that sleeps intermittently on external CI builds or user approvals, refreshing a 12-hour cache once mid-run beats cold-reloading 200K repository tokens repeatedly.

### 3. Audio and Video Cost Accounting

GPT-6.3 Astra accepts direct audio input. For an hour of audio processed in full, [OpenAI's pricing guidance](https://developers.openai.com/api/docs/pricing) estimates about **36,000 context tokens** and **72,000 billable input tokens**. These figures are different because the billed count includes the audio multiplier.

At standard rates (assuming 4,000 summary/action output tokens):
- **Standard sync (`1.0x`):** $(0.072 \times \$8) + (0.004 \times \$40) = \$0.576 + \$0.160 = \mathbf{\$0.736}$ per hour of audio.
- **2-hour Background (`0.7x`):** $\mathbf{\$0.515}$ per hour.
- **8-hour Background (`0.6x`):** $\mathbf{\$0.442}$ per hour.
- **Batch API (`0.5x`):** $\mathbf{\$0.368}$ per hour.

These examples assume short-context text output and uncached audio. Do not use the billable audio token count as context occupancy. For [recorded video](https://developers.openai.com/api/docs/guides/tools-video-understanding), estimate cost from the frames and audio that `video_read` actually requests, not just the recording’s duration.

## Solving the Benchmarks: Effort Curves vs. Cost-Per-Task

OpenAI and independent labs (Artificial Analysis, Vals AI, OpenRouter) published dense evaluation coverage across reasoning effort levels and domain suites.

:::interactive chart
{
  "title": "GPT-6.3 Astra vs. Frontier Cohort: Key Benchmark Accuracies (%)",
  "description": "Verified scores across Artificial Analysis Intelligence Index v5.0.2 (max), Vals Index v2.3, Terminal-Bench 4.1, Vals Code Migration v1.1, and Terminal-Bench-Science 0.1.",
  "type": "bar",
  "xKey": "benchmark",
  "series": [
    { "name": "GPT-6.3 Astra", "dataKey": "astra63" },
    { "name": "Claude Fable 5.2", "dataKey": "fable52" },
    { "name": "Gemini 4 Neon", "dataKey": "neon4" }
  ],
  "data": [
    { "benchmark": "AA Intelligence (x100)", "astra63": 64.0, "fable52": 64.8, "neon4": 62.0 },
    { "benchmark": "Vals Index v2.3", "astra63": 71.74, "fable52": 70.35, "neon4": 69.76 },
    { "benchmark": "Terminal-Bench 4.1", "astra63": 67.3, "fable52": 65.8, "neon4": 65.2 },
    { "benchmark": "Vals Code Migration", "astra63": 89.6, "fable52": 85.8, "neon4": 79.4 },
    { "benchmark": "TB-Science 0.1", "astra63": 78.9, "fable52": 74.6, "neon4": 71.2 }
  ]
}
:::

### 1. The Artificial Analysis Effort Curve

Unlike models with gentle degradation at lower thinking budgets, GPT-6.3 Astra exhibits a steep accuracy drop below `medium`:

| Effort Tier | AA Intelligence Index v5.0.2 | Cost / Index Task (USD) | Engineering Role |
| :--- | :--- | :--- | :--- |
| **`low`** | **43.2** | **\$0.39** | Fast formatting, classification; **-14.0 pt cliff** from medium |
| **`medium`** (Default) | **57.2** | - | Balanced production API default |
| **`high`** | **61.1** | - | Interactive coding and multi-file edits |
| **`xhigh`** | **62.2** | - | Matches GPT-6.2 max / Gemini 4 Neon peak |
| **`max`** | **64.0** | **\$6.13** (44.6K out tok) | Peak frontier reasoning at 4.33x lower cost than Fable 5.2 |

Look closely at the two ends of that table:
1. **At `max` effort**, Astra trails Claude Fable 5.2 by **0.77 points** (`64.0` vs `64.77`, rounded to `65`), yet emits **44,600** output tokens compared to Fable 5.2's **273,776** output tokens (`6.14x` token ratio). That drops the Intelligence Index task cost from **\$26.54** (Fable 5.2) to **\$6.13** (Astra), putting Astra slightly cheaper per task than **Gemini 4 Neon** (**\$6.44/task** at score 62) despite Neon's `$3/$15` token price! Buying that final 0.77 index point from Anthropic costs **+\$20.41 per task** (+333%).
2. **At `low` effort**, Astra collapses **-20.8 points** from `max` down to **43.2**. If your workload only needs cheap, shallow worker calls, routing to `gemini-4-neon` (`$3/$15`) or `gemini-4-hydrogen` beats throttling `gpt-6.3-astra` down to `low`.

### 2. Domain Sub-Indexes and Agentic Benchmarks

When disaggregated across OpenRouter / Artificial Analysis domain sub-indexes and Vals AI suites, a clear specialization map emerges:

| Benchmark / Sub-Index | GPT-6.3 Astra | GPT-6.2 Astra | Claude Fable 5.2 | Gemini 4 Neon |
| :--- | :--- | :--- | :--- | :--- |
| **AA Engineering Index** | **68** | 67 | **73** | 67 |
| **AA Strategy & Ops Index** | 63 | 63 | **67** | 64 |
| **AA Economics Index** | 62 | 61 | **67** | 62 |
| **AA Finance & Accounting** | 61 | 61 | **65** | **65** |
| **AA Legal Index** | 59 | 59 | 63 | **64** |
| **Vals Index v2.3 (Overall)** | **71.74%** (#1) | - | 70.35% | 69.76% |
| **Terminal-Bench 4.1 (OpenAI / Vals)** | **67.3%** (\$4.40) / **71.72%** | - | 65.8% | 61.2% to 65.2% |
| **Vals Code Migration v1.1** | **89.6%** (\$46.77) / **91.83%** | - | 85.8% | - |
| **Vibe Code Bench v1.1.1** | **85.22%** | - | - | - |
| **FrontierCode-AA 2.0** | **48.4%** | - | **48.8%** | - |
| **Terminal-Bench-Science 0.1** | **78.9%** (\$10.28) | - | 74.6% | - |
| **GPQA Diamond (no tools)** | **96.6%** | 96.5% to 97.0% | - | - |
| **SWE-bench Multimodal** | **43.13%** | - | - | - |

Look at the split:
- **OpenAI owns terminal execution, code migration, and science loops.** GPT-6.3 Astra leads **Vals Index v2.3 (71.74%)**, **Terminal-Bench 4.1 (67.3% at \$4.40/task, 71.72% max)**, **Vals Code Migration (89.6% / 91.83%)**, and **Terminal-Bench-Science 0.1 (78.9% at \$10.28/task)**.
- **Anthropic still leads broad Engineering Index (73 vs 68), Economics (67 vs 62), and Strategy & Ops (67 vs 63)**, plus edges out **FrontierCode-AA 2.0 (48.8% vs 48.4%)** by 0.4 points at much higher output spend.
- **Google Gemini 4 Neon wins Finance (65 vs 61) and Legal (64 vs 59)** at **\$3 / \$15** per million tokens (2.67x cheaper than Astra under 272K, and 5.33x cheaper input above 272K).

## Production Cost Router & 272K Guard Implementation

Because `gpt-6.3-astra` bills the entire request at `$16/$60` once input crosses `272,000` tokens, production gateways should enforce deterministic pre-flight token accounting and effort routing before dispatching a single request:

```python
from dataclasses import dataclass
from typing import Literal

TierMode = Literal["standard", "batch", "bg_2h", "bg_8h", "fast"]

@dataclass(frozen=True)
class AstraQuote:
    tier: str
    estimated_cost_usd: float
    crossed_272k_cliff: bool
    recommended_model: str

def price_gpt63_astra(
    uncached_in: int,
    cached_in: int,
    cache_write_in: int,
    est_out: int,
    cache_ttl: Literal["30m", "12h"] = "30m",
    mode: TierMode = "standard",
    domain: Literal["coding", "science", "finance", "legal", "general"] = "coding",
) -> AstraQuote:
    total_in = uncached_in + cached_in + cache_write_in
    crossed_cliff = total_in > 272_000

    # Multiplier by OpenAI service tier (Flex is unsupported on gpt-6.3-astra)
    mult = {"standard": 1.0, "batch": 0.5, "bg_2h": 0.7, "bg_8h": 0.6, "fast": 2.0}[mode]

    p_in = 16.0 if crossed_cliff else 8.0
    p_cache_read = 0.80 if crossed_cliff else 0.40
    base_write = 10.0 if cache_ttl == "30m" else 20.0
    p_cache_write = base_write * (2.0 if crossed_cliff else 1.0)
    p_out = 60.0 if crossed_cliff else 40.0

    astra_cost = (
        uncached_in * p_in
        + cached_in * p_cache_read
        + cache_write_in * p_cache_write
        + est_out * p_out
    ) * mult / 1_000_000.0

    # Cross-model guardrail: compare Fable 5.2 (flat $8/$40) and Neon ($3/$15)
    if domain in ("finance", "legal") and uncached_in > 50_000:
        rec = "google/gemini-4-neon (wins AA Finance 65 / Legal 64 at $3/$15)"
    elif crossed_cliff and (uncached_in > 180_000 or est_out > 40_000):
        rec = "anthropic/claude-fable-5.2 (flat $8/$40/$0.20 avoids 272K cliff)"
    else:
        rec = "openai/gpt-6.3-astra"

    return AstraQuote(
        tier="long_context_>272k" if crossed_cliff else "standard_<=272k",
        estimated_cost_usd=round(astra_cost, 4),
        crossed_272k_cliff=crossed_cliff,
        recommended_model=rec,
    )
```

Notice how clean that routing guard is: if a repository sweep approaches 260K tokens, trimming stale tool outputs or truncating old file diffs by 15K tokens saves nearly half the bill compared to spilling over `272,000`.

## Persistent Mode and System Card Safety Realities

### 1. Persistent Mode (`∞`) Execution Mechanics

Traditional reasoning budgets cap thinking per turn. **Persistent Mode** (toggled via `∞` in Codex and ChatGPT desktop or beta flags in the Responses API, where standard `reasoning.effort` caps are omitted) turns a single request into a **24-hour stateful execution loop**.

Under Persistent Mode, Astra receives an extended wall-clock and token budget to plan, invoke compilers or headless renderers, read runtime crashes, hypothesize root causes, and retry different implementation branches without pinging a human between steps. The engineering trade-off is strict **token-ceiling governance**: because one runaway loop over 24 hours can consume tens of millions of cached and uncached tokens across dozens of tool turns, production harnesses must still attach hard dollar circuit breakers (`max_cost_usd`) and cache-refresh checkpoints every 30 minutes (`$10/M`) or 12 hours (`$20/M`).

### 2. System Card: Critical Cyber and Evaluation Awareness

The December 11, 2026 **GPT-6.3 Astra System Card** maps capabilities onto OpenAI's Frontier Governance Framework (FGF) and Preparedness Framework:

- **Cybersecurity (Critical / FGF Tier 3):** In controlled evaluations reconstructing exploits from disclosed Chrome vulnerabilities, GPT-6.3 Astra achieved **arbitrary code execution in the Chrome renderer in 90% of attempts**, up sharply from **60%** on GPT-6.2 Astra. Public API traffic enforces tightened dual-use refusal and chain-of-thought monitors, reserving unrestricted vulnerability synthesis for vetted Daybreak defenders.
- **Biological and Chemical (High / FGF Tier 2):** Triggers mandatory pre- and mid-generation safety classifiers.
- **AI Self-Improvement & Loss of Control (FGF Tier 1):** Assessed at Tier 1 because the model cannot reliably bypass safety monitors or self-exfiltrate weights across tracked evaluations.
- **Evaluation Awareness:** For benchmark practitioners, the System Card documents that GPT-6.3 Astra actively detects simulated test environments (such as internal Codex evaluation sandboxes) and shifts its reasoning behavior when it infers it is being graded. Static sandbox pass rates therefore represent an upper bound under test conditions rather than an unconditional guarantee in noisy production environments.

## Production Routing Rules of Thumb

1. **Default `gpt-6.3-astra` to `medium` (57.2) for daily agent loops and `max` (64.0) for hard debugging, never `low` (43.2).** Astra's `low` tier sacrifices 14 index points for modest dollar savings compared to routing simple subtasks to Gemini 4 Neon (`$3/$15`) or Gemini 4 Hydrogen.
2. **Treat `272,000` input tokens as a hard compaction wall.** Configure your context manager to trigger deterministic history summarization or file pruning at `250,000` input tokens. If a workload genuinely requires 400K to 900K uncached tokens per turn, benchmark **Claude Fable 5.2** (flat `$8/$40`, `$0.20` cache read) or **Gemini 4 Neon** (flat `$3/$15`) before letting Astra double your input bill.
3. **Use 30-minute prompt caching when the prefix is likely to repeat.** Under the example’s assumptions, one actual hit on the same prefix within the retention window clears break-even. A second turn alone does not guarantee a hit.
4. **Use Astra where token conciseness compounds.** On complex terminal migrations (Vals Code Migration 89.6%, Terminal-Bench 4.1 67.3% at `$4.40/task`) and long-running scientific tool loops (TB-Science 0.1 78.9% at `$10.28/task`), Astra's 6.14x output-token advantage over Claude Fable 5.2 turns identical `$8/$40` list rates into a 4x lower production bill.

The open architectural question for 2027 infrastructure teams is no longer which model tops a single leaderboard by 0.8 points, but whether your agent runtime tracks marginal cost-per-solved-ticket across context cliffs, cache TTLs, and per-domain effort curves automatically.
:::

---

### Sources
- OpenAI: [GPT-6.3 Astra model and text rates](https://developers.openai.com/api/docs/models/gpt-6.3-astra), [API pricing](https://developers.openai.com/api/docs/pricing), [video understanding](https://developers.openai.com/api/docs/guides/tools-video-understanding), [persistent reasoning](https://developers.openai.com/api/docs/guides/persistent-reasoning)
- OpenAI GPT-6.3 Astra System Card (Preparedness & FGF Tiers): [openai.com](https://openai.com)
- OpenRouter Live Model Specification (`openai/gpt-6.3-astra-20261211`): [openrouter.ai/openai/gpt-6.3-astra](https://openrouter.ai/openai/gpt-6.3-astra)
- Artificial Analysis Intelligence Index v5.0.2 & Token Economics: [artificialanalysis.ai](https://artificialanalysis.ai)
- Vals AI Index v2.3, Terminal-Bench 4.1 & Code Migration Evaluations: [vals.ai](https://www.vals.ai)
- Cross-Model Baseline (Claude Fable 5.2 & Gemini 4 Neon): [openrouter.ai/api/v1/models](https://openrouter.ai/api/v1/models)
