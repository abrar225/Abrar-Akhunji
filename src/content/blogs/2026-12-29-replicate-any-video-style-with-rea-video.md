---
title: "How to Replicate Any Video Style with One Master Prompt and rea-video"
seoTitle: "Replicate Any Video Style: Master Prompt & rea-video"
date: "2026-12-29"
description: "Complete guide adapted from aansh.ai/replicate with verbatim master and 4-step prompts for Claude Code, Codex, and Antigravity, plus an engineering teardown of JuneYaooo/rea-video (22.6K stars, VIDEO.md format, 11-class forensic pipeline, and 99.6% to 100% accuracy)."
seoDescription: "Copy any creator's editing style with one master prompt and rea-video (Apache-2.0): verbatim prompts, Keep vs Change rules, CLI internals, and accuracy."
tags: ["rea-video", "Claude Code", "Codex", "Antigravity", "Agent Skills", "Video Engineering", "FFmpeg"]
author: "Abrar Akhunji"
heroImage: "/images/blog/replicate-any-video-style-with-rea-video/hero.jpg"
techTree:
  branch: "Agentic AI"
  level: 7
  prerequisites: ["claude-code-skills-departments", "skillkit-mcp-agent-skill-catalog-staged-routing-benchmarks"]
faq:
  - question: "Is rea-video and this workflow free to use?"
    answer: "The rea-video skill (Apache-2.0 on GitHub at JuneYaooo/rea-video) and every prompt in this guide are free. Claude Code requires a paid Claude plan. Antigravity offers a $0 tier with a limit that refreshes every week. Offline tools-only analysis runs locally with FFmpeg and Python 3.10+ at zero API cost."
  - question: "Will my generated video look identical to the reference video?"
    answer: "No. The creator skill extracts editing rules (hook structure, pacing, cuts, fonts, hex colors, motion easing, and sound timing) rather than footage. The first render is usually close; refine it with concrete feedback such as 'the captions are too small' rather than 'make it better'."
  - question: "Can I use this for any creator, and will it cause copyright problems?"
    answer: "You can build one skill per creator or format. It works best on edited videos with clear text, motion graphics, and cuts; heavily acted or location-driven videos still need real filming. Never reuse the creator's clips, music, logo, name, voice, or script. Keep only the structure and pacing."
  - question: "Why can't Claude Code find my saved creator skill?"
    answer: "Restart Claude Code and type / again. If the skill is still missing, confirm you saved it from a local folder rather than a Cloud session, because Cloud sessions cannot read skills stored on your laptop."
---

:::eli5
*Written by Abrar Akhunji*

*Adapted faithfully from Priyaansh's guide at [priyaanshai.vercel.app/replicate](https://priyaanshai.vercel.app/replicate) (credited throughout) and expanded with verified internals from [JuneYaooo/rea-video](https://github.com/JuneYaooo/rea-video).*

Give your AI agent 2 or 3 videos whose editing style you want to learn. It breaks every video down frame by frame, extracts the rules into a reusable agent skill (`SKILL.md`, `story.md`, `style.md`, `motion.md`), and waits for your own topic and clips. After that, you only type a new topic.

<figure class="my-6">
  <img src="/images/blog/replicate-any-video-style-with-rea-video/proof.jpg" alt="A Hindi mosquito explainer video created with Claude using a creator skill built from 3 reference videos (Credit: aansh.ai)" style="max-width:460px;width:100%;margin:0 auto;display:block;border-radius:12px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono text-center">Example output from Priyaansh (aansh.ai): a Hindi mosquito video built with a creator skill extracted from 3 reference videos, using his own topic, images, and voice.</figcaption>
</figure>

---

## The Master Prompt (All 4 Steps in One Paste)

1. Download 2 or 3 videos in the style you like and put them in one local folder. One video works too.
2. Open that folder in **Claude Code**, **Codex**, or **Antigravity**. To start free, use **Antigravity** (`$0` plan with a weekly limit).
3. Paste the master prompt below and send it. It installs the free `rea-video` skill automatically. Say yes if it asks to install `ffmpeg` or Python.
4. It breaks down every video, saves the style as a skill, tests 3 still frames, and then asks for your own topic and clips.

