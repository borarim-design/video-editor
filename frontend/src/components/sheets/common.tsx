import type { ReactNode } from 'react';

export function SheetShell({
  title,
  onClose,
  children,
  right,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div
      data-testid="sheet"
      className="flex min-h-0 flex-1 flex-col border-t border-studio-700/80 bg-studio-850/95 backdrop-blur"
    >
      <div className="mx-auto flex w-full max-w-[640px] shrink-0 items-center gap-2 px-3 py-1.5">
        <h2 className="text-[12px] font-bold text-studio-100">{title}</h2>
        {right}
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="ml-auto grid h-6 w-6 place-items-center rounded-full border border-studio-600 text-[11px] text-studio-300"
        >
          ✕
        </button>
      </div>
      {/* 시트 본문만 안에서 스크롤된다 — 위쪽 프리뷰는 고정. */}
      <div className="mx-auto min-h-0 w-full max-w-[640px] flex-1 space-y-2.5 overflow-y-auto px-3 pb-3 scroll-thin">
        {children}
      </div>
    </div>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-studio-400">{children}</span>;
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
  cols,
  scroll,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  cols?: number;
  /** 한 줄 가로 스크롤 칩 — 키보드가 올라와도 시트가 길어지지 않는다 */
  scroll?: boolean;
}) {
  return (
    <div
      className={scroll ? 'flex gap-1 overflow-x-auto pb-0.5 scroll-thin' : cols ? 'grid gap-1' : 'flex flex-wrap gap-1'}
      style={!scroll && cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` } : undefined}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`${scroll ? 'shrink-0 whitespace-nowrap' : ''} rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
            value === opt.id
              ? 'border-neon bg-neon/20 text-white'
              : 'border-studio-600 bg-studio-800/60 text-studio-300'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-[10px] font-semibold text-studio-300">
        <span>{label}</span>
      </span>
      {children}
    </label>
  );
}

export function RangeRow({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  format,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  testId?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block select-none">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-semibold text-studio-300">{label}</span>
        <span className="text-[10px] font-bold tabular-nums text-studio-100">
          {format ? format(value) : Number.isInteger(value) ? value : value.toFixed(2)}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        data-testid={testId}
        className="mt-0.5 w-full"
        style={{ ['--fill' as string]: `${pct}%` }}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 rounded-lg border border-studio-600 bg-studio-800/60 px-2 py-1">
      <span className="text-[10px] font-semibold text-studio-300">{label}</span>
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="h-6 w-10" />
    </label>
  );
}

export function ActionButton({
  children,
  onClick,
  tone = 'ghost',
  disabled,
  testId,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  testId?: string;
}) {
  const tones = {
    primary: 'bg-neon text-white',
    ghost: 'border border-studio-600 bg-studio-800/60 text-studio-200',
    danger: 'border border-red-500/50 bg-red-500/10 text-red-300',
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`rounded-lg px-2.5 py-2 text-[11px] font-bold transition active:scale-[0.98] disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}
