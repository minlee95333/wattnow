# Plan: 와트나우(WattNow) 영업 랜딩 — 3D 입구 + B2C·B2B 랜딩

- 날짜: 2026-11-26 · 트랙: Standard · 진입 단계: Discover (DESIGN.md·JOURNEY.md 없음)
- 시드: `twin/.design-foundations/research/2026-11-26-landing-judges.md` (draft. 이후 대화에서 대상이 "심사위원"에서 "B2C·B2B 영업"으로 바뀜 — 아래 Context가 우선)
- 산출물 위치: `twin/JOURNEY.md`, `twin/DESIGN.md`, 화면은 `twin/web/`
- **Status:** complete · **Started:** 2026-11-26 · **Completed:** 2026-11-26 · **Current Phase:** 5 (완료) · 작업 공간: `twin/` 로컬 git, 브랜치 `feature/wattnow-landing` (기준선 `c51b2a3` on main)

## Context
**Problem:** 와트나우를 입주민(B2C)과 건설사·관리 주체(B2B)에게 각각 파는 영업용 랜딩을 디자인한다. 입구 화면은 직접 만져 보는 3D 트윈 위에서 대상을 고르게 하고, 두 랜딩은 같은 강점 세 가지(① 입력 조건으로 계산하는 디지털 트윈 ② 경우의 수 시뮬레이션으로 아낄 방법 제시 ③ 사용자가 따른 처방을 학습하는 맞춤 처방)를 각 대상의 언어로 판다.

**화면 3개**
1. 입구 — 배경 3D 세대(기존 `web/home3d.js`·`web/models.js` 재사용). 여러 기기를 클릭해 켜면 실제 소비전력 비율대로 숫자가 오름. 큼지막한 훅 헤드라인 + 대상 선택 2개
2. B2C 랜딩 — 입주민. CTA: 데모 체험(`/web/resident.html`, 데모 표기)
3. B2B 랜딩 — 건설사·관리 주체. 기존 `web/landing.html` 내용(문제·작동 방식·검증·FAQ·문의 폼)을 바탕으로 재구성. CTA: 도입 문의·데모 미팅
- 두 랜딩은 같은 슬라이더 계기판을 쓰고 **문구만** 다르다 (B2C "우리 집 요금 계산해 보기" / B2B "귀사 입주민이 보게 될 화면")

**Success criteria:** 입구 3초 안에 헤드라인이 읽히고 기기 클릭에 숫자가 반응 · 기기 간 숫자 차이가 실제 소비전력 비율을 그대로 반영(전등 0.1kW vs 에어컨 전기 입력 약 1.17kW = 냉방 3.5kW ÷ COP 3.0) · 각 랜딩의 헤드라인만 읽어도 "왜 사야 하나"가 전달 · 슬라이더로 누진 구간을 넘는 순간이 한눈에 보임 · 3D 없이도 모든 내용과 CTA 동작 · WCAG AA, 슬라이더·3D 기기 키보드 조작 가능 · 디자인 리뷰 Critical 0건

## Constraints
- 계산값은 입력 조건 기반 **이론값**. 입력값을 함께 표시. 실측·실시간 연동으로 표현 금지 (실측 대조는 월 1회 고지서)
- 계산은 기존 트윈 데이터·코드(`data/params.json` 기기 kW·월별 기온·요금표, `src/tariff.js`)를 그대로 사용. 화면용 별도 근사식 금지 → 같은 입력이면 입주민 데모와 같은 숫자
- 요금 근거 한 줄 표기: "한전 주택용 저압 누진제 기준(2023-05-16 시행), 기후환경·연료비조정요금·부가세·전력기금 제외"
- 강점 ③에는 성과 숫자를 붙이지 않음 (근거: `personalize.js` 합성 평가 −1,218원, 채택 기준 미달). 실데이터/시뮬레이션 구분 표기와 "아직 확인하지 못한 것" 박스 유지
- 정적 HTML + 브라우저 ES 모듈, 새 의존성·외부 폰트·CDN 금지, 오프라인 동작 (`node serve.js`). 3D는 기존 Three.js(node_modules) 재사용
- 대상 뷰포트: 390x844, 1440x900 (발표 화면 거리 가독성 포함). 한국어

