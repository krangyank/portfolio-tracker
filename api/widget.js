// ข้อมูลสรุปสำหรับ "วิดเจ็ตหน้าจอหลัก" (วิดเจ็ตของแอป Claude บนมือถือ) — อ่านอย่างเดียว
//   GET /api/widget?k=<ลิงก์ลับ>             → JSON
//   GET /api/widget?k=<ลิงก์ลับ>&format=html → หน้าเว็บเล็กๆ อ่านง่าย
// ลิงก์ลับ (widgetKey) สร้าง/เปลี่ยน/ปิดได้ในแอป: ตั้งค่า › วิดเจ็ตหน้าจอหลัก — ไม่มีคีย์ที่ตรง = ไม่ได้ข้อมูล
// ส่งออกเฉพาะ: เรื่องใกล้ถึงกำหนด (นัดหมอ ยาเห็บหมัด รถ สัญญาเช่า ค่าเช่าค้าง) + เงินเข้าเดือนนี้ — ไม่มีชื่อบัญชี/ยอดคงเหลือ/หุ้น
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PERSONAL_PATHS = [
  ['users', '7XDNF2jiEVOXXxtnt5tVvUoSgKV2', 'data', 'portfolio'],
  ['users', 'bHbdGCk6G0OK9EXHVdjTfNqJuYr2', 'data', 'portfolio'],
];
const SHARED_PATH = ['shared', 'krangya-family', 'data', 'main'];
const APP_URL = 'https://portfolio-tracker-six-chi.vercel.app';

const SOURCE_LABELS = {
  coop_div: 'ปันผลสหกรณ์', coop_interest: 'ดอกเบี้ยสหกรณ์', thai_div: 'ปันผลหุ้นไทย', rental: 'ค่าเช่า',
  insurance: 'เคลมประกันลูกๆ', us_div: 'ปันผลหุ้น US', wealthx: 'Wealth X', pharmacy: 'ร้านยา', other: 'อื่นๆ',
};
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function getDb() {
  if (getApps().length === 0) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  return getFirestore();
}
const ref = (db, p) => db.collection(p[0]).doc(p[1]).collection(p[2]).doc(p[3]);

