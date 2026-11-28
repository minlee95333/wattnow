// 건물 모델(data/building.json) → 세대별 외피 → 트윈 열 제원.
// 3D 평면과 열 제원이 같은 모델에서 나온다. gbXML이 오면 building.json을 만드는 변환기만 추가하면 된다.
//   UA(kW/K) = [Σ U·A·노출계수 × (1 + 열교)] + 환기(0.34 Wh/m³K × 환기횟수 × 실내 체적)
//   열용량 = 면적 × capacityKwhPerKM2, 최대 일사 취득 = Σ 창면적 × SHGC × 프레임 × 발코니 × 향별 일사
// 시공 후 값(실제 세대 생성기용)은 params.unit의 asBuilt/design 비율을 그대로 곱한다(트윈은 모름).
import params from '../data/params.json' with { type: 'json' };
import raw from '../data/building.json' with { type: 'json' };
import unitIfc from '../data/unit-ifc.json' with { type: 'json' };

// IFC에서 추출한 세대 템플릿(analysis/ifc_to_building.py)을 'IFC' 이름으로 등록
export const building = { ...raw, templates: { ...raw.templates, IFC: unitIfc } };

// 그 자리에 세대가 있는가: 층·호 범위 안이고 absentUnits(위층이 좁아지는 건물에서 없는 세대)가 아니다
const hasUnit = (b, f, k) => f >= 1 && f <= b.building.floors && k >= 1 && k <= b.building.unitsPerFloor && !(b.building.absentUnits ?? []).includes(`${f}-${k}`);

export function listUnits(b = building) {
  const { floors, unitsPerFloor } = b.building;
  const out = [];
  for (let f = 1; f <= floors; f++) {
    for (let k = 1; k <= unitsPerFloor; k++) if (hasUnit(b, f, k)) out.push({ id: `${f}-${k}`, floor: f, pos: k, label: `${f}${String(k).padStart(2, '0')}호` });
  }
  return out;
}

export function unitById(id, b = building) {
  const u = listUnits(b).find((x) => x.id === id);
  if (!u) throw new Error(`unknown unit: ${id}`);
  return u;
}

// 입주민의 호실: 로그인 대신 주소의 ?unit=층-호, 없거나 잘못되면 데모 세대
export function unitFromQuery(search, b = building) {
  const id = new URLSearchParams(search).get('unit');
  try {
    return unitById(id ?? b.demoUnit, b);
  } catch {
    return unitById(b.demoUnit, b);
  }
}

