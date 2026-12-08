# launchkit: Launch Readiness Board — PRD

Version 1.0, 2026-12-08. Written by Claude in an unattended scheduled run for Shane LaBounty (Lab Intelligence), from
his go in chat on 2026-12-07. Repo `shanelabountyai/launchkit` (public). Port **9500**. Base: saas-foundation
**v1.7.0**, tree copy, no shared history. Written for the person or session that implements it.

`docs/launchkit/DECISIONS.md` outranks this document where they differ.

> **Scope honesty.** launchkit is a learning and portfolio project by Lab Intelligence. It is not deployed and nobody
> has used it. Every person, company, product and address in it is invented (`example.com` addresses). Every duration,
> offset, gate, date, severity and rule value in this document is an **illustrative** value chosen for the worked
> examples; none is a benchmark or a recommendation, and nothing here measures how often launches succeed or fail.
> The optional AI assist runs against a fake model with a fixture response and a template fallback: this repository
> makes no model call and holds no API key.

The block above is copied verbatim into `README.md`. Keep the two identical.

## At a glance

- **Who it is for.** Inside the product: a launch lead who runs a product launch, campaign or rebrand across several
  teams; the workstream owners who do the work; the executive sponsor who owns the outcome; and the approver who makes
  the go/no-go call. Reading the repository: hiring managers for senior marketing-operations and applied-AI roles, and
  Lab Intelligence prospects.
- **What was decided.** A launch is built from a **template held as data**: workstreams, tasks with durations, due
  offsets and dependencies, readiness gates with criteria. A RACI names one Accountable person per workstream.
  Readiness is **computed on read** by five rules whose severities are data. Gates are judged against their dates. A
  go/no-go meeting records one vote per workstream with reasons, and an approver's decision with conditions, checked by
  a closed set of rules. Every change is an event in an append-only log; the state is replayed from it. A critical path
  and a slip simulator run over the dependency graph in whole calendar days.
- **What was left out of v1.** Working-day calendars and holidays, partial-day durations, resource levelling, budgets,
  file attachments, integrations with any work-management tool, notifications that leave the app, and any live model
  call (section 16).
- **The complete journey.** The lead creates a launch from a template and a launch date, names a sponsor and an
  approver, and fills the RACI. Owners move their tasks and leave notes. The board shows each workstream as ready, at
  risk or not ready, with the reasons, and each gate as upcoming, met, met late or unmet. When a task slips, the lead
  runs the slip simulator and sees what moves and whether the launch date has to. Before launch day the lead opens the
  go/no-go meeting; each workstream's Accountable votes with reasons; the approver decides go, conditional go, no-go or
  hold, and the decision is refused if it breaks a rule. Launch day is marked; open conditions are closed; the launch is
  closed. The audit trail shows every attempt, including the refused ones.
- **Why someone comes back in week three.** The workstream owner comes back because their workstream's status and
  reasons are on the board the sponsor reads. The lead comes back because the board, the gate list and the critical path
  are the agenda for the weekly launch meeting, and the slip simulator answers "if this is a week late, what moves?"
  before anyone has to ask.
- **Design.** Phase 3, with its own design brief. Plain, table-first pages on the foundation's layout; status is
  always a word, never colour alone; usable at 390 px wide. No chart library is assumed (a Phase 3 decision).
- **The thesis it serves.** Shane's position, stated as a position and not as a finding: launches and AI projects fail
  on people and process, not technology. launchkit does not prove it. It writes the people-and-process side of a launch
  down as rules a team has to agree on (who is accountable, what "ready" means, what blocks a go), as data and worked
  examples, before any code.

## 1. Personas

| Persona | What they need | What they do here |
|---|---|---|
| **Launch lead** (Imani Castellan, illustrative) | One place that says what is ready, what is not and why; a way to answer "what if this slips?" | Creates the launch from a template; fills the RACI; moves the launch date; opens readiness and the go/no-go meeting; marks launch day; closes the launch |
| **Workstream owner** (Bram Oyelaran for product marketing, illustrative) | To report progress without writing a status deck, and to be seen when someone else is blocking them | Updates task status and remaining days, leaves notes; the workstream's Accountable votes at go/no-go |
| **Executive sponsor** (Odile Varga, illustrative) | To see readiness without asking, and to stop or pause a launch | Reads the board; holds, resumes or cancels a launch |
| **Approver** (Wen Haskett, illustrative) | A decision that records why, with conditions that someone owns | Decides go, conditional go, no-go or hold at the meeting |

The demo company is the invented **Quobble & Fenn**, launching the invented product **Tindle 2**. Every name is invented;
every address is on `example.com`. Person ids in the examples: `p.imani` (lead), `p.odile` (sponsor), `p.wen` (approver),
`p.bram` (product marketing), `p.lucia` (web), `p.dev` (sales enablement), `p.ines` (legal), `p.kofi` (ops),
`p.mara` (comms).

## 2. Vocabulary

| Term | Meaning |
|---|---|
| Launch | One product launch, campaign or rebrand, with a launch date `L`, built from one template version |
| Template | The data a launch is built from: workstreams, tasks, gates. Versioned; a launch pins the version it was created from |
| Workstream | A team's part of the launch: `pmm` (product marketing), `web`, `sales` (sales enablement), `legal`, `ops`, `comms` in the product template |
| Task | One piece of work in one workstream, with a duration in days, a due offset, dependencies and a `critical` flag |
| `critical` task | A task the template flags as one the launch cannot go without. A template property, set by a person |
| Critical path | The not-done tasks with the least total float, computed from the dependency graph (section 9). **Not the same thing as a `critical` task.** A task can be either, both or neither |
| Due date | `L − due_offset_days`. A task is on time if it is done on or before its due date |
| Overdue | Not done, and today is after its due date |
| Gate | A checkpoint at `L − offset_days` (T-30, T-14, T-7, launch day) with criteria |
| RACI | Per workstream: Responsible, Accountable, Consulted, Informed people. Exactly one Accountable is expected |
| Day | A calendar date `YYYY-MM-DD`. Every duration and offset is a whole number of calendar days |
| Event | One attempted change to a launch. The ordered event list is the launch's only stored truth |
| bps | Basis points: 10,000 bps is the whole. Integer, floor division |

## 3. Design rules (the non-negotiables)

1. **Pure engines, `today` as an argument.** Every rule in this document is a pure function under `src/lib/launch/`
   that imports only itself and `zod`. No clock, randomness, network, environment, database or framework.
2. **Integer days.** A date is a `YYYY-MM-DD` string; arithmetic is on integer day numbers (days since 1970-01-01,
   civil-calendar arithmetic). No `Date` object under `src/lib/launch/`, no float, no `toFixed`, no `parseFloat`.
   Proportions are basis points by floor division through one helper.
3. **Nothing derived is stored.** Readiness, gate status, due dates, float, the critical path and the decision checks
   are computed on read. A date of fact (done on, decided on) may be stored.
4. **Append-only events, one lifecycle function.** State changes only by replaying the event log through the one
   lifecycle function. A refused event is still recorded with its result code.
5. **Rules are data.** Workstreams, tasks, gates, criteria, readiness severities and the decision policy come from
   validated configuration, never from engine code.
6. **Closed sets, fixed order, all that apply.** Every refusal, reason and result code below belongs to a closed set
   with a stated order, and every code that applies is reported. A new code needs a `DECISIONS.md` row first.
7. **Deterministic.** The same inputs give byte-identical canonical JSON. Every list has a stated order: workstreams in
   template order, tasks in topological order (section 8.2), keys by code point.
8. **Code checks; people decide.** The engine checks a go/no-go decision against the policy; a person makes it. The
   assist only drafts text; it never sets a status, a vote, a decision or a date.

## 4. Launch lifecycle (state machine)

### 4.1 States

