import React, { useMemo, useState } from 'react';
import { Plus, X, RotateCcw, Search, Filter } from 'lucide-react';
import type { CallRecord, DynamicSpatialFilter } from '../types/callRecord';
import {
  buildNumericHistogram,
  createDefaultFilterForField,
  getFieldBounds,
  type SpatialFilterField,
} from '../utils/spatialFilterEngine';
import { formatKoreanClock, formatKoreanDateWithDay } from '../utils/callDataParser';

interface SpatialFilterPanelProps {
  records: CallRecord[];
  filteredCount: number;
  catalog: SpatialFilterField[];
  filters: DynamicSpatialFilter[];
  onChangeFilters: (next: DynamicSpatialFilter[]) => void;
  onClearAll: () => void;
}

function formatNumericTick(val: number, field: SpatialFilterField): string {
  if (field.kind === 'time') {
    const d = new Date(val);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi}`;
  }
  const precision = field.precision ?? 2;
  const text = precision === 0 ? String(Math.round(val)) : val.toFixed(precision);
  return field.unit ? `${text}${field.unit}` : text;
}

interface FilterCardProps {
  filter: DynamicSpatialFilter;
  records: CallRecord[];
  catalog: SpatialFilterField[];
  onUpdate: (next: DynamicSpatialFilter) => void;
  onRemove: () => void;
}

const FilterCard: React.FC<FilterCardProps> = ({
  filter,
  records,
  catalog,
  onUpdate,
  onRemove,
}) => {
  const [optionQuery, setOptionQuery] = useState('');
  const field = catalog.find((f) => f.key === filter.fieldKey) ?? catalog[0];

  // Categorical options with occurrence counts
  const categoryOptions = useMemo(() => {
    if (!field || field.kind !== 'categorical') return [];
    const counts = new Map<string, number>();
    for (const r of records) {
      const val = field.getString(r) || '(빈 값)';
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    const q = optionQuery.trim().toLowerCase();
    return Array.from(counts.entries())
      .filter(([val]) => !q || val.toLowerCase().includes(q))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  }, [records, field, optionQuery]);

  // Numeric / Time histogram bounds & bins
  const bounds = useMemo(() => {
    if (!field || field.kind === 'categorical') {
      return { min: 0, max: 1, values: [] as number[] };
    }
    return getFieldBounds(records, field);
  }, [records, field]);

  const bins = useMemo(() => {
    if (!field || field.kind === 'categorical' || bounds.values.length === 0) return [];
    return buildNumericHistogram(bounds.values, bounds.min, bounds.max, 22);
  }, [field, bounds]);

  if (!field) return null;

  const handleFieldChange = (nextKey: string) => {
    const nextField = catalog.find((f) => f.key === nextKey);
    if (!nextField) return;
    const fresh = createDefaultFilterForField(records, nextField);
    onUpdate({ ...fresh, id: filter.id });
    setOptionQuery('');
  };

  const toggleCategoryValue = (val: string) => {
    const exists = filter.selectedValues.includes(val);
    const nextValues = exists
      ? filter.selectedValues.filter((v) => v !== val)
      : [...filter.selectedValues, val];
    onUpdate({ ...filter, selectedValues: nextValues });
  };

  const curMin = filter.minVal ?? bounds.min;
  const curMax = filter.maxVal ?? bounds.max;
  const span = Math.max(1e-9, bounds.max - bounds.min);
  const step = field.kind === 'time' ? Math.max(1000, span / 200) : field.precision === 0 ? 1 : span / 200;

  const updateRange = (nextMin: number, nextMax: number) => {
    const clampedMin = Math.max(bounds.min, Math.min(nextMin, bounds.max));
    const clampedMax = Math.max(clampedMin, Math.min(nextMax, bounds.max));
    onUpdate({ ...filter, minVal: clampedMin, maxVal: clampedMax });
  };

  // Compute matched record timestamp span for numeric filter timelapse sync readout
  const isRangeNarrowed =
    (field.kind === 'numeric' || field.kind === 'time') &&
    bounds.values.length > 0 &&
    (curMin > bounds.min + 1e-6 || curMax < bounds.max - 1e-6);

  const matchedTimeSpan = useMemo(() => {
    if (field.kind !== 'numeric' || !isRangeNarrowed) return null;
    let minTs = Infinity;
    let maxTs = -Infinity;
    let count = 0;
    for (const r of records) {
      const val = field.getNumber(r);
      if (Number.isFinite(val) && val >= curMin - 1e-6 && val <= curMax + 1e-6) {
        if (r.timestamp < minTs) minTs = r.timestamp;
        if (r.timestamp > maxTs) maxTs = r.timestamp;
        count += 1;
      }
    }
    return count > 0 ? { minTs, maxTs, count } : { minTs: 0, maxTs: 0, count: 0 };
  }, [field, isRangeNarrowed, records, curMin, curMax]);

  const minPct = Math.max(0, Math.min(100, ((curMin - bounds.min) / span) * 100));
  const maxPct = Math.max(minPct, Math.min(100, ((curMax - bounds.min) / span) * 100));

  return (
    <div className="rounded-[6px] border border-[#d1d4da] bg-white p-2.5">
      {/* Column Selector Row */}
      <div className="flex items-center gap-1.5">
        <select
          value={field.key}
          onChange={(e) => handleFieldChange(e.target.value)}
          aria-label="필터 컬럼 선택"
          className="h-7.5 min-w-0 flex-1 rounded-[4px] border border-[#cbd5e1] bg-[#f8fafc] px-2 text-[11.5px] font-semibold text-[#062864] outline-none focus:border-[#246beb] focus:bg-white"
        >
          {catalog.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${field.label} 필터 삭제`}
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-0 bg-transparent text-[#94a3b8] hover:bg-[#fee2e2] hover:text-[#b91c1c]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Categorical Multi-Select (Address, Region, Caller, Callee, etc.) */}
      {field.kind === 'categorical' && (
        <div className="mt-2">
          {categoryOptions.length > 6 || optionQuery ? (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#94a3b8]" />
              <input
                type="text"
                value={optionQuery}
                onChange={(e) => setOptionQuery(e.target.value)}
                placeholder={`${field.label} 검색`}
                className="h-7 w-full rounded-[4px] border border-[#d1d4da] bg-[#f8fafc] pl-6 pr-2 text-[11px] outline-none focus:border-[#246beb] focus:bg-white"
              />
            </div>
          ) : null}

          <div className="ccop-scroll max-h-[132px] space-y-0.5 overflow-y-auto pr-0.5">
            {categoryOptions.length === 0 ? (
              <div className="py-2 text-center text-[11px] text-[#94a3b8]">항목 없음</div>
            ) : (
              categoryOptions.map(([val, count]) => {
                const checked = filter.selectedValues.includes(val);
                return (
                  <label
                    key={val}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-1.5 py-1 text-[11px] transition-colors ${
                      checked ? 'bg-[#eef4fc] text-[#003478]' : 'text-[#1f242d] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategoryValue(val)}
                        className="ccop-checkbox !h-3.5 !w-3.5"
                      />
                      <span className="truncate font-mono" title={val}>
                        {val}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#64748b]">
                      {count}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          {filter.selectedValues.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdate({ ...filter, selectedValues: [] })}
              className="mt-1.5 w-full cursor-pointer rounded border border-[#e5e7eb] bg-[#f8fafc] py-1 text-[10.5px] font-medium text-[#475569] hover:text-[#003478]"
            >
              선택 해제 ({filter.selectedValues.length}개 선택됨)
            </button>
          )}
        </div>
      )}

      {/* Numeric & Time Histogram + Dual-Handle Range Slider */}
      {(field.kind === 'numeric' || field.kind === 'time') && (
        <div className="mt-2.5">
          {bounds.values.length === 0 ? (
            <div className="rounded border border-dashed border-[#cbd5e1] py-3 text-center text-[11px] text-[#94a3b8]">
              유효한 수치·시간 데이터가 없습니다.
            </div>
          ) : (
            <>
              {/* Interactive Distribution Histogram */}
              <div
                className="flex h-[52px] w-full items-end gap-[2px] rounded-t-[4px] bg-[#f8fafc] px-1 pt-2"
                aria-label={`${field.label} 분포 히스토그램`}
              >
                {bins.map((bin, i) => {
                  const binMid = (bin.start + bin.end) / 2;
                  const inRange = binMid >= curMin && binMid <= curMax;
                  const heightPct = bin.count > 0 ? Math.max(18, Math.round(bin.ratio * 100)) : 6;
                  return (
                    <button
                      key={i}
                      type="button"
                      tabIndex={-1}
                      title={`${formatNumericTick(bin.start, field)} ~ ${formatNumericTick(bin.end, field)} (${bin.count}건)`}
                      onClick={() => updateRange(bin.start, bin.end)}
                      className="flex-1 cursor-pointer rounded-t-[1.5px] border-0 p-0 transition-colors"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          bin.count === 0
                            ? '#e5e7eb'
                            : inRange
                              ? '#246beb'
                              : '#cbd5e1',
                      }}
                    />
                  );
                })}
              </div>

              {/* Dual-Handle Slider Track */}
              <div className="relative h-5 w-full">
                <div className="absolute left-0 right-0 top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#e2e8f0]" />
                <div
                  className="absolute top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#062864]"
                  style={{ left: `${minPct}%`, right: `${100 - maxPct}%` }}
                />
                <input
                  type="range"
                  min={bounds.min}
                  max={bounds.max}
                  step={step}
                  value={curMin}
                  onChange={(e) => updateRange(Number(e.target.value), curMax)}
                  aria-label={`${field.label} 최소값`}
                  className="dual-range-input"
                  style={{ zIndex: minPct > 85 ? 5 : 3 }}
                />
                <input
                  type="range"
                  min={bounds.min}
                  max={bounds.max}
                  step={step}
                  value={curMax}
                  onChange={(e) => updateRange(curMin, Number(e.target.value))}
                  aria-label={`${field.label} 최대값`}
                  className="dual-range-input"
                  style={{ zIndex: 4 }}
                />
              </div>

              {/* Range Readout */}
              {field.kind === 'time' ? (
                <div className="mt-1 space-y-0.5 font-mono text-[10px] tabular-nums text-[#334155]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748b]">시작</span>
                    <span>
                      {formatKoreanDateWithDay(curMin)} {formatKoreanClock(curMin, false)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748b]">종료</span>
                    <span>
                      {formatKoreanDateWithDay(curMax)} {formatKoreanClock(curMax, false)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex items-center justify-between font-mono text-[10.5px] font-medium tabular-nums text-[#062864]">
                  <span>{formatNumericTick(curMin, field)}</span>
                  <span className="text-[#94a3b8]">~</span>
                  <span>{formatNumericTick(curMax, field)}</span>
                </div>
              )}

              {field.kind === 'numeric' && matchedTimeSpan && (
                <div className="mt-1.5 rounded-[4px] border border-[#c6d6eb] bg-[#eef4fc]/70 px-2 py-1 text-[10px] tabular-nums text-[#003478]">
                  {matchedTimeSpan.count > 0 ? (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-sans font-semibold text-[#062864]">
                        타임랩스 연동 구간 ({matchedTimeSpan.count}건)
                      </span>
                      <span className="font-mono text-[9.5px] leading-tight text-[#1e3a8a]">
                        {formatNumericTick(matchedTimeSpan.minTs, {
                          ...field,
                          kind: 'time',
                        })}{' '}
                        ~{' '}
                        {formatNumericTick(matchedTimeSpan.maxTs, {
                          ...field,
                          kind: 'time',
                        })}
                      </span>
                    </div>
                  ) : (
                    <span className="font-sans text-[#9a3412]">해당 구간에 일치하는 데이터 없음</span>
                  )}
                </div>
              )}

              {isRangeNarrowed && (
                <button
                  type="button"
                  onClick={() => updateRange(bounds.min, bounds.max)}
                  className="mt-1.5 w-full cursor-pointer rounded border border-[#e5e7eb] bg-[#f8fafc] py-1 text-[10.5px] font-medium text-[#475569] hover:text-[#003478]"
                >
                  구간 전체로 복원
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const SpatialFilterPanel: React.FC<SpatialFilterPanelProps> = ({
  records,
  filteredCount,
  catalog,
  filters,
  onChangeFilters,
  onClearAll,
}) => {
  const handleAddFilter = () => {
    const usedKeys = new Set(filters.map((f) => f.fieldKey));
    const preferredOrder = ['locationLabel', 'lat', 'durationSec', 'timestamp', 'callerNumber', 'region'];
    const nextField =
      preferredOrder
        .map((k) => catalog.find((f) => f.key === k && !usedKeys.has(k)))
        .find(Boolean) ??
      catalog.find((f) => !usedKeys.has(f.key)) ??
      catalog[0];

    if (!nextField) return;
    onChangeFilters([...filters, createDefaultFilterForField(records, nextField)]);
  };

  return (
    <>
      <div className="flex items-center justify-between border-b border-[#e5e7eb] bg-[#f8fafc] px-3 py-2 rounded-t-[6px]">
        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1f242d]">
          <Filter className="h-3.5 w-3.5 text-[#003478]" />
          공간 시각화 필터
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#64748b]">
          {filteredCount}/{records.length}건
        </span>
      </div>

      <div className="ccop-scroll max-h-[calc(100vh-330px)] space-y-2.5 overflow-y-auto px-3 py-2.5">
        {filters.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-5 text-center text-[11.5px] leading-relaxed text-[#64748b]">
            필터를 생성해 주소, 위도, 통화 시간 등 원하는 컬럼 조건으로 지도와 타임랩스를 실시간 연동할 수 있습니다.
          </div>
        ) : (
          filters.map((flt) => (
            <FilterCard
              key={flt.id}
              filter={flt}
              records={records}
              catalog={catalog}
              onUpdate={(next) =>
                onChangeFilters(filters.map((item) => (item.id === flt.id ? next : item)))
              }
              onRemove={() =>
                onChangeFilters(filters.filter((item) => item.id !== flt.id))
              }
            />
          ))
        )}

        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={records.length === 0 || catalog.length === 0}
            onClick={handleAddFilter}
            className="flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-[5px] bg-[#062864] px-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0a3a8f] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            필터 생성
          </button>

          {filters.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="모든 필터 초기화"
              className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] border border-[#d1d4da] bg-white px-2.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#f1f5f9]"
            >
              <RotateCcw className="h-3 w-3" />
              초기화
            </button>
          )}
        </div>
      </div>
    </>
  );
};
