// حذف خصم واحد وإشعاره (المهمة اللي اتخصمت كانت اتضافت بعد ميعادها).
// بيتشغل مرة واحدة من GitHub Actions وبعدها بيتشال.

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const DRY = process.env.DRY_RUN === '1';
const WORKER = 'FHG73g2NOINE04pBeN5D35QGEp62';
const WEEK = '2026-12-17';
const DEDUCTION_ID = 'OS6AU2HLFaB33XLU9GOV';
const NOTIFICATION_ID = 'fUx2aAIZ7Hy6bt8Ydkuj';

const saJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!saJson) {
  console.error('FIREBASE_SERVICE_ACCOUNT مش موجود');
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(saJson)) });
const db = getFirestore();

async function main() {
  const ded = await db.doc(`deductions/${DEDUCTION_ID}`).get();
  const note = await db.doc(`notifications/${NOTIFICATION_ID}`).get();
  console.log(`deduction ${DEDUCTION_ID} exists=${ded.exists}`, JSON.stringify(ded.data() || {}));
  console.log(`notification ${NOTIFICATION_ID} exists=${note.exists}`, JSON.stringify(note.data() || {}));

  if (DRY) {
    console.log('DRY_RUN=1 — no writes');
  } else {
    const batch = db.batch();
    if (ded.exists) batch.delete(ded.ref);
    if (note.exists) batch.delete(note.ref);
    await batch.commit();
    console.log('deleted');
  }

  const dedAfter = await db.collection('deductions').where('workerUid', '==', WORKER).get();
  const advAfter = await db.collection('advances').where('workerUid', '==', WORKER).get();
  const noteAfter = await db.collection('notifications').where('workerUid', '==', WORKER).get();
  const w = (await db.doc(`workers/${WORKER}`).get()).data() || {};
  const dedTotal = dedAfter.docs.reduce((s, d) => s + Number(d.get('amount') || 0), 0);
  const advTotal = advAfter.docs.reduce((s, d) => s + Number(d.get('amount') || 0), 0);
  const base = Number(w.weeklyBasePay || 0);
  console.log(`worker=${w.name || WORKER} base=${base}`);
  console.log(`deductions left=${dedAfter.size} total=${dedTotal}; advances=${advAfter.size} total=${advTotal}; notifications=${noteAfter.size}`);
  console.log(`remaining=${Math.max(0, base - dedTotal - advTotal)}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
