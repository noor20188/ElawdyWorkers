// إشعار واتساب للمهمة الجديدة
// بيشتغل من GitHub Actions كل 5 دقايق: بيدور على المهام اللي لسه ما اتبعتش عنها رسالة
// ويبعت قالب new_task_notice للعامل، وبعدين يعلم على المهمة إنها اتبعتت.
//
// ليه كرون مش من التطبيق نفسه؟ لأن التطبيق صفحة ثابتة (static) وأي توكن جوّاه بيتقرا
// من المتصفح — يعني أي حد ياخده ويبعت من رقم الشركة. التوكن هنا بس، في GitHub Secrets.
//
// المطلوب في متغيرات البيئة:
//   FIREBASE_SERVICE_ACCOUNT  = مفتاح الخدمة JSON
//   WHATSAPP_TOKEN            = توكن System User (دائم)
//   WHATSAPP_PHONE_ID         = Phone number ID من ميتا
//   WHATSAPP_TASK_TEMPLATE    = اسم قالب المهمة الجديدة (افتراضي new_task_notice)
//   WHATSAPP_LANG             = لغة القالب (افتراضي ar)
//   DRY_RUN=1                 = يطبع من غير ما يبعت

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

const TZ = 'Africa/Cairo';
const DRY = process.env.DRY_RUN === '1';
const MAX_ATTEMPTS = 20;            // بعد كده بنسيب المهمة (مثلاً رقم غلط)
const RETRY_GAP_MS = 30 * 60 * 1000; // ما نعيدش المحاولة قبل ٣٠ دقيقة
const LOOKBACK_DAYS = 3;

const saJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!saJson) {
  // لسه السر ما اتحطش في الريبو - بنخرج بهدوء بدل ما نعمل فشل كل 5 دقايق
  console.log('FIREBASE_SERVICE_ACCOUNT مش موجود - التشغيل اتخطى');
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(saJson)) });
const db = getFirestore();

function normalizePhone(raw) {
  let p = String(raw || '').replace(/\D/g, '');
  if (!p) return '';
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('0')) p = '20' + p.slice(1);
  if (p.length === 10 && p.startsWith('1')) p = '20' + p;
  return p;
}

function dueLabel(ms) {
  if (!ms) return '٩ بالليل';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      timeZone: TZ, hour: 'numeric', minute: '2-digit'
    }).format(new Date(ms));
  } catch (e) {
    return '٩ بالليل';
  }
}

async function sendTemplate(to, name, params) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const template = process.env.WHATSAPP_TASK_TEMPLATE || 'new_task_notice';
  const lang = process.env.WHATSAPP_LANG || 'ar';
  if (!token || !phoneId) return { sent: false, reason: 'not-configured' };

  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: lang },
      components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t) })) }]
    }
  };

  if (DRY) {
    console.log('[dry] whatsapp ->', to, template, JSON.stringify(params));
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
      return { sent: false, reason: `http-${res.status}`, error: json?.error?.message || '' };
    }
    console.log('whatsapp ok ->', to, json?.messages?.[0]?.id || '');
    return { sent: true, id: json?.messages?.[0]?.id };
  } catch (e) {
    console.error('whatsapp exception', e.message);
    return { sent: false, reason: e.message };
  }
}

async function main() {
  // لو الإعدادات لسه ما وصلتش (توكن أو رقم)، بنخرج من غير ما نلمس أي مهمة
  // عشان المحاولات ما تتحرقش قبل ما الرقم يبقى جاهز.
  if (!DRY && (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_ID)) {
    console.log('whatsapp not configured yet - skipping run');
    return;
  }

  const since = Date.now() - LOOKBACK_DAYS * 24 * 3600 * 1000;
  const now = Date.now();
  // استعلام بسيط على حقل واحد عشان ما يحتاجش فهرس مركب في Firestore
  const snap = await db.collection('tasks').where('status', '==', 'open').get();

  const pending = [];
  snap.forEach((doc) => {
    const v = doc.data();
    if (v.waNotified === true) return;
    const createdMs = v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0;
    if (createdMs && createdMs < since) return;
    if (Number(v.waAttempts || 0) >= MAX_ATTEMPTS) return;
    const lastMs = v.waLastAttemptAt && v.waLastAttemptAt.toMillis ? v.waLastAttemptAt.toMillis() : 0;
    if (lastMs && now - lastMs < RETRY_GAP_MS) return; // لسه بدري على المحاولة الجاية
    pending.push({ id: doc.id, ...v });
  });

  console.log(`pending=${pending.length} of open=${snap.size}`);
  if (!pending.length) return;

  for (const t of pending) {
    const wSnap = await db.doc(`workers/${t.workerUid}`).get();
    const w = wSnap.exists ? wSnap.data() : {};
    const to = normalizePhone(w.phone);
    if (!to) {
      console.log(`task=${t.id} worker=${t.workerUid} no-phone`);
      if (!DRY) await db.doc(`tasks/${t.id}`).update({ waNotified: true, waSkipped: 'no-phone' });
      continue;
    }

    const dueMs = t.dueAt && t.dueAt.toMillis ? t.dueAt.toMillis() : Number(t.dueAt || 0);
    const r = await sendTemplate(to, w.name, [w.name || '', t.title || 'مهمة', dueLabel(dueMs)]);

    if (DRY) continue;
    if (r.sent) {
      await db.doc(`tasks/${t.id}`).update({
        waNotified: true,
        waSentAt: Timestamp.fromMillis(Date.now()),
        waMessageId: r.id || ''
      });
    } else {
      await db.doc(`tasks/${t.id}`).update({
        waAttempts: FieldValue.increment(1),
        waLastAttemptAt: Timestamp.fromMillis(Date.now()),
        waLastError: String(r.reason || '')
      });
    }
    console.log(`task=${t.id} worker=${w.name || t.workerUid} whatsapp=${r.sent ? 'sent' : r.reason}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
