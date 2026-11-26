// "실제 세대"의 월 검침값(고지서) 생성기. 데모·평가 전용.
// 트윈과 같은 열 구조를 쓰되 트윈이 모르는 것들을 넣는다: 시공 후 실제 제원(UA·열용량·효율),
// 일사 취득, 환기 시 열손실, 미연동 부하, 월별 생활 변동, 주입된 이상. 트윈은 이것을 월간 대조로만 배운다.
import { rcStep } from './thermal.js';

export function makeTruth(hh, params, rng) {
  const b = params.unit.asBuilt, a = params.appliance;
  let Tin = 20;
  return function meterMonth(monthActions, monthWeather, monthIndex, anomaly) {
    const f = { water: 1 + 0.06 * rng.normal(), misc: 1 + 0.1 * rng.normal(), cook: 1 + 0.12 * rng.normal() };
    const on = (type) => anomaly?.type === type && monthIndex >= anomaly.startMonth;
    const eff = b.boilerEff * (on('boiler') ? 1 - anomaly.size : 1);
    const extraKw = on('waste') ? anomaly.size : 0;
    let elec = 0, gas = 0, water = 0;
    monthActions.forEach((day, d) => {
      day.hours.forEach((x, h) => {
        const solar = h > 6 && h < 18 ? b.solarGainPeakKw * Math.sin(((h - 6) * Math.PI) / 12) : 0;
        const s = rcStep(Tin, monthWeather[d][h], x.heat, x.cool, b, b.internalGainKw + solar, x.vent ? b.ventExtraUaKwPerK : 0);
        Tin = s.Tin;
        gas += s.Q / (params.gasKwhPerM3 * eff);
        elec += s.Qc / b.acCop + b.fridgeKw + b.standbyKw + extraKw
          + (x.light ? a.lightKw : 0) + (x.vent ? a.ventKw : 0) + (x.occ ? b.miscKwOccupied * f.misc : 0);
      });
      elec += day.washer * a.washerKwh + day.dish * a.dishKwh;
      gas += day.cook * a.cookGasM3 * f.cook;
      water += hh.persons * b.waterM3PerPersonDay * f.water + day.washer * a.washerWaterM3 + day.dish * a.dishWaterM3
        + (on('leak') ? anomaly.size : 0);
    });
    // 실제 계량기처럼 정수 단위로 고지
    return { elec: Math.round(elec), gas: Math.round(gas), water: Math.round(water) };
  };
}
