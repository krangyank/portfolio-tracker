// ส่ง Web Push (แจ้งเตือนเด้งบนหน้าจอมือถือ) แบบไม่ต้องลงแพ็กเกจเพิ่ม — เข้ารหัสตามมาตรฐาน RFC 8291 (aes128gcm) + VAPID (RFC 8292)
// ไฟล์ขึ้นต้นด้วย _ = Vercel ไม่นับเป็น API endpoint (เป็นแค่ไฟล์ช่วย)
//
// ต้องมี Environment Variables บน Vercel:
//   VAPID_PUBLIC_KEY  — ต้องตรงกับ VAPID_PUBLIC_KEY ใน src/App.jsx
//   VAPID_PRIVATE_KEY — กุญแจลับ (ห้ามใส่ในโค้ด เพราะ repo เป็น public)
//   VAPID_SUBJECT     — (ไม่บังคับ) เช่น mailto:krangyank@gmail.com
import crypto from 'crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s || ''), 'base64url');

function hmac(key, data) { return crypto.createHmac('sha256', key).update(data).digest(); }
function hkdfExpand(prk, info, len) {
  // ความยาวที่ใช้ไม่เกิน 32 ไบต์ → รอบเดียวพอ
  return hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, len);
}

export function encryptPayload(subscription, payload) {
  const uaPublic = fromB64u(subscription.keys.p256dh);
  const authSecret = fromB64u(subscription.keys.auth);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);

  const plaintext = Buffer.concat([Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload)), Buffer.from([2])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic]);
  return Buffer.concat([header, body]);
}

function vapidPrivateKeyObject(publicB64u, privateB64u) {
  const pub = fromB64u(publicB64u);
  return crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: b64u(fromB64u(privateB64u)), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: 'jwk',
  });
}

export function vapidAuthHeader(endpoint, { publicKey, privateKey, subject }) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject || 'mailto:krangyank@gmail.com' }));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: vapidPrivateKeyObject(publicKey, privateKey), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKey}`;
}

// ส่ง 1 ข้อความไปที่ 1 เครื่อง — คืน { ok, status, gone } (gone = เครื่องนี้ยกเลิกรับแล้ว ควรลบออกจากรายการ)
export async function sendWebPush(subscription, payload, opts = {}) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return { ok: false, status: 0, error: 'ยังไม่ได้ตั้ง VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY บน Vercel' };
  if (!subscription || !subscription.endpoint || !subscription.keys) return { ok: false, status: 0, error: 'subscription ไม่ครบ' };
  try {
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        TTL: String(opts.ttl || 24 * 3600),
        Urgency: opts.urgency || 'high',
        ...(opts.topic ? { Topic: opts.topic } : {}),
        Authorization: vapidAuthHeader(subscription.endpoint, { publicKey, privateKey, subject: process.env.VAPID_SUBJECT }),
      },
      body: encryptPayload(subscription, payload),
    });
    const text = res.ok ? '' : await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410, error: text ? text.slice(0, 200) : undefined };
  } catch (e) {
    return { ok: false, status: 0, error: e.message };
  }
}