## Chosen Approach
3D 입구가 "동작 → 즉시 계산"(강점 ①)을 몸으로 체험시키고, 대상 선택 버튼 자체가 가치 문장이 된다. 두 랜딩은 계산 엔진·계기판·디자인 체계를 공유하고 문구 세트만 나눈다. 첫 화면은 어두운 계기판 톤, 뒤쪽 검증 섹션은 차분한 톤, 예시 결과물은 영수증 스타일(2026-11-26 `landing.html`에 적용됨)을 유지해 "계산은 살아 있고 결과는 고지서처럼 정확하다"를 대비로 보여준다.

## Rejected Approaches
- 심사위원 전용 설명 페이지 1장 — 사용자가 영업(홍보) 목적을 더 강하게 원함
- 대상별 계기판을 따로 설계 — 숫자 불일치 위험, 유지 비용 2배. 문구만 분기
- 누적 kWh 표시(입구) — 전등 0.1kW는 1분에 0.002kWh라 변화가 안 보임 → "이대로 하루 N시간이면 한 달 +○원" 속도형 표시
- 전등 반응을 키우려고 막대 과장 — 비율 왜곡은 "정확한 계산" 메시지를 깨뜨림. 대신 기기별 숫자 라벨로 작은 변화를 읽히게 함

## Assumptions
- 브랜드 자산 없음 → DNA를 새로 정함. 서비스명 "와트나우" 상표 검색은 미수행(KIPRIS 확인 필요)
- 아파트 종합계약 시 고압 단가 적용 여부, 한전 요금표 원문 직접 대조는 미확인 (표기 문구로 범위 한정)
- 겨울 에어컨처럼 계절에 맞지 않는 입력은 월별 기온 기반 부하로 거의 0이 되며, 이를 숨기지 않고 안내

## Decision Log
| 결정 | 이유 |
|---|---|
| 대상: B2C·B2B 별도 랜딩 + 3D 입구 선택 | 사용자 결정 (영업 목적 강화) |
| 계기판은 공유, 문구만 분기 | 같은 숫자 보장, 사용자 결정 |
| 입구 기기 반응은 실제 비율 그대로 + 기기별 라벨 | 비율 차이 자체가 "정확한 계산"의 증거 (사용자 제안) |
| 3D 기기는 버튼 목록으로도 제공 | canvas 객체는 키보드로 선택 불가 |
| 기존 landing.html → B2B 바탕 | 내용(검증·문의 폼)이 이미 B2B에 가까움 |
| 이름: 와트나우 | 사용자 결정 |
| 입구 헤드라인: "켜는 순간, 요금이 계산됩니다" | 목업 확인 후 사용자 결정(2026-11-26). 클릭 체험과 직결, "계산"이라 실측인 척하지 않음 |
| 목업 방향 승인 (와이어프레임) | 사용자 승인. 리뷰 Major 2건(3D가 패널에 가려짐)·입구 기준 가구 가정(목업 250kWh)·기기별 사용 시간은 Phase 5에서 해결 |

---

### Phase 1: 여정·페이지 구조
**Stage:** Discover
**Model:** sonnet
**Doctrine:** journey, behavioral
**Gate:** Standard

**Goal:** 두 대상의 JTBD와 3개 화면의 IA·흐름·페이지 명세를 JOURNEY.md로 고정한다.

**Scope:**
- IN: B2C/B2B JTBD(네 가지 힘 포함), 입구 → 선택 → 랜딩 → CTA 흐름, 3D 미지원 경로, 각 페이지 섹션 순서와 섹션별 역할(어느 강점을 증명하는지), 헤드라인만 이어 읽기 스토리라인
- OUT: 시각 스타일, 최종 문구, research doc의 "심사위원" JTBD(대상이 B2C·B2B로 바뀌었으므로 이어받지 않음)

**Edge cases:** 3D 로드 실패·저사양·reduced-motion 시 입구 경로 · 발표(스크롤 설명)와 단독 열람 두 맥락 · 두 랜딩 간 상호 이동(대상을 잘못 고른 경우) · 강점 ③은 성과 숫자 없이 작동 방식으로만 증명

**Produces:** `twin/JOURNEY.md` — `## Job`, `## Journey`, `## IA`, `## Flows`, `## Page specs`(입구·B2C·B2B 3개)
**Depends on:** research doc + 이 계획의 Context | **Unlocks:** Phase 2, 3, 4, 5