| State | Meaning |
|---|---|
| `none` | Before the first event (no launch yet) |
| `draft` | Created; the lead is setting it up |
| `planning` | The plan is submitted; RACI and tasks are being filled |
| `readiness` | Work under way; the board is the source of truth |
| `decision` | The go/no-go meeting is open; votes are being recorded |
| `go` | The approver decided go or conditional go; waiting for launch day |
| `launched` | Launch day was marked (the in-app launch of an invented product; never a claim about this app) |
| `on_hold` | Paused by the lead or the sponsor; remembers where it resumes to |
| `closed` | Terminal. Launched and every condition met |
| `cancelled` | Terminal. Stopped by the sponsor |

### 4.2 Events, transitions and who may send them

Launch roles (section 13): `lead` (the actor of `create`), `sponsor` and `approver` (named in `create`), and per
workstream the RACI's Accountable (`A`) and Responsible (`R`) people. "Owner of W" means A or R of workstream W.

| Event | Payload | Allowed in | Who | Goes to | Preconditions (detail codes) |
|---|---|---|---|---|---|
| `create` | `name`, `kind` (`product`/`campaign`/`rebrand`), `launch_date`, `sponsor`, `approver` | `none` | anyone (becomes lead) | `draft` | `launch_date` after `on` (`NEW_DATE_INVALID`) |
| `submit_plan` | none | `draft` | lead | `planning` | |
| `set_raci` | `workstream`, `role` (`R`/`A`/`C`/`I`), `people` (list; `A` holds at most one) | `draft`, `planning`, `readiness` | lead | same | |
| `open_readiness` | none | `planning` | lead | `readiness` | every workstream has an A (`MISSING_ACCOUNTABLE`) |
| `update_task` | `task`, and one or more of `status`, `remaining_days`, `note` | `planning`, `readiness`, `decision`, `go` | lead, or owner of the task's workstream | same | |
| `move_launch_date` | `new_date` | `planning`, `readiness`, `on_hold`, `go` | lead | same, except `go` goes to `readiness` | `new_date` after `on` (`NEW_DATE_INVALID`) |
| `open_decision` | none | `readiness` | lead | `decision` (a new meeting, no votes) | |
| `vote` | `workstream`, `vote` (`go`/`go_with_conditions`/`no_go`), `reason` | `decision` | the A of that workstream | same (the latest vote per workstream counts) | |
| `decide` | `outcome` (`go`/`conditional_go`/`no_go`/`hold`), `reason`, `override_reason`, `conditions`, `new_launch_date` | `decision` | approver | `go` / `go` / `readiness` / `on_hold` (resumes to `readiness`) | the decision checks of section 11 |
| `meet_condition` | `condition` (id) | `go`, `launched` | lead, or the condition's owner | same | |
| `mark_launched` | none | `go` | lead | `launched` | `on` is on or after `L` (`BEFORE_LAUNCH_DATE`) |
| `close` | none | `launched` | lead | `closed` | every condition met (`CONDITIONS_OPEN`) |
| `hold` | `reason` | `planning`, `readiness`, `decision`, `go` | lead or sponsor | `on_hold` | |
| `resume` | none | `on_hold` | lead or sponsor | where it was held from: `planning` → `planning`; `readiness`, `decision`, `go` → `readiness` | |
| `cancel` | `reason` | every state except `none`, `closed`, `cancelled` | sponsor | `cancelled` | |

Effects worth stating:

- `update_task` with `status: done` sets `done_on` to the event's `on` and clears `remaining_days`. Any other status on
  a done task clears `done_on`. `remaining_days` is a whole number ≥ 0. A `note` is appended to the task's notes.
- `move_launch_date` and an accepted `no_go` with `new_launch_date` change `L`. Every due date and gate date is
  derived from `L`, so they all move with it (Decision 5).
- Leaving `decision` ends the meeting; its votes stay in the log but do not count in a later meeting.
- Holding from `decision` or `go`, or moving the date in `go`, voids the decision: the launch must pass a new meeting.
- `decide` with `no_go` and a `new_launch_date` moves `L` as part of the same event.

### 4.3 Result codes

Each event gets **exactly one** result code, the first that applies in this order. A refused event is recorded and
changes nothing.

| Order | Code | When |
|---|---|---|
| 1 | `INVALID_PAYLOAD` | The payload fails its schema, names an unknown task, workstream or condition, puts more than one person in a RACI `A`, or repeats a `seq` |
| 2 | `OUT_OF_ORDER` | `on` is earlier than the `on` of the latest earlier event whose code was `OK` (Decision 13) |
| 3 | `INVALID_TRANSITION` | The event is not allowed in the current state |
| 4 | `NOT_PERMITTED` | The actor does not hold a role that may send it |
| 5 | `PRECONDITION_FAILED` | One or more detail codes apply; all are reported, in the order of section 11.2 |
| 6 | `OK` | Applied |

Events are replayed in `seq` order whatever order they arrive in. `seq` starts at 1 and is unique. Reference checks
(an unknown task, workstream or condition) are part of `INVALID_PAYLOAD`, so they rank above `INVALID_TRANSITION`: an
unknown condition sent to a `closed` launch is `INVALID_PAYLOAD`. A `vote` other than `go`, a `hold` and a `cancel`
without a non-empty `reason` fail their schema (`INVALID_PAYLOAD`); `REASON_REQUIRED` is only for `decide`.

### 4.4 Worked examples (lifecycle)

Both use the **mini template** (section 5.3): workstreams `pmm` and `legal`; tasks `pmm.brief` (3 days, due offset 5,
critical) and `legal.review` (2 days, depends on `pmm.brief`, due offset 2, critical); one gate `g2` at offset 2 whose
criterion `g2.done` needs every task due by the gate done by the gate.

**LC-01: a launch from create to closed.** Launch date 2027-04-12, so `pmm.brief` is due 2027-04-07, `legal.review` is
due 2027-04-10, and gate `g2` falls on 2027-04-10.

| seq | on | actor | event | Code | Why / state after |
|---|---|---|---|---|---|
| 1 | 2027-03-01 | p.imani | `create` {name "Tindle 2 pilot", kind product, launch_date 2027-04-12, sponsor p.odile, approver p.wen} | **OK** | `draft`; p.imani is lead |
| 2 | 2027-03-01 | p.imani | `open_readiness` | **INVALID_TRANSITION** | not allowed in `draft` |
| 3 | 2027-03-01 | p.wen | `submit_plan` | **NOT_PERMITTED** | allowed in `draft`, but only the lead may send it |
| 4 | 2027-03-02 | p.imani | `submit_plan` | **OK** | `planning` |
| 5 | 2027-03-02 | p.imani | `set_raci` {pmm, A, [p.bram]} | **OK** | |
| 6 | 2027-03-03 | p.imani | `open_readiness` | **PRECONDITION_FAILED** [`MISSING_ACCOUNTABLE` [legal]] | `legal` has no A |
| 7 | 2027-03-01 | p.imani | `set_raci` {legal, A, [p.ines]} | **OUT_OF_ORDER** | latest `OK` before it is seq 5 on 2027-03-02; 03-01 is earlier |
| 8 | 2027-03-03 | p.imani | `set_raci` {legal, A, [p.ines]} | **OK** | |
| 9 | 2027-03-03 | p.imani | `open_readiness` | **OK** | `readiness` |
| 10 | 2027-03-04 | p.ines | `update_task` {pmm.brief, status done} | **NOT_PERMITTED** | p.ines owns `legal`, not `pmm` |
| 11 | 2027-03-04 | p.bram | `update_task` {pmm.brief, status in_progress} | **OK** | |
| 12 | 2027-04-06 | p.bram | `update_task` {pmm.brief, status done} | **OK** | `done_on` 2027-04-06, a day before its due date |
| 13 | 2027-04-08 | p.imani | `open_decision` | **OK** | `decision`, meeting with no votes |
| 14 | 2027-04-08 | p.bram | `vote` {pmm, go} | **OK** | |
| 15 | 2027-04-08 | p.wen | `decide` {go} | **PRECONDITION_FAILED** [`VOTES_MISSING` [legal]] | `legal` has not voted |
| 16 | 2027-04-08 | p.ines | `vote` {legal, go_with_conditions, reason "review not finished"} | **OK** | |
| 17 | 2027-04-08 | p.wen | `decide` {go} | **PRECONDITION_FAILED** [`CONDITIONS_REQUIRED`] | a `go_with_conditions` vote stands, and a plain `go` carries no conditions |
| 18 | 2027-04-08 | p.wen | `decide` {conditional_go, conditions [{id c1, text "Legal review done before launch", owner p.ines, due 2027-04-11}]} | **OK** | `go`. Readiness at the decision: **ready** (below) |
| 19 | 2027-04-09 | p.ines | `update_task` {legal.review, status done} | **OK** | allowed in `go` |
| 20 | 2027-04-11 | p.imani | `mark_launched` | **PRECONDITION_FAILED** [`BEFORE_LAUNCH_DATE`] | 2027-04-11 is before L |
| 21 | 2027-04-12 | p.imani | `mark_launched` | **OK** | `launched` |
| 22 | 2027-04-13 | p.imani | `close` | **PRECONDITION_FAILED** [`CONDITIONS_OPEN` [c1]] | c1 is not met |
| 23 | 2027-04-13 | p.ines | `meet_condition` {c1} | **OK** | p.ines owns c1 |
| 24 | 2027-04-13 | p.imani | `close` | **OK** | `closed` |
| 25 | 2027-04-14 | p.ines | `update_task` {legal.review, status in_progress} | **INVALID_TRANSITION** | `closed` is terminal |

