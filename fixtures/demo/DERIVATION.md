# The demo launches, derived by hand

Written 2026-12-20 for PHASE-4-PLAN step 4.2, **before** the events in `launches.json` were replayed through any
engine or seeded. Every value below follows from the PRD's rules (sections 4, 6, 7, 9, 11) and the two illustrative
templates (PRD 5.3), worked by hand. Python's `datetime` was used only as a calendar, to turn `T + n` into a date; no
rule was computed by code. `tests/launch/demo-seed.test.ts` then compared the engines with these values
(`launches.json` → `expect`), and `tests/integration/launch-seed.test.ts` compares the seeded launches read back
through the store.

All of it is synthetic. Quobble & Fenn, Tindle 2 and every person are invented; every address is on `example.com`;
the durations, offsets, dates and severities are the illustrative values of `config/launchkit/`.

**The demo's "today" is T = 2027-03-08**, pinned with the `edge` document's `as_of` (PHASE-4-PLAN decision 2 (a),
honoured only while `DEMO_MODE=1`, D-067). Below, `rN` is the day T + N (r0 = 2027-03-08). Calendar used: r−42
01-25, r−35 02-01, r−28 02-08, r−20 02-16, r−14 02-22, r−13 02-23, r−12 02-24, r−11 02-25, r−7 03-01, r−5 03-03,
r−3 03-05, r−2 03-06, r−1 03-07, r3 03-11, r4 03-12, r5 03-13, r6 03-14, r7 03-15, r12 03-20, r20 03-28, r25 04-02,
r42 04-19 (all 2027).

Rules used throughout (PRD): a task's due date is L − due offset; overdue means not done and today after the due date;
a done task is ready on done_on + 1; a not-done task takes `remaining_days` if set, else its duration; the forward pass
starts not-done tasks no earlier than today; float = latest start − start; earliest launch = the latest ready-on over
not-done tasks; slack = L − earliest launch; launch must move = max(0, −slack); late = ready-on after due + 1. Topological
order of the product template (PRD TM-01): legal.trademark, ops.sku_setup, pmm.positioning, pmm.messaging,
legal.claims_review, comms.press_release, comms.media_briefing, ops.support_kb, sales.deck, sales.training,
web.page_build, web.qa. Product durations (days): positioning 10, messaging 7, page_build 10, qa 3, deck 5, training 2,
claims_review 5, trademark 20, sku_setup 15, support_kb 4, press_release 4, media_briefing 3. Due offsets: positioning
30, messaging 24, page_build 14, qa 8, deck 18, training 10, claims_review 18, trademark 14, sku_setup 21, support_kb
7, press_release 10, media_briefing 3. Critical tasks: positioning, qa, claims_review, trademark, sku_setup.

The RACI of every product launch: A of pmm Bram, web Lucia, sales Dev, legal Ines, ops Kofi, comms Mara (`p.bram`,
`p.lucia`, `p.dev`, `p.ines`, `p.kofi`, `p.mara`). Lead Imani (the actor of `create`), sponsor Odile, approver Wen.

## 1. "Tindle 2 launch": ready

Product template, created 2027-02-22, **L = 2027-04-19 = r42**.

**Events and codes.** Seq 1 create (OK, `draft`; launch date after the day), 2 submit_plan by the lead (OK,
`planning`), 3 to 8 set_raci A for the six workstreams (OK each), 9 open_readiness (OK: every workstream has an A;
`readiness`), 10 Bram marks pmm.positioning in progress (OK: A of pmm), 11 Bram marks it done on 03-05 (OK; done_on
2027-03-05), 12 Kofi sets ops.sku_setup in progress with 10 days left (OK), 13 Ines sets legal.trademark in progress
with 12 days left (OK), 14 on 03-07 Lucia tries to update pmm.messaging: the payload is valid, 03-07 is not before the
latest OK (seq 13, 03-07), update_task is allowed in `readiness`, but Lucia is A of web, not pmm, and not the lead:
**NOT_PERMITTED**. Every date is on or after the one before it, so no `OUT_OF_ORDER`. **14 events: 13 applied, 1
refused.** State **readiness**, L **2027-04-19**.

