import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  AlertTriangle,
  Download,
  MapPin,
  Sparkles,
  Table2,
  RotateCcw,
  MoreVertical,
  ArrowUp,
  ArrowDown,
  Pin,
  Filter,
  ShieldCheck,
} from 'lucide-react';
import { EXCEPTION_RULES } from '../data/exceptionRules';
import type {
  CallRecord,
  DetectedCrs,
  RawTableDataset,
  StandardizationReport,
} from '../types/callRecord';
import { exportRecordsToCsv, formatDuration } from '../utils/callDataParser';
import {
  GridColumnMenu,
  TYPE_BADGE_META,
  FILTER_OP_LABEL,
  compareGridValues,
  inferColumnDataType,
  matchesGridFilter,
  type GridColumnFilter,
  type GridDataType,
  type GridViewState,
} from './GridColumnMenu';

export type DataModalTab = 'standard' | 'raw' | 'exceptions';

interface DataTableModalProps {
  open: boolean;
  initialTab?: DataModalTab;
  dataset: RawTableDataset | null;
  records: CallRecord[];
  report: StandardizationReport | null;
  selectedCrs: DetectedCrs;
  onClose: () => void;
  onLocateRecord: (record: CallRecord) => void;
}

type StandardRowFilter = 'all' | 'ok' | 'error';

interface ActiveMenuTarget {
  tab: DataModalTab;
  colKey: string;
  anchorRect: DOMRect;
}

const CONFIDENCE_LABEL: Record<StandardizationReport['confidence'], string> = {
  high: '높음',
  medium: '보통',
  low: '낮음',
};

interface StandardColumnDef {
  key: string;
  defaultLabel: string;
  minWidth: number;
  getText: (rec: CallRecord, errorReasons: string[]) => string;
}

function getRecordErrorReasons(rec: CallRecord): string[] {
  const reasons: string[] = [];
  if (!rec.callerNumber) reasons.push('발신번호 누락');
  if (!rec.callDate || !rec.callTime) reasons.push('통화 시작 시간 누락');
  if (rec.rawCoordError) {
    reasons.push(rec.rawCoordError);
  } else if (rec.coordStatus === 'missing') {
    reasons.push('좌표 누락');
  } else if (rec.coordStatus === 'error') {
    reasons.push('좌표 오류');
  }
  return reasons;
}

function createStandardGridState(): GridViewState {
  return {
    sort: { colKey: 'seq', dir: 'asc' },
    pinnedCols: [],
    hiddenCols: [],
    renamedCols: {},
    filters: {},
  };
}

function createRawGridState(): GridViewState {
  return {
    sort: null,
    pinnedCols: [],
    hiddenCols: [],
    renamedCols: {},
    filters: {},
  };
}

const STANDARD_COLUMNS: StandardColumnDef[] = [
  {
    key: 'seq',
    defaultLabel: '순번',
    minWidth: 108,
    getText: (rec) => String(rec.seq),
  },
  {
    key: 'callerNumber',
    defaultLabel: '분석 대상 (발신번호)',
    minWidth: 176,
    getText: (rec) => rec.callerNumber || '',
  },
  {
    key: 'lat',
    defaultLabel: '위도',
    minWidth: 120,
    getText: (rec) => (Number.isFinite(rec.lat) ? rec.lat.toFixed(4) : ''),
  },
  {
    key: 'lng',
    defaultLabel: '경도',
    minWidth: 120,
    getText: (rec) => (Number.isFinite(rec.lng) ? rec.lng.toFixed(4) : ''),
  },
  {
    key: 'location',
    defaultLabel: '위치 정보 (위치 기준)',
    minWidth: 205,
    getText: (rec) => [rec.locationLabel, rec.locationSource].filter(Boolean).join(' '),
  },
  {
    key: 'startTime',
    defaultLabel: '통화 시작 시간',
    minWidth: 175,
    getText: (rec) => `${rec.callDate} ${rec.callTime}`.trim(),
  },
  {
    key: 'duration',
    defaultLabel: '통화 시간',
    minWidth: 124,
    getText: (rec) => formatDuration(rec.durationSec),
  },
  {
    key: 'status',
    defaultLabel: '상태 / 오류 내용',
    minWidth: 215,
    getText: (rec, reasons) =>
      reasons.length > 0
        ? rec.coordStatus === 'inferred'
          ? `추정 변환 · ${reasons.join(', ')}`
          : reasons.join(', ')
        : '정상 변환',
  },
  {
    key: 'details',
    defaultLabel: '기타 상세 정보',
    minWidth: 220,
    getText: (rec) =>
      [
        rec.calleeNumber ? `착신 ${rec.calleeNumber}` : '',
        rec.extractType || '',
        rec.ipAddress ? `IP ${rec.ipAddress}` : '',
        rec.carrier || '',
        ...Object.entries(rec.extraFields)
          .filter(([, v]) => Boolean(v))
          .map(([k, v]) => `${k} ${v}`),
      ]
        .filter(Boolean)
        .join(' · '),
  },
];

