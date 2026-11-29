import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { building, listUnits } from '../src/building.js';
import { runBuilding } from '../src/complex.js';
import { params } from '../src/scenario.js';
import { AS_KEY, METER, KINDS, makeRecord, parseRecords, addRecord } from '../web/as-record.js';
import { CAUSE, buildView, summarize, scenarioRequests, mergeRequests, groupRequests, gridRows } from '../web/ops-core.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const units = listUnits(), ids = units.map((u) => u.id);
const ops = building.opsScenario, LAST = ops.months - 1;
const result = runBuilding({ scenario: ops });
const meterOf = (id, m, month = LAST) => result.units.find((u) => u.id === id).months[month].meters[m];
const items = (view) => view.groups.flatMap((g) => g.rows.flatMap((r) => r.items));
// 입주민이 접수한 기록(접수 시점 숫자는 입주민 화면의 값이라 runBuilding 값과 다르다)
const rec = (unit, month, meter, type, actual, sim, lossWon) => makeRecord({ unit, month, label: `${2024 + Math.floor(month / 12)}년 ${(month % 12) + 1}월`, meter, r: { type, actual, sim, lossWon } });
const store = (...recs) => recs.reduce(addRecord, []);

test('운영 화면 시나리오: 넣은 이상 5세대가 모두 마지막 달에 경보가 나고, 그 밖의 세대는 경보가 없다 (demoScenario는 그대로)', () => {
  assert.deepEqual(building.demoScenario.anomalies, [{ unit: '7-4', type: 'boiler', startMonth: 13 }, { unit: '9-1', type: 'waste', startMonth: 15 }]);
  const { seed, months, prescribe } = building.demoScenario;
  assert.deepEqual([ops.seed, ops.months, ops.prescribe], [seed, months, prescribe]);
  const allowed = Object.fromEntries(Object.values(params.evaluation.anomalies).map((a) => [a.type, a]));
  for (const a of ops.anomalies) {
    assert.ok(ids.includes(a.unit) && allowed[a.type].startMonths.includes(a.startMonth), `${a.unit} ${a.type} ${a.startMonth}`);
    assert.equal(meterOf(a.unit, allowed[a.type].meter).status, 'alert', `${a.unit} 마지막 달 경보`);
  }
  const reqs = scenarioRequests(result);
  assert.deepEqual(reqs.map((r) => r.unit).sort(), ops.anomalies.map((a) => a.unit).sort());
  assert.equal(reqs.length, 5);
  // 같은 호 라인 반복: 보일러 3세대가 모두 4호
  assert.deepEqual(ops.anomalies.filter((a) => a.type === 'boiler').map((a) => a.unit.split('-')[1]), ['4', '4', '4']);
});

test('운영 화면 목록: 사용량·금액·고지서량·계산량이 같은 세대·같은 달 runBuilding 값과 같다', () => {
  const view = buildView(units, result, []);
  assert.equal(items(view).length, 5);
  for (const i of items(view)) {
    const r = meterOf(i.unit, i.meter);
    assert.equal(i.month, LAST);
    assert.equal(i.label, '2025년 12월');
    assert.deepEqual([i.type, i.actual, i.sim, i.excess, i.won], [r.type, r.actual, r.sim, r.actual - r.sim, r.lossWon], i.unit);
    assert.equal(i.excessUnit, METER[i.meter].unit);
    assert.ok(i.won > 0 && i.excess > 0 && !i.fromResident && !i.recent);
  }
  // 고정값(시드 1): 704호 가스가 계산보다 43.2 m³ 많고 한 달 47,512원
  const u704 = items(view).find((i) => i.unit === '7-4');
  assert.deepEqual([u704.actual.toFixed(1), u704.sim.toFixed(1), u704.excess.toFixed(1), u704.won], ['227.0', '183.8', '43.2', 47512]);
});

