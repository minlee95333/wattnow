// 바닥 격자 위의 공간 분포(채광·온도·신선 공기)를 평면 기하로 계산한다. 화면은 모른다(색·그리기는 web/home3d.js).
// 정밀도가 서로 다른 세 가지라 구분해 둔다:
//   채광   = 창 기하로 푸는 닫힌식. 직달광은 해 방향 반직선이 창 높이(문턱~상단)를 지나는지, 천공광은 균일 하늘의 형태계수.
//            빠진 것: 실내 반사광, 바깥 건물의 가림, 유리의 입사각별 투과율 → 창에서 먼 곳은 실제보다 어둡게 나온다
//   온도   = 집 전체 평균(실시간 트윈의 실내 온도, 한 덩어리 모델)을 중심으로 한 분포 근사. 방별 열 계산이 아니다.
//            평균은 항상 트윈 값과 같게 맞춘다(분포가 요금 계산을 바꾸지 않는다). 방별(다구역) 모델이 생기면 tempField만 갈아끼운다
//   신선 공기 = 환기구에서 문을 지나 걸어가는 거리로 줄어드는 도달 정도(0~1). 기류 계산이 아니다
// 계수는 params.field(예시값). 좌표 [x, z]는 평면과 같다(x = 남쪽 앞면에서 안쪽, z = 서→동), 높이는 바닥에서 m

const EPS = 1e-9;

// 3D용 평면(building.json의 view: 벽 중심선, 문 자리는 비움, 창은 붙은 벽 기준 from~to)을 계산용으로: 창 열림 구간을 절대 좌표 선분으로
// 창이 붙은 벽은 walls에도 들어 있다(3D는 그 벽의 문턱 아래만 그린다). 여기서는 그 벽을 "창 구간(문턱~상단만 빛이 지남) + 양옆 남는 벽"으로 나눈다
export function planOf({ walls, windows }) {
  const same = (a, b) => a.every((v, i) => v === b[i]);
  const solid = walls.filter((s) => !windows.some((w) => same(s, w.wall)));
  const open = windows.map((w) => {
    const [x1, z1, x2, z2] = w.wall, len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    const pt = (d) => [x1 + ux * d, z1 + uz * d];
    for (const [a, b] of [[0, w.from], [w.to, len]]) if (b - a > 0.02) solid.push([...pt(a), ...pt(b)]); // 창 옆에 남는 벽(1~2cm 틈은 창틀로 본다)
    return { seg: [...pt(w.from), ...pt(w.to)], sillM: w.sillM, headM: w.headM };
  });
  return { walls: solid, windows: open };
}

// 방(직사각형)들을 덮는 바닥 격자. room[i] = 그 칸이 속한 방 번호(없으면 -1)
export function makeGrid(rooms, cell) {
  const x0 = Math.min(...rooms.map((r) => r.x)), z0 = Math.min(...rooms.map((r) => r.z));
  const nx = Math.ceil((Math.max(...rooms.map((r) => r.x + r.w)) - x0) / cell), nz = Math.ceil((Math.max(...rooms.map((r) => r.z + r.d)) - z0) / cell);
  const at = (i) => [x0 + ((i % nx) + 0.5) * cell, z0 + (Math.floor(i / nx) + 0.5) * cell];
  const room = Int16Array.from({ length: nx * nz }, (_, i) => { const [x, z] = at(i); return rooms.findIndex((r) => x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d); });
  return { cell, nx, nz, x0, z0, n: nx * nz, room, at };
}

// 점 (px,pz)에서 (dx,dz) 방향으로 가는 선이 선분과 만나는 위치 t(방향 벡터의 배수, 0 < t ≤ maxT). 안 만나면 -1
function cross(px, pz, dx, dz, [x1, z1, x2, z2], maxT = Infinity) {
  const ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex;
  if (Math.abs(den) < EPS) return -1;
  const t = ((x1 - px) * ez - (z1 - pz) * ex) / den, u = ((x1 - px) * dz - (z1 - pz) * dx) / den;
  return t > EPS && t <= maxT && u >= 0 && u <= 1 ? t : -1;
}

