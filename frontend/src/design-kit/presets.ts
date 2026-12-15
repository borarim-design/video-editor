import type {
  Cue, EditSpec, HookDecor, HookPreset, HookTitle, ImageSticker, MaskState, OverlayState,
  SubtitleState, SubtitleStyle,
} from '../types';

/** 캔버스/백엔드 공통 자막 스타일 기본값 (backend/app/models.py SubtitleStyle 과 동일) */
export const DEFAULT_STYLE: SubtitleStyle = {
  preset: 'highlight',
  font: 'pretendard',
  weight: 'bold',
  fontSize: 7,
  lineHeight: 1.28,
  maxWidthPct: 84,
  yPercent: 78,
  color: '#FFFFFF',
  accent: '#FFE14D',
  strokeColor: '#000000',
  strokeWidth: 0.1,
  boxColor: '#000000',
  boxOpacity: 0,
  boxRadius: 0.35,
  boxPadX: 0.45,
  boxPadY: 0.26,
  shadow: 0.1,
  wobble: 0,
  highlightScale: 1.12,
  letterSpacing: 0,
};

export const DEFAULT_DECOR: HookDecor = {
  bars: false,
  barShape: 'rounded',
  barColors: ['#FFE9A0', '#FFFFFF', '#BFD9FF'],
  barOpacity: 0.96,
  barRadius: 0.26,
  barPadX: 0.5,
  barPadY: 0.3,
  labelBox: false,
  labelBoxColor: '#111111',
  labelBoxTextColor: '#FFFFFF',
  paperShadow: false,
};

export const DEFAULT_HOOK: HookTitle = {
  enabled: false,
  preset: 'reviewming',
  subtext: '',
  title: '',
  start: null,
  end: null,
  yPercent: 24,
  fontSize: 9,
  subSize: 3,
  color: '#FFFFFF',
  accent: '#FFD84D',
  accentLine: 2,
  strokeColor: '#000000',
  strokeWidth: 0.12,
  boxColor: '#000000',
  boxOpacity: 0,
  boxRadius: 0.35,
  pillColor: '#000000',
  pillOpacity: 0.55,
  subColor: '#FFFFFF',
  skew: 0,
  font: 'pretendard',
  weight: 'extrabold',
  lineHeight: 1.16,
  speedLines: {
    enabled: false,
    color: '#FFFFFF',
    opacity: 0.5,
    count: 76,
    innerRadius: 0.62,
    seed: 7,
  },
  decor: { ...DEFAULT_DECOR, barColors: [...DEFAULT_DECOR.barColors] },
};

/** hook.decor 가 없는 예전 스펙도 안전하게 그리기 위한 기본값 병합 */
export function hookDecorOf(hook: HookTitle): HookDecor {
  return {
    ...DEFAULT_DECOR,
    ...hook.decor,
    barColors: hook.decor?.barColors?.length ? [...hook.decor.barColors] : [...DEFAULT_DECOR.barColors],
  };
}

export interface HookPresetDef {
  id: HookPreset;
  name: string;
  tagline: string;
  emoji: string;
  sampleTitle: string;
  sampleSub: string;
  style: Partial<HookTitle>;
}

