# Design Review: Phase 4 - 계기판 (B2C·B2B)

## Rendered Evidence (Step 0)
- Screenshots: phase-4-1440-aug-b2c.png, phase-4-1440-jan-b2b.png, phase-4-390-aug-b2c.png, phase-4-390-jan-b2b.png (read directly)
- Live render via chrome-devtools (http://127.0.0.1:5180/.design-foundations/build/phase-4-dashboard.html): `?s=max&v=b2c` and `?s=zero&v=b2c` inspected via `window.__last` and DOM. No pixels taken for these two states; the values come from the DOM.
- Surface: the B2C and B2B 계기판 section (1440 and 390), 8 states, DOM-level aria checks for the five sliders.

## Assessment B — Deterministic Detector
- Command: `node scripts/detect.mjs "<phase-4-dashboard.html>" > build/detect.json`
- Exit: 0 (ran)
- Findings: 0 (rules: 16, byRule: {})
- Opened only after Assessment A findings were frozen: YES

## Triage
- Baseline (always-on): visual + usability
- Dispatched: visual baseline (dark gauge surface, Korean sans/numerals, tier color system); usability (sliders, radio month grid, live status); data-viz (the tier bar and per-device bar chart encode kWh); content-design (state copy, 1월 notice, zero-state copy).
- Not applicable: journey (single-state panel, no route); behavioral/deceptive-patterns (no conversion mechanic; the spec forbids urgency copy and the surface contains none).
- Deferred: interaction, deceptive-patterns, and the doctrine files themselves. I resolved the names through `docs/pillar-taxonomy.md §5` but did not `Read()` each doctrine file in full. Findings below rely on the spec and the principles cited, not on the doctrine checklists. This is a coverage gap, not a clean pass on those pillars.

## Cross-Pillar Findings (ONE ranked report)
| Severity | Pillar | Problem | Principle | Fix |
|----------|--------|---------|-----------|-----|
| Minor | data-viz | The January AC result is 128.5 kWh at 18℃ (B2B, 1440 jan). Cooling energy in January is modeled, not zeroed. The guidance line explains it, and the spec requires that behavior, but the number invites doubt. | Honest-number labeling; spec §6 "입력을 막거나 값을 바꾸지 않는다" | Keep per spec. Consider a Note in the basis table that January cooling is modeled from the thermal engine. |
| Minor | usability | `figure role="img"` wraps the tier bar. Its text labels (1구간 0–300 …) are hidden from AT, but the aria-label carries the same information. | WCAG 1.1.1 text alternative; role=img flattens children | Acceptable as built. Optionally move the tier names into an sr-only list. |
| Minor | content-design | The 1440 jan-b2b and 390 jan-b2b screenshots show different states (18℃ vs 26℃). The pair is not a like-for-like comparison. | Evidence hygiene | Name the states in file names. |
| Note | visual | Surface is nameable (dark analog meter panel, amber needle, tier colors, paper-vs-gauge split). The distinctiveness criterion is met. | ai-tells.md CHECKER | None. |

No Critical findings.

## Requirement Fulfillment

### DW-4.1
PREMISE:  "누진 구간 바가 kWh 선형 축으로 표현되고 계절에 따라 경계가 바뀜이 명세됨"
EVIDENCE: Spec JOURNEY.md §4: "가로 선형 kWh 축 0~600 고정 ... 7·8월 300/450, 그 외 200/400". Code: `AXIS = 600`, segment `left`/`width` = kWh/600 (linear). Pixels: 1440 aug shows ticks 300 and 450 with labels; 1440 jan-b2b shows ticks 200 and 400. The axis labels stay 0–600 in both. Spec §4 says the boundary moves instantly, with no animation, and the code does this (`elecTiers` drives the boundaries).
VERDICT:  PASS

### DW-4.2
PREMISE:  "기기별 기여 막대 길이가 kWh에 비례하고, 기준선 0, 모든 기기에 같은 축척을 씀"
EVIDENCE: Spec §5: 0–600 shared axis, a 0 baseline ruler, and `scaleX(kWh/600)` on every row. Code: `.btrack i` `--f = min(1, kWh/AXIS)`, and the header `bhead` ruler labels 0–600. Pixels: 1440 aug shows 에어컨 161.5 kWh as a bar about 1/4 of the way across the 0–600 ruler, and 식기세척기 12.0 kWh as a short bar. Both start at the 0 line. Zero-value rows (전기히터 0.0 kWh) show no bar.
VERDICT:  PASS

### DW-4.3
PREMISE:  "interactive elements pass AA non-text (≥3:1), 슬라이더 키보드 조작·값 읽기 명세"
EVIDENCE: Contrast (computed from the DESIGN.md tokens, WCAG 2.x formula):
- gauge `--border-field` #8a939d on `--background` #151a1f: 5.62:1
- gauge `--border-field` on `--surface` #172330: 5.11:1
- gauge `--focus` #91bce8 on background: 8.81:1
- gauge slider unfilled track #8a939d: 5.62:1; thumb #e5e8ec: 14.24:1
- paper `--border-field` #68625d on #f2f0ee: 5.29:1; paper focus #3e678b: 5.25:1
- Tier fills on background: tier-1 5.68:1, tier-2 8.55:1, tier-3 5.25:1
- Decorative `--slate-line-1` #383c41 is 1.58:1, but it is decorative and not an interactive border (per DESIGN.md comment).
Keyboard and value-reading, DOM check on 5 sliders: `input type=range` (native arrow/Home/End keys), `aria-valuetext` set ("하루 0시간", "26℃", "주 0회", …), `<label for>` set, `aria-describedby` to the hint. The keyboard path itself was NOT executed in a browser; the verdict rests on the native control and the DOM attributes.
VERDICT:  PASS

### DW-4.4
PREMISE:  "heuristic pass — no Critical findings"
EVIDENCE: Usability and visual review above: 0 Critical, 3 Minor, 1 Note. Detector: 0 findings. Usability baseline checks: 44px target minimum on slider and radio (`--target-min`), visible focus ring (`:focus-visible`), reduced-motion media query, live region for tier change, and error-free state for all-zero input.
VERDICT:  PASS

## Edge cases
- **계절에 맞지 않는 입력 (1월 에어컨) 안내 — PASS.** Pixels: 1440 jan-b2b (18℃) shows the ⓘ notice "1월은 평균 기온이 -2.4℃라서 난방하는 달입니다 … 에어컨이 128.5 kWh로 계산되었습니다." 390 jan-b2b (26℃) shows the zero-cooling variant "… 에어컨은 0 kWh로 계산됩니다." Both are in the DOM.
- **7·8월 ↔ 다른 달 경계 이동 시 바 눈금 변화 — PASS.** Pixels: aug shows ticks at 300/450, jan-b2b shows ticks at 200/400. Season note "7·8월은 구간 경계가 300·450 kWh예요" appears only in summer months.
- **모든 값 0 — PASS.** DOM (state zero): 131.0 kWh, 16,630원, tier 1. Zero-state copy "더한 기기가 없어요 …" shown. Bars show 0.0 for the three added devices, and the bar for 기본 생활 is 78.9 kWh.
- **최대값에서 3구간 — PASS.** DOM (state max): kWh 1187.7, tier 3, bar clamped at 600 with the "막대는 600 kWh에서 멈췄어요" line and "▸" marker, status "지금 3구간이에요" with "가장 높은 구간이에요." Numbers stay real.
- **키보드·스크린리더로 슬라이더 값 읽기 — PASS (partially verified).** Five sliders carry `aria-valuetext` matching the visible output, `<label for>`, and `aria-describedby`. Screen-reader speech was NOT run.

## Notes (non-blocking)
- Not run: keyboard traversal in a browser, and any screen-reader pass. Both are noted above.
- Not reviewed: the regression tests named in spec §1 ("build 테스트"). They are outside the rendered surface.
- Doctrine files for interaction, deceptive-patterns, data-viz, usability, and content-design were resolved but not read in full (see Triage).
- Max state and zero state were checked via DOM values, not pixels.
- The January-cooling kWh (128.5 kWh at 18℃) follows the spec's modeled behavior. Whether modeled winter cooling is physically plausible is a modeling question outside this review.

## Issues (if FAIL)
None.

**Verdict: PASS** (0 blockers; 3 Minor, 1 Note; detector 0 findings; all listed edge cases handled)
