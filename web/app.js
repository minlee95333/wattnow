import { runScenario, params } from '../src/scenario.js';
import { unitFromQuery, deriveUnit } from '../src/building.js';
import { WEATHER_SOURCE, monthLabel } from '../src/weather.js';
import { monthVerdict, monthChart, rewindFlow, tempChart } from './analysis-core.js';

// 입주민 호실의 건물 모델 제원으로 계산 (입주민 화면·3D와 같은 집)
const UNIT_PARAMS = deriveUnit(unitFromQuery(location.search)).params;

const METER = { elec: { label: '전기', unit: 'kWh' }, gas: { label: '가스', unit: 'm³' } };
const TYPE = {
  waste: '대기전력·낭비', boiler: '난방 설비 효율 저하',
  gas_unexplained: '설명 안 되는 가스 사용', data_error: '검침 데이터 확인', below: '사용량 과소(확인 필요)',
};
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 컨트롤 채우기
for (const [id, h] of Object.entries(params.households)) $('hh').add(new Option(`${h.label} (${h.persons}인)`, id));
$('scen').add(new Option('없음 (정상)', ''));
for (const [k, a] of Object.entries(params.evaluation.anomalies)) $('scen').add(new Option(a.label, k));
for (let m = 12; m < 24; m++) $('start').add(new Option(monthLabel(m), m)); // 이상은 둘째 해에 넣는다(첫 해는 학습 기간)
$('hh').value = 'couple2';

let result, selected = 0, prescribeMonth = null, view = 'year'; // view: 왼쪽 차트 범위(year = 24개월, month = 고른 달의 일별)

function run() {
  const key = $('scen').value;
  const a = params.evaluation.anomalies[key];
  const anomaly = a ? { type: a.type, startMonth: Number($('start').value), size: a.size } : null;
  $('start').disabled = !a;
  result = runScenario({ householdId: $('hh').value, seed: Math.max(1, Number($('seed').value) || 1), anomaly, prescribeMonth }, UNIT_PARAMS);
  const firstFlag = result.months.find((mo) => Object.values(mo.meters).some(flagged));
  selected = prescribeMonth !== null ? prescribeMonth + 1 : firstFlag ? firstFlag.month : 12;
  render();
}

const flagged = (r) => r.status === 'alert' || r.status === 'suspect';

function render() {
  const mo = result.months[selected], after = rewindFlow(mo, UNIT_PARAMS).after;
  const temps = view === 'year' ? result.months.map((m) => m.summary.meanTempC) : mo.dailyTempC;
  const rhs = view === 'year' ? result.months.map((m) => mean(m.dailyRhPct)) : mo.dailyRhPct;
  $('charts').innerHTML = `<div class="card"><h2>바깥 기온 (℃) <small>${view === 'year' ? '월 평균' : '하루 평균'} · ${WEATHER_SOURCE} · 추울수록 가스(난방), 더울수록 전기(냉방)가 늘어요</small></h2>${tempChart(temps, view, selected)}</div>`
    + `<div class="card"><h2>바깥 습도 (%) <small>${view === 'year' ? '월 평균' : '하루 평균'} · 습한 날은 냉방 전기가 더 들고, 냉방 설정을 덜 올리게 처방해요</small></h2>${tempChart(rhs, view, selected, '%', '바깥 습도')}</div>`
    + Object.keys(METER).map((m) => `<div class="card"><h2>${METER[m].label} (${METER[m].unit})</h2>${view === 'year' ? chart(m) : monthChart(mo, m, METER[m], after?.[m])}</div>`).join('');
  $('allTitle').textContent = view === 'year' ? '24개월 한눈에 보기' : `${mo.label} 한 달 보기`;
  $('allHint').textContent = view === 'year'
    ? '점(고지서)이 파란 띠 안에 있으면 트윈 계산과 맞는 달이에요. 달을 누르면 오른쪽에 자세히 나와요.'
    : '막대는 트윈이 계산한 하루 사용량이에요. 고지서는 월말에 한 번 나와서, 차트 위 한 줄에 한 달 합계로 견줘요.';
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  document.querySelectorAll('.hit').forEach((el) => el.addEventListener('click', () => { selected = Number(el.dataset.m); render(); }));
  renderAlerts();
  renderDetail();
  $('rxFollow')?.addEventListener('click', () => { prescribeMonth = selected; run(); });
  $('rxCancel')?.addEventListener('click', () => { prescribeMonth = null; run(); });
  renderTable();
  $('selLabel').textContent = result.months[selected].label;
  $('prevM').disabled = selected <= 0;
  $('nextM').disabled = selected >= result.months.length - 1;
}

