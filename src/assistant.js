// 에너지 비서 대화 계층. 숫자는 전부 트윈·대조·되감기 코드가 계산하고, 이 계층은 "말"만 만든다.
//
// 계약 (제공자 교체 가능):
//   answer(question, ctx) → { mode, intent, text, toolCalls: [{ name, args, result }] }
//   ctx = { result: runScenario 결과, month: 화면의 이번 달 번호 }
//   TOOL_DEFS = LLM 도구 정의(Claude tool use 형식). runTool(name, args, ctx)이 같은 이름으로 실제 계산을 돌려준다.
// 제공자는 둘이다. answerLLM = 실제 모델(서버를 거쳐 호출, 도구는 여기서 실행). answer = 데모(준비된 응답): 질문을 키워드로 분류 →
// 실제 도구 호출 → 준비해 둔 문장에 도구 결과 숫자를 채운다. 화면은 answerLLM을 먼저 쓰고, 안 되면 answer로 대신한다. 둘 다 같은 TOOL_DEFS·runTool을 쓴다.
import params from '../data/params.json' with { type: 'json' };
import { METERS } from './reconcile.js';
import { cost } from './tariff.js';
import { accumulateVerify } from './scenario.js';
import { assessElectricityForecast, describeElectricityOutlook } from './electricity-outlook.js';

const LABEL = { elec: '전기', gas: '가스' };
const UNIT = { elec: 'kWh', gas: 'm³' };
const REASON = {
  waste: '꺼 둔 기기나 대기전력이 늘어난 것 같아요',
  boiler: '같은 난방에 가스가 더 들어서 보일러 효율 저하가 의심돼요',
  gas_unexplained: '난방·조리로 설명되지 않는 가스 사용이에요',
  below: '평소보다 적게 나와 검침 오류일 수 있어요',
  data_error: '고지서 숫자가 비정상적이라 확인이 필요해요',
};

export { TOOL_DEFS } from './assistant-defs.js'; // 도구 정의와 지시문은 계산 코드 없는 모듈에(서버가 그것만 불러온다)

const bill = (meters, m) => METERS.reduce((s, k) => s + cost(k, meters[k].actual, params.tariff, m), 0);

const TOOLS = {
  get_electricity_outlook({ month }, ctx) {
    return month === ctx.month ? assessElectricityForecast(ctx.forecast) : null;
  },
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
      accMeasured: acc.measured, accBand: acc.band,
      // 이상 사용이 섞인 계량은 예상값으로 대신한 처방 효과(accEffect)와 이상으로 더 나간 금액(accLeak)을 나눠 준다. 확실 여부는 고지서로 확인한 몫만으로
      accEffect: acc.effect, accLeak: acc.leakWon, accConfirmed: acc.confirmed, sure: acc.confirmed - acc.band > 0 };
  },
};

export function runTool(name, args, ctx) {
  if (!TOOLS[name]) throw new Error(`unknown tool: ${name}`);
  return TOOLS[name](args, ctx);
}

// ---- LLM 제공자: 서버(/api/ask)가 모델을 한 번 부르고, 도구는 여기(브라우저)에서 실행한다 ----
// 열쇠·모델·지시문·도구 정의는 서버가 쥔다(worker/index.js). 여기서는 대화와 도구 결과만 주고받으므로 숫자는 여전히 runTool에서만 나온다.
//   post({ messages, month, day }) → { content, stop_reason }   (모델의 한 턴. 실패하면 던진다)
//   history = 지난 턴까지 주고받은 메시지. 모델이 돌려준 내용은 고치지 않고 그대로 이어 붙인다(생각 블록을 바꾸면 다음 요청이 거절된다)
// 반환은 answer와 같은 모양에 messages(다음 질문의 history)가 붙는다. 실패(거절·빈 답·도구만 되풀이)는 던지고, 화면이 준비된 응답으로 대신한다
const MAX_TURNS = 4;
// 이어 붙일 기록의 한도(메시지 수). 서버는 한 요청에 16개까지 받고 질문 하나가 도구를 부르면 최대 7개가 더 붙는다.
// 넘으면 앞을 잘라내지 않고 새 대화로 시작한다(앞부분만 지우면 남은 생각 블록이 원래 대화와 달라져 거절될 수 있다)
const MAX_HISTORY = 8;
export async function answerLLM(question, ctx, post, history = []) {
  const messages = [...(history.length > MAX_HISTORY ? [] : history), { role: 'user', content: String(question ?? '').trim() }];
  const toolCalls = [];
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await post({ messages, month: ctx.month, day: ctx.day });
    if (res?.stop_reason === 'refusal' || !Array.isArray(res?.content)) throw new Error('assistant: refused or malformed');
    messages.push({ role: 'assistant', content: res.content });
    const calls = res.content.filter((b) => b.type === 'tool_use');
    // 도구를 부르다 끊긴 턴(max_tokens 등)은 답으로 쓰지 않는다: 결과 없는 도구 호출이 기록에 남으면 다음 요청이 거절된다
    if (res.stop_reason !== 'tool_use' && calls.length) throw new Error('assistant: truncated tool call');
    if (res.stop_reason !== 'tool_use' || !calls.length) {
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      if (!text) throw new Error('assistant: empty answer');
      if (isOutlookQuestion(question)) {
        const evidence = toolCalls.find((c) => c.name === 'get_electricity_outlook' && c.args.month === ctx.month);
        if (!evidence || !evidence.result) throw new Error('assistant: missing current forecast');
      }
      return { mode: 'llm', intent: null, text, toolCalls, messages };
    }
    // 모델이 고른 도구를 실제 계산으로 실행한다. 모델이 보낸 인자는 믿지 않고 검사한다(없는 도구·범위 밖의 달은 오류로 돌려준다)
    messages.push({ role: 'user', content: calls.map((b) => {
      const month = b.input?.month;
      const validMonth = b.name === 'get_electricity_outlook' ? month === ctx.month : month < (ctx.result?.months?.length ?? 0);
      if (!Object.hasOwn(TOOLS, b.name) || !Number.isInteger(month) || month < 0 || !validMonth) {
        return { type: 'tool_result', tool_use_id: b.id, is_error: true, content: '이 도구 또는 해당 월의 자료를 사용할 수 없습니다. 이번 전기 전망은 현재 월 번호를 쓰세요.' };
      }
      const result = runTool(b.name, { month }, ctx);
      toolCalls.push({ name: b.name, args: { month }, result });
      return { type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(result) };
    }) });
  }
  throw new Error('assistant: too many tool turns');
}

