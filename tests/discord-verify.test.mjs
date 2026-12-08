import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyDiscordSignature } from '../lib/discord-interactions.js';

test('verifies valid Ed25519 Discord interaction signature', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  const rawPublicKeyHex = spkiDer.subarray(spkiDer.length - 32).toString('hex');

  const timestamp = '1733673600';
  const rawBody = JSON.stringify({ type: 1 });
  const signatureHex = crypto
    .sign(null, Buffer.from(timestamp + rawBody, 'utf8'), privateKey)
    .toString('hex');

  assert.equal(
    verifyDiscordSignature({
      publicKeyHex: rawPublicKeyHex,
      signatureHex,
      timestamp,
      rawBody,
    }),
    true
  );
});

test('rejects tampered body or invalid signature', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  const rawPublicKeyHex = spkiDer.subarray(spkiDer.length - 32).toString('hex');

  const timestamp = '1733673600';
  const rawBody = JSON.stringify({ type: 1 });
  const signatureHex = crypto
    .sign(null, Buffer.from(timestamp + rawBody, 'utf8'), privateKey)
    .toString('hex');

  assert.equal(
    verifyDiscordSignature({
      publicKeyHex: rawPublicKeyHex,
      signatureHex,
      timestamp,
      rawBody: JSON.stringify({ type: 2 }),
    }),
    false
  );
});
