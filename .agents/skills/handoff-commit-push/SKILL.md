---
name: handoff-commit-push
description: >-
  Updates docs/antigravity-final-handoff.md with all recent changes, creates a
  detailed conventional git commit, and pushes to the remote branch without
  running any test or build commands. Use whenever the user asks to update the
  handoff file, commit, and push without running tests/builds, or to wrap up and
  push a session.
---

# Handoff, Detailed Commit & Push (No Tests/Build)

Follow this procedure strictly whenever invoked.

## Hard Rule
- **Do NOT run any test or build commands** (`npm test`, `vitest`, `playwright`, `npm run build`, `tsc`, `vite build`, etc.) during this workflow.

## Steps

1. **Inspect current workspace changes**
   - Run `git status -s`, `git diff --stat`, and `git log -n 3 --oneline` to identify all modified, added, or deleted files and confirm the repo's commit style.
   - Check `git diff` for any files whose exact changes you haven't already reviewed in this session so the handoff entry and commit message are 100% accurate.

2. **Update `docs/antigravity-final-handoff.md`**
   - Read the top metadata lines, the latest numbered subsection under `## 1. Architecture & Completed Features`, `## 2. Key File Map`, and `## 3. Verification History`.
   - Update `**Last Updated:**` to today's date (`YYYY-MM-DD`).
   - Append the next sequential numbered section (e.g., `### 1.21 ... (<YYYY-MM-DD>)`) summarizing every feature, bug fix, UX improvement, optimization, and test update made in this batch, grouped cleanly by area with exact file paths.
   - Add any newly created important files to `## 2. Key File Map`.
   - Update `## 3. Verification History (not rerun for this commit)` to state that tests and builds were intentionally skipped for this commit, while preserving the most recent previously observed test/build counts if already run earlier in the session (never invent test results).

3. **Stage and safety-check files**
   - Stage changes with `git add -A`.
   - Run `git status -s` and verify no `.env`, credentials, secrets, or unintended temporary/build artifacts are staged. Unstage any sensitive or accidental files immediately before committing.

4. **Create a detailed git commit**
   - Write a clear conventional commit message matching the repository style:
     - **Subject line:** concise imperative summary (e.g. `feat: ...` or `fix: ...`).
     - **Body:** bulleted breakdown grouped by area (`menu-web`, `dashboard-web`, `api-server`, `e2e`, `docs`, skills/tooling), explaining what changed and why, plus noting the `docs/antigravity-final-handoff.md` update.
   - Commit using a temporary message file or `git commit -F` / multi-`-m` flags so PowerShell quoting never mangles the commit message. (If a temporary file is used, delete it immediately after committing or place it outside the repo.)

5. **Push and verify**
   - Run `git push` to push the current branch to its upstream remote.
   - Verify with `git status -s` (clean working tree) and `git log -n 1 --stat`.
   - Report the commit hash, branch, push status, and a concise summary of what was documented and pushed.