```text
You are my video style analyst. The reference videos are in this folder. If there is a links.txt file, try to download those videos too. If a link does not download, tell me and continue with the files you have.

Do steps 1 to 3 in order, without stopping. Then do step 4 and wait for me.

STEP 1. INSTALL THE SKILL
Check if the rea-video skill is installed. If not, install it from https://github.com/JuneYaooo/rea-video and follow its setup guide. It needs ffmpeg and Python 3.10 or newer. If they are missing, tell me what you will install and ask me first. If this app cannot load skills, open skills/rea-video/SKILL.md from the repo and follow it directly.

STEP 2. REVERSE ENGINEER EVERY VIDEO
Run rea-video on each video with English output. Then look at the frames yourself and explain in simple words:
1. Hook: what I see and hear in the first 3 seconds, and why it stops the scroll.
2. Re-hooks: every moment that pulls me back in, with its time.
3. Payoff: what the ending gives, and when.
4. Animation style: real footage, 2D, 3D, paper cut-out, AI video or mixed.
5. Fonts: the closest free Google Font, size, weight, position, and how the text enters and leaves.
6. Colours: background, text and accent as hex codes.
7. Motion: every move, how long it takes and how it eases.
8. Cuts: the time of every cut and the average shot length.
9. Sound: voice speed, music mood, and which sound effect plays on which action.
Give me one table with times for each video. If there is more than one video, add a list of what stays the same in all of them. Those are the real style rules. If you are not sure about something, say so. Do not guess.

STEP 3. SAVE THE STYLE AS A SKILL
Create a skill named [creator-name]-style and save it in the skills folder this app reads, so it works in my next project too. Use these files:
- SKILL.md: when to use it, the steps, and the rules to follow
- story.md: hook, re-hook and payoff structure, with timing
- style.md: fonts, colours, layout and animation style
- motion.md: cuts, moves, captions and sound effects
Keep only the style rules. Leave out the topic, script, footage, music, logo, name and face from the original videos.
Test the skill on a new topic and show me 3 still frames. If the frames do not match the style, fix the rules and test again.

STEP 4. ASK ME FOR MY VIDEO
Tell me the skill name, where you saved it and how to call it. Then ask me for my topic, length, clips and voice. First show me 3 hooks, a script and a shot list. After I say OK, show me 3 still frames. After I approve those, make the full video in 1080x1920.
```

---

## Want More Control? Do It Step by Step

These 4 smaller prompts run the exact same workflow in Claude Code so you can inspect and approve each stage yourself.

### Step 1: Install the Free Skill

<figure class="my-6">
  <img src="/images/blog/replicate-any-video-style-with-rea-video/s1.jpg" alt="Step 1: save the rea-video GitHub repository as a Claude Code skill (Credit: aansh.ai)" style="max-width:420px;width:100%;margin:0 auto;display:block;border-radius:12px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono text-center">Step 1 visual from aansh.ai (note: repo has grown to 22.6K+ GitHub stars as of Dec 29, 2026).</figcaption>
</figure>

Create a new folder on your laptop and open it in Claude Code. Paste this line once:

```text
Save this as skill https://github.com/JuneYaooo/rea-video.git
```

Use a **local folder**, not Cloud. Cloud sessions cannot read skills saved on your laptop. You also need `ffmpeg` and **Python 3.10 or newer**. If either is missing, let the agent install it after asking.

### Step 2: Analyze a Video Frame by Frame

<figure class="my-6">
  <img src="/images/blog/replicate-any-video-style-with-rea-video/s2.jpg" alt="Step 2: break a reference video down into hook, fonts, cuts, colour, motion, and payoff (Credit: aansh.ai)" style="max-width:420px;width:100%;margin:0 auto;display:block;border-radius:12px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono text-center">Step 2 visual from aansh.ai: 9 checks, 1 prompt, every frame.</figcaption>
</figure>

Drop the reference video into the same folder and name it `beast.mp4` (or swap the filename in the prompt):

