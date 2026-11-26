# Design Review: Phase 1 - WattNow landing (JOURNEY.md structure)

## Rendered Evidence (Step 0)
- Screenshot: none. Spec-only phase; the artifact is `JOURNEY.md` (Markdown), not a rendered surface. Structure-level critique only.
- Surface: `twin/JOURNEY.md` (입구 P1, B2C P2, B2B P3, Flows F1-F7, IA, Job, Journey). No DESIGN.md exists yet, so no visual tokens are reviewed.

## Assessment B — Deterministic Detector
- Command: not run. No rendered `.html`/mock path was supplied in the dispatch prompt.
- Exit: N/A (no rendered artifact). Not a failure.
- Findings: N/A — no rendered artifact.
- Opened only after Assessment A findings were frozen: YES (no detector file was read for this review).

## Triage
- Baseline (always-on): visual + usability. Visual: N/A (no pixels, no DESIGN.md). Usability: not loaded (the dispatch doctrine list is journey + behavioral); screen-level operability is unverified and is noted as a coverage gap.
- Dispatched: `journey` (page specs, IA, flows, JOURNEY.md structure are present); `behavioral` (CTA and persuasion mechanics on the entry and two landings); `deceptive-patterns` ethics check (the landings are a conversion surface and carry proof claims; Step 1 requires this check for persuasion surfaces).
- Not applicable: visual DNA (no DESIGN.md yet), data-viz (no chart in the spec itself; the 계기판 belongs to Phase 4), content-design (microcopy is owned by Phase 3 and is blank).
- Deferred (if capped): none.

## Cross-Pillar Findings (ONE ranked report)

| Severity | Pillar | Problem | Principle | Fix |
|----------|--------|---------|-----------|-----|
| Major | deceptive-patterns / behavioral | B2B `## Page specs` P3 section 5 describes the 97.2% figure as "처방 절감이 고지서로 확인된 비율", but the same line requires a "시뮬레이션(합성 데이터)" badge and the open item #1 says it is from 되감기 simulation. A synthetic-data result is described as bill-verified, which is a misstated proof claim aimed at the buyer's stated fear ("책임지는 불안"). The doc's own honesty rule ("검증한 것과 못 한 것을 구분") is contradicted by this wording. | Behavioral: social proof must be "real and disclosed" (behavioral.md Rules, Procedure C); deceptive-patterns: misrepresented evidence, rule "Cite the pattern category" | Reword the spec to "합성 데이터 시뮬레이션에서 처방 절감이 고지서 대조 기준을 충족한 비율" (or equivalent that names the synthetic source). Keep the badge. Apply the same wording check to the Phase 3 copy. Not Critical because the badge is mandated and the wording is still a spec-level choice, but it must be fixed before Phase 3 copy is written. |
| Minor | journey | The `## Journey` table is a single sequence (도착 → 체험 → 선택 → 확인 → 행동) with one loop row (재방문). The text claims a non-linear explore↔evaluate model, but F1 has no return edge from 확인 (계기판/본문) back to 선택 or 체험. Only F3 (대상 전환) returns. | journey.md Rules "No linear funnel"; Google messy middle (2020) explore↔evaluate loop | Add return edges to F1: 확인 → 입구 재체험 and 확인 → 대상 재선택, and label them as the messy-middle loop. |
| Minor | journey | Page-spec `상태` lines do not include a loading state. P1 has no state for the 3D scene while modules load (F2 covers only failure). P3 lists validation error and confirmation but no submitting state. Journey doctrine page specs require states (empty, loading, error, success). | journey.md Procedure F (page spec states) | Add to P1: 3D 로딩 중 (정지 자리표시, 버튼 목록 즉시 노출). Add to P3: 제출 중 상태. |
| Minor | journey / behavioral | F5 says the presenter can jump by anchor in both contexts ("앵커 점프로 순서 변경 가능"). IA restricts the section anchor menu to B2B only. B2C has only a 계기판 anchor CTA, so a presenter on B2C cannot jump to 경우의 수 / 근거 / FAQ. The two sections contradict each other. | journey.md Rules "Sitemap ≠ IA" (the nav model must match the stated use) | Either add a B2C section anchor (3·4·6·7) or narrow F5 to "헤드라인 이어 읽기 only" on B2C. |
| Minor | journey | Strength column inconsistency. B2C section 6 and B2B section 7 show "—" in `증명 강점`, while the body text names ①②③ (or ①②) as the proof. DW-1.3 order still reads correctly from rows 3–5 (B2C) and rows 3–6 (B2B), so this does not block. | journey.md Procedure G (proof per section) | Write the strength explicitly (e.g. "①②③ (신뢰 박스)") so the column matches the body. |
| Minor | behavioral | The B2B primary CTA "도입 문의 · 데모 미팅" leads to a form that transmits nothing (F6, P3 상태). The disclosure is on the form ("데모라 전송되지 않음"), not on the CTA. A buyer reading "도입 문의" will expect a real inquiry. | Behavioral: the honest expectation must match the outcome; IA 라벨 원칙 (demo labeling on every demo-going control) | Put a short disclosure next to the CTA (e.g. "데모 · 전송되지 않음") or change the CTA copy to state the demo nature. |
| Note | journey | Owner, cadence, and research basis are stated in the header 근거 수준 경고 (소유자 · 갱신 시점 · 출처) and the four forces are labelled 가설. This meets the journey-map theater rule. | journey.md Rules (journey maps are research) | None. |
| Note | journey | F2 names a "정지 이미지 장면" for the no-3D path, but the image asset and its source are not assigned. | Owned by Phase 5 per the 구획 table | Assign the still image to the Phase 5 입구 인터랙션 owner in the spec. |
| Note | journey | "11.1%, 중앙값 3,306원" in P3 section 7 does not say which statistic 11.1% is (mean, median, or MAPE). | Evidence precision | State the statistic name next to 11.1%. |
| Note | behavioral | P2 section 5 (③) has no 한계 text inside the section; the limitation disclosure for ③ sits in section 6 (근거와 한계). ③ is still proven by the mechanism alone, with no performance numbers. | behavioral Rules (honest mechanism, honest limits) | Optional: add one line of ③ limits to section 5 so the section stands alone when the presenter jumps to it. |

