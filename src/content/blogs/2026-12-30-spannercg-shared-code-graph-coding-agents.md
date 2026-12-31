---
title: "What SpannerCG Stores and When a Shared Code Graph Pays for Itself"
date: "2026-12-30"
description: "Google's SpannerCG lets coding agents share a map of who calls what. One setting decides whether an agent without a local clone can also read the code."
seoTitle: "SpannerCG: Storage, Costs and Setup for Coding Agents"
seoDescription: "What SpannerCG stores by default, how Claude Code and Codex query a shared code graph, and how much your team needs to save to cover the Spanner bill."
tags: ["SpannerCG", "Coding Agents", "Claude Code", "Codex", "Antigravity", "MCP", "Google Cloud Spanner"]
author: "Abrar Akhunji"
heroImage: "/images/blog/spannercg-shared-code-graph-coding-agents/hero.jpg"
techTree:
  branch: "AI Tooling"
  level: 6
  prerequisites: ["headroom-claude-mem-agent-context-compression-cache-alignment", "skillkit-mcp-agent-skill-catalog-staged-routing-benchmarks"]
faq:
  - question: "Does SpannerCG store source code by default?"
    answer: "SpannerCG leaves file bodies out by default. Your Spanner instance still holds symbol names, file paths, signatures and docstrings. Enabling storeSource adds file bodies to the file_contents table."
  - question: "Can a coding agent query a repository it has never cloned?"
    answer: "Yes. By default it gets signatures, file and line locations, and call relationships. With storeSource enabled it can also get source snippets from the indexed commit."
  - question: "Does SpannerCG see uncommitted changes?"
    answer: "The graph reflects the last indexed commit. Check the working tree for new callers and other edits that have yet to reach the index."
  - question: "How much does the default SpannerCG setup cost?"
    answer: "Setup creates an Enterprise instance that scales from one to three nodes. At Iowa on-demand rates, 730 hours at one node costs 897.90 USD for compute alone."
---

:::eli5
*Written by Abrar Akhunji*

Ask a coding agent which functions call `refund()` in a repo it has never cloned. With SpannerCG, it can give you a list of callers. Now ask it what happens inside `refund()` if the payment has already been reversed. With the default settings, the agent still needs a copy of the code to check.

Think of the index at the back of a book. It tells you where a subject comes up. Someone has gone a step further and drawn lines between the pages, so you can follow a reference from one chapter to the next. Hand a colleague that index and they can point you to the right paragraph. To read it out loud, they need the book.

Google open-sourced SpannerCG so a team can build that index once and share it across Claude Code, Codex and Antigravity. The lines in this case connect pieces of code. Follow them backwards from a function you plan to change and you get a list of places to check before you change it.

```text
File search    Find "refund" -> open each match -> check which calls it
Shared graph   Look up refund -> follow incoming calls -> inspect callers
```

There are two ways to get the pages. If you have the repo on disk, the tool can read your copy. If the team turns on `storeSource`, it also puts file contents in its own Spanner database. Then an agent can read snippets even when the repo is missing from your machine.

That makes for a useful first test. Pick a function whose callers you know. Ask for the callers from inside the repo, then try again from a machine without a copy. Ask for the body both times. The difference tells you what the next engineer can actually do with the shared index.

Then check the bill. In a test of CodeGraph, the local project SpannerCG comes from, a question about Gin took 180,000 tokens without the graph and 87,000 with it. The reported cost was \$0.31 either way. How often that happens on your own tasks will decide whether the savings can pay for a shared database.
:::

:::interactive concept
{
  "title": "How an agent finds the callers of refund()",
  "steps": [
    {
      "label": "1. Select files",
      "title": "Review what belongs in the index",
      "content": "The platform team runs census and reviews its suggested exclusions for test fixtures. Decide whether the agent should find calls in those files.",
      "icon": "Terminal"
    },
    {
      "label": "2. Index",
      "title": "Connect each caller to its target",
      "content": "The indexer records symbols and relationships in the repo's database. A SCIP file from the same commit can tell it which definition a call refers to.",
      "icon": "Layers"
    },
    {
      "label": "3. Explore",
      "title": "Follow the calls back to their files",
      "content": "The agent asks spannercg_explore for the call paths. It can read source locally or get indexed snippets remotely if the team enabled storeSource.",
      "icon": "Activity"
    },
    {
      "label": "4. Sync",
      "title": "Pick up the next caller",
      "content": "After a merge, CI sends the changed files with sync. Until then, check the working tree for callers added since the last indexed commit.",
      "icon": "Clock"
    }
  ]
}
:::

