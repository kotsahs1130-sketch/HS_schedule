import React, { useState } from 'react';
import { StickyNote, Trash2, X } from 'lucide-react';
import { formatShortDate } from '../utils/dateUtils';

interface QuickDateMemoModalProps {
  date: string;
  initialMemo: string;
  holidayName?: string;
  onClose: () => void;
  onSave: (date: string, memo: string) => void;
}

export const QuickDateMemoModal: React.FC<QuickDateMemoModalProps> = ({
  date,
  initialMemo,
  holidayName,
  onClose,
  onSave,
}) => {
  const [text, setText] = useState(initialMemo);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(date, text.trim());
    onClose();
  };

  return (
    <div
      className="fixed top-0 right-0 bottom-0 left-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-amber-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white">
              <StickyNote className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {formatShortDate(date)} 날짜 메모
                </h3>
                {holidayName && (
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                    {holidayName}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                입력한 메모는 시간표의 해당 날짜 바로 옆에 표시됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            메모 내용 (예: 테슬라 13시 안양, 시설점검, 간담회 등)
          </label>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="날짜 옆에 표시할 메모를 입력하세요"
            autoFocus
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
          />
          <p className="mt-1.5 text-[11px] text-slate-400">
            비워두고 저장하거나 삭제 버튼을 누르면 메모가 제거됩니다.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          {initialMemo ? (
            <button
              type="button"
              onClick={() => {
                onSave(date, '');
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              메모 삭제
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-700"
            >
              저장
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