Readiness at seq 18 (today 2027-04-08): both workstreams have an A. `pmm.brief` is done. `legal.review` is not done, due
2027-04-10, so not overdue; its only dependency is done, so nothing blocks it. Gate `g2` (2027-04-10) is after today, so
no gate criterion can be unmet. No reason applies to either workstream: overall **ready**, so no override reason is
needed. The seq-18 decision checks: every workstream voted (pmm go, legal go_with_conditions); no `no_go`;
`conditional_go` carries one condition, owned, due 2027-04-11, which is not after L. No code applies.

Final: state **closed**, L **2027-04-12**, decision **conditional_go** on 2027-04-08 with readiness **ready**,
condition c1 **met on 2027-04-13**. Codes by seq: OK, INVALID_TRANSITION, NOT_PERMITTED, OK, OK, PRECONDITION_FAILED,
OUT_OF_ORDER, OK, OK, NOT_PERMITTED, OK, OK, OK, OK, PRECONDITION_FAILED, OK, PRECONDITION_FAILED, OK, OK,
PRECONDITION_FAILED, OK, PRECONDITION_FAILED, OK, OK, INVALID_TRANSITION: **15 OK, 10 refused**.

**LC-02: hold, a moved date, a no-go and a cancel.** Mini template, launch date 2027-04-12.

| seq | on | actor | event | Code | Why / state after |
|---|---|---|---|---|---|
| 1 | 2027-03-01 | p.imani | `create` {name "Tindle 2 regional", kind campaign, launch_date 2027-04-12, sponsor p.odile, approver p.wen} | **OK** | `draft` |
| 2 | 2027-03-01 | p.imani | `submit_plan` | **OK** | `planning` |
| 3 | 2027-03-01 | p.imani | `set_raci` {pmm, A, [p.bram]} | **OK** | |
| 4 | 2027-03-01 | p.imani | `set_raci` {legal, A, [p.ines]} | **OK** | |
| 5 | 2027-03-02 | p.imani | `open_readiness` | **OK** | `readiness` |
| 6 | 2027-03-05 | p.odile | `hold` {reason "budget review"} | **OK** | `on_hold`, resumes to `readiness` |
| 7 | 2027-03-06 | p.odile | `hold` {reason "again"} | **INVALID_TRANSITION** | already `on_hold` |
| 8 | 2027-03-09 | p.imani | `move_launch_date` {2027-03-08} | **PRECONDITION_FAILED** [`NEW_DATE_INVALID`] | 2027-03-08 is not after 2027-03-09 |
| 9 | 2027-03-09 | p.imani | `move_launch_date` {2027-04-26} | **OK** | L = 2027-04-26 |
| 10 | 2027-03-10 | p.bram | `resume` | **NOT_PERMITTED** | only the lead or the sponsor |
| 11 | 2027-03-10 | p.odile | `resume` | **OK** | `readiness` |
| 12 | 2027-04-19 | p.imani | `open_decision` | **OK** | `decision` |
| 13 | 2027-04-19 | p.ines | `vote` {legal, no_go, reason "claims unverified"} | **OK** | |
| 14 | 2027-04-19 | p.wen | `decide` {no_go, reason "legal holds", new_launch_date 2027-04-19} | **PRECONDITION_FAILED** [`NEW_DATE_INVALID`] | 2027-04-19 is not after 2027-04-19 |
| 15 | 2027-04-19 | p.wen | `decide` {no_go, reason "legal holds", new_launch_date 2027-05-10} | **OK** | `readiness`; L = 2027-05-10 |
| 16 | 2027-04-20 | p.imani | `cancel` {reason "market change"} | **NOT_PERMITTED** | only the sponsor |
| 17 | 2027-04-20 | p.odile | `cancel` {reason "market change"} | **OK** | `cancelled` |

Final: state **cancelled**, L **2027-05-10**, decision **no_go** on 2027-04-19. **12 OK, 5 refused.** A `no_go` needs
neither every vote nor a readiness check (section 11.1).

## 5. Templates as data

### 5.1 Shape

```json
{
  "key": "product-launch", "version": 1, "kind": "product", "illustrative": true,
  "workstreams": [{ "key": "pmm", "name": "Product marketing" }],
  "tasks": [{
    "key": "pmm.positioning", "workstream": "pmm", "title": "Positioning approved",
    "duration_days": 10, "due_offset_days": 30, "critical": true, "depends_on": []
  }],
  "gates": [{
    "key": "t30", "label": "T-30", "offset_days": 30,
    "criteria": [
      { "id": "t30.positioning", "kind": "task_done", "task": "pmm.positioning" },
      { "id": "t30.raci", "kind": "accountable_named" }
    ]
  }]
}
```

- `duration_days`: integer ≥ 1. `due_offset_days`: integer ≥ 1, so a task's due date is before launch day and a task
  on time (ready on due + 1 ≤ L) never makes the schedule late on its own. Gate `offset_days`: integer ≥ 0. Keys match `^[a-z][a-z0-9_.-]*$`.
- `depends_on`: finish-to-start. A task cannot start before every task it depends on is done.
- Criterion kinds (closed set): `task_done` {`task`}; `due_tasks_done` {`critical_only`: boolean, `workstreams`:
  `"all"` or a list}; `accountable_named` {`workstreams`: `"all"` or a list; default `"all"`}.

### 5.2 Validation (at load and at upload)

All codes that apply are reported, in this order, each with its items sorted by code point:

| Order | Code | Items |
|---|---|---|
| 1 | `DUPLICATE_KEY` | a key used twice within one kind: workstream keys, task keys, gate keys, criterion ids. Only the first of duplicate tasks enters the graph |
| 2 | `UNKNOWN_WORKSTREAM` | `task:workstream`, or a criterion's `id:workstream` |
| 3 | `UNKNOWN_TASK` | `task:dependency` for `depends_on`, or a criterion's `id:task` |
| 4 | `CYCLE` | the cycle as a list of task keys (below) |
| 5 | `DUPLICATE_GATE_OFFSET` | `offset` as a decimal string |

A launch's RACI is checked at write time, not in the template: `A` holds at most one person (`INVALID_PAYLOAD`
otherwise).

**Cycle detection.** Run section 8.2's topological sort over the known edges. If tasks remain, a cycle exists. Start at
the remaining task whose key is smallest by code point; repeatedly step to its smallest-keyed dependency that also
remains; stop at the first task seen twice. The reported cycle is the walk from that task's first visit to its second,
so it begins and ends with the same key. Message: `a depends on b depends on … depends on a`. Only one cycle is
reported even if there are several; a template with a cycle is refused, so the next cycle shows after the first is fixed.