/** 상단 후킹 타이틀 프리셋 4종 (레퍼런스 릴스 스타일) */
export const HOOK_PRESETS: HookPresetDef[] = [
  {
    id: 'reviewming',
    name: '리뷰밍밍',
    tagline: '서브바 + 기울임 2줄 빅타이틀 + 집중선',
    emoji: '🔥',
    sampleTitle: '2027년에 결혼하면\n개이득인 이유',
    sampleSub: '결혼준비 브이로그',
    style: {
      yPercent: 24, fontSize: 9, subSize: 2.9, color: '#FFFFFF', accent: '#FFD84D',
      accentLine: 2, strokeWidth: 0.12, skew: -6, font: 'pretendard', weight: 'extrabold',
      pillColor: '#000000', pillOpacity: 0.55, subColor: '#FFFFFF',
      boxOpacity: 0, lineHeight: 1.16,
      speedLines: {
        enabled: true, color: '#FFFFFF', opacity: 0.5, count: 76, innerRadius: 0.62, seed: 7,
      },
    },
  },
  {
    id: 'vlog',
    name: '감성 브이로그',
    tagline: '굵은 외곽선 한 줄 타이틀',
    emoji: '🎬',
    sampleTitle: '드레스 피팅 Vlog',
    sampleSub: '',
    style: {
      yPercent: 26, fontSize: 8.6, subSize: 2.8, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0.16, skew: 0, font: 'pretendard', weight: 'bold',
      boxOpacity: 0, pillOpacity: 0.5, lineHeight: 1.16,
      speedLines: {
        enabled: false, color: '#FFFFFF', opacity: 0.5, count: 76, innerRadius: 0.62, seed: 7,
      },
    },
  },
  {
    id: 'blackbox',
    name: '블랙 박스',
    tagline: '반투명 라운드 박스 + 굵은 흰 글씨',
    emoji: '🖤',
    sampleTitle: '엄마! 학예회 때\n예쁘게 좀 하고와',
    sampleSub: '',
    style: {
      yPercent: 20, fontSize: 7.4, subSize: 2.6, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0, skew: 0, font: 'dohyeon', weight: 'regular',
      boxOpacity: 0.56, boxColor: '#000000', boxRadius: 0.35, lineHeight: 1.18,
      speedLines: {
        enabled: false, color: '#FFFFFF', opacity: 0.5, count: 76, innerRadius: 0.62, seed: 7,
      },
    },
  },
  {
    id: 'badge',
    name: '배지 + 손글씨',
    tagline: '컬러 배지 + 삐뚤빼뚤 손글씨',
    emoji: '🏷️',
    sampleTitle: '월세 30만원에\n이런 뷰라고?',
    sampleSub: '등대같은 월세집',
    style: {
      yPercent: 24, fontSize: 8.8, subSize: 2.7, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0.05, skew: -3, font: 'nanumpen', weight: 'regular',
      pillColor: '#7C5CFF', pillOpacity: 0.88, subColor: '#FFFFFF',
      boxOpacity: 0, lineHeight: 1.2,
      speedLines: {
        enabled: false, color: '#FFFFFF', opacity: 0.5, count: 76, innerRadius: 0.62, seed: 7,
      },
    },
  },
  {
    id: 'pastel-bars',
    name: '형광펜 다중 바',
    tagline: '줄마다 다른 파스텔·흰 테두리 바',
    emoji: '🖍️',
    sampleTitle: '팔로워가 적어서\n돈을 못 번다고요?',
    sampleSub: '인스타 수익화 루틴',
    style: {
      yPercent: 46, fontSize: 6.4, subSize: 2.4, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, strokeColor: '#FFFFFF', skew: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.62,
      pillColor: '#FFFFFF', pillOpacity: 0.94, subColor: '#111111', boxOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        bars: true, barShape: 'rounded', barColors: ['#FFE9A0', '#FFFFFF', '#BFD9FF'],
        barOpacity: 0.97, barRadius: 0.2, barPadX: 0.55, barPadY: 0.3,
      },
    },
  },
  {
    id: 'color-outline-badge',
    name: '컬러 아웃라인 + 배지',
    tagline: '파스텔 채우기 + 두꺼운 흰 외곽선 + 검정 라벨',
    emoji: '🟩',
    sampleTitle: '아이폰 카메라\n웜톤 설정법',
    sampleSub: '푸른끼 빼주는',
    style: {
      yPercent: 38, fontSize: 7.2, subSize: 2.4, color: '#8CF0A2', accent: '#8CF0A2',
      accentLine: 0, strokeColor: '#FFFFFF', strokeWidth: 0.14, skew: 0,
      font: 'jua', weight: 'regular', lineHeight: 1.45,
      pillColor: '#FFFFFF', pillOpacity: 0.95, subColor: '#111111', boxOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        labelBox: true, labelBoxColor: '#111111', labelBoxTextColor: '#FFFFFF',
        barPadX: 0.42, barPadY: 0.5,
      },
    },
  },
  {
    id: 'torn-paper',
    name: '찢어진 종이 라벨',
    tagline: '불규칙 종이 스티커 + 손글씨 + 흰 알약',
    emoji: '📜',
    sampleTitle: '망원동\n한바퀴',
    sampleSub: '미감좋은 언니들 꼭 다 모였다',
    style: {
      yPercent: 58, fontSize: 6.2, subSize: 2.2, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeColor: '#4A3428', strokeWidth: 0.045, skew: -2.5,
      font: 'nanumpen', weight: 'regular', lineHeight: 1.75,
      pillColor: '#FFFFFF', pillOpacity: 0.93, subColor: '#2A2118', boxOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        bars: true, barShape: 'torn', barColors: ['#F6C3D2', '#EFE0C3', '#F6C3D2'],
        barOpacity: 1, barPadX: 0.42, barPadY: 0.34, paperShadow: true,
      },
    },
  },
  {
    id: 'travel-bracket',
    name: '여행 포인트',
    tagline: '반투명 흰 라벨 2개 + 민트 대괄호 타이틀',
    emoji: '📍',
    sampleTitle: '[남해] 여행 코스',
    sampleSub: '한지 멋집부터|노출 카페까지',
    style: {
      yPercent: 62, fontSize: 6.0, subSize: 2.1, color: '#FFFFFF', accent: '#6BE8D8',
      accentLine: 0, strokeColor: '#0E3B36', strokeWidth: 0.07, skew: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.3,
      pillColor: '#FFFFFF', pillOpacity: 0.74, subColor: '#1B2A28', boxOpacity: 0,
    },
  },
  // ---------------------------------------------------------------- 캡컷 자막 레시피
  // 2026-12-01 보라님이 보낸 캡컷 자막 레시피 스크린샷 6장을 그대로 옮긴 프리셋.
  // 파일: attachments/2026-12-01/IMG_2188·2189·2190·2191·2192·2193
  {
    id: 'cut-01',
    name: '캡컷 01 · 네온 형광펜 태그',
    tagline: '기울어진 라임 태그 + 연보라·흰 2줄',
    emoji: '🖍️',
    sampleTitle: '망원동\n비밀산책코스',
    sampleSub: '',
    style: {
      yPercent: 54, fontSize: 8.4, subSize: 2.4, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeColor: '#000000', strokeWidth: 0.2, skew: 0,
      font: 'hankyoreh', weight: 'regular', lineHeight: 1.32,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        tag: {
          text: '즐기역빠빨아논', background: '#DBF63F', color: '#1B1B1B',
          rotate: -4, gap: 0.5, scale: 0.5, font: 'kimjd2', radius: 0.1,
        },
        lineColors: ['#CBA6F7', '#FFFFFF'],
        lineFonts: ['kimjd2', 'hankyoreh'],
        lineSizes: [1.02, 0.94],
        lineRotate: [-3, 0],
      },
    },
  },
  {
    id: 'cut-01b',
    name: '캡컷 01-2 · 흰 라벨 + 그림자',
    tagline: '흰 라운드 라벨 + 부드러운 그림자 문구',
    emoji: '🤍',
    sampleTitle: '근데 저 네일을 했는데',
    sampleSub: '',
    style: {
      yPercent: 47, fontSize: 5.2, subSize: 2.2, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0, skew: 0,
      font: 'elandchoice', weight: 'regular', lineHeight: 1.24,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        tag: {
          text: '급화제전환', background: '#FFFFFF', color: '#111111',
          rotate: 0, gap: 0.42, scale: 0.8, font: 'hankyoreh', radius: 0.1,
        },
        textShadow: 0.5,
      },
    },
  },
  {
    id: 'cut-02',
    name: '캡컷 02 · 3D 입체 타이틀',
    tagline: '아치 문구 + 파스텔 레이어드 입체',
    emoji: '🏝️',
    sampleTitle: '제주\n감성여행',
    sampleSub: '',
    style: {
      yPercent: 26, fontSize: 11.4, subSize: 2.4, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeColor: '#12395B', strokeWidth: 0.03, skew: 0,
      font: 'blackhan', weight: 'regular', lineHeight: 0.98,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        arcText: {
          text: '✳ 무덕이 코스추천 ✳', color: '#FFFFFF', size: 0.3, curve: 0.45,
          gap: 0.52, strokeColor: '#8FC3E8', strokeWidth: 0.03,
        },
        lineColors: ['#FFFFFF', '#FFFFFF'],
        lineSizes: [1.04, 0.9],
        extrude: { depth: 0.12, color: '#8CC9EE', color2: '#F0C89A', shadow: 0.9 },
        textShadow: 0.18,
      },
    },
  },
  {
    id: 'cut-03',
    name: '캡컷 03 · 라임 아웃라인',
    tagline: '라임 채우기 + 두꺼운 검정 외곽선',
    emoji: '🍀',
    sampleTitle: 'Birth\nday',
    sampleSub: '',
    style: {
      yPercent: 20, fontSize: 11.6, subSize: 2.4, color: '#B6F07F', accent: '#B6F07F',
      accentLine: 0, strokeColor: '#000000', strokeWidth: 0.14, skew: -2,
      font: 'paperlogy', weight: 'regular', lineHeight: 0.96,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        tag: {
          text: '20th', background: 'none', color: '#FFFFFF', strokeColor: '#111111',
          strokeWidth: 0.05, rotate: -9, gap: 0.1, scale: 0.4, font: 'nanumpen',
        },
        lineColors: ['#B6F07F', '#B6F07F'],
      },
    },
  },
  {
    id: 'cut-04',
    name: '캡컷 04 · 매거진 3점 배치',
    tagline: '핑크 외곽선 + 위치 다른 3줄 + 별',
    emoji: '🩷',
    sampleTitle: "Today's\nOutfit\n★Check!",
    sampleSub: '',
    style: {
      yPercent: 46, fontSize: 7.8, subSize: 2.2, color: '#141414', accent: '#FF39C9',
      accentLine: 0, strokeColor: '#FF39C9', strokeWidth: 0.03, skew: 0,
      font: 'chosungulim', weight: 'regular', lineHeight: 1.05,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#141414', '#141414', '#141414'],
        lineStrokeColors: ['#FF39C9', '#FF39C9', '#FF39C9'],
        lineSizes: [1, 1.85, 1],
        lineAlign: ['left', 'right', 'right'],
        lineOffsets: [-0.44, 0.40, 0.34],
        lineOffsetsY: [-0.05, 0.05, 0.135],
        lineRotate: [-5, 0, 7],
        sparkles: true,
      },
    },
  },
  {
    id: 'cut-05',
    name: '캡컷 05 · 무테 대각선 2점',
    tagline: '외곽선 없이 사진을 피해 흩어진 흰 글씨',
    emoji: '🌸',
    sampleTitle: '블러셔\n위치만\n바꿔줘도',
    sampleSub: '',
    style: {
      yPercent: 44, fontSize: 7.0, subSize: 2.2, color: '#FFFFFF', accent: '#F3E9A8',
      accentLine: 0, strokeWidth: 0, skew: 0,
      font: 'nexonlv2', weight: 'bold', lineHeight: 1.5,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#FFFFFF', '#F3E9A8', '#FFFFFF'],
        lineAlign: ['left', 'right', 'right'],
        lineOffsets: [-0.42, 0.36, 0.38],
        lineOffsetsY: [-0.08, 0.035, 0.085],
        textShadow: 0.35,
      },
    },
  },
  {
    id: 'cut-bubble',
    name: '캡컷 · 말풍선 카드',
    tagline: '꼬리 달린 흰 말풍선에 제목을 넣고 위에 작은 태그',
    emoji: '💬',
    sampleTitle: '이거 하나면\n끝나요',
    sampleSub: '',
    style: {
      yPercent: 34, fontSize: 7.6, subSize: 2.2, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.2,
      boxOpacity: 0, pillOpacity: 0,
      hollow: false,
      glow: 0,
      decor: {
        ...DEFAULT_DECOR,
        bubbleTitle: {
          fill: '#FFFFFF', text: '#141414', tail: 'bottom',
          padX: 0.62, padY: 0.5, radius: 0.55,
        },
        lineColors: ['#141414', '#141414'],
        tag: {
          text: '말풍선', background: '#FFD1E3', color: '#3D0F22',
          rotate: -3, gap: 0.42, scale: 0.44, font: 'pretendard', radius: 0.5,
          tail: 'bottom-left',
        },
      },
    },
  },
  {
    id: 'cut-hollow',
    name: '캡컷 · 제주 빈속 3D',
    tagline: '속을 비운 글자 + 흰 외곽선 + 깊은 그림자',
    emoji: '🫧',
    sampleTitle: '제주\n감성여행',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeColor: '#FFFFFF', strokeWidth: 0.045, skew: 0,
      hollow: true, glow: 0,
      font: 'blackhan', weight: 'regular', lineHeight: 1.04,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        textShadow: 0.55,
      },
    },
  },
  {
    id: 'cut-glow',
    name: '캡컷 · 네온 글로우',
    tagline: '외곽선 없이 번지는 빛그림자만',
    emoji: '✨',
    sampleTitle: '밤에만 보이는\n한강 야경',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 8.4, subSize: 2.2, color: '#FFFFFF', accent: '#EAF6FF',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0.92,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.18,
      boxOpacity: 0, pillOpacity: 0,
    },
  },
  // ---------------------------------------------------------------- 크리에이터 민트 박스
  // 2026-12-09 보라님이 보낸 민트 박스 템플릿 2장을 그대로 옮겼다.
  // 파일: attachments/2026-12-09/A1F94C56-…jpg(민트 빅타이틀), IMG_2453-…jpg(번호 박스 헤더)
  {
    id: 'cut-mint',
    name: '민트 · 빅 타이틀',
    tagline: '형광 민트 고딕 빅타이틀 + 검정 테두리 흰 라벨 박스',
    emoji: '🟩',
    sampleTitle: '크리에이터\n시험요법',
    sampleSub: '',
    style: {
      yPercent: 42, fontSize: 10.6, subSize: 2.2, color: '#00F5D4', accent: '#00F5D4',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.1,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        textShadow: 0.28,
        lineColors: ['#00F5D4', '#00F5D4'],
        tag: {
          text: '일정 관리? AI 시키자', background: '#FFFFFF', color: '#111111',
          rotate: 0, gap: 0.62, scale: 0.32, font: 'pretendard', radius: 0,
          borderColor: '#111111', borderWidth: 0.05,
        },
        footTag: {
          text: '프롬프트 공개', background: '#FFFFFF', color: '#111111',
          rotate: 0, gap: 0.5, scale: 0.32, font: 'pretendard', radius: 0,
          borderColor: '#111111', borderWidth: 0.05, offsetX: -0.24,
        },
      },
    },
  },
  {
    id: 'cut-mint-number',
    name: '민트 · 번호 박스',
    tagline: '민트 번호 칸 + 흰 제목 칸 헤더와 민트 진행 바',
    emoji: '🔢',
    sampleTitle: 'Claude Pro 결제',
    sampleSub: '',
    style: {
      yPercent: 20, fontSize: 7.2, subSize: 2.2, color: '#111111', accent: '#00F5D4',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.16,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        mintHeader: {
          number: '01', accent: '#00F5D4', fill: '#FFFFFF', ink: '#111111', border: '#111111',
          height: 1.45, cell: 1, bar: 0.22,
        },
      },
    },
  },
  // ---------------------------------------------------------------- 크로플 라벨
  // 2026-12-15 보라님이 보낸 크로플(VLLO) 텍스트 스크린샷(IMG_2787)의 라벨 박스·캡슐·
  // 폭발 배지·별표 데코를 그대로 옮겼다. 박스는 `HookTitle.boxShape` 로 그린다.
  {
    id: 'crop-label-magenta',
    name: '크로플 · 마젠타 라벨',
    tagline: '마젠타 각진 박스에 흰 글씨',
    emoji: '🟪',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#ED1A82', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-label-lime',
    name: '크로플 · 형광연두 라벨',
    tagline: '형광 연두 각진 박스에 검정 글씨',
    emoji: '🟩',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#C9F45C', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-label-butter',
    name: '크로플 · 노랑 라벨',
    tagline: '버터 노랑 각진 박스에 검정 글씨',
    emoji: '🟨',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#FFE357', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-label-black',
    name: '크로플 · 검정 라벨',
    tagline: '검정 각진 박스에 흰 글씨',
    emoji: '⬛',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#111111', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-label-white',
    name: '크로플 · 흰 라벨',
    tagline: '흰 각진 박스에 검정 글씨',
    emoji: '⬜',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#FFFFFF', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-label-burgundy',
    name: '크로플 · 버건디 라벨',
    tagline: '버건디 박스에 연핑크 글씨',
    emoji: '🟥',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 10.2, subSize: 2.3, color: '#FFC2D4', accent: '#FFC2D4',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#8E1B3D', boxOpacity: 1, boxRadius: 0.04, boxShape: 'rect', pillOpacity: 0,
    },
  },
  {
    id: 'crop-capsule',
    name: '크로플 · 알약 캡슐',
    tagline: '모서리를 다 둥글린 캡슐 라벨',
    emoji: '💊',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 9.4, subSize: 2.3, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#FFD1E3', boxOpacity: 1, boxRadius: 0.5, boxShape: 'pill', pillOpacity: 0,
    },
  },
  {
    id: 'crop-burst-badge',
    name: '크로플 · 폭발 배지',
    tagline: '뾰족뾰족 찌릿 배지에 검정 글씨',
    emoji: '💥',
    sampleTitle: '크로플',
    sampleSub: '',
    // 폭발 배지는 글자가 뾰족이에 걸리지 않게 조금 작게
    style: {
      yPercent: 30, fontSize: 7.6, subSize: 2.2, color: '#141414', accent: '#141414',
      accentLine: 0, strokeWidth: 0, skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxColor: '#C9F45C', boxOpacity: 1, boxRadius: 0.2, boxShape: 'burst', pillOpacity: 0,
    },
  },
  {
    id: 'crop-asterisk',
    name: '크로플 · 별표 데코',
    tagline: '박스 없이 `* 문구 *` 별표 두 개',
    emoji: '✳️',
    sampleTitle: '크로플',
    sampleSub: '',
    style: {
      yPercent: 30, fontSize: 9.6, subSize: 2.3, color: '#FFFFFF', accent: '#FFFFFF',
      accentLine: 0, strokeWidth: 0.06, strokeColor: '#000000', skew: 0,
      hollow: false, glow: 0,
      font: 'pretendard', weight: 'extrabold', lineHeight: 1.14,
      boxOpacity: 0, pillOpacity: 0,
      decor: {
        ...DEFAULT_DECOR,
        tag: {
          text: '크로플', background: 'none', color: '#FFFFFF',
          rotate: 0, gap: 0.44, scale: 0.42, font: 'pretendard', radius: 0, shape: 'asterisk',
        },
      },
    },
  },
  // ---------------------------------------------------------------- 오뜨 캡컷 자막 세트
  // 2026-12-16 보라님이 공유한 구글 드라이브 `[오뜨] 캡컷 자막 세트 공유` 를 그대로 옮겼다.
  // 원본: downloads/ohtteu_capcut/unzipped/[오뜨] 캡컷 자막 세트 공유/draft_info.json
  // (텍스트 머티리얼 34개 · 12컷 타임라인). 색·외곽선 두께·박스·회전은 캡컷 값을 그대로 쓰고,
  // 캡컷 전용 폰트는 기존 36종 카탈로그의 가장 가까운 무료 폰트로 매핑했다(원본 이름은 주석).
  // 캡컷 배경이 검은 커버라 외곽선을 두껍게 주면 글자 속(채우기)이 살아 선명해진다.
  {
    id: 'ohtteu-y2k-walk',
    name: '오뜨 · 로컬 산책 Y2K',
    tagline: '기울인 라임 라벨 + 굵은 라벤더·흰 외곽선 2줄',
    emoji: '🛼',
    sampleTitle: '망원동\n비밀산책코스',
    sampleSub: '',
    style: {
      // 망원동(32pt) / 비밀산책코스(21pt) / 태그(9pt) 비율을 그대로
      yPercent: 44, fontSize: 11.6, subSize: 2.4, color: '#141414', accent: '#FFFFFF',
      accentLine: 0, strokeColor: '#E2BEFF', strokeWidth: 0.1, skew: 0,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'hankyoreh', weight: 'regular', lineHeight: 1.04, // 한겨레결체
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#141414', '#141414'],
        lineStrokeColors: ['#E2BEFF', '#FFFFFF'],
        lineSizes: [1, 0.72],
        lineRotate: [-2, 0],
        textShadow: 0.16,
        tag: {
          text: '찐 망원피플만 아는', background: '#BBFF9C', color: '#141414',
          rotate: -8, gap: 0.78, scale: 0.3, font: 'tteoksang', radius: 0.04, // KJDcom → 떡상체(굵은 손글씨)
        },
      },
    },
  },
  {
    id: 'ohtteu-cafe-dot',
    name: '오뜨 · 느좋 카페 도트',
    tagline: '크림레몬 라벨 + 파스텔하늘 도트 시간 배지',
    emoji: '☕',
    sampleTitle: '대전 느좋 카페',
    sampleSub: '',
    style: {
      yPercent: 28, fontSize: 7.4, subSize: 2.4, color: '#FEFCA5', accent: '#CBFAFB',
      accentLine: 0, strokeColor: '#141414', strokeWidth: 0.075, skew: 0,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'gmarket', weight: 'bold', lineHeight: 1.14, // 균형고딕 Bold
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#FEFCA5'],
        textShadow: 0.14,
        tag: {
          // 14:23 시간 배지 — 파스텔하늘 박스 + 하늘 외곽선, 갈무리 도트 글꼴
          text: '14:23', background: '#CBFAFB', color: '#FFFFFF',
          strokeColor: '#7ED4E6', strokeWidth: 0.13,
          rotate: 0, gap: 0.4, scale: 0.44, font: 'galmuri', radius: 0.06,
        },
      },
    },
  },
  {
    id: 'ohtteu-tokyo-emoji',
    name: '오뜨 · 도쿄 이모지',
    tagline: '형광레몬·형광그린 + 회전한 흰 원 이모지',
    emoji: '✈️',
    sampleTitle: '도쿄행 비행기\n놓친 썰',
    sampleSub: '',
    style: {
      yPercent: 32, fontSize: 10.2, subSize: 2.4, color: '#FFFB8A', accent: '#64FF48',
      accentLine: 0, strokeColor: '#141414', strokeWidth: 0.075, skew: 0,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'mango', weight: 'regular', lineHeight: 1.18, // 채활짝 Bold
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#FFFB8A', '#64FF48'],
        lineSizes: [1, 1.16],
        lineRotate: [-3, 2],
        textShadow: 0.14,
        emoji: { text: '✈️', x: 0.79, y: 0.11, rotate: 18, scale: 1.5, border: '#FFFFFF', borderWidth: 0 },
        footTag: {
          // Ep1. 여권부터 지갑까지 — 흰 알약 배지
          text: 'Ep1. 여권부터 지갑까지 다 잃어버린 날', background: '#FFFFFF', color: '#141414',
          rotate: 0, gap: 0.5, scale: 0.24, font: 'wantedsans', radius: 0.5, shape: 'pill',
        },
      },
    },
  },
  {
    id: 'ohtteu-kitsch-burgundy',
    name: '오뜨 · 키치 명조',
    tagline: '흰 명조 타이틀 + 버건디 네모 박스 + 스카이 명조',
    emoji: '📷',
    sampleTitle: '인생 렌즈 추천\n만나는 사람마다 물어본',
    sampleSub: '',
    style: {
      yPercent: 38, fontSize: 5.0, subSize: 2.4, color: '#FFFFFF', accent: '#D0F1FF',
      accentLine: 0, strokeColor: '#3B3B3B', strokeWidth: 0.022, skew: 0,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'nanummyeongjo', weight: 'bold', lineHeight: 1.52, // KBIZ한마음명조 B
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#FFFFFF', '#D0F1FF'],
        // 캡컷 최종값: 제목 26pt · 버건디 박스 줄 11pt (비율 0.42)
        lineSizes: [1.32, 0.62],
        // 마지막 줄을 버건디 네모 박스에 — 캡컷 background_style 2
        labelBox: true, labelBoxColor: '#D2386C', labelBoxTextColor: '#D0F1FF',
        textShadow: 0.42, textShadowColor: '#D2386C',
      },
    },
  },
  {
    id: 'ohtteu-neon-pink',
    name: '오뜨 · 네온핑크 잘산템',
    tagline: '마젠타 외곽선 타이틀 + 흰 원 이모지 + 흰 라벨',
    emoji: '🛍️',
    sampleTitle: '지그재그 잘산템',
    sampleSub: '',
    style: {
      yPercent: 34, fontSize: 10.8, subSize: 2.4, color: '#FF01B4', accent: '#FF01B4',
      accentLine: 0, strokeColor: '#141414', strokeWidth: 0.055, skew: -4,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'gmarket', weight: 'bold', lineHeight: 1.12, // 런드리고딕
      decor: {
        ...DEFAULT_DECOR,
        lineColors: ['#FF01B4'],
        textShadow: 0.2,
        tag: {
          text: '레이어드템으로 강추 ㅇㅇ', background: '#FFFFFF', color: '#141414',
          rotate: 0, gap: 0.46, scale: 0.26, font: 'pretendard', radius: 0.06,
        },
        emoji: { text: '🛍️', x: 0.8, y: 0.63, rotate: -14, scale: 1.25, border: '#FFD6F3', borderWidth: 0.09 },
      },
    },
  },
  {
    id: 'ohtteu-ballet-pastel',
    name: '오뜨 · 발레코어 파스텔',
    tagline: '더스티핑크·라임 파스텔 바 + 스카이 포인트',
    emoji: '🩰',
    sampleTitle: '소녀들이 좋아하는\n발레코어 아이템',
    sampleSub: '',
    style: {
      yPercent: 42, fontSize: 5.5, subSize: 2.4, color: '#6C6C6A', accent: '#FFC2DA',
      accentLine: 0, strokeColor: '#FFFFFF', strokeWidth: 0.05, skew: 0,
      hollow: false, glow: 0,
      boxOpacity: 0, pillOpacity: 0,
      font: 'nexonlv2', weight: 'bold', lineHeight: 1.62, // NEXON Lv2 Gothic
      decor: {
        ...DEFAULT_DECOR,
        bars: true, barShape: 'rounded', barColors: ['#E6CAD5', '#C2FFA6'],
        barOpacity: 1, barRadius: 0.22, barPadX: 0.46, barPadY: 0.34,
        lineColors: ['#6C6C6A', '#FFC2DA'],
        lineStrokeColors: ['#FFFFFF', '#FFFFFF'],
        lineSizes: [1, 0.94],
        tag: {
          text: 'Ballet Core', background: '#B3FEFF', color: '#141414',
          rotate: -4, gap: 0.55, scale: 0.34, font: 'jejumyeongjo', radius: 0.04,
        },
      },
    },
  },
];