**Done when:**
- [ ] DW-1.1: JOURNEY.md `## Page specs`에 입구·B2C·B2B 3개 페이지가 모두 완전한 항목(목적, 섹션 순서, 섹션별 증명 강점, CTA)으로 존재
- [ ] DW-1.2: `## Flows`에 3D 미지원 경로와 대상 전환 경로가 포함
- [ ] DW-1.3: `## Page specs`의 B2C·B2B 각 랜딩 섹션 순서에 섹션별 증명 강점이 표기되고, 그 순서가 ① → ② → ③으로 이어짐
- [ ] DW-1.4: `## Page specs` 각 페이지에 소유 구획이 미리 나뉨 — 입구: `문구`(Phase 3)·`입구 인터랙션`(Phase 5) / B2C·B2B: `문구`(Phase 3)·`계기판`(Phase 4)

### Phase 2: 디자인 DNA·서체·색·토큰
**Stage:** Design
**Model:** opus (override — fable은 사용 크레딧 필요로 사용 불가, 2026-11-26)
**Doctrine:** foundations, archetypes, design-dna, fonts, color, motion, responsive, ai-tells
**Gate:** Full

**Goal:** 와트나우의 시각 정체성을 정하고 토큰 블록까지 DESIGN.md로 확정(lock)한다.

**Scope:**
- IN: 레지스터·원형, 어두운 계기판 톤(입구·계기판)과 차분한 밝은 톤(검증·FAQ)을 한 체계로 묶는 두 표면 규칙, 계량 색(전기 중심, 기존 `--elec`), 누진 구간 3단계 색, 서체(시스템·로컬만), 타입 스케일(발표 화면 거리 가독성), 영수증 스타일 유지 규칙
- OUT: 컴포넌트 상세, 문구

**Constraints:** 외부 폰트 금지 (system-ui·Pretendard 로컬 가능 시·Malgun Gothic). Taste signals(research doc 그대로): "첫 화면은 어둡고 계기판 같은 라이브 톤." "뒤쪽 검증 섹션은 차분하게 (숫자를 믿게 만드는 톤)." "과장 대신 계산 근거가 보이는 표현 ("이 숫자는 이 입력으로 계산됨")."
**Edge cases:** 어두운 표면 위 누진 구간 색 대비 · 3D 장면 위 헤드라인 가독성(배경 밝기 변화) · 보라 그라데이션·장식 블롭 등 AI 티 금지

**Produces:** `twin/DESIGN.md` locked — DNA, 토큰 블록(어두운·밝은 표면 둘 다), 타입 스케일, 모션 예산(duration·easing 토큰 + reduced-motion 규칙), 390↔1440 폭 규칙
**Depends on:** Phase 1 | **Unlocks:** Phase 3, 4, 5

**Done when:**
- [ ] DW-2.1: DESIGN.md locked (token block present + user-confirmed)
- [ ] DW-2.2: all semantic aliases resolved (`--background`, `--surface`, `--text`, `--accent-solid`), 어두운·밝은 표면 모두
- [ ] DW-2.3: type scale `--text-xs`…`--text-4xl` present, 입구 헤드라인용 최상위 크기 포함
- [ ] DW-2.4: functional colors (`--error/success/warning/info-*`) + 누진 1·2·3구간 색 defined
- [ ] DW-2.5: all text/background pairs pass WCAG AA (≥4.5:1 body, ≥3:1 large), 3D 위 헤드라인은 스크림 포함 기준
- [ ] DW-2.6: dark + light ramps both pass
- [ ] DW-2.7: motion budget (duration/easing tokens + reduced-motion rule) present in DESIGN.md
- [ ] DW-2.8: design-review-agent cross-pillar synthesis returns no Critical findings (ai-tells 포함); Major resolved or accepted

### Phase 3: 문구
**Stage:** Design
**Model:** sonnet
**Doctrine:** content-design, behavioral, deceptive-patterns
**Gate:** Standard

**Goal:** 입구 훅 헤드라인과 B2C·B2B 랜딩 섹션 문구, 근거 표기 문구를 페이지 명세에 채운다.

**Scope:**
- IN: 입구 헤드라인(큼지막하고 즉시 끌리는 한 줄) + 대상 선택 버튼 문구(버튼 자체가 가치 문장), 랜딩별 섹션 헤드라인·본문·CTA, 근거 표기("이론 계산값", 요금 기준 한 줄, 실데이터/시뮬레이션 배지, 데모 표기)
- OUT: 레이아웃, 계기판 마이크로카피(Phase 4 소유), 입구 기기 라벨·인터랙션 문구(Phase 5 소유)