### 5.3 The two illustrative templates

**Product template** `product-launch` v1 (illustrative). Workstreams in order: `pmm` Product marketing, `web` Web,
`sales` Sales enablement, `legal` Legal, `ops` Ops, `comms` Comms.

| Task | Workstream | Days | Due offset | Critical | Depends on |
|---|---|---|---|---|---|
| `pmm.positioning` | pmm | 10 | 30 | yes | |
| `pmm.messaging` | pmm | 7 | 24 | | pmm.positioning |
| `web.page_build` | web | 10 | 14 | | pmm.messaging |
| `web.qa` | web | 3 | 8 | yes | web.page_build, legal.claims_review |
| `sales.deck` | sales | 5 | 18 | | pmm.messaging |
| `sales.training` | sales | 2 | 10 | | sales.deck, legal.claims_review |
| `legal.claims_review` | legal | 5 | 18 | yes | pmm.messaging |
| `legal.trademark` | legal | 20 | 14 | yes | |
| `ops.sku_setup` | ops | 15 | 21 | yes | |
| `ops.support_kb` | ops | 4 | 7 | | legal.claims_review |
| `comms.press_release` | comms | 4 | 10 | | legal.claims_review |
| `comms.media_briefing` | comms | 3 | 3 | | comms.press_release |

| Gate | Label | Offset | Criteria |
|---|---|---|---|
| `t30` | T-30 | 30 | `t30.positioning`: task_done `pmm.positioning`; `t30.raci`: accountable_named, all |
| `t14` | T-14 | 14 | `t14.critical`: due_tasks_done, critical only, all workstreams |
| `t7` | T-7 | 7 | `t7.all_due`: due_tasks_done, all tasks, all workstreams |
| `t0` | Launch day | 0 | `t0.all_due`: due_tasks_done, all tasks, all workstreams |

**Mini template** `mini-launch` v1 (illustrative, for the lifecycle examples): workstreams `pmm` Product marketing,
`legal` Legal; tasks `pmm.brief` (pmm, 3 days, due offset 5, critical, no dependencies) and `legal.review` (legal, 2
days, due offset 2, critical, depends on `pmm.brief`); gate `g2` "T-2" at offset 2 with criterion `g2.done`:
due_tasks_done, all tasks, all workstreams.

### 5.4 Worked examples (templates and the dependency graph)

**TM-01: the product template is valid; its topological order.** No duplicate keys, every workstream and dependency is
known, offsets 30, 14, 7, 0 are distinct. Kahn's sort, always taking the smallest ready key by code point:

1. Ready (no dependencies): `legal.trademark`, `ops.sku_setup`, `pmm.positioning`. Take `legal.trademark`, then
   `ops.sku_setup`, then `pmm.positioning`, which frees `pmm.messaging`.
2. Take `pmm.messaging`; frees `legal.claims_review`, `sales.deck`, `web.page_build`.
3. Ready: `legal.claims_review`, `sales.deck`, `web.page_build`. Take `legal.claims_review`; frees
   `comms.press_release` and `ops.support_kb` (`sales.training` still waits for `sales.deck`, `web.qa` for
   `web.page_build`).
4. Ready: `comms.press_release`, `ops.support_kb`, `sales.deck`, `web.page_build`. Take `comms.press_release`; frees
   `comms.media_briefing`, which is now the smallest: take it. Then `ops.support_kb`, then `sales.deck` (frees
   `sales.training`), then `sales.training`, then `web.page_build` (frees `web.qa`), then `web.qa`.

Order: **legal.trademark, ops.sku_setup, pmm.positioning, pmm.messaging, legal.claims_review, comms.press_release,
comms.media_briefing, ops.support_kb, sales.deck, sales.training, web.page_build, web.qa**. Validation codes: **none**.

**TM-02: a three-task cycle.** Tasks `x` (depends on `z`), `y` (depends on `x`), `z` (depends on `y`), all in one
workstream. Nothing is ready, so all three remain. Start at `x` (smallest); its only remaining dependency is `z`; `z`'s
is `y`; `y`'s is `x`, seen before. Codes: **[CYCLE]**, cycle **[x, z, y, x]**, message "x depends on z depends on y
depends on x".

**TM-03: a task that depends on a cycle is not part of it.** TM-02 plus `w` (depends on `x`). `w` waits for `x`, so
four remain. Start at `w` (smallest), step to `x`, then `z`, `y`, `x`: `x` is the first seen twice. The cycle starts at
`x`'s first visit: **[x, z, y, x]**. `w` is not reported.

**TM-04: a task that depends on itself.** `a` depends on `a`. Start at `a`; its smallest remaining dependency is `a`.
Codes: **[CYCLE]**, cycle **[a, a]**, message "a depends on a".

**TM-05: several faults at once.** Workstreams `pmm`; tasks `p1` (pmm, no dependencies), `p1` again (pmm), `p2`
(workstream `brand`, depends on `p9`); gates `g1` and `g2`, both offset 7. Codes in order: **DUPLICATE_KEY [p1];
UNKNOWN_WORKSTREAM [p2:brand]; UNKNOWN_TASK [p2:p9]; DUPLICATE_GATE_OFFSET [7]**. No `CYCLE`: the unknown edge is
ignored and the known graph is acyclic.

## 6. Readiness

### 6.1 Inputs

A **snapshot** of a launch: the template, `L`, `plan_start` (the plan-mode anchor of section 9), the RACI, and each task's `status` (`not_started`, `in_progress`,
`blocked`, `done`), `done_on`, `remaining_days`. Plus `today`. A snapshot with a `done_on` after `today` is invalid and refused. Every task's due date is `L − due_offset_days`.

### 6.2 Reasons (closed set, this order)

| Order | Code | Applies to workstream W when | Items |
|---|---|---|---|
| 1 | `MISSING_ACCOUNTABLE` | W's RACI has no A | `[]` |
| 2 | `OVERDUE_CRITICAL` | a `critical` task of W is not done and `today` is after its due date | task keys |
| 3 | `BLOCKED_DEPENDENCY` | a not-done task T of W depends on a task D that is not done and is either `blocked` or overdue | `T:D` pairs |
| 4 | `UNMET_GATE_CRITERION` | a gate dated on or before `today` has a criterion whose status is `unmet` (section 7) and that criterion is attributed to W | criterion ids |
| 5 | `OVERDUE_TASK` | a task of W that is **not** `critical` is not done and `today` is after its due date | task keys |

**Item order.** Within every reason, items are strings sorted by code point (a `T:D` pair is sorted as one string),
and duplicates are dropped. This is the same rule as sections 5.2 and 11.2.

A task's own `blocked` status is not a reason for its own workstream; it shows on the board as the task's status, and
it becomes `BLOCKED_DEPENDENCY` for every not-done task that depends on it. D may be in any workstream.

### 6.3 Severity is data

`config/launchkit/readiness-rules.json` (illustrative defaults):

| Code | Severity |
|---|---|
| `MISSING_ACCOUNTABLE` | `not_ready` |
| `OVERDUE_CRITICAL` | `not_ready` |
| `BLOCKED_DEPENDENCY` | `at_risk` |
| `UNMET_GATE_CRITERION` | `not_ready` |
| `OVERDUE_TASK` | `at_risk` |

A severity is `not_ready`, `at_risk` or `off`. An `off` code is not evaluated and not reported.

**Workstream status:** `not_ready` if any reported reason has severity `not_ready`; else `at_risk` if any reason is
reported; else `ready`. **Overall status:** the worst workstream status (`not_ready` > `at_risk` > `ready`), with the
lists of `not_ready` and `at_risk` workstreams in template order. **Done share:** per workstream, tasks done × 10,000
÷ tasks (floor), in bps; `null` when the workstream has no tasks.

### 6.4 The snapshots used in the examples

Product template, L = **2027-03-15**, `plan_start` 2027-02-01. Due dates: positioning 02-13, messaging 02-19, claims_review 02-25, page_build
03-01, qa 03-07, deck 02-25, training 03-05, sku_setup 02-22, support_kb 03-08, press_release 03-05, media_briefing
03-12, trademark 03-01 (all 2027).

