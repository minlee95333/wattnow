import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calc, tierOf, feeParts, DEF, AXIS } from '../web/dash-core.js';
import { cost } from '../src/tariff.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const params = JSON.parse(read('../data/params.json'));
const ZERO = { month: 8, acHours: 0, acSetC: 26, dryerPerWeek: 0, heaterHours: 0, dishPerWeek: 0 };
const MAX = { month: 8, acHours: 12, acSetC: 18, dryerPerWeek: 14, heaterHours: 12, dishPerWeek: 14 };
const CASES = [DEF, ZERO, MAX, { ...DEF, month: 1 }, { ...DEF, month: 10, heaterHours: 8, dryerPerWeek: 6 }, { ...DEF, acSetC: 22 }];

test('계기판: 기기별 막대 합 = 월 kWh, 음수 막대 없음', () => {
  for (const i of CASES) {
    const r = calc(params, i);
    assert.ok(Math.abs(Object.values(r.bars).reduce((s, x) => s + x, 0) - r.kwh) < 1e-9);
    for (const [k, v] of Object.entries(r.bars)) assert.ok(v >= 0, `${k} ${v}`);
  }
});

test('계기판: 요금 분해 합 = tariff.cost', () => {
  for (const i of CASES) {
    const r = calc(params, i);
    assert.ok(Math.abs(feeParts(r.kwh, r.tiers).total - cost('elec', r.kwh, params.tariff, i.month - 1)) < 0.01);
    assert.equal(r.won, cost('elec', r.kwh, params.tariff, i.month - 1));
  }
});

test('계기판: 7·8월 경계 300/450, 그 외 200/400', () => {
  for (let m = 1; m <= 12; m++) {
    const b = calc(params, { ...ZERO, month: m }).tiers.map((x) => x.upToKwh);
    assert.deepEqual(b, m === 7 || m === 8 ? [300, 450, null] : [200, 400, null], `${m}월`);
  }
});

test('계기판: 입력이 모두 0이면 기본 생활만 남고 simulateMonth 기본 성분과 같다 (131.0 kWh, 16,630원)', () => {
  const r = calc(params, ZERO);
  assert.equal(r.bars.ac + r.bars.dryer + r.bars.heater + r.bars.dish, 0);
  assert.ok(Math.abs(r.bars.life + r.bars.fixed - r.simBase) < 1e-9);
  assert.equal(r.kwh.toFixed(1), '131.0');
  assert.equal(Math.round(r.won), 16630);
});

test('계기판: 최대 입력은 축(600)을 넘는 3구간, 같은 입력은 같은 숫자', () => {
  const r = calc(params, MAX);
  assert.equal(r.kwh.toFixed(1), '1187.7');
  assert.ok(r.kwh > AXIS);
  assert.equal(tierOf(r.kwh, r.tiers), 2);
  assert.equal(calc(params, MAX).won, r.won);
});

test('계기판: 경계값은 아래 구간, 에어컨을 덜 쓰면 요금이 오르지 않는다', () => {
  const t = calc(params, DEF).tiers;
  assert.equal(tierOf(300, t), 0);
  assert.equal(tierOf(300.1, t), 1);
  assert.ok(calc(params, { ...DEF, acHours: 5 }).won <= calc(params, DEF).won);
  assert.ok(calc(params, { ...DEF, acSetC: 28 }).won <= calc(params, DEF).won);
});

test('랜딩 문구: 금지어(실시간·실측·연동)와 줄표가 없다', () => {
  for (const f of ['../web/b2c.html', '../web/b2b.html', '../web/dash.js']) {
    const hit = read(f).match(/실시간|실측|연동|—/g);
    assert.equal(hit, null, `${f}: ${hit}`);
  }
});
