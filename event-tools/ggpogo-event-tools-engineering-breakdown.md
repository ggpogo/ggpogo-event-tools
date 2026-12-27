# GGPoGo Event Tools — Engineering Breakdown

A running log of detailed, process-level engineering notes for Event Tools work sessions — tooling decisions, debugging detail, and reasoning that's too granular for `ggpogo-event-tools-CHANGELOG.md` (which is feature/user-facing) but useful to have on record for the next session. Newest entries appended at the bottom, oldest at top is not assumed — check each entry's date header.

---

## Session: 2026-07-18 → 2026-07-19 — `/predeliver` skill creation, skill refinement, and the v2.14.1 sanitizer-fix delivery

**Scope:** Built the `/predeliver` skill, ran it against the live `event-tools.html` (v2.14.0), refined one of its checks based on a false-positive found during that run, then fixed all 7 flagged issues and shipped v2.14.1.

**Companion docs:** `.claude/skills/predeliver/SKILL.md`, `ggpogo-event-tools-CHANGELOG.md` (v2.14.1 entry), `CLAUDE.md` (source of the 9-point checklist this skill encodes).

---

### 1. Background — why this session happened

`CLAUDE.md` has carried a 9-item pre-delivery checklist for a while (WordPress Custom HTML sanitizer traps, Babel CDN pinning, Firebase auth constraints). It had been applied manually on each delivery. This session turned it into a repeatable skill (`/predeliver`) so it can be invoked consistently, then immediately used it — which is how it caught real issues sitting in the v2.14.0 delivery that had gone out without being run against this specific tooling.

---

### 2. The `/predeliver` skill

Created at `.claude/skills/predeliver/SKILL.md`. It is a **grep-based, report-only** skill — it never auto-fixes, per explicit instruction in the skill body ("Do not attempt to auto-fix. This skill reports, Eric fixes."). It runs all 9 CLAUDE.md checks against a target file (default `event-tools.html`) and emits a pass/fail table, blocking delivery on any hard failure (✗).

