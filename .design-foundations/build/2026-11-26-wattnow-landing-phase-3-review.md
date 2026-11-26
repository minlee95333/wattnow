# Design Review: Phase 3 - 문구 (WattNow 영업 랜딩)

## Rendered Evidence (Step 0)
- Screenshot: none. Text-spec phase, no rendered surface. Pixel-level checks (contrast, spacing) are not applicable.
- Surface: `JOURNEY.md` `문구` subsections of P1 입구, P2 B2C 랜딩, P3 B2B 랜딩 (계기판·입구 인터랙션 구획 제외). `DESIGN.md` (locked) type scale used for the headline wrap check.
- Headline wrap check: greedy `word-break: keep-all` simulation at 390px (gutter 16px, body width 358px, `--text-4xl` 38px, `--text-3xl` 30px). Glyph widths are estimates (Hangul 1em, space 0.27em), so treat it as ±5%.

## Assessment B — Deterministic Detector
- Command: `node scripts/detect.mjs` (no HTML path supplied)
- Exit: 3 (N/A, no rendered artifact). Status `na`.
- Findings: N/A, no HTML artifact.
- Opened only after Assessment A findings were frozen: YES

## Triage
- Baseline (always-on): visual + usability. Not dispatched and not applied. The dispatch named only three doctrines, and the surface has no visual rendering. Deferred, see Notes.
- Dispatched (per prompt): `content-design` (microcopy, voice, error copy), `behavioral` (CTA and persuasion mechanics), `deceptive-patterns` (ethics of influence, false claims, scarcity, form honesty).
- Not applicable: `data-viz` (no charts in `문구`), `journey` (flow not in scope), `design-systems`.
- Deferred: visual and usability baseline (no rendered surface, not dispatched).

## Cross-Pillar Findings (ONE ranked report)