**S1** (RACI: A for every workstream except `comms`, whose RACI has only R = p.mara):

| Task | Status | done_on | remaining_days |
|---|---|---|---|
| pmm.positioning | done | 2027-02-12 | |
| pmm.messaging | done | 2027-02-20 | |
| legal.claims_review | in_progress | | 2 |
| web.page_build | in_progress | | 4 |
| web.qa | not_started | | |
| sales.deck | done | 2027-02-24 | |
| sales.training | not_started | | |
| ops.sku_setup | done | 2027-02-15 | |
| ops.support_kb | not_started | | |
| comms.press_release | blocked | | |
| comms.media_briefing | not_started | | |
| legal.trademark | in_progress | | 3 |

**S2** (RACI: an A for all six workstreams, `comms` A = p.mara): positioning done 2027-02-12, messaging done
2027-02-18, claims_review done 2027-02-24, deck done 2027-02-23, sku_setup done 2027-02-15; page_build and trademark
`in_progress` with no `remaining_days`; the other five `not_started`.

**S3**: S2 with `legal.trademark` done on 2027-03-02.

### 6.5 Worked examples (readiness)

**RD-01: S1 on 2027-02-26.** Overdue (due before 02-26, not done): only `legal.claims_review` (due 02-25), which is
critical.

- `pmm`: both tasks done; A present. No reason: **ready**, done share 2 × 10000 ÷ 2 = **10000**.
- `web`: `web.qa` depends on `legal.claims_review` (not done, overdue) → `BLOCKED_DEPENDENCY [web.qa:legal.claims_review]`.
  `web.page_build` depends only on `pmm.messaging` (done). No overdue task. **at_risk**, done share **0**.
- `sales`: `sales.training` depends on `legal.claims_review` → `BLOCKED_DEPENDENCY [sales.training:legal.claims_review]`.
  **at_risk**, done share 1 × 10000 ÷ 2 = **5000**.
- `legal`: `OVERDUE_CRITICAL [legal.claims_review]`. `legal.trademark` is due 03-01, not overdue. **not_ready**, **0**.
- `ops`: `BLOCKED_DEPENDENCY [ops.support_kb:legal.claims_review]`. **at_risk**, **5000**.
- `comms`: `MISSING_ACCOUNTABLE []`; `BLOCKED_DEPENDENCY [comms.media_briefing:comms.press_release,
  comms.press_release:legal.claims_review]` (press_release is `blocked`; claims_review is overdue);
  `UNMET_GATE_CRITERION [t30.raci]` (gate T-30, 2027-02-13, is past, and `comms` has no A; section 7, GT-01).
  **not_ready**, **0**.
- Overall **not_ready**; not ready: **[legal, comms]**; at risk: **[web, sales, ops]**.

**RD-02: S2 on 2027-02-26.** Due before 02-26: positioning, messaging, claims_review, deck, sku_setup, all done. No
not-done task depends on an overdue or blocked task (qa waits on page_build, in progress and due 03-01; media_briefing
waits on press_release, not started and due 03-05). Gate T-30 is met (GT-04). Every workstream **ready**; overall
**ready**. Done shares: pmm **10000**, web **0**, sales **5000**, legal **5000**, ops **5000**, comms **0**.

**RD-03: S1 on 2027-02-26, with `BLOCKED_DEPENDENCY` set to `not_ready`.** Same reasons as RD-01. `web`, `sales` and
`ops` now carry a `not_ready` reason: every workstream except `pmm` is **not_ready**. Overall **not_ready**; not ready:
**[web, sales, legal, ops, comms]**; at risk: **[]**.

**RD-04: S2 on 2027-03-02.** Now overdue: `web.page_build` (due 03-01, not critical) and `legal.trademark` (due 03-01,
critical). Gate T-14 (2027-03-01) is past and `t14.critical` is unmet because `legal.trademark` is not done; that
criterion is attributed to `legal` (section 7.2).

- `web`: `BLOCKED_DEPENDENCY [web.qa:web.page_build]`, `OVERDUE_TASK [web.page_build]` → **at_risk**.
- `legal`: `OVERDUE_CRITICAL [legal.trademark]`, `UNMET_GATE_CRITERION [t14.critical]` → **not_ready**.
- `pmm`, `sales`, `ops`, `comms`: no reason (training and press_release are due 03-05) → **ready**.
- Overall **not_ready**; not ready **[legal]**; at risk **[web]**.

## 7. Gates

### 7.1 Gate date and criterion status

Gate date `G = L − offset_days`. A criterion's status at `today`:

- `task_done` {task}: **satisfied now** if the task is done; **on time** if `done_on ≤ G`.
- `due_tasks_done`: the set is every task (in the named workstreams; critical only if `critical_only`) whose due date is
  on or before `G`. **Satisfied now** if every task in the set is done; **on time** if each was done on or before `G`.
  An empty set is satisfied and on time.
- `accountable_named`: **satisfied now** if every named workstream has an A. It has no history, so on time = satisfied.

| Gate date vs `today` | Criterion status |
|---|---|
| `G` after `today` | `met` if satisfied now, else `pending` |
| `G` on or before `today` | `met` if satisfied now and on time; `met_late` if satisfied now but not on time; `unmet` if not satisfied now |

Gate status: if `G` is after `today`, **`upcoming`**; otherwise **`unmet`** if any criterion is unmet, else
**`met_late`** if any is met late, else **`met`**.

### 7.2 Attribution

An `unmet` criterion is attributed to: for `task_done`, the task's workstream; for `due_tasks_done`, the workstreams of
the tasks in its set that are not done; for `accountable_named`, the named workstreams with no A. Those workstreams get
`UNMET_GATE_CRITERION` (section 6.2).

### 7.3 Worked examples (gates)

**GT-01: S1 on 2027-02-26, gate T-30 (G = 2027-03-15 − 30 = 2027-02-13).** `t30.positioning`: done 02-12 ≤ 02-13,
**met**. `t30.raci`: `comms` has no A, **unmet**, attributed to [comms]. Gate **unmet**.

**GT-02: S1 on 2027-02-26, gate T-14 (G = 2027-03-01).** G is after today: gate **upcoming**. `t14.critical`'s set
(critical tasks due on or before 03-01): positioning (02-13), claims_review (02-25), sku_setup (02-22), trademark
(03-01). Not all done (claims_review, trademark) → **pending**.

**GT-03: S3 on 2027-03-02, gate T-14 (G = 2027-03-01).** Same set; all four done now. Trademark was done 03-02, after
G → **met_late**. Gate **met_late**.

**GT-04: S2 on 2027-02-26, gate T-30.** `t30.positioning` **met** (02-12 ≤ 02-13); `t30.raci` **met** (every
workstream has an A). Gate **met**.

## 8. Days and the graph

### 8.1 Day arithmetic

A date `YYYY-MM-DD` maps to a day number (days since 1970-01-01) by civil-calendar arithmetic (proleptic Gregorian;
leap years every 4, not every 100, every 400). Every date difference is a difference of day numbers. Known answers the
tests pin: 1970-01-01 → 0; 2027-01-01 → 20819; 2028-02-29 exists and 2027-02-29 does not; the day after 2027-12-31 is
2028-01-01; 2027-03-15 − 30 days = 2027-02-13.

### 8.2 Topological order

Kahn's algorithm over the `depends_on` edges, always removing the ready task with the smallest key by code point. This
order is independent of the order tasks are listed in, and it is the order every task list in section 9 uses.

## 9. Schedule, critical path and slip simulator

### 9.1 Model

Whole calendar days; finish-to-start dependencies; no resource limits.

- A task that starts on day `s` and takes `d` days occupies days `s … s+d−1`. Its **ready-on** day is `s + d`: the first
  day its output is available and a dependent may start. A task done on day `x` is ready on `x + 1`.
