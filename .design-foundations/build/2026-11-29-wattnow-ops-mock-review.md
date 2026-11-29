# Design Review: Mock - 와트나우 운영 화면 (ops)

**Verdict: FAIL — 1 blocker (DW-MOCK.2).** The five grid chips do not meet DESIGN.md's 44px target rule (measured 35.5px at 390 touch, 37.5px at 1440) and the same paint-order fault clips the bottom edge of their focus ring. One root cause, one-line fix. Every other listed requirement holds on the rendered pixels; the direction itself is not what failed.

## Rendered Evidence (Step 0)
- Screenshots supplied: `.design-foundations/build/ops-mock-1440.png` (1440×900 first screen), `ops-mock-1440-full.png` (full page), `ops-mock-390.png` (390×844).
- Re-rendered by the reviewer in Chrome (chrome-devtools MCP) from `.design-foundations/build/2026-11-29-wattnow-ops-mock.html`: 1440×900, 1024×768, 390×844 (touch, DPR 2, full page), 320×700, a greyscale view at 1440, keyboard focus on a grid chip, and a `:target` jump (`#r-503`).
- Surface: one page, styled fidelity. Top bar, title line, 4 aggregate numbers, request-count strip, floor × unit grid (20 floors × 4 units, 74 units + common area), request list in 2 cause groups (3 + 2 rows).
- Fonts actually rendered: Pretendard and Bahnschrift both resolved locally (`document.fonts.check` true).

## Assessment B — Deterministic Detector
- Command: `node scripts/detect.mjs ".design-foundations/build/2026-11-29-wattnow-ops-mock.html" > .design-foundations/build/detect.json`
- Exit: 0 (ran, `"status": "ran"`, 16 rules)
- Findings: 0
- Opened only after Assessment A findings were frozen: YES (A was written down first, then `detect.json` was read)

## Triage
- Baseline (always-on): visual + usability
- Dispatched:
  - `data-viz` — a KPI row of four aggregates and a floor × unit grid that encodes which units have a request.
  - `content-design` — real product copy: KPI labels, basis lines, diagnosis rows, legend, badges.
- Not applicable: `journey` (single page; JOURNEY.md has no spec for it), `behavioral` and `deceptive-patterns` (no conversion mechanics), motion (the mock has none), `ai-native`.
- Deferred: none.

## Cross-Pillar Findings (ONE ranked report)

