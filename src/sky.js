// 해와 달의 위치: 날짜와 시각 → 고도와 방향. 화면의 해·달, 채광, 창으로 들어오는 일사 계산이 같이 쓴다. 화면은 모른다.
// 좌표는 평면과 같다: 남 = −x, 동 = +z, 위 = +y. 시각은 태양시(정오에 해가 남중).
//   해: 황경을 "춘분에서 지난 날수"로 근사해 적위·적경을 구한다. 균시차와 대기 굴절은 넣지 않았다(해 뜨고 지는 시각 ±15분 수준)
//   달: 해와 같은 길(황도)을 위상만큼 앞서 간다고 본다. 달 궤도의 기울기(5°)와 타원 운동을 뺀 근사라 위치는 ±10° 수준이다.
//       달은 화면 연출용이다(달빛은 채광·온도 계산에 넣지 않는다)
// 날짜는 2024년 1월 1일부터의 날수(day, 윤일 없음: src/weather.js의 달력과 같다)
const TILT = (23.44 * Math.PI) / 180, YEAR = 365, EQUINOX = 79; // 춘분 = 1월 1일부터 79일째(3월 21일 무렵)
const SYNODIC = 29.530588, NEW_MOON = 10.5; // 삭망월(일), 2024-01-11 정오 무렵의 삭

const sunLongitude = (day) => (2 * Math.PI * (day - EQUINOX)) / YEAR;
const equatorial = (lon) => ({ dec: Math.asin(Math.sin(TILT) * Math.sin(lon)), ra: Math.atan2(Math.cos(TILT) * Math.sin(lon), Math.cos(lon)) });
// 시간각 H(rad, 남중 0, 오후 +)와 적위 → 고도 el과 그쪽 단위 벡터. dx·dz = 수평 방향 단위 벡터(천정에서는 0)
function horizon(H, dec, lat) {
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)); // 남쪽 기준, 서쪽이 +
  return { el, x: -Math.cos(el) * Math.cos(az), y: Math.sin(el), z: -Math.cos(el) * Math.sin(az), dx: -Math.cos(az), dz: -Math.sin(az) };
}
const hourAngle = (hour) => ((hour - 12) * 15 * Math.PI) / 180;

export function sunAt(day, hour, lat) {
  const { dec } = equatorial(sunLongitude(day));
  return { ...horizon(hourAngle(hour), dec, lat), dec };
}

// phase = 위상(0 삭 → 0.5 망 → 1 삭), lit = 밝은 면의 비율(0~1)
export function moonAt(day, hour, lat) {
  const t = day + hour / 24, phase = ((((t - NEW_MOON) % SYNODIC) + SYNODIC) % SYNODIC) / SYNODIC;
  const lon = sunLongitude(t), sun = equatorial(lon), moon = equatorial(lon + 2 * Math.PI * phase);
  return { ...horizon(hourAngle(hour) - (moon.ra - sun.ra), moon.dec, lat), phase, lit: (1 - Math.cos(2 * Math.PI * phase)) / 2 };
}
