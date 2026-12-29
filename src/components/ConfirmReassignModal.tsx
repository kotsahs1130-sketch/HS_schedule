import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

export interface PendingReassignRequest {
  title: string;
  scopeLabel: string;
  description: string;
  onConfirm: () => void;
}

interface ConfirmReassignModalProps {
  request: PendingReassignRequest;
  onCancel: () => void;
}

export const ConfirmReassignModal: React.FC<ConfirmReassignModalProps> = ({
  request,
  onCancel,
}) => {
  return (
    <div
      className="fixed top-0 right-0 bottom-0 left-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{request.title}</h3>
              <p className="text-[11px] font-semibold text-amber-800">
                대상 범위: {request.scopeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-amber-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-slate-700">
          <p className="font-semibold text-slate-900">{request.description}</p>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong>잠금(🔒) 처리된 일정</strong>과 대상 범위 이전 일정은 변경되지 않습니다.
              </li>
              <li>
                잠금이 해제된 대상 일정의 담당 팀은 등록된 근태·공정성 규칙에 따라 새로 배정됩니다.
              </li>
              <li>
                실시간 클라우드 동기화 중이면 확정 즉시 모든 기기(전자칠판·핸드폰)에 반영됩니다.
              </li>
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              request.onConfirm();
              onCancel();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-amber-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            확인, 재배정 실행
          </button>
        </div>
      </div>
    </div>
  );
};
