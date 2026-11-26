# Discovery + Design: Phase 2 - 디자인 DNA·서체·색·토큰

- 날짜: 2026-11-26 · 계획: `.design-foundations/plans/2026-11-26-wattnow-landing.md` · 모드: Full
- 읽은 doctrine: foundations, archetypes, design-dna, fonts(ch03 + appendix), color(ch08 + ch09), motion, responsive, ai-tells

## Artifacts Found / Current State

| 대상 | 상태 |
|---|---|
| `twin/DESIGN.md` | 없음. 이 phase가 처음 만든다 |
| `twin/JOURNEY.md` | 있음(Phase 1, commit 31d90ef). 스크림 규칙·장면 구획·390 첫 화면 규칙이 DESIGN.md를 참조함 |
| `web/landing.html` | 밝은 페이지. 토큰: `--page #f4f3ef`, `--brand #1f5fbf`, `--elec #8a5300`, `--radius 16px`, `--ease-out cubic-bezier(.23,1,.32,1)`, 서체 `system-ui → Pretendard → Malgun Gothic`. 영수증 블록 `.demo-box`(톱니 아래 가장자리 + 2px 잉크 머리줄 + 점선 행 + 형광펜 강조 행) |
| 승인된 와이어프레임 | `mock-entry.html`, `mock-b2c.html` — 회색 와이어프레임. 1440 입구는 좌우 패널 + 가운데 장면 창, 390은 장면 띠 + 아래 컨트롤 |
| 3D 장면 색 (`web/home3d.js`) | 하늘 배경이 시간대에 따라 `#1f2633`(밤) ↔ `#cfe3f5`(낮), 전등 빛 `#ffd59a`. **장면 밝기가 크게 변함** → 스크림 최악 조건은 흰색으로 잡는다 |
| 로컬 서체 (`C:\Windows\Fonts`, 사용자 폰트) | Pretendard 9종(Thin~Black) 설치됨, Malgun Gothic, Bahnschrift(DIN 1451 계열 가변), NanumGothic, Cascadia, Consolas |

## Gaps

1. 두 표면(어두운 계기 / 밝은 종이)을 한 체계로 묶는 규칙이 없다 — landing.html은 밝은 한 표면 + `.dark` 섹션 한 개를 하드코딩.
2. 누진 1·2·3구간 색이 없다.
3. 3D 위 텍스트 스크림 기준이 없다(JOURNEY P1 구조 규칙 4가 DESIGN.md에 위임).
4. 모션 토큰은 `--ease-out` 하나뿐, reduced-motion 규칙 없음.
5. 타입 스케일이 페이지마다 clamp 직접 기입 — 토큰 없음.

## Gate Status

- DESIGN.md: 없음 → 이 phase가 생성. **lock은 사용자 확인 필요**(디스패치 지시). 산출물은 `Status: proposed — awaiting user lock`.
- JOURNEY.md: 있음(Phase 1 완료). 선행 조건 충족.
- 외부 폰트·CDN 금지, 오프라인 → 로컬 서체만.

## Design Decisions

### 레지스터·원형
- 원형: **Sage**(진실·근거, "이 숫자는 이 입력으로 계산됨") 주, **Caregiver**는 B2C 문구 톤에만 한 축 영향(시각에는 반영하지 않음). 근거: archetypes Part C — "smart, precise, credible" → Sage. 범주 경쟁자(에너지 앱·BEMS)는 초록·친환경 톤이 많아 그와 대비되는 계측기 톤을 택함(Part A 선택 휴리스틱: 차별화).
- 구조 레지스터: 차분(product). 표현 순간 2곳: ① 입구 헤드라인 + 속도형 계기(다이얼 최대), ② 누진 구간 경계를 넘는 순간(중간). 그 외(검증·FAQ·폼)는 구조 레지스터 유지.