export const DataTableModal: React.FC<DataTableModalProps> = ({
  open,
  initialTab = 'standard',
  dataset,
  records,
  report,
  selectedCrs,
  onClose,
  onLocateRecord,
}) => {
  const [tab, setTab] = useState<DataModalTab>(initialTab);
  const [activeMenu, setActiveMenu] = useState<ActiveMenuTarget | null>(null);

  // Standardized tab state (default sorted ascending by 순번 / seq)
  const [stdQuery, setStdQuery] = useState('');
  const [stdFilter, setStdFilter] = useState<StandardRowFilter>('all');
  const [stdGrid, setStdGrid] = useState<GridViewState>(() => createStandardGridState());

  // Raw table tab state (pure raw table + search + 3-dot grid menu/filter)
  const [rawQuery, setRawQuery] = useState('');
  const [rawGrid, setRawGrid] = useState<GridViewState>(() => createRawGridState());

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setActiveMenu(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setRawQuery('');
    setRawGrid(createRawGridState());
    setStdGrid(createStandardGridState());
    setActiveMenu(null);
  }, [dataset?.fileName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeMenu) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, activeMenu]);

  // Enrich standardized rows once
  const enrichedStandardRows = useMemo(() => {
    return records.map((rec) => {
      const errorReasons = getRecordErrorReasons(rec);
      const hasError = errorReasons.length > 0;
      return { rec, errorReasons, hasError };
    });
  }, [records]);

  const errorRowCount = useMemo(
    () => enrichedStandardRows.filter((item) => item.hasError).length,
    [enrichedStandardRows],
  );

  // Column data types (auto-inferred)
  const stdColumnTypes = useMemo(() => {
    const map: Record<string, GridDataType> = {};
    for (const col of STANDARD_COLUMNS) {
      const vals = enrichedStandardRows.map((item) => col.getText(item.rec, item.errorReasons));
      map[col.key] = inferColumnDataType(vals, col.defaultLabel);
    }
    return map;
  }, [enrichedStandardRows]);

  const rawColumnTypes = useMemo(() => {
    const map: Record<string, GridDataType> = {};
    if (!dataset) return map;
    for (const h of dataset.headers) {
      const vals = dataset.rows.map((r) => r[h] ?? '');
      map[h] = inferColumnDataType(vals, h);
    }
    return map;
  }, [dataset]);

  // Visible ordered columns (pinned first, excluding hidden)
  const visibleStdColumns = useMemo(() => {
    const excluded = new Set(stdGrid.hiddenCols);
    const list = STANDARD_COLUMNS.filter((c) => !excluded.has(c.key));
    const pinnedSet = new Set(stdGrid.pinnedCols);
    return [
      ...list.filter((c) => pinnedSet.has(c.key)),
      ...list.filter((c) => !pinnedSet.has(c.key)),
    ];
  }, [stdGrid.hiddenCols, stdGrid.pinnedCols]);

  const visibleRawHeaders = useMemo(() => {
    if (!dataset) return [];
    const excluded = new Set(rawGrid.hiddenCols);
    const list = dataset.headers.filter((h) => !excluded.has(h));
    const pinnedSet = new Set(rawGrid.pinnedCols);
    return [
      ...list.filter((h) => pinnedSet.has(h)),
      ...list.filter((h) => !pinnedSet.has(h)),
    ];
  }, [dataset, rawGrid.hiddenCols, rawGrid.pinnedCols]);

  // Sticky left offsets for pinned columns
  const stdPinnedOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let acc = 0;
    for (const col of visibleStdColumns) {
      if (!stdGrid.pinnedCols.includes(col.key)) break;
      offsets[col.key] = acc;
      acc += col.minWidth;
    }
    return offsets;
  }, [visibleStdColumns, stdGrid.pinnedCols]);

  const rawPinnedOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let acc = 48; // row index '#' column width
    for (const h of visibleRawHeaders) {
      if (!rawGrid.pinnedCols.includes(h)) break;
      offsets[h] = acc;
      acc += 136;
    }
    return offsets;
  }, [visibleRawHeaders, rawGrid.pinnedCols]);

  // Filtered + Sorted standardized rows (default: seq ASC)
  const filteredStandardRows = useMemo(() => {
    const q = stdQuery.trim().toLowerCase();
    const activeFilters = Object.entries(stdGrid.filters);

    const filtered = enrichedStandardRows.filter(({ rec, errorReasons, hasError }) => {
      if (stdFilter === 'ok' && hasError) return false;
      if (stdFilter === 'error' && !hasError) return false;

      if (q) {
        const hay = [
          rec.callerNumber,
          rec.calleeNumber,
          rec.locationLabel,
          rec.locationSource,
          rec.callDate,
          rec.callTime,
          rec.ipAddress,
          rec.region,
          rec.carrier,
          ...errorReasons,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const [colKey, filter] of activeFilters) {
        const colDef = STANDARD_COLUMNS.find((c) => c.key === colKey);
        if (!colDef) continue;
        const text = colDef.getText(rec, errorReasons);
        if (!matchesGridFilter(text, filter)) return false;
      }

      return true;
    });

    if (stdGrid.sort) {
      const { colKey, dir } = stdGrid.sort;
      const colDef = STANDARD_COLUMNS.find((c) => c.key === colKey);
      const dataType = stdColumnTypes[colKey] ?? 'text';
      if (colDef) {
        filtered.sort((a, b) => {
          let cmp = 0;
          if (colKey === 'seq') {
            cmp = a.rec.seq - b.rec.seq;
          } else if (colKey === 'duration') {
            cmp = a.rec.durationSec - b.rec.durationSec;
          } else if (colKey === 'startTime') {
            cmp = a.rec.timestamp - b.rec.timestamp || a.rec.seq - b.rec.seq;
          } else {
            cmp = compareGridValues(
              colDef.getText(a.rec, a.errorReasons),
              colDef.getText(b.rec, b.errorReasons),
              dataType,
            );
          }
          return dir === 'asc' ? cmp : -cmp;
        });
      }
    }

    return filtered;
  }, [enrichedStandardRows, stdQuery, stdFilter, stdGrid.filters, stdGrid.sort, stdColumnTypes]);

  // Filtered + Sorted raw rows
  const filteredRawRows = useMemo(() => {
    if (!dataset) return [];
    const q = rawQuery.trim().toLowerCase();
    const activeFilters = Object.entries(rawGrid.filters);

    const filtered = dataset.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => {
        if (q) {
          const joined = dataset.headers
            .map((h) => row[h] ?? '')
            .join(' ')
            .toLowerCase();
          if (!joined.includes(q)) return false;
        }
        for (const [colKey, filter] of activeFilters) {
          if (!matchesGridFilter(row[colKey] ?? '', filter)) return false;
        }
        return true;
      });

    if (rawGrid.sort) {
      const { colKey, dir } = rawGrid.sort;
      const dataType = rawColumnTypes[colKey] ?? 'text';
      filtered.sort((a, b) => {
        const cmp = compareGridValues(a.row[colKey] ?? '', b.row[colKey] ?? '', dataType);
        return dir === 'asc' ? cmp : -cmp;
      });
    }

    return filtered;
  }, [dataset, rawQuery, rawGrid.filters, rawGrid.sort, rawColumnTypes]);

  if (!open || !dataset || !report) return null;

  const coordIssueTotal = report.missingCoordCount + report.errorCoordCount;
  const hasAnyError = report.crsAmbiguous || coordIssueTotal > 0 || errorRowCount > 0;
  const isCriticalError =
    report.totalCount === 0 || (!report.mapping.callerColumn && report.errorCoordCount > 0);

  const autoRecognitionStatusText = isCriticalError
    ? '필수 항목 인식 실패'
    : hasAnyError
      ? `자동 인식 오류·누락 감지 (신뢰도 ${CONFIDENCE_LABEL[report.confidence]})`
      : `자동 인식 완료 (신뢰도 ${CONFIDENCE_LABEL[report.confidence]})`;

  const updateGrid = (
    targetTab: DataModalTab,
    updater: (prev: GridViewState) => GridViewState,
  ) => {
    if (targetTab === 'standard') {
      setStdGrid(updater);
    } else {
      setRawGrid(updater);
    }
  };

  const openColumnMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    targetTab: DataModalTab,
    colKey: string,
  ) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setActiveMenu((prev) =>
      prev && prev.tab === targetTab && prev.colKey === colKey
        ? null
        : { tab: targetTab, colKey, anchorRect: rect },
    );
  };

  // Resolve metadata for currently open 3-dot mini popover menu
  const menuMeta = (() => {
    if (!activeMenu) return null;
    const isStd = activeMenu.tab === 'standard';
    const grid = isStd ? stdGrid : rawGrid;
    const colKey = activeMenu.colKey;

    let colLabel = colKey;
    let columnValues: string[] = [];

    if (isStd) {
      const def = STANDARD_COLUMNS.find((c) => c.key === colKey);
      if (!def) return null;
      colLabel = grid.renamedCols[colKey] ?? def.defaultLabel;
      columnValues = filteredStandardRows.map((item) => def.getText(item.rec, item.errorReasons));
    } else {
      colLabel = grid.renamedCols[colKey] ?? colKey;
      columnValues = filteredRawRows.map(({ row }) => row[colKey] ?? '');
    }

    const distinctSet = new Set<string>();
    const allVals = isStd
      ? (() => {
          const def = STANDARD_COLUMNS.find((c) => c.key === colKey);
          return def ? enrichedStandardRows.map((item) => def.getText(item.rec, item.errorReasons)) : [];
        })()
      : dataset.rows.map((r) => r[colKey] ?? '');
    for (const v of allVals) {
      const trimmed = v.trim();
      if (trimmed) distinctSet.add(trimmed);
      if (distinctSet.size > 15) break;
    }

    return {
      tab: activeMenu.tab,
      colKey,
      colLabel,
      isPinned: grid.pinnedCols.includes(colKey),
      activeFilter: grid.filters[colKey],
      distinctValues: Array.from(distinctSet).sort(),
      columnValues,
      anchorRect: activeMenu.anchorRect,
    };
  })();

  const stdFilterEntries = Object.entries(stdGrid.filters);
  const stdHiddenCount = stdGrid.hiddenCols.length;
  const rawFilterEntries = Object.entries(rawGrid.filters);
  const rawHiddenCount = rawGrid.hiddenCols.length;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-table-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[86vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-[8px] border border-[#cbd5e1] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#e5e7eb] bg-[#f8fafc] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="data-table-modal-title"
              className="text-[16px] font-semibold text-[#1f242d]"
            >
              표준화 결과 · 원본 테이블 조회
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-[#5a6270]">
              <span className="font-mono">{dataset.fileName}</span> · {dataset.sourceFormat} · 총{' '}
              <span className="font-mono tabular-nums">{dataset.rows.length}</span>행 · 컬럼{' '}
              <span className="font-mono tabular-nums">{dataset.headers.length}</span>개
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="창 닫기"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#64748b] hover:bg-[#e5e7eb] hover:text-[#1f242d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#e5e7eb] bg-white px-5">
          <div className="flex h-[42px] items-center gap-5" role="tablist" aria-label="결과 조회 탭">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'standard'}
              onClick={() => {
                setTab('standard');
                setActiveMenu(null);
              }}
              className={`relative flex h-full cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0.5 text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                tab === 'standard' ? 'text-[#003478]' : 'text-[#64748b] hover:text-[#1f242d]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              표준화 결과
              {tab === 'standard' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#003478]" />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'raw'}
              onClick={() => {
                setTab('raw');
                setActiveMenu(null);
              }}
              className={`relative flex h-full cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0.5 text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                tab === 'raw' ? 'text-[#003478]' : 'text-[#64748b] hover:text-[#1f242d]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              원본 테이블 조회
              {tab === 'raw' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#003478]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'exceptions'}
              onClick={() => {
                setTab('exceptions');
                setActiveMenu(null);
              }}
              className={`relative flex h-full cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0.5 text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                tab === 'exceptions' ? 'text-[#003478]' : 'text-[#64748b] hover:text-[#1f242d]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              예외 처리 기준
              {tab === 'exceptions' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#003478]" />
              )}
            </button>
          </div>

          {tab === 'standard' && (
            <button
              type="button"
              disabled={filteredStandardRows.length === 0}
              onClick={() =>
                exportRecordsToCsv(
                  filteredStandardRows.map((item) => item.rec),
                  `표준화결과_${new Date().toISOString().slice(0, 10)}.csv`,
                )
              }
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[11.5px] font-medium text-[#1f242d] hover:bg-[#f1f5f9] whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              표준화 CSV 저장
            </button>
          )}
        </div>

        {/* ================= TAB 1: STANDARDIZATION RESULT ================= */}
        {tab === 'standard' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Auto-Recognition Error Banner Only */}
            {hasAnyError && (
              <div className="flex shrink-0 items-start gap-2 border-b border-[#fde047] bg-[#fef9c3] px-5 py-2.5 text-[12px] text-[#713f12] sm:items-center">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#a16207] sm:mt-0" />
                <div className="min-w-0">
                  <div className="font-semibold">
                    자동 인식 상태: {autoRecognitionStatusText}
                  </div>
                  <div className="mt-0.5 text-[11.5px] opacity-90">
                    {report.crsMessage}
                    {errorRowCount > 0 && (
                      <>
                        {' '}
                        · 오류 행 <strong className="font-mono font-semibold tabular-nums">{errorRowCount}건</strong>이 아래 테이블에서 노란색으로 표시됩니다.
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Auto-Recognition Result Cards */}
            <div className="grid shrink-0 grid-cols-2 divide-x divide-y divide-[#e5e7eb] border-b border-[#e5e7eb] bg-[#f8fafc] sm:grid-cols-5 sm:divide-y-0">
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] font-medium text-[#64748b]">전체 레코드</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[#1f242d]">
                  {report.totalCount}건
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] font-medium text-[#64748b]">위치 변환 완료</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[#003478]">
                  {report.convertedCoordCount}건
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] font-medium text-[#64748b]">원본 위치 누락</div>
                <div
                  className={`mt-0.5 font-mono text-[16px] font-semibold tabular-nums ${
                    report.missingCoordCount > 0 ? 'text-[#a16207]' : 'text-[#1f242d]'
                  }`}
                >
                  {report.missingCoordCount}건
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] font-medium text-[#64748b]">좌표 형식·범위 오류</div>
                <div
                  className={`mt-0.5 font-mono text-[16px] font-semibold tabular-nums ${
                    report.errorCoordCount > 0 ? 'text-[#c2410c]' : 'text-[#1f242d]'
                  }`}
                >
                  {report.errorCoordCount}건
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] font-medium text-[#64748b]">인식 좌표계 (CRS)</div>
                <div className="mt-0.5 font-mono text-[13.5px] font-semibold text-[#1f242d]">
                  {selectedCrs === 'unknown' ? '불명확 (확인 필요)' : selectedCrs}
                </div>
              </div>
            </div>

            {/* Search, Status Filter & Active Grid Filter Chips */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#e5e7eb] bg-white px-5 py-2.5">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94a3b8]" />
                <input
                  type="text"
                  value={stdQuery}
                  onChange={(e) => setStdQuery(e.target.value)}
                  placeholder="발신번호, 위치, 시간, 오류 사유 검색"
                  className="h-8 w-full rounded-[5px] border border-[#d1d4da] bg-[#f8fafc] pl-8 pr-2.5 text-[11.5px] outline-none focus:border-[#246beb] focus:bg-white"
                />
              </div>

              <div className="flex overflow-hidden rounded-[5px] border border-[#d1d4da]">
                {(
                  [
                    { id: 'all', label: `전체 (${records.length})` },
                    { id: 'ok', label: `정상 (${records.length - errorRowCount})` },
                    { id: 'error', label: `오류 (${errorRowCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStdFilter(item.id)}
                    className={`h-8 cursor-pointer border-0 border-r border-[#e5e7eb] px-2.5 text-[11px] font-medium last:border-r-0 whitespace-nowrap shrink-0 tabular-nums ${
                      stdFilter === item.id
                        ? 'bg-[#062864] text-white'
                        : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {stdFilterEntries.map(([colKey, flt]) => {
                const colDef = STANDARD_COLUMNS.find((c) => c.key === colKey);
                const label = stdGrid.renamedCols[colKey] ?? colDef?.defaultLabel ?? colKey;
                return (
                  <button
                    key={colKey}
                    type="button"
                    onClick={() =>
                      setStdGrid((prev) => {
                        const next = { ...prev.filters };
                        delete next[colKey];
                        return { ...prev, filters: next };
                      })
                    }
                    className="flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#93c5fd] bg-[#eef4fc] px-2 text-[11px] font-medium text-[#003478] hover:bg-[#dbeafe] whitespace-nowrap shrink-0"
                    title="필터 제거"
                  >
                    <Filter className="h-3 w-3" />
                    <span>
                      {label} {FILTER_OP_LABEL[flt.op]}
                      {flt.op !== 'empty' && flt.op !== 'not_empty' ? ` "${flt.value}"` : ''}
                    </span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {(stdHiddenCount > 0 || stdFilterEntries.length > 0 || stdGrid.pinnedCols.length > 0 || stdGrid.sort?.colKey !== 'seq' || stdGrid.sort?.dir !== 'asc') && (
                <button
                  type="button"
                  onClick={() => setStdGrid(createStandardGridState())}
                  className="flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[11px] font-medium text-[#475569] hover:bg-[#f1f5f9] whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  {stdHiddenCount > 0
                    ? `숨김 컬럼 복원 (${stdHiddenCount})`
                    : '그리드 초기화'}
                </button>
              )}
            </div>

            {/* Standardized Data Grid with 3-Dot Column Menu & Yellow Error Rows */}
            <div className="ccop-scroll flex-1 overflow-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-[11.5px]">
                <thead className="sticky top-0 z-20 border-b border-[#cbd5e1] bg-[#edf2f8] text-[#1f242d]">
                  <tr>
                    {visibleStdColumns.map((col) => {
                      const label = stdGrid.renamedCols[col.key] ?? col.defaultLabel;
                      const dataType = stdColumnTypes[col.key] ?? 'text';
                      const typeMeta = TYPE_BADGE_META[dataType];
                      const isPinned = stdGrid.pinnedCols.includes(col.key);
                      const isSorted = stdGrid.sort?.colKey === col.key;
                      const hasFilter = Boolean(stdGrid.filters[col.key]);
                      const isMenuOpen =
                        activeMenu?.tab === 'standard' && activeMenu.colKey === col.key;

                      return (
                        <th
                          key={col.key}
                          style={{
                            minWidth: `${col.minWidth}px`,
                            ...(isPinned
                              ? {
                                  position: 'sticky',
                                  left: `${stdPinnedOffsets[col.key]}px`,
                                  zIndex: 30,
                                }
                              : {}),
                          }}
                          className={`whitespace-nowrap border-r border-[#d8e0eb] bg-[#edf2f8] px-2.5 py-2 font-semibold ${
                            isPinned ? 'shadow-[2px_0_0_rgba(6,40,100,0.08)]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={`inline-flex shrink-0 items-center rounded border px-1 py-px font-mono text-[9.5px] font-semibold leading-tight ${typeMeta.className}`}
                              >
                                {typeMeta.label}
                              </span>
                              <span className="truncate" title={label}>
                                {label}
                              </span>
                              {isPinned && (
                                <Pin className="h-3 w-3 shrink-0 text-[#003478]" aria-label="고정됨" />
                              )}
                              {hasFilter && (
                                <Filter className="h-3 w-3 shrink-0 text-[#246beb]" aria-label="필터 적용됨" />
                              )}
                              {isSorted &&
                                (stdGrid.sort?.dir === 'asc' ? (
                                  <ArrowUp className="h-3 w-3 shrink-0 text-[#003478]" />
                                ) : (
                                  <ArrowDown className="h-3 w-3 shrink-0 text-[#003478]" />
                                ))}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => openColumnMenu(e, 'standard', col.key)}
                              aria-label={`${label} 컬럼 메뉴 열기`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 transition-colors ${
                                isMenuOpen
                                  ? 'bg-[#cbd5e1] text-[#062864]'
                                  : 'bg-transparent text-[#64748b] hover:bg-[#dce4f0] hover:text-[#062864]'
                              }`}
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </th>
                      );
                    })}
                    <th className="w-[62px] whitespace-nowrap px-3 py-2 text-center font-semibold">
                      지도
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {filteredStandardRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleStdColumns.length + 1}
                        className="px-4 py-12 text-center text-[12.5px] text-[#64748b]"
                      >
                        조건에 일치하는 표준화 데이터가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredStandardRows.map(({ rec, errorReasons, hasError }) => {
                      const hasCoords = Number.isFinite(rec.lat) && Number.isFinite(rec.lng);
                      const rowBgClass = hasError
                        ? 'bg-[#fef9c3] hover:bg-[#fef08a]/85'
                        : 'bg-white hover:bg-[#f4f8ff]';

                      return (
                        <tr key={rec.id} className={rowBgClass}>
                          {visibleStdColumns.map((col) => {
                            const isPinned = stdGrid.pinnedCols.includes(col.key);
                            const pinnedStyle: React.CSSProperties = isPinned
                              ? {
                                  position: 'sticky',
                                  left: `${stdPinnedOffsets[col.key]}px`,
                                  zIndex: 10,
                                }
                              : {};
                            const pinnedBg = isPinned
                              ? hasError
                                ? 'bg-[#fef9c3] shadow-[2px_0_0_rgba(161,98,7,0.12)]'
                                : 'bg-white shadow-[2px_0_0_rgba(6,40,100,0.06)]'
                              : '';

                            if (col.key === 'seq') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono tabular-nums text-[#64748b] ${pinnedBg}`}
                                >
                                  {rec.seq}
                                </td>
                              );
                            }

                            if (col.key === 'callerNumber') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono font-semibold tabular-nums text-[#062864] ${pinnedBg}`}
                                >
                                  {rec.callerNumber || '-'}
                                </td>
                              );
                            }

                            if (col.key === 'lat' || col.key === 'lng') {
                              const display =
                                col.key === 'lat'
                                  ? Number.isFinite(rec.lat)
                                    ? rec.lat.toFixed(4)
                                    : ''
                                  : Number.isFinite(rec.lng)
                                    ? rec.lng.toFixed(4)
                                    : '';
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono tabular-nums text-[#1f242d] ${pinnedBg}`}
                                >
                                  {display}
                                </td>
                              );
                            }

                            if (col.key === 'location') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`border-r border-[#f1f5f9] px-3 py-2 ${pinnedBg}`}
                                >
                                  <div className="font-medium text-[#1f242d]">
                                    {rec.locationLabel || ''}
                                  </div>
                                  <div className="text-[10.5px] text-[#5a6270]">
                                    {rec.locationSource}
                                  </div>
                                </td>
                              );
                            }

                            if (col.key === 'startTime') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono tabular-nums text-[#1f242d] ${pinnedBg}`}
                                >
                                  {rec.callDate} {rec.callTime}
                                </td>
                              );
                            }

                            if (col.key === 'duration') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono tabular-nums text-[#1f242d] ${pinnedBg}`}
                                >
                                  {formatDuration(rec.durationSec)}
                                </td>
                              );
                            }

                            if (col.key === 'status') {
                              return (
                                <td
                                  key={col.key}
                                  style={pinnedStyle}
                                  className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 ${pinnedBg}`}
                                >
                                  {hasError ? (
                                    <div className="flex items-center gap-1 font-semibold text-[#854d0e]">
                                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#a16207]" />
                                      <span>
                                        {rec.coordStatus === 'inferred'
                                          ? `추정 변환 · ${errorReasons.join(', ')}`
                                          : errorReasons.join(', ')}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="font-semibold text-[#15803d]">정상 변환</span>
                                  )}
                                </td>
                              );
                            }

                            const detailText = col.getText(rec, errorReasons);
                            return (
                              <td
                                key={col.key}
                                style={pinnedStyle}
                                className={`max-w-[260px] truncate border-r border-[#f1f5f9] px-3 py-2 text-[11px] text-[#5a6270] ${pinnedBg}`}
                                title={detailText}
                              >
                                {detailText || '-'}
                              </td>
                            );
                          })}

                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              disabled={!hasCoords}
                              onClick={() => {
                                onLocateRecord(rec);
                                onClose();
                              }}
                              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-[#cbd5e1] bg-white px-2 text-[10.5px] font-medium text-[#062864] hover:bg-[#eef4fc] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <MapPin className="h-3 w-3" />
                              보기
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 2: PURE RAW TABLE VIEW (Search + 3-Dot Grid Filter) ================= */}
        {tab === 'raw' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Search & Active Grid Filter Toolbar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] bg-[#f8fafc] px-5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-72">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94a3b8]" />
                  <input
                    type="text"
                    value={rawQuery}
                    onChange={(e) => setRawQuery(e.target.value)}
                    placeholder="원본 테이블 전체 검색"
                    aria-label="원본 테이블 전체 검색"
                    className="h-8 w-full rounded-[5px] border border-[#d1d4da] bg-white pl-8 pr-8 text-[12px] outline-none focus:border-[#246beb]"
                  />
                  {rawQuery && (
                    <button
                      type="button"
                      onClick={() => setRawQuery('')}
                      aria-label="검색어 지우기"
                      className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#94a3b8] hover:text-[#1f242d]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {rawFilterEntries.map(([colKey, flt]) => {
                  const label = rawGrid.renamedCols[colKey] ?? colKey;
                  return (
                    <button
                      key={colKey}
                      type="button"
                      onClick={() =>
                        setRawGrid((prev) => {
                          const next = { ...prev.filters };
                          delete next[colKey];
                          return { ...prev, filters: next };
                        })
                      }
                      className="flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#93c5fd] bg-[#eef4fc] px-2 text-[11px] font-medium text-[#003478] hover:bg-[#dbeafe] whitespace-nowrap shrink-0"
                      title="필터 제거"
                    >
                      <Filter className="h-3 w-3" />
                      <span>
                        {label} {FILTER_OP_LABEL[flt.op]}
                        {flt.op !== 'empty' && flt.op !== 'not_empty' ? ` "${flt.value}"` : ''}
                      </span>
                      <X className="h-3 w-3" />
                    </button>
                  );
                })}

                {(rawQuery || rawFilterEntries.length > 0 || rawHiddenCount > 0 || rawGrid.pinnedCols.length > 0 || rawGrid.sort !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawQuery('');
                      setRawGrid(createRawGridState());
                    }}
                    className="flex h-8 cursor-pointer items-center gap-1 rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#f1f5f9] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {rawHiddenCount > 0
                      ? `숨김 컬럼 복원 (${rawHiddenCount})`
                      : '필터 초기화'}
                  </button>
                )}
              </div>
            </div>

            {/* Pure Raw Grid Table with 3-Dot Column Menu */}
            <div className="ccop-scroll flex-1 overflow-auto">
              <table className="w-full border-collapse text-left text-[11.5px]">
                <thead className="sticky top-0 z-20 border-b border-[#cbd5e1] bg-[#edf2f8] text-[#1f242d]">
                  <tr>
                    <th className="sticky left-0 z-30 w-12 min-w-[48px] whitespace-nowrap border-r border-[#d8e0eb] bg-[#edf2f8] px-3 py-2 text-center font-semibold">
                      #
                    </th>
                    {visibleRawHeaders.map((h) => {
                      const label = rawGrid.renamedCols[h] ?? h;
                      const dataType = rawColumnTypes[h] ?? 'text';
                      const typeMeta = TYPE_BADGE_META[dataType];
                      const isPinned = rawGrid.pinnedCols.includes(h);
                      const isSorted = rawGrid.sort?.colKey === h;
                      const hasFilter = Boolean(rawGrid.filters[h]);
                      const isMenuOpen = activeMenu?.tab === 'raw' && activeMenu.colKey === h;

                      return (
                        <th
                          key={h}
                          style={{
                            minWidth: '136px',
                            ...(isPinned
                              ? {
                                  position: 'sticky',
                                  left: `${rawPinnedOffsets[h]}px`,
                                  zIndex: 30,
                                }
                              : {}),
                          }}
                          className={`whitespace-nowrap border-r border-[#d8e0eb] bg-[#edf2f8] px-2.5 py-2 font-semibold last:border-r-0 ${
                            isPinned ? 'shadow-[2px_0_0_rgba(6,40,100,0.08)]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={`inline-flex shrink-0 items-center rounded border px-1 py-px font-mono text-[9.5px] font-semibold leading-tight ${typeMeta.className}`}
                              >
                                {typeMeta.label}
                              </span>
                              <span className="truncate" title={label}>
                                {label}
                              </span>
                              {isPinned && (
                                <Pin className="h-3 w-3 shrink-0 text-[#003478]" aria-label="고정됨" />
                              )}
                              {hasFilter && (
                                <Filter className="h-3 w-3 shrink-0 text-[#246beb]" aria-label="필터 적용됨" />
                              )}
                              {isSorted &&
                                (rawGrid.sort?.dir === 'asc' ? (
                                  <ArrowUp className="h-3 w-3 shrink-0 text-[#003478]" />
                                ) : (
                                  <ArrowDown className="h-3 w-3 shrink-0 text-[#003478]" />
                                ))}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => openColumnMenu(e, 'raw', h)}
                              aria-label={`${label} 컬럼 메뉴 열기`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 transition-colors ${
                                isMenuOpen
                                  ? 'bg-[#cbd5e1] text-[#062864]'
                                  : 'bg-transparent text-[#64748b] hover:bg-[#dce4f0] hover:text-[#062864]'
                              }`}
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {filteredRawRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleRawHeaders.length + 1}
                        className="px-4 py-12 text-center text-[12.5px] text-[#64748b]"
                      >
                        검색 또는 필터 조건에 일치하는 행이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredRawRows.map(({ row, idx }) => (
                      <tr key={idx} className="bg-white hover:bg-[#f4f8ff]">
                        <td className="sticky left-0 z-10 whitespace-nowrap border-r border-[#f1f5f9] bg-white px-3 py-2 text-center font-mono tabular-nums text-[#64748b]">
                          {idx + 1}
                        </td>
                        {visibleRawHeaders.map((h) => {
                          const isPinned = rawGrid.pinnedCols.includes(h);
                          const display = row[h] ?? '';
                          return (
                            <td
                              key={h}
                              style={
                                isPinned
                                  ? {
                                      position: 'sticky',
                                      left: `${rawPinnedOffsets[h]}px`,
                                      zIndex: 10,
                                    }
                                  : undefined
                              }
                              className={`whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2 font-mono text-[11px] tabular-nums text-[#1f242d] last:border-r-0 ${
                                isPinned ? 'bg-white shadow-[2px_0_0_rgba(6,40,100,0.06)]' : ''
                              }`}
                            >
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 3: EXCEPTION HANDLING RULES ================= */}
        {tab === 'exceptions' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] bg-[#f8fafc] px-5 py-2.5 text-[12px] text-[#475569]">
              <span>
                시스템 전반에 정의·적용된 예외 처리 항목입니다.
              </span>
              <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[#003478]">
                총 {EXCEPTION_RULES.length}개 항목
              </span>
            </div>
            <div className="ccop-scroll flex-1 overflow-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-[11.5px]">
                <thead className="sticky top-0 z-10 border-b border-[#cbd5e1] bg-[#edf2f8] text-[#1f242d]">
                  <tr>
                    <th className="w-[100px] whitespace-nowrap border-r border-[#d8e0eb] px-3 py-2 font-semibold">
                      코드
                    </th>
                    <th className="w-[138px] whitespace-nowrap border-r border-[#d8e0eb] px-3 py-2 font-semibold">
                      분류
                    </th>
                    <th className="w-[190px] whitespace-nowrap border-r border-[#d8e0eb] px-3 py-2 font-semibold">
                      예외 항목
                    </th>
                    <th className="border-r border-[#d8e0eb] px-3 py-2 font-semibold">
                      발생 조건
                    </th>
                    <th className="border-r border-[#d8e0eb] px-3 py-2 font-semibold">
                      적용된 처리 방식
                    </th>
                    <th className="w-[190px] whitespace-nowrap px-3 py-2 font-semibold">
                      적용 위치
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb] bg-white">
                  {EXCEPTION_RULES.map((rule) => (
                    <tr key={rule.code} className="hover:bg-[#f4f8ff]">
                      <td className="whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2.5 font-mono text-[11px] font-semibold tabular-nums text-[#062864]">
                        {rule.code}
                      </td>
                      <td className="whitespace-nowrap border-r border-[#f1f5f9] px-3 py-2.5 font-medium text-[#475569]">
                        {rule.category}
                      </td>
                      <td className="border-r border-[#f1f5f9] px-3 py-2.5 font-semibold text-[#1f242d]">
                        {rule.title}
                      </td>
                      <td className="border-r border-[#f1f5f9] px-3 py-2.5 leading-relaxed text-[#475569]">
                        {rule.condition}
                      </td>
                      <td className="border-r border-[#f1f5f9] px-3 py-2.5 leading-relaxed text-[#1f242d]">
                        {rule.handling}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10.5px] text-[#64748b]">
                        {rule.target}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Shared Floating 3-Dot Column Mini Popover Menu */}
      {menuMeta && (
        <GridColumnMenu
          colKey={menuMeta.colKey}
          colLabel={menuMeta.colLabel}
          isPinned={menuMeta.isPinned}
          activeFilter={menuMeta.activeFilter}
          distinctValues={menuMeta.distinctValues}
          columnValues={menuMeta.columnValues}
          anchorRect={menuMeta.anchorRect}
          onClose={() => setActiveMenu(null)}
          onSort={(dir) =>
            updateGrid(menuMeta.tab, (prev) => ({
              ...prev,
              sort: { colKey: menuMeta.colKey, dir },
            }))
          }
          onTogglePin={() =>
            updateGrid(menuMeta.tab, (prev) => ({
              ...prev,
              pinnedCols: prev.pinnedCols.includes(menuMeta.colKey)
                ? prev.pinnedCols.filter((c) => c !== menuMeta.colKey)
                : [...prev.pinnedCols, menuMeta.colKey],
            }))
          }
          onHide={() =>
            updateGrid(menuMeta.tab, (prev) => ({
              ...prev,
              hiddenCols: prev.hiddenCols.includes(menuMeta.colKey)
                ? prev.hiddenCols
                : [...prev.hiddenCols, menuMeta.colKey],
            }))
          }
          onRename={(nextLabel: string) =>
            updateGrid(menuMeta.tab, (prev) => ({
              ...prev,
              renamedCols: { ...prev.renamedCols, [menuMeta.colKey]: nextLabel },
            }))
          }
          onFilterApply={(filter: GridColumnFilter | null) =>
            updateGrid(menuMeta.tab, (prev) => {
              const nextFilters = { ...prev.filters };
              if (filter) {
                nextFilters[menuMeta.colKey] = filter;
              } else {
                delete nextFilters[menuMeta.colKey];
              }
              return { ...prev, filters: nextFilters };
            })
          }
        />
      )}
    </div>
  );
};
