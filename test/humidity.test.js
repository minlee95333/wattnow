import { test } from 'node:test';
import assert from 'node:assert/strict';
import { humidityRatio, relHumidity, discomfort, roomHumidity, latentKw } from '../src/thermal.js';
import { simulateMonth, sumDays } from '../src/twin.js';
import { applyRx, coolCapC } from '../src/rewind.js';
import { runScenario, params } from '../src/scenario.js';

const hum = params.humidity, c = params.rewind.comfort, u = params.unit.design;
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) < tol, `${msg ?? ''} ${a} vs ${b}`);

test('습도 식: 습도비는 알려진 값과 맞고 상대습도와 서로 되돌려지며, 불쾌지수는 습할수록 높다', () => {
  close(humidityRatio(26, 50), 10.5, 0.2, '26℃ 50%'); // 습공기표: 약 10.5 g/kg
  close(humidityRatio(30, 80), 21.6, 0.4, '30℃ 80%');
  close(relHumidity(26, humidityRatio(26, 50)), 50, 1e-9);
  close(discomfort(28, 50), 75.7, 0.05, '28℃ 50%');
  assert.ok(discomfort(28, 80) > discomfort(28, 50));
});

test('냉방 중 실내 습도와 제습 부하: 바깥이 건조하면 0, 습하면 습도비 차이에 비례한다', () => {
  const dry = humidityRatio(28, 30), wet = humidityRatio(28, 80), target = humidityRatio(26, hum.indoorRhPct);
  assert.ok(dry < target);
  assert.equal(roomHumidity(26, dry, hum), dry, '건조하면 바깥 그대로');
  assert.equal(latentKw(u, 26, dry, hum), 0);
  close(roomHumidity(26, wet, hum), target + hum.carryover * (wet - target), 1e-12);
  close(latentKw(u, 26, wet, hum), u.latentKwPerGkg * (1 - hum.carryover) * (wet - target), 1e-12);
  assert.equal(latentKw({}, 26, wet, hum), 0, '계수가 없는 제원이면 0');
});

test('월간 트윈: 같은 기온이라도 습한 날 냉방 전기가 더 들고, 난방과 가스는 습도와 무관하다', () => {
  const hh = params.households.couple2;
  const hot = () => Array.from({ length: 24 }, (_, h) => 29 + 4 * Math.cos(((h - 15) * Math.PI) / 12));
  const cold = () => Array.from({ length: 24 }, () => 0);
  const dayAct = (cool, heat) => ({ washer: 0, dish: 0, cook: 0, hours: Array.from({ length: 24 }, () => ({ occ: true, heat, cool, light: false, vent: false })) });
  const run = (temps, w, act) => { const t = temps(); if (w !== null) t.w = w; return sumDays(simulateMonth(hh, [act], [t], params, { Tin: 26 }).days); };
  const none = run(hot, null, dayAct(26, null)), dry = run(hot, humidityRatio(29, 30), dayAct(26, null)), wet = run(hot, humidityRatio(29, 80), dayAct(26, null));
  assert.equal(dry.elec.seasonal, none.elec.seasonal, '건조한 날은 습도 없이 계산한 값과 같다');
  assert.ok(wet.elec.seasonal > 1.1 * dry.elec.seasonal, `습한 날 ${wet.elec.seasonal} vs 건조한 날 ${dry.elec.seasonal}`);
  assert.equal(wet.elec.base, dry.elec.base, '냉방 외 전기는 그대로');
  const winterDry = run(cold, humidityRatio(0, 30), dayAct(null, 22)), winterWet = run(cold, humidityRatio(0, 90), dayAct(null, 22));
  assert.deepEqual(winterWet, winterDry, '난방 달은 습도가 달라도 같다');
});

test('처방의 냉방 상한: 건조한 날은 온도 한계 그대로, 습할수록 낮아지고, 원래 설정보다 내리지는 않는다', () => {
  assert.equal(coolCapC(c, undefined, hum), c.coolMaxC, '습도 정보가 없으면 온도 한계');
  assert.equal(coolCapC(c, humidityRatio(28, 40), hum), c.coolMaxC);
  const humid = coolCapC(c, humidityRatio(28, 75), hum), very = coolCapC(c, humidityRatio(30, 85), hum);
  assert.ok(humid < c.coolMaxC && very < humid, `${humid}, ${very}`);
  assert.equal(humid * 2, Math.round(humid * 2), '0.5℃ 단위');
  // 그 상한에서 실내 불쾌지수는 "습도 50%의 28℃"를 넘지 않고, 0.5℃만 올려도 넘는다
  const di = (t, w) => discomfort(t, relHumidity(t, roomHumidity(t, w, hum)));
  const w = humidityRatio(28, 75), limit = discomfort(c.coolMaxC, hum.indoorRhPct);
  assert.ok(di(humid, w) <= limit && di(humid + 0.5, w) > limit);
  // 처방 적용: 26℃에 2℃ 올리기 → 건조한 날 28℃, 습한 날은 상한까지만, 아주 습해도 원래 26℃ 아래로는 안 내림
  const rx = params.rewind.candidates.find((x) => x.id === 'cool+2');
  const act = { washer: 0, dish: 0, cook: 0, hours: [{ occ: true, heat: null, cool: 26, light: false, vent: false }] };
  const at = (wOut) => { const day = [29]; day.w = wOut; return applyRx([act], [rx], c, [day], hum)[0].hours[0].cool; };
  assert.equal(at(humidityRatio(28, 40)), 28);
  assert.equal(at(w), humid);
  assert.equal(at(humidityRatio(32, 95)), 26);
  assert.equal(applyRx([act], [rx], c)[0].hours[0].cool, 28, '날씨를 안 주면 예전처럼 온도 한계만');
});

test('시나리오: 습한 여름 달의 냉방 처방에는 습도로 덜 올린 날 수가 붙고, 습기를 다 뺀다고 가정한 경우보다 절감이 작다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }).months;
  const jul = months[18]; // 2025년 7월(2025-07, 평균 습도 72%)
  assert.equal(jul.dailyRhPct.length, 31);
  assert.ok(jul.dailyRhPct.every((v) => v > 0 && v <= 100));
  const h = jul.rewind.humid;
  assert.ok(h.coolDays > 0 && h.limitedDays > 0 && h.limitedDays <= h.coolDays, JSON.stringify(h));
  assert.deepEqual(months[12].rewind.humid, { coolDays: 0, limitedDays: 0 }, '냉방이 없는 달은 0');
  // carryover 0 = 실내 습도를 목표(50%)까지 다 뺀다 → 상한이 28℃ 그대로라 냉방 처방 절감이 더 크다
  const allDry = runScenario({ householdId: 'couple2', seed: 1 }, { ...params, humidity: { ...hum, carryover: 0 } }).months[18];
  const won = (mo) => mo.rewind.options.filter((x) => x.kind === 'coolSet').reduce((s, x) => Math.max(s, x.won), 0);
  assert.ok(won(allDry) > won(jul), `${won(allDry)} vs ${won(jul)}`);
});