**Readiness at T.** Due dates: positioning 03-20, sku_setup 03-29, messaging 03-26, claims_review and deck 04-01,
page_build and trademark 04-05, training and press_release 04-09, qa 04-11, support_kb 04-12, media_briefing 04-16.
None is before T, so nothing is overdue. No task is `blocked` and none overdue, so no `BLOCKED_DEPENDENCY`. Every
workstream has an A. The earliest gate, t30, falls on 04-19 − 30 = 03-20, after T, so no gate criterion can be unmet.
Every workstream **ready**; overall **ready**; not ready [], at risk []. Done share: pmm 1 of 2 = **5000** bps; every
other workstream 0 of its tasks = **0**.

**Gates.** t30 03-20, t14 04-05, t7 04-12, t0 04-19: all after T, all **upcoming**.

**Schedule as of T.** positioning done 03-05 = r−3, ready r−2. Forward: trademark r0 + 12 = r12; sku_setup r0 + 10 =
r10; messaging max(r0, r−2) = r0, + 7 = r7; claims_review r7 + 5 = r12; press_release r12 + 4 = r16; media_briefing
r16 + 3 = r19; support_kb r12 + 4 = r16; deck r7 + 5 = r12; training max(r12, r12) + 2 = r14; page_build r7 + 10 = r17;
qa max(r17, r12) + 3 = r20. Earliest launch **r20 = 2027-03-28**; slack 42 − 20 = **22**; must move **0**.
Backward from r42: qa LS 39, float 39 − 17 = 22; page_build LR 39, LS 29, float 29 − 7 = 22; training LS 40, float 28;
deck LR 40, LS 35, float 28; support_kb LS 38, float 26; media_briefing LS 39, float 23; press_release LR 39, LS 35,
float 23; claims_review LR min(39, 40, 38, 35) = 35, LS 30, float 23; messaging LR min(30, 29, 35) = 29, LS 22, float
22; sku_setup LS 32, float 32; trademark LS 30, float 30. Least float 22: critical path **[pmm.messaging,
web.page_build, web.qa]**. Late: due + 1 is r(43 − offset): trademark r29 vs ready r12, sku_setup r22 vs r10,
messaging r19 vs r7, claims_review r25 vs r12, press_release r33 vs r16, media_briefing r40 vs r19, support_kb r36 vs
r16, deck r25 vs r12, training r33 vs r14, page_build r29 vs r17, qa r35 vs r20: none late, late **[]**.

## 2. "Tindle 2 retail rollout": at risk (an overdue task that is not critical)

Product template, created 2027-01-25, **L = 2027-03-20 = r12**.

**Events and codes.** Seq 1 create, 2 submit_plan, 3 to 8 set_raci A ×6, 9 open_readiness, then the owners of each
workstream update their own tasks, each on or after the day before: 10 positioning done 02-16, 11 messaging done 02-23,
12 sku_setup done 02-25, 13 claims_review done 03-01, 14 deck done 03-01, 15 Lucia sets web.page_build in progress, 3
days left, with a note (03-02), 16 trademark done 03-05. All **OK**: **16 events: 16 applied, 0 refused.** State
**readiness**, L **2027-03-20**.

**Readiness at T.** Due dates: positioning 02-18, messaging 02-24, sku_setup 02-27, claims_review and deck 03-02,
page_build and trademark 03-06, training and press_release 03-10, qa 03-12, support_kb 03-13, media_briefing 03-17.
Due before T: positioning, messaging, sku_setup, claims_review, deck, trademark (all done) and **web.page_build (not
done, not critical)**. Gates on or before T: t30 (03-20 − 30 = 02-18) and t14 (03-06); t7 (03-13) and t0 (03-20) are
upcoming. t30: positioning done 02-16 ≤ 02-18, every workstream has an A: **met**. t14's set (critical tasks due on or
before 03-06): positioning, sku_setup, claims_review, trademark, all done by 03-06 (02-16, 02-25, 03-01, 03-05): **met**.
- pmm: both done, **ready**, 10000.
- web: page_build overdue and not critical → `OVERDUE_TASK [web.page_build]`; qa is not done and depends on
  page_build, which is not done and overdue → `BLOCKED_DEPENDENCY [web.qa:web.page_build]` (qa's other dependency,
  claims_review, is done). Both reasons are `at_risk` (PRD 6.3): **at_risk**, done 0. Reasons in order:
  BLOCKED_DEPENDENCY, OVERDUE_TASK.
