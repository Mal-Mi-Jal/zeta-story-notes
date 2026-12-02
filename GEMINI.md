# GEMINI.md

This project's rules live in `CLAUDE.md` (written for Claude Code, but they apply to you too). Read these before doing anything:

1. `CLAUDE.md` — project rules (Korean). Most important: section 2 "절대 원칙" (never auto-send, no network requests, never commit real chat logs, DOM selectors only in `src/zeta-dom.js`).
2. `docs/plan.md` — what we build and why.
3. `docs/orca-run.md` — **your task sheet.** You are the "Gemini" role. Only touch the files your role owns (section 2).

Working rules:
- Write UI text and docs in **Korean**. Talk to the user in Korean.
- Plain JavaScript, no framework, no build step (Manifest V3, loads as an unpacked extension).
- The user knows Java/Spring well; Chrome extensions are new to them. When you use an extension API for the first time, explain it briefly (`CLAUDE.md` 2-1) and add a short section to `docs/learn-notes.md`.
- Commit only in your own worktree, prefix `[ui]` / `[review]` / `[docs]`. Do not push.
- Commit author: `Mal-Mi-Jal <207973782+Mal-Mi-Jal@users.noreply.github.com>`.
