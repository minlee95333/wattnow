import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWeather, DAYS_IN_MONTH, WEATHER_SOURCE } from '../src/weather.js';
import { runScenario, params } from '../src/scenario.js';

const observed = JSON.parse(readFileSync(new URL('../data/weather-seoul.json', import.meta.url), 'utf8'));
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

test('관측 자료: 기상청 서울 24개월(2024-01~2025-12), 달마다 달력 날수만큼 있고 최저 ≤ 평균 ≤ 최고', () => {
  assert.equal(observed.station, 108);
  assert.deepEqual([observed.months[0].ym, observed.months.at(-1).ym, observed.months.length], ['2024-01', '2025-12', 24]);
  assert.equal(WEATHER_SOURCE, '기상청 서울 관측 2024-01~2025-12');
  for (const m of observed.months) {
    const [y, mo] = m.ym.split('-').map(Number);
    assert.equal(m.mean.length, new Date(y, mo, 0).getDate(), m.ym);
    assert.ok(m.mean.every((t, d) => m.min[d] <= t && t <= m.max[d]), m.ym);
    assert.equal(m.rh.length, m.mean.length, `${m.ym} 습도 날수`);
    assert.ok(m.rh.every((v) => v > 0 && v <= 100), `${m.ym} 습도 범위`);
  }
  // 상대습도도 받은 값 그대로: 2024-01-01 서울 평균 83.4%
  assert.equal(observed.months[0].rh[0], 83.4);
  // 받은 값 그대로인지 한 점 확인: 2024-01-01 서울 평균 3.3, 최고 7.3, 최저 -0.3℃
  assert.deepEqual([observed.months[0].mean[0], observed.months[0].max[0], observed.months[0].min[0]], [3.3, 7.3, -0.3]);
});

test('날씨: 시간별 기온의 하루 평균이 관측 평균과 같고, 15시에 가장 높으며, 하루 폭이 관측 일교차와 같다', () => {
  const w = makeWeather(params, 24);
  assert.equal(w.length, 24);
  w.forEach((month, m) => {
    assert.equal(month.length, DAYS_IN_MONTH[m % 12], `${observed.months[m].ym} 날수`);
    month.forEach((day, d) => {
      const o = observed.months[m];
      assert.ok(Math.abs(mean(day) - o.mean[d]) < 1e-9);
      assert.equal(day.indexOf(Math.max(...day)), 15);
      assert.ok(Math.abs(Math.max(...day) - Math.min(...day) - (o.max[d] - o.min[d])) < 1e-9);
      // 하루 배열에 그날 습기가 붙는다: 상대습도는 관측값, 습도비는 양수
      assert.equal(day.rh, o.rh[d]);
      assert.ok(day.w > 0 && day.w < 30, `${o.ym} ${d + 1}일 습도비 ${day.w}`);
    });
  });
  // 윤년 2월은 28일까지만 쓴다(알려진 한계)
  assert.equal(observed.months[1].mean.length, 29);
  assert.equal(w[1].length, 28);
});

test('날씨: 시드와 무관하고, 자료보다 긴 기간은 처음부터 되풀이하며, 실제 해별 차이가 들어 있다', () => {
  assert.deepEqual(makeWeather(params, 2), makeWeather(params, 2));
  const long = makeWeather(params, 26);
  assert.deepEqual(long[24], long[0]);
  const months = runScenario({ householdId: 'couple2', seed: 1 }).months;
  assert.deepEqual(months.map((m) => m.dailyTempC), runScenario({ householdId: 'couple2', seed: 7 }).months.map((m) => m.dailyTempC));
  // 2024년 2월(월 1)은 2025년 2월(월 13)보다 따뜻했다: 가상 날씨에는 없던 해별 차이
  assert.ok(months[1].summary.meanTempC - months[13].summary.meanTempC > 3);
  // 추웠던 2025년 2월에 같은 집이 가스를 더 썼다
  assert.ok(months[13].meters.gas.actual > months[1].meters.gas.actual);
});

test('달 이름: "N년차"가 아니라 관측 자료의 실제 연도로 적는다', async () => {
  const { monthLabel } = await import('../src/weather.js');
  assert.deepEqual([monthLabel(0), monthLabel(11), monthLabel(12), monthLabel(16), monthLabel(23)], ['2024년 1월', '2024년 12월', '2025년 1월', '2025년 5월', '2025년 12월']);
  const months = runScenario({ householdId: 'couple2', seed: 1 }).months;
  assert.deepEqual(months.map((m) => m.label), Array.from({ length: 24 }, (_, i) => monthLabel(i)));
  assert.ok(months.every((m) => !m.label.includes('년차')));
  // 달 이름의 연·월이 그 달 날씨 자료의 연·월과 같다
  months.forEach((m, i) => { const [y, mo] = observed.months[i].ym.split('-').map(Number); assert.equal(m.label, `${y}년 ${mo}월`); });
});
