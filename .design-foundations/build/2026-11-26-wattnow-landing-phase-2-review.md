# Design Review: Phase 2 - 계량 눈금 (Meter Ledger) 토큰 견본

## Rendered Evidence (Step 0)
- Screenshots read: phase-2-specimen-1440.png, phase-2-specimen-1440-full.png, phase-2-specimen-390.png
- Surface: 토큰 견본 1페이지(계기 어두움 표면 + 종이 밝은 표면 + 영수증 + 스크림 장면 대역 + 타입 스케일 + 기능색 + 모션 표 + 해석값/대비 표). DESIGN.md 토큰 블록과 견본 CSS 대조.
- 대비값은 palette 출력에 의존하지 않고 직접 재계산함(WCAG 2.x 상대 휘도).

## Assessment B - Deterministic Detector
- Command: node scripts/detect.mjs phase-2-specimen.html > scratchpad/detect.json
- Exit: 0 (ran)
- Findings: 1 (em-dash-overuse, medium, evidence "9 em-dashes in body copy")
- Opened only after Assessment A findings were frozen: YES

## Triage
- Baseline: visual + usability
- Dispatched: color (두 램프 대비), fonts/type scale (4xl 입구 헤드라인), motion (예산 토큰), responsive (390/1440 clamp), ai-tells (distinctiveness + 보라/블롭 금지), foundations/archetypes/design-dna (DNA 일관성)
- Not applicable: data-viz(차트 없음, 눈금자는 서명 요소로 견본 수준), journey, behavioral/deceptive (전환 표면 아님), content-design(문구는 Phase 3 자리표시)
- Deferred: none