**Constraints:** "실시간 연동"·"실측" 표현 금지. 강점 ③ 성과 숫자 금지. 과장 금지(구체 수치·근거 우선)
**Edge cases:** 긴 한국어 헤드라인 390px 줄바꿈(`word-break: keep-all`) · 가짜 희소성·가짜 후기 금지 · 문의 폼이 데모라 전송되지 않음 고지

**Produces:** JOURNEY.md `## Page specs` 각 페이지의 `문구` 구획(섹션 문구 + 근거 표기 표). Phase 4·5와 병렬 진행, 서로의 구획은 건드리지 않음
**Depends on:** Phase 1, 2 | **Unlocks:** 없음(mock)

**Done when:**
- [ ] DW-3.1: 3개 페이지의 모든 `문구` 구획(계기판·입구 인터랙션 구획 제외)에 헤드라인·본문·CTA 문구가 채워짐
- [ ] DW-3.2: 근거 표기 4종(이론 계산값, 요금 기준, 실데이터/시뮬레이션, 데모)이 사용 위치와 함께 정의됨
- [ ] DW-3.3: design-review-agent cross-pillar synthesis returns no Critical findings (deceptive-patterns 포함); Major resolved or accepted

### Phase 4: 계기판(데이터 화면)
**Stage:** Design
**Model:** sonnet
**Doctrine:** data-viz, usability, interaction, content-design, deceptive-patterns
**Gate:** Standard

**Goal:** 슬라이더 계기판의 입력·출력 표현과 조작성을 명세한다.

**Scope:**
- IN: 입력(계절 1~12월, 에어컨 시간+설정 온도, 의류건조기 주당 횟수, 전기히터 시간, 식기세척기 주당 횟수, 냉장고·대기전력 고정), 출력(월 kWh, 월 요금, 누진 구간 바와 현재 위치, 기기별 기여), 입력값 동시 표시, 구간을 넘는 순간의 상태 변화, 계기판 마이크로카피 B2C·B2B 두 버전(1월 에어컨 안내 포함)
- OUT: 계산 로직 구현(build)

**Edge cases:** 계절에 맞지 않는 입력(1월 에어컨) 안내 · 7·8월 구간 경계 이동(300/450 ↔ 200/400) 시 바 눈금 변화 · 모든 값 0 · 최대값에서 3구간 · 키보드·스크린리더로 슬라이더 값 읽기

**Produces:** JOURNEY.md B2C·B2B 페이지 명세의 `계기판` 구획(차트·컨트롤 스펙 + 마이크로카피). Phase 3·5와 병렬
**Depends on:** Phase 1, 2 | **Unlocks:** 없음(mock)

**Done when:**
- [ ] DW-4.1: 누진 구간 바가 kWh 선형 축으로 표현되고 계절에 따라 경계가 바뀜이 명세됨
- [ ] DW-4.2: 기기별 기여 막대 길이가 kWh에 비례하고, 기준선 0, 모든 기기에 같은 축척을 씀
- [ ] DW-4.3: interactive elements pass AA non-text (≥3:1), 슬라이더 키보드 조작·값 읽기 명세
- [ ] DW-4.4: heuristic pass — no Critical findings

### Phase 5: 3D 입구 인터랙션
**Stage:** Design
**Model:** sonnet
**Doctrine:** interaction, motion, libraries, usability, data-viz, responsive
**Gate:** Standard

**Goal:** 3D 세대에서 여러 기기를 켜고 끄며 실제 소비전력 비율대로 숫자가 오르는 입구 경험을 명세한다.

**Scope:**
- IN: 클릭 가능한 기기(전등, TV, 에어컨, 전기히터, 의류건조기, 전자레인지, 헤어드라이어 등 `params.json`에 있는 것), 켜짐 시각 반응, 속도형 숫자("이대로 하루 N시간이면 한 달 +○원")와 기기별 라벨("전등 +0.1kW"), 합계 표시, 동일 기능 버튼 목록(키보드), 헤드라인·선택 버튼과 3D의 겹침 규칙
- OUT: 3D 모델 신규 제작

**Edge cases:** WebGL 불가·로드 실패 → 정지 이미지 + 버튼 목록만 · `prefers-reduced-motion` → 회전 정지 · 모바일 성능(저해상도 렌더) · 아무것도 켜지 않은 초기 상태 · 모두 켰을 때 숫자 범위

**Produces:** JOURNEY.md 입구 페이지 명세의 `입구 인터랙션` 구획(기기 목록·반응·라벨 문구·대체 경로). 헤드라인·선택 버튼 문구는 Phase 3 소유. Phase 3·4와 병렬
**Depends on:** Phase 1, 2 | **Unlocks:** 없음(mock)