```text
/rea-video beast.mp4

Break this video down frame by frame and explain it in simple words. Cover:
1. Hook: what I see and hear in the first 3 seconds, and why it stops the scroll.
2. Re-hooks: every moment that pulls me back in, with its time.
3. Payoff: what the ending gives, and when.
4. Animation style: real footage, 2D, 3D, paper cut-out or mixed.
5. Fonts: the closest free Google Font, size, weight, position and how the text enters and leaves.
6. Colours: background, text and accent as hex codes.
7. Motion graphics: every move, how long it takes and how it eases.
8. Cuts: the time of every cut and the average shot length.
9. Sound: voice speed, music mood, and which sound effect plays on which action.
Give me one table with times. If you are not sure about something, say so. Do not guess.
```

One video works. Two or three videos from the same creator work better because the agent can separate real style rules from one-off visual gags.

### Step 3: Save the Style as a Creator Skill

<figure class="my-6">
  <img src="/images/blog/replicate-any-video-style-with-rea-video/s3.jpg" alt="Step 3: split a creator skill into SKILL.md, story.md, style.md, and motion.md (Credit: aansh.ai)" style="max-width:420px;width:100%;margin:0 auto;display:block;border-radius:12px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono text-center">Step 3 visual from aansh.ai: reusable 4-file creator skill structure.</figcaption>
</figure>

Send this in the same chat. Swap `mrbeast` for the creator or format name:

```text
Save this style as a skill named /mrbeast-creator-skill, so I can use it for every new video.

Split it into:
- SKILL.md: when to use it, the steps, and the rules you must follow
- story.md: hook, re-hook and payoff structure, with timing
- style.md: fonts, colours, layout and animation style
- motion.md: cuts, moves, captions and sound effects

Keep only the style rules. Leave out the topic, script, footage, music, logo, name and face from the original video.
Then test the skill on a new topic and show me 3 still frames. Fix the rules if the frames do not match the style.
```

Inspect the 3 test frames closely. Specific feedback works: say *"the captions are too small"* instead of *"make it better"*.

### Step 4: Make a New Video with the Skill

<figure class="my-6">
  <img src="/images/blog/replicate-any-video-style-with-rea-video/s4.jpg" alt="Step 4: invoke the saved creator skill in Claude Code with a new topic and clips (Credit: aansh.ai)" style="max-width:420px;width:100%;margin:0 auto;display:block;border-radius:12px;border:1px solid var(--color-line);" />
  <figcaption class="text-xs text-muted mt-2 font-mono text-center">Step 4 visual from aansh.ai: invoke the skill, supply your own assets, approve before rendering.</figcaption>
</figure>

Open a new chat, type `/`, pick your creator skill, and supply your topic, clips, and voice:

```text
/mrbeast-creator-skill

Topic: [your topic, for example: I lived on ₹100 for 24 hours]
Length: [30 to 60 seconds], vertical 1080x1920
My clips, photos and voice are in this folder.

First show me 3 hooks, the script and a shot list. Wait for my OK.
Then show me 3 still frames in the style.
After I approve them, make the full video.
```

Approving the script and 3 still frames before rendering saves both time and agent quota.

---

## Copy the Style, Never the Video

| Keep (Structural Rules) | Change (Original Material) |
| :--- | :--- |
| Hook structure | Topic |
| Pacing and cuts | Script |
| Font feel | Footage |
| Colour mood | Music and voice |
| Motion style | Name, logo, and face |

---

## Frequently Asked Questions

- **Is it free?** The `rea-video` skill and the prompts above are free. Claude Code needs a paid Claude plan. Antigravity has a `\$0` plan with a limit that refreshes every week.
- **Will my video look exactly the same?** No. The skill copies the style, not the footage. The first version is usually close, and you tighten it by telling the agent exactly what looks off.
- **Can I use it for any creator?** Yes. Build one skill per creator or format. It works best on edited videos with clear text, graphics, and cuts. If a video is mostly acting or real locations, you still need to film those shots yourself.
- **Claude cannot find my skill. What do I do?** Close Claude Code, reopen it, and type `/`. If it is still missing, check that you created it from a local folder rather than a Cloud session.
- **Will I get a copyright problem?** Do not reuse the creator's clips, music, logo, name, or script. Use only the structure and create everything else yourself.

