export type ExceptionCategory =
  | '런타임 · 렌더링'
  | '파일 업로드 · 파싱'
  | '지도 · WebGL'
  | '좌표 · 데이터 검증'
  | '필터 · 타임랩스'
  | '비디오 · 이미지 저장';

export interface ExceptionRule {
  code: string;
  category: ExceptionCategory;
  title: string;
  condition: string;
  handling: string;
  target: string;
}

export const EXCEPTION_RULES: ExceptionRule[] = [
  {
    code: 'EX-SYS-01',
    category: '런타임 · 렌더링',
    title: 'React 렌더링 예외 차단',
    condition: '하위 컴포넌트 렌더링 중 예기치 않은 JavaScript 오류가 발생한 경우',
    handling: 'Error Boundary가 화면 전체 중단을 방지하고 복구 안내 화면과 재시도/새로고침 버튼을 제공',
    target: 'AppErrorBoundary.tsx · main.tsx',
  },
  {
    code: 'EX-SYS-02',
    category: '런타임 · 렌더링',
    title: '전역 비동기 오류 감지',
    condition: '처리되지 않은 Promise 거부(unhandledrejection) 또는 전역 런타임 오류 발생 시',
    handling: '브라우저 콘솔 크래시로 끝나지 않도록 사용자 안내 토스트를 표시하고 작업 흐름을 유지',
    target: 'App.tsx',
  },
  {
    code: 'EX-IO-01',
    category: '파일 업로드 · 파싱',
    title: '초기 데이터 네트워크 오류·타임아웃',
    condition: '기본 CSV 요청이 HTTP 오류를 반환하거나 15초 이상 응답이 없는 경우',
    handling: 'AbortController로 요청을 중단하고 오류 원인, 다시 시도 버튼, 파일 직접 선택 버튼을 제공',
    target: 'App.tsx',
  },
  {
    code: 'EX-IO-02',
    category: '파일 업로드 · 파싱',
    title: '지원하지 않는 파일 확장자',
    condition: '.csv, .xlsx, .xls, .json 이외의 형식 파일을 업로드한 경우',
    handling: '파싱 전에 즉시 차단하고 허용 형식 안내 토스트 표시 후 파일 입력값 초기화',
    target: 'App.tsx',
  },
  {
    code: 'EX-IO-03',
    category: '파일 업로드 · 파싱',
    title: '빈 파일 및 용량 초과(20MB)',
    condition: '파일 크기가 0바이트이거나 20MB를 초과하는 경우',
    handling: '메모리 과부하를 방지하기 위해 업로드를 사전 차단하고 안내 메시지를 표시',
    target: 'App.tsx',
  },
  {
    code: 'EX-IO-04',
    category: '파일 업로드 · 파싱',
    title: '손상된 CSV · XLSX · JSON 파싱 오류',
    condition: 'JSON 문법 오류, 시트 없음, 헤더만 존재, 깨진 Excel 바이너리 업로드 시',
    handling: '형식별 try/catch로 포착하여 구체적인 한국어 오류 메시지를 반환하고 기존 화면 유지',
    target: 'autoSchemaMapper.ts · App.tsx',
  },
  {
    code: 'EX-IO-05',
    category: '파일 업로드 · 파싱',
    title: '필수 발신번호 컬럼 누락 · 0건 결과',
    condition: '업로드 자료에서 발신번호 컬럼을 찾지 못하거나 유효 레코드가 0건인 경우',
    handling: '기존 분석 데이터를 보존하고 경고 토스트로 누락 항목을 명확히 안내',
    target: 'App.tsx · autoSchemaMapper.ts',
  },
  {
    code: 'EX-MAP-01',
    category: '지도 · WebGL',
    title: 'WebGL 미지원 · 지도 초기화 실패',
    condition: '브라우저에서 WebGL 컨텍스트를 생성하지 못하거나 MapLibre 초기화가 실패한 경우',
    handling: '예외를 포착해 지도 영역에 대체 안내 화면과 새로고침 안내를 표시',
    target: 'SpatialMapView.tsx',
  },
  {
    code: 'EX-MAP-02',
    category: '지도 · WebGL',
    title: 'WebGL 컨텍스트 손실·복구',
    condition: 'GPU 리소스 부족 또는 탭 백그라운드 전환으로 WebGL 컨텍스트가 손실된 경우',
    handling: '기본 동작을 차단하고 복구 대기 안내 배너를 표시한 뒤 복원 이벤트 시 자동 해제',
    target: 'SpatialMapView.tsx',
  },
  {
    code: 'EX-MAP-03',
    category: '지도 · WebGL',
    title: '배경 지도 타일·워커 오류 분리 처리',
    condition: '외부 타일 서버 지연/차단(403·네트워크 오류) 또는 워커 오류가 발생한 경우',
    handling: '타일 실패 시 내장 한반도 벡터 배경으로 안전하게 유지하고 경로선·마커 레이어는 중단 없이 렌더링',
    target: 'SpatialMapView.tsx',
  },
  {
    code: 'EX-MAP-04',
    category: '지도 · WebGL',
    title: '스타일 로딩 중 경로선·레이어 누락 방지',
    condition: '외부 타일 로딩 지연 중 map.isStyleLoaded()가 false를 반환하여 경로선 갱신이 누락되는 경우',
    handling: 'styledata/load 기반 준비 상태(styleReadyRef)와 소스 존재 확인으로 마커 간 경로선을 즉시 반영',
    target: 'SpatialMapView.tsx',
  },
  {
    code: 'EX-MAP-05',
    category: '지도 · WebGL',
    title: '비유효 좌표 이동 · 팝업 영역 이탈 방지',
    condition: 'NaN/Infinity 좌표로 flyTo·project 호출 또는 화면 가장자리 마커 클릭 시',
    handling: 'Number.isFinite 검증으로 지도 이동 예외를 차단하고 팝업 위치를 컨테이너 내부로 클램핑',
    target: 'SpatialMapView.tsx · App.tsx',
  },
  {
    code: 'EX-DAT-01',
    category: '좌표 · 데이터 검증',
    title: '위·경도 누락 · 형식 오류 · 범위 이탈',
    condition: '좌표 컬럼 없음, 빈 값, 비숫자 문자열, WGS84 범위(-90~90, -180~180) 이탈 시',
    handling: '오류 건수 집계 및 사유 기록, 표준화 결과 테이블에 노란색 행 강조 표시',
    target: 'autoSchemaMapper.ts · DataTableModal.tsx',
  },
  {
    code: 'EX-DAT-02',
    category: '좌표 · 데이터 검증',
    title: '불명확한 좌표계(CRS) 감지',
    condition: '한반도 WGS84 표준 범위 이탈 또는 미터 단위 투영 좌표(EPSG:5179/5186) 감지 시',
    handling: '자동 인식 경고 배너를 상단에 표시하고 사용자가 좌표계 검증 결과를 즉시 확인하도록 유도',
    target: 'autoSchemaMapper.ts · DataTableModal.tsx',
  },
  {
    code: 'EX-DAT-03',
    category: '좌표 · 데이터 검증',
    title: '통화 시간(음수·NaN) 및 일시 형식 예외',
    condition: '통화초가 음수/문자열이거나 통화 일시를 Date.parse로 해석하지 못한 경우',
    handling: '통화 시간은 0 이상 유한 숫자로 보정하고, 비정상 일시는 기본 기준값으로 안전 처리하여 타임라인 NaN 방지',
    target: 'autoSchemaMapper.ts',
  },
  {
    code: 'EX-FLT-01',
    category: '필터 · 타임랩스',
    title: '필터 결과 0건 및 단일 시점 구간',
    condition: '다중 필터 또는 구간 설정 결과 레코드가 0건이거나 시작·종료 시각이 동일한 경우',
    handling: '자동 재생 중단, 재생·녹화 버튼 비활성화, 구간 분모 0 나누기(NaN) 방지를 위해 최소 폭 1ms 보장',
    target: 'App.tsx · TimelapseDock.tsx',
  },
  {
    code: 'EX-FLT-02',
    category: '필터 · 타임랩스',
    title: '슬라이더 역전 구간·범위 이탈 보정',
    condition: '시작 시각이 종료 시각을 초과하거나 데이터 전체 범위를 벗어난 값이 입력된 경우',
    handling: 'effectiveMinMs/effectiveMaxMs로 자동 클램핑하고 재생 커서를 유효 구간 내부로 고정',
    target: 'App.tsx · TimelapseDock.tsx',
  },
  {
    code: 'EX-EXP-01',
    category: '비디오 · 이미지 저장',
    title: '비디오 녹화 브라우저 미지원 · 빈 출력',
    condition: 'MediaRecorder 또는 captureStream 미지원 브라우저, 녹화 오류, 0바이트 결과 생성 시',
    handling: '사전 기능 검사 및 onerror 포착으로 안내 메시지 표시, finally 블록에서 트랙/상태 자원 정리',
    target: 'timelapseVideoRecorder.ts · App.tsx',
  },
  {
    code: 'EX-EXP-02',
    category: '비디오 · 이미지 저장',
    title: '지도 PNG 캡처 제한(CORS·Tainted Canvas)',
    condition: '타일 CORS 정책 등으로 canvas.toDataURL 호출이 차단되거나 빈 값이 반환된 경우',
    handling: '예외 포착 후 현재 표시된 통화 내역 CSV 자동 저장으로 안전하게 대체하고 안내 토스트 표시',
    target: 'SpatialMapView.tsx · App.tsx',
  },
  {
    code: 'EX-EXP-03',
    category: '비디오 · 이미지 저장',
    title: '표준화 CSV 빈 목록 저장 차단',
    condition: '검색·필터 결과 0건 상태에서 표준화 CSV 저장 버튼을 클릭한 경우',
    handling: '빈 파일 다운로드를 방지하고 안내 상태를 유지(버튼 비활성화)',
    target: 'DataTableModal.tsx',
  },
];
