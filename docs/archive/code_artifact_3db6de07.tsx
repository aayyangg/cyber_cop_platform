import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Layers,
  Play,
  Pause,
  RotateCcw,
  ShieldAlert,
  Radio,
  Landmark,
  AlertTriangle,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Clock,
  Activity,
  FileText,
  UserCheck,
  Navigation,
  Grid,
  Flame,
  CircleDot,
  GitMerge,
} from 'lucide-react';

// ============================================================================
// 목업 데이터: 사이버범죄 기지국(통화), 피해금 인출 ATM, 의심 거점
// ============================================================================
const MOCK_POINTS = [
  {
    id: 'CELL-01',
    name: '종로구 삼선동 기지국',
    type: 'cell',
    region: '서울 성북구 삼선동',
    x: 42,
    y: 25,
    lat: 37.5882,
    lng: 127.0114,
    hour: 9,
    count: 14,
    caseId: '2026-사이버-0412',
    suspect: '피의자 A (대포폰 010-XXXX-1920)',
    risk: '중간',
    summary: '보이스피싱 1차 유인 통화가 집중 발신된 기지국.',
    transactions: [
      { time: '09:14', type: '통화', target: '피해자 박OO', note: '발신 4분 12초 (검찰 사칭)' },
      { time: '09:32', type: '통화', target: '피해자 김OO', note: '발신 2분 48초 (계좌 동결 안내)' },
      { time: '09:45', type: '접속', target: '해외 IP 185.220.xx.xx', note: '원격 제어 앱 링크 전송' },
    ],
  },
  {
    id: 'ATM-01',
    name: '국민은행 방배동 ATM',
    type: 'atm',
    region: '서울 서초구 방배동',
    x: 45,
    y: 35,
    lat: 37.4814,
    lng: 126.9975,
    hour: 11,
    count: 6,
    caseId: '2026-사이버-0412',
    suspect: '인출책 B (추정)',
    risk: '높음',
    summary: '피해금 입금 후 12분 내 연속 현금 인출이 발생한 지점.',
    transactions: [
      { time: '11:08', type: '인출', amount: '6,000,000원', target: '대포계좌 #110-***-8821', note: '1차 현금 인출' },
      { time: '11:11', type: '인출', amount: '6,000,000원', target: '대포계좌 #110-***-8821', note: '2차 현금 인출' },
      { time: '11:19', type: '이체', amount: '4,500,000원', target: '중간 계좌 #333-***-4410', note: '모바일 뱅킹 재이체' },
    ],
  },
  {
    id: 'CELL-02',
    name: '인천 서구 가정동 기지국',
    type: 'cell',
    region: '인천 서구 가정동',
    x: 33,
    y: 31,
    lat: 37.5236,
    lng: 126.6754,
    hour: 13,
    count: 5,
    caseId: '2026-사이버-0412',
    suspect: '피의자 A (대포폰 010-XXXX-1920)',
    risk: '중간',
    summary: '인출책 B와 2차 접선 전 통화 위치가 포착된 기지국.',
    transactions: [
      { time: '13:05', type: '통화', target: '인출책 B', note: '수신 1분 18초 (전달 장소 협의)' },
      { time: '13:20', type: '접속', target: '텔레그램 봇 채널', note: '인출 완료 보고 추정' },
    ],
  },
  {
    id: 'SUS-01',
    name: '분당구 수내동 의심 거점',
    type: 'suspect',
    region: '경기 성남시 분당구',
    x: 50,
    y: 42,
    lat: 37.3782,
    lng: 127.1144,
    hour: 15,
    count: 3,
    caseId: '2026-사이버-0418',
    suspect: '전달책 C (추정)',
    risk: '높음',
    summary: '중계기 설치 의심 오피스텔 반경 내 기지국 신호 중첩 지점.',
    transactions: [
      { time: '15:10', type: '접속', target: '중계기 #SIM-09', note: '국내 발신번호 변작 신호 탐지' },
      { time: '15:40', type: '이체', amount: '12,000,000원', target: '가상자산 거래소 지갑', note: 'USDT 전환 추정' },
    ],
  },
  {
    id: 'ATM-02',
    name: '신한은행 대전 둔산 ATM',
    type: 'atm',
    region: '대전 서구 둔산동',
    x: 49,
    y: 57,
    lat: 36.3504,
    lng: 127.3845,
    hour: 17,
    count: 4,
    caseId: '2026-사이버-0412',
    suspect: '인출책 B (추정)',
    risk: '높음',
    summary: '고속 이동 후 동일 명의 대포카드로 추가 인출이 확인된 ATM.',
    transactions: [
      { time: '17:22', type: '인출', amount: '5,000,000원', target: '대포계좌 #110-***-8821', note: '연속 인출' },
      { time: '17:25', type: '인출', amount: '3,200,000원', target: '대포계좌 #110-***-8821', note: '잔액 전액 인출' },
    ],
  },
  {
    id: 'CELL-03',
    name: '대구 달서구 송현동 기지국',
    type: 'cell',
    region: '대구 달서구 송현동',
    x: 62,
    y: 66,
    lat: 35.8297,
    lng: 128.5453,
    hour: 20,
    count: 7,
    caseId: '2026-사이버-0421',
    suspect: '피의자 D (추정)',
    risk: '낮음',
    summary: '야간 시간대 동일 단말기 IMEI 접속이 재확인된 기지국.',
    transactions: [
      { time: '20:11', type: '통화', target: '피의자 A', note: '수신 52초' },
      { time: '20:49', type: '접속', target: '보안 메신저', note: '데이터 패킷 증가' },
    ],
  },
  {
    id: 'ATM-03',
    name: '부산 동래구 안락동 ATM',
    type: 'atm',
    region: '부산 동래구 안락동',
    x: 69,
    y: 77,
    lat: 35.1972,
    lng: 129.1035,
    hour: 22,
    count: 8,
    caseId: '2026-사이버-0421',
    suspect: '인출책 E (추정)',
    risk: '높음',
    summary: '최종 피해금 세탁 및 현금화 정황이 포착된 ATM.',
    transactions: [
      { time: '22:04', type: '인출', amount: '9,000,000원', target: '대포계좌 #902-***-1102', note: '마스크 착용 CCTV 확인' },
      { time: '22:12', type: '이체', amount: '7,800,000원', target: '해외 송금 대행 계좌', note: '환치기 의심' },
    ],
  },
];

