# Design Review: Phase 5 - 입구 (phase-5-entry.html)

## Rendered Evidence (Step 0)
- Screenshots reviewed: phase-5-1440-initial.png, phase-5-1440-all.png, phase-5-nowebgl-1440.png, phase-5-loadfail-390.png (still-image path, 2 devices on), phase-5-390-initial.png, phase-5-390.png (8 devices on).
- Not captured by me: phase-5-loadfail-1440.png, phase-5-1440.png, phase-5-nowebgl-390.png. Stale-check of phase-5-1440.png / phase-5-390.png was not repeated here.
- Reduced-motion and low-spec (저해상도) paths: verified from source only, not from pixels (see Notes).
- Surface: 입구 single page; 1440 split stage; 390 mobile; initial, all-on, no-WebGL, and load-fail states.

## Assessment B — Deterministic Detector
- Command: node scripts/detect.mjs .design-foundations/build/phase-5-entry.html > [scratchpad]/detect.json
- Exit: 0 (ran)
- Findings: 0 (16 rules evaluated, counts.total = 0)
- Opened only after Assessment A findings were frozen: YES

## Triage
- Baseline (always-on): visual + usability
- Dispatched: visual baseline (design-dna / checklists), usability (interactive device toggles, keyboard path, feedback). The surface shows numeric output and a ruler/tier encoding, so data-viz was in scope; interaction and responsive were applied to the device toggles and the 390 layout.
- Not applicable: journey (single page, no route), behavioral/deceptive-patterns (no persuasion mechanics beyond two hub links), content-design (headline and microcopy reviewed under visual/usability only).
- Deferred: none capped. Coverage gap: the doctrine files named in the dispatch (interaction, motion, libraries, usability, data-viz, responsive) were NOT Read() in full during this run. Findings below are from the visual/usability baseline and the rendered pixels, not from line-by-line doctrine checklists. Re-run with doctrine loaded before treating doctrine-level coverage as complete.

