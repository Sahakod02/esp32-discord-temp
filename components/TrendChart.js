'use client';

import { useMemo, useState } from 'react';

function formatShortTime(iso) {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function buildLinePath(points) {
  if (points.length === 0) return '';
  return points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
}

function buildAreaPath(points, baseY) {
  if (points.length < 2) return '';
  const line = buildLinePath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

export default function TrendChart({
  history = [],
  tempThreshold = 35.0,
  recoveryThreshold = 33.0,
}) {
  const [mode, setMode] = useState('both');
  const [hoverIndex, setHoverIndex] = useState(null);

  const width = 820;
  const height = 260;
  const pad = { top: 20, right: 48, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const chart = useMemo(() => {
    if (!history.length) return null;

    const temps = history.map((d) => Number(d.temp));
    const hums = history.map((d) => Number(d.hum));

    const minTempRaw = Math.min(...temps, recoveryThreshold - 3);
    const maxTempRaw = Math.max(...temps, tempThreshold + 3);
    const tempMin = Math.floor(minTempRaw - 1);
    const tempMax = Math.ceil(maxTempRaw + 1);
    const tempSpan = Math.max(4, tempMax - tempMin);

    const minHumRaw = Math.min(...hums);
    const maxHumRaw = Math.max(...hums);
    const humMin = Math.max(0, Math.floor((minHumRaw - 8) / 5) * 5);
    const humMax = Math.min(100, Math.ceil((maxHumRaw + 8) / 5) * 5);
    const humSpan = Math.max(20, humMax - humMin);

    const xForIndex = (i) => {
      if (history.length === 1) return pad.left + plotW / 2;
      return pad.left + (i / (history.length - 1)) * plotW;
    };

    const yForTemp = (v) => pad.top + ((tempMax - v) / tempSpan) * plotH;
    const yForHum = (v) => pad.top + ((humMax - v) / humSpan) * plotH;

    const tempPoints = history.map((d, i) => ({
      x: xForIndex(i),
      y: yForTemp(Number(d.temp)),
      value: Number(d.temp),
      raw: d,
    }));

    const humPoints = history.map((d, i) => ({
      x: xForIndex(i),
      y: yForHum(Number(d.hum)),
      value: Number(d.hum),
      raw: d,
    }));

    const tickCount = 4;
    const tempTicks = Array.from({ length: tickCount + 1 }, (_, idx) => {
      const val = tempMin + (tempSpan * idx) / tickCount;
      return { value: val, y: yForTemp(val) };
    });

    const humTicks = Array.from({ length: tickCount + 1 }, (_, idx) => {
      const val = humMin + (humSpan * idx) / tickCount;
      return { value: val, y: yForHum(val) };
    });

    const xLabelIndices = [];
    const desiredLabels = Math.min(5, history.length);
    if (desiredLabels === 1) {
      xLabelIndices.push(0);
    } else {
      for (let i = 0; i < desiredLabels; i++) {
        xLabelIndices.push(Math.round((i * (history.length - 1)) / (desiredLabels - 1)));
      }
    }

    return {
      tempPoints,
      humPoints,
      tempTicks,
      humTicks,
      xLabelIndices,
      thresholdY: yForTemp(tempThreshold),
      recoveryY: yForTemp(recoveryThreshold),
      baseY: pad.top + plotH,
    };
  }, [history, plotH, plotW, pad.left, pad.top, recoveryThreshold, tempThreshold]);

  const showTemp = mode === 'temp' || mode === 'both';
  const showHum = mode === 'hum' || mode === 'both';

  const handlePointerMove = (event) => {
    if (!chart || history.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = ((event.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(pad.left, Math.min(pad.left + plotW, relX));
    const ratio = history.length === 1 ? 0 : (clamped - pad.left) / plotW;
    const idx = Math.round(ratio * (history.length - 1));
    setHoverIndex(Math.max(0, Math.min(history.length - 1, idx)));
  };

  const activePoint =
    hoverIndex !== null && history[hoverIndex] ? history[hoverIndex] : null;
  const activeTempPt =
    hoverIndex !== null && chart ? chart.tempPoints[hoverIndex] : null;
  const activeHumPt =
    hoverIndex !== null && chart ? chart.humPoints[hoverIndex] : null;

  return (
    <section className="card" aria-labelledby="trend-heading">
      <div className="card-head">
        <div>
          <h2 id="trend-heading" className="card-title">
            แนวโน้มอุณหภูมิและความชื้น
          </h2>
          <p className="card-subtitle">
            แสดงข้อมูลย้อนหลัง {history.length} รายการล่าสุด (แตะหรือเลื่อนเมาส์บนกราฟเพื่อดูค่าละเอียด)
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="เลือกชุดข้อมูลกราฟ">
          <button
            id="chart-mode-both"
            type="button"
            role="tab"
            aria-selected={mode === 'both'}
            className={`segmented-btn ${mode === 'both' ? 'active' : ''}`}
            onClick={() => setMode('both')}
          >
            ทั้งหมด
          </button>
          <button
            id="chart-mode-temp"
            type="button"
            role="tab"
            aria-selected={mode === 'temp'}
            className={`segmented-btn ${mode === 'temp' ? 'active' : ''}`}
            onClick={() => setMode('temp')}
          >
            อุณหภูมิ
          </button>
          <button
            id="chart-mode-hum"
            type="button"
            role="tab"
            aria-selected={mode === 'hum'}
            className={`segmented-btn ${mode === 'hum' ? 'active' : ''}`}
            onClick={() => setMode('hum')}
          >
            ความชื้น
          </button>
        </div>
      </div>

      {!chart ? (
        <div className="empty-state">
          <div className="empty-state-title">ยังไม่มีข้อมูลสำหรับวาดกราฟ</div>
          <div>เมื่อ ESP32 ส่งค่าเข้ามาที่ /api/sensor กราฟแนวโน้มจะปรากฏขึ้นโดยอัตโนมัติ</div>
        </div>
      ) : (
        <>
          <div className="chart-container">
            {activePoint && (
              <div className="chart-tooltip mono">
                <div>{formatShortTime(activePoint.created_at)}</div>
                <div>
                  🌡️ {Number(activePoint.temp).toFixed(1)} °C · 💧{' '}
                  {Number(activePoint.hum).toFixed(1)} %
                </div>
              </div>
            )}

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="chart-svg"
              role="img"
              aria-label="กราฟแสดงแนวโน้มอุณหภูมิและความชื้นย้อนหลัง"
              onMouseMove={handlePointerMove}
              onMouseLeave={() => setHoverIndex(null)}
              onTouchMove={(e) => {
                if (e.touches[0]) {
                  handlePointerMove({
                    clientX: e.touches[0].clientX,
                    currentTarget: e.currentTarget,
                  });
                }
              }}
              onTouchEnd={() => setHoverIndex(null)}
            >
              <defs>
                <linearGradient id="tempAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c2410c" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#c2410c" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="humAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0369a1" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#0369a1" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {(showTemp ? chart.tempTicks : chart.humTicks).map((tick, idx) => (
                <line
                  key={`grid-${idx}`}
                  x1={pad.left}
                  x2={pad.left + plotW}
                  y1={tick.y}
                  y2={tick.y}
                  stroke="rgba(20, 28, 36, 0.08)"
                  strokeWidth="1"
                />
              ))}

              {/* Left Y-axis labels (Temperature) */}
              {showTemp &&
                chart.tempTicks.map((tick, idx) => (
                  <text
                    key={`tl-${idx}`}
                    x={pad.left - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#768494"
                    className="mono"
                  >
                    {tick.value.toFixed(0)}°
                  </text>
                ))}

              {/* Right Y-axis labels (Humidity) */}
              {showHum &&
                chart.humTicks.map((tick, idx) => (
                  <text
                    key={`hl-${idx}`}
                    x={mode === 'hum' ? pad.left - 10 : pad.left + plotW + 10}
                    y={tick.y + 4}
                    textAnchor={mode === 'hum' ? 'end' : 'start'}
                    fontSize="11"
                    fill="#0369a1"
                    opacity="0.8"
                    className="mono"
                  >
                    {tick.value.toFixed(0)}%
                  </text>
                ))}

              {/* Threshold & Recovery lines */}
              {showTemp && (
                <>
                  <line
                    x1={pad.left}
                    x2={pad.left + plotW}
                    y1={chart.thresholdY}
                    y2={chart.thresholdY}
                    stroke="#dc2626"
                    strokeWidth="1.4"
                    strokeDasharray="6 4"
                    opacity="0.85"
                  />
                  <text
                    x={pad.left + 6}
                    y={chart.thresholdY - 5}
                    fontSize="10.5"
                    fill="#b91c1c"
                    className="mono"
                  >
                    เตือน ≥ {tempThreshold.toFixed(1)}°C
                  </text>

                  <line
                    x1={pad.left}
                    x2={pad.left + plotW}
                    y1={chart.recoveryY}
                    y2={chart.recoveryY}
                    stroke="#15803d"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    opacity="0.65"
                  />
                </>
              )}

              {/* Area fills */}
              {showHum && history.length > 1 && (
                <path
                  d={buildAreaPath(chart.humPoints, chart.baseY)}
                  fill="url(#humAreaGrad)"
                />
              )}
              {showTemp && history.length > 1 && (
                <path
                  d={buildAreaPath(chart.tempPoints, chart.baseY)}
                  fill="url(#tempAreaGrad)"
                />
              )}

              {/* Series lines */}
              {showHum && history.length > 1 && (
                <path
                  d={buildLinePath(chart.humPoints)}
                  fill="none"
                  stroke="#0369a1"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {showTemp && history.length > 1 && (
                <path
                  d={buildLinePath(chart.tempPoints)}
                  fill="none"
                  stroke="#c2410c"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Single-point dots or overheat highlight dots */}
              {showTemp &&
                chart.tempPoints.map((pt, idx) => {
                  const isOver = pt.value >= tempThreshold;
                  if (!isOver && history.length > 1 && idx !== history.length - 1) {
                    return null;
                  }
                  return (
                    <circle
                      key={`tp-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={isOver ? 4 : 3.5}
                      fill={isOver ? '#dc2626' : '#c2410c'}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  );
                })}

              {showHum && history.length === 1 && (
                <circle
                  cx={chart.humPoints[0].x}
                  cy={chart.humPoints[0].y}
                  r="4"
                  fill="#0369a1"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              )}

              {/* Hover crosshair */}
              {hoverIndex !== null && activeTempPt && (
                <>
                  <line
                    x1={activeTempPt.x}
                    x2={activeTempPt.x}
                    y1={pad.top}
                    y2={chart.baseY}
                    stroke="rgba(20, 28, 36, 0.25)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  {showTemp && (
                    <circle
                      cx={activeTempPt.x}
                      cy={activeTempPt.y}
                      r="5.5"
                      fill="#c2410c"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  )}
                  {showHum && activeHumPt && (
                    <circle
                      cx={activeHumPt.x}
                      cy={activeHumPt.y}
                      r="5"
                      fill="#0369a1"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  )}
                </>
              )}

              {/* X-axis labels */}
              {chart.xLabelIndices.map((idx) => {
                const pt = chart.tempPoints[idx];
                if (!pt) return null;
                return (
                  <text
                    key={`xl-${idx}`}
                    x={pt.x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#768494"
                    className="mono"
                  >
                    {formatShortTime(pt.raw.created_at)}
                  </text>
                );
              })}
            </svg>
          </div>

          <div className="chart-legend">
            {showTemp && (
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#c2410c' }} />
                อุณหภูมิ (°C)
              </span>
            )}
            {showHum && (
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#0369a1' }} />
                ความชื้นสัมพัทธ์ (%)
              </span>
            )}
            {showTemp && (
              <span className="legend-item">
                <span className="legend-dashed" />
                เกณฑ์เตือน ({tempThreshold.toFixed(1)} °C) · กลับสู่ปกติ (
                {recoveryThreshold.toFixed(1)} °C)
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
