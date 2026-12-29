-- 화성체험센터 교육시간표 실시간 공유 테이블 (Supabase SQL Editor에 그대로 붙여넣고 실행하세요)
create table if not exists public.timetable_workspaces (
  id text primary key,
  data jsonb not null,
  passcode_hash text,
  updated_at timestamptz not null default now(),
  updated_by text default '센터 담당자'
);

-- 행 수준 보안(RLS) 활성화 및 공용 접근 정책 (앱 내부 공용 비밀번호 게이트 사용)
alter table public.timetable_workspaces enable row level security;

drop policy if exists "Allow anon read workspace" on public.timetable_workspaces;
create policy "Allow anon read workspace"
  on public.timetable_workspaces
  for select
  using (true);

drop policy if exists "Allow anon upsert workspace" on public.timetable_workspaces;
create policy "Allow anon upsert workspace"
  on public.timetable_workspaces
  for insert
  with check (true);

drop policy if exists "Allow anon update workspace" on public.timetable_workspaces;
create policy "Allow anon update workspace"
  on public.timetable_workspaces
  for update
  using (true)
  with check (true);

-- Realtime 실시간 동기화 활성화
alter publication supabase_realtime add table public.timetable_workspaces;
