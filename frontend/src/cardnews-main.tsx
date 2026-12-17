/**
 * 카드뉴스 스튜디오 단독 엔트리.
 *
 * `bora-blog-lab` 안에 정적 번들로 얹기 위한 진입점이다. 영상(모두비 컷) 쪽
 * 셸·모드바 없이 카드뉴스 화면만 마운트하므로, 통합 디자인 스튜디오가 이 번들을
 * iframe 으로 띄워도 높이·스타일이 그대로 맞는다(`.cn-scope` 는 index.css 참고).
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import CardnewsApp from './cardnews/App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CardnewsApp />
  </React.StrictMode>,
);