// 노드 유형별 메타데이터 (색상, 라벨, 아이콘)
const NODE_META = {
  cell: {
    label: '기지국',
    color: '#2563EB',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700',
    border: 'border-blue-200',
    Icon: Radio,
  },
  atm: {
    label: '피해금 인출 ATM',
    color: '#DC2626',
    badgeBg: 'bg-red-50',
    badgeText: 'text-red-700',
    border: 'border-red-200',
    Icon: Landmark,
  },
  suspect: {
    label: '의심 거점',
    color: '#D97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    border: 'border-amber-200',
    Icon: AlertTriangle,
  },
};

const ANALYSIS_MODES = [
  { key: 'buffer', label: '버퍼 분석', desc: '선택 지점 반경 내 연관 사건 탐색', Icon: CircleDot },
  { key: 'grid', label: '그리드 밀도 분석', desc: '격자 구역별 발생 건수 시각화', Icon: Grid },
  { key: 'heatmap', label: '히트맵', desc: '통화·인출 밀집 구역 열지도', Icon: Flame },
  { key: 'cluster', label: '클러스터링', desc: '인접 기지국·ATM 그룹 집계', Icon: GitMerge },
  { key: 'none', label: '기본 마커 보기', desc: '개별 위치 포인트 표시', Icon: MapPin },
];