test('운영 화면 합산 숫자 3개: runBuilding 결과에서 직접 센 값과 같고, 다시 돌려도 같은 숫자다', () => {
  const s = summarize(result), months = result.units.map((u) => u.months[LAST]);
  const median = (a) => { const x = [...a].sort((p, q) => p - q); return (x[Math.floor((x.length - 1) / 2)] + x[Math.ceil((x.length - 1) / 2)]) / 2; };
  assert.equal(s.total, 74);
  assert.equal(s.month, 23);
  assert.equal(s.label, '2025년 12월');
  for (const m of ['elec', 'gas']) {
    assert.equal(s.diff[m].within, months.filter((mo) => mo.meters[m].status === 'normal').length, `${m} 오차 범위 안`);
    assert.ok(Math.abs(s.diff[m].median - median(months.map((mo) => Math.abs(mo.meters[m].actual / mo.meters[m].sim - 1)))) < 1e-12, `${m} 가운데 값`);
  }
  const rx = result.units.filter((u) => u.prescribed);
  assert.equal(s.prescribed, rx.length);
  assert.equal(s.saved.units, rx.length);
  assert.equal(s.saved.won, rx.reduce((sum, u) => sum + u.months[LAST].verify.measured, 0));
  assert.equal(s.saved.mean, Math.round(s.saved.won / rx.length));
  // 화면에 찍히는 값(시드 1)
  assert.deepEqual([s.diff.elec.within, s.diff.gas.within, s.prescribed, Math.round(s.saved.won), s.saved.mean], [72, 71, 32, 607949, 18998]);
  assert.deepEqual([(s.diff.elec.median * 100).toFixed(1), (s.diff.gas.median * 100).toFixed(1)], ['3.8', '0.5']);
  assert.deepEqual(buildView(units, runBuilding({ scenario: ops }), []), buildView(units, result, []), '같은 입력이면 같은 출력');
});

test('운영 화면 개인정보: 집계 결과에는 접수하지 않은 세대의 호실·사용량·원인·상태가 없다', () => {
  const view = buildView(units, result, store(rec('5-2', 15, 'elec', 'waste', 210, 150.5, 9000)));
  const asked = new Set(['7-4', '12-4', '17-4', '9-1', '5-3', '5-2']);
  const others = units.filter((u) => !asked.has(u.id));
  assert.equal(others.length, 68);
  // 집계 결과의 모든 글자 값과 열쇠를 훑는다
  const strings = [], keys = new Set();
  (function walk(x) {
    if (typeof x === 'string') strings.push(x);
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (!Array.isArray(x)) keys.add(k); walk(v); }
  })(view);
  for (const u of others) assert.ok(!strings.includes(u.id) && !strings.includes(u.label), `${u.label}이 결과에 있다`);
  assert.deepEqual([...new Set(strings.filter((x) => ids.includes(x)))].sort(), [...asked].sort(), '결과에 든 호실 id는 접수 세대뿐');
  // 격자: 접수하지 않은 세대의 칸은 내용이 없다(종류만). 접수 칸에는 호실 id와 이름만 있다
  const cells = view.grid.rows.flatMap((r) => r.cells);
  const empty = cells.filter((c) => c.kind === 'empty');
  assert.equal(empty.length, 68);
  for (const c of empty) assert.deepEqual(c, { kind: 'empty' });
  for (const c of cells.filter((x) => x.kind === 'request')) assert.deepEqual(Object.keys(c), ['kind', 'unit', 'label']);
  assert.equal(cells.filter((c) => c.kind === 'request').length, 6);
  // 합산 숫자는 세대별 목록을 싣지 않는다(숫자와 달 표기뿐). 가구 유형·처방 여부·열 제원 같은 세대 속성의 열쇠도 없다
  assert.ok(!JSON.stringify(view.summary).includes('['));
  for (const k of ['householdId', 'thermal', 'anomaly', 'months', 'status', 'lossWon', 'verify']) assert.ok(!keys.has(k), k);
});

