// Injects the ```css token block from DESIGN.md verbatim into the specimen template.
import { readFileSync, writeFileSync } from "node:fs";
const [design, src, out] = process.argv.slice(2);
const md = readFileSync(design, "utf8");
const m = md.match(/```css\n([\s\S]*?)```/);
if (!m) { console.error("no css block"); process.exit(1); }
writeFileSync(out, readFileSync(src, "utf8").replace("/*TOKENS*/", m[1].trimEnd()));
console.log(`injected ${m[1].split("\n").length} lines`);
