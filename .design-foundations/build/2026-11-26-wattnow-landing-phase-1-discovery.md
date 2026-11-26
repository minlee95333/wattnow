# Discovery + Design: Phase 1 - 여정·페이지 구조

## Artifacts Found / Current State
- `twin/JOURNEY.md`, `twin/DESIGN.md`: 없음 (이 단계가 JOURNEY.md를 처음 만든다).
- 재료: 계획 파일(Context·Constraints·Decision Log), `web/landing.html`(B2B 바탕. 히어로·문제 4칸·작동 방식 4단계·기능 3개·검증 3지표+한계 박스·FAQ 5개·문의 폼), 승인된 와이어프레임 `mock-entry.html`·`mock-b2c.html`과 그 리뷰(Major 2·Minor 8), `data/params.json`(기기 kW, 요금표), `ALGORITHM.md`.
- research doc(`2026-11-26-landing-judges.md`)의 심사위원 JTBD는 계획 지시대로 이어받지 않음.

## Gaps
1. 리뷰 Major 2건(3D가 패널에 가려짐: 390·1440)은 레이아웃 문제이나, "장면 구획을 독립 영역으로 예약하고 첫 화면에 대상 선택을 둔다"는 IA 규칙으로 구조적 답을 줄 수 있음 → JOURNEY.md 입구 명세에 반영.
2. 리뷰 Major(390에서 대상 선택 버튼이 첫 화면 밖) → 입구 첫 화면 필수 요소 목록으로 고정.
3. 입구 기준 가구 가정(목업은 250kWh 임의값) → "기준 세대는 `params.json`에서 파생한 값을 화면에 표시한다"로 계약만 고정, 값은 Phase 5 소유.
4. 기기별 사용 시간(단일 select가 전 기기에 적용) → "기기마다 자기 기본 사용 시간을 가진다"를 IA 규칙으로 고정, 값은 Phase 5.
5. (정정) 기존 `landing.html`의 `97.2%`·`92.8%`는 되감기 처방 → 다음 달 고지서 검증(`rewind.js`·`scenario.js`), 곧 강점 ② 증거이므로 허용. 시뮬레이션(합성 데이터) 배지 필수. 성과 숫자 금지는 ③(`personalize.js`)에만 적용.
6. 파일 경로가 계획에 확정돼 있지 않음 → 제안 경로를 JOURNEY.md에 명시하고 "확정은 Phase 5·build" 표기.
7. research 근거가 없음(인터뷰 미수행) → 네 가지 힘은 가설임을 JOURNEY.md에 명시하고 소유자·갱신 주기를 적음 (journey-caveats의 theater 방지).

## Gate Status
- DESIGN.md: 없음(Phase 2가 생성). 이 단계는 시각 값을 쓰지 않으므로 게이트 위반 아님.
- JOURNEY.md: 이 단계의 산출물.
- 선행 조건: 계획 Context 충족. 진행 가능.

## DW Verification
| DW-ID | Done-When Item | Status | Evidence |
|-------|---------------|--------|----------|
| DW-1.1 | 입구·B2C·B2B 3개 페이지가 완전한 항목(목적, 섹션 순서, 섹션별 증명 강점, CTA) | COVERED | `## Page specs` 3개 항목에 `목적`·`섹션 순서`·`CTA` 필드 존재 확인(grep) |
| DW-1.2 | `## Flows`에 3D 미지원 경로·대상 전환 경로 | COVERED | `## Flows`의 F2(3D 미지원)·F3(대상 전환) 존재 확인(grep) |
| DW-1.3 | B2C·B2B 섹션 순서에 섹션별 증명 강점 표기, ① → ② → ③ | COVERED | 두 랜딩 섹션 표의 `증명 강점` 열을 추출해 ①→②→③ 비감소 순서 검증 |
| DW-1.4 | 페이지별 소유 구획 사전 분리 | COVERED | 입구: `문구`·`입구 인터랙션`, B2C·B2B: `문구`·`계기판` 구획 헤딩과 소유 마커 존재 확인(grep) |
**All items COVERED:** YES (4/4, 프롬프트의 DW-ID 4개와 일치)

## Design Decisions
- 시퀀스: 입구는 "허브 + 체험 훅"(hub-and-spoke, Rosenfeld/Morville), 랜딩은 설득 척추(StoryBrand SB7·Shapiro 방정식: 욕구 − (수고 + 혼란))를 따르되 증명 섹션을 강점 ①→②→③ 순으로 정렬. 선형 퍼널(AIDA)을 쓰지 않고, 랜딩 간 상호 이동·재방문을 허용(McKinsey loyalty loop 정신, Google messy middle의 explore↔evaluate).
- JTBD: Moesta Switch 학파 하나만 사용(네 가지 힘). 근거 없는 가설임을 표기.
- 선택지 축소: 입구 선택 2개(Hick). 대상 선택 버튼은 Fitts에 따라 첫 화면 안, 최소 44px.
- Cowan(4±1): 문제 4칸, 작동 방식 4단계 유지, 한 섹션 청크 4개 이하.
- 행동 설계(behavioral): 입구 = Fogg 모델에서 동기(호기심)·능력(한 번 클릭)·촉발(훅 헤드라인) 동시 충족. "켜면 숫자가 오른다"는 보상이 즉시·정직(실제 kW 비율). 희소성·가짜 후기·긴급성 없음(deceptive-patterns 가드). 즉시 행동 유도 대신 데모 체험 CTA = 낮은 위험 첫 행동(Fogg ability, 의사결정 부담 감소). 불안(anxiety) 요인은 FAQ·한계 박스로 정면 처리(정직한 신뢰 형성).
- ③ 증명 방식: 성과 숫자 대신 "작동 방식"(처방 → 따름 기록 → 다음 처방 가중) 도식과 "아직 확인하지 못한 것" 박스로만 증명.
- B2B 섹션 5(②)·7에서 `97.2%`·`92.8%`를 ② 증거로 허용(시뮬레이션 배지 필수, 정정됨). `11.1%`·`3,306원`(① 예측 정확도, 실데이터)은 유지. 탐지율(보일러 100% 등)은 세 강점 어디에도 속하지 않는 진단 기능이라 강점 섹션에서 제외하고, 근거 박스의 "시뮬레이션 지표" 한 줄 이내로만 허용 → **오케스트레이터 확인 필요 항목**.
- 도구: 시각 토큰·대비 불필요(구조 단계), `palette.mjs`·`prototype` 미사용(Phase 2·mock 단계 소유).

## Recommendation
BUILD
