import * as XLSX from 'xlsx';
import type {
  CallRecord,
  ColumnMapping,
  CoordResolutionMode,
  CoordStatus,
  DetectedCrs,
  RawTableDataset,
  StandardizationReport,
} from '../types/callRecord';
import {
  decodeKoreanCsv,
  parseCsvLine,
  resolveCallerGeo,
} from './callDataParser';

function cleanValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw).replace(/^['"\s]+/, '').replace(/['"\s]+$/, '').trim();
}

function splitCsvLines(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return normalized
    .split(/(?=KT유선,|SKT,|LGU\+,|KT,|SKB,|LG유플러스,)/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parses CSV, XLSX/XLS, or JSON(RDB export) into a unified raw table dataset
 * preserving original column names and exact raw cell strings.
 */
export function parseRawDatasetFromBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): RawTableDataset {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'array' });
    } catch {
      throw new Error('Excel(.xlsx/.xls) 파일이 손상되었거나 암호가 설정되어 있어 읽을 수 없습니다.');
    }
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Excel 파일에 읽을 수 있는 시트가 없습니다.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    if (matrix.length < 2) {
      return { fileName, sourceFormat: 'XLSX', headers: [], rows: [] };
    }
    const headers = (matrix[0] ?? []).map((h, i) => cleanValue(h) || `컬럼_${i + 1}`);
    const rows = matrix
      .slice(1)
      .filter((r) => Array.isArray(r) && r.some((cell) => cleanValue(cell) !== ''))
      .map((r) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = cleanValue(r[idx]);
        });
        return obj;
      });
    return { fileName, sourceFormat: 'XLSX', headers, rows };
  }

  if (lower.endsWith('.json')) {
    const text = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '').trim();
    if (!text) {
      throw new Error('JSON 파일 내용이 비어 있습니다.');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      throw new Error('JSON 구문 오류가 있습니다. 올바른 JSON 형식인지 확인해 주세요.');
    }
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null
        ? ((parsed as { rows?: unknown[]; data?: unknown[] }).rows ??
          (parsed as { rows?: unknown[]; data?: unknown[] }).data ??
          [])
        : [];
    const objRows = arr.filter(
      (item): item is Record<string, unknown> => typeof item === 'object' && item !== null,
    );
    const headerSet = new Set<string>();
    objRows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
    const headers = Array.from(headerSet);
    const rows = objRows.map((r) => {
      const out: Record<string, string> = {};
      headers.forEach((h) => {
        out[h] = cleanValue(r[h]);
      });
      return out;
    });
    return { fileName, sourceFormat: 'RDB/JSON', headers, rows };
  }

  // Default: CSV (CP949/EUC-KR or UTF-8)
  const text = decodeKoreanCsv(buffer);
  const lines = splitCsvLines(text);
  if (lines.length < 2) {
    return { fileName, sourceFormat: 'CSV', headers: [], rows: [] };
  }
  const headers = parseCsvLine(lines[0]).map((h, i) => cleanValue(h) || `컬럼_${i + 1}`);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    if (cols.every((c) => cleanValue(c) === '')) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cleanValue(cols[idx]);
    });
    rows.push(obj);
  }
  return { fileName, sourceFormat: 'CSV', headers, rows };
}

function findByKeywords(headers: string[], keywords: string[], exclude: string[] = []): string {
  const lowerExc = exclude.map((e) => e.toLowerCase());
  const exact = headers.find((h) => {
    const hl = h.toLowerCase().replace(/\s+/g, '');
    if (lowerExc.some((e) => hl.includes(e))) return false;
    return keywords.some((kw) => hl === kw.toLowerCase().replace(/\s+/g, ''));
  });
  if (exact) return exact;

  const partial = headers.find((h) => {
    const hl = h.toLowerCase().replace(/\s+/g, '');
    if (lowerExc.some((e) => hl.includes(e))) return false;
    return keywords.some((kw) => hl.includes(kw.toLowerCase().replace(/\s+/g, '')));
  });
  return partial ?? '';
}