test('접수 기록: 만들기 → 저장 → 읽기 왕복이 값을 바꾸지 않고, 깨진 저장값은 버린다', () => {
  assert.equal(AS_KEY, 'wattnow-as-requests');
  const r = { type: 'waste', actual: 222.04, sim: 151.41, lossWon: 11248 };
  const one = makeRecord({ unit: '9-1', month: 15, label: '2025년 4월', meter: 'elec', r });
  // 9항목: 호실, 달(번호·표기), 계량, 원인, 초과 사용량과 단위, 금액, 순번, 고지서량, 계산량
  assert.deepEqual(one, { unit: '9-1', month: 15, label: '2025년 4월', meter: 'elec', type: 'waste', excess: 222.04 - 151.41, excessUnit: 'kWh', won: 11248, actual: 222.04, sim: 151.41, seq: 0 });
  const list = addRecord([], one);
  assert.equal(list[0].seq, 1);
  assert.deepEqual(parseRecords(JSON.stringify(list), ids), list, '저장한 그대로 되읽는다');
  // 순번은 접수한 차례. 원본 목록은 바꾸지 않는다
  const two = addRecord(list, makeRecord({ unit: '5-2', month: 16, label: '2025년 5월', meter: 'elec', r }));
  assert.deepEqual(two.map((x) => [x.unit, x.seq]), [['9-1', 1], ['5-2', 2]]);
  assert.equal(list.length, 1);
  // 같은 호실·달·계량을 다시 접수하면 한 건으로 남고 새 숫자·새 순번이 된다
  const again = addRecord(two, makeRecord({ unit: '9-1', month: 15, label: '2025년 4월', meter: 'elec', r: { ...r, lossWon: 5 } }));
  assert.deepEqual(again.map((x) => [x.unit, x.seq, x.won]), [['5-2', 2, 11248], ['9-1', 3, 5]]);
  // 저장소가 비었거나(null) JSON이 아니거나 목록이 아니면 빈 목록
  for (const raw of [null, undefined, '', '{', 'null', '7', '{}', '"x"']) assert.deepEqual(parseRecords(raw, ids), [], String(raw));
  // 한 건이 틀리면 그 건만 버린다
  const good = list[0];
  const bad = { unit: '99-9', month: -1, label: 7, meter: 'water', type: 'ghost', excess: 'x', won: null, actual: Infinity, sim: '1', excessUnit: 'm³', seq: 0 };
  for (const [k, v] of Object.entries(bad)) assert.deepEqual(parseRecords(JSON.stringify([{ ...good, [k]: v }, good]), ids), [good], `${k} = ${JSON.stringify(v)}`);
  for (const k of Object.keys(good)) { const x = { ...good }; delete x[k]; assert.deepEqual(parseRecords(JSON.stringify([x, good]), ids), [good], `${k} 없음`); }
  assert.deepEqual(parseRecords(JSON.stringify([null, 3, 'a', [], good]), ids), [good]);
  assert.deepEqual(Object.keys(CAUSE), KINDS, '원인 종류마다 묶음 이름이 있다');
});

