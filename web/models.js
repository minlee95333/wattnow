// 3D 세대 모형 (화면 계층 전용). 형태·치수만 다루고 소비량은 코어 params에 있다.
// 모든 모형은 바닥 중심이 원점, 정면이 +z. 배치(위치·회전)는 home3d.js의 데이터가 정한다.
// 난수 없이 결정적으로 만든다(같은 화면이 항상 같게 그려짐).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const shared = new Map();
export function mat(color, o = {}) {
  const k = `${color}|${JSON.stringify(o)}`;
  if (!shared.has(k)) shared.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));
  return shared.get(k);
}
// 켜짐 표시용 재질은 기기마다 따로 만든다(켜고 끌 때 emissiveIntensity만 바꿈)
const glow = (color, emissive, o = {}) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.35, ...o });

const C = {
  white: 0xf3f2ee, steel: 0xc9cdd1, dark: 0x2b2e33, wood: 0xb8916a, woodDark: 0x6e5038, fabric: 0x8796a4,
  linen: 0xf2eee6, stone: 0x3d3e40, chrome: 0xd8dbde, wall: 0xf7f5f0, cap: 0x3a3c40, glass: 0xa9cde3,
};
const CHROME = { metalness: 0.6, roughness: 0.3 };

function add(parent, geo, m, [x, y, z], rot) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(...rot);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (g, [w, h, d], pos, m, r = 0) => add(g, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m, pos);
const cyl = (g, r, h, pos, m, rot, seg = 24) => add(g, new THREE.CylinderGeometry(r, r, h, seg), m, pos, rot);
const X90 = [Math.PI / 2, 0, 0];
function legs(g, w, d, h, m, r = 0.02, inset = 0.05) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, r, h, [sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)], m, null, 8);
}

// ---------------- 바닥 재질 (캔버스 텍스처, 결정적) ----------------
function canvasTex(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const WOOD = canvasTex((x) => {
  for (let i = 0; i < 8; i++) {
    const v = ((i * 37) % 7) - 3;
    x.fillStyle = `hsl(30, 34%, ${60 + v * 1.6}%)`;
    x.fillRect(0, i * 64, 512, 64);
    x.strokeStyle = 'rgba(90,60,30,0.07)';
    for (let k = 0; k < 9; k++) {
      const y = i * 64 + 4 + ((k * 13 + i * 5) % 58);
      x.beginPath();
      x.moveTo(0, y);
      for (let px = 0; px <= 512; px += 32) x.lineTo(px, y + Math.sin(px / 60 + k + i) * 1.5);
      x.stroke();
    }
    x.fillStyle = 'rgba(70,45,25,0.35)';
    x.fillRect(0, i * 64, 512, 1.5); // 판 경계
    x.fillRect((i * 173) % 512, i * 64, 1.5, 64); // 판 이음
  }
});
const TILE = canvasTex((x) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.fillStyle = `hsl(40, 8%, ${88 + (((i * 3 + j * 5) % 5) - 2) * 0.8}%)`;
    x.fillRect(i * 128, j * 128, 128, 128);
  }
  x.fillStyle = '#c9c5bd';
  for (let k = 0; k <= 4; k++) (x.fillRect(k * 128 - 1.5, 0, 3, 512), x.fillRect(0, k * 128 - 1.5, 512, 3));
});
function floorMat(kind, w, d) {
  const t = (kind === 'tile' ? TILE : WOOD).clone();
  t.repeat.set(w / (kind === 'tile' ? 2.4 : 2), d / (kind === 'tile' ? 2.4 : 2));
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, roughness: kind === 'tile' ? 0.45 : 0.6, emissive: 0xff6a2a, emissiveIntensity: 0 });
}

// ---------------- 골조: 바닥·벽·창·발코니 ----------------
export const WALL_H = 1.2; // 단면(컷어웨이) 높이
const WALL_T = 0.12;

