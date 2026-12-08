import { getConfig } from './config';
import { getSupabaseAdmin } from './supabase';

export function sanitizeDeviceId(raw, fallback = 'esp32-main') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

export function computeStats(rows) {
  if (!rows || rows.length === 0) return null;
  let minTemp = Infinity;
  let maxTemp = -Infinity;
  let sumTemp = 0;
  let minHum = Infinity;
  let maxHum = -Infinity;
  let sumHum = 0;

  for (const row of rows) {
    const t = Number(row.temp);
    const h = Number(row.hum);
    if (t < minTemp) minTemp = t;
    if (t > maxTemp) maxTemp = t;
    sumTemp += t;
    if (h < minHum) minHum = h;
    if (h > maxHum) maxHum = h;
    sumHum += h;
  }

  const n = rows.length;
  return {
    count: n,
    minTemp: Number(minTemp.toFixed(1)),
    maxTemp: Number(maxTemp.toFixed(1)),
    avgTemp: Number((sumTemp / n).toFixed(1)),
    minHum: Number(minHum.toFixed(1)),
    maxHum: Number(maxHum.toFixed(1)),
    avgHum: Number((sumHum / n).toFixed(1)),
  };
}

export async function fetchDashboardSnapshot({ deviceId: rawDeviceId, limit: rawLimit = 48 } = {}) {
  const config = getConfig();
  const deviceId = sanitizeDeviceId(rawDeviceId, config.defaultDeviceId);
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(10, rawLimit)) : 48;

  const basePayload = {
    configured: config.isSupabaseConfigured,
    setup: {
      supabase: config.isSupabaseConfigured,
      discord: config.isDiscordConfigured,
      apiKey: config.isApiKeyConfigured,
    },
    config: {
      deviceId,
      tempThreshold: config.tempThreshold,
      hysteresis: config.hysteresis,
      recoveryThreshold: config.recoveryThreshold,
      alertCooldown: config.alertCooldown,
      offlineTimeoutSeconds: config.offlineTimeoutSeconds,
    },
    serverTime: new Date().toISOString(),
  };

  if (!config.isSupabaseConfigured) {
    return {
      ...basePayload,
      latest: null,
      ageSeconds: null,
      online: false,
      alertState: null,
      stats: null,
      history: [],
      devices: [deviceId],
    };
  }

  const supabase = getSupabaseAdmin();
  const [logsResult, stateResult, devicesResult] = await Promise.all([
    supabase
      .from('sensor_logs')
      .select('id, device_id, temp, hum, created_at')
      .eq('device_id', deviceId)
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase
      .from('alert_state')
      .select('device_id, is_overheat, last_alert_at, updated_at')
      .eq('device_id', deviceId)
      .maybeSingle(),
    supabase
      .from('alert_state')
      .select('device_id')
      .order('device_id', { ascending: true }),
  ]);

  if (logsResult.error) throw logsResult.error;
  if (stateResult.error) throw stateResult.error;

  const logsDesc = logsResult.data || [];
  const latest = logsDesc[0] || null;
  const historyAsc = [...logsDesc].reverse();
  const alertState = stateResult.data || {
    device_id: deviceId,
    is_overheat: false,
    last_alert_at: null,
    updated_at: null,
  };

  const deviceSet = new Set([deviceId]);
  for (const row of devicesResult.data || []) {
    if (row.device_id) deviceSet.add(row.device_id);
  }

  const nowMs = Date.now();
  const latestMs = latest?.created_at ? Date.parse(latest.created_at) : NaN;
  const ageSeconds = Number.isFinite(latestMs)
    ? Math.max(0, Math.floor((nowMs - latestMs) / 1000))
    : null;

  return {
    ...basePayload,
    latest,
    ageSeconds,
    online: ageSeconds !== null && ageSeconds <= config.offlineTimeoutSeconds,
    alertState,
    stats: computeStats(historyAsc),
    history: historyAsc,
    devices: Array.from(deviceSet),
  };
}
