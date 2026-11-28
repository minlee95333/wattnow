import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOf, makeGrid, cornerFactor, skyFactors, daylight, sunMask, lampLux, distanceField, windowPoints, tempField, ventField } from '../src/field.js';
import { building } from '../src/building.js';
import { params } from '../src/scenario.js';
import { layoutFor, planFor, declutter } from '../web/layouts.js';

// 시험용 방: 4 × 4m, 남쪽 벽(x = 0)에 폭 2m 창(z 1~3, 문턱 0.3m, 상단 2.4m). 남 = −x
const ROOM = [{ id: 'r', x: 0, z: 0, w: 4, d: 4 }];
const box = (extra = []) => planOf({
  walls: [[0, 0, 0, 1], [0, 3, 0, 4], [0, 0, 4, 0], [4, 0, 4, 4], [0, 4, 4, 4], ...extra],
  windows: [{ wall: [0, 1, 0, 3], from: 0, to: 2, sillM: 0.3, headM: 2.4 }],
});
const SOUTH = (elDeg) => ({ el: (elDeg * Math.PI) / 180, dx: -1, dz: 0 });
const SKY = { directLux: 40000, diffuseLux: 10000, glassT: 0.7 };

test('형태계수 닫힌식이 수치 적분과 맞는다 (근사를 정밀 계산으로 검증)', () => {
  // 수평면의 점에서 본 수직 직사각형: F = ∫ cosθ1·cosθ2 / (π r²) dA. 점 (0,0,0), 직사각형은 x = D 평면의 y 0~W, 높이 0~H
  const numeric = (W, H, D, n = 400) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const y = ((i + 0.5) * W) / n, z = ((j + 0.5) * H) / n, r2 = D * D + y * y + z * z;
      s += ((z / Math.sqrt(r2)) * (D / Math.sqrt(r2))) / (Math.PI * r2);
    }
    return (s * W * H) / (n * n);
  };
  for (const [W, H, D] of [[2, 2.4, 1], [1, 1, 3], [3.6, 2.5, 0.5], [0.5, 2, 4]]) {
    const f = cornerFactor(W, H, D), g = numeric(W, H, D);
    assert.ok(Math.abs(f - g) / g < 0.01, `W${W} H${H} D${D}: 닫힌식 ${f} / 수치 ${g}`);
  }
  assert.ok(cornerFactor(1e6, 1e6, 1) < 0.25 + 1e-6 && cornerFactor(1e6, 1e6, 1) > 0.249, '무한히 큰 벽의 한쪽 절반은 0.25');
});

test('직달광: 해가 창 높이(문턱~상단)를 지나는 자리에만 닿고, 벽 뒤와 밤에는 닿지 않는다', () => {
  const grid = makeGrid(ROOM, 0.25), plan = box(), tan = Math.tan(Math.PI / 6);
  const day = daylight(grid, plan, SOUTH(30), SKY);
  const lit = [...day.sun.keys()].filter((i) => day.sun[i] > 0);
  assert.ok(lit.length > 20, `볕 든 칸 ${lit.length}`);
  for (const i of lit) {
    const [x, z] = grid.at(i);
    assert.ok(z > 1 && z < 3, `창 폭 밖(z ${z})에는 볕이 없다`); // 정남향 해
    assert.ok(x * tan >= 0.3 && x * tan <= 2.4, `창 높이를 지나는 거리(x ${x})`); // 문턱 그림자 안쪽 ~ 상단이 닿는 데까지
    assert.equal(day.sun[i], Math.fround(SKY.glassT), '유리 한 장');
  }
  // 창 바로 앞 문턱 그림자: x < 0.3 / tan30° = 0.52m 는 그늘
  assert.equal(day.sun[grid.nx * 8 + 0], 0);
  // 화면은 같은 판정을 더 촘촘한 격자로 한 번 더 부른다: 볕 든 면적은 격자 크기와 무관하게 같아야 한다(경계만 매끈해진다)
  const fine = makeGrid(ROOM, 0.25 / 4), area = (g, m) => m.filter((v) => v > 0).length * g.cell ** 2;
  const coarseArea = area(grid, day.sun), fineArea = area(fine, sunMask(fine, plan, SOUTH(30), SKY.glassT));
  assert.ok(Math.abs(coarseArea - fineArea) / fineArea < 0.1, `볕 든 면적 ${coarseArea} / ${fineArea} ㎡`);
  // 닫힌식: 창 폭 2m × (문턱 그림자 0.3 ÷ tan 부터 맞은편 벽 4m 까지. 상단이 닿는 2.4 ÷ tan = 4.16m 는 방보다 깊다)
  assert.ok(Math.abs(fineArea - 2 * (4 - 0.3 / tan)) < 0.15, `닫힌식 ${2 * (4 - 0.3 / tan)} ㎡, 계산 ${fineArea}`);
  // 해가 낮으면 깊이, 높으면 얕게 들어온다
  const depth = (el) => { const d = daylight(grid, plan, SOUTH(el), SKY); return Math.max(...[...d.sun.keys()].filter((i) => d.sun[i] > 0).map((i) => grid.at(i)[0])); };
  assert.ok(depth(20) > depth(60), `20° ${depth(20)}m / 60° ${depth(60)}m`);
  // 밤(고도 0 이하)과 창 없는 쪽(해가 북쪽)
  assert.ok(daylight(grid, plan, SOUTH(-5), { ...SKY, diffuseLux: 0 }).lux.every((v) => v === 0));
  assert.ok(daylight(grid, plan, { el: Math.PI / 6, dx: 1, dz: 0 }, SKY).sun.every((v) => v === 0));
  // 방 가운데 칸막이(z 0~4, x = 2) 뒤에는 볕도 천공광도 없다
  const walled = box([[2, 0, 2, 4]]), d2 = daylight(grid, walled, SOUTH(20), SKY);
  for (let i = 0; i < grid.n; i++) if (grid.at(i)[0] > 2) assert.equal(d2.lux[i], 0);
});

