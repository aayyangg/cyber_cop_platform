import { useEffect, useRef } from 'react';
import {
  Activity,
  Clock,
  MapPin,
  X,
  PhoneCall,
  Globe,
  Banknote,
  ArrowLeftRight,
} from 'lucide-react';
import {
  NODE_META,
  type ActivityEvent,
  type PlaybackSpeed,
} from '../data/mockPoints';

interface ActivityTimelinePanelProps {
  isOpen: boolean;
  onClose: () => void;
  events: ActivityEvent[];
  totalCount: number;
  currentHour: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  stepDurationMs: number;
  animatingIds: ReadonlySet<string>;
  selectedPointId: string;
  onSelectPoint: (pointId: string) => void;
}

const ACTION_STYLE: Record<
  string,
  { badgeBg: string; badgeText: string; Icon: typeof PhoneCall }
> = {
  통화: { badgeBg: 'bg-blue-50', badgeText: 'text-blue-700', Icon: PhoneCall },
  접속: { badgeBg: 'bg-slate-100', badgeText: 'text-slate-700', Icon: Globe },
  인출: { badgeBg: 'bg-red-50', badgeText: 'text-red-700', Icon: Banknote },
  이체: { badgeBg: 'bg-amber-50', badgeText: 'text-amber-700', Icon: ArrowLeftRight },
};

