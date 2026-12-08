import DashboardClient from '@/components/DashboardClient';
import { getConfig } from '@/lib/config';
import { fetchDashboardSnapshot } from '@/lib/sensor-data';

export const dynamic = 'force-dynamic';

async function getInitialDashboardData() {
  const config = getConfig();
  try {
    return await fetchDashboardSnapshot({
      deviceId: config.defaultDeviceId,
      limit: 48,
    });
  } catch (error) {
    console.error('[HomePage] Failed to load initial data:', error);
    return {
      configured: config.isSupabaseConfigured,
      setup: {
        supabase: config.isSupabaseConfigured,
        discord: config.isDiscordConfigured,
        apiKey: config.isApiKeyConfigured,
      },
      config: {
        deviceId: config.defaultDeviceId,
        tempThreshold: config.tempThreshold,
        hysteresis: config.hysteresis,
        recoveryThreshold: config.recoveryThreshold,
        alertCooldown: config.alertCooldown,
        offlineTimeoutSeconds: config.offlineTimeoutSeconds,
      },
      latest: null,
      ageSeconds: null,
      online: false,
      alertState: null,
      stats: null,
      history: [],
      devices: [config.defaultDeviceId],
      error: 'ไม่สามารถดึงข้อมูลจาก Supabase ได้ กรุณาตรวจสอบการตั้งค่าและตารางฐานข้อมูล',
    };
  }
}

export default async function HomePage() {
  const initialData = await getInitialDashboardData();
  return <DashboardClient initialData={initialData} />;
}
