---
title: "Codex Cloud iPhone & iPad App Previews: SwiftUI Without Xcode, Plan Access, VM Limits, and Workflow Guide"
seoTitle: "Codex Cloud iPhone & iPad Preview: No Xcode Needed"
date: "2026-12-29"
description: "Complete guide to OpenAI's Codex Cloud iPhone and iPad browser previews: exact Plus/Pro/Business eligibility, billing and 7-day VM recovery rules, private mobile links, SwiftUI subset limits, Enterprise security controls, and where a Mac plus Xcode remain mandatory."
seoDescription: "OpenAI Codex Cloud now previews iPhone and iPad apps in the browser without Xcode. Plan access, 7-day VM limits, SwiftUI scope, and Mac/Xcode handoff."
tags: ["Codex Cloud", "OpenAI", "SwiftUI", "iOS", "iPadOS", "Cloud Dev", "Agentic AI"]
author: "Abrar Akhunji"
heroImage: "/images/blog/codex-cloud-iphone-ipad-swiftui-preview/hero.jpg"
techTree:
  branch: "Agentic AI"
  level: 7
  prerequisites: ["openai-skydive", "gpt-6-3-astra-benchmarks-costing-persistent-mode-architecture"]
faq:
  - question: "Which ChatGPT plans include Codex Cloud iPhone and iPad app previews?"
    answer: "iPhone and iPad browser previews in Codex Cloud are available to eligible ChatGPT Plus, Pro, and Business users with Codex Cloud access. General Codex Cloud is also open to eligible Enterprise, Healthcare, and Education accounts (off by default in Enterprise until an admin enables it), while Free and Go plans are excluded. Guest, K-12, and Enterprise view-only seats cannot create cloud environments."
  - question: "Does Codex Cloud replace a Mac and Xcode for shipping iOS apps?"
    answer: "No. The browser preview lets you test layouts, tap controls, and iterate on a subset of SwiftUI from desktop, web, or mobile without setting up Xcode. Opening the private preview link does not install a native binary onto your iPhone or iPad. Building, cryptographic code signing, TestFlight/App Store submission, and native device installation still require a Mac running Xcode."
  - question: "Are there extra VM charges or retention limits for Codex Cloud tasks?"
    answer: "At launch, OpenAI charges no separate VM fee for standard Codex Cloud environments; model usage draws from your existing Codex or shared ChatGPT allowance (5-hour and weekly limits on Plus and Business Standard; weekly limit only on Pro and Business Premium). Auto-review safety checks are free. Saved VM state is recoverable for up to 7 days after the last turn start or task resume, so uncommitted changes should be pushed to Git."
  - question: "Can Codex Cloud preview Android or Apple Watch apps?"
    answer: "No. Per OpenAI's official guide (article 20001545), the preview supports iPhone and iPad app development only. Android and Apple Watch previews are not supported."
---

:::eli5
*Written by Abrar Akhunji*

Starting an iPhone app used to mean one big tax before writing line one: own a Mac, clear tens of gigabytes for Xcode, wait on simulators, and fight provisioning profiles. **Codex Cloud** removes that tax for the prototyping stage.

In **December 2026**, OpenAI updated **Codex Cloud** so eligible **ChatGPT Plus, Pro, and Business** users can describe an iPhone or iPad app inside a cloud task and interact with a **live preview directly in the browser**, with zero local Xcode setup. Tap buttons. Test flows. Ask Codex to move a control or tweak a layout. Iterate from desktop, web, or your phone.

Here is the honest boundary to keep in mind:

```text
NO MAC / NO XCODE NEEDED                STILL REQUIRES MAC + XCODE
------------------------------------    ------------------------------------
Describe iPhone/iPad app in chat        Full native Swift / iOS SDK compile
Interactive browser UI preview          Cryptographic signing & entitlements
Tap controls & check layout live        Install native .ipa on iPhone / iPad
Continue task while laptop sleeps       TestFlight & App Store submission
Open private preview link on mobile     Full Apple hardware APIs / Watch / Android
```

