import crypto from 'node:crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Verifies a Discord Interactions Ed25519 request signature using Node's built-in crypto.
 */
export function verifyDiscordSignature({ publicKeyHex, signatureHex, timestamp, rawBody }) {
  if (!publicKeyHex || !signatureHex || !timestamp || typeof rawBody !== 'string') {
    return false;
  }

  try {
    const publicKeyBytes = Buffer.from(publicKeyHex, 'hex');
    const signatureBytes = Buffer.from(signatureHex, 'hex');

    if (publicKeyBytes.length !== 32 || signatureBytes.length !== 64) {
      return false;
    }

    const keyObject = crypto.createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, publicKeyBytes]),
      format: 'der',
      type: 'spki',
    });

    const message = Buffer.from(timestamp + rawBody, 'utf8');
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