/** 바닥 메시 배열을 돌려준다(바닥 난방 발열 표시에 쓰임). */
export function buildShell(scene, { rooms, walls, windows, balcony }) {
  // 평면 범위(벽 기준)로 지면·바닥판을 깐다. 돌출 발코니가 있으면 그만큼 넓힌다
  const xs = walls.flatMap((w) => [w[0], w[2]]), zs = walls.flatMap((w) => [w[1], w[3]]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const ground = add(scene, new THREE.PlaneGeometry(80, 80), mat(0xdde1da, { roughness: 1 }), [(x0 + x1) / 2, -0.17, (z0 + z1) / 2], [-Math.PI / 2, 0, 0]);
  ground.castShadow = false;
  ground.userData.ground = true; // 화면이 그림자 받을 면을 고를 때 쓰는 표식(우리 집 3D)
  const [bx0, bx1] = [(balcony ? balcony.x0 : x0) - 0.1, x1 + 0.1];
  box(scene, [bx1 - bx0, 0.12, z1 - z0 + 0.4], [(bx0 + bx1) / 2, -0.11, (z0 + z1) / 2], mat(0xc4c1ba, { roughness: 0.9 }));

  const floors = rooms.map((r) => {
    const m = add(scene, new THREE.BoxGeometry(r.w - 0.02, 0.1, r.d - 0.02), floorMat(r.floor, r.w, r.d), [r.x + r.w / 2, -0.05, r.z + r.d / 2]);
    m.castShadow = false;
    return m;
  });
  // 발코니(평면 밖 돌출형, 예시 평면만): 한 단 낮은 타일 바닥 + 유리 난간 + 화분. IFC 평면은 발코니가 방 목록 안에 있다
  if (balcony) buildBalcony(scene, balcony);
  return buildWalls(scene, floors, walls, windows);
}

function buildBalcony(scene, balcony) {
  const bw = -balcony.x0;
  add(scene, new THREE.BoxGeometry(bw, 0.06, 7.2), floorMat('tile', bw, 7.2), [balcony.x0 / 2, -0.08, 3.6]).castShadow = false;
  const rail = new THREE.Group();
  for (let z = 0; z <= 7.2 + 1e-6; z += 1.2) cyl(rail, 0.025, 1.0, [balcony.x0 + 0.05, 0.45, z], mat(C.chrome, CHROME), null, 10);
  cyl(rail, 0.03, 7.2, [balcony.x0 + 0.05, 0.96, 3.6], mat(C.chrome, CHROME), X90, 10);
  const railGlass = add(rail, new THREE.BoxGeometry(0.015, 0.8, 7.2), new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.22, depthWrite: false }), [balcony.x0 + 0.05, 0.48, 3.6]);
  railGlass.castShadow = false;
  scene.add(rail);
  for (const z of balcony.plants) scene.add(place(plant(1.1), [balcony.x0 / 2, z], 0, -0.05));
}

