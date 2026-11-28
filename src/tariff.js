// 사용량 → 요금(원). 전기는 누진 구간별 단가 + 최종 구간 기본요금.
// month = 시나리오 월 번호(0 = 1월, 12 = 2025년 1월). 하계(7·8월)는 누진 구간이 다르므로 전기는 month 필수.

export function elecTiers(tariff, month) {
  if (!Number.isInteger(month)) throw new Error('전기 요금에는 월(month)이 필요합니다');
  const s = tariff.elec.summer;
  return s && s.months.includes((month % 12) + 1) ? s.tiers : tariff.elec.tiers;
}

export function cost(meter, amount, tariff, month) {
  if (meter !== 'elec') return amount * tariff[meter].wonPerUnit;
  let won = 0, prev = 0, basic = 0;
  for (const t of elecTiers(tariff, month)) {
    const top = t.upToKwh ?? Infinity;
    if (amount > prev) {
      won += (Math.min(amount, top) - prev) * t.wonPerKwh;
      basic = t.basicWon;
    }
    prev = top;
  }
  return won + basic;
}