test('운영 화면 겹침: 같은 호실·달·계량은 한 건(입주민 접수 건의 숫자로), 달이 다르면 따로 센다', () => {
  const base = buildView(units, result, []);
  assert.deepEqual([base.requests, base.units, base.fromResident], [5, 5, 0]);
  // 704호 12월 가스를 입주민도 접수: 건수는 그대로 5건이고 숫자는 접수 시점 값(runBuilding 값이 아니다)
  const same = buildView(units, result, store(rec('7-4', LAST, 'gas', 'boiler', 200, 170.5, 30000)));
  assert.deepEqual([same.requests, same.units, same.fromResident], [5, 5, 1]);
  const i704 = items(same).filter((i) => i.unit === '7-4');
  assert.equal(i704.length, 1);
  assert.deepEqual([i704[0].actual, i704[0].sim, i704[0].excess, i704[0].won, i704[0].fromResident, i704[0].recent], [200, 170.5, 29.5, 30000, true, true]);
  assert.notEqual(i704[0].won, meterOf('7-4', 'gas').lossWon);
  // 같은 세대의 다른 달 고지서: 건수는 6건, 접수 세대는 5곳, 격자 칸은 하나, 같은 묶음의 한 행에 두 건(최근 접수가 위)
  const other = buildView(units, result, store(rec('7-4', 14, 'gas', 'boiler', 180, 150, 20000)));
  assert.deepEqual([other.requests, other.units, other.fromResident], [6, 5, 1]);
  const row = other.groups[0].rows[0];
  assert.deepEqual([other.groups[0].type, row.unit, row.items.map((i) => [i.month, i.label, i.fromResident])], ['boiler', '7-4', [[14, '2025년 3월', true], [LAST, '2025년 12월', false]]]);
  assert.equal(other.grid.rows.flatMap((r) => r.cells).filter((c) => c.unit === '7-4').length, 1);
  // 한 세대에 계량 2개: 격자 칸은 하나, 목록은 원인 묶음마다 행
  const two = buildView(units, result, store(rec('7-4', LAST, 'elec', 'waste', 300, 250, 8000)));
  assert.deepEqual([two.requests, two.units], [6, 5]);
  assert.deepEqual(two.groups.filter((g) => g.rows.some((r) => r.unit === '7-4')).map((g) => g.type).sort(), ['boiler', 'waste']);
  assert.equal(two.grid.rows.flatMap((r) => r.cells).filter((c) => c.unit === '7-4').length, 1);
  // 같은 묶음 안의 계량 2개(평소보다 적은 사용): 한 행에 두 건, 묶음 머리에 계량 둘
  const low = groupRequests(store(rec('3-1', 20, 'elec', 'below', 80, 120, 0), rec('3-1', 20, 'gas', 'below', 10, 30, 0)), units);
  assert.deepEqual([low.length, low[0].rows.length, low[0].rows[0].items.length, low[0].meters, low[0].count], [1, 1, 2, ['elec', 'gas'], 2]);
  assert.ok(low[0].rows[0].items.every((i) => i.excess < 0), '적게 나온 건은 음수');
  assert.equal(mergeRequests([], []).length, 0);
});

test('운영 화면 묶음과 정렬: 방금 접수한 건이 든 묶음이 맨 위, 그 밖은 건수 많은 순, 묶음 안은 순번 큰 순 다음 위층부터', () => {
  // 입주민 접수가 없으면: 보일러 3건(위층부터 1704·1204·704) → 대기전력 2건(901·503)
  const base = buildView(units, result, []);
  assert.deepEqual(base.groups.map((g) => [g.type, g.name, g.meters, g.count, g.rows.map((r) => r.label)]), [
    ['boiler', '보일러 효율 저하 의심', ['gas'], 3, ['1704호', '1204호', '704호']],
    ['waste', '대기전력 증가 의심', ['elec'], 2, ['901호', '503호']]]);
  // 같은 호 라인: 보일러 묶음은 모두 4호, 대기전력 묶음은 1호·3호라 관찰 줄이 없다
  assert.deepEqual(base.groups.map((g) => g.line), [4, null]);
  // 502호가 4월 고지서의 대기전력을 방금 접수: 건수가 적은 대기전력 묶음이 맨 위로 오고 그 안에서도 502호가 맨 위
  const view = buildView(units, result, store(rec('3-3', 14, 'elec', 'waste', 200, 160, 6000), rec('5-2', 15, 'elec', 'waste', 210, 150.5, 9000)));
  assert.deepEqual(view.groups.map((g) => [g.type, g.count, g.rows.map((r) => r.label)]), [['waste', 4, ['502호', '303호', '901호', '503호']], ['boiler', 3, ['1704호', '1204호', '704호']]]);
  assert.deepEqual(items(view).filter((i) => i.recent).map((i) => i.unit), ['5-2'], '방금 접수는 순번이 가장 큰 한 건');
  assert.deepEqual(items(view).filter((i) => i.fromResident).map((i) => i.unit), ['5-2', '3-3']);
  // 방금 접수한 묶음이 건수도 적을 때에도 맨 위(건수 순보다 먼저)
  const few = buildView(units, result, store(rec('5-2', 15, 'gas', 'gas_unexplained', 40, 30, 4000)));
  assert.deepEqual(few.groups.map((g) => [g.type, g.count]), [['gas_unexplained', 1], ['boiler', 3], ['waste', 2]]);
  // 세대가 하나뿐인 묶음은 건이 둘이어도 "같은 라인" 관찰을 하지 않는다
  assert.equal(groupRequests(store(rec('7-4', 14, 'gas', 'boiler', 180, 150, 1), rec('7-4', 15, 'gas', 'boiler', 180, 150, 1)), units)[0].line, null);
});