function sampleValues(rows: Record<string, string>[], col: string, limit = 30): string[] {
  if (!col) return [];
  const out: string[] = [];
  for (let i = 0; i < rows.length && out.length < limit; i += 1) {
    const v = rows[i][col];
    if (v) out.push(v);
  }
  return out;
}

const PHONE_RE = /^(01[016789]|02|0[3-6][1-5]|070|050\d)-?\d{3,4}-?\d{4}$/;
const DATE_RE = /^\d{4}[-./]\d{1,2}[-./]\d{1,2}/;
const TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?/;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

export interface DetectionResult {
  mapping: ColumnMapping;
  confidence: 'high' | 'medium' | 'low';
  detectedCrs: DetectedCrs;
  crsAmbiguous: boolean;
  crsMessage: string;
  hasExplicitLatLngColumns: boolean;
}

/**
 * Detects column mapping & coordinate reference system using both
 * column name semantics and sampled data value patterns.
 */
export function detectColumnMapping(dataset: RawTableDataset): DetectionResult {
  const { headers, rows } = dataset;

  let callerColumn = findByKeywords(headers, ['발신번호', '발신', 'caller', 'from_num', 'orig', 'sending']);
  let calleeColumn = findByKeywords(headers, ['착신번호', '착신', 'callee', 'to_num', 'dest', 'receiving']);
  let latColumn = findByKeywords(headers, ['위도', 'latitude', 'lat', 'y좌표', 'y_coord'], ['city', 'state']);
  let lngColumn = findByKeywords(headers, ['경도', 'longitude', 'lng', 'lon', 'x좌표', 'x_coord']);
  let dateColumn = findByKeywords(headers, ['통화월일', '통화일', '발신일', '일자', '날짜', 'call_date', 'date']);
  let timeColumn = findByKeywords(headers, ['통화시분초', '통화시각', '시분초', '시작시간', 'call_time', 'time'], ['통화초', 'duration']);
  let durationColumn = findByKeywords(headers, ['통화초', '통화시간', '초', 'duration', 'elapsed', 'sec']);
  const regionColumn = findByKeywords(headers, ['추출지역', '발신지역', '지역', '주소', 'region', 'area', 'addr']);
  const carrierColumn = findByKeywords(headers, ['업체명', '통신사', '사업자', 'carrier', 'telco']);
  const extractTypeColumn = findByKeywords(headers, ['추출구분', '통화구분', '유형', 'extract_type']);
  const scopeColumn = findByKeywords(headers, ['제공범위', '범위', 'scope']);
  const directionColumn = findByKeywords(headers, ['발착구분', '발착', '방향', 'direction']);
  const countryColumn = findByKeywords(headers, ['국가명', '국가', 'country']);
  const intelligentNumberColumn = findByKeywords(headers, ['지능망번호', '지능망']);
  const billingNumberColumn = findByKeywords(headers, ['과금번호', '과금']);
  let ipColumn = findByKeywords(headers, ['ip번호', '발신ip', 'ip주소', 'ip_addr', 'ip']);
  const seqColumn = findByKeywords(headers, ['순번', '번호', 'seq', 'no', 'id'], ['발신', '착신', '지능망', '과금', 'ip', '전화']);

  // Fallback value-based detection for unmapped critical columns
  for (const h of headers) {
    const vals = sampleValues(rows, h);
    if (vals.length === 0) continue;

    if (!callerColumn && vals.filter((v) => PHONE_RE.test(v)).length / vals.length >= 0.7) {
      callerColumn = h;
      continue;
    }
    if (
      !calleeColumn &&
      h !== callerColumn &&
      vals.filter((v) => PHONE_RE.test(v)).length / vals.length >= 0.7
    ) {
      calleeColumn = h;
      continue;
    }
    if (!dateColumn && vals.filter((v) => DATE_RE.test(v)).length / vals.length >= 0.7) {
      dateColumn = h;
      continue;
    }
    if (!timeColumn && h !== dateColumn && vals.filter((v) => TIME_RE.test(v)).length / vals.length >= 0.7) {
      timeColumn = h;
      continue;
    }
    if (!ipColumn && vals.filter((v) => IPV4_RE.test(v)).length / vals.length >= 0.6) {
      ipColumn = h;
      continue;
    }
    if (!latColumn && !lngColumn) {
      const nums = vals.map((v) => Number.parseFloat(v)).filter((n) => !Number.isNaN(n));
      if (nums.length / vals.length >= 0.8) {
        if (nums.every((n) => n >= 32.5 && n <= 39.5)) {
          latColumn = h;
        } else if (nums.every((n) => n >= 124 && n <= 132.5)) {
          lngColumn = h;
        }
      }
    }
    if (!durationColumn && h !== seqColumn) {
      const nums = vals.map((v) => Number.parseFloat(v)).filter((n) => !Number.isNaN(n) && n >= 0);
      if (nums.length / vals.length >= 0.8 && nums.some((n) => !Number.isInteger(n))) {
        durationColumn = h;
      }
    }
  }

  // CRS Detection from explicit lat/lng columns
  const hasExplicitLatLngColumns = Boolean(latColumn && lngColumn);
  let detectedCrs: DetectedCrs = 'unknown';
  let crsAmbiguous = true;
  let crsMessage = '원본 파일에 위도·경도 컬럼이 없습니다. 좌표계가 불명확하므로 처리 방식을 확인해 주세요.';

  if (hasExplicitLatLngColumns) {
    const latNums = sampleValues(rows, latColumn)
      .map((v) => Number.parseFloat(v))
      .filter((n) => !Number.isNaN(n));
    const lngNums = sampleValues(rows, lngColumn)
      .map((v) => Number.parseFloat(v))
      .filter((n) => !Number.isNaN(n));

    if (latNums.length === 0 && lngNums.length === 0) {
      detectedCrs = 'unknown';
      crsAmbiguous = true;
      crsMessage = '위도·경도 컬럼은 있으나 유효한 좌표 값이 비어 있습니다. 확인이 필요합니다.';
    } else if (
      latNums.every((n) => n >= 32 && n <= 40) &&
      lngNums.every((n) => n >= 124 && n <= 133)
    ) {
      detectedCrs = 'EPSG:4326';
      crsAmbiguous = false;
      crsMessage = 'WGS84 경위도(EPSG:4326) 좌표계로 자동 인식되었습니다.';
    } else if (latNums.some((n) => Math.abs(n) > 100000) || lngNums.some((n) => Math.abs(n) > 100000)) {
      const maxVal = Math.max(...latNums.map(Math.abs), ...lngNums.map(Math.abs));
      detectedCrs = maxVal > 1400000 ? 'EPSG:5179' : 'EPSG:5186';
      crsAmbiguous = true;
      crsMessage = '투영 좌표계(미터 단위) 값으로 추정됩니다. 좌표계(EPSG:5179 / 5186)를 확인해 주세요.';
    } else {
      detectedCrs = 'unknown';
      crsAmbiguous = true;
      crsMessage = '좌표 값 범위가 한반도 WGS84 표준 범위를 벗어납니다. 좌표계와 컬럼 매핑을 확인해 주세요.';
    }
  }

  const matchedCore =
    (callerColumn ? 1 : 0) +
    (dateColumn || timeColumn ? 1 : 0) +
    (durationColumn ? 1 : 0) +
    (hasExplicitLatLngColumns && !crsAmbiguous ? 1 : 0);

  const confidence: 'high' | 'medium' | 'low' =
    matchedCore >= 4 ? 'high' : matchedCore >= 2 ? 'medium' : 'low';

  return {
    mapping: {
      callerColumn,
      calleeColumn,
      latColumn,
      lngColumn,
      dateColumn,
      timeColumn,
      durationColumn,
      regionColumn,
      carrierColumn,
      extractTypeColumn,
      scopeColumn,
      directionColumn,
      countryColumn,
      intelligentNumberColumn,
      billingNumberColumn,
      ipColumn,
      seqColumn,
    },
    confidence,
    detectedCrs,
    crsAmbiguous,
    crsMessage,
    hasExplicitLatLngColumns,
  };
}