**Done when:**
- [ ] DW-5.1: 기기별 숫자 증가가 `params.json` kW 비율과 일치하도록 명세(전기 입력 kW 기준. 전등:에어컨 = 0.1:약 1.17 — acMaxKw 3.5는 냉방 열량 상한이라 COP로 나눈 값을 씀, 2026-11-26 Phase 4에서 발견)
- [ ] DW-5.2: 모든 3D 기기에 키보드로 조작 가능한 버튼 대응이 있음
- [ ] DW-5.3: 3D 없음·reduced-motion 경로에서 헤드라인·대상 선택·숫자 반응이 모두 동작하도록 명세
- [ ] DW-5.4: heuristic pass — no Critical findings

---

## Verification plan
- 단계별 DW 항목 전부(DW-1.1 ~ DW-5.4)
- Dirty cases:
  - JOURNEY.md 페이지 명세 없이 Phase 2~5 착수 → 게이트 위반으로 중단
  - DESIGN.md 미확정 상태에서 계기판·입구 스타일 작업 → 와이어프레임 모드로 표기
  - 3D 위 헤드라인 대비 AA 미달 → 스크림/토큰 반려
  - 문구에 "실시간 연동"·강점 ③ 성과 숫자 등장 → deceptive-patterns Critical
  - 기기 반응 막대가 비율 과장 → data-viz Critical
  - WebGL 끈 상태에서 대상 선택 불가 → usability Critical
- 검증 수준: 명세 단계는 문서 검토 + design-review-agent, mock 단계에서 390x844·1440x900 렌더 확인

---

## Execution log

### Phase 1: 여정·페이지 구조 (Gate: Standard)
- [x] BUILD: Discovery + design + production complete (정정 1회: 97.2%·92.8%를 강점 ③에서 ② 증거로)
- [x] REVIEW: PASS — Critical 0, Major 1(97.2% 문구가 실제 고지서 확인으로 읽힘 → Phase 3로 이월), Minor 5
- [x] Committed
Commit: 31d90ef
Summary: JOURNEY.md에 입구·B2C·B2B 페이지 명세와 흐름(3D 미지원 F2, 대상 전환 F3)을 고정했다. 규칙: 390 첫 화면 안에 대상 선택 2버튼, 3D 장면 창 예약(390은 첫 화면 40% 이상), 기준 세대는 params.json에서 파생, 기기별 기본 사용 시간. 각 페이지에 문구(P3)·계기판(P4)·입구 인터랙션(P5) 소유 구획이 나뉘어 있다.

