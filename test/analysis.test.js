import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyTrendChart, monthVerdict, monthChart, rewindFlow, tempChart } from '../web/analysis-core.js';
import { runScenario, params } from '../src/scenario.js';

// 대기전력 증가(전기)를 2025년 1월부터 넣은 24개월
const wasteMonths = () => {
  const a = params.evaluation.anomalies.standby;
  return runScenario({ householdId: 'couple2', seed: 1, anomaly: { type: a.type, startMonth: 12, size: a.size } }, params).months;
};

test('홈 꺾은선은 작은 일별 차이도 전체 높이로 보여 주고 일정한 사용량은 수평으로 그린다', () => {
  const chart = (cumulative) => dailyTrendChart({ daily: { elec: cumulative } }, 'elec', { label: '전기', unit: 'kWh' });
  const points = (svg) => svg.match(/<polyline points="([^"]+)"/)[1].split(' ').map((p) => p.split(',').map(Number));
  const svg = chart([99.9, 199.9, 299.85, 399.75]);
  const [[, low], [, high], [, mid], [lastDay, end]] = points(svg);
  assert.ok(low - high >= 50);
  assert.equal(mid, (low + high) / 2);
  assert.equal(end, low);
  assert.equal(lastDay, 3.5);
  assert.match(svg, /2일 · 100\.00 kWh/);
  assert.doesNotMatch(svg, /<(?:line|text)\b/);
  for (const flat of [[0, 0, 0], [0.1, 0.2, 0.3]]) assert.deepEqual(points(chart(flat)).map(([, y]) => y), [28, 28, 28]);
});

test('한 달 판정 한 줄: 이상 신호가 있으면 그것, 전부 학습 중이면 학습, 일부만 학습이면 정상(부분)', () => {
  const n = { status: 'normal', type: null }, l = { status: 'learning', type: null };
  assert.deepEqual(monthVerdict({ elec: n, gas: n }), { kind: 'ok', partial: false });
  assert.deepEqual(monthVerdict({ elec: n, gas: l }), { kind: 'ok', partial: true });
  assert.deepEqual(monthVerdict({ elec: l, gas: l }), { kind: 'learning' });
  assert.deepEqual(monthVerdict({ elec: { status: 'alert', type: 'waste' }, gas: l }), { kind: 'flag', items: [['elec', 'waste']] });
});

test('한 달 판정이 실제 시나리오 결과와 맞는다: 정상 세대의 첫 달은 학습, 대기전력 증가를 넣으면 전기 이상 신호가 나온다', () => {
  assert.equal(monthVerdict(runScenario({ householdId: 'couple2', seed: 1 }, params).months[0].meters).kind, 'learning');
  const flags = wasteMonths().map((mo) => monthVerdict(mo.meters)).filter((v) => v.kind === 'flag');
  assert.ok(flags.some((v) => v.items.some(([m]) => m === 'elec')), '전기 이상 신호');
});

