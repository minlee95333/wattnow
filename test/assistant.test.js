import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runScenario, params, demoElectricityForecast } from '../src/scenario.js';
import { answer, runTool, TOOL_DEFS, SUGGESTIONS } from '../src/assistant.js';
import { cost } from '../src/tariff.js';

const won = (x) => `${Math.round(x).toLocaleString('ko-KR')}원`;

test('비서: 도구 정의와 실제 도구가 1:1로 맞는다 (LLM 제공자로 바꿔도 같은 도구)', () => {
  const ctx = { result: runScenario({ householdId: 'couple2', seed: 1 }), month: 14 };
  for (const t of TOOL_DEFS) {
    assert.deepEqual(t.input_schema.required, ['month']);
    assert.ok(runTool(t.name, { month: 13 }, ctx) !== undefined, t.name);
  }
  assert.throws(() => runTool('make_up_numbers', {}, ctx));
});

test('비서: 추천 질문은 지난달 진단·처방·효과 또는 이번 검침기간 전망으로 간다', () => {
  const ctx = { result: runScenario({ householdId: 'couple2', seed: 1 }), month: 14 };
  assert.deepEqual(SUGGESTIONS.map((q) => answer(q, ctx).intent), ['why', 'rx', 'effect', 'outlook']);
  assert.deepEqual(SUGGESTIONS.map((q) => answer(q, ctx).toolCalls[0].name), ['get_bill_diagnosis', 'get_rewind_rx', 'get_rx_effect', 'get_electricity_outlook']);
  assert.deepEqual(SUGGESTIONS.map((q) => answer(q, ctx).toolCalls[0].args.month), [13, 13, 13, 14]);
});

test('비서: 답변 속 금액은 도구가 계산한 값 그대로다 (숫자를 지어내지 않는다)', () => {
  const ctx = { result: runScenario({ householdId: 'family4', seed: 2 }), month: 13 };
  const rx = answer('뭐부터 하면 아낄 수 있어?', ctx);
  const items = ctx.result.months[12].rewind.items;
  assert.ok(rx.text.includes(won(items[0].won)) && rx.text.includes(items[0].label));
  const why = answer('지난달 요금 왜 이렇게 나왔어?', ctx);
  const bill = ['elec', 'gas'].reduce((s, k) => s + cost(k, ctx.result.months[12].meters[k].actual, params.tariff, 12), 0);
  assert.equal(why.toolCalls[0].result.billWon, bill);
  assert.ok(why.text.includes(won(bill)));
});

test('비서: 이상이 있으면 그 계량과 원인을 먼저 말한다', () => {
  const result = runScenario({ householdId: 'elderly1', seed: 1, anomaly: { type: 'waste', startMonth: 12, size: 0.1 } });
  const m = result.months.findIndex((mo) => mo.month >= 12 && mo.meters.elec.status === 'alert');
  assert.ok(m > 0, '대기전력 경보가 난 달이 있다');
  const a = answer('왜 많이 나왔어?', { result, month: m + 1 });
  assert.match(a.text, /전기/);
  assert.match(a.text, /대기전력/);
  assert.doesNotMatch(a.text, /수도|누수/);
});

test('비서: 처방 전에는 효과를 지어내지 않고, 처방 후에는 확인 절감과 오차를 말한다', () => {
  const before = answer('처방 효과 있었어?', { result: runScenario({ householdId: 'couple2', seed: 1 }), month: 14 });
  assert.equal(before.toolCalls[0].result, null);
  assert.doesNotMatch(before.text, /\d원/);
  const result = runScenario({ householdId: 'couple2', seed: 1, prescribeMonth: 12 });
  const after = answer('처방 효과 있었어?', { result, month: 15 });
  const r = after.toolCalls[0].result;
  assert.equal(r.months, 2);
  assert.ok(after.text.includes(`±${won(r.accBand)}`));
});

test('비서: 모르는 질문은 도구를 부르지 않고 가능한 질문을 안내한다', () => {
  const a = answer('오늘 저녁 뭐 먹지?', { result: runScenario({ householdId: 'couple2', seed: 1 }), month: 14 });
  assert.equal(a.intent, null);
  assert.equal(a.toolCalls.length, 0);
  assert.ok(SUGGESTIONS.every((s) => a.text.includes(s)));
});

test('비서 근거 표: 도구 결과를 원본 키 없이 사람이 읽는 표로 바꾼다 (화면에 JSON을 내보내지 않는다)', async () => {
  const { evidenceHtml } = await import('../web/evidence.js');
  const base = { householdId: 'couple2', seed: 1 };
  const ctx = { result: runScenario({ ...base, prescribeMonth: 12 }), month: 14 };
  ctx.forecast = demoElectricityForecast(ctx.result.months[ctx.month], 5);
  for (const q of SUGGESTIONS) {
    const call = answer(q, ctx).toolCalls[0], html = evidenceHtml(call);
    assert.ok(html.includes('<dl class="ev">'), `${call.name}: 표가 있다`);
    assert.doesNotMatch(html, /[{}]|"[a-zA-Z]+":|undefined|NaN|null|get_|heatHours|billWon|accMeasured/, call.name);
  }
  const diag = answer(SUGGESTIONS[0], ctx).toolCalls[0];
  assert.ok(evidenceHtml(diag).includes(won(diag.result.billWon)), '요금 합계가 도구 결과와 같다');
  assert.ok(evidenceHtml({ name: 'get_rx_effect', args: { month: 13 }, result: null }).includes('아직'), '결과가 없으면 안내 문장');
});
