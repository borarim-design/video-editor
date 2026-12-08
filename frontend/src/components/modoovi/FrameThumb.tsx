import { useEffect, useState } from 'react';
import { requestThumbnail } from '../../engine/thumbnails';

/**
 * 로컬 영상의 한 프레임 썸네일. 같은 (소스, 시각)은 `thumbnails` 캐시가 재사용한다.
 */
export function FrameThumb({ src, time, className = '' }: { src: string; time: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!src) {
      setUrl(null);
      return;
    }
    void requestThumbnail(src, Math.max(0, time)).then((next) => {
      if (alive) setUrl(next);
    });
    return () => {
      alive = false;
    };
  }, [src, time]);

  return url ? (
    <img src={url} alt="" draggable={false} className={`object-cover ${className}`} />
  ) : (
    <span className={`block animate-pulseSoft bg-studio-700/60 ${className}`} aria-hidden />
  );
}
