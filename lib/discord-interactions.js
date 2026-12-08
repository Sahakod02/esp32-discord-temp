import crypto from 'node:crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Verifies a Discord Interactions Ed25519 request signature using Node's built-in crypto.
 * Accepts rawBody as either a Buffer (byte-exact) or a UTF-8 string.
 */
export function verifyDiscordSignature({ publicKeyHex, signatureHex, timestamp, rawBody }) {
  if (!publicKeyHex || !signatureHex || !timestamp) {
    return false;
  }

  const cleanKey = publicKeyHex.trim().replace(/^["']|["']$/g, '');
  const cleanSig = signatureHex.trim();

  if (!/^[0-9a-fA-F]{64}$/.test(cleanKey) || !/^[0-9a-fA-F]{128}$/.test(cleanSig)) {
    return false;
  }

  let bodyBuf;
  if (Buffer.isBuffer(rawBody)) {
    bodyBuf = rawBody;
  } else if (typeof rawBody === 'string') {
    bodyBuf = Buffer.from(rawBody, 'utf8');
  } else {
    return false;
  }

  try {
    const publicKeyBytes = Buffer.from(cleanKey, 'hex');
    const signatureBytes = Buffer.from(cleanSig, 'hex');

    const keyObject = crypto.createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, publicKeyBytes]),
      format: 'der',
      type: 'spki',
    });

    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), bodyBuf]);
    return crypto.verify(null, message, keyObject, signatureBytes);
  } catch {
    return false;
  }
}

export const SLASH_COMMANDS = [
  {
    name: 'temp',
    description: 'ดูค่าอุณหภูมิและความชื้นล่าสุดจาก ESP32',
    options: [
      {
        name: 'device',
        description: 'รหัสอุปกรณ์ (เว้นว่างเพื่อใช้บอร์ดหลัก esp32-main)',
        type: 3, // STRING
        required: false,
      },
    ],
  },
  {
    name: 'status',
    description: 'เช็กสถานะออนไลน์และเกณฑ์แจ้งเตือนของ ESP32',
  },
];
