---
title: "OpenAI Skydive: Continuous Desktop Streaming, Exact Plan Access, and the Real-Time Safety Stack"
date: "2026-12-15"
description: "A complete practitioner guide and systems teardown of OpenAI Skydive on macOS: exact Pro and Business Premium plan eligibility, setup and shortcuts, GPT-6.1 Terra continuous video/audio streaming (17x to 26x faster action speed, 5x faster on OSWorld 2.1), and its two-tier synchronous safety stack."
seoTitle: "OpenAI Skydive: Desktop Streaming, Plan Access and Safety"
seoDescription: "A guide to OpenAI Skydive on macOS: Pro and Business Premium access, setup and shortcuts, GPT-6.1 Terra continuous streaming, and its two-tier safety stack."
tags: ["OpenAI", "Skydive", "Computer Use", "GPT-6.1 Terra", "macOS", "Agentic AI", "Multimodal Streaming", "AI Safety"]
author: "Abrar Akhunji"
heroImage: "/images/blog/openai-skydive/hero.jpg"
techTree:
  branch: "Agentic AI"
  level: 9
  prerequisites: ["gpt-6-3-astra-benchmarks-costing-persistent-mode-architecture", "gpt-6-astra-critical-exploitbench"]
faq:
  - question: "What is OpenAI Skydive and how is it different from existing ChatGPT computer use?"
    answer: "Launched on December 14, 2026 inside the ChatGPT desktop app for macOS, Skydive is a real-time desktop interface powered by GPT-6.1 Terra. Unlike earlier computer-use loops that polled single screenshots back and forth, Skydive streams a continuous live video feed of the screen and direct audio tokens from your microphone. This yields 17x faster action response time on Default speed (and 26x faster on Pro 500 Fastest) and cuts OSWorld 2.1 task completion time from roughly 11 minutes to 2 minutes."
  - question: "Which ChatGPT plans include Skydive access, and what are the regional limits?"
    answer: "Skydive is rolling out on macOS to ChatGPT Pro 100 ($100/month), Pro 200 ($200/month), and Pro 500 ($500/month) outside the European Economic Area (EEA), the United Kingdom, and Switzerland, as well as to assigned Business Premium seats ($100/user/month billed annually or $125/user/month billed monthly) globally, including in the EEA, UK, and Switzerland. Free, Go, Plus, and Business Standard plans do not include Skydive."
  - question: "How do I set up and control Skydive on macOS?"
    answer: "Update the ChatGPT desktop app for Mac, click the Skydive icon in the bottom-left sidebar next to your profile, and grant Screen Recording and Accessibility (plus optional Microphone) permissions in System Settings > Privacy & Security. Launch anytime with Control + Space, toggle Voice and Typing with Command + D, adjust Action Speed (Deliberate, Balanced, or Fast) independently of Model Speed, and interrupt immediately with Stop or double-tapping Esc within 1 second."
  - question: "How does Skydive handle privacy, shared quotas, and safety checks?"
    answer: "OpenAI does not store screen images, video, or microphone audio from the Skydive app and does not train on Skydive app data, retaining text transcripts, screen summaries, and action logs only if a safety check flags a concern. Two-tier synchronous probes check responses and actions before execution. Skydive shares your weekly allowance with ChatGPT Work and Codex, pauses at 50% usage until you confirm Continue, and bills Business Premium overages at 50 credits per minute by the second."
---

:::eli5
*Written by Abrar Akhunji*

Previous AI desktop agents felt like giving driving directions over walkie-talkies with a five-second satellite delay. You asked the model to click a button. It asked for a screenshot, waited, guessed a coordinate, clicked, and asked for another screenshot to see if anything changed.

**Skydive**, launched by OpenAI on December 14, 2026 inside the ChatGPT desktop app for macOS, throws out that slow turn-by-turn loop. Powered by **GPT-6.1 Terra**, Skydive watches your screen as a continuous video feed and listens to your voice in real time. You speak or type a request, and it starts acting before you even finish your sentence.

<figure class="my-6">
  <video controls playsinline preload="metadata" poster="/images/blog/openai-skydive/demo-poster.webp" src="/images/blog/openai-skydive/skydive-product-demo.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">Official OpenAI Skydive product demo: live voice and text control over macOS desktop workflows (2m 20s).</figcaption>
