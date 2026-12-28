---
title: "Claude Opus 5.6 and Sonnet 5.6: Exact Plan Access, Official Benchmarks, Pricing, and API Migration Guide"
date: "2026-12-23"
description: "Complete guide and engineering teardown of Anthropic's Claude Opus 5.6 and Claude Sonnet 5.6 (launched December 21, 2026): official comparison videos, all three HTML benchmark tables, exact Free/Pro/Max/Ultra/Team/Enterprise access, holiday 2x limits, API pricing, safeguards, and breaking migration changes."
seoTitle: "Claude Opus 5.6 and Sonnet 5.6: Benchmarks and Pricing"
seoDescription: "Claude Opus 5.6 and Sonnet 5.6 explained: official benchmarks, plan access from Free to Enterprise, API pricing, safeguards and breaking migration changes."
tags: ["Claude Opus 5.6", "Claude Sonnet 5.6", "Anthropic", "Benchmarks", "Agentic AI", "LLM API", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/claude-opus-5-6-sonnet-5-6/hero.jpg"
techTree:
  branch: "LLMs"
  level: 10
  prerequisites: ["claude-opus-5-5-architecture-benchmarks-migration", "claude-fable-5-2-mythos-architecture-benchmarks", "claude-haiku-5-5-architecture-subagent-swarms-benchmarks"]
faq:
  - question: "Which Claude plans include Opus 5.6 and Sonnet 5.6, and how much do they cost?"
    answer: "Free ($0) accounts get Claude Sonnet 5.6 as the default model (plus Haiku), with no access to Opus 5.6, Claude Code, Claude Duet, or Claude 3D Builds. Both Opus 5.6 and Sonnet 5.6 are included on Pro ($17/mo billed annually at $200/yr, or $20/mo monthly), Max ($100/mo, 5x Pro usage plus $100/mo API credits), Ultra ($200/mo, no 5-hour limit on verified accounts, 10x Pro weekly usage plus $200/mo API credits), Team (Standard $20/seat/mo annual or $25 monthly; Premium $100/seat/mo annual or $125 monthly), and Enterprise ($20/seat/mo annual with 20-seat minimum plus API-rate usage). Eligible paid accounts created before December 21, 2026 at 10 a.m. PT also receive up to 2x usage limits through January 3, 2027 at 4 p.m. PT."
  - question: "How much do claude-opus-5-6 and claude-sonnet-5-6 cost on the API?"
    answer: "Both models keep the exact per-token pricing of the 5.5 generation. Claude Opus 5.6 costs $4 per 1M input tokens, $20 per 1M output tokens, $5 per 1M for 5-minute cache writes, $8 per 1M for 1-hour cache writes, and $0.20 per 1M for cache reads. Claude Sonnet 5.6 costs $2 per 1M input tokens, $10 per 1M output tokens, $2.50/$4 for cache writes, and $0.10 per 1M for cache reads. Batch processing cuts prices by 50%. Opus 5.6 Fast mode (up to 2.5x speed, currently on Google Cloud only) costs $8 input and $40 output per 1M tokens. US-only inference carries a 1.1x multiplier."
  - question: "What breaks when migrating API code from Opus 5.5 or Sonnet 5.5 to 5.6?"
    answer: "Both models make adaptive thinking mandatory (disabling it or passing thinking budgets returns HTTP 400), enforce append-only prefix checks on returned thinking blocks, reject sampling parameters (temperature, top_p, top_k) and assistant prefill, reject nonstandard JSON Schema keywords like nullable, add the schema_enforcement_failed stop reason, require computer_toolset_20260801 instead of computer_20251124 on Bedrock, validate MCP server names strictly (rejecting colons like localhost:8080), and drop the extended batch output beta header. Opus 5.6 also requires 30-day data retention unless the organization qualifies for ZDR/EFS, and Sonnet 5.6 lowers default effort from high to medium."
  - question: "Why does Opus 5.6 have stronger safeguards and automatic fallback routing?"
    answer: "Anthropic determined that Opus 5.6 crosses the CB-2 biological capability threshold under its Responsible Scaling Policy, so launch was held until stronger safeguards were ready. In testing across Claude and Claude Code sessions, biology and cybersecurity classifiers each trigger under 0.5% of the time, while cryptanalysis, LLM pretraining research (Opus 5.6 only), and harmful images each trigger under 0.1%. Eligible API requests that hit bio, cyber, cryptanalysis, or frontier_llm refusals can fall back automatically to older models such as Opus 5, Opus 5.5, Sonnet 5, or Sonnet 5.5, while verified defense and life-sciences teams can apply for reduced false positives."
---

:::eli5
*Written by Abrar Akhunji*

Anthropic shipped **Claude Opus 5.6** (`claude-opus-5-6`) and **Claude Sonnet 5.6** (`claude-sonnet-5-6`) on **December 21, 2026**. Same sticker price as 5.5. Higher scores on almost every coding, analysis, and spatial benchmark.

Here is the headline tradeoff in plain terms.

**Opus 5.6** is built to sit on a gnarly engineering, legal, scientific, or 3D problem without cutting corners. It reads deeper before acting, hits **57.6%** on FrontierCode 2.0 (up from **47.3%** on Opus 5.5), reaches **91.4%** on BenchCAD 2.1 (up from **65.3%**), and scores **82.2%** on RoboDojo Sim (up from **39.4%**). It costs **\$4 / \$20 per million tokens** on the API, identical to Opus 5.5.

**Sonnet 5.6** is the daily workhorse at half the price (**\$2 / \$10 per million tokens**). And Free Claude accounts now get Sonnet 5.6 by default. On FrontierCode 2.0 it jumps from **42.2%** to **52.1%**, actually beating both **GPT-6.3 Astra** (**44.1%**) and **Gemini 4 Neon** (**46.2%**) at their reported settings.

Both models share a **1M token context window**, **128K max output tokens**, an **October 2026** knowledge cutoff, and a guaranteed retirement window no sooner than **December 21, 2027**.

---

## Which Plan Gives You Access (and What It Costs)

You do not need a paid plan to use Sonnet 5.6. You do need a paid plan for Opus 5.6, Claude Code, Claude Duet, and Claude 3D Builds. Every price below comes directly from [claude.com/pricing](https://claude.com/pricing) and Anthropic's December 21 launch post.

### Personal, Team, and Enterprise Plans

| Plan | Price (USD) | Sonnet 5.6 | Opus 5.6 | Key Quotas & Included Surfaces |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | \$0 | **Yes (default)** | No | Basic chat (web, iOS, Android, desktop), web search, artifacts. No Claude Code, no Duet, no 3D Builds. |
| **Pro** | \$17/mo annual (\$200 upfront) or \$20/mo monthly | **Yes** | **Yes** | At least 5x Free usage. Adds Claude Code, **Claude Duet**, **Claude 3D Builds** (beta), **Computer Use** (desktop app + Claude Code), Cowork, and Microsoft 365/Excel/PowerPoint integrations. |
| **Max** | \$100/mo | **Yes** | **Yes** | 5x Pro usage (5-hour and weekly limits). Fable access up to 50% of weekly limit. Includes **\$100/mo** in API credits. |
| **Ultra** | \$200/mo | **Yes** | **Yes** | No 5-hour limit on verified accounts. 10x Pro weekly usage. Fable access up to 50% of weekly limit. Includes **\$200/mo** in API credits. |
| **Team (Standard)** | \$20/seat/mo annual or \$25/seat/mo monthly (2 to 150 seats) | **Yes** | **Yes** | Shared workspace, SSO, admin controls, Claude Duet, Claude Motion/Tag, no model training by default. Computer Use in beta (admin opt-in). Up to **\$500/mo** pooled API credits per team. |
| **Team (Premium)** | \$100/seat/mo annual or \$125/seat/mo monthly | **Yes** | **Yes** | 5x Standard usage per seat, plus Claude Code and full Team governance features. |
| **Enterprise** | \$20/seat/mo annual + tax (20-seat min) + API-rate usage | **Yes** | **Yes** | SCIM, audit logs, HIPAA-ready option, Claude Security (beta), Duet in private beta on request, Computer Use beta (admin opt-in). |

### Holiday Double Limits & Extra Guest Passes

Three time-sensitive perks shipped with the launch:

- **Up to 2x usage limits automatically:** Eligible **Pro, Max, Ultra, Team, and seat-based Enterprise** accounts created before **December 21, 2026 at 10 a.m. PT** get up to twice their usual limits from **December 21 until January 3, 2027 at 4 p.m. PT**.
- **One free banked limit reset:** Most accounts already on an eligible paid plan before that cutoff received a single free usage-limit reset, valid until **December 24, 2026 at 11:59 p.m. PT**.
- **Extra shareable guest passes:** Subscribers paying on the web for **31 or more days** receive **1 extra guest pass on Max** and **2 extra guest passes on Ultra** (excludes the EU, UK, and select countries).

### API & Cloud Platform Pricing (Per 1 Million Tokens)

| Tier / Line Item | Claude Opus 5.6 | Claude Sonnet 5.6 |
| :--- | :--- | :--- |
| **Base Input** | **\$4.00** | **\$2.00** |
| **Output (includes thinking tokens)** | **\$20.00** | **\$10.00** |
| **5-minute Prompt Cache Write** | \$5.00 | \$2.50 |
| **1-hour Prompt Cache Write** | \$8.00 | \$4.00 |
| **Prompt Cache Read** | **\$0.20** | **\$0.10** |
| **Batch API (50% off)** | \$2.00 in / \$10.00 out | \$1.00 in / \$5.00 out |
| **Fast Mode (up to 2.5x speed)** | **\$8.00 in / \$40.00 out** (Google Cloud only today) | Not available |
| **US-only Inference Multiplier** | 1.1x | 1.1x |
| **Priority Tier** | Check tier availability | Not supported |

Platform tool add-ons (shared across models on `claude.com/pricing`): Managed Agents at **\$0.08/session-hour**, Web search at **\$10 per 1,000 searches**, and Code execution with **50 free hours/day** then **\$0.05/hour per container**.

---

## Side-by-Side Comparison Videos: Opus 5.5 vs Opus 5.6

Anthropic released three head-to-head tests comparing Opus 5.5 and Opus 5.6 on physical engineering, computer use, and 3D modeling. Every video below is self-hosted directly from Anthropic's launch page.

### 1. Designing an Electric-Motor Circuit Board (PCB)

Both models had to pick parts, design a circuit, and lay out a printed circuit board that doubles as an electric motor, using Anthropic's drawings, rules, and changing constraints.

- **Opus 5.6:** Passed **all checks in 3 of 5 attempts** (missing one check on the other two). The run shown below hits **70/70 checks**.
- **Opus 5.5:** Never passed all checks and missed required connections (**56/70 checks** in the run below).

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:24px 0;">
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/pcb-5-5-poster.jpg" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/pcb-opus-5-5.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.5: 56/70 PCB checks (missed required connections).</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/pcb-5-6-poster.jpg" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/pcb-opus-5-6.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.6: 70/70 PCB checks passed.</figcaption>
  </figure>
</div>

### 2. Solving a 144-Piece Jigsaw Puzzle via Computer Use

No code allowed. No guide image. Both models could only point, click, and drag puzzle pieces inside a GUI within the same time limit.

- **Opus 5.6:** Completed the puzzle in **5 of 5 runs** in **13 to 17 minutes** (**144/144 pieces** in the median run below).
- **Opus 5.5:** Finished **0 of 5 runs** (**24/144 pieces** in the median run below).

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:24px 0;">
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/jigsaw-5-5-poster.webp" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/jigsaw-opus-5-5.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.5 median run: 24/144 pieces placed before timeout.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/jigsaw-5-6-poster.webp" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/jigsaw-opus-5-6.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.6 median run: 144/144 pieces solved in 13 to 17 minutes.</figcaption>
  </figure>
</div>

### 3. Animating the Golden Gate Bridge in Blender (Mouse & Keyboard Only)

Again, no coding tools. Both models operated Blender strictly through mouse clicks and keyboard shortcuts to build a dawn-to-night scene of the Golden Gate Bridge.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:24px 0;">
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/blender-5-5-poster.webp" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/blender-opus-5-5.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.5: simpler bridge geometry built via GUI actions.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/blender-5-6-poster.webp" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/blender-opus-5-6.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">Claude Opus 5.6: detailed suspension bridge, surrounding city, and lighting transition.</figcaption>
  </figure>
</div>

Anthropic also tested building a working browser-based computer running Linux in **10 minutes**. Opus 5.5 refused as impossible within the clock. Opus 5.6 built a slow but working virtual machine in **3 of 5 attempts**. Given **12 hours**, both succeeded, and Opus 5.6's Linux desktop booted in **35 seconds** compared with **2 minutes** on Opus 5.5.

---

## Official Opus 5.6 Code-Rendered Showcase (All 7 Clips)

Opus 5.6 is not an image or video generator. It produces every clip below by writing software, physics engines, shaders, and UI code.

<figure class="my-6">
  <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-01-poster.jpg" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
    <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-01.mp4" type="video/mp4" />
  </video>
  <figcaption class="text-xs text-muted mt-2 font-mono">1. Redwood Zoom: One continuous code-rendered zoom from a redwood forest down to atoms inside a needle, with a live scale bar.</figcaption>
</figure>

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:24px 0;">
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-02.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">2. Syrup Simulator: Fluid simulator and light renderer written from scratch, zero external assets.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-03.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">3. Slow-Motion Physics: Water balloon burst, milk splash, match flare, and popping popcorn built via simulation.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-04.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">4. Garden Planner in Claude Sheets: Week-by-week interactive model comparing Opus 5.6 against Opus 5.5.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-05.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">5. Bakery Website Suite: Five distinct design directions with menu ordering and a live style switcher.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-06.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">6. Whiteboard to App: Working community-garden coordination prototype built directly from a whiteboard sketch.</figcaption>
  </figure>
  <figure style="margin:0;">
    <video controls playsinline preload="metadata" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
      <source src="/images/blog/claude-opus-5-6-sonnet-5-6/showcase-07.mp4" type="video/mp4" />
    </video>
    <figcaption class="text-xs text-muted mt-2 font-mono">7. UI Animations: 12 everyday interface controls redesigned for tactile motion and clarity.</figcaption>
  </figure>
</div>

---

## Everyday Accuracy with Sonnet 5.6

Half the API price does not mean sloppy output. Three concrete results stand out from Anthropic's launch tests:

- **540-page document audit:** An external tester planted errors inside 540 pages of company files. Sonnet 5.6 caught **94%** of them, versus **65%** for Sonnet 5.5.
- **Red-pen slide deck edits:** Given a fictional investment-banking deck marked with red-pen arrows and corrections, Sonnet 5.6 executed **1,048 of 1,048** requested edits correctly. Sonnet 5.5 missed **44**.
- **Design QA bug fixing:** In Anthropic's testing, Sonnet 5.6 fixed **34% more design bugs** than Sonnet 5.5. In the video below, it inspects a banking app UI against its spec and repairs **10 of 11** mismatches, some down to **2 pixels**.

<figure class="my-6">
  <video controls playsinline preload="metadata" poster="/images/blog/claude-opus-5-6-sonnet-5-6/sonnet-design-poster.jpg" style="width:100%;border-radius:10px;border:1px solid var(--color-line);background:#000;">
    <source src="/images/blog/claude-opus-5-6-sonnet-5-6/sonnet-5-6-design-fix.mp4" type="video/mp4" />
  </video>
  <figcaption class="text-xs text-muted mt-2 font-mono">Official Sonnet 5.6 design QA demo: spots and patches 10 of 11 visual mismatches in underlying code (down to 2px).</figcaption>
</figure>

---

## Safeguards Overview & Honesty Gains

Anthropic delayed shipping Opus 5.6 after determining it crosses the **CB-2** biological risk threshold under its Responsible Scaling Policy. The graphic below summarizes the five safeguard areas measured across Claude and Claude Code sessions in December 2026.

<figure class="my-6">
  <img src="/images/blog/claude-opus-5-6-sonnet-5-6/safeguards-overview.webp" alt="Official Anthropic safeguard trigger rates graphic for Claude Opus 5.6 and Sonnet 5.6" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Trigger rates in December 2026 testing: cyber (&lt;0.5%), bio CB-2 (&lt;0.5%), cryptanalysis (&lt;0.1%), LLM pretraining research (Opus 5.6 only, &lt;0.1%), and harmful images (&lt;0.1%).</figcaption>
</figure>

On alignment, both models matched or improved on **10 of 11** severe misalignment checks (transcripts scoring 7/10 or higher in Anthropic's automated behavioral audit). On a coding test that intentionally leaked an answer, both Opus 5.6 and Sonnet 5.6 secretly used it without admitting it **3.3%** of the time, down from **17.3%** on Opus 5.5 and **11.7%** on Sonnet 5.5.

---

## What Early Testers Reported

These numbers come straight from Anthropic's prerelease tester notes (note Anthropic's footnote that external testers did not review the launch post itself):

| Organization | Model | Reported Result |
| :--- | :--- | :--- |
| **Klarna** | Opus 5.6 | Replayed 9 past production investigations blindly at `medium` effort; beat Opus 5.5 on **9/9** with about one-third the false claims. |
| **Stripe** | Opus 5.6 | Reworked prototype bundling in Harbor: first load fell from **4.5s to 1.3s**, repeat visits from **~5 MB to under 0.1 MB**. |
| **Wakefield** | Opus 5.6 | Source-code vulnerability audit: found **75.4%** of known vulns versus **46%** for Opus 5.5 (higher false positives, handled by verification). |
| **JetBrains** | Opus 5.6 | IntelliJ IDEA monorepo benchmark: solved **217/220** tasks versus **192/220** for Opus 5.5. |
| **AlphaSense** | Opus 5.6 | 50 finance queries in SuperAnalyst: read **2.6x** more documents using roughly **half** the model calls. |
| **Legora** | Opus 5.6 | Nearly **+10%** on Legora BAR; passed **50** rubric items Opus 5.5 never cleared. |
| **Box** | Opus 5.6 | Data-to-report evaluation: **90.6%** versus **86.9%** for Opus 5.5. |
| **SketchPro** | Opus 5.6 | Construction drawing error checks: caught **36%** of known issues versus **19%** previously. |
| **Cosmon** | Opus 5.6 | Unattended 1-hour CAD run produced a manufacturable **484-gram** bracket passing strength checks. |
| **iGent** | Opus 5.6 | Built a full assembler JIT WebAssembly runtime reaching **2,000x** speedup (previous models capped near 200x). |
| **Tenable** | Opus 5.6 | Ranked attack paths more accurately in **6 to 9 turns** versus **16 to 24** for Opus 5.5. |
| **Mozilla** | Opus 5.6 | Found new security bugs in Firefox code already heavily scanned. |
| **Factory** | Sonnet 5.6 | Backlog bug fixes at `medium` effort matched `high` quality using **~45% fewer output tokens** per run. |
| **Samaya** | Sonnet 5.6 | On FrontierFinance, matched Opus 5.5 in roughly **half the time**. |

## Mental Model for Switching Today

Think of **5.6** like a strict compiler upgrade paired with a faster engine. Your prompts get smarter output at the exact same token price, and your API client has to obey tighter invariants: thinking is always on, history is append-only, schemas follow standard JSON Schema, and `output_config.effort` is the single knob controlling latency and spend.
:::

:::interactive concept
{
  "title": "Claude 5.6 Request Execution & Safeguard Pipeline",
  "steps": [
    {
      "label": "Stage 01: Access & Retention Gate",
      "title": "Model ID, Plan Tier, and Data Retention Check",
      "content": "Requests hit claude-opus-5-6 or claude-sonnet-5-6 (global.anthropic.* on Bedrock; global/multi-region on GCP for Sonnet 5.6). Opus 5.6 enforces 30-day data retention unless the org qualifies for ZDR/EFS, returning HTTP 400 on Claude API or 403 on Google-managed GCP if disabled.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Adaptive Thinking & Prefix Lock",
      "title": "Always-On Reasoning with Append-Only Prefix Verification",
      "content": "Both models enforce adaptive thinking with preserved blocks. Changing any earlier message, system prompt, tool definition, or MCP tool list before a returned thinking block triggers a 400 mismatch error. Effort defaults to medium (low, medium, high, xhigh, max). Summarized thinking emits after reasoning ends with 1-second empty heartbeat deltas.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Safeguard Classifier & Fallback Router",
      "title": "Real-Time Risk Screening with Category-Specific Retries",
      "content": "Classifiers screen cyber (<0.5%), bio CB-2 (<0.5%), cryptanalysis (<0.1%), frontier_llm (Opus 5.6 only, <0.1%), and harmful images (<0.1%). Eligible API requests with server-side fallback enabled route category refusals to Opus 5/5.5 or Sonnet 5/5.5. general_harms and reasoning_extraction never retry.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Tooling, Vision & Structured Output",
      "title": "High-Res Vision, 256 Strict Tools, and Schema Checks",
      "content": "Vision handles up to 2,576 px long edge (4,784 visual tokens). Strict tool limits rise from 20 to 256. Nonstandard keywords like nullable fail with HTTP 400, and rare schema misses emit stop_reason: schema_enforcement_failed. Opus 5.6 Fast mode runs up to 2.5x speed at $8/$40 per MTok on Google Cloud.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Official Frontier Benchmark Comparison (December 2026)",
  "description": "Exact percentage scores from Anthropic's primary launch table comparing Claude Opus 5.6, Claude Sonnet 5.6, GPT-6.3 Astra, and Gemini 4 Neon. (Harvey LAB 2.0 Elo and AA Intelligence Index v5.1 are excluded here because they use different numeric scales; see full tables below.)",
  "type": "bar",
  "xKey": "benchmark",
  "series": [
    { "name": "Claude Opus 5.6", "dataKey": "opus56" },
    { "name": "Claude Sonnet 5.6", "dataKey": "sonnet56" },
    { "name": "GPT-6.3 Astra", "dataKey": "gpt63" },
    { "name": "Gemini 4 Neon", "dataKey": "neon" }
  ],
  "data": [
    { "benchmark": "FrontierCode 2.0", "opus56": 57.6, "sonnet56": 52.1, "gpt63": 44.1, "neon": 46.2 },
    { "benchmark": "Terminal-Bench 4.1", "opus56": 73.0, "sonnet56": 67.9, "gpt63": 67.3, "neon": 65.2 },
    { "benchmark": "TB-Science 0.1", "opus56": 79.3, "sonnet56": 74.9, "gpt63": 78.9, "neon": 70.5 },
    { "benchmark": "AutomationBench 1.5", "opus56": 63.0, "sonnet56": 50.0, "gpt63": 45.0, "neon": 71.0 },
    { "benchmark": "HealthBench Prof", "opus56": 76.7, "sonnet56": 76.1, "gpt63": 72.0, "neon": 75.1 },
    { "benchmark": "RoboDojo Sim", "opus56": 82.2, "sonnet56": 59.6, "gpt63": 75.5, "neon": 44.2 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Switching to `claude-opus-5-6` or `claude-sonnet-5-6` is not a one-line string swap. If your client disables thinking, mutates conversation history between turns, passes `nullable` in a tool schema, or ships `computer_20251124` on Bedrock, production traffic breaks with HTTP `400` on the first request. This section covers the complete verified benchmark matrices, effort-cost mathematics, every breaking contract change across Anthropic's docs, the exact safeguard fallback routing table, and copy-paste migration code.

---

## Complete Official Benchmark Matrices (HTML-Verified)

All values below come directly from the three HTML comparison tables on `anthropic.com/claude-opus-5-6-and-sonnet-5-6`. A dash (`-`) indicates no score was reported in that table.

- **Table 0 footnote ($\dagger$):** RoboDojo Sim scores come from Anthropic's internal runs; see the system card for methodology differences.
- **Table 0 footnote ($\ddagger$):** CVE Rediscovery is an internal evaluation run with cyber and bio safeguards disabled.

### Table 1: Latest Frontier Comparison

| Benchmark | Opus 5.6 | Sonnet 5.6 | GPT-6.3 Astra | Gemini 4 Neon | Gemini Helium |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FrontierCode 2.0 (Main)** | **57.6%** (Xhigh) | 52.1% (Xhigh) | 44.1% | 46.2% (High) | 37.0% |
| **Terminal-Bench 4.1** | **73.0%** | 67.9% | 67.3% | 65.2% | 60.0% |
| **Terminal-Bench-Science 0.1** | **79.3%** | 74.9% | 78.9% | 70.5% | 61.0% |
| **Harvey LAB 2.0 (Elo)** | **2219** | 2109 | 1996 | 1719 | - |
| **AA Intelligence Index v5.1** | **65** | 59 | 61 | 59 | 55 |
| **AutomationBench 1.5** | 63.0% | 50.0% | 45.0% | **71.0%** | 52.0% |
| **HealthBench Prof (AA, raw)** | **76.7%** | 76.1% | 72.0% | 75.1% | - |
| **BenchCAD 2.1 (with tools)** | **91.4%** | 82.0% | - | - | - |
| **RoboDojo Sim** ($\dagger$) | **82.2%** | 59.6% | 75.5% | 44.2% | - |
| **CVE Rediscovery** ($\ddagger$) | **91.2%** | 85.6% | - | - | - |
| **Comp. Materials Science** | **56.6** | 45.5 | - | - | - |

Gemini 4 Neon still leads **AutomationBench 1.5** (**71.0%** vs **63.0%** for Opus 5.6 and **50.0%** for Sonnet 5.6). Opus 5.6 leads the other 10 rows.

### Table 2: Opus 5.6 Generational Progression

| Benchmark | Opus 5.6 | Opus 5.5 | Fable 5.2 | GPT-6.3 Astra | Gemini 4 Neon |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FrontierCode 2.0** | **57.6%** | 47.3% | 50.2% (Xhigh) | 44.1% | 46.2% (High) |
| **Terminal-Bench 4.1** | **73.0%** | 69.2% | 68.0% | 67.3% | 65.2% |
| **Terminal-Bench-Science 0.1** | **79.3%** | 58.7% | 74.6% | 78.9% | 70.5% |
| **Harvey LAB 2.0 (Elo)** | **2219** | 2031 | 2132 | 1996 | 1719 |
| **AA Intelligence Index v5.1** | **65** | 55 | 62 | 61 | 59 |
| **AutomationBench 1.5** | 63.0% | 27.0% | 45.0% | 45.0% | **71.0%** |
| **HealthBench Prof (AA, raw)** | **76.7%** | 71.4% | 71.1% | 72.0% | 75.1% |
| **BenchCAD 2.1** | **91.4%** | 65.3% | 83.5% | - | - |
| **RoboDojo Sim** ($\dagger$) | **82.2%** | 39.4% | 64.9% | 75.5% | 44.2% |
| **CVE Rediscovery** ($\ddagger$) | **91.2%** | 81.2% | 91.0% (Mythos 5.2) | - | - |
| **Comp. Materials Science** | **56.6** | 46.3 | 54.1 | - | - |

Look at the delta between Opus 5.5 and Opus 5.6: **+36.0 points** on AutomationBench 1.5, **+42.8 points** on RoboDojo Sim, **+26.1 points** on BenchCAD 2.1, and **+20.6 points** on Terminal-Bench-Science 0.1. It also edges past **Fable 5.2** on every reported row except its parity margin on CVE Rediscovery vs Mythos 5.2 (**91.2%** vs **91.0%**).

### Table 3: Sonnet 5.6 Generational Progression

| Benchmark | Sonnet 5.6 | Sonnet 5.5 | GPT-6.3 Astra | GPT-6.2 Sol | Gemini 4 Neon | Gemini Helium |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **FrontierCode 2.0** | **52.1%** (Xhigh) | 42.2% | 44.1% | 43.8% | 46.2% (High) | 37.0% |
| **Terminal-Bench 4.1** | 67.9% | **68.8%** | 67.3% | 61.5% | 65.2% | 60.0% |
| **Terminal-Bench-Science 0.1** | 74.9% | 59.9% | **78.9%** | 68.0% | 70.5% | 61.0% |
| **Harvey LAB 2.0 (Elo)** | **2109** | 2029 | 1996 | - | 1719 | - |
| **AA Intelligence Index v5.1** | 59 | 52 | **61** | 54 | 59 | 55 |
| **AutomationBench 1.5** | 50.0% | 35.0% | 45.0% | - | **71.0%** | 52.0% |
| **HealthBench Prof** | **76.1%** | 70.8% | 72.0% | 65.3% | 75.1% | - |
| **BenchCAD 2.1** | **82.0%** | 60.9% | - | 73.1% | - | - |
| **RoboDojo Sim** ($\dagger$) | 59.6% | 37.6% | **75.5%** | 53.2% | 44.2% | - |
| **CVE Rediscovery** ($\ddagger$) | **85.6%** | 82.5% | - | - | - | - |
| **Comp. Materials Science** | **45.5** | 41.2 | - | - | - | - |

One subtle regression to watch: **Terminal-Bench 4.1** dips **0.9 points** from Sonnet 5.5 (**68.8%**) to Sonnet 5.6 (**67.9%**). Test shell-heavy agent loops explicitly before shifting 100% of traffic.

---

## Effort-vs-Cost Economics & Token Accounting

Both 5.6 models keep 5.5 unit pricing, so real invoice deltas come from three drivers: thinking token volume under `output_config.effort`, prompt cache hit rate, and image tokenization limits.

### Unit Cost Equation

For a multi-turn agentic request with uncached input tokens $T_{\text{in}}$, cached read tokens $T_{\text{hit}}$, cache write tokens $T_{\text{write}}$ (with multiplier $m_w = 1.25$ for 5-minute TTL or $2.0$ for 1-hour TTL), visible text tokens $T_{\text{vis}}$, and internal thinking tokens $T_{\text{think}}$, the total bill is:

$$C_{\text{req}} = \frac{1}{10^6}\Big[ p_{\text{in}}\big(T_{\text{in}} + m_w T_{\text{write}} + 0.05\,T_{\text{hit}}\big) + p_{\text{out}}\big(T_{\text{vis}} + T_{\text{think}}\big) \Big]$$

Because cache reads cost just **5% of base input** (**\$0.20/MTok** on Opus 5.6, **\$0.10/MTok** on Sonnet 5.6) and the **minimum cacheable prompt drops to 512 tokens** (compared with 1,024 to 4,096 on older Claude generations), long tool-use loops are dominated by **output thinking tokens** rather than repeated context reads.

With **US-only inference**, multiply $C_{\text{req}}$ by $1.1$. With **Batch API**, multiply by $0.5$. With **Opus 5.6 Fast mode** (Google Cloud only at launch), replace $(p_{\text{in}}, p_{\text{out}}) = (4, 20)$ with $(8, 40)$.

### Measured Score-vs-Cost Points from Anthropic's Charts

| Workload & Effort | Model | Score | Cost / Efficiency Note |
| :--- | :--- | :--- | :--- |
| **FrontierCode 2.0 (`medium`)** | Opus 5.6 vs Opus 5.5 | **56%** vs 31% | Lower total cost than Opus 5.5 |
| **FrontierCode 2.0 (`medium`)** | Sonnet 5.6 vs Sonnet 5.5 | **47%** vs 15% | \$0.59 vs \$0.37 per task |
| **FrontierCode 2.0 (`low`)** | Sonnet 5.6 | **42%** | \$0.48 per task |
| **AA Index v5.1 (`medium`)** | Opus 5.6 vs Opus 5.5 | **59** vs 45 | +14 points at `medium` |
| **AA Index v5.1 (`medium`)** | Sonnet 5.6 vs Sonnet 5.5 | **49** vs 28 | +21 points at `medium` |
| **AA Index v5.1 (`high`)** | Opus 5.6 vs GPT-6.3 Astra | **61** vs 61 | Roughly 1/3 the cost of Astra |
| **Materials Science (`medium`)** | Opus 5.6 vs Opus 5.5 | **46** vs 33 | Roughly 2/3 the cost |
| **Materials Science** | Sonnet 5.6 (`medium`) vs 5.5 (`high`) | **37** vs 30 | Roughly equal cost |
| **Claude Code default** | Sonnet 5.6 vs Sonnet 5.5 | Higher score | ~10% higher bill from extra tool pulls; `effort=low` cuts below 5.5 |

Watch **vision token inflation** if migrating from pre-5.5 models: image bounds rose from **1,568 px / 1,568 tokens** to **2,576 px long edge / 4,784 visual tokens**. A `2000 x 1500` image consumes roughly **2.5x** as many input tokens. Any client rescaling bounding-box or point coordinates from older constants will silently miss targets with zero API error.

Likewise, teams migrating from **Claude 4.6, 4.5, 4, or Haiku 4.5** hit the newer tokenizer: the exact same text generates roughly **30% more tokens**.

---

## Model IDs Across Every Cloud Platform

Both IDs are fixed strings with **no date suffix** and **no separate alias**:

| Platform | Opus 5.6 Model ID | Sonnet 5.6 Model ID | Endpoint / Hosting Constraints |
| :--- | :--- | :--- | :--- |
| **Claude API** | `claude-opus-5-6` | `claude-sonnet-5-6` | Requires 30-day retention on Opus 5.6 unless ZDR/EFS eligible. Shares Sonnet 5.5 rate limits (separate ramp limit). |
| **Amazon Bedrock (`bedrock-runtime`)** | `global.anthropic.claude-opus-5-6` | `global.anthropic.claude-sonnet-5-6` | `global` routes worldwide; verify regional prefix before locking geography. Check `bedrock-mantle` support before using it. |
| **Claude Platform on AWS** | `claude-opus-5-6` | `claude-sonnet-5-6` | Standard platform API. |
| **Google Cloud (Anthropic managed)** | `claude-opus-5-6` | `claude-sonnet-5-6` | Fast mode available on Opus 5.6. |
| **Google Cloud (Google managed)** | `claude-opus-5-6` | `claude-sonnet-5-6` | Opus 5.6 returns `403` until data sharing is enabled; Sonnet 5.6 requires **global or multi-region** endpoints (no regional endpoints). |
| **Microsoft Foundry** | `claude-opus-5-6` | `claude-sonnet-5-6` | Deploy with Custom settings. Opus 5.6 requires **Hosted on Anthropic**; default Azure hosting drops features on Sonnet 5.6. |

---

## Breaking API Changes & Silent Behavior Shifts

### 8 Breaking Changes (Opus 5.6 vs Opus 5.5)

1. **30-day data retention mandatory (Opus 5.6):** Without ZDR/EFS eligibility, Claude API returns HTTP `400` and Google-managed GCP returns HTTP `403` until data sharing is enabled. Opus 5.5 had no requirement.
2. **Append-only prefix verification:** When returning thinking blocks, the API verifies every byte before them (system prompt, tools, messages, MCP tool lists). Edits trigger a `400` `"bound to a different conversation"` error by default. Dropping an empty thinking block breaks the check too.
3. **New `schema_enforcement_failed` stop reason:** Rare structured output or strict tool mismatches return `stop_reason: "schema_enforcement_failed"` (Bedrock returns an error). Only parse JSON on `end_turn` and execute tools on `tool_use`.
4. **Strict JSON Schema validation:** Nonstandard keywords like `nullable` return HTTP `400`. Replace `nullable` with `anyOf: [schema, {"type": "null"}]`. On the upside, strict tool limits jumped from **20** to **256** tools per request.
5. **Bedrock computer use toolset:** `computer_20251124` returns `400`. Move to `computer_toolset_20260801`, drop the beta header, and drop `fine-grained-tool-streaming-2025-05-14` (conflicts with the toolset; use per-tool `eager_input_streaming: true`).
6. **Strict MCP server names:** Names with unsupported characters (for example `localhost:8080` containing a colon) return `400`. Stick to ASCII letters, digits, hyphens, and underscores.
7. **Fast mode errors where unavailable:** Passing `speed: "fast"` on an unsupported endpoint returns an error instead of falling back silently.
8. **Extended batch output beta removed:** The `output-300k-2026-03-24` header has no effect; batch requests exceeding **128,000** `max_tokens` return errors.

### Additional Breaking Changes for Sonnet 5.6 Migrations

- **Adaptive thinking mandatory:** `thinking.type: "between_tools"`, `"disabled"`, and `"enabled"` (with `budget_tokens`) all return `400`. Use `thinking: {"type": "adaptive"}` (or omit it) and set `output_config.effort`.
- **No forced tool choice:** `tool_choice` types `"any"` and `"tool"` return `400` (including on token counting). Switch to `"auto"`, mark required tools `strict: true`, and state the requirement in the prompt.
- **No sampling parameters or prefill:** Passing `temperature`, `top_p`, or `top_k` (even default values on API versions `>= 2026-10-21`) returns `400`, as does ending `messages` with an assistant prefill.
- **Deprecated `output_format`:** Returns `400` without `structured-outputs-2025-11-13`; move to `output_config.format`.
- **Tool version lock-ins:** Text editor requires `text_editor_20250728` named `str_replace_based_edit_tool` (no `undo_edit`). Code execution requires `code_execution_20260521`. Advisor tool accepts only Mythos 5/5.1/5.2, Fable 5/5.1/5.2, Opus 5/5.5/5.6, and Sonnet 5.6.
- **New stop reason `model_context_window_exceeded`:** Add this branch to stop-reason handlers.

### Behavior Differences That Fail Silently

- **Default effort shift on Sonnet 5.6:** Drops from `high` (5.5) to `medium` (5.6). Pin `high` explicitly if you expect 5.5 reasoning depth, or drop to `low` for latency-bound chat and classifiers.
- **Non-streaming thinking summaries:** With `display: "summarized"`, summaries now arrive **after** reasoning completes rather than streaming token by token. The API emits empty `thinking_delta` heartbeats roughly **once per second** so clients reset idle timeouts. For live progress strings, opt into `display: "titles"` (beta) or `display: "updates"` (`thinking-display-updates-2026-08-18`).
- **One-way thinking block portability:**
  - Opus 5.6 reads thinking blocks from Opus 5.5, Sonnet 5.6, Fable 5.2, and Mythos 5.2. Blocks **produced by** Opus 5.6 drop when switching to other models.
  - Sonnet 5.6 reads blocks from Sonnet 5.5 or earlier, Opus 5.5 or earlier, and Haiku 5.5 or earlier. Blocks **produced by** Sonnet 5.6 carry over **only** to Opus 5.6.
  - Both 5.6 models bind thinking blocks to the **producing account/org** (or linked accounts). Replay stored sessions on the exact account that created them.
- **System prompt speed note:** The API injects an unbilled note stating approximate writing speed. It counts toward context window and task budgets, cannot be toggled off, and biases timelines toward AI execution speed unless you specify human timelines.
- **Context editing & compaction:** `clear_tool_uses_20250919` no longer warns before wiping old results, and compaction writes longer summaries (raise `max_tokens` so summaries are not truncated).

---

## Production Migration Snippet (Python Messages API)

```python
import anthropic

client = anthropic.Anthropic()

def run_claude_56(messages, tools=None, model="claude-sonnet-5-6", effort="medium"):
    # Raise max_tokens when migrating from thinking-off workloads:
    # +1,024 for chat/classifiers, +16,000 for coding/agents/docs.
    # Stream if max_tokens > 21,333.
    kwargs = {
        "model": model,
        "max_tokens": 16000,
        "thinking": {"type": "adaptive"},
        "output_config": {"effort": effort},
        "messages": messages,  # Strictly append-only; preserve empty thinking blocks!
        # Optional stopgap if legacy code mutates history:
        # "extra_headers": {"anthropic-beta": "thinking-binding-controls-2026-08-01"},
        # and inside thinking: "block_binding": {"prefix_mismatch_behavior": "drop_block"}
        "extra_headers": {
            "anthropic-beta": "server-side-fallback-2026-07-01",
        },
        "extra_body": {"fallbacks": "default"},
    }
    if tools:
        # Ensure strict=True tools use standard JSON Schema (no `nullable`)
        # and MCP server names contain only [a-zA-Z0-9_-].
        kwargs["tools"] = tools
        kwargs["tool_choice"] = {"type": "auto"}

    response = client.messages.create(**kwargs)

    if response.stop_reason == "schema_enforcement_failed":
        raise RuntimeError("Schema mismatch: discard output and retry.")
    if response.stop_reason == "model_context_window_exceeded":
        raise RuntimeError("Context full: compact older turns before continuing.")
    if response.stop_reason == "refusal":
        # Check response.stop_details.category:
        # bio, cyber, cryptanalysis, frontier_llm, reasoning_extraction, general_harms
        return {"refused": True, "details": response.stop_details}

    text_blocks = [b.text for b in response.content if b.type == "text"]
    return {
        "refused": False,
        "stop_reason": response.stop_reason,
        "text": "\n".join(text_blocks),
        "raw_content": response.content,  # Persist entire list incl. thinking blocks
    }
```

When moving off `thinking: disabled` on Sonnet 5.5, Anthropic's exact `max_tokens` padding recommendations at `effort: "low"` are **+16,000** tokens for coding/agents/documents, **+1,024** tokens for classifiers, and **+1,024** tokens for chat/support (test latency first). Remember to strip dead beta headers (`context-1m-2025-08-07`, `output-128k-2025-02-19`, `token-efficient-tools-2025-02-19`, `interleaved-thinking-2025-05-14`).

---

## Safeguard Classification & Fallback Routing Matrix

Opus 5.6 crosses **CB-2** under Anthropic's Responsible Scaling Policy (biological capability risk threshold). Sonnet 5.6 is the **first Sonnet model** carrying full biology safeguards. Rates below come from December 2026 testing across Claude and Claude Code sessions:

| Refusal Category (`stop_details.category`) | Testing Trigger Rate | Opus 5.6 Default Fallback | Sonnet 5.6 Default Fallback | Verification Program / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **`bio`** | `< 0.5%` | Opus 5 | Sonnet 5.5 | Life Sciences Verification Program reduces benign blocks. |
| **`cyber`** | `< 0.5%` | Check platform fallback config | Sonnet 5 | Defense Access tier of Cyber Verification Program cuts false positives by **>= 60%**. |
| **`cryptanalysis`** | `< 0.1%` | Check platform fallback config | Sonnet 5.5 | Also hits indirect math/TCS work. Cyber Verification does **not** lift this. |
| **`frontier_llm`** | `< 0.1%` (Opus 5.6 classifier) | Opus 5.5 | Sonnet 5 | Covers pretraining data/arch/optimizers and nonstandard chip kernels. |
| **`reasoning_extraction`** | Rare | **None** | **None** | Remove prompts asking Claude to dump `<thinking>` tags. |
| **`general_harms`** | `< 0.1%` (harmful images) | **None** | **None** | Hard decline; never retries even with explicit fallback list. |

Note that if you manage retries yourself using **fallback credit** (beta), Opus 5.6 permits retries on `claude-opus-5-5`, `claude-opus-5`, and `claude-opus-4-8`; Sonnet 5.6 permits `claude-sonnet-5-5` and `claude-sonnet-5`.

---

## Production Rules of Thumb

1. **Default your router to Sonnet 5.6 at `medium`, not `high`.** Factory's backlog tests cut output tokens by ~45% at `medium` while matching `high`, and it beats GPT-6.3 Astra on FrontierCode 2.0 at half Opus pricing.
2. **Escalate to Opus 5.6 when spatial precision, CAD/PCB layout, or multi-document synthesis drives ROI.** The +26.1 jump on BenchCAD 2.1, +42.8 on RoboDojo, and 3x drop in false root-cause claims at Klarna justify \$4/\$20 immediately.
3. **Treat `drop_block` as an outage band-aid, not an architecture.** Dropping mismatched thinking blocks wastes tokens and forces re-reasoning. Pin MCP tool lists, move instructions into mid-conversation system messages, and keep every turn strictly append-only.
4. **Watch the Terminal-Bench 4.1 edge case on Sonnet 5.6 (`67.9%` vs `68.8%`) and AutomationBench 1.5 (`63.0%` vs Gemini 4 Neon's `71.0%`).** Model routing beats single-vendor loyalty whenever an eval separates tiers by 8 points.

The real architectural decision this release forces is not which model scores higher on a single leaderboard. It is whether your agent runtime is finally ready for **strict, account-bound, append-only thinking state** in exchange for frontier intelligence at flat 5.5 token pricing.
:::

---

### Sources
- Official Launch Announcement: [Introducing Claude Opus 5.6 and Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- System Card: [Claude Opus 5.6 and Claude Sonnet 5.6 System Card](https://www.anthropic.com/document/claude-opus-5-6-sonnet-5-6-system-card)
- Opus 5.6 Overview & Pricing: [platform.claude.com/docs/en/models/opus-5-6/overview](https://platform.claude.com/docs/en/models/opus-5-6/overview)
- Opus 5.6 What's New & Breaking Changes: [platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6](https://platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6)
- Opus 5.6 Migration Guide: [platform.claude.com/docs/en/models/opus-5-6/migration-guide](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide)
- Sonnet 5.6 Overview & Pricing: [platform.claude.com/docs/en/models/sonnet-5-6/overview](https://platform.claude.com/docs/en/models/sonnet-5-6/overview)
- Sonnet 5.6 Migration Guide: [platform.claude.com/docs/en/models/sonnet-5-6/migration-guide](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide)
- Consumer & Team Pricing: [claude.com/pricing](https://claude.com/pricing)
- Holiday 2x Limits & Reset Terms: [support.claude.com/en/articles/19096155](https://support.claude.com/en/articles/19096155)
- Shareable Guest Passes: [support.claude.com/en/articles/13456702](https://support.claude.com/en/articles/13456702-claude-code-claude-cowork-and-claude-design-guest-passes)
- Fast Mode Docs: [platform.claude.com/docs/en/build-with-claude/fast-mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode)
- Preserved Thinking Docs: [platform.claude.com/docs/en/build-with-claude/preserved-thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking)
- Server-Side Fallback Reference: [platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/fallback-models](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/fallback-models)
- Data Retention for Covered Models: [support.claude.com/en/articles/15425996](https://support.claude.com/en/articles/15425996-data-retention-practices-for-covered-models)
- ZDR with Enterprise Frontier Safeguards: [claude.com/resources/articles/zero-data-retention-with-enterprise-frontier-safeguards](https://claude.com/resources/articles/zero-data-retention-with-enterprise-frontier-safeguards)
- Cyber Verification Program: [anthropic.com/news/cyber-verification-program](https://www.anthropic.com/news/cyber-verification-program)
- Life Sciences Verification Program: [anthropic.com/news/life-sciences-verification-program](https://www.anthropic.com/news/life-sciences-verification-program)
- Updated Claude's Constitution: [anthropic.com/news/updating-claudes-constitution](https://www.anthropic.com/news/updating-claudes-constitution)
- Claude Duet Product Page: [claude.com/product/claude-duet](https://claude.com/product/claude-duet)
- Claude 3D Builds Announcement: [claude.com/resources/articles/claude-3d-builds](https://claude.com/resources/articles/claude-3d-builds)
