export type ExtractType = '지능망' | '일반전화' | string;

export interface CallRecord {
  /** 고유 식별자 */
  id: string;
  /** 업체명 (예: KT유선) */
  carrier: string;
  /** 순번 */
  seq: number;
  /** 추출구분 (예: 지능망, 일반전화) */
  extractType: ExtractType;
  /** 추출지역 (예: 서울, 경기/강원, 부산/경남) */
  region: string;
  /** 제공범위 (예: 이동, 시내) */
  scope: string;
  /** 발착구분 (예: 착신, 발신) */
  direction: string;
  /** 발신번호 */
  callerNumber: string;
  /** 통화월일 (YYYY-MM-DD) */
  callDate: string;
  /** 통화시분초 (HH:MM:SS) */
  callTime: string;
  /** UNIX timestamp (ms) */
  timestamp: number;
  /** 착신번호 */
  calleeNumber: string;
  /** 통화초(1/10) 원본 숫자값 */
  durationSec: number;
  /** 국가명 */
  country: string;
  /** 지능망번호 */
  intelligentNumber: string;
  /** 과금번호 */
  billingNumber: string;
  /** IP번호 */
  ipAddress: string;
  /** 지역번호/국번/추출지역 기반 추정 위도 */
  lat: number;
  /** 지역번호/국번/추출지역 기반 추정 경도 */
  lng: number;
  /** 추정 행정구역 라벨 */
  locationLabel: string;
  /** 좌표 추정 근거 */
  locationSource: string;
  /** 좌표 변환 상태 */
  coordStatus: CoordStatus;
  /** 원본 위도 셀 값 (없으면 빈 문자열) */
  rawLat: string;
  /** 원본 경도 셀 값 (없으면 빈 문자열) */
  rawLng: string;
  /** 원본 좌표 오류/결측 사유 */
  rawCoordError: string;
  /** 표준 필드 외 기타 상세 컬럼 값 */
  extraFields: Record<string, string>;
}

export type CoordStatus = 'exact' | 'inferred' | 'missing' | 'error';
export type DetectedCrs = 'EPSG:4326' | 'EPSG:5179' | 'EPSG:5186' | 'unknown';
export type CoordResolutionMode = 'infer' | 'strict';

export interface ColumnMapping {
  callerColumn: string;
  calleeColumn: string;
  latColumn: string;
  lngColumn: string;
  dateColumn: string;
  timeColumn: string;
  durationColumn: string;
  regionColumn: string;
  carrierColumn: string;
  extractTypeColumn: string;
  scopeColumn: string;
  directionColumn: string;
  countryColumn: string;
  intelligentNumberColumn: string;
  billingNumberColumn: string;
  ipColumn: string;
  seqColumn: string;
}

export interface RawTableDataset {
  fileName: string;
  sourceFormat: 'CSV' | 'XLSX' | 'RDB/JSON';
  headers: string[];
  rows: Record<string, string>[];
}

export interface StandardizationReport {
  mapping: ColumnMapping;
  confidence: 'high' | 'medium' | 'low';
  detectedCrs: DetectedCrs;
  crsAmbiguous: boolean;
  crsMessage: string;
  hasExplicitLatLngColumns: boolean;
  totalCount: number;
  exactCoordCount: number;
  inferredCoordCount: number;
  convertedCoordCount: number;
  missingCoordCount: number;
  errorCoordCount: number;
  unmappedDetailColumns: string[];
}

export interface CallerMarkerGroup {
  callerNumber: string;
  lat: number;
  lng: number;
  locationLabel: string;
  locationSource: string;
  extractType: ExtractType;
  ipAddress: string;
  records: CallRecord[];
  /** 현재 타임랩스 시점 기준 누적된 레코드 */
  visibleRecords: CallRecord[];
  /** 가장 최근 발생 레코드 */
  latestRecord: CallRecord;
  /** 현재 시점에서 방금 활성화된(직전 윈도우 내) 호출 여부 */
  isActiveNow: boolean;
}

export type SpeedUnit = 'sec' | 'min' | 'hour';
export type LabelMode = 'off' | 'time' | 'detail';
export type BasemapMode = 'normal' | 'satellite';
export type LeftPanelTab = 'layers' | 'filter' | null;
export type RightPanelMode = 'realtime' | 'analysis';
export type VisLayerType = 'heatmap' | 'buffer' | 'grid' | 'cluster';

export interface DataFilterState {
  extractType: string;
  region: string;
  caller: string;
  callee: string;
  carrier: string;
}

export type DynamicFilterKind = 'categorical' | 'numeric' | 'time';

export interface DynamicSpatialFilter {
  id: string;
  fieldKey: string;
  kind: DynamicFilterKind;
  /** Selected values for categorical filters (empty array = all selected) */
  selectedValues: string[];
  /** Numeric or timestamp range bounds */
  minVal: number | null;
  maxVal: number | null;
}

export interface TimelapseRange {
  startMs: number;
  endMs: number;
}

export interface MapCaptureBridge {
  getCanvas: () => HTMLCanvasElement | null;
  project: (lng: number, lat: number) => { x: number; y: number } | null;
  getSize: () => { width: number; height: number };
}

export interface SpatialVisLayer {
  id: string;
  name: string;
  type: VisLayerType;
  opacity: number; // 0..100
  color: string;
  weightByDuration: boolean;
  visible: boolean;
  filterCaller: string;
  filterCallee: string;
  filterCarrier: string;
  filterExtractType: string;
  filterRegion: string;
}

export interface PoiLayerState {
  bank: boolean;
  cctv: boolean;
  police: boolean;
  wifi: boolean;
}

export interface BurnerFinding {
  id: string;
  category: '동일 IP 공유' | '반복 발신' | '단시간 연속 발신';
  severity: 'high' | 'medium';
  title: string;
  description: string;
  keyIdentifier: string;
  recordCount: number;
  records: CallRecord[];
  lat: number;
  lng: number;
}
