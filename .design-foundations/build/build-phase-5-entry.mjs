// DESIGN.md의 토큰 블록(```css ... ```)을 그대로 복사해 견본 HTML을 만든다.
import { readFileSync, writeFileSync } from 'node:fs';
const d = readFileSync(new URL('../../DESIGN.md', import.meta.url), 'utf8');
const css = d.match(/```css\n([\s\S]*?)```/)[1];
writeFileSync(new URL('phase-5-entry.html', import.meta.url), readFileSync(new URL('phase-5-entry.src.html', import.meta.url), 'utf8').replace('/*TOKENS*/', () => css));
console.log('ok', css.length);