| Severity | Pillar | Problem | Principle | Fix |
|----------|--------|---------|-----------|-----|
| Major | content-design / deceptive-patterns | B2C 6 attaches 근거 표기 ① "이론 계산값" to 11.1% (prediction error from a separate analysis model) and 97.2% (simulation rate). ① is defined as "기기 kW·사용 시간·달·기온·요금표를 넣어 계산한 값". The copy misclassifies evidence type in the trust section. B2B 7 does not do this, so the two pages are inconsistent. | Evidence-type labeling must match the definition (JOURNEY 근거 표기 ①). Misleading labels are a deceptive-patterns misrepresentation. | Remove ① from the 11.1% and 97.2% figures on B2C 6. Keep ③ plus source. Keep ① only on computed screen outputs (fee, 경우의 수 출력). Align the 사용 위치 list in the 근거 표기 table. |
| Major | deceptive-patterns (misrepresentation) / behavioral | 문제 sections state force sentences as fact. B2C 2: "요금은 늘 한 달 늦게 알게 돼요" and "사용 중에는 요금을 알 수 없습니다" (B2C 2 and B2B 2 both). The JOURNEY header says "그 전까지 힘(force) 문장을 사실로 인용하지 않는다". The same JOURNEY's Habit row says users already rely on "한전 앱·관리비 고지서", so the absolute "사용 중에는 알 수 없다" is contested within the artifact itself. | Overstatement (listed constraint "과장 금지"). Doc-internal rule (JOURNEY line 7). Unsourced absolute claims are a misleading-claim pattern. | Either soften to what the bill timing supports (for example "요금은 고지서로 확정돼, 이번 달 사용분은 보통 다음 달에 알게 돼요") or mark as 가설 until the 시범 interviews. Drop "사용 중에는 알 수 없다" unless sourced. Apply the same to B2B 2 "입주민은 요금을 한 달 늦게 압니다". |
| Major | content-design (consistency) / deceptive-patterns | FAQ answer on AI numbers is absolute and contradicts the same page. B2C FAQ (3): "숫자는 AI가 아니라 요금표와 계산식에서 나와요". B2C 6 on the same page says 11.1% is "별도 분석 모델의 결과". B2B FAQ (4) has the same absolute claim, and B2B 6 learns the user's 처방 (③). | Cross-section consistency. Trust copy must not contradict the evidence section. | Scope the claim: fee figures come from 요금표와 계산식. Say that the prediction model (11.1%) and the 처방 학습 (③) are separate. Verify in code that learning does not alter the fee formula before shipping the claim. |
| Minor | content-design (terminology rule) | Rule: "'시뮬레이션'은 근거 배지 '시뮬레이션(합성 데이터)'에만 쓴다(괄호까지 한 덩어리, 줄여 쓰지 않음)". Body copy uses "합성 데이터 시뮬레이션에서" in B2C 6, B2B 5, and B2B 7. | Spec rule in 문구 공통 규칙. | Rewrite body as "합성 데이터로 돌린 시험에서" and keep "시뮬레이션(합성 데이터)" only in the badge. |
| Minor | deceptive-patterns (metric framing) | "절감이 확인된 비율 97.2%" uses a lenient criterion: 절감 추정 범위가 0원을 넘으면 "확인". The criterion is disclosed inline (B2C 6, B2B 5), but the headline-level reading "절감 확인" implies stronger evidence than a range above zero. | Misleading statistic framing. The 92.8% coverage figure is the more meaningful one. Disclosure is present, which keeps this at Minor. | State the criterion in the metric name (for example "추정 범위 하한이 0원 초과인 비율"). Do not use "절감이 확인된" without the qualifier. |
| Minor | content-design (synthetic marking) | B2B 5 "예시: 1월 처방 '난방 2℃ 낮추기 외 2개, 함께 하면 약 11,074원'(시뮬레이션(합성 데이터) 예시)". The synthetic value is marked in text, but the ③ rule requires a 배지 for every synthetic number. The exact 4-digit amount also implies precision the simulation does not claim. | 근거 표기 ③ "수치마다 배지 필수". Constraint: every synthetic statistic clearly marked. | Add the ③ badge next to the figure. Round it (for example "약 1만 1천 원대") or state the simulation band. |
| Minor | content-design (voice rule) | B2B 9 (합쇼체 rule) uses 해요 forms: "이름·소속·이메일을 남겨 주세요", error copy "이름을 입력해 주세요.", "소속을 입력해 주세요.", "이메일 형식을 확인해 주세요.". | 문구 공통 규칙: B2B는 합쇼체. | "남겨 주십시오", "입력해 주십시오", "확인해 주십시오". |
| Minor | content-design (typography) | At 390, several 2-line h2 leave a one-word second line ("…알게 / 돼요", "…보세요", "…늦게 압니다"). Not a listed requirement. | Widow and orphan control. | `text-wrap: balance` on h2, or reword. Polish only. |

## Requirement Fulfillment

### DW-3.1
PREMISE:  모든 `문구` 구획(계기판·입구 인터랙션 구획 제외)에 헤드라인·본문·CTA 문구가 채워짐
EVIDENCE:
- 입구: 헤드라인 "켜는 순간, 요금이 계산됩니다", 보조 문구, 선택 안내 줄, 버튼 "입주민 / 고지서 오기 전에 우리 집 요금을 알고 싶어요", "건설사·관리 주체 / 우리 단지 입주민에게 요금 계산 화면을 드리고 싶습니다", 근거 줄 ① ②.
- B2C: 상단 바, 1 히어로 "고지서 오기 전에 요금을 먼저 알아요" + CTA "데모 체험하기", 2 문제, 4 경우의 수, 5 맞춤 처방, 6 근거와 한계, 7 FAQ, 8 마무리 CTA "데모 체험하기", 푸터. 3(계기판)은 Phase 4 소유라 제외.
- B2B: 상단 바, 1 히어로 "입주민이 요금을 먼저 계산하는 단지" + CTA "도입 문의 · 데모 미팅", 2, 3, 5, 6, 7, 8 FAQ, 9 "시범 단지를 찾고 있습니다" + CTA "시범 적용 문의하기 (데모)", 푸터. 4(계기판)는 Phase 4 소유라 제외.
- Interpretation: the 문구 table has no CTA for reading sections (B2C 2, 5, 6, 7; B2B 2, 3, 6, 7, 8). Those cells say "없음(읽기 구획)" or give a constraint instead. Read literally as "every section needs a CTA", this would fail. Read as "CTA wherever the section has one", it passes. Reviewer applies the second reading.
VERDICT:  PASS (interpretive, see Notes)

