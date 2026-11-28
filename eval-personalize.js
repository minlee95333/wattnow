// 처방 개인화 평가: 고정(절감액 1위) vs Thompson 밴딧 vs 탐욕(사후 평균) vs 오라클(숨은 이행률을 앎).
// 지표 = 2025년 참 절감 합(원)의 고정 정책 대비 차이, 같은 세대·시드끼리 짝지어 평균 ± 표준오차.
// 사용: node eval-personalize.js [첫 시드=101] [끝 시드=300]  (정책 선택은 시드 1~100으로 했고, 101~300이 확인용)
import { runPersonalized } from './src/personalize.js';
import params from './data/params.json' with { type: 'json' };

const [from, to] = [Number(process.argv[2] ?? 101), Number(process.argv[3] ?? 300)];
const POLICIES = ['fixed', 'bandit', 'greedy', 'oracle'];
const y2 = (r) => r.log.filter((e) => e.month >= 12).reduce((s, e) => s + e.saved, 0);
const total = {}, diff = {};
for (const hh of Object.keys(params.households)) {
  for (let seed = from; seed <= to; seed++) {
    const v = Object.fromEntries(POLICIES.map((p) => [p, y2(runPersonalized({ householdId: hh, seed, policy: p }))]));
    for (const p of POLICIES) {
      (total[p] ??= []).push(v[p]);
      (diff[p] ??= []).push(v[p] - v.fixed);
    }
  }
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const se = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)) / a.length);
const won = (x) => `${Math.round(x).toLocaleString('ko-KR')}원`;
console.log(`[처방 개인화] 시드 ${from}~${to} × 세대 ${Object.keys(params.households).length}종 = ${total.fixed.length}회, 2025년 참 절감 합(세대당)`);
for (const p of POLICIES) {
  const d = p === 'fixed' ? '' : ` | 고정 대비 ${diff[p].length ? `${mean(diff[p]) >= 0 ? '+' : ''}${won(mean(diff[p]))} ± ${won(se(diff[p]))}` : ''}`;
  console.log(`  ${p.padEnd(6)} ${won(mean(total[p]))}${d}`);
}
