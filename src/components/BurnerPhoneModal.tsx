import React from 'react';
import { X, MapPin, AlertTriangle, Radio } from 'lucide-react';
import type { BurnerFinding } from '../types/callRecord';

interface BurnerPhoneModalProps {
  open: boolean;
  onClose: () => void;
  findings: BurnerFinding[];
  datasetName: string;
  onLocateFinding: (finding: BurnerFinding) => void;
}

export const BurnerPhoneModal: React.FC<BurnerPhoneModalProps> = ({
  open,
  onClose,
  findings,
  datasetName,
  onLocateFinding,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="burner-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[6px] border border-[#d1d4da] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-4">
          <div className="min-w-0">
            <h2 id="burner-modal-title" className="text-[16px] font-semibold text-[#1f242d]">
              대포폰 · 의심 발신 패턴 분석
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-[#5a6270]">
              {datasetName} · 동일 IP 공유, 반복 발신 및 1시간 이내 연속 발신 자동 탐지 결과
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="분석 창 닫기"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#5a6270] hover:bg-[#f3f4f6] hover:text-[#1f242d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ccop-scroll flex-1 overflow-y-auto px-5 py-4">
          {findings.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#5a6270]">
              현재 데이터에서 반복 발신이나 동일 IP 공유 패턴이 감지되지 않았습니다.
            </div>
          ) : (
            <div className="divide-y divide-[#e5e7eb]">
              {findings.map((finding) => (
                <div key={finding.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[12px]">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            finding.severity === 'high' ? 'text-[#c2410c]' : 'text-[#003478]'
                          }`}
                        >
                          {finding.severity === 'high' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <Radio className="h-3.5 w-3.5" />
                          )}
                          {finding.category}
                        </span>
                        <span aria-hidden="true" className="text-[#c5cbd6]">
                          ·
                        </span>
                        <span className="tabular-nums text-[#5a6270]">{finding.recordCount}건 관련</span>
                        <span aria-hidden="true" className="text-[#c5cbd6]">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-[#1f242d]">
                          {finding.keyIdentifier}
                        </span>
                      </div>
                      <h3 className="mt-1 text-[14px] font-semibold text-[#1f242d]">
                        {finding.title}
                      </h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#5a6270]">
                        {finding.description}
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[#475569]">
                        {finding.records.map((r) => (
                          <span key={r.id}>
                            #{r.seq} {r.callDate} {r.callTime} ({r.callerNumber} → {r.calleeNumber})
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onLocateFinding(finding);
                        onClose();
                      }}
                      className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#062864] bg-white px-3 py-1.5 text-[12px] font-medium text-[#062864] transition-colors hover:bg-[#eef4fc] whitespace-nowrap"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      지도 위치
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-[#e5e7eb] bg-[#f8f9fb] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-[5px] bg-[#062864] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#0a3a8f]"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
};
