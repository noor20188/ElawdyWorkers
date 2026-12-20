// إغلاق اليوم: المهام اللي عدّى ميعادها وما خلصتش بتتسجل عليها خصم + إشعار + واتساب
// بيشتغل من GitHub Actions كل 10 دقايق في نافذة 9 بالليل بتوقيت القاهرة (شتاء وصيف).
//
// المطلوب في متغيرات البيئة:
//   FIREBASE_SERVICE_ACCOUNT  = محتوى ملف مفتاح الخدمة JSON من Firebase Console
//   WHATSAPP_TOKEN            = توكن WhatsApp Cloud API (اختياري)
//   WHATSAPP_PHONE_ID         = رقم الواتساب في ميتا (اختياري)
//   WHATSAPP_TEMPLATE         = اسم القالب المعتمد (افتراضي deduction_notice)
//   WHATSAPP_LANG             = لغة القالب (افتراضي ar)
//   DRY_RUN=1                 = يطبع اللي هيتعمل من غير ما يكتب حاجة

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

const TZ = 'Africa/Cairo';
const DUE_LABEL = '٩ بالليل';
const DRY = process.env.DRY_RUN === '1';

const saJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!saJson) {
  console.error('FIREBASE_SERVICE_ACCOUNT مش موجود');
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(saJson)) });
const db = getFirestore();

/* ---------- تواريخ بتوقيت القاهرة ---------- */
function cairoNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return new Date(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
}
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dayId = (d = new Date()) => ymd(cairoNow(d));
function weekStart(d = new Date()) {
  const c = cairoNow(d);
  c.setDate(c.getDate() - ((c.getDay() - 4 + 7) % 7));
  return ymd(c);
}

/* ---------- واتساب ---------- */
function normalizePhone(raw) {
  let p = String(raw || '').replace(/\D/g, '');
  if (!p) return '';
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('0')) p = '20' + p.slice(1);       // 01012345678 -> 201012345678
  if (p.length === 10 && p.startsWith('1')) p = '20' + p;
  return p;
}

async function sendWhatsApp(worker, group, dayLabel) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const template = process.env.WHATSAPP_TEMPLATE || 'deduction_notice';
  const lang = process.env.WHATSAPP_LANG || 'ar';
  const to = normalizePhone(worker.phone);
  if (!token || !phoneId || !to) return { sent: false, reason: 'not-configured' };

  const tasksText = group.tasks.map((t) => `• ${t.title}`).join('\n');
  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: lang },
      components: [{
        type: 'body',
        parameters: [
          { type: 'text', text: String(worker.name || '') },
          { type: 'text', text: String(group.total) },
          { type: 'text', text: tasksText }
        ]
      }]
    }
  };

  if (DRY) {
    console.log('[dry] whatsapp ->', to, JSON.stringify(body.template.components[0].parameters));
    return { sent: false, reason: 'dry-run' };
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('whatsapp error', res.status, JSON.stringify(json));
      return { sent: false, reason: `http-${res.status}` };
    }
    console.log('whatsapp ok ->', to, json?.messages?.[0]?.id || '');
    return { sent: true, id: json?.messages?.[0]?.id };
  } catch (e) {
    console.error('whatsapp exception', e.message);
    return { sent: false, reason: e.message };
  }
}

/* ---------- الشغل ---------- */
async function main() {
  const now = new Date();
  const nowMs = now.getTime();
  const today = dayId(now);
  const wk = weekStart(now);

  const openSnap = await db.collection('tasks').where('status', '==', 'open').get();
  const overdue = [];
  openSnap.forEach((doc) => {
    const v = doc.data();
    const ms = v.dueAt && v.dueAt.toMillis ? v.dueAt.toMillis() : Number(v.dueAt || 0);
    if (ms && ms <= nowMs) overdue.push({ id: doc.id, ...v, dueMs: ms });
  });

  console.log(`[${today}] open=${openSnap.size} overdue=${overdue.length}`);

  if (!overdue.length) {
    if (!DRY) {
      await db.doc(`dayClose/${today}`).set({
        lastRunAt: Timestamp.fromMillis(nowMs), runs: FieldValue.increment(1), overdueTotal: FieldValue.increment(0)
      }, { merge: true });
    }
    return;
  }

  const perWorker = new Map();
  const batch = db.batch();
  let total = 0;

  for (const t of overdue) {
    const amount = Number(t.deduction || 0);
    total += amount;

    if (!DRY) {
      batch.update(db.doc(`tasks/${t.id}`), {
        status: 'missed',
        missedAt: Timestamp.fromMillis(nowMs),
        appliedDeduction: amount
      });

      const dedRef = db.collection('deductions').doc();
      batch.set(dedRef, {
        workerUid: t.workerUid,
        taskId: t.id,
        taskTitle: t.title || 'مهمة',
        amount,
        dayId: today,
        weekStart: wk,
        createdAt: Timestamp.fromMillis(nowMs),
        notified: false
      });

      const nRef = db.collection('notifications').doc();
      batch.set(nRef, {
        workerUid: t.workerUid,
        type: 'deduction',
        title: `تم خصم ${amount} ج.م`,
        body: `بسبب عدم إكمال مهمة «${t.title || 'مهمة'}» قبل ${DUE_LABEL}.`,
        read: false,
        taskId: t.id,
        amount,
        createdAt: Timestamp.fromMillis(nowMs)
      });
    }

    const g = perWorker.get(t.workerUid) || { tasks: [], total: 0 };
    g.tasks.push({ id: t.id, title: t.title, amount });
    g.total += amount;
    perWorker.set(t.workerUid, g);
  }

  if (!DRY) {
    await batch.commit();
    await db.doc(`dayClose/${today}`).set({
      lastRunAt: Timestamp.fromMillis(nowMs),
      runs: FieldValue.increment(1),
      overdueTotal: FieldValue.increment(overdue.length),
      deductedTotal: FieldValue.increment(total)
    }, { merge: true });
  }

  // رسالة واتساب لكل عامل اتخصم منه حاجة النهاردة (رسالة واحدة مجمعة)
  for (const [uid, g] of perWorker) {
    const snap = await db.doc(`workers/${uid}`).get();
    const worker = snap.exists ? snap.data() : {};
    const r = await sendWhatsApp(worker, g, today);
    console.log(`worker=${worker.name || uid} total=${g.total} whatsapp=${r.sent ? 'sent' : r.reason}`);
  }

  console.log(`[${today}] done: ${overdue.length} task(s), ${total} EGP, ${perWorker.size} worker(s)`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