- **Forward pass.** `start(t) = max(anchor, start_no_earlier(t), ready_on(p) for every p in depends_on)`;
  `ready_on(t) = start(t) + days(t)`.
  - **Plan mode:** `anchor` is the plan start; every task counts as not done and takes `duration_days`.
  - **As-of mode:** `anchor` is `today`. A done task is ready on `done_on + 1` and is not scheduled. A not-done task
    takes `remaining_days` if set, else `duration_days` (Decision 4).
- **Backward pass**, over not-done tasks against the launch date: `latest_ready(t) = min(L, latest_start(s) for every
  not-done s that depends on t)`; `latest_start(t) = latest_ready(t) − days(t)`; **float** `= latest_start − start`.
- **Earliest launch** = the latest ready-on day over not-done tasks (the anchor if there are none). **Slack** =
  `L − earliest launch` in days; negative means the plan cannot meet L. **Launch must move** = `max(0, −slack)` days.
- **Critical path** = the not-done tasks whose float equals the least float among not-done tasks, in topological order.
- **Late** = not-done tasks whose ready-on is after `due + 1` (they would finish after their due date), with
  `late_days = ready_on − (due + 1)`, in topological order.

### 9.2 Slip simulator

Input: a snapshot, a mode, and one change (a change naming a done task, in as-of mode, is refused as invalid input): `duration` {task, days} (a new duration, or remaining days in as-of mode),
`start_no_earlier` {task, date}, or `launch_date` {date}. It runs the schedule before and after and reports:

- `moved`: every task whose ready-on changed, `{task, from, to, delta_days}`, in topological order;
- `gates_moved`: every gate whose date changed, `{gate, from, to}`, in template order;
- the after-schedule's earliest launch, slack, launch-must-move days, critical path and late list.

Moving L moves every due date and gate date with it (Decision 5) and leaves ready-on days where they are.

### 9.3 Worked examples (schedule)

Product template, plan mode, anchor `plan_start` **2027-02-01**, L **2027-03-15**. Below, `rN` means day
2027-02-01 + N, so L = r42. Conversions used: r10 02-11, r15 02-16, r17 02-18, r20 02-21, r22 02-23, r24 02-25,
r26 02-27, r27 02-28, r28 03-01, r29 03-02, r30 03-03, r31 03-04, r32 03-05, r34 03-07, r35 03-08, r37 03-10,
r39 03-12, r40 03-13, r41 03-14, r44 03-17, r45 03-18, r49 03-22. Due days as rN: positioning r12, messaging r18,
claims_review r24, page_build r28, qa r34, deck r24, training r32, sku_setup r21, support_kb r35, press_release r32,
media_briefing r39, trademark r28.

**CP-01: the base plan.** Forward pass in topological order:

| Task | start | ready-on |
|---|---|---|
| legal.trademark | r0 | r20 (02-21) |
| ops.sku_setup | r0 | r15 (02-16) |
| pmm.positioning | r0 | r10 (02-11) |
| pmm.messaging | r10 | r17 (02-18) |
| legal.claims_review | r17 | r22 (02-23) |
| comms.press_release | r22 | r26 (02-27) |
| comms.media_briefing | r26 | r29 (03-02) |
| ops.support_kb | r22 | r26 (02-27) |
| sales.deck | r17 | r22 (02-23) |
| sales.training | max(r22, r22) = r22 | r24 (02-25) |
| web.page_build | r17 | r27 (02-28) |
| web.qa | max(r27, r22) = r27 | r30 (03-03) |

Earliest launch **2027-03-03** (r30); slack 42 − 30 = **12**; launch must move **0**; late **[]** (every ready-on is
at most its due + 1: e.g. qa r30 ≤ r35).

**CP-02: floats of the base plan.** Backward pass from L = r42 (latest start = latest ready − days):

| Task | latest ready | latest start | float |
|---|---|---|---|
| web.qa | r42 | r39 | 39 − 27 = **12** |
| comms.media_briefing | r42 | r39 | 39 − 26 = **13** |
| comms.press_release | r39 (media) | r35 | 35 − 22 = **13** |
| ops.support_kb | r42 | r38 | 38 − 22 = **16** |
| sales.training | r42 | r40 | 40 − 22 = **18** |
| sales.deck | r40 (training) | r35 | 35 − 17 = **18** |
| web.page_build | r39 (qa) | r29 | 29 − 17 = **12** |
| legal.claims_review | min(qa r39, training r40, support_kb r38, press r35) = r35 | r30 | 30 − 17 = **13** |
| pmm.messaging | min(claims r30, page_build r29, deck r35) = r29 | r22 | 22 − 10 = **12** |
| pmm.positioning | r22 (messaging) | r12 | 12 − 0 = **12** |
| ops.sku_setup | r42 | r27 | **27** |
| legal.trademark | r42 | r22 | **22** |

Least float 12. Critical path: **[pmm.positioning, pmm.messaging, web.page_build, web.qa]**. Two of the four are
`critical` tasks; `legal.trademark` and `ops.sku_setup` are `critical` but not on the path (vocabulary, section 2).

**CP-03: S1, as of 2027-02-26 (r25).** Done tasks are ready on done_on + 1: positioning r12, messaging r20, deck r24,
sku_setup r15. Not-done tasks start no earlier than r25:

| Task | days | start | ready-on | latest ready | latest start | float |
|---|---|---|---|---|---|---|
| legal.trademark | 3 (remaining) | r25 | r28 (03-01) | r42 | r39 | 14 |
| legal.claims_review | 2 (remaining) | max(r25, r20) = r25 | r27 (02-28) | min(39, 40, 38, 35) = r35 | r33 | 8 |
| comms.press_release | 4 | r27 | r31 (03-04) | r39 | r35 | 8 |
| comms.media_briefing | 3 | r31 | r34 (03-07) | r42 | r39 | 8 |
| ops.support_kb | 4 | r27 | r31 (03-04) | r42 | r38 | 11 |
| sales.training | 2 | max(r25, r24, r27) = r27 | r29 (03-02) | r42 | r40 | 13 |
| web.page_build | 4 (remaining) | max(r25, r20) = r25 | r29 (03-02) | r39 | r35 | 10 |
| web.qa | 3 | max(r29, r27) = r29 | r32 (03-05) | r42 | r39 | 10 |