const step = (d) => { selected = Math.min(result.months.length - 1, Math.max(0, selected + d)); render(); };
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
$('prevM').addEventListener('click', () => step(-1));
$('nextM').addEventListener('click', () => step(1));
addEventListener('keydown', (e) => {
  if (e.target.closest('input, select')) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});

function chart(meter) {
  const W = 720, H = 170, L = 44, R = 10, T = 10, B = 22;
  const ms = result.months, n = ms.length;
  const rows = ms.map((mo) => mo.meters[meter]);
  const max = Math.max(...rows.map((r) => Math.max(r.high, r.actual))) * 1.08;
  const x = (i) => L + ((i + 0.5) * (W - L - R)) / n;
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const step = (W - L - R) / n;
  const ticks = [0, 0.5, 1].map((f) => max * f);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${METER[meter].label} 월별 트윈 시뮬레이션과 실제 고지서">`;
  // 학습 구간 음영
  rows.forEach((r, i) => { if (r.status === 'learning') s += `<rect x="${x(i) - step / 2}" y="${T}" width="${step}" height="${H - T - B}" fill="#efeee9"/>`; });
  s += `<rect x="${x(selected) - step / 2}" y="${T}" width="${step}" height="${H - T - B}" fill="var(--brand-soft)" stroke="var(--brand)" stroke-width="1.5" rx="3"/>`;
  for (const t of ticks) s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`;
  const band = rows.map((r, i) => `${x(i)},${y(r.high)}`).concat(rows.map((r, i) => `${x(i)},${y(r.low)}`).reverse());
  s += `<polygon points="${band.join(' ')}" fill="var(--band)" opacity="0.8"/>`;
  s += `<polyline points="${rows.map((r, i) => `${x(i)},${y(r.sim)}`).join(' ')}" fill="none" stroke="var(--twin)" stroke-width="2"/>`;
  rows.forEach((r, i) => {
    const cx = x(i), cy = y(r.actual);
    if (r.status === 'alert') s += `<path d="M${cx} ${cy - 7}L${cx + 6} ${cy + 4}L${cx - 6} ${cy + 4}Z" fill="var(--critical)" stroke="var(--surface)" stroke-width="2"/>`;
    else if (r.status === 'suspect') s += `<path d="M${cx} ${cy - 6}L${cx + 6} ${cy}L${cx} ${cy + 6}L${cx - 6} ${cy}Z" fill="var(--warning)" stroke="var(--ink)" stroke-width="1"/>`;
    else s += `<circle cx="${cx}" cy="${cy}" r="4" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>`;
    const tip = `${ms[i].label}\n실제 ${fmt(r.actual)} / 트윈 ${fmt(r.sim, 1)} ${METER[meter].unit}\n범위 ${fmt(r.low, 1)}~${fmt(r.high, 1)}${r.type ? `\n${TYPE[r.type]}` : r.status === 'learning' ? '\n학습 중' : ''}`;
    s += `<rect class="hit" data-m="${i}" x="${cx - step / 2}" y="${T}" width="${step}" height="${H - T - B}" fill="transparent"><title>${esc(tip)}</title></rect>`;
    if (i % 3 === 0) s += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${monthLabel(i)}</text>`;
  });
  return s + '</svg>';
}

function renderAlerts() {
  const items = result.months.flatMap((mo) => Object.entries(mo.meters)
    .filter(([, r]) => flagged(r) || r.status === 'check')
    .map(([m, r]) => ({ mo, m, r })));
  $('alerts').innerHTML = items.length ? items.map(({ mo, m, r }) => `
    <li class="${r.status}" data-m="${mo.month}">
      <strong>${r.status === 'alert' ? '▲' : r.status === 'suspect' ? '◆' : '•'} ${esc(mo.label)} · ${METER[m].label}: ${TYPE[r.type]}</strong><br>
      <small>실제 ${fmt(r.actual)} vs 트윈 ${fmt(r.sim, 1)} ${METER[m].unit}${r.lossWon ? ` · 설명 안 되는 비용 약 ${fmt(r.lossWon)}원` : ''}${r.drift ? ' · 범위 안이지만 수개월 누적 치우침' : ''}</small>
    </li>`).join('') : '<li class="check">24개월 동안 이상 신호가 없어요.</li>';
  document.querySelectorAll('#alerts li[data-m]').forEach((el) => el.addEventListener('click', () => { selected = Number(el.dataset.m); render(); }));
}