export function ActivityTimelinePanel({
  isOpen,
  onClose,
  events,
  totalCount,
  currentHour,
  isPlaying,
  playbackSpeed,
  stepDurationMs,
  animatingIds,
  selectedPointId,
  onSelectPoint,
}: ActivityTimelinePanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef<number>(events.length);

  // 새로운 행위 정보가 추가되거나 패널이 열릴 때 자동 스크롤
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !isOpen) {
      prevCountRef.current = events.length;
      return;
    }

    if (events.length !== prevCountRef.current) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: isPlaying ? 'smooth' : 'auto',
      });
      prevCountRef.current = events.length;
    }
  }, [events.length, isOpen, isPlaying]);

  useEffect(() => {
    if (!isOpen) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
  }, [isOpen]);

  const fadeDurationMs = Math.max(160, Math.min(550, Math.round(stepDurationMs * 0.6)));
  const currentHourEvents = events.filter((ev) => ev.hour === currentHour);
  const latestCurrentId =
    currentHourEvents.length > 0
      ? currentHourEvents[currentHourEvents.length - 1].id
      : null;

  return (
    <aside
      aria-label="실시간 행위 정보 패널"
      aria-hidden={!isOpen}
      className={`absolute right-0 top-0 bottom-0 z-30 flex w-[310px] flex-col border-l border-[#DCE2EC] bg-white shadow-lg transition-transform duration-300 ease-out lg:w-[340px] ${
        isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
      }`}
    >
      {/* 헤더 */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-4 w-4 shrink-0 text-[#062864]" />
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[#111827] truncate">
              실시간 행위 정보
            </h2>
            <p className="text-[11px] text-[#6B7280] truncate">
              타임랩스 연동 · 시간순 누적 표시
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-0.5 rounded px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-100 hover:text-gray-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40"
          title="행위 정보 패널 닫기"
        >
          <X className="h-3.5 w-3.5" />
          닫기
        </button>
      </div>

      {/* 동기화 요약 바 */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#4B5563]">
        <div className="flex items-center gap-1.5 font-semibold text-[#062864] tabular-nums whitespace-nowrap">
          <Clock className="h-3.5 w-3.5" />
          <span>{String(currentHour).padStart(2, '0')}:00</span>
          <span aria-hidden="true" className="text-gray-300">
            ·
          </span>
          <span className="font-medium text-[#374151]">
            누적 {events.length}/{totalCount}건
          </span>
        </div>
        <div className="flex items-center gap-1.5 tabular-nums whitespace-nowrap">
          <span className="font-mono text-[#4B5563]">{playbackSpeed}x</span>
          <span aria-hidden="true" className="text-gray-300">
            ·
          </span>
          <span className={isPlaying ? 'font-semibold text-[#062864]' : 'text-[#6B7280]'}>
            {isPlaying ? '재생 중' : '일시정지'}
          </span>
        </div>
      </div>

      {/* 시간순 행위 로그 리스트 */}
      <div
        ref={scrollContainerRef}
        className="flex-1 space-y-2.5 overflow-y-auto p-4"
      >
        {events.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-md border border-dashed border-[#DCE2EC] bg-[#F8FAFC] p-6 text-center text-xs text-[#6B7280]">
            <Clock className="mb-2 h-5 w-5 text-gray-400" />
            <p className="font-medium text-[#374151]">표시할 행위 정보가 없습니다.</p>
            <p className="mt-1 text-[11px]">
              레이어 필터를 켜거나 기준 시각을 이동해 주세요.
            </p>
          </div>
        ) : (
          events.map((ev) => {
            const actionStyle = ACTION_STYLE[ev.type] || ACTION_STYLE['접속'];
            const ActionIcon = actionStyle.Icon;
            const nodeMeta = NODE_META[ev.pointType];
            const isCurrentHour = ev.hour === currentHour;
            const isLatestCurrent = ev.id === latestCurrentId;
            const isSelectedPoint = ev.pointId === selectedPointId;
            const shouldAnimate = animatingIds.has(ev.id);

            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectPoint(ev.pointId)}
                style={
                  shouldAnimate
                    ? {
                        animationDuration: `${fadeDurationMs}ms`,
                        animationPlayState: isPlaying ? 'running' : 'paused',
                      }
                    : undefined
                }
                className={`w-full rounded-md border p-3 text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                  shouldAnimate ? 'animate-activity-in' : ''
                } ${
                  isCurrentHour
                    ? 'border-[#062864] bg-[#EEF3FB]/70 ring-1 ring-[#062864]/15 shadow-sm'
                    : isSelectedPoint
                      ? 'border-[#94A3B8] bg-white hover:border-[#062864]/50'
                      : 'border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                {/* 발생 시간 · 행위 유형 · 금액 */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-bold text-[#062864] tabular-nums">
                      {ev.time}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${actionStyle.badgeBg} ${actionStyle.badgeText}`}
                    >
                      <ActionIcon className="h-2.5 w-2.5" />
                      {ev.type}
                    </span>
                    {isLatestCurrent && (
                      <span className="text-[10px] font-semibold text-[#062864] whitespace-nowrap">
                        현재
                      </span>
                    )}
                  </div>
                  {ev.amount && (
                    <span className="font-mono text-[11px] font-bold text-red-600 tabular-nums whitespace-nowrap shrink-0">
                      {ev.amount}
                    </span>
                  )}
                </div>

                {/* 행위 대상 */}
                <div className="mt-1.5 font-semibold text-[#111827]">{ev.target}</div>

                {/* 위치 */}
                <div className="mt-1 flex items-center gap-1 text-[11px] text-[#4B5563]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: nodeMeta.color }}
                  />
                  <MapPin className="h-3 w-3 shrink-0 text-gray-400" />
                  <span className="truncate font-medium text-[#374151]">{ev.pointName}</span>
                  <span aria-hidden="true" className="text-gray-300">
                    ·
                  </span>
                  <span className="truncate text-[#6B7280]">{ev.region}</span>
                </div>

                {/* 상세 정보 */}
                <div className="mt-1 text-[11px] leading-relaxed text-[#6B7280]">{ev.note}</div>
              </button>
            );
          })
        )}

        {/* 현재 시간대에 신규 행위가 없을 때의 안내 */}
        {events.length > 0 && currentHourEvents.length === 0 && (
          <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-center text-[11px] text-[#6B7280] tabular-nums">
            {String(currentHour).padStart(2, '0')}:00 기준 신규 행위 없음 (이전 내역 누적 표시)
          </div>
        )}
      </div>
    </aside>
  );
}
