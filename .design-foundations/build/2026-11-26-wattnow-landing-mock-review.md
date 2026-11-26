# Design Review: Mock - WattNow landing (entry + B2C), wireframe fidelity

## Rendered Evidence (Step 0)
- Screenshots: mock-entry-1440.png, mock-entry-390.png, mock-b2c-1440.png, mock-b2c-390.png (all in `.design-foundations/build/`). Pixel critique done on these images.
- Surface: `mock-entry.html` (3D-scene entry page with overlay hook, meter, device toggles and an audience choice) and `mock-b2c.html` (resident landing page: hero, live calculator dashboard, 2 proof sections, CTA). Fidelity: greyscale **wireframe**. The source says no DESIGN.md or JOURNEY.md exists, so the DW-MOCK.2 wireframe branch applies.

## Assessment B: Deterministic Detector
- Command: `node scripts/detect.mjs mock-entry.html mock-b2c.html > .design-foundations/build/detect.json` (run from the design-for-ai 4.2.0 plugin root)
- Exit: 0 (ran, 16 rules)
- Findings: 2. Both are `em-dash-overuse`: entry "10 em-dashes in body copy" and b2c "12 em-dashes in body copy"
- Opened only after Assessment A findings were frozen: YES

## Triage
- Baseline (always on): visual + usability
- Dispatched:
  - data-viz: B2C has a tier bar for the progressive-rate brackets and per-device kWh contribution bars. Entry has a numeric meter.
  - content-design: real headlines and choice-card microcopy are present.
  - behavioral + deceptive-patterns check: the pages persuade toward the demo, and B2C has an "unverified" disclosure box.
- Not applicable: journey. The flow is a single entry → B2C link, and no JOURNEY.md exists.
- Deferred: none.
- Distinctiveness (ai-tells CHECKER): I applied it at the **structural** level only. This mock is a greyscale wireframe by declared fidelity, so judging aesthetic direction would add a requirement DW-MOCK.2 does not list. The structure has a nameable direction: "live 3D apartment + bill speedometer" on entry, and "calculator-as-proof" on B2C. The structure is not generic. The aesthetic check is deferred to the styled pass.

## Cross-Pillar Findings (ONE ranked report)
| Severity | Pillar | Problem (in the rendered pixels) | Principle | Fix |
|----------|--------|----------------------------------|-----------|-----|
| Major | visual / usability | **Entry 390:** the overlay panels (hook, meter, devices, choice cards) cover the 3D scene completely. The page concept is a clickable 3D apartment, but on phone it is visible only as ghost artifacts. Hotspots are cut by panel edges (the "에어컨" circle is clipped at the meter panel top; "전자레" and "전기히" straddle the panel borders). The scene label shows through the 0.88 scrim behind the device buttons ("me3d.js … 시 정지"), which adds noise behind the primary controls. | Figure–ground / visual hierarchy (Gestalt); Nielsen #8 aesthetic & minimalist design (noise behind controls) | On phone, give the scene its own visible band (e.g. a 40–50vh scene strip under the hook, with panels stacked after it), or drop the scene and use the stated static-image fallback. Raise the scrim to opaque behind the controls. |
| Major | visual / usability | **Entry 1440:** the headline's device (에어컨 hotspot at 62%/22%) sits under the meter panel, so the object the hook names ("에어컨 한 번 켜면") is hidden in the scene. The 의류건조기 hotspot is not visible either. The scene label is cut off by the device panel ("기기 클릭 가…"). | Nielsen #6 recognition over recall; figure–ground | Lay out hotspots inside the uncovered scene region (bottom-left/center), or reserve a clear scene window between the left and right panel columns. |
| Minor | detector + content | Detector: `em-dash-overuse` "10 em-dashes in body copy" (entry), "12 em-dashes in body copy" (b2c). Most are inside `[bracket]` wireframe annotations that will not ship, which justifies them by register. Two are in real copy: the choice cards "입주민이라면 — …" and "건설사·관리 주체라면 — …". | ai-tells.md em-dash-overuse; content-design: punctuation as a voice tell | Leave the annotations as they are. In the shipped choice-card copy, replace the em-dash with a line break or a comma/colon. |
| Minor | content / usability | **Entry 1440:** the subcopy says "아래 기기를 켜 보세요" (turn on the devices below), but on desktop the device panel is to the right, mid-page, not below. On desktop the primary first action sits away from the hook. | Nielsen #2 match between system and real world; proximity (Gestalt) | Put the device panel directly under the hook at ≥1024px, or make the copy position-neutral. |
| Minor | content / data | **Entry meter:** one "하루 N시간" select applies the same hours to every device that is on. Lights and a hair dryer at 4h/day are modeled the same as an air conditioner, so the "+124,549원" figure is inflated. | Data integrity / honest framing (deceptive-patterns: misleading magnitude) | Use per-device default hours (hair dryer ~0.2h, AC user-set), or scope the select to the most recently toggled device. |
| Minor | visual (token) | **B2C:** the range sliders render in the browser-default blue accent. They are the only non-greyscale pixels and break the wireframe token set. | Token adherence / Nielsen #4 consistency | Set `accent-color: var(--accent-solid)` on `.ctl input`. |
| Minor | data-viz | **B2C tier bar:** the adjacent segment fills #ebebeb / #bdbdbd / #9e9e9e have about 1.4:1 contrast between neighbours, so you can find the bracket boundaries only through the ticks. | WCAG 1.4.11 non-text contrast (3:1); Cleveland & McGill: position over shade | In the styled pass, add 2px boundary rules at 300/450 (or 200/400), or increase the step between the fills. |
| Minor | visual | **B2C 390:** the secondary hero link wraps and leaves "↓" alone on its own line. | Typographic widow (line-breaking craft, ch. typography) | Use `white-space:nowrap` on the link, or put the link on its own line under the button. |
| Minor | content | **B2C:** the "데모 체험" button carries a "데모" tag, which repeats the word already in the label. The same button appears twice (hero and CTA). The repeat is fine; the tag is redundant. | Nielsen #8 minimalist design; data-ink ratio (Tufte) applied to labels | Drop the tag, or change it to a meaningful badge such as "가상 세대". |
| Minor | usability | **Entry:** the device-toggle button border #9e9e9e on #fff is about 2.7:1. The unpressed buttons rely on that border and their text, and the text label identifies them, so this is not blocking. | WCAG 1.4.11 non-text contrast | Use `--text` (#212121) or #757575 or darker for the control borders in the styled pass. |