---

## Which Plans Get Codex Cloud (and What It Costs)

All plan and billing details below come directly from OpenAI's official documentation ([20001545](https://help.openai.com/en/articles/20001545-using-codex-cloud) and [11369540](https://help.openai.com/articles/11369540)).

| ChatGPT Plan | Codex Cloud Access | iPhone / iPad Preview | Allowance / Billing Structure | Training on Codex Data (Default) |
| :--- | :--- | :--- | :--- | :--- |
| **Free / Go** | **No** (local Codex only) | **No** | Plan-specific local limits | Opt-out in Data Controls |
| **Plus** | **Eligible accounts** | **Yes** | Shared ChatGPT/Codex allowance (**5-hour + weekly** limits); extra credits purchasable | **On** (turn off in Data Controls) |
| **Pro (all tiers)** | **Yes** | **Yes** | Shared allowance (**weekly limit only**); extra credits purchasable | **On** (turn off in Data Controls) |
| **Business (Standard / Premium)** | **Yes** (workspace settings) | **Yes** | Standard: **5-hour + weekly**; Premium: **weekly only**. Legacy Business Codex uses credits from request 1. | **Off** by default |
| **Enterprise / Healthcare / Edu** | Subject to rollout & admin toggle (**off by default** in Enterprise) | Check workspace rollout | Credit-based or **USD token-based billing** depending on agreement | **Off** by default |

Four billing rules worth noting:

- **No separate VM charge at launch:** Standard Codex Cloud environments do not bill an extra virtual-machine fee. You only pay normal Codex model usage.
- **Auto-review is free:** When signed in with a ChatGPT account, optional auto-review safety checks (`Approve for me`) do not count toward usage limits.
- **Failed turns still burn quota:** On personal plans, a task consumes allowance even if Codex makes a mistake or leaves work unfinished.
- **Who cannot create cloud environments:** Guest, K-12, and Enterprise view-only seats are blocked from creating cloud environments.

---

## Step-by-Step: How to Build and Preview an iPhone or iPad App

