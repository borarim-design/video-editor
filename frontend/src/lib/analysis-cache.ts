/**
 * 원본별 분석 결과 캐시.
 *
 * 폴더를 통째로 불러오면 원본이 수십 개일 수 있으므로, 초안을 만들 때 분석한
 * 결과를 기억해 두고 대체 후보·부분 재생성에서 다시 쓴다. 키에 길이·해상도를
 * 넣어 같은 이름의 다른 파일이 섞이지 않게 한다.
 */
import { analyzeSourceFile } from '../engine/reference';
import { analyzeSourceMetrics, type SourceAnalysis } from '../engine/source-analysis';
import type { SourceDoc } from '../engine/timeline';

const cache = new Map<string, SourceAnalysis>();
const inflight = new Map<string, Promise<SourceAnalysis>>();

function keyOf(source: SourceDoc): string {
  return `${source.id}|${source.duration.toFixed(2)}|${source.width}x${source.height}|${source.sizeBytes ?? 0}`;
}

export function cachedAnalysis(source: SourceDoc): SourceAnalysis | null {
  return cache.get(keyOf(source)) ?? null;
}

export function putAnalysis(analysis: SourceAnalysis): void {
  cache.set(analysis.sourceId, analysis);
}

export async function ensureAnalysis(
  source: SourceDoc,
  onProgress?: (ratio: number) => void,
): Promise<SourceAnalysis> {
  const key = keyOf(source);
  const hit = cache.get(key);
  if (hit) return hit;
  const running = inflight.get(key);
  if (running) return running;
  const task = (async () => {
    try {
      const report = await analyzeSourceFile(source.url, onProgress);
      const analysis = analyzeSourceMetrics(source.id, report.duration || source.duration, report.metrics);
      cache.set(key, analysis);
      return analysis;
    } catch {
      const analysis = analyzeSourceMetrics(source.id, source.duration, []);
      cache.set(key, analysis);
      return analysis;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, task);
  return task;
}

export function clearAnalysisCache(): void {
  cache.clear();
  inflight.clear();
}
