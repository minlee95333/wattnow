// 3D 화면 계층 데이터: 평면별 방 경계·기기·가구·추가 기기 자리. 소비량·제원은 코어 params/building에 있다.
// 좌표 [x, z]: x = 앞면(남, 발코니·전면창)에서 안쪽(북)으로, z = 서→동. rot = 정면 방향(라디안, 0이면 +z), y = 설치 높이.
// IFC 평면은 실(방) 정보가 없어 방 경계와 기기·가구 위치를 평면 모양을 보고 임의로 정했다(예시).

const center = (r) => [r.x + r.w / 2, r.z + r.d / 2];

function build({ rooms, place, furniture, slots }) {
  const room = (id) => rooms.find((r) => r.id === id);
  const lights = Object.fromEntries(['living', 'kitchen', 'bed1', 'bed2'].map((id) => [`light_${id}`, { at: center(room(id)), light: true }]));
  return { rooms, place: { ...lights, ...place }, furniture, slots };
}

const L59A = (tpl) => build({
  rooms: tpl.rooms,
  place: {
    ac: { at: [0.42, 0.42], rot: Math.PI / 4 },
    vent: { at: [1.3, 4.07], rot: Math.PI, y: 0.85 },
    heating: { at: [7.79, 1.6], rot: -Math.PI / 2, y: 0.75 },
    washer: { at: [5.0, 2.6], rot: Math.PI },
    dish: { at: [5.7, 0.33] },
    cooktop: { at: [7.3, 0.33], y: 0.92 },
    away: { at: [4.525, 3.4], rot: -Math.PI / 2, y: 1.0 },
  },
  furniture: [
    ['rug', [2.1, 2.45], 0, { w: 2.6, d: 1.8 }], ['sofa', [2.1, 3.55], Math.PI], ['coffeeTable', [2.1, 2.35], 0],
    ['bookshelf', [4.38, 0.8], -Math.PI / 2], ['plant', [4.2, 3.85], 0],
    ['bed', [2.3, 6.05], Math.PI, { w: 1.5 }], ['nightstand', [1.15, 6.9], Math.PI], ['nightstand', [3.45, 6.9], Math.PI],
    ['bed', [7.35, 6.05], Math.PI, { w: 0.95 }], ['desk', [5.45, 6.85], Math.PI], ['chair', [5.45, 6.3], 0],
    ['fridge', [4.96, 0.36], 0], ['cabinet', [6.975, 0.32], 0, { len: 1.95 }], ['countertop', [6.625, 0.32], 0, { len: 2.65 }],
    ['sink', [6.45, 0.32], 0], ['diningTable', [6.2, 1.9], 0], ['chair', [5.3, 1.9], Math.PI / 2], ['chair', [7.1, 1.9], -Math.PI / 2],
  ],
  slots: {
    living: { at: [1.0, 0.45], dx: 0.8, n: 4, dz: 0.7, rot: 0 },
    kitchen: { at: [7.6, 2.65], dx: -0.7, n: 3, dz: -0.6, rot: Math.PI },
    bed1: { at: [0.5, 4.65], dx: 0.8, n: 5, dz: 0.6, rot: 0 },
    bed2: { at: [5.1, 3.45], dx: 0.8, n: 4, dz: 0.7, rot: 0 },
  },
});