// ============================================================================
// 깔끔한 벡터 기반 대한민국 지도 배경 컴포넌트
// ============================================================================
function KoreaVectorMap() {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full select-none bg-[#DCE8F5]"
    >
      <defs>
        <pattern id="mapGrid" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#C5D8EC" strokeWidth="0.18" />
        </pattern>
        <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.8" stdDeviation="0.9" floodColor="#64748B" floodOpacity="0.25" />
        </filter>
      </defs>

      {/* 해양 격자 */}
      <rect x="0" y="0" width="100" height="100" fill="url(#mapGrid)" />

      {/* 한반도 남한 본토 벡터 실루엣 */}
      <path
        d="M 38 14 L 46 13 L 52 15 L 58 20 L 63 29 L 68 38 L 72 48 L 73 59 L 74 68 L 72 78 L 66 83 L 59 86 L 52 84 L 46 86 L 39 85 L 34 81 L 31 74 L 30 65 L 32 56 L 34 48 L 31 40 L 29 33 L 33 27 L 36 21 Z"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="0.45"
        filter="url(#landShadow)"
      />

      {/* 제주도 */}
      <ellipse
        cx="38"
        cy="93"
        rx="4.8"
        ry="2.2"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="0.4"
        filter="url(#landShadow)"
      />

      {/* 주요 권역 경계선(장식) */}
      <path
        d="M 31 35 Q 48 39 67 36 M 33 50 Q 52 53 71 49 M 32 65 Q 51 64 73 66 M 47 14 Q 49 40 50 62 Q 52 75 52 84"
        fill="none"
        stroke="#CBD5E1"
        strokeWidth="0.28"
        strokeDasharray="1 0.8"
      />

      {/* 주요 도시 라벨 */}
      <g className="font-sans" fill="#64748B" fontSize="2.2" fontWeight="600">
        <text x="41" y="21" textAnchor="middle">서울</text>
        <text x="27" y="31" textAnchor="middle">인천</text>
        <text x="53" y="45" textAnchor="middle">성남</text>
        <text x="44" y="57" textAnchor="middle">대전</text>
        <text x="57" y="69" textAnchor="middle">대구</text>
        <text x="64" y="81" textAnchor="middle">부산</text>
        <text x="38" y="96.5" textAnchor="middle" fontSize="1.8">제주</text>
      </g>
    </svg>
  );
}