test('한 달 차트: 하루 사용량 막대만 그리고(누적 선 없음), 고지서는 위 한 줄에 한 달 합계로 적으며 경보 달은 표시한다', () => {
  const months = wasteMonths();
  const opt = { label: '전기', unit: 'kWh' };
  const normal = monthChart(months[6], 'elec', opt);
  assert.ok(!normal.includes('<polyline'), '누적 선은 그리지 않는다');
  // 하루 사용량 막대: 날마다 하나, 툴팁 값의 합이 월 누적과 맞는다(소수 1자리 반올림 오차 안)
  const bars = [...normal.matchAll(/data-role="day"[^>]*><title>\d+일 ([\d.]+) /g)].map((m) => Number(m[1]));
  assert.equal(bars.length, months[6].daily.elec.length);
  assert.ok(Math.abs(bars.reduce((a, b) => a + b, 0) - months[6].daily.elec.at(-1)) < 0.05 * bars.length);
  // 막대 바닥은 0 눈금이고, 가장 높은 막대가 맨 위 눈금(하루 최대값)에 닿는다
  const rects = [...normal.matchAll(/data-role="day" x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const gridY = [...normal.matchAll(/<line x1="44" x2="[\d.]+" y1="([\d.]+)" y2="[\d.]+" stroke="var\(--grid\)"/g)].map((m) => Number(m[1])); // 눈금선 0, 절반, 최대
  const zeroY = Math.max(...gridY), topY = Math.min(...gridY);
  assert.equal(gridY.length, 3);
  assert.ok(rects.every(([y, h]) => Math.abs(y + h - zeroY) < 1e-9), '막대 바닥 = 0 눈금');
  assert.ok(Math.abs(Math.min(...rects.map(([y]) => y)) - topY) < 1e-6, '가장 높은 막대 = 맨 위 눈금');
  // 한 달 합계 줄: 트윈 계산과 고지서를 숫자로 적는다
  const r = months[6].meters.elec;
  const sum = (svg) => svg.match(/data-role="sum"[^>]*>(.*?)<\/text>/)[1];
  assert.ok(sum(normal).includes(`트윈 ${r.sim.toFixed(1)} kWh`) && sum(normal).includes(`고지서 ${r.actual} kWh`), sum(normal));
  assert.ok(!sum(normal).includes('경보'));
  const alertMo = months.find((mo) => mo.meters.elec.status === 'alert');
  assert.ok(sum(monthChart(alertMo, 'elec', opt)).includes('▲ 경보'), '경보 달은 합계 줄에 표시');
  assert.equal(monthChart(months[6], 'elec', opt), normal, '같은 입력이면 같은 그림');
  // 31일 달: 30일과 31일 날짜 글자가 겹치지 않게 30일은 뺀다
  const jan = monthChart(months[12], 'elec', opt);
  assert.equal(months[12].daily.elec.length, 31);
  assert.ok(jan.includes('>31일</text>') && !jan.includes('>30일</text>') && jan.includes('>25일</text>'));
});

test('되감기 흐름 숫자: 고지서 요금에서 처방대로였다면의 요금을 빼면 코어가 계산한 함께 절감액과 같고, 후보·한계는 데이터에서 온다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }, params).months;
  for (const mo of [months[12], months[19]]) { // 난방철, 냉방철
    const f = rewindFlow(mo, params);
    assert.ok(mo.rewind, `${mo.label} 처방 있음`);
    assert.ok(Math.abs(f.billWon - f.afterWon - mo.rewind.combined.won) <= 1, `${mo.label}: ${f.billWon} - ${f.afterWon} vs ${mo.rewind.combined.won}`);
    assert.deepEqual(Object.keys(f.after), ['elec', 'gas']);
  }
  const f = rewindFlow(months[12], params);
  assert.equal(f.candidates, params.rewind.candidates.length);
  assert.deepEqual([f.comfort, f.minWon, f.top], [params.rewind.comfort, params.rewind.minWon, params.rewind.top]);
  // 한 달 차트: 줄어드는 계량은 합계 줄에 "처방대로였다면" 값을 적고, 값을 안 주거나 줄지 않으면 적지 않는다
  const opt = { label: '가스', unit: 'm³' };
  assert.ok(monthChart(months[12], 'gas', opt, f.after.gas).includes(`처방대로였다면 ${f.after.gas.toFixed(1)} m³`));
  assert.ok(f.after.gas < months[12].meters.gas.actual);
  assert.ok(!monthChart(months[12], 'gas', opt).includes('처방대로였다면'));
  assert.ok(!monthChart(months[12], 'gas', opt, months[12].meters.gas.actual).includes('처방대로였다면'), '줄지 않으면 적지 않는다');
  // 처방이 없는 달은 after가 없다
  const none = months.find((mo) => !mo.rewind);
  if (none) assert.equal(rewindFlow(none, params).after, null);
});

test('바깥 기온: 달마다 하루 평균 기온이 나오고 그 평균이 월 평균과 같으며, 기온 차트는 추운 날일수록 아래에 찍는다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }, params).months;
  for (const mo of [months[0], months[13], months[19]]) {
    assert.equal(mo.dailyTempC.length, mo.daily.elec.length, `${mo.label} 날수`);
    const mean = mo.dailyTempC.reduce((s, t) => s + t, 0) / mo.dailyTempC.length;
    assert.ok(Math.abs(mean - mo.summary.meanTempC) < 1e-9, `${mo.label} 월 평균`);
  }
  const ys = (svg) => svg.match(/data-role="temp" points="([^"]+)"/)[1].split(' ').map((p) => Number(p.split(',')[1]));
  const monthly = months.map((mo) => mo.summary.meanTempC);
  const year = tempChart(monthly, 'year', 12), yy = ys(year);
  assert.equal(yy.length, 24);
  assert.equal(yy.indexOf(Math.max(...yy)), monthly.indexOf(Math.min(...monthly)), '가장 추운 달이 가장 아래');
  assert.ok(monthly[0] < monthly[7] && yy[0] > yy[7], '1월은 8월보다 춥고 아래에 찍힌다');
  assert.equal(year.match(/<rect /g).length, 1, '고른 달 강조는 하나');
  const day = tempChart(months[12].dailyTempC, 'month');
  assert.equal(ys(day).length, 31);
  assert.ok(!day.includes('<rect '), '한 달 보기에는 달 강조가 없다');
  assert.equal(tempChart(monthly, 'year', 12), year, '같은 입력이면 같은 그림');
});

test('습도 차트: 기온 차트와 같은 함수로 % 단위를 그리고, 0℃ 기준선 같은 기온 전용 표시는 없다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }, params).months;
  const svg = tempChart(months[18].dailyRhPct, 'month', -1, '%', '바깥 습도');
  assert.equal(svg.match(/data-role="temp" points="([^"]+)"/)[1].split(' ').length, 31);
  assert.match(svg, /aria-label="바깥 습도 하루 평균/);
  assert.ok(svg.includes('%</title>') && !svg.includes('℃'), '단위는 %만');
  assert.ok(!svg.includes('stroke-dasharray'), '0℃ 기준선 없음');
  assert.ok(tempChart(months[12].dailyTempC, 'month').includes('℃</title>'), '기본은 기온(℃)');
});
