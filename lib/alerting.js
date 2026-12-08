/**
 * Evaluates whether a sensor reading should trigger an overheat or recovery alert
 * using Hysteresis + Cooldown logic ported from v1 bot.py.
 *
 * @param {object} params
 * @param {number} params.temp - Current temperature in °C
 * @param {{ is_overheat?: boolean, last_alert_at?: string | null } | null} params.state - Persisted alert_state row
 * @param {number} params.threshold - Overheat threshold in °C (default 35.0)
 * @param {number} params.hysteresis - Hysteresis gap in °C (default 2.0 -> recovery at <= 33.0)
 * @param {number} params.cooldownSeconds - Minimum seconds between repeat overheat alerts
 * @param {number} [params.nowMs] - Current timestamp in ms (defaults to Date.now())
 */
export function evaluateAlert({
  temp,
  state,
  threshold = 35.0,
  hysteresis = 2.0,
  cooldownSeconds = 30,
  nowMs = Date.now(),
}) {
  const isOverheat = Boolean(state?.is_overheat);
  const lastAlertAt = state?.last_alert_at || null;
  const lastAlertMs = lastAlertAt ? Date.parse(lastAlertAt) : NaN;
  const recoveryThreshold = Number((threshold - hysteresis).toFixed(4));

  if (temp >= threshold) {
    const cooldownElapsed =
      !Number.isFinite(lastAlertMs) || nowMs - lastAlertMs >= cooldownSeconds * 1000;

    if (!isOverheat || cooldownElapsed) {
      return {
        action: 'overheat',
        reason: isOverheat ? 'cooldown_elapsed' : 'threshold_exceeded',
        stateChanged: true,
        nextState: {
          is_overheat: true,
          last_alert_at: new Date(nowMs).toISOString(),
        },
      };
    }

    const remainingSeconds = Math.max(
      0,
      Math.ceil((cooldownSeconds * 1000 - (nowMs - lastAlertMs)) / 1000)
    );

    return {
      action: 'none',
      reason: 'cooldown_active',
      cooldownRemainingSeconds: remainingSeconds,
      stateChanged: false,
      nextState: {
        is_overheat: true,
        last_alert_at: lastAlertAt,
      },
    };
  }

  if (isOverheat && temp <= recoveryThreshold) {
    return {
      action: 'recovery',
      reason: 'temperature_normalized',
      stateChanged: true,
      nextState: {
        is_overheat: false,
        last_alert_at: lastAlertAt,
      },
    };
  }

  return {
    action: 'none',
    reason: isOverheat ? 'in_hysteresis_band' : 'normal',
    stateChanged: false,
    nextState: {
      is_overheat: isOverheat,
      last_alert_at: lastAlertAt,
    },
  };
}
