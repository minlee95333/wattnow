// 월간 대조 분석 화면의 계산(화면 없이 테스트한다: test/analysis.test.js)

import { cost } from '../src/tariff.js';

// 되감기 처방의 계산 과정을 화면에 풀어 쓰기 위한 숫자. 코어(src/rewind.js)와 같은 방식:
// 고지 사용량에서 트윈이 계산한 감소분을 뺀 사용량(after)의 요금과 비교한다
export function rewindFlow(mo, p) {
  const rw = mo.rewind, meters = Object.keys(mo.meters);
  const won = (use) => Math.round(meters.reduce((s, m) => s + cost(m, use[m], p.tariff, mo.month), 0));
  const billed = Object.fromEntries(meters.map((m) => [m, mo.meters[m].actual]));
  const after = rw ? Object.fromEntries(meters.map((m) => [m, Math.max(0, billed[m] - rw.combined.byMeter[m])])) : null;
  return { billWon: won(billed), after, afterWon: after && won(after), candidates: p.rewind.candidates.length, comfort: p.rewind.comfort, minWon: p.rewind.minWon, top: p.rewind.top };
}

const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });

// 한 달 차트. 위: 트윈 계산이 날마다 쌓이는 선 + 월말의 오차 범위(세로 띠)와 고지서(표식). 고지서는 월말에만 있다
// 아래: 하루 사용량 막대(누적의 하루 차이). 눈금이 달라 한 축에 겹치지 않고 위아래로 나눈다
// after(선택): 되감기 처방대로 살았다면 나왔을 월말 고지 사용량. 고지서보다 줄어들 때만 속이 빈 점으로 찍는다
export function monthChart(mo, meter, { label, unit }, after) {
  const W = 720, H = 262, L = 44, R = 150, T = 10, A0 = 148, B1 = 180, B0 = 238;
  const d = mo.daily[meter], r = mo.meters[meter], n = d.length;
  const day = d.map((v, i) => v - (d[i - 1] ?? 0));
  const max = Math.max(d.at(-1), r.actual, r.high) * 1.08 || 1, maxDay = Math.max(...day) || 1;
  const x = (i) => L + (i * (W - L - R)) / (n - 1);
  const y = (v) => T + (1 - v / max) * (A0 - T);
  const yd = (v) => B0 - (v / maxDay) * (B0 - B1);
  const ex = x(n - 1), cy = y(r.actual), bw = ((W - L - R) / (n - 1)) * 0.7;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} ${mo.label} 일별 누적 트윈 계산과 월말 고지서, 하루 사용량">`;
  for (const t of [0, 0.5, 1].map((f) => max * f)) s += `<line x1="${L}" x2="${ex}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`;
  s += `<text x="${L + 4}" y="${T + 12}">쌓인 사용량</text><text x="${L + 4}" y="${B1 - 8}">하루 사용량</text>`;
  for (const t of [0, maxDay]) s += `<line x1="${L}" x2="${ex}" y1="${yd(t)}" y2="${yd(t)}" stroke="var(--grid)"/><text x="${L - 6}" y="${yd(t) + 4}" text-anchor="end">${fmt(t, 1)}</text>`;
  day.forEach((v, i) => { s += `<rect data-role="day" x="${x(i) - bw / 2}" y="${yd(v)}" width="${bw}" height="${B0 - yd(v)}" fill="var(--twin)" opacity="0.45"><title>${i + 1}일 ${fmt(v, 1)} ${unit}</title></rect>`; });
  for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || ((i + 1) % 5 === 0 && n - 1 - i > 1)) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${i + 1}일</text>`;
  s += `<line x1="${ex}" x2="${ex}" y1="${y(r.high)}" y2="${y(r.low)}" stroke="var(--band)" stroke-width="14"/>`;
  s += `<polyline data-role="twin" points="${d.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--twin)" stroke-width="2"/>`;
  if (after !== undefined && r.actual - after >= 0.05) {
    s += `<line x1="${ex}" x2="${ex}" y1="${cy}" y2="${y(after)}" stroke="var(--ink)" stroke-dasharray="3 3"/><circle data-role="after" cx="${ex}" cy="${y(after)}" r="4" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>`;
    s += `<text x="${ex + 12}" y="${cy + 18}">처방대로였다면 ${fmt(after, 1)}</text>`;
  }
  if (r.status === 'alert') s += `<path data-role="bill" d="M${ex} ${cy - 7}L${ex + 6} ${cy + 4}L${ex - 6} ${cy + 4}Z" fill="var(--critical)" stroke="var(--surface)" stroke-width="2"/>`;
  else if (r.status === 'suspect') s += `<path data-role="bill" d="M${ex} ${cy - 6}L${ex + 6} ${cy}L${ex} ${cy + 6}L${ex - 6} ${cy}Z" fill="var(--warning)" stroke="var(--ink)" stroke-width="1"/>`;
  else s += `<circle data-role="bill" cx="${ex}" cy="${cy}" r="4" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>`;
  s += `<text x="${ex + 12}" y="${cy + 4}">고지서 ${fmt(r.actual)} ${unit}</text>`;
  return s + '</svg>';
}

// 한 달 판정 한 줄: 이상 신호가 하나라도 있으면 그것, 모든 계량이 학습 중이면 학습, 아니면 정상
export function monthVerdict(meters) {
  const rows = Object.entries(meters);
  const items = rows.filter(([, r]) => r.type).map(([m, r]) => [m, r.type]);
  if (items.length) return { kind: 'flag', items };
  const learning = rows.filter(([, r]) => r.status === 'learning').length;
  return learning === rows.length ? { kind: 'learning' } : { kind: 'ok', partial: learning > 0 };
}
