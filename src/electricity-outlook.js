// 한 세대의 검침기간 예측을 입주민 알림으로 바꾼다. 예측 모델이나 시나리오 엔진에 의존하지 않는다.
const DAY_MS = 86_400_000;
const isKwh = (value) => Number.isFinite(value) && value >= 0;
const fmt = (value) => value.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
const shortDate = (iso) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일`;

function dateMs(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const ms = Date.parse(iso + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === iso ? ms : NaN;
}

export function assessElectricityForecast(input) {
  if (input?.scope !== 'household' || !['demo', 'model'].includes(input.source)) return null;
  const { periodStart, periodEnd, asOf, usedKwh = null, projectedKwh, tierLimitsKwh } = input;
  const start = dateMs(periodStart), end = dateMs(periodEnd), today = dateMs(asOf);
  if (!(start <= today && today <= end) || !isKwh(projectedKwh)) return null;
  if (usedKwh !== null && (!isKwh(usedKwh) || usedKwh > projectedKwh || (today === end && usedKwh !== projectedKwh))) return null;
  if (!Array.isArray(tierLimitsKwh) || !tierLimitsKwh.length ||
      !tierLimitsKwh.every((kwh, i) => isKwh(kwh) && kwh > (i ? tierLimitsKwh[i - 1] : 0))) return null;

  const tier = (kwh) => 1 + tierLimitsKwh.filter((limit) => kwh > limit).length;
  const projectedTier = tier(projectedKwh);
  const currentTier = usedKwh === null ? null : tier(usedKwh);
  const nextLimitKwh = currentTier === null ? null : tierLimitsKwh[currentTier - 1] ?? null;
  const risk = currentTier === null ? null : projectedTier > currentTier;
  const remainingDays = (end - today) / DAY_MS;
  const headroomKwh = nextLimitKwh === null ? null : nextLimitKwh - usedKwh;
  // 목표를 반올림해 올리면 그대로 따라도 구간을 넘을 수 있다.
  const dailyBudgetKwh = risk && remainingDays > 0 ? Math.floor(10 * headroomKwh / remainingDays) / 10 : null;
  const elapsedDays = (today - start) / DAY_MS + 1;
  const steepCut = risk && dailyBudgetKwh < usedKwh / elapsedDays / 2;
  const crossing = dateMs(input.nextTierDate);
  const nextTierDate = risk && today < crossing && crossing <= end ? input.nextTierDate : null;
  return { source: input.source, periodStart, periodEnd, asOf, usedKwh, projectedKwh, currentTier,
    projectedTier, nextLimitKwh, headroomKwh, remainingDays, dailyBudgetKwh, steepCut, nextTierDate, risk };
}

export function describeElectricityOutlook(r) {
  if (!r) return '이 세대의 전기 사용량 예측을 기다리고 있어요. 검침기간과 세대별 예상 사용량이 연결되면 누진 구간을 안내할게요.';
  const source = r.source === 'demo' ? '모의 사용량 기준' : '세대 예측 기준';
  const opening = `${source}, ${shortDate(r.periodEnd)} 검침 마감 예상 사용량은 약 ${fmt(r.projectedKwh)}kWh예요.`;
  if (r.currentTier === null) return opening + ` 누진 ${r.projectedTier}구간이 예상돼요. 현재 누적 검침값이 없어 진입 시점과 남은 사용 목표는 아직 알 수 없어요.`;
  if (!r.remainingDays) return opening + ` 이번 검침기간은 누진 ${r.currentTier}구간으로 끝났어요.`;
  if (!r.risk) return opening + ` 지금과 같은 누진 ${r.currentTier}구간으로 마감할 전망이에요.`;
  const change = ` 이대로면 현재 ${r.currentTier}구간에서 ${r.projectedTier}구간으로 올라갈 전망이에요.`;
  const when = r.nextTierDate ? ` ${shortDate(r.nextTierDate)}쯤 ${r.currentTier + 1}구간에 들어갈 전망이에요.` : '';
  if (r.steepCut) return opening + change + when + ` 다음 구간까지 ${fmt(r.headroomKwh)}kWh 남았어요. 현재 구간을 유지하려면 남은 기간에 사용량을 크게 줄여야 해요.`;
  const goal = r.dailyBudgetKwh > 0
    ? ` 남은 ${r.remainingDays}일간 하루 평균 ${fmt(r.dailyBudgetKwh)}kWh 이하로 쓰면 현재 구간을 유지할 수 있어요.`
    : ` 다음 구간까지 남은 사용량은 ${fmt(r.headroomKwh)}kWh예요. 다음 검침값을 확인해 보세요.`;
  return opening + change + when + goal;
}