### Dealer 손패 (`scripts/dealer.mjs`)
- 실행: `--project wattnow-landing --date 2026-11-26 --candidates 3 --pin family=data-dense-professional --pin discipline=split-stage --pin hue=amber` · ledger `build/used-dna.json`.
- 핀 근거(사용자 결정에서 파생, 모델 선택 아님): family ← 취향 신호 "첫 화면은 어둡고 계기판 같은 라이브 톤" + 계기판 공유 결정 / discipline ← 사용자가 승인한 와이어프레임의 1440 좌우 패널 + 장면 창(Split Stage) / hue ← 계획 Scope "계량 색(전기 중심, 기존 `--elec`)" = 앰버.
- 손패 3장(핀 고정, 색상각·시그니처만 딜): #1 49.17° hard-offset-shadow · #2 57.5° single-diagonal · **#3 65.83° baseline-ruler**.
- 추천 #3. 이유: 65.83°가 기존 `--elec #8a5300`에 가장 가깝고, baseline-ruler는 이 제품의 데이터(kWh 축·누진 경계)와 그대로 겹쳐 장식이 아닌 실제 축척이 된다. #1은 경쾌한 Neo-Brutalist 쪽 감각이라 "차분한 검증" 신호와 충돌, #2 대각선은 데이터 근거를 말하지 않음. (손패 선택은 converge 단계 — 사용자가 lock 때 #1/#2로 바꿀 수 있음.)

### 그라운딩 (두 참조의 충돌)
**한전 기계식 전력량계의 숫자 드럼·눈금(검은 판 위 흰 숫자, 측정값이 유일한 색) + 관리비 고지서·영수증의 점선 행과 2px 잉크 머리줄(결과는 종이 위에 정확히 찍힌다).** 두 참조 모두 ai-tells 카탈로그의 미학 군집(크림·세리프·테라코타, 다크+애시드그린)이 아니다.

### 네 축
| 축 | 결정 | 근거 |
|---|---|---|
| 서체 | 본문·제목 Pretendard(로컬), 계기 숫자 Bahnschrift(DIN, Windows 기본) + tabular-nums | 외부 폰트 금지. 화면용 한글 본문은 Pretendard가 가장 고른 질감(ch03 squint/texture). 개성은 DIN 숫자가 맡는다 — 도로표지·산업 계기의 서체라 "계측"과 매체가 일치(ch03 medium-form) |
| 색 | 계기 표면: 잉크 남색 `#151a1f`(색상각 250) / 종이 표면: 따뜻한 종이 `#f2f0ee`(65.83 틴트) / **색은 데이터에만**: 앰버 = 전기 값, 누진 구간 = 파랑→앰버→주홍. 버튼은 무채색(계기 위 종이색 키, 종이 위 잉크 키) | Data-Dense Pro 색 전략(“saturated accents reserved for DATA, not chrome”), 보색(250↔65.83). 남색+앰버는 ai-tells Pattern 2가 제시하는 "calm authority" 해법이며 시안·보라·네온이 아님. 3D 밤하늘 `#1f2633`과 같은 계열이라 장면과 표면이 이어짐 |
| 구성 | Split Stage(딜, 38/62 비대칭) + 카드 대신 1px 선·점선 행(Editorial Minimalism에서 차용). 영수증만 예외적으로 "종이 조각" 컨테이너 | 중첩 카드 금지(Fable 5 지문 1위). 영수증은 이미 적용된 규칙 유지 |
| 모션 | 상태 변화만. 숫자 롤링이 유일한 표현 모션, 스크롤 등장 애니메이션 없음 | motion doctrine "what changed?"; ai-tells "everything fades in from below" 회피 |

DNA: Data-Dense Professional 기반 + 구성(선·점선, 카드 없음)을 Editorial Minimalism에서 차용 · 지배 축: **색(데이터에만 색)**.

### 시그니처: 계량 눈금자 (baseline-ruler 실행)
숫자가 나오는 곳에는 그 숫자의 축척이 붙는다. kWh 눈금자(50 kWh 짧은 눈금, 100 kWh 숫자, 누진 경계 = 긴 눈금 + 구간 색)가 계기 패널 한쪽 가장자리를 따라 실제 축척으로 흐르고, 출력 숫자는 그 눈금 위 자기 위치에 붙는다. 장식용 눈금 금지(축척이 실제 값과 맞을 때만 그린다).