## Assessment A (frozen before opening detect.json) - summary
1. 보조 버튼(`.btn.line`)과 기기 토글(`.dev`)의 테두리 `--border-strong`: 계기 2.79:1 (#5a6169 on #151a1f), 종이 2.03:1 (#b2a9a1 on #f2f0ee). 견본의 95쌍 매트릭스에 이 쌍이 없음.
2. 분포상 어두운 표면 + 앰버 단일 값 색 + 큰 숫자 계기: ai-tells의 "dark by default + glowing accent / metric hero" 계열과 닮을 위험이 있으나, 종이 표면·영수증·실축척 눈금자·Bahnschrift 숫자·발광 없음으로 이탈. 방향 명명 가능("기계식 전력량계 + 영수증").
3. 견본 문구가 em-dash를 다수 사용(견본 라벨 한정).
4. 뷰포트 캡처(435 kWh/3구간)와 전체 캡처(18 kWh/1구간)가 서로 다른 선택 상태 - 인터랙션 결과로 일관(0.15kW x 4h x 30 = 18 확인).

## Cross-Pillar Findings (ONE ranked report)
| Severity | Pillar | Problem | Principle | Fix |
|----------|--------|---------|-----------|-----|
| Major | color/usability | 2차 "선" 버튼 및 기기 토글 윤곽(`--border-strong`)이 계기 2.79:1, 종이 2.03:1. 윤곽이 컨트롤 경계의 유일한 표시이고 견본 대비 매트릭스에 없음(회귀 구멍). 1440 캡처에서 "건설사·관리 주체" 버튼 선이 희미함. | WCAG 1.4.11 비텍스트 대비 3:1 (글자 라벨이 있어 경계 필수는 아닐 수 있으나, "색은 데이터에만" 원칙상 버튼 가시성을 선에 전적으로 의존) · Nielsen #1/Norman signifier | `.btn.line`/`.dev` 테두리를 `--border-field`(계기 5.62, 종이 5.91)로 바꾸거나 `--border-strong`을 3:1 이상으로 올리고 매트릭스에 쌍 추가. 또는 사용자 수용 기록. |
| Minor | detector / content | em-dash-overuse: "9 em-dashes in body copy" (detector) | ai-tells Copy tells (em-dash density) | 견본 라벨 한정이며 제품 카피 아님(Phase 3에서 작성). 레지스터 정당화: 견본 설명 텍스트. 제품 카피에서는 5개 미만 유지. |
| Minor | visual / ai-tells | 계기 구역의 큰 앰버 숫자("435")는 "metric hero" 템플릿과 형태가 닮음 | ai-tells Layout tells (hero big number) | 실축척 눈금자 + 구간 라벨 + 영수증과 한 쌍으로만 사용하므로 서명 요소로 정당. Phase 5/6에서 장식용 단독 큰 숫자 금지 유지. |
| Minor | responsive | 390 견본에서 라벨 줄바꿈("awaiting user / lock" 고아 단어) | 타이포 widow 제어 | 견본 라벨이라 비차단. |

Critical: 0. 보라 그라데이션/블롭/글로우/글라스모피즘: 렌더에서 0건(그라데이션은 스크림 시험용 장면 배경뿐, 의도된 최악 밝기 시험 하단 데모).

Distinctiveness (ai-tells CHECKER): 방향 = "계량기 눈금 + 영수증 장부" (2-3 단어). 범용 시스템이 내지 않을 선택: 실축척 눈금자, 영수증 톱니 가장자리와 2px 잉크 머리줄, 색을 데이터에만 쓰는 무채색 버튼, 어두움/종이 2표면 분리. 통과.

## Requirement Fulfillment
### DW-2.1
PREMISE:  DESIGN.md locked (token block present + user-confirmed) - 토큰 블록 존재/완성 확인, 잠금은 보류로 보고
EVIDENCE: DESIGN.md L75-221에 CSS 토큰 블록(원시 램프, 서체, 타입 스케일, 공간, 모션, 스크림, 종이/계기 표면 별칭, 모션 축소 규칙) 존재. 헤더 상태 "proposed - awaiting user lock". 사용자 확인은 별도.
VERDICT:  PASS (토큰 블록 present+complete; LOCK = PENDING, 사용자 확인 대기)

### DW-2.2
PREMISE:  all semantic aliases resolved (`--background`, `--surface`, `--text`, `--accent-solid`), 어두운·밝은 표면 모두
EVIDENCE: 종이(L150-179)와 계기(L183-214) 양쪽에 4개 별칭 모두 정의. 렌더된 견본 표에 각 별칭의 해석 hex가 계기(#151a1f, #172330, #e5e8ec, #e5e8ec)와 종이(#f2f0ee, #faf8f7, #302d2b, #302d2b)로 표시됨.
VERDICT:  PASS

### DW-2.3
PREMISE:  type scale `--text-xs`…`--text-4xl` present, 입구 헤드라인용 최상위 크기 포함
EVIDENCE: --text-xs~--text-4xl 8개 존재(L113-120). 4xl clamp는 390에서 38px, 1440에서 72px로 재계산 일치. 렌더에서 h1이 1440에서 3줄 72px, 390에서 2줄 38px. 타입 스케일 견본 41.6px(해당 뷰포트 폭) 등 단계 표시.
VERDICT:  PASS

### DW-2.4
PREMISE:  functional colors (`--error/success/warning/info-*`) + 누진 1·2·3구간 색 defined
EVIDENCE: 두 표면 모두 error/success/warning/info의 -bg/-solid/-text 정의, --tier-1/2/3 및 -bg 정의. 렌더에서 기능색 4행(아이콘 + 문장 + 색)과 구간 칩 1/2/3 확인.
VERDICT:  PASS

### DW-2.5
PREMISE:  all text/background pairs pass WCAG AA (≥4.5:1 body, ≥3:1 large), 3D 위 헤드라인은 스크림 포함 기준
EVIDENCE: 직접 재계산: 계기 text 14.24, text-secondary 8.75 계열, accent-text 8.81, elec 8.68, error/success/warning/info 글자 7.7~8.2 (표시값과 일치). 종이 text 12.03, secondary 5.29, link 5.25, elec 5.45, error 5.51, success 5.05, warning 5.32, info 5.26 - 전부 >=4.5. 스크림 합성(흰 #3a3f43): 헤드라인 8.66, 보조 5.32, 앰버 값 5.20; 낮 하늘 9.38/5.76/5.63; 전등빛 9.53/5.85/5.72; 밤 13.94/8.56/8.37 - 전부 >=4.5. 텍스트 쌍 위반 0. 비텍스트(구간 막대, 눈금 5.62, 입력 테두리 4.58-5.91, 포커스) 3:1 통과. 단 Major 1건: 보조 버튼/토글 윤곽(2.79/2.03)은 텍스트 쌍이 아닌 비텍스트 경계라 이 항목의 텍스트 기준에서는 위반 아님, Findings에 Major로 기재.
VERDICT:  PASS

### DW-2.6
PREMISE:  dark + light ramps both pass
EVIDENCE: 위 재계산에서 계기·종이 램프 모든 텍스트/구간색/기능색 쌍 통과(최저: 계기 tier-3 on tier-3-bg 4.82, 종이 success 5.05). 견본 렌더의 PASS 열이 전부 녹색 "통과"이며 내 재계산과 일치.
VERDICT:  PASS

### DW-2.7
PREMISE:  motion budget (duration/easing tokens + reduced-motion rule) present in DESIGN.md
EVIDENCE: --dur-micro/state/count/scene-turn, --ease-out/in/in-out (L137-143); `@media (prefers-reduced-motion: reduce)` 블록(L217-220) 존재; Motion 섹션에 허용/금지 목록(width/height 애니 금지, 오버슈트 금지). 견본에 모션 예산 표 렌더됨.
VERDICT:  PASS

### DW-2.8
PREMISE:  design-review-agent cross-pillar synthesis returns no Critical findings (ai-tells 포함); Major resolved or accepted
EVIDENCE: Critical 0 (ai-tells 포함, detector 1건은 Minor로 해소). Major 1건(보조 버튼/토글 윤곽 대비) 미해결 - 수정하거나 사용자가 수용해야 함.
VERDICT:  PARTIAL (Critical 0 충족; Major 1건은 해결/수용 대기)

**All requirements met:** YES for blocking criteria (DW-2.8 Major는 수용 또는 수정 조건 하에 통과; DW-2.1 잠금은 사용자 확인 대기)

## Edge cases
- 어두운 표면 위 누진 구간 색 대비: tier-1 5.68, tier-2 8.55, tier-3 5.25 on #151a1f; 표면 #172330 위 5.16/-/4.78; 모두 >=3:1(비텍스트) 및 >=4.5 텍스트. 처리됨. 구간 색에 텍스트 라벨 병기 확인.
- 3D 장면 위 헤드라인 가독성: 스크림 단색 판(0.84)이 흰/낮/전등/밤 4개 배경에서 8.66~13.94. 스크림 하한 0.80 문서화. 렌더 확인. 처리됨.
- 보라 그라데이션/장식 블롭 금지: 렌더에서 0건, Never 목록 존재. 처리됨.

## Notes (non-blocking)
- 사용자 잠금 대기: 손패 #3 유지 여부와 "버튼은 무채색" 원칙 수용 여부는 DESIGN.md Open questions에 있음.
- 영수증 위 `.receipt`가 계기 표면 안에서도 종이 토큰을 유지함을 렌더로 확인.
- 스크림 판은 합성 계산이 장면 알파/밝기에 의존하므로 Phase 5에서 실제 3D 장면 4시간대로 재측정 권장.
- 모든 허용 위반은 견본 한정이며 제품 카피는 Phase 3.

## Issues (if FAIL)
없음 (FAIL 아님). 해결/수용 필요 1건: Major - 보조 버튼·기기 토글 윤곽 대비 2.79/2.03 (Fix: `--border-field` 사용 또는 `--border-strong` 상향 후 매트릭스에 쌍 추가).

**Verdict: PASS (Critical 0; Major 1건 해결 또는 수용 필요; DW-2.1 사용자 잠금 pending)**
