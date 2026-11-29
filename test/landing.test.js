import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { params } from '../src/scenario.js';
import { evaluateRewind } from '../src/evaluate.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGES = ['../web/entry.html', '../web/b2c.html', '../web/b2b.html'];

// 2026-11-29 개정: 근거 구획은 성능 숫자 카드 대신 "돌아가는 화면 · 확인한 것과 못 한 것 · 시범 적용에서 확인할 것"으로 구성한다
test('근거 구획: 큰 숫자 카드와 틀린 통계 이름이 없고, 세 가지 구성이 있다', () => {
  for (const f of PAGES) {
    const html = read(f);
    for (const bad of ['11.1%', 'MAPE', '범위가 0원을 넘은', 'class="facts"']) assert.ok(!html.includes(bad), `${f}: ${bad}`);
    for (const need of ['같은 계산으로 움직', '확인한 것', '아직 확인하지 못한 것', '시범']) assert.ok(html.includes(need), `${f}: ${need}`);
  }
});

// 회귀: "절감 추정 범위가 0원을 넘은 비율 90.6%"라고 적었지만 코드는 절감 추정값이 0원을 넘은 건수를 셌다(범위 기준이면 65.0%).
// 문구의 숫자를 원천(평가 코드·params)에서 다시 계산해 대조한다
test('근거 구획의 숫자는 원천과 같다: 보통 오차는 params, 처방 확인 비율은 평가 코드', () => {
  const ve = `${(params.verifyError.elec * 100).toFixed(1)}%`;
  const rw = evaluateRewind({ seeds: 20 }).all;
  const hit = Math.round(rw.measuredPositive * rw.n);
  for (const f of PAGES) {
    const html = read(f);
    assert.ok(html.includes(`보통 ${ve} 달라`), `${f}: 보통 오차 ${ve}`);
    assert.ok(html.includes(`처방 ${rw.n}건 중 ${hit}건`), `${f}: ${rw.n}건 중 ${hit}건`);
    assert.ok(html.includes('0원보다') && html.includes(`${(rw.measuredPositive * 100).toFixed(1)}%`), `${f}: 확인 비율`);
  }
  assert.ok(read('../web/b2b.html').includes(`담은 비율은 ${(rw.truthInBand * 100).toFixed(1)}%`));
});
