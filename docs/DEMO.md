# launchkit demo: a click-through of Quobble & Fenn

> **Scope honesty.** launchkit is a learning and portfolio project by Lab Intelligence. It is not deployed and nobody
> has used it. Quobble & Fenn, Tindle 2 and every person below are invented; every address is on `example.com`. The
> templates, durations, offsets, gates and severities are illustrative values, not benchmarks or recommendations. The
> optional assist runs on a fake model with a fixture response and a template fallback; nothing calls a model.

**Where the numbers come from.** Every count, date and number of days on this page is printed by
**`npm run launch:demo`**, which replays the four demo launches (`fixtures/demo/launches.json`) through the engines on
the demo's pinned day and checks them against the values derived by hand in `fixtures/demo/DERIVATION.md` (its last
line: `4 launches, 58 events (56 applied, 2 refused); 4 match the hand derivation, 0 differ`). Where another command
printed a number, it is named beside it. "Tindle 2" and the gate labels (T-30, T-14, T-7, T-2) are names, not
figures. The same tour runs in CI as `e2e/launch-demo.spec.ts`, on data written by `npm run seed:launch`.

## Set up (a laptop with Postgres 17)

```bash
npm ci
npm run db:setup      # creates the databases and .env.local (which sets DEMO_MODE=1)
npm run seed:launch   # the Quobble & Fenn demo; idempotent; refuses a database not on this machine
npm run dev           # then open /demo on the address it prints
```

`seed:launch` writes nine invented people (`npm run launch:demo` lists them) as demo accounts, then the four launches
event by event through the same store the pages use, and pins the demo's day with the org's `edge` document. A pinned
day is honoured only while `DEMO_MODE=1` (D-067), so every page reads **as of 2027-03-08** whatever today's date is, and
says so in a banner: "Viewing as of 2027-03-08 (pinned in configuration)". `npm run seed:demo` (the template's two
sample orgs) is not needed for this tour.

## The tour

### 1. Sign in as the launch lead

Open `/demo` and choose **imani.castellan@example.com** (Imani Castellan, owner of the org, lead of every launch).
On "Your orgs", follow **Quobble & Fenn**. The org home opens the launch list.

### 2. The launch list: four launches, newest first

| Launch | State | Launch date | What it shows |
|---|---|---|---|
| Tindle 2 holiday bundle | Go/no-go meeting | 2027-03-11 | a meeting with a refused decision in its trail |
| Tindle 2 partner edition | Readiness | 2027-03-28 | a critical task that will finish late: the launch must move |
| Tindle 2 retail rollout | Readiness | 2027-03-20 | at risk: an overdue task that is not critical |
| Tindle 2 launch | Readiness | 2027-04-19 | ready |

### 3. "Tindle 2 launch": ready

- **Board.** Overall **Ready**; not ready: none; at risk: none. All six workstreams are Ready with "No reason
  applies." Product marketing is 50% done (`launch:demo` prints `5000 bps (50%)`); the other five are 0%. All four gates (T-30, T-14, T-7, Launch day) are **Upcoming**: the first falls after 2027-03-08.
- **Schedule.** As of 2027-03-08: earliest launch **2027-03-28**, slack **22 days**, launch must move **no** (`launch:demo`: 0 days). Critical
  path: pmm.messaging → web.page_build → web.qa. Late: none.
- **Trail.** "14 events: 13 applied, 1 refused." The refused one is #14: Lucia Farrant (Accountable for Web) tried to
  update a Product marketing task, "Refused: your launch role may not do this (NOT_PERMITTED)". It changed nothing,
  and it stays in the trail.

### 4. "Tindle 2 retail rollout": at risk

- **Board.** Overall **At risk**; at risk: **Web**. Web's reasons:
  - "Waiting on a blocked or overdue task (at risk): web.qa:web.page_build"
  - "Task overdue (at risk): web.page_build"

  web.page_build is not a critical task, so its lateness makes Web at risk, not "not ready" (the severities are data,
  `config/launchkit/readiness-rules.json`). Gates T-30 and T-14 are **Met**; T-7 and Launch day are Upcoming.
- **Web's page** (follow "Web"): web.page_build is In progress, 3 days left, with Lucia's note "Waiting on final
  product shots." Under "Status draft", a **Template summary**, labelled as such: the assist only drafts and sets
  nothing.
