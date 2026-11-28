// 디지털 트윈: 입주민 동작 → 계량별 사용량. 설계도서 제원만 알고 있다.
// 계량마다 base(동작·생활 기반)와 seasonal(난방·냉방) 성분을 따로 내서 월간 대조 때 각각 보정한다.
import { rcStep, latentKw } from './thermal.js';
import { solarGainKw } from './live.js';

// 반환: { days: [{meter: {base, seasonal}}], Tin: 월말 실내온도(다음 달 시작값) }
// uaScale: 고지서로 역추정한 열손실 계수 배율(설계값 × uaScale). 월간 보정이 트윈의 물리 계수 자체를 고친다
export function simulateMonth(hh, monthActions, monthWeather, params, { Tin = 20, setDelta = 0, solar = 1, uaScale = 1 } = {}) {
  const d0 = params.unit.design, a = params.appliance, t = params.twinAssume;
  const u = uaScale === 1 ? d0 : { ...d0, uaKwPerK: d0.uaKwPerK * uaScale };
  const days = monthActions.map((day, d) => {
    let heat = 0, cool = 0, elec = 0;
    const wOut = monthWeather[d].w; // 그날 바깥 습도비(g/kg). 날씨에 습도가 없으면 undefined → 제습 부하 0
    day.hours.forEach((x, h) => {
      const s = rcStep(Tin, monthWeather[d][h], x.heat === null ? null : x.heat + setDelta, x.cool, u, u.internalGainKw + solarGainKw(params, h, solar));
      Tin = s.Tin;
      heat += s.Q / (params.gasKwhPerM3 * u.boilerEff);
      // 냉방이 도는 시간에는 습기를 빼는 열량(제습 부하)도 에어컨이 처리한다
      cool += (s.Qc + (s.Qc > 0 && wOut !== undefined ? latentKw(u, x.cool, wOut, params.humidity) : 0)) / u.acCop;
      elec += t.baseKw + (x.light ? a.lightKw : 0) + (x.vent ? a.ventKw : 0) + (x.occ ? t.miscKwOccupied : 0);
    });
    return {
      elec: { base: elec + day.washer * a.washerKwh + day.dish * a.dishKwh, seasonal: cool },
      gas: { base: day.cook * a.cookGasM3, seasonal: heat },
    };
  });
  return { days, Tin };
}

// 월간 대조용: 현재 추정 열손실(θ = uaScale)로 돌린 원시 성분 + 가스 난방의 열손실 민감도(∂/∂θ, m³, 수치 미분)
// (실내 발열 배율 γ도 함께 추정해 봤으나 고지서만으로는 열손실과 구분되지 않아(식별 불가) 넣지 않았다)
export function simulateForReconcile(hh, monthActions, monthWeather, params, { Tin = 20, uaScale = 1 } = {}) {
  const sim = simulateMonth(hh, monthActions, monthWeather, params, { Tin, uaScale });
  const raw = sumDays(sim.days);
  const h = params.reconcile.uaStep;
  const up = sumDays(simulateMonth(hh, monthActions, monthWeather, params, { Tin, uaScale: uaScale * (1 + h) }).days);
  raw.gas.dTheta = (up.gas.seasonal - raw.gas.seasonal) / (uaScale * h);
  return { ...sim, raw };
}

export function sumDays(days) {
  const out = {};
  for (const m of ['elec', 'gas']) {
    out[m] = { base: days.reduce((s, d) => s + d[m].base, 0), seasonal: days.reduce((s, d) => s + d[m].seasonal, 0) };
  }
  return out;
}
