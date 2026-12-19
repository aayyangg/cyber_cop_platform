import type { LucideIcon } from 'lucide-react';
import {
  Radio,
  Landmark,
  AlertTriangle,
  CircleDot,
  Grid,
  Flame,
  GitMerge,
  MapPin,
} from 'lucide-react';

export type PointType = 'cell' | 'atm' | 'suspect';
export type RiskLevel = '높음' | '중간' | '낮음';
export type AnalysisMode = 'buffer' | 'grid' | 'heatmap' | 'cluster' | 'none';

export interface TransactionRecord {
  time: string;
  type: string;
  amount?: string;
  target: string;
  note: string;
}

export interface CrimePoint {
  id: string;
  name: string;
  type: PointType;
  region: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  hour: number;
  count: number;
  caseId: string;
  suspect: string;
  risk: RiskLevel;
  summary: string;
  transactions: TransactionRecord[];
}

export interface NodeMeta {
  label: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  border: string;
  Icon: LucideIcon;
}

export interface AnalysisModeItem {
  key: AnalysisMode;
  label: string;
  desc: string;
  Icon: LucideIcon;
}

export interface ClusterGroup {
  id: string;
  x: number;
  y: number;
  points: CrimePoint[];
  totalCount: number;
}

export const MOCK_POINTS: CrimePoint[] = [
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

export const NODE_META: Record<PointType, NodeMeta> = {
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

export const ANALYSIS_MODES: AnalysisModeItem[] = [
  { key: 'buffer', label: '버퍼 분석', desc: '선택 지점 반경 내 연관 사건 탐색', Icon: CircleDot },
  { key: 'grid', label: '그리드 밀도 분석', desc: '격자 구역별 발생 건수 시각화', Icon: Grid },
  { key: 'heatmap', label: '히트맵', desc: '통화·인출 밀집 구역 열지도', Icon: Flame },
  { key: 'cluster', label: '클러스터링', desc: '인접 기지국·ATM 그룹 집계', Icon: GitMerge },
  { key: 'none', label: '기본 마커 보기', desc: '개별 위치 포인트 표시', Icon: MapPin },
];

export const LAYER_ORDER: PointType[] = ['cell', 'atm', 'suspect'];

export interface ActivityEvent {
  id: string;
  pointId: string;
  pointName: string;
  pointType: PointType;
  region: string;
  caseId: string;
  suspect: string;
  hour: number;
  minute: number;
  sortKey: number;
  time: string;
  type: string;
  target: string;
  amount?: string;
  note: string;
}

export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export const BASE_STEP_INTERVAL_MS = 900;

export const TIMELINE_EVENTS: ActivityEvent[] = MOCK_POINTS.flatMap((point) =>
  point.transactions.map((tx, idx) => {
    const [hStr, mStr] = tx.time.split(':');
    const hour = Number(hStr);
    const minute = Number(mStr);
    return {
      id: `${point.id}-TX-${idx}`,
      pointId: point.id,
      pointName: point.name,
      pointType: point.type,
      region: point.region,
      caseId: point.caseId,
      suspect: point.suspect,
      hour,
      minute,
      sortKey: hour * 60 + minute,
      time: tx.time,
      type: tx.type,
      target: tx.target,
      amount: tx.amount,
      note: tx.note,
    };
  })
).sort((a, b) => a.sortKey - b.sortKey);