:::interactive chart
{
  "title": "Upstream CodeGraph benchmark (thousands of tokens)",
  "description": "CodeGraph's author measured one architecture question per repo in headless Claude Code with Claude Opus 4.8. Each bar is the median of four runs. These results are for the SQLite project, not SpannerCG.",
  "type": "bar",
  "xKey": "repo",
  "series": [
    { "name": "With CodeGraph (k)", "dataKey": "withGraph", "color": "#2A8FA0" },
    { "name": "Without CodeGraph (k)", "dataKey": "withoutGraph", "color": "#D78939" }
  ],
  "data": [
    { "repo": "VS Code", "withGraph": 155, "withoutGraph": 670 },
    { "repo": "Excalidraw", "withGraph": 156, "withoutGraph": 991 },
    { "repo": "Django", "withGraph": 183, "withoutGraph": 309 },
    { "repo": "Tokio", "withGraph": 201, "withoutGraph": 573 },
    { "repo": "OkHttp", "withGraph": 107, "withoutGraph": 230 },
    { "repo": "Gin", "withGraph": 87, "withoutGraph": 180 },
    { "repo": "Alamofire", "withGraph": 209, "withoutGraph": 505 }
  ]
}
:::

:::dev
*Written by Abrar Akhunji*

## 1. What does SpannerCG give a team?

SpannerCG gives coding agents a shared index of symbols, call paths and dependents. The platform team keeps the index current, so each engineer can query it without building a local copy.

Google Cloud announced the MIT-licensed indexer and MCP tool on December 19, 2026. The README credits Colby Mchenry's CodeGraph, which keeps its graph locally in SQLite. SpannerCG moves that work into a Spanner instance the team owns.

A small catalog lists the repositories. Each repo gets a separate database named `cg-` plus its repo ID. Inside it, `nodes` records a symbol's name, qualified name, file path, line range, docstring and signature. Spanner stores `edges` under their source node. The `cg_graph` property graph sits over both tables. The schema also has `files`, `unresolved_refs` and `file_contents`.

On a shared instance, an agent can discover repositories with `spannercg_list_repos`. The main query tool, `spannercg_explore`, brings back call paths, dependents and available source grouped by file. For a signature change, that gives the agent a starting list of callers to inspect. You can expose more tools with `SPANNERCG_MCP_TOOLS`. The [SkillKit breakdown](/blog/skillkit-mcp-agent-skill-catalog-staged-routing-benchmarks/) covers the related choice of how many tools to show an agent up front.

The output limit helps explain how a graph query can save a tool call. SpannerCG caps a response at 13,000 characters below 150 files, 18,000 for 150 to 499 files and 24,000 from 500 files up. A source comment explains the last number. At about 25,000 characters, the agent harness can write an oversized result to a file. Now the agent has to make another call to read back the answer it just got.

## 2. What lands in Spanner when storeSource is off?

**File bodies stay out by default.** Symbol names, signatures, docstrings, file paths and relationships still go into your Spanner instance, so treat it as sensitive either way.

Google's announcement says source files stay in your environment. The README promises exact source even for repos you never cloned. The setting that explains the difference is `storeSource`. In version `0.1.19`, `shouldStoreSource` falls back to `false` and the interactive prompt defaults to No.

| What the agent can use | `storeSource` off (default) | `storeSource` on |
| :--- | :--- | :--- |
| Graph in your Spanner instance | Symbols, locations, docstrings and edges | Same graph metadata |
| File bodies in `file_contents` | None | Indexed file bodies |
| Query inside a matching clone | Reads source from disk | Can also use stored source |
| Query without a clone | Signatures, `file:line` locations, call relationships and a note that source is unavailable | Full snippets alongside graph results |

Enable storage with `--store-source`, `storeSource: true` in `spannercg.json` or `SPANNERCG_STORE_SOURCE=1`. A useful question for the team reviewing access is whether someone allowed to see a function's signature should also be able to read its implementation. Read a few actual docstrings before deciding how much the default reveals.

## 3. Which version of the code is the agent reading?

The graph describes the last indexed commit. A new call you just added in your editor is invisible to it.

If a file on disk has changed, SpannerCG prefers the stored body from the indexed commit when available. Otherwise it uses local text and flags the line ranges as unreliable. That distinction matters during a refactor. A snippet can match the graph perfectly and still show the function you just replaced.

There is a second reason to check callers. Without a SCIP file, SpannerCG does its best to resolve references by name. A compiler-based indexer can supply verified references through SCIP for TypeScript, JavaScript, Python, Java, Kotlin, C#, Go, Rust, Ruby and C/C++. Other supported languages use best-effort resolution.