- sales: deck done; training (due 03-10) waits on deck and claims_review, both done: **ready**, 5000.
- legal: both done: **ready**, 10000.
- ops: sku_setup done; support_kb (due 03-13) waits on claims_review, done: **ready**, 5000.
- comms: press_release (due 03-10) waits on claims_review, done; media_briefing waits on press_release, which is not
  done but neither blocked nor overdue: **ready**, 0.
Overall **at_risk**; not ready []; at risk **[web]**.

**Gates.** t30 **met**, t14 **met**, t7 **upcoming**, t0 **upcoming**.

**Schedule as of T.** Done tasks are ready on done_on + 1, all before r0. Not done: press_release max(r0, claims r−6) =
r0, + 4 = r4; media_briefing r4 + 3 = r7; support_kb r0 + 4 = r4; training r0 + 2 = r2; page_build r0 + 3 (days left)
= r3; qa max(r3, r−6) + 3 = r6. Earliest launch **r7 = 2027-03-15**; slack 12 − 7 = **5**; must move **0**. Backward
from r12: qa LS 9, float 9 − 3 = 6; page_build LR 9, LS 6, float 6; training LS 10, float 10; support_kb LS 8, float
8; media_briefing LS 9, float 9 − 4 = 5; press_release LR 9, LS 5, float 5. Least 5: critical path
**[comms.press_release, comms.media_briefing]**. Late (due + 1 = r(13 − offset)): page_build r−1 vs ready r3 → **4**;
qa r5 vs r6 → **1**; press_release r3 vs r4 → **1**; training r3 vs r2, support_kb r6 vs r4, media_briefing r10 vs r7:
on time. Late, in topological order: **[comms.press_release 1, web.page_build 4, web.qa 1]**.

## 3. "Tindle 2 partner edition": a slipping critical task

Product template, created 2027-02-01, **L = 2027-03-28 = r20**.

**Events and codes.** Seq 1 create, 2 submit_plan, 3 to 8 set_raci A ×6, 9 open_readiness, 10 Ines sets
legal.trademark in progress (02-03), 11 positioning done 02-24, 12 messaging done 03-03, 13 sku_setup done 03-05, 14
page_build in progress, 6 days left (03-05), 15 claims_review in progress, 2 days left (03-07), 16 deck in progress, 2
days left (03-07), 17 Ines sets legal.trademark to **25 days left** with a note (03-07; a `remaining_days` with no
status is a valid payload). All **OK**: **17 events: 17 applied, 0 refused.** State **readiness**, L **2027-03-28**.

**Readiness at T.** Due dates: positioning 02-26, messaging 03-04, sku_setup 03-07, claims_review and deck 03-10,
page_build and trademark 03-14, training and press_release 03-18, qa 03-20, support_kb 03-21, media_briefing 03-25.
Due before T: positioning, messaging, sku_setup, all done. Nothing is blocked or overdue. Gates on or before T: only
t30 (03-28 − 30 = 02-26): positioning done 02-24 ≤ 02-26 and every A named: **met**. Every workstream **ready**;
overall **ready**. Done share: pmm **10000**, ops **5000**, the rest **0**. (Readiness reads today's facts; it has no
reason for a task that will finish late. The schedule below is where the slip shows.)

**Gates.** t30 **met**; t14 (03-14), t7 (03-21), t0 (03-28) **upcoming**.

**Schedule as of T.** Done: positioning ready r−11, messaging r−4, sku_setup r−2. Not done: trademark r0 + 25 = **r25**;
claims_review max(r0, r−4) + 2 = r2; press_release r2 + 4 = r6; media_briefing r6 + 3 = r9; support_kb r2 + 4 = r6;
deck r0 + 2 = r2; training max(r2, r2) + 2 = r4; page_build r0 + 6 = r6; qa max(r6, r2) + 3 = r9. Earliest launch
**r25 = 2027-04-02**; slack 20 − 25 = **−5**; launch must move **5** days. Backward from r20: trademark LS 20 − 25 = −5,
float **−5**; qa LS 17, float 11; page_build LR 17, LS 11, float 11; training LS 18, float 16; deck LR 18, LS 16, float
16; support_kb LS 16, float 14; media_briefing LS 17, float 11; press_release LR 17, LS 13, float 11; claims_review LR
min(17, 18, 16, 13) = 13, LS 11, float 11. Least −5: critical path **[legal.trademark]**. Late (due + 1 = r(21 −
offset)): trademark r7 vs ready r25 → **18**; every other task is ready on or before its due + 1 (claims r3 vs r2,
press r11 vs r6, media r18 vs r9, support_kb r14 vs r6, deck r3 vs r2, training r11 vs r4, page_build r7 vs r6, qa r13
vs r9). Late **[legal.trademark 18]**.