| # | Severity | Pillar | Problem (in the rendered pixels) | Principle | Fix |
|---|----------|--------|----------------------------------|-----------|-----|
| 1 | Major (blocker for DW-MOCK.2) | usability / DESIGN.md spec | Grid chips (`1704호`, `1204호`, `901호`, `704호`, `503호`) have an effective hit height of **35.5px at 390 (touch)** and **37.5px at 1440**; width 77.5 / 88.5px. The rule is 44px, 48px under `pointer: coarse`. The chip is 23–25px tall and its `a::after { inset: -14px 0 }` extension works upward only: the lower 14px is painted under the next row's `td` (every `td` is `position: relative`, later rows paint on top). The same occlusion **clips the bottom edge of the 2px focus ring** — on keyboard focus the ring shows top, left and right only. No `(pointer: coarse)` rule exists in the file. | Fitts's law (1954); DESIGN.md "Width rules — 터치: 모든 조작 요소 최소 44×44px, `(pointer: coarse)`에서 48px"; WCAG 2.2 focus visibility (ring partly obscured) | Lift the chip's cell above its neighbours (`.sect td.rq { z-index: 1 }`), or make only `td.rq` positioned. Re-check with a hit test, not by reading the CSS. Add the 48px coarse rule. |
| 2 | Major | content-design | "트윈" appears 12 times in visible copy ("트윈과 고지서의 차이", "트윈 계산보다" ×5, "트윈 추정" ×5, "트윈 계산을 견준") and "처방" twice, and neither is explained anywhere on the page. A first-time viewer cannot tell what is being compared with the bill or what the 32 units are following. | Nielsen #2 match between system and real world (1994); Redish: plain language, write for the scanner (2007) | One short gloss under the title (e.g. what the twin calculates), or relabel the KPIs in plain words ("계산값과 고지서의 차이", "절약 안내를 따르는 세대"). |
| 3 | Major | data-viz | KPI 2 "전기 3.9% · 가스 0.5%" carries no baseline and no cue for which direction is good. It can be read as model accuracy (low is good) or as an anomaly rate (low is uneventful). KPI 1 "74 세대" repeats the header's "74세대" and KPI 3's "74세대 중" — "74" three times within the first 270px — and it holds the top-left slot, the first number a reader meets. | Cairo lie 5: missing baseline or context (2019); Few: the most important metric is the most prominent (2006); serial position / primacy | Add a judgement phrase to KPI 2's basis line (what a small difference means). Keep four numbers, but express coverage as a ratio in KPI 1 or fold "74세대" out of the header so the number is not said three times. |
| 4 | Minor | visual | "점검 요청 5건" is 20px/700, sitting between 40px KPI numerals above and the 24px "점검 요청 목록" heading 60px below. The one item on the first screen that asks for action is the smallest heading-level text there, and it nearly duplicates the heading under it. | Visual hierarchy: size differences must match importance (checklists Ch 7) | Raise the strip to at least the section-heading size, or merge it with the list heading. |
| 5 | Minor | content-design | Each row's right-hand figure, "한 달 약 47,512원", has no label — excess cost, or the bill? — and pairs "약" with one-won precision. | Nielsen #6 recognition rather than recall; Cairo: false precision | Label it ("더 낸 금액 한 달 약 …") and round to match "약". |
| 6 | Minor | content-design | Two tiers of "not real" with no explanation: a global "합성 데이터와 모의 고지서" notice, plus "예시" badges on 4 items (the 4호-line note, 1204호, 1704호, 503호). 704호 and 901호 carry no badge, so they read as real. | Nielsen #4 consistency and standards | Either explain "예시" once in the legend or footer line, or mark all rows the same way. |
| 7 | Minor | content-design | KPI 4 caveat "범위는 실제보다 좁게 나올 수 있어요" refers to a range, but the screen shows a single figure (698,022원) and no range. | Redish: every sentence must be answerable from what the reader can see | Reword to what is shown, or show the range. |
| 8 | Minor | usability | 503호 cites the "2025년 11월 고지서" on a screen titled "2025년 12월". It is also the row marked "입주민 앱에서 방금 접수", yet it is the last row (y ≈ 1235–1370 at 1440, below the 900px fold) and the top strip shows no trace of a new arrival. | Nielsen #1 visibility of system status | Say in the row why November applies; surface the new arrival in the count strip ("방금 1건"). |
| 9 | Minor | data-viz | 12 identical "!" tiles on one page: 1 in the strip, 5 on chips, 5 on list rows, 1 in the legend. In the list every row has one, so there it distinguishes nothing. | Data-ink ratio (Tufte, 1983); Von Restorff: the mark that is everywhere stops standing out | Keep "!" on the strip and the grid; drop it from the list rows, where the unit number already links them. |
| 10 | Minor | usability | Chips are links that jump to and highlight their row (verified: `#r-503` scrolls into view with a `--warning-bg` band), but nothing says so: no underline, 0 `:hover` rules, and the legend describes meaning only. | Norman: signifiers (1988/2013) | Add "누르면 목록의 해당 줄로 이동" to the legend, and a hover state under `(hover: hover)`. |
| 11 | Minor | DESIGN.md spec | Small departures from the locked rules: (a) KPI numerals at `--text-3xl` have `letter-spacing: normal` (rule: −0.03em at 3xl and above); (b) KPI line-height 1.15 (rule: `--leading-num` 1.0); (c) Bahnschrift rendered at weight 700 in 13 elements (rule: 400/600); (d) non-operable `.badge` uses `--border-field`, which DESIGN.md reserves for operable borders, so "입주민 앱에서 방금 접수" looks like a secondary button. | DESIGN.md Type and "조작 요소 테두리 규칙"; Norman: false signifier for (d) | Apply `--tracking-display` and `--leading-num` to `.sum .v`; cap numerals at 600; give badges `--border`. |
| 12 | Minor | content-design | Sentence endings mix three registers: 해요체 ("있어요", "않아요", "있어요"), noun endings ("많음" ×5), and 합쇼체 in the screen-reader caption. "점검 요청을 접수한 세대" leaves open who did the receiving. | Podmajersky: voice is consistent, tone is contextual (2019) | Pick one ending for prose lines; use "요청한 세대". |

