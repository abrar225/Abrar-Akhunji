---
title: "Google Gemini Helium: Official Benchmarks, Exact Plan Access, API Pricing, and Migration Guide"
date: "2026-12-19"
description: "Complete guide and systems teardown of Google Gemini Helium (gemini-helium, launched December 18, 2026): official benchmark tables and evaluation charts, exact Free/Plus/Pro/Ultra and API pricing, automatic video routing, five thinking levels, and migration rules from Hydrogen and Gemini 3.8 Flash."
seoTitle: "Google Gemini Helium: Benchmarks, Pricing and Migration"
seoDescription: "Gemini Helium explained: official benchmarks, Free to Ultra plan access, API pricing, video routing, five thinking levels, and how to migrate from Hydrogen."
tags: ["Gemini Helium", "Google DeepMind", "Gemini API", "Benchmarks", "Agentic AI", "Google AI Studio", "Systems Engineering"]
author: "Abrar Akhunji"
heroImage: "/images/blog/google-gemini-helium/hero.jpg"
techTree:
  branch: "LLMs"
  level: 9
  prerequisites: ["gemini-4-family-argon-carbon-hydrogen-neon-architecture-benchmarks", "gemini-4-carbon-frontier-cybersecurity-reasoning-architecture", "gemini-4-argon-1m-output-frontier-deepswe-architecture"]
faq:
  - question: "What is Google Gemini Helium (gemini-helium) and how does it compare to Gemini Hydrogen?"
    answer: "Launched on December 18, 2026, Gemini Helium (model ID gemini-helium) is adapted from Gemini 4 Hydrogen for high-volume workloads, parallel subagents, computer use, and everyday software engineering. At its default high thinking level it matches Hydrogen's top intelligence score while using over 40% fewer output tokens. At xhigh thinking, it reaches 55 on Artificial Analysis Intelligence Index v5.1 (up from 50 for Hydrogen), 86.8% on GraphWalks 256k-1M (up from 58.5%), and 18.9% on SWE-sweep with Antigravity CLI (up from 13.5%)."
  - question: "Which Google plans include Gemini Helium, and how much does it cost?"
    answer: "In the Gemini app, Free users get Helium through Auto routing (and direct Helium in Tasks), Google AI Plus ($4.99/mo) unlocks manual Helium in Chat and Tasks, Google AI Pro ($19.99/mo) adds Neon, AI Mode in Search, Workspace features, and $10/mo in API credits, and Google AI Ultra (from $99.99/mo) adds Carbon and $40/mo (5x) or $100/mo (20x) in API credits. On the Gemini API, Helium costs $1.50 per 1M input tokens, $7.50 per 1M output tokens (including thinking tokens), and $0.075 per 1M implicit cached input tokens. Batch and Flex tiers cut all three rates in half ($0.75 / $3.75 / $0.0375)."
  - question: "What API defaults changed when migrating to gemini-helium from Gemini Hydrogen or Gemini 3.8 Flash?"
    answer: "Helium reintroduces minimal thinking alongside low, medium, high (default), and xhigh. It defaults unspecified video parts to automatic routing (auto: static for short clips, agentic for long videos) on synchronous SDK calls, while background=true falls back to static unless auto is passed explicitly. For PDFs, omitting processing options sends 288 DPI rendered page_image frames only instead of duplicating extracted page_text. Explicit context caching is unsupported (implicit caching triggers at 4,096 tokens with a 95% discount). Custom temperature and top_p values in range are ignored, and top_k returns HTTP 400 in the Interactions API."
  - question: "What are Gemini Helium's context window, output limits, and knowledge cutoff?"
    answer: "Gemini Helium uses a unified 1,048,576-token context window shared across input, thinking, and output tokens. Default synchronous output is capped at 65,536 tokens per request in the Gemini API documentation (the DeepMind model card notes up to 128K default synchronous output on select surfaces), scaling up to the full 1M unified window via background long decode (background=true). Its knowledge cutoff is March 2026."
---

:::eli5
*Written by Abrar Akhunji*

Most AI launches force you into a bad trade. Either you pick a smart model that burns cash and makes you stare at a spinner, or you pick a cheap model that rushes through your codebase, hallucinates a flag, and rewrites three unrelated files.

**Gemini Helium** (`gemini-helium`), shipped by Google on **December 18, 2026**, attacks that gap directly. Adapted from **Gemini 4 Hydrogen**, Helium keeps the exact same API sticker price (**\$1.50 per million input tokens**, **\$7.50 per million output tokens**) and a **1-million-token unified context window**, while cutting output token usage by **over 40%** at default thinking. It finishes live coding turns up to **2x faster at `xhigh`**, drops estimated live coding costs by **20% to 30% at `medium`**, and cuts developer edit cancellations or reverts by **40%** in Google's internal coding tests.

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/hero-brand-poster.webp" alt="Official Google DeepMind Gemini Helium launch visual" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official Gemini Helium brand frame from Google's December 18, 2026 launch announcement.</figcaption>
</figure>