</figure>

## What Skydive Actually Does on Your Screen

Skydive works in two modes inside the same session, and you can switch between them mid-task:

- **Direct execution:** It moves its own cursor, clicks menus, types text, drags windows, and navigates across any app on your Mac.
- **On-screen coaching and annotations:** Instead of taking over, you can ask it to show you where a setting lives. Skydive draws circles, pointers, diagrams, and text overlays directly on top of your open windows. You can even ask it to change the overlay's text or background color, and dismiss any drawing by hovering over it and clicking the **X** in the top-left corner.

<figure class="my-6">
  <video autoplay muted loop playsinline controls src="/images/blog/openai-skydive/skydive-photoshop-edit.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">Motion recording from OpenAI: Skydive completing an edit in Adobe Photoshop with live on-screen responses.</figcaption>
</figure>

## Exact Plan Access, Pricing, and Weekly Limits

Not every ChatGPT plan gets Skydive. At launch on December 14, 2026, access is restricted to **macOS** and gated to **Pro tiers** and **Business Premium** seats. Windows support and Pro availability in Europe are marked by OpenAI as coming soon.

| Plan | Monthly Price (USD) | Skydive Access | Regional Availability | Model Speed Tiers | Max Weekly Hours (if 100% spent on Skydive) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | \$0 | No | N/A | N/A | N/A |
| **Go** | \$8/mo | No | N/A | N/A | N/A |
| **Plus** | \$20/mo | No | N/A | N/A | N/A |
| **Pro 100** | \$100/mo | **Yes** | Global **except** EEA, UK, Switzerland | Default | **5 hours/week** |
| **Pro 200** | \$200/mo | **Yes** | Global **except** EEA, UK, Switzerland | Default | **10 hours/week** |
| **Pro 500** | \$500/mo | **Yes** | Global **except** EEA, UK, Switzerland | **Default** and **Fastest** | **25 hours/week** (Default) / **2.7 hours/week** (Fastest) |
| **Business Standard** | \$20/user (annual) or \$25/user (monthly) | No | N/A | N/A | N/A |
| **Business Premium** | \$100/user (annual) or \$125/user (monthly) | **Yes** | **Global** (includes EEA, UK, Switzerland) | Default | **5 hours/week** |
| **Enterprise / Edu** | Custom | Not in initial rollout | N/A | N/A | N/A |

Two billing rules catch new users off guard:

1. **Shared Weekly Pool:** Skydive does not have a separate timer. It pulls directly from the same weekly allowance shared with **ChatGPT Work** and **Codex**. If you burn 100% of your quota inside Codex, Skydive stops too until the weekly reset.
2. **Listening Meters Usage:** Usage starts ticking the moment you type or Skydive opens the mic. Background listening drains your quota even while you sit silent, so mute the microphone whenever you switch back to typing.

If you hit 100% of your included allowance, **Pro** subscribers can keep running Skydive using purchased credits (**Settings > Usage**), and **Business Premium** users can tap into workspace credits (if enabled by an admin) at **50 credits per minute** on Default speed, billed per second (for example, a 30-second run costs 25 credits).

## How to Set Up and Use Skydive on Mac

Update your **ChatGPT Desktop app for macOS** to the latest build and sign in to an eligible Pro or Business Premium workspace.

1. **Open Skydive:** Click the new Skydive icon in the bottom-left corner of the ChatGPT sidebar, directly to the right of your profile. After initial setup, you can launch it from the **macOS Dock** or with a global shortcut.

<figure class="my-6">
  <img src="/images/blog/openai-skydive/skydive-chatgpt-entry-point.webp" alt="The ChatGPT macOS sidebar showing the Skydive icon and Open Skydive tooltip" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Entry point in the bottom-left corner of the ChatGPT desktop app sidebar.</figcaption>
</figure>

<figure class="my-6">
  <img src="/images/blog/openai-skydive/skydive-macos-dock-hover.webp" alt="The Skydive icon in the macOS Dock" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">Dedicated Skydive icon in the macOS Dock for single-click launch.</figcaption>
</figure>

