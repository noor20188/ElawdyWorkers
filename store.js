// طبقة البيانات: وضع تجريبي (على الجهاز) + وضع حقيقي (Firebase)
import { firebaseConfig, IS_CONFIGURED, WORKER_EMAIL_DOMAIN } from './firebase-config.js?v=37';
import { dayId, weekStartId, cairoNow, p2, ymd } from './util.js?v=37';

const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo') || !IS_CONFIGURED;
export const DEMO_AS = params.get('as'); // للعرض السريع: walid / admin

const AUTH_ERRORS = {
  'auth/invalid-email': 'اسم المستخدم أو كلمة السر غلط',
  'auth/user-not-found': 'مفيش حساب بالاسم ده',
  'auth/wrong-password': 'كلمة السر غلط',
  'auth/invalid-credential': 'اسم المستخدم أو كلمة السر غلط',
  'auth/too-many-requests': 'محاولات كتير، استنى شوية وجرب تاني',
  'auth/email-already-in-use': 'اسم المستخدم ده متعمل قبل كده — لو ده حسابه، فعّله بالكود من «تفعيل عامل بكود الحساب»',
  'auth/weak-password': 'كلمة السر لازم 6 حروف أو أرقام على الأقل',
  'auth/network-request-failed': 'النت واقع، جرب تاني',
  'auth/popup-closed-by-user': 'اتقفلت نافذة جوجل قبل ما تخلص',
  'auth/operation-not-allowed': 'الدخول ده مش مفعّل في إعدادات Firebase',
  'auth/unauthorized-domain': 'اللينك ده مش مضاف في نطاقات Firebase المسموحة'
};

export function authError(e) {
  const code = e && e.code ? e.code : '';
  return AUTH_ERRORS[code] || (e && e.message ? e.message : 'حصل خطأ، جرب تاني');
}

/* =========================================================
   الوضع التجريبي — بيانات محفوظة على الجهاز
   ========================================================= */

const DKEY = 'elawdy_workers_demo_v1';
const SKEY = 'elawdy_workers_demo_session_v1';
const listeners = new Set();

// تسجيلات النواقص في الوضع التجريبي بتتحفظ في الذاكرة بس (مش في localStorage)
const demoAudio = new Map();
const demoVoice = new Map();
const demoVoicePhoto = new Map();

async function blobToB64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let out = '';
  const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) {
    out += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
  }
  return btoa(out);
}

function b64ToBlob(b64, mime) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime || 'audio/webm' });
}

function nowMs() { return Date.now(); }
function at21(daysFromToday = 0) {
  const c = cairoNow();
  c.setDate(c.getDate() + daysFromToday);
  c.setHours(21, 0, 0, 0);
  return c.getTime();
}

