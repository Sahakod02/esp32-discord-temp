import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { SLASH_COMMANDS } from '@/lib/discord-interactions';

export const dynamic = 'force-dynamic';

function timingSafeMatch(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * One-time helper endpoint to register /temp and /status Slash Commands on Discord.
 * Call: GET /api/discord/register?key=YOUR_ESP32_API_KEY
 */
export async function GET(request) {
  const config = getConfig();

  if (!config.isApiKeyConfigured) {
    return NextResponse.json(
      { ok: false, error: 'Missing ESP32_API_KEY on server' },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const providedKey =
    request.headers.get('x-api-key')?.trim() || searchParams.get('key')?.trim() || '';

  if (!timingSafeMatch(providedKey, config.esp32ApiKey)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: pass ?key=YOUR_ESP32_API_KEY' },
      { status: 401 }
    );
  }

  if (!config.discordAppId || !config.discordBotToken) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Missing DISCORD_APP_ID or DISCORD_BOT_TOKEN in Vercel Environment Variables',
      },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(
      `https://discord.com/api/v10/applications/${config.discordAppId}/commands`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bot ${config.discordBotToken}`,
        },
        body: JSON.stringify(SLASH_COMMANDS),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, status: res.status, error: 'Discord API rejected registration', detail: data },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: 'ลงทะเบียนคำสั่ง /temp และ /status เรียบร้อยแล้ว!',
      commands: Array.isArray(data) ? data.map((c) => `/${c.name}`) : SLASH_COMMANDS.map((c) => `/${c.name}`),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error?.message || 'Failed to register commands' },
      { status: 500 }
    );
  }
}
