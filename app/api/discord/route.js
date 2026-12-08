import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { verifyDiscordSignature } from '@/lib/discord-interactions';
import { fetchDashboardSnapshot } from '@/lib/sensor-data';

export const dynamic = 'force-dynamic';

function formatBangkokTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function getOptionValue(interaction, name) {
  const options = interaction?.data?.options;
  if (!Array.isArray(options)) return undefined;
  const found = options.find((opt) => opt.name === name);
  return found?.value;
}

export async function GET() {
  const config = getConfig();
  const cleanKey = config.discordPublicKey.trim().replace(/^["']|["']$/g, '');
  return NextResponse.json(
    {
      ok: true,
      hasPublicKey: Boolean(cleanKey),
      publicKeyLength: cleanKey.length,
      publicKeyValidHex: /^[0-9a-fA-F]{64}$/.test(cleanKey),
      publicKeyPrefix: cleanKey ? cleanKey.slice(0, 6) : '',
      publicKeySuffix: cleanKey ? cleanKey.slice(-4) : '',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request) {
  const config = getConfig();
  if (!config.discordPublicKey) {
    console.error('[POST /api/discord] Missing DISCORD_PUBLIC_KEY');
    return NextResponse.json(
      { error: 'Server missing DISCORD_PUBLIC_KEY' },
      { status: 500 }
    );
  }

  const signature = request.headers.get('x-signature-ed25519') || '';
  const timestamp = request.headers.get('x-signature-timestamp') || '';
  const rawBodyBuf = Buffer.from(await request.arrayBuffer());

  const isValid = verifyDiscordSignature({
    publicKeyHex: config.discordPublicKey,
    signatureHex: signature,
    timestamp,
    rawBody: rawBodyBuf,
  });

  if (!isValid) {
    console.warn('[POST /api/discord] Invalid signature', {
      sigLen: signature.length,
      hasTimestamp: Boolean(timestamp),
      bodyLen: rawBodyBuf.length,
      keyLen: config.discordPublicKey.length,
    });
    return new NextResponse('Invalid request signature', { status: 401 });
  }

  let interaction;
  try {
    interaction = JSON.parse(rawBodyBuf.toString('utf8'));
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Type 1: Discord PING verification
  if (interaction.type === 1) {
    console.info('[POST /api/discord] Verified PING -> PONG');
    return NextResponse.json({ type: 1 });
  }

  // Type 2: Slash Command (APPLICATION_COMMAND)
  if (interaction.type === 2) {
    const commandName = interaction.data?.name;
    const requestedDevice = getOptionValue(interaction, 'device');
    const requestOrigin = request.nextUrl?.origin || '';
    const dashboardUrl =
      config.dashboardUrl ||
      (/^https?:\/\//i.test(requestOrigin) && !requestOrigin.includes('localhost')
        ? requestOrigin
        : '');

    try {
      const snapshot = await fetchDashboardSnapshot({
        deviceId: requestedDevice || config.defaultDeviceId,
        limit: 48,
      });

      const { latest, stats, online, alertState } = snapshot;

      if (!latest) {
        return NextResponse.json({
          type: 4,
          data: {
            content: `⏳ ยังไม่ได้รับข้อมูลจากอุปกรณ์ \`${snapshot.config.deviceId}\` ในฐานข้อมูล`,
          },
        });
      }

      const isOverheat = Boolean(
        alertState?.is_overheat || Number(latest.temp) >= config.tempThreshold
      );
      const statusText = isOverheat
        ? '🚨 อุณหภูมิสูงเกินเกณฑ์'
        : online
        ? '🟢 ออนไลน์ (ปกติ)'
        : '🟡 ออฟไลน์ (ไม่มีข้อมูลใหม่)';

      if (commandName === 'temp') {
        const description = dashboardUrl
          ? `${statusText}\n🔗 [เปิดดู Web Dashboard แบบเรียลไทม์](${dashboardUrl})`
          : statusText;

        const fields = [
          {
            name: '🌡️ อุณหภูมิ',
            value: `**${Number(latest.temp).toFixed(1)} °C**`,
            inline: true,
          },
          {
            name: '💧 ความชื้น',
            value: `**${Number(latest.hum).toFixed(1)} %**`,
            inline: true,
          },
          {
            name: '📡 อุปกรณ์',
            value: `\`${snapshot.config.deviceId}\``,
            inline: true,
          },
        ];

        if (stats) {
          fields.push({
            name: `📈 สถิติย้อนหลัง (${stats.count} รายการ)`,
            value: `ต่ำสุด **${stats.minTemp.toFixed(1)}°C** · เฉลี่ย **${stats.avgTemp.toFixed(
              1
            )}°C** · สูงสุด **${stats.maxTemp.toFixed(1)}°C**`,
            inline: false,
          });
        }

        return NextResponse.json({
          type: 4,
          data: {
            embeds: [
              {
                title: '📊 สถานะสภาพอากาศล่าสุดจาก ESP32',
                description,
                color: isOverheat ? 0xdc2626 : 0x2563eb,
                fields,
                footer: {
                  text: `อัปเดตล่าสุดเมื่อ ${formatBangkokTime(latest.created_at)} (เวลาไทย)`,
                },
                timestamp: latest.created_at,
                ...(dashboardUrl ? { url: dashboardUrl } : {}),
              },
            ],
          },
        });
      }

      if (commandName === 'status') {
        const description = dashboardUrl
          ? `🔗 [เปิดดู Web Dashboard แบบเรียลไทม์](${dashboardUrl})`
          : undefined;

        return NextResponse.json({
          type: 4,
          data: {
            embeds: [
              {
                title: '⚙️ สถานะระบบ ESP32 Temp Monitor',
                ...(description ? { description } : {}),
                color: isOverheat ? 0xdc2626 : online ? 0x16a34a : 0xd97706,
                fields: [
                  { name: '📡 สถานะอุปกรณ์', value: statusText, inline: true },
                  {
                    name: '🌡️ ค่าล่าสุด',
                    value: `**${Number(latest.temp).toFixed(1)} °C** / **${Number(
                      latest.hum
                    ).toFixed(1)} %**`,
                    inline: true,
                  },
                  {
                    name: '🔔 เกณฑ์แจ้งเตือน',
                    value: `เตือน ≥ **${config.tempThreshold.toFixed(
                      1
                    )}°C** · ปกติ ≤ **${config.recoveryThreshold.toFixed(
                      1
                    )}°C** · Cooldown **${config.alertCooldown} วิ**`,
                    inline: false,
                  },
                  {
                    name: '🕒 แจ้งเตือนล่าสุด',
                    value: alertState?.last_alert_at
                      ? formatBangkokTime(alertState.last_alert_at)
                      : 'ยังไม่เคยแจ้งเตือน',
                    inline: true,
                  },
                ],
                footer: {
                  text: `อัปเดตล่าสุดเมื่อ ${formatBangkokTime(latest.created_at)} (เวลาไทย)`,
                },
                timestamp: latest.created_at,
              },
            ],
          },
        });
      }

      return NextResponse.json({
        type: 4,
        data: { content: `ไม่รู้จักคำสั่ง \`/${commandName}\`` },
      });
    } catch (error) {
      console.error('[POST /api/discord] Error:', error);
      return NextResponse.json({
        type: 4,
        data: {
          content: '❌ ไม่สามารถดึงข้อมูลจากฐานข้อมูลได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
        },
      });
    }
  }

  return NextResponse.json({ error: 'Unsupported interaction type' }, { status: 400 });
}
