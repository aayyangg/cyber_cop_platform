import type { CallRecord, DynamicFilterKind, DynamicSpatialFilter } from '../types/callRecord';

export interface SpatialFilterField {
  key: string;
  label: string;
  kind: DynamicFilterKind;
  unit?: string;
  precision?: number;
  getString: (rec: CallRecord) => string;
  getNumber: (rec: CallRecord) => number;
}

const CORE_FIELDS: SpatialFilterField[] = [
  {
    key: 'locationLabel',
    label: '주소 · 추정 위치',
    kind: 'categorical',
    getString: (r) => r.locationLabel || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'region',
    label: '추출지역',
    kind: 'categorical',
    getString: (r) => r.region || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'lat',
    label: '위도',
    kind: 'numeric',
    precision: 4,
    getString: (r) => (Number.isFinite(r.lat) ? r.lat.toFixed(4) : ''),
    getNumber: (r) => r.lat,
  },
  {
    key: 'lng',
    label: '경도',
    kind: 'numeric',
    precision: 4,
    getString: (r) => (Number.isFinite(r.lng) ? r.lng.toFixed(4) : ''),
    getNumber: (r) => r.lng,
  },
  {
    key: 'timestamp',
    label: '통화 시작 시간',
    kind: 'time',
    getString: (r) => `${r.callDate} ${r.callTime}`.trim(),
    getNumber: (r) => r.timestamp,
  },
  {
    key: 'durationSec',
    label: '통화 시간 (초)',
    kind: 'numeric',
    unit: '초',
    precision: 0,
    getString: (r) => String(r.durationSec),
    getNumber: (r) => r.durationSec,
  },
  {
    key: 'callerNumber',
    label: '발신번호',
    kind: 'categorical',
    getString: (r) => r.callerNumber || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'calleeNumber',
    label: '착신번호',
    kind: 'categorical',
    getString: (r) => r.calleeNumber || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'extractType',
    label: '추출구분',
    kind: 'categorical',
    getString: (r) => r.extractType || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'carrier',
    label: '업체명',
    kind: 'categorical',
    getString: (r) => r.carrier || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'ipAddress',
    label: 'IP번호',
    kind: 'categorical',
    getString: (r) => r.ipAddress || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'scope',
    label: '제공범위',
    kind: 'categorical',
    getString: (r) => r.scope || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'direction',
    label: '발착구분',
    kind: 'categorical',
    getString: (r) => r.direction || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'country',
    label: '국가명',
    kind: 'categorical',
    getString: (r) => r.country || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'intelligentNumber',
    label: '지능망번호',
    kind: 'categorical',
    getString: (r) => r.intelligentNumber || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'billingNumber',
    label: '과금번호',
    kind: 'categorical',
    getString: (r) => r.billingNumber || '',
    getNumber: () => Number.NaN,
  },
  {
    key: 'seq',
    label: '순번',
    kind: 'numeric',
    precision: 0,
    getString: (r) => String(r.seq),
    getNumber: (r) => r.seq,
  },
];

export function buildFilterFieldCatalog(records: CallRecord[]): SpatialFilterField[] {
  const extraKeySet = new Set<string>();
  for (const r of records) {
    for (const k of Object.keys(r.extraFields)) {
      if (k.trim()) extraKeySet.add(k);
    }
  }

  const extraFields: SpatialFilterField[] = Array.from(extraKeySet).map((key) => {
    const samples = records
      .map((r) => (r.extraFields[key] ?? '').trim())
      .filter(Boolean)
      .slice(0, 30);
    const numericSamples = samples.filter((s) => /^-?\d+(\.\d+)?$/.test(s));
    const isNumeric =
      samples.length >= 2 &&
      numericSamples.length / samples.length >= 0.8 &&
      !samples.some((s) => s.length > 6 && s.startsWith('0'));

    return {
      key: `extra:${key}`,
      label: key,
      kind: isNumeric ? 'numeric' : 'categorical',
      precision: samples.some((s) => s.includes('.')) ? 2 : 0,
      getString: (r) => r.extraFields[key] ?? '',
      getNumber: (r) => {
        const raw = (r.extraFields[key] ?? '').replace(/,/g, '').trim();
        const num = Number.parseFloat(raw);
        return Number.isFinite(num) ? num : Number.NaN;
      },
    };
  });

  return [...CORE_FIELDS, ...extraFields];
}

export function getFieldBounds(
  records: CallRecord[],
  field: SpatialFilterField,
): { min: number; max: number; values: number[] } {
  const values = records.map((r) => field.getNumber(r)).filter((v) => Number.isFinite(v));
  if (values.length === 0) return { min: 0, max: 1, values: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { min, max: max === min ? min + 1 : max, values };
}

export interface HistogramBin {
  start: number;
  end: number;
  count: number;
  ratio: number;
}

export function buildNumericHistogram(
  values: number[],
  min: number,
  max: number,
  binCount = 20,
): HistogramBin[] {
  const span = Math.max(1e-9, max - min);
  const counts = new Array<number>(binCount).fill(0);

  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    const norm = Math.min(1, Math.max(0, (v - min) / span));
    const idx = Math.min(binCount - 1, Math.floor(norm * binCount));
    counts[idx] += 1;
  }

  const peak = Math.max(...counts, 1);
  return counts.map((count, i) => ({
    start: min + (i / binCount) * span,
    end: min + ((i + 1) / binCount) * span,
    count,
    ratio: count / peak,
  }));
}

export function applyDynamicFilters(
  records: CallRecord[],
  filters: DynamicSpatialFilter[],
  catalog: SpatialFilterField[],
): CallRecord[] {
  if (filters.length === 0) return records;
  const fieldMap = new Map(catalog.map((f) => [f.key, f]));

  return records.filter((rec) => {
    for (const flt of filters) {
      const field = fieldMap.get(flt.fieldKey);
      if (!field) continue;

      if (flt.kind === 'categorical') {
        if (flt.selectedValues.length === 0) continue;
        const val = field.getString(rec) || '(빈 값)';
        if (!flt.selectedValues.includes(val)) return false;
      } else {
        const num = field.getNumber(rec);
        if (flt.minVal !== null || flt.maxVal !== null) {
          if (!Number.isFinite(num)) return false;
          if (flt.minVal !== null && num < flt.minVal - 1e-6) return false;
          if (flt.maxVal !== null && num > flt.maxVal + 1e-6) return false;
        }
      }
    }
    return true;
  });
}

export function isFilterActive(flt: DynamicSpatialFilter): boolean {
  if (flt.kind === 'categorical') return flt.selectedValues.length > 0;
  return flt.minVal !== null || flt.maxVal !== null;
}

export function createDefaultFilterForField(
  records: CallRecord[],
  field: SpatialFilterField,
): DynamicSpatialFilter {
  const id = `flt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (field.kind === 'categorical') {
    return {
      id,
      fieldKey: field.key,
      kind: 'categorical',
      selectedValues: [],
      minVal: null,
      maxVal: null,
    };
  }
  const bounds = getFieldBounds(records, field);
  return {
    id,
    fieldKey: field.key,
    kind: field.kind,
    selectedValues: [],
    minVal: bounds.values.length > 0 ? bounds.min : null,
    maxVal: bounds.values.length > 0 ? bounds.max : null,
  };
}