// 벽(컷어웨이 높이) + 창. 창은 붙은 벽 [x1,z1,x2,z2]와 그 벽 시작점에서의 from~to(m)로 지정
function buildWalls(scene, floors, walls, windows) {
  const wallMat = mat(C.wall, { roughness: 0.9 }), capMat = mat(C.cap, { roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false });
  const frameMat = mat(0x5b5f66, { roughness: 0.5, metalness: 0.3 });
  for (const [x1, z1, x2, z2] of walls) {
    const horiz = z1 === z2, len = horiz ? x2 - x1 : z2 - z1;
    const seg = (s0, s1, y0, y1, m, t = WALL_T) => {
      const c = (s0 + s1) / 2, size = horiz ? [s1 - s0, y1 - y0, t] : [t, y1 - y0, s1 - s0];
      const piece = box(scene, size, horiz ? [x1 + c, (y0 + y1) / 2, z1] : [x1, (y0 + y1) / 2, z1 + c], m);
      piece.userData.wall = [x1, z1, x2, z2]; // 어느 벽의 조각인지(화면이 외벽만 골라 그림자를 드리울 때 쓴다)
      return piece;
    };
    const wins = windows.filter((w) => w.wall.join() === [x1, z1, x2, z2].join()).sort((a, b) => a.from - b.from);
    let s = 0;
    for (const w of [...wins, { from: len, to: len }]) {
      if (w.from > s) seg(s, w.from, 0, WALL_H, wallMat), seg(s, w.from, WALL_H, WALL_H + 0.015, capMat, WALL_T + 0.004);
      if (w.to > w.from) {
        seg(w.from, w.to, 0, w.sill, wallMat);
        seg(w.from, w.to, w.sill, w.sill + 0.03, frameMat, WALL_T + 0.02); // 창틀 아래
        seg(w.from, w.to, WALL_H - 0.03, WALL_H, frameMat, WALL_T + 0.02); // 창틀 위(단면)
        seg(w.from, w.to, w.sill + 0.03, WALL_H - 0.03, glassMat, 0.02).castShadow = false;
        const n = Math.ceil((w.to - w.from) / 1.2);
        for (let k = 0; k <= n; k++) {
          const p = w.from + ((w.to - w.from) * k) / n;
          seg(Math.max(w.from, p - 0.025), Math.min(w.to, p + 0.025), w.sill, WALL_H, frameMat, WALL_T + 0.02);
        }
      }
      s = w.to;
    }
  }
  return floors;
}

