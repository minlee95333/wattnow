import observed from '../data/weather-seoul.json' with { type: 'json' };
import { humidityRatio } from './thermal.js';

export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// 화면에 붙일 출처 한 줄: "기상청 서울 관측 2024-01~2025-12"
export const WEATHER_SOURCE = `기상청 ${observed.stationName} 관측 ${observed.months[0].ym}~${observed.months.at(-1).ym}`;

// 시나리오 월 번호(0 = 자료의 첫 달) → "2024년 1월". 연도는 관측 자료의 시작 달에서 온다(자료를 바꾸면 표시도 바뀐다)
const START_YEAR = Number(observed.months[0].ym.slice(0, 4));
export const scenarioDate = (m, day) => `${START_YEAR + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
export const monthLabel = (m) => `${START_YEAR + Math.floor(m / 12)}년 ${(m % 12) + 1}월`;

// 시간별 외기온도 [월][일][시]. 기상청 일별 관측(data/weather-seoul.json, fetch-weather.js로 받음)에서 만든다.
// 하루 배열에는 그날의 바깥 습기도 붙는다: .rh = 일 평균 상대습도(%), .w = 습도비(g/kg, 일 평균 기온·습도에서 계산).
//   하루 안에서는 습도비가 일정하다고 본다(상대습도는 기온 따라 오르내려도 공기 속 수증기량은 크게 안 변한다)
// 시나리오 월 0 = 자료의 첫 달. 하루 곡선은 관측 평균 + 일교차 절반 × cos(15시 최고) → 하루 평균이 관측 평균과 같다.
// 날씨는 관측값이라 시드와 무관하다(시드는 생활 변동만 바꾼다). 자료보다 긴 기간은 처음부터 되풀이한다.
// shortcut: 시간별 관측 대신 일별 관측으로 만든 곡선, 시간별 자료(기상청 API 인증키 필요)를 받으면 교체
// shortcut: 달 길이는 DAYS_IN_MONTH 고정이라 윤년 2월 29일은 쓰지 않는다, 날수를 자료에서 읽도록 바꾸면 해결
export function makeWeather(params, months) {
  return Array.from({ length: months }, (_, m) => {
    const o = observed.months[m % observed.months.length];
    return Array.from({ length: DAYS_IN_MONTH[m % 12] }, (_, d) => {
      const amp = (o.max[d] - o.min[d]) / 2;
      const day = Array.from({ length: 24 }, (_, h) => o.mean[d] + amp * Math.cos(((h - 15) * Math.PI) / 12));
      day.rh = o.rh[d];
      day.w = humidityRatio(o.mean[d], o.rh[d]);
      return day;
    });
  });
}

// 평년 월평균 + 일교차(15시 최고). hour는 소수 가능. 특정 해가 아닌 "보통의 달"을 쓰는 화면용(랜딩 계기판, 입구, 우리 집 3D)
export function outdoorTemp(params, month, hour, dailyOffsetC = 0) {
  const w = params.weather;
  return w.monthlyMeanTempC[month % 12] + dailyOffsetC + w.diurnalAmplitudeC * Math.cos(((hour - 15) * Math.PI) / 12);
}
