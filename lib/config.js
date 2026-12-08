function parseNumber(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getConfig() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
  const supabaseKey =
    process.env.SUPABASE_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    '';
  const discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim() || '';
  const discordPublicKey = process.env.DISCORD_PUBLIC_KEY?.trim() || '';
  const discordAppId = process.env.DISCORD_APP_ID?.trim() || '';
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim() || '';
  const esp32ApiKey = process.env.ESP32_API_KEY?.trim() || '';

  const tempThreshold = parseNumber(process.env.TEMP_THRESHOLD, 35.0);
  const hysteresis = parseNumber(process.env.HYSTERESIS, 2.0);
  const alertCooldown = Math.max(0, Math.floor(parseNumber(process.env.ALERT_COOLDOWN, 30)));
  const offlineTimeoutSeconds = Math.max(
    30,
    Math.floor(parseNumber(process.env.OFFLINE_TIMEOUT_SECONDS, 120))
  );
  const defaultDeviceId = process.env.DEFAULT_DEVICE_ID?.trim() || 'esp32-main';

  const explicitUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const vercelUrl = process.env.VERCEL_URL?.trim();

  let dashboardUrl = '';
  if (explicitUrl) {
    dashboardUrl = explicitUrl.replace(/\/+$/, '');
  } else if (vercelProdUrl) {
    dashboardUrl = `https://${vercelProdUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  } else if (vercelUrl) {
    dashboardUrl = `https://${vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  return {
    supabaseUrl,
    supabaseKey,
    discordWebhookUrl,
    discordPublicKey,
    discordAppId,
    discordBotToken,
    esp32ApiKey,
    tempThreshold,
    hysteresis,
    recoveryThreshold: Number((tempThreshold - hysteresis).toFixed(2)),
    alertCooldown,
    offlineTimeoutSeconds,
    defaultDeviceId,
    dashboardUrl,
    isSupabaseConfigured: Boolean(supabaseUrl && supabaseKey),
    isDiscordConfigured: Boolean(discordWebhookUrl),
    isDiscordBotConfigured: Boolean(discordPublicKey),
    isApiKeyConfigured: Boolean(esp32ApiKey),
  };
}