test('천공광: 창에서 멀어질수록 줄고, 조도는 바깥 천공 조도 × 유리 투과율 × 계수', () => {
  const grid = makeGrid(ROOM, 0.25), plan = box(), f = skyFactors(grid, plan);
  const row = (ix) => f[grid.nx * 8 + ix]; // z = 2.125 (창 가운데 줄)
  assert.ok(row(3) > row(8) && row(8) > row(15), `${row(3)} > ${row(8)} > ${row(15)}`);
  assert.ok(row(0) < row(3), '창 바로 밑은 문턱에 가려 조금 덜 밝다');
  assert.ok(Math.max(...f) < 0.5 && Math.min(...f) >= 0, '계수는 0~0.5');
  const night = daylight(grid, plan, SOUTH(-5), SKY, f);
  assert.ok(Math.abs(night.lux[grid.nx * 8 + 4] - SKY.diffuseLux * SKY.glassT * row(4)) < 1e-2);
});

test('걸어가는 거리: 벽은 막고 문 자리는 지난다', () => {
  const grid = makeGrid(ROOM, 0.25);
  // 칸막이 x = 2, z 0~3 (z 3~4는 문 자리)
  const plan = box([[2, 0, 2, 3]]), d = distanceField(grid, plan, [[0.6, 0.6]]);
  const at = (x, z) => d[Math.floor(z / 0.25) * grid.nx + Math.floor(x / 0.25)];
  assert.equal(at(0.6, 0.6), 0);
  assert.ok(at(3.6, 0.6) > 6, `문으로 돌아가는 거리 ${at(3.6, 0.6)}m (직선 3m)`);
  assert.ok(Math.abs(at(1.6, 0.6) - 1) < 0.01);
  const sealed = distanceField(grid, box([[2, 0, 2, 4]]), [[0.6, 0.6]]);
  assert.equal(sealed[grid.nx - 1], Infinity, '막힌 방에는 닿지 않는다');
});

