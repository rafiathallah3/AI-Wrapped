<div align="center">

<img src="./assets/cover.svg" alt="ai-wrapped — Local-first replay for your AI coding history" width="100%" />

<br />
<br />

<img src="./assets/logo.svg" alt="ai-wrapped logo" width="64" height="64" />

# ai-wrapped

A local-first CLI that turns your coding-agent session logs into a terminal recap and a 16-slide browser replay, similar to Spotify Wrapped or Steam Replay.

<p>
  <a href="https://www.npmjs.com/package/ai-code-wrapped"><img src="https://img.shields.io/npm/v/ai-code-wrapped?style=flat-square&color=34D399" alt="npm version" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-38BDF8?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-34D399?style=flat-square" alt="Node 20+" />
  <img src="https://img.shields.io/badge/agents-5_supported-A78BFA?style=flat-square" alt="5 Agents Supported" />
  <img src="https://img.shields.io/badge/network-offline_by_default-F59E0B?style=flat-square" alt="Offline by default" />
</p>

<p>
  <a href="#install">Install</a> ·
  <a href="#example-output">Example output</a> ·
  <a href="#supported-agents">Supported agents</a> ·
  <a href="#whats-inside-the-16-slides">16 slides</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#cli-options">CLI options</a> ·
  <a href="#adding-an-adapter">Add an adapter</a>
</p>

</div>

---

Most developers switch between two or three AI coding tools over a year, and nobody wants to set up a local proxy and wait twelve months to get a recap. Every major coding agent already writes session transcripts to disk. `ai-wrapped` discovers those logs on your machine, normalizes them into one schema, prints a summary in your terminal, and opens an interactive replay served from `127.0.0.1`.

## Install

Run with `npx`:

```bash
npx ai-code-wrapped
```

Or clone and run from source:

```bash
git clone https://github.com/rafiathallah3/AI-Wrapped.git
cd AI-Wrapped
npm install
npm run build

# Scan your local coding-agent logs
node packages/cli/dist/index.js

# Or preview the full replay with synthetic 5-agent data
npm run demo
```

Requires Node.js 20 or newer. On Node 22.5+, OpenCode's SQLite database uses built-in `node:sqlite`; older Node 20–21 installs fall back to pure-WASM `sql.js` without native compilation.

## Example output

Sample 2026 output across Claude Code, Codex CLI, and Antigravity: **The Prompt-Cache Alchemist** with 248.6M tokens, an 88.4% cache hit rate worth roughly $412 in saved input costs, 148 active days (18-day streak), 796.2 hours of typing equivalent, a 79/100 politeness score, a **Midnight Pulse Coder** chronotype, and `"fix it"` as the shortest prompt.

### Shareable bento cards

The final slide builds an asymmetric poster card with colored agent pills, a 12-week mini heatmap, and six telemetry tiles. Switch between three themes, toggle NDA project codenames, export a 2x PNG (download or copy straight to clipboard), a vector SVG, or a self-contained offline HTML file, or share directly to X, Reddit, and LinkedIn.

<div align="center">
  <img src="./assets/bento-kinetic-dark.svg" alt="Kinetic Dark bento card showing The Prompt-Cache Alchemist, 148 active days with a 12-week heatmap, 248.6M tokens, and 88.4% cache hit rate" width="96%" />
  <br />
  <sub>Kinetic Dark</sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./assets/bento-swiss-editorial.svg" alt="Swiss Editorial bento card" width="100%" />
      <br />
      <sub>Swiss Editorial</sub>
    </td>
    <td width="50%" align="center">
      <img src="./assets/bento-retro-crt.svg" alt="Retro Terminal CRT bento card" width="100%" />
      <br />
      <sub>Retro Terminal CRT</sub>
    </td>
  </tr>
</table>

### Terminal recap

Before opening the browser, the CLI prints a compact recap with project bars, language shares, a 24-hour prompt sparkline, politeness meter, and a one-line roast:

<div align="center">
  <img src="./assets/terminal-recap.svg" alt="Terminal recap showing the gradient AI WRAPPED banner, The Prompt-Cache Alchemist summary, project and language bars, 24-hour sparkline, politeness meter, and a one-line roast" width="90%" />
</div>

## Supported agents

Each adapter handles the quirks of its tool's log format before passing sessions to the analytics engine.