// วันที่ตามเวลาไทย (Vercel รันเป็น UTC)
function bkkToday() { return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); }
function addDays(dateStr, n) { const d = new Date(`${dateStr}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function diffDays(from, to) { return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000); }
function thDate(dateStr) { const [, m, d] = dateStr.split('-').map(Number); return `${d} ${TH_MONTHS[m - 1]}`; }
function whenText(days) { return days < 0 ? `เลยมา ${-days} วัน` : days === 0 ? 'วันนี้' : days === 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`; }
function safeEqual(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

export function buildTasks(shared, today) {
  const tasks = [];
  const add = (t) => { t.days = diffDays(today, t.date); t.when = whenText(t.days); t.dateText = thDate(t.date); tasks.push(t); };
  const dogs = shared.dogs || [];

  // นัดหมอ (30 วันข้างหน้า) — รวมลูกๆ ที่นัดวันเดียวกัน
  const appts = {};
  dogs.forEach((dog) => (dog.appointments || []).forEach((a) => {
    if (!a.date || a.date < today || a.date > addDays(today, 30)) return;
    (appts[a.date] = appts[a.date] || []).push({ name: dog.name, purpose: (a.purpose || '').trim(), hospital: a.hospital || '', time: a.time || '' });
  }));
  Object.entries(appts).forEach(([date, list]) => add({
    kind: 'appointment', icon: '📅', tab: 'pets', date,
    title: `นัดหมอ ${list.map((x) => x.name).join(' + ')}`,
    detail: [list[0].time, list[0].hospital.replace('โรงพยาบาลสัตว์เล็ก', 'รพ.สัตว์เล็ก')].filter(Boolean).join(' · '),
    items: list,
  }));

  // ยาเห็บหมัด/พยาธิ (เลยมาแล้ว หรือภายใน 14 วัน) — รวมตามยา+วันครบ
  const flea = {};
  dogs.forEach((dog) => {
    const ft = dog.fleaTick;
    if (!ft || !ft.lastGivenDate || !ft.intervalDays) return;
    const due = addDays(ft.lastGivenDate, Number(ft.intervalDays));
    if (due > addDays(today, 14)) return;
    const key = `${(ft.productName || 'ยาเห็บหมัด').trim()}|${due}`;
    (flea[key] = flea[key] || []).push(dog.name);
  });
  Object.entries(flea).forEach(([key, names]) => {
    const [product, date] = key.split('|');
    add({ kind: 'flea', icon: '💊', tab: 'pets', date, title: `ยาเห็บหมัด ${product}`, detail: names.length === dogs.length && dogs.length > 1 ? `ลูกๆ ทั้ง ${names.length} ตัว` : names.join(', ') });
  });

  // รถ: ภาษี / พ.ร.บ. / ประกัน (30 วัน)
  const VL = { tax: 'ภาษีรถ', compulsory: 'พ.ร.บ.', insurance: 'ประกันรถ' };
  (shared.vehicles || []).forEach((v) => Object.keys(VL).forEach((k) => {
    const d = v[k] && v[k].expiryDate;
    if (d && d <= addDays(today, 30)) add({ kind: 'vehicle', icon: '🚗', tab: 'vehicles', date: d, title: `${VL[k]} ${v.name}`, detail: 'หมดอายุ' });
  }));

  // บ้านเช่า: ค่าเช่าเดือนนี้ที่เลยวันครบแล้วยังไม่จ่าย (ไม่บอกยอด) + สัญญาใกล้หมด (60 วัน)
  const ym = today.slice(0, 7);
  (shared.properties || []).forEach((p) => {
    if (p.status === 'occupied' && p.rentDueDay) {
      const due = `${ym}-${String(p.rentDueDay).padStart(2, '0')}`;
      const paid = ((p.payments || {})[ym] || {}).paid;
      if (!paid && due <= today) add({ kind: 'rent', icon: '🏠', tab: 'realestate', date: due, title: `ค่าเช่ายังไม่เข้า: ${p.name}`, detail: `ครบทุกวันที่ ${p.rentDueDay}` });
    }
    if (p.contractEndDate && p.contractEndDate >= today && p.contractEndDate <= addDays(today, 60)) add({ kind: 'contract', icon: '📝', tab: 'realestate', date: p.contractEndDate, title: `ครบสัญญาเช่า: ${p.name}`, detail: p.tenantName || '' });
  });

  return tasks.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildIncome(personal, today) {
  const labels = { ...SOURCE_LABELS };
  (personal.customSourceList || []).forEach((s) => { if (s && s.id) labels[s.id] = s.label; });
  const ym = today.slice(0, 7);
  const day = today.slice(8, 10);
  const prev = new Date(`${ym}-01T00:00:00Z`); prev.setUTCMonth(prev.getUTCMonth() - 1);
  const pym = prev.toISOString().slice(0, 7);
  const list = (personal.contributions || []).filter((c) => c && c.source !== 'personal_withdraw' && Number(c.amount) > 0);
  const thisMonth = list.filter((c) => (c.date || '').startsWith(ym));
  const prevSame = list.filter((c) => (c.date || '').startsWith(pym) && (c.date || '').slice(8, 10) <= day);
  const sum = (arr) => arr.reduce((s, c) => s + Number(c.amount || 0), 0);
  const bySrc = {};
  thisMonth.forEach((c) => { const k = c.source || 'other'; bySrc[k] = (bySrc[k] || 0) + Number(c.amount || 0); });
  const total = sum(thisMonth);
  const prevTotal = sum(prevSame);
  const last = thisMonth.map((c) => c.date).sort().pop() || null;
  return {
    month: `${TH_MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`,
    total, count: thisMonth.length,
    bySource: Object.entries(bySrc).sort((a, b) => b[1] - a[1]).map(([id, amount]) => ({ id, label: labels[id] || id, amount, pct: total ? Math.round((amount / total) * 100) : 0 })),
    vsPrevSamePeriodPct: prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null,
    prevSamePeriodTotal: prevTotal,
    lastDate: last, lastDateText: last ? thDate(last) : null,
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = (n) => `฿${Math.round(n).toLocaleString('en-US')}`;

function renderHtml(data) {
  const t = data.tasks.slice(0, 6).map((x) => `<li><span class="i">${x.icon}</span><span class="b"><b>${esc(x.title)}</b><small>${esc([x.dateText, x.detail].filter(Boolean).join(' · '))}</small></span><span class="w${x.days <= 3 ? ' hot' : ''}">${esc(x.when)}</span></li>`).join('');
  const inc = data.income;
  const chg = inc.vsPrevSamePeriodPct === null ? '' : `<span class="chg">${inc.vsPrevSamePeriodPct >= 0 ? '+' : ''}${inc.vsPrevSamePeriodPct}% จากช่วงเดียวกันเดือนก่อน</span>`;
  const src = inc.bySource.map((s) => `<span>${esc(s.label)} ${baht(s.amount)}</span>`).join(' · ');
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>เป๋าตุง · วิดเจ็ต</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#F6F5F1;color:#1C2029;padding:14px}h2{font-size:15px;margin:0 0 8px}ul{list-style:none;margin:0 0 16px;padding:0}li{display:flex;gap:10px;align-items:center;background:#fff;border-radius:12px;padding:9px 11px;margin-bottom:6px}.i{font-size:18px}.b{flex:1;min-width:0}.b b{display:block;font-size:14px}.b small{color:#6B675E;font-size:12px}.w{font-size:12px;font-weight:700;color:#2E5266;white-space:nowrap}.w.hot{color:#8A4B0B}.tot{font-size:28px;font-weight:700}.chg{font-size:12px;color:#1F6B42;margin-left:6px}.src{font-size:12px;color:#4A4740;margin-top:4px}.ft{font-size:11px;color:#6B675E;margin-top:14px}</style></head><body>
<h2>ต้องจัดการ (${data.tasks.length})</h2><ul>${t || '<li><span class="b"><small>ไม่มีเรื่องใกล้ถึงกำหนด</small></span></li>'}</ul>
<h2>เงินเข้าเดือนนี้ · ${esc(inc.month)}</h2><div><span class="tot">${baht(inc.total)}</span>${chg}</div><div class="src">${src}</div><div class="src">${inc.count} รายการ${inc.lastDateText ? ` · ล่าสุด ${esc(inc.lastDateText)}` : ''}</div>
<div class="ft">อัปเดต ${esc(data.updatedText)} · <a href="${APP_URL}">เปิดแอป</a></div></body></html>`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const key = String((req.query && (req.query.k || req.query.key)) || '');
  if (key.length < 24) { res.status(404).json({ error: 'not found' }); return; }
  try {
    const db = getDb();
    let personal = null;
    for (const p of PERSONAL_PATHS) {
      const snap = await ref(db, p).get();
      const data = snap.exists ? snap.data() : null;
      if (data && safeEqual(data.widgetKey || '', key)) { personal = data; break; }
    }
    if (!personal) { res.status(404).json({ error: 'not found' }); return; }
    const sharedSnap = await ref(db, SHARED_PATH).get();
    const shared = sharedSnap.exists ? sharedSnap.data() : {};
    const today = bkkToday();
    const now = new Date(Date.now() + 7 * 3600 * 1000);
    const data = {
      app: 'เป๋าตุง Family', today, updatedAt: new Date().toISOString(),
      updatedText: `${thDate(today)} ${now.toISOString().slice(11, 16)} น.`,
      appUrl: APP_URL,
      tasks: buildTasks(shared, today).map((t) => ({ ...t, url: `${APP_URL}/?tab=${t.tab}` })),
      income: buildIncome(personal, today),
      links: { expense: `${APP_URL}/?quick=expense`, pets: `${APP_URL}/?tab=pets`, realestate: `${APP_URL}/?tab=realestate`, income: `${APP_URL}/?tab=savings` },
    };
    if (String(req.query.format || '') === 'html') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.status(200).send(renderHtml(data)); return; }
    res.status(200).json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
