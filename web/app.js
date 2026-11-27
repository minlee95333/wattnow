import { runScenario, params } from '../src/scenario.js';
import { unitFromQuery, deriveUnit } from '../src/building.js';

// 입주민 호실의 건물 모델 제원으로 계산 (입주민 화면·3D와 같은 집)
const UNIT_PARAMS = deriveUnit(unitFromQuery(location.search)).params;

const METER = { elec: { label: '전기', unit: 'kWh' }, gas: { label: '가스', unit: 'm³' }, water: { label: '수도', unit: 'm³' } };
const TYPE = {
  leak: '누수 의심', waste: '대기전력·낭비', boiler: '난방 설비 효율 저하',
  gas_unexplained: '설명 안 되는 가스 사용', data_error: '검침 데이터 확인', below: '사용량 과소(확인 필요)',
};
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 컨트롤 채우기
for (const [id, h] of Object.entries(params.households)) $('hh').add(new Option(`${h.label} (${h.persons}인)`, id));
$('scen').add(new Option('정상', ''));
for (const [k, a] of Object.entries(params.evaluation.anomalies)) $('scen').add(new Option(a.label, k));
for (let m = 0; m < 12; m++) $('start').add(new Option(`${m + 1}월`, 12 + m));
$('hh').value = 'couple2';

let result, selected = 0, prescribeMonth = null;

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
  $('charts').innerHTML = Object.keys(METER).map((m) => `<div class="card"><h2>${METER[m].label} (${METER[m].unit})</h2>${chart(m)}</div>`).join('');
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
    if (i % 3 === 0) s += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${Math.floor(i / 12) + 1}년 ${(i % 12) + 1}월</text>`;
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
    </li>`).join('') : '<li class="check">경보 없음</li>';
  document.querySelectorAll('#alerts li[data-m]').forEach((el) => el.addEventListener('click', () => { selected = Number(el.dataset.m); render(); }));
}

function renderDetail() {
  const mo = result.months[selected], s = mo.summary;
  const rows = Object.entries(mo.meters).map(([m, r]) => {
    const st = r.status === 'learning' ? '학습 중' : r.type ? TYPE[r.type] : '정상';
    return `<tr><td>${METER[m].label}</td><td>${fmt(r.sim, 1)}</td><td>${fmt(r.low, 1)}~${fmt(r.high, 1)}</td><td>${fmt(r.actual)}</td><td style="text-align:left">${st}</td></tr>`;
  }).join('');
  $('detail').innerHTML = `
    <h2>${esc(mo.label)} 상세</h2>
    <dl class="kv">
      <dt>평균 외기온도</dt><dd>${fmt(s.meanTempC, 1)}℃</dd>
      <dt>난방 가동</dt><dd>${fmt(s.heatHours)}시간${s.avgHeatSetC ? ` (평균 설정 ${fmt(s.avgHeatSetC, 1)}℃)` : ''}</dd>
      <dt>냉방 가동</dt><dd>${fmt(s.coolHours)}시간</dd>
      <dt>조명 / 외출</dt><dd>${fmt(s.lightHours)}시간 / ${fmt(s.awayHours)}시간</dd>
      <dt>세탁 / 식기세척 / 조리</dt><dd>${s.washer}회 / ${s.dish}회 / ${s.cook}회</dd>
    </dl>
    <p class="note">위 동작이 트윈 입력이다 (실서비스에서는 월패드·홈IoT 로그).</p>
    <table><tr><th>계량</th><th>트윈</th><th>범위</th><th>고지서</th><th style="text-align:left">판정</th></tr>${rows}</table>
    ${verifyCard(mo)}
    ${rewindCard(mo)}
    <h2 style="margin-top:10px">이번 달 트윈 누적 사용량 (일별)</h2>
    ${Object.keys(METER).map((m) => spark(mo, m)).join('')}`;
}

// 되감기 처방: 이번 달 동작을 처방대로 바꿔 다시 돌렸다면 고지서가 얼마나 줄었을지
function rewindCard(mo) {
  const rw = mo.rewind;
  if (!rw) return '<p class="note">이번 달은 쾌적 범위 안에서 줄일 만한 처방이 없다.</p>';
  const canFollow = mo.month < result.months.length - 1;
  return `<div class="rx">
    <h2>되감기 처방 · ${esc(mo.label)}을 다시 산다면</h2>
    <ol>${rw.items.map((i) => `<li>${esc(i.label)} <strong>${fmt(i.won)}원</strong></li>`).join('')}</ol>
    <p>함께 하면 약 <strong>${fmt(rw.combined.won)}원</strong> 절감 <span class="note">(처방끼리 겹치는 효과를 빼고 다시 계산)</span></p>
    ${prescribeMonth !== null
      ? `<button id="rxCancel">처방 취소 (${esc(result.months[prescribeMonth].label)} 처방)</button>`
      : `<button id="rxFollow" ${canFollow ? '' : 'disabled'}>이 처방 따르기 → 다음 달 고지서로 검증</button>`}
  </div>`;
}

function verifyCard(mo) {
  const v = mo.verify;
  if (!v) return mo.prescribed ? '<p class="note">지난 처방을 실천하는 중인 달이다.</p>' : '';
  const rows = Object.entries(v.meters).map(([m, r]) =>
    `<tr><td>${METER[m].label}</td><td>${fmt(r.baseline, 1)}</td><td>${fmt(r.actual)}</td><td>${fmt(r.shadow)}</td></tr>`).join('');
  return `<div class="rx verify">
    <h2>처방 검증 · 지난달 처방을 따른 ${esc(mo.label)}</h2>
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

// 한 달 동안 동작마다 쌓이는 트윈 사용량과 월말 고지서 지점
function spark(mo, meter) {
  const W = 300, H = 56, L = 4, R = 40, T = 6, B = 6;
  const d = mo.daily[meter], r = mo.meters[meter];
  const max = Math.max(d.at(-1), r.actual, r.high) * 1.05 || 1;
  const x = (i) => L + (i * (W - L - R)) / (d.length - 1);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  return `<div style="font-size:12px;color:var(--ink2)">${METER[meter].label}</div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${METER[meter].label} 일별 누적">
    <line x1="${x(d.length - 1)}" x2="${x(d.length - 1)}" y1="${y(r.high)}" y2="${y(r.low)}" stroke="var(--band)" stroke-width="8"/>
    <polyline points="${d.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--twin)" stroke-width="2"/>
    <circle cx="${x(d.length - 1)}" cy="${y(r.actual)}" r="4" fill="${flagged(r) ? 'var(--critical)' : 'var(--ink)'}" stroke="var(--surface)" stroke-width="2"/>
    <text x="${W - R + 8}" y="${y(r.actual) + 4}">${fmt(r.actual)}</text>
  </svg>`;
}

function renderTable() {
  const head = '<tr><th>월</th>' + Object.values(METER).map((m) => `<th>${m.label} 트윈</th><th>${m.label} 실제</th>`).join('') + '<th>판정</th></tr>';
  const body = result.months.map((mo) => `<tr><td>${esc(mo.label)}</td>${Object.values(mo.meters).map((r) => `<td>${fmt(r.sim, 1)}</td><td>${fmt(r.actual)}</td>`).join('')}<td>${
    Object.entries(mo.meters).filter(([, r]) => r.type).map(([m, r]) => `${METER[m].label}:${TYPE[r.type]}`).join(', ') || '-'}</td></tr>`).join('');
  $('table').innerHTML = `<table>${head}${body}</table>`;
}

for (const id of ['hh', 'scen', 'start', 'seed']) $(id).addEventListener('change', run);
run();
