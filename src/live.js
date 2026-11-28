// 실시간 트윈: 월패드·홈IoT 동작 이벤트를 받아 분 단위로 사용량을 적분한다. 화면은 모른다.
// 월간 트윈(twin.js)과 같은 제원·같은 열 모델 → 같은 하루를 돌리면 결과가 같다(테스트로 보장).
// 월간 트윈은 맑은 날 설계 일사(solar=1)를 쓴다. 실시간에만 있는 입력: 날씨별 일사 비율, 입주민이 추가한 기기.
import { rcStep, latentKw } from './thermal.js';

export function createLiveTwin(params, hh, { Tin = 20 } = {}) {
  const u = params.unit.design, a = params.appliance, t = params.twinAssume;
  const devices = params.devices.list.map((d) => ({ ...d })); // 기기 추가·삭제가 params를 바꾸지 않게 복사
  const lightKw = a.lightKw / devices.filter((d) => d.kind === 'light').length;
  // 1회 사이클당 [kWh, 가스 m³] — 월간 트윈과 같은 appliance 값
  const perCycle = { washer: [a.washerKwh, 0], dish: [a.dishKwh, 0], cooktop: [0, a.cookGasM3] };
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));

  const state = {
    t: 0, Tin, Tout: null, solarKw: 0, away: false,
    on: Object.fromEntries(devices.map((d) => [d.id, false])),
    setC: { heating: hh.heatSetC, ac: hh.coolSetC },
    remaining: {}, // 자동 종료 기기의 남은 시간
    totals: { elec: 0, gas: 0 },
    elecByDevice: { base: 0, misc: 0 },
    gasByDevice: {},
    power: {}, // 직전 스텝 평균 kW (가스 기기는 'gas:' 접두어, m³/h)
    log: [],
  };

  function set(id, on) {
    const d = byId[id];
    if (!d) throw new Error(`unknown device: ${id}`);
    if (state.on[id] === on) return;
    state.on[id] = on;
    if (d.hours) on ? (state.remaining[id] = d.hours) : delete state.remaining[id];
    state.log.push({ t: state.t, id, on });
  }
  function setTemp(id, c) {
    state.setC[id] = c;
    state.log.push({ t: state.t, id, setC: c });
  }
  function setAway(away) {
    if (state.away === away) return;
    state.away = away;
    state.log.push({ t: state.t, id: 'away', on: away });
  }

  // 입주민이 추가하는 전기기기(플러그형). 외부 입력이라 여기서 검증한다.
  function addDevice({ id, label, kw, standbyKw = 0, autoOffHours = 0 }) {
    if (typeof id !== 'string' || !id || byId[id]) throw new Error(`기기 id가 비었거나 중복: ${id}`);
    if (!(kw > 0 && kw <= 10)) throw new Error('소비전력은 0 초과 10kW 이하');
    if (!(standbyKw >= 0 && standbyKw <= kw)) throw new Error('대기전력은 0 이상, 소비전력 이하');
    if (!(autoOffHours >= 0 && autoOffHours <= 24)) throw new Error('자동 꺼짐은 0~24시간');
    const name = String(label ?? '').trim().slice(0, 20);
    if (!name) throw new Error('기기 이름이 비었음');
    const d = { id, label: name, kind: 'plug', kw, standbyKw, hours: autoOffHours || null, custom: true };
    devices.push(d);
    byId[id] = d;
    state.on[id] = false;
    state.log.push({ t: state.t, id, added: true });
    return d;
  }
  function removeDevice(id) {
    const d = byId[id];
    if (!d?.custom) throw new Error(`추가한 기기만 삭제 가능: ${id}`);
    state.log.push({ t: state.t, id, removed: true, label: d.label });
    devices.splice(devices.indexOf(d), 1);
    delete byId[id];
    delete state.on[id];
    delete state.remaining[id];
  }

  // 자동 종료 기기: 이번 스텝에서 실제로 켜져 있던 시간
  function runFor(d, dt) {
    const run = Math.min(dt, state.remaining[d.id]);
    state.remaining[d.id] -= run;
    if (state.remaining[d.id] <= 1e-9) {
      state.on[d.id] = false;
      delete state.remaining[d.id];
      state.log.push({ t: state.t + run, id: d.id, on: false, auto: true });
    }
    return run;
  }

  // wOut(선택) = 바깥 습도비 g/kg. 주면 냉방 중 제습 부하를 더한다(월간 트윈과 같은 식), 안 주면 습도 없이 계산
  function step(dt, Tout, solarKw = 0, wOut) {
    const kw = { base: t.baseKw, misc: state.away ? 0 : t.miscKwOccupied };
    const gas = {};
    let plugKw = 0;
    for (const d of devices) {
      if (d.kind === 'plug') {
        const run = state.on[d.id] ? (d.hours ? runFor(d, dt) : dt) : 0;
        const p = (d.kw * run + d.standbyKw * (dt - run)) / dt;
        if (p > 0) (kw[d.id] = p), (plugKw += p);
        continue;
      }
      if (!state.on[d.id]) continue;
      if (d.kind === 'light') kw[d.id] = lightKw;
      if (d.kind === 'vent') kw[d.id] = a.ventKw;
      if (d.kind === 'cycle') {
        const run = runFor(d, dt);
        const [kwh, m3] = perCycle[d.id].map((x) => (x * run) / d.hours);
        if (kwh) kw[d.id] = kwh / dt;
        if (m3) gas[d.id] = m3 / dt;
      }
    }
    // 추가 기기가 쓴 전기는 실내에서 열이 된다 (전기히터를 켜면 보일러 부하가 준다)
    const gain = u.internalGainKw + solarKw + plugKw;
    const s = rcStep(state.Tin, Tout, state.on.heating ? state.setC.heating : null, state.on.ac ? state.setC.ac : null, u, gain, 0, dt);
    Object.assign(state, { Tin: s.Tin, Tout, solarKw });
    kw.ac = (s.Qc + (s.Qc > 0 && wOut !== undefined ? latentKw(u, state.setC.ac, wOut, params.humidity) : 0)) / u.acCop;
    gas.heating = s.Q / (params.gasKwhPerM3 * u.boilerEff);

    for (const [id, p] of Object.entries(kw)) {
      state.elecByDevice[id] = (state.elecByDevice[id] ?? 0) + p * dt;
      state.totals.elec += p * dt;
    }
    for (const [id, r] of Object.entries(gas)) {
      state.gasByDevice[id] = (state.gasByDevice[id] ?? 0) + r * dt;
      state.totals.gas += r * dt;
    }
    state.power = { ...kw, ...Object.fromEntries(Object.entries(gas).map(([k, v]) => [`gas:${k}`, v])) };
    state.t += dt;
    return state.power;
  }

  return { state, devices, set, setTemp, setAway, addDevice, removeDevice, step };
}

// 맑은 날 대비 일사 비율(solar)과 시각으로 창 일사 취득(kW). 6~18시 사인 곡선.
export function solarGainKw(params, hour, solar) {
  return params.weather.solarGainPeakKw * solar * Math.max(0, Math.sin(((hour - 6) * Math.PI) / 12));
}
