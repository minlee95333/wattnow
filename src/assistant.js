// 에너지 비서 대화 계층. 숫자는 전부 트윈·대조·되감기 코드가 계산하고, 이 계층은 "말"만 만든다.
//
// 계약 (제공자 교체 가능):
//   answer(question, ctx) → { mode, intent, text, toolCalls: [{ name, args, result }] }
//   ctx = { result: runScenario 결과, month: 화면의 이번 달 번호 }
//   TOOL_DEFS = LLM 도구 정의(Claude tool use 형식). runTool(name, args, ctx)이 같은 이름으로 실제 계산을 돌려준다.
// 지금 제공자는 데모(준비된 응답): 질문을 키워드로 분류 → 실제 도구 호출 → 준비해 둔 문장에 도구 결과 숫자를 채운다.
// LLM 제공자로 바꿀 때는 answer만 교체하고 TOOL_DEFS·runTool·화면은 그대로 쓴다.
import params from '../data/params.json' with { type: 'json' };
import { METERS } from './reconcile.js';
import { cost } from './tariff.js';
import { accumulateVerify } from './scenario.js';

const LABEL = { elec: '전기', gas: '가스', water: '수도' };
const UNIT = { elec: 'kWh', gas: 'm³', water: 'm³' };
const REASON = {
  leak: '누수가 의심돼요. 변기·싱크대 배관을 확인해 보세요',
  waste: '꺼 둔 기기나 대기전력이 늘어난 것 같아요',
  boiler: '같은 난방에 가스가 더 들어서 보일러 효율 저하가 의심돼요',
  gas_unexplained: '난방·조리로 설명되지 않는 가스 사용이에요',
  below: '평소보다 적게 나와 검침 오류일 수 있어요',
  data_error: '고지서 숫자가 비정상적이라 확인이 필요해요',
};

export const TOOL_DEFS = [
  { name: 'get_bill_diagnosis', description: '지정한 달 고지서를 생활 기록(월패드)으로 계산한 기대 사용량과 계량별로 대조하고, 전달 대비 변화와 생활 요약을 돌려준다',
    input_schema: { type: 'object', properties: { month: { type: 'integer', description: '시나리오 월 번호' } }, required: ['month'] } },
  { name: 'get_rewind_rx', description: '지정한 달 실제 생활을 처방대로 바꿔 다시 계산한 절감액(원) 큰 순 처방 목록',
    input_schema: { type: 'object', properties: { month: { type: 'integer' } }, required: ['month'] } },
  { name: 'get_rx_effect', description: '처방을 따른 뒤 지정한 달까지 고지서로 확인한 절감액과 보통 오차 범위',
    input_schema: { type: 'object', properties: { month: { type: 'integer' } }, required: ['month'] } },
];

const bill = (meters, m) => METERS.reduce((s, k) => s + cost(k, meters[k].actual, params.tariff, m), 0);

const TOOLS = {
  get_bill_diagnosis({ month }, { result }) {
    const mo = result.months[month], before = result.months[month - 1];
    if (!mo) return null;
    const meters = Object.fromEntries(METERS.map((k) => {
      const r = mo.meters[k];
      return [k, { actual: r.actual, expected: r.sim, status: r.status, type: r.type, lossWon: r.lossWon,
        changeWon: before ? cost(k, r.actual, params.tariff, month) - cost(k, before.meters[k].actual, params.tariff, month - 1) : null }];
    }));
    return { label: mo.label, billWon: bill(mo.meters, month), prevLabel: before?.label ?? null,
      prevBillWon: before ? bill(before.meters, month - 1) : null, meters, summary: mo.summary, prevSummary: before?.summary ?? null };
  },
  get_rewind_rx({ month }, { result }) {
    const mo = result.months[month];
    if (!mo) return null;
    const rw = mo.rewind;
    return { label: mo.label, items: rw ? rw.items.map(({ id, label, won }) => ({ id, label, won })) : [],
      combinedWon: rw?.combined.won ?? 0, comfort: params.rewind.comfort };
  },
  get_rx_effect({ month }, { result }) {
    const mo = result.months[month];
    if (!mo?.verify) return null;
    const acc = accumulateVerify(result.months, month);
    return { label: mo.label, measured: mo.verify.measured, band: mo.verify.band, months: acc.months,
      accMeasured: acc.measured, accBand: acc.band, sure: acc.measured - acc.band > 0 };
  },
};

export function runTool(name, args, ctx) {
  if (!TOOLS[name]) throw new Error(`unknown tool: ${name}`);
  return TOOLS[name](args, ctx);
}

// ---- 데모 제공자: 준비된 응답 ----
const fmt = (x, d = 0) => Number(x).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;

// 순서가 우선순위 ("처방 효과"는 효과로, "왜 많이"는 진단으로)
const INTENTS = [
  { id: 'effect', re: /효과|됐어|됐나|줄었/, tool: 'get_rx_effect', say: sayEffect },
  { id: 'why', re: /왜|많이|많아|비싸|올랐|늘었|이상/, tool: 'get_bill_diagnosis', say: sayWhy },
  { id: 'rx', re: /뭐부터|무엇부터|처방|아끼|아낄|절약|줄이|줄일/, tool: 'get_rewind_rx', say: sayRx },
];
export const SUGGESTIONS = ['지난달 요금 왜 이렇게 나왔어?', '뭐부터 하면 아낄 수 있어?', '처방 효과 있었어?'];

