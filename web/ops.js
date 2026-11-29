// 운영 화면(JOURNEY.md P4) 그리기. 집계는 ops-core.js, 접수 기록의 모양은 as-record.js가 맡고,
// 이 파일은 저장소 읽기·엔진 호출·DOM만 다룬다. 계산은 기존 엔진(src/complex.js runBuilding) 그대로이며 화면용 근사식은 없다.
import { building, listUnits } from '../src/building.js';
import { monthLabel } from '../src/weather.js';
import { AS_KEY, METER, parseRecords } from './as-record.js';
import { buildView } from './ops-core.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (x, d = 0) => `<span class="num">${x.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d })}</span>`;
const nums = (s) => s.replace(/\d+/g, '<span class="num">$&</span>'); // 글 속 숫자(호실·달·동)도 숫자 서체로
const ICO = '<i class="ico" aria-hidden="true">!</i>';

const scenario = building.opsScenario, units = listUnits();
const DONG = building.building.label.split(' ')[0]; // "101동" (resident.js와 같은 방식)

// 띠 아래 제목 줄은 계산을 기다리지 않는다: 달은 시나리오 마지막 달(합산 숫자의 기준)
$('title').innerHTML = `${nums(DONG)} 운영 현황 <span class="nb">· ${nums(monthLabel(scenario.months - 1))}</span>`;
$('total').innerHTML = `${num(units.length)}세대`;

// 입주민 데모에서 접수한 건(같은 브라우저). 저장소를 못 쓰거나 값이 깨졌으면 없는 것으로 본다
function readRecords() {
  try { return parseRecords(localStorage.getItem(AS_KEY), units.map((u) => u.id)); } catch { return []; }
}

// 엔진은 여기서 불러온다: 모듈을 못 받았을 때도, 계산이 던졌을 때도 실패 상태로 간다(화면이 "계산 중"에 멈추지 않는다)
async function compute() {
  try {
    const { runBuilding } = await import('../src/complex.js');
    return runBuilding({ scenario });
  } catch (e) {
    console.error('운영 화면 계산 실패', e);
    return null;
  }
}

function sumsHtml(s) {
  const pct = (x) => `<span class="num">${(x * 100).toFixed(1)}%</span>`, mm = (s.month % 12) + 1;
  return `<ul class="sums">
    <li class="sum"><p class="k">계산과 고지서의 차이</p>
      <p class="v">${Object.keys(METER).map((m) => `<span class="nb"><span class="m">${METER[m].label}</span>${pct(s.diff[m].median)}</span>`).join(' ')}</p>
      <p class="basis">세대별 차이의 가운데 값<br><span class="nb">${num(s.total)}세대 중 오차 범위 안:</span> <span class="nb">${Object.keys(METER).map((m) => `${METER[m].label} <b>${num(s.diff[m].within)}세대</b>`).join(' · ')}</span></p>
      <p class="cav">계산은 트윈(집 모델로 계산한 사용량)으로 해요</p></li>
    <li class="sum"><p class="k">절감 처방을 따르는 세대</p>
      <p class="v"><span class="nb">${num(s.prescribed)}<small>세대</small></span></p>
      <p class="basis">${num(s.total)}세대 중</p></li>
    <li class="sum"><p class="k">고지서로 확인한 절감</p>
      <p class="v"><span class="nb">${num(Math.round(s.saved.won))}<small>원</small></span></p>
      <p class="basis"><span class="nb">${num(mm)}월 한 달</span> · <span class="nb">절감 처방을 따르는 ${num(s.saved.units)}세대 합계</span> · <span class="nb">세대당 평균 ${num(s.saved.mean)}원</span></p>
      <p class="cav">합성 데이터로 계산한 값이에요</p></li>
  </ul>`;
}

const FAIL = `<div class="failbox"><p class="state"><i class="ico x" aria-hidden="true">×</i><span>숫자를 계산하지 못했어요. 다시 시도해 주세요.</span></p>
  <button type="button" class="btn" id="retry">다시 시도</button></div>`;

function gridHtml(g) {
  const cell = (c) => (c.kind === 'request' ? `<td class="rq"><a href="#r-${c.unit}">${ICO}<span>${nums(c.label)}</span><span class="sr"> 점검 요청</span></a></td>`
    : c.kind === 'common' ? `<td class="cm" colspan="${c.cols}" rowspan="${c.rows}"><span>공용부<br>세대 없음</span></td>` : '<td></td>');
  const ks = Array.from({ length: g.per }, (_, i) => i + 1);
  return `<table class="sect">
    <caption class="sr">${DONG} 층별 호실 격자. 점검 요청을 접수한 세대만 호실 번호가 표시됩니다.</caption>
    <colgroup><col class="ax">${ks.map(() => '<col>').join('')}</colgroup>
    <thead><tr><td></td>${ks.map((k) => `<th scope="col">${num(k)}호</th>`).join('')}</tr></thead>
    <tbody>${g.rows.map((r) => `<tr><th scope="row">${num(r.floor)}층</th>${r.cells.map(cell).join('')}</tr>`).join('')}</tbody>
  </table>
  <ul class="legend">
    <li><span class="sw rq" aria-hidden="true">${ICO}</span><span>느낌표와 호실 번호: 점검 요청을 접수한 세대. 누르면 목록의 그 행으로 가요</span></li>
    <li><span class="sw" aria-hidden="true"></span><span>빈 칸: 그 밖의 세대 (세대별 정보 없음)</span></li>
  </ul>`;
}

