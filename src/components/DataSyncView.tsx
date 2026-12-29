import React, { useRef, useState } from 'react';
import {
  CalendarHeart,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderSync,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { SupabaseConfig, WorkspaceState } from '../types/schedule';
import { ParsedExcelResult, parseAnnualPlanExcel } from '../utils/excelService';
import { isSupabaseConfigured } from '../utils/supabaseService';

const SUPABASE_SQL_SNIPPET = `create table if not exists public.timetable_workspaces (
  id text primary key,
  data jsonb not null,
  passcode_hash text,
  updated_at timestamptz not null default now(),
  updated_by text default '센터 담당자'
);

alter table public.timetable_workspaces enable row level security;

create policy "Allow anon read workspace"
  on public.timetable_workspaces for select using (true);
create policy "Allow anon upsert workspace"
  on public.timetable_workspaces for insert with check (true);
create policy "Allow anon update workspace"
  on public.timetable_workspaces for update using (true) with check (true);

alter publication supabase_realtime add table public.timetable_workspaces;`;

interface DataSyncViewProps {
  workspace: WorkspaceState;
  supabaseConfig: SupabaseConfig;
  syncStatus: 'local' | 'connected' | 'syncing' | 'error';
  syncMessage: string;
  editorName: string;
  onChangeEditorName: (name: string) => void;
  onApplyParsedExcel: (parsed: ParsedExcelResult, autoAssign: boolean) => void;
  onExportFullExcel: () => void;
  onExportMonthExcel: (month: number) => void;
  onExportJson: () => void;
  onImportJson: (state: WorkspaceState) => void;
  onResetDefault2027: () => void;
  onSaveSupabaseConfig: (cfg: SupabaseConfig, passcode?: string) => Promise<void>;
  onPushToCloud: () => Promise<void>;
  onPullFromCloud: () => Promise<void>;
  onDisconnectCloud: () => void;
  onSyncKoreanHolidays: () => Promise<void>;
  onAddHoliday: (date: string, name: string) => void;
  onDeleteHoliday: (date: string) => void;
  onResetYearHolidays: () => void;
}

export const DataSyncView: React.FC<DataSyncViewProps> = ({
  workspace,
  supabaseConfig,
  syncStatus,
  syncMessage,
  editorName,
  onChangeEditorName,
  onApplyParsedExcel,
  onExportFullExcel,
  onExportMonthExcel,
  onExportJson,
  onImportJson,
  onResetDefault2027,
  onSaveSupabaseConfig,
  onPushToCloud,
  onPullFromCloud,
  onDisconnectCloud,
  onSyncKoreanHolidays,
  onAddHoliday,
  onDeleteHoliday,
  onResetYearHolidays,
}) => {
  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [parsedPreview, setParsedPreview] = useState<ParsedExcelResult | null>(null);
  const [excelError, setExcelError] = useState<string>('');
  const [exportMonth, setExportMonth] = useState<number>(1);

  const [supaUrl, setSupaUrl] = useState(supabaseConfig.url);
  const [supaKey, setSupaKey] = useState(supabaseConfig.anonKey);
  const [workspaceId, setWorkspaceId] = useState(supabaseConfig.workspaceId || 'hwaseong-2027');
  const [passcodeInput, setPasscodeInput] = useState(workspace.settings.centerPasscode ?? '');
  const [copiedSql, setCopiedSql] = useState(false);

  const [newHolidayDate, setNewHolidayDate] = useState(`${workspace.year}-01-01`);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [syncingHolidays, setSyncingHolidays] = useState(false);

  const sortedHolidays = Object.entries(workspace.holidays ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelError('');
    try {
      const result = await parseAnnualPlanExcel(file);
      if (result.cohorts.length === 0) {
        setExcelError('1월~12월 시트에서 교육 일정을 찾지 못했습니다. 27년 일정계획 엑셀 양식인지 확인해 주세요.');
        setParsedPreview(null);
      } else {
        setParsedPreview(result);
      }
    } catch (err) {
      setExcelError(err instanceof Error ? err.message : '엑셀 파일 분석에 실패했습니다.');
      setParsedPreview(null);
    } finally {
      e.target.value = '';
    }
  };

  const handleJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceState;
      if (!parsed || !Array.isArray(parsed.cohorts) || !Array.isArray(parsed.teams)) {
        alert('올바른 백업 JSON 파일이 아닙니다.');
        return;
      }
      onImportJson(parsed);
    } catch {
      alert('JSON 파일을 읽는 중 오류가 발생했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SNIPPET);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  const connected = isSupabaseConfigured(supabaseConfig) && syncStatus !== 'local';

  return (
    <div className="space-y-5">
      {/* SECTION 1: 엑셀 업로드 & 다운로드 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Excel Upload */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">연간 교육일정 엑셀 업로드</h2>
              <p className="text-xs text-slate-500">
                1월~12월 시트가 포함된 연간 일정계획 엑셀(.xlsx)을 업로드하면 자동으로 기수를 묶고 배정합니다.
              </p>
            </div>
          </div>

          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleExcelFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => excelInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition hover:border-blue-400 hover:bg-blue-50/40"
          >
            <FileSpreadsheet className="mb-2 h-8 w-8 text-blue-600" />
            <span className="text-sm font-bold text-slate-800">엑셀 파일(.xlsx) 선택하기</span>
            <span className="mt-1 text-xs text-slate-500">
              현재 탑재된 27년 일정을 수정된 파일이나 내년(28년) 파일로 교체할 수 있습니다.
            </span>
          </button>

          {excelError && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {excelError}
            </div>
          )}

          {parsedPreview && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="text-xs font-bold text-blue-900">
                파일 분석 완료: {parsedPreview.year}년 ({parsedPreview.monthCount}개 월 시트)
              </div>
              <div className="mt-1 text-xs text-blue-800">
                추출된 교육 기수 <strong>{parsedPreview.cohorts.length}개</strong> / 일별 일정{' '}
                <strong>{parsedPreview.rawEntryCount}건</strong>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyParsedExcel(parsedPreview, true);
                    setParsedPreview(null);
                  }}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  일정 적용 + 자동배정 실행
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyParsedExcel(parsedPreview, false);
                    setParsedPreview(null);
                  }}
                  className="rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                >
                  일정만 적용 (미배정 상태)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Excel Export & JSON Backup */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Download className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">완성 시간표 엑셀 다운로드 & 백업</h2>
                <p className="text-xs text-slate-500">
                  26년 월별 배정표 양식(팀·강의실·월~일)과 팀별 공정성 통계 시트를 엑셀로 내보냅니다.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onExportFullExcel}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {workspace.year}년 전체(1~12월 + 통계) 엑셀 다운로드
              </button>

              <div className="flex items-center gap-2">
                <select
                  value={exportMonth}
                  onChange={(e) => setExportMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}월 시트만
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onExportMonthExcel(exportMonth)}
                  className="flex-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  선택한 월 엑셀 다운로드
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-2 text-xs font-bold text-slate-600">JSON 데이터 백업 / 초기화</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                JSON 백업 저장
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                onChange={handleJsonFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                JSON 불러오기
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm('팀원·휴가·수동수정 내용을 초기화하고 기본 2027년 일정으로 되돌릴까요?')) {
                    onResetDefault2027();
                  }
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                27년 기본 데이터 초기화
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Supabase 실시간 다중 PC 공유 설정 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                connected ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {connected ? <Cloud className="h-5 w-5" /> : <Database className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Supabase 실시간 공유 설정 (여러 PC 동시 수정)
              </h2>
              <p className="text-xs text-slate-500">
                GitHub Pages로 띄운 뒤 여러 담당자가 실시간으로 시간표와 휴가를 공유하려면 무료 Supabase 프로젝트를 연결하세요.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              syncStatus === 'connected'
                ? 'bg-emerald-100 text-emerald-800'
                : syncStatus === 'syncing'
                  ? 'bg-blue-100 text-blue-800'
                  : syncStatus === 'error'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-slate-100 text-slate-600'
            }`}
          >
            {syncStatus === 'connected' ? (
              <Cloud className="h-3.5 w-3.5" />
            ) : (
              <CloudOff className="h-3.5 w-3.5" />
            )}
            {syncMessage}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Supabase Project URL
            </label>
            <input
              type="url"
              value={supaUrl}
              onChange={(e) => setSupaUrl(e.target.value)}
              placeholder="https://xxxxxxxxxxxx.supabase.co"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Supabase Anon Public Key
            </label>
            <input
              type="password"
              value={supaKey}
              onChange={(e) => setSupaKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              공유 워크스페이스 ID
            </label>
            <input
              type="text"
              value={workspaceId}
              onChange={(e) => setWorkspaceId(e.target.value)}
              placeholder="hwaseong-2027"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                내 표시 이름
              </label>
              <input
                type="text"
                value={editorName}
                onChange={(e) => onChangeEditorName(e.target.value)}
                placeholder="예: 교육담당자"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                편집용 센터 비밀번호 (선택)
              </label>
              <input
                type="text"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="예: 1234 (조회는 자유, 수정 시 1회 입력)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void onSaveSupabaseConfig(
                { url: supaUrl.trim(), anonKey: supaKey.trim(), workspaceId: workspaceId.trim() || 'hwaseong-2027' },
                passcodeInput.trim(),
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            <FolderSync className="h-3.5 w-3.5" />
            설정 저장 및 실시간 연결
          </button>

          {isSupabaseConfigured({ url: supaUrl, anonKey: supaKey, workspaceId }) && (
            <>
              <button
                type="button"
                onClick={() => void onPushToCloud()}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                현재 화면 → 클라우드 업로드
              </button>
              <button
                type="button"
                onClick={() => void onPullFromCloud()}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                클라우드 → 최신 불러오기
              </button>
              <button
                type="button"
                onClick={onDisconnectCloud}
                className="ml-auto rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
              >
                로컬 모드로 전환
              </button>
            </>
          )}
        </div>

        {/* Setup SQL Guide */}
        <details className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <summary className="cursor-pointer text-xs font-bold text-slate-800">
            Supabase 테이블 생성 SQL 및 GitHub Pages 자동 연동 가이드 펼쳐보기
          </summary>
          <div className="mt-3 space-y-3 text-xs text-slate-600">
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                <strong>Supabase 무료 프로젝트 생성</strong> 후 좌측 <code>SQL Editor</code>에 아래 SQL을 붙여넣고 <code>Run</code>을 클릭합니다.
              </li>
              <li>
                <code>Project Settings → API</code>에서 <strong>Project URL</strong>과 <strong>anon public key</strong>를 복사해 위 입력란에 넣거나 GitHub 저장소의 <code>Settings → Secrets → Actions</code>에 <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>로 등록하면 전자칠판·핸드폰 어디서나 별도 설정 없이 자동 연결됩니다.
              </li>
              <li>
                실시간 WebSocket과 함께 15초 주기 자동 동기화·화면 복귀 동기화가 함께 동작해 전자칠판·핸드폰 어디서 수정해도 전체 기기에 자동 저장됩니다.
              </li>
            </ol>

            <div className="relative">
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
                {SUPABASE_SQL_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
              >
                {copiedSql ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSql ? '복사됨' : 'SQL 복사'}
              </button>
            </div>
          </div>
        </details>
      </div>

      {/* SECTION 3: 한국 공휴일 자동 연동 & 센터 자체 휴일 관리 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <CalendarHeart className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                한국 공휴일 자동 연동 ({workspace.year}년 · 총 {sortedHolidays.length}일)
              </h2>
              <p className="text-xs text-slate-500">
                대체공휴일·임시공휴일이 무료 한국 공휴일 데이터로 자동 반영되며, 센터 자체 휴일(창립기념일 등)도 추가할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingHolidays}
              onClick={async () => {
                setSyncingHolidays(true);
                try {
                  await onSyncKoreanHolidays();
                } finally {
                  setSyncingHolidays(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingHolidays ? 'animate-spin' : ''}`} />
              한국 공휴일 최신화
            </button>
            <button
              type="button"
              onClick={onResetYearHolidays}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              기본 공휴일 복원
            </button>
          </div>
        </div>

        {/* Add Custom Center Holiday */}
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <input
            type="date"
            value={newHolidayDate}
            onChange={(e) => setNewHolidayDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
          />
          <input
            type="text"
            value={newHolidayName}
            onChange={(e) => setNewHolidayName(e.target.value)}
            placeholder="휴일명 입력 (예: 창립기념일, 임시공휴일, 시설점검)"
            className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (!newHolidayDate || !newHolidayName.trim()) return;
              onAddHoliday(newHolidayDate, newHolidayName.trim());
              setNewHolidayName('');
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            휴일 추가
          </button>
        </div>

        {/* Holiday List Chips */}
        <div className="flex flex-wrap gap-2">
          {sortedHolidays.map(([dt, name]) => (
            <div
              key={dt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs"
            >
              <span className="font-mono font-bold text-rose-700">{dt}</span>
              <span className="font-bold text-slate-800">{name}</span>
              <button
                type="button"
                onClick={() => onDeleteHoliday(dt)}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-rose-200/70 hover:text-rose-700"
                title="이 공휴일 삭제"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
