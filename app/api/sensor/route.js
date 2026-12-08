import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { getSupabaseAdmin } from '@/lib/supabase';
import { evaluateAlert } from '@/lib/alerting';
import { sendDiscordAlert } from '@/lib/discord';
import { fetchDashboardSnapshot, sanitizeDeviceId } from '@/lib/sensor-data';

export const dynamic = 'force-dynamic';

function timingSafeMatch(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractApiKey(request) {
  const headerKey = request.headers.get('x-api-key');
  if (headerKey) return headerKey.trim();

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

export async function GET(request) {
  const config = getConfig();
  const { searchParams } = new URL(request.url);
  const deviceId = sanitizeDeviceId(searchParams.get('device_id'), config.defaultDeviceId);
  const rawLimit = Number.parseInt(searchParams.get('limit') || '48', 10);

  try {
    const snapshot = await fetchDashboardSnapshot({
      deviceId,
      limit: rawLimit,
    });
    return NextResponse.json(snapshot, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[GET /api/sensor] Error:', error);
    return NextResponse.json(
      {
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
        error:
          'ไม่สามารถดึงข้อมูลจาก Supabase ได้ กรุณาตรวจสอบ SUPABASE_URL, SUPABASE_KEY และรันไฟล์ supabase/schema.sql',
        detail: error?.message || 'Unknown database error',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request) {
  const config = getConfig();

  if (!config.isApiKeyConfigured) {
    return NextResponse.json(
      { ok: false, error: 'Server missing ESP32_API_KEY configuration' },
      { status: 500 }
    );
  }

  const providedKey = extractApiKey(request);
  if (!timingSafeMatch(providedKey, config.esp32ApiKey)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: invalid or missing API key' },
      { status: 401 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON payload' },
      { status: 400 }
    );
  }

  const temp = Number(body?.temp);
  const hum = Number(body?.hum);
  const deviceId = sanitizeDeviceId(body?.device_id, config.defaultDeviceId);

  if (!Number.isFinite(temp) || temp < -50 || temp > 125) {
    return NextResponse.json(
      { ok: false, error: 'Invalid temp value (expected number between -50 and 125)' },
      { status: 400 }
    );
  }

  if (!Number.isFinite(hum) || hum < 0 || hum > 100) {
    return NextResponse.json(
      { ok: false, error: 'Invalid hum value (expected number between 0 and 100)' },
      { status: 400 }
    );
  }

  if (!config.isSupabaseConfigured) {
    return NextResponse.json(
      { ok: false, error: 'Server missing SUPABASE_URL or SUPABASE_KEY configuration' },
      { status: 500 }
    );
  }

  const roundedTemp = Number(temp.toFixed(1));
  const roundedHum = Number(hum.toFixed(1));
  const now = new Date();

  try {
    const supabase = getSupabaseAdmin();

    // 1. บันทึกค่าลงตาราง sensor_logs
    const { data: insertedRow, error: insertError } = await supabase
      .from('sensor_logs')
      .insert({
        device_id: deviceId,
        temp: roundedTemp,
        hum: roundedHum,
      })
      .select('id, device_id, temp, hum, created_at')
      .single();

    if (insertError) throw insertError;

    // 2. อ่านสถานะแจ้งเตือนล่าสุดจาก alert_state
    const { data: currentState, error: stateError } = await supabase
      .from('alert_state')
      .select('device_id, is_overheat, last_alert_at')
      .eq('device_id', deviceId)
      .maybeSingle();

    if (stateError) throw stateError;

    // 3. ประเมินเงื่อนไข Hysteresis + Cooldown
    const evaluation = evaluateAlert({
      temp: roundedTemp,
      state: currentState,
      threshold: config.tempThreshold,
      hysteresis: config.hysteresis,
      cooldownSeconds: config.alertCooldown,
      nowMs: now.getTime(),
    });

    let discordResult = { sent: false, reason: 'no_alert_needed' };
    let shouldPersistState = !currentState || evaluation.stateChanged;

    if (evaluation.action === 'overheat' || evaluation.action === 'recovery') {
      const requestOrigin = request.nextUrl?.origin || '';
      const dashboardUrl =
        config.dashboardUrl ||
        (/^https?:\/\//i.test(requestOrigin) && !requestOrigin.includes('localhost')
          ? requestOrigin
          : '');

      try {
        discordResult = await sendDiscordAlert({
          webhookUrl: config.discordWebhookUrl,
          type: evaluation.action,
          temp: roundedTemp,
          hum: roundedHum,
          deviceId,
          threshold: config.tempThreshold,
          hysteresis: config.hysteresis,
          dashboardUrl,
          timestamp: now,
        });
      } catch (discordError) {
        console.error('[POST /api/sensor] Discord webhook error:', discordError);
        discordResult = {
          sent: false,
          reason: 'webhook_error',
          error: discordError?.message || 'Failed to send Discord alert',
        };
        shouldPersistState = !currentState;
      }
    }

    if (shouldPersistState) {
      const stateToSave =
        discordResult.reason === 'webhook_error'
          ? {
              device_id: deviceId,
              is_overheat: Boolean(currentState?.is_overheat),
              last_alert_at: currentState?.last_alert_at || null,
              updated_at: now.toISOString(),
            }
          : {
              device_id: deviceId,
              is_overheat: evaluation.nextState.is_overheat,
              last_alert_at: evaluation.nextState.last_alert_at,
              updated_at: now.toISOString(),
            };

      const { error: upsertError } = await supabase
        .from('alert_state')
        .upsert(stateToSave, { onConflict: 'device_id' });

      if (upsertError) throw upsertError;
    }

    return NextResponse.json(
      {
        ok: true,
        reading: insertedRow,
        alert: {
          action: evaluation.action,
          reason: evaluation.reason,
          is_overheat:
            discordResult.reason === 'webhook_error'
              ? Boolean(currentState?.is_overheat)
              : evaluation.nextState.is_overheat,
          cooldown_remaining_seconds: evaluation.cooldownRemainingSeconds ?? 0,
          discord: discordResult,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/sensor] Error:', error);
    return NextResponse.json(
      {
        ok: false,
        error: 'Failed to process sensor data',
        detail: error?.message || 'Unknown error',
      },
      { status: 500 }
    );
  }
}
