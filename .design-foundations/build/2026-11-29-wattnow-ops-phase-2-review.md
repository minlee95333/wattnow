# Design Review: Phase 2 - 운영 화면 (web/ops.html)

DESIGN-REVIEW PASS (Critical 0, Major 0, Minor 4)

## Rendered Evidence
- Live render at http://localhost:5180/web/ops.html, 1440x900 and 390x844 (DPR 2, touch). Screenshots taken to the scratchpad (r-1440, r-1440-full, r-390, r-grey2, r-focus).
- Resident flow driven in the same browser: resident.html step "9 이상 알림" -> "관리사무소 A/S 접수" -> ops.html.

## Assessment B (detector)
- Command: node detect.mjs web/ops.html > .design-foundations/build/ops-phase-2-detect.json. Exit 0, status "ran", 16 rules, 0 findings. Opened only after Assessment A was frozen: YES.

## Triage
Baseline visual + usability. Dispatched: data-viz (grid/aggregate numbers), content-design (all copy Korean microcopy, empty/error states). Not applicable: behavioral/deceptive (no conversion surface), journey (single page, F8 link only checked).

## Findings (ranked)
| Severity | Pillar | Problem | Principle | Fix |
|---|---|---|---|---|
| Minor | content-design | Header says "2025년 12월" but a resident-submitted row shows "2025년 4월 고지서" in the same list; reader may think the list is a December list. Row source line does state the month, and the note line explains record numbers are as-seen at submission. | Nielsen #2 match system/real world; consistency | Optional: put the month as the first token of the row (already there) and/or label list "접수 시점 달" |
| Minor | content-design / usability | First-time viewer: H1 "101동 운영 현황" gives no one-line purpose; term "트윈" is explained only in a 12px caption. Hierarchy itself is clear (3 big numbers -> "점검 요청 5건" -> grid/list) and answers "what to look at first". | Nielsen #2, recognition over recall; Krug "don't make me think" | One short subtitle under H1 ("서비스가 이 동에서 돌아가는 근거와 점검 요청") |
| Minor | data-viz | Grid row heights are uneven (24px normal vs 44px request floors), so the section drawing is not to scale; request rows look taller than floors without requests. Deliberate for 44px target. | Tufte lie factor (minor); Fitts's law trade-off | Accept; or note in legend |
| Minor | usability | Adjacent request cells (502/503) are 0.7px apart; focus ring (2px, 2px offset, #3e678b) on 502 is visible but its right edge sits against 503's border. Visible in r-focus.png, not clipped. | WCAG 2.4.7/2.4.11 focus appearance | None required |

Distinctiveness (ai-tells CHECKER): nameable direction "ledger / building-section on warm paper, hairline ruler, amber used only for data". Colour appears only on accepted units and the failure mark; no cards, no gradients, no purple triplet. Not generic. No Critical.

## Requirement Fulfillment
### DW-2.1
PREMISE: 모든 글자/배경 쌍 WCAG AA, 격자 칸·상태 표시 비텍스트 ≥3:1 (외곽선·표시 칸 대상, 안쪽 구분선 제외)
EVIDENCE: Scripted pass over all rendered text nodes (13 distinct fg/bg/size combos, effective background resolved): 0 failures, minimum 5.29:1. Non-text: --ruler #68625d on background #f2f0ee 5.29, on cell #fdfdfc 5.91; request cell border --warning-solid #76602f on background 5.30, on --warning-bg 5.32; "!" icon #fdfdfc on #76602f 5.92; × icon on --error-solid 6.21. Inner lines --border-subtle 1.33 / --border 1.55 are the decorative dividers (excluded by the requirement). The hatch on 공용부 is decorative with text label contrast >=5.29.
VERDICT: PASS

### DW-2.2
PREMISE: DESIGN.md 토큰 블록의 의미 별칭만 사용(원시 램프·hex·rgb 0건), 조작 요소 테두리만 --border-field, 구분선 --border-subtle·--border
EVIDENCE: Grep of web/ops.html, ops.js, ops-core.js, as-record.js for #hex / rgb( / rgba( / hsl( = 0 hits. 42 distinct var(--*) names, all semantic (surface/text/border/ruler/warning/error/accent/space/text-size). --border-field is not misused anywhere (0 uses); it is aliased to the same value as --ruler in tokens.css, and --ruler is used for the building outline and the dashed badge, dividers use --border-subtle/--border. The only operable elements (request-cell links, retry button) take --warning-solid / --accent-solid borders as state/button fills, not as field borders. No form fields exist on the page.
VERDICT: PASS (see Note 1 on the strict reading of "조작 요소 테두리")

### DW-2.3
PREMISE: 렌더(1440×900·390×844, 가로 넘침 0, 콘솔 오류 0, 빠진 의존성 없음)
EVIDENCE: 1440: scrollWidth-clientWidth = 0; 390: 0 and no element wider than viewport; console messages list empty on load (also after resident flow); page title, numbers, grid, list all populated after ~3s; no missing module requests (page rendered complete).
VERDICT: PASS

### DW-2.5
PREMISE: 접수 세대 표시가 색을 빼도(회색조) 모양과 글자로 구분
EVIDENCE: Applied filter:grayscale(1) to the live page (r-grey2.png): request cells remain a framed box with 2px dark border, "!" glyph and the unit number text ("1704호"), distinct from empty cells and from hatched 공용부; the count line "!" icon also stays. The cream fill is nearly invisible in grey, but shape + glyph + text carry it.
VERDICT: PASS

### DW-2.6
PREMISE: 접수하지 않은 세대의 격자 칸에는 사용량·원인·상태·링크·포커스 없음 (층·호 축 라벨 허용)
EVIDENCE: DOM check: 80 grid cells = 69 empty + 5 request + 6 merged 공용부 (2x3). All 69 empty cells have empty text and no a/button/[tabindex]/title/aria-label. Tab order on page = logo + 5 request links only. After resident submission 6 request cells / 6 links, empty cells unchanged.
VERDICT: PASS

### DW-2.7
PREMISE: 1440×900 첫 화면에 스크롤 없이 합산 숫자 3개와 "점검 요청 N건", 화면 맨 위 합성 데이터 표기
EVIDENCE: At 900px height the request-count line bottom is at y=407px (fully above fold); three numbers (3.8%/0.5%, 32세대, 607,949원) and "점검 요청 5건" are visible in r-1440.png; the dashed badge "합성 데이터와 모의 고지서" is in the top bar at the top right (first row of the page).
VERDICT: PASS

### DW-2.8
PREMISE: 모든 진단 행에 "트윈 추정 · 현장 확인 필요", "하자" 0건, JOURNEY.md P4에 문구 구획
EVIDENCE: 5/5 rows (and the resident-added row, 6/6; also in the failure-state row) contain the phrase; "하자" absent in innerText and innerHTML and the four source files; JOURNEY.md line 482 "### P4. 운영 화면" has "#### 문구 (2026-11-29 ops 계획 소유)" with the phrase table.
VERDICT: PASS

### DW-2.9
PREMISE: 입주민 데모에서 점검을 접수하면 운영 화면의 목록과 격자에 접수 시점 숫자 그대로 나타남
EVIDENCE: Resident submitted card "2025년 4월 · 전기 · 66.1kWh · 한 달 약 9,848원" (stored record unit 5-2). Ops then showed "점검 요청 6건, 접수 세대 6곳", a 502호 cell on 5층 2호 column (link, 44px), and the list row "502호 · 2025년 4월 고지서 · 전기 · 입주민 앱에서 접수 · 방금 접수 · 66.1kWh 많아요 · 고지서 213.0 · 계산 146.9 · 9,848원", with that group moved to the top. Numbers match. localStorage key was removed afterwards (verified null).
VERDICT: PASS

## Edge cases
| Case | Verdict | Evidence |
|---|---|---|
| 요청 0건 → 빈 상태 문구 | Not observable by reviewer (scenario requests are hard-coded; would need file edits). Covered by test/ops.test.js line 173 ("요청 0건과 계산 실패"); copy in ops.js listHtml is the specified sentence | not verified in pixels |
| 한 세대 계량 2개 경보 → 한 칸, 원인 묶음마다 한 행 | Not observable (no such unit in scenario); test line 125/153 cover merge/sort; ops.js builds one cell per unit and one row per group (first row gets the anchor id) | not verified in pixels |
| 18~20층 없는 호 빈 칸 구분 | PASS | 공용부 cell colspan 2 rowspan 3 with hatch + text "공용부 세대 없음" at 18-20F x 1-2호 |
| 금액·호실 줄 중간 끊김 없음 | PASS | .unit/.amt/.amt b client-rects = 1 line at 1440 and 390; link cells 1 line, scrollWidth=clientWidth |
| 계산 실패 → 다시 시도 | PASS (simulated by forcing Math.exp/pow/sqrt to throw before load) | "× 숫자를 계산하지 못했어요. 다시 시도해 주세요." + 다시 시도 button; note "계산에 실패해 입주민 앱에서 접수한 건만 보여요"; stored resident row still shown; aria-busy cleared |
| 모션 축소 | PASS | ops.html has no animation/transition; tokens.css has prefers-reduced-motion rule; "계산 중" is a static sentence. Not toggled in the emulator |
| 입주민 접수 없는 브라우저 | PASS | clean browser showed 5 rows, no "입주민 앱에서 접수" badge or note line |
| 저장소 못 쓰는 브라우저 | PASS | localStorage getter forced to throw (confirmed thrown): page rendered normally with 5건 while a stored record existed (not shown) |

## Notes (non-blocking)
1. DW-2.2 strict reading: if the intent is that a request-cell link (an operable element) should use --border-field, it currently uses --warning-solid (same contrast, 5.30). Judged compliant because the requirement restricts where --border-field may be used, not that every operable element must use it.
2. Not verified: empty-state pixels, two-meter-alert pixels, OS-level prefers-reduced-motion toggle, 390px focus ring. One screenshot call timed out twice (grayscale/focus) and was retried successfully.
3. Pre-existing browser tabs 1 and 2 (about:blank and the mock) were not opened by me and were left alone.

## Cleanup
Server (PID 26700, port 5180) stopped, confirmed not listening. The ops page tab I opened is closed. localStorage key wattnow-as-requests removed. No project files changed except this report and ops-phase-2-detect.json.

**All requirements met:** YES

**Verdict: PASS**