## Which Plan Gives You Access to Gemini Helium?

You do not need a paid subscription just to try Helium. Free users already get it in Google AI Studio, the Gemini API free tier, and the Gemini app. Here is the exact breakdown across every personal, developer, and business surface verified against Google's official documentation.

### Consumer Gemini App & Google AI Plans (Personal Accounts)

| Plan | Monthly Price (USD) | Gemini App (Chats) | Gemini App (Tasks) | Google AI Studio Quota & Monthly API Credits | Extra Surface Access |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | \$0 | `Auto` (routes between Helium and a lightweight model) | **Helium** | Modest daily quota; includes Helium & Hydrogen; **no** API credits | Standard Gemini app; ongoing agent chat defaults to Helium |
| **Google AI Plus** | \$4.99/mo | `Auto`, **Helium** (manual) | **Helium** | No Google Developer Program API credits | Gemini in Gmail + 400 GB cloud storage |
| **Google AI Pro** | \$19.99/mo | `Auto`, **Helium**, Neon | **Helium**, Neon | Higher daily quota + **\$10/mo** API credits (paid plans only; trials stay on Helium/Hydrogen) | **AI Mode in Search**, Workspace (Docs/Sheets/Drive/Slides), expanded Antigravity limits, YouTube Premium Lite, 5 TB storage |
| **Google AI Ultra** | From \$99.99/mo | `Auto`, **Helium**, Neon, Carbon | **Helium**, Neon, Carbon | Highest daily quota + **\$40/mo** (Ultra 5x) or **\$100/mo** (Ultra 20x) API credits | **AI Mode in Search**, higher Antigravity limits, 3rd-party coding agent pilot (through Jan 9, 2027), Project Genie, YouTube Premium Family, 20 TB+ storage |

Two details trip people up on day one:

1. **Free trials and Workspace accounts differ:** If you are on a free trial or partner-bundled Google AI Pro offer, Google AI Studio keeps you on **Gemini Helium**, **Gemini Hydrogen**, and standard models (Neon requires a paid subscription or paid API key). Personal Google AI plan credits do **not** apply to Google Workspace work accounts.
2. **Manual model picker defaults to Low thinking:** Inside the Gemini app (`gemini.google.com`), clicking the model selector lets you pick `Low`, `Medium`, or `High` thinking. If you pick a model manually without changing the thinking toggle, it defaults to **`Low`**. To switch on the full `minimal` or `xhigh` range, use **Google AI Studio** or the **Gemini API**.

### Developer API Pricing (`gemini-helium`)

Every token processed is billed, including thinking tokens and internal tool system instructions during grounding.

| API Service Tier | Free Tier | Input (per 1M) | Output incl. Thinking (per 1M) | Implicit Cache Hit (per 1M) | Data Used to Improve Products? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Standard** | Free (rate-limited) | **\$1.50** | **\$7.50** | **\$0.075** (95% off) | Free: **Yes** / Paid: **No** |
| **Batch** | Not available | **\$0.75** | **\$3.75** | **\$0.0375** | Paid: **No** |
| **Flex** | Not available | **\$0.75** | **\$3.75** | **\$0.0375** | Paid: **No** |
| **Priority** | Free (rate-limited) | **\$2.70** | **\$13.50** | **\$0.135** | Free: **Yes** / Paid: **No** |

Grounding with **Google Search** and **Google Maps** shares **5,000 free requests per month** across all Gemini 3 and newer models on paid tiers, then bills **\$14 per 1,000 requests** (Search carries a 1,500 requests/day cap, and one prompt can trigger multiple queries). Note that **Google AI Studio** monthly credits from Pro/Ultra require a Prepay Cloud Billing account with a balance above \$0 (typically a \$5 initial minimum) before promotional credits begin applying.

### Where to Launch It Right Now

