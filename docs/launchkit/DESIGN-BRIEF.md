# launchkit design brief

Written 2026-12-15 at the start of Phase 3, before any launch page exists (PHASE-3-PLAN step **3.0**, D-056). Every page
in steps 3.1 to 3.7 is built to this brief, so step 3.8's 390 px check and accessibility scan run against the finished
look, not a restyle. It changes how pages look and read, never what they compute or allow. It keeps the tokens of the
sibling briefs (stackline `docs/stackline/DESIGN-BRIEF.md`, intake-sla) and changes only what colour is spent on.

## 1. Who reads these pages, and what each needs at a glance

| Persona (PRD 1) | Their page | The one question it must answer in two seconds |
|---|---|---|
| Launch lead (`admin` or `owner`, launch role `lead`) | Board, schedule, meeting | "What is not ready, why, and what do I do next?" |
| Workstream owner (`member`, A or R) | Workstream page | "Which of my tasks are late or blocked, and how do I report progress?" |
| Executive sponsor (`member`, `sponsor`) | Board | "Is this launch ready, and do I need to hold it?" |
| Approver (`member`, `approver`) | Meeting | "How did each workstream vote, and what will the checks refuse?" |

These are working screens, opened daily in the weeks before a launch by people who know the plan. Optimise for a
scannable board with the reasons in words beside each workstream, not for first-visit delight.

## 2. Direction: a readiness board

Calm, dense and tabular, in the family's "audit ledger" look: neutral surfaces, one accent, tabular numerals for every
date and count, and colour spent **only** on readiness status, gate status, task status and result codes.

- **Not** a chart dashboard or a Gantt chart. The PRD defines readiness as reasons and the schedule as lists (critical
  path, floats, the late list), so they are shown as lists and tables.
- **Not** decorative. No illustrations, gradients, hero areas, logos or icons that carry meaning on their own.
- **Honest by design.** The "illustrative rules" note, the day the engines used ("as of"), a pinned day, and the
  fake-model label are visible and calm. "Launch must move 2 days" is the engine's arithmetic on the plan, never a
  forecast.

## 3. Tokens

One stylesheet, `src/app/launch.css`, imported by the root layout (clone-owned). Custom properties on `:root`,
redefined under `@media (prefers-color-scheme: dark)`. No new dependency: no Tailwind, no component library, no web
font. Values are stackline's, so the family reads as one.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f7f7f5` | `#141413` | page |
| `--surface` | `#ffffff` | `#1d1d1b` | tables, forms, panels |
| `--ink` | `#1c1c1a` | `#ecebe6` | body text |
| `--muted` | `#5f5e59` | `#a3a29b` | secondary text |
| `--line` | `#e3e2dc` | `#33332f` | rules, borders |
| `--accent` | `#1f5f8b` | `#7db4dc` | links, primary button, focus ring |
| `--ok` | `#2f6b3a` | `#8fcf98` | ready, met, done, go, OK |
| `--warn` | `#8a5a00` | `#e5b45c` | at risk, met late, blocked, conditional go |
| `--bad` | `#a4262c` | `#f08a8f` | not ready, unmet, no-go, refused codes |
| `--quiet` | `#5f5e59` | `#a3a29b` | upcoming, pending, not started, cancelled |

Each text/background pair must pass WCAG AA (4.5:1 body, 3:1 large text and UI boundaries); the scan in step 3.8
decides, and a failing value is adjusted, not the rule.

- **Type:** system UI stack at 15 px, 1.45 line height. `font-variant-numeric: tabular-nums` on tables and dates. h1
  22 px/600, h2 17 px/600, h3 15 px/600.
- **Space:** 4 px scale (4, 8, 12, 16, 24, 32). Gutter 16 px on a phone, 24 px from 768 px. Content max 1200 px.
- **Radius** 6 px; one 1 px `--line` border; no shadows except the focus ring.

## 4. Components

