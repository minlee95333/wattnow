// 1R1C 실내온도 스텝(dt시간). 설정온도를 맞추는 데 필요한 열량을 설비 용량 안에서 공급한다. Q·Qc는 kW.
// 월간 트윈·실시간 트윈(설계값)과 실제 세대 생성기(시공 후 값 + 트윈이 모르는 요소)가 같이 쓴다.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function rcStep(Tin, T, heatSet, coolSet, u, gainKw, extraUa = 0, dt = 1) {
  const ua = u.uaKwPerK + extraUa, C = u.capacityKwhPerK;
  const Q = heatSet !== null ? clamp(ua * (Tin - T) - gainKw + (C * (heatSet - Tin)) / dt, 0, u.boilerMaxKw) : 0;
  const Qc = coolSet !== null ? clamp(ua * (T - Tin) + gainKw + (C * (Tin - coolSet)) / dt, 0, u.acMaxKw) : 0;
  return { Q, Qc, Tin: Tin + (dt * (Q - Qc + gainKw - ua * (Tin - T))) / C };
}
