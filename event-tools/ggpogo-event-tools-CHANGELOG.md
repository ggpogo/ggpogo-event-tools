# GGPoGo Event Tools — Changelog

Full historical changelog for the Event Tools single-file app
(`wordpress-block-v2_12_*.html`). The in-file header/footer only shows
the current `APP_VERSION` — this file is the source of truth for
everything before that.

**Sourcing note:** entries through v2.12.20 are drawn from the
consolidated engineering reference (`ggpogo-engineering-reference-2_12_20.md`),
which itself compiled three earlier handoff documents
(`ggpogo-engineering-reference-2_12_2.md`, `_2_12_8.md`, `_2_12_14.md`,
`_2_12_15.md` — not all present in current project files, but folded into
the v2.12.20 doc's own "Complete version history"). Entries for v2.12.21
and v2.12.22 were reconstructed by diffing the actual delivered HTML files
against each other, since no handoff doc covered that gap. Entries from
v2.12.23 onward are drawn directly from the delivery notes written at the
time, verified against the real diffs.

---

### v1.0 to v2.0 — initial build and Code Drop launch
Code Drop end-to-end: host login, paste-to-add with duplicate detection, session start with QR, attendee claim with device fingerprinting, code + redeem-link reveal, live counters, stash-empty state, pause/resume, end session with history and CSV export, undo-last-claim, low-stock warning, and the branding system.

### v2.2 — data model refactor
`cd:codes` moved from a JS array to an object map to enable per-item security rules. `codesObjToArray`/`codesArrayToObj` introduced. `cd:sessionLog` converted to a push-key object for append-without-read-access.

### v2.2.1 — CodeManage
Multi-select checkboxes, remove-selected, remove-all, per-code claimed toggle. Became the reference pattern for the Giveaway prize pool.

### v2.2.2 — Babel parse fix
"Unexpected digit after hash token" from `c.purple + "1a"` inside a JSX ternary. Fixed by precomputing concatenated color+hex values before JSX. This pattern recurs.

### v2.2.3 — session-resume fix
`CodeDropApp` screen state now derives from whether `cd:session` exists; guards `startSession()` against overwriting a live session.

### v2.2.4 — critical claim-flow fix
The claim flow had been silently failing on every write since the v2.2 rules went live, while showing a success screen anyway. Two root causes: two separate `.set()` calls each failing the final-state rule check, and full-node overwrites of parents the rules don't grant. Fixed with atomic `FB.update()` to exact child paths and a "claimerror" stage.

### v2.2.5 — hooks-order fix
Two `useState` calls placed after early returns violated the Rules of Hooks (blank page, no console errors). Moved all hooks to the top.

### v2.2.6 — diagnostics system
Added ErrorBoundary, CrashScreen, DiagnosticsPanel, reportIssue/useDiagnostics, and global error/rejection listeners.

### v2.2.7 — emoji button sizing
Introduced the `Icon` SVG component to replace emoji UI icons that ballooned on Windows/Edge.

### v2.3.0 — Giveaway feature
Prize pool, QR self-entry, manual entry, slot-machine draw, atomic winner confirmation, history with CSV. Code Drop was field-confirmed; Giveaway was built but not yet field-tested.

### v2.5.0 — prize types, anti-refresh, sequential/expiring codes
Four prize types; the one-code-per-device refresh exploit fixed (read `cd:claims/${fp}` directly); `order` and `expiresAt` on codes with oldest-first selection; CSV import; date-range history export.

### v2.5.1 — concurrency hardening
`FB.transact` plus `claimCodeNode`, `registerClaim`, `incrementCounter`/`decrementCounter`. Fixed dropped increments, spurious loser-gets-error under load, undo-erasing-concurrent-claims, and an O(n) win-listener rescoped to per-entrant.

### v2.6.0 — reward labels
Human-readable `reward` field on codes, per-batch or per-code, shown on reveal screens. CSV extended to `code,expiresAt,reward`.

### v2.6.1 — transaction fix and emoji replacement
Fixed `claimCodeNode` aborting on Firebase's initial null-guess pass (every claim failing silently). Replaced remaining host-UI decorative emoji with SVGs; added image onError fallbacks to BrandingSettings.

### v2.7.0 — Meetup Stats
Host-only RSVP/check-in aggregation from Campfire via Cloudflare Worker proxy, based on a 23-page API handoff. Privacy-stripped caching.

### v2.10.0 / v2.10.1 — (blank page incident and the Babel pin)
A production blank page traced to an unpinned Babel Standalone CDN reference serving an automatic-runtime build. Fixed permanently by pinning `@7.29.7`, adding `data-presets="react"`, and the `/** @jsxRuntime classic */` pragma.

### v2.11.0 / v2.11.1 — session-aware landing page
AttendeeHome now watches `cd:session`/`gw:session` and shows only tiles for running tools, or a community landing between events. v2.11.1 fixed tiles routing unauthenticated attendees through the host gate; they now navigate directly to the claim/join URL. This release also established the rule that every distinct delivery bumps the patch number even if the prior one was never deployed.

### v2.12.0 — Campfire event association
`findClosestEvent` suggests the nearest cached event within 12 hours; `eventId`/`eventName` stored on the session, carried into history and CSV exports. Labeling only; cross-referencing attendance deferred to Phase 2.

### v2.12.1 — fingerprint collision incident
Attendees on the same phone model were recognized as the same person. The deterministic hardware-trait hash was identifying phone model, not person. Rewritten to a random `crypto.randomUUID()` stored in `ggpogo_client_id_v1`, with a storage-availability fallback. Function name and return type unchanged so no call sites or rules needed edits.

### v2.12.2 — on-page version footer
Low-opacity APP_VERSION tag, bottom-left. APP_VERSION must now be bumped to match the filename on every release — a permanent checklist step.

### v2.12.3 — bonus entries and entry-order numbers
`#N` order badges on the entrant list; weighted bonus entries via a new `extraEntries` field and `buildWeightedPool`.

### v2.12.4 / v2.12.5 — UX improvements (with a blank-page fix)
v2.12.4 shipped a blank-page bug; v2.12.5 fixed it and carried the improvements: bonus minus button, inline confirm dialogs replacing native `confirm()`, Start button promoted above collapsible setup panels, downplayed Skip buttons, session-code explanations to attendees, live entrant count on the waiting screen, last-session summaries on dashboard cards.

### v2.12.6 / v2.12.7 — mobile date-input fixes
`box-sizing: border-box` and `min-width: 0`, then a full fix with `-webkit-appearance: none` on date inputs and a narrow-screen stacking class for paired From/To rows.

### v2.12.8 — host login emoji fix
Replaced the oversized lock emoji on the host login screen with the logo mark.

### v2.12.9 to v2.12.12 — community auth foundation
Google sign-in, age gate, guest mode and banner, sign-in chooser, `/users/{uid}` profiles, `/roles/hosts/{uid}` lookup, `checkHostRole`, `ensureCommunityProfile`, initial UUID-to-UID migration. Removed the old email/password HostLogin. Worked through a sequence of bugs: components nested inside StatusPill from a bad insertion, orphaned function bodies, `signInWithRedirect` failing without Firebase Hosting (switched to `signInWithPopup`), and rules blocking the new paths.

### v2.12.13 — optional Google sign-in inside QR flows (Nyx/ChatGPT)
`OptionalProfileSignInCard`; auth props threaded into CodeClaim/GiveawayClaim; URL parsing split from auth listening; age gate moved ahead of QR routing; `uid`/`entryMode` on log and entrant records; activity writes under `/users/{uid}/activity/`; risky JSX `&&` routing replaced with precomputed `show*` booleans.

### v2.12.14 — QR-flow polish and privacy-conscious copy (Nyx/ChatGPT)
Trimmed QR copy; reframed sign-in as a private profile; renamed to "Public trainer name"; signed-in users can claim Code Drop without a public name; ticket-number option for anonymous giveaway entry; no email shown in QR flow; compact privacy-policy link; `loadSavedProfileTrainerName`; client-ID linking moved to `/users/{uid}/linkedClientIds/`; diagnostics host-gated.

### v2.12.15 — Firebase US-region migration
New project `ggpogo-tools-us` in us-central1 to cut ~150-200ms Belgium latency to ~40-50ms. Full JSON export/import, re-established Google sign-in, rules, and host role. Config updated; no code-logic changes. Old `ggpogo-tools` retained dormant as backup. Note: Firebase Auth UIDs are project-scoped, so all UIDs reset (practical impact zero, since only the admin had signed in).

### v2.12.16 — trainer name chooser
`TrainerNameChooser` overlay shown once after first sign-in when the profile has no trainer name. Skippable per session, blank input, editable later. Saves to `/users/{uid}/trainerName` and `ggpogo_trainer_name`. Render order: age gate, QR routes, auth loading, then the chooser, then home — so QR claim flows are never interrupted. This delivery also folded in the v2.12.15 US config (the prior working source predated it).

### v2.12.17 — privacy policy links
Added `/privacy-policy/` links to AgeGate, TrainerNameChooser, and the AttendeeHome footer, joining the existing QR-card link (four total).

### v2.12.18 — claim sort order and session-specific count
Added `claimedAt` timestamps to claims (written on claim, cleared on undo/unclaim, set on manual mark), parsed and persisted in the code helpers. "Recently claimed" now sorts newest-first. The live screen's claimed tile shows the session-specific count labeled "THIS SESSION"; the splash page keeps the all-time total.

### v2.12.19 — check-in history (My Activity)
`ActivityHistory` view reading `/users/{uid}/activity/codeClaims` and `giveawayEntries`, merged and grouped by date, newest first. Code entries show the code, reward, and meetup name; giveaway entries show the meetup name. A "My Activity" button appears on AttendeeHome for signed-in users. Both `recordProfileActivity` calls now include `eventName` from the session, so future records show the meetup.

### v2.12.20 — activity emoji sizing
Constrained the My Activity emoji icons (empty-state and timeline rows) with reduced font sizes, `lineHeight: 1`, and `overflow: hidden`, matching the project's icon discipline.

### v2.12.21 — Manual code overlay (host-side)
Added a "Manual" button to the Code Drop live session screen for handing a code to someone without a QR scan — claims the next unclaimed candidate the same way the attendee flow does (sequential, retry-on-conflict), then shows a full-screen overlay with the code, a redeem link, a scannable QR pointing at the store redemption page, copy/share buttons, and the reward label if one is set. Registers under a synthetic `manual_<timestamp>` key so it can still be found and removed by undo. Also renamed the End Session button's label from "End Session" to "End" and its in-progress state from "Ending…" to "Ending...".

### v2.12.22 — per-event code/prize stats in Meetup Stats
Cross-referenced Code Drop and Giveaway session history against Campfire events for the first time. New `buildEventCountMap` helper sums claims (`cd:history`) or draws (`gw:history`) per `eventId`. This powers: a new "Last Event Stats" card (RSVPs, check-ins, codes distributed, prizes given, check-in rate) shown both on the Meetup Stats dashboard and the full stats screen; "Codes distributed" / "Prizes given" tiles added to the date-range summary; per-event code/prize counts added to the Top Events ranking tables; and two new columns ("Codes", "Prizes") added to the CSV export.

### v2.12.23 — rotating claim token, simplified claim/reveal pages, expiry-first redemption
Three changes, prompted by two unauthorized "Anonymous" claims traced to a static `?cd_claim=<sessionId>` link that never expired for the life of a session:
- **Rotating claim token:** `cd:session` gained `claimToken`/`prevClaimToken`/`claimTokenAt`. The host's live screen rotates the token every 60 seconds (one grace cycle so a scan right as the QR flips still works); both the QR/link and the attendee-home "event happening now" tile now embed it. A stale token lands on a new "Scan again" screen instead of succeeding. Fully anonymous-compatible — no auth requirement added. Enforced client-side in the claim page, matching the existing trust level of the session-ID check (not yet pushed into Firebase security rules).
- **Simplified claim and reveal pages:** claim page reduced to one optional name field and one button (blank name = anonymous by default, no separate anonymous action); sign-in demoted to a small link via a new `compact` mode on `OptionalProfileSignInCard`. Reveal page reduced to code + reward, redeem button, copy/share, and one collapsed account-warning line; the "show this session code to the host to verify" block was cut, since the rotating token now covers that.
- **Expiry-first redemption:** new shared `byClaimPriority` comparator (soonest-`expiresAt`-first, `order` as tiebreaker) applied to all three real claim paths (attendee claim, host manual claim, giveaway code-prize draw) — previously all three claimed strictly in entry order regardless of expiration, so a batch added later but expiring sooner could sit unused behind an earlier, longer-lived batch.

### v2.12.24 — sortable Manage Codes table, "Added" tracking, bulk add on Manage Codes
- **Sortable columns:** Code, Status, Expires, and Added headers on Manage Codes are now clickable (click to sort, click again to flip direction), via a new `SortableHeader` component. Display-order-only — never affects `byClaimPriority`/redemption order.
- **"Added" tracking:** new `addedAt` field recorded on every code-creation path going forward (single add, line-paste batch, CSV batch, and the new Manage Codes bulk-add). One timestamp per batch, not per line. Threaded through `codesObjToArray`/`codesArrayToObj` so it survives every round-trip (delete-selected, clear-claimed, clear-expired, giveaway draw), not just the creation writes. Codes added before this version show as `—`; no backfill, since the only historical record (`cd:history`) only covers already-claimed codes and would produce an inconsistent mix of real and blank dates.
- **Bulk add on Manage Codes:** ported the paste-list and CSV-mode UI from the Code Drop setup screen directly into Manage Codes (same dedup logic, same `code,expiresAt,reward` CSV format), closing the gap where bulk import was only available from the Code Drop dashboard.

### v2.13.0 — Passport: self check-in, milestone and named event badges
Third first-class tool alongside Code Drop and Giveaway, with its own independent session lifecycle (`pp:session`, `pp:checkInLog`, `pp:history` — a host can run check-in without necessarily running Code Drop or Giveaway that day).

- **Self check-in:** signed-in attendees see a "Check in" button, enabled only when `navigator.geolocation` confirms they're within 600m (`CHECKIN_RADIUS_METERS`, Haversine via `distanceMeters`) of the session's coordinates. Default location is Garden Grove Park (`DEFAULT_EVENT_LOCATION`, 9301 Westminster Blvd — 33.7620, -117.9672), host-overridable per session. Denied/failed geolocation shows "Trouble checking in?" instead of a disabled button.
- **Host-manual fallback:** since the host's device never has the attendee's uid (no by-name user lookup exists), "manually check someone in" is fulfilled via a shareable link (`?pp_checkin={sessionId}`) the host copies and hands to the attendee, who completes their own check-in on their own device with their own uid via the new `PassportManualCheckIn` component — sign-in required, geofence skipped (host-vouched instead). A same-device name-only "note" option also exists for the host's own record but does NOT credit any passport on its own — flagged clearly in-UI to avoid the false impression that it does.
- **Named badges:** automatic for Community day and Special events (`EVENT_TYPES[].alwaysNamed`); toggle-enabled per type for Raid hour / Custom via the new Passport Settings screen (`settings:passport.badgeTypesEnabled`). Badge id is derived from the session id (`named-{session.id}`), not the event name text, so two sessions with identical names are always two distinct badges, and a badge already earned is a permanent snapshot (label/icon/eventType/earnedAt) independent of the source session surviving.
- **Badge icon auto-detect:** `guessPokemonNameFromEventName` best-effort parses a Pokemon name from the event name text (splits on known event-type keywords, rejects multi-word leads to avoid false positives like "Garden Grove" from "Garden Grove Raid Hour"). Resolves to `raw.githubusercontent.com/ggpogo/ggpogo-pokemon-icons/main/{name}.png` via `pokemonIconUrl`. Host sees a live preview before starting the session and can override with a custom image URL; falls back to the GGPoGo logo (`DEFAULT_BADGE_ICON`) on any load failure or unmatched name. `ggpogo-pokemon-icons` repo created or connected as the source-of-truth image library (empty at launch — see "on the horizon" in the website handoff for backfill status, hosted on GitHub rather than Google Drive/OneDrive since those services don't produce reliable direct-hotlink URLs for this use case).
- **Milestone badges:** unsplit by event type, based on distinct check-in count. Thresholds configurable in Passport Settings (`settings:passport.milestoneThresholds`, default `[1,5,10,25]`), not hardcoded.
- **My Passport / Public Passport:** private by default; opt-in `shareable` flag (`users/{uid}/passport/shareable`) generates a `?passport={uid}` link, rendered by the new no-login `PublicPassport` component (trainer name + badges only — never email or real name). Both private and public views share one `PassportBadgeDisplay` component so they can't visually drift apart. Named badges grouped and filterable by event type on both views.
- **Passport Settings:** new host-only screen, kept separate from Branding Settings since these are feature/behavior toggles, not visual identity.
- **Firebase rules:** four new top-level paths (`pp:session`, `pp:checkInLog`, `pp:history`, `settings:passport`, all `auth != null` matching the existing `cd:`/`gw:` host-path pattern) plus one new *kind* of rule — a public-read carve-out into `users/{uid}/passport/badges` and `.../checkIns`, gated on that same user's own `shareable` flag being `true`. Everything else under `users/{uid}/passport/*` (including `shareable` itself for writes) stays covered by the pre-existing self-uid-only `users/{uid}` rule.
- **Post-delivery correction:** the first delivered build had one raw `&&` inside a JSX checkbox attribute (`checked={badgeEnabled && typeToggledOn}`) that survived a pre-delivery grep because the check only flagged the classic `{cond && <jsx>}` conditional-render shape as risky. It shipped, WordPress's Custom HTML block sanitizer corrupted it to `&#038;&#038;` on save (a known, long-standing Gutenberg behavior — see WordPress core ticket #34698 and multiple open Gutenberg issues, not the older `wptexturize` text-node bug, which was already fixed WP 4.4+), and the page failed to load with `Uncaught SyntaxError: Unexpected digit after hash token`. Fixed by rewriting all 8 occurrences introduced by this delivery as nested `if`/ternary equivalents and re-verifying by literal `&&` count against the whole script block (now zero), not by classifying which shapes "look" dangerous. This is now a standing pre-delivery check, not a one-time fix.

### v2.13.1 — dropdown arrow styling, Campfire event picker for Passport, event-type auto-suggest
- Added `padding-right`, a custom SVG chevron, and `appearance: none` to all `<select>` elements (attempted fix for a text-clipping report — see v2.13.2/v2.13.3, this did not fully resolve it).
- Passport's session-start "Event name" field replaced with the same Campfire event dropdown Code Drop/Giveaway already use (`stats:cache.events`, defaulting via `findClosestEvent`), plus a "Type a name instead…" fallback for unsynced events. New `guessEventTypeFromName` matches the selected event's title against Community day / Raid hour / Special-event keywords and pre-selects Event type; stops overriding once the host touches that dropdown directly (`typeManuallySet`).
- One raw `&&` was introduced and caught by the (now-standing) pre-delivery zero-`&&` check before delivery, in `selectCampfireEvent`'s type-guess guard — fixed the same way as the v2.13.0 correction.

### v2.13.2 — default-event and badge-icon-crop fixes
- **Wrong default event:** `findClosestEvent` (built for Code Drop/Giveaway's "link to the event happening right now" case) only matches within a 12-hour window of the current time — with no events that close, it always returned `null`, so Passport's dropdown silently fell back to whatever rendered last rather than the next upcoming event. Added a separate `findNextUpcomingEvent` helper (soonest future event, no time cap) for Passport specifically; also sorted the dropdown's own option list soonest-first.
- **Badge icon not filling the circle:** both badge icon renders (session-start preview, `PassportBadgeDisplay`'s earned-badge grid) used a smaller fixed-size `object-fit: contain` image centered inside a larger circle, leaving visible padding. Changed to `object-fit: cover` at 100% of the circle's dimensions per explicit request (crop to fill, rather than pad to fit) — applies to both the GGPoGo logo default and future Pokemon sprites.

### v2.13.3 — dropdown text clipping (still unresolved — see note)
Two attempted fixes for the same report (`<select>` text visually clipped top/bottom) before finally inspecting DevTools directly:
- v2.13.1 attempt: added `line-height: 1.3` and split `padding` into top/bottom, theorizing a line-height/font-metric mismatch. Did not fix it.
- v2.13.3 attempt: DevTools Computed panel showed the actual box was 420×40px with 12px+12px vertical padding already consuming 24px, leaving only 16px for 15px text — reduced padding to 10px top/bottom and added `min-height: 46px`. **Reported by the user as still not fixed after this change**, meaning the height-math theory was also wrong, or something else is overriding these rules at render time. DevTools also showed `-webkit-appearance: none` rendered struck-through (not applying) in the Computed panel for this element, which may or may not be related.
- **Not yet resolved.** Handed off for a second diagnostic pass rather than a third guess. Next step should probably be checking actual rendered (not just declared) `font-size`/`height` on the live element post-WordPress-render, and checking whether some other rule elsewhere in the file (or a WordPress/theme-level style) is overriding `#ggpogo-event-tools-root select` with higher specificity or later source order.


### v2.13.4 — Passport dropdown clipping fix
Resolved the Passport session-start dropdown text clipping that remained after the v2.13.1 and v2.13.3 attempts.

- **Root cause confirmed by behavior:** padding/line-height tuning alone was not enough for the native `<select>` controls. The rendered dropdown continued clipping text even after reducing vertical padding and adding `min-height`, so the issue was treated as a native-control sizing problem rather than another font-metric/padding tweak.
- **Global select fix:** changed the shared `#ggpogo-event-tools-root select` rule to use an explicit `height: 48px` / `min-height: 48px`, removed vertical padding with `padding: 0 42px 0 14px`, reset `line-height: normal`, kept the custom chevron, and added `background-color`, `display: block`, `overflow: visible`, `white-space: nowrap`, and `text-overflow: ellipsis` to make the selected text render cleanly.
- **Passport-specific hardening:** applied the same fixed-height/padding/line-height values directly to the two Passport setup dropdowns (`Event` and `Event type`) as inline styles, reducing the chance that WordPress/theme CSS or browser-native select styling could reintroduce the clipping on the affected controls.
- **Version/checklist:** bumped `APP_VERSION` from `v2.13.3` to `v2.13.4` and re-verified the standing WordPress safety check: zero raw `&&` occurrences in the delivered HTML.

### v2.13.6 — code claims earn Passport badges; bright login CTA on claim page
Signed-in Code Drop claims now feed the same shared Passport milestone counter as check-ins and can award a session's named badge (new "Passport Badge" config on Code Drop's Session Settings), and the claim page's sign-in prompt was promoted to a full-width bright button ("Log in to earn a badge!") using the Icon SVG system instead of a raw emoji, which had rendered oversized on some browsers.

### v2.13.7 — giveaway winner-redraw fix, claim timers, and copyable winner announcements
Fixed a race condition that let a double-tap or a second host device confirm the same entrant as a winner twice while still showing them in the pool; `confirmWinner`/`reroll`/`draw` are now busy-guarded and re-check the entrant's live Firebase state before committing. Winners are now sorted to the bottom of the entrant list and marked with the prize and time they won in giveaway history. Hosts can set an optional prize claim timer (Unlimited/5/10/15/30 min) at session start, shown to winners on the "You won!" screen. Added a "Copy announcement" button that builds a ready-to-post "@name you won X! See the host to receive the prize!" text block. Ending a giveaway now requires confirmation. Login CTAs across Code Drop, Giveaway, and Passport were brightened and trimmed to reduce word count while keeping the "why sign in" reasoning visible.

### v2.14.0 — drawing time/location, "on my way" acknowledgment, and win-status visibility (no push notifications yet)
**Versioning note:** starting with this release, the version number follows MAJOR.MINOR.PATCH — MINOR bumps for feature additions (like this round), PATCH bumps for bug fixes and small tweaks. Previously every delivery bumped the last digit regardless of size; v2.13.8 is retired in favor of v2.14.0 for that reason.
With push notifications still scoped as a future project, this round focuses on non-push ways to make sure entrants notice they've won. Hosts can now set a drawing time and drawing location (manual entry or a reusable saved-locations list with name + lat/long) once per giveaway session; both appear in a compact alert box shown to entrants on the "You're entered!" and "You won!" screens, alongside a reminder to keep the tab open or sign in. Winners get a two-way "I'm on my way" button — tapping it shows a live checkmark next to their name on the host's screen, not just a static note. A signed-in entrant's My Activity history now shows "Claimed [prize] @ [time]" for confirmed winners or "Picked as winner @ [time], did not claim" for entrants who were drawn and then re-rolled, instead of a generic "Giveaway Entry" label. Entrants whose tab loses focus after winning get a flashing tab title and a vibration pulse (best-effort, silently no-ops where unsupported). Entrants can also copy a direct link back to their claim page in case they navigate away.

### v2.14.1 — pre-delivery checklist fixes (no functional changes)
The `/predeliver` skill flagged 4 raw `&&` and 3 raw `@` occurrences introduced by v2.14.0's My Activity labels, `DrawingInfoAlert`, and the reroll/`buildAnnouncement` logic — all pre-existing sanitizer traps that had slipped past manual review. Fixed by Eric's stated preference (nested `if`/intermediate boolean variables over ternary `&&`, plus a leading changelog note in the delivered HTML pointing readers to this file):
- My Activity's claimed/picked-not-claimed item labels: replaced the `item.type === "giveaway" && item.status === ...` ternary conditions with `isClaimedGiveaway`/`isPickedNotClaimed` variables computed via nested `if`, and encoded the two raw `@` in the "Claimed [prize] @ [time]" / "Picked as winner @ [time]" JSX text as the `\u0040` escape.
- `DrawingInfoAlert`'s time/location separator: replaced `hasTime && hasLocation` with a `hasTimeAndLocation` variable computed via nested `if`.
- `reroll`'s outgoing-entrant activity patch: replaced the triple-`&&` guard (`outgoing && outgoing.uid && outgoing.activityRecordId`) with nested `if` statements.
- `buildAnnouncement`'s "@name you won X!" template literal: encoded the leading raw `@` as the `\u0040` escape.

Also established an in-file changelog header (HTML comment at the top of the delivered file) summarizing only the current version's changes, per the project's delivery-format convention — this is the first delivery to carry one.

### v2.14.2 — critical fix: v2.14.1 broke the live page (blank screen)
v2.14.1's My Activity item rewrite converted the `group.items.map((item, i) => (...))` callback from an implicit-return arrow function to a block body (`=> { ...; return (...); }`) so the new `isClaimedGiveaway`/`isPickedNotClaimed` variables could be computed ahead of the JSX — but the callback's closing `))}` was never updated to match the new shape (it needed `);\n})}` instead). That left a genuine JS syntax error in the delivered file: Babel Standalone couldn't parse the script block, so the entire app failed silently and the live page rendered blank after v2.14.1 was pasted in.

Fixed by closing the `return (...)` and the arrow function body correctly. Verified this time by actually running the delivered script block through a local Babel transform (`@babel/preset-react`, classic runtime) rather than relying solely on `/predeliver`'s grep-based checks, which caught the sanitizer traps in v2.14.1 but have no way to catch a plain syntax error like this one.

**Process gap identified:** none of `/predeliver`'s 9 checks verify the file actually parses — they're all pattern-matching against known WordPress-sanitizer/Babel-CDN failure modes, not general JS/JSX validity. A local Babel transform sanity-check (accepting the known caveat that it can't catch CDN version drift, per `CLAUDE.md`) should be added as a mandatory step whenever a delivery involves structural code changes (not just cosmetic/text edits).

### v2.14.3 — performance: deferred CDN scripts, font preconnect
Prompted by a concern that the page may be loading slowly on lower-spec devices/connections. Measured every CDN asset's real size: `@babel/standalone@7.29.7` (babel.min.js) is **3.07MB** — the single largest thing on the page, bigger than the site's bg-wave.png background image (1.86MB) that was also flagged this session. None of the 6 CDN `<script>` tags (React, ReactDOM, Babel Standalone, Firebase app/database/auth) had `defer`, so the browser was blocking HTML parsing on each one sequentially.

- Added `defer` to all 6 CDN script tags.
- Added `<link rel="preconnect">` for `fonts.googleapis.com` and `fonts.gstatic.com`.
- No functional changes. Verified script execution order is preserved (React, ReactDOM, and all three Firebase globals are present before the app's `text/babel` code runs) via a headless-browser test rather than assuming defer semantics would "just work" — this project has already had one blank-page incident this session from an unverified assumption about script behavior.

**Considered and explicitly deferred (not implemented):** pre-compiling the JSX to plain JS to drop `@babel/standalone` entirely (the single biggest lever — 3.07MB plus the in-browser transpile cost) and switching Firebase to its modular SDK. The Firebase idea was tested and rejected: fetched the modular builds directly and they are the *same size or larger* than the compat builds already in use when loaded via plain `<script>` tags with no bundler to tree-shake them — not worth the churn. The Babel pre-compile idea remains the highest-impact option on the table but requires a real workflow change (this project is deliberately "no build pipeline" per `CLAUDE.md`); revisit if/when that tradeoff is worth making.

**Separately (not a code change):** `bg-wave.png`, the shared `.gg-page-header` background texture used across Home/Events/Resources/Event Tools/Map (in `ggpogo-site-styles.css`), was found to be 1.86MB despite rendering at 14% opacity. Recompressed to a 9.3KB WebP (99.5% smaller, visually identical at that opacity) for upload to the WordPress Media Library — see the site-styles changelog for the corresponding CSS change (Event Tools now also opts out of this background layer entirely, independent of the site-wide recompression).

### v2.14.4 — sign-in button copy: claim-specific instead of badge language
Eric flagged that "Log in to earn a badge!" on the Code Drop/Giveaway QR sign-in card (`OptionalProfileSignInCard`) is Passport-page language shown to an audience with zero Passport context — a stranger who just scanned a reward-claim or giveaway QR code at a meetup has no idea what a "badge" is, so the copy promised a benefit that meant nothing to them.

Button text in both the compact and full variants of `OptionalProfileSignInCard` is now derived from the component's existing `flow` prop rather than hardcoded: "Sign in to save this claim" when `flow === "code"` (Code Drop), "Sign in to save this entry" otherwise (Giveaway). The two Passport check-in gates (`PassportCheckIn` and its manual-check-in counterpart) keep the original "Log in to earn a badge!" copy unchanged, since that audience is already on the Passport surface and the badge framing is accurate there. The guest-mode banner's inline sign-in link was also reworded from "...anytime to start tracking" to "...to save your history and badges" so it names the payoff instead of just inviting action.

No functional or logic changes beyond the new `signInLabel` derivation (a ternary on the existing `flow` prop, matching the project's existing `flowLabel` pattern one line above it). Main community sign-in chooser button ("Sign in with Google") and its accompanying copy were left as-is — that screen isn't tied to a specific claim/entry/badge context, so generic phrasing is still the right fit there.

### v2.15.0 — Calendar Sync panel (new host-only feature)
**Sourcing note:** this entry was reconstructed from the in-file changelog header of the delivered v2.15.0 build (no separate delivery-notes doc existed for it), during the v2.16.0 session below when a version-numbering collision surfaced this gap.

New "Calendar Sync" tile on the host dashboard's Quick links (now a 2x2 grid) opens a panel for the GGPoGo Events Google Calendar automation, backed by a separate Cloudflare Worker (`ggpogo-calendar-sync-worker.js`):
- Sync now: triggers the Worker's on-demand sync endpoint directly from the page and shows the result inline once it returns.
- Last run / past runs: reads `calendarSync:lastRun` and `calendarSync:runs` from Firebase, so results show up from any run — manual or a future scheduled one — not just the one this page personally triggered. Surfaces added/updated/unchanged counts, per-event errors, events flagged for manual review (never auto-deleted), and cross-check notes.
- Settings: inclusion keywords, on/off toggles for the Dittobase and GO Hub cross-checks, and the default event location, all saved to `settings:calendarSync` for the Worker to read before its next run.

New Firebase paths added in this delivery (see `firebase-database-rules.json`): `settings:calendarSync` (public read, host write, matching the existing `settings:*` pattern), `calendarSync:lastRun` and `calendarSync:runs` (host-only read; write is currently open since the Worker has no Firebase Auth identity of its own — see that file's notes).

`CALENDAR_SYNC_WORKER_URL` and `CALENDAR_SYNC_KEY` (near the `CalendarSyncSettings` component) are placeholders — fill in the Worker's deployed URL and its `SYNC_TRIGGER_KEY` secret before this screen's Sync now button will work.

### v2.16.0 — Giveaway: mark a pulled winner as a No-Show
Eric wanted a way to mark a pulled giveaway winner as a no-show so they get removed and can't be pulled again, "for the same prize and/or session" — scope clarified via `AskUserQuestion` before any code was written (this project's "scope before code" convention). Two decisions came back: exclusion scope is a **per-incident host choice** ("Just this prize" vs. "Whole session"), not a fixed setting; and a no-show entrant **stays visible in the Entrants list, tagged "NO SHOW", with an undo option**, rather than disappearing.

Drawing a winner now offers a "No-Show" button next to Re-roll. Unlike Re-roll (just re-spins, the outgoing entrant stays fully eligible for everything), No-Show permanently marks them so they can't be pulled again — the host picks, per incident, whether that's just for the prize they no-showed on or for the rest of the whole session. No-shows stay visible in the Entrants list (tagged NO SHOW, or a small OUT ×N count for a prize-only mark) with an undo button in case of a mis-tap.

Data model: three new fields on `gw:entrants/{id}` — `noShow` (bool, whole-session exclusion), `noShowAt` (timestamp), `noShowPrizeIds` (object map keyed by prize id, per-prize exclusion). `entrantsObjToArray` extended to whitelist all three through (this function drops any unlisted field from local state even though Firebase persists it — the same class of gotcha that hit `onMyWay` in v2.13.8). No Firebase rules change needed: the `gw:entrants/{entrantId}` shape-validation rule only applies to an attendee's own self-entry write at creation, and host-driven `FB.update` on existing paths already covers `wonPrize`/`onMyWay`/`extraEntries` the same way — confirmed by reading the live `firebase-database-rules.json` directly during this session rather than relying on the documented precedent alone.

**Versioning note:** this feature was first delivered as "v2.15.0" against a stale project-doc snapshot of `event-tools.html` (dated 2026-07-23, `APP_VERSION v2.14.3`) that predated both v2.14.4 and the real v2.15.0 (Calendar Sync) shipping directly to this repo. The collision was caught before either delivery reached WordPress, once Eric connected this folder and the real file's `APP_VERSION` was checked directly. The feature was rebased onto the real current file and re-delivered under this non-colliding version number; see the engineering breakdown's "Session: 2026-09-05" entries for the full account.

### v2.17.0 — Giveaway: add a prize mid-session
Hosts can now add a prize while a giveaway is live, without leaving the drawing screen. An "Add prize" link next to "Drawing for" opens the same prize form used during setup (type, name, description, quantity) right there in the live session; the new prize appears in the picker immediately since `gw:prizes` is already tracked separately from `gw:session` and reactively watched by the live screen.

This formalizes something that was already technically possible but unsupported: leaving the live session screen (`onExit`) never touched `gw:session` in Firebase, so backing out to the dashboard's Setup accordion, adding a prize, and resuming already worked — it just wasn't a designed or discoverable live-session action, and invited mistakes mid-event. No data model or Firebase rules changes; this is UI-only, reusing `GiveawayApp`'s existing `addPrize` field set as a local copy inside `GiveawaySession`.

### v2.18.0 — Gacha: a new spin-for-a-prize tool
A third attendee-facing tool alongside Code Drop and Giveaway, with its own independent session (`gc:session`) so all three can run at the same meetup without competing for one screen or one QR code. Attendees scan, give a name, and spin once per device. **Every spin wins something** — the randomness is which prize, not whether you get one — which was Eric's explicit design call, so there is no losing state to build or explain.

**Prize pool.** Two prize types, matching the only two handoff paths that actually differ:
- **Code** — pulls a code from the shared `cd:codes` Code Drop stash via the existing `claimCodeNode` transaction and reveals it on the winner's phone with a Redeem button, same as a Code Drop claim. Works whether or not a Code Drop session is running (the public claim rule only blocks while a Code Drop session is explicitly *paused*).
- **Physical** — pins, stickers, code cards. The winner is told to see a host, and the win sits on the host's "hand these out" queue until they tap to confirm.

Each prize carries a quantity that depletes and a relative **weight**. Weights are not percentages: the setup screen converts them to real percentages live and re-normalises as prizes sell out, so a host can eyeball "sticker 70%, pin 10%, raid pass 20%" without doing arithmetic. A "Refill all" control resets every prize to its configured quantity for the next meetup without rebuilding the pool.

**One spin per device per session**, enforced exactly the way Code Drop enforces one code per device: a write-once `gc:spins/{fp}` anchor, read directly at its own child path rather than through the host-only parent (the v2.5.0 refresh-exploit lesson). A refresh or a second scan re-shows the prize already won, looking the code value back up from the publicly-readable code pool.

**Concurrency.** Stock is taken with a transaction on `gc:prizes/{id}/remaining`, following `claimCodeNode`'s contract including its null-on-first-call caveat. Losing a race for a prize's last unit is not an error: the caller drops that prize and re-picks from what's left, so a collision reads to the attendee as "you got something else." If a code prize is won while the code stash is dry, the spin still stands — it degrades into a see-the-host handoff flagged for the host as needing a code, rather than swallowing the stock unit that was already taken.

**Host screens.** Dashboard status card and a Gacha tile on the Event Day Dashboard; setup with the live-odds pool view; a live session screen with QR, spin count, prizes left, the pending-handoff queue, a recent-spins feed, pause/resume, and end-with-history; and a Past gachas screen with CSV export. Gacha history is also folded into "Export everything."

**Landing page.** `AttendeeHome` now shows a Gacha tile alongside Code Drop and Giveaway whenever a session is live, so a single QR pointed at the plain Event Tools URL covers everything running at once — no separate per-tool QR codes to juggle. Signed-in players get their spins in My Activity alongside code claims and giveaway entries, and a spin counts toward the shared Passport milestone track the same way a code claim does.

**REQUIRES A FIREBASE RULES UPDATE.** New paths `gc:session`, `gc:prizes`, `gc:spins`, `gc:log` and `gc:history` need the rules in the companion `firebase-database-rules.json` published before this ships, or every spin fails with `PERMISSION_DENIED`. The two notable rules: `gc:prizes/$id/remaining` accepts an unauthenticated write only as an exact minus-one step down from a positive number while a session is live and unpaused (mirroring `cd:session/claimedCount`'s +1-only rule), and `gc:spins/$fp` is public-readable per-child, host-readable in aggregate, and write-once.

### v2.18.1 — critical fix: signed-out visitors saw a landing page stuck on "Checking for active events…"
Reported immediately after the v2.18.0 deploy: an incognito visitor to the plain `/event-tools/` URL sat on "Checking for active events…" forever, while the host's own dashboard showed Giveaway, Gacha and Passport all live.

**Root cause, two faults compounding.** `AttendeeHome` holds a `loading` gate that stays true until all four of its session watchers have reported (`cd:session`, `gw:session`, `gc:session`, `pp:session`). `pp:session` was readable only by signed-in users, so a guest's listener was rejected — and `FB.watch`'s error handler logged the failure, reported it to diagnostics, and then never invoked its callback at all. That left the fourth watcher permanently unresolved and the gate permanently closed. Either fault alone was survivable; together they hung the page.

**Both fixed:**
- `FB.watch` now resolves a failed listen by calling back with `null` instead of going silent, so an unreadable path reads as an absent value rather than an unfinished read. No single denied path can freeze a screen again, on any surface, not just this one.
- `pp:session` is now publicly readable, matching `cd:session`, `gw:session` and `gc:session`. It holds the meetup name and check-in location, the same class of data `gw:session` already publishes (including drawing lat/lng). Check-in itself still requires sign-in and is unchanged; this only lets guests see that a Passport session is live.

**Why it surfaced now, having been latent since Passport shipped.** The only route to this screen is the plain `/event-tools/` URL with no query string. Per-tool QR codes deep-link straight to `?cd_claim=` / `?gw_join=`, which render the claim flows directly and never mount `AttendeeHome`. Every guest had been arriving by tool-specific QR, so nobody hit the landing page until v2.18.0's one-QR-for-everything workflow started deliberately sending people there.

**REQUIRES A FIREBASE RULES UPDATE** alongside this file: the `pp:session` read change above. The app-side fix alone stops the hang, but without the rules change guests still never see the Passport tile.

### v2.19.0 — correctness pass across every attendee screen
Prompted by watching real attendees hesitate at a live event. Every screen an attendee can reach was audited in three parallel passes, and the findings split into things that are actually broken (this release) and the experience rework (next). No structural change here, and **no Firebase rules change**.

**Code Drop is off the attendee landing page.** The tile didn't just link to the claim page, it attached the session's current claim token — so anyone opening the plain Event Tools URL during a live Code Drop could take a code with no host involvement. That defeats both the rotating-token design and Eric's actual process, which is presenting the QR to a specific person. The tile had been there a while but was only theoretically exploitable until v2.18.0 started deliberately sending people to that page. Code Drop is now QR-only and isn't advertised on the landing page at all: showing a tile people can't self-serve would recreate the confusion that screen exists to remove. `cd:session` is no longer watched there either, so a Code-Drop-only session can't light the page up with a heading and no tiles under it.

**A giveaway winner no longer loses their prize by reloading.** `check()` read the session first and bailed before ever looking at the entrant record, and ending a giveaway deletes `gw:entrants` outright — so a winner who backgrounded their phone and came back to a reloaded page got "Giveaway not found", losing the prize and, for a code prize, the redemption code itself. The only recovery was asking the host to dig it out of the history CSV. Wins are now also kept on the winner's own device (`ggpogo_won_prize`, keyed by session id so last week's win can't resurface) and re-shown afterwards, flagged as finished so the claim countdown and the "I'm on my way" button — which writes to a record that no longer exists — are replaced by a note.

**Dead ends closed.** Dismissing the guest banner used to render nothing, and since the full sign-in chooser is hidden in guest mode, that one tap on a ~12px × permanently removed the only remaining way to sign in on that device; it now leaves a quiet sign-in link. Gacha's error screen appeared *after* stock was spent and possibly a code claimed, yet named neither, so it now shows prize, player and session code for the host plus a retry. Gacha running out mid-spin said "Every prize has been won" immediately after promising everyone wins; that case now says what actually happened, and both empty states offer Check again since hosts can restock.

**Passport stops blaming the user for bad GPS.** The entire error callback was `() => setGeoState("denied")`, so the ordinary case at a park meetup — a phone that can't get a fix under tree cover, raising POSITION_UNAVAILABLE or TIMEOUT rather than PERMISSION_DENIED — told people to fix a permission they had already granted. Error codes are now told apart, status and distance sit permanently under the button instead of behind a "Trouble checking in?" tap, and a failed fix gets a retry.

**Milestone badges are stamps, not check-ins.** The counter behind them is incremented by code claims and gacha spins as well as check-ins, while the passport header counts only real check-ins — so a user could see "0 check-ins" directly above a lit-up "5 check-ins" badge. Milestones are now stamps, with a line saying what earns one. "named badge" is now "event badge", matching the section heading it counts.

**My Activity shows check-ins.** It was subtitled "Check-in History", read only code claims, giveaway entries and gacha spins, and never touched `passport/checkIns` — so someone who had checked in at five meetups read "No activity yet". Check-ins are now in the timeline, the subtitle and empty state say what the screen actually holds, and the Giveaway/Gacha icons are no longer swapped (a giveaway entry was stamped with the Gacha slot machine, a gacha spin with a party popper).

**Copy buttons work and say so.** All four attendee copy buttons called `navigator.clipboard` directly with no success state and no catch — and that call genuinely rejects on older iOS Safari and outside a secure context, so someone could walk away believing they held their prize code when the clipboard was untouched. A shared `CopyButton` now confirms the copy for two seconds and, on failure, says so and tells them to press and hold instead.

**Gacha's code reveal carries the wrong-account warning** that Code Drop and the Giveaway already had. All three hand out codes from the same stash, and redeeming against the wrong account burns the code permanently.

### v2.20.0 — one app instead of three
The experience rework the v2.19.0 audit set up. Attendee-facing only: no host screens touched, **no Firebase rules change**.

**Identity, asked once.** The landing page's "Continue as guest" collected a name into `ggpogo_guest_name` while all three claim flows prefilled from `ggpogo_trainer_name` — two stores that never spoke, so a guest typed their name at the door and got an empty name field on the very next screen. `setGuestName` now feeds both, and the door is the only place anyone types a name.

A name is now **required everywhere**. It previously fell back to "Anonymous" or, for signed-in users, "Signed-in Trainer" — which identifies nobody at a prize table, and several signed-in people leaving it blank put a run of identical rows on the host's hand-out queue. "Skip for now" is gone from the trainer-name chooser for the same reason. It is always a *chosen* name and never the Google account name: signing in hands the app a real full name, and that name gets read aloud at raffles, which is a disclosure nobody agreed to. `resolveDisplayName` resolves profile name → device name → nothing, and never touches `authUser.displayName`.

Once a name is known, every tool is one tap: a `PlayingAs` line ("Playing as AshK, change") replaces the form. The field still appears for anyone who arrived by QR without passing the landing page, which is the normal Code Drop route.

**Navigation.** Every attendee flow is now wrapped in `AttendeeShell`: a back link to the event list, and one-tap links to whatever else is running. None of the three claim screens previously had *any* navigation — once on the Giveaway URL the only ways out were editing the address bar or finding a QR to rescan, which is the direct cause of people stalling after entering. Code Drop is excluded from the cross-links, since it is host-presented and advertising it would recreate the same dead end elsewhere.

**Landing page.** Cut from nine stacked elements to four: logo, who you are, the live tiles, one quiet footer row. Gone are the email address, the sign-out link sitting at 11px, the two competing chips, the separate guest banner, the "There's an event happening now" line the tiles already say, and the standalone privacy line.

Tiles are now real `<button>`s with a pressed state and a focus ring, with the whole card as the target rather than the chevron reading as the only live part. They carry state — "You're entered", "You won a Lure Pin" — read from `gw:entrants` by fingerprint and `gc:spins/{fp}` directly, so the screen people keep returning to finally answers "what have I already done?". A paused tool now dims, shows a PAUSED chip and drops its accent, instead of changing one line of 12px text.

`ActivityHistory` and `MyPassport` are merged into **My stuff**, reached from a single footer link. They were two identical-looking chips for one idea, and the app was already confused about which held what. Both components gained an `embedded` prop and keep working standalone, so older links still resolve.

**Consistency.** One `NameField` with one label and one helper line, used by all three flows and the chooser. One sign-in sentence, replacing five variants that sold it as history, badges, passport progress, progress, and profile. Passport's two "Log in to earn a badge!" buttons now say "Sign in with Google" like everywhere else, and no longer promise a badge that is only awarded when the host enabled one. Gacha's handoff card carries the winner's name and session code, which the Giveaway teaches people a host may ask for. Matching win language ("You won!"), matching button casing, and the STEP 1 OF 2 pill is gone from the one tool that had it and had no step 2.

`GuestBanner` and `CommunitySignInChooser` were removed as dead code once the landing page's own identity gate replaced them.

### v2.21.0 — Gacha: the capsule animation
Replaces the gacha spin's text reel — prize names cycling in a dashed box every 90ms — with a capsule that drops in, shakes twice with a real beat between each, and bursts open in a scatter of three stars. Prototyped and iterated on as a standalone page before any of it touched the app.

**Timed to 1.49s end to end**, matching the 1500ms reel it replaces almost exactly. Two shakes rather than three is what buys that, and it was a deliberate trade: a better animation shouldn't slow down a queue at the prize table. Shaving time off each shake instead would have made them read as twitches. The pause after each shake is doing the real work — shaking continuously reads as a loading spinner, separated shakes read as a decision being made.

Beats: drop 280ms, settle 70, shake 280 + 90 pause, shake 280 + 90 pause, glow 180, pop 340 with the last 120 overlapping the prize landing. The drop phase is set in the same state batch as the stage so the capsule's first painted frame is already mid-drop; left to a 0ms timer it could paint once at rest first, which showed as a flicker.

**The stars** are inline SVG paths whose own stroke is round-joined and the same colour as the fill, so the stroke fattens each star and rounds all ten corners in one pass — a `clip-path` polygon can only cut hard points. Three of them at 34/27/22px, unevenly spaced and staggered on launch, because an even fan of five read as a mechanical starburst rather than something thrown. They spin as they fly and each drags a trail that stretches on the way out and shortens as it loses speed.

**Nothing about the result changed.** The prize is still drawn and committed to the database before any of this plays, so the animation only ever covers the wait and can never show something uncommitted. `finish()` still holds the reveal until the animation has actually played, so a fast connection doesn't skip it. Phase timers are collected in a ref and cleared both on unmount and on re-check, so a spin abandoned mid-sequence — someone navigating away, or tapping Check again — can't fire timers against a screen that has moved on.

Transforms and opacity only, no images and no library, which keeps it smooth on older phones. Honours `prefers-reduced-motion` by collapsing every duration to 1ms and cutting straight to the reveal. The label above the capsule now tracks the phase ("Here we go…", "Shaking…", "Almost…") instead of sitting on a static "SPINNING…" throughout.

**On the artwork:** this is a gachapon capsule, not a Poké Ball. The Poké Ball is Nintendo's design, so it isn't ours to draw — and a capsule arguably suits a tool called Gacha better anyway. The shake and pop are applied to the wrapper rather than the artwork, so dropping a different asset inside the capsule container inherits the whole animation unchanged.

### v2.21.1 — fix: the name field closing after one letter
Reported at the weekend meetups: on the Code Drop, Giveaway and Gacha claim screens, typing the first letter of a name made the field disappear and the phone keyboard close, and a lot of people ended up entered as "X", "g" or "O".

**Cause.** Since v2.20.0 each claim screen chose between the name field and the "Playing as" line with `knownName = !!name.trim()`, where `name` was the same state the field typed into. One keystroke made the name "known", React swapped `NameField` out for `PlayingAs`, the input unmounted and the keyboard went with it. The landing page never had the bug, because it types into a separate `draftName`; people who scanned a QR straight into a tool did.

**Fix.** Each of the three screens now keeps a separate `settled` name: whatever was saved on the device when the screen opened, or the signed-in profile's name if that loads later. Only `settled` decides whether "Playing as" shows, so typing can no longer change the layout. The late profile load checks the live field through a ref and leaves it alone if someone has already typed a usable name.

**Cleanup for people already affected.** A new `settledName()` treats any saved name under two characters as not set. Claim screens show the field again with the letter pre-filled; the landing page asks "What should we call you?" with it pre-filled; and a signed-in profile whose trainer name is a single character gets the pick-a-name screen on next load. Entries already recorded under one-letter names in past giveaway and gacha history are left as they are.

No Firebase rules change.

### v2.22.0 — Gacha: find a winner, restock one prize
Two host-side fixes from the weekend's meetups, both in the Gacha.

**Find a winner.** A winner who came back later to collect a physical prize could only be looked up in the history CSV: the live session's Recent spins list stops at 12, and past sessions show 8 spins each. The live session now has a Find a winner card above Hand these out, a case-insensitive name search across every spin in the session. Each match shows the prize, the time, and its status, with Done inline if it hasn't been handed over. Status reads differently by type, because code prizes are written as collected the moment they're won: "Code shown on their phone" for those, "Handed over" for physical prizes, and "Needs a code from you" for a code prize won while the stash was empty.

Past gachas get the same search across all sessions. Sessions without a match are hidden while searching and the CSV button steps aside. A match that was never collected has **Mark handed over**, which goes through `useConfirm` since it edits a closed record, then writes `collected` and `collectedAt` to `gc:history/{id}/spins/{index}`. Spins are stored as an array, so the index is the path.

**Restock one prize.** Every pool row now has Restock, which opens an inline field for a new remaining count, prefilled with the prize's total. The number typed becomes `remaining` outright. If it's above `quantity`, `quantity` is raised to match in the same update, since remaining can never exceed it; below the total, the total is left alone. 0 is allowed. Refill all stays as the shortcut for a full reset.

The pool rows were pulled out of `GachaApp` into a shared `GachaPrizeRow`, and the live session now renders a Prize stock card with the same rows (no remove button there), so topping up mid-event doesn't mean leaving the session. The "Everything's been won" notice now points at it. A stocked-out machine reopens on the attendee side as soon as they tap Check again.

New shared pieces: `SearchField`, `GachaPrizeRow`, `GachaWinnerRow`, and a `search` icon. All writes are host-side under paths already open to signed-in users, so no Firebase rules change.

### v2.23.0 — clearer wins, other live tools, smaller Google button
The last batch of fixes from the weekend's meetups, all display changes.

**Gacha win screen.** Winners were seeing a large "You won!" banner with the prize itself in 24px text under a grey YOUR PRIZE label, and walking up to the table unsure what they'd won. The banner shrinks to a small green "🎉 You won!" pill, and the prize gets a card coloured by type, matching the host's pool: orange with a gift icon and a "Physical prize" band, or purple with "Code prize". The name is 30px, the description sits under it, and for code prizes the code box moved inside the card. The "Show this screen to a host" box now names the prize ("They'll hand your Lure pin over"), so a host glancing at a phone knows what to give. A refresh still re-shows the same screen via `revealFromRecord`.

**Also running, attendees.** v2.20.0 already cross-linked the Giveaway and Gacha, but as small chips under ALSO HAPPENING NOW at the very bottom of `AttendeeShell`, below the fold on most phones. They now sit in a strip directly under "All events", one row per other live tool, each saying where this person stands there: "Giveaway · you're entered" or "tap to enter", "Gacha · you won Lure pin", "you haven't spun yet" or "paused for now". Status comes from the same `gw:entrants` fingerprint match and `gc:spins/{fp}` read the landing page uses, skipped for the tool you're already on. Sessions are watched live, so a tool started mid-visit appears without a refresh. Code Drop stays out, for the reason in v2.20.0.

**Also live, hosts.** New `HostLiveStrip`, rendered by `App` above the Code Drop, Giveaway, Gacha and Passport host screens. It shows an ALSO LIVE pill for every other running tool with a live count (codes left, entrants, spins, check-ins), greys the dot and adds "(paused)" when a session is paused, and switches tools with `setView`. Every tool already jumps to its live screen on load when a session exists, so a tap lands in the action. It sits above each tool's header, not below it as in the mockup, so it could be added once in `App` instead of in every screen.

**Smaller Google sign-in.** Sign-in was much less used than expected, and a full-width button made it look like the main action. New `GoogleSignInPill` (with a shared `GoogleMark`) is a small outlined pill with the Google mark. It replaces the blue button on the landing page's name card, whose copy now asks "Want your history and badges saved between meetups?", and both gold buttons in `OptionalProfileSignInCard`, which also drops the trophy icon. Passport check-in's buttons keep their full size on purpose: signing in is required there, so it's the only action on that card.

No Firebase rules change.

### v2.24.0 — Calendar Sync: pause the sync button
One safety change in the host-only Calendar Sync panel. No attendee-facing change.

**Why.** Running a sync would have *added duplicate events* to the GGPoGo Events calendar rather than updating it. `listManagedEvents()` finds events by `extendedProperties.private.managedBy = "ggpogo-calendar-sync"`, so the Worker only ever sees entries it created itself. Every event on the calendar had since been created by the separate scheduled-task pipeline, which sets no such property. A run would therefore have found an empty calendar, matched no `syncKey`, and inserted a second copy of every in-scope Leek Duck event beside the one already there. Checked against the live calendar on 2026-12-21: 13 upcoming events across the full 120-day window, none of them the Worker's. The two it did create in Aug 2026 had aged out of the lookahead.

**The change.** New `CALENDAR_SYNC_PARKED` constant sits next to `CALENDAR_SYNC_WORKER_URL`. When true, the "Sync now" card renders with a `c.sun` warning accent, a plain-language explanation of what a run would do, and the button disabled. When false it renders exactly as before. `runSyncNow` and the original card are kept intact behind the flag, so reviving the sync is a one-line change rather than a rewrite.

**What is untouched.** Inclusion keywords, the Dittobase/GO Hub cross-check toggles, default location and the last-run/past-runs history all still work and still save to `settings:calendarSync`. Those settings apply whenever the sync is switched back on.

**Before flipping the flag back.** The Worker needs an adoption step — matching existing calendar events by title + start date and stamping them with its own `managedBy`/`syncKey` — or it will duplicate again. Background and the full reasoning are in `workers/CALENDAR-SYNC-STATUS.md`.

No Firebase rules change.

### v2.25.0 — retire Calendar Sync
The host-only Calendar Sync panel is removed outright, not just disabled. No attendee-facing change.

**Why retire rather than keep it parked.** v2.24.0 disabled the "Sync now" button because a run would have added duplicate calendar events. That bought safety but left the whole feature sitting in the app pretending to be one button away from working. It wasn't. Two things were true and neither was close to being fixed: the Worker needed an adoption step before it could coexist with the scheduled-task pipeline, and even with that built its descriptions would have been a downgrade — it has no boss-name, shiny-flag, featured-move or type-weakness extraction, while the scheduled task has been producing full `Featured raid bosses:`, `Prep notes:` and `Bonuses:` blocks since November. The pipeline that won is the one already doing the job.

**What came out.** `CalendarSyncSettings` and its entire render path, the Quick Links tile, the `showCalendarSync` view gate, and the four constants — `CALENDAR_SYNC_PARKED`, `CALENDAR_SYNC_WORKER_URL`, `CALENDAR_SYNC_KEY`, `DEFAULT_CALENDAR_SYNC_SETTINGS`. About 20 KB off the delivered file (587,614 → 567,515 bytes).

**Security note.** The Worker URL and its `SYNC_TRIGGER_KEY` were both plaintext in a public page, so anyone who viewed source had everything needed to POST a run — and a run was exactly the unsafe operation. Removing the constants stops publishing them going forward, but it does not retract what was already published: anyone who viewed the old source still holds both values. **Deleting the Cloudflare Worker is what actually closes this, and at the time of this release it is still outstanding** — the Cloudflare sign-in could not be completed. Until it is deleted, the endpoint remains reachable by anyone holding the old key. Steps and current state are in `workers/CALENDAR-SYNC-STATUS.md`.

**Quick Links layout.** Dropping the tile left three tiles in a two-column grid, with an empty cell beside Passport settings. That tile now carries `gridColumn: "1 / -1"` so it spans the full width. No new tokens, no new components.

**Firebase rules change — yes, this one has one.** `settings:calendarSync`, `calendarSync:lastRun` and `calendarSync:runs` are dropped from `firebase-database-rules.json` and deleted from the database. The latter two carried `".write": true` — writable with no authentication, because the Worker had no Firebase identity — so this closes two open write paths as well as cleaning up. Nothing else in the app read any of them.

**Where the work went.** `workers/ggpogo-calendar-sync-worker.js` moved to `archive/calendar-sync-worker/ggpogo-calendar-sync-worker-v1.1.0-retired.js`, alongside the never-deployed `v1.2.0-parked` rewrite and the engineering breakdown. `workers/CALENDAR-SYNC-STATUS.md` is now the retirement record and explains what a rebuild would have to solve.

**Untouched.** `website/events-sections.html` reads the public Calendar API directly and never involved the Worker. The Campfire CORS proxy Worker is unrelated and still live. No calendar events were added, changed or removed.

### v2.25.1 — correct the v2.25.0 header
Documentation only. No code difference from v2.25.0; the transformed script is byte-identical apart from the version string.

v2.25.0's in-file changelog header stated that the Cloudflare Worker "has been deleted". It had not been — the Cloudflare dashboard sign-in failed its own verification step during that release, and the Worker is still deployed. The header now says only that this page stops publishing the URL and key, and points at `workers/CALENDAR-SYNC-STATUS.md`, which tracks the deletion as outstanding.

Flagging it rather than quietly fixing it, because the claim mattered: the Worker URL and `SYNC_TRIGGER_KEY` were public for as long as the panel shipped, so anyone who viewed source still holds a working key. Until the Worker is deleted or its secret rotated, that endpoint is reachable, and a run inserts duplicate calendar events.

### v2.25.2 — Cloudflare Worker deleted; header finalised
Documentation only. No code difference from v2.25.1 beyond the version string.

The `ggpogo-calendar-sync` Cloudflare Worker has now actually been deleted. `https://ggpogo-calendar-sync.nianiiki14.workers.dev/` returns 404, which retires every already-published copy of `SYNC_TRIGGER_KEY` — the exposure that removing the constants in v2.25.0 could not close on its own. The Worker had no custom domains, routes, bindings or cron triggers, so nothing else depended on it. The Campfire CORS proxy Worker is a separate deployment and was not touched.

The in-file header now states the deletion plainly and drops the v2.25.0 supersession note, restoring the single-version header convention. Full supersession history stays here: v2.25.0 claimed the deletion before it happened, v2.25.1 corrected the wording while it was still pending, v2.25.2 records it as done.

The Google service account the Worker authenticated with still exists in Google Cloud. Its private key lived only as a Worker secret and went with the Worker, so this is optional cleanup rather than a live exposure.

### v2.26.0 — Announcements
One message from the host, shown at the top of every attendee screen. The first of the four features picked after the December roadmap, and deliberately the smallest.

**Why one at a time.** The host writes a single message rather than building a list. A stack of notices is how people learn to scroll past the one that mattered, and at a meetup the thing being announced is almost always singular: the raffle is about to start, the gacha just opened, the restrooms are over there.

**The attendee side.** The banner appears on the landing page under the logo and at the top of `AttendeeShell`, which covers Code Drop, Giveaway, Gacha and Passport flows. It carries a tone (Info, Heads up, Happening now), each with its own colour and icon, so "raffle in 10 minutes" does not look like "restrooms are by the playground". There is a dismiss button.

**Dismissal is keyed to the post time, not to a flag.** `an:current.at` is both when the message was posted and the message's identity. Dismissing writes that value to `ggpogo_an_dismissed` on the device, and the banner hides only while the two match. Editing a message moves `at`, which brings it back for everyone who had already waved it away. That is the intended behaviour rather than a side effect: when a host edits an announcement they are almost always correcting a time, and the people who most need to see the correction are exactly the ones who dismissed the original.

**Expiry.** Optional, from 30 minutes to 4 hours, or none. It exists because the most common announcement is about something that is over in twenty minutes, and a stale "raffle starting soon" sitting there all evening is worse than no banner. A `setTimeout` keyed on `until` forces a re-render when the deadline passes, since otherwise the banner would sit there until some unrelated state change happened to repaint the screen.

**The host side.** A new screen under Quick Links: a textarea capped at 240 characters, the three tones, the expiry choices, a live preview, and Post / Update / Take it down. Taking one down goes through `useConfirm`. The editor prefills from whatever is live, keyed on `at` so a draft is never clobbered mid-edit by the watcher firing.

The Quick Links tile turns red and reads "One is live" while a message is up. The host's own view of the announcement deliberately ignores dismissal, because a host who swiped the banner away on their own phone would otherwise believe nothing was posted. Adding a fourth tile also let Passport settings drop its `gridColumn: "1 / -1"` and sit in a normal two-by-two grid.

**Shared rendering.** `AnnouncementCard` is presentation only and is used by both the attendee banner and the host's preview, so the two cannot drift apart. `liveAnnouncement` is pure and holds every rule about emptiness, expiry and dismissal, which is what let the behaviour be tested without Firebase, a clock or a browser.

**Firebase rules change — yes.** New node `an:current`, public read, `auth != null` write. Nothing else touched.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 42 assertions against the announcement logic extracted from the delivered file all pass, covering emptiness, trimming, expiry boundaries including `until` exactly equal to now, dismissal identity, the edit-brings-it-back round trip, unknown and missing tones, and localStorage being unavailable or holding garbage.

### v2.27.0 — Quick poll
One question, two to four answers, one vote per device. The second of the four features picked after the December roadmap.

**It lives inline, not behind a tile.** The card sits on the landing page and above every tool, right under the announcement banner, and the whole interaction is one tap without leaving the screen you were already on. A poll people have to navigate to is a poll almost nobody answers, and the point of asking the room something is to hear back from more than the handful who go looking.

**Nobody sees the tally before they vote.** The host chooses whether voters see results the moment they vote or only once the poll closes, but neither setting reveals the numbers beforehand. A running total on screen steers the answers it is supposed to be measuring, and a poll that has been nudged is worse than no poll because it looks like evidence.

**Ties mark every tied answer** rather than silently promoting one of them. The host may well read the result out, and "Yes and No are tied at seven" is a true sentence where "Yes wins" would not be.

**Votes carry the poll they belong to.** `pl:votes/{fp}` stores `{ sessionId, optionId, at }`, and a vote only counts for the session whose id it matches. Opening a new poll clears the old votes, but if that clear ever failed, last week's voters would be locked out of this week's question with no way to tell. The session id makes that failure harmless instead of silent.

**Tallies are public, individual votes are not.** `pl:counts` is world-readable so results can be drawn; `pl:votes` is host-read with each device able to read only its own row, the same shape `gc:spins` already uses. The per-option increment rule mirrors the Gacha spin counter: an unauthenticated write may only raise a count by exactly one, only while the poll is open, and only for an option that exists.

Closing a poll keeps the result on screen so people can see how it landed. Clearing takes it down and wipes the votes, behind `useConfirm`.

**Host screen** under Quick Links, with a live tally and vote count on the tile while a poll is open. Adding a fifth tile put Passport settings back to spanning the full width.

`PollBars` is presentation only and is shared by the attendee card and the host screen. `pollResults`, `pollDraftProblem`, `myPollVote` and `pollShowsResults` are all pure.

**Firebase rules change — yes.** New `pl:session`, `pl:options`, `pl:counts` and `pl:votes`.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 47 assertions against the poll logic extracted from the delivered file all pass, covering option ordering, missing and negative and non-numeric counts, stray counts for options that no longer exist, percentage rounding including thirds that sum to 99, tie detection, stale votes from a previous poll, duplicate and whitespace-only answers, and every combination of open, closed, voted and not voted. The card was then rendered in all four states in a real browser against a stubbed Firebase, with no page errors.

### v2.28.0 — Schedule
What's on tonight, shown to everyone on the page. The third of the four features picked after the December roadmap.

**A card, not a run-of-show tool.** Rows of time plus label, built fresh each meetup and cleared when it's over. This was chosen over a standing weekly schedule because of how each one fails. A per-event card can only fail by being absent, which attendees read correctly as "no schedule today". A standing template fails by being confidently wrong, quietly, and at a prize table that costs more than silence does.

**Attendees see the next two items**, with the next one marked and past rows greyed out, and a "see all" for the rest. It re-reads the clock every 30 seconds, because otherwise a finished item would keep calling itself "next up" for the rest of the evening: nothing else on the page would re-render it.

**Templates are opt-in in both directions.** The host saves the rows they just built under a name and loads one to pre-fill the next meetup of the same shape. Editing a loaded schedule never writes back to its template, so a saved shape stays the shape that was saved. Something one-off, like GO Fest, is simply built and not saved.

**Template rows store offsets in minutes from the event start, not clock times.** This is the part that would be easy to get wrong and expensive to discover. A Raid Hour template dropped onto a Community Day that starts three hours earlier would otherwise produce a schedule where every single row is wrong, and wrong times are worse than no times. The host sets "Event starts" and the offsets resolve against it; they see real clock times throughout and never an offset. Offsets may be negative, so "arrive early" rows survive, and resolution wraps at midnight so a template loaded late in the evening still produces valid times.

**Times are `"HH:MM"` local strings**, the same shape the Giveaway already uses for its drawing time. That is what makes the tie-in a one-liner rather than a conversion: when a giveaway session has a drawing time set, the host gets a one-tap button to add it as a row, and the button disappears once a row already sits at that time.

Rows can be tagged to a tool, which renders as a small chip. The tag is deliberately a label rather than a link: a link would be dead whenever that tool was not live, and `AttendeeShell` already cross-links whatever is actually running.

**Host screen** under Quick Links, with the next item shown on the tile. A sixth tile let Passport settings return to a normal grid cell.

**Firebase rules change — yes.** New `sc:items` and `sc:meta`, both public read and host write, plus host-only `sc:templates`.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 50 assertions against the schedule logic extracted from the delivered file all pass. Those cover clock parsing and its rejections, midnight wrapping in both directions, sorting with stable ordering for rows at the same minute, a row exactly at the current minute counting as upcoming rather than past, the all-finished and nothing-started ends, and the template round trip at the original start time, an earlier one, a later one and one that pushes rows past midnight. The card was then rendered in four states in a real browser against a frozen clock, with no page errors.

### v2.29.0 — Regulars
Host-only. Who keeps coming back, who turned up for the first time, and who used to be a regular and has gone quiet. The last of the four features picked after the December roadmap, bar the check-in raffle itself.

**Two sources, for a reason.** Everything on screen comes from a windowed fetch of Campfire events *with* names, over 30, 90 or 180 days. Pulling all 552 events with names is 10.5 MB and about three seconds, which is not something to drop on a phone at a meetup; 90 days is 43 events and 1.4 MB. First-timer detection then reads `stats:cache`, which the nightly Worker already writes and which holds member ids without names. That cache is the only way to tell a genuine first-timer from someone whose last visit was a year ago, and using it costs nothing because it is already there.

**Names are held in memory and never written back.** `stats:cache` deliberately strips usernames and display names, and this screen does not undo that. The pull is on demand rather than on load for the same reason.

**"Gone quiet" is measured inside the chosen window**, not against all time. Judging it against all time would need names for people who have not been here in months, and those names live only in a much larger pull. Someone qualifies by having come at least three times in the window and not at all in the last third of it.

**Only `CHECKED_IN` counts.** An RSVP that never showed up is not attendance, and counting it would quietly inflate every number on the screen.

Includes a name lookup that shows which events someone attended, matching on display name or username. It deliberately does not match on member id, so the Campfire ids never become searchable.

**No Firebase rules change and no new paths.** It reads `stats:settings` and `stats:cache`, which already exist and are already host-only. Quick Links is now seven tiles, with Passport settings spanning the last row.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 40 assertions against the regulars logic extracted from the delivered file all pass. Those cover ACCEPTED and DECLINED never counting as attendance, null events and members, a member with no id, unparseable event times, a blank display name being filled in from a later event, the seen-before set ignoring accepted-only and in-window check-ins, an active regular not being flagged as lapsed, a one-visit attendee not counting as a regular, and search being case-insensitive across name and username while never matching on member id.

### v2.30.0 — Raffle from Campfire check-ins
The Giveaway can now draw from the people Campfire says checked in, so a raffle needs nobody to scan anything. The last of the features agreed after the December roadmap.

**The old behaviour is still there and still the fallback.** At setup the host picks who gets entered: Both, check-ins only, or QR sign-up only. "QR sign-up only" is exactly how the Giveaway has always worked, and a session started before this version resolves to it, because the field is simply absent there. Nothing about the attendee QR flow changed.

**Both is the default**, so a new session picks up check-ins without the host remembering to switch anything, while the QR still catches whoever Campfire missed.

**The pull uses the live endpoint.** `GET /events?events={id}` reads Campfire there and then for an event that has not finished, rather than Topi's hourly copy, so a draw sees the room as it is. The host pulls again as people arrive; anyone already in is skipped.

**Duplicates were the real design problem.** In Both mode one person can arrive twice: once because Campfire says they checked in, once because they scanned the QR. Nothing links a Campfire member id to a device fingerprint, so the two cannot be matched on identity. They are matched on name instead, with case, spacing and punctuation removed, which catches the ordinary case where a Campfire display name is the trainer name someone types. Where it does not catch them, the host gets a duplicate warning naming the people involved.

That choice is deliberate. A raffle that quietly gives double odds to whoever happened to do both things is worse than one that asks the host to delete a row, because the first failure is invisible and the second is not. Matching is also conservative on purpose: two genuinely different names are never merged, since wrongly removing someone from a draw is worse than showing a warning.

**Optional extras.** People marked "going" can be included alongside those checked in, off by default. And regulars can be given extra entries: +1 per 5 check-ins in the last 90 days, capped at +3, read from the nightly stats cache with no extra fetch. That reuses the Giveaway's existing bonus-entry weighting, so draws and re-rolls already honour it.

Pulled entrants carry a Campfire chip in the host's entrant list so a double entry is visible at a glance. QR entries carry no chip, since labelling every row would be noise. No-show, bonus adjustment, removal and re-rolls all work on pulled entrants exactly as on typed ones.

**Also in this release:** the Regulars lists now cap at 100 rows. The first real pull returned 1,516 trainers over 90 days, and "see all" would have rendered every one of them on a tap.

**No Firebase rules change.** Pulled entrants are host writes to `gw:entrants`, which authenticated users could already make.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 60 assertions against the raffle logic extracted from the delivered file all pass. Those cover entrant ids being Firebase-legal and stable across pulls, name normalising, bonus thresholds and the cap, cache counts ignoring ACCEPTED and respecting the window, DECLINED never entering a draw, re-pulls skipping by Campfire id, QR entries skipped by name across case and spacing, genuinely different names deliberately not merged, a blank QR name blocking nobody, two Campfire members sharing a display name adding only once, the same member appearing twice in one payload, members with no id, and blank display names falling back to username and then to a placeholder.

---

### v2.31.0 — Regulars becomes Trainer stats
The host-only Regulars screen was three stacked lists under a name that described only one of them. It is now a statistical view of the same Campfire check-in data, with the lists demoted to filters and the numbers given charts.

**Renamed Trainer stats**, which sits alongside Meetup Stats the way it reads: Meetup Stats is per event, Trainer stats is per person. Same on-demand pull, same 30/90/180 day windows, same privacy. The internal view key stays `regulars`, because it is not user-visible and renaming it would churn the router for nothing.

**Check-ins per event.** One column per event, oldest to newest, each split into trainers who had been seen before and trainers here for the first time. It scrolls rather than bucketing into weeks, so a six month window still shows every event rather than quietly aggregating them, and it opens scrolled to the newest end. Tapping or hovering a column gives its date, name and three numbers.

**How often people come.** Trainers binned by visit count: once, twice, 3 to 4, 5 to 9, 10 or more. This is the shape of the community rather than a leaderboard, and it is the chart that answers whether the group is a core of regulars or a churn of one-timers. One hue, counts printed at each bar tip.

**One roster, four filters.** Most check-ins, First time here, Gone quiet, A to Z, replacing the three separate cards. The lookup box is unchanged.

**Exports.** *Download CSV* writes whatever the filter is showing, uncapped, with name, username, check-in count and first and last dates. *Printable report* opens a self-contained page carrying the totals, both charts as SVG and the current list as a table, to be saved as a PDF from the browser's own print dialog. No PDF library was added: the report is static HTML with no scripts and no external requests, which is both smaller and harder to break than bundling a generator into a file that already loads six scripts. Both exports contain trainer names, which the screen says next to the buttons.

**Avg check-ins per event** added to the totals row.

**A real bug fixed on the way through.** `splitRegulars` treated an unknown check-in history the same as an empty one, so if `stats:cache` had never been populated, or held nothing older than the window, every single trainer in the window was declared a first-timer. v2.29.0 and v2.30.0 both had this; nobody hit it because the cache has always been populated. The pull now passes `null` rather than an empty set when the cache yields no prior ids, `splitRegulars` returns an empty first-timer list for an unknown history instead of everybody, and the per-event chart drops to a single series with an explanation rather than painting the whole community green.

**Chart colours were computed, not chosen.** The series pair is `blueDeep` and `grassDeep` rather than the lighter brand pair: against the app's paper both deep hues clear 3:1 contrast and separate for every form of colour blindness (worst-case protan ΔE 23.2, normal-vision 24.0), while the light pair fails the contrast gate outright. Identity never rests on hue alone either, between the legend, the 2px surface gap between stacked segments, the on-tap numbers and the CSV.

**No Firebase rules change and no new paths.** It reads `stats:settings` and `stats:cache` exactly as before, and writes nothing.

Verified: no raw `&&`, no raw `@` in strings, no native `confirm()`, Babel still pinned at 7.29.7, a real `@babel/preset-react` transform of the extracted script block succeeds and its output parses, and 91 assertions against logic extracted from the delivered file all pass. Those cover every bin boundary, first-timer accounting across event order and re-appearances, RSVPs that never checked in, duplicate member ids in one payload, the unknown-history fix in all three of its states, axis rounding, bar geometry including the surface gap and zero-height segments, path generation never producing NaN, every roster filter and its sort, CSV shape, and report escaping. Beyond that the whole section was rendered in a real browser against a dataset shaped like the live 90 day pull: no console errors, no overflow, the scroller landing at the newest event, hover and tap both returning the right numbers, all four filters and both exports working, and the report proved in a live DOM to contain no scripts, no image elements and no event handlers even when fed a trainer name built to inject one.

---

### v2.32.0 — Reports you can aim at an audience
The v2.31.0 report was built for one reader, the host, and listed every trainer by name. That is the wrong document to hand a parks employee or a council office: it shares the community's names with someone who has no reason to hold them, and buries the only thing that audience cares about, which is how many residents the group brings out and whether it is growing.

**Two presets, each a starting point rather than a mode.** *Community report* carries the headline, totals, who comes back, both charts and the busiest event, and no names anywhere. *Internal roster* is the v2.31.0 report, names included. Picking one sets the tick boxes; every tick after that belongs to the host, so a community report with the roster switched back on is allowed, and says so.

**Sections**, each independently on or off: headline number, totals, who comes back, check-ins per event, how often people come, busiest event, roster table. Only the roster puts a person's name in the document. That is decided in one function, `reportHasNames`, and the footer states which way it fell: either "Contains Campfire display names" or "No individual names appear in this report". A banner above the button says the same thing before anything is generated, driven by the ticks rather than by which preset is highlighted.

**Who comes back** is new prose, not a chart: how many turned up for the first time against how many had been before, how many came back at least once more, and how many attended five or more events. The first-timer figure is read off the per-event series rather than recounted, so the sentence and the green in the chart can never disagree. When the history is unknown the claim is left out entirely rather than guessed.

**Busiest event** is new: the best-attended event in the window, by name and date. An event name is not a person's name, so it survives into the community report.

**An optional "who it's for" line** prints under the title, for "Prepared for Garden Grove Parks and Recreation" and the like.

**Choices are remembered per device**, in local storage. No new Firebase path, no rules change, and nothing shared between hosts, because these are one person's layout preferences rather than state. Storage that is corrupt, refused, or carrying an unknown section key falls back to the preset defaults instead of breaking the screen.

**New 12 month window**, because a conversation with a city is an annual one. Around 170 events and several megabytes, roughly three seconds on a desktop and worse on a phone, so it is labelled as the slow one and 90 days stays the default.

**Download CSV** stays in the roster card, still follows the filter, still uncapped.

**No Firebase rules change and no new paths.**

Verified: the usual sanitizer checks, a real `@babel/preset-react` transform that parses, and 137 assertions against logic extracted from the delivered file. The privacy property is tested by brute force rather than by inspection: every one of the 63 possible section combinations that excludes the roster is generated and searched for trainer names, and all 63 are clean. Beyond that, the builder was driven in a real browser: ticking the roster flips the banner and unticking flips it back, preferences survive a reload, corrupt and tampered storage fall back cleanly, and the generated community report was proved in a live DOM to contain no table cells, no trainer names, no scripts and no event handlers.

---

### v2.33.0 — Meetup Stats and Trainer stats, connected
The two stats screens shared a club ID, a proxy and several numbers, and knew nothing about each other. They stay two screens, which is right (one is per-event and permanently name-free, the other pulls names on demand, and merging them would have produced a 1,500 line screen and blurred that line). What changes is that they now behave like one tool.

**One shared setting.** `ClubSettingsCard` owns the club ID and the proxy URL, loads and saves them itself, and is rendered by both screens. Meetup Stats drops its own drafts and save handlers. Trainer stats gains a "Campfire settings" toggle, so changing a value both screens use no longer means navigating to the other one.

**Each screen says where its numbers come from.** Meetup Stats reads the saved copy the nightly job writes; Trainer stats pulls from Campfire live. For a period that includes today those can legitimately differ by a day's events, and until now neither screen said so, which made a correct discrepancy look like a fault. `StatsSourceNote` says it on both.

**Each screen links to the other.**

**New report section, "What we handed out":** promo codes distributed and prizes given, read from `cd:history` and `gw:history` through `buildEventCountMap`, the same function Meetup Stats already uses, and matched to events by the Campfire event id both sides key on. Included in the community preset, because "40 events, 854 check-ins, 438 codes handed out, 48 prizes" is the sentence a parks department understands, and until now that half of it lived on a screen the report could not reach. It carries no names, and the section is omitted entirely rather than printing zeroes when nothing was handed out.

**A comment corrected.** The Meetup Stats header had claimed since it was written that Topi's API sends no CORS headers. It does; that was disproved this session by calling it from a page on ggpogo.com. The proxy stays, because it holds the API token, which cannot live in a public WordPress page, and because it enforces the club lock. The advanced proxy copy said the same wrong thing and now says the right one.

**No Firebase rules change and no new paths.**

Verified: the usual sanitizer checks, a real `@babel/preset-react` transform that parses, and 156 assertions against logic extracted from the delivered file, including the privacy brute force now covering all 127 roster-free section combinations. The codes and prizes totals were checked against an independently computed expectation rather than against themselves.

**A new standing check.** Refactoring Meetup Stats left two calls to a state setter that had been deleted. Babel and `node --check` both passed it, because it is valid syntax; it would have thrown at runtime the first time a host opened the screen. `undefined-check.js` now walks the transformed bundle's scope and reports any identifier that is referenced but never bound and is not a real runtime global. It was confirmed to catch exactly that bug when the bug was planted back deliberately, and it is part of the pre-delivery sequence from here on.

---

### v2.34.0 — Reports about one park
A report handed to a park's administrator has to be about that park. Until now every number covered every location the group had ever met at, which for a conversation about Garden Grove Park's facilities is the wrong denominator.

**Events are grouped by location, not by address text.** Campfire gives every event `lat`, `long` and `address`, but the addresses are free text and useless for grouping: one year produced **seventeen** different address strings for the same park ("Atlantis Way, Garden Grove, CA, USA", "Garden Grove Park", "9301 Westminster Bl", "9301 Westminster Ave", "13641 Deodara Drive", and so on). Coordinates cluster cleanly where the strings do not, so anything within 500 m is one venue and the commonest address is used only to suggest a name.

**The radius was measured, not guessed.** The park's two sub-locations, Atlantis Way and the Atlantis Play Center, both inside Garden Grove Park, sit 315 m apart and have to land in one venue; the nearest genuine outlier is 5.6 km away. Anything from roughly 400 m to 1 km gives the same answer, so the threshold is nowhere near a boundary. A first attempt at 250 m split the park in two, which is how the number got checked rather than assumed.

**One venue is home, and it picks itself.** The busiest venue becomes the default scope on first sight, because the park is not one option among several: 171 of 174 events and 99.3% of check-ins in the last year, with the rest being one-off trips. Rename it, or make a different one home, and the choice sticks on this device. The Where card only appears at all when there is more than one venue.

**Everything re-derives from the scope.** Totals, both charts, the roster, the search and the report are all recomputed from the chosen venue's events rather than filtered after the fact, so they cannot disagree about which events count. Events held elsewhere are excluded **and said to be excluded**, on screen ("14 of 16 events in this window were here; 2 held elsewhere are excluded from everything below") and in the report footer. "All locations" remains one tap away.

**The report names the place** in its subtitle, in the headline sentence, and in the footer.

**"What we handed out" is no longer in the community preset.** Promo codes and prizes are an operations metric. To a park or a city they invite the question of whether the attendance was bought, which is the opposite of the argument the report exists to make, and they hand the reader a reason to discount everything else on the page. The section stays available and is ticked on by hand for a sponsor conversation, where distribution reach genuinely is the point.

**No Firebase rules change and no new paths.** Venue names and the home choice live in local storage alongside the report preferences.

Verified: the usual sanitizer checks, a real `@babel/preset-react` transform that parses, the scope check, and 204 assertions against logic extracted from the delivered file. The venue suite uses the club's real coordinates and asserts the things that could quietly go wrong: that the park's two sub-locations merge and the 5.6 km outlier does not, that clustering gives the same answer whatever order the events arrive in, that a venue's key survives its centre drifting as events accumulate, that events with no coordinates are kept rather than dropped, that scoped totals are re-derived rather than subtracted, and that the report escapes a venue name built to inject HTML.

---

### v2.35.0 — Host-gated proxy, and three more report sections
Two things: the proxy stops handing Campfire member names to anyone who finds its URL, and the park report gains the numbers a parks or partnership conversation actually turns on.

#### The proxy leak, closed

Flagged as open since v2.30.0 and carried in the Worker source as a known hole. Worker **v1.2.0** now requires the signed-in host's Firebase ID token on every path that can return member names, and the app sends it on all three such calls: Trainer stats, the check-in raffle, and Meetup Stats "Fetch live".

The earlier note in the Worker claimed a public page cannot hold a secret and therefore the only fix was to stop the browser calling name-bearing endpoints at all. The first half is true; the second does not follow. A page cannot hold a *shared* secret, but every host already signs in to Firebase, and an ID token is minted per person, lasts an hour, and never appears in the page source — it is fetched at call time from the session that host already has. A reader of the source gets nothing reusable.

The Worker verifies properly rather than decoratively: RS256 signature against Google's published JWK set for `ggpogo-tools-us`, then audience, issuer, expiry, issued-at and subject, with a minute of clock skew tolerated so drift does not lock a host out. The uid that falls out is checked against `/roles/hosts` using the database secret the scheduled handler already holds, so no new credential is introduced and an attendee's valid token is not enough. A role lookup that errors returns 503 rather than falling open.

Paths carrying no names stay open deliberately: `/clubs/{id}/stats` and the events path with `upcoming=true`. Both are plausible sources for a public homepage widget and locking them would buy nothing.

**Deploy order matters.** v2.35.0 ships before Worker v1.2.0, so there is never a moment when the live app is talking to a Worker that refuses it. A 401, 403 or 503 from the proxy now produces a specific message rather than a generic failure.

#### Three new report sections

**Time spent here.** Scheduled person-hours at the venue, from the `end_time` the API turns out to provide. Facility use in hours is the unit a parks department budgets in, and nothing else in the report speaks it. It is labelled in the report itself as an upper bound, because it multiplies each event's published length by the number of people who checked in and so assumes everyone stayed the whole session. That caveat is printed under the figure, not tucked away: a reader who works out the assumption unaided stops trusting every other number on the page. Durations outside 0 to 24 hours are discarded as data errors rather than trusted.

**When we're there.** The day and start-time pattern as prose rather than a chart, in Pacific time. "Wednesday evenings" is the thing being argued, and a bar chart of weekdays buries it. This is what supports asking for lighting, restroom hours or parking rather than general goodwill.

**How long, and how loyal.** Years running, how many people have ever attended, how many have attended five or more, and the counts at 50, 100 and 150 lifetime check-ins. These come from `/clubs/{id}/stats`, an endpoint the app had never called. It is **club-wide and cannot be venue-scoped**, which the section states plainly, and that is why it is off by default: a section that silently widens the scope of an otherwise park-specific report needs a deliberate tick. The call is made after the main pull and its failure is not fatal — the section simply does not render.

"Time spent here" and "When we're there" join the community preset. Both respect the venue scope.

#### Also

The Meetup Stats fetch error blamed CORS. Topi's API sends CORS headers and so does the proxy; that text had been wrong since before this session and is now accurate.

**No Firebase rules change and no new paths.**

Verified: the usual sanitizer checks, a real `@babel/preset-react` transform, the scope check, and 258 assertions against logic extracted from the delivered file plus 39 against the Worker. The Worker suite mints real RS256 tokens with a generated key and proves the verifier **accepts** a valid one, then refuses every way it should: no token, malformed, `alg: none`, HS256, unknown key id, missing key id, wrong audience, wrong issuer, expired, no expiry, issued in the future, no subject, signed by the wrong key, and a payload tampered with after signing. It also checks that 30 seconds of skew is tolerated, that the key set is cached rather than refetched, that a missing role node and an explicit `false` both mean "not a host", and that a failed lookup throws rather than returning false. The privacy brute force now covers all 1,023 roster-free section combinations.

### v2.36.0 — The check-in raffle tells the truth when it fails
No new features. Three fixes to the Campfire check-in pull, all of them found by exercising the real endpoint against a real upcoming event rather than by reading the code again.

The check-in raffle shipped in v2.30.0 and has never run at a live meetup. That gap has sat at the top of the open-items list since. It cannot be closed from a desk, but most of it can: the pull was run against event `05cb99c3` (Tornadus, Thundurus and Landorus Raid Hour, 41 members) through the host-gated proxy, and the planning logic was run against that real payload. Three problems surfaced that offline assertions could not have found.

**A specific error was being replaced with a worse one.** A 401, 403 or 503 from the proxy was wrapped in `throw new Error(proxyErrorMessage(...))` and handed to the catch below, which overwrote it with "Couldn't reach Campfire through the proxy. Try again, or check the proxy setting in Meetup Stats." So a host whose sign-in had simply gone stale was told to go and inspect a proxy URL that was never wrong, mid-raffle, with people waiting. Trainer stats and Meetup Stats already got this right — they call `setError` and return. The raffle now matches them.

**The pull had no time limit.** During testing a transient Cloudflare 522 left the call hanging for over ninety seconds while the button read "Pulling…". A failure a host can see is recoverable; a frozen button at a prize table is not. The call is now bounded at 20 seconds by an `AbortController`, and an abort gets its own message saying nobody was added and to tap again. `proxyFetch` gained an optional init so a caller can pass a signal; the other two call sites are unchanged.

**A failed Firebase write claimed to be a proxy problem.** If the pull succeeded but `FB.update` did not, the generic catch blamed Campfire. It now says the check-ins were pulled but could not be written into the draw.

#### What the live payload confirmed

The member shape is unchanged: `id`, `username`, `display_name`, `avatar_url`, `badges`, `rsvp_status`. `DECLINED` appears in real data and is correctly excluded by both entry modes, which was never explicitly tested because the build plan only ever named `CHECKED_IN` and `ACCEPTED`. Member ids need no sanitising for Firebase keys. A second pull against the same payload adds nobody and reports all 40 as already in. With the regulars bonus on, 40 people produced 98 entries with the per-person extra correctly capped at three. One member of the 41 has neither a display name nor a username and would appear as "Unnamed trainer" if drawn — working as designed, but worth knowing before it happens out loud.

**Still genuinely untested:** the `CHECKED_IN` transition itself, because the test event is four days out and nobody has checked in yet, and the Firebase write path. The first real use should still be at an event with time to spare.

**No Firebase rules change and no new paths.**

### v2.37.0 — The report can finally show three years
The printable report could only ever see twelve months, because it inherited Trainer stats' window. The nightly cache has held every event since January 2024 the whole time, and nothing was reading it for history.

This started as a question about whether Trainer stats and Meetup Stats should merge. They shouldn't, and the v2.33.0 reasoning still holds: different refresh models on one screen is a different kind of confusing, not less of it. But the question was pointing at something real. The artifact that actually goes to a parks department or a sponsor is the report, and the report could only see what Trainer stats could see.

#### Year by year

A new section with a chart, a table and the change between the first and last charted year. It joins the community preset. It reads `stats:cache`, which carries no names, so it adds nothing to a no-names report's exposure and costs no extra network call. The cache was already being read on that screen for first-timer detection; it was simply being reduced to an id set and thrown away.

`yearlyHistory` buckets by Pacific calendar year, excludes events that have not happened yet, and takes an optional venue centre. Passing no centre is club-wide, which is what "All locations" does.

#### Why it charts from 2025

Campfire check-in rewards arrived with Community Ambassador status in January 2025: checking in started paying 500 XP and a Timed Research. Before that it paid nothing. The club's own figures show what that means — 2024 averages 9.4 check-ins per event against 141 in 2026, and the group was not a fifteenth of its current size in 2024. Those counts measure how many people used the app, not how many turned up.

Charting across that boundary would show a jump that is mostly a change in measurement. In front of a partner that is worse than showing less: anyone who works it out discounts the rest of the page. So the chart starts at 2025, 2024 stays in the table greyed out, and the report says in plain words that real attendance that year was higher than the figure shown. The clean comparison, same incentive regime on both sides, is 15,870 to 24,348 across 2025 and 2026, and the section states it.

#### The cache was throwing away what the report needed

The cron's slim mapping kept `id`, `name`, `time`, `url` and members reduced to `{id, rsvp_status}`. No `address`, no `lat`, no `long`, no `end_time`. Of 553 cached events, zero carried a location, which is why cached history could not be filtered to one venue. A report arguing foot traffic to Garden Grove Park cannot honestly carry a club-wide trend line next to that claim.

Worker **v1.3.0** keeps those four fields, and the app's own `cacheEvents` had to change identically or a manual fetch would quietly write a different shape than the nightly one. Measured cost is about 119 bytes an event, roughly 64KB across 553 events, against a cache already past 5MB. None of the added fields name anyone, so the privacy shape of the node is unchanged.

A cache written by the older cron still works: `yearlyHistory` reports `locatable: false` and the report says the yearly figures are club-wide because the saved history does not record where events were held, rather than silently widening a park report.

#### Two things the screenshot caught that assertions did not

Chart value labels printed raw counts. Fine for bin counts in the hundreds; next to a table showing "24,348" a chart showing "24348" just looks careless. Now formatted. That immediately caused the second problem: the extra separator pushed the longest label past the chart's fixed 46px value gutter and the last digit was clipped at the viewBox edge. The gutter is now sized to the widest value actually being drawn. A Playwright pass that measures every label's bounding box against its SVG's width now guards it.

The report footer claimed everything was "generated from a live pull" and that nothing was stored in the database. With this section present, neither half is true. It now names the nightly copy as the source of the yearly figures when that section is included, and says the copy holds no names.

**No Firebase rules change and no new paths.**

### v2.38.0 — Year against year, month by month
Eric looked at a printed report and said the bar chart was illegible. He was right, and it was not a styling problem: 171 events on a 760px strip is roughly two pixels an event, so the chart was physically incapable of showing a per-event value. On screen it scrolls and a column can be tapped; neither survives paper.

The first fix proposed here was a rolling twelve months, which is better but has a part-month at each end that needs apologising for in a caption. Eric's counter-proposal was the right one: fixed January-to-December buckets with a bar per year.

#### What replaced it

The "Year by year" chart was two bars for two years. It is now twelve month slots with a bar per year, drawing the two most recent. For Garden Grove Park that says **2026 was ahead of 2025 in eleven of twelve months**, which is both stronger and more checkable than a single percentage, and it shows seasonality in the same picture. The summer dip in May and June repeats across both years, which is the kind of thing a parks department can plan around.

The one month that went the other way is labelled on the chart and named in the text with the event count that explains it: August ran 16 events against 25 the year before. That stays in deliberately. A chart in which every month rises invites more doubt than one month that does not, explained.

#### The turn of the year, which would have broken it

A calendar-year chart is fine today because both years are complete. Run it in February and the naive version compares one month against twelve and announces a 90% collapse. The comparison now uses only months that have **finished**, measured against the same months a year earlier.

That distinction matters more than it first looks. An earlier draft of this used *elapsed* months, which on 1 February means January and February, and February is one day old. Setting a one-day month against a whole one produced "February: -100%". The rule is completed months only: the month in progress is excluded from the comparison and from the chart, and the caveat says so. In January, when the new year has no finished months at all, the report compares the two previous complete years instead, which is exactly what a January reader wants.

Prose adapts: "Against 2025, …" for whole years, "Across January to June 2027, measured against the same months of 2026, …" mid-year, and "In January 2027, measured against the same month of 2026, …" for a single month, because "Across January to January" is what a template writes and a person never would.

#### Also

The per-event chart is out of the community preset. It stays registered, stays in the internal preset, and stays on screen where it works. Removing it also ended a colour collision: blue meant "returning trainer" in one chart and "2026" in another, in the same document.

Series colours were checked rather than assumed. The pair separates at ΔE 21 under every colour-vision simulation and clears contrast against white. Two other candidate pairs were tested and rejected, one for a contrast warning and one because reusing the existing blue and green would have deepened the collision above.

New `axisCeil`, finer-grained than `niceCeil`, so a peak of 5,221 tops its axis at 6,000 instead of 10,000 with half the chart empty. It is a separate function on purpose: `niceCeil` carries the per-event and distribution charts and three assertions pin its values.

**No Firebase rules change and no new paths.**

### v2.39.0 — One Stats screen, one period control
Eric sent a screenshot of the admin grid: seven tiles and growing, two of them with the identical bar-chart icon. Two tiles wearing the same icon is about as clear a signal as interface design gives you that they are one thing.

Behind them, the two screens had opposite halves of the same feature. Trainer stats had preset windows and no custom dates. Meetup Stats had custom dates and no presets. Neither had what the other had, and the two could not be made to answer for the same period at all.

#### The period control

One control, shared: 30 / 60 / 90 / 180 / 365 days, month to date, year to date, any calendar quarter back to the club's first event, and a custom pair of dates. The selection is remembered between visits.

Every boundary is Pacific, including across both daylight-saving changes. This is not fussiness: a quarter that begins an hour late because somebody reached for UTC puts an evening meetup in the wrong quarter, and nobody finds out until two reports disagree and neither can be shown to be wrong. The implementation solves for local midnight by correction rather than by an offset table, so the 23-hour day in March and the 25-hour day in November both land correctly. Both are asserted.

Custom ranges treat the end date as the person picking it means it. An end of 31 March runs to the instant 1 April begins, so an event at 11:50 PM on the 31st is inside. Reading the end literally as midnight would silently drop the last day of every range anyone ever picked.

#### The shell

One Stats tile opens a panel with Meetups and Trainers tabs. The period and the venue sit above the tabs, so both views answer for the same selection. The old `/stats` and `/regulars` routes still resolve on their own, so bookmarks and the cross-links between the screens keep working.

It is a wrapper, not a merge. The two existing components are around five hundred lines each; rewriting both at once is how a working app stops working. They keep their internals and simply accept the period and the venue as props, falling back to their own controls when rendered standalone.

#### Meetup Stats can finally be scoped to a venue

It never could. Event summaries did not carry coordinates, so there was nothing to filter on. They do now, which is additive and affects nothing that reads a summary today.

That closes a real gap: until now the two screens could show different totals for the same dates and both be correct, because one was park-only and the other was club-wide. There is now a test that asserts directly that both select exactly the same events for the same selection, going through each screen's own filtering path rather than a shared one.

**No Firebase rules change and no new paths.**

### v2.40.0 — Biggest events, and a venue note that knows when to stay quiet
Two report changes, both aimed at what a sponsor or a parks officer actually reads.

#### Biggest events

The five best-attended events in the period, with dates and check-in counts, replacing the single "Busiest event" in the community preset. One big day invites the question of whether it was a fluke. The next four rows answer it: for Garden Grove Park over twelve months that is both GO Fest days, a Community Day, a Max Battle Day and a Community Day Classic, which reads as a programme rather than a lucky weekend.

"Busiest event" stays registered and available for anyone who wants just the one.

#### The venue note, and why it is conditional

Eric moved the community to Garden Grove Park in 2025, from a smaller site about three kilometres away, because of construction and ahead of his Ambassadorship. The cache shows it plainly: 127 of 2024's events at the old site and 35 at the park, then 190 at the park in 2025 and essentially nothing anywhere else since.

That matters for a report covering 2024, where 35 events at this venue is the park's starting point and not a quiet year. A reader who works that out unaided discounts everything else on the page.

But it is noise in a report that does not cover 2024. So the note is computed from the years actually in the report rather than hardcoded: for each year shown, if fewer than half the club's events that year were at this venue, say so and give both counts. A report covering only 2026, or a year to date, says nothing about a move that happened before its period begins. That behaviour is asserted four ways, including the year-to-date case and the all-locations case.

Neither section names a person. The privacy brute force now runs over 4,095 combinations.

**No Firebase rules change and no new paths.**

### v2.41.1 — Park day look (preview, not yet published)
- Visual only, matching the ggpogo.com redesign. No logic, data, Firebase rules or path changes.
- Paper background instead of the green field. Headings that sat on it are navy; the host email and similar subtitles use the darker green.
- Cards, buttons, tool tiles, back buttons and banners use the flat site style.
- The in-app logo card is hidden when the site header is present.
- v2.41.0 was an admin-only preview that had the subtitles too pale to read.

### v2.42.1: Event Tools rebuilt to match ggpogo.com (live 2026-12-28, served by the GGPoGo Site plugin; the page block still holds v2.40.0 as the fallback)
- Host dashboard: the live tool or next meetup on top, the four tools in a grid, everything else in one short list.
- Announcements, the poll and the schedule share one Bulletin board page with tabs, reopening on the last tab used. Branding, Passport badges and Export share Settings.
- Code Drop, Giveaway, Gacha and Passport open on one main button. Setup sits in rows that open in place.
- Live screens put the QR, counts and Pause/End at the top. Other running tools are listed at the bottom.
- Trainers see what they scanned for first, then what else is on. The next meetup comes from `window.ggpogoEvents` in the GGPoGo Site plugin and is hidden if that is missing.
- Line icons, one three-role button (`kind`: main, quiet, danger), 13px minimum text.
- Branding no longer offers the logo, Start button color or page background color, since nothing uses them now. Saved values are kept. `inkMute` always uses the default so small text stays readable.
- The version tag is now at the end of the page instead of floating.
- Same Firebase paths, no rules change.
- v2.42.0 was an admin-only preview with a squashed message box and pale small text.