Earliest launch **2027-03-07** (r34); slack **8**; critical path **[legal.claims_review, comms.press_release,
comms.media_briefing]**; late **[legal.claims_review, 2 days]** (ready r27 > due r24 + 1 = r25). A task's `blocked`
status does not change the schedule (press_release is scheduled from claims_review's ready-on).

**SL-01: `pmm.messaging` takes 12 days instead of 7 (plan mode).** messaging r10 → r22. Then claims_review r22 → r27;
page_build r22 → r32; deck r22 → r27; qa max(r32, r27) → r35; training max(r27, r27) → r29; support_kb r27 → r31;
press_release r27 → r31; media_briefing r31 → r34. Unchanged: trademark, sku_setup, positioning.

- `moved` (topological order, ready-on before → after, delta): pmm.messaging 02-18 → 02-23 (+5), legal.claims_review
  02-23 → 02-28 (+5), comms.press_release 02-27 → 03-04 (+5), comms.media_briefing 03-02 → 03-07 (+5),
  ops.support_kb 02-27 → 03-04 (+5), sales.deck 02-23 → 02-28 (+5), sales.training 02-25 → 03-02 (+5),
  web.page_build 02-28 → 03-05 (+5), web.qa 03-03 → 03-08 (+5). **9 tasks.**
- Earliest launch **2027-03-08** (r35); slack **7**; must move **0**; `gates_moved` **[]**.
- Late (ready-on vs due + 1): messaging r22 vs r19 → **3**; claims_review r27 vs r25 → **2**; deck r27 vs r25 → **2**;
  page_build r32 vs r29 → **3**; qa r35 vs r35 → on time; the rest on time. Late list: **[pmm.messaging 3,
  legal.claims_review 2, sales.deck 2, web.page_build 3]**.
- Floats: qa 39 − 32 = 7; page_build 29 − 22 = 7; messaging: latest ready min(claims 30, page_build 29, deck 35) = 29,
  latest start 29 − 12 = 17, float 17 − 10 = 7; positioning latest ready 17, latest start 7, float 7; claims_review 30
  − 22 = 8. Least 7: critical path **[pmm.positioning, pmm.messaging, web.page_build, web.qa]** (unchanged).

**SL-02: `legal.claims_review` takes 20 days instead of 5 (plan mode).** claims_review r17 → r37. qa max(r27, r37) =
r37 → r40; training max(r22, r37) = r37 → r39; support_kb r37 → r41; press_release r37 → r41; media_briefing r41 → r44.

- `moved`: legal.claims_review 02-23 → 03-10 (+15), comms.press_release 02-27 → 03-14 (+15), comms.media_briefing
  03-02 → 03-17 (+15), ops.support_kb 02-27 → 03-14 (+15), sales.training 02-25 → 03-12 (+15), web.qa 03-03 → 03-13
  (+10). **6 tasks.**
- Earliest launch **2027-03-17** (r44); slack **−2**; launch must move **2** days.
- Floats against L = r42: media_briefing latest start 39, start 41 → −2; press_release latest ready 39, latest start
  35, start 37 → −2; claims_review latest ready min(qa 39, training 40, support_kb 38, press 35) = 35, latest start 15,
  start 17 → −2; messaging latest ready min(claims 15, page_build 29, deck 35) = 15, latest start 8, start 10 → −2;
  positioning latest ready 8, latest start −2, start 0 → −2; page_build 29 − 17 = 12; qa 39 − 37 = 2; support_kb
  38 − 37 = 1; training 40 − 37 = 3. Least −2: critical path **[pmm.positioning, pmm.messaging, legal.claims_review,
  comms.press_release, comms.media_briefing]**.
- Late: claims_review r37 vs r25 → **12**; press_release r41 vs r33 → **8**; media_briefing r44 vs r40 → **4**;
  support_kb r41 vs r36 → **5**; training r39 vs r33 → **6**; qa r40 vs r35 → **5**. Late list (topological order):
  **[legal.claims_review 12, comms.press_release 8, comms.media_briefing 4, ops.support_kb 5, sales.training 6,
  web.qa 5]**.

**SL-03: the launch date moves from 2027-03-15 to 2027-03-22 (plan mode).** Ready-on days do not depend on L:
`moved` **[]**. `gates_moved`: t30 02-13 → 02-20, t14 03-01 → 03-08, t7 03-08 → 03-15, t0 03-15 → 03-22. Earliest
launch **2027-03-03**; slack 49 − 30 = **19**; critical path unchanged **[pmm.positioning, pmm.messaging,
web.page_build, web.qa]** (every float grows by 7); late **[]**.

**SL-04: `ops.sku_setup` cannot start before 2027-03-03 (r30), plan mode.** sku_setup start r30, ready r45 (03-18). No
task depends on it. `moved`: **[ops.sku_setup 02-16 → 03-18, +30]**. Earliest launch **2027-03-18**; slack **−3**;
must move **3**. sku_setup's float: latest start 42 − 15 = 27, start 30 → −3; every other float is unchanged (least
12). Critical path **[ops.sku_setup]**. Late: sku_setup r45 vs due r21 + 1 = r22 → **[ops.sku_setup 23]**.

## 10. Go/no-go recording

A meeting opens with `open_decision`. Each workstream's Accountable records a vote: `go`, `go_with_conditions` or
`no_go`, with a reason (required for anything but `go`). A later vote from the same workstream replaces the earlier one
for that meeting; both stay in the log. The approver then sends `decide`. The decision record keeps: the outcome, the
date, the reason, the override reason, the conditions (each with id, text, owner, due date, and `met_on` once met), the
votes that stood, and the overall readiness computed at that moment (section 6). Conditions are met by
`meet_condition`; the launch cannot be closed while one is open.

## 11. Decision checks

### 11.1 Policy as data

`config/launchkit/decision-policy.json` (illustrative): `require_all_votes` true, `no_go_vote_blocks_go` true,
`override_reason_when_not_ready` true. Each switch turns its check off when false.

### 11.2 Detail codes (closed set, this order, all that apply)

| Order | Code | Applies when | Items |
|---|---|---|---|
| 1 | `MISSING_ACCOUNTABLE` | `open_readiness` while a workstream has no A | workstreams |
| 2 | `VOTES_MISSING` | outcome `go` or `conditional_go`, `require_all_votes`, and a workstream has no vote in this meeting | workstreams |
| 3 | `NO_GO_VOTE_PRESENT` | outcome `go` or `conditional_go`, `no_go_vote_blocks_go`, and a standing vote is `no_go` | workstreams |
| 4 | `CONDITIONS_REQUIRED` | outcome `conditional_go` with no conditions; or outcome `go` while a standing vote is `go_with_conditions` | `[]` |
| 5 | `CONDITION_INVALID` | a condition with an empty owner or text, a duplicate id, or a due date after L or before `on` | condition ids |
| 6 | `OVERRIDE_REASON_REQUIRED` | outcome `go` or `conditional_go`, `override_reason_when_not_ready`, overall readiness `not_ready`, and no override reason | `[]` |
| 7 | `REASON_REQUIRED` | outcome `no_go` or `hold` with no reason | `[]` |
| 8 | `NEW_DATE_INVALID` | a `new_launch_date` (or `create`'s `launch_date`, or `move_launch_date`'s `new_date`) not after `on` | `[]` |
| 9 | `BEFORE_LAUNCH_DATE` | `mark_launched` before L | `[]` |
| 10 | `CONDITIONS_OPEN` | `close` while a condition is not met | condition ids |

Items are workstreams in template order, or ids by code point. `no_go` and `hold` need neither every vote nor a
readiness check: stopping is always allowed with a reason. `at_risk` never needs an override; only `not_ready` does.

### 11.3 Worked examples (decision checks)

Product template, L 2027-03-15, the decision on 2027-03-10. "Others go" means every workstream not named votes `go`.

- **GN-01.** All six vote go; readiness `ready`; outcome `go`. Codes **[]** → accepted.
- **GN-02.** Comms has not voted; others go; `ready`; `go`. **[VOTES_MISSING [comms]]**.
- **GN-03.** Legal votes `no_go` ("claims not cleared"); others go; readiness `at_risk`; `go`. **[NO_GO_VOTE_PRESENT
  [legal]]**. `at_risk` needs no override.
- **GN-04.** Votes as GN-03; outcome `no_go`, reason "Legal holds the claims", new launch date 2027-03-29. **[]**.
- **GN-05.** All go; readiness `not_ready`; `go` with no override reason. **[OVERRIDE_REASON_REQUIRED]**.
- **GN-06.** As GN-05 with override reason "Sponsor accepts the open trademark risk". **[]**; the record keeps
  readiness `not_ready` and the override reason.
- **GN-07.** Web votes `go_with_conditions` ("QA defects open"); others go; `ready`; `conditional_go` with condition
  c1 (text "Close QA defects", owner p.lucia, due 2027-03-16). **[CONDITION_INVALID [c1]]**: due after L.
- **GN-08.** As GN-07 with c1 due 2027-03-14. **[]**.
- **GN-09.** Comms has not voted; legal votes `no_go`; others go; readiness `not_ready`; `go`, no override.
  **[VOTES_MISSING [comms], NO_GO_VOTE_PRESENT [legal], OVERRIDE_REASON_REQUIRED]**.
- **GN-10.** Any votes; outcome `hold` with no reason. **[REASON_REQUIRED]**.

## 12. Audit trail

The event log is the audit trail. Each row: `seq`, `on` (the date engines see), the stored instant (Phase 2, from
`src/core/clock.ts`), the actor, the event type, the payload, the result code and the detail codes. Refused events are
rows too, so the trail shows every attempt. From Phase 2 a database trigger refuses UPDATE and DELETE on the event
table, and each accepted event also writes the template's `AuditEvent` row through `audit()` in the same transaction.
Template uploads write an audit row with the template key, version and a SHA-256 of its canonical JSON.