export function answer(question, ctx) {
  const q = String(question ?? '').trim();
  const intent = INTENTS.find((i) => i.re.test(q));
  if (!intent) {
    return { mode: 'demo', intent: null, toolCalls: [],
      text: `데모 모드에서는 준비된 질문에만 답할 수 있어요. 이렇게 물어봐 주세요: ${SUGGESTIONS.map((s) => `"${s}"`).join(', ')}` };
  }
  const args = { month: ctx.month - 1 }; // 고지서는 지난달 것까지 나와 있다
  const result = runTool(intent.tool, args, ctx);
  return { mode: 'demo', intent: intent.id, toolCalls: [{ name: intent.tool, args, result }], text: intent.say(result) };
}

function sayWhy(r) {
  if (!r) return '아직 고지서가 나온 달이 없어요.';
  const bad = METERS.find((k) => ['alert', 'suspect'].includes(r.meters[k].status));
  if (bad) {
    const x = r.meters[bad];
    return `${r.label} 고지서를 생활 기록으로 다시 계산해 보니 ${LABEL[bad]}가 예상(${fmt(x.expected, 1)}${UNIT[bad]})보다 `
      + `${fmt(x.actual - x.expected, 1)}${UNIT[bad]} 더 나왔어요. 생활 패턴으로는 설명되지 않는 양이고, ${REASON[x.type] ?? '확인이 필요해요'}.`
      + (x.lossWon ? ` 이대로면 한 달에 약 ${won(x.lossWon)} 더 나가요.` : '');
  }
  const base = `${r.label} 요금은 약 ${won(r.billWon)}이에요. 생활 기록으로 계산한 양과 고지서가 오차 범위 안이라 이상은 없어요.`;
  if (r.prevBillWon === null) return base;
  const delta = r.billWon - r.prevBillWon;
  const top = METERS.reduce((a, k) => (Math.abs(r.meters[k].changeWon) > Math.abs(r.meters[a].changeWon) ? k : a));
  const c = r.meters[top].changeWon;
  let why = '';
  if (top === 'gas' && r.prevSummary) {
    // 가스 변화는 난방 시간보다 바깥 기온 영향이 크다(같은 시간 난방해도 추우면 더 든다) → 기온을 먼저, 시간은 근거로
    const t0 = r.prevSummary.meanTempC, t1 = r.summary.meanTempC, h0 = r.prevSummary.heatHours, h1 = r.summary.heatHours;
    const hours = Math.abs(h1 - h0) / Math.max(h0, 1) < 0.1 ? `난방 시간은 비슷했지만(${fmt(h0)}→${fmt(h1)}시간)`
      : `난방 시간도 ${fmt(h0)}시간에서 ${fmt(h1)}시간으로 ${h1 > h0 ? '늘었고' : '줄었지만'}`;
    why = ` 평균 기온이 ${fmt(t0, 1)}℃에서 ${fmt(t1, 1)}℃로 ${t1 < t0 ? '내려갔어요' : '올라갔어요'}. ${hours}, `
      + `바깥이 ${t1 < t0 ? '추울수록 같은 난방에 가스가 더 들어요' : '따뜻할수록 같은 난방에 가스가 덜 들어요'}.`;
  } else if (top === 'elec' && r.prevSummary && (r.summary.coolHours || r.prevSummary.coolHours)) {
    why = ` 냉방 시간이 ${fmt(r.prevSummary.coolHours)}시간에서 ${fmt(r.summary.coolHours)}시간으로 바뀐 영향이 커요.`;
  } else if (top === 'water' && r.prevSummary) {
    why = ` 세탁이 ${fmt(r.prevSummary.washer)}회에서 ${fmt(r.summary.washer)}회로 바뀌었어요.`;
  }
  return `${base} ${r.prevLabel}보다 ${won(Math.abs(delta))} ${delta >= 0 ? '늘었고' : '줄었고'}, 가장 크게 변한 건 ${LABEL[top]}(${c >= 0 ? '+' : '−'}${won(Math.abs(c))})예요.${why}`;
}

function sayRx(r) {
  if (!r || !r.items.length) return `${r?.label ?? '지난달'}은 쾌적함을 해치지 않고 더 줄일 만한 습관이 없었어요.`;
  const [top, ...rest] = r.items;
  let s = `하나만 한다면 '${top.label}'부터 권해요. ${r.label} 실제 생활에 적용해 다시 계산하면 약 ${won(top.won)} 아낄 수 있었어요.`;
  if (rest.length) s += ` ${rest.map((i) => `'${i.label}'`).join(', ')}까지 함께 하면 겹치는 효과를 빼고 약 ${won(r.combinedWon)}이에요.`;
  return `${s} 난방은 ${r.comfort.heatMinC}℃ 아래로, 냉방은 ${r.comfort.coolMaxC}℃ 위로는 권하지 않아요.`;
}

function sayEffect(r) {
  if (!r) return "아직 처방을 실천한 뒤 나온 고지서가 없어요. '이번 달부터 해볼게요'를 누르면 다음 고지서로 효과를 확인해 드릴게요.";
  const span = r.months > 1 ? `처방 후 ${r.months}개월 동안` : `${r.label} 고지서로`;
  return r.sure
    ? `네, ${span} 약 ${won(r.accMeasured)} 줄었어요. 보통 오차(±${won(r.accBand)})를 감안해도 확실히 줄었어요.`
    : `${span} 약 ${won(Math.max(0, r.accMeasured))} 줄어든 것으로 보이지만, 보통 오차(±${won(r.accBand)}) 안이라 아직 확정하기 어려워요. 몇 달 더 모으면 분명해져요.`;
}
