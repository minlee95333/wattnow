import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseShell } from '../web/shell.js';
import { building } from '../src/building.js';

const file = readFileSync(join(import.meta.dirname, '..', building.building.shell.file));
const shell = parseShell(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

test('동 외형(GLB): 지상 20층, 층고 2.8m, 층마다 벽·슬래브·창 묶음이 있다', () => {
  assert.equal(shell.floors, 20);
  assert.equal(shell.floorY.length, 20);
  for (let i = 1; i < 20; i++) assert.ok(Math.abs(shell.floorY[i] - shell.floorY[i - 1] - 2.8) < 1e-6, `${i + 1}층 층고`);
  for (let f = 1; f <= 20; f++) for (const kind of ['wall', 'slab', 'glass0', 'glass1']) assert.ok(shell.parts.some((p) => p.floor === f && p.kind === kind), `${f}층 ${kind}`);
  assert.ok(shell.parts.some((p) => p.floor === 21), '옥상 묶음');
});

test('동 외형(GLB): 좌표가 건물 외곽 안에 있고 인덱스가 정점 범위를 벗어나지 않는다', () => {
  const [sx, sy, sz] = shell.sizeM;
  let tris = 0;
  for (const p of shell.parts) {
    const n = p.positions.length / 3;
    tris += p.indices.length / 3;
    for (let i = 0; i < p.positions.length; i += 3) {
      assert.ok(p.positions[i] >= -0.01 && p.positions[i] <= sx + 0.01 && p.positions[i + 2] >= -0.01 && p.positions[i + 2] <= sz + 0.01 && p.positions[i + 1] <= sy + 0.01, `F${p.floor}/${p.kind} 좌표`);
    }
    assert.ok(p.indices.every((i) => i < n), `F${p.floor}/${p.kind} 인덱스`);
    // 층 묶음은 제 층 높이에 있어야 위층부터 걷어낼 수 있다(1층 벽은 지하로 내려가는 벽을 포함)
    if (p.floor >= 2 && p.floor <= 20 && p.kind === 'wall') assert.ok(Math.abs(p.positions.reduce((m, v, i) => (i % 3 === 1 ? Math.min(m, v) : m), Infinity) - shell.floorY[p.floor - 1]) < 1.5, `${p.floor}층 벽 높이`);
  }
  assert.equal(tris, shell.triangles);
});

test('동 외형(GLB): 랜딩 화면이 감당할 크기다 (삼각형 15만 개, 3MB 이하)', () => {
  assert.ok(shell.triangles <= 150000, `삼각형 ${shell.triangles}`);
  assert.ok(file.byteLength <= 3e6, `파일 ${file.byteLength}바이트`);
});

test('동 외형(GLB): 시연 세대 자리가 건물 외곽 안이고 시연 층이 있다', () => {
  const [x, z] = building.building.shell.demoUnitAt, [dx, dz] = building.templates[building.building.viewTemplate].footprintM;
  assert.ok(x >= 0 && x + dx <= shell.sizeM[0] + 0.5 && z >= 0 && z + dz <= shell.sizeM[2], '세대 평면이 동 외곽 안');
  assert.ok(Number(building.demoUnit.split('-')[0]) <= shell.floors);
});