### DW-3.2
PREMISE:  근거 표기 4종(이론 계산값, 요금 기준, 실데이터/시뮬레이션, 데모)이 사용 위치와 함께 정의됨
EVIDENCE: JOURNEY 근거 표기 4종 표에 4종 모두 정의, 화면 문구, 사용 위치, 규칙이 있음. ① 이론 계산값, ② 요금 기준 "한전 주택용 저압 누진제 기준(2023-05-16 시행), 기후환경·연료비조정요금·부가세·전력기금 제외", ③ 실데이터 · 시뮬레이션(합성 데이터), ④ 데모 "데모 · 입력한 내용은 어디로도 전송되지 않습니다".
Caveat: definition passes, but ① is applied inconsistently (Major 1 above).
VERDICT:  PASS

### DW-3.3
PREMISE:  design-review-agent cross-pillar synthesis returns no Critical findings (deceptive-patterns 포함); Major resolved or accepted
EVIDENCE: Critical findings: 0 (deceptive-patterns: no fake scarcity, fake reviews, fabricated social proof, or manufactured urgency found; none of the Major items is Critical). Major findings: 3, all open (ev. Cross-Pillar rows 1–3). None is resolved, and none has been accepted by the user.
VERDICT:  FAIL (Majors open; "resolved or accepted" not met). Re-run this synthesis after the fixes.

## Edge cases

| Edge case | Verdict | Evidence |
|-----------|---------|----------|
| 긴 한국어 헤드라인 390px 줄바꿈 (`keep-all`, DESIGN type scale) | PASS | Simulated wraps at 390: h1 "켜는 순간, 요금이 계산됩니다" 2 lines (16자), "고지서 오기 전에 요금을 먼저 알아요" 2 lines (20자), "입주민이 요금을 먼저 계산하는 단지" 2 lines (19자). All h2 at 30px are ≤2 lines (budget 22자). Widows noted (Minor). 1440 not covered. |
| 가짜 희소성·가짜 후기 금지 | PASS | No scarcity, countdown, testimonial, or review copy. "시범 단지를 찾고 있습니다" is a stated search, not urgency. |
| 문의 폼이 데모라 전송되지 않음 고지 | PASS | B2B 9: 곁 고지 "데모 · 입력한 내용은 어디로도 전송되지 않습니다", 폼 안내문 동일, 확인 메시지 "데모라 실제로 전송되지는 않았습니다." |
| 실시간·실측 표현 금지 | PASS | grep over JOURNEY lines 151–277 finds no "실시간", "실측", or "연동" outside the rule itself (line 156). Also no em dash in copy. |
| 강점 ③ 성과 숫자 금지 | PASS | B2C 5 and B2B 6 contain no performance figure. "3단계" is a step count. |
| 과장 금지 (구체 수치·근거 우선) | FAIL | Major 2 and Major 3: unsourced absolute claims in 문제 and FAQ sections, contradicted within the artifact. |
| 합성 데이터 통계는 합성·시뮬레이션으로 명확히 표시 | PASS (Minor) | 97.2%, 92.8%, 11.1%(실데이터), "100% 탐지"(B2B 7), 처방 180건 each carry a badge or in-text "합성 데이터" marking. The 11,074원 example is marked in text but lacks the ③ badge (Minor). |

## Notes (non-blocking)
- Tariff reference "한전 주택용 저압 누진제 기준(2023-05-16 시행)" and the 난방 20℃ / 냉방 28℃ thresholds were not verified against an external source. Reviewer did not check them.
- B2B 3 claims "차이가 오차 범위 안이면 트윈이 그 집에 맞게 보정됩니다" and "설명되지 않는 사용은 원인별로 알리고". These are capability claims. Confirm they are implemented, or mark them as planned.
- B2B 7 "보일러 효율 저하 … 2개월 안에 100% 탐지" is synthetic (badged, one-line limit held). Keep it at one line.
- B2B 9 asks for 이름·소속·이메일 while stating nothing is sent. The disclosure is adequate. Data minimization is a product decision, not a copy defect.
- 1440 headline wrap was not checked. DESIGN allows a 3-line 입구 headline at 1440 and does not state a rule for the B2C/B2B hero.
- Visual and usability baseline was deferred. The dispatch named only three doctrines, and there is no rendered surface.
- JOURNEY.md was not modified.

