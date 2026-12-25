import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapIcon,
  GitBranch,
  Layers,
  Filter,
  ChevronRight,
  ChevronDown,
  Ruler,
  ShieldAlert,
  Download,
  Upload,
  Trash2,
  Loader2,
  AlertCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { PortalHeader } from './components/PortalHeader';
import { SpatialMapView } from './components/SpatialMapView';
import { TimelapseDock } from './components/TimelapseDock';
import { RightSlideDrawer } from './components/RightSlideDrawer';
import { WorkflowCanvas } from './components/WorkflowCanvas';
import { BurnerPhoneModal } from './components/BurnerPhoneModal';
import { DataTableModal, type DataModalTab } from './components/DataTableModal';
import { SpatialFilterPanel } from './components/SpatialFilterPanel';
import type {
  BasemapMode,
  BurnerFinding,
  CallRecord,
  CallerMarkerGroup,
  DetectedCrs,
  DynamicSpatialFilter,
  LabelMode,
  LeftPanelTab,
  MapCaptureBridge,
  PoiLayerState,
  RawTableDataset,
  RightPanelMode,
  SpatialVisLayer,
  SpeedUnit,
  StandardizationReport,
  TimelapseRange,
} from './types/callRecord';
import {
  analyzeBurnerPatterns,
  exportRecordsToCsv,
} from './utils/callDataParser';
import {
  buildStandardizedRecords,
  detectColumnMapping,
  parseRawDatasetFromBuffer,
} from './utils/autoSchemaMapper';
import {
  applyDynamicFilters,
  buildFilterFieldCatalog,
  getFieldBounds,
  isFilterActive,
} from './utils/spatialFilterEngine';
import { recordTimelapseToWebM } from './utils/timelapseVideoRecorder';

type MainTab = 'workflow' | 'spatial';

const DEFAULT_CSV_URL = '/assets/aistudio/tongwha_40_geo_abc025b8.csv';
const DEFAULT_CSV_NAME = 'tongwha_40_geo.csv';
const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls', '.json'];
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const INITIAL_FETCH_TIMEOUT_MS = 15_000;

const SPEED_UNIT_SECONDS: Record<SpeedUnit, number> = {
  sec: 1,
  min: 60,
  hour: 3600,
};