Two user reports were open on December 30. [Issue 123](https://github.com/cloudspannerecosystem/spannercg/issues/123) describes `callers` missing direct calls to nested JS/TSX functions. [Issue 126](https://github.com/cloudspannerecosystem/spannercg/issues/126) describes the SCIP overlay dropping `.svelte` component definitions. If either pattern appears in your repo, put a known example in the pilot. An empty list of callers is a poor reason to delete a function.

## 4. How much of the token saving shows up on the bill?

Google's SpannerCG results leave that question open. Its internal A/B tests on open-source repos found up to 50% fewer tokens and up to 65% fewer tool calls.

Google says the results varied with repo structure, language, model reasoning effort and the harness's output limits. The announcement gives no repo names, per-repo table, model names or run counts. There is no way to pick out the run closest to your team's workload.

The upstream CodeGraph author published enough detail to compare tokens and dollars. The August 5, 2026 measurements covered seven open-source repos, one architecture question each, using headless Claude Code with Claude Opus 4.8. The author took the median of four runs per condition and reported averages of 62% fewer tokens, 44% lower cost and 88% fewer tool calls.

| Repo | With CodeGraph | Without CodeGraph |
| :--- | ---: | ---: |
| VS Code | \$0.53 | \$1.80 |
| Excalidraw | \$0.54 | \$2.43 |
| Django | \$0.55 | \$0.63 |
| Tokio | \$0.66 | \$1.83 |
| OkHttp | \$0.39 | \$0.50 |
| Gin | \$0.31 | \$0.31 |
| Alamofire | \$0.54 | \$1.27 |

Look at Django and Excalidraw. With CodeGraph, the two answers cost almost exactly the same. Without it, one cost \$0.63 and the other \$2.43. How often your team asks each kind of question matters more to the budget than the average across seven repos.

Gin went from 180,000 tokens to 87,000 with no change in reported cost. Cached input tokens usually cost less, so counting every token at the same rate can overstate savings. The [Headroom and Claude-Mem article](/blog/headroom-claude-mem-agent-context-compression-cache-alignment/) explains why cache reuse matters across turns.

CodeGraph's own multi-turn analysis also found about 80% more retrieval context still in the conversation at the end. For VS Code it was 67,000 tokens with CodeGraph against 18,000 with file reads. Total tokens processed can fall while the answer leaves less room for the next patch. Measure both. Both sets of measurements come from the CodeGraph author and cover the SQLite version only.

## 5. When does the shared graph pay for itself?

At a 20% reduction in agent spending, a team needs a monthly agent bill of \$4,489.50 to cover one on-demand node in Iowa. That covers compute alone.

SpannerCG is free. `spannercg setup` creates a Spanner Enterprise instance that scales from one to three nodes. In Iowa (`us-central1`), the on-demand rate of \$1.23 per node hour covers all three replicas. The table assumes the instance stays at the listed capacity for all 730 hours of the month.

| Capacity | Per hour | Compute for 730 hours |
| :--- | ---: | ---: |
| 100 processing units via Terraform | \$0.123 | \$89.79 |
| One node, setup minimum | \$1.23 | \$897.90 |
| Three nodes, setup maximum | \$3.69 | \$2,693.70 |

One node is 1,000 processing units. The Terraform template allows a fixed 100 units, but that price tells you nothing about how well that size serves your queries. Test it under the load you expect. The one-year and three-year commitment rates are \$0.984 and \$0.738 per node hour respectively.

Use the fraction of **dollars saved** on the tasks the graph can help with. Google's 50% figure measures tokens.

$$S = \frac{C}{r}$$

Here $S$ is the monthly agent spend needed to break even, $C$ is the monthly Spanner cost and $r$ is the fraction of agent spend saved.

```python
def break_even(monthly_spanner_cost, saving_rate):
    if not 0 < saving_rate <= 1:
        raise ValueError("Use a positive fraction up to 1")
    return round(monthly_spanner_cost / saving_rate, 2)

break_even(897.90, 0.20)  # 4489.50
```

| Illustrative saving on the agent bill | Monthly spend needed for one node |
| :--- | ---: |
| 50% | \$1,795.80 |
| 20% | \$4,489.50 |
| 10% | \$8,979.00 |

These examples exclude storage, backups, network charges and platform team time. Add those costs to the numerator for a rollout decision. If only one team uses the graph, count only that team's eligible spend in the comparison.

## 6. How do you set up SpannerCG?

The platform team creates the instance, indexes each repo and keeps it in sync. Engineers install a plugin or run `connect` and need only the `roles/spanner.databaseReader` role to query it.

Use Node.js 22.16 or later on the 22.x line, or 24+. For a repo with a SCIP file from the same commit, the platform team runs the following commands. Review the fixture exclusions proposed by `census` before indexing.

```bash
npm install -g @google-cloud/spannercg
gcloud auth application-default login
spannercg setup
cd /path/to/your-repo
spannercg census
spannercg index --scip path/to/index.scip
git add spannercg.json && git commit -m "spannercg: onboard to shared graph"
```

On merge, generate SCIP for the merged commit and run this in CI.

```bash
spannercg sync --scip path/to/index.scip
```

Sync sends only changed files. If the graph already has SCIP coverage, a sync without a SCIP file is refused unless you pass `--no-scip-guard`. If the index file is missing, fix the CI step that produces it before reaching for that flag.

### Claude Code

```bash
claude plugin marketplace add cloudspannerecosystem/spannercg
claude plugin install spannercg@spannercg
```

### Codex

```bash
codex plugin marketplace add cloudspannerecosystem/spannercg
codex plugin add spannercg@spannercg
```

Google Antigravity also has a plugin. Other MCP agents can use the CLI. Run `spannercg repos` to verify which repositories you can see.

## 7. Who should use it?

Teams that repeatedly trace calls through the same repos have the strongest reason to try a shared index. For one machine, upstream CodeGraph runs on SQLite and needs no Spanner instance.

| Situation | Where to start |
| :--- | :--- |
| One engineer working locally | Try CodeGraph with SQLite. |
| Several engineers with local clones | Pilot SpannerCG with `storeSource` off. |
| Agents need implementations from repos they never clone | Review who can read the database before enabling `storeSource`. |
| Most questions concern uncommitted edits | Read the working tree first. |
| Local, non-commercial evaluation of SpannerCG | Try Spanner Omni Developer in Docker. |

Omni needs no Google Cloud project. The README uses `--cpus=4`. At the recommended 4 GB of RAM per vCPU, that comes to 16 GB. In [issue 119](https://github.com/cloudspannerecosystem/spannercg/issues/119), one user reported about 11 MB of idle memory per indexed repo, roughly 13 GB across 1,226 repos.

Google's launch post says the Developer edition can be used for 90 days. The Omni editions page is more specific: a single server with four vCPUs or fewer never expires. Larger deployments expire after 90 days unless you install a free perpetual key. Developer edition is for non-production, non-commercial use.

## 8. How should a team decide whether the pilot passed?

Require at least the same share of correct answers and patches, enough context for a follow-up and monthly savings above the full operating cost. Set the context budget before the first run.

1. Pick recurring tasks. Include a caller lookup with a known answer, a signature change with tests and a follow-up edit in the same session.
2. Run the same tasks several times each with and without SpannerCG. Hold the commit, model, reasoning effort, prompts and harness limits fixed.
3. Record dollars, total tokens, tool calls, resident context at the end and whether each answer or patch was correct. Check callers against the known list and run the patch tests.
4. Compare correctness rates and median ending context against the agreed limits. Multiply the difference in average cost per task by its monthly frequency and sum across tasks. Fail the pilot if any check falls short.

For a [coding agent workflow review](/hire/), bring the paired runs, including the misses. A missing caller can make a trace look cheap precisely because the agent skipped code it needed to change.

## 9. What was checked, and what was not

The checks for this post covered Google's announcement, the source at commit `74ada9f`, the published `0.1.19` npm package, Spanner pricing as of December 30, 2026 and the licence pages. SpannerCG was neither installed nor benchmarked for this post. Google's 50% and 65% figures were not reproduced.
:::

---

### Sources

- [Google Cloud's SpannerCG announcement and internal A/B results](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner)
- [SpannerCG repository, README and MIT licence](https://github.com/cloudspannerecosystem/spannercg)
- [SpannerCG source storage configuration at 74ada9f](https://github.com/cloudspannerecosystem/spannercg/blob/74ada9f2c3754b084ad21ba70c4278d1cb7e2ecc/src/db/spanner-config.ts)
- [Spanner graph schema at 74ada9f](https://github.com/cloudspannerecosystem/spannercg/blob/74ada9f2c3754b084ad21ba70c4278d1cb7e2ecc/src/db/schema.spanner.sql)
- [SpannerCG package on npm](https://www.npmjs.com/package/@google-cloud/spannercg)
- [Google Cloud Spanner pricing](https://cloud.google.com/spanner/pricing)
- [Spanner Omni editions and Developer licence terms](https://docs.cloud.google.com/spanner-omni/editions-overview)
- [Upstream CodeGraph repository and benchmark results](https://github.com/colbymchenry/codegraph)
- [CodeGraph's measurements of residual context occupancy](https://github.com/colbymchenry/codegraph/blob/main/docs/benchmarks/residual-context-occupancy.md)