// 평면 바깥 네 면 → 길이(m). 두 형식:
//  ① 직접 그린 평면(rooms·walls): 바깥 사각형 네 변, 창은 walls 항목에 붙음
//  ② IFC 추출(facade·areaM2·windows[].side): 실제 외곽선의 면별 길이, 창은 면(side)과 폭(widthM)
export function planGeometry(t) {
  if (t.facade) return { area: t.areaM2, length: t.facade, sideOf: () => null };
  const xs = t.walls.flatMap((w) => [w[0], w[2]]), zs = t.walls.flatMap((w) => [w[1], w[3]]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const area = t.rooms.reduce((s, r) => s + r.w * r.d, 0);
  const sideOf = (w) => (w[0] === w[2] ? (w[0] === x0 ? 'x0' : w[0] === x1 ? 'x1' : null) : (w[1] === z0 ? 'z0' : w[1] === z1 ? 'z1' : null));
  return { area, bbox: { x0, x1, z0, z1 }, length: { x0: z1 - z0, x1: z1 - z0, z0: x1 - x0, z1: x1 - x0 }, sideOf };
}

// 세대 외피 면 목록: { kind: wall|window|roof|floor, side(S·N·E·W|null), areaM2, uW, factor(노출계수 1 = 외기, 0 = 세대 간) }
export function envelope(unit, b = building) {
  const t = b.templates[b.building.template], env = b.envelope, g = planGeometry(t);
  // 옆 호(pos ± 1)가 없으면 측벽이 외기에, 위층 같은 호가 없으면 천장이 지붕이 된다
  const exposed = { S: 1, N: 1, W: hasUnit(b, unit.floor, unit.pos - 1) ? env.partyFactor : 1, E: hasUnit(b, unit.floor, unit.pos + 1) ? env.partyFactor : 1 };
  const out = [];
  for (const key of Object.keys(t.sides)) {
    const side = t.sides[key];
    const wins = t.windows.filter((w) => (w.side ?? g.sideOf(w.wall)) === key)
      .map((w) => ({ kind: 'window', side, label: w.label, areaM2: (w.widthM ?? w.to - w.from) * (w.headM - w.sillM), uW: env.uW.window, factor: exposed[side] }));
    const gross = g.length[key] * t.storyHeightM;
    out.push({ kind: 'wall', side, areaM2: gross - wins.reduce((s, w) => s + w.areaM2, 0), uW: env.uW.wall, factor: exposed[side] }, ...wins);
  }
  if (!hasUnit(b, unit.floor + 1, unit.pos)) out.push({ kind: 'roof', side: null, areaM2: g.area, uW: env.uW.roof, factor: 1 });
  if (unit.floor === 1 && b.building.groundFloor === 'pilotis') out.push({ kind: 'floor', side: null, areaM2: g.area, uW: env.uW.floorExposed, factor: 1 });
  return out;
}

// 세대 열 제원과, 그 세대로 바꾼 params 사본(runScenario·createLiveTwin에 그대로 넘긴다). 원본 params는 바꾸지 않는다.
export function deriveUnit(unit, b = building, p = params) {
  const t = b.templates[b.building.template], env = b.envelope, g = planGeometry(t);
  const surfaces = envelope(unit, b);
  const wk = (kind) => surfaces.filter((s) => s.kind === kind).reduce((s, x) => s + x.uW * x.areaM2 * x.factor, 0);
  const trans = { wall: wk('wall'), window: wk('window'), roof: wk('roof'), floor: wk('floor') };
  const transSum = Object.values(trans).reduce((s, x) => s + x, 0);
  const breakdownW = { ...trans, bridge: transSum * env.thermalBridgeFactor, vent: env.airWhPerM3K * env.ach * g.area * t.clearHeightM };
  const uaKwPerK = Object.values(breakdownW).reduce((s, x) => s + x, 0) / 1000;
  const solarGainPeakKw = surfaces.filter((s) => s.kind === 'window')
    .reduce((s, w) => s + w.areaM2 * w.factor * env.shgc * env.frameFactor * (env.balconyFactor[w.side] ?? 1) * env.solarPeakKwPerM2[w.side], 0);
  const capacityKwhPerK = g.area * env.capacityKwhPerKM2;

  // 제습 부하 계수(kW per g/kg): 공기 밀도 1.2 kg/m³ × 환기량(m³/s) × 증발잠열 2,501 kJ/kg ÷ 1,000. 환기 열손실과 같은 환기횟수·체적
  const latentKwPerGkg = (1.2 * ((env.ach * g.area * t.clearHeightM) / 3600) * 2501) / 1000;

  const d0 = p.unit.design, a0 = p.unit.asBuilt;
  const design = { ...d0, areaM2: g.area, uaKwPerK, capacityKwhPerK, latentKwPerGkg };
  const asBuilt = { ...a0,
    latentKwPerGkg: latentKwPerGkg * (a0.latentKwPerGkg / d0.latentKwPerGkg),
    uaKwPerK: uaKwPerK * (a0.uaKwPerK / d0.uaKwPerK),
    capacityKwhPerK: capacityKwhPerK * (a0.capacityKwhPerK / d0.capacityKwhPerK),
    solarGainPeakKw: solarGainPeakKw * (a0.solarGainPeakKw / p.weather.solarGainPeakKw) };
  return {
    unit, surfaces, breakdownW, uaKwPerK, solarGainPeakKw, capacityKwhPerK, areaM2: g.area,
    params: { ...p, unit: { ...p.unit, design, asBuilt }, weather: { ...p.weather, solarGainPeakKw } },
  };
}
