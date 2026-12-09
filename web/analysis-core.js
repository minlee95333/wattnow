// 월간 대조 분석 화면의 계산(화면 없이 테스트한다: test/analysis.test.js)

import { cost } from '../src/tariff.js';
import { monthLabel } from '../src/weather.js';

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

// 바깥 기온 차트: 사용량 차트와 가로축(위치·여백)을 맞춰 위아래로 견줘 본다. 냉난방 사용량은 기온을 따라 움직인다
// kind 'year' = 월 평균(달마다 한 점, selected 달 강조), 'month' = 하루 평균(날마다 한 점)
// unit·name(선택): 같은 모양으로 바깥 습도(%)도 그린다
export function tempChart(temps, kind, selected = -1, unit = '℃', name = '바깥 기온') {
  const year = kind === 'year', W = 720, H = 104, L = 44, R = 10, T = 10, B = 22;
  const n = temps.length, lo = Math.floor(Math.min(...temps)) - 1, hi = Math.ceil(Math.max(...temps)) + 1;
  const step = (W - L - R) / n, right = W - R;
  const x = (i) => L + (i + 0.5) * step; // 칸 가운데: 24개월 차트·한 달 막대와 같은 자리
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${name} ${year ? '월 평균' : '하루 평균'}, 최저 ${fmt(Math.min(...temps), 1)}${unit} 최고 ${fmt(Math.max(...temps), 1)}${unit}">`;
  if (year && selected >= 0) s += `<rect x="${x(selected) - step / 2}" y="${T}" width="${step}" height="${H - T - B}" fill="var(--brand-soft)" stroke="var(--brand)" stroke-width="1.5" rx="3"/>`;
  for (const t of [lo, hi]) s += `<line x1="${L}" x2="${right}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t}${unit}</text>`;
  if (unit === '℃' && lo < 0 && hi > 0) s += `<line x1="${L}" x2="${right}" y1="${y(0)}" y2="${y(0)}" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="${right - 2}" y="${y(0) - 3}" text-anchor="end">0℃</text>`;
  s += `<polyline data-role="temp" points="${temps.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--ink2)" stroke-width="2"/>`;
  temps.forEach((v, i) => {
    const when = year ? monthLabel(i) : `${i + 1}일`;
    s += `<circle cx="${x(i)}" cy="${y(v)}" r="${year ? 3 : 2}" fill="var(--ink2)"><title>${when} ${fmt(v, 1)}${unit}</title></circle>`;
    const show = year ? i % 3 === 0 : i === 0 || i === n - 1 || ((i + 1) % 5 === 0 && n - 1 - i > 1);
    if (show) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${year ? monthLabel(i) : `${i + 1}일`}</text>`;
  });
  return s + '</svg>';
}

export function dailyUsage(cumulative) {
  return cumulative.map((value, i) => value - (cumulative[i - 1] ?? 0));
}

// 홈의 추세선은 계량별 하루 최저·최고에 맞춘다. 누적값의 부동소수점 오차만 있는 달은 수평으로 그린다.
export function dailyTrendChart(mo, meter, { label, unit }) {
  const values = dailyUsage(mo.daily[meter]);
  if (!values.length) return '';
  const low = Math.min(...values), high = Math.max(...values);
  const height = 56, inset = 2;
  const tolerance = Number.EPSILON * Math.max(1, ...mo.daily[meter]) * 4;
  const points = values.map((value, i) => {
    const y = high - low <= tolerance ? height / 2 : inset + (high - value) / (high - low) * (height - 2 * inset);
    return `${i + 0.5},${y.toFixed(2)}`;
  }).join(' ');
  const tips = values.map((value, i) => `<rect x="${i}" width="1" height="${height}" fill="transparent"><title>${i + 1}일 · ${fmt(value, 2)} ${unit}</title></rect>`).join('');
  return `<svg class="usage-${meter}" viewBox="0 0 ${values.length} ${height}" preserveAspectRatio="none" role="img" aria-label="${label} 일별 추정 사용량, 1일부터 ${values.length}일까지. 최저 ${fmt(low, 2)} ${unit}, 최고 ${fmt(high, 2)} ${unit}">
    <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${tips}</svg>`;
}

// 한 달 차트: 트윈이 계산한 하루 사용량 막대. 고지서는 월말에 한 번뿐이라 막대로 그릴 수 없어, 위 한 줄에 한 달 합계로 견준다
// after(선택): 되감기 처방대로 살았다면 나왔을 월말 고지 사용량. 고지서보다 줄어들 때만 적는다
export function monthChart(mo, meter, { label, unit }, after) {
  const W = 720, H = 190, L = 44, R = 10, T = 30, B = 22;
  const d = mo.daily[meter], r = mo.meters[meter], n = d.length;
  const day = dailyUsage(d);
  const max = Math.max(...day) * 1.08 || 1, step = (W - L - R) / n;
  const x = (i) => L + (i + 0.5) * step, y = (v) => T + (1 - v / max) * (H - T - B);
  const flag = r.status === 'alert' ? '<tspan style="fill:var(--critical)"> ▲ 경보</tspan>' : r.status === 'suspect' ? '<tspan> ◆ 의심</tspan>' : '';
  const rx = after !== undefined && r.actual - after >= 0.05 ? ` · 처방대로였다면 ${fmt(after, 1)} ${unit}` : '';
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} ${mo.label} 하루 사용량, 한 달 합계 트윈 ${fmt(r.sim, 1)} 고지서 ${fmt(r.actual)} ${unit}">`;
  s += `<text data-role="sum" x="${L}" y="14" style="font-size:12px;fill:var(--ink2)">한 달 합계: 트윈 ${fmt(r.sim, 1)} ${unit} · 고지서 ${fmt(r.actual)} ${unit}${flag}${rx}</text>`;
  for (const t of [0, 0.5, 1].map((f) => (max / 1.08) * f)) s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t, 1)}</text>`;
  day.forEach((v, i) => { s += `<rect data-role="day" x="${x(i) - step * 0.35}" y="${y(v)}" width="${step * 0.7}" height="${y(0) - y(v)}" fill="var(--twin)" opacity="0.6"><title>${i + 1}일 ${fmt(v, 1)} ${unit}</title></rect>`; });
  for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || ((i + 1) % 5 === 0 && n - 1 - i > 1)) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${i + 1}일</text>`;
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
