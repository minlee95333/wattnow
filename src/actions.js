// 합성 입주민 동작 로그 [월][일] = { hours: [{occ, heat, cool, light, vent}], washer, dish, cook }
// 실제 서비스에서는 이 자리에 월패드·홈IoT 동작 로그가 들어온다 (같은 형태로 변환).
const inWindows = (h, windows) => windows.some(([s, e]) => h >= s && h < e);

export function makeActions(hh, weather, rng) {
  let dayNo = 0;
  return weather.map((month) =>
    month.map((temps) => {
      const weekend = dayNo++ % 7 >= 5;
      const away = rng.next() < (weekend ? hh.weekendAwayProb : hh.weekdayAwayProb)
        ? (weekend ? hh.weekendAway : hh.weekdayAway)
        : [];
      const washer = rng.next() < hh.washerPerWeek / 7 ? 1 : 0;
      const heatingDay = temps.reduce((s, t) => s + t, 0) / 24 < hh.heatBelowDailyMeanC;
      const hours = temps.map((t, h) => {
        const occ = !inWindows(h, away);
        const awake = h >= hh.wake && h < hh.sleep;
        return {
          occ,
          heat: occ && heatingDay ? (awake ? hh.heatSetC : hh.heatSetC - hh.nightSetbackC) : null,
          cool: occ && awake && t > hh.coolAboveC ? hh.coolSetC : null,
          light: occ && awake && (h < 7 || h >= 18),
          vent: occ && awake && (h === hh.wake || h === 19),
        };
      });
      return { hours, washer, dish: hh.dishPerDay, cook: hh.cookPerDay };
    }),
  );
}
