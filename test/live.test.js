import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveTwin, solarGainKw } from '../src/live.js';
import { simulateMonth, sumDays } from '../src/twin.js';
import { makeActions } from '../src/actions.js';
import { makeWeather } from '../src/weather.js';
import { makeRng } from '../src/rng.js';
import { params } from '../src/scenario.js';

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const lights = params.devices.list.filter((d) => d.kind === 'light').map((d) => d.id);

test('실시간 트윈으로 하루를 돌리면 월간 트윈과 같은 사용량이 나온다 (두 트윈 일관성)', () => {
  // 겨울(1월, 세탁하는 날)과 습한 여름(8월, 냉방하는 날: 제습 부하 포함)을 모두 검증
  for (const [hid, mo] of [['couple2', 0], ['family4', 0], ['couple2', 7], ['family4', 7]]) {
    const hh = params.households[hid];
    const weather = makeWeather(params, 8);
    const days = makeActions(hh, weather, makeRng(12))[mo];
    const i = Math.max(0, days.findIndex((d) => (mo === 0 ? d.washer : d.hours.some((x) => x.cool !== null))));
    const day = days[i], temps = weather[mo][i];
    const Tin = mo === 7 ? 27 : 20; // 여름 날은 더운 집에서 시작해야 냉방이 돈다
    const live = createLiveTwin(params, hh, { Tin });
    day.hours.forEach((x, h) => {
      lights.forEach((id) => live.set(id, x.light));
      live.set('vent', x.vent);
      live.setAway(!x.occ);
      live.set('heating', x.heat !== null);
      if (x.heat !== null) live.setTemp('heating', x.heat);
      live.set('ac', x.cool !== null);
      if (x.cool !== null) live.setTemp('ac', x.cool);
      if (h === 8 && day.washer) live.set('washer', true);
      if (h === 20 && day.dish) live.set('dish', true);
      // 조리 이벤트는 0.5시간 사이클이라 한 시간에 하나씩 배치
      if (h >= 12 && h < 12 + day.cook) live.set('cooktop', true);
      live.step(1, temps[h], solarGainKw(params, h, 1), temps.w); // 월간 트윈도 같은 설계 일사·그날 습도비를 쓴다
    });
    const m = sumDays(simulateMonth(hh, [day], [temps], params, { Tin }).days);
    if (mo === 7) assert.ok(m.elec.seasonal > 0 && temps.w > 15, `${hid} 8월은 습하고 냉방한 날: 냉방 ${m.elec.seasonal} kWh, 습도비 ${temps.w}`);
    close(live.state.totals.elec, m.elec.base + m.elec.seasonal, `${hid} 전기`);
    close(live.state.totals.gas, m.gas.base + m.gas.seasonal, `${hid} 가스`);
    assert.deepEqual(Object.keys(live.state.totals), ['elec', 'gas'], '수도는 범위에서 뺐다');
  }
});

test('조명 4개 2시간 = appliance.lightKw × 2 kWh, 끄면 더 쌓이지 않는다', () => {
  const live = createLiveTwin(params, params.households.couple2);
  lights.forEach((id) => live.set(id, true));
  for (let i = 0; i < 24; i++) live.step(1 / 12, 0);
  lights.forEach((id) => live.set(id, false));
  live.step(1, 0);
  const sum = lights.reduce((s, id) => s + live.state.elecByDevice[id], 0);
  close(sum, params.appliance.lightKw * 2, '조명 kWh');
});

test('세탁기 사이클은 작은 스텝으로 돌려도 1회분 에너지만 쓰고 자동으로 꺼진다', () => {
  const live = createLiveTwin(params, params.households.couple2);
  live.set('washer', true);
  for (let i = 0; i < 30; i++) live.step(0.07, 10);
  close(live.state.elecByDevice.washer, params.appliance.washerKwh, '세탁기 kWh');
  assert.equal(live.state.on.washer, false);
  assert.ok(live.state.log.some((e) => e.id === 'washer' && e.auto));
});

const heatFor = (hours, opts = {}) => {
  const live = createLiveTwin(params, params.households.couple2);
  live.set('heating', true);
  if (opts.heater) live.set(live.addDevice({ id: 'heater', label: '전기히터', kw: 1.5 }).id, true);
  for (let i = 0; i < hours * 12; i++) live.step(1 / 12, -5, opts.solarKw ?? 0);
  return live.state;
};

test('일사(맑은 날)가 있으면 같은 기온에서 난방 가스가 줄어든다', () => {
  assert.ok(heatFor(6, { solarKw: 0.5 }).totals.gas < heatFor(6).totals.gas);
});

test('추가한 전기히터는 전기를 쓰고 그만큼 보일러 가스를 줄인다', () => {
  const base = heatFor(6), withHeater = heatFor(6, { heater: true });
  close(withHeater.elecByDevice.heater, 1.5 * 6, '히터 kWh');
  assert.ok(withHeater.gasByDevice.heating < base.gasByDevice.heating);
});

test('추가 기기: 켜면 소비전력, 끄면 대기전력, 자동 꺼짐, 삭제 후에는 소비 없음', () => {
  const live = createLiveTwin(params, params.households.couple2);
  live.addDevice({ id: 'tv', label: 'TV', kw: 0.12, standbyKw: 0.001 });
  live.addDevice({ id: 'mw', label: '전자레인지', kw: 1.0, autoOffHours: 0.1 });
  live.set('tv', true);
  live.set('mw', true);
  for (let i = 0; i < 12; i++) live.step(1 / 12, 10); // 1시간
  live.set('tv', false);
  live.step(1, 10); // TV 대기 1시간
  close(live.state.elecByDevice.tv, 0.12 + 0.001, 'TV kWh');
  close(live.state.elecByDevice.mw, 0.1, '전자레인지 kWh');
  assert.equal(live.state.on.mw, false);
  live.removeDevice('tv');
  live.step(1, 10);
  close(live.state.elecByDevice.tv, 0.121, '삭제 후 TV kWh 그대로');
  assert.ok(!live.devices.some((d) => d.id === 'tv'));
  assert.ok(params.devices.list.every((d) => !d.custom), 'params 원본은 그대로');
});

test('추가 기기 입력 검증: 중복 id·0W·과대 전력·대기>소비·빈 이름 거부, 기본 기기 삭제 불가', () => {
  const live = createLiveTwin(params, params.households.couple2);
  assert.throws(() => live.addDevice({ id: 'vent', label: 'x', kw: 0.1 }));
  assert.throws(() => live.addDevice({ id: 'a', label: 'x', kw: 0 }));
  assert.throws(() => live.addDevice({ id: 'b', label: 'x', kw: 50 }));
  assert.throws(() => live.addDevice({ id: 'c', label: 'x', kw: 0.1, standbyKw: 0.2 }));
  assert.throws(() => live.addDevice({ id: 'd', label: '  ', kw: 0.1 }));
  assert.throws(() => live.addDevice({ id: 'e', label: 'x', kw: Number('abc') }));
  assert.throws(() => live.removeDevice('washer'));
});

test('외출 모드는 미연동 생활 부하(misc)를 멈추고, 없는 기기는 거부한다', () => {
  const live = createLiveTwin(params, params.households.couple2);
  live.setAway(true);
  live.step(1, 10);
  assert.equal(live.state.elecByDevice.misc, 0);
  assert.throws(() => live.set('nope', true));
});