test('온도 분포: 평균은 트윈의 실내 온도 그대로, 창가는 바깥 쪽으로·에어컨 앞은 차게·볕 든 곳은 따뜻하게', () => {
  const grid = makeGrid(ROOM, 0.25), plan = box(), c = params.field.temp;
  const dist = { win: distanceField(grid, plan, windowPoints(plan, 0.125)), ac: distanceField(grid, plan, [[3.8, 3.8]]) };
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const near = grid.nx * 8, far = grid.nx * 8 + 15; // 창 앞 / 맞은편
  for (const s of [{ Tin: 21, Tout: -5, coolLoad: 0 }, { Tin: 26, Tout: 33, coolLoad: 1 }, { Tin: 22, Tout: 22, coolLoad: 0.5 }]) {
    const t = tempField(grid, dist, s, c);
    assert.ok(Math.abs(mean([...t]) - s.Tin) < 1e-4, `평균 ${mean([...t])} = ${s.Tin}`);
  }
  const winter = tempField(grid, dist, { Tin: 21, Tout: -5, coolLoad: 0 }, c);
  assert.ok(winter[near] < winter[far] - 1, `겨울 창가 ${winter[near]} < 안쪽 ${winter[far]}`);
  const summer = tempField(grid, dist, { Tin: 26, Tout: 33, coolLoad: 1 }, c);
  assert.ok(summer[near] > summer[grid.n - 1] + 2, `여름 창가 ${summer[near]} > 에어컨 앞 ${summer[grid.n - 1]}`);
  // 냉방이 꺼지면 에어컨 앞이 따로 차지 않다
  const off = tempField(grid, dist, { Tin: 26, Tout: 26, coolLoad: 0 }, c);
  assert.ok(Math.max(...off) - Math.min(...off) < 1e-4);
  // 바닥 난방: 난방 구역의 바닥 면이 공기보다 "열 ÷ (표면 열전달계수 × 면적)"만큼 따뜻하다. 4 × 4m에 1.6kW, 10 W/㎡K → +10℃
  const base = { Tin: 21, Tout: -5, coolLoad: 0 }, heated = tempField(grid, dist, { ...base, heatKw: 1.6 }, c);
  assert.ok(Math.abs(mean([...heated]) - (21 + 1600 / (c.floorHWm2K * 16))) < 1e-3, `난방 중 바닥 평균 ${mean([...heated])}`);
  assert.ok(Math.abs((heated[far] - winter[far]) - 1600 / (c.floorHWm2K * 16)) < 1e-3, '분포 무늬는 그대로, 고르게 오른다');
  // 난방 구역 밖(발코니)은 바닥 난방이 없어 오르지 않는다
  const two = makeGrid([{ id: 'a', x: 0, z: 0, w: 2, d: 4 }, { id: 'b', x: 2, z: 0, w: 2, d: 4 }], 0.25);
  const flat = { win: new Float32Array(two.n).fill(Infinity), ac: new Float32Array(two.n).fill(Infinity) };
  const split = tempField(two, flat, { Tin: 20, Tout: 20, coolLoad: 0, heatKw: 0.8 }, c, [false, true]);
  assert.ok(Math.abs(split[0] - 30) < 1e-3 && Math.abs(split[two.nx - 1] - 20) < 1e-3, `난방 구역 ${split[0]} / 구역 밖 ${split[two.nx - 1]}`);
  // 볕 든 칸이 그늘보다 따뜻하다
  const day = daylight(grid, plan, SOUTH(30), SKY), sunny = tempField(grid, dist, { Tin: 22, Tout: 22, coolLoad: 0, sun: day.sun }, c);
  const lit = [...day.sun.keys()].find((i) => day.sun[i] > 0);
  assert.ok(day.sun[0] === 0 && sunny[lit] > sunny[0] + 1, '볕 든 칸이 그늘진 구석보다 따뜻하다');
});

test('신선 공기: 환기장치가 꺼지면 0, 켜지면 환기구에서 멀수록 줄어든다', () => {
  const grid = makeGrid(ROOM, 0.25), d = distanceField(grid, box(), [[0.1, 0.1]]);
  assert.ok(ventField(grid, d, false, 4).every((v) => v === 0));
  const on = ventField(grid, d, true, 4);
  assert.ok(on[0] > 0.9 && on[grid.n - 1] < on[0] && on[grid.n - 1] > 0);
});

test('조명: 바로 아래는 광속 ÷ (2π h²), 멀수록 어둡고 벽 뒤는 0, 넓은 바닥에 떨어지는 빛의 합은 광속과 같다', () => {
  const lm = 2500, h = 2.3;
  const big = makeGrid([{ id: 'f', x: 0, z: 0, w: 60, d: 60 }], 0.25), lux = lampLux(big, planOf({ walls: [], windows: [] }), [30, 30], lm, h);
  const at = (x, z) => lux[Math.floor(z / 0.25) * big.nx + Math.floor(x / 0.25)];
  assert.ok(Math.abs(at(30, 30) - lm / (2 * Math.PI * h * h)) / at(30, 30) < 0.02, `바로 아래 ${at(30, 30)} lx`);
  assert.ok(at(30, 30) > at(32, 30) && at(32, 30) > at(36, 30) && at(36, 30) > 0);
  // 아래 반구로 낸 빛은 모두 바닥에 떨어진다: 반지름 30m 안에 1 − h/√(h² + 30²) = 92% 이상
  const total = lux.reduce((s, v) => s + v, 0) * 0.25 ** 2;
  assert.ok(total > 0.92 * lm && total < lm, `바닥에 떨어진 빛 ${total} lm / 광속 ${lm} lm`);
  // 칸막이(x = 2) 뒤는 비치지 않는다
  const grid = makeGrid(ROOM, 0.25), walled = lampLux(grid, box([[2, 0, 2, 4]]), [1, 2], lm, h);
  for (let i = 0; i < grid.n; i++) assert.ok(grid.at(i)[0] < 2 ? walled[i] > 0 : walled[i] === 0);
});