- **Schedule.** Earliest launch **2027-03-15**, slack **5 days**, launch must move no. Critical path:
  comms.press_release → comms.media_briefing. Late: comms.press_release 1 day, web.page_build 4 days, web.qa 1 day.
  The press release is late against its own due date although nothing on the board says so yet: readiness reads
  today's facts, the schedule reads ahead.

### 5. "Tindle 2 partner edition": the launch must move

- **Board.** Overall **Ready**, and T-30 is Met. Nothing is overdue today.
- **Legal's page** (follow "Legal" on the board): legal.trademark is In progress with 25 days left, and Ines's note
  reads "The examiner raised an objection; the filing needs a reply before registration."
- **Schedule.** Earliest launch **2027-04-02**, slack **-5 days**, launch must move **5 days**.
  Critical path: **legal.trademark** alone. Late: legal.trademark 18 days.
- **Slip simulator.** Choose "The launch date moves to a date", date **2027-04-02**, **Simulate**. The page answers
  "The launch date holds: the launch does not need to move." Earliest launch 2027-04-02, slack 0 days (was -5 days).
  No task's ready-on day changed; the gates move with the date: t30 2027-02-26 → 2027-03-03, t14 2027-03-14 →
  2027-03-19, t7 2027-03-21 → 2027-03-26, t0 2027-03-28 → 2027-04-02. legal.trademark is still late, 13 days, because
  its due date moves with the launch date (PRD Decision 5). The simulator writes nothing: the trail still reads "17
  events: 17 applied, 0 refused."

### 6. "Tindle 2 holiday bundle": the go/no-go meeting

- **Board.** State **Go/no-go meeting**. Overall **Not ready**; not ready: Product marketing; at risk: Legal.
  - Product marketing: "Critical task overdue (not ready): pmm.brief"
  - Legal: "Waiting on a blocked or overdue task (at risk): legal.review:pmm.brief"
- **Meeting.** Votes that stand: Product marketing **Go with conditions** ("The brief still needs the final pricing
  line."), Legal **Go**. Under "Refused decisions": **#11 Go by Wen Haskett**, 2027-03-08, "Refused: a precondition
  failed (PRECONDITION_FAILED)", with two checks:
  - "Conditions required (CONDITIONS_REQUIRED)": a plain go while a go-with-conditions vote stands;
  - "Override reason required: readiness is not ready (OVERRIDE_REASON_REQUIRED)".

  The engine checked; Wen decides. No decision is recorded yet, so the meeting is still open.
- **Schedule.** Earliest launch **2027-03-12**, launch must move **1 day**; late: pmm.brief 3 days, legal.review 2
  days.
- **Trail.** "11 events: 10 applied, 1 refused."

### 7. The same launches as other people

Sign in again at `/demo` as each of these. What each one sees comes from the engine: a form shows only when the
lifecycle engine would not refuse that person for their launch role in the launch's state (D-058).

- **wen.haskett@example.com** (approver), "Tindle 2 holiday bundle" → Meeting: the **Decide** form, with "Readiness
  now: Not ready".
- **bram.oyelaran@example.com** (Accountable for Product marketing), the same launch → Product marketing: the
  **Update task** form for pmm.brief.
- **odile.varga@example.com** (executive sponsor), any launch in readiness → Board: the **Hold** and **Cancel launch**
  forms.

The tour stops here, before anything is submitted, so it can be repeated.

## After the tour: try it (this changes the demo)

Anything submitted is appended to the launch's log, refused or not, and the log is never edited. Some things to try:

- As Wen, record a **conditional go** with a condition owned by Bram, due by the launch date, and read which checks
  the meeting page reports. Then add an override reason.
- As Bram, mark pmm.brief done and watch both workstreams' reasons on the board change.
- As Imani on "Tindle 2 partner edition", move the launch date for real, then compare the schedule with the simulator's
  answer above.

To start again, delete the demo org (its launches and their events go with it; the trigger refuses any other `DELETE` of an event) and
seed again:

```bash
psql -d launchkit -c "DELETE FROM \"Org\" WHERE slug = 'quobble-fenn'"
npm run seed:launch
```

## What this demo does not show

It is read on one pinned day with invented data. It says nothing about how real launch teams work, whether these
rules fit them, or how often launches slip (PRD section 17). The accessibility of these pages was checked with
axe-core's default rules in CI, not audited (D-061; `docs/launchkit/CLOSEOUT.md`).
