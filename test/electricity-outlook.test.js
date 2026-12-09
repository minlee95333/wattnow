import { test } from 'node:test';
import assert from 'node:assert/strict';
import sample from '../examples/resident-forecast.json' with { type: 'json' };
import { assessElectricityForecast, describeElectricityOutlook } from '../src/electricity-outlook.js';
import { demoElectricityForecast } from '../src/scenario.js';
import { answer, answerLLM } from '../src/assistant.js';
import { evidenceHtml } from '../web/evidence.js';

test('검침기간이 달을 넘어가도 남은 사용 한도를 보수적으로 계산한다', () => {
  const r = assessElectricityForecast(sample);
  assert.equal(r.remainingDays, 11);
  assert.equal(r.headroomKwh, 72);
  assert.equal(r.dailyBudgetKwh, 6.5);
  assert.equal(r.currentTier, 1);
  assert.equal(r.projectedTier, 2);
  assert.equal(r.nextTierDate, null);
  const reply = answer('지금처럼 쓰면 누진요금 올라가?', { month: 7, forecast: sample });
  assert.equal(reply.text, describeElectricityOutlook(r));
  assert.match(reply.text, /모의.*328kWh.*2구간.*11일.*6.5kWh/);
  assert.match(evidenceHtml(reply.toolCalls[0]), /2026-08-05/);
});

test('월 예측만 있으면 예상 구간만, 단지 합계·불완전한 입력은 개별 세대 경보에서 제외한다', () => {
  const r = assessElectricityForecast({ ...sample, source: 'model', usedKwh: null, nextTierDate: '2026-08-12' });
  assert.deepEqual([r.projectedTier, r.risk, r.currentTier, r.dailyBudgetKwh, r.nextTierDate], [2, null, null, null, null]);
  assert.match(describeElectricityOutlook(r), /세대 예측 기준.*누적 검침값이 없어/);
  for (const patch of [{ scope: 'complex' }, { projectedKwh: null }, { projectedKwh: 50 },
    { usedKwh: '228' }, { tierLimitsKwh: [450, 300] }, { asOf: '2026-06-31' }, { asOf: '2026-08-17' }]) {
    assert.equal(assessElectricityForecast({ ...sample, ...patch }), null);
  }
  assert.match(describeElectricityOutlook(null), /기다리고/);
});

test('경계값과 검침 마감일, 예상일이 입력 범위를 벗어난 경우를 처리한다', () => {
  const check = (patch) => assessElectricityForecast({ ...sample, ...patch });
  assert.equal(check({ projectedKwh: 300 }).risk, false);
  assert.equal(check({ usedKwh: 300, projectedKwh: 301 }).currentTier, 1);
  assert.equal(check({ usedKwh: 301, projectedKwh: 330 }).currentTier, 2);
  assert.equal(check({ usedKwh: 460, projectedKwh: 490 }).nextLimitKwh, null);
  assert.equal(check({ asOf: sample.periodEnd, usedKwh: 328 }).dailyBudgetKwh, null);
  assert.equal(check({ nextTierDate: sample.asOf }).nextTierDate, null);
  assert.equal(check({ nextTierDate: '2026-08-17' }).nextTierDate, null);
  assert.equal(check({ nextTierDate: '2026-08-12' }).nextTierDate, '2026-08-12');
});

test('데모는 기준일까지의 누적만 쓰고 경계에 정확히 도달한 다음 날을 진입일로 잡는다', () => {
  const daily = Array(31).fill(999);
  daily[14] = 225;
  const mo = { month: 6, daily: { elec: daily } };
  const snapshot = demoElectricityForecast(mo, 15);
  assert.equal(snapshot.projectedKwh, 465);
  assert.equal(snapshot.nextTierDate, '2024-07-21');
  daily.fill(0, 15);
  assert.deepEqual(demoElectricityForecast(mo, 15), snapshot);
});

test('Claude 대화는 트윈 없이 모델 JSON을 도구로 받고, 근거를 조회하지 않은 전망 답은 거른다', async () => {
  const question = '이대로 쓰면 다음 누진 구간에 들어가?';
  const ctx = { month: 7, day: 5, forecast: { ...sample, source: 'model' } };
  const finish = { content: [{ type: 'text', text: '예상 사용량은 328kWh예요.' }], stop_reason: 'end_turn' };
  const reply = await answerLLM(question, ctx, async ({ messages }) => {
    if (messages.length === 1) return { content: [{ type: 'tool_use', id: 'f', name: 'get_electricity_outlook', input: { month: 7 } }], stop_reason: 'tool_use' };
    const evidence = JSON.parse(messages.at(-1).content[0].content);
    assert.equal(evidence.projectedKwh, 328);
    assert.equal(evidence.source, 'model');
    return finish;
  });
  assert.equal(reply.toolCalls.length, 1);
  await assert.rejects(answerLLM(question, ctx, async () => finish), /missing current forecast/);
});