// ---------------- 가구 (정적) ----------------
const FURNITURE = {
  sofa() {
    const g = new THREE.Group(), f = mat(C.fabric, { roughness: 0.95 }), fl = mat(0x95a3b0, { roughness: 0.95 });
    box(g, [2.0, 0.22, 0.85], [0, 0.17, 0], f, 0.03);
    for (const x of [-0.62, 0, 0.62]) box(g, [0.6, 0.14, 0.64], [x, 0.35, 0.07], fl, 0.05);
    box(g, [2.0, 0.5, 0.2], [0, 0.5, -0.33], f, 0.05);
    for (const x of [-0.92, 0.92]) box(g, [0.16, 0.42, 0.85], [x, 0.36, 0], f, 0.05);
    box(g, [0.38, 0.32, 0.1], [-0.55, 0.53, -0.18], mat(0xd9b88f, { roughness: 1 }), 0.04); // 쿠션
    legs(g, 1.9, 0.75, 0.06, mat(C.woodDark), 0.02);
    return g;
  },
  coffeeTable() {
    const g = new THREE.Group();
    box(g, [1.0, 0.05, 0.5], [0, 0.385, 0], mat(C.wood, { roughness: 0.5 }), 0.01);
    legs(g, 1.0, 0.5, 0.36, mat(C.woodDark), 0.02, 0.07);
    box(g, [0.22, 0.03, 0.16], [0.2, 0.425, 0.05], mat(0x4a6a8a)); // 책
    return g;
  },
  rug({ w, d }) {
    const g = new THREE.Group();
    box(g, [w, 0.012, d], [0, 0.006, 0], mat(0xd6cbb6, { roughness: 1 })).castShadow = false;
    box(g, [w - 0.2, 0.013, d - 0.2], [0, 0.007, 0], mat(0xcbbda4, { roughness: 1 })).castShadow = false;
    return g;
  },
  bookshelf() {
    const g = new THREE.Group(), w = mat(C.wood, { roughness: 0.6 });
    box(g, [1.2, 1.1, 0.02], [0, 0.55, -0.14], w);
    for (const x of [-0.59, 0.59]) box(g, [0.02, 1.1, 0.3], [x, 0.55, 0], w);
    const palette = [0x9c4a3c, 0x3f5e7a, 0xd7c49e, 0x5d7a55, 0x2f3236, 0xb8743a];
    for (let s = 0; s < 4; s++) {
      box(g, [1.18, 0.02, 0.28], [0, 0.01 + s * 0.36, 0], w);
      if (s === 3) continue;
      for (let x = -0.55, i = 0; x < 0.5; i++) {
        const bw = 0.04 + ((i * 7 + s * 3) % 4) * 0.012, bh = 0.2 + ((i * 5 + s) % 4) * 0.025;
        box(g, [bw, bh, 0.2], [x + bw / 2, 0.02 + s * 0.36 + bh / 2, 0.02], mat(palette[(i * 5 + s * 2) % palette.length]));
        x += bw + 0.006 + (i % 6 === 5 ? 0.12 : 0);
      }
    }
    return g;
  },
  bed({ w }) {
    const g = new THREE.Group();
    box(g, [w + 0.1, 0.28, 2.05], [0, 0.14, 0], mat(C.woodDark, { roughness: 0.6 }), 0.02);
    box(g, [w, 0.22, 1.95], [0, 0.39, 0], mat(C.linen, { roughness: 1 }), 0.05);
    box(g, [w + 0.04, 0.07, 1.25], [0, 0.5, 0.36], mat(0x9fb2c6, { roughness: 1 }), 0.03);
    box(g, [w + 0.1, 0.95, 0.08], [0, 0.475, -1.02], mat(C.wood, { roughness: 0.6 }), 0.02);
    const n = w > 1.2 ? 2 : 1;
    for (let i = 0; i < n; i++) box(g, [0.55, 0.12, 0.32], [n === 1 ? 0 : (i - 0.5) * 0.66, 0.56, -0.72], mat(0xffffff, { roughness: 1 }), 0.05);
    return g;
  },
  nightstand() {
    const g = new THREE.Group();
    box(g, [0.42, 0.45, 0.38], [0, 0.225, 0], mat(C.wood, { roughness: 0.6 }), 0.015);
    box(g, [0.36, 0.005, 0.005], [0, 0.3, 0.19], mat(C.woodDark));
    cyl(g, 0.06, 0.03, [0, 0.465, 0], mat(C.dark), null, 16);
    cyl(g, 0.008, 0.2, [0, 0.58, 0], mat(C.dark), null, 8);
    add(g, new THREE.CylinderGeometry(0.07, 0.11, 0.14, 24, 1, true), mat(0xefe6d4, { side: THREE.DoubleSide, roughness: 1 }), [0, 0.7, 0]);
    return g;
  },
  desk() {
    const g = new THREE.Group();
    box(g, [1.0, 0.035, 0.5], [0, 0.73, 0], mat(C.wood, { roughness: 0.5 }), 0.01);
    legs(g, 1.0, 0.5, 0.715, mat(C.dark), 0.015);
    box(g, [0.3, 0.02, 0.22], [-0.2, 0.757, 0.05], mat(0x9aa1a8, CHROME)); // 노트북
    box(g, [0.3, 0.2, 0.01], [-0.2, 0.86, -0.06], mat(0x9aa1a8, CHROME));
    return g;
  },
  chair() {
    const g = new THREE.Group();
    box(g, [0.42, 0.04, 0.42], [0, 0.45, 0], mat(C.wood, { roughness: 0.6 }), 0.01);
    legs(g, 0.42, 0.42, 0.45, mat(C.woodDark), 0.015, 0.03);
    box(g, [0.42, 0.36, 0.03], [0, 0.67, -0.2], mat(C.wood, { roughness: 0.6 }), 0.01);
    return g;
  },
  diningTable() {
    const g = new THREE.Group();
    box(g, [1.4, 0.04, 0.8], [0, 0.74, 0], mat(C.wood, { roughness: 0.5 }), 0.01);
    legs(g, 1.4, 0.8, 0.72, mat(C.woodDark), 0.025, 0.08);
    cyl(g, 0.09, 0.05, [0.2, 0.785, 0], mat(0xe9e4da), null, 24); // 그릇
    return g;
  },
  fridge() {
    const g = new THREE.Group(), steel = mat(0xdfe3e6, { metalness: 0.4, roughness: 0.35 });
    box(g, [0.62, 1.8, 0.66], [0, 0.9, 0], steel, 0.03);
    box(g, [0.006, 1.0, 0.01], [0, 1.28, 0.331], mat(C.dark)); // 양문 틈
    box(g, [0.6, 0.006, 0.01], [0, 0.77, 0.331], mat(C.dark)); // 아래 서랍 틈
    for (const x of [-0.04, 0.04]) cyl(g, 0.012, 0.5, [x, 1.25, 0.35], mat(C.chrome, CHROME), null, 10);
    return g;
  },
  cabinet({ len }) {
    const g = new THREE.Group();
    box(g, [len, 0.8, 0.58], [0, 0.48, -0.01], mat(C.white, { roughness: 0.5 }));
    box(g, [len - 0.04, 0.08, 0.5], [0, 0.04, -0.04], mat(0x8d8a84)); // 걸레받이
    for (let x = -len / 2 + 0.6; x < len / 2 - 0.05; x += 0.6) box(g, [0.006, 0.76, 0.006], [x, 0.48, 0.28], mat(0xb9b6b0));
    return g;
  },
  countertop({ len }) {
    const g = new THREE.Group();
    box(g, [len, 0.04, 0.62], [0, 0.9, 0], mat(C.stone, { roughness: 0.3 }));
    return g;
  },
  sink() {
    const g = new THREE.Group(), s = mat(C.steel, CHROME);
    box(g, [0.5, 0.012, 0.38], [0, 0.921, 0.02], s);
    cyl(g, 0.015, 0.3, [0, 1.07, -0.2], s, null, 10);
    box(g, [0.03, 0.03, 0.2], [0, 1.21, -0.11], s);
    return g;
  },
};
export const furniture = (kind, opts) => FURNITURE[kind](opts);

