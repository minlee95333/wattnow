// 점검 요청(접수) 기록: 입주민 데모(resident.js)가 쓰고 운영 화면(ops.js)이 읽는다. 계약은 JOURNEY.md F8.
// 순수 함수만 둔다: 저장소(localStorage)는 부르는 쪽이 다룬다. 숫자는 접수한 때의 값을 그대로 담고 다시 계산하지 않는다.
export const AS_KEY = 'wattnow-as-requests';
export const METER = { elec: { label: '전기', unit: 'kWh' }, gas: { label: '가스', unit: 'm³' } };
export const KINDS = ['boiler', 'waste', 'gas_unexplained', 'below', 'data_error']; // 원인 종류(src/reconcile.js의 type)

// r = 그 달 그 계량의 고지서 대조 결과 { type, actual, sim, lossWon }. seq 0 = 아직 순번이 없음(시나리오 건은 0으로 남는다)
export function makeRecord({ unit, month, label, meter, r, seq = 0 }) {
  return { unit, month, label, meter, type: r.type, excess: r.actual - r.sim, excessUnit: METER[meter].unit, won: r.lossWon, actual: r.actual, sim: r.sim, seq };
}

// 같은 호실·달·계량이면 같은 요청이다
export const sameRequest = (a, b) => a.unit === b.unit && a.month === b.month && a.meter === b.meter;

// 저장된 글 → 기록 목록. 저장소가 비었거나 JSON이 아니면 빈 목록, 모양이 틀린 기록은 그 건만 버린다(units = 있는 호실 id 목록)
export function parseRecords(raw, units) {
  let list;
  try { list = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r !== null && typeof r === 'object' && units.includes(r.unit) && Number.isInteger(r.month) && r.month >= 0 && typeof r.label === 'string'
    && Object.hasOwn(METER, r.meter) && KINDS.includes(r.type) && [r.excess, r.won, r.actual, r.sim].every(Number.isFinite)
    && r.excessUnit === METER[r.meter].unit && Number.isInteger(r.seq) && r.seq >= 1);
}

// 새 접수를 목록 끝에 붙이고 순번(그 브라우저에서 접수한 차례)을 매긴다. 같은 요청이 이미 있으면 새 것으로 바꾼다. 원본 목록은 바꾸지 않는다
export function addRecord(list, rec) {
  return [...list.filter((x) => !sameRequest(x, rec)), { ...rec, seq: Math.max(0, ...list.map((x) => x.seq)) + 1 }];
}