const FALLBACK_TIMESTAMP_MS = Date.parse('2017-01-01T00:00:00+09:00');

function parseTimestamp(dateStr: string, timeStr: string): number {
  const cleanDate = dateStr.replace(/\./g, '-').trim();
  const cleanTime = timeStr.trim();

  // Handle combined datetime inside dateColumn
  if (cleanDate.includes(' ') || cleanDate.includes('T')) {
    const normalized = cleanDate.replace(' ', 'T');
    const parsed = Date.parse(normalized.includes('+') ? normalized : `${normalized}+09:00`);
    if (Number.isFinite(parsed)) return parsed;
  }

  const iso = `${cleanDate}T${cleanTime || '00:00:00'}+09:00`;
  const parsed = Date.parse(iso);
  if (Number.isFinite(parsed)) return parsed;
  const fallback = Date.parse(`${cleanDate} ${cleanTime || '00:00:00'}`);
  return Number.isFinite(fallback) ? fallback : FALLBACK_TIMESTAMP_MS;
}

function splitDateTime(rawDate: string, rawTime: string): { callDate: string; callTime: string } {
  if (!rawTime && (rawDate.includes(' ') || rawDate.includes('T'))) {
    const [d, t] = rawDate.split(/[ T]/);
    return { callDate: d ?? rawDate, callTime: t ?? '' };
  }
  return { callDate: rawDate, callTime: rawTime };
}