function plant(s = 1) {
  const g = new THREE.Group(), leaf = mat(0x5e8c58, { roughness: 0.9, flatShading: true });
  add(g, new THREE.CylinderGeometry(0.14 * s, 0.11 * s, 0.28 * s, 20), mat(0xb0643f, { roughness: 0.9 }), [0, 0.14 * s, 0]);
  for (const [x, y, z, r] of [[0, 0.5, 0, 0.2], [0.09, 0.66, 0.04, 0.15], [-0.08, 0.62, -0.05, 0.14], [0.02, 0.8, -0.02, 0.11]])
    add(g, new THREE.IcosahedronGeometry(r * s, 0), leaf, [x * s, y * s, z * s]);
  return g;
}
FURNITURE.plant = () => plant();

// ---------------- 기기 (켜짐 표시 glow, 움직이는 부분 spin) ----------------
function washer(body = C.white) {
  const g = new THREE.Group(), led = glow(0x1a2633, 0x5aa9ff);
  box(g, [0.6, 0.85, 0.6], [0, 0.425, 0], mat(body, { roughness: 0.4 }), 0.03);
  box(g, [0.56, 0.11, 0.012], [0, 0.77, 0.3], mat(0xdcdcdc, { roughness: 0.4 }));
  box(g, [0.13, 0.045, 0.006], [0.12, 0.77, 0.308], led);
  cyl(g, 0.04, 0.025, [-0.15, 0.77, 0.312], mat(C.chrome, CHROME), X90, 20);
  add(g, new THREE.TorusGeometry(0.19, 0.028, 12, 40), mat(C.chrome, CHROME), [0, 0.38, 0.3]);
  const drum = new THREE.Group();
  drum.position.set(0, 0.38, 0.27);
  add(drum, new THREE.CircleGeometry(0.18, 32), mat(0x3a4552, { metalness: 0.5, roughness: 0.4 }), [0, 0, -0.02]);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    add(drum, new THREE.BoxGeometry(0.05, 0.1, 0.02), mat(0x8fa4c0), [Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0], [0, 0, -a]);
  }
  g.add(drum);
  add(g, new THREE.CircleGeometry(0.18, 32), new THREE.MeshStandardMaterial({ color: C.glass, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }), [0, 0.38, 0.305]).castShadow = false;
  return { root: g, glow: [led], spin: drum };
}

