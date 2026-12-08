import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAlert } from '../lib/alerting.js';

const BASE = Date.parse('2026-12-08T10:00:00.000Z');

test('normal temperature below threshold does not alert', () => {
  const result = evaluateAlert({
    temp: 24.0,
    state: { is_overheat: false, last_alert_at: null },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE,
  });

  assert.equal(result.action, 'none');
  assert.equal(result.reason, 'normal');
  assert.equal(result.nextState.is_overheat, false);
});

test('triggers overheat alert immediately when crossing >= 35.0°C', () => {
  const result = evaluateAlert({
    temp: 35.0,
    state: { is_overheat: false, last_alert_at: null },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE,
  });

  assert.equal(result.action, 'overheat');
  assert.equal(result.reason, 'threshold_exceeded');
  assert.equal(result.nextState.is_overheat, true);
  assert.equal(result.nextState.last_alert_at, new Date(BASE).toISOString());
});

test('suppresses repeat overheat alert during cooldown window', () => {
  const result = evaluateAlert({
    temp: 37.5,
    state: { is_overheat: true, last_alert_at: new Date(BASE).toISOString() },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE + 15_000,
  });

  assert.equal(result.action, 'none');
  assert.equal(result.reason, 'cooldown_active');
  assert.equal(result.cooldownRemainingSeconds, 15);
  assert.equal(result.nextState.is_overheat, true);
});

test('re-alerts after cooldown expires while still overheated', () => {
  const result = evaluateAlert({
    temp: 36.2,
    state: { is_overheat: true, last_alert_at: new Date(BASE).toISOString() },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE + 30_000,
  });

  assert.equal(result.action, 'overheat');
  assert.equal(result.reason, 'cooldown_elapsed');
  assert.equal(result.nextState.is_overheat, true);
  assert.equal(result.nextState.last_alert_at, new Date(BASE + 30_000).toISOString());
});

test('stays in overheat without sending recovery while in hysteresis band (33.1–34.9°C)', () => {
  const result = evaluateAlert({
    temp: 34.0,
    state: { is_overheat: true, last_alert_at: new Date(BASE).toISOString() },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE + 10_000,
  });

  assert.equal(result.action, 'none');
  assert.equal(result.reason, 'in_hysteresis_band');
  assert.equal(result.nextState.is_overheat, true);
});

test('sends recovery alert when cooling down to <= 33.0°C after overheat', () => {
  const result = evaluateAlert({
    temp: 33.0,
    state: { is_overheat: true, last_alert_at: new Date(BASE).toISOString() },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE + 12_000,
  });

  assert.equal(result.action, 'recovery');
  assert.equal(result.reason, 'temperature_normalized');
  assert.equal(result.nextState.is_overheat, false);
});

test('does not send recovery alert again once already normal', () => {
  const result = evaluateAlert({
    temp: 28.5,
    state: { is_overheat: false, last_alert_at: new Date(BASE).toISOString() },
    threshold: 35.0,
    hysteresis: 2.0,
    cooldownSeconds: 30,
    nowMs: BASE + 20_000,
  });

  assert.equal(result.action, 'none');
  assert.equal(result.reason, 'normal');
  assert.equal(result.nextState.is_overheat, false);
});