// 직달광: 바닥의 한 점에서 해 쪽으로 간 선이 벽에 막히지 않고 창을 문턱~상단 높이로 지나는가. 지난 유리 장수(0 = 그늘)
// 벽은 천장까지 막혀 있고 문 자리는 열려 있다고 본다. 창을 하나도 안 지나면(현관문 틈 등) 하늘이 아니다
function sunGlazings(px, pz, sun, plan) {
  for (const w of plan.walls) if (cross(px, pz, sun.dx, sun.dz, w) > 0) return 0;
  const tan = Math.tan(sun.el);
  let n = 0;
  for (const w of plan.windows) {
    const t = cross(px, pz, sun.dx, sun.dz, w.seg); // (dx,dz)가 단위 벡터라 t = 수평 거리(m)
    if (t < 0) continue;
    if (t * tan < w.sillM || t * tan > w.headM) return 0;
    n++;
  }
  return n;
}

// 수평면의 한 점에서 본, 그 면에 수직인 직사각형(폭 W, 높이 H, 한 꼭짓점이 점에서 내린 수선의 발, 거리 D)의 형태계수
export const cornerFactor = (W, H, D) => { const r = Math.hypot(D, H); return (Math.atan(W / D) - (D / r) * Math.atan(W / r)) / (2 * Math.PI); };

// 천공광 계수(0~0.5): 균일한 밝기의 하늘일 때 "바닥 조도 ÷ 바깥 수평면 천공 조도". 창마다 형태계수를 더한다(유리 투과율은 daylight에서)
// 창을 가로로 STRIPS등분해 각 조각이 벽에 가리지 않을 때만 센다(일부만 보이는 창). 기하만의 함수라 평면마다 한 번 계산해 둔다
const STRIPS = 6;
export function skyFactors(grid, plan) {
  const out = new Float32Array(grid.n);
  const corner = (u, H, D) => Math.sign(u) * cornerFactor(Math.abs(u), H, D);
  for (let i = 0; i < grid.n; i++) {
    if (grid.room[i] < 0) continue;
    const [px, pz] = grid.at(i);
    for (const w of plan.windows) {
      const [x1, z1, x2, z2] = w.seg, len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      const s0 = (px - x1) * ux + (pz - z1) * uz, D = Math.abs((px - x1) * uz - (pz - z1) * ux); // 수선의 발 위치, 창 면까지 거리
      if (D < EPS) continue;
      for (let k = 0; k < STRIPS; k++) {
        const a = (len * k) / STRIPS, b = (len * (k + 1)) / STRIPS, mx = x1 + ux * (a + b) / 2, mz = z1 + uz * (a + b) / 2;
        if (plan.walls.some((wall) => cross(px, pz, mx - px, mz - pz, wall, 1 - 1e-6) > 0)) continue;
        out[i] += (corner(b - s0, w.headM, D) - corner(a - s0, w.headM, D)) - (corner(b - s0, w.sillM, D) - corner(a - s0, w.sillM, D));
      }
    }
  }
  return out;
}

// 채광(바닥 조도, lux). sun = { el(고도 rad), dx, dz(해 쪽 수평 단위 벡터) }
// sky = { directLux(바깥 수평면 직달 조도), diffuseLux(바깥 수평면 천공 조도), glassT(유리 한 장 투과율) }
// 반환 { lux, sun }: sun[i] = 그 칸의 직달 조도 ÷ 바깥 직달 조도(0 = 그늘). 온도 분포의 햇볕 자리 계산에 쓴다
export function daylight(grid, plan, sun, sky, factors = skyFactors(grid, plan)) {
  const frac = sky.directLux > 0 ? sunMask(grid, plan, sun, sky.glassT) : new Float32Array(grid.n);
  const lux = Float32Array.from(frac, (f, i) => (grid.room[i] < 0 ? 0 : sky.diffuseLux * sky.glassT * factors[i] + sky.directLux * f));
  return { lux, sun: frac };
}

// 볕 든 자리: 칸마다 직달광이 닿으면 지나온 유리의 투과율(glassT^장수), 그늘이면 0
// 화면은 볕의 경계가 계단처럼 보이지 않게 이 함수만 더 촘촘한 격자로 한 번 더 부른다(web/home3d.js)
export function sunMask(grid, plan, sun, glassT) {
  const out = new Float32Array(grid.n);
  if (!(sun.el > 0)) return out;
  for (let i = 0; i < grid.n; i++) {
    if (grid.room[i] < 0) continue;
    const k = sunGlazings(...grid.at(i), sun, plan);
    if (k) out[i] = glassT ** k;
  }
  return out;
}