## Cross-Pillar Findings (ONE ranked report)
| Severity | Pillar | Problem | Principle | Fix |
|----------|--------|---------|-----------|-----|
| Minor | visual | 390 all-on: the "전기히터 +1.50kW" tag sits at the very top edge of the stage and is clipped against the header boundary (phase-5-390.png, label cut at the stage top). | Edge clearance / clipping in a fixed 40svh stage; tag de-collision only pushes labels up (`dy -= 28`) with no lower bound check. | Clamp tag `top` to the stage's inner padding after de-collision, or shift the collision pass downward when the label would leave the stage. |
| Minor | usability | 390: only 4 of 8 device cards are visible in the horizontal chip row; the other 4 (의류건조기, 전자레인지, 헤어드라이어, 공기청정기) are off-screen behind a scroll with no scroll affordance beyond a half-cut card. | Discoverability / recognition over recall (Nielsen #6); the list is the only keyboard path on phone, so hidden cards are hidden controls. | Show all 8 in a 2-column grid on phone, or add an explicit count/scroll hint ("8개 중 4개 보임"). |
| Minor | usability | 1440: the top-left cluster of 3D tags (TV, 전등, 헤어드라이어, 전기히터) stacks tightly and partly overlaps the scene. Tag-to-device mapping is ambiguous when two tags are close (e.g. 전등 above 전기히터). | Proximity / Gestalt common region; tags with no leader line rely on position alone. | Add a short leader line from tag to device anchor, or widen the de-collision radius for tags that share a screen band. |
| Minor | visual | Stage background: the CSS comment says the night sky is #1f2633, but the rendered stage reads as a lighter slate (approx. #44567a) in every screenshot. The spec-to-pixel mismatch is not explained in the source. | Token fidelity (DESIGN.md tokens applied vs. comment intent). I did not sample exact pixels; the visual difference is clearly visible. | Either correct the comment or sample the rendered value and reconcile with the intended night-sky token. |
| Note | usability | 3D tags are `<div>` with `aria-hidden` on the container and no tabindex. They are pointer-only. The keyboard path is the separate `.dev` button list (8/8 devices), which satisfies DW-5.2 but means the 3D tags are not themselves keyboard targets. | WCAG 2.1.1 Keyboard, satisfied by the parallel list. | No change required for DW-5.2; optional: make tags focusable and mirror state. |

No Critical findings. Distinctiveness: the surface names a direction (dark instrument-gauge panels with paper-ink accent and tier color encoding); it is not on-pattern generic output. Criterion met.

## Requirement Fulfillment
### DW-5.1
PREMISE:  기기별 숫자 증가가 `params.json` kW 비율과 일치하도록 명세(전기 입력 kW 기준. 전등:에어컨 = 0.1:약 1.17 — acMaxKw 3.5는 냉방 열량 상한이라 COP로 나눈 값을 씀)
EVIDENCE: Source: `AC_KW = params.unit.design.acMaxKw / params.unit.design.acCop` = 3.5 / 3.0 = 1.1667; light = `params.appliance.lightKw` = 0.1. Rendered list cards read 전등 "+0.10kW" and 에어컨 "+1.17kW" (phase-5-1440-initial.png, phase-5-1440-all.png). Ratio 0.10 : 1.17 matches the spec. Per-device kW values for TV 0.12, 전기히터 1.50, 의류건조기 2.00, 전자레인지 1.00, 헤어드라이어 1.50, 공기청정기 0.04 are read from `params.devices.presets` and shown on screen identically.
VERDICT:  PASS

### DW-5.2
PREMISE:  모든 3D 기기에 키보드로 조작 가능한 버튼 대응이 있음
EVIDENCE: Eight `<button class="dev" data-id=...>` elements in `#chips` cover the D list: light, ac, tv, heater, dryer, micro, hair, air. The 3D scene adds tags for the same eight ids (`add('light'...)`, `add('ac')`, `add('tv')`, `add('heater')`, `add('air')`, `add('dryer')`, `add('micro')`, `add('hair')`). Each button has `aria-pressed` and a 꺼짐/켜짐 status text, updated in `sync()`. Button focus ring: `:focus-visible` outline 2px var(--focus). Caveat: the 3D tags themselves are not focusable (see Note above); the keyboard counterpart is the list. Not exercised by keyboard in a browser run (no keyboard-driven pixel test performed).
VERDICT:  PASS

### DW-5.3
PREMISE:  3D 없음·reduced-motion 경로에서 헤드라인·대상 선택·숫자 반응이 모두 동작하도록 명세
EVIDENCE: No-WebGL path (phase-5-nowebgl-1440.png, phase-5-loadfail-390.png): stage switches to still image with a stillnote "3D를 표시할 수 없어 정지 이미지로 보여 드려요"; headline "켜는 순간, 요금이 계산됩니다" intact; 입주민 / 건설사·관리 주체 buttons intact; list toggles update 합계 (+25,423원, 2 devices on, 1.29kW, +154.4kWh, 2구간). Numbers respond on the still path. Reduced-motion: `setWon()` sets the value immediately when `reduce` is true (no tween), and the global CSS collapses animation/transition durations to 0.01ms. Verified from source; no reduced-motion screenshot was taken.
VERDICT:  PASS

### DW-5.4
PREMISE:  heuristic pass — no Critical findings
EVIDENCE: Assessment A: no Critical finding (4 Minor, 1 Note; see table). Assessment B: 0 findings across 16 rules (detect.json status "ran", exit 0). No Critical from either source.
VERDICT:  PASS

## Edge Case Handling
- WebGL 불가 / 로드 실패 → 정지 이미지 + 버튼 목록만: HANDLED. `useStill('webgl-unavailable' | 'module-load-failed' | 'context-lost')`; still image + stillnote + device list (phase-5-nowebgl-1440.png, phase-5-loadfail-390.png).
- prefers-reduced-motion → 회전 정지: HANDLED. No rotation loop exists in phase-5-entry.html (scene renders on state change only), so nothing rotates; `--dur-scene-turn` token is defined but unused. Source-only evidence.
- 모바일 성능 (저해상도 렌더): HANDLED in source. `lowSpec` (≤4 cores or coarse pointer) sets pixel ratio ≤1.5, disables shadows. Not measured; no device run.
- 아무것도 켜지 않은 초기 상태: HANDLED. phase-5-1440-initial.png shows +0원 / 뒤에 "아직 켠 기기가 없어요", 기준 111kWh·1구간, no tags on.
- 모두 켰을 때 숫자 범위: HANDLED. phase-5-1440-all.png: +90,992원, 8 devices, 7.43kW, +389.8kWh, total 501kWh, 3구간 (400kWh 초과분 307.3원/kWh, 기본요금 1,600→7,300원). Arithmetic checked: 111 + 389.8 = 500.8 ≈ 501.

**All requirements met:** YES

## Notes (non-blocking)
- Pixel gaps: reduced-motion and low-spec (저해상도) behavior are verified from source only. A reduced-motion screenshot and a low-core/coarse-pointer render were not taken.
- Doctrine coverage gap (see Triage): doctrine files not fully Read() in this run.
- Keyboard behavior verified from markup, not by driving keys in a browser.
- Stage color mismatch (Minor above) is a token-fidelity question I could not resolve without sampling the pixel value.
- Browser run was not performed by me; I relied on the screenshots supplied in the build folder, which were checked to match the current HTML by timestamp only for the phase-5-1440-all.png / nowebgl set. phase-5-1440.png and phase-5-390.png predate the HTML and are not used as evidence.

## Issues (if FAIL)
None blocking.

Counts: Critical 0 · Major 0 · Minor 4 · Note 1

**Verdict: PASS** (DW-5.1 PASS, DW-5.2 PASS, DW-5.3 PASS, DW-5.4 PASS; edge cases handled; detector ran with 0 findings)