## Issues (if FAIL)
1. Major: B2C 6 applies 근거 표기 ① "이론 계산값" to 11.1% and 97.2%, which the ① definition excludes. Fix: keep ③ and source only on those figures. Align the 사용 위치 list. (content-design / deceptive-patterns)
2. Major: 문제 sections state force sentences as fact, against JOURNEY's own rule. "사용 중에는 요금을 알 수 없습니다" conflicts with the 한전 앱 named in the Habit row. Fix: soften, source, or mark as 가설 (B2C 2, B2B 2). (deceptive-patterns / behavioral, 과장 금지)
3. Major: FAQ absolute claim "숫자는 AI가 아니라 요금표와 계산식에서 나와요" (B2C FAQ 3, B2B FAQ 4) contradicts B2C 6 "별도 분석 모델". Fix: scope the claim, verify in code. (content-design consistency)
4. Minor: "합성 데이터 시뮬레이션에서" in body (B2C 6, B2B 5, B2B 7) violates the 시뮬레이션 term rule.
5. Minor: 11,074원 example lacks the ③ badge.
6. Minor: B2B 9 uses 해요 forms in body and errors (합쇼 rule).
7. Minor: 97.2% criterion (추정 범위 0원 초과) is disclosed but read as stronger evidence. State the criterion in the metric name.
8. Minor (polish): h2 widows at 390.

**Verdict: FAIL — blockers: Major 1 (근거 ① misapplied), Major 2 (force sentences as fact, 과장 금지 edge), Major 3 (FAQ AI-number claim contradicts evidence). DW-3.3 not met until Majors are resolved or accepted. DW-3.1 and DW-3.2 PASS. Edge cases: 4 PASS, 1 FAIL (과장 금지), 1 PASS with Minor.**

---

## Re-review (against current JOURNEY.md, 문구 subsections re-read from disk)

Method: re-read JOURNEY.md lines 151–277 from disk. Re-ran the keep-all 390px wrap simulation on the changed headlines. Grep-checked banned terms, em dashes, bare "시뮬레이션" uses, and B2B 합쇼 endings. The earlier review's text was not used as evidence for the current state.

### Prior findings, status
| Prior | Status | Evidence in current file |
|---|---|---|
| Major 1: ① on 11.1% / 97.2% | RESOLVED | B2C 6 now attaches ③ only to 11.1% and 97.2%. ① is limited to "요금 설명 문장만". The ① definition row adds the rule "실데이터·합성 데이터 통계에는 쓰지 않음" and the usage list reads "B2C 1·3·4·6(요금 설명 문장만)". |
| Major 2: 문제 sections state force as fact | RESOLVED | "요금은 늘 한 달 늦게…" and "사용 중에는 요금을 알 수 없습니다" are removed. B2C 2 and B2B 2 headlines now read "이번 달 요금은 보통 다음 달에 알게 돼요 / 압니다". Body uses "알기 어려워요", and the cell says force sentences are hypotheses. Residual Minor: see M-a. |
| Major 3: FAQ "AI가 숫자를 지어내지 않는다" absolute | RESOLVED in text | B2C FAQ (3) and B2B FAQ (4) now scope the claim: fee and saving figures come from 요금표·계산식, the 처방 learning does not change the fee formula, and 11.1% is named as a separate analysis model. Residual Minor: see M-b (code verification). |
| Minor 4: bare "합성 데이터 시뮬레이션에서" | RESOLVED | Body now reads "합성 데이터로 돌린 시험에서" (B2C 6, B2B 5, B2B 7). All remaining "시뮬레이션" uses in the 문구 rows are inside "시뮬레이션(합성 데이터)" badge references. |
| Minor 5: 11,074원 without ③ badge | RESOLVED | "약 1만 1천 원대(곁에 배지 '시뮬레이션(합성 데이터)')". Badge placement must still render in build (see Notes). |
| Minor 6: B2B 9 해요 forms | RESOLVED | "남겨 주십시오", "입력해 주십시오", "확인해 주십시오". No 해요 endings in the B2B 문구 rows, except the residents-facing link (see Notes). |
| Minor 7: 97.2% criterion read as "확인" | RESOLVED | Metric name now "절감 추정 범위가 0원을 넘은 비율" (B2C 6, B2B 5, B2B 7 label). Residual wording: see M-c. |
| Minor 8: h2 widows | OPEN (polish, unchanged) | "…비교합니다", "…구분합니다" still split to a one-word line. Not a listed requirement. |

