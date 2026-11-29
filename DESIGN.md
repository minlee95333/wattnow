# Design: 계량 눈금 (Meter Ledger)
**Date:** 2026-11-26 · **Status:** locked — user-confirmed 2026-11-26 (dealt hand #3 계량 눈금자, "색은 데이터에만" 원칙 승인)
**Archetype:** Sage (근거·정확) · **Register:** 차분한 구조 · 표현 순간: 입구 헤드라인+속도형 계기(최대), 누진 구간을 넘는 순간(중간)
**Grounding:** 한전 기계식 전력량계의 숫자 드럼과 눈금(검은 판 위에서 측정값만 색을 가진다) + 관리비 고지서·영수증의 점선 행과 2px 잉크 머리줄(결과는 종이 위에 정확히 찍힌다)
**DNA:** Data-Dense Professional + 구성(카드 대신 선·점선)을 Editorial Minimalism에서 차용 · **Dominant axis:** 색 — 색은 데이터에만
**Composition:** Split Stage (dealer 손패 #3: family data-dense-professional · discipline split-stage · variance 6 · hue amber 65.83° · signature baseline-ruler · seed `wattnow-landing|2026-11-26|0|pin:discipline=split-stage,family=data-dense-professional,hue=amber`, ledger `.design-foundations/build/used-dna.json`)
**Pins:** family(취향 신호 "계기판 같은 라이브 톤"), discipline(승인된 와이어프레임의 1440 좌우 패널 + 장면 창), hue(계획 Scope "계량 색 = 기존 `--elec` 앰버"). 손패 #1(49.17°·hard-offset-shadow)·#2(57.5°·single-diagonal)는 lock 시 교체 후보.

짝 문서: `JOURNEY.md`(구조·흐름). 이 문서는 시각 값의 유일한 출처다. lock 이후 값 변경은 이 문서를 먼저 고친다.

## Direction
켜는 순간 숫자가 움직이는 계기판과, 그 결과가 찍혀 나오는 고지서. 첫 화면은 잉크 남색 판 위에서 전기 값만 앰버로 빛나고(라이브), 뒤쪽 검증·FAQ는 따뜻한 종이 위에 잉크로 차분하게 놓인다(믿게 만드는 톤). 화려함 대신 축척이 보인다 — 모든 숫자는 자기 눈금 위에 있어 "이 숫자는 이 입력으로 계산됨"을 형태로 말한다.

## Signature move — 계량 눈금자
- 숫자 출력이 있는 곳에는 그 숫자의 **실제 축척 눈금자**가 붙는다. 장식 눈금 금지: 눈금 간격은 항상 실제 값과 선형 비례.
- 눈금 규격: 1px 선 `--ruler`. kWh 축은 짧은 눈금 50 kWh마다(높이 6px), 숫자 라벨 100 kWh마다(높이 10px, `--font-num` `--text-xs` `--text-secondary`). 누진 경계(기본 200·400 kWh, 7·8월 300·450 kWh)는 **긴 눈금(높이 18px) + 경계 위 구간 색 2px 캡**.
- 배치: 계기 패널의 한쪽 가장자리(390: 계기 위 가로, 1440: 계기 패널 왼쪽 세로 또는 아래 가로)를 따라 흐르고, 출력 숫자는 눈금 위 자기 위치에 붙는다(현재값 = 2px `--elec-fill` 바늘 + 숫자).
- 종이 표면에서는 같은 규칙이 영수증 머리줄 아래 "계산 근거 행"으로 나타난다(입력값 → 결과). 새 장식 요소를 추가하지 않는다.

## Expressive moments
1. **입구 헤드라인 + 속도형 계기 (다이얼 최대):** `--text-4xl` 헤드라인, Bahnschrift 숫자 롤링(`--dur-count`), 앰버 값. 나머지 요소는 정지.
2. **누진 구간을 넘는 순간 (중간):** 현재 구간 막대 색이 다음 구간 색으로 `--dur-state` 동안 바뀌고 라벨 텍스트("2구간 → 3구간")가 함께 바뀐다. 흔들림·번쩍임 없음.
- 그 외 전부(검증·FAQ·폼·내비)는 구조 레지스터: 정지, 선과 여백으로만 위계.

## Surfaces — 두 표면 + 영수증 규칙
| 표면 | 스코프 | 쓰는 곳 | 성격 |
|---|---|---|---|
| 계기 (gauge, 어두움) | `[data-surface="gauge"]` | 입구 전체, B2C·B2B 히어로, 계기판 섹션(B2C 3, B2B 4) | 잉크 남색 판, 값만 색, 그림자 없음(높이는 한 단계 밝은 남색으로) |
| 종이 (paper, 밝음) | `[data-surface="paper"]` (기본값 `:root`) | 문제, 작동 방식, 경우의 수, 맞춤 처방, 근거와 한계·검증, FAQ, 문의 폼 | 따뜻한 종이, 잉크 글자, 카드 대신 1px 선 |
| 종이 (paper, 밝음) | `:root` (화면 전체) | 운영 화면 `web/ops.html` (JOURNEY P4, 2026-11-29 추가) | 종이만 쓴다(계기 표면 없음). 합산 숫자는 2px 잉크 머리줄 + 계산 근거 행, 목록은 점선 행. 색은 접수 표시(주의색 + "!")와 실패 표시(×)에만 |
| 영수증 | `.receipt` | 예시 결과(경우의 수·되감기 처방·고지서 대조) | **어느 표면 위에서도 항상 종이 토큰.** 계기 위에 놓이면 "계산 결과가 출력된 종이" |

규칙
- 컴포넌트는 의미 별칭(`--background --surface --text --accent-solid …`)만 참조한다. 원시 hex(`--slate-*`, `--paper-*` 등) 직접 참조 금지 — 표면이 바뀌면 자동으로 따라간다.
- 표면 전환은 섹션 단위. 한 섹션 안에서 표면을 섞지 않는다(영수증 제외).
- 영수증(기존 `landing.html .demo-box` 규칙 유지): 위 모서리 `--radius-md`, 아래 가장자리 톱니(14px 주기, 9px 높이), 머리줄 아래 2px `--text` 실선, 행 구분 1px 점선 `--border`, 강조 행은 형광펜처럼 `--warning-bg`/`--error-bg` 띠, 숫자는 `--font-num` 오른쪽 정렬. 그림자 `--shadow-receipt`(잉크 색조, 검정 금지).
- **색은 데이터에만:** 앰버(`--elec*`)는 전기 값·계기 바늘에만, 누진 구간 색은 구간 표시에만. 버튼·내비·장식에는 색을 쓰지 않는다 — 1차 버튼은 계기 위 "종이색 키", 종이 위 "잉크 키". 링크는 관례대로 파랑(`--accent-text`), 본문 텍스트에는 파랑 금지.
- 색만으로 의미를 전달하지 않는다: 누진 구간은 항상 "1구간/2구간/3구간" 텍스트 + 경계 긴 눈금, 기능색은 항상 아이콘 모양(✓ / ! / × / i) + 문장.

### 스크림 — 3D 장면 위 텍스트
- 장면 위에 놓이는 모든 텍스트(헤드라인 포함)는 `--scrim`(잉크 남색 84% 불투명) 판 위에 둔다. 입구 ≥60em은 판 대신 **그늘 그라데이션**으로 같은 기준을 지킨다: 글이 놓이는 왼쪽 44%까지 불투명도 0.86~0.92(≥0.84), 62%에서 0 (2026-11-26 사용자 요청 개정, `web/entry.html`). 최악 배경을 **흰색 `#ffffff`**으로 가정해 계산했다(장면 하늘은 `#cfe3f5`(낮)~`#1f2633`(밤), 전등 빛 `#ffd59a`, 하이라이트는 흰색에 가까움).
- 결과(합성색 기준): 헤드라인 `--text` 8.66:1, 보조 `--text-secondary` 5.32:1, 계기 값 `--elec-fill` 5.20:1 (모두 ≥4.5:1). 최소 허용 불투명도 0.80 — 0.84 미만으로 낮추지 않는다.
- 스크림은 단색 판(사각, `--radius-md`)이다. 그라데이션 페이드·블러 유리(backdrop-filter) 금지 — 대비가 장면 밝기에 따라 흔들리고 glassmorphism tell이 된다.
- 390에서는 JOURNEY P1 규칙대로 장면이 독립 띠이고 헤드라인은 장면 밖 `--background` 위에 있으므로 스크림이 필요 없다. 스크림은 1440 패널·장면 위 라벨에 쓴다.
- 권장(Phase 5 결정): 입구 장면 시간대는 밤으로 고정 — 장면 하늘 `#1f2633`이 계기 표면 `#151a1f`과 이어지고 켜진 기기의 빛이 잘 보인다.

## Type
- **본문·제목:** Pretendard (로컬 설치본) → Malgun Gothic → Apple SD Gothic Neo → sans-serif. 외부 로딩 없음. 무게 400/600/700/800은 실제 서체 파일(가짜 굵기 금지).
- **계기 숫자:** Bahnschrift (Windows 기본, DIN 1451 계열 가변 서체) → "DIN Alternate"(macOS 기본) → Pretendard. 항상 `font-variant-numeric: tabular-nums` — 숫자가 바뀌어도 폭이 흔들리지 않는다. 한글 단위(원, kWh 앞뒤 글자)는 글리프 대체로 Pretendard가 맡는다. 무게 400/600.
- 2개 서체(한글 산세리프 + 숫자용 DIN) = 역할이 겹치지 않는 대비 짝. 세 번째 서체 금지, 모노스페이스를 "기술 느낌"으로 쓰지 않는다.
- **Scale:** 1.25(major third) 근방, 390→1440에서 유동(`clamp`), 1440 이상 고정.

| 토큰 | 390 | 1440 | 쓰임 |
|---|---|---|---|
| `--text-xs` | 12 | 13 | 눈금 숫자, 출처, 배지 |
| `--text-sm` | 14 | 15 | 보조 문장, 영수증 행 |
| `--text-base` | 16 | 17 | 본문 (발표 화면 거리 기준 1440에서 17) |
| `--text-lg` | 18 | 20 | 리드 문장, 버튼 |
| `--text-xl` | 21 | 24 | 소제목(h3) |
| `--text-2xl` | 25 | 30 | 계기 보조 값 |
| `--text-3xl` | 30 | 40 | 섹션 헤드라인(h2), 계기 주 값 |
| `--text-4xl` | 38 | 72 | **입구 헤드라인(h1)**, 랜딩 히어로 |

- 헤드라인 줄바꿈 검산: "켜는 순간, / 요금이 계산됩니다" — 390 폭(본문 폭 358px)에서 38px × 약 8.3em = 315px로 둘째 줄이 들어간다(견본 렌더 확인: 2줄, 높이 85px). 1440에서는 72px × 8.3em ≈ 600px라 30~38% 패널(430~460px)에 들어가지 않아 **3줄**("켜는 순간, / 요금이 / 계산됩니다", 높이 약 242px — 견본 렌더 확인). 3줄을 의도된 형태로 쓰고, 줄을 `<br>`로 고정하지 않으며 글자 크기를 줄여 2줄로 맞추지 않는다.
- **Leading:** 본문 1.65 / 제목 1.2 / 4xl 1.12 / 계기 숫자 1.0. **Tracking:** 3xl 이상 −0.03em, 본문 0.
- 한국어 규칙: `word-break: keep-all`, 긴 영문·URL만 `overflow-wrap: anywhere`. 본문 정렬 왼쪽(양쪽 정렬 금지). 줄 길이 `--measure` 36em.

## Color tokens
palette.mjs 실행 4회(모두 exit 0)의 출력 hex만 쓴다. 각 원시 토큰 옆 주석이 출처 실행·단계다. 실행 파일: `.design-foundations/build/phase-2-evidence/`.
- A: `--seed 65.83 --chroma balanced --harmony complementary` (종이 중립·기능색 light, 앰버 dark)
- B: `--seed 250 --chroma balanced --harmony complementary` (계기 남색·기능색 dark, 파랑)
- C: `--seed 35 --chroma balanced --harmony mono` (3구간 주홍)
- D: `--seed 65.83 --chroma vivid --harmony complementary` (종이 위 전기 글자 = 기존 `--elec #8a5300` 연속)

```css
/* ===== WattNow DESIGN.md token block — 이 블록을 그대로 복사해 쓴다 ===== */
:root {
  /* --- 원시 램프 (직접 참조 금지, 별칭으로만) --- */
  --slate-bg: #151a1f;      /* B dark accent-2 */
  --slate-surface: #172330; /* B dark accent-3 */
  --slate-raise: #192c3e;   /* B dark accent-4 */
  --slate-line-1: #383c41;  /* B dark neutral-6 */
  --slate-line-2: #444a50;  /* B dark neutral-7 */
  --slate-line-3: #5a6169;  /* B dark neutral-8 */
  --slate-tick: #8a939d;    /* B dark neutral-9 */
  --slate-text-2: #b2b8be;  /* B dark neutral-11 */
  --slate-text: #e5e8ec;    /* B dark neutral-12 */
  --slate-blue-9: #4d97df;  /* B dark accent-9 */
  --slate-blue-11: #91bce8; /* B dark accent-11 */
  --amber-fill: #e8a95c;    /* B dark amber-9 */
  --amber-text-d: #d6b085;  /* B dark amber-11 */
  --amber-paper-12: #fce3cb;/* A dark accent-12 */
  --verm-9: #e36749;        /* C dark accent-9 */
  --paper-1: #fdfdfc;       /* A light neutral-1 */
  --paper-2: #faf8f7;       /* A light neutral-2 */
  --paper-3: #f2f0ee;       /* A light neutral-3 */
  --paper-line-1: #d7d1cb;  /* A light neutral-6 */
  --paper-line-2: #c9c2bb;  /* A light neutral-7 */
  --paper-line-3: #b2a9a1;  /* A light neutral-8 */
  --paper-text-2: #68625d;  /* A light neutral-11 */
  --paper-text: #302d2b;    /* A light neutral-12 */
  --paper-blue-3: #e5f2ff;  /* A light blue-3 */
  --paper-blue-11: #3e678b; /* A light blue-11 */
  --amber-ink: #8a5514;     /* D light accent-11 */
  --amber-tint: #ffeddc;    /* D light accent-3 */
  --verm-11: #924d3c;       /* C light accent-11 */
  --verm-3: #ffece7;        /* C light accent-3 */

  /* --- 서체 --- */
  --font-sans: "Pretendard", "Pretendard Variable", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
  --font-num: "Bahnschrift", "DIN Alternate", "Pretendard", "Malgun Gothic", sans-serif;

  /* --- 타입 스케일 (390px → 1440px 유동, 이후 고정) --- */
  --text-xs: clamp(0.75rem, 0.7268rem + 0.095vw, 0.8125rem);
  --text-sm: clamp(0.875rem, 0.8518rem + 0.095vw, 0.9375rem);
  --text-base: clamp(1rem, 0.9768rem + 0.095vw, 1.0625rem);
  --text-lg: clamp(1.125rem, 1.0786rem + 0.19vw, 1.25rem);
  --text-xl: clamp(1.3125rem, 1.2429rem + 0.286vw, 1.5rem);
  --text-2xl: clamp(1.5625rem, 1.4464rem + 0.476vw, 1.875rem);
  --text-3xl: clamp(1.875rem, 1.6429rem + 0.952vw, 2.5rem);
  --text-4xl: clamp(2.375rem, 1.5857rem + 3.238vw, 4.5rem);
  --leading-body: 1.65; --leading-head: 1.2; --leading-display: 1.12; --leading-num: 1;
  --tracking-display: -0.03em;
  --measure: 36em;

  /* --- 공간·모양 --- */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px;
  --space-6: 32px; --space-7: 48px; --space-8: 64px; --space-9: 96px;
  --gutter: clamp(16px, 0.4286rem + 2.286vw, 40px);  /* 390: 16px → 1440: 40px */
  --section-pad: clamp(56px, 2.5rem + 3.81vw, 96px);
  --wrap: 1200px;
  --radius-sm: 2px;  /* 막대·칩·눈금 캡 */
  --radius-md: 6px;  /* 버튼·입력·스크림·영수증 윗모서리 */
  --hairline: 1px;
  --target-min: 44px;

  /* --- 모션 예산 --- */
  --dur-micro: 120ms;   /* 누름, 켬/끔 토글 */
  --dur-state: 220ms;   /* 구간 색 전환, 상태 변화, 펼침 */
  --dur-count: 480ms;   /* 숫자 롤링(값 트윈) — 표현 순간 전용 */
  --dur-scene-turn: 90s;/* 3D 대기 회전 1바퀴 (선택, Phase 5) */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);   /* 들어옴·숫자 정착 (landing.html 연속) */
  --ease-in: cubic-bezier(0.7, 0, 0.84, 0);     /* 나감 */
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);/* 토글·위치 교환 */

  /* --- 스크림 (3D 위 텍스트 판) --- */
  --scrim: rgba(21, 26, 31, 0.84); /* = --slate-bg @84%, 최소 0.80 */
}

/* ===== 종이 표면 (기본) + 영수증 ===== */
:root, [data-surface="paper"], .receipt {
  --background: var(--paper-3);
  --surface: var(--paper-2);
  --surface-raised: var(--paper-1);
  --surface-hover: var(--paper-1);
  --border-subtle: var(--paper-line-1);
  --border: var(--paper-line-2);
  --border-strong: var(--paper-line-3);  /* 장식 구분선 전용 — 조작 요소 테두리 금지 */
  --border-field: var(--paper-text-2);   /* 조작 요소 테두리(입력·2차 버튼·토글) ≥3:1 */
  --text: var(--paper-text);
  --text-secondary: var(--paper-text-2);
  --accent-solid: var(--paper-text);      /* 1차 버튼 = 잉크 키 */
  --accent-solid-hover: var(--paper-text-2);
  --accent-on-solid: var(--paper-1);
  --accent-text: var(--paper-blue-11);    /* 링크 */
  --focus: var(--paper-blue-11);
  --ruler: var(--paper-text-2);
  --elec: var(--amber-ink);               /* 전기 값 글자 */
  --elec-fill: var(--amber-ink);          /* 전기 바늘·막대 */
  --elec-bg: var(--amber-tint);
  --tier-1: var(--paper-blue-11);  --tier-1-bg: var(--paper-blue-3);
  --tier-2: var(--amber-ink);      --tier-2-bg: var(--amber-tint);
  --tier-3: var(--verm-11);        --tier-3-bg: var(--verm-3);
  --error-bg: #ffebe9;   --error-solid: #974843;   --error-text: #974843;   /* A light error-3/-11 */
  --success-bg: #e0f8e0; --success-solid: #337437; --success-text: #337437; /* A light success-3/-11 */
  --warning-bg: #f9f0dd; --warning-solid: #76602f; --warning-text: #76602f; /* A light warning-3/-11 */
  --info-bg: #e3f3ff;    --info-solid: #3d6886;    --info-text: #3d6886;    /* A light info-3/-11 */
  --shadow-receipt: drop-shadow(0 1px 1px rgba(48, 45, 43, 0.08)) drop-shadow(0 10px 22px rgba(48, 45, 43, 0.10));
  color-scheme: light;
}
.receipt { background: var(--surface-raised); color: var(--text); }

/* ===== 계기 표면 (어두움) ===== */
[data-surface="gauge"] {
  --background: var(--slate-bg);
  --surface: var(--slate-surface);
  --surface-raised: var(--slate-raise);
  --surface-hover: var(--slate-raise);
  --border-subtle: var(--slate-line-1);
  --border: var(--slate-line-2);
  --border-strong: var(--slate-line-3);  /* 장식 구분선 전용 — 조작 요소 테두리 금지 */
  --border-field: var(--slate-tick);      /* 조작 요소 테두리(입력·2차 버튼·토글) ≥3:1 */
  --text: var(--slate-text);
  --text-secondary: var(--slate-text-2);
  --accent-solid: var(--slate-text);      /* 1차 버튼 = 종이색 키 */
  --accent-solid-hover: var(--amber-paper-12);
  --accent-on-solid: var(--slate-bg);
  --accent-text: var(--slate-blue-11);    /* 링크 */
  --focus: var(--slate-blue-11);
  --ruler: var(--slate-tick);
  --elec: var(--amber-text-d);
  --elec-fill: var(--amber-fill);         /* 계기 주 값·바늘 */
  --elec-bg: #2a2014;                     /* B dark amber-3 */
  --tier-1: var(--slate-blue-9);   --tier-1-bg: #172330;
  --tier-2: var(--amber-fill);     --tier-2-bg: #2a2014;
  --tier-3: var(--verm-9);         --tier-3-bg: #311c16; /* C dark accent-3 */
  --error-bg: #331a18;   --error-solid: #e1524f;   --error-text: #f49c95;   /* B dark error-3/-9/-11 */
  --success-bg: #152715; --success-solid: #5ad664; --success-text: #88cb8a; /* B dark success */
  --warning-bg: #282113; --warning-solid: #dbb155; --warning-text: #cdb482; /* B dark warning */
  --info-bg: #17242d;    --info-solid: #5baee5;    --info-text: #90bedf;    /* B dark info */
  --shadow-receipt: none; /* 잉크 위 종이는 이미 최대 대비 — 그림자 불필요 */
  color-scheme: dark;
  background: var(--background);
  color: var(--text);
}

/* ===== 모션 축소 ===== */
@media (prefers-reduced-motion: reduce) {
  :root { --dur-micro: 0.01ms; --dur-state: 0.01ms; --dur-count: 0.01ms; }
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
```

Contrast (WCAG 2.x) — 근거 파일 `phase-2-evidence/`:
- palette.mjs 4회: A·B·C·D 모두 exit 0, 보고서 [light]·[dark] 각 7쌍 전부 PASS (예: B [dark] neutral-11 on neutral-2 8.76:1, A [light] neutral-11 on neutral-2 5.69:1, A [light] accent-11 on neutral-2 5.78:1).
- 교차 조합 `contrast.mjs`: **101/101 PASS**, exit 0 — 두 표면의 text/text-secondary/링크/전기 글자 × 3개 배경, 구간 색(비텍스트 ≥3:1) × 3개 배경, 1차 버튼 글자, 기능색 글자 × 자기 배경·표면 배경, 기능색 아이콘(≥3:1), 눈금, 포커스 링, 조작 요소 테두리(`--border-field`, 두 표면 × 3개 배경), 종이 구간 칩, 스크림 4개 장면 배경(흰색·낮 하늘·전등 빛·밤 하늘).
- 대표값: 계기 `--text` on `--background` 14.24:1 · `--text-secondary` 8.75:1 · `--elec-fill` 값 8.55:1 · 종이 `--text` 12.03:1 · `--text-secondary` 5.29:1 · `--accent-text` 5.25:1 · `--elec` 5.45:1 · 스크림 위 헤드라인(흰 장면) 8.66:1.
- 구간 색: 계기 1구간 5.68 / 2구간 8.55 / 3구간 5.25 (배경 대비). 색각 이상 대비: 1구간(파랑)↔2·3구간은 청-황 축으로, 2구간(밝은 앰버 L≈0.78)↔3구간(주홍 L≈0.65)은 명도로 구분 + 텍스트 라벨 필수.

## Space, shape, depth
- 간격: 4·8·12·16·24·32·48·64·96px (`--space-1`~`--space-9`). 묶음 안은 촘촘(8~12), 묶음 사이는 넉넉(48~96). 섹션 패딩 `--section-pad` 56→96px.
- 모서리: 2px(막대·칩·눈금 캡) / 6px(버튼·입력·스크림·영수증 윗모서리). 둥근 알약·16px 이상 큰 반경 금지.
- 경계: 카드 대신 1px `--border-subtle` 선, 표·영수증 행은 1px 점선 `--border`. 카드 안 카드 금지.
- **조작 요소 테두리 규칙:** 입력·2차(선) 버튼·기기 토글 등 조작 요소의 테두리는 항상 `--border-field`(≥3:1 비텍스트 대비 — 계기 #8a939d, 종이 #68625d)를 쓴다. `--border-subtle`·`--border`·`--border-strong`은 장식 구분선 전용이며 3:1 미만(`--border-strong` 계기 2.79:1, 종이 2.03:1)이라 조작 요소 경계로 쓰지 않는다.
- 깊이: 계기 표면은 그림자 없음 — 한 단계 밝은 남색(`--surface`→`--surface-raised`)으로만 위계. 종이 표면은 영수증만 `--shadow-receipt`(잉크 색조, 순검정 금지).

## Width rules — 390 ↔ 1440
- 모바일 우선(min-width 쿼리만). 콘텐츠 기준 분기점 2개: **44em(704px)** — 문단 옆 영수증이 나란히 들어갈 폭, **60em(960px)** — Split Stage가 성립하는 폭(왼쪽 패널에 4xl 헤드라인 3줄 + 대상 선택, 장면 창 ≥48%).
- 390(기준): 단일 열, 좌우 여백 `--gutter` 16px, 가로 스크롤 0. 입구는 헤드라인 → 장면 띠(첫 화면 높이 ≥40%, `svh` 기준) → 계기 → 대상 선택 2버튼이 스크롤 없이(JOURNEY P1 규칙 3). 장면 위에 텍스트 패널을 얹지 않는다.
- ≥60em 입구(2026-11-26 사용자 요청으로 개정, 참고: 3D 배경 위 히어로): **전체 배경 3D** — 장면이 화면 전체를 채우고 세대는 오른쪽으로 밀어(뷰 오프셋 20%) 그늘 밖에 둔다. 왼쪽 글 열(≈40vw, 최대 600px)에 헤드라인·설명·대상 선택, 왼쪽 아래 계기 카드(최대 520px, `--scrim` + 왼쪽 3px `--elec-fill` 띠, 근거 표기 포함). 기기 조작은 3D 안에서 직접(꺼진 기기 = 누를 수 있는 점, 켠 기기 = 이름표), 버튼 목록은 키보드·3D 미지원 때만 보인다(2026-11-27 개정). 그늘은 왼쪽 44%까지 ≥0.84, 62%에서 0. 아래 Split Stage 문장은 랜딩 본문에만 유효.
- ≥60em(랜딩): Split Stage — 조밀한 패널(잉크 남색 불투명 또는 `--scrim`)과 넓은 장면이 긴장. 1440 입구: 왼쪽 패널(헤드라인 3줄·대상 선택) ≈ 30%, 오른쪽 계기 패널 ≈ 22%, 가운데 장면 창 ≥48% 비워 둠(핫스팟은 이 창 안에만, 좌표는 Phase 5). 랜딩 본문: 38/62 비대칭(설명 38, 영수증·계기 62), 좌우 교대 금지(지그재그 카드 tell 회피).
- 1440 이상: 타입·여백 고정, 콘텐츠 폭 `--wrap` 1200px 가운데.
- 터치: 모든 조작 요소 최소 44×44px(`--target-min`), `(pointer: coarse)`에서 48px. 호버 전용 정보 금지(`(hover: hover)`에서만 호버 효과).
- 발표 화면 거리: 1440에서 본문 17px, 계기 주 값은 `--text-3xl` 이상, 눈금 숫자 13px 미만 금지.
- 내용을 `display:none`으로 지우지 않는다 — 접기·순서 바꾸기로 적응.

## Motion
- **예산:** 마이크로 `--dur-micro` 120ms · 상태 `--dur-state` 220ms · 숫자 롤링 `--dur-count` 480ms(표현 순간 전용) · 3D 대기 회전 `--dur-scene-turn` 90s/바퀴(선택). 이징: 들어옴 `--ease-out`, 나감 `--ease-in`, 토글 `--ease-in-out`. 오버슈트(bounce·elastic) 금지.
- **움직여도 되는 것:** 숫자 값(롤링, `tabular-nums`라 폭 고정), 계기 바늘 위치(`transform: translateX/Y`), 구간 막대 색, 켬/끔 버튼 상태, 영수증이 펼쳐질 때 1회(`opacity`+`transform`, 220ms).
- **움직이지 않는 것:** 스크롤 등장 애니메이션(섹션이 아래에서 페이드 인) 금지, 배경 장식 모션·발광 펄스 금지, 호버는 조작 요소에만. `width/height/top/left/margin` 애니메이션 금지 — `transform`·`opacity`·색만.
- **prefers-reduced-motion:** 모든 duration 0.01ms(토큰 블록), 숫자는 트윈 없이 즉시 최종값, 3D 자동 회전 정지(장면은 보이되 정지), smooth scroll 끔. 정보 손실 없음 — 상태 변화는 텍스트·색으로 그대로 전달.

## Never (이 DNA에서 위험한 tell)
- 보라·남보라 그라데이션, 시안/청록-온-다크, 네온 발광, `box-shadow` glow, 장식 블롭, 그라데이션 텍스트 — 전부 금지.
- 다크+단일 형광 액센트로 보이는 것 금지: 앰버는 데이터에만, 채도 balanced(형광 `#fc9a00` 계열 vivid fill 사용 금지).
- 앰버를 버튼·배지·장식에 쓰는 것 금지(색은 데이터에만이 이 DNA의 지배 축).
- 카드 안 카드, 아이콘+제목+두 줄 카드 3~6개 반복 그리드, 01/02/03 장식 번호.
- glassmorphism(블러 유리 패널) — 스크림은 단색 판.
- 순검정 `#000`·순백 `#fff` 표면/글자 — 모든 중립색은 남색 또는 종이 색조.
- 모노스페이스를 "기술 느낌"으로 쓰기, 세 번째 서체.
- 숫자 과장: 눈금은 실제 축척만(전등 0.1 kW : 에어컨 3.5 kW 비율 그대로).
- 순수 "dark mode by default": 어두운 표면은 계기·입구에만, 검증·FAQ는 종이.

## Open questions
- lock 시 사용자 확인: 손패 #3(65.83°·계량 눈금자) 유지 또는 #1/#2 교체, "버튼은 무채색(색은 데이터에만)" 원칙 수용 여부.
- 입구 3D 장면 시간대 밤 고정(권장) — Phase 5 결정.
- Bahnschrift가 없는 심사 장비(macOS)에서는 DIN Alternate로 대체 — 발표는 이 Windows 노트북 기준.
- 가스·수도 계량 색은 이번 랜딩 범위 밖(전기만). 필요 시 이 문서에 추가 후 사용.