function renderDetail() {
  const mo = result.months[selected], s = mo.summary, v = monthVerdict(mo.meters);
  const verdict = v.kind === 'flag' ? `이상 신호: ${v.items.map(([m, t]) => `${METER[m].label} ${TYPE[t]}`).join(' · ')}`
    : v.kind === 'learning' ? '학습 중인 달이라 아직 판정하지 않아요.'
    : `고지서가 트윈 계산 범위 안이에요.${v.partial ? ' (일부 계량은 학습 중)' : ''}`;
  const rows = Object.entries(mo.meters).map(([m, r]) => {
    const st = r.status === 'learning' ? '학습 중' : r.type ? TYPE[r.type] : '정상';
    return `<tr><td>${METER[m].label}</td><td>${fmt(r.sim, 1)}</td><td>${fmt(r.low, 1)}~${fmt(r.high, 1)}</td><td>${fmt(r.actual)}</td><td style="text-align:left">${st}</td></tr>`;
  }).join('');
  $('detail').innerHTML = `
    <p class="verdict ${v.kind}">${esc(verdict)}</p>
    <h3>이 달의 생활 <small>트윈에 넣는 값</small></h3>
    <dl class="kv">
      <dt>평균 외기온도</dt><dd>${fmt(s.meanTempC, 1)}℃</dd>
      <dt>평균 바깥 습도</dt><dd>${fmt(mean(mo.dailyRhPct))}%</dd>
      <dt>난방 가동</dt><dd>${fmt(s.heatHours)}시간${s.avgHeatSetC ? ` (평균 설정 ${fmt(s.avgHeatSetC, 1)}℃)` : ''}</dd>
      <dt>냉방 가동</dt><dd>${fmt(s.coolHours)}시간</dd>
      <dt>조명 / 외출</dt><dd>${fmt(s.lightHours)}시간 / ${fmt(s.awayHours)}시간</dd>
      <dt>세탁 / 식기세척 / 조리</dt><dd>${s.washer}회 / ${s.dish}회 / ${s.cook}회</dd>
    </dl>
    <p class="note">실제 서비스에서는 월패드와 홈IoT 기록이 이 자리에 들어와요.</p>
    <h3>트윈 계산과 고지서 <small>범위를 벗어나면 이상 신호</small></h3>
    <table><tr><th>계량</th><th>트윈 계산</th><th>오차 범위</th><th>고지서</th><th style="text-align:left">판정</th></tr>${rows}</table>    ${verifyCard(mo)}
    ${rewindCard(mo)}`;
}