## 13. Roles, mapped to the foundation's

The foundation's org role is the security floor; a clone-owned launch role says what a person does on one launch
(Decision 1).

| Persona | Foundation org role (floor) | Launch role |
|---|---|---|
| Launch lead | `admin` or `owner` (only they may create a launch, `org.update`) | `lead`: the actor of `create` |
| Workstream owner | `member` or above | A or R in that workstream's RACI |
| Executive sponsor | `member` or above | `sponsor`, named at `create` |
| Approver | `member` or above | `approver`, named at `create` |
| Anyone else in the org | `member` | reads the board |

Every page and route awaits `requireOrg` first; every server action is built by `orgAction`; a launch from another org
is `notFound()` (foundation INV-01 to INV-04). A person named in a launch role must be a member of the org (checked at
the edge in Phase 2). The `scorekeeper` role has no launch access.

## 14. AI assist, behind a fake

**What it does.** Drafts a short status summary for one workstream from its counts and its task notes. A person reads
it and may copy it. It never sets a status, a vote, a decision or a date, and the engines never read it.

**How.** `ModelPort.complete(prompt) → string | null`. The only adapter is `FakeModel`, which returns the fixture
response stored for that exact prompt, or `null`. No provider SDK, no API key, no network.

**Prompt** (exact): `Draft a short status summary for the <name> workstream.\nTasks done: <done> of <total>. Blocked:
<blocked>.\nOwner notes:\n` followed by `- <note>` lines joined by `\n`, or `(none)`.

**Checks on the response, first failure wins:** `NO_RESPONSE` (null or empty); `TOO_LONG` (over 600 characters);
`INVENTED_NUMBER` (a maximal run of digits that is not equal to a maximal run of digits in the prompt: `1` is not
matched by `12`); `FORBIDDEN_WORD` (a word, meaning a maximal run of ASCII letters, equal to a word from
`config/launchkit/assist.json`, case-insensitive; illustrative list: `ready`, `approved`, `guaranteed`). On a failure
the **template fallback** is used: `<name>: <done> of <total> tasks done, <blocked> blocked.` then `\nOwner notes:\n- …`
or `\nNo owner notes.`. The page labels the text "Draft from a fake model (fixture)" or "Template summary".

### 14.1 Worked examples (assist)

- **AI-01.** Web, done 1 of 2, blocked 0, notes ["Page build finished on time.", "QA starts Monday after copy lock."].
  Fixture: "Web finished the page build; QA starts Monday once copy is locked. 1 of 2 tasks done." Digit runs 1, 2 are
  in the prompt; no forbidden word. Source **fake_model**, text = the fixture, rejection **null**.
- **AI-02.** Same input; fixture "Web is 80% through QA." `80` is not in the prompt: **INVENTED_NUMBER**; source
  **template**, text "Web: 1 of 2 tasks done, 0 blocked.\nOwner notes:\n- Page build finished on time.\n- QA starts
  Monday after copy lock."
- **AI-03.** Comms, done 0 of 2, blocked 1, no notes; no fixture: **NO_RESPONSE**; text "Comms: 0 of 2 tasks done, 1
  blocked.\nNo owner notes."
- **AI-04.** Legal, done 0 of 2, blocked 0, notes ["Claims review waiting on lab results."]; fixture "Legal is ready to
  sign off." **FORBIDDEN_WORD**; text "Legal: 0 of 2 tasks done, 0 blocked.\nOwner notes:\n- Claims review waiting on
  lab results."

## 15. Acceptance criteria

1. Every worked example in this document (LC-01, LC-02, TM-01 to TM-05, RD-01 to RD-04, GT-01 to GT-04, CP-01 to
   CP-03, SL-01 to SL-04, GN-01 to GN-10, AI-01 to AI-04: **36**) is a golden fixture, and `npm run launch:eval`
   reproduces each stated value.
2. `npm run launch:lint` reports no forbidden import or token under `src/lib/launch/`.
3. A dependency cycle is refused with `CYCLE` and the cycle's keys, never a stack overflow or a hang.
4. Shuffling the order of tasks, workstreams, events or object keys in the input gives byte-identical canonical output.
5. Every refused event is recorded with exactly one result code; nothing edits or deletes an event (Phase 2 trigger).
6. No table stores readiness, a gate status, a due date, float or a critical-path flag (Phase 2 structure test).
7. The board shows each status as a word, works at 390 px and with the assist off; an assist draft is labelled as
   coming from a fake model or a template (Phase 3).
8. The foundation's gate stays green: lint, typecheck, test, build, `foundation:drift`, `foundation:check-modules`.

## 16. Non-goals (v1)

Working-day calendars, holidays and time zones; durations in hours; start-to-start or lag dependencies; resource
levelling and capacity; budgets and spend; file uploads; comments and mentions; email, SMS, chat or webhook
notifications (nothing is sent; a notice is a row a person reads); integrations with any project, CRM or work tool;
importing a plan from a spreadsheet; multi-launch portfolio roll-ups; a live model call of any kind.

## 17. Not verified

- Whether these rules match how a real launch team works. They are one reasonable reading, written as data so a team
  could change them; nobody has used them.
- That calendar days are good enough. Real launch plans usually count working days (Decision 2).
- That `remaining_days` entered by owners is honest or current; the schedule is only as good as what people type.
- The critical path assumes unlimited people: two tasks for one owner can run at once in the model.
- The worked examples were derived by hand by the same author who will write the engines; an independent reviewer
  recomputes them before they are frozen (`DECISIONS.md`), and agreement is reported as a count, not as proof.
- Port 9500 against Shane's port table, which this run could not read.

## 18. Decisions for Shane

Each has a default in force; accepting it needs no reply. A changed default that a worked example uses means that
example is re-derived by hand before any fixture changes.

1. **Roles.** (a) Foundation org role as the floor plus a clone-owned launch role per launch (lead, sponsor, approver,
   RACI). (b) Foundation roles only (coarser: any admin could decide). (c) New roles upstream in saas-foundation.
   **Default (a).**
2. **Day unit.** (a) Calendar days everywhere. (b) Working days with a calendar as data (weekends, holidays). **Default
   (a)**; (b) is the first thing to add if a real team uses it.
3. **Done and due semantics.** (a) A task done on day x is ready on x + 1; on time means done on or before the due
   date. (b) Ready the same day. **Default (a).**
4. **Remaining work.** (a) A not-done task takes `remaining_days` if its owner set it, else its full duration. (b)
   Always the full duration. (c) A percentage complete. **Default (a).**
5. **Moving the launch date.** (a) Every offset-derived due date and gate moves with L, including for done tasks. (b)
   Done tasks keep the due date they had. (c) Per-task date overrides. **Default (a).**
6. **Readiness severities.** The table in section 6.3. **Default as written.**
7. **Go while not ready.** (a) Allowed with an override reason, recorded with the readiness at the time. (b) Refused
   outright. **Default (a)**: people decide, the record shows what they knew.
8. **A no-go vote.** (a) Blocks `go` and `conditional_go`. (b) Advisory only. **Default (a).**
9. **Who votes.** (a) The workstream's Accountable. (b) Any A or R of the workstream. **Default (a).**
10. **Assist scope.** (a) Status-summary drafts only. (b) Also draft vote reasons. **Default (a).**
11. **Unused foundation modules.** (a) Keep `notifications`, `sso` and `apikeys`, unwired. (b) Remove them now.
    **Default (a)**, as intake-sla and uptake did.
12. **Critical path when floats tie.** (a) Every not-done task with the least float. (b) One longest chain only.
    **Default (a).**
13. **`OUT_OF_ORDER` reference.** (a) The latest earlier `OK` event. (b) The latest earlier event of any code.
    **Default (a)**: a refused event with a mistyped future date should not block the log.
14. **Illustrative values.** Durations, offsets, dates, gates, the assist's word list and the 600-character limit
    stand as written. **Default: as written.**