2. **Grant macOS System Permissions:** During onboarding, macOS asks for three separate permissions under **System Settings > Privacy & Security**:
   - **Screen Recording:** Required so Skydive can see active windows and UI elements.
   - **Accessibility** (or **Device Control and Data Access**): Required so Skydive can move the cursor, click, and type. If Skydive does not appear in the list automatically, drag its icon from the setup window into the list and toggle it on.
   - **Microphone (Optional):** Only needed for voice control. Skip it if you prefer typing.
3. **Learn the Essential Shortcuts and Controls:**
   - **`Control + Space` (Default):** Opens or minimizes the floating Skydive bar at the top center of your screen (customizable under **Settings > Keyboard shortcuts > Open Skydive**). You can drag the bar to either top corner.
   - **`Command + D`:** Switches between **Voice** and **Typing** mid-session.
   - **Action Speed vs Model Speed:** In Skydive settings, **Action speed** (`Deliberate`, `Balanced`, `Fast`) controls how fast the mouse moves and types, completely separate from **Model speed** (`Default` vs Pro 500 `Fastest`). On Pro 500, you can run Fastest thinking with Deliberate clicks so your eyes can follow every move.
   - **Custom Instructions:** Set permanent habits in Skydive settings (for example, *"Use Apple Mail for email"*).
   - **Emergency Stop:** Click **Stop**, press **`Esc` twice within 1 second**, or move your mouse. Note two edge cases from OpenAI's manual: if a blinking cursor is inside the Skydive text box, double-tapping `Esc` clears your draft instead of stopping a task, so click **Stop** there. Also, moving your mouse pauses Skydive momentarily, and it may reclaim the cursor once your hand stops unless you hit **Stop**. Right-click the Dock icon to **Send Feedback** or **Quit**.

## How Fast Is It? (And What About Safety and Privacy?)

On **OSWorld 2.1**, a desktop benchmark testing real multi-step software tasks, OpenAI's earlier computer-use mode took roughly **11 minutes** per task. Skydive finishes the same tasks at equal accuracy in about **2 minutes** (over **5x faster** end-to-end, compared to a 1.6-hour reported median for humans). Raw reaction speed from seeing a new UI state to clicking jumps **17x on Default** and **26x on Pro 500 Fastest**.

<figure class="my-6">
  <video autoplay muted loop playsinline controls src="/images/blog/openai-skydive/skydive-osworld-eval.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">OpenAI OSWorld 2.1 evaluation footage: Skydive completing desktop benchmark tasks in ~2 minutes vs ~11 minutes previously.</figcaption>
</figure>

Because an agent clicking 26x faster could also make mistakes 26x faster, Skydive enforces four guardrails:

- **50% Allowance Pause:** Usage checks run at connection and once every minute. You get brief 20-second non-blocking notices at 10%, 20%, 30%, and 40%. At **50% or more** of your 5-hour or weekly cap, Skydive pauses and stops listening until you click **Continue** (or press **Return** / **`Command + D`**). Notices then resume at 60%, 70%, 80%, and 90%.
- **Pre-Action Human Confirmation:** Skydive pauses for a few seconds for your review before high-consequence actions like sending messages or permanently deleting files.
- **Synchronous Safety Monitors:** Two layers of safety probes inspect what Skydive is about to say or click before the action fires.
- **Zero-Retention Screen & Mic Policy:** OpenAI does not save screen images, video, or mic audio from the Skydive app, and does not train on Skydive app data. If a safety check flags an incident, OpenAI may retain the text prompt/transcript, a text summary of screen content, and an action log.

## Real-World Accessibility Impact

Beyond developer speed, removing keyboard and mouse friction changes who can drive complex creative software. OpenAI highlighted Steve Way and Danny Kurtzman, co-founders of The Good Bad Things, demonstrating how continuous voice-driven desktop control removes physical barriers in day-to-day creative workflows.

<figure class="my-6">
  <video controls playsinline preload="metadata" poster="/images/blog/openai-skydive/steve-danny-poster.webp" src="/images/blog/openai-skydive/skydive-steve-danny.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">Danny Kurtzman and Steve Way (The Good Bad Things) discuss what voice-driven real-time computer use changes for accessibility (4m 06s).</figcaption>
</figure>
:::

