import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  Pin,
  PinOff,
  Copy,
  Check,
  EyeOff,
  Pencil,
  Filter,
  ArrowLeft,
} from 'lucide-react';

export type GridDataType = 'int' | 'float' | 'text' | 'time';
export type GridFilterOp = 'contains' | 'equals' | 'gt' | 'lt' | 'not_empty' | 'empty';

export interface GridColumnFilter {
  op: GridFilterOp;
  value: string;
}

export interface GridSortState {
  colKey: string;
  dir: 'asc' | 'desc';
}

export interface GridViewState {
  sort: GridSortState | null;
  pinnedCols: string[];
  hiddenCols: string[];
  renamedCols: Record<string, string>;
  filters: Record<string, GridColumnFilter>;
}

export function inferColumnDataType(values: string[], label: string): GridDataType {
  const lower = label.toLowerCase();
  if (
    lower.includes('시간') ||
    lower.includes('일시') ||
    lower.includes('월일') ||
    lower.includes('시분초') ||
    lower.includes('날짜') ||
    lower.includes('time') ||
    lower.includes('date')
  ) {
    return 'time';
  }
  if (lower.includes('위도') || lower.includes('경도') || lower.includes('lat') || lower.includes('lng')) {
    return 'float';
  }
  if (lower.includes('순번') || lower === 'seq' || lower === 'id' || lower.includes('통화초')) {
    return 'int';
  }
  if (
    lower.includes('번호') ||
    lower.includes('ip') ||
    lower.includes('업체') ||
    lower.includes('지역') ||
    lower.includes('국가') ||
    lower.includes('구분') ||
    lower.includes('상태')
  ) {
    return 'text';
  }

  const samples = values.map((v) => v.trim()).filter(Boolean).slice(0, 20);
  if (samples.length === 0) return 'text';

  if (samples.every((s) => /^\d{4}[-./]\d{2}[-./]\d{2}/.test(s) || /^\d{2}:\d{2}(:\d{2})?$/.test(s))) {
    return 'time';
  }
  if (samples.every((s) => /^-?\d+$/.test(s) && !(s.length > 6 && s.startsWith('0')))) {
    return 'int';
  }
  if (samples.every((s) => /^-?\d+\.\d+$/.test(s))) {
    return 'float';
  }
  return 'text';
}

export function matchesGridFilter(raw: string, filter: GridColumnFilter): boolean {
  const val = raw.trim();
  const target = filter.value.trim();

  if (filter.op === 'not_empty') return val.length > 0;
  if (filter.op === 'empty') return val.length === 0;
  if (!target) return true;

  if (filter.op === 'contains') {
    return val.toLowerCase().includes(target.toLowerCase());
  }
  if (filter.op === 'equals') {
    return val.toLowerCase() === target.toLowerCase();
  }
  const numVal = Number(val.replace(/,/g, ''));
  const numTarget = Number(target.replace(/,/g, ''));
  if (Number.isFinite(numVal) && Number.isFinite(numTarget)) {
    if (filter.op === 'gt') return numVal >= numTarget;
    if (filter.op === 'lt') return numVal <= numTarget;
  }
  if (filter.op === 'gt') return val.localeCompare(target, 'ko') >= 0;
  if (filter.op === 'lt') return val.localeCompare(target, 'ko') <= 0;
  return true;
}

export function compareGridValues(a: string, b: string, dataType: GridDataType): number {
  const emptyA = a.trim() === '';
  const emptyB = b.trim() === '';
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;

  if (dataType === 'int' || dataType === 'float') {
    const na = Number(a.replace(/,/g, ''));
    const nb = Number(b.replace(/,/g, ''));
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  }
  return a.localeCompare(b, 'ko', { numeric: true });
}

export const TYPE_BADGE_META: Record<GridDataType, { label: string; className: string }> = {
  int: {
    label: 'int',
    className: 'border-[#f5c242] bg-[#fef3c7] text-[#92400e]',
  },
  float: {
    label: 'float',
    className: 'border-[#93c5fd] bg-[#dbeafe] text-[#1e40af]',
  },
  time: {
    label: 'time',
    className: 'border-[#86efac] bg-[#dcfce7] text-[#166534]',
  },
  text: {
    label: 'text',
    className: 'border-[#cbd5e1] bg-[#f1f5f9] text-[#475569]',
  },
};