function seed() {
  const t = nowMs();
  const workers = [
    { uid: 'w-walid', name: 'وليد', username: 'walid', phone: '201003545676', weeklyBasePay: 1700, active: true, createdAt: t },
    { uid: 'w-moustafa', name: 'مصطفى', username: 'moustafa', phone: '201000000002', weeklyBasePay: 1400, active: true, createdAt: t },
    { uid: 'w-islam', name: 'إسلام', username: 'islam', phone: '201000000003', weeklyBasePay: 1300, active: true, createdAt: t }
  ];
  const tasks = [
    { id: 't1', workerUid: 'w-walid', title: 'قص 200 متر مشمع شفاف', deduction: 50, dueAt: at21(0), status: 'open', doneAt: null, createdAt: t },
    { id: 't2', workerUid: 'w-walid', title: 'تركيب سوستة على 150 شنطة', deduction: 75, dueAt: at21(0), status: 'done', doneAt: t - 3600e3, createdAt: t },
    { id: 't3', workerUid: 'w-walid', title: 'تجهيز طلب عم عبد الله للتسليم', deduction: 50, dueAt: at21(0), status: 'open', doneAt: null, createdAt: t },
    { id: 't4', workerUid: 'w-walid', title: 'تقفيل جرار 1000 جرار', deduction: 60, dueAt: at21(-1), status: 'missed', doneAt: null, createdAt: t - 86400e3 },
    { id: 't5', workerUid: 'w-moustafa', title: 'لحام 40 شنطة', deduction: 50, dueAt: at21(0), status: 'open', doneAt: null, createdAt: t },
    { id: 't6', workerUid: 'w-islam', title: 'ترتيب المخزن', deduction: 40, dueAt: at21(0), status: 'done', doneAt: t - 7200e3, createdAt: t }
  ];
  const deductions = [
    {
      id: 'd1', workerUid: 'w-walid', taskId: 't4', taskTitle: 'تقفيل جرار 1000 جرار', amount: 60,
      dayId: dayId(new Date(t - 86400e3)), weekStart: weekStartId(new Date(t - 86400e3)), createdAt: t - 86400e3, notified: true
    },
    {
      id: 'd2', workerUid: 'w-moustafa', taskId: 't0', taskTitle: 'تسليم طلب المعرض', amount: 50,
      dayId: dayId(new Date(t - 2 * 86400e3)), weekStart: weekStartId(new Date(t - 2 * 86400e3)), createdAt: t - 2 * 86400e3, notified: true
    }
  ];
  const notifications = [
    {
      id: 'n1', workerUid: 'w-walid', type: 'deduction',
      title: 'تم خصم 60 ج.م',
      body: 'بسبب عدم إكمال مهمة «تقفيل جرار 1000 جرار» قبل الساعة 9 بالليل.',
      read: false, createdAt: t - 86400e3
    },
    {
      id: 'n2', workerUid: 'w-walid', type: 'task',
      title: 'عندك 2 مهام النهاردة',
      body: 'آخر ميعاد 9 بالليل. علّم على اللي خلصته.',
      read: false, createdAt: t - 3600e3
    }
  ];
  const advances = [
    {
      id: 'a1', workerUid: 'w-walid', amount: 200, dayId: dayId(new Date(t - 2 * 86400e3)),
      weekStart: weekStartId(new Date(t - 2 * 86400e3)), note: 'سلفة نص الأسبوع', createdAt: t - 2 * 86400e3
    }
  ];
  return { workers, tasks, deductions, notifications, advances, settings: { dueTime: '21:00', defaultDeduction: 50 } };
}

function loadDemo() {
  try {
    const raw = localStorage.getItem(DKEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.advances) parsed.advances = [];
      return parsed;
    }
  } catch (e) { /* ignore */ }
  const s = seed();
  saveDemo(s);
  return s;
}