export function buildStandardizedRecords(
  dataset: RawTableDataset,
  mapping: ColumnMapping,
  crs: DetectedCrs,
  coordMode: CoordResolutionMode,
  detectionMeta?: Pick<DetectionResult, 'confidence' | 'crsAmbiguous' | 'crsMessage' | 'hasExplicitLatLngColumns'>,
): {
  records: CallRecord[];
  mapRecords: CallRecord[];
  report: StandardizationReport;
} {
  const usedCols = new Set(Object.values(mapping).filter(Boolean));
  const unmappedDetailColumns = dataset.headers.filter((h) => !usedCols.has(h));

  let exactCoordCount = 0;
  let inferredCoordCount = 0;
  let missingCoordCount = 0;
  let errorCoordCount = 0;

  const records: CallRecord[] = [];

  for (let i = 0; i < dataset.rows.length; i += 1) {
    const row = dataset.rows[i];
    const get = (col: string) => (col ? row[col] ?? '' : '');

    const callerNumber = get(mapping.callerColumn);
    if (!callerNumber) continue;

    const seq = Number.parseInt(get(mapping.seqColumn), 10) || i + 1;
    const carrier = get(mapping.carrierColumn);
    const extractType = get(mapping.extractTypeColumn) || '일반전화';
    const region = get(mapping.regionColumn);
    const scope = get(mapping.scopeColumn);
    const direction = get(mapping.directionColumn) || '착신';
    const calleeNumber = get(mapping.calleeColumn);
    const { callDate, callTime } = splitDateTime(get(mapping.dateColumn), get(mapping.timeColumn));
    const rawDuration = Number.parseFloat(get(mapping.durationColumn));
    const durationSec = Number.isFinite(rawDuration) ? Math.max(0, rawDuration) : 0;
    const country = get(mapping.countryColumn);
    const intelligentNumber = get(mapping.intelligentNumberColumn);
    const billingNumber = get(mapping.billingNumberColumn);
    const ipAddress = get(mapping.ipColumn);
    const timestamp = parseTimestamp(callDate || '2017-01-01', callTime || '00:00:00');

    const rawLat = get(mapping.latColumn);
    const rawLng = get(mapping.lngColumn);

    let lat = Number.NaN;
    let lng = Number.NaN;
    let locationLabel = '좌표 미확인';
    let locationSource = '';
    let coordStatus: CoordStatus = 'missing';
    let rawCoordError = '';

    const hasLatCol = Boolean(mapping.latColumn);
    const hasLngCol = Boolean(mapping.lngColumn);

    if (!hasLatCol || !hasLngCol) {
      missingCoordCount += 1;
      rawCoordError = '원본 위경도 컬럼 없음';
    } else if (!rawLat || !rawLng) {
      missingCoordCount += 1;
      rawCoordError = '위도 또는 경도 값 누락';
    } else {
      const parsedLat = Number.parseFloat(rawLat);
      const parsedLng = Number.parseFloat(rawLng);
      if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
        errorCoordCount += 1;
        rawCoordError = '숫자 형식 오류';
      } else if (
        crs === 'EPSG:4326' &&
        (parsedLat < -90 || parsedLat > 90 || parsedLng < -180 || parsedLng > 180)
      ) {
        errorCoordCount += 1;
        rawCoordError = '위경도 범위 이탈';
      } else if (crs === 'EPSG:4326') {
        lat = parsedLat;
        lng = parsedLng;
        locationLabel = region || `${parsedLat.toFixed(4)}, ${parsedLng.toFixed(4)}`;
        locationSource = '원본 위경도 (EPSG:4326)';
        coordStatus = 'exact';
        exactCoordCount += 1;
      } else {
        // Ambiguous projected/unknown CRS — flag for user verification
        errorCoordCount += 1;
        rawCoordError = `좌표계 불명확 (${crs === 'unknown' ? '미지정' : crs})`;
      }
    }

    // If raw coordinate missing/invalid and user enabled fallback area-code inference
    if (coordStatus !== 'exact' && coordMode === 'infer') {
      const geo = resolveCallerGeo(callerNumber, region, ipAddress);
      lat = geo.lat;
      lng = geo.lng;
      locationLabel = geo.label;
      locationSource = geo.source;
      coordStatus = 'inferred';
      inferredCoordCount += 1;
    } else if (coordStatus !== 'exact' && coordMode === 'strict') {
      coordStatus = rawCoordError.includes('누락') || rawCoordError.includes('없음') ? 'missing' : 'error';
      locationLabel = '';
      locationSource = rawCoordError;
    }

    const extraFields: Record<string, string> = {};
    unmappedDetailColumns.forEach((col) => {
      extraFields[col] = row[col] ?? '';
    });

    records.push({
      id: `call-${seq}-${timestamp}-${callerNumber}-${i}`,
      carrier,
      seq,
      extractType,
      region,
      scope,
      direction,
      callerNumber,
      callDate,
      callTime,
      timestamp,
      calleeNumber,
      durationSec,
      country,
      intelligentNumber,
      billingNumber,
      ipAddress,
      lat,
      lng,
      locationLabel,
      locationSource,
      coordStatus,
      rawLat,
      rawLng,
      rawCoordError,
      extraFields,
    });
  }

  records.sort((a, b) => a.timestamp - b.timestamp || a.seq - b.seq);
  const mapRecords = records.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));

  const report: StandardizationReport = {
    mapping,
    confidence: detectionMeta?.confidence ?? 'medium',
    detectedCrs: crs,
    crsAmbiguous: detectionMeta?.crsAmbiguous ?? (crs !== 'EPSG:4326'),
    crsMessage:
      detectionMeta?.crsMessage ??
      (crs === 'EPSG:4326'
        ? 'WGS84 경위도(EPSG:4326) 좌표계 확인 완료'
        : '좌표계 확인이 필요합니다.'),
    hasExplicitLatLngColumns: detectionMeta?.hasExplicitLatLngColumns ?? Boolean(mapping.latColumn && mapping.lngColumn),
    totalCount: records.length,
    exactCoordCount,
    inferredCoordCount,
    convertedCoordCount: exactCoordCount + inferredCoordCount,
    missingCoordCount,
    errorCoordCount,
    unmappedDetailColumns,
  };

  return { records, mapRecords, report };
}