export const FILTER_OP_LABEL: Record<GridFilterOp, string> = {
  contains: '포함',
  equals: '일치',
  gt: '이상 (≥)',
  lt: '이하 (≤)',
  not_empty: '값 있음',
  empty: '빈 값',
};

type SubPanel = 'menu' | 'filter' | 'rename';

interface GridColumnMenuProps {
  colKey: string;
  colLabel: string;
  isPinned: boolean;
  activeFilter?: GridColumnFilter;
  distinctValues: string[];
  columnValues: string[];
  anchorRect: DOMRect;
  onClose: () => void;
  onSort: (dir: 'asc' | 'desc') => void;
  onTogglePin: () => void;
  onHide: () => void;
  onRename: (nextLabel: string) => void;
  onFilterApply: (filter: GridColumnFilter | null) => void;
}

export const GridColumnMenu: React.FC<GridColumnMenuProps> = ({
  colLabel,
  isPinned,
  activeFilter,
  distinctValues,
  columnValues,
  anchorRect,
  onClose,
  onSort,
  onTogglePin,
  onHide,
  onRename,
  onFilterApply,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [subPanel, setSubPanel] = useState<SubPanel>('menu');
  const [copied, setCopied] = useState(false);

  const [renameDraft, setRenameDraft] = useState(colLabel);
  const [filterOp, setFilterOp] = useState<GridFilterOp>(activeFilter?.op ?? 'contains');
  const [filterValue, setFilterValue] = useState(activeFilter?.value ?? '');

  const [pos, setPos] = useState<{ top: number; left: number }>({
    top: anchorRect.bottom + 4,
    left: anchorRect.left,
  });

  useLayoutEffect(() => {
    const el = menuRef.current;
    const menuW = el?.offsetWidth ?? 210;
    const menuH = el?.offsetHeight ?? 260;
    let left = anchorRect.right - menuW;
    if (left < 12) left = Math.max(12, anchorRect.left);
    if (left + menuW > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - menuW - 12);
    }
    let top = anchorRect.bottom + 4;
    if (top + menuH > window.innerHeight - 12) {
      top = Math.max(12, Math.min(window.innerHeight - menuH - 12, anchorRect.top - menuH - 4));
    }
    setPos({ top, left });
  }, [anchorRect, subPanel]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const showQuickOptions = useMemo(
    () =>
      distinctValues.length > 0 &&
      distinctValues.length <= 15 &&
      (filterOp === 'equals' || filterOp === 'contains'),
    [distinctValues, filterOp],
  );

  const handleCopyColumn = async () => {
    const text = [colLabel, ...columnValues].join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
      onClose();
    }, 550);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${colLabel} 컬럼 메뉴`}
      style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
      className="fixed z-[95] w-[212px] overflow-hidden rounded-[6px] border border-[#cbd5e1] bg-white py-1 text-[12.5px] text-[#1f242d] shadow-[0_12px_32px_rgba(15,23,42,0.18)]"
      onClick={(e) => e.stopPropagation()}
    >
      {subPanel === 'menu' && (
        <div className="flex flex-col">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onSort('asc');
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            <ChevronUp className="h-4 w-4 shrink-0 text-[#475569]" />
            <span>오름차순 정렬</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onSort('desc');
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            <ChevronDown className="h-4 w-4 shrink-0 text-[#475569]" />
            <span>내림차순 정렬</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onTogglePin();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            {isPinned ? (
              <PinOff className="h-4 w-4 shrink-0 text-[#003478]" />
            ) : (
              <Pin className="h-4 w-4 shrink-0 text-[#475569]" />
            )}
            <span>{isPinned ? '컬럼 고정 해제' : '컬럼 고정'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleCopyColumn}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            {copied ? (
              <Check className="h-4 w-4 shrink-0 text-[#15803d]" />
            ) : (
              <Copy className="h-4 w-4 shrink-0 text-[#475569]" />
            )}
            <span className={copied ? 'font-medium text-[#15803d]' : ''}>
              {copied ? '복사되었습니다' : '컬럼 복사'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onHide();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            <EyeOff className="h-4 w-4 shrink-0 text-[#475569]" />
            <span>컬럼 숨기기</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setRenameDraft(colLabel);
              setSubPanel('rename');
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            <Pencil className="h-4 w-4 shrink-0 text-[#475569]" />
            <span>이름 변경</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => setSubPanel('filter')}
            className="flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-3.5 py-2 text-left text-[#334155] hover:bg-[#f1f5f9] hover:text-[#062864]"
          >
            <Filter className={`h-4 w-4 shrink-0 ${activeFilter ? 'text-[#003478]' : 'text-[#475569]'}`} />
            <span className={activeFilter ? 'font-semibold text-[#003478]' : ''}>
              {activeFilter ? '필터 수정' : '필터 만들기'}
            </span>
          </button>
        </div>
      )}

      {subPanel === 'filter' && (
        <div className="px-3 py-2">
          <button
            type="button"
            onClick={() => setSubPanel('menu')}
            className="mb-2 flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-medium text-[#64748b] hover:text-[#062864]"
          >
            <ArrowLeft className="h-3 w-3" />
            메뉴로 돌아가기
          </button>
          <div className="mb-2 text-[12px] font-semibold text-[#1f242d]">필터 · {colLabel}</div>
          <select
            value={filterOp}
            onChange={(e) => setFilterOp(e.target.value as GridFilterOp)}
            className="mb-2 h-8 w-full rounded-[4px] border border-[#cbd5e1] bg-white px-2 text-[12px] outline-none focus:border-[#246beb]"
          >
            {(Object.keys(FILTER_OP_LABEL) as GridFilterOp[]).map((op) => (
              <option key={op} value={op}>
                {FILTER_OP_LABEL[op]}
              </option>
            ))}
          </select>

          {filterOp !== 'empty' && filterOp !== 'not_empty' && (
            showQuickOptions ? (
              <select
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                className="mb-2.5 h-8 w-full rounded-[4px] border border-[#cbd5e1] bg-white px-2 text-[12px] outline-none focus:border-[#246beb]"
              >
                <option value="">값 선택...</option>
                {distinctValues.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                autoFocus
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onFilterApply({ op: filterOp, value: filterValue });
                    onClose();
                  }
                }}
                placeholder="조건 값 입력"
                className="mb-2.5 h-8 w-full rounded-[4px] border border-[#cbd5e1] bg-white px-2 text-[12px] outline-none focus:border-[#246beb]"
              />
            )
          )}

          <div className="flex items-center gap-1.5">
            {activeFilter && (
              <button
                type="button"
                onClick={() => {
                  onFilterApply(null);
                  onClose();
                }}
                className="flex-1 cursor-pointer rounded-[4px] border border-[#cbd5e1] bg-white py-1.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                해제
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (filterOp !== 'empty' && filterOp !== 'not_empty' && !filterValue.trim()) {
                  onFilterApply(null);
                } else {
                  onFilterApply({ op: filterOp, value: filterValue });
                }
                onClose();
              }}
              className="flex-1 cursor-pointer rounded-[4px] border-0 bg-[#062864] py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#0a3a8f]"
            >
              적용
            </button>
          </div>
        </div>
      )}

      {subPanel === 'rename' && (
        <div className="px-3 py-2">
          <button
            type="button"
            onClick={() => setSubPanel('menu')}
            className="mb-2 flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-medium text-[#64748b] hover:text-[#062864]"
          >
            <ArrowLeft className="h-3 w-3" />
            컬럼 이름 변경
          </button>
          <input
            type="text"
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renameDraft.trim()) {
                onRename(renameDraft.trim());
                onClose();
              }
            }}
            className="mb-2.5 h-8 w-full rounded-[4px] border border-[#cbd5e1] bg-white px-2 text-[12px] outline-none focus:border-[#246beb]"
          />
          <button
            type="button"
            onClick={() => {
              if (renameDraft.trim()) onRename(renameDraft.trim());
              onClose();
            }}
            className="w-full cursor-pointer rounded-[4px] border-0 bg-[#062864] py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#0a3a8f]"
          >
            적용
          </button>
        </div>
      )}
    </div>
  );
};