| Agent | Default paths | Parsing notes |
| :--- | :--- | :--- |
| Antigravity | `~/.gemini/antigravity-cli/brain/`, `~/.gemini/antigravity-ide/brain/`, `~/.gemini/antigravity/brain/` | Strips `<ADDITIONAL_METADATA>` and truncated `<USER_REQUEST>` wrappers, separates zero-prompt subagent runs from human sessions, and routes OS/temp folders out of project rankings. |
| Claude Code | `~/.claude/projects/*/*.jsonl` | Deduplicates streamed assistant chunks by `message.id` so token totals are not inflated, and ignores `tool_result`-only user records. |
| Codex CLI | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` (`$CODEX_HOME`) | Computes per-turn deltas from cumulative `total_token_usage` snapshots. |
| Gemini CLI | `~/.gemini/tmp/*/chats/session-*.{jsonl,json}` (`$GEMINI_CLI_HOME`) | Reads both v0.39+ JSONL logs and older single-file JSON sessions. |
| OpenCode | `~/.local/share/opencode/opencode.db` and legacy `storage/session/*.json` | Opens `opencode.db` read-only so active sessions never lock. |

## What's inside the 16 slides

The browser UI runs on a persistent topographic telemetry backdrop with a slim floating HUD (controls menu for Auto-Play, NDA Safe, Reduced Motion, and shortcuts). It starts in Kinetic Dark and switches to Warm Editorial Daylight with `T`. Press `M` to turn on the built-in Web Audio synth (three procedural tracks that work offline inside exported HTML files), `Space` to toggle auto-advance, `←` / `→` to step through slides, or `1`–`9` and `0` to jump.

| Slide | What it shows |
| :--- | :--- |
| 01 Intro | Active days, human sessions, prompt count, detected agents, and delegated subagents |
| 02 Tokens and equivalencies | Input/output/cache totals, estimated API value, typing hours saved, coffees, LoTR trilogies, and 1.44MB floppies |
| 03 Cache and cost wizard | Prompt cache hit rate gauge, cache tier badge, and estimated dollars saved compared to uncached input pricing |
| 04 Year in pixels | 16-week contribution heatmap with hover tooltips and your busiest single day |
| 05 Top projects | Ranked repositories by token share, sessions, dominant agent, and primary language |
| 06 Top languages | Weighted by files edited or read via tool calls plus fenced code blocks |
| 07 Agent and model era | Monthly stacked timeline of agents and models, plus your most loyal model |
| 08 Tool-use personality | Breakdown across shell, file reads, edits, search, planning, MCP, web, and subagents, plus a tool personality badge |
| 09 Coding rhythm | Interactive 24-hour prompt chart, one of 12 chronotypes, Mon–Sun weekday badge, and longest daily streak |
| 10 Session depth | Split between quick snipes, flow sessions, and deep marathons, focus profile badge, and subagents delegated |
| 11 Tone and politeness | Multilingual 0–100 politeness score across 18 languages, `"please"` and `"thanks"` counts, urgency spikes, and prompting style |
| 12 Catchphrases and commands | Top repeated phrases (such as `"looks good"`), top slash commands (`/plan`, `/review`, `/compact`), and 18-language prompt mix |
| 13 Longest debugging spiral | Longest human-driven marathon session (zero-prompt subagents are excluded) |
| 14 Prompt hall of fame | Shortest lazy prompt next to your longest spec, with a one-click blur toggle for screenshots |
| 15 Archetype and roast | Weighted multi-signal scoring across 20 developer archetypes, with superpower, toxic trait, three roast lines, and a next-year prediction |
| 16 Share studio | Asymmetric bento poster with 12-week mini heatmap, 3 themes, NDA toggle, PNG download/copy, SVG/HTML export, and X/Reddit/LinkedIn sharing |

<details>
<summary>20 developer archetypes</summary>

| Archetype | Trait signal |
| :--- | :--- |
| The 3 AM Debugging Goblin | Late-night coding mixed with urgent debugging spirals |
| The Swarm Overlord | Delegating heavy work to autonomous subagents and parallel swarms |
| The MCP Conductor | Heavy Model Context Protocol tooling and external agent integrations |
| The Multi-Model Nomad | Fluidly hopping across 3+ AI coding agents and 4+ models |
| The Slash-Command Sorcerer | Power-user addicted to `/plan`, `/compact`, `/review`, and custom slash workflows |
| The Apologetic Token Baron | Massive token spend paired with disarming courtesy toward the machine |
| The Polite Systems Architect | High politeness combined with detailed, PRD-level spec prompting |
| The Weekend Launch Demon | Shipping hardest on Saturday and Sunday while everyone else rests |
| The Iron-Streak Machine | Relentless daily coding consistency and long unbroken streaks |
| The Polyglot Prompt-Slinger | Code-switching seamlessly across multiple human languages while prompting |
| The Terminal Necromancer | Heavy shell command automation paired with relentless debugging |
| The Codebase Cartographer | Methodical read-and-search explorer mapping entire repos before editing |
| The Surgical Diff Artisan | Edit-heavy builder shipping tight, disciplined code changes with low chaos |
| The Marathon Refactorer | Long, immersive multi-turn sessions and marathon debugging arcs |
| The Tactical One-Shot Sniper | Ultra-short, surgical sessions that nail the answer in 1–3 prompts |
| The Rubber-Duck Philosopher | Socratic thinker using AI to stress-test trade-offs and design decisions |
| The No-Small-Talk Shipper | Zero pleasantries, blunt directives, pure execution speed |
| The High-Velocity Vibe Commander | Ultra-terse prompts generating huge shipping velocity per keystroke |
| The Prompt-Cache Alchemist | Master of long-context prompt caching and massive input savings |
| The Full-Stack AI Whisperer | Balanced all-rounder blending shipping speed, clean context, and calm execution |

</details>

<details>
<summary>12 chronotypes &amp; 18 detected prompt languages</summary>

**Pattern-based chronotypes (3):** `Sleepless Daemon`, `Split-Shift Cyborg`, `Vampire Shift Regular`

**Time-window chronotypes (9):** `Witching-Hour Gremlin` (1–3 AM), `Pre-Dawn Forgemaster` (4–5 AM), `Sunrise First-Committer` (6–8 AM), `Morning Standup Sprinter` (9–11 AM), `High-Noon Shipper` (12–1 PM), `Afternoon Flow Architect` (2–4 PM), `Golden Hour Hacker` (5–7 PM), `After-Hours Side-Quester` (8–9 PM), `Midnight Pulse Coder` (10 PM–12 AM)

**Offline prompt language &amp; politeness detection (18):** English, Indonesian, Spanish, French, German, Portuguese, Dutch, Italian, Polish, Turkish, Vietnamese, Japanese, Korean, Chinese, Russian, Arabic, Hindi, and Thai.

</details>

## Privacy

- **Offline by default.** Scanning, token math, 18-language prompt detection, politeness scoring, and deterministic archetypes run locally with no outbound network calls. The replay server binds to `127.0.0.1` on an ephemeral port.
- **Secret and path redaction.** API keys (`sk-`, `AIza`, `ghp_`, `AKIA`), JWTs, Bearer tokens, PEM private keys, `.env` secrets, email addresses, private IPs, and `/home/<user>` or `/Users/<user>` paths are scrubbed before prompts reach the UI or any optional AI digest.
- **Digest preview before optional AI enhancement.** If you opt in to enhance your archetype and roast via local Ollama or an env key (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`), the CLI prints the exact byte size of the redacted ~2–4 KB digest and lets you inspect every line before sending.
- **NDA project anonymizer.** Flip the Anonymize toggle in the UI or pass `--anonymize` on the CLI to replace repository names with deterministic codenames (`Project Cipher Studio`, `Project Prism Craft`) across every slide and export.

## CLI options

```bash
ai-code-wrapped [options]

  --year <YYYY>            Focus on a calendar year (e.g. 2026)
  --last <duration>        Focus on a recent window (e.g. 30d, 12w, 3m)
  --all-time               Include all available history
  --from / --to            Custom YYYY-MM-DD date range
  --adapters <list>        Comma-separated adapter IDs (antigravity,claude-code,codex,gemini-cli,opencode)
  --path <adapter=dir>     Custom log directory override (repeatable)
  --ai / --no-ai           Enable or skip optional AI persona enhancement
  --provider <kind>        ollama | gemini | anthropic | openai
  --model <name>           Override AI model name
  --anonymize              Replace project names with NDA-safe codenames
  --export-html <file>     Write a self-contained offline HTML replay
  --export-json <file>     Write the computed WrappedReport JSON
  --port <number>          Localhost port (default: random free port)
  --no-open                Write exports without starting the browser server
  --demo                   Preview with synthetic multi-agent data
```

## Adding an adapter

Every tool feeds into the same `NormalizedSession` pipeline:

```mermaid
flowchart LR
    A[Adapter] --> B[NormalizedSession]
    B --> C[Secret Redactor]
    C --> D[Analytics Engine]
    D --> E[Terminal Recap + 16-Slide Web UI]
```

To support another tool (Cursor, Windsurf, Cline, ChatGPT/Claude exports), add a file in `packages/core/src/adapters/` that implements `Adapter`:

```ts
import type { Adapter } from '../schema.js';

export const myToolAdapter: Adapter = {
  id: 'my-tool',
  displayName: 'My AI Tool',
  async discover(options) {
    return [];
  },
  async parse(files) {
    return { sessions: [], filesScanned: files.length, warnings: [] };
  },
};
```

Register it in `DEFAULT_ADAPTERS` in [`packages/core/src/adapters/index.ts`](./packages/core/src/adapters/index.ts), add a fixture test in `packages/core/tests/adapters.test.ts`, and verify with:

```bash
npm run build && npm run typecheck && npm test
```

## License

[MIT](./LICENSE) © 2026 [Rafi Athallah](https://github.com/rafiathallah3). Original idea by my friend [@includeMeXD](https://github.com/includeMeXD).