// 되감기 처방: 이번 달 동작을 처방대로 바꿔 다시 돌렸다면 고지서가 얼마나 줄었을지
function rewindCard(mo) {
  const rw = mo.rewind, f = rewindFlow(mo, UNIT_PARAMS), c = f.comfort;
  const head = `<h3>되감기 처방 <small>${esc(mo.label)}을 처방대로 다시 산다면</small></h3>`;
  // 계산 순서를 그대로 보여준다 (src/rewind.js): 같은 달 다시 계산 → 후보를 하나씩 적용 → 절감 큰 순 → 다음 달 검증
  const first = `<li><b>이 달을 그대로 다시 돌려요</b><span>같은 날씨와 같은 생활 기록으로 트윈을 다시 계산해요. 이 달 고지서 요금은 ${fmt(f.billWon)}원이에요.</span></li>
    <li><b>한 가지씩 바꿔 봐요</b><span>처방 후보 ${f.candidates}가지를 하나씩 넣어 다시 계산해요. 쾌적 한계(난방 ${c.heatMinC}℃, 잘 때 ${c.nightHeatMinC}℃, 냉방 ${c.coolMaxC}℃. 습한 날은 냉방 한계가 더 낮아요)는 넘지 않아요.</span></li>`;
  if (!rw) return `<div class="rx">${head}<ol class="flow">${first}<li><b>이 달은 처방이 없어요</b><span>요금이 ${fmt(f.minWon)}원 이상 줄어드는 후보가 없었어요.${mo.humid?.limitedDays ? ' 냉방한 ' + mo.humid.coolDays + '일 중 ' + mo.humid.limitedDays + '일은 습해서 냉방 설정을 올리는 처방을 줄였기 때문이기도 해요.' : ''}</span></li></ol></div>`;
  const less = (by) => Object.entries(by).filter(([, d]) => Math.abs(d) >= 0.05).map(([m, d]) => `${METER[m].label} ${fmt(-d, 1)}${METER[m].unit}`).join(', ');
  const canFollow = mo.month < result.months.length - 1;
  return `<div class="rx">${head}<ol class="flow">${first}
    <li><b>요금이 많이 줄어드는 순서로 골라요</b><span>${fmt(f.minWon)}원 이상 줄어드는 것만, 종류마다 하나씩 최대 ${f.top}개예요.</span>
      <ul class="rxlist">${rw.items.map((i) => `<li><span>${esc(i.label)}</span><strong>${fmt(i.won)}원</strong><small>${less(i.byMeter)}</small></li>`).join('')}</ul>
      ${rw.humid.limitedDays ? `<span>냉방한 ${rw.humid.coolDays}일 중 ${rw.humid.limitedDays}일은 습해서 냉방 설정을 덜 올리게(또는 그대로 두게) 했어요.${rw.items.some((i) => i.kind === 'coolSet') ? '' : ' 그래서 냉방 처방은 절감이 기준에 못 미쳐 빠졌어요.'}</span>` : ''}
      <span>함께 하면 ${fmt(f.billWon)}원 → ${fmt(f.afterWon)}원, 약 <strong>${fmt(rw.combined.won)}원</strong> 절감이에요. 겹치는 효과가 있어 합계가 아니라 함께 넣어 다시 계산해요.</span></li>
    <li><b>다음 달 고지서로 확인해요</b><span>따르기를 누르면 다음 달부터 이 처방대로 생활한 것으로 돌리고, 다음 달 고지서에서 정말 줄었는지 봐요.</span>
      ${prescribeMonth !== null
        ? `<button id="rxCancel">처방 취소 (${esc(result.months[prescribeMonth].label)} 처방)</button>`
        : `<button id="rxFollow" ${canFollow ? '' : 'disabled'}>이 처방 따르기</button>`}</li>
  </ol></div>`;
}

function verifyCard(mo) {
  const v = mo.verify;
  if (!v) return mo.prescribed ? '<p class="note">지난 처방을 실천하는 중인 달이에요.</p>' : '';
  const rows = Object.entries(v.meters).map(([m, r]) =>
    `<tr><td>${METER[m].label}</td><td>${fmt(r.baseline, 1)}</td><td>${fmt(r.actual)}</td><td>${fmt(r.shadow)}</td></tr>`).join('');
  return `<div class="rx verify">
    <h3>처방 검증 <small>지난달 처방을 따른 ${esc(mo.label)}</small></h3>
    <p class="big">AI가 말한 <strong>${fmt(v.predicted)}원</strong> 중 고지서로 <strong>${fmt(v.measured)}원</strong> 절감 확인</p>
    <dl class="kv">
      <dt>처방할 때 예상</dt><dd>${fmt(v.promised)}원 (지난달 날씨 기준)</dd>
      <dt>이번 달 날씨로 다시 예상</dt><dd>${fmt(v.predicted)}원</dd>
      <dt>고지서로 확인</dt><dd>${fmt(v.measured)}원 = 처방 안 했을 때 트윈 기준선 − 실제 고지서</dd>
      <dt>참 절감 (평가용)</dt><dd>${fmt(v.truth)}원 <span class="note">합성 데이터라서만 아는 값</span></dd>
    </dl>
    <table><tr><th>계량</th><th>기준선(트윈)</th><th>실제</th><th>안 했다면(참)</th></tr>${rows}</table>
  </div>`;
}

function renderTable() {
  const head = '<tr><th>월</th>' + Object.values(METER).map((m) => `<th>${m.label} 트윈</th><th>${m.label} 실제</th>`).join('') + '<th>판정</th></tr>';
  const body = result.months.map((mo) => `<tr><td>${esc(mo.label)}</td>${Object.values(mo.meters).map((r) => `<td>${fmt(r.sim, 1)}</td><td>${fmt(r.actual)}</td>`).join('')}<td>${
    Object.entries(mo.meters).filter(([, r]) => r.type).map(([m, r]) => `${METER[m].label}:${TYPE[r.type]}`).join(', ') || '-'}</td></tr>`).join('');
  $('table').innerHTML = `<table>${head}${body}</table>`;
}

for (const id of ['hh', 'scen', 'start', 'seed']) $(id).addEventListener('change', run);
run();