// IFC 세대 '84㎡ AH형'(약 11.2 × 13.1m). 방 경계·가구는 현대건설 CAD 평면 이미지(84㎡ AH형)를 치수선 기준으로 읽어 맞춤
// (도면 가로 기준선 1.5·5.04·6.88·9.12·9.68·10.93m = IFC 벽 x 1.45·5.01·6.88·9.12·9.73·10.83, 세로는 벽 두께만큼 +0.3m).
// 이미지 판독이라 ±0.3m 수준. 앞면(x 0) = 안방 앞 발코니·거실·방3, 뒷면 = 욕실·드레스룸·방2 욕실·다용도실
const IFC_ROOMS = [
  // unheated = 난방 구역 밖(바닥 난방이 없고 바깥 온도에 가깝다). 온도 분포 겹쳐 보기(src/field.js)에서만 쓴다
  { id: 'balcony1', label: '발코니(안방 앞)', x: 0.12, z: 0.2, w: 1.33, d: 4.05, floor: 'tile', unheated: true },
  { id: 'bed1', label: '안방', x: 1.45, z: 0.1, w: 3.56, d: 4.32, floor: 'wood' },
  { id: 'hall', label: '복도', x: 5.01, z: 0.2, w: 1.4, d: 4.77, floor: 'wood' },
  { id: 'bath2', label: '욕실', x: 6.88, z: 0.36, w: 2.24, d: 1.75, floor: 'tile' },
  { id: 'dress', label: '드레스룸', x: 9.12, z: 0.2, w: 1.71, d: 1.9, floor: 'wood' },
  { id: 'bed2', label: '방2', x: 6.41, z: 2.11, w: 2.71, d: 2.86, floor: 'wood' },
  { id: 'bath3', label: '욕실(방2)', x: 9.12, z: 2.11, w: 1.71, d: 2.86, floor: 'tile' },
  { id: 'living', label: '거실', x: 0.1, z: 4.42, w: 6.22, d: 5.0, floor: 'wood' },
  { id: 'kitchen', label: '식당·주방', x: 6.32, z: 4.97, w: 3.46, d: 3.85, floor: 'tile' },
  { id: 'balcony2', label: '다용도실', x: 9.78, z: 5.18, w: 1.35, d: 3.68, floor: 'tile', unheated: true },
  { id: 'entry', label: '현관', x: 6.32, z: 8.86, w: 1.9, d: 2.29, floor: 'tile' },
  { id: 'hall2', label: '복도', x: 5.01, z: 9.42, w: 1.31, d: 1.0, floor: 'wood' },
  { id: 'bed3', label: '방3', x: 0.94, z: 9.42, w: 4.07, d: 3.57, floor: 'wood' },
  { id: 'bath1', label: '욕실', x: 5.01, z: 10.42, w: 1.02, d: 2.48, floor: 'tile' },
  { id: 'bath1b', label: '욕실', x: 6.03, z: 11.15, w: 1.27, d: 1.75, floor: 'tile' },
];
const LIFC = () => build({
  rooms: IFC_ROOMS,
  place: {
    ac: { at: [0.55, 8.95], rot: (3 * Math.PI) / 4 }, // 거실 앞 창가 모서리 스탠드형
    vent: { at: [9.62, 5.35], rot: -Math.PI / 2, y: 0.85 }, // 주방 뒷벽 환기 조절기
    heating: { at: [10.85, 5.6], rot: -Math.PI / 2, y: 0.75 }, // 다용도실 보일러
    washer: { at: [10.4, 8.35], rot: Math.PI }, // 다용도실 세탁기 (도면 위치)
    dish: { at: [9.45, 6.0], rot: -Math.PI / 2 },
    cooktop: { at: [9.45, 7.7], rot: -Math.PI / 2, y: 0.92 },
    away: { at: [8.1, 10.85], rot: -Math.PI / 2, y: 1.0 }, // 현관문 옆 월패드
  },
  furniture: [
    // 거실: 아래쪽 벽을 따라 긴 소파, 앞 창 쪽 보조 소파, 가운데 탁자 (도면 배치)
    ['rug', [3.0, 7.6], 0, { w: 2.6, d: 1.8 }], ['sofa', [3.0, 8.95], Math.PI], ['coffeeTable', [3.0, 7.7], 0],
    ['sofa', [0.75, 6.6], Math.PI / 2], ['chair', [4.6, 7.4], -Math.PI / 2], ['plant', [0.55, 4.85], 0],
    // 식당·주방: 세로로 긴 식탁, 뒷벽 조리대, 아래쪽 냉장고
    ['diningTable', [7.4, 6.4], Math.PI / 2], ['chair', [7.4, 5.5], 0], ['chair', [7.4, 7.3], Math.PI],
    ['chair', [6.75, 6.4], Math.PI / 2], ['chair', [8.05, 6.4], -Math.PI / 2],
    ['countertop', [9.45, 6.85], -Math.PI / 2, { len: 2.9 }], ['sink', [9.45, 6.85], -Math.PI / 2], ['fridge', [6.8, 8.45], Math.PI],
    // 안방·방2·방3: 침대 머리를 벽에
    ['bed', [3.2, 3.3], Math.PI, { w: 1.5 }], ['nightstand', [2.15, 4.1], Math.PI], ['nightstand', [4.25, 4.1], Math.PI],
    ['bed', [8.05, 3.15], -Math.PI / 2, { w: 1.1 }], ['desk', [6.9, 4.6], Math.PI],
    ['bed', [3.95, 11.2], -Math.PI / 2, { w: 1.1 }], ['desk', [1.5, 9.85], 0], ['chair', [1.5, 10.4], Math.PI],
    ['plant', [0.8, 0.8], 0], ['plant', [0.8, 3.7], 0],
  ],
  slots: {
    living: { at: [1.4, 4.8], dx: 0.8, n: 5, dz: 0.6, rot: 0 },
    kitchen: { at: [6.65, 8.05], dx: 0.6, n: 2, dz: -0.5, rot: Math.PI },
    bed1: { at: [1.9, 0.6], dx: 0.7, n: 4, dz: 0.6, rot: 0 },
    bed2: { at: [6.8, 2.5], dx: 0.7, n: 2, dz: 0.6, rot: 0 },
    bed3: { at: [1.3, 12.6], dx: 0.7, n: 3, dz: -0.6, rot: Math.PI },
  },
});

export function layoutFor(id, tpl) {
  if (id === '59A') return L59A(tpl);
  if (id === 'IFC') return LIFC(tpl);
  throw new Error(`no 3D layout for template ${id}`);
}

// 3D 형상: 직접 그린 템플릿은 walls·windows, IFC는 view에서
export function planFor(tpl) {
  const v = tpl.view ?? tpl;
  return { walls: v.walls, windows: v.windows, balcony: tpl.balcony ?? null };
}

// 이름표 겹침 정리: 화면에서 겹치는 이름표는 하나만 보인다(주방처럼 기기가 몰린 곳에서 글자가 포개져 못 읽는 것을 막는다).
// 순위가 작은 것부터 자리를 주고, 이미 자리 잡은 것과 겹치면 숨긴다. 순위가 같으면 먼저 온 것이 남는다.
// items = [{ rank, box: [x0, y0, x1, y1] }] (화면 좌표) → 입력 순서대로 보일지 여부
export function declutter(items) {
  const placed = [], show = items.map(() => false);
  for (const i of items.map((_, k) => k).sort((a, b) => items[a].rank - items[b].rank)) {
    const r = items[i].box;
    if (placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    placed.push(r);
    show[i] = true;
  }
  return show;
}