// 바깥 조도(lux): c = params.field.daylight, sinEl = sin(해 고도), solar = 날씨의 일사 비율(맑음 1)
//   directNormal = 해를 정면으로 본 면의 직달 조도, directLux = 수평면의 직달 조도(× sin 고도), diffuseLux = 수평면의 천공 조도.
//   천공은 흐려도 절반은 남고 해가 낮으면 준다고 본다(근사)
export function skyLux(c, sinEl, solar) {
  const up = Math.max(0, sinEl), directNormal = up > 0 ? c.directNormalLux * solar : 0;
  return { directNormal, directLux: directNormal * up, diffuseLux: c.diffuseHorizLux * (0.5 + 0.5 * solar) * Math.sqrt(up), glassT: c.glassT };
}

// 창으로 들어오는 햇빛의 양(상대값, lux·㎡): 창마다 면적 × 유리 투과율 × (창 면에 수직인 직달 성분 + 천공의 절반).
// 창의 바깥쪽은 평면 중심(center)에서 먼 쪽으로 본다. 다른 건물·발코니 난간의 가림은 넣지 않았다.
// 실시간 트윈의 일사 취득은 "설계 최대값 × 이 값 ÷ 한 해 중 맑은 날의 최대값"으로 쓴다: 크기는 설계값에 묶어 두고, 시각·계절·창 방향에 따른 변화만 기하에서 가져온다
export function windowFlux(plan, sun, sky, center) {
  let flux = 0;
  for (const w of plan.windows) {
    const [x1, z1, x2, z2] = w.seg, len = Math.hypot(x2 - x1, z2 - z1);
    let nx = (z2 - z1) / len, nz = -(x2 - x1) / len;
    if (nx * ((x1 + x2) / 2 - center[0]) + nz * ((z1 + z2) / 2 - center[1]) < 0) (nx = -nx), (nz = -nz);
    const facing = sun.el > 0 ? Math.max(0, Math.cos(sun.el) * (nx * sun.dx + nz * sun.dz)) : 0;
    flux += len * (w.headM - w.sillM) * sky.glassT * (sky.directNormal * facing + 0.5 * sky.diffuseLux);
  }
  return flux;
}

// 조명 하나가 바닥에 만드는 조도(lux): 높이 mountM에 달린 점광원이 아래쪽 반구로 고르게 빛을 낸다고 본다 → E = 광속 ÷ 2π × h ÷ (h² + r²)^1.5
// 벽에 가린 칸은 0(문 자리로는 비친다). 반사광과 기구마다 다른 배광은 넣지 않았다. 바닥 전체에 떨어지는 빛의 합은 광속과 같다(테스트)
export function lampLux(grid, plan, [lx, lz], lumens, mountM) {
  const out = new Float32Array(grid.n), intensity = lumens / (2 * Math.PI);
  for (let i = 0; i < grid.n; i++) {
    if (grid.room[i] < 0) continue;
    const [x, z] = grid.at(i), dx = lx - x, dz = lz - z;
    if (plan.walls.some((w) => cross(x, z, dx, dz, w, 1) > 0)) continue;
    out[i] = (intensity * mountM) / (mountM ** 2 + dx * dx + dz * dz) ** 1.5;
  }
  return out;
}