Detector rows: none (0 findings), so there is nothing to merge or de-duplicate.

**Distinctiveness (ai-tells CHECKER mode): passes.** The direction can be named — a utility-bill ledger: warm paper, ink rules, DIN numerals. Choices a generic system would not make are present: no cards and no shadows anywhere; a 2px ink head rule with dotted rows; dashed-border "합성/예시" stamps; a building section drawn with a ruler-weight outline and a common-area notch; uneven KPI columns (0.85 / 1.3 / 0.85 / 1.3) each with a calculation-basis line; a 38/62 split. The KPI row is structurally the "big number + small label" dashboard template, but it is set as ledger lines, not cards. The detector agrees (0 of 16 tells).

Suggested stage for fixes: #1 and #11 in the mock itself (CSS only); #2–#8 and #12 are copy decisions for the page spec before build; #9–#10 are small build-time choices.

## Requirement Fulfillment

### DW-MOCK.1
PREMISE:  "the mock renders a viewable surface for the page (an operations screen for a construction company / apartment management office: four aggregate numbers, a floor × unit grid of one building, and a grouped list of resident inspection requests)."
EVIDENCE: Renders at 1440, 1024, 390 and 320. Four aggregates (74 세대 · 3.9% / 0.5% · 32 세대 · 698,022원). Grid: 20 floor rows × 4 unit columns, 75 cells = 74 units + 1 merged common-area cell. List: 2 cause groups, 3 + 2 rows. Figures are internally consistent (698,022 ÷ 32 = 21,813; every row's bill − calculation equals its stated excess; the three 4호-line requests sit in column 4).
VERDICT:  PASS

### DW-MOCK.2
PREMISE:  "text/interactive contrast and applied tokens hold on the rendered pixels (styled fidelity; `DESIGN.md` at the project root is the locked token source and rule set)."
EVIDENCE: Contrast holds — body text 12.03:1, secondary text 5.29:1 (140 nodes), "!" on `--warning-solid` 5.92:1, chip text on `--warning-bg` 12.07:1; chip border against cell 5.92:1, focus ring 5.25:1, badge border 5.29:1. Tokens hold — 0 raw hex and 0 raw-ramp references outside the token block; only `--radius-sm`; no shadows; breakpoints 44em / 60em, min-width only. Rule set does **not** hold in one place: the five chips measure 35.5px (390, touch) and 37.5px (1440) effective hit height against the 44px / 48px rule, and their focus ring loses its bottom edge (finding 1). Lesser departures in finding 11.
VERDICT:  PARTIAL — contrast and token aliasing pass; the touch-target rule is violated on all five operable data elements. Counts as not met.

### Page-level 1
PREMISE:  "On a 1440×900 first screen, the four numbers and the count of inspection requests are readable without scrolling."
EVIDENCE: At 1440×900 the KPI block ends at y = 349 and the "점검 요청 5건" strip at y = 408. KPI numerals 40px, count 20px, both 12.03:1.
VERDICT:  PASS

### Page-level 2
PREMISE:  "A "합성 데이터" (synthetic data) notice is at the top of the page."
EVIDENCE: Badge "합성 데이터와 모의 고지서" in the top bar at y = 17–39 (1440) and y = 18–38 (390), dashed border, 13px / 12px, 12.03:1. Repeated as "합성 데이터 · …" under KPI 4.
VERDICT:  PASS

### Page-level 3
PREMISE:  "Units that have an inspection request are distinguishable in the grid without relying on color (shape/text)."
EVIDENCE: Greyscale render: the five chips keep a 2px frame (5.92:1 against the cell), a "!" tile and a bold unit number; the 69 other cells are blank. The legend states the rule in words.
VERDICT:  PASS

### Page-level 4
PREMISE:  "Units without a request show no per-unit usage, cause, status, link, or focus."
EVIDENCE: All 69 non-request cells are empty `td` elements: no text, no `title`, no link, `tabIndex` −1. The page's only tab stops are the logo and the 5 chips.
VERDICT:  PASS

### Page-level 5
PREMISE:  "Every diagnosis row carries "트윈 추정 · 현장 확인 필요"; the word "하자" never appears."
EVIDENCE: 5 of 5 rows contain the exact string. "하자" occurs 0 times in the full source, including comments and screen-reader text.
VERDICT:  PASS

### Page-level 6
PREMISE:  "No horizontal overflow at 390 width."
EVIDENCE: At 390 (touch emulation) `scrollWidth` 390 = `clientWidth` 390, and 0 elements extend past either edge. Also clean at 320 (chip text keeps 2.2px slack).
VERDICT:  PASS

### Page-level 7
PREMISE:  "The audience dislikes complex screens: judge whether a first-time viewer can tell what the screen is for and what to look at first."
EVIDENCE: Structure reads at a glance: one title ("101동 운영 현황 · 2025년 12월"), three regions, no charts, no cards, and the request strip holds the only filled coloured mark on the first screen. The screen is not complex. What weakens it: "트윈" and "처방" are never explained (finding 2), KPI 2 gives no sense of good or bad (finding 3), the first number met is a repeated "74" (finding 3), and the request count is the smallest heading-level text on the first screen (finding 4).
VERDICT:  PARTIAL — a first-time viewer can tell it is one building's monthly status with 5 inspection requests, and where the numbers are; they cannot tell what two of the four numbers mean without being told. Non-blocking (Major findings 2 and 3).

**All requirements met:** NO (DW-MOCK.2)

## Notes (non-blocking)
- Not verified: real-device touch, a screen reader pass, and colour-vision simulation beyond greyscale. Hit sizes come from an `elementFromPoint` scan at 0.5px steps under Chrome's touch emulation.
- The "합성 데이터" notice meets the requirement but is 13px in the top-right corner, the last place a left-to-right scan reaches.
- 140 of 215 visible text nodes are secondary colour at 13–15px. Readable at a desk (5.29:1); worth a look from presentation distance, which DESIGN.md calls out.
- At 1440 the left column is empty for about 300px below the legend while the list continues.
- Smallest glyph is the "!" inside chips: 11.7px at 1440, 10.8px at 390 (5.92:1).
- Logo target is 62×44px at 390: meets 44px, below the 48px coarse figure.
- Rows offer no status or action (assigned, checked). No requirement asked for one, so this is not counted.
- The reviewer wrote `.design-foundations/build/detect.json` (detector output). Nothing else in the project was modified.

## Issues (FAIL)
1. Grid chip hit area 35.5px / 37.5px against the 44px (48px coarse) rule, and the focus ring's bottom edge is clipped — Major / usability + DESIGN.md spec / Fitts's law; DESIGN.md "터치" rule / fix: `.sect td.rq { z-index: 1 }` plus a `(pointer: coarse)` 48px rule, then re-run a hit test.

**Verdict: FAIL — blocker: DW-MOCK.2 (touch-target rule and clipped focus ring on the five grid chips).**