*(Note: MrBeast is used strictly as an example. Neither the original guide nor this post is affiliated with him or with the authors of `rea-video`. Original guide by Priyaansh at [priyaanshai.vercel.app/replicate](https://priyaanshai.vercel.app/replicate) and setup walkthrough at [priyaanshai.vercel.app/rea-video](https://priyaanshai.vercel.app/rea-video).)*
:::

:::interactive concept
{
  "title": "From Reference Video to Reusable Creator Skill",
  "steps": [
    {
      "label": "Stage 01: Local Setup",
      "title": "Install rea-video Skill + FFmpeg + Python 3.10+",
      "content": "Install JuneYaooo/rea-video locally via Claude Code, Codex, or Antigravity (npx skills add JuneYaooo/rea-video -g -a antigravity -y). Confirm the agent reads local disk skills (not Cloud sessions) and runs rea-video sight to record whether it sees video natively or still frames.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Forensic Split",
      "title": "Survey, Decompose, and Build Layered VIDEO.md",
      "content": "rea-video splits shots and audio stems (vocals, music, SFX), checks frame cadence, sensor noise, flat-plane motion, and AIGC metadata tags, and emits report.html plus VIDEO.md (~2K-token overview) so agents skip dumping hundreds of thousands of tokens of raw breakdown.json.",
      "icon": "Layers"
    },
    {
      "label": "Stage 03: Visual Review",
      "title": "Fuse Deterministic Evidence with Agent Eyes",
      "content": "rea-video review flags low-confidence shots and platform-transcoded clips. The agent inspects shots/shot_XXX.jpg contact sheets or watch reels, fills label_probs and evidence, and runs apply-review to push re-encoded WeChat accuracy from 88.6% (tools only) to 100%.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Distill & Gate",
      "title": "Emit 4-File Style Skill + Human Approval Gates",
      "content": "Extract pure invariants across 2 to 3 references into SKILL.md, story.md, style.md, and motion.md (stripping footage, script, face, logo, and audio). Gate full 1080x1920 rendering behind 3 hooks/script approval and 3 still-frame checks.",
      "icon": "Zap"
    }
  ]
}
:::

:::interactive chart
{
  "title": "rea-video Shot Provenance Accuracy by Mode (%)",
  "description": "Duration-weighted how-it-was-made accuracy reported by JuneYaooo/rea-video (README.md / eval/RESULTS.md). Platform re-encoding strips sensor-noise tags, which makes agent visual review critical on downloaded social videos.",
  "type": "bar",
  "xKey": "dataset",
  "series": [
    { "name": "Tools Only (Offline, Free)", "dataKey": "tools" },
    { "name": "+ Vision Model (Gemini)", "dataKey": "gemini" },
    { "name": "+ Agent Visual Review", "dataKey": "review" }
  ],
  "data": [
    { "dataset": "Holdout 1 (9 videos)", "tools": 99.6, "gemini": 99.6, "review": 99.6 },
    { "dataset": "Holdout 2 (7 videos)", "tools": 98.9, "gemini": 99.8, "review": 99.8 },
    { "dataset": "WeChat Re-encoded (10)", "tools": 88.6, "gemini": 99.6, "review": 100.0 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

Underneath the simple prompt on `priyaanshai.vercel.app/replicate` sits **`JuneYaooo/rea-video`**: an **Apache-2.0** reverse-engineering toolchain (**22,628 GitHub stars**, **3,143 forks**, last pushed `2026-12-28T17:20:18Z`) designed specifically for coding agents. It outputs both a human report (`report.html` / PDF) and a progressive-disclosure agent bundle in the open **`VIDEO.md`** format.

If you plan to wire this into a production video pipeline (with **HyperFrames**, **Remotion**, or **capsule-cinema**), here is what the repo actually executes under the hood.

---

## 1. Official Plugin & Skill Installation Across Agents

Instead of cloning manually, `rea-video` ships an agent-agnostic marketplace entry (`.agents/plugins/marketplace.json`) alongside first-party installs:

```bash
# Claude Code
claude plugin marketplace add JuneYaooo/rea-video
claude plugin install rea-video@rea-video

# Codex
codex plugin marketplace add JuneYaooo/rea-video
codex plugin add rea-video@rea-video

# Antigravity (free $0 tier supported)
npx skills add JuneYaooo/rea-video -g -a antigravity -y
```

Hard runtime prerequisites: **FFmpeg** and **Python >= 3.10**. The plugin registers the skill; the agent installs the `rea-video` CLI automatically on the first breakdown call.

---

## 2. Actual Execution Pipeline (`skills/rea-video/SKILL.md`)

Why does the prompt tell the agent to *"look at the frames yourself"* instead of trusting raw CLI output? Because `rea-video` intentionally splits **deterministic signal extraction** from **semantic visual verification**, keeping token usage low with layered markdown outputs:

```text
0. rea-video sight --by <agent/model>     # One-time probe (4s clip): video vs images vs blind
1. rea-video memory                       # Loads user prefs + past correction rules
2. rea-video survey ref.mp4 -o out/ref    # Grids -> cut/transition refinement -> keyframes
3. rea-video decompose ref.mp4 -o out/ref --lang en [--ocr-lang en|ja|ko] [--asr-lang ...]
      ├── VIDEO.md          (~2K tokens: card + overview + token-budgeted map)
      ├── video/timeline.md (1 line/shot; '~' prefix = inferred, plain = observed)
      ├── video/shots/*.md  (per-shot details + frame paths)
      ├── video/rhythm.md   (pacing, transitions, beat alignment)
      ├── video/packaging.md (subtitles SRT/ASS, stickers, persistent layers)
      ├── video/look.md     (framing, lighting setup, color grade)
      ├── stems/            (vocals.wav, music.wav, SFX track)
      ├── report.html       (human-readable; run `rea-video pdf out/ref` for PDF)
      └── breakdown.json    (raw dump: DO NOT feed directly to context!)
4. rea-video review out/ref --by <agent>  # Writes review_tasks.json + review_answers.json
5. rea-video apply-review out/ref --by <agent>  # Fuses visual review into report & VIDEO.md
6. rea-video summary out/ref/breakdown.json     # Compact digest + VLM status verification
```

Two engineering details matter here:

1. **Progressive context loading cuts token burn drastically.** Reading `breakdown.json` dumps hundreds of thousands of tokens into the context window. Reading `VIDEO.md` costs ~2K tokens and includes a map (`path | ~tokens | contents`) so the agent opens `video/shots/004.md` or `video/packaging.md` only when needed.
2. **Fusion beats blind overwrite.** `apply-review` merges the agent's `label_probs` and `evidence` with deterministic hardware evidence (frame cadence, sensor noise, flat-plane homography motion, AIGC metadata tags). Hard evidence like metadata tags or cadence irregularities still overrides hallucinated visual guesses.

---

## 3. The 11 Shot Provenance Classes & Real Failure Modes

`rea-video` classifies every shot into one of **11 provenance categories**: live footage, film/TV clip, AI video, digital avatar (lip-sync portrait), 3D render, 2D animation, stop-motion, code/template render (UI, kinetic type, charts), screen recording, static-image Ken Burns pan/zoom, and still frame.

### Measured Accuracy & Known Blind Spots

| Dataset (Shots Weighted by Duration) | Tools Only (Offline, Free) | + Vision Model (Gemini) | + Agent Visual Review |
| :--- | :--- | :--- | :--- |
| **Tuning set (15 videos)** | 98.3% | N/A | N/A |
| **Holdout 1 (9 videos)** | 99.6% | 99.6% | 99.6% |
| **Holdout 2 (7 videos)** | 98.9% | 99.8% | 99.8% |
| **WeChat re-encoded (10 videos)** | **88.6%** | 99.6% | **100.0%** |

Additional eval metrics from `README.md`: **97% to 99%** real-asset detection; **95% recall / 94% precision** on shot boundaries across 9 hand-labelled clips.

Documented failure modes every practitioner should know:

- **Social platform transcoding kills offline noise checks.** On re-encoded downloads (TikTok, Reels, Douyin, WeChat), compression erases sensor-noise signatures and metadata. In the repo's own unboxing case study, offline tools misclassified **35%** of real phone footage as AI; agent visual review restored it to **97% live-action**. Missing metadata never proves a clip is real.
- **2D animation, stop-motion, and inserted film clips require vision.** Deterministic heuristics cannot separate them from AI or 3D renders.
- **Dark, semi-transparent background photos slip past template detectors.** Check `video/packaging.md` manually when analyzing code-rendered videos.
- **Non-VLM sound-effect anchoring is noisy.** Without a VLM listening to the audio track, `deterministic_anchored` SFX candidates hit only **~40% precision**. Treat them as low-confidence hints and listen to `stems/vocals.wav` and `stems/music.wav` before locking sound design.
- **Split-suggestion edge case:** Dark-background motion graphics alternating with dark-background talking heads can merge into one long shot; review `split_suggestion` cuts during `apply-review`.

---

## 4. Separating the 4-File Style Skill from Source Content

The prompt's 4-file layout (`SKILL.md`, `story.md`, `style.md`, `motion.md`) enforces a clean separation of concerns that keeps style transfer legal and repeatable:

- **`SKILL.md`:** Activation trigger, step sequence, mandatory approval gates (`3 hooks/script/shot list` --> `3 still frames` --> `1080x1920 render`), and hard bans on reusing source assets.
- **`story.md`:** Quantitative retention blueprint (0 to 3 s hook mechanics, timestamped re-hooks, payoff window, average shot length).
- **`style.md`:** Closest free Google Font fallback, type scale/weight/position, hex palette (canvas, primary text, accent), layout safe zones (vertical 9:16), and shot-type distribution.
- **`motion.md`:** Transition catalog, easing curves, caption entrance/exit timing, cut-to-beat rules, and SFX event bindings.

When building from **2 to 3 reference videos**, ask the agent to compute the **intersection** (invariants across every video) rather than copying quirks from a single clip.

---

## 5. Choosing Your Remake Engine (`references/remake-tools.md`)

`rea-video` itself **does not render video**; it outputs the blueprint. Pair your extracted creator skill with the right renderer for the shot mix:

- **Code / kinetic typography / charts / UI demos:** Hand `video/rhythm.md` and keyframes to an HTML-to-video framework (**HyperFrames**) or **Remotion** (avoid `rea-video code-remake` for full productions; the repo notes it only emits fast drafts for particles/data-viz).
- **AI footage remakes:** Use `rea-video plan out/ref` with `remake/intent.yaml` (`swaps` + `adapt` physical plausibility checks) and run `capsule-cinema` (defaults to **MiniMax H3**, dry-runs free before paid API calls) or **ChatCut** for timeline editing.
- **Live footage / product shots:** Follow `video/look.md`'s lighting/camera setup list, film your own clips, and merge everything onto the original timeline with `rea-video assemble`.

---

## 6. Production Rules of Thumb

1. **Always run from a local workspace and verify `VLM:` in `rea-video summary`.** Cloud agent sandboxes drop local skill folders, and `failed` or `not_configured` VLM states silently revert to offline-only heuristics (`88.6%` on compressed social video).
2. **Enforce two human gates before rendering.** Reviewing 3 hooks/script and 3 still frames catches typography, safe-zone, and pacing drift for pennies compared with re-rendering a full 1080x1920 video.
3. **Name concrete pixel defects when iterating.** *"Bump captions from 48px to 68px and shorten cuts to 1.4s"* updates `style.md` and `motion.md` deterministically; *"make it better"* adds random drift.

The real shift here is turning video editing craft from vague adjectives into version-controlled markdown specs (`SKILL.md` + `VIDEO.md`) that survive across projects, models, and teammates.
:::

---

### Sources
- Original Guide & Prompts (Priyaansh / aansh.ai): [priyaanshai.vercel.app/replicate](https://priyaanshai.vercel.app/replicate)
- Setup Walkthrough with Screenshots: [priyaanshai.vercel.app/rea-video](https://priyaanshai.vercel.app/rea-video)
- Open-Source Engine (`rea-video`, Apache-2.0, 22.6K stars): [github.com/JuneYaooo/rea-video](https://github.com/JuneYaooo/rea-video)
- Agent Skill Specification (`SKILL.md`): [github.com/JuneYaooo/rea-video/blob/main/skills/rea-video/SKILL.md](https://github.com/JuneYaooo/rea-video/blob/main/skills/rea-video/SKILL.md)
- Open `VIDEO.md` Format: [videomd.github.io/videomd](https://videomd.github.io/videomd/)
- Companion Remake Recipe (`capsule-cinema`): [github.com/JuneYaooo/capsule-cinema](https://github.com/JuneYaooo/capsule-cinema)
