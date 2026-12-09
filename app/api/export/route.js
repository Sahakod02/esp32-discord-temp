import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { getSupabaseAdmin } from '@/lib/supabase';
import { sanitizeDeviceId } from '@/lib/sensor-data';

export const dynamic = 'force-dynamic';

const BATCH_SIZE = 1000;
const MAX_ROWS = 50000;

function formatBangkokIso(iso) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso));

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function fetchAllSensorLogs(supabase, deviceId) {
  const allRows = [];
  for (let offset = 0; offset < MAX_ROWS; offset += BATCH_SIZE) {
    let query = supabase
      .from('sensor_logs')
      .select('id, device_id, temp, hum, created_at')
      .order('created_at', { ascending: true })
      .range(offset, offset + BATCH_SIZE - 1);

    if (deviceId && deviceId !== 'all') {
      query = query.eq('device_id', deviceId);
    }

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) break;

    allRows.push(...data);
    if (data.length < BATCH_SIZE) break;
  }
  return allRows;
}

export async function GET(request) {
  const config = getConfig();
  if (!config.isSupabaseConfigured) {
    return NextResponse.json(
      { ok: false, error: 'Supabase is not configured' },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawDevice = searchParams.get('device_id');
  const deviceId =
    rawDevice === 'all'
      ? 'all'
      : sanitizeDeviceId(rawDevice, config.defaultDeviceId);
  const format = (searchParams.get('format') || 'csv').toLowerCase();

  try {
    const supabase = getSupabaseAdmin();
    const rows = await fetchAllSensorLogs(supabase, deviceId);

    const normalized = rows.map((row) => ({
      id: row.id,
      device_id: row.device_id,
      temperature: Number(Number(row.temp).toFixed(1)),
      humidity: Number(Number(row.hum).toFixed(1)),
      created_at_th: formatBangkokIso(row.created_at),
      created_at_utc: row.created_at,
    }));

    if (format === 'json') {
      return NextResponse.json(
        {
          ok: true,
          device_id: deviceId,
          count: normalized.length,
          exported_at: new Date().toISOString(),
          data: normalized,
        },
        {
          headers: {
            'Cache-Control': 'no-store',
            'Content-Disposition': `inline; filename="esp32-sensor-logs-${deviceId}.json"`,
          },
        }
      );
    }

    const header = 'id,device_id,temperature,humidity,created_at_th,created_at_utc';
    const lines = [
      header,
      ...normalized.map((r) =>
        [
          r.id,
          escapeCsvCell(r.device_id),
          r.temperature.toFixed(1),
          r.humidity.toFixed(1),
          escapeCsvCell(r.created_at_th),
          escapeCsvCell(r.created_at_utc),
        ].join(',')
      ),
    ];

    // UTF-8 BOM ช่วยให้เปิดใน Microsoft Excel แล้วภาษาไทยและวันที่ไม่เพี้ยน
    const csvContent = `\uFEFF${lines.join('\r\n')}\r\n`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="esp32-sensor-logs-${deviceId}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[GET /api/export] Error:', error);
    return NextResponse.json(
      { ok: false, error: 'Failed to export sensor logs', detail: error?.message },
      { status: 500 }
    );
  }
}
