// ส่งแจ้งเตือนทดสอบไปที่ "เครื่องที่ขอ" เท่านั้น (แอปส่ง subscription ของเครื่องตัวเองมา) — ใช้ตอนกดเปิด/ทดสอบแจ้งเตือนในหน้าตั้งค่า
import { sendWebPush } from './_webpush.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const sub = body.subscription;
    if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
      res.status(400).json({ error: 'subscription ไม่ถูกต้อง' });
      return;
    }
    const result = await sendWebPush(sub, {
      title: '🔔 เป๋าตุง Family',
      body: 'เปิดแจ้งเตือนบนมือถือเรียบร้อย — เรื่องใกล้ถึงกำหนดจะเด้งที่นี่ทุกเช้า',
      url: '/',
      tag: 'push-test',
    }, { ttl: 600 });
    res.status(result.ok ? 200 : 502).json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
