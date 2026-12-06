# ScopeRail

**Unpaid Work & Scope-Swap Firewall for software agencies.**

Stops agencies from donating 15–20% of every sprint to casual WhatsApp/Slack *"ek chota sa change"* requests.

---

## The Problem

Fixed-bid digital agencies and freelance studios lose margin to informal scope creep. A client sends one message, a developer says yes, and the change never gets priced, tracked, or signed.

ScopeRail turns raw client messages (English + Roman-Urdu) into one of three outcomes:

- **Impact score** against the SOW, with exact hours, cost, and schedule slip.
- **Zero-cost backlog swap**, trading an equal-effort unstarted item.
- **Signed, paid change order** when the work is genuinely new.

## Core Features

- **Deterministic Scope Engine & Dependency Ripple:** Maps client asks to SOW clauses and module dependency graphs to compute exact hours, PKR/USD burn, schedule slip, and margin erosion.
- **Roman-Urdu & Keyword Trigger Detection:** Highlights matched scope-creep phrases inline, with clause citations.
- **Zero-Cost Scope-Swap Matcher:** Knapsack matcher recommends equal-effort unstarted backlog items to trade (`PKR 0 extra`) instead of billing fights.
- **Live Margin Policy Simulator & 12-Week Burn Heatmap:** Draggable policy thresholds recalculate verdicts across all open requests in real time.
- **Cross-Device Client Sign-Off Portal & Legal Addendum:** Shareable `?payload=` URLs work in Incognito and on other devices, with a live typed signature, SHA-256 verification seal, and a print-ready formal addendum.
- **Workspace Craft:** Auth-guarded workspace, `Cmd/Ctrl+K` command palette, inline SOW and effort editing, undo/redo history, CSV/JSON export.

## How It Works

1. **Capture:** A client ask is pasted into the Firewall Desk, in English or Roman-Urdu.
2. **Match:** Trigger phrases are detected and linked to SOW clauses.
3. **Quantify:** The scope engine walks the module dependency graph to estimate hours, cost, slip, and margin impact.
4. **Decide:** The request is scored against the margin policy. The desk then offers a zero-cost swap, or a paid change order for sign-off.

Every verdict stays deterministic and traceable to a clause, so the numbers can be defended to the client.

## Tech Stack

- **Frontend:** Vue 3 (`<script setup lang="ts">`), Vite 7, TypeScript, Pinia, Vue Router
- **Styling:** Tailwind CSS v4, `lucide-vue-next` icons
- **Backend:** Vercel Serverless Functions
  - `/api/analyze-request.ts`: request analysis
  - `/api/match-swaps.ts`: backlog swap matching

## Project Layout

```
src/
  views/        LoginView, FirewallDeskView, SowMatrixView, ClientPortalView
  components/
    shell/      AnalyzeAsk, CommandPalette, ForensicInspector
    visuals/    PolicySimulator, BurnHeatmap
    portal/     LegalAddendum
api/            analyze-request.ts, match-swaps.ts
```

## Quick Start

Requires Node.js and pnpm.

```bash
pnpm install   # install dependencies
pnpm dev       # start the Vite dev server
pnpm build     # type-check (vue-tsc) and produce a production build
```

Other scripts: `pnpm preview` serves the production build locally.

## 5-Minute Live Demo Flow

1. **Broadsheet Login:** Sign in to the auth-guarded workspace.
2. **Firewall Desk & Roman-Urdu Ask:** Paste a client message such as *"ek chota sa change, bas button ka color badal dein"*. Review the matched trigger phrases, the clause citations, and the impact score. Check the swap suggestion.
3. **Policy Simulator:** Drag the margin thresholds and watch verdicts update across all open requests and the burn heatmap.
4. **Incognito Client Portal Sign-Off & Print Addendum:** Open the shareable portal link in a private window, sign with a typed signature, verify the SHA-256 seal, then print the legal addendum.

## Author

Aaliyan Amjad ([@aaliyann-exe](https://github.com/aaliyann-exe)), solo submission to Air Webathon '26.
