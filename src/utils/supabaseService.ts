import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { SupabaseConfig, WorkspaceState } from '../types/schedule';

const STORAGE_STATE_KEY = 'hwaseong_timetable_workspace_v1';
const STORAGE_SUPA_KEY = 'hwaseong_timetable_supabase_cfg_v1';

export function loadLocalWorkspace(): WorkspaceState | null {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!parsed || !Array.isArray(parsed.cohorts) || !Array.isArray(parsed.teams)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function loadSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
  const envWs = (import.meta.env.VITE_WORKSPACE_ID as string | undefined) ?? 'hwaseong-2027';

  try {
    const raw = localStorage.getItem(STORAGE_SUPA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      return {
        url: parsed.url?.trim() || envUrl.trim(),
        anonKey: parsed.anonKey?.trim() || envKey.trim(),
        workspaceId: parsed.workspaceId?.trim() || envWs,
      };
    }
  } catch {
    // ignore
  }

  return {
    url: envUrl.trim(),
    anonKey: envKey.trim(),
    workspaceId: envWs,
  };
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  try {
    localStorage.setItem(STORAGE_SUPA_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function isSupabaseConfigured(cfg: SupabaseConfig): boolean {
  return Boolean(cfg.url && cfg.anonKey && cfg.workspaceId && cfg.url.startsWith('http'));
}

let cachedClientKey = '';
let cachedClient: SupabaseClient | null = null;

function getClient(cfg: SupabaseConfig): SupabaseClient {
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;
  cachedClientKey = key;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false },
  });
  return cachedClient;
}

export async function hashPasscode(passcode: string): Promise<string> {
  if (!passcode.trim()) return '';
  const raw = `hwaseong-center::${passcode.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const enc = new TextEncoder().encode(raw);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall through to simple deterministic hash
    }
  }
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export interface RemoteFetchResult {
  state: WorkspaceState | null;
  passcodeHash: string | null;
  error?: string;
}

export async function fetchRemoteWorkspace(cfg: SupabaseConfig): Promise<RemoteFetchResult> {
  if (!isSupabaseConfigured(cfg)) {
    return { state: null, passcodeHash: null };
  }
  try {
    const client = getClient(cfg);
    const { data, error } = await client
      .from('timetable_workspaces')
      .select('data, passcode_hash, updated_at, updated_by')
      .eq('id', cfg.workspaceId)
      .maybeSingle();

    if (error) {
      return { state: null, passcodeHash: null, error: error.message };
    }
    if (!data || !data.data) {
      return { state: null, passcodeHash: null };
    }
    return {
      state: data.data as WorkspaceState,
      passcodeHash: (data.passcode_hash as string | null) ?? null,
    };
  } catch (err) {
    return {
      state: null,
      passcodeHash: null,
      error: err instanceof Error ? err.message : '원격 DB 조회 실패',
    };
  }
}

export async function saveRemoteWorkspace(
  cfg: SupabaseConfig,
  state: WorkspaceState,
  passcodeHash?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured(cfg)) {
    return { ok: false, error: 'Supabase 미설정' };
  }
  try {
    const client = getClient(cfg);
    const { error } = await client.from('timetable_workspaces').upsert(
      {
        id: cfg.workspaceId,
        data: state,
        passcode_hash: passcodeHash ?? null,
        updated_at: state.updatedAt,
        updated_by: state.updatedBy ?? '센터 담당자',
      },
      { onConflict: 'id' },
    );

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '원격 DB 저장 실패',
    };
  }
}

export function subscribeRemoteWorkspace(
  cfg: SupabaseConfig,
  onUpdate: (state: WorkspaceState) => void,
): () => void {
  if (!isSupabaseConfigured(cfg)) return () => {};
  const client = getClient(cfg);
  const channel: RealtimeChannel = client
    .channel(`workspace-${cfg.workspaceId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'timetable_workspaces',
        filter: `id=eq.${cfg.workspaceId}`,
      },
      (payload) => {
        const rec = payload.new as { data?: WorkspaceState } | undefined;
        if (rec?.data && Array.isArray(rec.data.cohorts)) {
          onUpdate(rec.data);
        }
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