// 한 건: 어느 달 고지서·계량 / 계산보다 얼마나 / 고지서량과 계산량(근거) / 추정 표기 / 한 달 금액. 숫자는 기록에 든 값 그대로(입주민 화면과 같은 자릿수)
function itemHtml(i) {
  const mt = METER[i.meter], qty = (x) => `<span class="nb">${num(x, 1)}${mt.unit}</span>`;
  const what = i.type === 'data_error' ? '고지서 검침값 확인 필요' : `${mt.label}가 계산보다 ${qty(Math.abs(i.excess))} ${i.excess < 0 ? '적어요' : '많아요'}`;
  return `<div class="item"><div>
      <p class="src"><span class="nb">${nums(esc(i.label))} 고지서 · ${mt.label}</span>${i.fromResident ? ' <span class="badge">입주민 앱에서 접수</span>' : ''}${i.recent ? ' <span class="badge">방금 접수</span>' : ''}</p>
      <p class="what">${what}</p>
      <p class="basis">고지서 ${qty(i.actual)} · 계산 ${qty(i.sim)}</p>
      <p class="est">트윈 추정 · 현장 확인 필요</p>
    </div>${i.won > 0 ? `<p class="amt">한 달 더 나간 요금 <b class="num">${Math.round(i.won).toLocaleString('ko-KR')}원</b></p>` : ''}</div>`;
}

function listHtml(v, failed) {
  if (!v.groups.length) {
    return failed ? '<p class="state"><i class="ico x" aria-hidden="true">×</i><span>점검 요청을 불러오지 못했어요. 위의 "다시 시도"를 눌러 주세요.</span></p>'
      : '<p class="wait">접수된 점검 요청이 없어요. 입주민이 점검을 접수하면 이곳에 원인별로 모여요.</p>';
  }
  const seen = new Set(); // 격자 칸이 가리킬 행: 한 세대가 두 묶음에 있으면 먼저 나오는 행
  const row = (r) => {
    const first = !seen.has(r.unit);
    seen.add(r.unit);
    return `<li class="row"${first ? ` id="r-${r.unit}"` : ''}><p class="unit">${nums(r.label)}</p><div class="items">${r.items.map(itemHtml).join('')}</div></li>`;
  };
  return (failed ? '<p class="note">계산에 실패해 입주민 앱에서 접수한 건만 보여요</p>' : '') + v.groups.map((g) => `<section class="grp" aria-labelledby="g-${g.type}">
    <div class="gtop"><div class="ghead"><h3 id="g-${g.type}">${g.name}</h3><p>${g.meters.map((m) => METER[m].label).join('·')} · ${num(g.count)}건</p></div>
      ${g.line === null ? '' : `<p class="obs">접수된 ${num(g.count)}건이 모두 ${num(g.line)}호 라인에 있어요.</p>`}</div>
    <ol>${g.rows.map(row).join('')}</ol></section>`).join('');
}

// 숫자·건수 줄·격자·목록을 한 번에 그린다(절반만 보이는 순간이 없다)
function draw(v) {
  const failed = !v.summary;
  $('sums').innerHTML = failed ? FAIL : sumsHtml(v.summary);
  $('retry')?.addEventListener('click', () => location.reload());
  $('reqline').innerHTML = failed && !v.requests ? '점검 요청을 세지 못했어요'
    : `<strong>${v.requests ? ICO : ''}<span>점검 요청 ${num(v.requests)}건</span></strong>${v.requests ? `<span>접수 세대 ${num(v.units)}곳</span>` : ''}`;
  $('sectSub').innerHTML = `${nums(DONG)} · ${num(v.grid.floors)}층 · 층마다 ${num(v.grid.per)}호`;
  $('sect').innerHTML = gridHtml(v.grid);
  $('list').innerHTML = listHtml(v, failed);
  $('resNote').hidden = !v.fromResident;
  $('main').removeAttribute('aria-busy');
}

// 띠·제목·정지 문구가 먼저 그려진 뒤에 계산을 시작한다(runBuilding은 몇 초 동안 화면을 붙잡는다)
requestAnimationFrame(() => setTimeout(async () => draw(buildView(units, await compute(), readRecords()))));