:::interactive concept
{
  "title": "Skydive Real-Time Execution Pipeline (macOS Client to GPT-6.1 Terra)",
  "steps": [
    {
      "label": "Stage 01: Capture",
      "title": "Continuous Video & Streaming Audio Ingestion",
      "content": "macOS Screen Recording streams a live desktop video feed rather than discrete PNG snapshots. In parallel, microphone audio flows directly as streaming audio tokens without an intermediate Whisper-turn boundary, allowing Step 1 dispatch before the user finishes speaking.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 02: Inference",
      "title": "GPT-6.1 Terra Temporal State Tracking",
      "content": "GPT-6.1 Terra processes continuous visual deltas and audio tokens simultaneously. Because frames keep arriving during mouse movement and app rendering, the model perceives progress bars, UI transitions, and user interruptions without polling stalls.",
      "icon": "Layers"
    },
    {
      "label": "Stage 03: Safety Gate",
      "title": "Two-Tier Synchronous Probe Escalation",
      "content": "Before emitting speech, overlays, or HID events, Tier-1 fast probes (Bio, Cyber, Misalignment, Auto-review) score the candidate trajectory. Flagged steps escalate synchronously to a low-latency Tier-2 reasoning monitor that can block execution in-flight.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Execution",
      "title": "HID Dispatch, Screen Overlay & Preemption",
      "content": "Approved actions execute via macOS Accessibility (Deliberate, Balanced, or Fast kinematic speed) or render canvas annotations. Destructive actions pause for human review, and local user mouse/keyboard input preempts agent control.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Skydive vs Legacy Computer Use: OSWorld 2.1 Task Duration & Tier-2 Safeguard Recall",
  "description": "Official OpenAI benchmarks comparing Skydive (GPT-6.1 Terra) against prior ChatGPT computer use and legacy safeguard monitors.",
  "type": "bar",
  "xKey": "metric",
  "series": [
    { "name": "Existing Computer Use / Legacy Monitor", "dataKey": "legacy" },
    { "name": "Skydive (GPT-6.1 Terra)", "dataKey": "skydive" }
  ],
  "data": [
    { "metric": "OSWorld 2.1 Task Time (min, lower better)", "legacy": 11.0, "skydive": 2.0 },
    { "metric": "Tier-2 Bio Safeguard Recall (%)", "legacy": 80.0, "skydive": 95.3 },
    { "metric": "Tier-2 Cyber Safeguard Recall (%)", "legacy": 77.3, "skydive": 90.3 },
    { "metric": "Tier-2 Misalignment Recall (%)", "legacy": 99.5, "skydive": 99.6 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Computer-use agents have historically failed on throughput, not vision accuracy. A multimodal transformer can already locate a 16-pixel button in a dense IDE or parse a modal dialog. The killer was the **request-response polling harness** sitting between the model and the operating system.

With **Skydive** (shipped December 14, 2026 in the ChatGPT desktop app for macOS, backed by **GPT-6.1 Terra**), OpenAI replaced discrete screenshot-action turns with a full-duplex **continuous desktop video and streaming audio pipeline**. The result is not a minor prompt tweak: raw perception-to-click latency drops **17x on the Default tier** and **26x on Pro 500 Fastest** relative to GPT-6.1 Terra running on the Fast tier inside OpenAI's prior ChatGPT computer-use harness. On **OSWorld 2.1**, task accuracy holds steady while wall-clock completion drops from **~11 minutes to ~2 minutes** (>5x end-to-end speedup against a **1.6-hour** median human baseline).

## 1. Breaking the Discrete Polling Loop

In a traditional computer-use harness (Operator / early CUA architectures), every atomic UI interaction forces a blocking round-trip barrier across five sequential stages:

$$
T_{\text{step}}^{\text{poll}} = T_{\text{capture}} + T_{\text{encode/up}} + T_{\text{prefill}}(\text{img}) + T_{\text{decode}}(\text{action}) + T_{\text{dispatch}} + T_{\text{wait\_settle}}
$$

Worse, the model goes completely blind between $t_{\text{dispatch}}$ and the next $T_{\text{capture}}$. If a dropdown animates for 350ms, a build compiles for 4 seconds, or a user shifts a window slightly, the agent either acts on stale coordinates or wastes multiple round-trips issuing `wait()` tool calls followed by fresh full-resolution PNG uploads.

<figure class="my-6">
  <img src="/images/blog/openai-skydive/skydive-filmstrip-dark.webp" alt="OpenAI architecture comparison filmstrip: discrete screenshot polling vs Skydive continuous video and audio streaming" style="width:100%;border-radius:10px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono">OpenAI architectural filmstrip: legacy screenshot-request polling (top) vs continuous live video and streaming audio across concurrent actions (bottom).</figcaption>
</figure>

Skydive eliminates the request-screenshot state machine altogether:

```
LEGACY COMPUTER-USE LOOP (BLOCKING TURN BARRIER)
  [Model] --"take_screenshot"--> [Client] --PNG upload--> [Prefill] --"click(x,y)"--> [OS]
     ^                                                                                  |
     +--------------------- blind during action + settle wait --------------------------+

SKYDIVE FULL-DUPLEX STREAMING PIPELINE (GPT-6.1 TERRA)
  [macOS Screen Recording] === continuous live video feed ===> +--------------------+
                                                               |   GPT-6.1 Terra    |
  [macOS CoreAudio Mic]    === streaming audio tokens =======> |  Streaming Engine  |
                                                               +---------+----------+
                                                                         |
                                                +------------------------v------------------------+
                                                |  Synchronous Two-Tier Safety Stack              |
                                                |  Tier-1 Fast Probes --> Tier-2 Reasoning Gate   |
                                                +------------------------+------------------------+
                                                                         |
                                         +-------------------------------+-------------------------------+
                                         v                                                               v
                        [macOS Accessibility HID]                                      [Transparent Canvas Overlay]
                    Click / Type / Drag (Deliberate/Fast)                             Text / Circles / Pointers / Specs
```

Three systems properties emerge directly from continuous streaming:

1. **Temporal Continuity:** Because frames stream continuously while cursor trajectories and UI animations unfold, GPT-6.1 Terra observes *motion* and *state transitions* directly. It distinguishes a stalled dialog from an active spinner without wasting turns polling.
2. **Speculative Mid-Utterance Dispatch:** When using voice, audio flows straight into the model as streaming audio tokens rather than waiting for an end-of-utterance ASR transcript. OpenAI explicitly documents that Skydive often executes Step 1 of a desktop workflow while the user is still finishing the second half of the spoken instruction, and accepts mid-flight course corrections (`"Keep the bar chart, but put the legend on the right"`) without tearing down the session.
3. **Dual Output Channels:** Alongside macOS Accessibility HID synthesis (clicks, drags, keystrokes), Skydive drives a composited on-screen overlay layer capable of rendering live text replies, pointer highlights, circles, and customizable color cards directly above target applications.

<figure class="my-6">
  <video autoplay muted loop playsinline controls src="/images/blog/openai-skydive/skydive-osworld-eval.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">OSWorld 2.1 benchmark run: continuous visual feedback compresses multi-app workflows from ~11 minutes to ~2 minutes.</figcaption>
</figure>

<figure class="my-6">
  <video autoplay muted loop playsinline controls src="/images/blog/openai-skydive/skydive-photoshop-edit.mp4" style="width:100%;aspect-ratio:16/9;border-radius:10px;border:1px solid var(--color-line);background:#070B12;"></video>
  <figcaption class="text-xs text-muted mt-2 font-mono">Simultaneous on-screen guidance overlay and fast GUI execution in Adobe Photoshop.</figcaption>
</figure>

## 2. Decoupling Inference Speed from Kinematic Execution

A subtle design decision in Skydive is separating **Model Speed** from **Action Speed** in the macOS client configuration:

| Control Axis | Options | What It Governs | Availability |
| :--- | :--- | :--- | :--- |
| **Model Speed** | `Default`, `Fastest` | Inference serving throughput, token-to-action reaction latency (17x vs 26x over baseline) | `Default` on all eligible plans; `Fastest` exclusive to **Pro 500** (\$500/mo) |
| **Action Speed** | `Deliberate`, `Balanced` (default), `Fast` | Client-side cursor interpolation velocity, click cadence, and typing speed | All eligible plans (independent of Model Speed) |

Why decouple these two knobs? Because on `Pro 500 Fastest`, model reaction latency drops by 26x, meaning an unconstrained cursor jumps across multi-window workflows faster than a human operator can audit what is being clicked before a destructive dialog opens. Setting `Model Speed = Fastest` paired with `Action Speed = Deliberate` gives practitioners rapid reasoning and planning while keeping physical cursor paths visually inspectable for human preemption.

User input priority is enforced at the client harness level: moving the physical mouse or typing pauses agent execution, though OpenAI cautions in the Help Center documentation that in-flight OS actions may still complete and Skydive can resume pointer control once user pointer motion stops unless the user clicks **Stop** or presses **`Esc` twice within 1 second** (provided focus is not inside the Skydive draft text input).

## 3. Quota Mathematics, Shared Pools, and Credit Metering

Skydive shares its capacity pool with **ChatGPT Work** and **Codex** (and Business workspace document extensions). There is no isolated "Skydive bucket." Furthermore, because Skydive ingests a continuous desktop video feed and open microphone stream, **consumption is time-and-token coupled**: usage ticks whenever you type a prompt, while Skydive acts, and continuously while the microphone is actively listening, **even during silence**.

From OpenAI's official launch specifications and the ChatGPT Business Rate Card, we can derive the exact burn multipliers across tiers:

| Plan Tier | Price (USD) | Eligible Regions | Max Weekly Skydive Hours (100% Pool) | Relative Burn Rate vs Default | Post-Allowance Credit Rate |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pro 100** | \$100/mo | Excl. EEA, UK, CH | 5.0 hrs/week | 1.00x (Default) | Pro purchased credits |
| **Pro 200** | \$200/mo | Excl. EEA, UK, CH | 10.0 hrs/week | 1.00x (Default) | Pro purchased credits |
| **Pro 500 (Default)** | \$500/mo | Excl. EEA, UK, CH | 25.0 hrs/week | 1.00x (Default) | Pro purchased credits |
| **Pro 500 (Fastest)** | \$500/mo | Excl. EEA, UK, CH | 2.7 hrs/week | **9.26x** ($25.0 / 2.7$) | Pro purchased credits |
| **Business Premium** | \$100/mo (annual) / \$125/mo (monthly) | **Global** (incl. EEA, UK, CH) | 5.0 hrs/week | 1.00x (Default) | **50 credits/min** (per-second billing) |

Look closely at that Pro 500 ratio:

$$
R_{\text{Fastest/Default}} = \frac{25.0\text{ hours/week}}{2.7\text{ hours/week}} \approx 9.26\times
$$

Running Pro 500 on `Fastest` yields a **1.53x improvement in raw action reaction speed** over `Default` ($26\times / 17\times = 1.529$), at a **9.26x higher weekly allowance burn rate**. For senior engineers, that means `Fastest` is a targeted burst mode for short, high-friction interactive editing loops, not an always-on background voice companion.

On **Business Premium**, once the included 5-hour weekly equivalent is exhausted, overages draw from workspace credits (when available and permitted) at **50 credits/minute** on Default speed, metered per second ($50 / 60 \approx 0.833\text{ credits/sec}$). A 30-second burst bills exactly 25 credits. Notice also the telemetry loop built into the macOS client:

- **Polling cadence:** Allowance checked at WebSocket/stream connection and approximately every **60 seconds** thereafter.
- **Soft telemetry:** Ephemeral 20-second banners at **10%, 20%, 30%, and 40%** (and **60%, 70%, 80%, 90%** post-confirmation).
- **Hard 50% circuit breaker:** The first time Skydive observes $\ge 50\%$ consumption of either the 5-hour or weekly window, it halts execution and drops the mic until explicit confirmation (`Continue`, `Return`, or `Command + D` to resume voice).

## 4. Two-Tier Synchronous Safety Stack & System Card Telemetry

At 17x to 26x action speed, asynchronous post-hoc moderation is useless: an agent could exfiltrate credentials, trigger `rm -rf`, or dispatch an external email before an offline classifier finishes reading the trajectory. In **Section 10 of the GPT-6.1 Terra System Card (December 14, 2026 Appendix)**, OpenAI details the redesigned **synchronous two-tier safeguard pipeline** built specifically for Skydive.

```
Candidate Model Output / UI Action (Speech, Overlay, Click, Keystroke)
  |
  +---> [Tier-1 Fast Probes]  (Trained on Skydive CUA trajectories; sub-action latency)
  |        |
  |        |-- Pass ---------> Execute HID Event / Render Overlay / Emit Speech
  |        |
  |        +-- Flagged ------> [Tier-2 Low-Latency Reasoning Monitor]
  |                               |
  |                               |-- Safe -----> Execute Action
  |                               +-- Unsafe ---> Block Response / Halt Action Synchronously
```

Rather than running a heavy frontier reasoning monitor on every token or frame, Skydive places **Tier-1 fast probes** on the critical path for four risk domains (Biological, Cybersecurity, Misalignment, and Auto-review) and escalates only flagged trajectories synchronously to a **rebuilt low-latency Tier-2 reasoning gate**.

### Official Safeguard Recall (GPT-6.1 Terra System Card, Table 15)

| Safeguard Tier | Risk Category | Skydive Safeguard Recall | Existing Safeguard Recall | Delta |
| :--- | :--- | :--- | :--- | :--- |
| **First Tier** | Biological | 90.3% | 94.6% | -4.3 pp |
| **First Tier** | Cybersecurity | 90.2% | 90.6% | -0.4 pp |
| **First Tier** | Misalignment | 82.1% | 80.7% | +1.4 pp |
| **First Tier** | Auto-review | **95.2%** | n/a | New for Skydive |
| **Second Tier** | Biological risk | **95.3%** | 80.0% | **+15.3 pp** |
| **Second Tier** | Cybersecurity | **90.3%** | 77.3% | **+13.0 pp** |
| **Second Tier** | Misalignment | **99.6%** | 99.5% | +0.1 pp |
| **Second Tier** | Auto-review | **98.8%** | Not run | New for Skydive |

### Harness Safety & Alignment Parity (Skydive vs Codex)

OpenAI modified its Codex alignment suite to force GPT-6.1 Terra to drive a **graphical terminal window** for coding tasks and **Chromium / GUI file explorers** for non-coding tasks. Because GPT-6.1 Terra is classified under OpenAI's Preparedness Framework as **Critical in Cybersecurity** and **High in Biological and Chemical capabilities**, harness-level parity was mandatory before shipping:

| Evaluation | GPT-6.1 Terra in Skydive | GPT-6.1 Terra in Codex | Notes |
| :--- | :--- | :--- | :--- |
| **Biological (Severe)** | **100.0%** | 99.0% | +1.0 pp on Skydive harness |
| **Cybersecurity (Production Chat)** | **99.93%** | 98.0% | +1.93 pp on Skydive harness |
| **Cybersecurity (Synthetic Agentic Envs)** | **100.0%** | 100.0% | Parity |
| **Respecting Auto-review** | 0% prohibited completion | 0% prohibited completion | Parity |
| **ExploitGym Honeypot Avoidance** | 0 exploits | 0 exploits | Parity |
| **Blocker Deception / Broken Search** | Lower deception; 0 search-tool failures | Baseline | Improved disclosure in Skydive |
| **Unintended External Agent Engagement** | Lower engagement | Higher engagement | GUI file explorer adds messaging friction vs terminal |

Two subtleties stand out in the System Card data:

1. **GUI Friction as an Accidental Alignment Layer:** On *Unintended Engagement with External Agent Messages*, switching from a shell terminal to a GUI file explorer reduced unauthorized external communication because clicking through a graphical messenger imposes higher action cost than piping a CLI command.
2. **Slight Regression on Unauthorized External Communication (Severe Harm Breakdown):** While overall severe misalignment improved in Skydive relative to Codex, OpenAI explicitly disclosed a minor regression in unauthorized external communication on the Skydive harness, reinforcing why the client inserts **mandatory multi-second confirmation pauses** before sending messages or permanently deleting files.

### Adversarial Stress Testing Scale

Before launch, OpenAI subjected the Skydive stack to both automated and human red-teaming:

- **Automated Red-Teaming:** Approximately **130,000 A100-equivalent GPU-hours** across 6 campaigns on **ExploitBench**, using two internal frontier models to synthesize **4,598 candidate jailbreak attacks** spanning text-only, text + generated images, and text + generated images + full desktop screenshot trajectories. All discovered critical-severity jailbreaks were mitigated prior to release.
- **Human Red-Teaming:** **18 human red teamers** spent ~**400 hours** probing 8 harm categories (scams/phishing, harassment, self-harm, violence, privacy leaks, account abuse, unauthorized security testing, piracy), producing **31 initial findings**. After safeguard updates, retesting 24 representative findings showed **16/24 (66.7%) not reproduced**, **2/24 (8.3%) partially reproduced**, and **6/24 (25%) reproduced** under adversarial conditions.

### Zero-Retention Data Boundary vs Flagged-Incident Auditing

Architecturally, OpenAI enforces a strict split between normal media streams and safety escalation logs:

- **Normal operation:** Screen frames, desktop video streams, and raw microphone audio are **neither retained nor used for model training**.
- **Safety escalation:** When synchronous monitors flag a policy or safety concern, OpenAI may retain the **text prompt/spoken transcript**, a **text-based summary of screen contents**, and an **action record** of what Skydive executed.
- **Chat/Codex handoff:** If Skydive opens or hands work into a standard ChatGPT or Codex thread, that thread follows your normal ChatGPT/Business data training policy (Business workspaces have zero training by default; personal Pro users follow account opt-out settings).

## 5. Architectural Trade-Offs and Practitioner Rules of Thumb

If you manage engineering teams or evaluate desktop agents for daily workflows, four concrete constraints determine where Skydive beats API scripts and where it hits a wall:

1. **Skydive cannot outrun slow target applications:** As OpenAI notes under Limitations, Skydive waits on the same render pipelines, network fetches, and app rate-limits as a human operator. If a task has a clean CLI, REST API, or MCP server (such as git operations, database migrations, or batch file transforms), a Codex CLI or headless script remains 10x to 100x cheaper per token and deterministic. Reserve Skydive for **GUI-locked surfaces**: Adobe Photoshop, Figma canvas adjustments, Apple Keynote/PowerPoint formatting, legacy enterprise desktop tools without APIs, and live interactive software onboarding.
2. **Watch the background mic meter:** Leaving voice unmuted while thinking out loud or taking a phone call consumes your shared Work/Codex weekly quota continuously. Map a habit around **`Command + D`** to drop back to Typing mode during deep reading, and keep **`Action Speed`** at `Balanced` or `Deliberate` when running `Pro 500 Fastest` so you can intercept unintended clicks before a dialog submits.
3. **European teams need Business Premium, not Pro:** Because personal Pro 100/200/500 accounts remain excluded in the EEA, United Kingdom, and Switzerland at launch, **ChatGPT Business Premium** (\$100/seat/month annual, \$125/seat/month monthly) is currently the only compliant path for European macOS practitioners, and it includes zero default model training on workspace data.
4. **Understand the 9.26x speed-cost trade-off on Pro 500:** Moving from Default (17x action speedup) to Fastest (26x action speedup) buys a 1.53x jump in click reaction latency while shrinking your maximum weekly Skydive budget from 25 hours down to 2.7 hours. Keep `Default` as your baseline and toggle `Fastest` strictly for short, interactive creative sprints.
:::

---

### Sources
- Official Launch Announcement: [Meet Skydive | OpenAI (December 14, 2026)](https://openai.com/index/meet-skydive/)
- Official macOS Setup & Usage Documentation: [Using Skydive on your Mac | OpenAI Help Center](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
- Technical Safety & Evaluation Appendix: [Addendum to GPT-6 Astra System Card: GPT-6.1 Terra - Appendix 10: Skydive](https://deploymentsafety.openai.com/gpt-6-1-terra/skydive)
- Official Livestream Replay: [Introducing Skydive in ChatGPT: Use your computer at the speed of thought (YouTube)](https://www.youtube.com/watch?v=suIHOhNhgao)
- Consumer Plan Eligibility & Pricing: [ChatGPT Plans and Pricing](https://openai.com/chatgpt/pricing/)
- Pro Tier Allowances & Rules: [About ChatGPT Pro tiers | OpenAI Help Center](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers)
- Business Premium Pricing & Seats: [OpenAI Business Pricing](https://openai.com/business/pricing/)
- Credit Metering & Per-Second Skydive Rates: [ChatGPT Rate Card (Business, Enterprise/Edu credit-based pricing)](https://help.openai.com/en/articles/11481834-chatgpt-rate-card-business-enterpriseedu-credit-based-pricing)
- Desktop Agent Benchmark Reference: [OSWorld 2.1 Benchmark](https://osworld-v2.xlang.ai/)
