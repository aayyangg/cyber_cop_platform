import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Pencil, User, ChevronDown, Check } from 'lucide-react';

interface PortalHeaderProps {
  workflowTitle: string;
  onTitleChange: (title: string) => void;
  onBackToWorkflow: () => void;
}

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  workflowTitle,
  onTitleChange,
  onBackToWorkflow,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(workflowTitle);
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(workflowTitle);
  }, [workflowTitle]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commitTitle = () => {
    const trimmed = draft.trim();
    if (trimmed) onTitleChange(trimmed);
    else setDraft(workflowTitle);
    setEditing(false);
  };

  return (
    <header className="relative z-50 flex h-[64px] w-full shrink-0 items-center justify-between gap-4 bg-[#003478] px-4 text-white shadow-sm sm:px-8">
      {/* Left: CCOP Brand + Workflow Title */}
      <div className="flex min-w-0 items-center gap-5">
        <button
          type="button"
          onClick={onBackToWorkflow}
          className="flex shrink-0 cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
          aria-label="CCOP 워크플로우로 이동"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M14 2.5L23.5 6.4V13.3C23.5 19.2 19.4 23.6 14 25.5C8.6 23.6 4.5 19.2 4.5 13.3V6.4L14 2.5Z"
              stroke="white"
              strokeWidth="1.8"
              fill="rgba(255,255,255,0.12)"
            />
            <circle cx="14" cy="13.5" r="4" stroke="white" strokeWidth="1.7" />
            <path d="M14 7.5V9.5M14 17.5V19.5M8 13.5H10M18 13.5H20" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="whitespace-nowrap text-[17px] font-bold tracking-tight">
            CCOP
          </span>
        </button>

        <span className="hidden h-5 w-px bg-white/25 sm:block" aria-hidden="true" />

        <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
          <button
            type="button"
            onClick={onBackToWorkflow}
            aria-label="워크플로우 화면으로 돌아가기"
            title="워크플로우 화면으로 돌아가기"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border border-white/50 bg-transparent text-white transition-colors hover:bg-white/15"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {editing ? (
            <div className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') {
                    setDraft(workflowTitle);
                    setEditing(false);
                  }
                }}
                className="w-44 rounded border border-white/60 bg-white/15 px-2 py-0.5 text-[15px] font-semibold text-white outline-none placeholder:text-white/60"
                aria-label="워크플로우명 입력"
              />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitTitle();
                }}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-white/20 text-white hover:bg-white/30"
                aria-label="저장"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onBackToWorkflow}
                className="max-w-[240px] cursor-pointer truncate border-0 bg-transparent p-0 text-[16px] font-semibold text-white hover:text-white/90"
                title={workflowTitle}
              >
                {workflowTitle}
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label="워크플로우명 수정"
                title="워크플로우명 수정"
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-white/75 transition-colors hover:bg-white/15 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right: Clean Navigation Links + Account */}
      <div className="flex shrink-0 items-center gap-5">
        <nav className="hidden items-center gap-5 text-[14px] font-medium md:flex" aria-label="포털 메뉴">
          <button
            type="button"
            onClick={onBackToWorkflow}
            className="whitespace-nowrap shrink-0 cursor-pointer border-0 bg-transparent p-0 text-white/90 transition-colors hover:text-white"
          >
            수사관리
          </button>
          <span className="whitespace-nowrap shrink-0 text-white/60">모니터링</span>
          <span className="whitespace-nowrap shrink-0 text-white/60">데이터 플랫폼</span>
        </nav>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex shrink-0 cursor-pointer items-center gap-2 rounded-[5px] border border-white/25 bg-white/10 px-2.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-white/20"
            aria-expanded={menuOpen}
            aria-label="테스트사용자 계정 메뉴"
          >
            <User className="h-4 w-4 shrink-0" />
            <span className="hidden whitespace-nowrap sm:inline">테스트사용자</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-full mt-2 w-48 rounded-[6px] border border-[#d1d4da] bg-white p-2 text-[#1f242d] shadow-lg"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <div className="border-b border-[#e5e7eb] px-2.5 pb-2 pt-1">
                <p className="text-[13px] font-semibold">테스트사용자</p>
                <p className="text-[11px] text-[#5a6270]">사이버수사 분석 담당</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onBackToWorkflow();
                }}
                className="mt-1 flex w-full cursor-pointer items-center rounded px-2.5 py-1.5 text-left text-[12px] text-[#1f242d] hover:bg-[#f3f6fb]"
              >
                워크플로우 목록
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
