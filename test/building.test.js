import { test } from 'node:test';
import assert from 'node:assert/strict';
import { building, listUnits, unitById, envelope, deriveUnit, planGeometry } from '../src/building.js';
import { runBuilding, aggregate } from '../src/complex.js';
import { runScenario, params } from '../src/scenario.js';

// 예시 평면(59A)으로 고정한 건물: 손계산 테스트용 (기본 건물은 IFC 세대)
const b59 = { ...building, building: { ...building.building, template: '59A', floors: 10, groundFloor: 'pilotis', absentUnits: [] } }; // 10층 × 4호 판상형, 1층 필로티
const u59 = (id) => unitById(id, b59);
const area = (s, kind, side) => s.filter((x) => x.kind === kind && (side === undefined || x.side === side)).reduce((t, x) => t + x.areaM2 * x.factor, 0);

test('건물 모델: IFC 배치(20층, 기준층 4호, 18~20층 2호) = 74세대, 호수 표기', () => {
  const us = listUnits();
  assert.equal(us.length, 17 * 4 + 3 * 2);
  assert.equal(unitById('5-2').label, '502호');
  assert.equal(unitById('10-4').label, '1004호');
  assert.equal(unitById('20-3').label, '2003호');
  assert.throws(() => unitById('21-1'));
  assert.throws(() => unitById('18-1'), '18층부터 1·2호 자리는 없다');
  assert.equal(listUnits(b59).length, 40, '직사각형 배치는 층 × 호');
});

test('외피(IFC 배치): 위층·옆 호가 없는 면이 외기가 된다', () => {
  assert.ok(area(envelope(unitById('17-1')), 'roof') > 0, '17층 1호 위(18층 1호)는 없으므로 지붕');
  assert.equal(area(envelope(unitById('17-3')), 'roof'), 0, '17층 3호 위에는 18층 3호가 있다');
  assert.ok(area(envelope(unitById('20-3')), 'roof') > 0);
  assert.ok(area(envelope(unitById('18-3')), 'wall', 'W') > 0, '18층 3호는 옆 2호가 없어 측벽 노출');
  assert.equal(area(envelope(unitById('5-3')), 'wall', 'W'), 0);
  assert.equal(area(envelope(unitById('1-2')), 'floor'), 0, '1층은 필로티가 아니다');
});

test('외피: 가운데 세대는 남·북만 외기, 끝 세대는 측벽, 최상층은 지붕, 1층(필로티)은 바닥이 더해진다', () => {
  const g = planGeometry(building.templates['59A']);
  assert.ok(Math.abs(g.area - 57.6) < 1e-9, '방 면적 합');
  const mid = envelope(u59('5-2'), b59), end = envelope(u59('5-1'), b59), top = envelope(u59('10-2'), b59), low = envelope(u59('1-2'), b59);
  assert.equal(area(mid, 'wall', 'W') + area(mid, 'wall', 'E'), 0, '세대 간 벽은 열손실 없음');
  assert.ok(Math.abs(area(end, 'wall', 'W') - 8 * 2.8) < 1e-9, '서쪽 끝 세대 측벽');
  assert.equal(area(top, 'roof'), g.area);
  assert.equal(area(low, 'floor'), g.area);
  assert.equal(area(mid, 'roof') + area(mid, 'floor'), 0);
  // 창: 남측 전면창 6.7 × 2.1, 북측 2.2 × 1.2
  assert.ok(Math.abs(area(mid, 'window', 'S') - 6.7 * 2.1) < 1e-9);
  assert.ok(Math.abs(area(mid, 'window', 'N') - 2.2 * 1.2) < 1e-9);
  assert.ok(Math.abs(area(mid, 'wall', 'S') - (7.2 * 2.8 - 6.7 * 2.1)) < 1e-9, '벽 면적 = 전체 − 창');
});

test('열 제원: 손계산과 일치하고, 가운데 < 끝 < 최상층 끝 세대 순으로 열손실이 크다', () => {
  const e = building.envelope, d = deriveUnit(u59('5-2'), b59);
  const walls = (7.2 * 2.8 - 6.7 * 2.1 + 7.2 * 2.8 - 2.2 * 1.2) * e.uW.wall, wins = (6.7 * 2.1 + 2.2 * 1.2) * e.uW.window;
  const hand = ((walls + wins) * (1 + e.thermalBridgeFactor) + e.airWhPerM3K * e.ach * 57.6 * 2.3) / 1000;
  assert.ok(Math.abs(d.uaKwPerK - hand) < 1e-12, `${d.uaKwPerK} vs ${hand}`);
  const ua = (id) => deriveUnit(u59(id), b59).uaKwPerK;
  assert.ok(ua('5-2') < ua('5-1') && ua('5-1') < ua('10-1'));
  const solar = 6.7 * 2.1 * e.shgc * e.frameFactor * e.balconyFactor.S * e.solarPeakKwPerM2.S + 2.2 * 1.2 * e.shgc * e.frameFactor * e.solarPeakKwPerM2.N;
  assert.ok(Math.abs(d.solarGainPeakKw - solar) < 1e-12);
});

