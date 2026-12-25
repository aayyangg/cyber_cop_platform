import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Minus,
  Plus,
  Crosshair,
  History,
  Scissors,
  Video,
  Square,
  X,
} from 'lucide-react';
import type { CallRecord, SpeedUnit, TimelapseRange } from '../types/callRecord';
import {
  buildDensityBuckets,
  formatKoreanClock,
  formatKoreanDateWithDay,
} from '../utils/callDataParser';

interface TimelapseDockProps {
  records: CallRecord[];
  scopedRecords?: CallRecord[];
  minMs: number;
  maxMs: number;
  range: TimelapseRange | null;
  isFilterSynced?: boolean;
  currentTimeMs: number;
  isPlaying: boolean;
  isAllPeriod: boolean;
  visibleCount: number;
  totalScopedCount: number;
  speedValue: number;
  speedUnit: SpeedUnit;
  cameraFollow: boolean;
  isRecording: boolean;
  recordProgress: number;
  rightDrawerOpen: boolean;
  rightDrawerWidth: number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeMs: number) => void;
  onShowAllPeriod: () => void;
  onRangeChange: (next: TimelapseRange | null) => void;
  onSpeedValueChange: (val: number) => void;
  onSpeedUnitChange: (unit: SpeedUnit) => void;
  onToggleCameraFollow: () => void;
  onToggleRecordVideo: () => void;
}

const SPEED_UNITS: { id: SpeedUnit; label: string }[] = [
  { id: 'sec', label: '초' },
  { id: 'min', label: '분' },
  { id: 'hour', label: '시간' },
];

