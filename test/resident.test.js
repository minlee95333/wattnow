import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, ONBOARDING, chatQuestions, applyOnboarding } from '../web/resident-steps.js';
import { building, listUnits, deriveUnit } from '../src/building.js';
import { runScenario, params } from '../src/scenario.js';

test('입주민 데모 순서: 처음 설정(집 → 대화 → 준비 → 시간 건너뛰기) 다음에 앱 탭 3개, 화면마다 설명이 있다', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['where', 'who', 'ready', 'later', 'home', 'rx', 'ask']);
  assert.deepEqual(STEPS.slice(0, 4).map((s) => s.id), ONBOARDING);
  for (const s of STEPS) assert.ok(s.label && s.title && s.body.length > 40, `${s.id} 설명`);
});

test('처음 설정 대화: 인원 → 평일 낮 → 동의 순으로 묻고, 답은 고른 유형의 평일 낮 부재 확률만 덮어쓴다', () => {
  const ob = params.onboarding, qs = chatQuestions(ob);
  assert.equal(qs.length, 3);
  assert.deepEqual(qs[0].options, ob.persons.map((o) => o.label));
  assert.deepEqual(qs[2].options, ['동의해요']);
  for (const o of ob.persons) assert.ok(params.households[o.household], `${o.label} → 생활 유형`);
  const before = JSON.stringify(params.households);
  const r = applyOnboarding(params.households, ob, [1, 2, 0]); // 2명, 대부분 집에 있어요, 동의
  assert.equal(r.householdId, 'couple2');
  assert.equal(r.households.couple2.weekdayAwayProb, 0.1);
  assert.equal(r.households.couple2.wake, params.households.couple2.wake);
  assert.equal(JSON.stringify(params.households), before, '원본은 그대로');
  assert.equal(applyOnboarding(params.households, ob, [0]).households.elderly1.weekdayAwayProb, params.households.elderly1.weekdayAwayProb, '인원만 답하면 유형 기본값');
  // 답이 실제 계산을 바꾼다: 낮에 집에 있으면 맞벌이(늘 비움)보다 가스를 더 쓴다
  const gas = (hh) => runScenario({ householdId: 'couple2', months: 2 }, { ...params, households: hh }).months[0].daily.gas.at(-1);
  assert.ok(gas(r.households) > gas(params.households));
});

test('입주민 데모 문구: 금지어(실시간·실측·연동)와 줄표가 없다', () => {
  for (const f of ['../web/resident.html', '../web/resident.js', '../web/resident-steps.js']) {
    const hit = readFileSync(new URL(f, import.meta.url), 'utf8').match(/실시간|실측|연동|—/g);
    assert.equal(hit, null, `${f}: ${hit}`);
  }
});

test('처음 설정 입력: 단지 이름·호실·생활 유형 선택지가 데이터에 있고, 호실을 바꾸면 열 제원이 달라진다', () => {
  assert.ok(building.building.complex);
  assert.ok(listUnits().length > 1 && Object.keys(params.households).length > 1);
  const ua = (id) => deriveUnit(listUnits().find((u) => u.id === id)).uaKwPerK;
  assert.ok(ua('17-1') > ua('5-2'), '지붕 아래 끝 세대가 가운데 세대보다 열손실이 크다');
});