### Requirements
DW-3.1: PASS. The 입구, B2C, and B2B 문구 rows still have headline, body, and CTA wherever the section has a CTA. Reading sections are marked "없음(읽기 구획)" as before. Computations: new headline "이번 달 요금은 보통 다음 달에 알게 돼요" 2 lines at 390 (break "…다음 / 달에 알게 돼요"). "이번 달 요금은 보통 다음 달에 압니다" 2 lines. Both still inside the 2-line budget.
DW-3.2: PASS. The ① definition now includes its own exclusion rule. Use locations are consistent with the copy.
DW-3.3: PASS. Critical: 0. Major: 0 open (1, 2, 3 resolved). Minor items below are open but are not Majors.

### Edge cases
- 긴 한국어 헤드라인 390px: PASS. h1 "고지서 오기 전에 요금을 먼저 알아요" 2 lines. h2 "이번 달 요금은 보통 다음 달에 알게 돼요" 2 lines. h2 "이렇게 하면 얼마나 줄까요" 1 line. Other h2 ≤2 lines.
- 가짜 희소성·후기: PASS. No new urgency or testimonial copy.
- 폼 데모 고지: PASS. B2B 9 곁 고지, 폼 안내, 확인 메시지 unchanged.
- 실시간·실측·연동 금지: PASS. Grep finds none in the 문구 rows. No em dashes in copy.
- ③ 성과 숫자 금지: PASS. B2C 5 and B2B 6 unchanged, no performance figure.
- 과장 금지: PASS, with open Minors M-a and M-b. The Major unsourced claims are gone.
- 합성 통계 표시: PASS. Every synthetic figure in the 문구 rows is badged or labeled. 11,074원 is labeled in text and references the badge.

### Open items (Minor, non-blocking for this re-review)
- M-a. B2C 2 body: "고지서와 앱은 이미 쓴 양을 보여 줘요. 하지만 … 요금이 얼마나 오르는지는 알려 주지 않아요." and B2B 2 body "알기 어렵습니다" are hedged, but "알려 주지 않아요" is an unsourced statement about what the 한전 앱 shows. Soften to "이 기기를 켜면 얼마인지는 따로 계산해야 해요" or cite a source.
- M-b. B2C FAQ (3) and B2B FAQ (4) state "처방 학습은 … 요금 계산식은 바꾸지 않아요" and "요금 계산식은 바꾸지 않습니다". This is a product-behavior claim. Verify in code before publishing. Otherwise drop the clause.
- M-c. "절감 추정 범위가 0원을 넘은 비율" does not say whether the lower bound or the whole band must exceed 0. Say "하한이 0원을 넘은 비율" if that is the rule.
- Notes: (1) "곁에 배지" references in B2B 5 must render as badges in the build. (2) B2B 전환 링크 "입주민이시라면 데모로 체험해 보세요 (데모)" uses 해요 because it addresses residents. Acceptable, but confirm this is intended. (3) Widows in h2 remain (polish). (4) Tariff date and 난방·냉방 thresholds still unverified against external sources.

### Re-review verdict
Critical: 0. Major: 0. Minor open: 3 (M-a, M-b, M-c) plus polish. JOURNEY.md was not modified.

**Verdict: PASS (re-review). Majors 1–3 and Minors 4–7 resolved. Open Minors M-a, M-b, M-c, verify before publish.**
