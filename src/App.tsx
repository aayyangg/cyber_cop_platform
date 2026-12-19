import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Layers,
  Play,
  Pause,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Clock,
  Activity,
  FileText,
  UserCheck,
  Navigation,
  ArrowRight,
  Database,
  CheckCircle2,
  PanelRightOpen,
  PanelRightClose,
} from 'lucide-react';
import {
  ANALYSIS_MODES,
  BASE_STEP_INTERVAL_MS,
  LAYER_ORDER,
  MOCK_POINTS,
  NODE_META,
  PLAYBACK_SPEEDS,
  TIMELINE_EVENTS,
  type AnalysisMode,
  type ClusterGroup,
  type PlaybackSpeed,
  type PointType,
} from './data/mockPoints';
import { KoreaVectorMap } from './components/KoreaVectorMap';
import { ActivityTimelinePanel } from './components/ActivityTimelinePanel';

type MainTab = 'workflow' | 'spatial';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('spatial');
  const [selectedPointId, setSelectedPointId] = useState<string>(MOCK_POINTS[1].id);
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('buffer');
  const [bufferRadius, setBufferRadius] = useState<number>(800);
  const [visibleTypes, setVisibleTypes] = useState<Record<PointType, boolean>>({
    cell: true,
    atm: true,
    suspect: true,
  });
  const [currentHour, setCurrentHour] = useState<number>(23);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [activityPanelOpen, setActivityPanelOpen] = useState<boolean>(false);
  const [revealedInCurrentHour, setRevealedInCurrentHour] = useState<number>(Number.MAX_SAFE_INTEGER);
  const [animatingIds, setAnimatingIds] = useState<Set<string>>(() => new Set());
  const [showPath, setShowPath] = useState<boolean>(true);
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(true);

  const isManualScrubRef = useRef<boolean>(true);
  const currentHourRef = useRef<number>(currentHour);

  useEffect(() => {
    currentHourRef.current = currentHour;
  }, [currentHour]);

  const stepIntervalMs = Math.round(BASE_STEP_INTERVAL_MS / playbackSpeed);

  // 현재 레이어 필터에 해당하는 전체 타임라인 이벤트 (시간순 정렬)
  const layerFilteredEvents = useMemo(
    () => TIMELINE_EVENTS.filter((ev) => visibleTypes[ev.pointType]),
    [visibleTypes]
  );

  // 현재 시간대(currentHour)에 발생한 이벤트 목록
  const currentHourEvents = useMemo(
    () => layerFilteredEvents.filter((ev) => ev.hour === currentHour),
    [layerFilteredEvents, currentHour]
  );

  // 현재 타임라인 시점까지 누적 표시할 이벤트 목록
  const visibleActivityEvents = useMemo(() => {
    const previousEvents = layerFilteredEvents.filter((ev) => ev.hour < currentHour);
    const currentVisible = currentHourEvents.slice(0, revealedInCurrentHour);
    return [...previousEvents, ...currentVisible];
  }, [layerFilteredEvents, currentHour, currentHourEvents, revealedInCurrentHour]);

  // 타임라인 자동 재생 (속도 조절 연동, 23:00 도달 시 09:00부터 반복)
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = window.setInterval(() => {
      isManualScrubRef.current = false;
      const nextHour = currentHourRef.current >= 23 ? 9 : currentHourRef.current + 1;
      currentHourRef.current = nextHour;
      setRevealedInCurrentHour(0);
      if (nextHour === 9) {
        setAnimatingIds(new Set());
      }
      setCurrentHour(nextHour);
    }, stepIntervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, stepIntervalMs]);

  // 재생 중 현재 시간대의 행위 정보를 속도에 맞춰 순차 표시 (일시정지 시 타이머 즉시 중단)
  useEffect(() => {
    if (!isPlaying || isManualScrubRef.current) return undefined;

    const count = currentHourEvents.length;
    if (count === 0) return undefined;

    const startIndex = Math.min(revealedInCurrentHour, count);
    if (startIndex >= count) return undefined;

    const timers: number[] = [];
    const subInterval = Math.max(80, Math.floor(stepIntervalMs / count));

    // 즉시 다음 항목 하나 표시 (새 시간대 진입 직후 빈 공백 방지)
    const firstEvent = currentHourEvents[startIndex];
    const immediateTimer = window.setTimeout(() => {
      setRevealedInCurrentHour((prev) => Math.max(prev, startIndex + 1));
      setAnimatingIds((prev) => {
        const next = new Set(prev);
        next.add(firstEvent.id);
        return next;
      });
    }, 0);
    timers.push(immediateTimer);

    for (let i = startIndex + 1; i < count; i += 1) {
      const targetEvent = currentHourEvents[i];
      const delay = (i - startIndex) * subInterval;
      const timerId = window.setTimeout(() => {
        setRevealedInCurrentHour((prev) => Math.max(prev, i + 1));
        setAnimatingIds((prev) => {
          const next = new Set(prev);
          next.add(targetEvent.id);
          return next;
        });
      }, delay);
      timers.push(timerId);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [isPlaying, currentHour, currentHourEvents, stepIntervalMs]);

  // 재생/일시정지 토글 (23시 전체 표시 상태에서 재생 시 9시부터 시작 + 행위 정보 패널 자동 슬라이드 오픈)
  const handleTogglePlay = () => {
    if (!isPlaying) {
      isManualScrubRef.current = false;
      setActivityPanelOpen(true);
      if (currentHour === 23) {
        setAnimatingIds(new Set());
        setRevealedInCurrentHour(0);
        setCurrentHour(9);
      }
      setIsPlaying(true);
      return;
    }
    setIsPlaying(false);
  };

  // 특정 시간으로 수동 이동 (슬라이더 등)
  const handleHourChange = (hour: number) => {
    isManualScrubRef.current = true;
    setIsPlaying(false);
    setAnimatingIds(new Set());
    setRevealedInCurrentHour(Number.MAX_SAFE_INTEGER);
    setCurrentHour(hour);
  };

  // 타임라인 '처음으로' (모든 마커와 행위 정보가 보이도록 23시 전체 표시 복원)
  const handleTimelineReset = () => {
    isManualScrubRef.current = true;
    setIsPlaying(false);
    setAnimatingIds(new Set());
    setRevealedInCurrentHour(Number.MAX_SAFE_INTEGER);
    setCurrentHour(23);
  };

  // 전체 상태 초기화
  const handleFullReset = () => {
    isManualScrubRef.current = true;
    setIsPlaying(false);
    setCurrentHour(23);
    setPlaybackSpeed(1);
    setActivityPanelOpen(false);
    setAnimatingIds(new Set());
    setRevealedInCurrentHour(Number.MAX_SAFE_INTEGER);
    setAnalysisMode('buffer');
    setBufferRadius(800);
    setVisibleTypes({ cell: true, atm: true, suspect: true });
    setShowPath(true);
    setSelectedPointId('ATM-01');
    setLeftPanelOpen(true);
    setActiveTab('spatial');
  };

  // 현재 시간·레이어 필터에 맞는 지점 (시간순 정렬)
  const filteredPoints = useMemo(
    () =>
      MOCK_POINTS.filter((p) => visibleTypes[p.type] && p.hour <= currentHour).sort(
        (a, b) => a.hour - b.hour
      ),
    [visibleTypes, currentHour]
  );

  // 선택된 지점
  const selectedPoint = useMemo(
    () => MOCK_POINTS.find((p) => p.id === selectedPointId) || filteredPoints[0] || null,
    [selectedPointId, filteredPoints]
  );

  // 선택 지점이 현재 필터(시간·레이어)에 의해 지도에 표시 중인지 여부
  const isSelectedPointVisible = useMemo(
    () => Boolean(selectedPoint && filteredPoints.some((p) => p.id === selectedPoint.id)),
    [selectedPoint, filteredPoints]
  );

  // 버퍼 반경 내 인접 지점 탐지
  const bufferMatches = useMemo(() => {
    if (!selectedPoint || !isSelectedPointVisible || analysisMode !== 'buffer') return [];
    const threshold = bufferRadius / 65;
    return filteredPoints.filter((p) => {
      if (p.id === selectedPoint.id) return false;
      const dx = p.x - selectedPoint.x;
      const dy = p.y - selectedPoint.y;
      return Math.sqrt(dx * dx + dy * dy) <= threshold;
    });
  }, [selectedPoint, isSelectedPointVisible, analysisMode, bufferRadius, filteredPoints]);

  // 클러스터 그룹 계산
  const clusters = useMemo<ClusterGroup[]>(() => {
    if (analysisMode !== 'cluster') return [];
    const groups: ClusterGroup[] = [];
    filteredPoints.forEach((p) => {
      const target = groups.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < 12);
      if (target) {
        target.points.push(p);
        target.totalCount += p.count;
        target.x = target.points.reduce((s, item) => s + item.x, 0) / target.points.length;
        target.y = target.points.reduce((s, item) => s + item.y, 0) / target.points.length;
      } else {
        groups.push({ id: `CL-${p.id}`, x: p.x, y: p.y, points: [p], totalCount: p.count });
      }
    });
    return groups;
  }, [analysisMode, filteredPoints]);

  // 현재 선택된 지점이 포함된 클러스터 (클러스터 모드에서 우측 패널 연동용)
  const selectedCluster = useMemo(() => {
    if (analysisMode !== 'cluster' || !selectedPoint) return null;
    return clusters.find((c) => c.points.some((p) => p.id === selectedPoint.id)) || null;
  }, [analysisMode, clusters, selectedPoint]);

  const toggleType = (type: PointType) => {
    setVisibleTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const currentAnalysisLabel =
    ANALYSIS_MODES.find((m) => m.key === analysisMode)?.label || '기본 보기';

  const typeCounts = useMemo(
    () => ({
      cell: MOCK_POINTS.filter((p) => p.type === 'cell').length,
      atm: MOCK_POINTS.filter((p) => p.type === 'atm').length,
      suspect: MOCK_POINTS.filter((p) => p.type === 'suspect').length,
    }),
    []
  );

  return (
    <div
      id="app"
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#F5F6F9] text-[#111827]"
    >
      {/* 상단 포털 헤더 (#062864) */}
      <header className="relative z-50 flex h-[64px] w-full shrink-0 items-center justify-between bg-[#062864] px-4 text-white shadow-sm sm:px-6">
        <div className="flex h-full items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white/15 ring-1 ring-white/25">
              <ShieldAlert className="h-5 w-5 text-white" />
            </div>
            <div className="leading-tight whitespace-nowrap">
              <div className="text-sm font-bold tracking-wider">CCOP</div>
              <div className="text-[10px] text-white/75">사이버범죄 수사 통합 포털</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 border-l border-white/20 pl-4 sm:pl-6 whitespace-nowrap shrink-0">
            <span className="text-[15px] font-semibold tracking-tight sm:text-[17px]">
              워크플로우 13
            </span>
            <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white/95 tabular-nums">
              사건 ID: 513
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-sm sm:gap-5 shrink-0">
          <nav className="hidden items-center gap-5 md:flex">
            <button
              type="button"
              onClick={() => setActiveTab('workflow')}
              className={`whitespace-nowrap shrink-0 transition ${
                activeTab === 'workflow' ? 'font-semibold text-white' : 'text-white/80 hover:text-white'
              }`}
            >
              수사관리
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('spatial')}
              className={`whitespace-nowrap shrink-0 transition ${
                activeTab === 'spatial' ? 'font-semibold text-white' : 'text-white/80 hover:text-white'
              }`}
            >
              모니터링
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('workflow')}
              className="whitespace-nowrap shrink-0 text-white/80 transition hover:text-white"
            >
              데이터 플랫폼
            </button>
          </nav>
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15 whitespace-nowrap shrink-0">
            <UserCheck className="h-3.5 w-3.5 text-white/90" />
            <span className="text-xs font-medium">테스트사용자</span>
          </div>
        </div>
      </header>

      {/* 워크플로우 / 공간 시각화 탭 바 */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-gray-300 bg-[#EEF2F8] px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('workflow')}
            className={`flex h-[36px] items-center rounded-[5px] px-3.5 text-[14px] whitespace-nowrap shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
              activeTab === 'workflow'
                ? 'bg-[#062864] font-semibold text-white shadow-sm'
                : 'border border-[#D4DFEE] bg-white font-medium text-[#062864] shadow-sm hover:bg-gray-50'
            }`}
          >
            워크플로우
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('spatial')}
            className={`flex h-[36px] items-center gap-1.5 rounded-[5px] px-3.5 text-[14px] whitespace-nowrap shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
              activeTab === 'spatial'
                ? 'bg-[#062864] font-semibold text-white shadow-sm'
                : 'border border-[#D4DFEE] bg-white font-medium text-[#062864] shadow-sm hover:bg-gray-50'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>공간 시각화 (Kepler 분석)</span>
          </button>
        </div>

        <div className="hidden items-center gap-2 text-xs text-[#475569] sm:flex whitespace-nowrap shrink-0">
          <Activity className="h-3.5 w-3.5 text-[#062864]" />
          <span>실시간 공간 패턴 탐지 프로토타입</span>
        </div>
      </div>

      {activeTab === 'workflow' ? (
        <main className="flex-1 overflow-y-auto bg-[#F5F6F9] p-6">
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE2EC] pb-4">
              <div>
                <h1 className="text-lg font-bold text-[#111827]">
                  연결된 영장 회신 데이터 파이프라인 (사건 ID: 513)
                </h1>
                <p className="mt-1 text-sm text-[#4B5563]">
                  통신·금융 영장 회신 자료의 위치 좌표를 통합 정규화하여 공간 시각화 모듈로 연결한 상태입니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('spatial')}
                className="flex items-center gap-2 rounded-[5px] bg-[#062864] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b3a8d] whitespace-nowrap shrink-0"
              >
                <Layers className="h-4 w-4" />
                <span>공간 시각화로 이동</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {LAYER_ORDER.map((type) => {
                const meta = NODE_META[type];
                const IconComp = meta.Icon;
                return (
                  <div
                    key={type}
                    className="rounded-lg border border-[#DCE2EC] bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: meta.color }}
                      >
                        <IconComp className="h-4 w-4" />
                      </span>
                      <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> 연결 완료
                      </span>
                    </div>
                    <h2 className="mt-3 text-[15px] font-semibold text-[#111827]">{meta.label}</h2>
                    <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
                      총 {typeCounts[type]}개 지점 ·{' '}
                      {MOCK_POINTS.filter((p) => p.type === type).reduce((sum, p) => sum + p.count, 0)}건
                      이벤트
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-lg border border-[#DCE2EC] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <Database className="h-4 w-4 text-[#062864]" />
                  <span>위치 정보 포함 사건 목록 ({MOCK_POINTS.length}건)</span>
                </div>
                <span className="text-xs text-[#6B7280] tabular-nums">
                  시간 범위: 09:00 ~ 22:00
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[#4B5563]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">시각</th>
                      <th className="px-4 py-2.5 font-semibold">유형</th>
                      <th className="px-4 py-2.5 font-semibold">지점명</th>
                      <th className="px-4 py-2.5 font-semibold">지역</th>
                      <th className="px-4 py-2.5 font-semibold">사건번호</th>
                      <th className="px-4 py-2.5 font-semibold text-right">발생 건수</th>
                      <th className="px-4 py-2.5 font-semibold text-center">이동</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {MOCK_POINTS.map((p) => (
                      <tr key={p.id} className="transition hover:bg-[#F8FAFC]">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-[#374151]">
                          {String(p.hour).padStart(2, '0')}:00
                        </td>
                        <td className="px-4 py-2.5 font-medium" style={{ color: NODE_META[p.type].color }}>
                          {NODE_META[p.type].label}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#111827]">{p.name}</td>
                        <td className="px-4 py-2.5 text-[#4B5563]">{p.region}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-[#4B5563]">
                          {p.caseId}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#111827]">
                          {p.count}건
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPointId(p.id);
                              setActiveTab('spatial');
                            }}
                            className="rounded border border-[#D4DFEE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#062864] transition hover:bg-[#EEF3FB] whitespace-nowrap"
                          >
                            지도 보기
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* 본문 3단 레이아웃 */
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* 1) 좌측: 공간 분석 패널 */}
          {leftPanelOpen && (
            <aside className="z-20 flex w-[280px] shrink-0 flex-col border-r border-[#DCE2EC] bg-white shadow-sm lg:w-[296px]">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#062864]" />
                  <div>
                    <h2 className="text-[14px] font-semibold text-[#111827]">공간 분석 패널</h2>
                    <p className="text-[11px] text-[#6B7280]">사이버범죄 위치·이동 패턴 분석</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLeftPanelOpen(false)}
                  className="flex items-center gap-0.5 rounded px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-100 hover:text-gray-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40"
                  title="패널 접기"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  접기
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-4">
                {/* 공간 분석 기능 */}
                <section>
                  <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-[#4B5563]">
                    공간 분석 기능
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {ANALYSIS_MODES.map(({ key, label, desc, Icon }) => {
                      const active = analysisMode === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setAnalysisMode(key)}
                          className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                            active
                              ? 'border-[#062864] bg-[#EEF3FB] text-[#062864] shadow-sm'
                              : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-gray-50'
                          }`}
                        >
                          <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <div className="text-[13px] font-semibold">{label}</div>
                            <div className="text-[11px] text-[#6B7280]">{desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 버퍼 반경 슬라이더 */}
                  {analysisMode === 'buffer' && (
                    <div className="mt-3 rounded-md border border-blue-100 bg-blue-50/70 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#062864]">
                        <span>버퍼 반경 설정</span>
                        <span className="font-mono tabular-nums">
                          {bufferRadius.toLocaleString()} m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={200}
                        max={2500}
                        step={100}
                        value={bufferRadius}
                        onChange={(e) => setBufferRadius(Number(e.target.value))}
                        aria-label="버퍼 반경 설정"
                        className="mt-2 w-full cursor-pointer accent-[#062864]"
                      />
                      <div className="mt-1 flex justify-between text-[10px] text-gray-500 tabular-nums">
                        <span>200m</span>
                        <span>2,500m</span>
                      </div>
                      <p className="mt-2 text-[11px] text-[#374151] tabular-nums">
                        {isSelectedPointVisible ? (
                          <>
                            반경 내 탐지 지점:{' '}
                            <strong className="text-[#062864]">{bufferMatches.length}곳</strong>
                          </>
                        ) : (
                          '선택 지점이 현재 필터 범위 밖에 있습니다.'
                        )}
                      </p>
                    </div>
                  )}
                </section>

                {/* 지도 레이어 토글 */}
                <section>
                  <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-[#4B5563]">
                    지도 레이어
                  </h3>
                  <div className="space-y-2">
                    {LAYER_ORDER.map((type) => {
                      const meta = NODE_META[type];
                      const checked = visibleTypes[type];
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => toggleType(type)}
                          className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                            checked
                              ? 'border-[#CBD5E1] bg-white shadow-sm'
                              : 'border-gray-100 bg-gray-50 opacity-60'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-medium text-[#1F2937]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: meta.color }}
                            />
                            {meta.label}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                              checked
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-gray-200 text-gray-600'
                            }`}
                          >
                            {checked ? '표시 중' : '숨김'}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setShowPath((prev) => !prev)}
                      className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                        showPath
                          ? 'border-[#CBD5E1] bg-white shadow-sm'
                          : 'border-gray-100 bg-gray-50 opacity-60'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1F2937]">
                        <Navigation className="h-3.5 w-3.5 text-[#062864]" />
                        시간대별 이동 경로
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                          showPath ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {showPath ? '표시 중' : '숨김'}
                      </span>
                    </button>
                  </div>
                </section>
              </div>
            </aside>
          )}

          {/* 2) 중앙: 인터랙티브 지도 캔버스 + 하단 타임라인 */}
          <section className="relative flex min-w-0 flex-1 flex-col bg-[#DCE8F5]">
            {/* 지도 상단 상태 바 */}
            <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE2EC] bg-white/95 px-4 py-2 backdrop-blur">
              <div className="flex items-center gap-2.5 flex-wrap">
                {!leftPanelOpen && (
                  <button
                    type="button"
                    onClick={() => setLeftPanelOpen(true)}
                    className="flex items-center gap-1 rounded border border-[#062864] bg-white px-2.5 py-1 text-xs font-medium text-[#062864] transition hover:bg-[#EEF3FB] whitespace-nowrap shrink-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                    분석 패널 열기
                  </button>
                )}
                <span className="text-xs font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                  활성 지점 <span className="text-[#062864]">{filteredPoints.length}</span>개 / 전체{' '}
                  {MOCK_POINTS.length}개
                </span>
                <span aria-hidden="true" className="text-xs text-gray-300">
                  ·
                </span>
                <span className="rounded bg-[#EEF3FB] px-2 py-0.5 text-[11px] font-semibold text-[#062864] whitespace-nowrap">
                  현재 분석: {currentAnalysisLabel}
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#4B5563] whitespace-nowrap">
                <span className="flex items-center gap-1">
                  <i className="h-2.5 w-2.5 rounded-full bg-blue-600" /> 기지국
                </span>
                <span className="flex items-center gap-1">
                  <i className="h-2.5 w-2.5 rounded-full bg-red-600" /> 인출 ATM
                </span>
                <span className="flex items-center gap-1">
                  <i className="h-2.5 w-2.5 rounded-full bg-amber-500" /> 의심 거점
                </span>
              </div>
            </div>

            {/* 인터랙티브 지도 캔버스 */}
            <div className="relative flex-1 overflow-hidden">
              <KoreaVectorMap />

              {/* 10x8 그리드 밀도 분석 오버레이 */}
              {analysisMode === 'grid' && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-10 grid-rows-8">
                  {Array.from({ length: 80 }).map((_, idx) => {
                    const col = (idx % 10) * 10 + 5;
                    const row = Math.floor(idx / 10) * 12.5 + 6.25;
                    const hits = filteredPoints.reduce(
                      (sum, p) =>
                        Math.abs(p.x - col) < 9 && Math.abs(p.y - row) < 11 ? sum + p.count : sum,
                      0
                    );
                    const bg =
                      hits === 0
                        ? 'transparent'
                        : hits >= 10
                          ? 'rgba(220, 38, 38, 0.48)'
                          : hits >= 5
                            ? 'rgba(245, 158, 11, 0.38)'
                            : 'rgba(37, 99, 235, 0.28)';
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-center border border-slate-400/25 text-[10px] font-bold text-white tabular-nums drop-shadow"
                        style={{ backgroundColor: bg }}
                      >
                        {hits > 0 ? `${hits}건` : ''}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Radial Gradient 히트맵 오버레이 */}
              {analysisMode === 'heatmap' && (
                <div className="pointer-events-none absolute inset-0">
                  {filteredPoints.map((p) => (
                    <div
                      key={`heat-${p.id}`}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-xl"
                      style={{
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        width: `${90 + p.count * 12}px`,
                        height: `${90 + p.count * 12}px`,
                        background:
                          p.type === 'atm'
                            ? 'radial-gradient(circle, rgba(220,38,38,0.68) 0%, rgba(249,115,22,0.32) 55%, rgba(249,115,22,0) 75%)'
                            : 'radial-gradient(circle, rgba(37,99,235,0.58) 0%, rgba(56,189,248,0.24) 55%, rgba(56,189,248,0) 75%)',
                      }}
                    />
                  ))}
                </div>
              )}

              {/* 시간대별 이동 경로 SVG 점선 연결 */}
              {showPath && filteredPoints.length > 1 && (
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <polyline
                    fill="none"
                    stroke="#062864"
                    strokeWidth="0.45"
                    strokeDasharray="1.4 0.9"
                    points={filteredPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                </svg>
              )}

              {/* 버퍼 분석 원형 반경 */}
              {analysisMode === 'buffer' && selectedPoint && isSelectedPointVisible && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#062864] bg-[#062864]/15 transition-all duration-200"
                  style={{
                    left: `${selectedPoint.x}%`,
                    top: `${selectedPoint.y}%`,
                    width: `${Math.max(84, bufferRadius / 7)}px`,
                    height: `${Math.max(84, bufferRadius / 7)}px`,
                  }}
                />
              )}

              {/* 클러스터링 그룹 배지 vs 개별 마커 */}
              {analysisMode === 'cluster'
                ? clusters.map((c) => {
                    const isClusterSelected = Boolean(
                      selectedPoint && c.points.some((p) => p.id === selectedPoint.id)
                    );
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedPointId(c.points[0].id)}
                        style={{ left: `${c.x}%`, top: `${c.y}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[#062864] text-sm font-bold text-white tabular-nums shadow-lg transition hover:scale-110 focus-visible:outline-none ${
                          isClusterSelected ? 'z-20 scale-110 ring-4 ring-[#062864]/40' : ''
                        }`}
                        title={`${c.points.length}개 지점 그룹 (총 ${c.totalCount}건): ${c.points
                          .map((item) => item.name)
                          .join(', ')}`}
                      >
                        {c.totalCount}
                      </button>
                    );
                  })
                : filteredPoints.map((p) => {
                    const meta = NODE_META[p.type];
                    const IconComp = meta.Icon;
                    const isSelected = selectedPoint?.id === p.id;
                    const isInBuffer = bufferMatches.some((m) => m.id === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPointId(p.id)}
                        style={{
                          left: `${p.x}%`,
                          top: `${p.y}%`,
                          backgroundColor: meta.color,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 text-white shadow-md transition hover:scale-110 focus-visible:outline-none ${
                          isSelected
                            ? 'z-20 scale-125 border-white ring-4 ring-[#062864]/45'
                            : isInBuffer
                              ? 'z-10 border-yellow-300 ring-2 ring-yellow-400'
                              : 'border-white'
                        }`}
                        title={`${p.name} (${String(p.hour).padStart(2, '0')}:00)`}
                      >
                        <IconComp className="h-4 w-4" />
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gray-900 px-1 text-[10px] font-bold text-white tabular-nums">
                          {p.count}
                        </span>
                      </button>
                    );
                  })}

              {/* 표시할 지점이 없는 경우 안내 */}
              {filteredPoints.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <div className="rounded-lg border border-[#DCE2EC] bg-white/95 px-5 py-3 text-center text-xs text-[#4B5563] shadow-sm backdrop-blur">
                    현재 선택한 레이어 및 시각 조건에 해당하는 지점이 없습니다.
                  </div>
                </div>
              )}
            </div>

            {/* 하단 타임라인 컨트롤 (09:00 ~ 23:00) */}
            <div className="z-10 border-t border-[#DCE2EC] bg-white px-4 py-2.5 shadow-inner sm:px-5">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="flex h-8 w-[88px] items-center justify-center gap-1.5 rounded bg-[#062864] text-xs font-semibold text-white transition hover:bg-[#0b3a8d] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> 일시정지
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> 재생
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleTimelineReset}
                      className="flex h-8 items-center gap-1 rounded border border-gray-300 px-2.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      처음으로
                    </button>
                    <button
                      type="button"
                      onClick={handleFullReset}
                      className="flex h-8 items-center gap-1 rounded border border-[#062864]/30 bg-[#EEF3FB] px-2.5 text-xs font-semibold text-[#062864] transition hover:bg-[#DCE7F7] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      전체 초기화
                    </button>

                    {/* 재생 속도 선택 */}
                    <div
                      className="flex h-8 items-center rounded border border-[#DCE2EC] bg-[#F8FAFC] p-0.5"
                      role="group"
                      aria-label="타임랩스 재생 속도"
                    >
                      {PLAYBACK_SPEEDS.map((speed) => {
                        const active = playbackSpeed === speed;
                        return (
                          <button
                            key={speed}
                            type="button"
                            onClick={() => setPlaybackSpeed(speed)}
                            className={`h-full rounded px-2 font-mono text-[11px] tabular-nums transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                              active
                                ? 'bg-[#062864] font-semibold text-white shadow-sm'
                                : 'font-medium text-[#4B5563] hover:text-[#111827]'
                            }`}
                          >
                            {speed}x
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 실시간 행위 정보 패널 토글 */}
                  <button
                    type="button"
                    onClick={() => setActivityPanelOpen((prev) => !prev)}
                    className={`flex h-8 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#062864]/40 ${
                      activityPanelOpen
                        ? 'border-[#062864] bg-[#062864] text-white'
                        : 'border-[#D4DFEE] bg-white text-[#062864] hover:bg-[#EEF3FB]'
                    }`}
                  >
                    {activityPanelOpen ? (
                      <PanelRightClose className="h-3.5 w-3.5" />
                    ) : (
                      <PanelRightOpen className="h-3.5 w-3.5" />
                    )}
                    <span>행위 정보</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        activityPanelOpen ? 'text-white/90' : 'text-[#4B5563]'
                      }`}
                    >
                      ({visibleActivityEvents.length})
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#062864] tabular-nums whitespace-nowrap shrink-0">
                    <Clock className="h-3.5 w-3.5" />
                    기준 시각: 09:00 ~ {String(currentHour).padStart(2, '0')}:00
                  </span>
                  <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                    <span className="font-mono text-[11px] font-medium text-gray-500 tabular-nums">
                      09:00
                    </span>
                    <input
                      type="range"
                      min={9}
                      max={23}
                      value={currentHour}
                      onChange={(e) => handleHourChange(Number(e.target.value))}
                      aria-label="기준 시각 슬라이더"
                      className="w-full cursor-pointer accent-[#062864]"
                    />
                    <span className="font-mono text-[11px] font-medium text-gray-500 tabular-nums">
                      23:00
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3) 우측: 선택 지점 사건 및 거래 내역 상세 패널 */}
          <aside className="z-20 flex w-[310px] shrink-0 flex-col border-l border-[#DCE2EC] bg-white shadow-sm lg:w-[340px]">
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <FileText className="h-4 w-4 shrink-0 text-[#062864]" />
              <div>
                <h2 className="text-[14px] font-semibold text-[#111827]">사건 및 거래 내역</h2>
                <p className="text-[11px] text-[#6B7280]">
                  지도에서 지점을 선택하면 상세 내역이 표시됩니다.
                </p>
              </div>
            </div>

            {selectedPoint ? (
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {/* 클러스터 모드 다중 지점 빠른 전환 */}
                {selectedCluster && selectedCluster.points.length > 1 && (
                  <div className="rounded-md border border-[#DCE2EC] bg-[#EEF3FB]/70 p-2.5">
                    <div className="mb-1.5 text-[11px] font-semibold text-[#062864] tabular-nums">
                      클러스터 포함 지점 ({selectedCluster.points.length}곳 · 총{' '}
                      {selectedCluster.totalCount}건)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCluster.points.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => setSelectedPointId(cp.id)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium transition ${
                            cp.id === selectedPoint.id
                              ? 'border-[#062864] bg-[#062864] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#374151] hover:bg-gray-50'
                          }`}
                        >
                          {cp.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 지점 요약 카드 */}
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        NODE_META[selectedPoint.type].badgeBg
                      } ${NODE_META[selectedPoint.type].badgeText}`}
                    >
                      {NODE_META[selectedPoint.type].label}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        selectedPoint.risk === '높음'
                          ? 'bg-red-100 text-red-700'
                          : selectedPoint.risk === '중간'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      위험도: {selectedPoint.risk}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-[15px] font-bold text-[#111827]">
                    {selectedPoint.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#4B5563]">
                    <MapPin className="h-3 w-3 shrink-0 text-gray-400" />
                    <span>{selectedPoint.region}</span>
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#374151]">
                    {selectedPoint.summary}
                  </p>
                </div>

                {/* 사건 메타데이터 */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5">
                    <div className="text-[11px] text-[#6B7280]">사건번호</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                      {selectedPoint.caseId}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5">
                    <div className="text-[11px] text-[#6B7280]">발생 시각</div>
                    <div className="mt-0.5 font-semibold text-[#111827] tabular-nums">
                      {String(selectedPoint.hour).padStart(2, '0')}:00 경
                    </div>
                  </div>
                  <div className="col-span-2 rounded-md border border-[#E5E7EB] bg-white p-2.5">
                    <div className="flex items-center gap-1 text-[11px] text-[#6B7280]">
                      <UserCheck className="h-3 w-3" /> 연관 대상 / 피의자
                    </div>
                    <div className="mt-0.5 font-semibold text-[#111827]">
                      {selectedPoint.suspect}
                    </div>
                  </div>
                </div>

                {/* 버퍼 반경 내 연관 지점 바로가기 */}
                {analysisMode === 'buffer' && bufferMatches.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-[#374151] tabular-nums">
                      반경 내 탐지 연관 지점 ({bufferMatches.length}곳)
                    </h4>
                    <div className="space-y-1.5">
                      {bufferMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedPointId(m.id)}
                          className="flex w-full items-center justify-between rounded-md border border-amber-200 bg-amber-50/60 px-2.5 py-2 text-left text-xs transition hover:bg-amber-50"
                        >
                          <span className="flex items-center gap-2 font-medium text-[#1F2937] truncate">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: NODE_META[m.type].color }}
                            />
                            <span className="truncate">{m.name}</span>
                          </span>
                          <span className="ml-2 shrink-0 text-[11px] font-semibold text-[#062864] tabular-nums">
                            {m.count}건
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 상세 거래 / 통신 내역 */}
                <div>
                  <h4 className="mb-2 text-xs font-semibold text-[#374151] tabular-nums">
                    상세 거래 · 통신 내역 ({selectedPoint.transactions.length}건)
                  </h4>
                  <div className="space-y-2">
                    {selectedPoint.transactions.map((tx, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-[#E5E7EB] bg-white p-2.5 text-xs transition hover:border-[#CBD5E1]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#062864] tabular-nums">
                            {tx.time} · {tx.type}
                          </span>
                          {tx.amount && (
                            <span className="font-mono font-bold text-red-600 tabular-nums">
                              {tx.amount}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-medium text-[#1F2937]">{tx.target}</div>
                        <div className="mt-0.5 text-[11px] text-[#6B7280]">{tx.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-gray-500">
                선택된 지점이 없습니다. 지도 위 마커를 클릭해주세요.
              </div>
            )}
          </aside>

          {/* 4) 우측 슬라이드 패널: 타임랩스 연동 실시간 행위 정보 */}
          <ActivityTimelinePanel
            isOpen={activityPanelOpen}
            onClose={() => setActivityPanelOpen(false)}
            events={visibleActivityEvents}
            totalCount={layerFilteredEvents.length}
            currentHour={currentHour}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            stepDurationMs={stepIntervalMs}
            animatingIds={animatingIds}
            selectedPointId={selectedPointId}
            onSelectPoint={(pointId) => setSelectedPointId(pointId)}
          />
        </div>
      )}
    </div>
  );
}
