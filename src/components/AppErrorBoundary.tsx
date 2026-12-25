import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '예기치 않은 화면 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#f5f6f9] px-6 text-center">
        <div className="w-full max-w-md rounded-[8px] border border-[#cbd5e1] bg-white p-6 shadow-md">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#fef9c3] text-[#a16207]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-[16px] font-semibold text-[#1f242d]">
            화면을 표시하는 중 오류가 발생했습니다
          </h1>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5a6270]">
            {this.state.errorMessage}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[#d1d4da] bg-white px-3.5 text-[12.5px] font-medium text-[#1f242d] hover:bg-[#f1f5f9]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              다시 시도
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[5px] bg-[#062864] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#0a3a8f]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              새로고침
            </button>
          </div>
        </div>
      </div>
    );
  }
}
