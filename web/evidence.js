// 에너지 비서의 "근거 숫자 보기": 도구 결과(src/assistant.js)를 사람이 읽는 표로 바꾼다. 원본 JSON을 화면에 그대로 내보내지 않는다.
// 계산은 하지 않고 보여 주기만 한다(DOM 없이 HTML 문자열을 돌려줘서 node 테스트가 가능).
const METER = { elec: ['전기', 'kWh'], gas: ['가스', 'm³'] };
const STATUS = { alert: '확인 필요', suspect: '지켜보는 중', learning: '학습 중' };
const fmt = (x, d = 0) => Number(x).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;
const signed = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${won(Math.abs(x))}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rows = (list) => `<dl class="ev">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

const VIEW = {
  get_electricity_outlook(r) {
    const entries = [['자료', r.source === 'demo' ? '모의 세대 예측' : '세대별 모델 예측'],
      ['검침기간', `${r.periodStart} ~ ${r.periodEnd}`], ['기준일', r.asOf],
      ['마감 예상', `약 ${fmt(r.projectedKwh, 1)} kWh · ${r.projectedTier}구간`]];
    if (r.usedKwh !== null) entries.push(['현재 누적', `${fmt(r.usedKwh, 1)} kWh · ${r.currentTier}구간`]);
    if (r.nextLimitKwh !== null) entries.push(['다음 구간 경계', `${fmt(r.nextLimitKwh, 1)} kWh 초과`]);
    if (r.nextTierDate) entries.push(['다음 구간 예상 진입일', r.nextTierDate]);
    if (r.dailyBudgetKwh !== null) entries.push(['현재 구간을 유지할 하루 평균 한도', `${fmt(r.dailyBudgetKwh, 1)} kWh`]);
    return `<h3>전기 누진 전망</h3>${rows(entries)}`;
  },
  // 고지서 대조: 계량별 고지서 대 생활 기록 계산, 전달 대비 요금 변화, 생활 기록 요약
  get_bill_diagnosis(r) {
    const s = r.summary, p = r.prevSummary;
    const one = (o, f, d, u) => (o[f] == null ? '없음' : `${fmt(o[f], d)}${u}`);
    const vs = (f, d, u) => (p ? `${one(p, f, d, u)} → ` : '') + one(s, f, d, u);
    const meters = Object.keys(METER).map((m) => {
      const x = r.meters[m], [name, unit] = METER[m];
      return `<tr><th>${name}</th><td>${fmt(x.actual, 1)} ${unit}</td><td>${fmt(x.expected, 1)} ${unit}</td><td>${STATUS[x.status] ?? '정상'}</td></tr>`;
    }).join('');
    const change = r.prevBillWon === null ? [] : [[`${esc(r.prevLabel)}보다`, signed(r.billWon - r.prevBillWon)], ...Object.keys(METER).map((m) => [`그중 ${METER[m][0]}`, signed(r.meters[m].changeWon)])];
    return `<h3>${esc(r.label)} 고지서 대조</h3>
      <table class="evt"><thead><tr><th>종류</th><th>고지서</th><th>생활 기록 계산</th><th>판정</th></tr></thead><tbody>${meters}</tbody></table>
      ${rows([['요금 합계', won(r.billWon)], ...change])}
      <h3>생활 기록 요약${p ? ` · ${esc(r.prevLabel)} → ${esc(r.label)}` : ''}</h3>
      ${rows([['평균 외기온', vs('meanTempC', 1, '℃')], ['난방 시간', vs('heatHours', 0, '시간')], ['난방 평균 설정', vs('avgHeatSetC', 1, '℃')], ['냉방 시간', vs('coolHours', 0, '시간')],
        ['조명 시간', vs('lightHours', 0, '시간')], ['외출 시간', vs('awayHours', 0, '시간')], ['세탁 · 식기세척기 · 조리', `${fmt(s.washer)}회 · ${fmt(s.dish)}회 · ${fmt(s.cook)}회`]])}`;
  },
  // 되감기 처방: 절감액 큰 순, 함께 했을 때 합계
  get_rewind_rx(r) {
    if (!r.items.length) return `<h3>${esc(r.label)} 되감기 처방</h3><p class="note">쾌적함을 해치지 않고 더 줄일 만한 습관이 없었어요.</p>`;
    return `<h3>${esc(r.label)} 생활을 처방대로 다시 계산</h3>
      ${rows([...r.items.map((i) => [esc(i.label), `약 ${won(i.won)}`]), ...(r.items.length > 1 ? [['함께 하면 (겹치는 효과 제외)', `약 ${won(r.combinedWon)}`]] : [])])}
      <p class="note">쾌적 범위: 난방 ${r.comfort.heatMinC}℃ 아래, 냉방 ${r.comfort.coolMaxC}℃ 위로는 권하지 않아요. 습한 날은 냉방 한계가 더 낮아요.</p>`;
  },
  // 처방 효과: 고지서로 확인한 절감액과 보통 오차
  get_rx_effect(r) {
    return `<h3>고지서로 확인한 절감</h3>
      ${rows([[`${esc(r.label)} 고지서`, `${won(r.measured)} ± ${won(r.band)}`], ...(r.months > 1 ? [[`처방 후 ${r.months}개월 처방 효과`, `${won(r.accEffect)} ± ${won(r.accBand)}`]] : []),
        ...(r.accLeak ? [['그중 고지서로 확인한 몫', won(r.accConfirmed)], ['이상으로 더 나간 금액(별도)', won(r.accLeak)]] : []),
        ['판정', r.sure ? '오차를 감안해도 줄었어요' : '아직 오차 범위 안이에요']])}
      <p class="note">± 뒤의 숫자는 보통 오차예요. 절감액에서 오차를 빼도 0원보다 클 때만 줄었다고 말해요.</p>`;
  },
};

// call = { name, args, result } (assistant.answer의 toolCalls 한 건)
export function evidenceHtml(call) {
  if (!call.result) return '<p class="note">아직 보여 드릴 계산 결과가 없어요.</p>';
  return VIEW[call.name]?.(call.result) ?? '';
}