// 문을 지나 걸어가는 거리(m): sources [[x,z], ...]에서 격자 4방향으로 퍼져 나간다. 벽과 창(유리)은 막고 문 자리는 지난다. 못 가는 칸은 Infinity
export function distanceField(grid, plan, sources) {
  const { n, nx, cell, room } = grid, blockers = [...plan.walls, ...plan.windows.map((w) => w.seg)];
  const open = (i, j) => { const [ax, az] = grid.at(i), [bx, bz] = grid.at(j); return !blockers.some((s) => cross(ax, az, bx - ax, bz - az, s, 1) > 0); };
  const dist = new Float32Array(n).fill(Infinity), queue = [];
  for (const [sx, sz] of sources) { // 출발 칸 = 그 점에서 가장 가까운 방 안의 칸(기기는 벽에 붙어 있기도 하다)
    let best = -1, bd = Infinity;
    for (let i = 0; i < n; i++) { if (room[i] < 0) continue; const [x, z] = grid.at(i), d = (x - sx) ** 2 + (z - sz) ** 2; if (d < bd) (bd = d), (best = i); }
    if (best >= 0 && dist[best] !== 0) (dist[best] = 0), queue.push(best);
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], col = i % nx;
    for (const j of [col > 0 ? i - 1 : -1, col < nx - 1 ? i + 1 : -1, i - nx, i + nx]) {
      // 방 경계는 도면을 눈으로 읽은 것이라 방과 방 사이에 어느 방에도 안 든 칸이 있다: 그런 칸도 지나간다(막는 것은 벽뿐)
      if (j < 0 || j >= n || dist[j] !== Infinity || !open(i, j)) continue;
      dist[j] = dist[i] + cell;
      queue.push(j);
    }
  }
  return dist;
}

// 창에 붙은 칸들(바깥 추위·더위가 들어오는 자리)의 좌표: distanceField의 출발점으로 쓴다
export const windowPoints = (plan, step) => plan.windows.flatMap(({ seg: [x1, z1, x2, z2] }) => {
  const k = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / step));
  return Array.from({ length: k + 1 }, (_, i) => [x1 + ((x2 - x1) * i) / k, z1 + ((z2 - z1) * i) / k]);
});

// 온도 분포(℃) 근사. dist = { win, ac }(distanceField), s = { Tin, Tout, coolLoad(냉방 출력 ÷ 최대, 0~1), heatKw(난방이 바닥에 넣는 열, 없으면 0), sun(daylight의 sun, 없으면 그늘) }
// c = params.field.temp. unheated[i 방 번호] = 난방 구역 밖(발코니·다용도실)
//   창가: 바깥과의 온도 차에 비례해 창에서 멀어질수록 줄어든다 · 에어컨: 켜져 있으면 바람이 닿는 가까운 곳부터 · 햇볕 자리: 조금 따뜻
// 난방 구역의 공기 온도 평균은 Tin과 같다(분포는 평균을 옮기지 않는다)
//   바닥 난방: 난방 구역의 바닥 면은 공기보다 "열 흐름 ÷ 바닥 표면 열전달계수"만큼 따뜻하다 = heatKw ÷ (c.floorHWm2K × 난방 구역 면적).
//   평균을 맞춘 뒤에 더한다(바닥 면의 온도이지 공기 온도가 아니다). 난방을 켜면 바로 보이고, 끄면 사라진다
export function tempField(grid, dist, s, c, unheated = []) {
  const out = new Float32Array(grid.n).fill(NaN), gap = s.Tin - s.Tout;
  let sum = 0, cnt = 0;
  for (let i = 0; i < grid.n; i++) {
    const r = grid.room[i];
    if (r < 0) continue;
    out[i] = -c.envelopeK * gap * Math.exp(-dist.win[i] / c.envelopeLenM) - c.acDropC * s.coolLoad * Math.exp(-dist.ac[i] / c.acLenM)
      + c.sunRiseC * (s.sun?.[i] ?? 0) - (unheated[r] ? c.unheatedK * gap : 0);
    if (!unheated[r]) (sum += out[i]), cnt++;
  }
  const shift = s.Tin - (cnt ? sum / cnt : 0);
  const floorRise = cnt && s.heatKw ? (s.heatKw * 1000) / (c.floorHWm2K * cnt * grid.cell ** 2) : 0;
  for (let i = 0; i < grid.n; i++) out[i] += shift + (grid.room[i] >= 0 && !unheated[grid.room[i]] ? floorRise : 0);
  return out;
}

// 신선 공기 도달 정도(0~1): 환기장치가 켜져 있을 때 환기구에서 걸어가는 거리로 줄어든다
export const ventField = (grid, distVent, on, lenM) => Float32Array.from({ length: grid.n }, (_, i) => (on && grid.room[i] >= 0 ? Math.exp(-distVent[i] / lenM) : 0));
