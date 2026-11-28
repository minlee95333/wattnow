// 1R1C 실내온도 스텝(dt시간). 설정온도를 맞추는 데 필요한 열량을 설비 용량 안에서 공급한다. Q·Qc는 kW.
// 월간 트윈·실시간 트윈(설계값)과 실제 세대 생성기(시공 후 값 + 트윈이 모르는 요소)가 같이 쓴다.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function rcStep(Tin, T, heatSet, coolSet, u, gainKw, extraUa = 0, dt = 1) {
  const ua = u.uaKwPerK + extraUa, C = u.capacityKwhPerK;
  const Q = heatSet !== null ? clamp(ua * (Tin - T) - gainKw + (C * (heatSet - Tin)) / dt, 0, u.boilerMaxKw) : 0;
  const Qc = coolSet !== null ? clamp(ua * (T - Tin) + gainKw + (C * (Tin - coolSet)) / dt, 0, u.acMaxKw) : 0;
  return { Q, Qc, Tin: Tin + (dt * (Q - Qc + gainKw - ua * (Tin - T))) / C };
}

// ---- 습도 (냉방 전용). 수치는 params.humidity(데이터), 식만 여기에 둔다 ----
// 포화수증기압 kPa (Magnus 식), 습도비 g/kg(건공기 1kg당 수증기 g, 대기압 101.325 kPa)
const psat = (tC) => 0.61094 * Math.exp((17.625 * tC) / (tC + 243.04));
export const humidityRatio = (tC, rhPct) => { const pv = (rhPct / 100) * psat(tC); return (622 * pv) / (101.325 - pv); };
export const relHumidity = (tC, wGkg) => (100 * ((wGkg * 101.325) / (622 + wGkg))) / psat(tC);
// 불쾌지수(기상청 식): 같은 기온이어도 습하면 높다
export const discomfort = (tC, rhPct) => 0.81 * tC + 0.01 * rhPct * (0.99 * tC - 14.3) + 46.3;

// 냉방 중 실내 습도비: 목표(설정온도에서 상대습도 indoorRhPct)보다 바깥이 습하면, 그 차이 중 carryover 비율만큼은 못 빼고 남는다
export function roomHumidity(setC, wOut, hum) {
  const target = humidityRatio(setC, hum.indoorRhPct);
  return wOut > target ? target + hum.carryover * (wOut - target) : wOut;
}

// 제습(잠열) 부하 kW: 환기·틈새로 들어오는 습기를 실내 습도비까지 빼는 데 드는 냉방 열량. 바깥이 건조하면 0
// u.latentKwPerGkg = 습도비 차이 1 g/kg당 부하(공기 밀도 × 환기량 × 증발잠열, building.js가 세대 체적에서 계산)
// shortcut: 냉방 용량(acMaxKw) 한도는 현열에만 적용, 제습 부하가 용량을 넘는 경우를 다루려면 rcStep에 합쳐야 한다
export const latentKw = (u, setC, wOut, hum) => (u.latentKwPerGkg ?? 0) * Math.max(0, wOut - roomHumidity(setC, wOut, hum));
