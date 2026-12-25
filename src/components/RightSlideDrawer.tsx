import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  ChevronDown,
  ChevronUp,
  Download,
  MapPin,
  PhoneCall,
  Radio,
  SlidersHorizontal,
  Clock,
  ArrowRight,
  ListOrdered,
} from 'lucide-react';
import type {
  CallRecord,
  RightPanelMode,
  SpatialVisLayer,
  VisLayerType,
} from '../types/callRecord';
import {
  exportRecordsToCsv,
  formatDuration,
} from '../utils/callDataParser';

interface RightSlideDrawerProps {
  open: boolean;
  railVisible: boolean;
  width: number;
  mode: RightPanelMode;
  datasetName: string;
  allRecords: CallRecord[];
  filteredCount: number;
  activeFilterCount: number;
  visibleRecords: CallRecord[];
  latestTriggeredRecord: CallRecord | null;
  nextRecord: CallRecord | null;
  selectedCallerNumber: string | null;
  selectedRecordId: string | null;
  isPlaying: boolean;
  isAllPeriod: boolean;
  onWidthChange: (w: number) => void;
  onToggleRailTab: (mode: RightPanelMode) => void;
  onFocusRecord: (record: CallRecord) => void;
  onAddVisLayer: (layer: Omit<SpatialVisLayer, 'id' | 'visible'>) => void;
}

const VIS_TYPES: { id: VisLayerType; label: string; desc: string }[] = [
  { id: 'heatmap', label: '히트맵', desc: '통화 밀집 구역 열지도' },
  { id: 'buffer', label: '버퍼', desc: '발신 반경 영향권 원형' },
  { id: 'grid', label: '그리드밀도', desc: '격자 단위 발신 빈도' },
  { id: 'cluster', label: '클러스터링', desc: '인접 발신 건수 비례 원' },
];

const COLOR_SWATCHES = ['#246beb', '#c2410c', '#0f766e', '#6d28d9', '#be123c'];

type TypeFilter = 'all' | '지능망' | '일반전화';