export const TimelapseDock: React.FC<TimelapseDockProps> = ({
  records,
  scopedRecords,
  minMs,
  maxMs,
  range,
  isFilterSynced = false,
  currentTimeMs,
  isPlaying,
  isAllPeriod,
  visibleCount,
  totalScopedCount,
  speedValue,
  speedUnit,
  cameraFollow,
  isRecording,
  recordProgress,
  rightDrawerOpen,
  rightDrawerWidth,
  onTogglePlay,
  onRestart,
  onSeek,
  onShowAllPeriod,
  onRangeChange,
  onSpeedValueChange,
  onSpeedUnitChange,
  onToggleCameraFollow,
  onToggleRecordVideo,
}) => {
  const [rangeEditMode, setRangeEditMode] = useState(false);

  const buckets = useMemo(
    () => buildDensityBuckets(records, minMs, maxMs, 56),
    [records, minMs, maxMs],
  );

  const activeRecords = scopedRecords ?? records;
  const scopedBuckets = useMemo(
    () => buildDensityBuckets(activeRecords, minMs, maxMs, 56),
    [activeRecords, minMs, maxMs],
  );

  const fullSpan = Math.max(1, maxMs - minMs);
  const effectiveMinMs = range ? Math.max(minMs, Math.min(range.startMs, maxMs)) : minMs;
  const effectiveMaxMs = range ? Math.max(effectiveMinMs, Math.min(range.endMs, maxMs)) : maxMs;
  const effectiveSpan = Math.max(1, effectiveMaxMs - effectiveMinMs);

  const rangeStartPct = Math.max(0, Math.min(100, ((effectiveMinMs - minMs) / fullSpan) * 100));
  const rangeEndPct = Math.max(
    rangeStartPct,
    Math.min(100, ((effectiveMaxMs - minMs) / fullSpan) * 100),
  );

  const displayTimeMs = isAllPeriod
    ? effectiveMaxMs
    : Math.min(effectiveMaxMs, Math.max(effectiveMinMs, currentTimeMs));
  const progress = isAllPeriod
    ? 1
    : Math.min(1, Math.max(0, (displayTimeMs - effectiveMinMs) / effectiveSpan));

  const dateLabel = totalScopedCount > 0 ? formatKoreanDateWithDay(displayTimeMs) : '-';
  const clockLabel = totalScopedCount > 0 ? formatKoreanClock(displayTimeMs) : '--:--:--';

  const handleToggleRangeMode = () => {
    if (!rangeEditMode && !range && records.length > 0) {
      // Pre-populate handles subtly to full bounds so user immediately drags either end
      onRangeChange({ startMs: minMs, endMs: maxMs });
    }
    setRangeEditMode((prev) => !prev);
  };

  const rightOffset = rightDrawerOpen ? rightDrawerWidth : 0;

  return (
    <div
      className="pointer-events-none absolute bottom-4 left-0 z-30 flex justify-center px-3 transition-[right] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
      style={{ right: rightOffset > 0 ? `min(${rightOffset}px, 100vw)` : 0 }}
    >
      <section
        aria-label="타임랩스 재생 제어"
        className="pointer-events-auto flex w-full max-w-[740px] flex-col gap-2 rounded-[8px] border border-[#d1d4da] bg-white/95 px-4 py-3 shadow-[0_8px_28px_rgba(6,40,100,0.14)] backdrop-blur-md"
      >
        {/* Top Row: Play Controls + Live Clock + Speed + Range + Video Export */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={totalScopedCount === 0 || isRecording}
              className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[5px] px-3.5 text-[12.5px] font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                isPlaying
                  ? 'bg-[#c2410c] text-white hover:bg-[#9a3412]'
                  : 'bg-[#062864] text-white hover:bg-[#0a3a8f]'
              }`}
              aria-label={isPlaying ? '타임랩스 일시정지' : '타임랩스 시간순 재생'}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  일시정지
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  시간순 재생
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRestart}
              disabled={totalScopedCount === 0 || isRecording}
              title="구간 처음 시점으로 되감기"
              aria-label="구간 처음 시점으로 되감기"
              className="flex h-9 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-[#d1d4da] bg-white text-[#475569] transition-colors hover:border-[#94a3b8] hover:text-[#062864] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <div className="h-6 w-px shrink-0 bg-[#e5e7eb]" aria-hidden="true" />

            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 font-mono text-[12.5px] font-semibold tabular-nums text-[#062864]">
                <span className="whitespace-nowrap">{dateLabel}</span>
                <span className="whitespace-nowrap text-[#246beb]">{clockLabel}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] tabular-nums text-[#5a6270]">
                <span className="whitespace-nowrap">
                  누적 <strong className="font-semibold text-[#1f242d]">{visibleCount}</strong> /{' '}
                  {totalScopedCount}건
                </span>
                <span aria-hidden="true" className="text-[#cbd2dd]">·</span>
                <span className="whitespace-nowrap">
                  {isRecording
                    ? `비디오 녹화 ${Math.round(recordProgress * 100)}%`
                    : range
                      ? isFilterSynced
                        ? '필터 구간 연동 중'
                        : '선택 구간 적용 중'
                      : isAllPeriod
                        ? '전체 기간 표시'
                        : isPlaying
                          ? '실시간 재생 중'
                          : '구간 정지'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {/* Speed stepper */}
            <div className="flex items-center rounded-[5px] border border-[#d1d4da] bg-[#f8fafc]">
              <button
                type="button"
                onClick={() => onSpeedValueChange(Math.max(1, speedValue - 1))}
                aria-label="배속 감소"
                className="flex h-7 w-5.5 cursor-pointer items-center justify-center border-0 bg-transparent text-[#475569] hover:text-[#062864]"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-4.5 text-center font-mono text-[11.5px] font-semibold tabular-nums text-[#1f242d]">
                {speedValue}
              </span>
              <button
                type="button"
                onClick={() => onSpeedValueChange(Math.min(9, speedValue + 1))}
                aria-label="배속 증가"
                className="flex h-7 w-5.5 cursor-pointer items-center justify-center border-0 bg-transparent text-[#475569] hover:text-[#062864]"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>

            {/* Unit buttons */}
            <div
              className="flex overflow-hidden rounded-[5px] border border-[#d1d4da] bg-white"
              role="group"
              aria-label="재생 시간 단위"
            >
              {SPEED_UNITS.map((unit) => {
                const active = speedUnit === unit.id;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => onSpeedUnitChange(unit.id)}
                    className={`h-7 cursor-pointer border-0 border-r border-[#e5e7eb] px-2 text-[11px] font-medium transition-colors last:border-r-0 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#062864] text-white'
                        : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {unit.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleRangeMode}
              disabled={records.length === 0}
              aria-pressed={rangeEditMode}
              title="타임랩스 재생·지도 표시 구간 설정"
              className={`flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] border px-2 text-[11px] font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                rangeEditMode || range
                  ? 'border-[#062864] bg-[#eef4fc] text-[#003478]'
                  : 'border-[#d1d4da] bg-white text-[#5a6270] hover:bg-[#f1f5f9]'
              }`}
            >
              <Scissors className="h-3 w-3" />
              구간 설정
            </button>

            <button
              type="button"
              onClick={onToggleCameraFollow}
              title="활성 발신 위치로 지도 자동 이동"
              aria-pressed={cameraFollow}
              className={`flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] border px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                cameraFollow
                  ? 'border-[#246beb] bg-[#eef4fc] text-[#003478]'
                  : 'border-[#d1d4da] bg-white text-[#5a6270] hover:bg-[#f1f5f9]'
              }`}
            >
              <Crosshair className="h-3 w-3" />
              카메라
            </button>

            <button
              type="button"
              onClick={onShowAllPeriod}
              title="전체 기간 통화 내역 한 번에 보기"
              className={`flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] border px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isAllPeriod && !range
                  ? 'border-[#062864] bg-[#062864] text-white'
                  : 'border-[#d1d4da] bg-white text-[#475569] hover:bg-[#f1f5f9]'
              }`}
            >
              <History className="h-3 w-3" />
              전체 기간
            </button>

            <button
              type="button"
              onClick={onToggleRecordVideo}
              disabled={totalScopedCount === 0}
              title="현재 필터/구간 타임랩스 애니메이션을 WebM 비디오로 저장"
              className={`flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                isRecording
                  ? 'border-[#c2410c] bg-[#c2410c] text-white hover:bg-[#9a3412]'
                  : 'border-[#062864] bg-white text-[#062864] hover:bg-[#eef4fc]'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-2.5 w-2.5 fill-current" />
                  중지 ({Math.round(recordProgress * 100)}%)
                </>
              ) : (
                <>
                  <Video className="h-3.5 w-3.5" />
                  비디오 저장
                </>
              )}
            </button>
          </div>
        </div>

        {/* Active Range Readout Row (when range mode or range lock active) */}
        {(rangeEditMode || range) && records.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#c6d6eb] bg-[#eef4fc]/70 px-2.5 py-1 text-[11px] text-[#003478]">
            <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
              <span className="font-sans font-semibold">
                {isFilterSynced ? '필터 연동 구간' : '구간'}
              </span>
              <span>
                {formatKoreanDateWithDay(effectiveMinMs)} {formatKoreanClock(effectiveMinMs, false)}
              </span>
              <span className="text-[#64748b]">~</span>
              <span>
                {formatKoreanDateWithDay(effectiveMaxMs)} {formatKoreanClock(effectiveMaxMs, false)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onRangeChange(null);
                setRangeEditMode(false);
              }}
              className="flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-[10.5px] font-semibold text-[#475569] hover:text-[#b91c1c]"
            >
              <X className="h-3 w-3" />
              구간 해제
            </button>
          </div>
        )}

        {/* Bottom Row: Density Histogram + Range Overlay / Playback Scrubber */}
        <div className="relative flex flex-col gap-1">
          {/* Histogram bars */}
          <div
            className="relative flex h-[24px] w-full items-end gap-[2px] px-[6px]"
            aria-hidden="true"
          >
            {buckets.map((intensity, i) => {
              const barRatio = (i + 0.5) / buckets.length;
              const barMs = minMs + barRatio * fullSpan;
              const inSelectedRange = barMs >= effectiveMinMs - 1 && barMs <= effectiveMaxMs + 1;
              const passed = barMs <= displayTimeMs;
              const scopedIntensity = scopedBuckets[i] ?? 0;
              const hasFullActivity = intensity > 0;
              const hasScopedActivity = scopedIntensity > 0;
              const fullHeightPct = hasFullActivity ? Math.max(22, Math.round(intensity * 100)) : 8;
              const scopedHeightPct = hasScopedActivity
                ? Math.max(22, Math.round(scopedIntensity * 100))
                : 0;

              const barColor =
                !hasFullActivity
                  ? '#ebeff5'
                  : inSelectedRange && hasScopedActivity
                    ? passed
                      ? '#246beb'
                      : '#93c5fd'
                    : '#e2e8f0';

              return (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    if (records.length > 0 && !rangeEditMode) {
                      const target = minMs + (i / Math.max(1, buckets.length - 1)) * fullSpan;
                      const clamped = Math.max(effectiveMinMs, Math.min(effectiveMaxMs, target));
                      onSeek(clamped);
                    }
                  }}
                  className="relative flex h-full flex-1 cursor-pointer items-end border-0 bg-transparent p-0"
                >
                  <span
                    className="block w-full rounded-t-[1.5px] transition-colors"
                    style={{
                      height: `${fullHeightPct}%`,
                      backgroundColor:
                        hasScopedActivity && inSelectedRange && scopedHeightPct < fullHeightPct
                          ? '#e2e8f0'
                          : barColor,
                    }}
                  />
                  {hasScopedActivity && inSelectedRange && scopedHeightPct < fullHeightPct && (
                    <span
                      className="absolute bottom-0 left-0 right-0 rounded-t-[1.5px] transition-colors"
                      style={{
                        height: `${scopedHeightPct}%`,
                        backgroundColor: passed ? '#246beb' : '#93c5fd',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Dual-Handle Range Selector OR Playback Scrubber */}
          {rangeEditMode ? (
            <div className="relative flex h-5 items-center">
              <div className="absolute left-0 right-0 top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#e2e8f0]" />
              <div
                className="absolute top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#062864]"
                style={{ left: `${rangeStartPct}%`, right: `${100 - rangeEndPct}%` }}
              />
              <input
                type="range"
                min={minMs}
                max={Math.max(minMs + 1, maxMs)}
                step={1000}
                value={effectiveMinMs}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), effectiveMaxMs);
                  onRangeChange({ startMs: val, endMs: effectiveMaxMs });
                }}
                aria-label="타임랩스 시작 구간"
                className="dual-range-input"
                style={{ zIndex: rangeStartPct > 85 ? 5 : 3 }}
              />
              <input
                type="range"
                min={minMs}
                max={Math.max(minMs + 1, maxMs)}
                step={1000}
                value={effectiveMaxMs}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), effectiveMinMs);
                  onRangeChange({ startMs: effectiveMinMs, endMs: val });
                }}
                aria-label="타임랩스 종료 구간"
                className="dual-range-input"
                style={{ zIndex: 4 }}
              />
            </div>
          ) : (
            <div className="relative flex h-4 items-center">
              <input
                type="range"
                min={effectiveMinMs}
                max={Math.max(effectiveMinMs + 1, effectiveMaxMs)}
                step={1000}
                value={displayTimeMs}
                onChange={(e) => onSeek(Number(e.target.value))}
                disabled={totalScopedCount === 0 || isRecording}
                aria-label="타임랩스 시점 이동"
                className="tl-range-input"
                style={{ '--progress': progress } as React.CSSProperties}
              />
            </div>
          )}

          {/* Start / End Time Anchors */}
          {records.length > 0 && (
            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[#64748b]">
              <span>
                {formatKoreanDateWithDay(rangeEditMode ? minMs : effectiveMinMs)}{' '}
                {formatKoreanClock(rangeEditMode ? minMs : effectiveMinMs, false)}
              </span>
              <span>
                {formatKoreanDateWithDay(rangeEditMode ? maxMs : effectiveMaxMs)}{' '}
                {formatKoreanClock(rangeEditMode ? maxMs : effectiveMaxMs, false)}
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
