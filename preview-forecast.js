// 모델 팀과 같은 JSON을 로컬에서 재생한다. API 키나 트윈 데이터가 필요 없다.
import { readFile } from 'node:fs/promises';
import { assessElectricityForecast, describeElectricityOutlook } from './src/electricity-outlook.js';

const file = process.argv[2] ?? new URL('./examples/resident-forecast.json', import.meta.url);
try {
  const input = JSON.parse(await readFile(file, 'utf8'));
  const outlook = assessElectricityForecast(input);
  console.log(describeElectricityOutlook(outlook));
  if (!outlook) process.exitCode = 1;
} catch (error) {
  console.error('예측 JSON을 읽을 수 없어요.', error.message);
  process.exitCode = 1;
}