| Component | Shape |
|---|---|
| **Org nav and launch nav** | Org nav: a quiet top bar (template links plus "Launches"). Launch nav: tabs (Board · Schedule · Meeting · Trail) with `aria-current="page"` on the active one, wrapping on a phone. Workstream pages sit under Board |
| **As-of line** | under every launch h1: "As of 2027-04-08 · calendar days". When the org's `edge` document pins the day (D-057) it reads "Viewing as of 2027-04-08 (pinned in configuration)" in a `--warn`-bordered banner, so a pinned day is never mistaken for today |
| **Status pill** | glyph + word + colour. Readiness: `●` ready, `◐` at risk, `▲` not ready. Gate and criterion: `●` met, `◐` met late, `▲` unmet, `○` upcoming or pending. Task: `✓` done, `◐` in progress, `▲` blocked, `○` not started. State: the state as a word. The word is always in the DOM; the glyph is `aria-hidden` |
| **Reasons** | under each workstream, one line per reason: the reason in words ("Critical task overdue"), its severity in words ("not ready"), then the items as task or criterion keys. Never a code alone |
| **Result codes** | an event's result is shown as words with the code beside it ("Refused: a precondition failed (PRECONDITION_FAILED)"), then each detail code as words with its items ("Votes missing: legal") |
| **Board** | header facts (state, launch date, lead, sponsor, approver, template version); overall status; one row per workstream in template order (status, done share, reasons); gates with their criteria; the actions the engine would accept from this viewer now |
| **Tables** | full width on `--surface`, `--line` rules, no zebra. First column widest. Below 640 px each row stacks into labelled values (`data-label` + CSS, same markup) |
| **Forms** | one panel per action, one primary button. Destructive choices (cancel, no-go) are `--bad` outlined and never pre-selected. A form only appears when the engine would not refuse the viewer for their role or the state (step 3.2); preconditions are still checked on submit and shown as codes |
| **Fake-model note** | a labelled panel, "Draft from a fake model (fixture)" or "Template summary", `--warn`-tinted, with "the assist only drafts; it sets nothing". No sparkle icon, no "AI" badge |
| **Buttons, inputs** | 40 px minimum height (44 px on touch), 2 px `--accent` focus ring with 2 px offset, disabled at 50% |

## 5. Rules that make the exit criteria pass

1. **Status as a word, always.** Readiness, gate, criterion, task status, state, vote, outcome and result code are
   words in the DOM. Colour and glyph add to the word.
2. **390 px, no sideways page scroll.** `document.documentElement.scrollWidth ≤ 390` on every launch page. Wide content
   (a JSON payload, a template document) scrolls inside its own box.
3. **Keyboard and focus.** Every action reachable by Tab in reading order; the focus ring is never removed.
4. **Landmarks and headings.** One `main` and one `h1` per page; navs carry `aria-label` ("Org", "Launch").
5. **No motion.** Any later transition is disabled under `prefers-reduced-motion`.
6. **No inline `style=`** in launch pages. Component classes use an `lk-` prefix; element styles apply app-wide.
7. **Display only.** Pages format what the store and engines return. A page never computes a status, due date, float,
   count of days or decision check itself (CLAUDE.md non-negotiable 3). Words for codes live in one file,
   `src/app/o/[org]/launches/words.ts`.

## 6. Implementation

`src/app/launch.css` (tokens, element styles, components), imported in `src/app/layout.tsx`, root title "launchkit".
`src/app/o/[org]/launches/ui.tsx` holds `LaunchPage`, `StatusPill`, `Reasons`, `ResultLine` and the tab nav;
`forms.tsx` holds the one client form that shows a result code and its details. Step 3.8 takes screenshots at 390 px,
light and dark.

## 7. Decisions for Shane

Defaults are in force; accepting them needs no reply.

1. **Direction.** (a) The readiness board above, matching the sibling briefs. (b) A card-based look with charts.
   **Default: (a)**.
2. **Dark mode.** (a) Follow the system setting. (b) Light only. **Default: (a)**.
3. **Template pages.** (a) Element styles apply app-wide so login and settings match; component classes stay
   launch-only. (b) Launch pages only. **Default: (a)**, with no template-owned file edited.

## 8. Not in scope

A logo, illustrations, a Gantt chart, animation, a component library, a CSS framework, a web font, and any change to
what a page shows or allows.