1. **Create and publish a cloud environment (desktop or web only):** Open [chatgpt.com/codex](https://chatgpt.com/codex) or the ChatGPT desktop app (Codex mode). Set up your environment once (repositories, dependencies, credentials, and network rules) and publish it so you can reuse it across tasks and devices.
2. **Start a cloud task and ask for a preview:** Select the published environment, describe the iPhone or iPad app you want to build, and explicitly ask Codex to show a preview. Each task runs inside its own **isolated workspace** on an OpenAI-managed computer and keeps running even if your laptop goes to sleep.
3. **Interact and iterate right beside the chat:** Click through the live browser preview, inspect layouts, and reply in the **same task** with specific changes (*"move the filter button to the bottom bar and add a dark-mode toggle"*).
4. **Test on your actual phone (private link):** Sign in on your phone with the **exact account that owns the cloud environment** and open the private preview link from the chat.
5. **Commit before you leave:** Starting a new task creates a brand-new workspace and does **not** carry over uncommitted files from an earlier task. Push important Swift files to Git so you can pull them into Xcode later.

---

## Hard Limitations (Do Not Miss These)

- **Subset of SwiftUI only:** The browser preview renders a **subset of SwiftUI**, not the entire Apple iOS SDK. Expect gaps around hardware APIs, custom native extensions, or heavy graphics.
- **No Android or Apple Watch previews:** OpenAI explicitly states only **iPhone and iPad** app development is supported.
- **Preview link != native install:** Opening the private link lets you interact with the app in a browser. It does **not** install an app icon on your Home Screen. Native signing and installation still need **macOS + Xcode**.
- **7-day VM state recovery:** Saved VM state stays recoverable for **up to 7 days** after the last turn start or task resume. Conversation history has separate retention, so losing VM state loses uncommitted working files.
:::

:::interactive concept
{
  "title": "Codex Cloud iPhone/iPad Preview Lifecycle",
  "steps": [
    {
      "label": "Stage 01: Environment",
      "title": "Publish Reusable Cloud Environment (Desktop/Web)",
      "content": "Configure repositories, dependencies, HTTP secrets, environment variables, and network access rules on desktop or web. Publish once so desktop, web, and mobile tasks can launch from the same baseline.",
      "icon": "Terminal"
    },
    {
      "label": "Stage 02: Isolated VM",
      "title": "Spin Up Task Workspace (7-Day Recovery Window)",
      "content": "Each prompt starts an isolated OpenAI-managed VM that keeps executing while your computer sleeps. No separate VM fee applies at launch; model usage pulls from your Codex/ChatGPT allowance. Uncommitted VM state expires 7 days after last turn start or resume.",
      "icon": "Cpu"
    },
    {
      "label": "Stage 03: Live Preview",
      "title": "Interactive Subset-of-SwiftUI Browser Preview",
      "content": "Codex renders an interactive iPhone/iPad UI preview beside the chat thread. Tap controls on desktop or open the authenticated private link on mobile to verify UX flows and iterate in the same task. Android and Apple Watch are unsupported.",
      "icon": "Activity"
    },
    {
      "label": "Stage 04: Xcode Handoff",
      "title": "Commit to Git -> Sign & Install on Mac",
      "content": "Push finished SwiftUI source files to GitHub using your own per-user GitHub connection. Open on macOS with Xcode for full SDK compilation, code signing, physical device install, TestFlight, and App Store release.",
      "icon": "Zap"
    }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

OpenAI's December 2026 Codex Cloud update (`help.openai.com/en/articles/20001545-using-codex-cloud`, backed by `developers.openai.com/codex/environments/cloud-environments` and `help.openai.com/articles/11369540`) solves a very specific bottleneck in mobile AI prototyping: **decoupling the UI/logic feedback loop from macOS hardware ownership**.

Below are the exact architectural constraints, workspace security boundaries, GitHub permission mechanics, and legacy migration rules engineering teams need before rolling Codex Cloud out internally.

---

## 1. Execution Model & State Isolation

Codex Cloud runs every task inside an isolated **OpenAI-managed VM** hydrated from a **published environment snapshot**:

| Lifecycle Property | Behavior | Engineering Impact |
| :--- | :--- | :--- |
| **Environment creation** | Desktop or web only | Cannot author/publish new environments from mobile; mobile selects already-published ones. |
| **Task execution** | Asynchronous, continues while laptop sleeps | Distinct from **Remote Control** of a local machine (which dies when the host sleeps). |
| **Workspace isolation** | One isolated workspace per task | Opening a new task **never** inherits uncommitted diffs from an earlier task. |
| **Config propagation** | Published updates affect **new** tasks only | In-flight tasks retain the environment snapshot they started with. |
| **VM state recovery** | **Up to 7 days** post last turn start/resume | Separate from conversation history retention; treat VM disk as ephemeral cache, Git as truth. |
| **Separate VM fee** | **None at launch** (standard environments) | Only model tokens/usage count; auto-review safety checks (`Approve for me`) are free. |

Note the subtle mobile link authorization rule: the preview URL is a **private authenticated route**. Opening it on an iPhone only succeeds when signed into the **owning account** of that cloud environment. Do not treat it like a public TestFlight or Netlify deploy link for external stakeholders.

---

## 2. Boundary Between Browser Preview and Native Xcode

OpenAI documents zero claim of running a hosted macOS Xcode Simulator streaming H.264 pixels for this preview. Instead, the workflow targets a **browser-rendered subset of SwiftUI**:

- **Supported today:** iPhone and iPad UI layout, interactive controls, navigation/state iteration, and cross-device preview testing on desktop, web, and mobile browsers.
- **Explicitly excluded:** **Android** previews, **Apple Watch** previews, native app installation from the preview link, code signing, and full Apple platform compilation.
- **Recommended repo layout for smooth handoff:** Keep business logic, view models, and core SwiftUI views decoupled from hardware-only frameworks (`HealthKit`, `ARKit`, `CoreBluetooth`, custom Metal shaders, WidgetKit extensions) behind lightweight protocol mocks. That lets non-Mac contributors or mobile reviewers iterate inside Codex Cloud without breaking builds, while Mac CI or local Xcode compiles the full signed target.

---

## 3. Enterprise Governance, Secrets, and GitHub Permissions

Three security details catch teams off guard during rollout:

1. **Environment access != GitHub access.** Every developer attaches their **own GitHub connection**. If a task fails, isolate which stage broke: selecting the repo, preparing the environment, fetching code, or pushing changes.
2. **Shared environments vs Personal Vault.** In **ChatGPT Enterprise**, sharing an environment exposes prepared files, **environment-owned credentials**, **HTTP network secrets**, and **VPN/internet access settings** to authorized teammates. It does **not** expose another user's tasks, grant edit access to the environment automatically, or copy **Personal Vault** secrets.
3. **Granular RBAC & Admin Defaults.** **Codex Local** (CLI, IDE extension, desktop) and **Codex Cloud** are toggled independently. Cloud access defaults to **off** in Enterprise workspaces that have not enabled it, and **Manage workspace environments** also defaults to **off**. `Compliance API` logs supported Codex clients separately from cloud-task endpoints.
4. **Data residency & training.** Business, Enterprise, and Edu default to **no training** on inputs/outputs. Plus and Pro allow training unless disabled under ChatGPT Data Controls (`chatgpt.com/#settings/DataControls`).

---

## 4. Codex Cloud (Legacy) Transition & Config Pitfall

OpenAI is actively deprecating **Codex Cloud (Legacy)**, though three surfaces still run on it during the transition:

- **Code Review**
- **Security Review**
- Existing **Linear** and **GitHub** integration workflows

Supported legacy environments migrate only when you initiate migration; the original legacy environment remains unchanged and old legacy task history stays viewable.

Also note a breaking local config change documented in `11369540` if your team pairs Codex Cloud with CLI/Desktop (`>= 0.149.0` CLI / `>= 26.818.31338` desktop & VS Code): `approval_policy = "untrusted"` was removed and prevents startup. Replace it in `~/.codex/config.toml` with `sandbox_mode = "read-only"` and `approval_policy = "on-request"`.

---

## 5. Production Rules of Thumb

1. **Use Codex Cloud previews to kill back-and-forth before Xcode ever opens.** Product managers, Windows/Linux engineers, and founders on Plus/Pro/Business can now test tap targets and navigation flows directly on a phone browser.
2. **Enforce a strict commit-before-close habit.** With a **7-day VM state recovery clock** and isolated per-task disks, uncommitted SwiftUI edits are disposable until pushed via a personal GitHub connection.
3. **Audit shared Enterprise environments before enabling team access.** Move personal API keys into **Personal Vault**, verify public internet destination allowlists and VPN rules, and keep `Manage workspace environments` restricted to platform owners.

The architectural trade-off here is straightforward: you trade full native Apple SDK fidelity for **instant, zero-Xcode, cross-platform UI iteration**. For early screen design and interactive specs, that trade wins by a wide margin; for shipping signed binaries, **macOS + Xcode** remains irreplaceable.
:::

---

### Sources
- Official OpenAI Guide: [Using Codex Cloud (Help Center 20001545)](https://help.openai.com/en/articles/20001545-using-codex-cloud)
- Plan Availability & Limits: [Using Codex with your ChatGPT plan (Help Center 11369540)](https://help.openai.com/articles/11369540)
- Developer Docs: [Set up and configure Codex Cloud](https://developers.openai.com/codex/environments/cloud-environments)
- Codex Web Surface: [chatgpt.com/codex](https://chatgpt.com/codex)
- Independent Coverage (SwiftUI subset details): [9to5Mac](https://9to5mac.com/)