export default function App() {
  const [workflowTitle, setWorkflowTitle] = useState('워크플로우 13');
  const [activeTab, setActiveTab] = useState<MainTab>('spatial');

  // Dataset & auto-recognition state
  const [datasetName, setDatasetName] = useState(DEFAULT_CSV_NAME);
  const [rawDataset, setRawDataset] = useState<RawTableDataset | null>(null);
  const [records, setRecords] = useState<CallRecord[]>([]);
  const [report, setReport] = useState<StandardizationReport | null>(null);
  const [selectedCrs, setSelectedCrs] = useState<DetectedCrs>('unknown');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Timelapse state
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAllPeriod, setIsAllPeriod] = useState(true);
  const [timelapseRange, setTimelapseRange] = useState<TimelapseRange | null>(null);
  const [rangeSyncSource, setRangeSyncSource] = useState<'none' | 'filter' | 'manual'>('none');
  const [speedValue, setSpeedValue] = useState(6);
  const [speedUnit, setSpeedUnit] = useState<SpeedUnit>('hour');
  const [cameraFollow, setCameraFollow] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);

  // Layout & Panels
  const [leftPanelTab, setLeftPanelTab] = useState<LeftPanelTab>('layers');
  const [layerAccordion, setLayerAccordion] = useState({
    connections: true,
    poi: true,
    analysis: true,
  });
  const [dynamicFilters, setDynamicFilters] = useState<DynamicSpatialFilter[]>([]);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [rightDrawerWidth, setRightDrawerWidth] = useState(400);
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>('analysis');

  // Map toolbar state
  const [basemap, setBasemap] = useState<BasemapMode>('normal');
  const [labelMode, setLabelMode] = useState<LabelMode>('time');
  const [measureActive, setMeasureActive] = useState(false);
  const [showRouteLine, setShowRouteLine] = useState(true);
  const [showIpLinks, setShowIpLinks] = useState(true);
  const [poiState, setPoiState] = useState<PoiLayerState>({
    police: false,
    bank: false,
    cctv: false,
    wifi: false,
  });
  const [visLayers, setVisLayers] = useState<SpatialVisLayer[]>([]);

  // Selection & modals
  const [selectedCallerNumber, setSelectedCallerNumber] = useState<string | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [burnerModalOpen, setBurnerModalOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [dataModalTab, setDataModalTab] = useState<DataModalTab>('standard');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const snapshotGetterRef = useRef<(() => string | null) | null>(null);
  const captureBridgeRef = useRef<MapCaptureBridge | null>(null);
  const recordAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  // Load & standardize dataset from RawTableDataset
  const applyStandardizedResult = useCallback(
    (
      raw: RawTableDataset,
      parsed: CallRecord[],
      nextReport: StandardizationReport,
      crs: DetectedCrs,
    ) => {
      setRawDataset(raw);
      setRecords(parsed);
      setReport(nextReport);
      setSelectedCrs(crs);
      setDatasetName(raw.fileName);
      recordAbortRef.current?.abort();
      setIsRecording(false);
      setRecordProgress(0);
      setDynamicFilters([]);
      setTimelapseRange(null);
      setRangeSyncSource('none');
      setSelectedCallerNumber(null);
      setSelectedRecordId(null);
      setIsPlaying(false);
      setIsAllPeriod(true);
      if (parsed.length > 0) {
        setCurrentTimeMs(parsed[parsed.length - 1].timestamp);
      } else {
        setCurrentTimeMs(0);
      }
    },
    [],
  );

  const loadInitialCsv = useCallback(
    async (externalSignal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      const timeoutController = new AbortController();
      const timeoutId = window.setTimeout(() => timeoutController.abort(), INITIAL_FETCH_TIMEOUT_MS);
      const onExternalAbort = () => timeoutController.abort();
      externalSignal?.addEventListener('abort', onExternalAbort);
      try {
        const res = await fetch(DEFAULT_CSV_URL, { signal: timeoutController.signal });
        if (!res.ok) throw new Error(`서버 응답 오류 (HTTP ${res.status})`);
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength === 0) {
          throw new Error('기본 통화회신 파일이 비어 있습니다.');
        }
        const raw = parseRawDatasetFromBuffer(buffer, DEFAULT_CSV_NAME);
        if (raw.rows.length === 0) {
          throw new Error('통화회신 CSV에서 유효한 레코드를 찾지 못했습니다.');
        }
        const detected = detectColumnMapping(raw);
        const { records: standardized, report: nextReport } = buildStandardizedRecords(
          raw,
          detected.mapping,
          detected.detectedCrs,
          'infer',
          detected,
        );
        if (standardized.length === 0) {
          throw new Error('통화회신 CSV에서 발신번호 레코드를 찾지 못했습니다.');
        }
        if (!externalSignal?.aborted) {
          applyStandardizedResult(
            raw,
            standardized,
            nextReport,
            detected.detectedCrs,
          );
        }
      } catch (err) {
        if (externalSignal?.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') {
          setLoadError('기본 데이터 요청 시간이 초과되었습니다(15초). 네트워크 상태를 확인하고 다시 시도해 주세요.');
        } else {
          setLoadError(
            err instanceof Error
              ? err.message
              : '기본 통화회신 CSV 파일을 불러오는 중 오류가 발생했습니다.',
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        externalSignal?.removeEventListener('abort', onExternalAbort);
        if (!externalSignal?.aborted) setLoading(false);
      }
    },
    [applyStandardizedResult],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadInitialCsv(controller.signal);
    return () => {
      controller.abort();
    };
  }, [loadInitialCsv]);

  // Global runtime & unhandled rejection safeguard
  useEffect(() => {
    const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason;
      const msg = reason instanceof Error ? reason.message : '';
      showToast(
        msg
          ? `작업 중 예외가 발생했습니다: ${msg}`
          : '비동기 작업 처리 중 예기치 않은 오류가 발생했습니다.',
      );
    };
    const onWindowError = (ev: ErrorEvent) => {
      // Ignore cross-origin script noise without details
      if (!ev.message || ev.message === 'Script error.') return;
      if (/resizeobserver/i.test(ev.message)) return;
      showToast(`런타임 오류 감지: ${ev.message}`);
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onWindowError);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onWindowError);
    };
  }, [showToast]);

  // Dynamic multi-column filter catalog & real-time filtered records
  const filterCatalog = useMemo(() => buildFilterFieldCatalog(records), [records]);

  const filteredRecords = useMemo(
    () => applyDynamicFilters(records, dynamicFilters, filterCatalog),
    [records, dynamicFilters, filterCatalog],
  );

  // Full dataset timeline bounds (always shown on timelapse histogram envelope)
  const fullMinMs = useMemo(
    () => (records.length > 0 ? Math.min(...records.map((r) => r.timestamp)) : 0),
    [records],
  );
  const fullMaxMs = useMemo(
    () => (records.length > 0 ? Math.max(...records.map((r) => r.timestamp)) : 0),
    [records],
  );

  // Effective range when user configures timelapse 구간 설정 OR narrows any numeric/time filter
  const hasActiveRange = useMemo(
    () =>
      timelapseRange !== null &&
      records.length > 0 &&
      (timelapseRange.startMs > fullMinMs + 500 || timelapseRange.endMs < fullMaxMs - 500),
    [timelapseRange, records.length, fullMinMs, fullMaxMs],
  );

  const effectiveMinMs = useMemo(() => {
    if (!timelapseRange) return fullMinMs;
    return Math.min(fullMaxMs, Math.max(fullMinMs, timelapseRange.startMs));
  }, [timelapseRange, fullMinMs, fullMaxMs]);

  const effectiveMaxMs = useMemo(() => {
    if (!timelapseRange) return fullMaxMs;
    return Math.max(effectiveMinMs, Math.min(fullMaxMs, timelapseRange.endMs));
  }, [timelapseRange, fullMaxMs, effectiveMinMs]);

  // Records inside both dynamic filters AND timelapse range
  const rangeScopedRecords = useMemo(() => {
    if (!timelapseRange) return filteredRecords;
    return filteredRecords.filter(
      (r) => r.timestamp >= effectiveMinMs - 1 && r.timestamp <= effectiveMaxMs + 1,
    );
  }, [filteredRecords, timelapseRange, effectiveMinMs, effectiveMaxMs]);

  const activeFilterCount = useMemo(
    () =>
      dynamicFilters.filter(isFilterActive).length +
      (hasActiveRange && rangeSyncSource !== 'filter' ? 1 : 0),
    [dynamicFilters, hasActiveRange, rangeSyncSource],
  );

  // Keep currentTimeMs clamped within active timelapse range whenever filters/range change
  useEffect(() => {
    if (rangeScopedRecords.length === 0) {
      if (isPlaying) setIsPlaying(false);
      return;
    }
    setCurrentTimeMs((prev) => {
      if (isAllPeriod) return effectiveMaxMs;
      if (prev < effectiveMinMs) return effectiveMinMs;
      if (prev > effectiveMaxMs) return effectiveMaxMs;
      return prev;
    });
  }, [rangeScopedRecords.length, effectiveMinMs, effectiveMaxMs, isAllPeriod, isPlaying]);

  // Abort active video recording if component unmounts
  useEffect(() => {
    return () => {
      recordAbortRef.current?.abort();
    };
  }, []);

  // Timelapse animation loop (locked strictly inside [effectiveMinMs, effectiveMaxMs])
  useEffect(() => {
    if (!isPlaying || rangeScopedRecords.length === 0 || effectiveMaxMs <= effectiveMinMs) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const simAdvanceMs = dtSec * speedValue * SPEED_UNIT_SECONDS[speedUnit] * 1000;

      setCurrentTimeMs((prev) => {
        const next = prev + simAdvanceMs;
        if (next >= effectiveMaxMs) {
          setIsPlaying(false);
          return effectiveMaxMs;
        }
        return next;
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [isPlaying, speedValue, speedUnit, rangeScopedRecords.length, effectiveMinMs, effectiveMaxMs]);

  // Visible records up to currentTimeMs (or all range-scoped records in all-period mode)
  const visibleRecords = useMemo(() => {
    if (isAllPeriod) return rangeScopedRecords;
    return rangeScopedRecords.filter((r) => r.timestamp <= currentTimeMs);
  }, [rangeScopedRecords, isAllPeriod, currentTimeMs]);

  // Latest triggered record (for spotlight & active marker ripple)
  const latestTriggeredRecord = useMemo(() => {
    if (visibleRecords.length === 0) return null;
    return visibleRecords[visibleRecords.length - 1];
  }, [visibleRecords]);

  const nextRecord = useMemo(() => {
    if (isAllPeriod) return null;
    return rangeScopedRecords.find((r) => r.timestamp > currentTimeMs) ?? null;
  }, [rangeScopedRecords, isAllPeriod, currentTimeMs]);

  // Records that have valid finite coordinates for map rendering
  const visibleMapRecords = useMemo(
    () => visibleRecords.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng)),
    [visibleRecords],
  );

  // Pre-index records by caller number so callerGroups lookup stays O(1) on 1,000+ row datasets
  const recordsByCaller = useMemo(() => {
    const map = new Map<string, CallRecord[]>();
    for (const r of records) {
      const list = map.get(r.callerNumber);
      if (list) list.push(r);
      else map.set(r.callerNumber, [r]);
    }
    return map;
  }, [records]);

  // Group visible records with valid coords by caller phone number for map markers
  const callerGroups = useMemo<CallerMarkerGroup[]>(() => {
    const byCaller = new Map<string, CallRecord[]>();
    for (const r of visibleMapRecords) {
      const list = byCaller.get(r.callerNumber) ?? [];
      list.push(r);
      byCaller.set(r.callerNumber, list);
    }

    const groups: CallerMarkerGroup[] = [];
    for (const [callerNumber, list] of byCaller.entries()) {
      const latest = list[list.length - 1];
      const isLatestOverall =
        !isAllPeriod &&
        latestTriggeredRecord !== null &&
        latest.id === latestTriggeredRecord.id;
      const isWithinActiveWindow =
        !isAllPeriod &&
        isPlaying &&
        Math.abs(currentTimeMs - latest.timestamp) <=
          Math.max(60 * 1000, speedValue * SPEED_UNIT_SECONDS[speedUnit] * 1200);

      groups.push({
        callerNumber,
        lat: latest.lat,
        lng: latest.lng,
        locationLabel: latest.locationLabel,
        locationSource: latest.locationSource,
        extractType: latest.extractType,
        ipAddress: list.find((x) => x.ipAddress)?.ipAddress ?? '',
        records: recordsByCaller.get(callerNumber) ?? list,
        visibleRecords: list,
        latestRecord: latest,
        isActiveNow: isLatestOverall || isWithinActiveWindow,
      });
    }
    return groups;
  }, [
    visibleMapRecords,
    recordsByCaller,
    isAllPeriod,
    isPlaying,
    latestTriggeredRecord,
    currentTimeMs,
    speedValue,
    speedUnit,
  ]);

  // Burner phone analysis findings
  const burnerFindings = useMemo(() => analyzeBurnerPatterns(records), [records]);

  // Play/Pause toggle — automatically opens the right slide drawer in real-time call mode
  const handleTogglePlay = useCallback(() => {
    if (rangeScopedRecords.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    // Starting playback: reset to range start if at end or viewing full range
    if (isAllPeriod || currentTimeMs >= effectiveMaxMs || currentTimeMs < effectiveMinMs) {
      setCurrentTimeMs(effectiveMinMs);
      setIsAllPeriod(false);
      setSelectedCallerNumber(null);
      setSelectedRecordId(null);
    }

    // Open right slide drawer simultaneously with timelapse playback
    setRightPanelMode('realtime');
    setRightDrawerOpen(true);
    setIsPlaying(true);
  }, [
    rangeScopedRecords.length,
    isPlaying,
    isAllPeriod,
    currentTimeMs,
    effectiveMaxMs,
    effectiveMinMs,
  ]);

  const handleRestart = useCallback(() => {
    if (rangeScopedRecords.length === 0) return;
    setCurrentTimeMs(effectiveMinMs);
    setIsAllPeriod(false);
    setSelectedCallerNumber(null);
    setSelectedRecordId(null);
    setRightPanelMode('realtime');
    setRightDrawerOpen(true);
    setIsPlaying(true);
  }, [rangeScopedRecords.length, effectiveMinMs]);

  const handleSeek = useCallback(
    (timeMs: number) => {
      const clamped = Math.max(effectiveMinMs, Math.min(effectiveMaxMs, timeMs));
      setIsAllPeriod(false);
      setCurrentTimeMs(clamped);
      setRightPanelMode('realtime');
      setRightDrawerOpen(true);
    },
    [effectiveMinMs, effectiveMaxMs],
  );

  const handleShowAllPeriod = useCallback(() => {
    setIsPlaying(false);
    setTimelapseRange(null);
    setRangeSyncSource('none');
    setIsAllPeriod(true);
    setCurrentTimeMs(fullMaxMs);
    setDynamicFilters((prev) =>
      prev.map((flt) =>
        flt.kind === 'numeric' || flt.kind === 'time'
          ? { ...flt, minVal: null, maxVal: null }
          : flt,
      ),
    );
  }, [fullMaxMs]);

  // Unified sync: narrowing ANY numeric or time filter locks the timelapse range identically
  const handleChangeDynamicFilters = useCallback(
    (nextFilters: DynamicSpatialFilter[]) => {
      setDynamicFilters(nextFilters);

      let hasNarrowedNumeric = false;
      let hasNarrowedTime = false;
      let timeStart = fullMinMs;
      let timeEnd = fullMaxMs;

      for (const flt of nextFilters) {
        if (flt.kind !== 'numeric' && flt.kind !== 'time') continue;
        const field = filterCatalog.find((f) => f.key === flt.fieldKey);
        if (!field) continue;
        const bounds = getFieldBounds(records, field);
        if (bounds.values.length === 0) continue;

        const minNarrowed = flt.minVal !== null && flt.minVal > bounds.min + 1e-6;
        const maxNarrowed = flt.maxVal !== null && flt.maxVal < bounds.max - 1e-6;
        if (!minNarrowed && !maxNarrowed) continue;

        if (flt.kind === 'time') {
          hasNarrowedTime = true;
          if (flt.minVal !== null) timeStart = Math.max(timeStart, flt.minVal);
          if (flt.maxVal !== null) timeEnd = Math.min(timeEnd, flt.maxVal);
        } else {
          hasNarrowedNumeric = true;
        }
      }

      if (hasNarrowedNumeric || hasNarrowedTime) {
        const nextFiltered = applyDynamicFilters(records, nextFilters, filterCatalog);
        let targetRange: TimelapseRange | null = null;

        if (hasNarrowedNumeric) {
          if (nextFiltered.length > 0) {
            let matchMin = Infinity;
            let matchMax = -Infinity;
            for (const r of nextFiltered) {
              if (r.timestamp < matchMin) matchMin = r.timestamp;
              if (r.timestamp > matchMax) matchMax = r.timestamp;
            }
            targetRange = { startMs: matchMin, endMs: matchMax };
          }
        } else if (timeEnd >= timeStart) {
          targetRange = {
            startMs: Math.max(fullMinMs, timeStart),
            endMs: Math.min(fullMaxMs, timeEnd),
          };
        }

        setTimelapseRange(targetRange);
        setRangeSyncSource(targetRange ? 'filter' : 'none');
        if (targetRange) {
          setCurrentTimeMs((prev) => {
            if (isAllPeriod) return targetRange.endMs;
            if (prev < targetRange.startMs) return targetRange.startMs;
            if (prev > targetRange.endMs) return targetRange.endMs;
            return prev;
          });
        }
      } else if (rangeSyncSource === 'filter') {
        setTimelapseRange(null);
        setRangeSyncSource('none');
      }
    },
    [records, filterCatalog, fullMinMs, fullMaxMs, isAllPeriod, rangeSyncSource],
  );

  const handleTimelapseRangeChange = useCallback(
    (next: TimelapseRange | null) => {
      setTimelapseRange(next);
      if (next === null) {
        setRangeSyncSource('none');
        setDynamicFilters((prev) =>
          prev.map((flt) =>
            flt.kind === 'numeric' || flt.kind === 'time'
              ? { ...flt, minVal: null, maxVal: null }
              : flt,
          ),
        );
        return;
      }
      setRangeSyncSource('manual');
      setCurrentTimeMs((prev) => {
        if (prev < next.startMs) return next.startMs;
        if (prev > next.endMs) return next.endMs;
        return prev;
      });
    },
    [],
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!isAllowedExt) {
      showToast('지원하지 않는 파일 형식입니다. CSV, XLSX, XLS, JSON 파일만 업로드할 수 있습니다.');
      return;
    }
    if (file.size === 0) {
      showToast('선택한 파일이 비어 있습니다(0바이트). 다른 파일을 선택해 주세요.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('파일 크기가 20MB를 초과하여 업로드할 수 없습니다. 파일을 분할해 주세요.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const raw = parseRawDatasetFromBuffer(buffer, file.name);
      if (raw.headers.length === 0 || raw.rows.length === 0) {
        showToast('유효한 데이터 행을 찾지 못했습니다. 헤더와 데이터 내용을 확인해 주세요.');
        return;
      }
      const detected = detectColumnMapping(raw);
      const { records: standardized, report: nextReport } = buildStandardizedRecords(
        raw,
        detected.mapping,
        detected.detectedCrs,
        'infer',
        detected,
      );
      if (standardized.length === 0) {
        showToast('분석 대상(발신번호) 컬럼을 자동으로 찾지 못했습니다.');
        return;
      }
      applyStandardizedResult(
        raw,
        standardized,
        nextReport,
        detected.detectedCrs,
      );
      setActiveTab('spatial');
      if (detected.crsAmbiguous || nextReport.missingCoordCount > 0 || nextReport.errorCoordCount > 0) {
        setDataModalTab('standard');
        setDataModalOpen(true);
      } else {
        setRightPanelMode('realtime');
        setRightDrawerOpen(true);
      }
      showToast(`${file.name} · ${standardized.length}건 자동 인식 완료`);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : '파일을 읽는 중 오류가 발생했습니다. CSV/XLSX/JSON 형식을 확인해 주세요.',
      );
    }
  };

  const handleSelectCaller = useCallback((group: CallerMarkerGroup) => {
    setSelectedCallerNumber(group.callerNumber);
    setSelectedRecordId(group.latestRecord.id);
    setRightPanelMode('realtime');
    setRightDrawerOpen(true);
  }, []);

  const handleFocusRecord = useCallback(
    (record: CallRecord) => {
      setSelectedCallerNumber(record.callerNumber);
      setSelectedRecordId(record.id);
      if (Number.isFinite(record.lat) && Number.isFinite(record.lng)) {
        setFocusTarget({ lat: record.lat, lng: record.lng, zoom: 10.2, ts: Date.now() });
      } else {
        showToast('해당 레코드에 유효한 위치 좌표가 없습니다.');
      }
      setRightPanelMode('realtime');
      setRightDrawerOpen(true);
    },
    [showToast],
  );

  const handleLocateFinding = useCallback((finding: BurnerFinding) => {
    setActiveTab('spatial');
    setFocusTarget({ lat: finding.lat, lng: finding.lng, zoom: 10.2, ts: Date.now() });
    if (finding.records[0]) {
      setSelectedCallerNumber(finding.records[0].callerNumber);
      setSelectedRecordId(finding.records[0].id);
    }
    setRightPanelMode('realtime');
    setRightDrawerOpen(true);
  }, []);

  const handleToggleRightRailTab = useCallback(
    (targetMode: RightPanelMode) => {
      if (rightDrawerOpen && rightPanelMode === targetMode) {
        setRightDrawerOpen(false);
      } else {
        setRightPanelMode(targetMode);
        setRightDrawerOpen(true);
      }
    },
    [rightDrawerOpen, rightPanelMode],
  );

  const handleToggleLeftTab = useCallback((target: Exclude<LeftPanelTab, null>) => {
    setLeftPanelTab((prev) => (prev === target ? null : target));
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setDynamicFilters([]);
    setTimelapseRange(null);
    setRangeSyncSource('none');
    setIsAllPeriod(true);
    if (records.length > 0) {
      setCurrentTimeMs(fullMaxMs);
    }
  }, [records.length, fullMaxMs]);

  const handleAddVisLayer = useCallback(
    (layer: Omit<SpatialVisLayer, 'id' | 'visible'>) => {
      const newLayer: SpatialVisLayer = {
        ...layer,
        id: `layer-${Date.now()}`,
        visible: true,
      };
      setVisLayers((prev) => [newLayer, ...prev]);
      setLeftPanelTab('layers');
      showToast(`'${newLayer.name}' 시각화 레이어가 지도에 추가되었습니다.`);
    },
    [showToast],
  );

  const handleDownloadImage = useCallback(() => {
    const dataUrl = snapshotGetterRef.current?.() ?? null;
    if (dataUrl) {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `CCOP_공간시각화_${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
      showToast('현재 지도 화면 이미지를 저장했습니다.');
      return;
    }
    exportRecordsToCsv(visibleRecords, `CCOP_통화자료_${new Date().toISOString().slice(0, 10)}.csv`);
    showToast('지도 캡처가 제한되어 현재 표시된 통화 내역 CSV로 저장했습니다.');
  }, [visibleRecords, showToast]);

  const handleMapReady = useCallback((getter: () => string | null) => {
    snapshotGetterRef.current = getter;
  }, []);

  const handleCaptureBridgeReady = useCallback((bridge: MapCaptureBridge) => {
    captureBridgeRef.current = bridge;
  }, []);

  const handleToggleRecordVideo = useCallback(async () => {
    if (isRecording) {
      recordAbortRef.current?.abort();
      return;
    }
    const bridge = captureBridgeRef.current;
    if (!bridge) {
      showToast('지도가 아직 준비되지 않았습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    if (rangeScopedRecords.length === 0) {
      showToast('저장할 타임랩스 데이터가 없습니다.');
      return;
    }

    const fullMin = records.length > 0 ? records[0].timestamp : 0;
    const fullMax = records.length > 0 ? records[records.length - 1].timestamp : 0;
    const isFilteredForVideo =
      filteredRecords.length < records.length ||
      effectiveMinMs > fullMin + 500 ||
      effectiveMaxMs < fullMax - 500;

    const controller = new AbortController();
    recordAbortRef.current = controller;
    setIsPlaying(false);
    setIsRecording(true);
    setRecordProgress(0);
    showToast(
      isFilteredForVideo
        ? '필터 구간 타임랩스 비디오 녹화를 시작했습니다.'
        : '전체 구간 타임랩스 비디오 녹화를 시작했습니다.',
    );

    try {
      const { blob, filename, aborted } = await recordTimelapseToWebM({
        bridge,
        records: rangeScopedRecords,
        startMs: effectiveMinMs,
        endMs: effectiveMaxMs,
        isFiltered: isFilteredForVideo,
        showRouteLine,
        showIpLinks,
        durationSec: 6,
        onProgress: (ratio) => {
          setRecordProgress(ratio);
        },
        signal: controller.signal,
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      showToast(
        aborted
          ? `중지 시점까지의 비디오(${filename})를 저장했습니다.`
          : isFilteredForVideo
            ? `필터 구간 비디오(${filename}) 저장이 완료되었습니다.`
            : `전체 구간 비디오(${filename}) 저장이 완료되었습니다.`,
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? `비디오 저장 실패: ${err.message}`
          : '비디오 저장 중 오류가 발생했습니다.',
      );
    } finally {
      recordAbortRef.current = null;
      setIsRecording(false);
      setRecordProgress(0);
    }
  }, [
    isRecording,
    rangeScopedRecords,
    filteredRecords.length,
    records,
    effectiveMinMs,
    effectiveMaxMs,
    showRouteLine,
    showIpLinks,
    showToast,
  ]);

  const rightControlOffset = rightDrawerOpen ? rightDrawerWidth : 0;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#f5f6f9]">
      {/* Hidden Multi-Format File Input (CSV / XLSX / JSON) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,.json,text/csv"
        onChange={handleFileUpload}
        className="hidden"
        aria-label="통화회신 파일(CSV, XLSX, JSON) 업로드"
      />

      {/* Top Navy CCOP Header (64px) */}
      <PortalHeader
        workflowTitle={workflowTitle}
        onTitleChange={setWorkflowTitle}
        onBackToWorkflow={() => setActiveTab('workflow')}
      />

      {/* Sub-navigation Tab Bar (44px) */}
      <div className="z-30 flex h-[44px] shrink-0 items-center justify-between border-b border-[#d1d4da] bg-[#edf2f8] px-4 sm:px-8">
        <div className="flex h-full items-center gap-1" role="tablist" aria-label="분석 화면 탭">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'workflow'}
            onClick={() => setActiveTab('workflow')}
            className={`relative flex h-full cursor-pointer items-center gap-1.5 border-0 px-4 text-[13.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'workflow'
                ? 'bg-white text-[#003478]'
                : 'bg-transparent text-[#5a6270] hover:text-[#1f242d]'
            }`}
          >
            <GitBranch className="h-4 w-4" />
            워크플로우
            {activeTab === 'workflow' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#003478]" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'spatial'}
            onClick={() => setActiveTab('spatial')}
            className={`relative flex h-full cursor-pointer items-center gap-1.5 border-0 px-4 text-[13.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'spatial'
                ? 'bg-white text-[#003478]'
                : 'bg-transparent text-[#5a6270] hover:text-[#1f242d]'
            }`}
          >
            <MapIcon className="h-4 w-4" />
            공간 시각화
            {activeTab === 'spatial' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#003478]" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-[#475569]">
            <Loader2 className="h-7 w-7 animate-spin text-[#003478]" />
            <p className="text-[14px] font-medium">통화회신 CSV 자료를 불러오는 중입니다...</p>
          </div>
        ) : loadError ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="h-8 w-8 text-[#c2410c]" />
            <p className="text-[14px] font-semibold text-[#1f242d]">
              통화회신 자료를 불러오지 못했습니다
            </p>
            <p className="max-w-md text-[12.5px] text-[#5a6270]">{loadError}</p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => loadInitialCsv()}
                className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white px-4 py-2 text-[13px] font-medium text-[#1f242d] hover:bg-[#f1f5f9]"
              >
                <RefreshCw className="h-4 w-4" />
                다시 시도
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer items-center gap-1.5 rounded-[5px] bg-[#062864] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0a3a8f]"
              >
                <Upload className="h-4 w-4" />
                파일 직접 선택
              </button>
            </div>
          </div>
        ) : activeTab === 'workflow' ? (
          <WorkflowCanvas
            records={records}
            datasetName={datasetName}
            onOpenSpatialView={() => setActiveTab('spatial')}
            onOpenBurnerModal={() => setBurnerModalOpen(true)}
          />
        ) : (
          <div className="relative h-full w-full">
            {/* Interactive Map */}
            <SpatialMapView
              groups={callerGroups}
              allRecords={rangeScopedRecords}
              visibleRecords={visibleMapRecords}
              basemap={basemap}
              labelMode={labelMode}
              poiState={poiState}
              showRouteLine={showRouteLine}
              showIpLinks={showIpLinks}
              visLayers={visLayers}
              measureActive={measureActive}
              selectedCallerNumber={selectedCallerNumber}
              focusTarget={focusTarget}
              cameraFollow={cameraFollow}
              isPlaying={isPlaying}
              onSelectCaller={handleSelectCaller}
              onExitMeasure={() => setMeasureActive(false)}
              onMapReady={handleMapReady}
              onCaptureBridgeReady={handleCaptureBridgeReady}
            />

            {/* Floating Top Toolbar: Left analysis tools */}
            <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDataModalTab('standard');
                  setDataModalOpen(true);
                }}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white/95 px-3 text-[12.5px] font-medium text-[#1f242d] shadow-sm transition-colors hover:bg-[#eef4fc] hover:text-[#003478] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                표준화 결과
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white/95 px-3 text-[12.5px] font-medium text-[#1f242d] shadow-sm transition-colors hover:bg-[#eef4fc] hover:text-[#003478] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                자료 불러오기
              </button>

              <button
                type="button"
                onClick={() => setMeasureActive((prev) => !prev)}
                aria-pressed={measureActive}
                className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border px-3 text-[12.5px] font-medium shadow-sm transition-colors whitespace-nowrap shrink-0 ${
                  measureActive
                    ? 'border-[#062864] bg-[#062864] text-white'
                    : 'border-[#d1d4da] bg-white/95 text-[#1f242d] hover:bg-[#f1f5f9]'
                }`}
              >
                <Ruler className="h-3.5 w-3.5" />
                거리 측정
              </button>

              <button
                type="button"
                onClick={() => setBurnerModalOpen(true)}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white/95 px-3 text-[12.5px] font-medium text-[#1f242d] shadow-sm transition-colors hover:bg-[#fff7ed] hover:text-[#c2410c] whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-[#c2410c]" />
                대포폰 분석
                <span className="font-mono text-[11px] tabular-nums text-[#c2410c]">
                  {burnerFindings.length}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadImage}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white/95 px-3 text-[12.5px] font-medium text-[#1f242d] shadow-sm transition-colors hover:bg-[#f1f5f9] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                이미지 다운로드
              </button>
            </div>

            {/* Floating Top Toolbar: Right label mode toggle (shifted left of right icon rail) */}
            <div
              className="pointer-events-auto absolute top-3 z-20 flex items-center gap-1.5 transition-[right] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ right: `${rightDrawerOpen ? rightControlOffset + 50 : 58}px` }}
            >
              {/* Label mode toggle */}
              <div
                className="hidden overflow-hidden rounded-[5px] border border-[#d1d4da] bg-white/95 shadow-sm lg:flex"
                role="group"
                aria-label="마커 라벨 표시"
              >
                <span className="flex items-center border-r border-[#e5e7eb] bg-[#f8fafc] px-2 text-[11px] font-medium text-[#64748b] whitespace-nowrap">
                  라벨
                </span>
                {(
                  [
                    { id: 'off', label: '끔' },
                    { id: 'time', label: '시간' },
                    { id: 'detail', label: '상세' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLabelMode(item.id)}
                    className={`h-9 cursor-pointer border-0 border-r border-[#e5e7eb] px-2.5 text-[12px] font-medium last:border-r-0 whitespace-nowrap shrink-0 ${
                      labelMode === item.id
                        ? 'bg-[#062864] text-white'
                        : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom-right Basemap Toggle (일반지도 / 위성지도) */}
            <div
              className="pointer-events-auto fixed bottom-3 z-30 flex overflow-hidden rounded-[5px] border border-[#d1d4da] bg-white/95 shadow-md transition-[right] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ right: `${rightControlOffset + 12}px` }}
              role="group"
              aria-label="배경 지도 선택"
            >
              <button
                type="button"
                onClick={() => setBasemap('normal')}
                className={`h-9 cursor-pointer border-0 border-r border-[#e5e7eb] px-3 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  basemap === 'normal'
                    ? 'bg-[#062864] text-white'
                    : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                }`}
              >
                일반지도
              </button>
              <button
                type="button"
                onClick={() => setBasemap('satellite')}
                className={`h-9 cursor-pointer border-0 px-3 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  basemap === 'satellite'
                    ? 'bg-[#062864] text-white'
                    : 'bg-white text-[#475569] hover:bg-[#f1f5f9]'
                }`}
              >
                위성지도
              </button>
            </div>

            {/* Collapsible Left Layer & Filter Panel with vertical 2-icon rail */}
            <aside
              aria-label="지도 레이어 및 필터 패널"
              className="absolute left-3 top-[98px] z-20 flex items-start"
            >
              {leftPanelTab !== null ? (
                <div
                  className={`relative rounded-[6px] border border-[#d1d4da] bg-white/96 shadow-md backdrop-blur transition-[width] duration-200 ${
                    leftPanelTab === 'filter' ? 'w-[292px]' : 'w-[240px]'
                  }`}
                >
                  {/* Top-right outer border vertical 2-icon rail (Layers + Filter) */}
                  <div
                    role="group"
                    aria-label="좌측 패널 전환"
                    className="absolute -right-[42px] top-[-1px] flex flex-col divide-y divide-[#e5e7eb] overflow-hidden rounded-[6px] border border-[#d1d4da] bg-white shadow-[0_2px_10px_rgba(6,40,100,0.14)]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleLeftTab('layers')}
                      aria-label={leftPanelTab === 'layers' ? '레이어 패널 닫기' : '레이어 패널 열기'}
                      aria-pressed={leftPanelTab === 'layers'}
                      title="레이어"
                      className={`flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 transition-colors ${
                        leftPanelTab === 'layers'
                          ? 'bg-[#062864] text-white'
                          : 'bg-white text-[#1f242d] hover:bg-[#eef4fc] hover:text-[#003478]'
                      }`}
                    >
                      <Layers className="h-[19px] w-[19px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleLeftTab('filter')}
                      aria-label={leftPanelTab === 'filter' ? '필터 패널 닫기' : '필터 패널 열기'}
                      aria-pressed={leftPanelTab === 'filter'}
                      title="데이터 필터 조건"
                      className={`relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 transition-colors ${
                        leftPanelTab === 'filter'
                          ? 'bg-[#062864] text-white'
                          : 'bg-white text-[#1f242d] hover:bg-[#eef4fc] hover:text-[#003478]'
                      }`}
                    >
                      <Filter className="h-[18px] w-[18px]" />
                      {activeFilterCount > 0 && (
                        <span
                          className={`absolute right-1 top-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-0.5 font-mono text-[9px] font-bold leading-none tabular-nums ${
                            leftPanelTab === 'filter'
                              ? 'bg-white text-[#062864]'
                              : 'bg-[#c2410c] text-white'
                          }`}
                        >
                          {activeFilterCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {leftPanelTab === 'layers' ? (
                    <>
                      <div className="flex items-center border-b border-[#e5e7eb] bg-[#f8fafc] px-3 py-2 rounded-t-[6px]">
                        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1f242d]">
                          <Layers className="h-3.5 w-3.5 text-[#003478]" />
                          레이어
                        </div>
                      </div>

                      <div className="ccop-scroll max-h-[calc(100vh-320px)] divide-y divide-[#e5e7eb] overflow-y-auto px-3 py-1.5 text-[12px]">
                        {/* Call overlay accordion */}
                        <div className="py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLayerAccordion((prev) => ({
                                ...prev,
                                connections: !prev.connections,
                              }))
                            }
                            aria-expanded={layerAccordion.connections}
                            className="flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left text-[11.5px] font-semibold text-[#475569] hover:text-[#003478]"
                          >
                            {layerAccordion.connections ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>통화 연결 정보</span>
                          </button>
                          {layerAccordion.connections && (
                            <div className="mt-2 space-y-1.5 pl-0.5">
                              <label className="flex cursor-pointer items-center gap-2 py-0.5 text-[#1f242d]">
                                <input
                                  type="checkbox"
                                  checked={showRouteLine}
                                  onChange={(e) => setShowRouteLine(e.target.checked)}
                                  className="ccop-checkbox"
                                />
                                <span>통화 경로선</span>
                              </label>
                              <label className="flex cursor-pointer items-center gap-2 py-0.5 text-[#1f242d]">
                                <input
                                  type="checkbox"
                                  checked={showIpLinks}
                                  onChange={(e) => setShowIpLinks(e.target.checked)}
                                  className="ccop-checkbox"
                                />
                                <span>동일 IP 연결선</span>
                              </label>
                            </div>
                          )}
                        </div>

                        {/* POI layers accordion */}
                        <div className="py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLayerAccordion((prev) => ({
                                ...prev,
                                poi: !prev.poi,
                              }))
                            }
                            aria-expanded={layerAccordion.poi}
                            className="flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left text-[11.5px] font-semibold text-[#475569] hover:text-[#003478]"
                          >
                            {layerAccordion.poi ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>참고 시설 (POI)</span>
                          </button>
                          {layerAccordion.poi && (
                            <div className="mt-2 space-y-1.5 pl-0.5">
                              {(
                                [
                                  { key: 'police', label: '경찰서' },
                                  { key: 'bank', label: '은행' },
                                  { key: 'cctv', label: 'CCTV' },
                                  { key: 'wifi', label: '공공 와이파이' },
                                ] as const
                              ).map((item) => (
                                <label
                                  key={item.key}
                                  className="flex cursor-pointer items-center gap-2 text-[#1f242d]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={poiState[item.key]}
                                    onChange={(e) =>
                                      setPoiState((prev) => ({
                                        ...prev,
                                        [item.key]: e.target.checked,
                                      }))
                                    }
                                    className="ccop-checkbox"
                                  />
                                  <span>{item.label}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Visualization result layers accordion */}
                        <div className="py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLayerAccordion((prev) => ({
                                ...prev,
                                analysis: !prev.analysis,
                              }))
                            }
                            aria-expanded={layerAccordion.analysis}
                            className="flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left text-[11.5px] font-semibold text-[#475569] hover:text-[#003478]"
                          >
                            {layerAccordion.analysis ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">시각화 결과 ({visLayers.length})</span>
                          </button>

                          {layerAccordion.analysis && (
                            <div className="mt-2 pl-0.5">
                              {visLayers.length === 0 ? (
                                <p className="text-[11px] leading-relaxed text-[#94a3b8]">
                                  공간 분석 패널에서 생성한 시각화 결과가 표시됩니다.
                                </p>
                              ) : (
                                <ul className="space-y-1.5">
                                  {visLayers.map((layer) => (
                                    <li
                                      key={layer.id}
                                      className="flex items-center justify-between gap-1.5 rounded border border-[#e5e7eb] bg-[#f8fafc] px-2 py-1.5"
                                    >
                                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={layer.visible}
                                          onChange={(e) =>
                                            setVisLayers((prev) =>
                                              prev.map((l) =>
                                                l.id === layer.id
                                                  ? { ...l, visible: e.target.checked }
                                                  : l,
                                              ),
                                            )
                                          }
                                          className="ccop-checkbox"
                                        />
                                        <span
                                          className="h-2 w-2 shrink-0 rounded-full"
                                          style={{ backgroundColor: layer.color }}
                                        />
                                        <span className="truncate text-[11.5px] font-medium text-[#1f242d]">
                                          {layer.name}
                                        </span>
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setVisLayers((prev) =>
                                            prev.filter((l) => l.id !== layer.id),
                                          )
                                        }
                                        aria-label={`${layer.name} 삭제`}
                                        className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#94a3b8] hover:text-[#c2410c]"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <SpatialFilterPanel
                      records={records}
                      filteredCount={rangeScopedRecords.length}
                      catalog={filterCatalog}
                      filters={dynamicFilters}
                      onChangeFilters={handleChangeDynamicFilters}
                      onClearAll={handleClearAllFilters}
                    />
                  )}
                </div>
              ) : (
                <div
                  role="group"
                  aria-label="좌측 패널 열기"
                  className="flex flex-col divide-y divide-[#e5e7eb] overflow-hidden rounded-[6px] border border-[#d1d4da] bg-white shadow-[0_2px_10px_rgba(6,40,100,0.14)]"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleLeftTab('layers')}
                    aria-label="레이어 패널 열기"
                    title="레이어"
                    aria-expanded="false"
                    className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 bg-white text-[#1f242d] transition-colors hover:bg-[#eef4fc] hover:text-[#003478]"
                  >
                    <Layers className="h-[19px] w-[19px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleLeftTab('filter')}
                    aria-label="필터 패널 열기"
                    title="데이터 필터 조건"
                    aria-expanded="false"
                    className="relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center border-0 bg-white text-[#1f242d] transition-colors hover:bg-[#eef4fc] hover:text-[#003478]"
                  >
                    <Filter className="h-[18px] w-[18px]" />
                    {activeFilterCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#c2410c] px-0.5 font-mono text-[9px] font-bold leading-none tabular-nums text-white">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </aside>

            {/* Bottom-center Timelapse Dock */}
            <TimelapseDock
              records={records}
              scopedRecords={filteredRecords}
              minMs={fullMinMs}
              maxMs={fullMaxMs}
              range={timelapseRange}
              isFilterSynced={rangeSyncSource === 'filter'}
              currentTimeMs={currentTimeMs}
              isPlaying={isPlaying}
              isAllPeriod={isAllPeriod}
              visibleCount={visibleRecords.length}
              totalScopedCount={rangeScopedRecords.length}
              speedValue={speedValue}
              speedUnit={speedUnit}
              cameraFollow={cameraFollow}
              isRecording={isRecording}
              recordProgress={recordProgress}
              rightDrawerOpen={rightDrawerOpen}
              rightDrawerWidth={rightControlOffset}
              onTogglePlay={handleTogglePlay}
              onRestart={handleRestart}
              onSeek={handleSeek}
              onShowAllPeriod={handleShowAllPeriod}
              onRangeChange={handleTimelapseRangeChange}
              onSpeedValueChange={setSpeedValue}
              onSpeedUnitChange={setSpeedUnit}
              onToggleCameraFollow={() => setCameraFollow((prev) => !prev)}
              onToggleRecordVideo={handleToggleRecordVideo}
            />
          </div>
        )}
      </main>

      {/* Right Slide Drawer with icon ON/OFF rail (공간 분석 on top, 실시간 행위 정보 below) */}
      <RightSlideDrawer
        open={activeTab === 'spatial' && rightDrawerOpen}
        railVisible={activeTab === 'spatial' && !loading && !loadError}
        width={rightDrawerWidth}
        mode={rightPanelMode}
        datasetName={datasetName}
        allRecords={records}
        filteredCount={rangeScopedRecords.length}
        activeFilterCount={activeFilterCount}
        visibleRecords={visibleRecords}
        latestTriggeredRecord={latestTriggeredRecord}
        nextRecord={nextRecord}
        selectedCallerNumber={selectedCallerNumber}
        selectedRecordId={selectedRecordId}
        isPlaying={isPlaying}
        isAllPeriod={isAllPeriod}
        onWidthChange={setRightDrawerWidth}
        onToggleRailTab={handleToggleRightRailTab}
        onFocusRecord={handleFocusRecord}
        onAddVisLayer={handleAddVisLayer}
      />

      {/* Burner Phone Pattern Analysis Modal */}
      <BurnerPhoneModal
        open={burnerModalOpen}
        onClose={() => setBurnerModalOpen(false)}
        findings={burnerFindings}
        datasetName={datasetName}
        onLocateFinding={handleLocateFinding}
      />

      {/* Standardization Result & Raw Table View Modal */}
      <DataTableModal
        open={dataModalOpen}
        initialTab={dataModalTab}
        dataset={rawDataset}
        records={records}
        report={report}
        selectedCrs={selectedCrs}
        onClose={() => setDataModalOpen(false)}
        onLocateRecord={handleFocusRecord}
      />

      {/* Non-intrusive Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-[120px] z-[80] -translate-x-1/2 rounded-[6px] border border-[#062864] bg-[#062864] px-4 py-2 text-[12.5px] font-medium text-white shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