// ============================================================================
// 메인 컴포넌트
// ============================================================================
export default function App() {
  const [selectedPointId, setSelectedPointId] = useState(MOCK_POINTS[1].id);
  const [analysisMode, setAnalysisMode] = useState('buffer');
  const [bufferRadius, setBufferRadius] = useState(800); // 미터 (200 ~ 2500)
  const [visibleTypes, setVisibleTypes] = useState({
    cell: true,
    atm: true,
    suspect: true,
  });
  const [currentHour, setCurrentHour] = useState(23);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showPath, setShowPath] = useState(true);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);

  // 타임라인 자동 재생
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = window.setInterval(() => {
      setCurrentHour((prev) => (prev >= 23 ? 9 : prev + 1));
    }, 900);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // 재생/일시정지 토글 (23시 전체 표시 상태에서 재생 시 9시부터 시작)
  const handleTogglePlay = () => {
    if (!isPlaying && currentHour === 23) {
      setCurrentHour(9);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  // 타임라인 '처음으로' (모든 마커가 보이도록 23시로 복원)
  const handleTimelineReset = () => {
    setIsPlaying(false);
    setCurrentHour(23);
  };

  // 전체 상태 초기화 (분석 모드, 버퍼 반경, 레이어, 선택 지점 등 모두 기본값으로 복원)
  const handleFullReset = () => {
    setIsPlaying(false);
    setCurrentHour(23);
    setAnalysisMode('buffer');
    setBufferRadius(800);
    setVisibleTypes({ cell: true, atm: true, suspect: true });
    setShowPath(true);
    setSelectedPointId('ATM-01');
    setLeftPanelOpen(true);
  };

  // 현재 시간·레이어 필터에 맞는 지점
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

  // 버퍼 반경 내 인접 지점 탐지
  const bufferMatches = useMemo(() => {
    if (!selectedPoint || analysisMode !== 'buffer') return [];
    const threshold = bufferRadius / 65; // 상대 좌표(%) 근사 환산
    return filteredPoints.filter((p) => {
      if (p.id === selectedPoint.id) return false;
      const dx = p.x - selectedPoint.x;
      const dy = p.y - selectedPoint.y;
      return Math.sqrt(dx * dx + dy * dy) <= threshold;
    });
  }, [selectedPoint, analysisMode, bufferRadius, filteredPoints]);

  // 클러스터 그룹 계산
  const clusters = useMemo(() => {
    if (analysisMode !== 'cluster') return [];
    const groups = [];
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

  const toggleType = (type) => {
    setVisibleTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const currentAnalysisLabel =
    ANALYSIS_MODES.find((m) => m.key === analysisMode)?.label || '기본 보기';

  return (
    <div
      id="app"
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#F5F6F9] text-[#111827]"
      style={{ fontFamily: "'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
    >
      {/* 상단 포털 헤더 (#062864) */}
      <header className="relative z-50 flex h-[64px] w-full shrink-0 items-center justify-between bg-[#062864] px-4 text-white shadow-sm sm:px-6">
        <div className="flex h-full items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white/15 ring-1 ring-white/25">
              <ShieldAlert className="h-5 w-5 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wider">CCOP</div>
              <div className="text-[10px] text-white/70">사이버범죄 수사 통합 포털</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 border-l border-white/20 pl-4 sm:pl-6">
            <span className="text-[15px] font-semibold tracking-tight sm:text-[17px]">
              워크플로우 13
            </span>
            <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white/95">
              사건 ID: 513
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-sm sm:gap-5">
          <nav className="hidden items-center gap-5 md:flex">
            <button type="button" className="text-white/90 transition hover:text-white">
              수사관리
            </button>
            <button type="button" className="text-white/75 transition hover:text-white">
              모니터링
            </button>
            <button type="button" className="text-white/75 transition hover:text-white">
              데이터 플랫폼
            </button>
          </nav>
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-medium">테스트사용자</span>
          </div>
        </div>
      </header>

      {/* 워크플로우 / 공간 시각화 탭 바 */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-gray-300 bg-[#EEF2F8] px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex h-[36px] items-center rounded-[5px] border border-[#D4DFEE] bg-white px-3.5 text-[14px] font-medium text-[#062864] shadow-sm transition hover:bg-gray-50"
          >
            워크플로우
          </button>
          <button
            type="button"
            className="flex h-[36px] items-center gap-1.5 rounded-[5px] bg-[#062864] px-3.5 text-[14px] font-semibold text-white shadow-sm"
          >
            <Layers className="h-4 w-4" />
            <span>공간 시각화 (Kepler 분석)</span>
          </button>
        </div>

        <div className="hidden items-center gap-2 text-xs text-[#475569] sm:flex">
          <Activity className="h-3.5 w-3.5 text-[#062864]" />
          <span>실시간 공간 패턴 탐지 프로토타입</span>
        </div>
      </div>

      {/* 본문 3단 레이아웃 */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* 1) 좌측: 공간 분석 패널 */}
        {leftPanelOpen && (
          <aside className="z-20 flex w-[280px] shrink-0 flex-col border-r border-[#DCE2EC] bg-white shadow-sm lg:w-[296px]">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#062864]" />
                <div>
                  <h2 className="text-[14px] font-semibold text-[#111827]">공간 분석 패널</h2>
                  <p className="text-[11px] text-[#6B7280]">사이버범죄 위치·이동 패턴 분석</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLeftPanelOpen(false)}
                className="flex items-center gap-0.5 rounded px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
                title="패널 접기"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                접기
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {/* 공간 분석 기능 */}
              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#4B5563]">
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
                        className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-left transition ${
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
                      <span>{bufferRadius.toLocaleString()} m</span>
                    </div>
                    <input
                      type="range"
                      min={200}
                      max={2500}
                      step={100}
                      value={bufferRadius}
                      onChange={(e) => setBufferRadius(Number(e.target.value))}
                      className="mt-2 w-full cursor-pointer accent-[#062864]"
                    />
                    <div className="mt-1 flex justify-between text-[10px] text-gray-500">
                      <span>200m</span>
                      <span>2,500m</span>
                    </div>
                    <p className="mt-2 text-[11px] text-[#374151]">
                      반경 내 탐지 지점:{' '}
                      <strong className="text-[#062864]">{bufferMatches.length}곳</strong>
                    </p>
                  </div>
                )}
              </section>

              {/* 지도 레이어 토글 */}
              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#4B5563]">
                  지도 레이어
                </h3>
                <div className="space-y-2">
                  {['cell', 'atm', 'suspect'].map((type) => {
                    const meta = NODE_META[type];
                    const checked = visibleTypes[type];
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleType(type)}
                        className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs transition ${
                          checked
                            ? 'border-[#CBD5E1] bg-white shadow-sm'
                            : 'border-gray-100 bg-gray-50 opacity-55'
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
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            checked ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-200 text-gray-600'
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
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs transition ${
                      showPath
                        ? 'border-[#CBD5E1] bg-white shadow-sm'
                        : 'border-gray-100 bg-gray-50 opacity-55'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium text-[#1F2937]">
                      <Navigation className="h-3.5 w-3.5 text-[#062864]" />
                      시간대별 이동 경로
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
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
            <div className="flex items-center gap-2">
              {!leftPanelOpen && (
                <button
                  type="button"
                  onClick={() => setLeftPanelOpen(true)}
                  className="flex items-center gap-1 rounded border border-[#062864] bg-white px-2.5 py-1 text-xs font-medium text-[#062864] transition hover:bg-[#EEF3FB]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  분석 패널 열기
                </button>
              )}
              <span className="text-xs font-semibold text-[#111827]">
                활성 지점 <span className="text-[#062864]">{filteredPoints.length}</span>개 / 전체{' '}
                {MOCK_POINTS.length}개
              </span>
              <span className="rounded bg-[#EEF3FB] px-2 py-0.5 text-[11px] font-semibold text-[#062864]">
                현재 분석: {currentAnalysisLabel}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[#4B5563]">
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
                      className="flex items-center justify-center border border-slate-400/25 text-[10px] font-bold text-white drop-shadow"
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
            {analysisMode === 'buffer' && selectedPoint && (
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
              ? clusters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedPointId(c.points[0].id)}
                    style={{ left: `${c.x}%`, top: `${c.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[#062864] text-sm font-bold text-white shadow-lg transition hover:scale-110"
                    title={`${c.points.length}개 지점 그룹 (총 ${c.totalCount}건)`}
                  >
                    {c.totalCount}
                  </button>
                ))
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
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 text-white shadow-md transition hover:scale-110 ${
                        isSelected
                          ? 'z-20 scale-125 border-white ring-4 ring-[#062864]/45'
                          : isInBuffer
                            ? 'z-10 border-yellow-300 ring-2 ring-yellow-400'
                            : 'border-white'
                      }`}
                      title={`${p.name} (${p.hour}:00)`}
                    >
                      <IconComp className="h-4 w-4" />
                      <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gray-900 px-1 text-[10px] font-bold text-white">
                        {p.count}
                      </span>
                    </button>
                  );
                })}
          </div>

          {/* 하단 타임라인 컨트롤 (09:00 ~ 23:00) */}
          <div className="z-10 border-t border-[#DCE2EC] bg-white px-4 py-3 shadow-inner sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="flex h-8 w-24 items-center justify-center gap-1.5 rounded bg-[#062864] text-xs font-semibold text-white transition hover:bg-[#0b3a8d]"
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
                  className="flex h-8 items-center gap-1 rounded border border-gray-300 px-3 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  처음으로
                </button>
                <button
                  type="button"
                  onClick={handleFullReset}
                  className="flex h-8 items-center gap-1 rounded border border-[#062864]/30 bg-[#EEF3FB] px-3 text-xs font-semibold text-[#062864] transition hover:bg-[#DCE7F7]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  전체 초기화
                </button>
                <span className="ml-2 flex items-center gap-1 text-xs font-semibold text-[#062864]">
                  <Clock className="h-3.5 w-3.5" />
                  기준 시각: 09:00 ~ {String(currentHour).padStart(2, '0')}:00
                </span>
              </div>

              <div className="flex min-w-[220px] flex-1 items-center gap-3">
                <span className="text-[11px] font-medium text-gray-500">09:00</span>
                <input
                  type="range"
                  min={9}
                  max={23}
                  value={currentHour}
                  onChange={(e) => setCurrentHour(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[#062864]"
                />
                <span className="text-[11px] font-medium text-gray-500">23:00</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3) 우측: 선택 지점 사건 및 거래 내역 상세 패널 */}
        <aside className="z-20 flex w-[310px] shrink-0 flex-col border-l border-[#DCE2EC] bg-white shadow-sm lg:w-[340px]">
          <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
            <FileText className="h-4 w-4 text-[#062864]" />
            <div>
              <h2 className="text-[14px] font-semibold text-[#111827]">사건 및 거래 내역</h2>
              <p className="text-[11px] text-[#6B7280]">지도에서 지점을 선택하면 상세 내역이 표시됩니다.</p>
            </div>
          </div>

          {selectedPoint ? (
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* 지점 요약 카드 */}
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${NODE_META[selectedPoint.type].badgeBg} ${NODE_META[selectedPoint.type].badgeText}`}
                  >
                    {NODE_META[selectedPoint.type].label}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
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
                <h3 className="mt-2.5 text-[15px] font-bold text-[#111827]">{selectedPoint.name}</h3>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#4B5563]">
                  <MapPin className="h-3 w-3 text-gray-400" />
                  {selectedPoint.region}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#374151]">{selectedPoint.summary}</p>
              </div>

              {/* 사건 메타데이터 */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5">
                  <div className="text-[11px] text-[#6B7280]">사건번호</div>
                  <div className="mt-0.5 font-semibold text-[#111827]">{selectedPoint.caseId}</div>
                </div>
                <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5">
                  <div className="text-[11px] text-[#6B7280]">발생 시각</div>
                  <div className="mt-0.5 font-semibold text-[#111827]">{selectedPoint.hour}:00 경</div>
                </div>
                <div className="col-span-2 rounded-md border border-[#E5E7EB] bg-white p-2.5">
                  <div className="flex items-center gap-1 text-[11px] text-[#6B7280]">
                    <UserCheck className="h-3 w-3" /> 연관 대상 / 피의자
                  </div>
                  <div className="mt-0.5 font-semibold text-[#111827]">{selectedPoint.suspect}</div>
                </div>
              </div>

              {/* 상세 거래 / 통신 내역 */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-[#374151]">
                  상세 거래 · 통신 내역 ({selectedPoint.transactions.length}건)
                </h4>
                <div className="space-y-2">
                  {selectedPoint.transactions.map((tx, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-[#E5E7EB] bg-white p-2.5 text-xs transition hover:border-[#CBD5E1]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#062864]">
                          {tx.time} · {tx.type}
                        </span>
                        {tx.amount && <span className="font-bold text-red-600">{tx.amount}</span>}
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
      </div>
    </div>
  );
}