/**
 * 폰트 카탈로그 (정적 빌드용).
 *
 * 서버 없이 GitHub Pages에서 단독 실행되도록, backend/fonts/*.ttf 를
 * frontend/public/fonts/ 로 복사해 두고 빌드 결과에 그대로 포함시킨다.
 * 경로는 Vite base(`import.meta.env.BASE_URL`, 기본 "/video-editor/")를 따른다.
 *
 * 파일 목록·굵기·설명은 backend/app/fonts.py 의 FAMILIES 와 같게 유지한다.
 * (백엔드를 다시 붙일 때도 같은 폰트 파일을 쓰므로 결과물이 동일하다.)
 */
import type { FontFamily } from '../types';

const BASE = import.meta.env.BASE_URL || '/';

/** `${BASE}fonts/<파일명>` 형태의 정적 URL */
export function staticFontUrl(file: string): string {
  return `${BASE.replace(/\/+$/, '')}/fonts/${file}`;
}

interface FontDef {
  id: string;
  name: string;
  /** CSS·캔버스에서 쓰는 실제 폰트 패밀리 이름 (카드뉴스 저장본 호환) */
  family: string;
  category: string;
  description: string;
  sample: string;
  defaultWeight: string;
  files: Record<string, string>;
}

const DEFS: FontDef[] = [
  {
    id: 'pretendard',
    family: 'Pretendard',
    name: '프리텐다드',
    category: '고딕',
    description: '요즘 가장 많이 쓰는 기본 고딕. 깔끔한 정보 전달용',
    sample: '오늘의 브이로그',
    defaultWeight: 'bold',
    files: {
      regular: 'pretendard-regular.ttf',
      bold: 'pretendard-bold.ttf',
      extrabold: 'pretendard-extrabold.ttf',
    },
  },
  {
    id: 'gmarket',
    family: 'Gmarket Sans',
    name: 'G마켓 산스',
    category: '고딕',
    description: '광고·홍보에 잘 붙는 단단한 고딕',
    sample: '지금 바로 확인!',
    defaultWeight: 'bold',
    files: { regular: 'gmarket-medium.ttf', bold: 'gmarket-bold.ttf' },
  },
  {
    id: 'blackhan',
    family: 'Black Han Sans',
    name: '검은고딕',
    category: '임팩트',
    description: '굵고 강한 제목용. 훅 문구에 최적',
    sample: '충격 반전',
    defaultWeight: 'regular',
    files: { regular: 'blackhan-regular.ttf' },
  },
  {
    id: 'notosans',
    family: 'Noto Sans KR',
    name: 'Noto Sans KR',
    category: '고딕',
    description: '어디서나 무난한 표준 고딕',
    sample: '자막 예시입니다',
    defaultWeight: 'regular',
    files: { regular: 'notosans-regular.ttf', bold: 'notosans-bold.ttf' },
  },
  {
    id: 'nanummyeongjo',
    family: 'Nanum Myeongjo',
    name: '나눔명조',
    category: '명조',
    description: '차분한 아날로그 명조. 감성 브이로그에',
    sample: '그날의 기록',
    defaultWeight: 'regular',
    files: { regular: 'nanummyeongjo-regular.ttf', bold: 'nanummyeongjo-bold.ttf' },
  },
  {
    id: 'maruburi',
    family: 'MaruBuri',
    name: '마루부리',
    category: '명조',
    description: '부드러운 획의 현대적 명조. 지글지글 자막과 찰떡',
    sample: '삐뚤빼뚤 명조',
    defaultWeight: 'regular',
    files: { regular: 'maruburi-regular.ttf' },
  },
  {
    id: 'nanumpen',
    family: 'Nanum Pen Script',
    name: '나눔손글씨 펜',
    category: '손글씨',
    description: '가볍게 적은 듯한 펜글씨',
    sample: '손글씨 자막',
    defaultWeight: 'regular',
    files: { regular: 'nanumpen-regular.ttf' },
  },
  {
    id: 'gaegu',
    family: 'Gaegu',
    name: '개구',
    category: '손글씨',
    description: '삐뚤빼뚤 귀여운 손글씨',
    sample: '이거 봐봐!',
    defaultWeight: 'regular',
    files: { regular: 'gaegu-regular.ttf', bold: 'gaegu-bold.ttf' },
  },
  {
    id: 'cafe24',
    family: 'Cafe24 Ssurround',
    name: '카페24 써라운드',
    category: '둥근 제목',
    description: '통통하고 둥근 제목용. 릴스 후킹 타이틀에 인기',
    sample: '이거 진짜 실화?',
    defaultWeight: 'regular',
    files: { regular: 'cafe24surround-regular.ttf' },
  },
  {
    id: 'paperlogy',
    family: 'Paperlogy',
    name: '페이퍼로지',
    category: '임팩트',
    description: '각지고 굵은 제목체. 정보 전달형 문구에 강함',
    sample: '월세 30만원',
    defaultWeight: 'regular',
    files: { regular: 'paperlogy-extra.ttf' },
  },
  {
    id: 'dohyeon',
    family: 'Do Hyeon',
    name: '배민 도현체',
    category: '임팩트',
    description: '배달의민족 도현체. 굵고 단단한 제목',
    sample: '학예회 때',
    defaultWeight: 'regular',
    files: { regular: 'dohyeon-regular.ttf' },
  },
  {
    id: 'bagel',
    family: 'Bagel Fat One',
    name: '베이글팻원',
    category: '둥근 제목',
    description: '아주 통통한 둥근 글자. 귀여운 훅 문구에',
    sample: '완전 개이득',
    defaultWeight: 'regular',
    files: { regular: 'bagel-regular.ttf' },
  },
  {
    id: 'jua',
    family: 'Jua',
    name: '주아',
    category: '둥근모꼴',
    description: '둥글둥글 통통 튀는 느낌',
    sample: '두근두근',
    defaultWeight: 'regular',
    files: { regular: 'jua-regular.ttf' },
  },
  {
    id: 'galmuri',
    family: 'Galmuri11',
    name: '갈무리 11',
    category: '레트로',
    description: '옛날 게임 감성의 픽셀 레트로',
    sample: '레트로 감성',
    defaultWeight: 'regular',
    files: { regular: 'galmuri11-regular.ttf' },
  },
  // ---------------------------------------------------------------- 캡컷 레시피용 (2026-12-08)
  // 캡컷 자막 레시피 스크린샷의 원본 폰트. 카드뉴스 스튜디오에 이미 번들된
  // 무료 폰트를 그대로 가져왔다(라이선스는 LICENSE.md 에 함께 적었다).
  {
    id: 'hankyoreh',
    family: 'Hankyoreh Gyeolche',
    name: '한겨레결체',
    category: '명조',
    description: '레시피 01·01-2 의 기본 글꼴. 결이 살아 있는 단정한 명조',
    sample: '망원동 비밀산책코스',
    defaultWeight: 'regular',
    files: { regular: 'hankyoreh-regular.woff2' },
  },
  {
    id: 'kimjd2',
    family: 'KimJeongDae 2 Beol',
    name: '김정대2벌체',
    category: '손글씨',
    description: '레시피 01 의 제목·태그 글꼴. 별처럼 각진 손글씨',
    sample: '즐기역빠빨아논',
    defaultWeight: 'regular',
    files: { regular: 'kimjd2-regular.woff2' },
  },
  {
    id: 'elandchoice',
    family: 'ELAND Choice',
    name: '이랜드 초이스체',
    category: '고딕',
    description: '레시피 01-2 의 라벨·본문 글꼴. 반듯한 리테일 고딕',
    sample: '근데 저 네일을 했는데',
    defaultWeight: 'medium',
    files: { medium: 'elandchoice-medium.woff', bold: 'elandchoice-bold.woff' },
  },
  {
    id: 'chosungulim',
    family: 'Chosun Gulim',
    name: '조선굴림체',
    category: '임팩트',
    description: '레시피 04 의 매거진 글꼴. 굵은 굴림 계열 제목',
    sample: "Today's Outfit",
    defaultWeight: 'regular',
    files: { regular: 'chosungulim-regular.woff' },
  },
  {
    id: 'nexonlv2',
    family: 'NEXON Lv2 Gothic',
    name: '넥슨 Lv.2 고딕',
    category: '고딕',
    description: '레시피 05 의 무테 글꼴. 깔끔하고 단단한 고딕',
    sample: '블러셔 위치만 바꿔줘도',
    defaultWeight: 'bold',
    files: { regular: 'nexonlv2-regular.woff', bold: 'nexonlv2-bold.woff' },
  },
  {
    id: 'jejumyeongjo',
    family: 'Jeju Myeongjo',
    name: '제주명조',
    category: '명조',
    description: '가늘고 우아한 제주 서체',
    sample: '제주 감성여행',
    defaultWeight: 'regular',
    files: { regular: 'jejumyeongjo-regular.woff2' },
  },
  {
    id: 'bookkgothic',
    family: 'Bookk Gothic',
    name: '부크크 고딕',
    category: '고딕',
    description: '책 제목 같은 얇고 긴 고딕',
    sample: '한 줄 소개',
    defaultWeight: 'bold',
    files: { bold: 'bookkgothic-bold.woff2' },
  },
  {
    id: 'byeoljari',
    family: 'Hakgyoansim Byeoljari',
    name: '학교안심 별자리',
    category: '손글씨',
    description: '학생 필체 같은 동글동글 손글씨',
    sample: '오늘도 한 컷',
    defaultWeight: 'bold',
    files: { bold: 'byeoljari-bold.woff2' },
  },
  {
    id: 'wanjunuri',
    family: 'Wanjunuriche',
    name: '완주누리체',
    category: '고딕',
    description: '읽기 편한 공공누리 고딕',
    sample: '완주누리체',
    defaultWeight: 'regular',
    files: { regular: 'wanjunuri-regular.woff2' },
  },
  {
    id: 'elice',
    family: 'Elice DX Neolli',
    name: '엘리스 DX널리체',
    category: '임팩트',
    description: '브랜드 느낌이 나는 굵은 제목',
    sample: 'DX 널리',
    defaultWeight: 'bold',
    files: { bold: 'elice-bold.woff2' },
  },
  {
    id: 'neunjo',
    family: 'Neunjo',
    name: '느종체',
    category: '손글씨',
    description: '연필로 천천히 쓴 듯한 감성 손글씨',
    sample: '느린 오후',
    defaultWeight: 'regular',
    files: { regular: 'neunjo-regular.woff2' },
  },
  // ------------------------------------------ 릴스 영상 포인트 13종 (2026-12-12)
  // 보라님이 보낸 ‘릴스 영상 포인트’ 폰트를 눈누(noonnu.cc) 배포본 그대로 넣었다
  // (서브셋·수정 없음). 카타로그 하나를 카드뉴스와 모두비 컷이 함께 쓰므로 양쪽에 한 번에 반영된다.
  // (페이퍼로지·조선굴림체는 이미 위에 있다.)
  {
    id: 'tteoksang',
    family: 'Tteoksang',
    name: '떡상체',
    category: '임팩트',
    description: '디셋의 굵고 통통한 제목체. 리액션·후킹 문구에',
    sample: '떡상 가자',
    defaultWeight: 'regular',
    files: { regular: 'tteoksang-regular.woff2' },
  },
  {
    id: 'mango',
    family: 'Mango Bingsoo',
    name: '망고빙수',
    category: '손글씨',
    description: '눈서리의 동글동글 귀여운 손글씨. 산뜻한 자막에',
    sample: '망고빙수 하나',
    defaultWeight: 'regular',
    files: { regular: 'mango-regular.woff' },
  },
  {
    id: 'dalockwide',
    family: 'Darak Wide',
    name: '다락 넓쩍체',
    category: '임팩트',
    description: '미니창고 다락의 넓적하고 큰 제목체. 짧은 문장을 꽉 차게',
    sample: '넓쩍 시원한 제목',
    defaultWeight: 'regular',
    files: { regular: 'dalockwide-regular.woff2' },
  },
  {
    id: 'wildgag',
    family: 'Wild Gag',
    name: '와일드각',
    category: '임팩트',
    description: '김씨폰트공방의 각지고 거친 디스플레이체. 강한 한 방에',
    sample: '와일드하게 각',
    defaultWeight: 'bold',
    files: { bold: 'wildgag-bold.woff2' },
  },
  {
    id: 'jejudoldam',
    family: 'Jeju Doldam',
    name: '제주돌담체',
    category: '손글씨',
    description: '열리폰트의 투박한 손글씨. 여행·감성 일기에',
    sample: '제주 돌담길',
    defaultWeight: 'regular',
    files: { regular: 'jejudoldam-regular.woff2' },
  },
  {
    id: 'polfairness',
    family: 'Griun PolFairness',
    name: '그리운 경찰공평체',
    category: '고딕',
    description: '서울경찰청 X 그리운의 반듯한 고딕. 정보·안내 문구에',
    sample: '공평하게 한 줄',
    defaultWeight: 'regular',
    files: { regular: 'polfairness-regular.woff2' },
  },
  {
    id: 'nelna',
    family: 'Nelna Yesam',
    name: '낼나 예샘체',
    category: '손글씨',
    description: '낼나의 단정한 손글씨. 산문·후기 본문에',
    sample: '예쁜 손글씨 한 줄',
    defaultWeight: 'regular',
    files: { regular: 'nelna-regular.woff2' },
  },
  {
    id: 'hippie',
    family: 'Hippie',
    name: '히피체',
    category: '레트로',
    description: '디셋의 사이키델릭 레트로. 빈티지한 포인트에',
    sample: '히피 무드',
    defaultWeight: 'regular',
    files: { regular: 'hippie-regular.woff2' },
  },
  {
    id: 'mitmi',
    family: 'Ownglyph Meetme',
    name: '온글잎 밑미',
    category: '손글씨',
    description: '밑미 X 보이저엑스의 담백한 손글씨. 긴 문장도 편하게',
    sample: '밑미처럼 담백하게',
    defaultWeight: 'regular',
    files: { regular: 'mitmi-regular.woff2' },
  },
  {
    id: 'wantedsans',
    family: 'Wanted Sans',
    name: '원티드 산스',
    category: '고딕',
    description: '원티드랩의 깔끔한 모던 고딕(가변). 제목·본문 모두',
    sample: '원티드 산스',
    defaultWeight: 'regular',
    // 가변 폰트 한 파일을 가벼운/굵은 두 이름으로 등록해 canvas 굵기를 살린다.
    files: { regular: 'wantedsans-variable.woff2', bold: 'wantedsans-variable.woff2' },
  },
  {
    id: 'neujo',
    family: 'Neujo',
    name: '느좋체',
    category: '손글씨',
    description: '디셋의 감성 손글씨. 짧은 감성 문장에',
    sample: '오늘 느좋',
    defaultWeight: 'regular',
    files: { regular: 'neujo-regular.woff2', bold: 'neujo-bold.woff2' },
  },
  // ------------------------------------------ 윤초록우산어린이 삼둥이 3종 (2026-12-19)
  // 초록우산 어린이재단 × 윤디자인그룹의 무료 손글씨체. 눈누 공식 웹폰트 배포본
  // (jsDelivr CDN)을 수정 없이 그대로 넣었다. 라이선스는 LICENSE.md 참고.
  {
    id: 'daehan',
    family: 'YoonChildfundkoreaDaeHan',
    name: '윤초록우산어린이 대한',
    category: '손글씨',
    description: '삼둥이 대한이의 신중하고 의젓한 손글씨. 차분한 자막에',
    sample: '대한민국 만세',
    defaultWeight: 'regular',
    files: { regular: 'daehan-regular.woff2' },
  },
  {
    id: 'minguk',
    family: 'YoonChildfundkoreaMinGuk',
    name: '윤초록우산어린이 민국',
    category: '손글씨',
    description: '삼둥이 민국이의 또박또박한 손글씨. 일상 브이로그 자막에',
    sample: '대한민국 만세',
    defaultWeight: 'regular',
    files: { regular: 'minguk-regular.woff2' },
  },
  {
    id: 'manseh',
    family: 'YoonChildfundkoreaManSeh',
    name: '초록우산 만세',
    category: '손글씨',
    description: '초록우산 어린이재단 × 윤디자인의 힘찬 손글씨. 아이 같은 에너지의 포인트 문구에',
    sample: '초록우산 만세',
    defaultWeight: 'regular',
    files: { regular: 'manseh-regular.woff2' },
  },
];

const weightOrder = (w: string) => (w === 'regular' ? 0 : 1);

/** 정적 번들에 포함된 폰트 패밀리 목록 */
export const FONT_CATALOG: FontFamily[] = DEFS.map((def) => ({
  id: def.id,
  name: def.name,
  family: def.family,
  category: def.category,
  description: def.description,
  sample: def.sample,
  defaultWeight: def.defaultWeight,
  weights: Object.keys(def.files).sort((a, b) => weightOrder(a) - weightOrder(b)),
  files: Object.fromEntries(
    Object.entries(def.files).map(([weight, file]) => [weight, staticFontUrl(file)]),
  ),
}));