### 두 표면 + 영수증 규칙
- `[data-surface="gauge"]`(어두운 계기): 입구, 랜딩 히어로, 계기판 섹션.
- `[data-surface="paper"]`(밝은 종이): 문제, 작동 방식, 경우의 수 설명, 근거와 한계·검증, FAQ, 문의 폼.
- `.receipt`(영수증): 어느 표면 위에서든 항상 종이 토큰. 계기 위에 놓이면 "계산 결과가 출력된 종이"로 읽힌다.
- 같은 의미 별칭(`--background --surface --text --accent-solid …`)을 표면 스코프가 다시 정의 → 컴포넌트는 별칭만 참조.

### 도구 재사용
- 토큰 hex: 전부 `palette.mjs` 실행 4회 출력에서 가져옴(손으로 고른 hex 0개, 대조 스크립트로 51개 hex 추적 확인).
- 교차 조합(서로 다른 실행의 램프를 섞은 쌍, 스크림 합성)은 palette.mjs 보고서 범위 밖이라 보조 스크립트 `phase-2-evidence/contrast.mjs`로 검사(같은 WCAG 2.x 공식, 미달 시 exit 2).
- 견본 페이지는 `prototype` 스킬 대신 토큰 견본을 직접 작성(이 phase 산출물은 페이지 목업이 아니라 토큰 견본이며, prototype 스킬은 JOURNEY 페이지 명세 목업용).

## DW Verification

| DW-ID | Done-When Item | Status | Evidence |
|-------|---------------|--------|----------|
| DW-2.1 | DESIGN.md locked (token block + user-confirmed) | COVERED (토큰 블록·증거까지) / 사용자 확인은 오케스트레이터 | DESIGN.md `## Color tokens` 블록 + `Status: proposed — awaiting user lock`. lock 표기는 사용자 확인 후 |
| DW-2.2 | 의미 별칭 `--background --surface --text --accent-solid` 두 표면 모두 해결 | COVERED | 토큰 블록의 `[data-surface="gauge"]`·`[data-surface="paper"]` 각각 정의 + 견본에서 `getComputedStyle` 해석값 확인 |
| DW-2.3 | `--text-xs`…`--text-4xl`, 입구 헤드라인용 최상위 | COVERED | 토큰 블록 8단계 clamp, `--text-4xl` = 38→72px. 견본 390/1440 렌더 |
| DW-2.4 | `--error/success/warning/info-*` + 누진 1·2·3구간 색 | COVERED | 토큰 블록(두 표면). 견본 기능색·구간 바 렌더 |
| DW-2.5 | 모든 텍스트/배경 쌍 AA, 3D 위 헤드라인은 스크림 포함 | COVERED | palette.mjs 4회 exit 0 + contrast.mjs 86/86 PASS(스크림 0.84, 최악 배경 #ffffff 포함) |
| DW-2.6 | 어두운·밝은 램프 둘 다 통과 | COVERED | palette.mjs 보고서 [light]·[dark] 전부 PASS, exit 0 |
| DW-2.7 | 모션 예산(duration·easing 토큰 + reduced-motion) | COVERED | DESIGN.md `## Motion` + 토큰 블록 `--dur-* --ease-*` + `@media (prefers-reduced-motion)` 규칙 |
| DW-2.8 | design-review-agent Critical 0 | COVERED(리뷰 가능 상태 제공) | 토큰 견본 `phase-2-specimen.html` + 390x844·1440x900 스크린샷. 리뷰 실행은 오케스트레이터 |

**DW 개수:** 프롬프트 8 = 표 8. **All items COVERED:** YES (DW-2.1의 사용자 확인, DW-2.8의 리뷰 실행은 오케스트레이터 몫으로 디스패치에 명시됨)

## 알려진 위험 (리뷰어 참고)
- Pretendard는 한국 웹의 기본값에 가까움(ai-tells "safe default font" 계열). 오프라인·로컬 제약에서 화면 한글 본문 품질로는 최선이며, 개성은 Bahnschrift 숫자와 눈금자가 맡는다. Minor로 기록.
- Bahnschrift는 Windows 전용. macOS 대체: `"DIN Alternate"`(macOS 기본) → Pretendard tnum. 발표 장비는 이 Windows 노트북.
- 어두운 첫 화면은 취향 신호로 사용자가 요구 — "dark by default" tell의 근거 있음. 발광(glow)·네온 금지로 보완.

## Recommendation
BUILD