export const RightSlideDrawer: React.FC<RightSlideDrawerProps> = ({
  open,
  railVisible,
  width,
  mode,
  datasetName,
  allRecords,
  filteredCount,
  activeFilterCount,
  visibleRecords,
  latestTriggeredRecord,
  nextRecord,
  selectedCallerNumber,
  selectedRecordId,
  isPlaying,
  isAllPeriod,
  onWidthChange,
  onToggleRailTab,
  onFocusRecord,
  onAddVisLayer,
}) => {
  // Real-time feed filters & dynamic card order
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const prevVisibleCountRef = useRef(0);

  // Spatial analysis form state
  const [layerType, setLayerType] = useState<VisLayerType>('heatmap');
  const [layerSerial, setLayerSerial] = useState(1);
  const [layerName, setLayerName] = useState(() => `히트맵_01`);
  const [isLayerNameCustom, setIsLayerNameCustom] = useState(false);
  const [opacity, setOpacity] = useState(72);
  const [color, setColor] = useState('#246beb');
  const [weightByDuration, setWeightByDuration] = useState(true);

  const dragStartRef = useRef<{ x: number; startW: number } | null>(null);

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragStartRef.current = { x: e.clientX, startW: width };
    const handleMove = (ev: PointerEvent) => {
      if (!dragStartRef.current) return;
      const delta = dragStartRef.current.x - ev.clientX;
      const next = Math.min(600, Math.max(360, dragStartRef.current.startW + delta));
      onWidthChange(next);
    };
    const handleUp = () => {
      dragStartRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Unique caller/callee counts
  const datasetCounts = useMemo(() => {
    const callers = new Set(allRecords.map((r) => r.callerNumber).filter(Boolean)).size;
    const callees = new Set(allRecords.map((r) => r.calleeNumber).filter(Boolean)).size;
    return { callers, callees };
  }, [allRecords]);

  // Cumulative summary stats
  const summary = useMemo(() => {
    const uniqueCallers = new Set(visibleRecords.map((r) => r.callerNumber));
    const totalDuration = visibleRecords.reduce((sum, r) => sum + r.durationSec, 0);
    const voipCount = visibleRecords.filter((r) => r.extractType === '지능망' || Boolean(r.ipAddress)).length;
    const sharedIpSet = new Set(visibleRecords.map((r) => r.ipAddress).filter(Boolean));
    return {
      count: visibleRecords.length,
      callerCount: uniqueCallers.size,
      totalDuration,
      voipCount,
      ipCount: sharedIpSet.size,
    };
  }, [visibleRecords]);

  // Map each visible record to its 1-based chronological timelapse sequence number
  const sequenceMap = useMemo(() => {
    const map = new Map<string, number>();
    const sorted = [...visibleRecords].sort((a, b) => a.timestamp - b.timestamp || a.seq - b.seq);
    sorted.forEach((rec, i) => map.set(rec.id, i + 1));
    return map;
  }, [visibleRecords]);

  // Filtered dynamic card list (defaults to chronological timelapse order: 01 → 02 → 03 ...)
  const feedRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...visibleRecords]
      .filter((r) => {
        if (typeFilter === '지능망' && r.extractType !== '지능망') return false;
        if (typeFilter === '일반전화' && r.extractType !== '일반전화') return false;
        if (!q) return true;
        return [
          r.callerNumber,
          r.calleeNumber,
          r.region,
          r.locationLabel,
          r.ipAddress,
          r.intelligentNumber,
          r.billingNumber,
          r.carrier,
          r.extractType,
          r.scope,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        sortOrder === 'asc'
          ? a.timestamp - b.timestamp || a.seq - b.seq
          : b.timestamp - a.timestamp || b.seq - a.seq,
      );
  }, [visibleRecords, typeFilter, query, sortOrder]);

  // Auto-scroll smoothly to newly arrived card during live timelapse playback
  useEffect(() => {
    if (!open || mode !== 'realtime') {
      prevVisibleCountRef.current = visibleRecords.length;
      return;
    }
    if (visibleRecords.length > prevVisibleCountRef.current && isPlaying && feedScrollRef.current) {
      feedScrollRef.current.scrollTo({
        top: sortOrder === 'asc' ? feedScrollRef.current.scrollHeight : 0,
        behavior: 'smooth',
      });
    }
    prevVisibleCountRef.current = visibleRecords.length;
  }, [visibleRecords.length, open, mode, isPlaying, sortOrder]);

  // Spotlight record: explicitly selected record > latest triggered > newest visible
  const spotlightRecord = useMemo(() => {
    if (selectedRecordId) {
      const found = visibleRecords.find((r) => r.id === selectedRecordId);
      if (found) return found;
    }
    if (selectedCallerNumber) {
      const matches = visibleRecords.filter((r) => r.callerNumber === selectedCallerNumber);
      if (matches.length > 0) return matches[matches.length - 1];
    }
    return latestTriggeredRecord ?? (visibleRecords[visibleRecords.length - 1] ?? null);
  }, [selectedRecordId, selectedCallerNumber, visibleRecords, latestTriggeredRecord]);

  const formatAutoLayerName = (type: VisLayerType, serial: number) => {
    const label = VIS_TYPES.find((t) => t.id === type)?.label ?? type;
    return `${label}_${String(serial).padStart(2, '0')}`;
  };

  const handleLayerTypeChange = (nextType: VisLayerType) => {
    setLayerType(nextType);
    if (!isLayerNameCustom) {
      setLayerName(formatAutoLayerName(nextType, layerSerial));
    }
  };

  const handleAddLayer = () => {
    const autoName = formatAutoLayerName(layerType, layerSerial);

    onAddVisLayer({
      name: layerName.trim() || autoName,
      type: layerType,
      opacity,
      color,
      weightByDuration,
      filterCaller: '',
      filterCallee: '',
      filterCarrier: '',
      filterExtractType: '',
      filterRegion: '',
    });

    const nextSerial = layerSerial + 1;
    setLayerSerial(nextSerial);
    setLayerName(formatAutoLayerName(layerType, nextSerial));
    setIsLayerNameCustom(false);
  };

  return (
    <>
      {/* Right-edge floating icon slide ON/OFF rail (공간 분석 on top, 실시간 행위 정보 below) */}
      {railVisible && (
        <div
          role="group"
          aria-label="우측 분석 패널 전환"
          className="fixed top-[120px] z-40 flex flex-col divide-y divide-[#e5e7eb] overflow-hidden rounded-[6px] border border-[#d1d4da] bg-white shadow-[0_2px_10px_rgba(6,40,100,0.14)] transition-[right] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ right: open ? `${width + 4}px` : '12px' }}
        >
          <button
            type="button"
            onClick={() => onToggleRailTab('analysis')}
            aria-label={open && mode === 'analysis' ? '공간 분석 닫기' : '공간 분석 열기'}
            aria-pressed={open && mode === 'analysis'}
            title={open && mode === 'analysis' ? '공간 분석 닫기' : '공간 분석'}
            className={`flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 transition-colors ${
              open && mode === 'analysis'
                ? 'bg-[#062864] text-white'
                : 'bg-white text-[#1f242d] hover:bg-[#eef4fc] hover:text-[#003478]'
            }`}
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => onToggleRailTab('realtime')}
            aria-label={
              open && mode === 'realtime' ? '실시간 행위 정보 닫기' : '실시간 행위 정보 열기'
            }
            aria-pressed={open && mode === 'realtime'}
            title={open && mode === 'realtime' ? '실시간 행위 정보 닫기' : '실시간 행위 정보'}
            className={`flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 transition-colors ${
              open && mode === 'realtime'
                ? 'bg-[#062864] text-white'
                : 'bg-white text-[#1f242d] hover:bg-[#eef4fc] hover:text-[#003478]'
            }`}
          >
            <Radio className="h-[18px] w-[18px]" />
          </button>
        </div>
      )}

      <aside
        aria-label={mode === 'analysis' ? '공간 분석 패널' : '실시간 행위 정보 패널'}
        aria-hidden={!open}
        className={`fixed bottom-0 right-0 top-[108px] z-40 flex max-w-[100vw] flex-col border-l border-[#d1d4da] bg-white shadow-[-6px_0_24px_rgba(6,40,100,0.12)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
        style={{ width: `${width}px` }}
      >
        {/* Left edge drag resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="패널 너비 조절"
          onPointerDown={handleResizeStart}
          className="absolute bottom-0 left-[-3px] top-0 z-10 w-[6px] cursor-ew-resize hover:bg-[#246beb]/30"
        />

        {/* Single-panel Header */}
        <div className="flex h-[46px] shrink-0 items-center justify-between border-b border-[#e5e7eb] bg-[#f8fafc] px-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#003478]">
            {mode === 'analysis' ? (
              <>
                <SlidersHorizontal className="h-4 w-4" />
                <span>공간 분석</span>
              </>
            ) : (
              <>
                <Radio className="h-4 w-4" />
                <span>실시간 행위 정보</span>
              </>
            )}
          </div>
        </div>

      {/* ================= TAB 1: REAL-TIME CALL ACTIVITY ================= */}
      {mode === 'realtime' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Search Bar pinned at the VERY TOP */}
          <div className="shrink-0 border-b border-[#e5e7eb] bg-white px-4 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94a3b8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="발신번호, 착신번호, 지역, IP 검색"
                aria-label="행위 정보 검색"
                className="h-8.5 w-full rounded-[5px] border border-[#d1d4da] bg-[#f8fafc] pl-8 pr-8 text-[12px] text-[#1f242d] outline-none placeholder:text-[#94a3b8] focus:border-[#246beb] focus:bg-white"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                  className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#94a3b8] hover:text-[#1f242d]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex overflow-hidden rounded-[5px] border border-[#d1d4da]" role="group" aria-label="통화 유형 필터">
                {(
                  [
                    { id: 'all', label: '전체' },
                    { id: '지능망', label: '지능망' },
                    { id: '일반전화', label: '일반전화' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTypeFilter(item.id)}
                    className={`cursor-pointer border-0 border-r border-[#e5e7eb] px-2.5 py-1 text-[11px] font-medium last:border-r-0 whitespace-nowrap shrink-0 transition-colors ${
                      typeFilter === item.id
                        ? 'bg-[#062864] text-white'
                        : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="flex cursor-pointer items-center gap-1 rounded-[5px] border border-[#d1d4da] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#f1f5f9] whitespace-nowrap shrink-0"
                  title="카드 정렬 순서 전환"
                >
                  <ListOrdered className="h-3 w-3 text-[#003478]" />
                  {sortOrder === 'asc' ? '시간순' : '최신순'}
                </button>
                <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-[#64748b]">
                  {feedRecords.length}/{allRecords.length}건
                </span>
              </div>
            </div>
          </div>

          {/* 4-column summary metrics strip */}
          <div className="grid shrink-0 grid-cols-4 divide-x divide-[#e5e7eb] border-b border-[#e5e7eb] bg-[#f8fafc] text-center">
            <div className="px-2 py-2">
              <div className="text-[10px] font-medium text-[#64748b]">누적 통화</div>
              <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[#062864]">
                {summary.count}
                <span className="ml-0.5 text-[10.5px] font-normal text-[#64748b]">건</span>
              </div>
            </div>
            <div className="px-2 py-2">
              <div className="text-[10px] font-medium text-[#64748b]">활성 발신</div>
              <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[#1f242d]">
                {summary.callerCount}
                <span className="ml-0.5 text-[10.5px] font-normal text-[#64748b]">개</span>
              </div>
            </div>
            <div className="px-2 py-2">
              <div className="text-[10px] font-medium text-[#64748b]">누적 시간</div>
              <div className="mt-0.5 font-mono text-[12.5px] font-semibold tabular-nums text-[#1f242d]">
                {formatDuration(summary.totalDuration)}
              </div>
            </div>
            <div className="px-2 py-2">
              <div className="text-[10px] font-medium text-[#64748b]">지능망/IP</div>
              <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[#c2410c]">
                {summary.voipCount}
                <span className="ml-0.5 text-[10.5px] font-normal text-[#64748b]">건</span>
              </div>
            </div>
          </div>

          {/* Scrollable Body: Spotlight + Upcoming + Dynamic Sequential Card List */}
          <div ref={feedScrollRef} className="ccop-scroll flex-1 overflow-y-auto bg-[#f4f6fa]">
            {/* Active Call Spotlight */}
            {spotlightRecord && (
              <div className="border-b border-[#e5e7eb] bg-[#eef4fc]/85 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#003478]">
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>
                      {selectedRecordId || selectedCallerNumber
                        ? '선택된 행위 정보'
                        : '현재 시점 활성 통화'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onFocusRecord(spotlightRecord)}
                    className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[#062864]/30 bg-white px-2 py-0.5 text-[11px] font-medium text-[#062864] hover:bg-[#062864] hover:text-white whitespace-nowrap transition-colors"
                  >
                    <MapPin className="h-3 w-3" />
                    지도 위치
                  </button>
                </div>

                {/* Caller -> Callee headline */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[13.5px] font-semibold tabular-nums text-[#1f242d]">
                  <span
                    className={
                      spotlightRecord.extractType === '지능망'
                        ? 'text-[#c2410c]'
                        : 'text-[#062864]'
                    }
                  >
                    {spotlightRecord.callerNumber}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#64748b]" />
                  <span>{spotlightRecord.calleeNumber}</span>
                </div>

                {/* Key metadata grid from CSV */}
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  <div>
                    <dt className="text-[#64748b]">통화 일시</dt>
                    <dd className="font-mono font-medium tabular-nums text-[#1f242d]">
                      {spotlightRecord.callDate} {spotlightRecord.callTime}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748b]">통화 시간 (통화초 1/10)</dt>
                    <dd className="font-mono font-medium tabular-nums text-[#1f242d]">
                      {formatDuration(spotlightRecord.durationSec)} ({spotlightRecord.durationSec})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748b]">업체명 · 추출구분</dt>
                    <dd className="font-medium text-[#1f242d]">
                      {spotlightRecord.carrier || '-'} ·{' '}
                      <span
                        className={
                          spotlightRecord.extractType === '지능망'
                            ? 'font-semibold text-[#c2410c]'
                            : 'text-[#003478]'
                        }
                      >
                        {spotlightRecord.extractType}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748b]">지역 · 범위 · 발착</dt>
                    <dd className="font-medium text-[#1f242d]">
                      {spotlightRecord.region || '-'} / {spotlightRecord.scope || '-'} / {spotlightRecord.direction}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#64748b]">추정 발신 위치</dt>
                    <dd className="font-medium text-[#1f242d]">
                      {spotlightRecord.locationLabel}{' '}
                      <span className="text-[10px] font-normal text-[#64748b]">
                        ({spotlightRecord.locationSource})
                      </span>
                    </dd>
                  </div>
                  {(spotlightRecord.ipAddress || spotlightRecord.intelligentNumber || spotlightRecord.billingNumber) && (
                    <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#c6d6eb]/70 pt-1.5 font-mono text-[10.5px] tabular-nums">
                      {spotlightRecord.ipAddress && (
                        <span>
                          <strong className="font-sans font-medium text-[#64748b]">IP </strong>
                          <span className="font-semibold text-[#c2410c]">{spotlightRecord.ipAddress}</span>
                        </span>
                      )}
                      {spotlightRecord.intelligentNumber && (
                        <span>
                          <strong className="font-sans font-medium text-[#64748b]">지능망 </strong>
                          {spotlightRecord.intelligentNumber}
                        </span>
                      )}
                      {spotlightRecord.billingNumber && (
                        <span>
                          <strong className="font-sans font-medium text-[#64748b]">과금 </strong>
                          {spotlightRecord.billingNumber}
                        </span>
                      )}
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* Next upcoming call hint */}
            {nextRecord && !isAllPeriod && (
              <div className="flex items-center justify-between gap-2 border-b border-[#e5e7eb] bg-[#fffbeb] px-4 py-2 text-[11px] text-[#78350f]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#b45309]" />
                  <span className="whitespace-nowrap font-semibold">다음 발신 예정</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate font-mono tabular-nums">
                    {nextRecord.callDate} {nextRecord.callTime}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums">
                  {nextRecord.callerNumber}
                </span>
              </div>
            )}

            {/* Dynamic Sequential Card List */}
            {feedRecords.length === 0 ? (
              <div className="m-3 rounded-[6px] border border-dashed border-[#cbd5e1] bg-white px-5 py-10 text-center text-[12.5px] leading-relaxed text-[#64748b]">
                {visibleRecords.length === 0
                  ? '타임랩스가 진행되면 시간 순대로 카드가 동적으로 생성됩니다.'
                  : '검색 조건에 일치하는 통화 내역이 없습니다.'}
              </div>
            ) : (
              <ul className="space-y-2 p-3">
                {feedRecords.map((rec) => {
                  const isExpanded = expandedId === rec.id;
                  const isVoip = rec.extractType === '지능망' || Boolean(rec.ipAddress);
                  const isSelected = selectedRecordId === rec.id;
                  const isLatest = latestTriggeredRecord?.id === rec.id;
                  const orderNum = sequenceMap.get(rec.id) ?? rec.seq;
                  return (
                    <li
                      key={rec.id}
                      className={`animate-call-entry rounded-[6px] border bg-white transition-colors ${
                        isSelected
                          ? 'border-[#062864] bg-[#eef4fc] shadow-sm'
                          : isLatest
                            ? 'border-[#246beb] shadow-sm'
                            : 'border-[#dde2ea] hover:border-[#9ec0f5] hover:bg-[#f8fbff]'
                      }`}
                    >
                      <div className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onFocusRecord(rec)}
                            className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] tabular-nums text-[#64748b]">
                              <span
                                className={`font-mono font-bold ${
                                  isVoip ? 'text-[#c2410c]' : 'text-[#062864]'
                                }`}
                              >
                                {String(orderNum).padStart(2, '0')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{rec.callDate} {rec.callTime}</span>
                              <span aria-hidden="true">·</span>
                              <span className={isVoip ? 'font-semibold text-[#c2410c]' : 'font-medium text-[#003478]'}>
                                {rec.extractType}
                              </span>
                            </div>

                            <div className="mt-1 flex items-center gap-1.5 font-mono text-[13px] font-semibold tabular-nums text-[#1f242d]">
                              <span className={isVoip ? 'text-[#c2410c]' : 'text-[#062864]'}>
                                {rec.callerNumber}
                              </span>
                              <ArrowRight className="h-3 w-3 shrink-0 text-[#94a3b8]" />
                              <span className="text-[#334155]">{rec.calleeNumber}</span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5a6270]">
                              <span className="font-mono tabular-nums font-medium text-[#1f242d]">
                                {formatDuration(rec.durationSec)}
                              </span>
                              <span aria-hidden="true" className="text-[#cbd2dd]">·</span>
                              <span>{rec.locationLabel}</span>
                              {rec.ipAddress && (
                                <>
                                  <span aria-hidden="true" className="text-[#cbd2dd]">·</span>
                                  <span className="font-mono text-[10.5px] text-[#c2410c]">
                                    IP {rec.ipAddress}
                                  </span>
                                </>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                            aria-expanded={isExpanded}
                            aria-label={`순번 ${rec.seq} 상세 정보 보기`}
                            className="flex h-6 shrink-0 cursor-pointer items-center gap-0.5 rounded border border-[#e5e7eb] bg-white px-2 text-[10.5px] text-[#5a6270] hover:border-[#cbd5e1] hover:text-[#1f242d] whitespace-nowrap"
                          >
                            상세 정보
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        </div>

                        {/* Expanded: All 15 CSV raw columns */}
                        {isExpanded && (
                          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[5px] border border-[#e5e7eb] bg-[#f8fafc] p-2.5 text-[11px]">
                            <div>
                              <dt className="text-[#64748b]">업체명</dt>
                              <dd className="font-medium text-[#1f242d]">{rec.carrier || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">순번</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.seq}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">추출구분</dt>
                              <dd className="font-medium text-[#1f242d]">{rec.extractType || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">추출지역</dt>
                              <dd className="text-[#1f242d]">{rec.region || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">제공범위</dt>
                              <dd className="text-[#1f242d]">{rec.scope || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">발착구분</dt>
                              <dd className="text-[#1f242d]">{rec.direction || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">발신번호</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.callerNumber}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">착신번호</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.calleeNumber}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">통화월일</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.callDate}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">통화시분초</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.callTime}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">통화초(1/10)</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.durationSec}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">국가명</dt>
                              <dd className="text-[#1f242d]">{rec.country || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">지능망번호</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.intelligentNumber || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-[#64748b]">과금번호</dt>
                              <dd className="font-mono tabular-nums text-[#1f242d]">{rec.billingNumber || '-'}</dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-[#64748b]">IP번호</dt>
                              <dd className="font-mono tabular-nums font-semibold text-[#c2410c]">
                                {rec.ipAddress || '-'}
                              </dd>
                            </div>
                          </dl>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#e5e7eb] bg-[#f8fafc] px-4 py-2.5">
            <button
              type="button"
              disabled={feedRecords.length === 0}
              onClick={() =>
                exportRecordsToCsv(
                  feedRecords,
                  `통화행위_추출_${new Date().toISOString().slice(0, 10)}.csv`,
                )
              }
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white px-3 text-[12px] font-medium text-[#1f242d] hover:bg-[#f1f5f9] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              CSV 내보내기
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 2: SPATIAL ANALYSIS ================= */}
      {mode === 'analysis' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="ccop-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4">
            {/* Target Dataset */}
            <div>
              <label className="block text-[12px] font-semibold text-[#1f242d]">
                분석 대상 자료
              </label>
              <div className="mt-1.5 rounded-[5px] border border-[#d1d4da] bg-[#f8fafc] px-3 py-2 text-[12px]">
                <div className="truncate font-mono font-medium text-[#062864]" title={datasetName}>
                  {datasetName}
                </div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#64748b]">
                  {activeFilterCount > 0 ? (
                    <>필터 적용 {filteredCount}/{allRecords.length}건 · 조건 {activeFilterCount}개</>
                  ) : (
                    <>총 {allRecords.length}건 · 고유 발신 {datasetCounts.callers}개 · 고유 착신 {datasetCounts.callees}개</>
                  )}
                </div>
              </div>
            </div>

            {/* Layer Name (placed directly above Visualization Mode, editable default technique + serial) */}
            <div>
              <label htmlFor="vis-layer-name" className="block text-[12px] font-semibold text-[#1f242d]">
                레이어 이름(선택)
              </label>
              <input
                id="vis-layer-name"
                type="text"
                value={layerName}
                onChange={(e) => {
                  setLayerName(e.target.value);
                  setIsLayerNameCustom(true);
                }}
                placeholder={formatAutoLayerName(layerType, layerSerial)}
                className="mt-1.5 h-8.5 w-full rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[12px] text-[#1f242d] outline-none focus:border-[#246beb]"
              />
            </div>

            {/* Visualization Mode Dropdown */}
            <div>
              <label htmlFor="vis-layer-type" className="block text-[12px] font-semibold text-[#1f242d]">
                시각화 기법
              </label>
              <select
                id="vis-layer-type"
                value={layerType}
                onChange={(e) => handleLayerTypeChange(e.target.value as VisLayerType)}
                className="mt-1.5 h-8.5 w-full rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[12px] font-medium text-[#1f242d] outline-none focus:border-[#246beb]"
              >
                {VIS_TYPES.map((vt) => (
                  <option key={vt.id} value={vt.id}>
                    {vt.label} — {vt.desc}
                  </option>
                ))}
              </select>
            </div>

            {/* Opacity & Color */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[#1f242d]">투명도</span>
                  <span className="font-mono tabular-nums text-[#5a6270]">{opacity}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  aria-label="시각화 레이어 투명도"
                  className="mt-2 w-full accent-[#062864]"
                />
              </div>

              <div>
                <span className="block text-[12px] font-semibold text-[#1f242d]">표현 색상</span>
                <div className="mt-2 flex items-center gap-1.5">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`색상 ${swatch} 선택`}
                      className={`h-5 w-5 cursor-pointer rounded-full border-2 ${
                        color === swatch ? 'border-[#062864] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    aria-label="사용자 지정 색상"
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#1f242d]">
              <input
                type="checkbox"
                checked={weightByDuration}
                onChange={(e) => setWeightByDuration(e.target.checked)}
                className="ccop-checkbox"
              />
              <span>통화 시간(통화초)에 비례해 가중치 적용</span>
            </label>

            {activeFilterCount > 0 && (
              <p className="rounded-[5px] border border-[#d1d4da] bg-[#f8fafc] px-3 py-2 text-[11px] leading-relaxed text-[#475569]">
                좌측 <strong className="font-semibold text-[#003478]">필터</strong> 패널에서 설정한 조건({activeFilterCount}개, {filteredCount}건)이 시각화 결과에 자동 반영됩니다.
              </p>
            )}
          </div>

          <div className="shrink-0 border-t border-[#e5e7eb] bg-[#f8fafc] px-4 py-3">
            <button
              type="button"
              disabled={filteredCount === 0}
              onClick={handleAddLayer}
              className="w-full cursor-pointer rounded-[5px] bg-[#062864] py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0a3a8f] disabled:cursor-not-allowed disabled:opacity-45"
            >
              지도에 시각화 추가
            </button>
          </div>
        </div>
      )}
      </aside>
    </>
  );
};