const DEVICES = {
  ac() {
    const g = new THREE.Group(), led = glow(0xdfeeff, 0x5aa9ff);
    box(g, [0.42, 1.72, 0.3], [0, 0.86, 0], mat(C.white, { roughness: 0.4 }), 0.05);
    for (let i = 0; i < 10; i++) box(g, [0.32, 0.012, 0.012], [0, 0.22 + i * 0.065, 0.152], mat(0xb4b8bd));
    box(g, [0.34, 0.16, 0.02], [0, 1.5, 0.148], mat(C.dark, { roughness: 0.3 }));
    box(g, [0.2, 0.025, 0.008], [0, 1.25, 0.152], led);
    return { root: g, glow: [led] };
  },
  vent() {
    const g = new THREE.Group(), slat = glow(0xd5d8db, 0x3fbf8f);
    box(g, [0.7, 0.3, 0.14], [0, 0, 0], mat(C.white, { roughness: 0.4 }), 0.02);
    for (let i = 0; i < 4; i++) box(g, [0.56, 0.018, 0.02], [0, -0.09 + i * 0.055, 0.07], slat);
    box(g, [0.04, 0.015, 0.008], [0.29, 0.11, 0.072], slat);
    return { root: g, glow: [slat] };
  },
  heating() { // 벽걸이 보일러
    const g = new THREE.Group(), disp = glow(0x2a1a10, 0xff7a3a), flame = glow(0x33231a, 0xff7a3a);
    box(g, [0.42, 0.7, 0.3], [0, 0, 0], mat(C.white, { roughness: 0.4 }), 0.03);
    box(g, [0.16, 0.06, 0.008], [0, 0.2, 0.151], disp);
    cyl(g, 0.05, 0.01, [0, 0.02, 0.152], flame, X90, 24);
    for (const x of [-0.12, -0.04, 0.04, 0.12]) cyl(g, 0.016, 0.4, [x, -0.55, 0], mat(0xb87333, CHROME), null, 10);
    return { root: g, glow: [disp, flame] };
  },
  washer: () => washer(),
  dish() {
    const g = new THREE.Group(), led = glow(0x1a2633, 0x5aa9ff), floorLed = glow(0x1a2633, 0x5aa9ff);
    box(g, [0.6, 0.82, 0.58], [0, 0.41, 0], mat(0xb8bcc0));
    box(g, [0.59, 0.68, 0.015], [0, 0.36, 0.295], mat(0xd5d8db, CHROME));
    box(g, [0.59, 0.09, 0.015], [0, 0.765, 0.295], mat(C.dark, { roughness: 0.3 }));
    box(g, [0.1, 0.03, 0.005], [0.18, 0.765, 0.305], led);
    cyl(g, 0.012, 0.42, [0, 0.66, 0.32], mat(C.chrome, CHROME), [0, 0, Math.PI / 2], 10);
    box(g, [0.4, 0.008, 0.008], [0, 0.02, 0.31], floorLed);
    return { root: g, glow: [led, floorLed] };
  },
  cooktop() {
    const g = new THREE.Group(), fire = glow(0x2a2a2a, 0xff4a1a);
    box(g, [0.6, 0.025, 0.5], [0, 0.0125, 0], mat(0x111214, { roughness: 0.15 }));
    for (const [x, z, r] of [[-0.15, -0.08, 0.09], [0.15, -0.08, 0.075], [0, 0.12, 0.08]]) {
      add(g, new THREE.TorusGeometry(r, 0.012, 8, 32), fire, [x, 0.03, z], [-Math.PI / 2, 0, 0]);
      cyl(g, r * 0.35, 0.02, [x, 0.035, z], mat(0x3a3a3a, CHROME), null, 16);
    }
    for (const x of [-0.2, -0.07, 0.07, 0.2]) cyl(g, 0.018, 0.02, [x, 0.02, 0.24], mat(C.chrome, CHROME), null, 12);
    return { root: g, glow: [fire] };
  },
  away() { // 월패드
    const g = new THREE.Group(), screen = glow(0x10161d, 0x2a78d6);
    box(g, [0.3, 0.22, 0.03], [0, 0, 0], mat(C.dark, { roughness: 0.3 }), 0.01);
    box(g, [0.26, 0.17, 0.004], [0, 0, 0.016], screen);
    return { root: g, glow: [screen] };
  },
  light() { // 펜던트 조명 (조명 자체는 home3d.js가 PointLight로 붙인다)
    const g = new THREE.Group(), bulb = glow(0xf4efe2, 0xffc861);
    cyl(g, 0.006, 0.5, [0, 2.35, 0], mat(0x555555), null, 6);
    cyl(g, 0.04, 0.02, [0, 2.6, 0], mat(C.dark), null, 16);
    add(g, new THREE.CylinderGeometry(0.06, 0.24, 0.2, 32, 1, true), mat(0x2f3236, { side: THREE.DoubleSide, roughness: 0.5 }), [0, 2.05, 0]);
    add(g, new THREE.SphereGeometry(0.07, 20, 12), bulb, [0, 1.98, 0]).castShadow = false;
    return { root: g, glow: [bulb] };
  },
};
export const buildDevice = (id) => DEVICES[id]();

