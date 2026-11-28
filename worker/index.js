// Cloudflare Worker: 비서의 모델 호출을 대신한다(/api/ask). 나머지 주소는 정적 파일(dist/)로 넘긴다.
// 이 Worker가 있는 이유는 하나다: API 열쇠를 브라우저에 두지 않기 위해서. 모델의 한 턴만 중계하고, 도구(숫자 계산)는 브라우저가 실행한다.
// 열쇠를 대신 써 주는 주소이므로 모델·지시문·도구는 여기서 고정하고, 요청은 정해진 모양의 작은 대화만 받는다(checkBody).
// 열쇠 넣기: `npx wrangler secret put ANTHROPIC_API_KEY` (로컬 미리보기는 .dev.vars, 저장소에 올리지 않는다). 열쇠가 없으면 503을 돌려주고 화면은 준비된 응답으로 답한다.
import Anthropic from '@anthropic-ai/sdk';
import { TOOL_DEFS, SYSTEM } from '../src/assistant-defs.js';
import { monthLabel } from '../src/weather.js';

const MODEL = 'claude-opus-5-5';
const LIMIT = { bodyChars: 120_000, messages: 16, questionChars: 500, toolResultChars: 20_000, months: 24 };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
// 요청 본문 검사. 문제가 있으면 이유(문자열), 없으면 null
export function checkBody(b) {
  if (!b || typeof b !== 'object') return 'body';
  if (!Number.isInteger(b.month) || b.month < 1 || b.month >= LIMIT.months) return 'month';
  if (!Number.isInteger(b.day) || b.day < 1 || b.day > 31) return 'day';
  const m = b.messages;
  if (!Array.isArray(m) || !m.length || m.length > LIMIT.messages) return 'messages';
  for (let i = 0; i < m.length; i++) {
    const { role, content } = m[i] ?? {};
    if (role !== (i % 2 ? 'assistant' : 'user')) return 'roles'; // 사용자로 시작해 번갈아 나온다
    if (role === 'assistant') { if (!Array.isArray(content) || !content.length) return 'assistant content'; continue; }
    if (typeof content === 'string') { if (!content.trim() || content.length > LIMIT.questionChars) return 'question'; continue; }
    // 사용자 쪽 배열은 도구 결과뿐이다(글자 블록을 섞어 지시문을 덧붙이지 못하게)
    if (!Array.isArray(content) || !content.length || !content.every((x) => x?.type === 'tool_result' && typeof x.tool_use_id === 'string' && typeof x.content === 'string' && x.content.length <= LIMIT.toolResultChars)) return 'tool results';
  }
  return m.length % 2 ? null : 'last message'; // 마지막은 사용자(질문 또는 도구 결과)
}

// 다른 모델이 이어받은 턴(fallback)은 다시 보낼 때 이어받기 전의 생각·도구 호출 블록을 빼야 한다. 화면이 받은 그대로 되돌려 보내도 되게 여기서 정리한다
export function echoable(content) {
  const cut = content.map((b) => b.type).lastIndexOf('fallback');
  return cut < 0 ? content : content.filter((b, i) => i >= cut || !['thinking', 'redacted_thinking', 'tool_use'].includes(b.type));
}

async function ask(request, env) {
  if (request.method !== 'POST') return json(405, { error: 'method' });
  if (!env.ANTHROPIC_API_KEY) return json(503, { error: 'no_key' });
  const raw = await request.text();
  if (raw.length > LIMIT.bodyChars) return json(413, { error: 'too_large' });
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: 'json' }); }
  const bad = checkBody(body);
  if (bad) return json(400, { error: 'invalid', field: bad });

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const now = `지금은 ${monthLabel(body.month)} ${body.day}일입니다. 이번 달 번호는 ${body.month}, 고지서가 나온 지난달은 ${monthLabel(body.month - 1)}이고 번호는 ${body.month - 1}입니다.`;
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'low' }, // 짧은 문답이라 낮게(이 모델은 생각을 끌 수 없고 effort로만 조절한다)
      // 안전 분류기가 요청을 거절하면 권장 모델로 같은 요청을 다시 돌린다(없으면 거절에서 그대로 멈춘다)
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: SYSTEM }, { type: 'text', text: now }], // 바뀌지 않는 지시문을 앞에, 날짜는 뒤에
      tools: TOOL_DEFS,
      messages: body.messages,
    });
    return json(200, { content: echoable(res.content), stop_reason: res.stop_reason });
  } catch (e) {
    // 화면은 어떤 실패든 준비된 응답으로 대신한다. 여기서는 원인만 구분해 둔다(열쇠나 본문은 내보내지 않는다)
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return json(503, { error: 'bad_key' });
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'rate_limited' });
    if (e instanceof Anthropic.BadRequestError) return json(400, { error: 'rejected' });
    if (e instanceof Anthropic.APIConnectionError) return json(502, { error: 'unreachable' });
    if (e instanceof Anthropic.APIError) return json(502, { error: 'upstream', status: e.status });
    throw e;
  }
}

export default {
  async fetch(request, env) {
    return new URL(request.url).pathname === '/api/ask' ? ask(request, env) : env.ASSETS.fetch(request);
  },
};
