import { withBridgeDeadline } from './bridgeDeadline';
import { DEFAULT_PRESET_MINUTES, MAX_PRESET_MINUTES, MIN_PRESET_MINUTES, TimerState } from './constants';

export const TIMER_RUNTIME_STORAGE_KEY = 'g2-timer:runtime:v1';
const DASHBOARD_SNAPSHOT_KEY = 'g2TimerWidgetSnapshot';

export interface TimerRuntimeSnapshot {
  state: TimerState;
  selectedPreset: number;
  remainingSeconds: number;
  endTimestamp: number | null;
  savedAt: number;
}

type TimerStorageBridge = {
  getLocalStorage?: (key: string) => Promise<string>;
  setLocalStorage?: (key: string, value: string) => Promise<boolean>;
};

function isTimerState(value: unknown): value is TimerState {
  return typeof value === 'string' && Object.values(TimerState).includes(value as TimerState);
}

function normalizePreset(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(MAX_PRESET_MINUTES, Math.max(MIN_PRESET_MINUTES, Math.round(value)));
  }
  return DEFAULT_PRESET_MINUTES;
}

function normalizeRemainingSeconds(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }
  return fallback;
}

function normalizeTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function readWindowStorage(): string {
  if (typeof window === 'undefined') {
    return '';
  }

  try {
    return window.localStorage.getItem(TIMER_RUNTIME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeWindowStorage(value: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(TIMER_RUNTIME_STORAGE_KEY, value);
  } catch {}
}

function normalizeTimerRuntimeSnapshot(input: unknown): TimerRuntimeSnapshot | null {
  const candidate = typeof input === 'object' && input !== null
    ? input as Partial<TimerRuntimeSnapshot>
    : null;

  if (!candidate || !isTimerState(candidate.state)) {
    return null;
  }

  const selectedPreset = normalizePreset(candidate.selectedPreset);
  const remainingSeconds = normalizeRemainingSeconds(candidate.remainingSeconds, selectedPreset * 60);

  return {
    state: candidate.state,
    selectedPreset,
    remainingSeconds,
    endTimestamp: normalizeTimestamp(candidate.endTimestamp),
    savedAt: typeof candidate.savedAt === 'number' && Number.isFinite(candidate.savedAt)
      ? candidate.savedAt
      : Date.now(),
  };
}

function parseSnapshot(raw: string): TimerRuntimeSnapshot | null {
  try {
    return normalizeTimerRuntimeSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function loadTimerRuntimeSnapshot(bridge: TimerStorageBridge | null): Promise<TimerRuntimeSnapshot | null> {
  let host: TimerRuntimeSnapshot | null = null;
  if (bridge?.getLocalStorage) {
    try {
      host = parseSnapshot(await withBridgeDeadline(bridge.getLocalStorage(TIMER_RUNTIME_STORAGE_KEY)));
    } catch {}
  }

  const local = parseSnapshot(readWindowStorage());
  if (!host || (local && local.savedAt > host.savedAt)) {
    return local;
  }
  return host;
}

interface HostWrite {
  write: (key: string, value: string) => Promise<boolean>;
  runtime: string;
  dashboard: string;
}

let pendingHostWrite: HostWrite | null = null;
let hostWriter: Promise<boolean> | null = null;

async function flushHostWrites(): Promise<boolean> {
  let dashboardSaved = false;
  try {
    while (pendingHostWrite) {
      const { write, runtime, dashboard } = pendingHostWrite;
      pendingHostWrite = null;
      const [runtimeResult, dashboardResult] = await Promise.allSettled([
        withBridgeDeadline(write(TIMER_RUNTIME_STORAGE_KEY, runtime)),
        withBridgeDeadline(write(DASHBOARD_SNAPSHOT_KEY, dashboard)),
      ]);
      if (runtimeResult.status !== 'fulfilled' || !runtimeResult.value) {
        console.warn('[Timer] Even Hub storage did not save the timer snapshot');
      }
      dashboardSaved = dashboardResult.status === 'fulfilled' && dashboardResult.value;
      if (!dashboardSaved) console.warn('[Timer] The Dashboard snapshot could not be saved');
    }
    return dashboardSaved;
  } finally {
    hostWriter = null;
  }
}

export function saveTimerRuntimeSnapshot(
  snapshot: TimerRuntimeSnapshot,
  bridge: TimerStorageBridge | null,
): Promise<boolean> {
  const runtime = JSON.stringify(snapshot);
  writeWindowStorage(runtime);
  if (!bridge?.setLocalStorage) return Promise.resolve(false);

  // Use only URI-safe characters in the value Even Hub sends as a Widget query parameter.
  const remaining = Math.min(snapshot.remainingSeconds, snapshot.selectedPreset * 60);
  const dashboard = `v1.${snapshot.state}.${snapshot.selectedPreset}.${remaining}.${snapshot.endTimestamp ?? 0}`;
  pendingHostWrite = { write: bridge.setLocalStorage.bind(bridge), runtime, dashboard };
  hostWriter ??= Promise.resolve().then(flushHostWrites);
  return hostWriter;
}
