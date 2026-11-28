// 해와 달의 위치(src/sky.js)와, 그것으로 구한 창 일사(src/field.js windowFlux)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, moonAt } from '../src/sky.js';
import { planOf, skyLux, windowFlux } from '../src/field.js';
import { params } from '../src/scenario.js';

const LAT = (37.5 * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const SUMMER = 171, WINTER = 354, EQUINOX = 79; // 6월 21일, 12월 21일, 3월 21일 무렵(1월 1일 = 0)

test('해: 남중 고도는 하지 76°·동지 29°·춘분 52.5°(서울), 정오에 정남, 아침엔 동쪽·저녁엔 서쪽', () => {
  assert.ok(Math.abs(deg(sunAt(SUMMER, 12, LAT).el) - (90 - 37.5 + 23.44)) < 0.2);
  assert.ok(Math.abs(deg(sunAt(WINTER, 12, LAT).el) - (90 - 37.5 - 23.44)) < 0.2);
  assert.ok(Math.abs(deg(sunAt(EQUINOX, 12, LAT).el) - 52.5) < 0.5);
  const noon = sunAt(WINTER, 12, LAT);
  assert.ok(noon.dx < -0.999 && Math.abs(noon.dz) < 0.01, '정오의 해는 남쪽(−x)');
  assert.ok(sunAt(EQUINOX, 8, LAT).z > 0.5 && sunAt(EQUINOX, 16, LAT).z < -0.5, '오전 동(+z), 오후 서(−z)');
  for (const s of [sunAt(40, 9.5, LAT), sunAt(200, 17, LAT)]) {
    assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 1) < 1e-9, '방향은 단위 벡터');
    assert.ok(Math.abs(Math.hypot(s.dx, s.dz) - 1) < 1e-9, '수평 방향도 단위 벡터');
  }
});

test('해: 낮 길이는 하지 약 14.6시간, 동지 약 9.4시간, 춘분 약 12시간', () => {
  const dayLength = (day) => { let h = 0; for (let t = 0; t < 24; t += 1 / 60) if (sunAt(day, t, LAT).el > 0) h += 1 / 60; return h; };
  assert.ok(Math.abs(dayLength(SUMMER) - 14.6) < 0.3, `하지 ${dayLength(SUMMER)}`);
  assert.ok(Math.abs(dayLength(WINTER) - 9.4) < 0.3, `동지 ${dayLength(WINTER)}`);
  assert.ok(Math.abs(dayLength(EQUINOX) - 12) < 0.3, `춘분 ${dayLength(EQUINOX)}`);
});

test('달: 보름에는 해 반대편(해 질 때 뜬다)·밝은 면 100%, 그믐에는 해 곁·0%. 2024-01-25가 보름', () => {
  const full = 24.7, dark = 10.5; // 2024-01-25 보름, 2024-01-11 삭 (1월 1일 = 0)
  assert.ok(moonAt(Math.floor(full), 17, LAT).lit > 0.98, '보름의 밝은 면');
  assert.ok(moonAt(Math.floor(dark), 12, LAT).lit < 0.02, '그믐의 밝은 면');
  // 보름: 한밤에 남쪽 하늘 높이, 한낮에는 지평선 아래
  assert.ok(moonAt(24, 24, LAT).el > 0.5 && moonAt(24, 12, LAT).el < 0);
  // 그믐: 해와 거의 같은 자리
  const s = sunAt(10, 12, LAT), m = moonAt(10, 12, LAT);
  assert.ok(Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z) < 0.15, '삭의 달은 해 곁');
  // 상현(삭에서 7.4일): 해보다 6시간쯤 늦게 남중한다 → 해 질 무렵 남쪽 하늘
  assert.ok(moonAt(18, 18, LAT).el > 0.4 && moonAt(18, 6, LAT).el < 0);
});

test('창 일사: 남쪽 창은 겨울 한낮에 가장 많이 받고, 밤에는 0, 흐리면 줄고, 북쪽 창은 직달을 받지 않는다', () => {
  const c = params.field.daylight;
  const south = planOf({ walls: [], windows: [{ wall: [0, 1, 0, 3], from: 0, to: 2, sillM: 0.3, headM: 2.4 }] }); // x = 0 벽(남쪽), 중심은 안쪽
  const north = planOf({ walls: [], windows: [{ wall: [8, 1, 8, 3], from: 0, to: 2, sillM: 0.3, headM: 2.4 }] });
  const flux = (plan, day, hour, solar = 1) => { const s = sunAt(day, hour, LAT); return windowFlux(plan, s, skyLux(c, Math.sin(s.el), solar), [4, 2]); };
  assert.equal(flux(south, WINTER, 0), 0, '밤');
  assert.ok(flux(south, WINTER, 12) > 1.5 * flux(south, SUMMER, 12), `남쪽 창: 겨울 ${flux(south, WINTER, 12)} > 여름 ${flux(south, SUMMER, 12)}(해가 높아 비껴 든다)`);
  assert.ok(flux(south, WINTER, 12) > flux(south, WINTER, 9) && flux(south, WINTER, 9) > 0);
  assert.ok(flux(south, WINTER, 12, 0.15) < 0.4 * flux(south, WINTER, 12), '흐린 날');
  // 북쪽 창은 천공광만: 한낮에도 남쪽 창보다 훨씬 적고, 날씨가 같으면 직달 성분이 없다
  const n = flux(north, WINTER, 12), s0 = sunAt(WINTER, 12, LAT), diffuseOnly = 2 * 2.1 * c.glassT * 0.5 * skyLux(c, Math.sin(s0.el), 1).diffuseLux;
  assert.ok(Math.abs(n - diffuseOnly) < 1e-6 && n < 0.2 * flux(south, WINTER, 12));
});