// ---- 데모 제공자: 준비된 응답 ----
const fmt = (x, d = 0) => Number(x).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;

// 순서가 우선순위 ("처방 효과"는 효과로, "왜 많이"는 진단으로)
function isOutlookQuestion(q) {
  if (/(?:가스|수도|난방)/.test(q) && !/전기/.test(q)) return false;
  if (/지난달|저번\s*달/.test(q) && !/이번\s*달|이대로/.test(q)) return false;
  return /누진|이대로|지금처럼.*쓰면|이\s*속도|이\s*페이스|검침일까지|이번\s*달.*(?:사용량.*(?:예상|예측)|구간)|하루.*(?:목표|얼마까지)/.test(q);
}
const INTENTS = [
  { id: 'effect', re: /효과|됐어|됐나|줄었/, tool: 'get_rx_effect', say: sayEffect },
  { id: 'why', re: /왜|많이|많아|비싸|올랐|늘었|이상/, tool: 'get_bill_diagnosis', say: sayWhy },
  { id: 'rx', re: /뭐부터|무엇부터|처방|아끼|아낄|절약|줄이|줄일/, tool: 'get_rewind_rx', say: sayRx },
];
export const SUGGESTIONS = ['지난달 요금 왜 이렇게 나왔어?', '뭐부터 하면 아낄 수 있어?', '처방 효과 있었어?', '이대로 쓰면 전기 누진 구간이 올라갈까?'];

export function answer(question, ctx) {
  const q = String(question ?? '').trim();
  const intent = isOutlookQuestion(q)
    ? { id: 'outlook', tool: 'get_electricity_outlook', say: describeElectricityOutlook }
    : INTENTS.find((i) => i.re.test(q));
  if (!intent) {
    return { mode: 'demo', intent: null, toolCalls: [],
      text: `데모 모드에서는 준비된 질문에만 답할 수 있어요. 이렇게 물어봐 주세요: ${SUGGESTIONS.map((s) => `"${s}"`).join(', ')}` };
  }
  const args = { month: intent.id === 'outlook' ? ctx.month : ctx.month - 1 };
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
  }
  return `${base} ${r.prevLabel}보다 ${won(Math.abs(delta))} ${delta >= 0 ? '늘었고' : '줄었고'}, 가장 크게 변한 건 ${LABEL[top]}(${c >= 0 ? '+' : '−'}${won(Math.abs(c))})예요.${why}`;
}

function sayRx(r) {
  if (!r || !r.items.length) return `${r?.label ?? '지난달'}은 쾌적함을 해치지 않고 더 줄일 만한 습관이 없었어요.`;
  const [top, ...rest] = r.items;
  let s = `하나만 한다면 '${top.label}'부터 권해요. ${r.label} 실제 생활에 적용해 다시 계산하면 약 ${won(top.won)} 아낄 수 있었어요.`;
  if (rest.length) s += ` ${rest.map((i) => `'${i.label}'`).join(', ')}까지 함께 하면 겹치는 효과를 빼고 약 ${won(r.combinedWon)}이에요.`;
  return `${s} 난방은 ${r.comfort.heatMinC}℃ 아래로, 냉방은 ${r.comfort.coolMaxC}℃ 위로는 권하지 않아요. 습한 날에는 냉방을 그보다 덜 올리게 권해요.`;
}

function sayEffect(r) {
  if (!r) return "아직 처방을 실천한 뒤 나온 고지서가 없어요. '이번 달부터 해볼게요'를 누르면 다음 고지서로 효과를 확인해 드릴게요.";
  const span = r.months > 1 ? `처방 후 ${r.months}개월 동안` : `${r.label} 고지서로`;
  const leak = r.accLeak > 0 ? ` 다만 이상 사용으로 약 ${won(r.accLeak)}이 따로 더 나가고 있어요. 처방과 별개로 새는 돈이라 홈의 알림을 확인해 주세요.` : '';
  return (r.sure
    ? `네, ${span} 약 ${won(r.accEffect)} 줄었어요. ${r.accLeak > 0 ? `고지서로 확인한 몫 ${won(r.accConfirmed)}만으로도 보통 오차(±${won(r.accBand)})를 넘어요.` : `보통 오차(±${won(r.accBand)})를 감안해도 확실히 줄었어요.`}`
    : `${span} 약 ${won(Math.max(0, r.accEffect))} 줄어든 것으로 보이지만, 보통 오차(±${won(r.accBand)}) 안이라 아직 확정하기 어려워요. 몇 달 더 모으면 분명해져요.`) + leak;
}
