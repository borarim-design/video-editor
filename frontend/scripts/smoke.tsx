/**
 * 서버 렌더 스모크 테스트 — 새 워크스페이스(상단 바 · 프리뷰 · 5트랙 타임라인
 * · 하단 툴바)가 크래시 없이 렌더되는지 확인한다.
 * (Canvas·영상은 브라우저에서만 동작하므로 여기서는 초기 화면 구조만 검사)
 */
import { renderToString } from 'react-dom/server';
import App from '../src/App';

const html = renderToString(<App />);

const checks = [
  '모두비 컷',
  '영상을 추가해 시작하세요',
  '타임라인',
  '모자이크',
  '후킹',
  '오디오',
  '내보내기',
  // 모두비 컷 고도화 — 모바일 AI 패널 진입점
  '모두비',
];

const missing = checks.filter((c) => !html.includes(c));
if (missing.length) {
  console.error('SSR smoke 실패 — 누락:', missing.join(', '));
  process.exit(1);
}
if (html.length < 2000) {
  console.error('SSR smoke 실패 — 출력이 너무 짧습니다:', html.length);
  process.exit(1);
}
if (html.includes('/api/')) {
  console.error('SSR smoke 실패 — 서버 API 호출 흔적이 있습니다');
  process.exit(1);
}
console.log(`SSR smoke OK (${html.length} bytes)`);
