// حذف خصومات يوم 2026-12-20 بتاعة وليد (المهام بتاعتها اتشالت) + الإشعارات اللي طلعت منها.
// بيشتغل مرة واحدة من GitHub Actions (workflow_dispatch) وبعدها الملف بيتشال.
//
// المطلوب: FIREBASE_SERVICE_ACCOUNT
// DRY_RUN=1 = يطبع اللي هيتحذف من غير ما يمسح.

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const DRY = process.env.DRY_RUN === '1';
const WORKER = 'FHG73g2NOINE04pBeN5D35QGEp62'; // وليد
const DAY = '2026-12-20';
const WEEK = '2026-12-17';

const saJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!saJson) {
  console.error('FIREBASE_SERVICE_ACCOUNT مش موجود');
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(saJson)) });
const db = getFirestore();

function fmt(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields || {})) out[k] = v.stringValue ?? v.integerValue ?? v.booleanValue ?? v.timestampValue ?? v.doubleValue ?? null;
  return out;
}

async function main() {
  const dedSnap = await db.collection('deductions').where('workerUid', '==', WORKER).where('dayId', '==', DAY).get();
  const taskIds = dedSnap.docs.map((d) => d.get('taskId')).filter(Boolean);
  console.log(`deductions for ${DAY}: ${dedSnap.size}`, JSON.stringify(dedSnap.docs.map((d) => ({ id: d.id, ...d.data() }))));

  for (const t of taskIds) {
    const tSnap = await db.doc(`tasks/${t}`).get();
    console.log(`task ${t} exists=${tSnap.exists}`);
  }

  const noteSnap = await db.collection('notifications').where('workerUid', '==', WORKER).where('type', '==', 'deduction').get();
  const notes = noteSnap.docs.filter((d) => taskIds.includes(d.get('taskId')));
  console.log(`notifications for those deductions: ${notes.length}`, JSON.stringify(notes.map((d) => ({ id: d.id, ...d.data() }))));

  if (DRY) {
    console.log('DRY_RUN=1 — no writes');
  } else {
    const batch = db.batch();
    dedSnap.docs.forEach((d) => batch.delete(d.ref));
    notes.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    console.log(`deleted: ${dedSnap.size} deduction(s), ${notes.length} notification(s)`);
  }

  const dedAfter = await db.collection('deductions').where('workerUid', '==', WORKER).where('weekStart', '==', WEEK).get();
  const advAfter = await db.collection('advances').where('workerUid', '==', WORKER).get();
  const wSnap = await db.doc(`workers/${WORKER}`).get();
  const w = wSnap.exists ? wSnap.data() : {};
  const dedTotal = dedAfter.docs.reduce((s, d) => s + Number(d.get('amount') || 0), 0);
  const advTotal = advAfter.docs.reduce((s, d) => s + Number(d.get('amount') || 0), 0);
  const base = Number(w.weeklyBasePay || 0);

  console.log(`worker=${w.name || WORKER} base=${base}`);
  console.log(`week ${WEEK}: deductions=${dedTotal} (${dedAfter.size} docs), advances=${advTotal} (${advAfter.size} docs)`);
  console.log(`remaining=${Math.max(0, base - dedTotal - advTotal)}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