test('운영 화면 요청 0건과 계산 실패: 이상이 없으면 묶음이 비고 합산 숫자는 그대로 나온다. 계산에 실패하면 입주민 접수 건만 남는다', () => {
  const none = runBuilding({ scenario: { ...ops, anomalies: [] } });
  const view = buildView(units, none, []);
  assert.deepEqual([view.requests, view.units, view.fromResident, view.groups], [0, 0, 0, []]);
  assert.equal(view.grid.rows.flatMap((r) => r.cells).filter((c) => c.kind === 'request').length, 0);
  assert.deepEqual([view.summary.total, view.summary.diff.elec.within, view.summary.diff.gas.within, view.summary.prescribed], [74, 74, 74, 32]);
  // 계산 실패(result 없음): 합산 숫자와 시나리오 건이 빠지고 저장된 접수 건은 보인다
  const failed = buildView(units, null, store(rec('5-2', 15, 'elec', 'waste', 210, 150.5, 9000)));
  assert.deepEqual([failed.summary, failed.requests, failed.units, failed.groups.map((g) => g.rows.map((r) => r.label))], [null, 1, 1, [['502호']]]);
  assert.deepEqual([buildView(units, null, []).summary, buildView(units, null, []).requests], [null, 0]);
});

test('운영 화면 격자: 위층이 첫 줄이고, 세대가 없는 자리는 한 칸으로 묶이며, 줄마다 칸 수가 맞는다', () => {
  const g = gridRows(units, new Set(['17-4']));
  assert.deepEqual([g.floors, g.per, g.rows.length, g.rows[0].floor, g.rows.at(-1).floor], [20, 4, 20, 20, 1]);
  // 18~20층의 1·2호 자리: 20층 줄에 2칸 × 3줄짜리 한 칸, 19·18층 줄에는 3·4호 두 칸만
  assert.deepEqual(g.rows[0].cells, [{ kind: 'common', cols: 2, rows: 3 }, { kind: 'empty' }, { kind: 'empty' }]);
  assert.deepEqual([g.rows[1].cells.length, g.rows[2].cells.length, g.rows[3].cells.length], [2, 2, 4]);
  assert.deepEqual(g.rows[3].cells[3], { kind: 'request', unit: '17-4', label: '1704호' });
  const cells = g.rows.flatMap((r) => r.cells);
  assert.equal(cells.filter((c) => c.kind !== 'common').length, units.length, '세대마다 칸 하나');
  assert.equal(cells.reduce((s, c) => s + (c.kind === 'common' ? c.cols * c.rows : 1), 0), 20 * 4);
});