**Slip simulator: move the launch date to 2027-04-02 (r25).** Moving L leaves every ready-on day where it is (PRD 9.2):
moved **[]**. Gates move by 5 days: t30 02-26 → **03-03**, t14 03-14 → **03-19**, t7 03-21 → **03-26**, t0 03-28 →
**04-02**. After: earliest launch **2027-04-02**, slack 25 − 25 = **0**, must move **0**; every float grows by 5, so
trademark's is 0 and the least: critical path **[legal.trademark]**. Due dates move with L (Decision 5): trademark is
now due 04-02 − 14 = r11, due + 1 = r12, ready r25 → still late **13** days; every other task stays on time. Late
**[legal.trademark 13]**.

## 4. "Tindle 2 holiday bundle": in the go/no-go meeting, with a refused decision

Mini template (pmm.brief: 3 days, due offset 5, critical; legal.review: 2 days, due offset 2, critical, depends on
pmm.brief; gate g2 at offset 2, all due tasks done), kind campaign, created 2027-02-08, **L = 2027-03-11 = r3**.

**Events and codes.** Seq 1 create, 2 submit_plan, 3 and 4 set_raci A (pmm Bram, legal Ines), 5 open_readiness, 6
Bram marks pmm.brief in progress (03-01), 7 Bram sets 2 days left with a note (03-05), 8 the lead opens the meeting
on 03-08 (OK, `decision`, no votes), 9 Bram votes pmm **go with conditions** with a reason (OK: A of pmm), 10 Ines
votes legal **go** (OK; a go needs no reason). All OK so far.

Seq 11, Wen decides **go** with a reason. The payload is valid (no conditions, no new date); 03-08 is not before the
latest OK; `decide` is allowed in `decision`; Wen is the approver. The decision checks (PRD 11.2), on 03-08:
`VOTES_MISSING`: both workstreams voted, no. `NO_GO_VOTE_PRESENT`: no. `CONDITIONS_REQUIRED`: the outcome is go while
a `go_with_conditions` vote stands, **yes**. `CONDITION_INVALID`: no conditions. `OVERRIDE_REASON_REQUIRED`: the
outcome is go, the policy switch is on, overall readiness is **not_ready** (below) and there is no override reason,
**yes**. `REASON_REQUIRED` applies only to no-go and hold. **PRECONDITION_FAILED [CONDITIONS_REQUIRED [],
OVERRIDE_REASON_REQUIRED []]**. **11 events: 10 applied, 1 refused.** State stays **decision**; the votes that stand:
pmm go with conditions, legal go.

**Readiness at T.** pmm.brief is due 03-11 − 5 = **03-06**, not done, critical, today 03-08 is after it →
`OVERDUE_CRITICAL [pmm.brief]`: pmm **not_ready**. legal.review (due 03-09) is not done and depends on pmm.brief, which
is not done and overdue → `BLOCKED_DEPENDENCY [legal.review:pmm.brief]`: legal **at_risk**. Gate g2 falls on 03-09,
after T: no unmet criterion. Overall **not_ready**; not ready **[pmm]**; at risk **[legal]**. Done 0 and 0.

**Gates.** g2 (03-09) **upcoming**.

**Schedule as of T.** pmm.brief r0 + 2 (days left) = r2; legal.review r2 + 2 = r4. Earliest launch **r4 = 2027-03-12**;
slack 3 − 4 = **−1**; must move **1**. Backward from r3: review LS 1, float 1 − 2 = −1; brief LR 1, LS −1, float −1.
Critical path **[pmm.brief, legal.review]**. Late: brief due + 1 = r(4 − 5) = r−1 vs ready r2 → **3**; review due + 1
= r2 vs r4 → **2**. Late **[pmm.brief 3, legal.review 2]**.

## Totals

4 launches; 58 events (14 + 16 + 17 + 11): 56 applied, 2 refused. Overall readiness on T: ready, at risk, ready,
not ready. Launch must move: 0, 0, 5 and 1 days.