test('열 제원: 세대 params 사본만 바뀌고 원본 params는 그대로, 시공 후 값은 기존 비율을 따른다', () => {
  const before = JSON.stringify(params);
  const d = deriveUnit(unitById('10-4'));
  assert.equal(JSON.stringify(params), before);
  assert.equal(d.params.unit.design.uaKwPerK, d.uaKwPerK);
  assert.equal(d.params.weather.solarGainPeakKw, d.solarGainPeakKw);
  const r = params.unit.asBuilt.uaKwPerK / params.unit.design.uaKwPerK;
  assert.ok(Math.abs(d.params.unit.asBuilt.uaKwPerK - d.uaKwPerK * r) < 1e-12);
  // 같은 세대·시드에서 열손실이 큰 세대가 가스를 더 쓴다
  const gas = (id) => runScenario({ householdId: 'couple2', seed: 1 }, deriveUnit(unitById(id)).params).months[0].meters.gas.actual;
  assert.ok(gas('10-4') > gas('5-2'));
});

test('동 시뮬레이션: 재현되고, 세대들은 같은 날씨를 겪으며, 주입한 대기전력 이상 세대에서 경보가 난다', () => {
  const r = runBuilding();
  assert.deepEqual(r.aggregate, runBuilding().aggregate);
  assert.equal(r.units.length, 74);
  const a = runScenario({ householdId: 'couple2', seed: 5, weatherSeed: 1 }), b = runScenario({ householdId: 'couple2', seed: 9, weatherSeed: 1 });
  assert.equal(a.months[0].summary.meanTempC, b.months[0].summary.meanTempC, 'weatherSeed가 같으면 날씨가 같다');
  const waste = r.units.find((u) => u.anomaly?.type === 'waste');
  assert.ok(waste.months.some((m) => m.month >= waste.anomaly.startMonth && m.flagged.includes('elec')));
  assert.ok(r.aggregate.prescribedUnits > 0);
});

test('동 합산: 절감은 더하고 범위는 √Σ범위²', () => {
  const units = runBuilding().units;
  const m = aggregate(units).byMonth[0], rx = units.filter((u) => u.prescribed);
  assert.equal(m.n, rx.length);
  assert.equal(m.measured, rx.reduce((s, u) => s + u.months[m.month].verify.measured, 0));
  assert.equal(m.band, Math.round(Math.hypot(...rx.map((u) => u.months[m.month].verify.band))));
  assert.ok(m.band / m.n < m.unitBandMean);
});

test('입주민 호실: ?unit=층-호를 쓰고, 없거나 잘못되면 데모 세대', async () => {
  const { unitFromQuery } = await import('../src/building.js');
  assert.equal(unitFromQuery('?unit=10-4').label, '1004호');
  assert.equal(unitFromQuery('').id, building.demoUnit);
  assert.equal(unitFromQuery('?unit=99-9').id, building.demoUnit);
});

test('IFC 세대: 추출 템플릿의 면적·창·외피로 열 제원이 나오고, 위치별 순서가 맞다', () => {
  const t = building.templates.IFC, e = building.envelope;
  assert.equal(building.building.template, 'IFC');
  assert.ok(t.areaM2 > 100 && t.areaM2 < t.grossAreaM2, '난방 면적 = 구조 슬래브 − 발코니');
  assert.equal(t.windows.length, 6);
  const mid = envelope(unitById('5-2'));
  // 가운데 세대: 측면(y0·y1)은 세대 간 벽, 창은 앞·뒷면에만
  assert.equal(area(mid, 'wall', 'W') + area(mid, 'wall', 'E'), 0);
  const winS = t.windows.filter((w) => t.sides[w.side] === 'S').reduce((s, w) => s + w.widthM * (w.headM - w.sillM), 0);
  assert.ok(Math.abs(area(mid, 'window', 'S') - winS) < 1e-9);
  const sKey = Object.keys(t.sides).find((k) => t.sides[k] === 'S');
  assert.ok(Math.abs(area(mid, 'wall', 'S') - (t.facade[sKey] * t.storyHeightM - winS)) < 1e-9, '앞면 벽 = 외곽선 길이 × 층고 − 창');
  const d = deriveUnit(unitById('5-2'));
  const vent = e.airWhPerM3K * e.ach * t.areaM2 * t.clearHeightM;
  assert.ok(Math.abs(d.breakdownW.vent - vent) < 1e-9);
  const ua = (id) => deriveUnit(unitById(id)).uaKwPerK;
  assert.ok(ua('5-2') < ua('5-1') && ua('5-1') < ua('17-1'));
});

test('3D 배치: 두 평면 모두 기기 11개 자리가 있고, 창은 실제 벽에, 추가 기기 자리는 있는 방에', async () => {
  const { layoutFor, planFor } = await import('../web/layouts.js');
  const ids = [...params.devices.list.map((d) => d.id), 'away'];
  for (const id of ['59A', 'IFC']) {
    const t = building.templates[id], L = layoutFor(id, t), P = planFor(t);
    assert.deepEqual(ids.filter((d) => !L.place[d]), [], `${id} 빠진 기기`);
    assert.ok(P.windows.every((w) => P.walls.some((x) => x.join() === w.wall.join())), `${id} 창이 벽에 붙음`);
    assert.ok(Object.keys(L.slots).every((r) => L.rooms.some((x) => x.id === r)), `${id} 추가 기기 자리`);
  }
  assert.equal(building.building.viewTemplate, 'IFC');
  assert.equal(planFor(building.templates.IFC).windows.length, building.templates.IFC.windows.length, 'IFC 3D 창 수 = 열 계산 창 수');
});