test('운영 화면 문구·토큰: 금지어와 원시 색이 없고, 추정 표기와 합성 데이터 표기가 있다', () => {
  const html = read('../web/ops.html'), js = read('../web/ops.js'), core = read('../web/ops-core.js');
  for (const [f, src] of [['ops.html', html], ['ops.js', js], ['ops-core.js', core], ['as-record.js', read('../web/as-record.js')]]) {
    const word = src.match(/하자|실시간|실측|연동|—/g);
    assert.equal(word, null, `${f}: ${word}`);
    // 색은 tokens.css의 의미 별칭만: hex·rgb·원시 램프 이름이 없다. 조작 요소 테두리 토큰은 조작 요소가 아닌 곳에 쓰지 않는다(지금은 쓰는 곳이 없다)
    const raw = src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|--(slate|paper|amber|verm)-|--border-field/g);
    assert.equal(raw, null, `${f}: ${raw}`);
  }
  assert.ok(html.includes('<span class="badge sim">합성 데이터와 모의 고지서</span>') && html.indexOf('합성 데이터와 모의 고지서') < html.indexOf('<main'), '합성 데이터 표기는 화면 맨 위 띠에 있다');
  assert.ok(html.includes('<link rel="stylesheet" href="/web/tokens.css">') && !/https?:\/\//.test(html + js), '토큰은 tokens.css, 외부 자원 없음');
  assert.equal(js.match(/트윈 추정 · 현장 확인 필요/g).length, 1, '건마다 같은 한 줄(itemHtml)');
  for (const part of ['계산하고 있어요. 몇 초 걸려요.', '점검 요청을 세고 있어요', '점검 요청을 불러오고 있어요', '접수하지 않은 세대는 합산값에만 들어가고, 세대별 정보는 보이지 않아요.']) assert.ok(html.includes(part), part);
  for (const part of ['접수된 점검 요청이 없어요. 입주민이 점검을 접수하면 이곳에 원인별로 모여요.', '숫자를 계산하지 못했어요. 다시 시도해 주세요.', '계산에 실패해 입주민 앱에서 접수한 건만 보여요', '계산은 트윈(집 모델로 계산한 사용량)으로 해요']) assert.ok(js.includes(part), part);
  // 움직임이 없다: 계산 중은 정지 문구(스피너·펄스 없음)
  assert.equal((html + js).match(/animation|transition|@keyframes/g), null);
  // 접수 칸의 누르는 크기는 줄 높이로 잡는다(덧씌운 영역 없음)
  assert.ok(/\.sect td\.rq a \{[^}]*min-height: var\(--target-min\)/.test(html) && html.includes('@media (pointer: coarse) { .sect td.rq a { min-height: 48px; } }') && !/\.sect[^{]*\{[^}]*position:/.test(html));
});

test('점검 요청 흐름의 연결: 입주민 데모가 접수 기록을 남기고 지우며, 진입 링크와 배포 점검 목록에 운영 화면이 있다', () => {
  const js = read('../web/resident.js');
  assert.ok(js.includes("import { AS_KEY, METER, makeRecord, parseRecords, addRecord } from './as-record.js';"));
  assert.ok(js.includes('b.addEventListener(\'click\', () => { requestAs(b.dataset.as); render(); })'), '접수 버튼이 기록을 남긴다');
  assert.ok(js.includes('localStorage.setItem(AS_KEY, JSON.stringify(addRecord(list, makeRecord({ unit: UNIT.id, month: mo.month, label: mo.label, meter, r: mo.meters[meter] }))))'));
  // 접수 표시를 지우는 곳(처음부터 다시 보기, 발표자 설정 바꾸기)은 모두 접수 기록도 함께 지운다
  assert.equal(js.match(/asRequested\.clear\(\)/g).length, 1);
  assert.equal(js.match(/clearAs\(\)/g).length, 3);
  assert.ok(js.includes('localStorage.removeItem(AS_KEY)') && js.includes('as: [...asRequested]'), '탭 안의 이어 보기는 그대로');
  const b2b = read('../web/b2b.html');
  // 2026-11-29 개정: 건설사 랜딩은 운영 화면이 중심이다. 첫 화면 버튼이 운영 화면으로 가고, 입주민 화면 링크는 한 곳, 계기판은 없다
  assert.ok(b2b.includes('<a class="btn ghost" href="/web/ops.html">운영 화면 데모 보기 (데모)</a>'), '첫 화면 두 번째 버튼');
  assert.equal(b2b.match(/href="\/web\/resident\.html"/g).length, 1, '입주민 화면 링크는 한 곳');
  assert.ok(!b2b.includes('dash.js') && !b2b.includes('id="dash"') && b2b.includes('id="ops"'), '계기판 대신 운영 화면 구획');
  for (const f of ['../web/resident.html', '../web/resident.js', '../web/nav.js', '../web/b2c.html', '../web/entry.html']) assert.ok(!read(f).includes('/web/ops.html'), `${f}에는 운영 화면 링크가 없다`);
  assert.ok(read('../build-pages.js').includes("'web/ops.html'"));
});
