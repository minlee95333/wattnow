// Supplementary WCAG 2.x check for cross-ramp pairs composed in DESIGN.md
// (palette.mjs only reports pairs inside one run). Exit 2 if any pair misses target.
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, a, bg) => "#" + rgb(fg).map((c, i) => Math.round((c * a + rgb(bg)[i] * (1 - a)) * 255).toString(16).padStart(2, "0")).join("");

const G = { bg: "#151a1f", surface: "#172330", hover: "#192c3e", text: "#e5e8ec", text2: "#b2b8be", key: "#e5e8ec", keyHover: "#fce3cb", onKey: "#151a1f",
  link: "#91bce8", elec: "#d6b085", elecFill: "#e8a95c", ruler: "#8a939d", border: "#5a6169", t1: "#4d97df", t2: "#e8a95c", t3: "#e36749",
  err: "#f49c95", errBg: "#331a18", ok: "#88cb8a", okBg: "#152715", warn: "#cdb482", warnBg: "#282113", info: "#90bedf", infoBg: "#17242d" };
const P = { bg: "#f2f0ee", surface: "#faf8f7", receipt: "#fdfdfc", text: "#302d2b", text2: "#68625d", key: "#302d2b", keyHover: "#68625d", onKey: "#fdfdfc",
  link: "#3e678b", elec: "#8a5514", elecBg: "#ffeddc", field: "#68625d",
  err: "#974843", errBg: "#ffebe9", ok: "#337437", okBg: "#e0f8e0", warn: "#76602f", warnBg: "#f9f0dd", info: "#3d6886", infoBg: "#e3f3ff",
  t1: "#3e678b", t1Bg: "#e5f2ff", t2: "#8a5514", t2Bg: "#ffeddc", t3: "#924d3c", t3Bg: "#ffece7" };
const SCRIM = { color: "#151a1f", alpha: 0.84 };
const worst = ["#ffffff", "#cfe3f5", "#ffd59a", "#1f2633"]; // white highlight, day sky, lamp glow, night sky (home3d.js)

const pairs = [];
const add = (s, n, f, b, t) => pairs.push([s, n, f, b, t]);
for (const [s, T, bgs] of [["gauge", G, ["bg", "surface", "hover"]], ["paper", P, ["bg", "surface", "receipt"]]]) {
  for (const b of bgs) {
    add(s, `text on ${b}`, T.text, T[b], 4.5); add(s, `text-secondary on ${b}`, T.text2, T[b], 4.5);
    add(s, `link(accent-text) on ${b}`, T.link, T[b], 4.5); add(s, `elec text on ${b}`, T.elec, T[b], 4.5);
    for (const k of ["t1", "t2", "t3"]) add(s, `tier ${k} (non-text) on ${b}`, T[k], T[b], 3);
  }
  add(s, "on-solid on accent-solid", T.onKey, T.key, 4.5); add(s, "on-solid on accent-solid-hover", T.onKey, T.keyHover, 4.5);
  add(s, "accent-solid (non-text) on background", T.key, T.bg, 3);
  for (const f of ["err", "ok", "warn", "info"]) { add(s, `${f} text on ${f}Bg`, T[f], T[f + "Bg"], 4.5); add(s, `${f} text on bg`, T[f], T.bg, 4.5); }
}
add("gauge", "ruler tick (non-text) on bg", G.ruler, G.bg, 3);
add("gauge", "ruler numerals on bg", G.text2, G.bg, 4.5);
add("gauge", "elecFill gauge readout on bg", G.elecFill, G.bg, 4.5);
add("gauge", "focus ring (link blue) on bg", G.link, G.bg, 3);
add("paper", "field border on receipt", P.field, P.receipt, 3);
add("paper", "focus ring on bg", P.link, P.bg, 3);
for (const k of ["t1", "t2", "t3"]) add("paper", `tier ${k} chip text on chip bg`, P[k], P[k + "Bg"], 4.5);
add("paper", "elec text on elecBg", P.elec, P.elecBg, 4.5);
for (const w of worst) {
  const comp = over(SCRIM.color, SCRIM.alpha, w);
  add("scrim", `headline text over scrim(${SCRIM.alpha}) on scene ${w} -> ${comp}`, G.text, comp, 4.5);
  add("scrim", `text-secondary over scrim on scene ${w}`, G.text2, comp, 4.5);
  add("scrim", `elec readout over scrim on scene ${w}`, G.elecFill, comp, 4.5);
}
// gauge functional icons (-solid, non-text) and tier/elec text on their tinted backgrounds
for (const [n, c] of [["error", "#e1524f"], ["success", "#5ad664"], ["warning", "#dbb155"], ["info", "#5baee5"]]) add("gauge", `${n}-solid icon (non-text) on bg`, c, G.bg, 3);
for (const [n, c, b] of [["t1", G.t1, "#172330"], ["t2", G.t2, "#2a2014"], ["t3", G.t3, "#311c16"]]) add("gauge", `tier ${n} label text on tier-bg`, c, b, 4.5);
add("gauge", "elec text on elec-bg", G.elec, "#2a2014", 4.5);
add("gauge", "border-field (tick) on surface", G.ruler, G.surface, 3);
// interactive borders (secondary button .btn.line, device toggle .dev, input) must use --border-field >= 3:1
for (const b of ["bg", "surface", "hover"]) add("gauge", `interactive border --border-field on ${b}`, G.ruler, G[b], 3);
for (const b of ["bg", "surface", "receipt"]) add("paper", `interactive border --border-field on ${b}`, P.field, P[b], 3);
// informational: --border-strong is decorative only (expected < 3:1, not counted as a gate)
console.log(`INFO  --border-strong gauge ${ratio(G.border, G.bg).toFixed(2)}:1, paper ${ratio("#b2a9a1", P.bg).toFixed(2)}:1 (decorative only)`);

let fail = 0;
for (const [s, n, f, b, t] of pairs) {
  const r = ratio(f, b); const ok = r >= t; if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  [${s}] ${n}: ${f} on ${b} = ${r.toFixed(2)}:1 (target ${t}:1)`);
}
// minimum scrim alpha that keeps text-secondary >= 4.5 on pure white
let a = 0; while (ratio(G.text2, over(SCRIM.color, a, "#ffffff")) < 4.5) a += 0.01;
console.log(`\nmin scrim alpha for text-secondary 4.5:1 on #ffffff = ${a.toFixed(2)}`);
console.log(`${pairs.length - fail}/${pairs.length} PASS`);
process.exit(fail ? 2 : 0);