// ---- 입주민이 추가한 기기: 이름으로 모양을 고른다 ----
function stand(g, h = 0.6) {
  box(g, [0.5, h, 0.42], [0, h / 2, 0], mat(C.white, { roughness: 0.5 }), 0.01);
  box(g, [0.48, 0.006, 0.006], [0, h * 0.62, 0.211], mat(0xb9b6b0));
}
const CUSTOM = [
  [/tv|티비|텔레비/i, () => {
    const g = new THREE.Group(), screen = glow(0x0d0f12, 0x6fa8ff);
    box(g, [0.74, 0.32, 0.36], [0, 0.16, 0], mat(C.wood, { roughness: 0.6 }), 0.01);
    box(g, [0.18, 0.02, 0.12], [0, 0.33, 0], mat(C.dark));
    cyl(g, 0.015, 0.08, [0, 0.38, 0], mat(C.dark), null, 8);
    box(g, [0.74, 0.44, 0.03], [0, 0.64, 0], mat(C.dark, { roughness: 0.3 }), 0.008);
    box(g, [0.7, 0.4, 0.004], [0, 0.64, 0.016], screen);
    return { root: g, glow: [screen] };
  }],
  [/컴퓨터|pc|모니터/i, () => {
    const g = new THREE.Group(), screen = glow(0x0d0f12, 0x6fa8ff), led = glow(0x111111, 0x5aa9ff);
    box(g, [0.7, 0.03, 0.45], [0, 0.72, 0], mat(C.wood, { roughness: 0.5 }), 0.01);
    legs(g, 0.7, 0.45, 0.705, mat(C.dark), 0.012);
    cyl(g, 0.012, 0.12, [0, 0.79, -0.1], mat(C.dark), null, 8);
    box(g, [0.46, 0.28, 0.025], [0, 0.97, -0.1], mat(C.dark, { roughness: 0.3 }), 0.006);
    box(g, [0.43, 0.25, 0.004], [0, 0.97, -0.086], screen);
    box(g, [0.34, 0.015, 0.11], [0, 0.743, 0.1], mat(0xe2e2e2));
    box(g, [0.18, 0.4, 0.38], [0.22, 0.2, 0], mat(C.dark, { roughness: 0.4 }), 0.01);
    box(g, [0.01, 0.02, 0.005], [0.22, 0.36, 0.192], led);
    return { root: g, glow: [screen, led] };
  }],
  [/전자레인지|오븐/i, () => {
    const g = new THREE.Group(), win = glow(0x222222, 0xffb347);
    stand(g);
    box(g, [0.46, 0.27, 0.34], [0, 0.735, 0], mat(0x3b3e42, { roughness: 0.4 }), 0.015);
    box(g, [0.27, 0.17, 0.005], [-0.06, 0.735, 0.171], win);
    box(g, [0.08, 0.2, 0.005], [0.16, 0.735, 0.171], mat(0x9a9ea3));
    return { root: g, glow: [win] };
  }],
  [/밥솥/i, () => {
    const g = new THREE.Group(), led = glow(0x111111, 0xff7a3a);
    stand(g);
    cyl(g, 0.14, 0.2, [0, 0.7, 0], mat(C.white, { roughness: 0.35 }), null, 32);
    add(g, new THREE.SphereGeometry(0.135, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x9a9ea3, CHROME), [0, 0.8, 0]).scale.y = 0.4;
    box(g, [0.08, 0.03, 0.01], [0, 0.66, 0.138], led);
    return { root: g, glow: [led] };
  }],
  [/건조기/i, () => washer(0xd5d8dd)],
  [/드라이어/i, () => {
    const g = new THREE.Group(), tip = glow(0x333333, 0xff5a1a);
    box(g, [0.5, 0.03, 0.35], [0, 0.7, 0], mat(C.wood, { roughness: 0.5 }), 0.01);
    legs(g, 0.5, 0.35, 0.685, mat(C.woodDark), 0.012);
    box(g, [0.36, 0.48, 0.015], [0, 1.0, -0.16], mat(0xcfe0ea, { metalness: 0.7, roughness: 0.05 }));
    cyl(g, 0.04, 0.17, [0, 0.77, 0.02], mat(0xe8b4c0, { roughness: 0.4 }), [0, 0, Math.PI / 2], 20);
    cyl(g, 0.018, 0.1, [-0.03, 0.73, 0.02], mat(0xe8b4c0, { roughness: 0.4 }), null, 12);
    cyl(g, 0.03, 0.02, [0.095, 0.77, 0.02], tip, [0, 0, Math.PI / 2], 20);
    return { root: g, glow: [tip] };
  }],
  [/히터|난로/i, () => {
    const g = new THREE.Group(), bar = glow(0x553322, 0xff5a1a);
    box(g, [0.34, 0.04, 0.22], [0, 0.02, 0], mat(C.dark));
    box(g, [0.3, 0.66, 0.16], [0, 0.37, 0], mat(0x46494e, { roughness: 0.4 }), 0.03);
    for (let i = 0; i < 5; i++) box(g, [0.22, 0.03, 0.01], [0, 0.18 + i * 0.1, 0.081], bar);
    return { root: g, glow: [bar] };
  }],
  [/청정기/i, () => {
    const g = new THREE.Group(), ring = glow(0x99ccff, 0x3fbf8f);
    cyl(g, 0.17, 0.62, [0, 0.31, 0], mat(C.white, { roughness: 0.4 }), null, 40);
    cyl(g, 0.15, 0.012, [0, 0.626, 0], mat(0x6b6f74), null, 40);
    add(g, new THREE.TorusGeometry(0.155, 0.008, 8, 48), ring, [0, 0.632, 0], [-Math.PI / 2, 0, 0]);
    return { root: g, glow: [ring] };
  }],
];
export function buildCustom(label) {
  const hit = CUSTOM.find(([re]) => re.test(label));
  if (hit) return hit[1]();
  const g = new THREE.Group(), led = glow(0x222222, 0x2a78d6);
  box(g, [0.4, 0.45, 0.35], [0, 0.225, 0], mat(0xbfc6d1, { roughness: 0.4 }), 0.03);
  box(g, [0.06, 0.015, 0.006], [0.12, 0.38, 0.176], led);
  return { root: g, glow: [led] };
}

/** 모형을 평면 위치(at=[x,z])·회전·높이에 놓는다. */
export function place(obj, at, rot = 0, y = 0) {
  obj.position.set(at[0], y, at[1]);
  obj.rotation.y = rot;
  return obj;
}

/** 모형이 만든 지오메트리와 전용(glow) 재질을 해제한다. 공유 재질은 남긴다. */
export function disposeModel(v) {
  v.root.traverse((o) => o.geometry?.dispose());
  for (const m of v.glow) m.dispose();
}
