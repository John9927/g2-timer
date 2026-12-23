import { renderWidgetDigits } from '../server/widgetDigits.js';

const MAX_MINUTES = 999;
const STATES = new Set(['IDLE', 'RUNNING', 'PAUSED', 'DONE']);

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function parseTimer(raw) {
  if (!raw || raw.length > 512) return null;
  try {
    const timer = JSON.parse(raw);
    if (!timer || !STATES.has(timer.state) || !Number.isInteger(timer.selectedPreset) ||
        timer.selectedPreset < 1 || timer.selectedPreset > MAX_MINUTES) return null;
    return timer;
  } catch {
    return null;
  }
}

function parseSnapshotToken(raw) {
  const match = raw?.match(/^v1\.(IDLE|RUNNING|PAUSED|DONE)\.(\d{1,3})\.(\d{1,5})\.(\d{1,14})$/);
  if (!match) return null;
  const [, state, minutes, seconds, deadline] = match;
  const selectedPreset = Number(minutes);
  const remainingSeconds = Number(seconds);
  const endTimestamp = Number(deadline);
  if (selectedPreset < 1 || selectedPreset > MAX_MINUTES || remainingSeconds > selectedPreset * 60) return null;
  if (state === 'RUNNING' && endTimestamp === 0) return null;
  return { state, selectedPreset, remainingSeconds, endTimestamp };
}

export function widgetData(rawTimer, now = Date.now(), rawSnapshot) {
  const timer = parseSnapshotToken(rawSnapshot) ?? parseTimer(rawTimer);
  if (!timer) {
    return { time: '--:--', status: 'Open Timer to sync', details: 'Start in the Timer app' };
  }

  const duration = timer.selectedPreset * 60;
  const storedSeconds = Number.isFinite(timer.remainingSeconds)
    ? Math.max(0, Math.min(duration, Math.round(timer.remainingSeconds)))
    : duration;
  const preset = `Preset ${timer.selectedPreset} min`;
  if (timer.state === 'IDLE') return { time: formatTime(duration), status: 'Ready', details: preset };
  if (timer.state === 'PAUSED' && storedSeconds > 0) {
    return { time: formatTime(storedSeconds), status: 'Paused', details: preset };
  }
  if (timer.state === 'RUNNING') {
    const deadline = Number.isFinite(timer.endTimestamp)
      ? timer.endTimestamp
      : timer.savedAt + storedSeconds * 1000;
    const seconds = Math.min(duration, Math.ceil((deadline - now) / 1000));
    if (seconds > 0) {
      return { time: formatTime(seconds), status: 'Running at last refresh', details: preset };
    }
  }
  return { time: '00:00', status: 'Finished', details: preset };
}

// Only retain rendered clock faces, never request URLs or timer snapshots.
const faces = new Map();
function digitsFor(time) {
  if (faces.has(time)) return faces.get(time);
  const digits = renderWidgetDigits(time);
  if (faces.size >= 128) faces.delete(faces.keys().next().value);
  faces.set(time, digits);
  return digits;
}

export default function widgetHandler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const params = new URL(req.url, 'http://localhost').searchParams;
  const data = widgetData(params.get('timer'), Date.now(), params.get('snapshot'));
  // Snapshot and legacy timer are in the URL. A state change changes the key.
  // Never reuse a live countdown, even if its deadline URL stays the same.
  if (['Ready', 'Paused', 'Finished', 'Open Timer to sync'].includes(data.status) &&
      ['snapshot', 'timer'].every(key => params.getAll(key).length <= 1)) {
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  }
  res.end(JSON.stringify({ ...data, ...digitsFor(data.time) }));
}
