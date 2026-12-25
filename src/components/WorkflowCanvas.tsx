import React, { useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  SlidersHorizontal,
  GitBranch,
  MapPin,
  Network,
  Clock,
  BarChart3,
  Share2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ArrowRight,
} from 'lucide-react';
import type { CallRecord } from '../types/callRecord';

interface WorkflowCanvasProps {
  records: CallRecord[];
  datasetName: string;
  onOpenSpatialView: () => void;
  onOpenBurnerModal: () => void;
}

interface WfNode {
  id: string;
  title: string;
  subtitle: string;
  category: 'input' | 'process' | 'visual' | 'analysis';
  x: number;
  y: number;
  icon: React.FC<{ className?: string }>;
  highlight?: boolean;
}

const NODES: WfNode[] = [
  { id: 'in-csv', title: '수사자료 가져오기', subtitle: '통화회신 CSV', category: 'input', x: 60, y: 120, icon: FileSpreadsheet },
  { id: 'in-db', title: '영장DB 가져오기', subtitle: '통신사실확인 연동', category: 'input', x: 60, y: 270, icon: Database },
  { id: 'proc-model', title: '데이터 모델링', subtitle: '발신·착신·IP 정규화', category: 'process', x: 310, y: 195, icon: SlidersHorizontal },
  { id: 'proc-clean', title: '데이터 가공', subtitle: '지역번호 좌표 매핑', category: 'process', x: 540, y: 195, icon: GitBranch },
  { id: 'proc-spatial', title: '공간 분석', subtitle: '밀집·버퍼·대포폰', category: 'process', x: 770, y: 195, icon: MapPin },
  { id: 'vis-spatial', title: '공간 시각화', subtitle: '지도 · 타임랩스', category: 'visual', x: 1020, y: 50, icon: MapPin, highlight: true },
  { id: 'vis-network', title: '네트워크 시각화', subtitle: '동일 IP 연결망', category: 'visual', x: 1020, y: 160, icon: Network },
  { id: 'vis-timeline', title: '타임라인 시각화', subtitle: '시간순 행위 흐름', category: 'visual', x: 1020, y: 270, icon: Clock },
  { id: 'ana-degree', title: '연결 차수 분석', subtitle: '반복 발신·착신 집중', category: 'analysis', x: 1020, y: 380, icon: BarChart3 },
  { id: 'ana-centrality', title: '연결 중심도 분석', subtitle: '핵심 경유 번호 탐지', category: 'analysis', x: 1020, y: 485, icon: Share2 },
];

const EDGES: [string, string][] = [
  ['in-csv', 'proc-model'],
  ['in-db', 'proc-model'],
  ['proc-model', 'proc-clean'],
  ['proc-clean', 'proc-spatial'],
  ['proc-spatial', 'vis-spatial'],
  ['proc-spatial', 'vis-network'],
  ['proc-spatial', 'vis-timeline'],
  ['proc-clean', 'ana-degree'],
  ['proc-spatial', 'ana-centrality'],
];

const NODE_W = 190;
const NODE_H = 68;

export const WorkflowCanvas: React.FC<WorkflowCanvasProps> = ({
  records,
  datasetName,
  onOpenSpatialView,
  onOpenBurnerModal,
}) => {
  const [selectedId, setSelectedId] = useState<string>('vis-spatial');
  const [zoom, setZoom] = useState(0.92);

  const selectedNode = NODES.find((n) => n.id === selectedId) ?? NODES[5];
  const uniqueCallers = new Set(records.map((r) => r.callerNumber)).size;
  const uniqueCallees = new Set(records.map((r) => r.calleeNumber)).size;
  const uniqueIps = Array.from(new Set(records.map((r) => r.ipAddress).filter(Boolean)));

  const nodeMap = new Map(NODES.map((n) => [n.id, n]));

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#f4f6fa]">
      {/* Subtle dotted grid canvas */}
      <div
        className="relative flex-1 overflow-auto p-6"
        style={{
          backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div
          className="relative origin-top-left transition-transform duration-150"
          style={{
            width: '1280px',
            height: '590px',
            transform: `scale(${zoom})`,
          }}
        >
          {/* SVG bezier edges */}
          <svg
            width="1280"
            height="590"
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            {EDGES.map(([fromId, toId]) => {
              const from = nodeMap.get(fromId);
              const to = nodeMap.get(toId);
              if (!from || !to) return null;
              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const cx = (x1 + x2) / 2;
              const isHighlighted =
                selectedId === fromId || selectedId === toId || toId === 'vis-spatial';
              return (
                <path
                  key={`${fromId}-${toId}`}
                  d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHighlighted ? '#246beb' : '#94a3b8'}
                  strokeWidth={isHighlighted ? 2.2 : 1.5}
                />
              );
            })}
          </svg>

          {/* Workflow Nodes */}
          {NODES.map((node) => {
            const Icon = node.icon;
            const isSelected = selectedId === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setSelectedId(node.id);
                  if (node.id === 'vis-spatial' || node.id === 'vis-timeline') {
                    onOpenSpatialView();
                  } else if (node.id === 'vis-network' || node.id === 'ana-degree') {
                    onOpenBurnerModal();
                  }
                }}
                style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
                className={`absolute flex cursor-pointer items-center gap-3 rounded-[8px] border-2 bg-white px-3.5 text-left shadow-sm transition-all ${
                  isSelected
                    ? 'border-[#062864] shadow-[0_6px_18px_rgba(6,40,100,0.16)]'
                    : node.highlight
                      ? 'border-[#34cdb3] hover:border-[#003478]'
                      : 'border-[#34cdb3]/75 hover:border-[#246beb]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] ${
                    node.highlight
                      ? 'bg-[#062864] text-white'
                      : 'bg-[#eef4fc] text-[#003478]'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[#1f242d]">
                    {node.title}
                  </div>
                  <div className="truncate text-[11px] text-[#64748b]">
                    {node.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Canvas zoom toolbar */}
      <div className="absolute right-4 top-4 flex items-center gap-1 rounded-[6px] border border-[#d1d4da] bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.1).toFixed(2)))}
          aria-label="축소"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#475569] hover:bg-[#f1f5f9]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-11 text-center font-mono text-[11px] tabular-nums text-[#1f242d]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
          aria-label="확대"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#475569] hover:bg-[#f1f5f9]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(0.92)}
          aria-label="화면 맞추기"
          title="화면 맞추기"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#475569] hover:bg-[#f1f5f9]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom Selected Node Inspector */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#d1d4da] bg-white px-5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1f242d]">
            <span>{selectedNode.title}</span>
            <span aria-hidden="true" className="text-[#cbd2dd]">·</span>
            <span className="font-normal text-[#5a6270]">{selectedNode.subtitle}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] tabular-nums text-[#64748b]">
            <span className="font-mono">{datasetName}</span>
            <span aria-hidden="true">·</span>
            <span>총 {records.length}건</span>
            <span aria-hidden="true">·</span>
            <span>발신 {uniqueCallers}개 / 착신 {uniqueCallees}개</span>
            {uniqueIps.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#c2410c]">공유 IP {uniqueIps.join(', ')}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSpatialView}
          className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[5px] bg-[#062864] px-3.5 text-[12px] font-semibold text-white hover:bg-[#0a3a8f] whitespace-nowrap"
        >
          공간 시각화 열기
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
