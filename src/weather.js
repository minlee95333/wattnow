export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// 시간별 외기온도 [월][일][시]. 월평균 + AR(1) 일변동 + 일교차(15시 최고).
// shortcut: 기상청 실측 대신 합성값, 실제 단지 적용 시 기상청 API 시계열로 교체
export function makeWeather(params, months, rng) {
  const w = params.weather;
  let ar = 0;
  return Array.from({ length: months }, (_, m) =>
    Array.from({ length: DAYS_IN_MONTH[m % 12] }, () => {
      ar = 0.7 * ar + rng.normal() * w.dailyNoiseC * Math.sqrt(1 - 0.49);
      return Array.from({ length: 24 }, (_, h) => outdoorTemp(params, m, h, ar));
    }),
  );
}

// 월평균 + 일교차(15시 최고). hour는 소수 가능(실시간 트윈용)
export function outdoorTemp(params, month, hour, dailyOffsetC = 0) {
  const w = params.weather;
  return w.monthlyMeanTempC[month % 12] + dailyOffsetC + w.diurnalAmplitudeC * Math.cos(((hour - 15) * Math.PI) / 12);
}