### Phase 2: 디자인 DNA·서체·색·토큰 (Gate: Full)
- [x] BUILD: Discovery + design + production complete (Major 수정 1회)
- [x] REVIEW: PASS — Critical 0, Major 1(인터랙티브 테두리 2.79:1) 수정 → --border-field 5.11~5.91:1, contrast 101/101
- [x] 사용자 잠금 확인 (2026-11-26, 손패 #3 계량 눈금자, "색은 데이터에만")
- [x] Committed
Commit: c094ef9
Summary: DESIGN.md "계량 눈금" 잠금. 어두운 계기 표면(#151a1f, 입구·히어로·계기판)과 밝은 종이 표면(#f2f0ee, 검증·FAQ·폼), 영수증 블록은 항상 종이색. 색은 데이터에만(전기 앰버 #e8a95c, 누진 1 파랑 #4d97df·2 앰버·3 주홍 #e36749, 항상 "N구간" 글자 병기), 버튼 무채색·링크만 파랑. 시그니처는 실제 축척 kWh 눈금자. 서체 Pretendard·Bahnschrift(로컬), --text-4xl 38→72px, 3D 위 글자는 84% 스크림, 인터랙티브 테두리는 --border-field, 모션 120/220/480ms·스크롤 등장 금지·reduced-motion 즉시.

### Phase 3: 문구 (Gate: Standard)
- [x] BUILD: Discovery + design + production complete (정정 2회: 강점 ③을 사용자 결정대로 완성 기능 표현으로, 리뷰 지적 반영)
- [x] REVIEW: fail->pass (2 attempts) — 1차 Major 3(근거 표기 ① 오적용, 문제 섹션 단정, FAQ 모순), 재검토 PASS. 열린 Minor: B2C 2 한전 앱 관련 문장 출처, 97.2% "범위 하한" 표현, h2 고아 글자
- [x] Committed
Commit: 1b9f3ae
Summary: JOURNEY.md 세 페이지의 문구 구획 확정. 입구 헤드라인 "켜는 순간, 요금이 계산됩니다", 대상 버튼은 대상 라벨+가치 문장(동일 무게). 말투 B2C 해요체·B2B 합쇼체. 근거 표기 4종 정의(① 이론 계산값은 계기판 요금 설명에만), 97.2%·92.8%는 시뮬레이션(합성 데이터) 배지, 11.1%는 실데이터(별도 예측 모델). 강점 ③은 완성 기능 표현, 성과 숫자 없음, 한계 박스에 중립 한 줄.

### Phase 4: 계기판 (Gate: Standard)
- [x] BUILD: Discovery + design + production complete (실제 엔진 호출 견본 phase-4-dashboard.html)
- [x] REVIEW: PASS — Critical 0, Major 0, Minor 3 (1월 냉방 128.5kWh가 의문을 부를 수 있음, 구간 바 role=img, 1월 스크린샷 상태 불일치). 키보드·스크린리더 실제 시험은 BUILD에서 키보드만 수행
- [x] Committed
Summary: JOURNEY.md B2C·B2B `계기판` 구획 확정. 계산은 tariff.js(elecTiers·cost)·twin.js(simulateMonth)·weather.js·params.json만 사용, 기준 세대 params.households.couple2(입주민 데모와 동일). 구간 바는 0~600kWh 고정 선형 축 누적 다색, 8월 300/450·그 외 200/400, 넘치면 끝에서 멈추고 ▸. 기기 막대 같은 축척·기준선 0. 2→3구간 기본요금 점프(1,600→7,300원) 공개. 냉장고·대기전력은 twinAssume.baseKw 0.07kW 한 행. 발견: 에어컨 acMaxKw 3.5는 냉방 열량, 전기 입력은 ÷COP(약 1.17kW) → Phase 5 비율 기준 정정.
Commit: 9830c9c

### Phase 5: 3D 입구 인터랙션 (Gate: Standard)
- [x] BUILD: Discovery + design + production complete (사용량 한도로 중단 → 디스크 작업물에서 재개)
- [x] REVIEW: fail->pass (2 attempts) — 1차 Critical 1(정적 import라 모듈 로드 실패 시 화면 공백), Major 1(스크린샷이 현재 HTML보다 오래됨). 수정: 기본 상태를 정지 이미지+목록으로, 3D는 동적 import 성공 후에만 전환, `?breakmod=1`로 실패 경로 렌더 확인, 스크린샷 9장 재촬영. 재검토 PASS — Critical 0, Major 0, Minor 4(390 전체 켬 시 전기히터 태그 상단 잘림, 390 기기 칩 8개 중 4개만 보이고 가로 스크롤 안내 없음, 1440 좌상단 태그 밀집, 장면 배경색이 CSS 주석과 다름)
- [x] Committed
Commit: a5c5639
Summary: JOURNEY.md 입구 `입구 인터랙션` 구획 확정 + 렌더 시안 phase-5-entry.html. 기기 8종 전기 입력 kW(전등 0.1, 에어컨 3.5÷3.0=1.17), 기준 세대 couple2 4월 111.2kWh·14,253원, 증가분은 tariff.cost로 계산(8종 모두 켜면 501kWh·3구간·+90,992원). 기기별 기본 사용 시간, 키보드 버튼 목록 8개(aria-pressed). 기본은 정지 이미지+목록, 3D 동적 로드 성공 시에만 3D(WebGL 불가·로드 실패·컨텍스트 손실 대체). 3D 위 스크림 대비 최악 6.39:1.

## Build verification (2026-11-26)
- Contrast: Phase 2 contrast 101/101 pairs pass (dark + paper), 이후 토큰 변경 없음. Phase 5 실제 3D 장면 위 스크림 재측정 최저 6.39:1
- Token coverage: DESIGN.md 토큰 블록 잠금, 시안들은 DESIGN.md 토큰을 복사해 사용
- Render: phase-2-specimen.html, phase-4-dashboard.html, phase-5-entry.html 모두 HTTP 200·렌더, 스크린샷 존재
- Heuristic: 6개 리뷰(목업·P1~P5) 모두 최종 PASS, 미해결 Critical 0, Major 모두 수정
- Artifacts: DESIGN.md locked, JOURNEY.md `## Page specs` 3페이지, 시안 3종
- 엔진 테스트: npm test 통과(계산 코드 변경 없음)