## Requirement Fulfillment

### DW-1.1
PREMISE:  JOURNEY.md `## Page specs`에 입구·B2C·B2B 3개 페이지가 모두 완전한 항목(목적, 섹션 순서, 섹션별 증명 강점, CTA)으로 존재
EVIDENCE: `### P1. 입구 (허브)` has **목적**, a section table with a `증명 강점` column (rows 1–5), and CTA "대상 선택 2버튼이 1차이자 유일한 CTA". `### P2. B2C 랜딩 (입주민)` has **목적**, a section table with `증명 강점` (rows 1–8), and **CTA** (1차 데모 체험, 2차 계기판 앵커). `### P3. B2B 랜딩 (건설사·관리 주체)` has **목적**, a section table with `증명 강점` (rows 1–9), and **CTA** (1차 도입 문의·데모 미팅, 2차 입주민 화면). All three contain the four required items.
VERDICT:  PASS

### DW-1.2
PREMISE:  `## Flows`에 3D 미지원 경로와 대상 전환 경로가 포함
EVIDENCE: `### F2 — 3D 미지원 경로` (○ 입구 도착 → ◇ 3D 사용 가능? (WebGL 불가 / 모듈 로드 실패 / 저사양 / `prefers-reduced-motion`)) and `### F3 — 대상 전환 경로 (잘못 고른 경우)` (○ B2C(또는 B2B) 랜딩 → □ 상단 바 "다른 대상으로 보기" … → ◇ 대상 → 반대편 랜딩).
VERDICT:  PASS

### DW-1.3
PREMISE:  `## Page specs`의 B2C·B2B 각 랜딩 섹션 순서에 섹션별 증명 강점이 표기되고, 그 순서가 ① → ② → ③으로 이어짐
EVIDENCE: B2C `섹션 순서와 증명 강점` table: row 3 계기판 = ①, row 4 경우의 수 = ②, row 5 내게 맞춰지는 처방 = ③ (rows 1, 2, 6, 7, 8 = "—"). B2B table: row 3 작동 방식 = ①, row 4 계기판 = ①, row 5 경우의 수 = ②, row 6 맞춤 처방 학습 = ③ (rows 1, 2, 8, 9 = "—"; row 7 "검증 결과와 한계" carries the ①②③ trust box). Order ①→②→③ holds in both. Caveat recorded as a Minor above (row 6 B2C and row 7 B2B show "—" while the body names proof).
VERDICT:  PASS