export function applyHookPreset(hook: HookTitle, preset: HookPreset): HookTitle {
  const def = HOOK_PRESETS.find((p) => p.id === preset);
  if (!def) return { ...hook, preset };
  // 프리셋을 고르면 이전 프리셋의 장식(바·라벨 박스)은 지우고, 이 프리셋의 장식만 남긴다.
  const decor = def.style.decor ?? DEFAULT_DECOR;
  return {
    ...hook,
    ...def.style,
    // 박스 모양도 프리셋이 정한다 — 앞 프리셋의 폭발·캐슐이 남지 않게
    boxShape: def.style.boxShape ?? 'rect',
    preset,
    speedLines: { ...(def.style.speedLines ?? hook.speedLines) },
    decor: {
      ...DEFAULT_DECOR,
      ...decor,
      barColors: decor.barColors?.length ? [...decor.barColors] : [...DEFAULT_DECOR.barColors],
    },
  };
}

export interface PresetDef {
  id: SubtitleStyle['preset'];
  name: string;
  tagline: string;
  emoji: string;
  style: Partial<SubtitleStyle>;
}

/** 요즘 릴스·숏츠에서 도는 자막 스타일 프리셋 */
export const PRESETS: PresetDef[] = [
  {
    id: 'highlight',
    name: '단어 강조',
    tagline: '말하는 단어만 컬러로 톡',
    emoji: '✨',
    style: {
      color: '#FFFFFF', accent: '#FFE14D', strokeWidth: 0.1, strokeColor: '#000000',
      shadow: 0.1, boxOpacity: 0, wobble: 0, highlightScale: 1.16, weight: 'bold',
    },
  },
  {
    id: 'bounce',
    name: '바운스 팝업',
    tagline: '통통 튀어오르는 등장',
    emoji: '🎈',
    style: {
      color: '#FFFFFF', accent: '#FFFFFF', strokeWidth: 0.14, strokeColor: '#111111',
      shadow: 0.12, boxOpacity: 0, wobble: 0, highlightScale: 1, weight: 'bold',
    },
  },
  {
    id: 'box',
    name: '둥근 박스',
    tagline: '깔끔한 정보 전달',
    emoji: '🏷️',
    style: {
      color: '#111111', accent: '#E11D48', strokeWidth: 0, boxColor: '#FFFFFF',
      boxOpacity: 0.92, boxRadius: 0.45, boxPadX: 0.55, boxPadY: 0.36, shadow: 0,
      wobble: 0, highlightScale: 1, weight: 'bold',
    },
  },
  {
    id: 'outline',
    name: '굵은 외곽선',
    tagline: '화면 어디서든 또렷하게',
    emoji: '🖊️',
    style: {
      color: '#FFFFFF', accent: '#7DD3FC', strokeWidth: 0.2, strokeColor: '#000000',
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1, weight: 'bold',
    },
  },
  {
    id: 'jiggle',
    name: '지글지글',
    tagline: '삐뚤빼뚤 명조 감성',
    emoji: '〰️',
    style: {
      color: '#FFF6E5', accent: '#FFD9A0', strokeWidth: 0.04, strokeColor: '#3A2A1E',
      shadow: 0.08, boxOpacity: 0, wobble: 60, highlightScale: 1.06,
      font: 'maruburi', weight: 'regular',
    },
  },
  {
    id: 'plain',
    name: '심플',
    tagline: '군더더기 없이',
    emoji: '⚪',
    style: {
      color: '#FFFFFF', accent: '#FFFFFF', strokeWidth: 0, shadow: 0.08,
      boxOpacity: 0, wobble: 0, highlightScale: 1, weight: 'regular',
    },
  },
  // ---------------------------------------------------------------- 캡컷 레시피 자막
  {
    id: 'cut-fill-outline',
    name: '캡컷 · 반전 외곽선',
    tagline: '검정 채우기 + 핑크 외곽선 (레시피 04)',
    emoji: '🩷',
    style: {
      color: '#141414', accent: '#FF39C9', strokeColor: '#FF39C9', strokeWidth: 0.055,
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1.08,
      font: 'blackhan', weight: 'regular',
    },
  },
  {
    id: 'cut-lime',
    name: '캡컷 · 라임 아웃라인',
    tagline: '라임그린 채우기 + 두꺼운 검정 외곽선 (레시피 03)',
    emoji: '🍀',
    style: {
      color: '#B6F07F', accent: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.16,
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1.1,
      font: 'paperlogy', weight: 'regular',
    },
  },
  {
    id: 'cut-clean',
    name: '캡컷 · 무테 클린',
    tagline: '외곽선 없이 그림자만 (레시피 05)',
    emoji: '🌸',
    style: {
      color: '#FFFFFF', accent: '#F3E9A8', strokeWidth: 0, shadow: 0.12,
      boxOpacity: 0, wobble: 0, highlightScale: 1,
      font: 'nexonlv2', weight: 'bold',
    },
  },
  {
    id: 'cut-white-label',
    name: '캡컷 · 흰 라운드 라벨',
    tagline: '흰 라운드 박스 + 검정 글씨 (레시피 01-2)',
    emoji: '🤍',
    style: {
      color: '#111111', accent: '#E11D48', strokeWidth: 0, boxColor: '#FFFFFF',
      boxOpacity: 0.97, boxRadius: 0.5, boxPadX: 0.62, boxPadY: 0.42, shadow: 0.04,
      wobble: 0, highlightScale: 1, weight: 'bold',
    },
  },
  {
    id: 'cut-square-box',
    name: '캡컷 · 각진 박스 클린',
    tagline: '각진 흰 네모 박스 + 좁은 자간, 테두리·그림자 없이',
    emoji: '⬜',
    style: {
      color: '#111111', accent: '#E11D48', strokeWidth: 0, boxColor: '#FFFFFF',
      boxOpacity: 0.97, boxRadius: 0, boxPadX: 0.45, boxPadY: 0.26, shadow: 0,
      lineHeight: 1.18, letterSpacing: -0.02,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'bold',
    },
  },
  {
    id: 'cut-bubble',
    name: '말풍선 자막',
    tagline: '꼬리 달린 흰 말풍선 카드 + 또렷한 글씨',
    emoji: '💬',
    style: {
      color: '#141414', accent: '#E1266B', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#FFFFFF', boxOpacity: 0.98, boxRadius: 0.62,
      boxPadX: 0.62, boxPadY: 0.5, boxTail: 'bottom',
      wobble: 0, highlightScale: 1.06, font: 'pretendard', weight: 'bold',
    },
  },
  {
    id: 'hollow-3d',
    name: '제주 빈속 3D',
    tagline: '속을 비운 글자에 흰 외곽선, 아래로 깊은 그림자',
    emoji: '🫧',
    style: {
      color: '#FFFFFF', accent: '#8FD3FF', strokeColor: '#FFFFFF', strokeWidth: 0.04,
      shadow: 0.17, boxOpacity: 0, hollow: true, glow: 0,
      wobble: 0, highlightScale: 1, font: 'blackhan', weight: 'regular',
    },
  },
  {
    id: 'glow-soft',
    name: '네온 글로우',
    tagline: '외곽선 없이 부드럽게 번지는 빛그림자만',
    emoji: '✨',
    style: {
      color: '#FFFFFF', accent: '#EAF6FF', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxOpacity: 0, glow: 0.9, hollow: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'bold',
    },
  },
  // ---------------------------------------------------------------- 크로플 자막 스타일
  // 2026-12-15 보라님이 보낸 크로플(VLLO) '자막 스타일' 스크린샷(C2DC5F65)을 그대로 옮겼다.
  // 말풍선 / 투톤 / 네모 박스(줄별) / 폭발 배지 / 별표 데코.
  {
    id: 'crop-bubble',
    name: '크로플 · 말풍선 자막',
    tagline: '꼬리 달린 흰 캡슐 + 또렷한 검정 글씨',
    emoji: '💬',
    style: {
      color: '#141414', accent: '#E1266B', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#FFFFFF', boxOpacity: 0.99, boxRadius: 0.62,
      boxPadX: 0.66, boxPadY: 0.56, boxTail: 'bottom', boxShape: 'pill',
      lineBox: 'none', asterisk: false,
      wobble: 0, highlightScale: 1.05, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-two-tone',
    name: '크로플 · 투톤 자막',
    tagline: '첫째 줄 흰색 + 둘째 줄 핑크',
    emoji: '🩷',
    style: {
      color: '#FFFFFF', accent: '#FFE357', strokeWidth: 0.08, strokeColor: '#000000',
      shadow: 0.14, boxOpacity: 0, boxShape: 'rect', boxTail: 'none',
      lineColors: ['#FFFFFF', '#FF9BC8'], lineBox: 'none', asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-two-tone-mint',
    name: '크로플 · 투톤 민트',
    tagline: '첫째 줄 흰색 + 둘째 줄 민트',
    emoji: '🩵',
    style: {
      color: '#FFFFFF', accent: '#FFE357', strokeWidth: 0.08, strokeColor: '#000000',
      shadow: 0.14, boxOpacity: 0, boxShape: 'rect', boxTail: 'none',
      lineColors: ['#FFFFFF', '#8FF2C8'], lineBox: 'none', asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-box-pink',
    name: '크로플 · 핑크 네모 박스',
    tagline: '첫 줄만 핑크 각진 박스, 둘째 줄은 글자만',
    emoji: '🟪',
    style: {
      color: '#141414', accent: '#141414', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#FF9BC8', boxOpacity: 0.99, boxTail: 'none', boxShape: 'rect',
      lineColors: ['#141414', '#FFFFFF'], lineBox: 'per-line',
      lineBoxColors: ['#FF9BC8', 'none'], lineBoxRadius: 0, boxPadX: 0.42, boxPadY: 0.3,
      asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-box-mint',
    name: '크로플 · 민트 네모 박스',
    tagline: '두 줄 모두 민트 각진 박스',
    emoji: '🟩',
    style: {
      color: '#141414', accent: '#141414', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#A8F0C6', boxOpacity: 0.99, boxTail: 'none', boxShape: 'rect',
      lineColors: ['#141414', '#141414'], lineBox: 'per-line',
      lineBoxColors: ['#A8F0C6', '#A8F0C6'], lineBoxRadius: 0, boxPadX: 0.4, boxPadY: 0.3,
      asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-box-black',
    name: '크로플 · 검정 네모 박스',
    tagline: '두 줄 모두 검정 각진 박스 + 흰 글씨',
    emoji: '⬛',
    style: {
      color: '#FFFFFF', accent: '#FFFFFF', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#111111', boxOpacity: 0.97, boxTail: 'none', boxShape: 'rect',
      lineColors: ['#FFFFFF', '#FFFFFF'], lineBox: 'per-line',
      lineBoxColors: ['#111111', '#111111'], lineBoxRadius: 0, boxPadX: 0.4, boxPadY: 0.3,
      asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-box-white',
    name: '크로플 · 흰 네모 박스',
    tagline: '두 줄 모두 흰 각진 박스 + 검정 글씨',
    emoji: '⬜',
    style: {
      color: '#141414', accent: '#141414', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#FFFFFF', boxOpacity: 0.99, boxTail: 'none', boxShape: 'rect',
      lineColors: ['#141414', '#141414'], lineBox: 'per-line',
      lineBoxColors: ['#FFFFFF', '#FFFFFF'], lineBoxRadius: 0, boxPadX: 0.4, boxPadY: 0.3,
      asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-burst',
    name: '크로플 · 폭발 배지 자막',
    tagline: '형광 연두 폭발 배지 안에 검정 글씨',
    emoji: '💥',
    style: {
      color: '#141414', accent: '#141414', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#C9F45C', boxOpacity: 1, boxTail: 'none', boxShape: 'burst',
      boxPadX: 0.72, boxPadY: 0.62, lineColors: ['#141414', '#141414'],
      lineBox: 'none', asterisk: false,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  {
    id: 'crop-sparkle',
    name: '크로플 · 별표 데코',
    tagline: '양열에 ✳ 두 개, 둘째 줄은 노랑',
    emoji: '✳️',
    style: {
      color: '#FFFFFF', accent: '#FFE357', strokeWidth: 0.09, strokeColor: '#000000',
      shadow: 0.12, boxOpacity: 0, boxTail: 'none', boxShape: 'rect',
      lineColors: ['#FFFFFF', '#FFE357'], lineBox: 'none', asterisk: true,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'extrabold',
    },
  },
  // ---------------------------------------------------------------- 오뜨 자막 스타일
  // 위 오뜨 타이틀 6종과 같은 색·외곽선·박스를 자막에도 그대로 쓸 수 있게 옮겼다.
  // (캡컷 draft_info.json 의 text_color / border_color / background_color 값)
  {
    id: 'ohtteu-lime-neon',
    name: '오뜨 · 형광연두 자막',
    tagline: '형광 연두 채우기 + 두꺼운 검정 외곽선',
    emoji: '🟢',
    style: {
      color: '#C2FFA6', accent: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.16,
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1.08,
      font: 'nexonlv2', weight: 'bold',
    },
  },
  {
    id: 'ohtteu-cream-label',
    name: '오뜨 · 크림레몬 자막',
    tagline: '크림레몬 글자 + 검정 테두리',
    emoji: '🟡',
    style: {
      color: '#FEFCA5', accent: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.075,
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1.06,
      font: 'gmarket', weight: 'bold',
    },
  },
  {
    id: 'ohtteu-sky-dot',
    name: '오뜨 · 도트 시간 배지',
    tagline: '파스텔하늘 박스 + 갈무리 도트 + 하늘 테두리',
    emoji: '🕒',
    style: {
      color: '#FFFFFF', accent: '#CBFAFB', strokeColor: '#3FAEC2', strokeWidth: 0.06,
      shadow: 0, boxColor: '#CBFAFB', boxOpacity: 1, boxRadius: 0.05,
      boxPadX: 0.52, boxPadY: 0.3, boxShape: 'rect', boxTail: 'none',
      wobble: 0, highlightScale: 1, font: 'galmuri', weight: 'regular',
    },
  },
  {
    id: 'ohtteu-burgundy-box',
    name: '오뜨 · 버건디 박스',
    tagline: '버건디 네모 박스 + 스카이 명조',
    emoji: '🍷',
    style: {
      color: '#D0F1FF', accent: '#D0F1FF', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxColor: '#D2386C', boxOpacity: 1, boxRadius: 0,
      boxPadX: 0.62, boxPadY: 0.34, boxShape: 'rect', boxTail: 'none',
      wobble: 0, highlightScale: 1, font: 'maruburi', weight: 'regular',
    },
  },
  {
    id: 'ohtteu-magenta-outline',
    name: '오뜨 · 마젠타 네온',
    tagline: '마젠타 채우기 + 검정 외곽선',
    emoji: '🩷',
    style: {
      color: '#FF01B4', accent: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.14,
      shadow: 0, boxOpacity: 0, wobble: 0, highlightScale: 1.08,
      font: 'gmarket', weight: 'bold',
    },
  },
  {
    id: 'ohtteu-ballet-pastel',
    name: '오뜨 · 발레코어 파스텔',
    tagline: '줄마다 더스티핑크·라임 박스',
    emoji: '🩰',
    style: {
      color: '#6C6C6A', accent: '#FFC2DA', strokeWidth: 0, strokeColor: '#000000',
      shadow: 0, boxOpacity: 1, boxColor: '#E6CAD5', boxPadX: 0.34, boxPadY: 0.26,
      lineColors: ['#5C5C5A', '#5F5C46'], lineBox: 'per-line',
      lineBoxColors: ['#E6CAD5', '#C2FFA6'], lineBoxRadius: 0.14,
      wobble: 0, highlightScale: 1, font: 'pretendard', weight: 'bold',
    },
  },
];

/**
 * 컬러 조합 칩 — 2026-11-27 @taptap_mkt 폰트 카드(슬라이드 10장)의
 * 글자색/배경색 조합을 그대로 옮겼다. 직접 배포 파일이 없는 폰트는
 * 가장 가까운 번들 폰트로 대체하고 이름에 원래 폰트를 남긴다.
 * 원본: downloads/ig_Df4I0_ZsvVv/slide_01.png ~ slide_10.png
 */
export interface ColorChipDef {
  id: string;
  name: string;
  font: string;
  weight: string;
  color: string;
  background: string;
  /** 원본 폰트를 그대로 쓸 수 없어 대체한 경우 그 폰트명 */
  substitutedFrom?: string;
}

export const COLOR_CHIPS: ColorChipDef[] = [
  { id: 'tap-chosungulim', name: '조선굴림체 · 흐린 흰색', font: 'chosungulim', weight: 'regular', color: '#FEFEFF', background: '#00080D' },
  { id: 'tap-ggwak', name: '예모먼트 꽉꽉체 · 스카이', font: 'bagel', weight: 'regular', color: '#98CFE0', background: '#2B2B2E', substitutedFrom: '예모먼트 꽉꽉체' },
  { id: 'tap-kkubulim', name: '배민 꾸부림 · 검정', font: 'nanumpen', weight: 'regular', color: '#1E1E1E', background: '#FBFBFA', substitutedFrom: '배달의민족 꾸부림' },
  { id: 'tap-wild', name: '와일드깍 · 형광노랑', font: 'gaegu', weight: 'bold', color: '#1E1E1E', background: '#FAED27', substitutedFrom: '와일드깍' },
  { id: 'tap-parkdahyun', name: '온글잎 박다현체 · 핑크', font: 'jua', weight: 'regular', color: '#FFCCE6', background: '#5B5B5B', substitutedFrom: '온글잎 박다현체' },
  { id: 'tap-galmuri', name: '갈무리11 · 먹색', font: 'galmuri', weight: 'regular', color: '#4C4E4D', background: '#C0C0C0' },
  { id: 'tap-paperlogy', name: '페이퍼로지 · 먹색', font: 'paperlogy', weight: 'regular', color: '#4C4E4D', background: '#F6F7FA' },
  { id: 'tap-meongi', name: 'Cafe24 명이 · 크림', font: 'cafe24', weight: 'regular', color: '#FAFAFA', background: '#2D2523', substitutedFrom: 'Cafe24 Meongi' },
];

export function applyPreset(style: SubtitleStyle, preset: SubtitleStyle['preset']): SubtitleStyle {
  const def = PRESETS.find((p) => p.id === preset);
  if (!def) return { ...style, preset };
  return { ...style, ...def.style, preset };
}

export const DEFAULT_MASKS: MaskState = {
  enabled: true,
  mode: 'blur',
  shape: 'ellipse',
  strength: 60,
  pad: 0.18,
  tracks: [],
  manual: [],
};

export const ASPECTS: { id: EditSpec['aspect']; name: string; hint: string }[] = [
  { id: 'original', name: '원본', hint: '원본 비율 그대로' },
  { id: '9:16', name: '9:16', hint: '릴스·숏츠·틱톡' },
  { id: '1:1', name: '1:1', hint: '피드 정사각' },
  { id: '16:9', name: '16:9', hint: '유튜브 가로' },
  { id: '4:5', name: '4:5', hint: '인스타 세로 피드' },
  { id: '3:4', name: '3:4', hint: '인스타 피드(카드뉴스)' },
];

/** 오버레이 위젯 기본값 — 모두 꺼진 상태로 시작한다. */
export const DEFAULT_OVERLAYS: OverlayState = {
  viewfinder: {
    enabled: false,
    topLeft: 'Auto · HDR Off',
    topRight: '4K',
    bottomLabels: 'VIDEO|PHOTO|SQUARE|PANO',
    color: '#FFFFFF',
    opacity: 0.9,
    bandOpacity: 0.35,
  },
  dateCard: {
    enabled: false,
    eyebrow: 'view of today',
    weekday: 'SUN',
    day: '22',
    monthYear: 'NOV 2026',
    x: 0.5,
    y: 0.3,
    scale: 1,
    rotation: 0,
  },
  placeCard: {
    enabled: false,
    title: '교토 여행',
    rating: 4.5,
    reviews: '63,602',
    duration: '1시간 35분',
    status: '영업 중 · 오후 10:00에 영업 종료',
    x: 0.5,
    y: 0.74,
    scale: 1,
    accent: '#2BB7A8',
  },
  browserFrame: {
    enabled: false,
    url: 'modoovi.cut',
    tone: 'light',
    radius: 0.045,
    opacity: 1,
  },
  pixelFrame: {
    enabled: false,
    color: '#1A1A1A',
    thickness: 0.022,
    dots: true,
  },
  progressBar: {
    enabled: false,
    color: '#00F5D4',
    track: 'rgba(17,17,17,0.32)',
    thickness: 0.016,
    border: true,
    label: 'none',
  },
};

/** 사진 스티커 기본값 */
export const STICKER_FRAMES: { id: ImageSticker['frame']; name: string; hint: string }[] = [
  { id: 'dashed', name: '점선 흰 테두리', hint: '레퍼런스의 점선 박스' },
  { id: 'polaroid', name: '폴라로이드', hint: '흰 종이 프레임' },
  { id: 'rounded', name: '둥근 모서리', hint: '부드러운 라운드' },
  { id: 'none', name: '테두리 없음', hint: '사진만' },
];

export const STICKER_WIDTHS = { min: 0.12, max: 0.72 } as const;

export function newSticker(
  id: string,
  name: string,
  src: string,
  index = 0,
): ImageSticker {
  // 여러 장이면 서로 겹치지 않게 계단식으로 놓는다.
  const offset = (index % 3) * 0.1;
  return {
    id,
    name,
    src,
    x: 0.27 + offset,
    y: 0.27 + offset,
    width: 0.3,
    rotation: index % 2 === 0 ? -3 : 3,
    frame: 'dashed',
    frameColor: '#FFFFFF',
    opacity: 1,
    start: null,
    end: null,
    enabled: true,
  };
}

export function buildSpec(
  trim: { start: number; end: number },
  aspect: EditSpec['aspect'],
  subtitles: SubtitleState,
  masks: MaskState,
  hook: HookTitle,
  stickers: ImageSticker[] = [],
  overlays: OverlayState = DEFAULT_OVERLAYS,
): EditSpec {
  return {
    trim: { start: trim.start, end: trim.end },
    aspect,
    subtitles: {
      enabled: subtitles.enabled,
      cues: subtitles.cues,
      style: subtitles.style,
    },
    hook,
    stickers,
    overlays,
    masks: {
      enabled: masks.enabled,
      mode: masks.mode,
      shape: masks.shape,
      strength: masks.strength,
      pad: masks.pad,
      tracks: masks.tracks,
      manual: masks.manual,
    },
  };
}

/** 데모/테스트용 큐 */
export function sampleCues(duration: number): Cue[] {
  const texts = ['오늘은 릴스 자막 만들기', '지글지글 명조 감성 어때?', '이렇게 딱 맞춰'];
  const span = Math.max(1.5, Math.min(duration, 9) / texts.length);
  return texts.map((text, i) => {
    const start = 0.2 + i * span;
    const words = text.split(' ').map((w, k, arr) => {
      const d = (span - 0.2) / arr.length;
      return { text: w, start: start + k * d, end: start + (k + 1) * d };
    });
    return {
      id: `demo-${i + 1}`,
      start,
      end: Math.min(duration - 0.05, start + span - 0.15),
      text,
      words,
    };
  });
}

/* ---------------------------------------------------------------- 카드뉴스 자막 프리셋
 *
 * 카드뉴스 스튜디오의 `captions.ts` 에서 프리셋 목록만 이곳으로 옮겼다.
 * 실제 스타일 적용(카드 배경 밝기에 따른 글자색 선택 등)은 카드뉴스 모드가
 * 맡고, 이름·순서·설명은 여기 한 곳에서 관리한다. 모두비 컷의 `cut-bubble`·
 * `hollow-3d`·`glow-soft` 와 같은 디자인 계보다.
 */

export type CaptionPresetId =
  | 'neon-outline'
  | 'label-box'
  | 'jeju-3d'
  | 'clean'
  | 'bubble'
  | 'neon-purple'
  | 'hollow-3d'
  | 'tilt-pop'
  | 'glow-soft'
  /** 오뜨 캡컷 자막 세트(2026-12-16) */
  | 'ohtteu-y2k'
  | 'ohtteu-dot'
  | 'ohtteu-tokyo'
  | 'ohtteu-burgundy'
  | 'ohtteu-neon-pink'
  | 'ohtteu-ballet';

export interface CaptionPreset {
  id: CaptionPresetId;
  emoji: string;
  label: string;
  desc: string;
}

export const CAPTION_PRESETS: CaptionPreset[] = [
  {
    id: 'neon-outline',
    emoji: '🟢',
    label: '망원동 네온 아웃라인',
    desc: '두꺼운 검정 외곽선 + 네온 라임 글자, 기울인 형광펜 태그',
  },
  {
    id: 'label-box',
    emoji: '🏷️',
    label: '화이트 라벨 박스',
    desc: '상단 흰색 캡슐 라벨 + 형광펜 강조 포인트',
  },
  {
    id: 'jeju-3d',
    emoji: '🏝️',
    label: '제주 3D 입체 타이틀',
    desc: '두꺼운 외곽선 + 깊은 그림자로 글자를 띄우기',
  },
  {
    id: 'clean',
    emoji: '🤍',
    label: '클린 자막',
    desc: '외곽선 없이 은은한 그림자만, 가장 담백한 자막',
  },
  {
    id: 'bubble',
    emoji: '💬',
    label: '말풍선 자막',
    desc: '꼬리 달린 말풍선 태그 + 본문은 말풍선 카드로',
  },
  {
    id: 'neon-purple',
    emoji: '🟣',
    label: '보라 네온 아웃라인',
    desc: '레시피 01 — 보라 글자 + 두꺼운 검정 외곽선, 초록 형광펜 태그',
  },
  {
    id: 'hollow-3d',
    emoji: '🫧',
    label: '제주 빈속 3D',
    desc: '레시피 02 — 속을 비운 글자에 흰 외곽선, 사진 위에서 시원하게',
  },
  {
    id: 'tilt-pop',
    emoji: '🌀',
    label: '기울인 팝 자막',
    desc: '레시피 03·04 — 글자를 비스듬히 돌리고 외곽선으로 띄우기',
  },
  {
    id: 'glow-soft',
    emoji: '✨',
    label: '네온 글로우',
    desc: '레시피 05 — 외곽선 없이 번지는 빛그림자만',
  },
  // ---------------------------------------------------------------- 오뜨 캡컷 자막 세트
  // 2026-12-16 드라이브 `[오뜨] 캡컷 자막 세트 공유` 6종을 카드뉴스 한 장에도 입힌다.
  {
    id: 'ohtteu-y2k',
    emoji: '🛼',
    label: '오뜨 · 로컬 산책 Y2K',
    desc: '굵은 라벤더 외곽선 제목 + 기울인 라임 라벨',
  },
  {
    id: 'ohtteu-dot',
    emoji: '☕',
    label: '오뜨 · 느좋 카페 도트',
    desc: '크림레몬 제목 + 파스텔하늘 도트 배지',
  },
  {
    id: 'ohtteu-tokyo',
    emoji: '✈️',
    label: '오뜨 · 도쿄 이모지',
    desc: '형광레몬 제목 + 회전한 흰 원 이모지',
  },
  {
    id: 'ohtteu-burgundy',
    emoji: '🍷',
    label: '오뜨 · 키치 명조',
    desc: '흰 명조 제목 + 버건디 박스 태그 + 핑크 그림자',
  },
  {
    id: 'ohtteu-neon-pink',
    emoji: '🛍️',
    label: '오뜨 · 네온핑크',
    desc: '마젠타 외곽선 제목 + 흰 라벨 태그',
  },
  {
    id: 'ohtteu-ballet',
    emoji: '🩰',
    label: '오뜨 · 발레코어',
    desc: '더스티핑크·라임 파스텔 바 + 스카이 포인트',
  },
];

export function captionPreset(id: CaptionPresetId): CaptionPreset {
  return CAPTION_PRESETS.find((p) => p.id === id) ?? CAPTION_PRESETS[0];
}

/**
 * 자막 스타일 칩 순서 — 가장 최근에 옮긴 오뜨 자막을 맨 앞에, 그 뒤에 크로플·기존 프리셋을
 * 그대로 둔다(자막 시트의 그리드가 이 순서를 쓴다).
 */
export const SUBTITLE_PRESET_ORDER: PresetDef[] = [
  ...PRESETS.filter((p) => p.id.startsWith('ohtteu-')),
  ...PRESETS.filter((p) => p.id.startsWith('crop-')),
  ...PRESETS.filter((p) => !p.id.startsWith('crop-') && !p.id.startsWith('ohtteu-')),
];

/** 후킹 타이틀 칩 순서 — 오뜨 타이틀을 먼저, 그 다음 크로플 라벨 */
export const HOOK_PRESET_ORDER: HookPresetDef[] = [
  ...HOOK_PRESETS.filter((p) => p.id.startsWith('ohtteu-')),
  ...HOOK_PRESETS.filter((p) => p.id.startsWith('crop-')),
  ...HOOK_PRESETS.filter((p) => !p.id.startsWith('crop-') && !p.id.startsWith('ohtteu-')),
];

/** 두 모드가 함께 쓰는 타이틀·자막 프리셋 전체 목록(이름만). */
export function allTitlePresetNames(): Array<{ id: string; name: string }> {
  return [
    ...HOOK_PRESETS.map((p) => ({ id: p.id, name: p.name })),
    ...PRESETS.map((p) => ({ id: p.id, name: p.name })),
    ...CAPTION_PRESETS.map((p) => ({ id: p.id, name: p.label })),
  ];
}