test('IFC 평면(84㎡ AH형): 겨울 한낮 남쪽 방에는 볕이 들고 창 없는 욕실은 어둡다, 값은 모두 유한하다', () => {
  const tpl = building.templates[building.building.viewTemplate], rooms = layoutFor('IFC', tpl).rooms;
  const plan = planOf(planFor(tpl)), c = params.field, grid = makeGrid(rooms, c.cellM);
  assert.equal(plan.windows.length, 6);
  // 창이 붙은 벽은 평면 데이터의 벽 목록에도 들어 있다: 그 벽이 창을 통째로 막지 않게 나눠졌는지
  for (const w of plan.windows) assert.ok(!plan.walls.some((s) => s.every((v, i) => Math.abs(v - w.seg[i]) < 0.05)), '창 구간이 벽으로 남아 있지 않다');
  const el = (29 * Math.PI) / 180; // 서울 1월 남중 고도 약 31°
  const sky = { directLux: c.daylight.directNormalLux * Math.sin(el), diffuseLux: c.daylight.diffuseHorizLux, glassT: c.daylight.glassT };
  const day = daylight(grid, plan, { el, dx: -1, dz: 0 }, sky);
  const of = (id) => { const r = rooms.findIndex((x) => x.id === id); return [...day.lux.keys()].filter((i) => grid.room[i] === r).map((i) => day.lux[i]); };
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  assert.ok(of('living').some((v) => v > 10000), '거실에 직달광이 든다');
  assert.ok(mean(of('living')) > 20 * mean(of('bath2')), `거실 ${mean(of('living'))} lx / 욕실 ${mean(of('bath2'))} lx`);
  assert.ok(day.lux.every(Number.isFinite));
  // 밤에는 전부 0
  assert.ok(daylight(grid, plan, { el: -0.3, dx: -1, dz: 0 }, { ...sky, directLux: 0, diffuseLux: 0 }).lux.every((v) => v === 0));
  // 에어컨·환기구에서 집 안 모든 방에 걸어서 닿는다(문 자리가 뚫려 있다)
  const place = layoutFor('IFC', tpl).place, dAc = distanceField(grid, plan, [place.ac.at]);
  const unreachable = rooms.filter((r, k) => ![...dAc.keys()].some((i) => grid.room[i] === k && dAc[i] < Infinity)).map((r) => r.id);
  assert.deepEqual(unreachable, [], '에어컨에서 닿지 않는 방');
  const t = tempField(grid, { win: distanceField(grid, plan, windowPoints(plan, c.cellM / 2)), ac: dAc }, { Tin: 21, Tout: -3, coolLoad: 0, sun: day.sun }, c.temp, rooms.map((r) => !!r.unheated));
  assert.ok([...t].every((v, i) => grid.room[i] < 0 || Number.isFinite(v)));
});

test('이름표 겹침 정리: 겹치는 이름표는 순위가 앞선 하나만 남고, 겹치지 않는 것은 모두 보인다', () => {
  const at = (x, y, rank = 2) => ({ rank, box: [x, y, x + 60, y + 20] });
  // 떨어져 있으면 모두 보인다. 맞닿기만 한 것(모서리 공유)은 겹친 것이 아니다
  assert.deepEqual(declutter([at(0, 0), at(100, 0), at(0, 50)]), [true, true, true]);
  assert.deepEqual(declutter([at(0, 0), at(60, 0), at(0, 20)]), [true, true, true]);
  // 주방처럼 셋이 한 자리에 몰리면 먼저 온 하나만
  assert.deepEqual(declutter([at(0, 0), at(10, 5), at(20, 10)]), [true, false, false]);
  // 켜진 기기(순위 1)가 꺼진 기기(2)를 밀어내고, 가리킨 기기(0)가 그 둘을 밀어낸다. 입력 순서는 그대로 돌려준다
  assert.deepEqual(declutter([at(0, 0), at(10, 5, 1)]), [false, true]);
  assert.deepEqual(declutter([at(0, 0), at(10, 5, 1), at(20, 10, 0)]), [false, false, true]);
  // 밀려난 이름표는 자리를 차지하지 않는다: A-B-C가 사슬처럼 겹칠 때 B가 숨으면 C는 보인다
  assert.deepEqual(declutter([at(0, 0), at(50, 0), at(100, 0)]), [true, false, true]);
  assert.deepEqual(declutter([]), []);
});
