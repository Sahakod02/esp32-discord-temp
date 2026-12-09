'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import TrendChart from './TrendChart';

const REFRESH_INTERVAL_MS = 5000;

function formatThaiDateTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function formatRelativeSeconds(seconds) {
  if (seconds === null || seconds === undefined) return 'ยังไม่มีข้อมูล';
  if (seconds < 5) return 'เมื่อสักครู่';
  if (seconds < 60) return `${seconds} วินาทีที่แล้ว`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`;
  const days = Math.floor(hours / 24);
  return `${days} วันที่แล้ว`;
}

function buildDemoPayload(baseConfig) {
  const now = Date.now();
  const points = [
    { temp: 24.0, hum: 40.0 },
    { temp: 24.4, hum: 40.5 },
    { temp: 25.1, hum: 41.2 },
    { temp: 26.8, hum: 42.0 },
    { temp: 29.2, hum: 44.1 },
    { temp: 32.0, hum: 45.8 },
    { temp: 34.4, hum: 47.0 },
    { temp: 35.8, hum: 48.5 },
    { temp: 36.4, hum: 49.2 },
    { temp: 35.2, hum: 48.0 },
    { temp: 33.8, hum: 46.5 },
    { temp: 32.6, hum: 44.8 },
    { temp: 29.4, hum: 42.3 },
    { temp: 26.5, hum: 41.0 },
    { temp: 24.8, hum: 40.2 },
    { temp: 24.0, hum: 40.0 },
  ];

  const history = points.map((pt, idx) => ({
    id: idx + 1,
    device_id: 'esp32-demo',
    temp: pt.temp,
    hum: pt.hum,
    created_at: new Date(now - (points.length - 1 - idx) * 15000).toISOString(),
  }));

  const temps = history.map((r) => r.temp);
  const hums = history.map((r) => r.hum);

  return {
    configured: true,
    isDemo: true,
    setup: { supabase: true, discord: true, apiKey: true },
    config: {
      deviceId: 'esp32-demo',
      tempThreshold: baseConfig?.tempThreshold ?? 35.0,
      hysteresis: baseConfig?.hysteresis ?? 2.0,
      recoveryThreshold: baseConfig?.recoveryThreshold ?? 33.0,
      alertCooldown: baseConfig?.alertCooldown ?? 30,
      offlineTimeoutSeconds: baseConfig?.offlineTimeoutSeconds ?? 120,
    },
    latest: history[history.length - 1],
    ageSeconds: 4,
    online: true,
    alertState: {
      device_id: 'esp32-demo',
      is_overheat: false,
      last_alert_at: history[7].created_at,
    },
    stats: {
      count: history.length,
      minTemp: Math.min(...temps),
      maxTemp: Math.max(...temps),
      avgTemp: Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1)),
      minHum: Math.min(...hums),
      maxHum: Math.max(...hums),
      avgHum: Number((hums.reduce((a, b) => a + b, 0) / hums.length).toFixed(1)),
    },
    history,
    devices: ['esp32-demo'],
  };
}

export default function DashboardClient({ initialData }) {
  const [data, setData] = useState(initialData);
  const [deviceId, setDeviceId] = useState(initialData?.config?.deviceId || 'esp32-main');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [showAllRows, setShowAllRows] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const fetchLatest = useCallback(
    async (targetDevice = deviceId) => {
      if (demoMode) return;
      setIsRefreshing(true);
      try {
        const res = await fetch(
          `/api/sensor?device_id=${encodeURIComponent(targetDevice)}&limit=48`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (!res.ok && json.error) {
          setFetchError(json.error);
        } else {
          setFetchError(null);
        }
        setData(json);
      } catch {
        setFetchError('ไม่สามารถเชื่อมต่อกับ API ได้ในขณะนี้');
      } finally {
        setIsRefreshing(false);
      }
    },
    [deviceId, demoMode]
  );

  useEffect(() => {
    if (!autoRefresh || demoMode || !data?.configured) return undefined;
    const timer = setInterval(() => {
      fetchLatest(deviceId);
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, demoMode, data?.configured, deviceId, fetchLatest]);

  const activeData = useMemo(() => {
    if (demoMode) return buildDemoPayload(data?.config);
    return data;
  }, [demoMode, data]);

  const config = activeData?.config || {
    deviceId: 'esp32-main',
    tempThreshold: 35.0,
    hysteresis: 2.0,
    recoveryThreshold: 33.0,
    alertCooldown: 30,
    offlineTimeoutSeconds: 120,
  };

  const latest = activeData?.latest || null;
  const stats = activeData?.stats || null;
  const history = useMemo(() => activeData?.history || [], [activeData?.history]);
  const alertState = activeData?.alertState || null;
  const isOverheat = Boolean(
    alertState?.is_overheat || (latest && Number(latest.temp) >= config.tempThreshold)
  );
  const isOnline = Boolean(activeData?.online);

  // Gauge percentages (Temp scale: 0–50 °C, Humidity scale: 0–100 %)
  const tempPercent = latest
    ? Math.max(0, Math.min(100, (Number(latest.temp) / 50) * 100))
    : 0;
  const thresholdMarkerPercent = Math.max(
    0,
    Math.min(100, (config.tempThreshold / 50) * 100)
  );
  const recoveryMarkerPercent = Math.max(
    0,
    Math.min(100, (config.recoveryThreshold / 50) * 100)
  );
  const humPercent = latest
    ? Math.max(0, Math.min(100, Number(latest.hum)))
    : 0;

  const recentRows = useMemo(() => {
    const desc = [...history].reverse();
    return showAllRows ? desc : desc.slice(0, 12);
  }, [history, showAllRows]);

  const handleDeviceChange = (e) => {
    const next = e.target.value;
    setDeviceId(next);
    fetchLatest(next);
  };

  return (
    <main className="shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <h1 className="brand-title">ESP32 Temp Monitor</h1>
          <div className="brand-meta">
            {activeData?.devices?.length > 1 && !demoMode ? (
              <select
                id="device-selector"
                className="device-select"
                value={deviceId}
                onChange={handleDeviceChange}
                aria-label="เลือกอุปกรณ์ ESP32"
              >
                {activeData.devices.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            ) : (
              <span className="device-tag mono">
                <span
                  className={`status-dot ${
                    !latest ? 'dot-muted' : isOnline ? 'dot-ok' : 'dot-warn'
                  }`}
                />
                {config.deviceId}
              </span>
            )}
            <span>
              {latest
                ? `อัปเดตล่าสุด ${formatRelativeSeconds(activeData?.ageSeconds)} (${formatThaiDateTime(
                    latest.created_at
                  )})`
                : 'รอรับข้อมูลจาก ESP32 (DHT22)'}
            </span>
          </div>
        </div>

        <div className="controls">
          {!activeData?.configured || demoMode || !latest ? (
            <button
              id="toggle-demo-btn"
              type="button"
              className={`btn ${demoMode ? 'btn-primary' : ''}`}
              onClick={() => setDemoMode((prev) => !prev)}
            >
              {demoMode ? 'ออกจากโหมดตัวอย่าง' : 'ดูตัวอย่างหน้าจอ'}
            </button>
          ) : null}

          {!demoMode && (
            <>
              <button
                id="toggle-autorefresh-btn"
                type="button"
                className={`btn ${autoRefresh ? 'btn-toggle-active' : ''}`}
                onClick={() => setAutoRefresh((prev) => !prev)}
                aria-pressed={autoRefresh}
              >
                <span
                  className={`status-dot ${autoRefresh ? 'dot-ok' : 'dot-muted'}`}
                />
                {autoRefresh ? 'รีเฟรชอัตโนมัติ (5 วิ)' : 'หยุดรีเฟรชอัตโนมัติ'}
              </button>

              <button
                id="manual-refresh-btn"
                type="button"
                className="btn"
                onClick={() => fetchLatest(deviceId)}
                disabled={isRefreshing}
              >
                {isRefreshing ? 'กำลังโหลด...' : 'รีเฟรชตอนนี้'}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Setup Banner when env vars are missing */}
      {!demoMode && !activeData?.configured && (
        <section className="banner banner-setup" aria-label="สถานะการตั้งค่าระบบ">
          <div>
            <div className="banner-title">
              พร้อม Deploy แล้ว — กรุณาตั้งค่า Environment Variables เพื่อเริ่มเก็บข้อมูลจริง
            </div>
            <div className="banner-sub">
              ตั้งค่าใน Vercel Project Settings &gt; Environment Variables หรือไฟล์{' '}
              <code className="mono">.env.local</code> แล้วรัน{' '}
              <code className="mono">supabase/schema.sql</code> ใน Supabase SQL Editor
            </div>
          </div>
          <div className="setup-checklist">
            <div className="setup-item">
              <span className="mono">SUPABASE_URL / KEY</span>
              <span
                className={`badge ${
                  activeData?.setup?.supabase ? 'badge-ok' : 'badge-warn'
                }`}
              >
                {activeData?.setup?.supabase ? 'พร้อมแล้ว' : 'ยังไม่ตั้งค่า'}
              </span>
            </div>
            <div className="setup-item">
              <span className="mono">DISCORD_WEBHOOK_URL</span>
              <span
                className={`badge ${
                  activeData?.setup?.discord ? 'badge-ok' : 'badge-warn'
                }`}
              >
                {activeData?.setup?.discord ? 'พร้อมแล้ว' : 'ยังไม่ตั้งค่า'}
              </span>
            </div>
            <div className="setup-item">
              <span className="mono">ESP32_API_KEY</span>
              <span
                className={`badge ${
                  activeData?.setup?.apiKey ? 'badge-ok' : 'badge-warn'
                }`}
              >
                {activeData?.setup?.apiKey ? 'พร้อมแล้ว' : 'ยังไม่ตั้งค่า'}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Error banner */}
      {!demoMode && (fetchError || activeData?.error) && (
        <div className="banner banner-alert" role="alert">
          <div>
            <div className="banner-title">เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล</div>
            <div className="banner-sub">{fetchError || activeData?.error}</div>
          </div>
        </div>
      )}

      {/* Live Status Banner */}
      {latest && (
        <section
          className={`banner ${
            isOverheat ? 'banner-alert' : isOnline ? 'banner-ok' : 'banner-warn'
          }`}
          aria-live="polite"
        >
          <div>
            <div className="banner-title">
              <span
                className={`status-dot ${
                  isOverheat ? 'dot-alert' : isOnline ? 'dot-ok' : 'dot-warn'
                }`}
              />
              {isOverheat
                ? 'สถานะเตือนภัย: อุณหภูมิสูงเกินเกณฑ์ที่กำหนด'
                : isOnline
                ? 'สถานะปกติ: ระบบกำลังรับข้อมูลจาก ESP32 แบบเรียลไทม์'
                : 'อุปกรณ์ออฟไลน์: ไม่ได้รับสัญญาณใหม่เกินกำหนด'}
              {demoMode ? ' (ข้อมูลตัวอย่าง)' : ''}
            </div>
            <div className="banner-sub">
              {isOverheat
                ? `ระบบจะแจ้งเตือนกลับสู่ภาวะปกติเข้า Discord เมื่ออุณหภูมิลดลง ≤ ${config.recoveryThreshold.toFixed(
                    1
                  )} °C`
                : isOnline
                ? `แจ้งเตือน Discord อัตโนมัติเมื่ออุณหภูมิ ≥ ${config.tempThreshold.toFixed(
                    1
                  )} °C (Cooldown ${config.alertCooldown} วินาที)`
                : `รับข้อมูลล่าสุดเมื่อ ${formatThaiDateTime(latest.created_at)}`}
            </div>
          </div>

          <span
            className={`badge ${
              isOverheat ? 'badge-alert' : isOnline ? 'badge-ok' : 'badge-warn'
            }`}
          >
            {isOverheat ? 'OVERHEAT' : isOnline ? 'ONLINE' : 'OFFLINE'}
          </span>
        </section>
      )}

      {/* Hero Metric Cards */}
      <section className="metrics-grid" aria-label="ค่าเซนเซอร์ล่าสุด">
        {/* Temperature Card */}
        <article className="card">
          <div className="metric-header">
            <span className="metric-label">อุณหภูมิ (Temperature)</span>
            <span
              className={`badge ${
                !latest
                  ? 'badge-neutral'
                  : Number(latest.temp) >= config.tempThreshold
                  ? 'badge-alert'
                  : 'badge-ok'
              }`}
            >
              {!latest
                ? 'รอข้อมูล'
                : Number(latest.temp) >= config.tempThreshold
                ? 'สูงเกินเกณฑ์'
                : 'ปกติ'}
            </span>
          </div>

          <div className="metric-reading">
            <span
              className={`metric-value ${isOverheat ? 'metric-value-alert' : ''}`}
            >
              {latest ? Number(latest.temp).toFixed(1) : '--.-'}
            </span>
            <span className="metric-unit">°C</span>
          </div>

          <div className="gauge-wrap">
            <div className="gauge-track" aria-hidden="true">
              <div
                className={`gauge-fill ${
                  isOverheat ? 'gauge-fill-temp-alert' : 'gauge-fill-temp'
                }`}
                style={{ width: `${tempPercent}%` }}
              />
              <div
                className="gauge-marker"
                style={{ left: `${recoveryMarkerPercent}%` }}
                title={`กลับสู่ปกติ ${config.recoveryThreshold.toFixed(1)} °C`}
              />
              <div
                className="gauge-marker gauge-marker-alert"
                style={{ left: `${thresholdMarkerPercent}%` }}
                title={`เกณฑ์เตือน ${config.tempThreshold.toFixed(1)} °C`}
              />
            </div>
            <div className="gauge-scale mono">
              <span>0°C</span>
              <span>
                ปกติ ≤{config.recoveryThreshold.toFixed(1)}° · เตือน ≥
                {config.tempThreshold.toFixed(1)}°
              </span>
              <span>50°C</span>
            </div>
          </div>

          <div className="metric-stats">
            <div className="stat-cell">
              <span className="stat-label">ต่ำสุด</span>
              <span className="stat-val">
                {stats ? `${stats.minTemp.toFixed(1)} °C` : '—'}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">เฉลี่ย</span>
              <span className="stat-val">
                {stats ? `${stats.avgTemp.toFixed(1)} °C` : '—'}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">สูงสุด</span>
              <span className="stat-val">
                {stats ? `${stats.maxTemp.toFixed(1)} °C` : '—'}
              </span>
            </div>
          </div>
        </article>

        {/* Humidity Card */}
        <article className="card">
          <div className="metric-header">
            <span className="metric-label">ความชื้นสัมพัทธ์ (Humidity)</span>
            <span className="badge badge-neutral">DHT22</span>
          </div>

          <div className="metric-reading">
            <span className="metric-value">
              {latest ? Number(latest.hum).toFixed(1) : '--.-'}
            </span>
            <span className="metric-unit">%</span>
          </div>

          <div className="gauge-wrap">
            <div className="gauge-track" aria-hidden="true">
              <div
                className="gauge-fill gauge-fill-hum"
                style={{ width: `${humPercent}%` }}
              />
              <div className="gauge-marker" style={{ left: '40%' }} title="40%" />
              <div className="gauge-marker" style={{ left: '60%' }} title="60%" />
            </div>
            <div className="gauge-scale mono">
              <span>0%</span>
              <span>ช่วงสบาย 40–60%</span>
              <span>100%</span>
            </div>
          </div>

          <div className="metric-stats">
            <div className="stat-cell">
              <span className="stat-label">ต่ำสุด</span>
              <span className="stat-val">
                {stats ? `${stats.minHum.toFixed(1)} %` : '—'}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">เฉลี่ย</span>
              <span className="stat-val">
                {stats ? `${stats.avgHum.toFixed(1)} %` : '—'}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">สูงสุด</span>
              <span className="stat-val">
                {stats ? `${stats.maxHum.toFixed(1)} %` : '—'}
              </span>
            </div>
          </div>
        </article>
      </section>

      <div className="section-stack">
        {/* Interactive Trend Chart */}
        <TrendChart
          history={history}
          tempThreshold={config.tempThreshold}
          recoveryThreshold={config.recoveryThreshold}
        />

        {/* Alert Policy Summary */}
        <section className="card" aria-labelledby="rules-heading">
          <div className="card-head">
            <div>
              <h2 id="rules-heading" className="card-title">
                กฎการแจ้งเตือนเข้า Discord (Cooldown + Hysteresis)
              </h2>
              <p className="card-subtitle">
                ป้องกันการแจ้งเตือนซ้ำถี่เกินไปเมื่ออุณหภูมิแกว่งบริเวณขอบเกณฑ์
              </p>
            </div>
          </div>

          <div className="rules-grid">
            <div className="rule-tile">
              <span className="rule-key">เกณฑ์ร้อนเกินกำหนด</span>
              <span className="rule-val">≥ {config.tempThreshold.toFixed(1)} °C</span>
              <span className="rule-hint">ส่งการ์ดสีแดงแจ้งเตือน</span>
            </div>
            <div className="rule-tile">
              <span className="rule-key">เกณฑ์กลับสู่ภาวะปกติ</span>
              <span className="rule-val">≤ {config.recoveryThreshold.toFixed(1)} °C</span>
              <span className="rule-hint">Hysteresis {config.hysteresis.toFixed(1)} °C</span>
            </div>
            <div className="rule-tile">
              <span className="rule-key">ช่วงหน่วงแจ้งเตือนซ้ำ</span>
              <span className="rule-val">{config.alertCooldown} วินาที</span>
              <span className="rule-hint">ปรับได้ผ่าน ALERT_COOLDOWN</span>
            </div>
            <div className="rule-tile">
              <span className="rule-key">ส่งเตือน Discord ล่าสุด</span>
              <span className="rule-val" style={{ fontSize: '0.88rem' }}>
                {alertState?.last_alert_at
                  ? formatThaiDateTime(alertState.last_alert_at)
                  : 'ยังไม่เคยแจ้งเตือน'}
              </span>
              <span className="rule-hint">
                สถานะในฐานข้อมูล: {alertState?.is_overheat ? 'กำลังร้อนเกินเกณฑ์' : 'ปกติ'}
              </span>
            </div>
          </div>
        </section>

        {/* Recent History Table */}
        <section className="card" aria-labelledby="history-heading">
          <div className="card-head">
            <div>
              <h2 id="history-heading" className="card-title">
                ประวัติค่าที่บันทึกไว้ล่าสุด
              </h2>
              <p className="card-subtitle">
                ข้อมูลจากตาราง <code className="mono">sensor_logs</code> บน Supabase
              </p>
            </div>

            <div className="controls">
              {!demoMode && activeData?.configured && (
                <a
                  id="export-csv-btn"
                  href={`/api/export?device_id=${encodeURIComponent(deviceId)}`}
                  download
                  className="btn"
                  style={{ textDecoration: 'none' }}
                >
                  ดาวน์โหลด CSV ทั้งหมด
                </a>
              )}

              {history.length > 12 && (
                <button
                  id="toggle-history-rows-btn"
                  type="button"
                  className="btn"
                  onClick={() => setShowAllRows((prev) => !prev)}
                >
                  {showAllRows
                    ? 'ย่อรายการ (แสดง 12 ล่าสุด)'
                    : `ดูทั้งหมด (${history.length} รายการ)`}
                </button>
              )}
            </div>
          </div>

          {recentRows.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-title">ยังไม่มีประวัติการบันทึก</div>
              <div>
                ทดสอบส่งข้อมูลจาก Wokwi หรือยิง <code className="mono">POST /api/sensor</code>{' '}
                เพื่อเริ่มต้น
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>เวลา (เวลาไทย)</th>
                    <th>อุปกรณ์</th>
                    <th>อุณหภูมิ</th>
                    <th>ความชื้น</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRows.map((row) => {
                    const rowTemp = Number(row.temp);
                    const rowOver = rowTemp >= config.tempThreshold;
                    const rowBand =
                      !rowOver && rowTemp > config.recoveryThreshold;
                    return (
                      <tr key={row.id ?? row.created_at}>
                        <td className="mono">{formatThaiDateTime(row.created_at)}</td>
                        <td className="mono">{row.device_id}</td>
                        <td className="mono">
                          <strong>{rowTemp.toFixed(1)} °C</strong>
                        </td>
                        <td className="mono">{Number(row.hum).toFixed(1)} %</td>
                        <td>
                          <span
                            className={`badge ${
                              rowOver
                                ? 'badge-alert'
                                : rowBand
                                ? 'badge-warn'
                                : 'badge-ok'
                            }`}
                          >
                            {rowOver
                              ? 'สูงเกินเกณฑ์'
                              : rowBand
                              ? 'เฝ้าระวัง'
                              : 'ปกติ'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <footer className="footer">
        <span>ESP32 + DHT22 · Vercel Next.js · Supabase · Discord Webhook</span>
        <span className="mono">Endpoint: POST /api/sensor</span>
      </footer>
    </main>
  );
}