### DW-1.4
PREMISE:  `## Page specs` 각 페이지에 소유 구획이 미리 나뉨 — 입구: `문구`(Phase 3)·`입구 인터랙션`(Phase 5) / B2C·B2B: `문구`(Phase 3)·`계기판`(Phase 4)
EVIDENCE: Ownership table under `## Page specs`: 구조 = Phase 1, 문구 = Phase 3, 계기판 = Phase 4 (B2C·B2B), 입구 인터랙션 = Phase 5 (입구만). Each page has the matching owner-marked blocks: `<!-- owner: phase-3 begin: 입구 문구 -->` + `<!-- owner: phase-5 begin: 입구 인터랙션 -->` (P1); `<!-- owner: phase-3 begin: B2C 문구 -->` + `<!-- owner: phase-4 begin: B2C 계기판 -->` (P2); `<!-- owner: phase-3 begin: B2B 문구 -->` + `<!-- owner: phase-4 begin: B2B 계기판 -->` (P3).
VERDICT:  PASS

## Edge cases — verification

### E1 — 3D 로드 실패·저사양·reduced-motion 시 입구 경로
EVIDENCE: F2 covers all three: WebGL 불가/로드 실패 → 정지 이미지 + 버튼 목록 + 헤드라인 + 대상 선택 (숫자 반응·대상 선택·CTA 동작); 저사양 → 저해상도 또는 정지 이미지, 버튼 목록 항상 존재; reduced-motion → 회전·카운트 모션 정지, 값 즉시 갱신. P1 `상태` lists 3D 미지원(F2) and reduced-motion. Gaps (loading state, still-image owner) are recorded above as Minor/Note.
VERDICT:  PASS (handled)

### E2 — 발표(스크롤 설명)와 단독 열람 두 맥락
EVIDENCE: `F5 — 두 열람 맥락`: 발표 = 섹션당 한 화면 한 메시지 + `헤드라인 이어 읽기`; 단독 = 본문·근거·FAQ를 혼자 읽고 CTA까지 완결. Both `헤드라인 이어 읽기 (가안)` lines are present for B2C and B2B. The presenter jump claim conflicts with the IA anchor-menu scope (Minor above).
VERDICT:  PASS (handled; anchor-jump inconsistency noted)

### E3 — 두 랜딩 간 상호 이동 (대상을 잘못 고른 경우)
EVIDENCE: F3 (both directions: 반대편 랜딩 직행 or 로고 → 입구); IA 랜딩 공통 상단 바 "다른 대상으로 보기" and 푸터 전환 링크; P2 진입점 "P3의 전환 링크", P2 종료 "P3 전환"; P3 진입점 "P2의 전환 링크", P3 종료 "P2 전환"; F6 폼 곁 B2C 전환 링크 유지.
VERDICT:  PASS (handled)

### E4 — 강점 ③은 성과 숫자 없이 작동 방식으로만 증명
EVIDENCE: Terms table: ③ "작동 방식과 한계 고지로만 증명. 성과 숫자 금지". B2C section 5 "성과 숫자 없음"; B2B section 6 "성과 숫자 없음"; B2B section 7 "③에는 성과 숫자 없음"; phase-3 cell "성과 숫자 금지"; open item 1 "③(`personalize.js`)에만 성과 숫자 금지". Searched the ③ sections (B2C 5, B2B 6 and their 헤드라인 이어 읽기 lines): no performance number appears. The 97.2%/92.8% figures appear only under ② and the trust box, and they are not placed in ③ text. The Major finding above is about ②'s wording, not ③.
VERDICT:  PASS (handled)

## Coverage gaps (not findings)
- No pixels, no DESIGN.md: visual contrast, hierarchy, and the 390x844 first-screen rule (P1 구조 규칙 3) cannot be verified here. They belong to the Phase 2/5 review.
- Usability doctrine was not loaded (outside the dispatch doctrine list). Screen-level operability (Hick/Fitts on the 2-button choice, form error handling) is unverified beyond the spec text.
- The 4 forces are hypotheses by the document's own declaration. They are not treated as facts in this review.

## Notes (non-blocking)
- Phase 3 must not copy the 97.2% line verbatim. Apply the Major wording fix first.
- Existing files in `.design-foundations/build/` (a mock review, a discovery doc, and a `detect.json`) were not read, per the independence rule. This review does not depend on them.

## Issues (if FAIL)
None. No DW item or listed edge case fails. No Critical finding.

**All requirements met:** YES

**Verdict: PASS** (with 1 Major and 5 Minor findings to fix before Phase 3 copy; no blockers)
