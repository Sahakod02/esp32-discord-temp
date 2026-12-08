function formatBangkokTime(date) {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Sends an overheat or recovery notification card to Discord via Webhook.
 */
export async function sendDiscordAlert({
  webhookUrl,
  type,
  temp,
  hum,
  deviceId,
  threshold,
  hysteresis,
  dashboardUrl,
  timestamp = new Date(),
}) {
  if (!webhookUrl) {
    return { sent: false, reason: 'webhook_not_configured' };
  }

  const isOverheat = type === 'overheat';
  const recoveryThreshold = Number((threshold - hysteresis).toFixed(1));
  const formattedTime = formatBangkokTime(timestamp);
  const validDashboardUrl =
    dashboardUrl && /^https?:\/\//i.test(dashboardUrl) ? dashboardUrl : null;

  const descriptionLines = [
    isOverheat
      ? `ตรวจพบอุณหภูมิสูงกว่าเกณฑ์ที่ตั้งไว้ (**${threshold.toFixed(1)} °C**)`
      : `อุณหภูมิลดลงต่ำกว่าเกณฑ์กลับสู่ปกติ (**${recoveryThreshold.toFixed(1)} °C**) แล้ว`,
  ];

  if (validDashboardUrl) {
    descriptionLines.push(`🔗 [เปิดดู Web Dashboard แบบเรียลไทม์](${validDashboardUrl})`);
  }

  const embed = {
    title: isOverheat
      ? '🚨 แจ้งเตือนอุณหภูมิสูงผิดปกติ!'
      : '✅ อุณหภูมิกลับสู่ภาวะปกติแล้ว',
    description: descriptionLines.join('\n'),
    color: isOverheat ? 0xdc2626 : 0x16a34a,
    fields: [
      {
        name: '🌡️ อุณหภูมิ',
        value: `**${temp.toFixed(1)} °C**`,
        inline: true,
      },
      {
        name: '💧 ความชื้น',
        value: `**${hum.toFixed(1)} %**`,
        inline: true,
      },
      {
        name: '📡 อุปกรณ์',
        value: `\`${deviceId}\``,
        inline: true,
      },
    ],
    footer: {
      text: `อัปเดตเมื่อ ${formattedTime} (เวลาไทย)`,
    },
    timestamp: timestamp.toISOString(),
  };

  if (validDashboardUrl) {
    embed.url = validDashboardUrl;
  }

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'ESP32 Temp Monitor',
      embeds: [embed],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(`Discord webhook failed (${response.status}): ${errorText.slice(0, 200)}`);
  }

  return { sent: true, type };
}