let demoState = null;
function state() { if (!demoState) demoState = loadDemo(); return demoState; }
function saveDemo(s) {
  demoState = s;
  try { localStorage.setItem(DKEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
}
function emit() { for (const fn of [...listeners]) { try { fn(); } catch (e) { console.error(e); } } }
function subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); }
function uid(prefix) { return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`; }

function demoSession() {
  try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; }
}
function setDemoSession(s) {
  if (s) localStorage.setItem(SKEY, JSON.stringify(s));
  else localStorage.removeItem(SKEY);
}

const demoAuthListeners = new Set();
function demoAuthProfile() {
  const s = demoSession();
  if (!s) return null;
  if (s.role === 'admin') return { uid: 'admin', role: 'admin', name: 'صاحب المصنع' };
  const w = state().workers.find((x) => x.uid === s.uid);
  if (!w) return null;
  return { uid: w.uid, role: 'worker', name: w.name, username: w.username, phone: w.phone, weeklyBasePay: w.weeklyBasePay || 0 };
}

const demo = {
  mode: 'demo',
  async init() {
    if (DEMO_AS === 'admin') setDemoSession({ role: 'admin' });
    if (DEMO_AS && DEMO_AS !== 'admin') {
      const w = state().workers.find((x) => x.username === DEMO_AS);
      if (w) setDemoSession({ role: 'worker', uid: w.uid });
    }
  },
  onAuth(cb) {
    demoAuthListeners.add(cb);
    cb(demoAuthProfile());
    return () => demoAuthListeners.delete(cb);
  },
  current() { return demoAuthProfile(); },
  async loginWorker(username, password) {
    const u = String(username || '').trim().toLowerCase();
    const w = state().workers.find((x) => x.username.toLowerCase() === u);
    if (!w) throw new Error('مفيش عامل بالاسم ده');
    if (String(password) !== '1234') throw new Error('كلمة السر غلط (في العرض التجريبي: 1234)');
    setDemoSession({ role: 'worker', uid: w.uid });
    for (const cb of demoAuthListeners) cb(demoAuthProfile());
    return demoAuthProfile();
  },
  async loginAdminPassword(username, password) {
    const { authMod, auth } = this._fb;
    const email = `${String(username).trim().toLowerCase()}@${WORKER_EMAIL_DOMAIN}`;
    await authMod.signInWithEmailAndPassword(auth, email, password);
  },

  async loginAdmin() {
    setDemoSession({ role: 'admin' });
    for (const cb of demoAuthListeners) cb(demoAuthProfile());
    return demoAuthProfile();
  },
  async logout() {
    setDemoSession(null);
    for (const cb of demoAuthListeners) cb(null);
  },
  async createWorker({ name, username, password, phone, weeklyBasePay }) {
    const s = state();
    const u = String(username).trim().toLowerCase();
    if (s.workers.some((w) => w.username.toLowerCase() === u)) throw new Error('اسم المستخدم ده متاخد');
    if (String(password || '').length < 4) throw new Error('كلمة السر لازم 4 حروف على الأقل');
    s.workers.push({
      uid: uid('w'), name: String(name).trim(), username: u, phone: String(phone || '').replace(/\D/g, ''),
      weeklyBasePay: Number(weeklyBasePay || 0), active: true, createdAt: nowMs()
    });
    saveDemo(s); emit();
  },
  async updateWorker(wid, patch) {
    const s = state();
    const w = s.workers.find((x) => x.uid === wid);
    if (w) Object.assign(w, patch);
    saveDemo(s); emit();
  },
  async removeWorker(wid) {
    const s = state();
    s.workers = s.workers.filter((w) => w.uid !== wid);
    s.tasks = s.tasks.filter((t) => t.workerUid !== wid);
    s.deductions = s.deductions.filter((d) => d.workerUid !== wid);
    s.advances = (s.advances || []).filter((a) => a.workerUid !== wid);
    s.notifications = s.notifications.filter((n) => n.workerUid !== wid);
    saveDemo(s); emit();
  },
  watchWorkers(cb) {
    const run = () => cb(state().workers.slice().sort((a, b) => a.name.localeCompare(b.name, 'ar')));
    run();
    return subscribe(run);
  },
  watchTasks(workerUid, cb) {
    const run = () => {
      const list = state().tasks
        .filter((t) => !workerUid || t.workerUid === workerUid)
        .slice().sort((a, b) => b.dueAt - a.dueAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  async createTask({ workerUid, title, deduction, dueAt }) {
    const s = state();
    s.tasks.push({
      id: uid('t'), workerUid, title: String(title).trim(), deduction: Number(deduction || 0),
      dueAt: Number(dueAt), status: 'open', doneAt: null, createdAt: nowMs()
    });
    saveDemo(s); emit();
  },
  async setTaskStatus(taskId, status) {
    const s = state();
    const t = s.tasks.find((x) => x.id === taskId);
    if (!t) return;
    t.status = status;
    t.doneAt = status === 'done' ? nowMs() : null;
    saveDemo(s); emit();
  },
  async removeTask(taskId) {
    const s = state();
    s.tasks = s.tasks.filter((t) => t.id !== taskId);
    saveDemo(s); emit();
  },
  watchDeductions(workerUid, cb) {
    const run = () => {
      const list = state().deductions
        .filter((d) => !workerUid || d.workerUid === workerUid)
        .slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  watchAdvances(workerUid, cb) {
    const run = () => {
      const list = (state().advances || [])
        .filter((a) => !workerUid || a.workerUid === workerUid)
        .slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  async createAdvance({ workerUid, amount, dayId: dId, weekStart, note }) {
    const s = state();
    if (!s.advances) s.advances = [];
    s.advances.push({
      id: uid('a'), workerUid, amount: Number(amount || 0), dayId: dId, weekStart,
      note: String(note || ''), createdAt: nowMs()
    });
    saveDemo(s); emit();
  },
  async removeAdvance(id) {
    const s = state();
    s.advances = (s.advances || []).filter((a) => a.id !== id);
    saveDemo(s); emit();
  },
  watchNotifications(workerUid, cb) {
    const run = () => {
      const list = state().notifications
        .filter((n) => !workerUid || n.workerUid === workerUid)
        .slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  async markNotificationRead(id) {
    const s = state();
    const n = s.notifications.find((x) => x.id === id);
    if (n) n.read = true;
    saveDemo(s); emit();
  },
  async markAllRead(workerUid) {
    const s = state();
    s.notifications.forEach((n) => { if (n.workerUid === workerUid) n.read = true; });
    saveDemo(s); emit();
  },
  async createShortage({ text, mime, durationMs, blob }) {
    const s = state();
    if (!s.shortages) s.shortages = [];
    const p = demoAuthProfile();
    const id = uid('sh');
    s.shortages.push({
      id, workerUid: p.uid, workerName: p.name || '', text: String(text || '').trim(),
      mime: mime || 'audio/webm', durationMs: Number(durationMs || 0), status: 'open', createdAt: nowMs()
    });
    if (blob) demoAudio.set(id, blob);
    saveDemo(s); emit();
    return id;
  },
  async getShortageAudio(sh) { return demoAudio.get(sh.id) || null; },
  async setShortageStatus(id, status) {
    const s = state();
    const x = (s.shortages || []).find((y) => y.id === id);
    if (x) { x.status = status; x.doneAt = status === 'done' ? nowMs() : null; }
    saveDemo(s); emit();
  },
  async removeShortage(id) {
    const s = state();
    s.shortages = (s.shortages || []).filter((y) => y.id !== id);
    demoAudio.delete(id);
    saveDemo(s); emit();
  },
  watchShortages(workerUid, cb) {
    const run = () => {
      const list = (state().shortages || [])
        .filter((x) => !workerUid || x.workerUid === workerUid)
        .slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  watchStockIn(cb) {
    const run = () => {
      const list = (state().stockIn || []).slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  async createStockIn({ supplier, item, qty, unit }) {
    const s = state();
    const p = demoAuthProfile() || {};
    s.stockIn = s.stockIn || [];
    s.stockIn.push({
      id: uid('si'), supplier: String(supplier).trim(), item: String(item).trim(),
      qty: Number(qty), unit, workerUid: p.uid || '', workerName: p.name || '',
      createdAt: nowMs()
    });
    saveDemo(s); emit();
  },
  async removeStockIn(id) {
    const s = state();
    s.stockIn = (s.stockIn || []).filter((x) => x.id !== id);
    saveDemo(s); emit();
  },
  watchStockVoice(cb) {
    const run = () => {
      const list = (state().stockVoice || []).slice().sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    run();
    return subscribe(run);
  },
  async createStockVoice({ supplier, note, mime, durationMs, blob, photo }) {
    const s = state();
    const p = demoAuthProfile() || {};
    s.stockVoice = s.stockVoice || [];
    const id = uid('sv');
    s.stockVoice.push({
      id, supplier: String(supplier || '').trim(), workerUid: p.uid || '', workerName: p.name || '', note: String(note || '').trim(),
      mime: mime || 'audio/webm', durationMs: Number(durationMs || 0), chunks: 1,
      size: blob && blob.size ? blob.size : 0,
      photoChunks: photo && photo.size ? 1 : 0, photoSize: photo && photo.size ? photo.size : 0,
      photoMime: photo && photo.size ? (photo.type || 'image/jpeg') : '',
      createdAt: nowMs()
    });
    if (blob) demoVoice.set(id, blob);
    if (photo && photo.size) demoVoicePhoto.set(id, photo);
    saveDemo(s); emit();
    return id;
  },
  async getStockVoiceAudio(entry) { return demoVoice.get(entry.id) || null; },
  async getStockVoicePhoto(entry) { return demoVoicePhoto.get(entry.id) || null; },
  async removeStockVoice(id) {
    const s = state();
    s.stockVoice = (s.stockVoice || []).filter((x) => x.id !== id);
    demoVoice.delete(id);
    demoVoicePhoto.delete(id);
    saveDemo(s); emit();
  },
  async loadSettings() { return state().settings; },
  async saveSettings(patch) { const s = state(); Object.assign(s.settings, patch); saveDemo(s); emit(); }
};

/* =========================================================
   الوضع الحقيقي — Firebase
   ========================================================= */

const live = {
  mode: 'firebase',
  _fb: null,
  _profile: null,

  async init() {
    const [appMod, authMod, fsMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
    ]);
    const app = appMod.initializeApp(firebaseConfig);
    this._fb = { app, appMod, authMod, fsMod, auth: authMod.getAuth(app), db: fsMod.getFirestore(app) };
  },

  _d(path, id) { const { db, fsMod } = this._fb; return fsMod.doc(db, path, id); },
  _c(path) { const { db, fsMod } = this._fb; return fsMod.collection(db, path); },

  async _profileFor(user) {
    const { fsMod } = this._fb;
    if (!user) return null;
    const adminSnap = await fsMod.getDoc(this._d('admins', user.uid));
    if (adminSnap.exists()) {
      return { uid: user.uid, role: 'admin', name: 'صاحب المصنع', email: user.email || '' };
    }
    const wSnap = await fsMod.getDoc(this._d('workers', user.uid));
    if (wSnap.exists()) {
      const d = wSnap.data();
      return {
        uid: user.uid, role: 'worker', name: d.name || 'عامل', username: d.username || '',
        phone: d.phone || '', weeklyBasePay: Number(d.weeklyBasePay || 0),
        ownerUid: d.ownerUid || ''
      };
    }
    return { uid: user.uid, role: 'unknown', email: user.email || '' };
  },

  onAuth(cb) {
    const { authMod, auth } = this._fb;
    return authMod.onAuthStateChanged(auth, async (user) => {
      if (!user) { this._profile = null; cb(null); return; }
      try {
        this._profile = await this._profileFor(user);
      } catch (e) {
        console.error(e);
        this._profile = { uid: user.uid, role: 'unknown', email: user.email || '', error: e.message };
      }
      cb(this._profile);
    });
  },

  current() { return this._profile; },

  async loginWorker(username, password) {
    const { authMod, auth } = this._fb;
    const email = `${String(username).trim().toLowerCase()}@${WORKER_EMAIL_DOMAIN}`;
    await authMod.signInWithEmailAndPassword(auth, email, password);
  },

  async loginAdminPassword(username, password) {
    const { authMod, auth } = this._fb;
    const email = `${String(username).trim().toLowerCase()}@${WORKER_EMAIL_DOMAIN}`;
    await authMod.signInWithEmailAndPassword(auth, email, password);
  },

  async loginAdmin() {
    const { authMod, auth } = this._fb;
    const provider = new authMod.GoogleAuthProvider();
    await authMod.signInWithPopup(auth, provider);
  },

  async logout() {
    const { authMod, auth } = this._fb;
    await authMod.signOut(auth);
  },

  async createWorker({ name, username, password, phone, weeklyBasePay }) {
    const { appMod, authMod, fsMod } = this._fb;
    const email = `${String(username).trim().toLowerCase()}@${WORKER_EMAIL_DOMAIN}`;
    const secName = `create-${Date.now()}`;
    const secApp = appMod.initializeApp(firebaseConfig, secName);
    let uid;
    try {
      const secAuth = authMod.getAuth(secApp);
      const cred = await authMod.createUserWithEmailAndPassword(secAuth, email, password);
      uid = cred.user.uid;
      await authMod.signOut(secAuth);
    } finally {
      try { await appMod.deleteApp(secApp); } catch (e) { /* ignore */ }
    }
    await fsMod.setDoc(this._d('workers', uid), {
      name: String(name).trim(),
      username: String(username).trim().toLowerCase(),
      phone: String(phone || '').replace(/\D/g, ''),
      weeklyBasePay: Number(weeklyBasePay || 0),
      active: true,
      role: 'worker',
      ownerUid: (this._profile && this._profile.uid) || '',
      createdAt: fsMod.serverTimestamp()
    });
    return uid;
  },

  // تفعيل عامل عنده حساب بالفعل: صاحب المصنع بيدخل كود الحساب (uid) اللي ظاهر للعامل
  async activateWorker({ uid, name, username, phone, weeklyBasePay }) {
    const { fsMod } = this._fb;
    const id = String(uid || '').trim();
    if (!id) throw new Error('حط كود الحساب الأول');
    const patch = {
      name: String(name || '').trim() || 'عامل',
      active: true,
      role: 'worker',
      ownerUid: (this._profile && this._profile.uid) || '',
      activatedAt: fsMod.serverTimestamp()
    };
    // ما نمسحش بيانات موجودة لو الخانة سيبتها فاضية
    const uname = String(username || '').trim().toLowerCase();
    if (uname) patch.username = uname;
    const ph = String(phone || '').replace(/\D/g, '');
    if (ph) patch.phone = ph;
    if (Number(weeklyBasePay || 0) > 0) patch.weeklyBasePay = Number(weeklyBasePay);
    await fsMod.setDoc(this._d('workers', id), patch, { merge: true });
    return id;
  },

  async updateWorker(wid, patch) {
    const { fsMod } = this._fb;
    await fsMod.updateDoc(this._d('workers', wid), patch);
  },

  async removeWorker(wid) {
    const { fsMod } = this._fb;
    await fsMod.deleteDoc(this._d('workers', wid));
  },

  // ---------- النواقص ----------
  async createShortage({ text, mime, durationMs, blob }) {
    const { fsMod } = this._fb;
    const p = this._profile || {};
    const ref = fsMod.doc(this._c('shortages'));

    // نقسم التسجيل الأول عشان المستند يتكتب مرة واحدة بعدد الأجزاء
    let parts = [];
    if (blob && blob.size) {
      const b64 = await blobToB64(blob);
      const CH = 300000;
      for (let i = 0; i < b64.length; i += CH) parts.push(b64.slice(i, i + CH));
    }

    await fsMod.setDoc(ref, {
      workerUid: p.uid,
      workerName: p.name || '',
      text: String(text || '').trim(),
      mime: mime || 'audio/webm',
      durationMs: Number(durationMs || 0),
      status: 'open',
      chunks: parts.length,
      size: blob && blob.size ? blob.size : 0,
      createdAt: fsMod.serverTimestamp()
    });

    for (let i = 0; i < parts.length; i++) {
      await fsMod.setDoc(fsMod.doc(this._c(`shortages/${ref.id}/audio`)), { b64: parts[i], i });
    }
    return ref.id;
  },

  async getShortageAudio(sh) {
    const { fsMod } = this._fb;
    if (!sh || !sh.chunks) return null;
    const snap = await fsMod.getDocs(this._c(`shortages/${sh.id}/audio`));
    const parts = snap.docs.map((d) => d.data()).sort((a, b) => (a.i || 0) - (b.i || 0)).map((d) => d.b64);
    return b64ToBlob(parts.join(''), sh.mime);
  },

  async setShortageStatus(id, status) {
    const { fsMod } = this._fb;
    await fsMod.updateDoc(this._d('shortages', id), {
      status,
      doneAt: status === 'done' ? fsMod.serverTimestamp() : null
    });
  },

  async removeShortage(id) {
    const { fsMod } = this._fb;
    // نمسح الأجزاء الأول وبعدين المستند
    try {
      const snap = await fsMod.getDocs(this._c(`shortages/${id}/audio`));
      for (const d of snap.docs) await fsMod.deleteDoc(d.ref);
    } catch (e) { /* لو الأجزاء اتشالت خلاص */ }
    await fsMod.deleteDoc(this._d('shortages', id));
  },

  watchShortages(workerUid, cb) {
    const { fsMod } = this._fb;
    const base = workerUid
      ? fsMod.query(this._c('shortages'), fsMod.where('workerUid', '==', workerUid))
      : this._c('shortages');
    return fsMod.onSnapshot(base, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0)
          - (a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0));
      cb(list);
    }, (e) => console.error('shortages', e));
  },

  watchWorkers(cb) {
    const { fsMod } = this._fb;
    return fsMod.onSnapshot(this._c('workers'), (snap) => {
      const list = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
      cb(list);
    }, (e) => console.error('workers', e));
  },

  watchTasks(workerUid, cb) {
    const { fsMod, db } = this._fb;
    const base = workerUid
      ? fsMod.query(this._c('tasks'), fsMod.where('workerUid', '==', workerUid))
      : this._c('tasks');
    return fsMod.onSnapshot(base, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, workerUid: v.workerUid, title: v.title, deduction: Number(v.deduction || 0),
          dueAt: v.dueAt && v.dueAt.toMillis ? v.dueAt.toMillis() : Number(v.dueAt || 0),
          status: v.status || 'open',
          doneAt: v.doneAt && v.doneAt.toMillis ? v.doneAt.toMillis() : (v.doneAt || null),
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0,
          missedAt: v.missedAt && v.missedAt.toMillis ? v.missedAt.toMillis() : (v.missedAt || null),
          appliedDeduction: Number(v.appliedDeduction || 0)
        };
      }).sort((a, b) => b.dueAt - a.dueAt);
      cb(list);
    }, (e) => console.error('tasks', e));
  },

  async createTask({ workerUid, title, deduction, dueAt }) {
    const { fsMod } = this._fb;
    await fsMod.addDoc(this._c('tasks'), {
      workerUid, title: String(title).trim(), deduction: Number(deduction || 0),
      dueAt: fsMod.Timestamp.fromMillis(Number(dueAt)),
      status: 'open', doneAt: null, createdAt: fsMod.serverTimestamp()
    });
  },

  async setTaskStatus(taskId, status) {
    const { fsMod } = this._fb;
    await fsMod.updateDoc(this._d('tasks', taskId), {
      status,
      doneAt: status === 'done' ? fsMod.Timestamp.fromMillis(Date.now()) : null
    });
  },

  async removeTask(taskId) {
    const { fsMod } = this._fb;
    await fsMod.deleteDoc(this._d('tasks', taskId));
  },

  watchDeductions(workerUid, cb) {
    const { fsMod } = this._fb;
    const base = workerUid
      ? fsMod.query(this._c('deductions'), fsMod.where('workerUid', '==', workerUid))
      : this._c('deductions');
    return fsMod.onSnapshot(base, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, workerUid: v.workerUid, taskTitle: v.taskTitle, amount: Number(v.amount || 0),
          dayId: v.dayId, weekStart: v.weekStart,
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0
        };
      }).sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    }, (e) => console.error('deductions', e));
  },

  watchAdvances(workerUid, cb) {
    const { fsMod } = this._fb;
    const base = workerUid
      ? fsMod.query(this._c('advances'), fsMod.where('workerUid', '==', workerUid))
      : this._c('advances');
    return fsMod.onSnapshot(base, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, workerUid: v.workerUid, amount: Number(v.amount || 0),
          dayId: v.dayId, weekStart: v.weekStart, note: v.note || '',
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0
        };
      }).sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    }, (e) => console.error('advances', e));
  },

  async createAdvance({ workerUid, amount, dayId: dId, weekStart, note }) {
    const { fsMod } = this._fb;
    await fsMod.addDoc(this._c('advances'), {
      workerUid, amount: Number(amount || 0), dayId: dId, weekStart,
      note: String(note || ''), createdAt: fsMod.serverTimestamp()
    });
  },

  async removeAdvance(id) {
    const { fsMod } = this._fb;
    await fsMod.deleteDoc(this._d('advances', id));
  },

  watchNotifications(workerUid, cb) {
    const { fsMod } = this._fb;
    const base = workerUid
      ? fsMod.query(this._c('notifications'), fsMod.where('workerUid', '==', workerUid))
      : this._c('notifications');
    return fsMod.onSnapshot(base, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, workerUid: v.workerUid, type: v.type, title: v.title, body: v.body, read: !!v.read,
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0
        };
      }).sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    }, (e) => console.error('notifications', e));
  },

  async markNotificationRead(id) {
    const { fsMod } = this._fb;
    await fsMod.updateDoc(this._d('notifications', id), { read: true });
  },

  async markAllRead(workerUid) {
    const { fsMod } = this._fb;
    const snap = await fsMod.getDocs(fsMod.query(this._c('notifications'), fsMod.where('workerUid', '==', workerUid)));
    await Promise.all(snap.docs.filter((d) => !d.data().read)
      .map((d) => fsMod.updateDoc(d.ref, { read: true })));
  },

  watchStockIn(cb) {
    const { fsMod } = this._fb;
    const q = fsMod.query(this._c('stockIn'), fsMod.orderBy('createdAt', 'desc'), fsMod.limit(80));
    return fsMod.onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, supplier: v.supplier || '', item: v.item || '', qty: Number(v.qty || 0),
          unit: v.unit || '', workerUid: v.workerUid || '', workerName: v.workerName || '',
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0
        };
      });
      cb(list);
    }, (e) => console.error('stockIn', e));
  },

  async createStockIn({ supplier, item, qty, unit }) {
    const { fsMod } = this._fb;
    const p = this._profile || {};
    await fsMod.setDoc(fsMod.doc(this._c('stockIn')), {
      supplier: String(supplier).trim().slice(0, 120),
      item: String(item).trim().slice(0, 120),
      qty: Number(qty),
      unit,
      workerUid: p.uid,
      workerName: String(p.name || '').slice(0, 200),
      createdAt: fsMod.serverTimestamp()
    });
  },

  async removeStockIn(id) {
    const { fsMod } = this._fb;
    await fsMod.deleteDoc(this._d('stockIn', id));
  },

  watchStockVoice(cb) {
    const { fsMod } = this._fb;
    const q = fsMod.query(this._c('stockVoice'), fsMod.orderBy('createdAt', 'desc'), fsMod.limit(40));
    return fsMod.onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id, supplier: v.supplier || '', note: v.note || '', mime: v.mime || 'audio/webm',
          durationMs: Number(v.durationMs || 0), chunks: Number(v.chunks || 0),
          photoChunks: Number(v.photoChunks || 0), photoSize: Number(v.photoSize || 0),
          photoMime: v.photoMime || 'image/jpeg',
          size: Number(v.size || 0), workerUid: v.workerUid || '', workerName: v.workerName || '',
          createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0
        };
      });
      cb(list);
    }, (e) => console.error('stockVoice', e));
  },

  async createStockVoice({ supplier, note, mime, durationMs, blob, photo }) {
    const { fsMod } = this._fb;
    const p = this._profile || {};
    const ref = fsMod.doc(this._c('stockVoice'));

    // نقسم التسجيل والصورة لأجزاء عشان كل مستند يفضل صغير
    const CH = 300000;
    let parts = [];
    if (blob && blob.size) {
      const b64 = await blobToB64(blob);
      for (let i = 0; i < b64.length; i += CH) parts.push(b64.slice(i, i + CH));
    }
    let photoParts = [];
    if (photo && photo.size) {
      const pb64 = await blobToB64(photo);
      for (let i = 0; i < pb64.length; i += CH) photoParts.push(pb64.slice(i, i + CH));
    }

    const docData = {
      supplier: String(supplier || '').trim().slice(0, 60),
      workerUid: p.uid,
      workerName: p.name || '',
      note: String(note || '').trim().slice(0, 300),
      mime: mime || 'audio/webm',
      durationMs: Number(durationMs || 0),
      chunks: parts.length,
      size: blob && blob.size ? blob.size : 0,
      photoChunks: photoParts.length,
      photoSize: photo && photo.size ? photo.size : 0,
      createdAt: fsMod.serverTimestamp()
    };
    // بنكتب نوع الصورة بس لو فيه صورة فعلاً
    if (photoParts.length) docData.photoMime = photo.type || 'image/jpeg';

    await fsMod.setDoc(ref, docData);

    for (let i = 0; i < parts.length; i++) {
      await fsMod.setDoc(fsMod.doc(this._c(`stockVoice/${ref.id}/audio`)), { b64: parts[i], i });
    }
    for (let i = 0; i < photoParts.length; i++) {
      await fsMod.setDoc(fsMod.doc(this._c(`stockVoice/${ref.id}/photo`)), { b64: photoParts[i], i });
    }
    return ref.id;
  },

  async getStockVoiceAudio(entry) {
    const { fsMod } = this._fb;
    if (!entry || !entry.chunks) return null;
    const snap = await fsMod.getDocs(this._c(`stockVoice/${entry.id}/audio`));
    const parts = snap.docs.map((d) => d.data()).sort((a, b) => (a.i || 0) - (b.i || 0)).map((d) => d.b64);
    return b64ToBlob(parts.join(''), entry.mime);
  },

  async getStockVoicePhoto(entry) {
    const { fsMod } = this._fb;
    if (!entry || !entry.photoChunks) return null;
    const snap = await fsMod.getDocs(this._c(`stockVoice/${entry.id}/photo`));
    const parts = snap.docs.map((d) => d.data()).sort((a, b) => (a.i || 0) - (b.i || 0)).map((d) => d.b64);
    return b64ToBlob(parts.join(''), entry.photoMime || 'image/jpeg');
  },

  async removeStockVoice(id) {
    const { fsMod } = this._fb;
    try {
      const snap = await fsMod.getDocs(this._c(`stockVoice/${id}/audio`));
      for (const d of snap.docs) await fsMod.deleteDoc(d.ref);
      const psnap = await fsMod.getDocs(this._c(`stockVoice/${id}/photo`));
      for (const d of psnap.docs) await fsMod.deleteDoc(d.ref);
    } catch (e) { /* لو الأجزاء اتشالت خلاص */ }
    await fsMod.deleteDoc(this._d('stockVoice', id));
  },

  async loadSettings() {
    const { fsMod } = this._fb;
    const snap = await fsMod.getDoc(this._d('settings', 'app'));
    return snap.exists() ? snap.data() : { dueTime: '21:00', defaultDeduction: 50 };
  },

  async saveSettings(patch) {
    const { fsMod } = this._fb;
    await fsMod.setDoc(this._d('settings', 'app'), patch, { merge: true });
  }
};

export const store = DEMO ? demo : live;