**The 9 checks**, in brief:
1. Zero raw `&&` (WordPress sanitizer corrupts it to `&#038;&#038;`)
2. Zero raw `@` in JS strings (throws `SyntaxError` after certain corruption paths)
3. Zero `confirm()` calls (must use the `useConfirm` hook)
4. `APP_VERSION` present (value reported for manual bump confirmation, not auto-verified)
5. Babel Standalone `@7.29.7` pin present
6. `data-presets="react"` present
7. `/** @jsxRuntime classic */` present, ideally first line of the script block
8. URL-construction heuristic (advisory only, never blocks)
9. Zero `signInWithRedirect` (requires Firebase Hosting, which isn't deployed)

A stray duplicate `SKILL.md` was also found sitting untracked at the repo root (not inside `.claude/skills/`, so not actually registered as a skill). By the time it was investigated it had already been removed outside this session — no action was needed.

---

### 3. First `/predeliver` run — findings against v2.14.0

Running the skill cold against the live `event-tools.html` (`APP_VERSION = "v2.14.1"` did not exist yet; the file was on `v2.14.0`) surfaced:

| # | Check | Result |
|---|---|---|
| 1 | No raw `&&` | ✗ — 4 hits |
| 2 | No raw `@` in JS strings | ✗ — hits found, see below |
| 3–9 | All other checks | ✓ / ⚠ (advisory only, no blockers) |

**The `&&` hits (all pre-existing in v2.14.0, not introduced this session):**
- `item.type === "giveaway" && item.status === "claimed"` — My Activity item ternary (claimed-giveaway label)
- `item.type === "giveaway" && item.status === "picked_not_claimed"` — same ternary chain, second branch
- `hasTime && hasLocation` — `DrawingInfoAlert`'s time/location separator (`·`)
- `outgoing && outgoing.uid && outgoing.activityRecordId` — `reroll()`'s guard before patching the outgoing entrant's My Activity record

**The `@` hits** split into two categories once checked against the skill's exclusion list (CDN version pins, the `@jsxRuntime` pragma, HTML comments):
- **Real hits:** two raw `@` inside JSX text ("Claimed [prize] `@` [time]" / "Picked as winner `@` [time]") and one inside a template literal (`` `@${winner.name} you won...` `` in `buildAnnouncement`)
- **False-positive-shaped hits:** two occurrences sitting inside `//` line comments that just happened to reference the same "`@` [time]" wording in prose, describing what the UI shows — not executable, so they can't throw a `SyntaxError`.

That second category exposed a gap in the skill as originally written.

---

### 4. Skill refinement — excluding JS comments from check 2

The skill's check 2 exclusion list, as first written, only excluded **HTML comments** (`<!-- ... -->`), not JS comments (`//`, `/* ... */`) — an inconsistency, since check 3 (`confirm()`) already explicitly excludes JS comments and the underlying failure mode (raw `@` causing a `SyntaxError`) genuinely cannot occur inside a `//` or `/* */` comment; the sanitizer corrupting text inside a comment is cosmetic at worst, not a parse error.

**Fix applied** (`.claude/skills/predeliver/SKILL.md`, check 2's exclusion list):
```diff
 - `@jsxRuntime` inside the pragma comment
 - `@babel/standalone` in the CDN URL (script tag `src`)
 - `@7.29.7` (Babel version pin)
 - Any hit inside HTML comments `<!-- ... -->`
+- Any hit inside JS comments (single-line `//` or multi-line `/* ... */`)
```

Committed as `e4f8db4` — *"Exclude JS comments from predeliver check 2's raw @ scan."* This was done as its own isolated commit, separate from the later content fixes, since it's a tooling change rather than an Event Tools app change.

---

### 5. Fixing the 3 real `@` hits and 4 `&&` hits in `event-tools.html`

All four fixes followed **Eric's stated preference: nested `if` statements or intermediate variables, not `&&` chains** — including inside JSX, where a raw ternary condition needed to be replaced instead of just reformatted.

**a) My Activity item labels** (`group.items.map((item, i) => (...))`)
This was an implicit-return arrow function (parens, not braces), so there was nowhere to place a nested `if` ahead of the JSX. Converted it to a block-bodied arrow function (`=> { ... return (...); }`) specifically so two intermediate booleans could be computed up front:
```js
let isClaimedGiveaway = false;
if (item.type === "giveaway") {
  if (item.status === "claimed") isClaimedGiveaway = true;
}
let isPickedNotClaimed = false;
if (item.type === "giveaway") {
  if (item.status === "picked_not_claimed") isPickedNotClaimed = true;
}
```
The JSX ternary then reads `{isClaimedGiveaway ? (...) : isPickedNotClaimed ? (...) : null}` — same rendered output, zero raw `&&`.

**b) `DrawingInfoAlert`'s separator** — already had a block body (`function DrawingInfoAlert({ c, session, authUser }) { ... return (...); }`), so this was a straight insertion of one intermediate variable ahead of the existing `return`:
```js
let hasTimeAndLocation = false;
if (hasTime) {
  if (hasLocation) hasTimeAndLocation = true;
}
```

**c) `reroll()`'s outgoing-entrant guard** — converted the triple-`&&` `if` into three nested `if`s wrapping the same body, closing with two additional `}`.

**d) The two raw `@` in JSX text** ("Claimed [prize] `@` [time]", "Picked as winner `@` [time]") — raw `@` inside JSX children can't take a `\uXXXX` escape directly (JSX text isn't a JS string; backslash sequences render literally rather than being interpreted), so each was wrapped as its own JS string expression: `{"\u0040"}` in place of the bare `@` character, dropped in as its own interpolated JSX child between the surrounding text nodes.

**e) The raw `@` in `buildAnnouncement`'s template literal** — this one *is* a JS string context (a template literal), so the fix was a direct in-place substitution: `` `@${winner.name}...` `` → `` `\u0040${winner.name}...` ``.

---

### 6. A tooling gotcha worth recording: double-escaping `@` via the Edit tool

Getting `@` to land correctly in the file took several attempts and is worth documenting so it doesn't cost time again.

- The Edit tool's parameters pass through **no additional escaping layer** on this end — whatever backslash sequence appears in the `old_string`/`new_string` text is written to the file **verbatim**, character for character.
- First attempt: wrote `\\u0040` intending "one literal backslash" (reflexively over-escaping, as if targeting a JSON string). Result: the file ended up with **two literal backslashes** (`\\u0040`), which as JS source is a string containing an escaped backslash followed by the literal characters `u0040` — not the unicode escape at all.
- Correcting *that* required directly reasoning about what a **single, literal backslash character** in the file requires as tool input: type `\u0040` with exactly one backslash, no extra escaping — the level of escaping that looks "safe" by habit is actually one too many here.
- The Edit tool itself became unreliable for this specific single-character-different change (a same-old-string/new-string false match kept firing, apparently from copy-paste habit defaulting back to the wrong escaping), so the actual fix for the template literal and the wording in the changelog comment were both applied via a **PowerShell `[System.IO.File]` read/replace/write**, constructing the backslash explicitly via `[char]92` to remove any ambiguity about what was actually being written.
- **Lesson for next time:** when a fix requires literally writing a backslash-escape sequence into a file (`@`, `\n` inside a string meant to stay as source text, etc.), verify the actual bytes with `Read` (not `grep`, which can visually normalize backslashes in terminal output) immediately after the edit, before assuming it's correct.

---

### 7. New convention established: in-file changelog header

`CLAUDE.md`'s delivery-format section calls for an "in-file changelog header" showing only the latest version's changes. No such header existed anywhere in the live `event-tools.html` prior to this session — the file has only ever carried the version-number footer (`APP_VERSION`) plus scattered inline `//` comments tagged with version numbers at the specific lines they touched.

Rather than assume where a pre-existing header lived (there wasn't one) or silently invent a permanent new structural pattern without flagging it, this session added a single **HTML comment block at the very top of the file** (before `<div id="ggpogo-event-tools-root">`) summarizing only the v2.14.1 changes, and called this out explicitly in the handoff so Eric can confirm whether that's the right home for it going forward, or whether it should be dropped/moved.

```html
<!--
  v2.14.1 — pre-delivery sanitizer fixes
  Rewrote 4 raw double-ampersand occurrences (My Activity item labels, DrawingInfoAlert,
  reroll's outgoing-entrant patch) as nested `if`/intermediate variables, and
  encoded 3 raw `@` occurrences (My Activity item labels, buildAnnouncement)
  as the "\u0040" escape. No functional changes. Full history: ggpogo-event-tools-CHANGELOG.md
-->
```

Note the comment itself had to avoid the literal token `&&` in its own prose (written as "double-ampersand occurrences" instead) — otherwise `/predeliver`'s check 1, which greps the whole file rather than scoping strictly to the executed `<script>` block, would flag its own documentation as a hard failure. Worth keeping in mind for future in-file notes: don't describe the `&&`/`@` bugs using the literal characters that trigger the checks about them.

---

### 8. Version bump and changelog

- `APP_VERSION` bumped `"v2.14.0"` → `"v2.14.1"` (`event-tools.html`)
- Appended a `### v2.14.1` entry to `ggpogo-event-tools-CHANGELOG.md` describing the fix set as "no functional changes" — this release is a pure sanitizer-safety pass, no user-visible behavior changed.

---

### 9. Final verification

Re-ran all 9 checks after the fixes (plus one follow-up fix — see below):

| # | Check | Result |
|---|---|---|
| 1 | No raw `&&` | ✓ 0 hits |
| 2 | No raw `@` in JS strings | ✓ 0 hits (remaining `@` all legitimate: CDN pins, CSS, pragma, HTML/JS comments) |
| 3 | No `confirm()` | ✓ |
| 4 | `APP_VERSION` | ✓ `v2.14.1` |
| 5 | Babel `@7.29.7` pin | ✓ |
| 6 | `data-presets="react"` | ✓ |
| 7 | JSX classic pragma | ✓ first line |
| 8 | URL construction (advisory) | ⚠ one flag at the `"?" + params.toString()` line — reviewed, uses `URLSearchParams`, looks fine |
| 9 | No `signInWithRedirect` | ✓ |

**One follow-up catch:** the first "clean" re-run still showed one `&&` hit — inside the new changelog HTML comment itself (section 7's comment, in its first draft, described "4 raw `&&` occurrences" using the literal characters). Reworded to "double-ampersand" to get a genuinely zero-hit result. This is the failure mode called out at the end of section 7 above.

Status at end of session: **READY FOR DELIVERY**, file uncommitted at repo root pending Eric's decision on whether/when to commit and deploy.

---

### 10. File manifest (this session)

- `.claude/skills/predeliver/SKILL.md` — new skill; later refined (JS-comment exclusion on check 2)
- `event-tools.html` — `APP_VERSION` v2.14.0 → v2.14.1; 4 `&&` + 3 `@` fixes; new in-file changelog header
- `ggpogo-event-tools-CHANGELOG.md` — v2.14.1 entry appended
- `ggpogo-event-tools-engineering-breakdown.md` — this file (new)

**Commits made this session:**
- `e4f8db4` — Exclude JS comments from predeliver check 2's raw @ scan

**Not yet committed:** the v2.14.1 `event-tools.html` fixes, the CHANGELOG entry, and this breakdown doc — pending Eric's go-ahead.

*(Everything above was in fact committed and pushed shortly after this was written, across three commits: `fd41b14` CLAUDE.md conventions, `90d79e9` the v2.14.1 release, `b4bc927` the site-styles v1.5.1 release, followed by `0edb5cd` backfilling the v1.5.0 changelog entry. See the next session below for what happened when v2.14.1 actually went live.)*

---

## Session: 2026-07-19 (same day) — v2.14.2 hotfix: v2.14.1 broke the live page

**Scope:** Eric deployed v2.14.1 to WordPress; the live page went blank. Root-caused, fixed, verified with an actual Babel parse (not just grep), and shipped v2.14.2.

**Companion docs:** `ggpogo-event-tools-CHANGELOG.md` (v2.14.2 entry), this file's own v2.14.1 section above (section 5a describes the change that introduced the bug).

---

### 1. What happened

v2.14.1 (committed `90d79e9`, described above) passed all 9 `/predeliver` checks and was reported "READY FOR DELIVERY." Eric pasted it into the WordPress Custom HTML block. The live page rendered completely blank — no error, no partial UI, nothing.

### 2. Root cause

Section 5a of the v2.14.1 write-up above describes converting the My Activity list's `group.items.map((item, i) => (...))` callback from an **implicit-return** arrow function (parens, no braces) to a **block-bodied** one, so that two intermediate variables (`isClaimedGiveaway`, `isPickedNotClaimed`) could be computed ahead of the JSX:

```js
// before (v2.14.0, implicit return):
{group.items.map((item, i) => (
  <div key={item.id} ...>
    ...
  </div>
))}

// after (v2.14.1, intended):
{group.items.map((item, i) => {
  let isClaimedGiveaway = false;
  ...
  return (
    <div key={item.id} ...>
      ...
    </div>
  );
})}
```

The **opening** of the callback was correctly changed (`=> (` → `=> {`, plus the added `return (`). The **closing** was not — it was left as the original `))}` (one `)` to close the JSX parens, one `)` to close `.map(`, one `}` to close the outer JSX expression container). That closing shape is only valid for the old implicit-return version. The new block-bodied version needed `);` (close the `return (...)`) then `}` (close the arrow function's block body) then `)` then `}` — one more closing brace than before.

The result was a genuine JS syntax error sitting inside the `<script type="text/babel">` block. Babel Standalone failed to parse the entire script — not just that one component — so **nothing in the app rendered**, matching the blank-page failure signature already documented for the v2.10.0 incident (unpinned Babel CDN) in `ggpogo-event-tools-CHANGELOG.md`. No console-visible React error, no partial UI: a parse failure at the top level takes the whole IIFE down before any component ever mounts.

### 3. Why `/predeliver` didn't catch it

All 9 of `/predeliver`'s checks (`.claude/skills/predeliver/SKILL.md`) are **regex/grep-based pattern matches against known failure modes** — raw `&&`, raw `@`, `confirm()`, `APP_VERSION` presence, the Babel pin, `data-presets`, the pragma, a URL-construction heuristic, and `signInWithRedirect`. **None of them parse the file as JavaScript.** A structural mistake like a mismatched brace is invisible to every one of those checks — the skill reported a clean bill of health while shipping a file that couldn't execute at all. This is a real gap distinct from the sanitizer-specific traps the skill was built to catch.

### 4. The fix, and how it was verified this time

Fixed by closing the callback correctly:
```js
    </div>
    );
  })}
```
(one `);` to close the `return`, one `}` to close the arrow function body, matching the existing `)}` that closes `.map(` and the outer JSX container.)

**Verification approach — actually run it through Babel, not just eyeball it:**
```bash
node -e "
  const fs = require('fs');
  const content = fs.readFileSync('event-tools.html', 'utf8');
  const match = content.match(/<script type=\"text\/babel\"[^>]*>([\s\S]*?)<\/script>/);
  fs.writeFileSync('scratch_script.js', match[1]);
"
# then, in a scratch dir with @babel/core + @babel/preset-react installed:
node -e "
  const babel = require('@babel/core');
  const code = require('fs').readFileSync('scratch_script.js', 'utf8');
  const result = babel.transformSync(code, {
    presets: [['@babel/preset-react', { runtime: 'classic' }]],
    filename: 'script.jsx',
  });
  console.log('OK', result.code.length);
"
```
This caught the exact `Missing semicolon` error at the broken `))}` before the fix, and confirmed a clean transform after. `CLAUDE.md` already carries a caveat that local `@babel/core` can't catch **CDN version drift** — but that caveat is about a different failure mode (an unpinned/different Babel version silently changing behavior). It says nothing about catching plain syntax errors, which local Babel is perfectly capable of doing and which `/predeliver` currently never attempts.

### 5. Version and changelog

- `APP_VERSION` bumped `v2.14.1` → `v2.14.2`
- In-file changelog header rewritten (not "additive" — per convention it always shows only the current version) to describe the blank-page bug and its fix
- `ggpogo-event-tools-CHANGELOG.md` v2.14.2 entry added, including the same process-gap note as here

### 6. Recommendation (not yet actioned — flagged for Eric)

Add a **10th check to `/predeliver`**, or a mandatory manual step called out in its instructions: actually attempt a local Babel transform of the extracted `<script type="text/babel">` contents (React preset, classic runtime) and hard-fail if it throws. This wouldn't replace the existing 9 checks (which catch WordPress-sanitizer-specific corruption that only manifests in the *live, pasted* HTML — a local parse can't detect that) — it would catch the *other* class of failure: a plain structural JS/JSX mistake that breaks parsing regardless of where the file is pasted. Recommend requiring this specifically whenever a delivery touches control flow, function signatures, or JSX structure (not needed for pure string/text-only edits). Not implemented yet this session — needs Eric's go-ahead since it changes the skill again and adds a Node/Babel dependency to the delivery process.

### 7. File manifest (this session)

- `event-tools.html` — `APP_VERSION` v2.14.1 → v2.14.2; fixed the My Activity map() closing-bracket mismatch; rewrote in-file changelog header
- `ggpogo-event-tools-CHANGELOG.md` — v2.14.2 entry appended
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new)

**Status at end of session:** fix verified via Babel transform, ready to re-deliver. Eric needs to re-paste the corrected `event-tools.html` into the WordPress Custom HTML block (page ID 149) and confirm `APP_VERSION` shows `v2.14.2` on the live page after cache purge.

---

## Session: 2026-07-19 (same day) — performance investigation, prompted by a suspected slow-loading background image

**Scope:** Eric suspected the Event Tools page's background image was slowing load times on lower-spec devices/connections and asked what else could be done. Investigated with real measurements rather than assumptions, found the actual biggest offender was something else entirely, and shipped v2.14.3 (Event Tools) + v1.5.2 (site-styles).

---

### 1. Measuring instead of guessing

Rather than accept "the background image" as the only culprit, every asset the page actually loads was measured directly (`curl -s -o /dev/null -w "%{size_download}"` against each real URL):

| Asset | Size |
|---|---|
| `@babel/standalone@7.29.7` (babel.min.js) | **3.07 MB** |
| `bg-wave.png` (site-wide header texture) | 1.86 MB |
| `firebase-database-compat.js` | 162 KB |
| `firebase-auth-compat.js` | 136 KB |
| `react-dom@18` production.min.js | 129 KB |
| `firebase-app-compat.js` | 31 KB |
| `react@18` production.min.js | 10.5 KB |

**Babel Standalone, not the background image, is the single heaviest thing on the page** — 60% larger than `bg-wave.png`, and unlike a static image it also costs real CPU time: the browser has to parse and transpile the app's ~420KB of JSX in-thread before anything can render, which lands hardest on exactly the lower-spec devices Eric was worried about.

Also tested (and rejected) migrating Firebase to its modular SDK as a possible quick win: fetched the modular build URLs directly (`firebase-app.js`, `firebase-database.js`, `firebase-auth.js` at the same CDN path) and found them **the same size or larger** than the compat builds already in use (e.g. modular `firebase-app.js` is 102KB vs. compat's 31KB) — tree-shaking only happens with an actual bundler, and loading modular builds via plain `<script>` tags gets none of that benefit. Not worth the migration churn.

### 2. Decisions, via `AskUserQuestion`

Presented three decisions rather than picking for Eric:
1. **bg-wave scope:** recompress site-wide vs. remove only from Event Tools vs. both → **chose both**.
2. **Low-risk quick wins** (defer + preconnect) → **yes, do now**.
3. **Pre-compile JSX to drop Babel Standalone entirely** (the biggest lever, but a real architecture change — conflicts with `CLAUDE.md`'s deliberate "no build pipeline" stance) → **not now**, flagged for a future session.

### 3. bg-wave.png recompression

Downloaded the live image directly, inspected it with `sharp` (Node): 1024×1536 PNG, no alpha, and — critically — a flat-color wavy-gradient graphic, not a photo. That's exactly the kind of image lossy WebP compresses extremely well. Generated several quality levels:

| Format | Size | Reduction |
|---|---|---|
| Original PNG | 1.86 MB | — |
| Optimized PNG (palette, sharp) | 199 KB | 89.5% |
| WebP q50 | 7.2 KB | 99.6% |
| WebP q65 | 8.3 KB | 99.6% |
| **WebP q75 (chosen)** | **9.3 KB** | **99.5%** |
| WebP q80 | 11.4 KB | 99.4% |

Rendered downscaled previews of the original vs. the q75 WebP side by side and visually confirmed no perceptible difference — expected, since the image is only ever shown at 14% opacity with `mix-blend-mode: overlay`.

**Delivered, not yet live:** I can't upload to the WordPress Media Library directly, so both the WebP (`delivery-assets/bg-wave.webp`, recommended) and the palette PNG (`delivery-assets/bg-wave-optimized.png`, alternative if Eric prefers to keep the exact same file path/URL by overwriting the file in place rather than uploading a new one) were placed in the project working directory (untracked — these are one-off delivery assets for a different system, not repo source of truth, so not committed to git). Eric needs to upload one and either update the CSS `url()` (if the path changes) or simply overwrite the existing file at the same path (if keeping `bg-wave.png`/same URL — no CSS change needed in that case).

**Separately, CSS change (shipped this session):** added `.page-id-149 .gg-page-header::before { background-image: none !important; }` to `ggpogo-site-styles.css` so Event Tools drops the texture layer entirely, independent of whatever happens with the site-wide image swap. Bumped to v1.5.2, in-file header + companion CHANGELOG updated.

### 4. `defer` + preconnect — tested before shipping, not assumed

Given this session already had one blank-page incident from an unverified assumption (the v2.14.1→v2.14.2 bracket-matching bug), `defer` wasn't just added and hoped for the best. The app's whole architecture depends on script execution order: React, ReactDOM, and all three Firebase globals must exist before the `<script type="text/babel">` app code runs.

Built a minimal reproduction of the real script tag order (all 6 CDN scripts with `defer` added) plus a stub `text/babel` block that checks `typeof React/ReactDOM/firebase` and renders the result, then ran it in a real headless Chromium via Puppeteer (installed fresh into the scratchpad directory, not the project). Result: `ALL-GLOBALS-OK` — confirmed `defer` preserves the needed execution order (deferred scripts execute in document order, after parsing, before `DOMContentLoaded`; Babel Standalone's own DOM scan for `text/babel` tags happens on/after that same point).

Shipped: `defer` on all 6 CDN `<script>` tags, plus `<link rel="preconnect">` for `fonts.googleapis.com`/`fonts.gstatic.com`. Bumped Event Tools to v2.14.3. Re-ran the full `/predeliver` checklist (all 9 checks clean) and, per the lesson from the v2.14.2 incident, re-verified the script block still parses cleanly via a local Babel transform even though this change didn't touch JSX/control flow directly.

### 5. What's still open

- **Eric needs to upload the compressed bg-wave asset** and either repoint the CSS `url()` or overwrite the file in place — the biggest remaining win (1.86MB → ~9KB, site-wide) isn't live until that manual step happens.
- **Babel Standalone pre-compilation** (the single largest lever, ~3MB + transpile CPU cost) was explicitly deferred, not rejected — worth a dedicated session if Eric wants to pursue it, since it changes the delivery workflow (I'd compile JSX to plain JS before every future handoff) and needs a scoped proposal first per `CLAUDE.md`'s "scope before code" convention.

### 6. File manifest (this session)

- `event-tools.html` — `APP_VERSION` v2.14.2 → v2.14.3; `defer` on 6 CDN scripts; font preconnect hints; in-file changelog header rewritten
- `ggpogo-event-tools-CHANGELOG.md` — v2.14.3 entry appended
- `ggpogo-site-styles.css` — `Version: 1.5.1` → `1.5.2`; `.page-id-149` bg-wave override added; in-file header rewritten
- `ggpogo-site-styles-CHANGELOG.md` — 1.5.2 entry appended
- `delivery-assets/bg-wave.webp`, `delivery-assets/bg-wave-optimized.png` — untracked, for Eric to upload
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new)

---

## Session: 2026-07-19 (same day) — clearing up confusion between three separate "background" things, and finding a second image

**Scope:** Eric deployed v2.14.3 (`event-tools.html`) but not v1.5.2 (`ggpogo-site-styles.css`), saw no visible change, and — separately — noticed the app itself has a different, much more visible background image than `bg-wave.png`. This session tracked down that second image, then investigated Eric's report that he'd "never seen bg-wave anywhere" to confirm whether anything was actually broken. No code shipped this session; investigation only.

---

### 1. A second background image: `settings:branding.bgImage`

Eric inspected the live app in DevTools and found:
```css
background: url(http://ggpogo.com/wp-content/uploads/2026/05/superRes-scaled.png) center center / cover no-repeat;
```
This is a completely different mechanism from `bg-wave.png` — not a static CSS asset at all. `event-tools.html` has a host-only "Branding" settings screen (`BrandingSettings`, ~line 4066) where a host can paste a custom background-image URL, saved to Firebase RTDB at `settings:branding.bgImage`. `useBrand()` (~line 922) watches that path and merges it over `DEFAULT_BRAND` (where `bgImage` defaults to `""`, ~line 915). The `App()` root component (~line 7466) then applies it as the page background across **every screen of the app**:
```js
background: c.bgImage ? (!bgFailed ? `url(${c.bgImage}) center/cover no-repeat` : c.grassMid) : c.grassMid,
```
Fetched the URL directly to confirm it's real and to quantify it: **1.07MB PNG**, loaded on every screen. Since this value lives in the database, not in any file in this repo, there was no way to have found it by reading the codebase alone — it had to be reported from the live DOM first, then matched back to the code path that produces it. Confirmed for Eric that the DevTools-reported `center center / cover no-repeat` and the code's `center/cover no-repeat` are the same rule (browsers expand shorthand to longhand in the inspector).

**Not yet resolved** — two options on the table, Eric hasn't chosen yet:
1. Clear the live value via the app's own Branding screen (instant, no deployment, fully reversible) — the only option I can't do myself, since it requires being signed in as a host in the live app.
2. Additionally strip the `bgImage`/`logoImage` customization capability out of the code entirely, so it can't be set again — a real product decision, not just a performance fix.

### 2. "I never saw bg-wave anywhere" — checked live, nothing is actually broken

Rather than take "no visible difference" as ambiguous, pulled the actual live page and CSS to check three possibilities: (a) the v1.5.2 fix wasn't deployed, (b) the original effect was always imperceptible, or (c) something is genuinely broken.

**Fetched the live `/event-tools/` page HTML and extracted the actual deployed `<style id="wp-custom-css">` block** (WordPress inlines Customizer "Additional CSS" into the page under that id — found by listing all inline `<style>` ids on the page, not guessed): it still carries `Version: 1.5.1` in its header comment, and its `.gg-page-header::before` rule still points at `bg-wave.png` with no `.page-id-149` override present anywhere in it. **Confirmed: only `event-tools.html` was redeployed; `ggpogo-site-styles.css` v1.5.2 was never pasted into WordPress.** That fully explains "no visible difference" for the CSS side on its own.

**But also checked whether the original effect was ever visible in the first place**, independent of the above, using a headless-browser inspection (Puppeteer) of the actual live page:
- `bg-wave.png` request returns **200**, no failed requests, no CORS/load errors.
- The `::before` pseudo-element's computed styles are exactly as coded: correct box (1160×200px, matching the header), `position: absolute`, `background-image` correctly resolved to the real URL, `opacity: 0.14`, `mix-blend-mode: overlay`, `z-index: 0`.
- Screenshotted the live header element directly: a **completely smooth, flat gradient — no visible wave texture at all.**

**Conclusion given to Eric:** nothing is broken. The rule renders exactly as written; it's just that 14% opacity blended with `overlay` mode, on an image whose colors are close in hue to the gradient it's laid over, produces an effect that's mathematically almost zero at typical viewing conditions — not a bug, just a design that landed at "invisible" rather than "subtle." This also means removing it (once actually deployed) will show **zero visual difference**, which is the *expected*, correct outcome — the win was always going to be network-only (1.86MB off every page load), never visual.

### 3. Where things stand

- **`bg-wave.png` (WordPress site-wide texture):** code fix committed (`624670c`, v1.5.2) but **not deployed** — Eric still needs to paste the updated `ggpogo-site-styles.css` into Additional CSS. The compressed replacement image (`delivery-assets/bg-wave.webp`) is also still pending upload/URL swap.
- **`settings:branding.bgImage` (in-app custom background, `superRes-scaled.png`):** identified and quantified (1.07MB), **not yet touched** — awaiting Eric's choice between clearing the live value vs. also removing the code capability.
- **`event-tools.html` v2.14.3 (defer/preconnect):** deployed successfully; the lack of visible change here was expected and correct (performance-only change, no rendering difference by design).

### 4. File manifest (this session)

- No files changed — investigation and clarification only.
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new)

---

## Session: 2026-07-19 (same day) — closing out both open items from the last two sessions

**Scope:** Eric resolved both outstanding items from the background-image investigation above: cleared the live `settings:branding.bgImage` value via the app's own Branding screen, and uploaded the recompressed `bg-wave.png`. This session located the Branding screen for him and repointed the CSS at the new upload.

---

### 1. Finding the Branding screen

Eric couldn't find the host-only Branding screen. Traced the actual navigation path through the code rather than guessing: `Home` (~line 1079) renders `EventDayDashboard` when `isHost` is true; that dashboard has a "Quick links" grid (~line 1320) with a 🎨-icon tile whose `onClick` calls `setView("branding")` (~line 1321), which `App()` gates behind `isHost` (~line 7538) before rendering `BrandingSettings`. So: sign in as a recognized host → Home dashboard → "Quick links" row → 🎨 Branding tile → "Background image URL (optional)" field → clear → Save. Eric found it and cleared the field — `settings:branding.bgImage` should now be back to the `""` default, so the app falls back to the solid `grassMid` background on every screen.

### 2. bg-wave.png: uploaded, new URL, CSS repointed

Eric uploaded `bg-wave-optimized.png` through the normal Media Library flow, which — as expected, since WordPress doesn't overwrite same-named files that way — gave it a new URL: `/wp-content/uploads/2026/07/bg-wave.png`, rather than replacing the original `/uploads/2026/04/bg-wave.png` in place. Fetched the new URL directly before touching any code: **200, 199,178 bytes**, exactly matching the optimized PNG generated in the earlier session — confirmed it's the right file before repointing anything.

Updated `ggpogo-site-styles.css`'s `.gg-page-header::before` rule to the new URL, bumped to **v1.5.3**, rewrote the in-file header, and appended the v1.5.3 entry to `ggpogo-site-styles-CHANGELOG.md`. Noted there (not actioned): the original 1.86MB file at the `/2026/04/` path is now orphaned — nothing in the codebase references it anymore, but deleting Media Library files is Eric's call.

**Expected result once deployed:** no visible change on any page (same image content, smaller file; the effect was already imperceptible at 14% opacity per the prior session's live screenshot test) — the win is purely the ~1.66MB removed from every `gg-page-header` page load except Event Tools (which already dropped this layer entirely in v1.5.2).

### 3. Where things stand now

- **`settings:branding.bgImage`:** cleared. The code-removal option (stripping the capability entirely so it can't be set again) was raised earlier but not decided — still open if Eric wants to revisit it.
- **`bg-wave.png`:** recompressed version is live at a new URL, CSS repointed, v1.5.3 committed — **needs Eric to paste the updated `ggpogo-site-styles.css` into Additional CSS** to actually take effect (same deploy-gap pattern as v1.5.2 initially).
- **Babel Standalone pre-compilation:** still the largest remaining lever (~3MB + transpile cost), still explicitly deferred from the original performance session — not raised again this session.

### 4. File manifest (this session)

- `ggpogo-site-styles.css` — `Version: 1.5.2` → `1.5.3`; `bg-wave.png` URL repointed to the `/2026/07/` upload; in-file header rewritten
- `ggpogo-site-styles-CHANGELOG.md` — 1.5.3 entry appended
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new)

## Session: 2026-09-05 — Giveaway No-Show marking (v2.16.0)

**Scope:** Eric wanted a way to mark a pulled giveaway winner as a no-show so they get removed and can't be pulled again, "for the same prize and/or session" — his own phrasing signaled the scope was genuinely open, not a settled requirement. Clarified via `AskUserQuestion` before writing any code (this project's "scope before code" convention), then implemented, verified, and delivered v2.16.0.

**Companion docs:** `ggpogo-event-tools-CHANGELOG.md` (v2.16.0 entry, also backfills the missing v2.15.0 Calendar Sync entry — see the version-numbering note in both), `event-tools.html` v2.16.0 in-file header.

---

### 1. Version-numbering collision, discovered and corrected mid-session

This feature was first built and delivered against the `event-tools.html` project doc in Claude's Project, which was a stale snapshot dated 2026-07-23 at `APP_VERSION v2.14.3`. That build was versioned "v2.15.0" and delivered — but that number was already taken. Two real deliveries had shipped directly to this repo/device since the project doc was last synced, bypassing project docs entirely: v2.14.4 (sign-in button copy fix) and the real v2.15.0 (Calendar Sync panel, a substantial host-only feature with its own Firebase paths and Cloudflare Worker integration).

The collision surfaced only after Eric connected this folder mid-session and the real file's `APP_VERSION` was read directly — until then, nothing in the project doc's own history indicated it had fallen behind. Before assuming it was safe to just rebase and reversion, the giveaway-related code regions in the stale base were diffed against the real file to confirm they were unchanged (just line-shifted) between the two — they were, so the No-Show edits replayed cleanly onto the real file with no logic conflicts.

**Corrective action taken:** rebuilt the same feature against the real current file, re-versioned as v2.16.0 (a new MINOR bump, since v2.15.0 was already claimed by Calendar Sync), and backfilled a v2.15.0 CHANGELOG entry that had never been written down anywhere the project doc could see. The now-superseded "v2.15.0" No-Show delivery from earlier in this session should be treated as void — it was never pasted into WordPress and should not be used.

**Process gap identified:** this project's source of truth can drift silently between the live repo/device and the Claude Project doc snapshot whenever a delivery happens in a session without a connected folder. Worth checking the real file's `APP_VERSION` (or `git log`) against the project doc's assumed version at the start of any session that's about to bump the version, not just trusting the project doc is current.

### 2. Clarifying the scope before touching code

Two genuinely open design questions, both put to Eric via `AskUserQuestion` rather than assumed:

1. **Exclusion scope** — just the prize the winner was pulled for, or the whole rest of the session? Eric picked **"host picks each time"** — a per-incident choice, not a fixed setting.
2. **List visibility** — does a no-show disappear from the Entrants list (like the existing × remove-entrant button), or stay visible tagged, so a mis-tap can be undone? Eric picked **stay visible, tagged "NO SHOW", undoable**.

Both answers meaningfully changed the data model and UI (a fixed-scope answer would have needed only a boolean; "host picks each time" needed a two-step prompt UI and a prize-keyed exclusion map alongside the session-wide flag), which is exactly the kind of decision this project's convention says to settle before writing code, not bake in from a guess.

### 3. Data model

Three new fields on `gw:entrants/{id}`, following the existing object-map convention (`cd:codes`, `gw:prizes`):
- `noShow` (bool) — excluded from every remaining draw in the session, same weight as `won` for pool-eligibility purposes.
- `noShowAt` (timestamp) — when the most recent no-show mark was set.
- `noShowPrizeIds` (object map keyed by prize id) — excluded from being redrawn for specific prizes only, while staying eligible for everything else.

**`entrantsObjToArray` had to be updated to whitelist the three new fields through.** This function constructs the host's local `entrants` array field-by-field rather than spreading the raw Firebase object, so any field not explicitly listed there is silently dropped from every downstream computation (`eligible`, the Entrants list, etc.) even though it's written and persisted correctly in the database. This is the same gotcha that would have hit `onMyWay` in v2.13.8 had it been missed there — worth checking this function first, before assuming a new entrant field "isn't working," the next time one is added.

**Firebase rules:** no change made, and this time confirmed directly against the real `firebase-database-rules.json` (not just the documented precedent) — the `gw:entrants/{entrantId}` shape-validation rule only fires on `!data.exists()`, i.e. the attendee's own self-entry write at creation, not on subsequent host-driven `FB.update` calls on existing paths. `wonPrize`, `onMyWay`/`onMyWayAt`, and `extraEntries` were all added the same way in earlier versions without a rules migration, so the three no-show fields follow that same precedent — and this session verified it against the live rules file rather than leaving it as an open item for Eric to check later.

### 4. Eligibility logic

- `eligible` (base pool): unchanged shape, now also excludes `e.noShow` (previously only excluded `e.won`).
- `isNoShowForPrize(e, prizeId)`: true if `e.noShow`, or if `e.noShowPrizeIds[prizeId]` is set.
- `eligibleForSelectedPrize`: `eligible` further filtered by `isNoShowForPrize` against the currently-selected prize — used by `draw()`'s pool, the Draw button's disabled state, and the "No eligible entrants left" message (previously all three used the un-scoped `eligible`, which didn't yet need to account for per-prize exclusion since no such field existed).
- `reroll()`'s `eligibleForReroll` and the new `markNoShow()`'s `eligibleForRedraw` both filter on the specific prize being drawn for (`winner.prizeId`), not just the outgoing entrant's id, so a no-show from an earlier draw of the same prize can't come back around in the current redraw.

Sanity-checked this logic in isolation both before wiring it into the component and again after rebasing onto the real file: a small Node script built a 4-entrant fixture (plain, whole-session no-show, prize-only no-show, already-won) and asserted the base pool and both prize-scoped pools matched expectations. Cheap to do, catches an inverted condition or a missed exclusion before it's buried in JSX.

### 5. UI

Added a **No-Show** button next to Re-roll in both places a live winner is shown pre-confirmation (the plain winner screen, and the Special-prize delivery-confirmation screen). Tapping it doesn't act immediately — it swaps the button row for a `noShowPrompt` state showing **"Just this prize"** / **"Whole session"** / Cancel, per the scope decision above. Either choice calls the new `markNoShow(scope)`, which persists the mark (awaited, wrapped in the existing `confirming` busy-guard so a double-tap can't race it), patches the outgoing entrant's My Activity record the same way `reroll()` already does (`status: "picked_not_claimed"`), then re-draws for the same prize using the same slot-machine animation code as `reroll()`.

Entrants list changes, per the visibility decision:
- Sort comparator extended so a whole-session no-show joins winners at the bottom (previously only `won` did).
- A whole-session no-show gets its own row state: greyed differently from a winner (light strawberry tint vs. grass tint), tagged **NO SHOW**, with an undo button (`undoNoShow`) that clears all three fields at once.
- A prize-only no-show stays in the normal top group — all the usual bonus/remove controls still work — but picks up a small **OUT ×N** badge (N = `noShowPrizeIds` key count) and its own inline undo button, so it's visible without disrupting the entrant's active status.

### 6. Verification

Followed the process this project has learned the hard way to require for any structural JS/JSX change, run twice — once against the stale-base build, again in full after the rebase onto the real file:
- Zero raw `&&` — the first draft introduced 3 (the eligibility filters used `a && b` conditions in `.filter()` callbacks); rewritten as nested `if`/early-return before delivery, matching the CLAUDE.md convention and the exact class of bug that shipped as v2.14.1. Re-grepped after the fix and again post-rebase: zero both times.
- Zero raw `@` beyond the pre-existing, already-excluded ones (CSS `@media`, the Babel CDN pin, the pragma, and the two JS comments from v2.14.0/v2.14.1 that already discuss `@` in prose).
- No `confirm()` introduced.
- Babel pin, `data-presets`, and the classic-runtime pragma all left untouched and re-confirmed present.
- Full script block extracted from the rebased file and run through an actual `@babel/preset-react` transform — parses clean. This is the check that would have caught the v2.14.2 bracket-mismatch incident, and it's cheap enough to run on every structural delivery going forward.
- The isolated Node eligibility simulation described in section 4, re-run against the rebased logic.
- The `/predeliver` skill itself was invoked this time (it wasn't available as a callable skill during the first, stale-base build) — all 9 checks passed; the one advisory (check 8, URL-construction heuristic) flagged a pre-existing, unrelated `URLSearchParams`-based redirect that isn't a bug.

### 7. Open items for Eric

- **Not yet tested against the live app in the browser** — the rebased file has been verified statically (grep checks, `/predeliver`, a real Babel transform, an isolated logic simulation) but not clicked through in WordPress. Worth a quick real-world runthrough (pull a winner, mark no-show both ways, confirm the undo button works and the Entrants list renders as expected) before relying on it at a live event.
- The v2.14.2-incident recommendation to add a mandatory local-Babel-transform step to `/predeliver` itself (rather than doing it ad hoc each session) is still just a recommendation, not implemented in the skill.

### 8. File manifest (this session)

- `event-tools.html` — `APP_VERSION` v2.15.0 (Calendar Sync) → v2.16.0; `entrantsObjToArray` extended; `eligible`/`isNoShowForPrize`/`eligibleForSelectedPrize` added; `draw()`/`reroll()` updated to respect per-prize exclusion; new `markNoShow()`/`undoNoShow()`/`noShowPrizeCount()`; No-Show button + scope-choice prompt added to the draw-area UI; Entrants list updated with NO SHOW / OUT ×N states and undo controls; in-file changelog header rewritten.
- `ggpogo-event-tools-CHANGELOG.md` — v2.15.0 entry backfilled (Calendar Sync, reconstructed from its in-file header), v2.16.0 entry appended.
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new), correcting the mis-versioned "v2.15.0" entry from earlier in this same session (see section 1 above).

## Session: 2026-09-06 — Gacha tool (v2.18.0)

**Scope:** Eric wanted a third event-day tool — attendees tap for a chance at a small prize (code, code card, pin, sticker) — to run *simultaneously* with Code Drop and Giveaway, plus a shared login/landing page so he isn't juggling a separate QR code per tool at a live meetup. Scoped with `AskUserQuestion` before any code, per this project's convention.

**Companion docs:** `ggpogo-event-tools-CHANGELOG.md` (v2.18.0 entry), `event-tools.html` v2.18.0 in-file header, `firebase-database-rules.json` (**must be published before this ships**).

---

### 1. What already existed (and why the "unified landing page" was mostly free)

Before scoping the build, the existing app was read carefully rather than assumed, and three things Eric was asking for turned out to already be there:

- **`AttendeeHome` is already a multi-tool landing page.** It watches `cd:session`, `gw:session` and `pp:session` and renders a tile for whichever are live, at the plain Event Tools URL with no query string. A single generic QR pointed at that URL already covered Code Drop + Giveaway running at once; the per-tool QR codes are a *shortcut*, not a requirement. Gacha only needed to add a fourth tile to that same list.
- **Login is already app-wide, not per-tool.** `App()` holds `authUser`/`communityMode` once and threads them into every screen, so someone who signs in during a Code Drop claim is still signed in for a Giveaway entry. `GachaSpin` inherited this for free by taking the same props as `CodeClaim`/`GiveawayClaim`.
- **Per-user history already had a home.** `users/{uid}/activity/*` plus `recordProfileActivity` is the established shape; gacha added a `gachaSpins` bucket and a branch in `ActivityHistory` rather than a new mechanism.

The practical consequence: the "unified" part of the request needed roughly 40 lines of wiring, and effectively all the real work was the Gacha tool itself. Worth re-reading the existing surface before scoping a feature that sounds architectural — this one mostly wasn't.

### 2. Design decisions (all Eric's, via AskUserQuestion)

1. **Spin limit** — once per session per person. Cheapest to enforce and hardest to game.
2. **Stock** — limited quantity per prize, depleting, dropping out of the pool at zero.
3. **Odds** — a relative weight per prize, with the setup screen showing the live percentage each weight works out to.
4. **Handoff** — by type: codes reveal on the winner's phone, physical prizes route to a host-confirmed handoff.

Answer 3 is the one that shaped the most code. "Every spin wins something" means there is no loss branch anywhere — no consolation state, no miss animation, no zero-prize copy — and odds are purely a share-of-pool calculation that re-normalises as stock depletes. That is a materially simpler machine than a conventional gacha, and the whole implementation leans on it.

### 3. Data model

```
gc:session       { id, startedAt, paused, spinCount, eventId, eventName }
gc:prizes/{id}   { name, type, weight, quantity, remaining, description, order }
gc:spins/{fp}    { prizeId, codeId, at }     write-once, one per device
gc:log/{pushKey} { name, prizeId, prizeName, prizeType, time, fp, uid,
                   entryMode, code, codePending, collected, collectedAt }
gc:history/{key} ended-session archive (host-only)
```

Deliberately a *smaller* shape than giveaway prizes. Giveaway has four prize types; gacha has two, because Code and Physical are the only two that behave differently at handoff time. `generic` and `special` would have been distinctions without a difference here.

`weight` is relative, not a percentage — percentages can't survive stock depletion without either re-editing every prize or silently not summing to 100. `gachaLiveOdds` derives the display percentage from weights across whatever is still drawable, so the numbers stay honest as the pool drains.

### 4. Firebase rules (the part that must not be skipped)

Two rules do real work; the rest are conventional.

- **`gc:prizes/$prizeId/remaining`** accepts an unauthenticated write *only* as an exact minus-one step down from a positive number, and only while a session exists and is not paused. This is the direct analogue of `cd:session/claimedCount`'s +1-only rule, and it's what makes client-side stock decrements safe: an attendee cannot set stock arbitrarily, cannot increment it, and cannot take a unit that isn't there.
- **`gc:spins/$fp`** is publicly readable *per child* and host-readable in aggregate, write-once, with the written `prizeId` validated against an existing prize. Same shape as `cd:claims/$fp`, and for the same reason — an attendee must be able to read their own record to be told "you already spun" without being able to enumerate everyone else's.

An important consequence of the decrement-only rule: **an attendee cannot roll back stock.** That ruled out the obvious "reserve stock, then try to claim a code, then refund on failure" ordering, since the refund would be a forbidden increment. See section 5.

### 5. The code-prize ordering problem

Code prizes pull from the shared `cd:codes` pool, so a spin can touch two scarce resources: a unit of prize stock and a code. Both orderings have a failure mode:

- Claim the code first, then take stock — if the stock take loses a race, the code is already marked claimed and (per the rules above) the attendee can't unclaim it. A code is silently burned.
- Take stock first, then claim the code — if the code claim fails, the attendee has consumed a stock unit and gets nothing, which breaks the one promise the whole tool makes.

The resolution is to take stock first and **never fail the spin**: if the code stash is dry, the win stands and degrades into a see-the-host handoff, flagged `codePending` so it shows on the host's queue as "needs a code from you." Nothing is lost, nothing is oversold, and the attendee's experience matches the promise. The host also gets an up-front warning on the setup screen when code-prize stock exceeds the number of unclaimed codes, so the degraded path stays rare.

### 6. Concurrency

`claimGachaStock` follows `claimCodeNode`'s contract exactly, **including its null-on-first-call caveat** — Firebase invokes the transaction update function with `current === null` before the client has a cached value, so it must return `null` (fetch and retry) rather than `undefined` (abort), or every spin from a fresh device would abort before the real stock number was ever read. That caveat is documented at length in `claimCodeNode` because it previously caused every claim to fail silently; it applies identically here.

Losing a stock race is not an error path. The spin loop re-picks from the remaining prizes (up to 12 attempts, tracking what it has already tried), so a collision surfaces to the attendee as "you got something else." `registerGachaSpin` is transaction-guarded write-once, and a device that loses to its own concurrent tap is shown whatever was recorded rather than a second prize.

### 7. Verification

- All 9 `/predeliver` checks pass: zero raw `&&` (the whole file, not just new code), no raw `@` in JS, no `confirm()`, Babel pin and `data-presets` and the classic pragma intact, no `signInWithRedirect`, `APP_VERSION` bumped.
- Full script block run through a real `@babel/preset-react` transform — parses clean. This is the check that catches the v2.14.2 class of bracket-mismatch bug that grep cannot see, and it matters more than usual here given the volume of new JSX.
- **22-assertion Node simulation of the draw logic**, run against the actual functions extracted from the delivered file rather than a retyped copy: shape mapping and ordering, odds summing to exactly 100, sold-out prizes dropping out and the remainder re-normalising, zero-weight prizes never drawable, empty-pool returning null (which drives the "All out!" screen), `excludeIds` narrowing correctly, an empirical 200,000-draw distribution matching the configured weights within 0.7 points, and — the core promise — draining a full pool one unit at a time with every single unit awarded, no early null, and per-prize totals exactly matching configured quantities.

### 8. Open items for Eric

- **Publish the Firebase rules before pasting this into WordPress.** Nothing else in this delivery matters until that's done; every spin fails with `PERMISSION_DENIED` without it. This is the first delivery since Calendar Sync to require a rules change.
- **Not yet clicked through live.** Verified statically and by simulation, not in a browser. Worth a dry run before an event: start a session, spin from a phone, refresh to confirm the same prize re-shows, confirm a physical handoff, and check a code prize actually pulls from the stash.
- A spin counts toward the shared Passport milestone counter, same as a Code Drop claim. That was a judgment call for consistency — easy to remove if it inflates badges faster than intended.
- Gacha deliberately has no rotating claim token (Code Drop's anti-screenshot measure). One-spin-per-device already bounds the exposure, and a static token-free URL is what lets one printed QR keep working across sessions. Revisit if screenshot-sharing turns out to matter.
- The host's own screen-time question ("running three things at once") is now: one QR for attendees, one dashboard showing all three tools' live status, and per-tool screens for actions that genuinely need them. If that still feels like too much tab-switching in the field, the next lever is a combined live control strip rather than more consolidation of the tools themselves.

### 9. File manifest (this session)

- `event-tools.html` — `APP_VERSION` v2.17.0 → v2.18.0; gacha transaction helpers (`claimGachaStock`, `registerGachaSpin`) and pure logic (`gachaPrizesObjToArray`, `gachaLiveOdds`, `pickGachaPrize`); `GachaApp`, `GachaSession`, `GachaHistory`, `GachaSpin`; Gacha tile in `AttendeeHome`; status card in `EventDayDashboard`; `gc_spin` route and `gacha` host view in `App`; `gachaSpins` branch in `ActivityHistory`; gacha history in "Export everything"; `OptionalProfileSignInCard` copy extended for the gacha flow.
- `firebase-database-rules.json` — new `gc:session`, `gc:prizes`, `gc:spins`, `gc:log`, `gc:history` rules.
- `ggpogo-event-tools-CHANGELOG.md` — v2.18.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section (new).

---

## Session: 2026-12-24 — Campfire API token, proxy hardening, and Announcements (v2.26.0)

Two pieces of work: closing out the Campfire Tools API token Topi issued, and shipping the first of the four features agreed after the December roadmap.

### Part 1 — the API token and what it forced

Topi introduced API tokens on `cmpf-tools.de` in December. They are not enforced yet, but his stated reason for adding them is privacy: the member lists the API returns carry Campfire usernames and display names, and he does not want those openly scrapeable. He issued one on request.

A token alone would have made that worse rather than better. `ggpogo-campfire-proxy` has its URL published in a public WordPress page, so attaching the token to it unchanged would have given anyone who viewed source an authenticated relay into any club's member list. Worker v1.1.0 therefore ships the token together with three limits:

- **Path allowlist.** Only `/events`, `/clubs/{CLUB_ID}/events` and `/clubs/{CLUB_ID}/stats` are forwarded. Everything else is 403.
- **Club lock.** Array responses are parsed and rejected unless every event belongs to our club, so `/events?events={someone-elses-event}` cannot read another community's members through us. Handles both the current nested `club` object and the older flat `club_id`.
- **Origin allowlist.** `Access-Control-Allow-Origin` is echoed only for `ggpogo.com` and `www.ggpogo.com` rather than being a wildcard, with an `OPTIONS` preflight handler added to match.

The origin check is defeatable by anything that is not a browser, so the first two are the real controls. What remains open is that an anonymous caller can still read *our own* club's member names through the proxy, and no amount of Worker logic fixes that, because a public page cannot hold a secret. The fix is to keep name-bearing calls out of the browser: the nightly cron already pulls the full member list server-side, so the planned regulars panel and member search should read a host-only Firebase node rather than the proxy, and the live check-in raffle should go through a route that verifies a Firebase ID token against `/roles/hosts/{uid}`. Both are written into the Worker as a note for the next version.

**Three things the verification turned up**, all recorded in `claude/campfire-tools-api-reference.md`:

- Topi's API now sends CORS headers itself. A direct `fetch` from a page on `ggpogo.com` to `cmpf-tools.de` succeeds. The original reason this Worker existed is gone; it now earns its keep as the thing that holds the token and enforces the club lock.
- The `timezone` parameter is broken upstream. `America/Los_Angeles` returns `400 Invalid timezone`, both through the proxy and on a direct call, and percent-encoding the slash does not help. `UTC` works and omitting it works. Not ours to fix; the app never sends it.
- Measured payload sizes with full member lists: all time is 552 events and 10.5 MB, 2026 is 172 events and 5.7 MB at ~3.1 s, the last 90 days is 43 events and 1.4 MB at ~1.3 s. An all-time pull with names is not viable in a phone browser, which settles how the regulars panel has to be built.

Verified from a real page on `ggpogo.com` so the CORS path was exercised too: root 403, our club events 200, our club stats 200, another club's events 403, `/members` 403, and another club's event via `/events` 403 with the club lock's own distinct message.

### Part 2 — Announcements (v2.26.0)

Scope and reasoning are in the changelog entry. The engineering notes worth keeping:

- **`liveAnnouncement(raw, nowMs, dismissedAt)` is pure** and holds every rule about emptiness, expiry and dismissal. Keeping it out of the component is what let 42 assertions run against the behaviour without Firebase, a clock or a browser, including the `until === nowMs` boundary and the edit-brings-it-back round trip.
- **Dismissal is identity-based, not a boolean.** The device stores the `at` of the message it dismissed. Equality with the current `at` is what hides the banner, so an edit (which moves `at`) resurfaces it for everyone. Chosen deliberately: a host editing an announcement is usually correcting a time, and the people who most need the correction are the ones who dismissed the original.
- **Expiry needs a timer, not just a comparison.** A `setTimeout` keyed on `until` forces the re-render; without it the banner would sit there past its deadline until some unrelated state change repainted the screen. The same pattern is in the host's Quick Links tile so its "One is live" indicator goes out on time.
- **The host's view ignores dismissal.** `liveAnnouncement(current, nowMs, 0)` on both the settings screen and the tile. A host who swiped the banner away on their own phone would otherwise believe nothing was posted.
- **`AnnouncementCard` is presentation only**, shared by the attendee banner and the host preview, so the two cannot drift.
- The editor prefills from the live message keyed on `at`, so the watcher firing mid-edit cannot clobber a draft.

Checked visually by extracting `AnnouncementCard` and `IconBox` from the delivered file, rendering them with `react-dom/server`, and screenshotting the result: three distinct tones, the dismiss button present and absent correctly, and a long unbroken string wrapping instead of blowing out the layout.

### Files touched

- `workers/campfire-cors-proxy-worker.js` — v1.1.0; `CAMPFIRE_API_TOKEN` on both handlers, `rejectPath`, `wrongClub`, `corsHeaders`, `deny`, OPTIONS preflight, and a note on what is still open.
- `event-tools/event-tools.html` — `APP_VERSION` v2.25.2 → v2.26.0; announcement constants and pure helpers; `AnnouncementCard`, `AnnouncementBanner`, `AnnouncementsSettings`, `AnnouncementQuickTile`; banner mounted in `AttendeeShell` and `AttendeeHome`; `announcements` host view in `App`; Quick Links grid regrouped to two-by-two.
- `event-tools/firebase-database-rules.json` — new `an:current` rule.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.26.0 entry.
- `claude/campfire-tools-api-reference.md` (project docs) — token, CORS, timezone bug, `from`/`to`, payload sizes, raffle semantics.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

---

## Session: 2026-12-26 — Quick poll (v2.27.0)

Second of the four features. Scope and reasoning are in the changelog; the notes worth keeping are these.

### Placement was the design decision

The roadmap described the poll as a tool. It is not built as one. A tool implies a tile, a tap, a screen and a way back, and every one of those steps sheds voters. The card renders inline on the landing page and inside `AttendeeShell`, directly below the announcement banner, so answering is a single tap on a screen the person was already looking at. This is the same reasoning that put the announcement banner inline rather than behind a notification icon.

### Four pure functions carry the behaviour

- `pollResults(options, counts)` — tallies, whole-number percentages, and `leading` on every tied row. Defensive about counts that are missing, negative, non-numeric, or left over for an option that no longer exists.
- `pollShowsResults(session, votedOptionId)` — the visibility rule in one place. Open and not voted is always false regardless of the host's setting.
- `myPollVote(voteRecord, sessionId)` — a vote only counts for its own session.
- `pollDraftProblem(question, labels)` — returns the sentence to show the host, or null.

Keeping these out of the components is what let 47 assertions run against the real behaviour with no Firebase, no browser and no clock.

### Two decisions that are easy to get wrong

**Percentages are not corrected to sum to 100.** Three answers with one vote each render 33/33/33. Forcing one of them to 34 would misstate a vote to make a row of numbers tidy, and the host reads these out.

**Ties flag every tied row.** The alternative, picking the first maximum, produces a confident wrong answer in exactly the situation where the host most needs to say "it's tied".

### Integrity of the vote

The attendee performs two writes: a transaction on `pl:votes/{fp}` that aborts if a record exists, then an increment of `pl:counts/{optionId}`. Vote first, count second, deliberately. If the second write fails the tally undercounts by one; if the order were reversed, a failed vote write would leave an inflated count and let the device vote again. An undercount is the better failure.

The session id on each vote means a failed clear degrades to "an old vote that no longer matches", not "this person can never vote again". That failure mode would have been invisible: the person would simply see results instead of buttons and assume they had already voted.

### Rules

`pl:counts` is world-readable because results have to be drawn client-side; `pl:votes` is host-read with `$fp` readable by that device only, which is the shape `gc:spins` already established. The unauthenticated count write may only raise a value by exactly one, only while `pl:session/open` is true, and only for an option present in `pl:options`. The vote write additionally requires the submitted `sessionId` to equal `pl:session/id`, so a replayed body from an old poll is refused at the database rather than only in the client.

### Files touched

- `event-tools/event-tools.html` — `APP_VERSION` v2.26.0 → v2.27.0; poll constants and the four pure helpers; `registerPollVote`; `PollBars`, `PollCard`, `PollSettings`, `PollQuickTile`; card mounted in `AttendeeShell` and `AttendeeHome`; `poll` host view in `App`; fifth Quick Links tile, with Passport settings restored to full width.
- `event-tools/firebase-database-rules.json` — new `pl:session`, `pl:options`, `pl:counts`, `pl:votes`.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.27.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

---

## Session: 2026-12-26 (same day) — Schedule (v2.28.0)

Third of the four. Scope and reasoning are in the changelog; the engineering notes worth keeping are these.

### Offsets are the whole design

Everything else about this feature is ordinary CRUD. The one decision that carries real risk is how a template stores its times. Clock times are simpler to write and would have worked for Thursday Raid Hour forever, right up until the first time a Community Day template got loaded, at which point every row would have been three hours wrong and nobody would have noticed until people were standing in the wrong place.

So template rows are `{ offsetMin, label, tool }` against an anchor the host sets once as "Event starts". `scheduleToTemplateRows` converts live rows down to offsets, `templateRowsToItems` resolves them back up. Both are pure, and the test that matters is the round trip at a *different* anchor: the same template at 18:00, 14:00, 21:00 and 23:30, with the last one proving the midnight wrap produces valid clock times rather than "25:30".

With no anchor set, `scheduleToTemplateRows` makes the first row the zero point, which is what a host means by "the schedule starts here". `templateRowsToItems` refuses to produce anything without an anchor, and the UI blocks loading before one is set, so a template can never land on an arbitrary time by accident.

### Times are HH:MM strings, deliberately

Epoch milliseconds were the obvious alternative and would have been worse. `"HH:MM"` is already what `gw:session.drawingTime` uses and what `formatTimeString` renders, so the Giveaway tie-in is `push({ time: drawingTime, ... })` with no conversion, and there is no date component to go stale overnight or shift under a traveller's timezone. The cost is that the midnight boundary needs handling explicitly, which `formatClock` does by wrapping modulo 1440.

### The 30-second interval is not polish

`scheduleWithStatus` is pure and takes `nowMinutes`, so the card only re-evaluates when something re-renders it. Firebase pushes a change when the host edits the schedule, but nothing pushes when the clock passes 7pm. Without the interval the card would keep marking a finished item "NEXT" for the rest of the evening, which is exactly the kind of quietly-wrong display this feature exists to avoid. The host's Quick Links tile carries the same interval for the same reason.

### Tags, not links

A row tagged to a tool renders a chip rather than a link. A link is dead whenever that tool is not live, and a dead link on a schedule teaches people the schedule is broken. `AttendeeShell` already cross-links whatever is actually running, which is the right place for navigation.

### Files touched

- `event-tools/event-tools.html` — `APP_VERSION` v2.27.0 → v2.28.0; schedule constants and the pure helpers `parseClock`, `formatClock`, `scheduleItemsObjToArray`, `scheduleWithStatus`, `scheduleToTemplateRows`, `templateRowsToItems`; `ScheduleRowLine`, `ScheduleCard`, `ScheduleSettings`, `ScheduleQuickTile`; card mounted in `AttendeeShell` and `AttendeeHome`; `schedule` host view in `App`; sixth Quick Links tile with Passport settings back in a normal cell.
- `event-tools/firebase-database-rules.json` — new `sc:items`, `sc:meta`, `sc:templates`.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.28.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

---

## Session: 2026-12-26 (same day) — Regulars (v2.29.0)

Host-side attendance view. The thing that shaped it was payload size, measured earlier the same day: all time is 552 events and 10.5 MB with names, 2026 is 172 events and 5.7 MB at ~3.1 s, 90 days is 43 events and 1.4 MB at ~1.3 s. An all-time pull with names on a phone at a meetup is not viable, so the screen is windowed and pulls on demand.

### The two-source trick

Windowing creates a problem it does not solve: inside a 90 day window you cannot tell a first-timer from someone whose last visit was a year ago. Both look identical.

`stats:cache` solves it for free. The nightly Worker already writes every event with `{ id, rsvp_status }` and no names, which is exactly the shape needed: `memberIdsCheckedInBefore(cacheEvents, windowStart)` produces the set of everyone who had ever checked in before the window, and anyone in the window outside that set is genuinely new. No extra fetch, no names persisted, and it reuses a node that already exists with host-only rules.

This is also why there is no rules change in this release. The screen reads `stats:settings` and `stats:cache` and writes nothing.

### Lapsed is window-relative, deliberately

"Used to be a regular, has gone quiet" would ideally be measured against all time. It is not, because naming those people requires their names, and their names are only in a pull large enough to cover their last visit, which is the pull being avoided. So the definition is scoped: at least three check-ins inside the window, nothing in the last third of it. It is honest about what it measures and the screen says so.

### Small things worth keeping

- Only `CHECKED_IN` is counted. `ACCEPTED` is an RSVP, not attendance, and counting it would inflate every number quietly.
- A blank `display_name` on one event is filled in from another event where the person has one, since Campfire returns empty strings fairly often.
- Search matches display name and username but deliberately not member id, so the `E:` ids never become searchable through the UI.
- The fetch URL is built with `URLSearchParams`, so no literal ampersand enters the file. This is the WordPress sanitiser rule, not style.

### Files touched

- `event-tools/event-tools.html` — `APP_VERSION` v2.28.0 → v2.29.0; `regularsDisplayName`, `regularsFromEvents`, `memberIdsCheckedInBefore`, `splitRegulars`, `searchRegulars`; `RegularsRow`, `RegularsList`, `RegularsApp`, `RegularsQuickTile`; `regulars` host view in `App`; seventh Quick Links tile with Passport settings spanning the last row.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.29.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

No Firebase rules change.

---

## Session: 2026-12-26 (same day) — Raffle from Campfire check-ins (v2.30.0)

The last of the four, and the first one that modifies a tool already relied on at events rather than adding one alongside. The whole design is shaped by that: the QR path is untouched, "QR sign-up only" reproduces the old behaviour exactly, and a session created before this version resolves to it because `entrySource` is absent.

### The duplicate problem is the feature

Pulling check-ins is twenty lines. What takes thought is that in Both mode a person can enter twice, once via Campfire and once via the QR, and nothing links a Campfire member id to a device fingerprint. There is no identity to match on.

Three options were considered. Accepting it silently was rejected: it hands double odds to whoever happened to do both things, which is arbitrary and invisible. Changing the attendee claim flow to let someone claim an existing Campfire entry was rejected as too risky to the one path that must not break, and it is the path that broke in v2.21.1. What shipped is name matching on the normalised string, plus a visible warning when it fails.

Matching is deliberately conservative. `normalizeEntrantName` strips case, spacing and punctuation, so "AshK", "ash k" and "Ash-K!" collapse together, but two genuinely different names are never merged. Wrongly removing someone from a draw is a worse failure than showing the host a warning, so the tie-break always favours leaving both rows and telling the host.

`planCheckInEntrants` is pure and returns the plan without writing anything, which is what let all of this be tested offline: re-pulls skipping by Campfire id, QR entries skipped by name, different names surviving, blank names blocking nobody, two Campfire members sharing a display name adding once, and the same member appearing twice in one payload.

### Entrant ids

`campfireEntrantId` derives the key from the Campfire member id, stripping the characters Firebase forbids in keys. Stability is the point: pulling again as more people arrive must add only the new ones, and a key derived from the member id gives that for free without reading the existing pool for identity.

### Bonus entries reuse what exists

"Regulars get better odds" is implemented as `extraEntries`, which the Giveaway has honoured since v2.12.3 and which `buildWeightedPool` already expands. Counts come from `stats:cache`, which carries member ids and no names, so the feature costs one extra read and no additional fetch. It is off by default, because weighting a raffle is a decision rather than a default.

### What could not be verified here

The pull itself needs a live giveaway session with a Campfire event attached, and starting one creates state attendees would see. The entry-source picker on the setup screen can be checked without creating anything, and was. The pull path's logic is covered by the offline assertions; its network behaviour is the same `/events?events=` call already verified against the proxy earlier today, including the club lock.

### Files touched

- `event-tools/event-tools.html` — `APP_VERSION` v2.29.0 → v2.30.0; `GIVEAWAY_ENTRY_SOURCES`, `campfireEntrantId`, `normalizeEntrantName`, `regularsBonusEntries`, `checkInCountsByMember`, `planCheckInEntrants`, `duplicateEntrantGroups`, `entrantSourceLabel`; `CampfireCheckInPull` and `DuplicateEntrantWarning` mounted in `GiveawaySession`; `entrySource` on `gw:session` and its picker in setup; `source` and `campfireId` added to the `entrantsObjToArray` whitelist, without which they would have been silently dropped from local state; source chip in the host entrant list; Regulars lists capped at 100.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.30.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

No Firebase rules change.

---

## Session: Trainer stats (v2.31.0)

**The ask.** "Regulars" pigeon-holed the screen. Rework it into a Campfire user stat section: a statistical view with simple charts, the existing filters kept, and CSV or PDF export.

**What changed in shape.** The screen had four cards doing four jobs with one data source. It now has a totals row, two charts, one filtered roster and the lookup. The three lists became filter chips on a single list, which is what they always were.

**Charts.** Both are hand-drawn SVG; no chart library was added to a file that already loads six scripts.

- *Check-ins per event*: one column per event in time order, stacked returning over first-time. Scrolls at a fixed 30px slot rather than aggregating to weeks, because aggregation is a decision the data does not justify and hides individual events. Opens scrolled to the right so the newest events are what you see. Hit targets are full-height transparent rects one slot wide, so a finger does not have to find a 20px bar.
- *How often people come*: five ordered bins, one hue, count printed at each tip.

**Shared geometry, two renderers.** `eventChartGeom` and `binsGeom` return pixel rects; the React components and the report's SVG string builders both walk that output. The layout maths exists once, so the printed report cannot disagree with the screen. `barPathUp` and `barPathRight` give marks a rounded data-end and a square baseline.

**Why the deep brand pair.** The dataviz palette validator was run against the app's paper surface (`#FFFCF2`). `blue`/`grassMid` passed separation but **failed** contrast (2.74 and 2.10 against a 3:1 floor); `blueDeep`/`grassDeep` passed every check, including worst-case protan ΔE 23.2 and normal-vision ΔE 24.0. The colour decision was computed rather than eyeballed, which is the only way to know.

**The PDF decision.** A print-ready window, not a PDF library. `window.open` plus a self-contained static HTML document plus the browser's own print dialog gives a better PDF than jsPDF would, adds no dependency, cannot break the Babel pin, and works on a phone. The report has no `<script>`, no external requests and no inline handlers, so a strict content policy on the opener cannot stop it rendering; the print dialog is raised from the opener and a keyboard hint covers the case where that is blocked. Trainer names go through `escapeReportText`, proved in a live DOM against a name built to inject an `onerror` handler.

**A latent bug found and fixed.** `splitRegulars` could not tell "no history recorded" from "nobody has been here before", because `memberIdsCheckedInBefore` returns an empty `Set` either way and an empty `Set` is truthy. With an unpopulated `stats:cache` the screen would have declared all ~1,500 trainers first-timers. Present since v2.29.0 and never hit, because the cache has always been populated. The pull now stores `null` when no prior ids are found, `splitRegulars` takes `null` as unknown and returns no first-timers, and the chart falls back to one series with an explanation.

**Files touched**

- `event-tools/event-tools.html` — `APP_VERSION` v2.30.0 → v2.31.0. New: `TRAINER_BINS`, `ROSTER_FILTERS`, `regularsIsoDate`, `trainerBins`, `perEventSeries`, `niceCeil`, `eventChartGeom`, `binsGeom`, `barPathUp`, `barPathRight`, `rosterRows`, `rosterTrailing`, `rosterCsvRows`, `escapeReportText`, `eventChartSvgMarkup`, `binsChartSvgMarkup`, `buildTrainerReport`, `openTrainerReport`, `ChartLegend`, `EventColumnChart`, `FrequencyBars`. Changed: `splitRegulars` (unknown-history fix), `RegularsApp` (charts, filters, exports, `raw` kept on state for the per-event chart), `RegularsQuickTile` (label and icon), `RegularsList` (cap note now points at the CSV).
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.31.0 entry.
- `ggpogo-event-tools-engineering-breakdown.md` — this section.

No Firebase rules change, no new paths, no change to the Worker.

---

## Session: audience-aware reports (v2.32.0)

**What prompted it.** Eric mentioned he would want to show this to city hall or park employees. The v2.31.0 report was the wrong artifact for that: every row carried a Campfire display name and the headline list was "Most check-ins". Flagged before building, rather than after.

**The shape of the fix.** Not two report functions. One builder assembled from sections, with a preset per audience. Two functions would have drifted, and the privacy question would have had two answers.

**Privacy is a single predicate.** `reportHasNames(sections)` is the only place it is decided. The charts were already name-free (the per-event SVG emits tick values and bar paths only; the bins SVG emits bin labels and counts), so excluding the roster section genuinely excludes every name. This is asserted by brute force: all 63 roster-free section combinations are generated and searched. Inspection would not have survived a later edit; the test will.

**The banner follows the ticks, not the preset.** A host who picks "Community report" and then re-ticks the roster gets the red warning, because the preset is only a starting point. Driving the banner off the preset would have been a lie waiting to happen.

**Why local storage.** These are one host's layout choices, not shared state. A Firebase path would have cost a rules change and published one person's preferences to every other host for no benefit. `loadReportPrefs` validates: unparseable JSON, a missing sections array, and unknown section keys all fall back or get filtered rather than reaching the renderer.

**"Who comes back" reads first-timers off the series.** Recounting would have produced a second number that could disagree with the chart. When `split` is false the sentence is omitted rather than estimated.

**12 month window.** Measured earlier at ~172 events and 5.7 MB. Added because annual is the unit a city thinks in, marked slow, left off the default.

**One layout bug caught by rendering.** The print hint was `position:fixed` and overlapped the title on a narrow window. Moved into normal flow. The validator checks colour, not geometry; only looking at the output catches this.

**Files touched**

- `event-tools/event-tools.html` — `APP_VERSION` v2.31.0 → v2.32.0. New: `REPORT_SECTIONS`, `REPORT_PRESETS`, `REPORT_PREFS_KEY`, `reportHasNames`, `loadReportPrefs`, `saveReportPrefs`, `reportSummary`, `ReportBuilder`; 12 month entry in `REGULARS_WINDOWS`. Changed: `buildTrainerReport` (sectioned, titled, subtitled, name-aware footer), `RegularsApp` (prefs state, report card, CSV note), report CSS (`.noprintRow`, hero figure, lede).
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.32.0 entry.
- `event-tools/ggpogo-event-tools-engineering-breakdown.md` — this section.

No Firebase rules change, no new paths, no change to the Worker.

---

## Session: connecting the two stats screens (v2.33.0)

**The question.** Whether to merge Meetup Stats into Trainer stats.

**The answer was no, with three things worth doing anyway.** Read both screens before deciding. Meetup Stats is 546 lines and owns `stats:settings`, `stats:cache`, `stats:snapshots`, the manual-paste fallback, and the code/prize counts pulled from `cd:history` and `gw:history`. It is per-event and permanently name-free. Trainer stats is about a thousand lines, reads those settings, writes nothing, and pulls names on demand. Merging gives one 1,500 line screen and erases the distinction between an always-safe view and a deliberate names pull, in exchange for one less tile in Quick Links. Not worth it. But three real problems existed:

1. The club ID and proxy lived in Meetup Stats and were read by Trainer stats, which told the host to go and set them elsewhere.
2. Both screens show "check-ins" and "events" from different sources at different cadences, with nothing saying so. A correct discrepancy looked like a fault.
3. The strongest numbers for an outside audience, codes distributed and prizes given, were on the screen the report builder could not reach.

**ClubSettingsCard is self-contained on purpose.** It loads and saves `stats:settings` itself rather than taking values and callbacks as props. Whichever screen renders it, saving writes the same two keys, so the two cannot drift. Meetup Stats lost `clubIdDraft`, `proxyBaseDraft`, `saveClubId` and `saveProxyBase` to it.

**One dead branch caught before shipping.** The first attempt showed the settings card on Trainer stats only when no club was configured. That state is unreachable: `clubId` falls back to `REGULARS_CLUB_ID_FALLBACK`, so it is never empty. Replaced with an always-available toggle, which is what "shared setting" actually requires.

**Codes and prizes needed no new plumbing.** `buildEventCountMap` was already top-level and already keyed by the Campfire event id, which is the same id `perEventSeries` carries. `deliveredInWindow` sums over the window; the report omits the section rather than printing zeroes, and reads "438 promo codes handed out" without an awkward "and 0 prizes" when only one applies.

**The refactor bug, and the check it produced.** Removing the draft state left two calls to `setClubIdDraft`/`setProxyBaseDraft` in the settings-loading effect. Valid syntax, so Babel and `node --check` both passed it; it would have thrown the moment a host opened Meetup Stats. Found by grep, which is not a process. `undefined-check.js` now parses the transformed bundle, takes `Program.scope.globals`, subtracts an allowlist of real runtime globals, and fails on anything left. It was verified by planting the same bug back and confirming it was caught. This belongs in the pre-delivery sequence permanently: in a single-file app with no build step, an unresolved identifier is a blank page.

**Files touched**

- `event-tools/event-tools.html` — `APP_VERSION` v2.32.0 → v2.33.0. New: `ClubSettingsCard`, `StatsSourceNote`, `StatsCrossLink`, `deliveredInWindow`, the `delivered` report section, a `showSettings` toggle in Trainer stats. Changed: `MeetupStatsApp` (drafts and save handlers removed, renders the shared card, source note and cross-link added, stale CORS comment corrected), `buildTrainerReport` (takes `codeMap`/`prizeMap`), `RegularsApp` (loads `cd:history` and `gw:history`, source note, cross-link).
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.33.0 entry.
- `event-tools/ggpogo-event-tools-engineering-breakdown.md` — this section.

No Firebase rules change, no new paths, no change to the Worker.

---

## Session: venue scoping (v2.34.0)

**What prompted it.** Eric pushed back on the codes-and-prizes section: his audience is a park administrator or a potential partner, and the ask is amenities, repairs, collaboration. He was right, and the case against it is stronger than he put it. To that reader, "438 promo codes handed out" invites the question of whether the attendance was bought, which undercuts the argument that the group is a durable community asset rather than a promotion. The one audience it suits is a commercial sponsor, who wants distribution reach. So it stays, out of the community preset, ticked on by hand.

**The more useful half of the answer was what to build instead**, and checking the data first changed what was possible. The project's API notes said the default `/events` shape lacked `address` and `end_time`. That was stale: every event now returns `address`, `end_time`, `lat` and `long` alongside `members`. Confirmed against 31 real events, all four fields present on all of them.

**Eric's correction improved the design.** The first proposal was a neutral venue picker. He pointed out the park hosts the vast majority and anything else is an anomaly, which the data confirms: 171 of 174 events, 99.3% of check-ins. A neutral picker would make him choose the obvious answer every time and would treat a one-off Pasadena trip as a peer of the home park. So the busiest venue auto-detects as home and is the default scope, and the away events are excluded with the exclusion stated rather than silently dropped.

**Addresses are unusable for grouping; coordinates are not.** Seventeen address strings for one park. Clustering on distance, with the commonest address only suggesting a name.

**The radius was derived from the data.** 250 m split Atlantis Way from the Atlantis Play Center, which are 315 m apart and both inside the park. Measured the pairwise distances, found the nearest genuine outlier at 5.6 km, and confirmed that 400 m, 500 m, 750 m and 1 km all give the same three venues. 500 m sits in the middle of a wide safe band rather than near an edge.

**Venue keys have to outlive the centre.** The cluster centre is a running mean, so it drifts as events accumulate. Keying a saved name to the exact centre would lose the name on the next pull. The key is the centre rounded to two decimal places, about 1.1 km, far coarser than the clustering, so it is stable; two real venues within 1.1 km would collide, the nearest pair here is 5.6 km, and the remedy is a rename.

**Scoping re-derives rather than filters.** `regularsFromEvents` runs again on the venue's events, so totals, charts, roster, search and report share one definition of which events count. Filtering a precomputed summary would have left distinct-people counts wrong, since a person at both the park and an away event must not be double-counted or subtracted away.

**`seenBefore` stays club-wide on purpose.** Someone whose first check-in was at an away event is not a first-timer just because this report is scoped to the park.

**Files touched**

- `event-tools/event-tools.html` — `APP_VERSION` v2.33.0 → v2.34.0. New: `VENUE_RADIUS_M`, `VENUE_PREFS_KEY`, `metresBetween`, `venueKeyOf`, `clusterVenues`, `venueName`, `loadVenuePrefs`, `saveVenuePrefs`, the Where card, venue state in `RegularsApp`. Changed: `RegularsApp` (scoped derivation of everything downstream), `buildTrainerReport` (`venueLabel`, `excludedEvents`, venue wording in subtitle, hero and footer), the community preset (drops `delivered`).
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.34.0 entry.
- `event-tools/ggpogo-event-tools-engineering-breakdown.md` — this section.
- `claude/campfire-tools-api-reference.md` — corrected: the default event shape does carry `address`, `end_time`, `lat` and `long`.

**Still on the table, not built** (Eric chose the venue filter alone): person-hours from `end_time` (roughly 107,000 over the last year, median event 1.5 h, and it must be labelled scheduled rather than observed because it assumes everyone stayed the whole block); the day-and-time pattern (52 Wednesdays, 47 Saturdays, 75 events starting at 5 PM), which supports asks about lighting and restroom hours; and tenure plus a growth curve from `/clubs/{id}/stats`, which the app does not currently call.

No Firebase rules change, no new paths, no change to the Worker.

---

## Session: closing the proxy leak, and the parks numbers (v2.35.0 / Worker v1.2.0)

**The leak, and why the earlier plan was wrong.** The v1.1.0 Worker source said: *"an anonymous caller can read our own club's member names through the proxy. The fix is not more Worker logic — a public page cannot hold a secret — it is to stop the browser calling name-bearing endpoints at all."* Half right. A public page cannot hold a SHARED secret. It can hold a per-user credential, because every host already signs in to Firebase and an ID token never appears in the page source; it is fetched at call time from that host's own session, lasts an hour, and is useless to anyone reading the HTML. So the fix was Worker logic after all, and far less disruptive than moving every name-bearing call server-side.

**Verification is real, not decorative.** `verifyFirebaseIdToken` checks the RS256 signature against Google's JWK set, then `aud`, `iss`, `exp`, `iat` and `sub`. Skipping any one of those turns the check into theatre: a token with the right signature but another project's audience, or one that expired last week, would otherwise pass. The JWK endpoint is used rather than the better-known x509 one because PEM certificates have to be parsed down to a SPKI before WebCrypto will import them, whereas a JWK imports directly.

**The role check reuses what was already there.** `FIREBASE_DB_SECRET` existed for the scheduled handler, so `isHostUid` reads `/roles/hosts/{uid}` with it. No new credential. A lookup that errors returns 503 rather than falling open, which is the difference between a cautious failure and a silent bypass.

**What is gated and what is not.** `pathReturnsNames` gates `/events` and `/clubs/{id}/events`, but not that path with `upcoming=true` (counts, no members array) and not `/stats` (aggregates). Both ungated paths are plausible public-widget sources later. The CORS preflight had to learn `Access-Control-Allow-Headers: X-GGPoGo-Auth` or the browser would drop the header on the real request and every call would look like a missing token.

**Deploy order is load-bearing.** The app ships first, sending a header the old Worker ignores. Only once that is live does the Worker start requiring it. Reversed, every host would see failures until the WordPress deploy landed.

**On the three report sections.** The API notes correction from v2.34.0 paid for itself: `end_time` is what makes person-hours possible at all. The figure is a ceiling and the report says so beneath it, in the same block rather than as a footnote. This matters more than it looks: an audience that works out the assumption for itself discounts the rest of the page, so the honest framing is also the persuasive one.

`clubTenureSummary` is the first use of `/clubs/{id}/stats`. It is club-wide and cannot be scoped to a venue, so it is off by default and says what it is whenever it renders. Putting it in the community preset would have quietly broadened an otherwise park-specific document.

**Testing the verifier properly.** A verifier that rejects everything passes every negative test. The Worker suite therefore generates a real RSA key pair, mints genuine RS256 tokens, stubs the JWK endpoint with the matching public key, and asserts a valid token is ACCEPTED and yields the right uid — then works through fourteen ways it should be refused, including a token signed by a different key with the right `kid`, and a payload edited after signing.

**Files touched**

- `workers/campfire-cors-proxy-worker.js` — v1.1.0 → v1.2.0. New: `FIREBASE_PROJECT_ID`, `FIREBASE_JWK_URL`, `firebaseSigningKeys`, `base64UrlToBytes`, `base64UrlToJson`, `verifyFirebaseIdToken`, `isHostUid`, `pathReturnsNames`, the gate in the fetch handler, `Access-Control-Allow-Headers` on the preflight. Header comment rewritten; the stale CORS claim and the now-closed "STILL OPEN" note both removed. Scheduled handler untouched.
- `event-tools/event-tools.html` — `APP_VERSION` v2.34.0 → v2.35.0. New: `proxyFetch`, `proxyErrorMessage`, `scheduledHours`, `attendancePattern`, `clubTenureSummary`, the `hours`, `pattern` and `tenure` report sections, `p.caveat` styling, a `tenure` fetch after the main pull. Changed: all three proxy call sites now authenticate and handle 401/403/503 specifically; the community preset gains `hours` and `pattern`; the Meetup Stats fetch error no longer blames CORS.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.35.0 entry.
- `event-tools/ggpogo-event-tools-engineering-breakdown.md` — this section.

**Tooling note.** The component extractor used by the browser harness matched `  function name(` only, so it could not find `async function proxyFetch`. Fixed to accept both. Worth remembering: the harness silently tests less than you think when the extractor misses something.

No Firebase rules change, no new paths.

---

## Session: de-risking the raffle by actually calling it (v2.36.0)

The check-in raffle shipped in v2.30.0 and has sat at the top of the open-items list ever since with one line against it: never run at a live meetup. Three releases went by without that changing, because the obvious reading is that only a meetup can close it. Most of it can be closed from a desk, and doing so found three bugs that sixty offline assertions had not.

**Exercise the real endpoint, not a fixture.** The pull was run against a real upcoming event through the host-gated proxy, and the app's own `planCheckInEntrants`, `checkInCountsByMember`, `normalizeEntrantName`, `campfireEntrantId` and `regularsBonusEntries` were run against that payload — extracted from the delivered file rather than retyped, and executed in the page so that 1,500 member names never entered an agent context.

What it proved: the member shape is unchanged; a second pull adds nobody and reports all forty as already in; the regulars bonus caps correctly at three; member ids need no sanitising for Firebase keys. What it found that a fixture would not have: **`DECLINED` is a real `rsvp_status` in production data**. Nothing in the build plan ever named it — the design only ever discussed `CHECKED_IN` and `ACCEPTED`. The code excludes it correctly, because `wanted` is computed positively rather than by excluding a known-bad list, but that was luck of construction rather than a tested decision, and it is tested now.

**The error path was worse than no error path.** A 401, 403 or 503 was wrapped in `throw new Error(proxyErrorMessage(...))` and handed to a catch that replaced it with advice about the proxy setting. The three statuses most likely to occur in practice — a stale sign-in, a non-host account, a role lookup hiccup — each produce a precise, actionable message, and all three were being discarded in favour of a guess. Trainer stats and Meetup Stats already had this right, calling `setError` and returning; the raffle was the odd one out and nobody noticed because nobody had made it fail.

This is the general lesson. The host gate shipped the day before with careful, specific messages. Writing a good error message is half the job; the other half is confirming it reaches a screen.

**A hang is worse than a failure.** During testing the proxy returned a transient Cloudflare 522 and the call sat for over ninety seconds. Nine subsequent calls to the same path succeeded in 0.3 to 2.2 seconds, and a direct call to the upstream returned in 2.3, so the blip was transient rather than a defect — but an unbounded `fetch` means a host at a prize table watches a button read "Pulling…" with no way to tell whether to wait or tap again. Bounded at 20 seconds with its own message. `proxyFetch` gained an optional init so a caller can pass a signal; the other two call sites were left alone, since neither runs under time pressure.

**Isolate before you accuse.** The 522 looked at first like a defect in the Worker shipped hours earlier. Testing the upstream directly from the same origin, and a known-good Worker path as a control, separated the three possibilities in one call. Reaching for the diff first would have meant rewriting working code.

**Files touched**

- `event-tools/event-tools.html` — `APP_VERSION` v2.35.0 → v2.36.0. `proxyFetch` takes an optional init and forwards `signal`. New `PROXY_TIMEOUT_MS` and `proxyAbort`. The raffle `pull` now shows proxy status messages directly, bounds itself, distinguishes `AbortError`, and reports a write failure as a write failure.
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — v2.36.0 entry.
- `CLAUDE.md` — Astra → Blocksy, member count, the Worker entry (which named the upstream API as if it were our Worker, and predated both the token and the host gate), the missing `gc:`/`an:`/`pl:`/`sc:` namespaces, the rules audit note, the verification chain, and a new WordPress administration section.
- `event-tools/ggpogo-event-tools-engineering-breakdown.md` — this section.

**Still open.** The `CHECKED_IN` transition and the Firebase write remain untested, because the test event is four days out and nobody has checked in. That residue is small and honest, and it is the part that genuinely needs a meetup.

No Firebase rules change, no new paths.

---

## Session: three years in the report (v2.37.0 / Worker v1.3.0)

Eric asked whether Trainer stats and Meetup Stats should be merged, given how useful both are when presenting to a sponsor or a parks department. The answer to the question as asked is no, and the v2.33.0 reasoning survives: the two screens have genuinely different refresh models, and one screen with two freshness rules trades one confusion for another. But the question was aimed next to the real problem rather than at it.

**Find the artifact, then ask what it can see.** What goes to a third party is not either screen, it is the printable report. The report draws only from Trainer stats, which windows at twelve months. Meanwhile `stats:cache` had been holding every event since 2024-01-24 the whole time, four days after the club's first meetup, and the Trainer stats screen was already reading it on every pull for first-timer detection, reducing it to a set of member ids and discarding the rest. Three years of history were loaded in memory on the exact screen that builds the report, and nothing looked at them.

**Then he asked the better question: why two refresh models at all?** Topi's API is the single source for both, so the split is accumulated decisions rather than a property of the data. Two reasons existed and both turned out to be weaker than recorded. The build plan said an all-time pull with names was too large to serve the browser; measured today it is 553 events, 59,540 member rows, 4.5 seconds through the Worker. Large, not prohibitive. The second reason was never written down at all: the cron's slim mapping drops `address`, `lat` and `long`, so of 553 cached events exactly zero can be placed. That, not payload size, is what stopped the cached history being venue-scoped, and it is a line in a file rather than a constraint.

This matters because of what the report argues. Venue scoping exists so a parks conversation is about that park. A club-wide trend line sitting next to a park-specific headline is the kind of mismatch that costs the whole document its credibility when someone notices.

**On the growth curve, the honest reading cut against the impressive number.** The cache shows 1,532 check-ins in 2024 against 24,348 in 2026. Eric supplied the cause: he became a Community Ambassador in January 2025, which enabled check-in rewards. Niantic's own Campfire documentation confirms Ambassador-hosted meetups carry a rewards icon and pay 500 XP plus a Timed Research for checking in. Before that, checking in paid nothing.

So the 2024 to 2025 jump is mostly a measurement change, and plotting it would overstate the case on a number that does not survive a question. The chart starts at 2025, 2024 stays in the table greyed, and the caveat says attendance that year was higher than the figure shown. The surviving comparison, same incentive regime on both sides, is still +53 percent. Showing less is the stronger document.

**The screenshot earned its place again.** Two defects got through every assertion. Chart value labels printed raw integers, which looked fine for bin counts and careless beside a table formatted with separators. Formatting them then pushed the longest label past a fixed 46px value gutter, clipping the final digit at the viewBox edge. Both were invisible to the transform, the scope check and 100 logic assertions, and obvious on sight. The gutter now sizes to the widest value drawn, and a Playwright pass measures every label's bounding box against its SVG width so the next person does not rediscover it.

**A harness can pass without testing anything.** The 2,047-combination privacy brute force went green the moment the new section was registered, because the shared `build()` helper never passed a `history` object, so the section rendered nothing in all 2,047 of them. Fixed by giving the helper a real history built from events that carry display names, so a leak would actually show. This is the second time this session a test suite has silently covered less than it appeared to; the first was the component extractor missing `async function`.

**The footer had started lying.** It claimed the report was generated from a live pull and that nothing in it was stored in the database. With a section sourced from the nightly cache, both halves are false. It now names the cache when that section is present, and says the cache holds no names.

**Files touched**

- `workers/campfire-cors-proxy-worker.js` — v1.2.0 → v1.3.0. The scheduled handler's slim mapping keeps `end_time`, `address`, `lat` and `long`. The trailing notes record that Trainer stats stays live by decision, and that the all-time pull has now been measured.
- `event-tools/event-tools.html` — v2.36.0 → v2.37.0. New `CHECKIN_REWARDS_FROM_YEAR` and `yearlyHistory`. New `history` report section, in the community preset. `cacheEvents` matches the cron. `binsChartSvgMarkup` formats values and sizes its gutter. Footer provenance corrected. `RegularsApp` keeps the cached events and derives a venue-scoped history.
- `event-tools/ggpogo-event-tools-CHANGELOG.md`, `...-engineering-breakdown.md` — this release.

**Verification.** Transform, `node --check`, scope check, 29 new assertions on `yearlyHistory` including the Pacific year boundary and a pre-v1.3.0 cache, 71 in the section suite, 14 on the Worker's slim mapping including four that assert no names survive it, 2,047 privacy combinations, and a rendered report inspected by eye and by bounding box.

---

## Session: the chart that could not be read (v2.38.0)

Eric printed a community report and said the bar chart was basically illegible. It was, and the useful part was working out why before reaching for a fix.

**It was not a rendering defect.** 171 events on a 760px printed strip is about two pixels an event. No amount of styling makes a two-pixel bar readable; the chart was being asked to do something the page had no room for. On screen the same component is fine because it scrolls and a column can be tapped. The lesson is that an interactive chart and a printed one are different artifacts even when they share a component, and nobody had looked at this one on paper.

**The first fix was worse than the second.** Rolling twelve months, bucketed, fixes legibility but leaves a part-month at each end of the window, which has to be explained in a caption and still misleads a skimmer. Eric's counter was fixed January-to-December buckets with a bar per year. That removes the artifact entirely rather than annotating it, and it carries more: seasonality and growth in one picture instead of a single percentage.

Worth naming the pattern. The first proposal solved the stated problem; the second solved the underlying one. Reaching for the first because it answers the question as asked is the easy mistake.

**The data rewarded the better form.** 2026 was ahead of 2025 in eleven of twelve months at the park. "Ahead in eleven of twelve months" is a claim a sceptical reader can check against the chart; "+73%" is a number they have to take on trust. The lone exception, August, is labelled on the chart and explained in the text by its event count. Leaving it visible is the point: a chart where everything rises reads as curated.

**The bug that would not have appeared until January.** A calendar-year chart is honest today because both years are complete. The first implementation compared *elapsed* months, and on 1 February that means January and February, where February is one day old. A one-day month against a whole one yields "February: -100%". Found by rendering a February 2027 scenario and reading the sentence it produced, not by any assertion.

The rule became completed months only, with the month in progress excluded from both the comparison and the chart. January is the interesting edge: the new year has no finished months, so there is nothing to compare from it, and the report falls back to the two previous complete years. Which is what a January reader wants anyway.

**Tests pinned the wrong thing twice, in the same way as last time.** The shared `build()` helper in the section suite still did not pass the new `monthly` object, so the entire chart and its prose rendered as nothing and every assertion over them passed vacuously. That is the third occurrence this week of a suite covering less than it appeared to: the component extractor missing `async function`, the privacy brute force without a `history` object, and now this. The common shape is a shared fixture that silently omits a new input. Worth a standing check: after adding an argument to a rendering function, assert that the fixture actually supplies it.

Three further assertions then failed legitimately because the semantics changed from elapsed to completed months, and one of those failures exposed bad prose rather than bad logic: "Across January to January 2027". Fixed with a singular form.

**Colour was computed, not chosen.** Three candidate pairs were run through the validator. Two shades of brand blue read as ordered, which suits two years, but the lighter one fails contrast against white at 2.81:1. Reusing the existing blue and green would have meant blue signifying "returning trainer" in one chart and "2026" in another on the same page. Brand blue against brand orange passes every check at ΔE 21 under all colour-vision simulations, and dropping the per-event chart from the community preset removed the collision anyway.

**Files touched**

- `event-tools/event-tools.html` — v2.37.0 → v2.38.0. New `MONTH_LABELS`, `MONTH_NAMES`, `axisCeil`, `monthlyByYear`, `monthlyComparison`, `yearMonthChartSvgMarkup`. The `history` section draws the grouped chart and writes like-for-like prose. `perEvent` out of the community preset.
- `event-tools/ggpogo-event-tools-CHANGELOG.md`, `...-engineering-breakdown.md` — this release.

**Verification.** Transform, `node --check`, scope check, 27 assertions on `monthlyByYear`, 35 on the partial-year paths including the February and January scenarios, 83 in the section suite, 2,047 privacy combinations, every older suite re-run, and the report rendered and read at print width with every label's bounding box measured against its SVG.

---

## Session: one Stats screen (v2.39.0)

Eric had raised merging the two stats screens three times. I argued against it twice. He was right and I was answering the wrong question.

**What I kept missing.** My objection was that the two screens have different refresh models and that one surface with two freshness rules trades one confusion for another. That is true and still true. But it was an argument about the *screens*, and his point was about *clutter* and about *one report*. Then he sent a screenshot of the admin grid: seven tiles, two of them carrying the identical bar-chart emoji. Two tiles with the same icon is not a matter of taste.

The lesson worth keeping: when someone returns to the same request a third time, the thing they are pointing at is real even when the fix they propose is not the one you would choose. The useful move is to find what is actually bothering them, which here was two separate problems (a growing tile grid, and a report that could not see both halves) that both happened to sound like "merge the stats screens".

**What made it tractable was discovering each screen had half of it already.** Trainer stats had preset windows, venue scoping, and no custom dates. Meetup Stats had custom dates, a filter everything downstream derives from, a top-ten by check-ins, and no venue scope at all. Mirror images. The work was mostly giving each one what the other had already proved, not building from nothing. Reading both before designing anything saved most of a day.

**The date layer got written and tested before any UI existed.** Fifty-seven assertions, of which the ones that mattered were the daylight-saving days: in Pacific time 8 March 2026 is 23 hours long and 1 November is 25. `pacificStartOfDay` solves for local midnight by guessing and correcting against the zone rather than carrying an offset table, which converges in two passes on both. An offset table is the version that looks right and is wrong twice a year.

The other one worth naming is the inclusive end date. A person picking 1 to 31 March means the whole of the 31st. Taken literally, the range ends at midnight and silently loses the last day of every range anyone ever selects. The interval is half-open internally and converted back to inclusive dates at the boundary, and there is a test that round-trips a custom range to the exact strings the user typed.

**The shell is a wrapper on purpose.** Two five-hundred-line components rewritten simultaneously, in a single-file app with no build step and a sanitiser that corrupts certain characters, is how a working app stops working. They keep their internals and take the period and venue as props, falling back to their own controls when standalone. The old routes still resolve.

**Three failures the gauntlet caught, in order.**

An anchor that appeared ten times. `<BackButton c={c} onClick={() => setView("home")} />` is on every screen in the app, so a naive replace matched everything. The script asserted uniqueness and refused, which meant nothing was written rather than nine screens being damaged. Edits moved to line ranges bounded by the component.

A name collision the transform caught instantly: the new `scopeLabel` prop shadowed a `const scopeLabel` that already existed inside `RegularsApp`. Renamed on the prop, with the internal one deferring to the shell's when embedded so both tabs name the venue identically.

And hiding too much. The first attempt wrapped the whole period Paper in an embedded check, which also hid the pull button and the error display, leaving the embedded screen with no way to fetch anything. Caught by grepping for the button afterwards, not by any assertion. Re-scoped to just the pills.

**Known gap, stated plainly.** The shell itself is verified against a stub harness: every period type drives the child props correctly, the wide-window warning fires, custom dates apply, the tab swap preserves the selection, and the venue list populates. The two *real* components in embedded mode have only been verified at the pure-function level, because Firebase is unreachable from this container and both screens are host-gated. The first run against live data should be deliberate.

**Files touched**

- `event-tools/event-tools.html` — v2.38.0 → v2.39.0. New `pacificParts`, `pacificStartOfDay`, `pacificToday`, `statsQuarterOptions`, `resolveStatsRange`, `parseIsoDateParts`, `eventInRange`, `pacificDateStr`, `rangeToDateStrings`, `eventsAtVenue`, `statsRangeSentence`, `loadStatsRange`, `saveStatsRange`, `StatsRangePicker`, `StatsShell`. `summarizeEvent` carries coordinates. Both stats components accept the shared period and venue. One Stats tile replaces two; `RegularsQuickTile` removed.
- `event-tools/ggpogo-event-tools-CHANGELOG.md`, `...-engineering-breakdown.md` — this release.

**Verification.** Transform, `node --check`, scope check, 57 date assertions including both DST transitions, 20 on the bridge between the two screens' filtering paths including a direct assertion that they select identical events, every older suite re-run, and a Playwright harness driving the shell through all five period kinds, the quarter picker, custom dates and a tab swap.

---

## Session: biggest events, and a note that knows when to stay quiet (v2.40.0)

**The finding came from checking something that looked wrong and wasn't.** The new venue selector listed a 127-event cluster labelled "Garden Grove, CA" beside the 401-event park, which looked like the park splitting across two clusters and undercounting itself. It wasn't: that cluster sits 3.2km away on S Euclid St. Clustering was fine.

The year breakdown was the actual discovery. 2024 was 127 events at Euclid St and 35 at the park; 2025 was 190 at the park and none at Euclid. The group did not gradually consolidate, it moved. Eric confirmed the reason: construction at the smaller site, and the pending Ambassadorship.

Worth noting as a pattern: the useful information came from investigating a suspected bug that turned out not to be one. Writing it off once the clustering checked out would have missed it.

**The design question Eric settled was the valuable part.** The obvious move is to explain the 2024 row, since 35 events there reads as a slump when it is really a starting point. But he asked for it only when it applies, calling out a 2026 year-to-date report specifically. That turns a sentence into a predicate: for each year shown, was this venue the group's main home that year? Under half of the club's events means no, and the note appears; otherwise it does not exist.

Hardcoding "mention the 2024 move" would have been one line and wrong by February, when a year-to-date report would carry a paragraph about something that happened before its period starts. The conditional version is asserted four ways, including the year-to-date case.

**The vacuous-harness trap, for the fourth time.** `report-sim`'s shared `build()` did not pass `scopedRaw`, so the new section rendered nothing, its assertions passed, and the 4,095-combination privacy sweep covered it without touching it. Same shape as the three before: the component extractor missing `async function`, the privacy brute force without a `history` object, the section suite without `monthly`.

It is now four occurrences of one failure mode, so it is a property of how these suites are built rather than bad luck. The fixture is a shared object literal, a section gains a new input, and nothing connects the two. A comment at the fixture now says so. The real fix is for a section to fail loudly when an input it needs is absent, rather than rendering nothing, and that is worth doing the next time one of these sections is touched.

Two further assertions failed legitimately on the busiest-to-topEvents swap and were rewritten to assert the new arrangement, including that "busiest" still renders when selected explicitly rather than just deleting the coverage.

**Files touched**

- `event-tools/event-tools.html` — v2.39.0 → v2.40.0. New `TOP_EVENTS_COUNT`, `topEventsByCheckIns`, `VENUE_MAJORITY`, `venueChangeYears`, the `topEvents` report section and the conditional venue note. `RegularsApp` derives a club-wide yearly history purely to answer the "was this venue home that year" question.
- `event-tools/ggpogo-event-tools-CHANGELOG.md`, `...-engineering-breakdown.md` — this release.

**Verification.** Transform, `node --check`, scope check, 23 new assertions, every older suite re-run, 4,095 privacy combinations with the new section genuinely rendering in all of them, and the report rendered and read at print width.