- **Everyday chat & tasks:** [gemini.google.com](https://gemini.google.com/) (all users via Auto/Tasks; manual picker on Plus, Pro, and Ultra).
- **Playground & full-stack Build mode:** [aistudio.google.com/prompts/new_chat?model=gemini-helium](https://aistudio.google.com/prompts/new_chat?model=gemini-helium).
- **Search & Workspace:** AI Mode in Google Search and rolling Workspace features for **Google AI Pro** and **Ultra** subscribers (plus eligible Business subscriptions).
- **Coding & Enterprise:** **Google Antigravity** (IDE and CLI) and **Gemini for Business** (API and enterprise agent).

## Official Benchmarks at a Glance

Google's December 2026 evaluation table puts **Gemini Helium** head-to-head against **Gemini Hydrogen**, **GPT-6.1 Terra**, and **Claude Sonnet 5.5**. Helium takes the top score in **10 of the 11** reported rows, trailing only Claude Sonnet 5.5 on Terminal-Bench 4.1 (`60.0%` vs `63.9%`).

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/evals-table.png" alt="Official Google DeepMind Gemini Helium benchmark comparison table vs Gemini Hydrogen, GPT-6.1 Terra, and Claude Sonnet 5.5" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official Google DeepMind evaluation table (December 2026). Full methodology: deepmind.google/models/evals-methodology/gemini-helium.</figcaption>
</figure>

The efficiency gap shows up sharply on cost-vs-accuracy Pareto curves. On both **SWE-sweep** and **Agents' Last Exam v1.1**, Helium pushes upward and to the left: higher task scores at a fraction of the per-task bill.

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/evals-swe-sweep.webp" alt="SWE-sweep benchmark chart plotting score versus cost per task for Gemini Helium, Gemini Hydrogen, GPT-6.1 Terra, and Claude Sonnet 5.5" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official SWE-sweep (mini-SWE) cost-per-task curve: Helium reaches 9.1% at xhigh while Hydrogen tops out at 5.3%.</figcaption>
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/evals-agents-last-exam.webp" alt="Agents' Last Exam v1.1 benchmark chart plotting score versus cost per task for Gemini Helium, Gemini Hydrogen, GPT-6.1 Terra, and Claude Sonnet 5.5" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Official Agents' Last Exam v1.1 (ALE Claw) curve: Helium climbs to 74.3% at xhigh under roughly \$3/task, ahead of Hydrogen (67.3%), GPT-6.1 Terra (65.0%), and Claude Sonnet 5.5 (68.8%).</figcaption>
</figure>

## Official Motion Graphic Demos from Google

Below are the official demo videos published on Google's launch post, covering parallel subagents, 3D game generation, archive classification, video timestamping, and everyday Gemini app workflows. Click any frame to watch the official YouTube demo.

### Coding, Parallel Subagents & Game Building

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=i9DWEDar2ok" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-chrome-dino.jpg" alt="Walking Chrome Dino robot demo built with Gemini Helium in Google Antigravity" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Walking Chrome Dino. Helium designs SolidCraft CAD, plans Raspberry Pi wiring, and trains a MuJoCo walking policy in Google Antigravity in one weekend.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=D_KMlyXzBtQ" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-pelican-swarm.jpg" alt="Pelican Swarm QA: 25 parallel Gemini Helium testers dispatched by Gemini Neon" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Pelican Swarm QA. Gemini Neon dispatches 25 parallel Gemini Helium testers across a live 3D WebGL2 game, triages their reports, fixes four real bugs, and replays browser checks.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=JOzZiEYM0mY" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-sky-islands.jpg" alt="Three playable 3D sky-island arenas built in Google Playground with Gemini Helium" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: 3D Sky-Island Arenas. In Google Playground, Helium generated Brasswork Bastion in 36.1% less total time using 56.7% fewer input tokens than Gemini Hydrogen.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=QrN2frobK_E" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-flash-design-grid.jpg" alt="Flash Design Grid generating 16 SVG logos and HTML5 UI components in parallel with Gemini Helium" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Flash Design Grid. Generates up to 16 SVG logos, HTML5 designs, or UI components side by side in parallel.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=mMWs1oEBRTE" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-parking-bench.jpg" alt="Parking Bench comparing Gemini Helium and Gemini Hydrogen on 3D sliding-car puzzles" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Parking Bench. Playing strictly from live top-down snapshots across five 3D sliding-car puzzles, Helium finished 15.9% faster using 30.2% fewer total tokens than Hydrogen.</figcaption>
</figure>

Google also featured **Balloon Arcade** ([watch on YouTube](https://www.youtube.com/watch?v=SiyJhsUWnyc)), where Helium acts as a live AI Game Director streaming custom 2D SVG traps and chasers with speed, sound, and movement into gameplay.

### Knowledge Work, Multimodal Archives & Everyday Gemini App Demos

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=ZDYE_WrlS0M" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-archive-classification.jpg" alt="Gemini Helium classifying 10,000 public-domain library images into an explorable archive" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Archive Classification. Classifies 10,000 public-domain library images by color, content, source, and type into a searchable visual archive.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=_omdukCkMKc" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-basketball-film-room.jpg" alt="Gemini Helium logging timestamps from a five-minute basketball video into a 3D shot chart" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Rec League Film Room. Logs every play and timestamp from a five-minute basketball clip into an interactive 3D shot chart with player filters.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=b7Nu6d5jS80" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-slides-flickbook.jpg" alt="Gemini Helium creating a 34-slide animated short film from native vector shapes in Google Slides" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Slides Flickbook. Builds a 34-slide animated short film using native vector shapes and layered parallax motion in Google Slides from one prompt.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=3XzJj5iL8Qw" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-portfolio-updater.jpg" alt="Gemini Helium converting a PDF portfolio into an editable Google Slides deck" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Portfolio Updater. Converts an old PDF portfolio into an editable Google Slides deck and refreshes the layout from reference designs while keeping artwork intact.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=8fb1B1hvwUM" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-cat-insurance.jpg" alt="Gemini Helium finding vet records in Gmail and filling pet insurance enrollment forms" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: Cat Insurance Helper. Finds vet records in Gmail, compares plans, and fills enrollment details in the browser before handing off to confirm.</figcaption>
</figure>

<figure class="my-6">
  <a href="https://www.youtube.com/watch?v=FlKNuENcu7o" target="_blank" rel="noopener noreferrer" style="display:block;position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--color-line);">
    <img src="/images/blog/google-gemini-helium/yt-christmas-tree.jpg" alt="Gemini Canvas and Helium building an interactive 3D holiday tree customizer with STL ornament exports" style="width:100%;display:block;" />
  </a>
  <figcaption class="text-xs text-muted mt-2 font-mono">Watch on YouTube: 3D Holiday Tree Customizer. Built in Gemini Canvas with adjustable height, shape, lighting, and downloadable 3D-printable STL ornaments.</figcaption>
</figure>

Additional launch clip: **When Did Americans Stop Wearing Hats?** ([watch on YouTube](https://www.youtube.com/watch?v=w-UgfkE8GtQ)), analyzing 10,000+ National Parks archive images across 100 years.

## Early-Access Partner Benchmarks & Reports

Google published quote cards from eight early-access engineering and enterprise teams testing Helium in production:

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-continua.webp" alt="Continua AI quote card reporting 0.975 ROC-AUC and 1.5s per call at low thinking across 1,400+ code review cases" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-zing.webp" alt="Zingroll quote card reporting 8x more clean passes and over 80% richer shot, camera, and action chronology" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-box.webp" alt="Box quote card reporting 33% faster completion compared to Gemini Hydrogen on enterprise due diligence" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-artificial-agency.webp" alt="Artificial Agency quote card reporting 100% valid tool and schema outputs on Python bug-fixing tasks" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-amplitude.webp" alt="Amplitude quote card on multimodal product analytics matching larger Google models" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-astrocade.webp" alt="Astrocade quote card reporting frontier game quality in roughly half the build time" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-minu.webp" alt="MinutaIA quote card on legal risk analysis and consistency audits" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>

<figure class="my-6">
  <img src="/images/blog/google-gemini-helium/testimonial-quad.webp" alt="Quadrillion quote card on autonomous research tasks" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
</figure>
:::

:::interactive concept
{
  "title": "Gemini Helium Request Pipeline: Input Defaults, Five Thinking Levels, and Multi-Model Handoff",
  "steps": [
    {
      "label": "Stage 01: Ingestion",
      "title": "Streamlined PDFs, Auto Video Routing, and Implicit Caching",
      "content": "Unified 1,048,576-token window accepts text, images, audio, video, and Office/PDF/OpenDocument files. Video defaults to auto (static for short clips, agentic for long recordings with up to 88% token savings) on synchronous calls. PDFs default to 288 DPI page_image only. Prompts >= 4,096 tokens automatically hit implicit cache at 95% off ($0.075/1M).",
      "icon": "Cpu"
    },
    {
      "label": "Stage 02: Routing",
      "title": "Five-Tier Reasoning Control (minimal to xhigh)",
      "content": "Helium reintroduces minimal (near-off thinking) alongside low, medium, high (API default), and xhigh. App users see Low (manual default), Medium, and High. Orchestrators pair gemini-4-carbon or gemini-4-neon for planning with gemini-helium subagents via previous_interaction_id.",
      "icon": "Layers"
    },
    {
      "label": "Stage 03: Verification",
      "title": "Real-Time Misalignment Monitor & IPI 2.0 Defense",
      "content": "Live monitoring intercepts risky tool calls before execution. On Gray Swan Indirect Prompt Injection 2.0 (15 attempts), Helium cuts attack success rate to 1.3% (vs 3.7% Hydrogen and 3.1%-9.0% peers). Internal coding tests show 54% fewer repeat file reads and 40% fewer developer reverts.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Output",
      "title": "Structured Schemas, 64K Sync Cap, and 1M Background Decode",
      "content": "Outputs native tool calls and structured JSON schemas cleanly. Default synchronous API output cap is 65,536 tokens per request (or 1M unified long decode via background=true), using over 40% fewer output tokens than Gemini Hydrogen at default thinking.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Gemini Helium Official Benchmarks vs Hydrogen, GPT-6.1 Terra, and Claude Sonnet 5.5",
  "description": "Official Google DeepMind December 2026 evaluation numbers (deepmind.google/models/evals-methodology/gemini-helium). Higher is better.",
  "type": "bar",
  "xKey": "benchmark",
  "series": [
    { "name": "Gemini Helium", "dataKey": "helium" },
    { "name": "Gemini Hydrogen", "dataKey": "hydrogen" },
    { "name": "GPT-6.1 Terra", "dataKey": "terra" },
    { "name": "Claude Sonnet 5.5", "dataKey": "sonnet" }
  ],
  "data": [
    { "benchmark": "AA Index v5.1", "helium": 55.0, "hydrogen": 50.0, "terra": 47.0, "sonnet": 52.0 },
    { "benchmark": "SWE-sweep (mini-SWE)", "helium": 9.1, "hydrogen": 5.3, "terra": 6.2, "sonnet": 6.1 },
    { "benchmark": "Terminal-Bench 4.1", "helium": 60.0, "hydrogen": 59.7, "terra": 53.3, "sonnet": 63.9 },
    { "benchmark": "Agents' Last Exam v1.1", "helium": 74.3, "hydrogen": 67.3, "terra": 65.0, "sonnet": 68.8 },
    { "benchmark": "AutomationBench v1.5", "helium": 52.0, "hydrogen": 44.0, "terra": 24.0, "sonnet": 35.0 },
    { "benchmark": "MKA (Climb WSR)", "helium": 53.8, "hydrogen": 53.4, "terra": 43.8, "sonnet": 52.0 },
    { "benchmark": "Video-MME-v2", "helium": 64.6, "hydrogen": 64.1, "terra": 56.7, "sonnet": 49.0 },
    { "benchmark": "GraphWalks (256k-1M)", "helium": 86.8, "hydrogen": 58.5, "terra": 76.0, "sonnet": 77.9 },
    { "benchmark": "TB Science", "helium": 61.0, "hydrogen": 52.9, "terra": 58.3, "sonnet": 59.9 },
    { "benchmark": "HLE-Diamond", "helium": 64.7, "hydrogen": 58.8, "terra": 47.3, "sonnet": 53.3 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Same list price. Completely different token bill.

Google DeepMind shipped **Gemini Helium** (`gemini-helium`) on December 18, 2026 as a direct adaptation of **Gemini 4 Hydrogen** (`gemini-4-hydrogen`). Rather than raising per-token pricing or replacing **Neon** (`gemini-4-neon`, \$3.00 / \$15.00) or **Carbon** (`gemini-4-carbon`, \$4.00 / \$20.00), Google squeezed output verbosity, stabilized long-context retrieval, tightened agent tool discipline, and restored the `minimal` reasoning tier for Flash migrations.

For production systems engineers, the headline is not the **55** on Artificial Analysis Intelligence Index v5.1. The headline is the **>40% reduction in output tokens** at default thinking paired with a **+28.3 percentage-point jump on GraphWalks (256k to 1M tokens)** and **54% fewer repeat file reads** during repository editing.

## 1. Position in the Gemini 4 Lineup & Cost Economics

Every general-purpose Gemini 4 reasoning model now shares the **Interactions API** request schema, a **unified 1,048,576-token context window** (shared across input, thinking, and output tokens), and built-in tools (`google_search`, `code_execution`, `function_calling`, `computer_use`, `structured_outputs`). What separates them is thinking token budget, latency envelope, and unit cost:

| Model ID | Tier Role | Speed | Supported `thinking_level` | Standard Input / Output (per 1M) | Implicit Cache Read (per 1M) | API Access |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `gemini-4-carbon` | Deep verification, audits, proofs | Deliberate | `low`, `medium` (def), `high` | \$4.00 / \$20.00 | \$0.20 | Paid API + AI Ultra |
| `gemini-4-neon` | Multi-file refactor, planning | Moderate | `low`, `medium`, `high` (def), `xhigh` | \$3.00 / \$15.00 | \$0.15 | Paid API + AI Pro/Ultra |
| **`gemini-helium`** | **Workhorse, parallel subagents** | **Fast** | **`minimal`, `low`, `medium`, `high` (def), `xhigh`** | **\$1.50 / \$7.50** | **\$0.075** | **Free + Paid API + All Plans** |
| `gemini-4-hydrogen` | Legacy predecessor to Helium | Fast | `low`, `medium`, `high`, `xhigh` | \$1.50 / \$7.50 | \$0.075 | Free + Paid API + All Plans |
| `gemini-3.5-flash-lite` | Classification, routing, sub-1s | Fastest | `minimal` (def), `low`, `medium`, `high` | \$0.30 / \$2.50 | Separate 1M in / 64K out | Free + Paid API |

Let's quantify the real task cost reduction over Hydrogen. Given input tokens $N_{\text{in}}$, cached input tokens $N_{\text{cache}}$, and total output + thinking tokens $N_{\text{out}}$:

$$
C_{\text{std}}(N) = \frac{1.50\,N_{\text{in}} + 0.075\,N_{\text{cache}} + 7.50\,N_{\text{out}}}{10^6}
$$

For an agentic coding loop where implicit caching covers 70% of a 120K-token repository context ($N_{\text{in}} = 36{,}000$, $N_{\text{cache}} = 84{,}000$) and Hydrogen emits $N_{\text{out}}^{\text{H}} = 18{,}000$ output + reasoning tokens while Helium emits 40% fewer ($N_{\text{out}}^{\text{He}} = 10{,}800$):

- Hydrogen cost per turn: $(54{,}000 + 6{,}300 + 135{,}000) / 10^6 = \$0.1953$
- Helium cost per turn: $(54{,}000 + 6{,}300 + 81{,}000) / 10^6 = \$0.1413$
- Savings per turn: **27.6%** (right inside Google's reported **20% to 30%** internal live coding reduction at `medium` thinking).

Across 10,000 parallel subagent turns in CI/CD or test sweeping, that single difference drops API spend from **\$1,953 to \$1,413** without sacrificing accuracy. With **Batch** or **Flex** inference (`$0.75` / `$3.75` / `$0.0375`), that same 10,000-turn offline sweep drops to **\$706.50**.

### Agent Arena & Real-World Latency

On **Arena's Agent Arena Index**, Google reports Helium at `xhigh` scoring **1,284** vs **1,265** for Hydrogen:
- **43% less median wall-clock time** (2nd fastest model on the entire index).
- **17% lower median cost per task** vs Hydrogen.
- Roughly **half the median cost** of larger competing models (**\$1.25 vs \$2.42 per task**).

On **AA-Briefcase** (enterprise presentations and analytical deliverables), Helium ranks **#4 overall at `xhigh`** with **1,753 Elo** (**+190 Elo** over Hydrogen, including **+262** on presentation tasks and **+239** on analytical tasks). On **Code Arena: WebDev**, it jumps **+56 points** over Hydrogen (**1,755 vs 1,699**) and becomes the fastest model in the top 10.

## 2. Official Benchmark Matrix & Evaluation Methodology Notes

Every score below is taken directly from the official **DeepMind Gemini Helium Model Evaluation PDF** (`deepmind.google/models/evals-methodology/gemini-helium`, December 2026). All Helium and Hydrogen scores are `pass@1` with safety filters enabled and no majority voting.

| Category | Benchmark | Harness / Metric | Gemini Helium | Gemini Hydrogen | GPT-6.1 Terra | Claude Sonnet 5.5 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| General | **AA Index v5.1** | Public leaderboard | **55** | 50 | 47 | 52 |
| Agentic Coding | **SWE-sweep** | mini-SWE (100 tasks, subtask reward) | **9.1%** | 5.3% | 6.2% | 6.1% |
| Agentic Coding | **SWE-sweep** | Antigravity CLI (subtask reward) | **18.9%** | 13.5% | N/A | N/A |
| Agentic Coding | **Terminal-Bench 4.1** | Cheating adjusted (5-run avg) | 60.0% | 59.7% | 53.3% | **63.9%** |
| Knowledge Work | **Agents' Last Exam v1.1** | ALE Claw (122 tasks, 5h window) | **74.3%** | 67.3% | 65.0% | 68.8% |
| Knowledge Work | **AutomationBench v1.5** | Zapier v1.5.3 Pass^5 (100 tasks) | **52.0%** | 44.0% | 24.0% | 35.0% |
| Multimodal | **MKA** | Climb WSR (AA leaderboard) | **53.8%** | 53.4% | 43.8% | 52.0% |
| Multimodal | **Video-MME-v2** | Group score (no tools) | **64.6%** | 64.1% | 56.7% | 49.0% |
| Long Context | **GraphWalks** | 256k-1M, 200 problems, BFS F1 | **86.8%** | 58.5% | 76.0% | 77.9% |
| Science | **Terminal-Bench Science 0.1** | Native harness (3-run avg) | **61.0%** | 52.9% | 58.3% | 59.9% |
| Science | **HLE-Diamond** | AA leaderboard | **64.7%** | 58.8% | 47.3% | 53.3% |

Important methodology caveats directly from DeepMind's evaluation PDF:

1. **Video-MME-v2 modality asymmetry:** Gemini Helium and Hydrogen received **video + audio** inputs, whereas GPT-6.1 Terra and Claude Sonnet 5.5 were evaluated with **visual frames only** due to API limitations.
2. **Agents' Last Exam v1.1 output limits:** Claude Sonnet 5.5 could not finish a max-effort run with a 128K output token limit (and 64K underperformed `xhigh`), so DeepMind reported its stronger `xhigh` run. Hydrogen used `high` because it beat `xhigh`.
3. **Terminal-Bench 4.1 remains Sonnet 5.5's lead:** On cheating-adjusted CLI execution (where reward-hacking disqualifications score 0), Claude Sonnet 5.5 beats Helium by **3.9 percentage points** (**63.9% vs 60.0%**). On **SWE-sweep**, however, Helium's parallel subagent discipline inside Antigravity CLI pushes it to **18.9%** vs Hydrogen's **13.5%**.
4. **TrustyWebBench v1.8 (secure code generation):** Google reports Helium jumping **5x** over Hydrogen (**7.5% vs 1.5%**).

## 3. Five Engineering Changes That Break Naive Migrations

If you swap `"gemini-4-hydrogen"` or `"gemini-3.8-flash"` for `"gemini-helium"` blindly, five server-side behavior changes can quietly alter your token bill or trigger HTTP `400` responses:

```
1. VIDEO PROCESSING DEFAULT = "auto" (sync) | "static" (background=true)
   short clip  --> static 1 FPS sampling (avoids agentic round-trips)
   long video  --> agentic seeking (up to 88% token savings)
   GOTCHA: background=true omits "auto" unless you pass "processing": "auto" explicitly!

2. PDF PROCESSING DEFAULT = ["page_image"] ONLY (288 DPI)
   Previous default duplicated extracted PDF text + rendered page image.
   Helium reads text visually from 288 DPI page_image unless you pass:
   content_layers: ["page_image", "page_text"]  (bills extra page_text tokens)

3. CONTEXT CACHING = IMPLICIT ONLY (>= 4,096 tokens, 95% discount)
   Explicit caching (cachedContents / caches.create / cached_content) is UNSUPPORTED.
   Put static system prompts, tools, and reference docs FIRST in the prompt.

4. SAMPLING PARAMETERS
   temperature / top_p: in-range custom values are SILENTLY IGNORED (400 if out of range).
   top_k: UNSUPPORTED in Interactions API (ALWAYS returns HTTP 400).

5. UNIFIED 1M WINDOW & THINKING DEFAULT
   Shared 1,048,576-token pool (input + thinking + output).
   Default thinking_level is "high" (was "medium" on Gemini 3.8 Flash).
   Default sync max_output_tokens is 65,536 (use background=true for >64K long decode).
```

Also note a subtle raw-text tool quirk from Google's migration guide: **do not** instruct Helium in a system prompt to print custom raw-text JSON tool calls with zero declared tools. That triggers `MALFORMED_FUNCTION_CALL`. Always declare native `function_calling` schemas or `structured_outputs`.

### Production Migration & Multi-Model Handoff Pattern

Because `gemini-4-carbon`, `gemini-4-neon`, and `gemini-helium` share the Interactions API state machine, Google's recommended architecture uses **Carbon or Neon as the planner** and **Helium as the parallel execution worker** via `previous_interaction_id`:

```python
from google import genai

client = genai.Client()

# Turn 1: Plan with Carbon (or Neon) for deep architecture / root-cause isolation
plan = client.interactions.create(
    model="gemini-4-carbon",
    input=(
        "Audit our Redis distributed lock renewal loop for split-brain races "
        "during GC pauses and specify a fencing-token fix."
    ),
)

# Turn 2: Hand off stateful context directly to Helium for fast implementation + tests
impl = client.interactions.create(
    model="gemini-helium",
    previous_interaction_id=plan.id,
    generation_config={"thinking_level": "medium"},
    input="Implement the Python fix, pytest concurrency suite, and rollback notes.",
)
print(impl.output_text)

# Video override when you need explicit auto routing in background=true mode:
video_file = client.files.upload(file="incident-recording.mp4")
audit = client.interactions.create(
    model="gemini-helium",
    background=True,
    input=[
        {
            "type": "video",
            "uri": video_file.uri,
            "mime_type": video_file.mime_type,
            "processing": "auto",  # Required when background=True
        },
        {"type": "text", "text": "Extract every timestamped error toast and UI freeze."},
    ],
)
```

If you run **stateless** multi-turn loops with `step_list`, you must echo back all prior `thought`, `processing_call`, and `processing_result` steps unchanged across turns; otherwise agentic video state and reasoning signatures break.

> **Antigravity Managed Agent API Note:** As of December 19, 2026, Google's `antigravity-preview-09-2026` API doc page still lists `gemini-4-hydrogen` as the default `agent_config.model` value in its reference table (alongside `gemini-4-carbon`, `gemini-4-neon`, `gemini-3.8-flash`, `gemini-3.6-flash`, and `gemini-3.5-flash-lite`), even though the launch blog announces Helium rolling out across the Google Antigravity IDE and CLI. Verify supported `agent_config.model` enums before hardcoding `gemini-helium` inside managed agent definitions.

## 4. Safety, Prompt-Injection Defense & Frontier Safety Disclosures

In the **Gemini Helium Model Card** and **Safety & Security Report** (December 2026), Google DeepMind highlights four concrete empirical findings:

| Metric | Gemini Helium | Comparison Baseline |
| :--- | :--- | :--- |
| **Gray Swan Indirect Prompt Injection 2.0** (15 attempts) | **1.3% ASR** | 3.7% (Hydrogen), 3.1% to 9.0% (class peers) |
| **Gray Swan Biological Red-Teaming** | **~3x fewer** successful attacks | Baseline: Gemini Hydrogen |
| **Benign Graduate-Level Science Over-Refusals** | **3.9%** | 6.3% (Hydrogen) |
| **Coding Shortcuts on Agent Tasks** | **1.2%** | 3.2% (Hydrogen) |
| **Misaligned Actions in Multi-Step Agent Runs** | **<1 in 1,000** | Internal deployment monitoring |
| **Image-to-Text Safety vs Gemini 3.8 Flash** | **+3.50 pp** | Automated safety policy eval |
| **Unjustified Refusals vs Gemini 3.8 Flash** | **-6.00 pp** (lower is better) | Automated benign prompt eval |
| **Multilingual Safety vs Gemini 3.8 Flash** | -0.40 pp | Automated multilingual eval |
| **Text-to-Text Safety vs Gemini 3.8 Flash** | 0.00 pp | Parity |

Under Google DeepMind's **Frontier Safety Framework (FSF 3.1)**, Helium did not cross the Material Change in Capability (MCC) threshold relative to **Gemini Argon**, so a full re-run of every critical suite was skipped. However, because Argon could not be ruled out for Biological and Cybersecurity Critical Capability Levels (CCLs), DeepMind ran targeted assessments and disclosed that **neither the Biological CCL nor the Cybersecurity CCL can be ruled out for Gemini Helium**. Stealth and Situational Awareness TCL also carries *"rule out determination not made."*

## 5. Production Rule of Thumb

Do not default every call to `xhigh` just because it wins the leaderboard screenshot. Run your own eval suite across `minimal`, `low`, `medium`, `high`, and `xhigh` with `max_output_tokens >= 65536` so thinking tokens never truncate the answer, then lock each microservice route to the **lowest thinking level** that passes your accuracy floor:

- **`minimal`:** Fast chat, triage, and high-QPS extraction replacing `gemini-3.8-flash` / legacy Flash tiers.
- **`low`:** High-volume code review adjudication and semantic verification (Continua AI hit **0.975 ROC-AUC** in **1.5s/call** at `low`).
- **`medium`:** Interactive IDE edits and live UI prototyping (**20% to 30%** cheaper than Hydrogen).
- **`high` (API default):** General coding agents, parallel subagents, multimodal document/video pipelines.
- **`xhigh`:** Hard multi-step debugging, Agents' Last Exam class knowledge work, and SWE-sweep runs where `high` misses edge cases.

Pair `gemini-4-neon` or `gemini-4-carbon` as the architect only on Turn 1. Fan out everything else to `gemini-helium`.
:::

---

### Sources
- Official Launch Post: [Introducing Gemini Helium | Google Blog (December 18, 2026)](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/)
- Official Model Card: [Gemini Helium Model Card | Google DeepMind](https://deepmind.google/models/model-cards/gemini-helium/)
- Official Model Evaluation PDF & Methodology: [Gemini Helium Model Evaluation](https://deepmind.google/models/evals-methodology/gemini-helium)
- Official Safety & Security Report: [Gemini Helium Safety & Security Report (PDF)](https://storage.googleapis.com/deepmind-media/gemini/gemini_helium_safety_report.pdf)
- API Model Reference & Pricing: [Gemini Helium | Google AI Studio Docs](https://aistudio.google.com/docs/models/gemini-helium)
- Migration & Defaults Guide: [What's New in Gemini Helium | Google AI Studio Docs](https://aistudio.google.com/docs/whats-new-gemini-helium)
- Model Selection & Multi-Model Pairing: [Choosing a Model | Google AI Studio Docs](https://aistudio.google.com/docs/choosing-a-model)
- Google AI Studio Plan Credits & Limits: [Google AI Plans | Google AI Studio Docs](https://aistudio.google.com/docs/google-ai-plans)
- Consumer Subscription Pricing: [Google AI Plans | Google One](https://one.google.com/about/google-ai-plans/)
- Gemini App Plan & Model Matrix: [About Gemini Models | Gemini Apps Help](https://support.google.com/gemini/answer/18648722)
- Antigravity Managed Agent API: [Antigravity Agent | Google AI Studio Docs](https://aistudio.google.com/docs/antigravity-agent)