Positive observations (no action):
- The B2C contribution bars use a shared scale and a zero baseline, and they include the fixed loads.
- The "이론 계산값" labels and the "아직 확인하지 못한 것" box are honest disclosure. No deceptive pattern was found.
- Pressed and unpressed toggles differ by fill and by `aria-pressed`.
- Every tap target is at least 44px.

## Requirement Fulfillment
### DW-MOCK.1
PREMISE:  the mock renders a viewable surface for the named page(s).
EVIDENCE: Both pages render at 1440 and 390 with no broken layout or horizontal overflow visible. The entry page shows its live meter state ("한 달 +124,549원", 3.60kW, two devices pressed). The B2C page shows the computed dashboard (419 kWh, 63,197원, marker at 2구간, six device bars).
VERDICT:  PASS

### DW-MOCK.2
PREMISE:  text/interactive contrast and applied tokens hold on the rendered pixels (styled), or wireframe structure is sound (wireframe).
EVIDENCE: This is a wireframe, so the wireframe branch applies. Measured contrast with the greyscale tokens:
- text #212121 on #fff: 16.1:1
- secondary #616161 on #fff: 6.2:1
- secondary #616161 on #f5f5f5: 5.7:1
- secondary #616161 on the #e0e0e0 placeholder: about 4.7:1
- white on #424242 (buttons, flag, pressed toggles): about 10.4:1

All text passes AA. Structure:
- B2C has a sound order: hero → proof ① calculator → proof ② → proof ③ with an honest-limits box → CTA → footer. Its heading hierarchy (h1 → h2×4) and the stacking at 390 are correct.
- Entry has a sound DOM and reading order (hook → meter → controls → audience choice), and a keyboard-operable fallback for the 3D clicks.
- The scene/overlay relationship on entry is weak: the scene is fully covered at 390, and the key hotspot is hidden at 1440. Both are recorded as Major. The page's task (toggle devices → see the bill) can still be completed and is legible at both widths, so this does not make the structure unsound.

VERDICT:  PASS (with 2 Major layout findings to fix before build)

**All requirements met:** YES

## Notes (non-blocking)
- The scene hotspots are `aria-hidden`, decorative divs with no click handlers, so the mock does not show "3D device click". The button list carries that function. Acceptable for a wireframe; the build must wire the real hotspots.
- I did not check distinctiveness at the aesthetic level because of the wireframe fidelity. It must be checked on the styled mock.
- The DW-MOCK.2 PASS covers only the wireframe-branch criterion. I did not try a resize between 390 and 1024, so the 768–1023 range is unverified.

## Issues (if FAIL)
None blocking. Fix the two Major entry-page scene/overlay findings before build.

**Verdict: PASS**
