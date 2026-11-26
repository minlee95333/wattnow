# Discovery + Design: Phase 5 - 3D 입구 인터랙션

## Artifacts Found / Current State
이전 실행이 중단된 상태에서 이어받음. 견본(phase-5-entry.src.html, build-phase-5-entry.mjs로 DESIGN.md 토큰 주입)과 기준 세대 검증 스크립트(phase-5-baseline.mjs)가 있었고, JOURNEY.md 입구 인터랙션 구획은 비어 있었으며 정지 이미지 파일은 없었다(이번에 still-wide.json에서 phase-5-scene-still.jpg로 추출, src 갱신).

## Gaps
- 정지 이미지 파일 누락 → 해결. JOURNEY.md 구획 미작성 → 작성. line 147의 3.5kW 표기 → 전기 입력 기준으로 수정.
- (리뷰 Critical 해결) 모듈 로드 실패 경로 구현: 기본 data-mode=still, 3D 모듈은 동적 import try/catch, 성공 후에만 3d.

## Gate Status
DESIGN.md 잠금 유효(토큰 블록을 그대로 복사, 일탈 없음). JOURNEY.md 입구 구조 존재. 선행 phase 1~4 완료.

## DW Verification
| DW-ID | Done-When Item | Status | Evidence |
|---|---|---|---|
| DW-5.1 | 기기별 증가 = params.json kW 비율(전기 입력) | COVERED | `__entry` 실측: 전등 0.1, 에어컨 1.1667(= 3.5÷3.0), 비 0.0857. 기준 세대 couple2 4월 111.2kWh. 8개 모두 켬 +389.8kWh, 501kWh, +90,992원, 3구간 |
| DW-5.2 | 모든 3D 기기에 키보드 버튼 대응 | COVERED | `button.dev` 8개 = 3D 기기 8종, 전부 tabIndex 0, aria-pressed, 포커스 링 `--focus` |
| DW-5.3 | 3D 없음·reduced-motion에서 헤드라인·선택·숫자 반응 | COVERED | `?nowebgl=1` 1440·390 렌더(phase-5-nowebgl-*.png): +25,423원 반응, CTA 첫 화면 안(하단 823/844). reduced-motion은 롤링 즉시 갱신 코드 경로, 자동 회전 없음 |
| DW-5.4 | heuristic pass, Critical 없음 | COVERED | 아래 표 |
**All items COVERED:** YES (4/4)

## Design Decisions
- 기준 세대: Phase 4와 같은 `simulateMonth`/couple2, 4월, 냉난방·조명 제외(이중 계산 방지). 임의 250 폐기.
- 한계 단가가 있어 요금은 `cost()` 호출로 계산(kW×단가 곱셈 금지).
- Split Stage: 3D 전체 배경 + 좌우 스크림 패널 + 중앙 692px 빈 창(핫스팟 전부 창 안). 390은 장면 띠 40.0%.
- 이름표는 ≥60em 상시, 390은 켠 기기만. 입구는 시간 조절 없이 기기별 기본 시간 표기.
- 기존 도구 재사용: build 스크립트로 토큰 주입, models.js·layouts.js·tariff.js·twin.js 재사용(신규 모델 없음).

## Recommendation
BUILD

---
# Production

Draft: 구획 구조(기기표·비율 규칙·기준 세대·숫자 범위·좌표·목록·대체 경로·한계) → Produce: 견본 렌더 + JOURNEY.md 작성 → Validate: 아래 증거.

## Evidence
- Contrast(스크림, 실제 렌더 장면 픽셀 최대 휘도 기준, 1440 전체 켬): 헤드라인 패널 text 10.64 / text-secondary 6.53 / elec-fill 6.39, 선택 패널 12.81/7.87/7.69, 계기 패널 12.83/7.88/7.71, 목록 패널 11.08/6.80/6.65. 전부 ≥4.5:1 PASS. (palette.mjs는 토큰 변경이 없어 재실행하지 않음; 토큰 대비는 Phase 2 PASS 유지)
- Render: phase-5-390.png, phase-5-1440.png(4개 켬), phase-5-1440-all.png(8개 켬), phase-5-nowebgl-1440.png, phase-5-nowebgl-390.png. 장면 창 432~1124px(48%), 이름표 8개 전부 창 안, 390 장면 338px(40.0%), 가로 스크롤 없음.
- Tokens applied: `:root`에 DESIGN.md 토큰 블록 복사(7,148자), 색은 var(--*)만 사용(장면 밤하늘 #1f2633은 3D 배경 상수).

## Heuristic pass (DW-5.4)
| 항목 | 등급 | 내용 |
|---|---|---|
| 상태 가시성 | OK | 켜짐/꺼짐 글자·테두리·막대·3D 발광, 합계·구간 즉시 갱신 |
| 3D 의존 | OK | 모든 기능이 목록·정지 이미지 경로에서 동작 |
| 가림 | OK | 장면 창 비움, 에어컨 이름표 창 안 |
| 접근성 | OK | button+aria-pressed, 단일 live 영역 |
| Minor | 390 칩 줄이 가로 스크롤(둘째 줄 이후 칩이 첫 화면 밖) | 잘린 칩이 스크롤 단서. 허용 |
| Fixed | 모듈 로드 실패 | `?breakmod=1` 렌더(phase-5-loadfail-1440/390.png): still + 목록 8개 + +25,423원 반응 |
| Minor | 이름표 겹침 풀기는 근사 | 고정 카메라에서 충분 |
Critical 0, Major 0.

## 검증 한계
브라우저 실제 키보드 입력(Tab/Enter) 시뮬레이션은 하지 않았고 button 요소 속성으로 확인. 실제 저사양 기기 성능은 미측정.

## 재작업 (리뷰 FAIL 1회차)
- Critical: 정적 import 제거, 동적 import + 기본 still. 증거 phase-5-loadfail-1440.png/390.png (stage mode still/module-load-failed, 칩 8, +25,423).
- Major: 스크린샷 전부 현재 빌드에서 재촬영(initial/4개/전체 켬/nowebgl/loadfail, 390·1440).
- Minor: 눈금 "기준" 라벨 오른쪽 정렬로 200 라벨과 분리, 대상 선택 링크 자리표시자 주석 추가, --dur-scene-turn 유지.
