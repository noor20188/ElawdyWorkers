// واجهة تطبيق العمال — العوضي للاستيراد والتجارة
import { store, DEMO, authError } from './store.js?v=24';
import {
  dayId, weekStartId, dayLabel, dayShort, fmtTime, fmtDateTime, money,
  cairoNow, cairoToMs, ymd, p2, fromDayId
} from './util.js?v=24';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let profile = null;
let unsubs = [];
const ui = {
  tab: 'tasks',        // worker: tasks | deductions | notifications
  adminTab: 'workers', // admin: workers | tasks | deductions
  workers: [], tasks: [], deductions: [], advances: [], notifications: [], shortages: [], deliveries: [],
  busy: false
};

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

let toastTimer = null;
function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('bad', !!bad);
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}

/* ---------------- الحسابات المشتقة ---------------- */

const today = () => dayId();
const week = () => weekStartId();

function weekDeductions(list) {
  const w = week();
  return list.filter((d) => d.weekStart === w);
}

function tasksForDay(list, id = today()) {
  return list.filter((t) => dayId(new Date(t.dueAt)) === id);
}

function sum(list, key = 'amount') {
  return list.reduce((a, b) => a + Number(b[key] || 0), 0);
}

const STATUS_LABEL = { open: 'جارية', done: 'خلصت', missed: 'فاتت' };

function weekAdvances(list) {
  const w = week();
  return list.filter((a) => a.weekStart === w);
}

function dedCountLabel(n) {
  if (n === 1) return 'خصم واحد';
  if (n === 2) return 'خصمين';
  return `${n} خصومات`;
}

function advCountLabel(n) {
  if (n === 1) return 'سلفة واحدة';
  if (n === 2) return 'سلفتين';
  return `${n} سلف`;
}

function taskCountLabel(n) {
  if (n === 1) return 'مهمة واحدة';
  if (n === 2) return 'مهمتين';
  return `${n} مهام`;
}

/* ---------------- الرسم ---------------- */

function render() {
  const loggedIn = !!profile;
  $('#btnLogout').classList.toggle('hidden', !loggedIn);
  $('#headerChip').classList.toggle('hidden', !loggedIn);

  if (!profile) {
    $('#brandTitle').textContent = 'تطبيق العمال';
    $('#brandSub').textContent = 'العوضي للاستيراد والتجارة';
    renderLogin();
    return;
  }

  if (profile.role === 'admin') {
    $('#brandTitle').textContent = 'لوحة المصنع';
    $('#brandSub').textContent = 'المهام والخصومات';
    $('#headerChip').textContent = dayLabel(today());
    renderAdmin();
    paint();
    return;
  }

  if (profile.role === 'worker') {
    $('#brandTitle').textContent = `أهلاً ${profile.name}`;
    $('#brandSub').textContent = 'مهامك وخصوماتك';
    $('#headerChip').textContent = `الأسبوع: ${dayShort(week())}`;
    renderWorker();
    paint();
    return;
  }

  // حساب جوجل مش متسجل كصاحب المصنع
  $('#brandTitle').textContent = 'تطبيق العمال';
  $('#brandSub').textContent = 'العوضي للاستيراد والتجارة';
  $('#headerChip').classList.add('hidden');
  view().innerHTML = `
    <div class="card login-wrap">
      <div class="login-head">
        <h2>الحساب ده مش متسجل</h2>
        <p>سجلت دخول، بس الحساب ده لسه مش مفعّل عند صاحب المصنع.<br>ابعت الكود ده لنور وهو يفعّله من «تفعيل عامل بكود الحساب».</p>
      </div>
      <div class="form">
        <div class="field">
          <label>كود الحساب</label>
          <input readonly value="${esc(profile.uid)}" onclick="this.select()" />
          <span class="hint">${esc(profile.email || '')}</span>
        </div>
        <button class="btn btn-ghost" data-act="logout">خروج</button>
      </div>
    </div>`;
}

const view = () => $('#view');

/* ---------------- شاشة الدخول ---------------- */

function renderLogin() {
  view().innerHTML = `
    <div class="login-wrap">
      <div class="card">
        <div class="login-head">
          <img class="logo-big" src="logo.png" alt="العوضي" />
          <h2>تطبيق العمال</h2>
          <p>ادخل باسم المستخدم وكلمة السر اللي صاحب المصنع اداهملك</p>
        </div>
        <div class="tabs" style="margin:14px 14px 0">
          <button class="tab active" data-act="login-tab" data-tab="worker">عامل</button>
          <button class="tab" data-act="login-tab" data-tab="admin">صاحب المصنع</button>
        </div>
        <form class="form" id="workerForm">
          <div class="field">
            <label for="username">اسم المستخدم</label>
            <input id="username" name="username" autocomplete="username" autocapitalize="none" placeholder="مثال: walid" required />
          </div>
          <div class="field">
            <label for="password">كلمة السر</label>
            <input id="password" name="password" type="password" autocomplete="current-password" placeholder="••••" required />
          </div>
          <p class="err" id="loginErr"></p>
          <button class="btn btn-gold btn-block" type="submit">دخول</button>
        </form>
        <form class="form hidden" id="adminPassForm">
          <div class="field">
            <label for="adminUser">اسم المستخدم</label>
            <input id="adminUser" name="username" autocomplete="username" autocapitalize="none" value="nour" required />
          </div>
          <div class="field">
            <label for="adminPass">كلمة السر</label>
            <input id="adminPass" name="password" type="password" autocomplete="current-password" placeholder="••••" required />
          </div>
          <p class="err" id="adminPassErr"></p>
          <button class="btn btn-gold btn-block" type="submit">دخول صاحب المصنع</button>
        </form>
        <form class="form hidden" id="adminForm">
          <p class="hint" style="font-size:12.5px;color:var(--muted);line-height:1.8;margin:10px 0 6px">
            أو ادخل بحساب جوجل:
          </p>
          <button class="btn btn-ghost btn-block" type="submit" id="googleBtn">
            ${DEMO ? 'دخول تجريبي كصاحب المصنع' : 'الدخول بحساب جوجل'}
          </button>
          <p class="err" id="adminErr"></p>
        </form>
      </div>
    </div>`;

}

/** رقم الموبايل بشكل مقروء: 201012345678 -> 0101 234 5678 */
function phoneLabel(p) {
  let s = String(p || '').replace(/\D/g, '');
  if (!s) return '';
  if (s.startsWith('20')) s = '0' + s.slice(2);
  if (s.length === 11) return `${s.slice(0, 4)} ${s.slice(4, 7)} ${s.slice(7)}`;
  return s;
}

/* ---------------- شاشة العامل ---------------- */

function renderWorker() {
  view().innerHTML = `
    <div class="stats" id="statsRow"></div>

    <div class="tabs">
      <button class="tab ${ui.tab === 'tasks' ? 'active' : ''}" data-act="tab" data-tab="tasks">مهامي <span class="badge hidden" id="badgeTasks"></span></button>
      <button class="tab ${ui.tab === 'delivery' ? 'active' : ''}" data-act="tab" data-tab="delivery">تسليم</button>
      <button class="tab ${ui.tab === 'shortages' ? 'active' : ''}" data-act="tab" data-tab="shortages">النواقص</button>
      <button class="tab ${ui.tab === 'deductions' ? 'active' : ''}" data-act="tab" data-tab="deductions">حسابي</button>
      <button class="tab ${ui.tab === 'notifications' ? 'active' : ''}" data-act="tab" data-tab="notifications">الإشعارات <span class="badge hidden" id="badgeNotif"></span></button>
    </div>

    <div class="stack">
      <section class="card ${ui.tab === 'tasks' ? '' : 'hidden'}" data-panel="tasks">
        <div class="section-title" style="padding:12px 14px 0"><span>مهام النهاردة</span><span class="chip plain" id="tasksChip">—</span></div>
        <div id="taskList"></div>
      </section>

      <section class="card ${ui.tab === 'delivery' ? '' : 'hidden'}" data-panel="delivery">
        <div class="section-title" style="padding:12px 14px 0"><span>تسليم لعميل</span><span class="chip plain" id="dlvChip">—</span></div>
        <form class="form" id="deliveryForm">
          <div class="field">
            <label>اسم العميل</label>
            <input name="customer" list="custList" placeholder="اكتب اسم العميل" autocomplete="off" required />
            <datalist id="custList"></datalist>
          </div>
          <div class="grid2">
            <div class="field"><label>المبلغ (ج.م) — لو فيه فلوس</label><input name="amount" inputmode="numeric" placeholder="0" /></div>
            <div class="field"><label>ملاحظة قصيرة</label><input name="note" placeholder="مثال: ٣ شنط" /></div>
          </div>
          <div class="field">
            <label>صورة البون أو الشنط (اختياري)</label>
            <input type="file" name="photo" accept="image/*" capture="environment" />
            <span class="hint" id="photoHint">صوّر البون أو الشنط — الصورة بتحميك.</span>
          </div>
          <div id="dlvVoice"></div>
          <p class="err" id="deliveryErr"></p>
          <button class="btn btn-gold btn-block" type="submit">سجّل التسليم ✔</button>
        </form>
        <div id="dlvList"></div>
      </section>

      <section class="card ${ui.tab === 'shortages' ? '' : 'hidden'}" data-panel="shortages">
        <div class="section-title" style="padding:12px 14px 0"><span>النواقص</span><span class="chip plain" id="shortChip">—</span></div>
        <div id="recBox" style="padding:14px"></div>
        <div id="shortList"></div>
      </section>

      <section class="${ui.tab === 'deductions' ? '' : 'hidden'}" data-panel="deductions" style="display:flex;flex-direction:column;gap:12px">
        <div class="card">
          <div class="section-title" style="padding:12px 14px 0"><span>حسابي — أسبوع ${dayShort(week())}</span><span class="chip plain" id="accChip">—</span></div>
          <div id="accountBox"></div>
        </div>
        <div class="card">
          <div class="section-title" style="padding:12px 14px 0"><span>خصومات المهام</span><span class="chip plain" id="dedChip">—</span></div>
          <div id="dedList"></div>
        </div>
        <div class="card">
          <div class="section-title" style="padding:12px 14px 0"><span>السلف</span><span class="chip plain" id="advChip">—</span></div>
          <div id="advList"></div>
        </div>
      </section>

      <section class="card ${ui.tab === 'notifications' ? '' : 'hidden'}" data-panel="notifications">
        <div class="section-title" style="padding:12px 14px 0"><span>الإشعارات</span>
          <button class="btn btn-ghost btn-sm" data-act="read-all">تحديد الكل كمقروء</button>
        </div>
        <div id="notifList"></div>
      </section>
    </div>`;
}

/* ---------------- سجل الإشعارات (مشتق من المهام والخصومات والسلف) ---------------- */

const FEED_LABEL = { task: 'مهمة جديدة', missed: 'مهمة لم تُنجز', ded: 'خصم', adv: 'سلفة', delivery: 'تسليم', 'delivery-remind': 'تذكير تسليم' };

const seenKey = () => `elawdy:notifSeen:${profile ? profile.uid : 'anon'}`;
const getSeen = () => { try { return Number(localStorage.getItem(seenKey()) || 0); } catch (e) { return 0; } };
const setSeen = (ms) => { try { localStorage.setItem(seenKey(), String(ms)); } catch (e) {} };

function feedItems() {
  const out = [];
  for (const t of ui.tasks) {
    if (t.createdAt) out.push({ id: 'tn-' + t.id, kind: 'task', body: t.title, amount: null, ts: t.createdAt });
    if (t.status === 'missed') {
      out.push({
        id: 'tm-' + t.id, kind: 'missed', body: t.title,
        amount: Number(t.appliedDeduction || t.deduction || 0) || null,
        ts: t.missedAt || t.dueAt || t.createdAt || 0
      });
    }
  }
  for (const d of ui.deductions) {
    const ts = d.createdAt || (d.dayId ? cairoToMs(d.dayId, '00:00') : 0);
    out.push({ id: 'd-' + d.id, kind: 'ded', body: d.taskTitle || 'خصم مهمة', amount: Number(d.amount || 0), ts });
  }
  for (const a of ui.advances) {
    out.push({ id: 'a-' + a.id, kind: 'adv', body: a.note || 'سلفة', amount: Number(a.amount || 0), ts: a.createdAt || 0 });
  }
  for (const d of (ui.deliveries || [])) {
    const ms = d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : Number(d.createdAt || 0);
    out.push({
      id: 'dl-' + d.id, kind: 'delivery',
      body: `${d.customer || 'عميل'}${d.note ? ' • ' + d.note : ''}`,
      amount: Number(d.amount || 0) || null, ts: ms
    });
  }
  // تذكير: مفيش تسليم مسجل النهاردة
  const todayId = dayId();
  if (!(ui.deliveries || []).some((d) => d.dayId === todayId) && cairoNow().getHours() >= 12) {
    out.push({
      id: 'dlv-remind-' + todayId, kind: 'delivery-remind',
      body: 'لسه مسجلتش تسليم النهاردة — لو سلمت حاجة سجلها عشان متتنسيش',
      amount: null, ts: cairoToMs(todayId, '12:00')
    });
  }
  return out.filter((x) => x.ts).sort((a, b) => b.ts - a.ts);
}

/* ---------------- النواقص: التسجيل الصوتي ---------------- */

const rec = {
  state: 'idle', mediaRec: null, chunks: [], stream: null, blob: null, url: null,
  startedAt: 0, timer: null, secs: 0, mime: 'audio/webm', painted: '', audioEl: null,
  target: 'shortage'
};

function recReset() {
  clearInterval(rec.timer);
  if (rec.stream) { try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } }
  if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) { /* ignore */ } }
  rec.state = 'idle'; rec.mediaRec = null; rec.chunks = []; rec.stream = null;
  rec.blob = null; rec.url = null; rec.secs = 0; rec.painted = '';
}

function paintRec() {
  if (rec.target === 'delivery') { paintDelivery(); return; }
  const box = $('#recBox');
  if (!box) return;
  const key = rec.state;
  if (rec.painted === key) return;
  rec.painted = key;

  if (rec.state === 'recording') {
    box.innerHTML = `
      <button class="rec-btn rec-on" data-act="rec-stop">⏹<span>وقّف التسجيل</span></button>
      <p class="rec-hint">بيسجل… <b id="recTime">0:00</b> — أقصى حاجة دقيقة</p>`;
    return;
  }

  if (rec.state === 'ready') {
    box.innerHTML = `
      <div class="rec-ready">
        <audio controls src="${rec.url}" style="width:100%"></audio>
        <div class="grid2" style="margin-top:10px">
          <button class="btn btn-ghost" data-act="rec-again">سجّل تاني</button>
          <button class="btn btn-gold" data-act="rec-send">ابعت لصاحب المصنع</button>
        </div>
        <div class="field" style="margin-top:10px">
          <label>ملاحظة قصيرة (اختياري)</label>
          <input id="recNote" placeholder="مثال: محتاج ٢ كرتونة غرا" value="${esc(rec.text || '')}" />
        </div>
      </div>`;
    return;
  }

  box.innerHTML = `
    <button class="rec-btn" data-act="rec-start">🎤<span>اضغط واتكلم</span></button>
    <p class="rec-hint">قول اللي ناقص أو محتاجه — اضغط تاني عشان توقف. أقصى حاجة دقيقة.</p>`;
}

async function recStart() {
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    toast('المتصفح ده مش بيسجل صوت', true);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
      : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.mediaRec = mr;
    rec.chunks = [];
    rec.stream = stream;
    rec.mime = mr.mimeType || mime || 'audio/webm';
    mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    mr.onstop = () => {
      try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ }
      rec.blob = new Blob(rec.chunks, { type: rec.mime });
      rec.url = URL.createObjectURL(rec.blob);
      rec.state = 'ready';
      rec.painted = '';
      paintRec();
    };
    mr.start();
    rec.state = 'recording';
    rec.startedAt = Date.now();
    rec.secs = 0;
    rec.painted = '';
    paintRec();
    clearInterval(rec.timer);
    rec.timer = setInterval(() => {
      rec.secs = Math.floor((Date.now() - rec.startedAt) / 1000);
      const el = $('#recTime');
      if (el) el.textContent = `0:${String(Math.min(59, rec.secs)).padStart(2, '0')}`;
      if (rec.secs >= 60) recStop();
    }, 500);
  } catch (e) {
    toast('مش قادر أفتح المايك — اسمح للمتصفح بالوصول للمايك', true);
  }
}

function recStop() {
  clearInterval(rec.timer);
  if (rec.mediaRec && rec.mediaRec.state !== 'inactive') rec.mediaRec.stop();
}

async function recSend() {
  const noteEl = $('#recNote');
  rec.text = noteEl ? noteEl.value : '';
  if (!rec.blob || !rec.blob.size) { toast('سجّل حاجة الأول', true); return; }
  const btn = document.querySelector('[data-act="rec-send"]');
  if (btn) btn.disabled = true;
  try {
    await store.createShortage({ text: rec.text, mime: rec.mime, durationMs: rec.secs * 1000, blob: rec.blob });
    toast('اتبعت ✔ صاحب المصنع هيشوفه');
    recReset();
    paintRec();
  } catch (e) {
    toast(authError(e), true);
    if (btn) btn.disabled = false;
  }
}

async function playShortage(id) {
  const sh = (ui.shortages || []).find((x) => x.id === id);
  if (!sh) return;
  try {
    const blob = await store.getShortageAudio(sh);
    if (!blob) { toast('مفيش تسجيل محفوظ للتسجيل ده', true); return; }
    if (rec.audioEl) { try { rec.audioEl.pause(); } catch (e) { /* ignore */ } }
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    rec.audioEl = a;
    a.onended = () => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } };
    await a.play();
  } catch (e) {
    toast('مش قادر أشغل التسجيل', true);
  }
}

const shortTime = (sh) => {
  const ms = sh.createdAt && sh.createdAt.toMillis ? sh.createdAt.toMillis() : Number(sh.createdAt || 0);
  return ms ? fmtDateTime(ms) : '';
};

function paintWorkerShortages() {
  const list = ui.shortages || [];
  const chip = $('#shortChip');
  if (chip) chip.textContent = list.length ? `${list.length} تسجيل` : 'مفيش';
  const el = $('#shortList');
  if (!el) return;
  el.innerHTML = list.length ? list.map((sh) => `
    <div class="row">
      <div class="row-main">
        <div class="row-title">${sh.text ? esc(sh.text) : 'تسجيل صوتي'}</div>
        <div class="row-sub">${shortTime(sh)}${sh.durationMs ? ` • ${Math.round(sh.durationMs / 1000)} ثانية` : ''}</div>
      </div>
      <div class="row-side">
        <button class="btn btn-ghost btn-sm" data-act="short-play" data-id="${sh.id}">▶ اسمع</button>
        <span class="chip ${sh.status === 'done' ? 'ok' : 'plain'}">${sh.status === 'done' ? 'تم' : 'قيد الانتظار'}</span>
        <button class="btn btn-danger btn-sm" data-act="short-del" data-id="${sh.id}">مسح</button>
      </div>
    </div>`).join('') : '<div class="empty">لسه مسجلتش نواقص. اضغط الزرار اللي فوق وسجّل.</div>';
}

function paintAdminShortages() {
  const list = (ui.shortages || []).slice().sort((a, b) => {
    const ad = a.status === 'done' ? 1 : 0;
    const bd = b.status === 'done' ? 1 : 0;
    if (ad !== bd) return ad - bd;
    const at = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const bt = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return bt - at;
  });
  const open = list.filter((x) => x.status !== 'done').length;
  const badge = $('#badgeShort');
  if (badge) {
    badge.textContent = open ? String(open) : '';
    badge.classList.toggle('hidden', !open);
  }
  const el = $('#adminShortList');
  if (!el) return;
  el.innerHTML = list.length ? list.map((sh) => `
    <div class="row">
      <div class="row-main">
        <div class="row-title">${esc(sh.workerName || 'عامل')}${sh.text ? ` — ${esc(sh.text)}` : ''}</div>
        <div class="row-sub">${shortTime(sh)}${sh.durationMs ? ` • ${Math.round(sh.durationMs / 1000)} ثانية` : ''}</div>
      </div>
      <div class="row-side">
        <button class="btn btn-ghost btn-sm" data-act="short-play" data-id="${sh.id}">▶ اسمع</button>
        <button class="btn ${sh.status === 'done' ? 'btn-ghost' : 'btn-gold'} btn-sm" data-act="short-toggle" data-id="${sh.id}" data-status="${sh.status === 'done' ? 'open' : 'done'}">${sh.status === 'done' ? 'رجّعه' : 'تم ✔'}</button>
        <button class="btn btn-danger btn-sm" data-act="short-del" data-id="${sh.id}">مسح</button>
      </div>
    </div>`).join('') : '<div class="empty">مفيش نواقص مسجلة.</div>';
}

/* ---------------- التسليمات ---------------- */

const dlvSeenKey = () => `elawdy:dlvSeen:${profile ? profile.uid : 'anon'}`;
const dlvSeen = () => { try { return Number(localStorage.getItem(dlvSeenKey()) || 0); } catch (e) { return 0; } };
const dlvSeenSet = (ms) => { try { localStorage.setItem(dlvSeenKey(), String(ms)); } catch (e) { /* ignore */ } };

const dlvMs = (d) => (d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : Number(d.createdAt || 0));

async function compressImage(file, max = 1024, q = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.width || 1) * scale));
    c.height = Math.max(1, Math.round((img.height || 1) * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  } finally {
    try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
  }
}

function dlvVoiceHtml() {
  if (rec.target !== 'delivery') {
    return `<button type="button" class="btn btn-ghost btn-sm" data-act="dlv-rec">🎤 ملاحظة صوتية (اختياري)</button>`;
  }
  if (rec.state === 'recording') {
    return `<button type="button" class="btn btn-danger btn-sm" data-act="rec-stop">⏹ وقّف التسجيل</button>`;
  }
  if (rec.state === 'ready') {
    return `<div style="margin-top:6px">
      <audio controls src="${rec.url}" style="width:100%"></audio>
      <button type="button" class="btn btn-ghost btn-sm" data-act="dlv-rec-clear" style="margin-top:6px">امسح التسجيل</button>
    </div>`;
  }
  return `<button type="button" class="btn btn-ghost btn-sm" data-act="dlv-rec">🎤 ملاحظة صوتية (اختياري)</button>`;
}

function paintDelivery() {
  const list = ui.deliveries || [];
  const vb = $('#dlvVoice');
  if (vb) vb.innerHTML = dlvVoiceHtml();

  const dl = $('#custList');
  if (dl) {
    const names = [...new Set(list.map((d) => String(d.customer || '').trim()).filter(Boolean))];
    dl.innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
  }

  const todayId = today();
  const todayList = list.filter((d) => d.dayId === todayId);
  const total = todayList.reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const chip = $('#dlvChip');
  if (chip) chip.textContent = todayList.length ? `${todayList.length} النهاردة` : 'مفيش النهاردة';

  const el = $('#dlvList');
  if (!el) return;
  const row = (d) => `
    <div class="row" data-dlv="${d.id}">
      <div class="row-main">
        <div class="row-title">${esc(d.customer || 'عميل')}${Number(d.amount || 0) > 0 ? ` — ${money(d.amount)}` : ''}</div>
        <div class="row-sub">${dayLabel(d.dayId)} • ${fmtTime(dlvMs(d))}${d.note ? ` • ${esc(d.note)}` : ''}</div>
        <div class="dlv-media" data-media="${d.id}"></div>
      </div>
      <div class="row-side">
        ${d.photoChunks ? `<button class="btn btn-ghost btn-sm" data-act="dlv-photo" data-id="${d.id}">📷 صورة</button>` : ''}
        ${d.audioChunks ? `<button class="btn btn-ghost btn-sm" data-act="dlv-audio" data-id="${d.id}">▶ صوت</button>` : ''}
        <button class="btn btn-danger btn-sm" data-act="dlv-del" data-id="${d.id}">مسح</button>
      </div>
    </div>`;

  el.innerHTML = `
    <div class="row" style="background:rgba(245,179,1,0.06)">
      <div class="row-main"><div class="row-title">تسليمات النهاردة</div><div class="row-sub">${todayList.length ? `${todayList.length} تسليم` : 'لسه مفيش تسليم النهاردة'}</div></div>
      <div class="amount ok">${money(total)}</div>
    </div>
    ${list.length ? list.slice(0, 30).map(row).join('') : '<div class="empty">لو سلمت حاجة لعميل سجلها هنا — العميل والمبلغ وصورة البون.</div>'}`;
}

function paintAdminDeliveries() {
  const list = (ui.deliveries || []).slice();
  const todayId = today();
  const todayList = list.filter((d) => d.dayId === todayId);
  const total = todayList.reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const seen = dlvSeen();
  const unseen = list.filter((d) => dlvMs(d) > seen).length;

  const badge = $('#badgeDlv');
  if (badge) { badge.textContent = todayList.length ? String(todayList.length) : ''; badge.classList.toggle('hidden', !todayList.length); }
  const nb = $('#badgeAdminNotif');
  if (nb) { nb.textContent = unseen ? String(unseen) : ''; nb.classList.toggle('hidden', !unseen); }

  const el = $('#adminDlvList');
  if (el) {
    const row = (d) => `
      <div class="row" data-dlv="${d.id}">
        <div class="row-main">
          <div class="row-title">${esc(d.customer || 'عميل')} — ${esc(d.workerName || 'عامل')}</div>
          <div class="row-sub">${fmtTime(dlvMs(d))}${Number(d.amount || 0) > 0 ? ` • ${money(d.amount)}` : ''}${d.note ? ` • ${esc(d.note)}` : ''}</div>
          <div class="dlv-media" data-media="${d.id}"></div>
        </div>
        <div class="row-side">
          ${d.photoChunks ? `<button class="btn btn-ghost btn-sm" data-act="dlv-photo" data-id="${d.id}">📷 صورة</button>` : ''}
          ${d.audioChunks ? `<button class="btn btn-ghost btn-sm" data-act="dlv-audio" data-id="${d.id}">▶ صوت</button>` : ''}
        </div>
      </div>`;

    const older = list.filter((d) => d.dayId !== todayId).slice(0, 25);
    el.innerHTML = `
      <div class="row" style="background:rgba(245,179,1,0.06)">
        <div class="row-main"><div class="row-title">تسليمات النهاردة — ${dayLabel(todayId)}</div>
          <div class="row-sub">${todayList.length ? `${todayList.length} تسليم` : 'مفيش تسليم النهاردة'}</div></div>
        <div class="amount ok">${money(total)}</div>
      </div>
      ${todayList.length ? todayList.map(row).join('') : '<div class="empty">مفيش تسليمات النهاردة لسه.</div>'}
      ${older.length ? `<div class="section-title" style="padding:12px 14px 0"><span>أيام قبل كده</span><span class="chip plain">${older.length}</span></div>${older.map(row).join('')}` : ''}`;
  }

  const nl = $('#adminNotifList');
  if (nl) {
    const items = list.slice(0, 40);
    nl.innerHTML = items.length ? items.map((d) => `
      <div class="notif ${dlvMs(d) > seen ? 'unread' : ''}">
        <div class="dot"></div>
        <div>
          <div class="n-title">تسليم لـ ${esc(d.customer || 'عميل')}${Number(d.amount || 0) > 0 ? ` — ${money(d.amount)}` : ''}</div>
          <div class="n-body">${esc(d.workerName || 'عامل')} سجل تسليم${d.note ? ` • ${esc(d.note)}` : ''}</div>
          <div class="n-time">${dayLabel(d.dayId)} — ${fmtTime(dlvMs(d))}</div>
        </div>
      </div>`).join('') : '<div class="empty">مفيش إشعارات لسه.</div>';
  }
}

async function showDlvPart(id, kind) {
  const d = (ui.deliveries || []).find((x) => x.id === id);
  if (!d) return;
  const box = document.querySelector(`[data-media="${id}"]`);
  try {
    const blob = await store.getDeliveryPart(d, kind);
    if (!blob) { toast('مفيش حاجة محفوظة', true); return; }
    if (kind === 'photo') {
      const url = URL.createObjectURL(blob);
      if (box) box.innerHTML = `<img src="${url}" alt="صورة التسليم" style="max-width:100%;border-radius:12px;margin-top:8px" />`;
    } else {
      const url = URL.createObjectURL(blob);
      const a = new Audio(url);
      rec.audioEl = a;
      a.onended = () => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } };
      await a.play();
    }
  } catch (e) { toast('مش قادر أفتح الملف', true); }
}

function paintWorker() {
  paintRec();
  paintWorkerShortages();
  paintDelivery();
  const mine = ui.tasks;
  const tToday = tasksForDay(mine);
  const doneToday = tToday.filter((t) => t.status === 'done').length;
  const wDed = weekDeductions(ui.deductions);
  const wAdv = weekAdvances(ui.advances);
  const wTotal = sum(wDed);
  const base = Number(profile.weeklyBasePay || 0);
  const feed = feedItems();
  const seenAt = getSeen();
  const unread = feed.filter((f) => f.ts > seenAt).length;

  const advTotal = sum(wAdv);
  const left = Math.max(0, base - wTotal - advTotal);

  const stats = $('#statsRow');
  if (stats) {
    stats.classList.add('three');
    stats.innerHTML = `
      <div class="stat">
        <div class="k">خصومات الأسبوع</div>
        <div class="v ${wTotal > 0 ? 'bad' : 'ok'}">${money(wTotal)}</div>
        <div class="h">${dedCountLabel(wDed.length)}</div>
      </div>
      <div class="stat">
        <div class="k">السلف</div>
        <div class="v ${advTotal > 0 ? 'bad' : 'ok'}">${money(advTotal)}</div>
        <div class="h">${advCountLabel(wAdv.length)}</div>
      </div>
      <div class="stat">
        <div class="k">${base > 0 ? 'المتبقي للخميس' : 'مهام النهاردة'}</div>
        <div class="v ${base > 0 ? (left > 0 ? 'ok' : 'bad') : ''}">${base > 0 ? money(left) : `${doneToday} من ${tToday.length}`}</div>
        <div class="h">${base > 0 ? `من ${money(base)}` : 'آخر ميعاد 9 بالليل'}</div>
      </div>`;
  }

  const accBox = $('#accountBox');
  if (accBox) {
    accBox.innerHTML = base > 0
      ? `
        <div class="row"><div class="row-main"><div class="row-title">القبض الأساسي</div><div class="row-sub">قبض يوم الخميس</div></div><div class="amount ok">${money(base)}</div></div>
        <div class="row"><div class="row-main"><div class="row-title">خصومات المهام</div><div class="row-sub">${dedCountLabel(wDed.length)}</div></div><div class="amount">− ${money(wTotal)}</div></div>
        <div class="row"><div class="row-main"><div class="row-title">السلف</div><div class="row-sub">${advCountLabel(wAdv.length)}</div></div><div class="amount">− ${money(advTotal)}</div></div>
        <div class="row" style="background:rgba(245,179,1,0.06)"><div class="row-main"><div class="row-title">المتبقي للخميس</div><div class="row-sub">${money(base)} − ${money(wTotal + advTotal)}</div></div><div class="amount ok">${money(left)}</div></div>`
      : '<div class="empty">القبض الأساسي مش متسجل لسه.<br>صاحب المصنع يقدر يضيفه من لوحة المصنع.</div>';
  }
  const accChip = $('#accChip');
  if (accChip) accChip.textContent = base > 0 ? money(left) : '—';

  const advChip = $('#advChip');
  if (advChip) advChip.textContent = money(advTotal);

  const advList = $('#advList');
  if (advList) {
    advList.innerHTML = wAdv.length ? wAdv.map((a) => `
      <div class="row">
        <div class="row-main">
          <div class="row-title">${esc(a.note || 'سلفة')}</div>
          <div class="row-sub">${dayLabel(a.dayId)}</div>
        </div>
        <div class="amount">− ${money(a.amount)}</div>
      </div>`).join('')
      : '<div class="empty">مفيش سلف الأسبوع ده</div>';
  }

  const chip = $('#tasksChip');
  if (chip) chip.textContent = `${doneToday} خلصت من ${tToday.length}`;

  const list = $('#taskList');
  if (list) {
    const startToday = cairoToMs(today(), '00:00');
    const upcoming = mine.filter((t) => t.dueAt >= startToday && dayId(new Date(t.dueAt)) !== today());
    const rows = [...tToday, ...upcoming]
      .sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.dueAt - b.dueAt);
    list.innerHTML = rows.length ? rows.map((t) => {
      const cls = t.status === 'done' ? 'on' : t.status === 'missed' ? 'missed' : '';
      const mark = t.status === 'done' ? '✓' : t.status === 'missed' ? '✕' : '';
      const dis = t.status === 'missed' ? 'disabled' : '';
      const tDay = dayId(new Date(t.dueAt));
      const dayNote = tDay !== today() ? ` • ${dayLabel(tDay)}` : '';
      return `
        <div class="task">
          <button class="check ${cls}" data-act="toggle" data-id="${t.id}" ${dis} aria-label="تم">${mark}</button>
          <div class="task-body">
            <div class="task-title ${t.status === 'done' ? 'done' : ''}">${esc(t.title)}</div>
            <div class="task-meta">الخصم لو مخلصتش: ${money(t.deduction)} • آخر ميعاد ${fmtTime(t.dueAt)}${dayNote}</div>
            ${t.status === 'missed' ? '<div class="task-meta" style="color:#fca5a5">اتخصم تلقائي — عدّت 9 بالليل والمهمة ما خلصتش</div>' : ''}
          </div>
          <span class="pill ${t.status}">${STATUS_LABEL[t.status] || t.status}</span>
        </div>`;
    }).join('') : '<div class="empty">مفيش مهام عليك النهاردة 👌</div>';
  }

  const dedChip = $('#dedChip');
  if (dedChip) dedChip.textContent = money(wTotal);

  const dedList = $('#dedList');
  if (dedList) {
    dedList.innerHTML = wDed.length ? wDed.map((d) => `
      <div class="row">
        <div class="row-main">
          <div class="row-title">${esc(d.taskTitle)}</div>
          <div class="row-sub">${dayLabel(d.dayId)}</div>
        </div>
        <div class="amount">− ${money(d.amount)}</div>
      </div>`).join('') + `
      <div class="row" style="background:rgba(245,179,1,0.06)">
        <div class="row-main"><div class="row-title">إجمالي خصومات الأسبوع</div>
          <div class="row-sub">من ${dayShort(week())} لحد الخميس</div></div>
        <div class="amount">− ${money(wTotal)}</div>
      </div>`
      : '<div class="empty">مفيش خصومات عليك الأسبوع ده 👏</div>';
  }

  const badge = $('#badgeNotif');
  if (badge) {
    badge.textContent = unread > 9 ? '9+' : String(unread);
    badge.classList.toggle('hidden', unread === 0);
  }

  const notifList = $('#notifList');
  if (notifList) {
    notifList.innerHTML = feed.length ? feed.map((f) => {
      const isNew = f.ts > seenAt;
      const amount = f.amount == null ? '' : ` <span class="chip plain">${money(f.amount)}</span>`;
      return `
      <div class="notif ${isNew ? 'unread' : ''}">
        <span class="dot"></span>
        <div class="row-main">
          <div class="n-title">${esc(FEED_LABEL[f.kind] || '')}${amount}</div>
          <div class="n-body">${esc(f.body)}</div>
          <div class="n-time">${fmtDateTime(f.ts)}</div>
        </div>
      </div>`;
    }).join('') : '<div class="empty">مفيش إشعارات لسه</div>';
    if (ui.tab === 'notifications' && unread > 0) setSeen(Date.now());
  }

  const b1 = $('#badgeTasks');
  if (b1) {
    const pending = tToday.filter((t) => t.status === 'open').length;
    b1.textContent = pending;
    b1.classList.toggle('hidden', pending === 0);
  }
  const b2 = $('#badgeNotif');
  if (b2) {
    b2.textContent = unread;
    b2.classList.toggle('hidden', unread === 0);
  }
}

/* ---------------- شاشة صاحب المصنع ---------------- */

/** أقرب ميعاد 9 بالليل جاي: النهاردة لو لسه بدري، وإلا بكرة */
function nextDue() {
  const c = cairoNow();
  if (c.getHours() >= 21) c.setDate(c.getDate() + 1);
  return { day: ymd(c), time: '21:00' };
}

function renderAdmin() {
  const t = ui.adminTab;
  view().innerHTML = `
    <div class="tabs">
      <button class="tab ${t === 'workers' ? 'active' : ''}" data-act="admin-tab" data-tab="workers">العمال</button>
      <button class="tab ${t === 'tasks' ? 'active' : ''}" data-act="admin-tab" data-tab="tasks">المهام</button>
      <button class="tab ${t === 'deliveries' ? 'active' : ''}" data-act="admin-tab" data-tab="deliveries">تسليمات <span class="badge hidden" id="badgeDlv"></span></button>
      <button class="tab ${t === 'shortages' ? 'active' : ''}" data-act="admin-tab" data-tab="shortages">النواقص <span class="badge hidden" id="badgeShort"></span></button>
      <button class="tab ${t === 'deductions' ? 'active' : ''}" data-act="admin-tab" data-tab="deductions">الخصومات</button>
      <button class="tab ${t === 'advances' ? 'active' : ''}" data-act="admin-tab" data-tab="advances">السلف</button>
      <button class="tab ${t === 'notifs' ? 'active' : ''}" data-act="admin-tab" data-tab="notifs">إشعارات <span class="badge hidden" id="badgeAdminNotif"></span></button>
    </div>

    <div class="stack">
      <section class="${t === 'workers' ? '' : 'hidden'}" data-panel="workers">
        <details class="add-box">
          <summary>＋ إضافة عامل جديد</summary>
          <form class="form" id="workerForm">
            <div class="field"><label>اسم العامل</label><input name="name" placeholder="وليد" required /></div>
            <div class="grid2">
              <div class="field"><label>اسم المستخدم</label><input name="username" placeholder="walid" autocapitalize="none" required /></div>
              <div class="field"><label>كلمة السر</label><input name="password" placeholder="6 حروف/أرقام" required /></div>
            </div>
            <div class="grid2">
              <div class="field"><label>الموبايل (واتساب)</label><input name="phone" inputmode="tel" placeholder="01012345678" /></div>
              <div class="field"><label>القبض الأسبوعي</label><input name="weeklyBasePay" inputmode="numeric" placeholder="1500" /></div>
            </div>
            <p class="err" id="workerErr"></p>
            <button class="btn btn-gold" type="submit">إضافة العامل</button>
          </form>
        </details>
        <details class="add-box">
          <summary>🔑 تفعيل عامل بكود الحساب</summary>
          <form class="form" id="activateForm">
            <p class="hint" style="font-size:12.5px;color:var(--muted);line-height:1.8;margin:0 0 6px">
              لو العامل عمل حساب بنفسه وطلعله «الحساب ده مش متسجل»، خد منه الكود اللي ظاهر عنده وحطه هنا.
            </p>
            <div class="field"><label>كود الحساب</label><input name="uid" placeholder="مثال: FHG73g2NOINE04pBeN5D35QGEp62" autocapitalize="none" required /></div>
            <div class="field"><label>اسم العامل</label><input name="name" placeholder="وليد" required /></div>
            <div class="grid2">
              <div class="field"><label>اسم المستخدم (اختياري)</label><input name="username" placeholder="walid" autocapitalize="none" /></div>
              <div class="field"><label>القبض الأسبوعي</label><input name="weeklyBasePay" inputmode="numeric" placeholder="1500" /></div>
            </div>
            <div class="field"><label>الموبايل (واتساب)</label><input name="phone" inputmode="tel" placeholder="01012345678" /></div>
            <p class="err" id="activateErr"></p>
            <button class="btn btn-gold" type="submit">فعّل العامل</button>
          </form>
        </details>
        <div class="card" style="margin-top:12px"><div id="workerList"></div></div>
      </section>

      <section class="${t === 'tasks' ? '' : 'hidden'}" data-panel="tasks">
        <details class="add-box">
          <summary>＋ إضافة مهمة</summary>
          <form class="form" id="taskForm">
            <div class="field"><label>العامل</label><select name="workerUid" id="taskWorker" required></select></div>
            <div class="field"><label>المهمة</label><input name="title" placeholder="قص 200 متر مشمع" required /></div>
            <div class="grid2">
              <div class="field"><label>الخصم لو مخلصتش (ج.م)</label><input name="deduction" inputmode="numeric" value="50" required /></div>
              <div class="field"><label>آخر ميعاد</label><input name="time" type="time" value="21:00" required /></div>
            </div>
            <div class="field"><label>اليوم</label><input name="day" type="date" value="${nextDue().day}" required /></div>
            <p class="err" id="taskErr"></p>
            <button class="btn btn-gold" type="submit">إضافة المهمة</button>
          </form>
        </details>
        <div class="stack" id="adminTaskList" style="margin-top:12px"></div>
      </section>

      <section class="${t === 'deliveries' ? '' : 'hidden'}" data-panel="deliveries">
        <div class="card"><div id="adminDlvList"></div></div>
      </section>

      <section class="${t === 'notifs' ? '' : 'hidden'}" data-panel="notifs">
        <div class="card">
          <div class="section-title" style="padding:12px 14px 0"><span>الإشعارات</span>
            <button class="btn btn-ghost btn-sm" data-act="admin-read-all">تحديد الكل كمقروء</button>
          </div>
          <div id="adminNotifList"></div>
        </div>
      </section>

      <section class="${t === 'shortages' ? '' : 'hidden'}" data-panel="shortages">
        <div class="card"><div id="adminShortList"></div></div>
      </section>

      <section class="${t === 'deductions' ? '' : 'hidden'}" data-panel="deductions">
        <div class="card"><div id="adminDedList"></div></div>
      </section>

      <section class="${t === 'advances' ? '' : 'hidden'}" data-panel="advances">
        <details class="add-box">
          <summary>＋ إضافة سلفة لعامل</summary>
          <form class="form" id="advanceForm">
            <div class="field"><label>العامل</label><select name="workerUid" id="advWorker" required></select></div>
            <div class="grid2">
              <div class="field"><label>المبلغ (ج.م)</label><input name="amount" inputmode="numeric" placeholder="200" required /></div>
              <div class="field"><label>التاريخ</label><input name="day" type="date" value="${today()}" required /></div>
            </div>
            <div class="field"><label>ملاحظة (اختياري)</label><input name="note" placeholder="سلفة نص الأسبوع" /></div>
            <p class="err" id="advanceErr"></p>
            <button class="btn btn-gold" type="submit">إضافة السلفة</button>
          </form>
        </details>
        <div class="card" style="margin-top:12px"><div id="adminAdvList"></div></div>
      </section>
    </div>`;
}

function paintAdmin() {
  paintAdminShortages();
  paintAdminDeliveries();
  const workers = ui.workers;
  const byUid = Object.fromEntries(workers.map((w) => [w.uid, w]));
  const wDed = weekDeductions(ui.deductions);
  const wAdv = weekAdvances(ui.advances);

  // قائمة العمال
  const wl = $('#workerList');
  if (wl) {
    wl.innerHTML = workers.length ? workers.map((w) => {
      const mine = tasksForDay(ui.tasks.filter((t) => t.workerUid === w.uid));
      const open = mine.filter((t) => t.status === 'open').length;
      const done = mine.filter((t) => t.status === 'done').length;
      const missed = mine.filter((t) => t.status === 'missed').length;
      const ded = sum(wDed.filter((d) => d.workerUid === w.uid));
      const adv = sum(wAdv.filter((a) => a.workerUid === w.uid));
      const base = Number(w.weeklyBasePay || 0);
      return `
        <div class="row">
          <div class="row-main">
            <div class="row-title">${esc(w.name)}</div>
            <div class="row-sub">${w.username ? `اسم الدخول: ${esc(w.username)} • ` : ''}
              ${w.phone ? `واتساب ${phoneLabel(w.phone)} • ` : ''}${Number(w.weeklyBasePay || 0) > 0 ? `القبض ${money(w.weeklyBasePay)} • ` : ''}
              النهاردة: ${open} جارية، ${done} خلصت${missed ? `، ${missed} فاتت` : ''}
            </div>
            <div class="row-sub" style="color:${ded > 0 ? '#fca5a5' : 'var(--muted)'}">خصومات الأسبوع: ${money(ded)} • سلف: ${money(adv)}${base > 0 ? ` • المتبقي: ${money(Math.max(0, base - ded - adv))}` : ''}</div>
          </div>
          <button class="btn btn-danger btn-sm" data-act="del-worker" data-id="${w.uid}" data-name="${esc(w.name)}">حذف</button>
        </div>`;
    }).join('') : '<div class="empty">لسه مفيش عمال. اضغط «إضافة عامل جديد» فوق.</div>';
  }

  // قائمة اختيار العامل في فورم المهمة
  const sel = $('#taskWorker');
  if (sel) {
    const cur = sel.value;
    sel.innerHTML = workers.map((w) => `<option value="${w.uid}">${esc(w.name)}</option>`).join('')
      || '<option value="">أضف عامل الأول</option>';
    if (cur) sel.value = cur;
  }

  // المهام
  const atl = $('#adminTaskList');
  if (atl) {
    if (!workers.length) {
      atl.innerHTML = '<div class="card"><div class="empty">أضف عامل الأول عشان تضيف مهام.</div></div>';
    } else {
      atl.innerHTML = workers.map((w) => {
        const list = ui.tasks.filter((t) => t.workerUid === w.uid)
          .sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.dueAt - a.dueAt)
          .slice(0, 40);
        if (!list.length) return '';
        return `
          <div class="card">
            <div class="section-title" style="padding:12px 14px 0"><span>${esc(w.name)}</span><span class="chip plain">${taskCountLabel(list.length)}</span></div>
            ${list.map((t) => `
              <div class="task">
                <div class="task-body">
                  <div class="task-title ${t.status === 'done' ? 'done' : ''}">${esc(t.title)}</div>
                  <div class="task-meta">${dayLabel(dayId(new Date(t.dueAt)))} — ${fmtTime(t.dueAt)} • خصم ${money(t.deduction)}</div>
                </div>
                <span class="pill ${t.status}">${STATUS_LABEL[t.status] || t.status}</span>
                <div style="display:flex;flex-direction:column;gap:5px">
                  ${t.status !== 'done' ? `<button class="btn btn-ghost btn-sm" data-act="set-status" data-id="${t.id}" data-status="done">تم</button>` : ''}
                  ${t.status === 'open' ? `<button class="btn btn-danger btn-sm" data-act="set-status" data-id="${t.id}" data-status="missed">لم يتم</button>` : ''}
                  <button class="btn btn-ghost btn-sm" data-act="del-task" data-id="${t.id}">حذف</button>
                </div>
              </div>`).join('')}
          </div>`;
      }).join('') || '<div class="card"><div class="empty">مفيش مهام مضافة لسه.</div></div>';
    }
  }

  // اختيار العامل في فورم السلفة
  const advSel = $('#advWorker');
  if (advSel) {
    const cur = advSel.value;
    advSel.innerHTML = workers.map((w) => `<option value="${w.uid}">${esc(w.name)}</option>`).join('')
      || '<option value="">أضف عامل الأول</option>';
    if (cur) advSel.value = cur;
  }

  // السلف
  const aal = $('#adminAdvList');
  if (aal) {
    const total = sum(wAdv);
    const groups = workers.map((w) => ({ w, list: wAdv.filter((a) => a.workerUid === w.uid) }))
      .filter((g) => g.list.length);
    aal.innerHTML = `
      <div class="row" style="background:rgba(245,179,1,0.06)">
        <div class="row-main"><div class="row-title">إجمالي السلف الأسبوع ده</div>
          <div class="row-sub">من ${dayShort(week())} لحد الخميس</div></div>
        <div class="amount">− ${money(total)}</div>
      </div>
      ${groups.length ? groups.map((g) => `
        <div class="section-title" style="padding:12px 14px 0"><span>${esc(g.w.name)}</span><span class="chip plain">− ${money(sum(g.list))}</span></div>
        ${g.list.map((a) => `
          <div class="row">
            <div class="row-main">
              <div class="row-title">${esc(a.note || 'سلفة')}</div>
              <div class="row-sub">${dayLabel(a.dayId)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="amount">− ${money(a.amount)}</div>
              <button class="btn btn-danger btn-sm" data-act="del-advance" data-id="${a.id}">حذف</button>
            </div>
          </div>`).join('')}
      `).join('') : '<div class="empty">مفيش سلف الأسبوع ده.</div>'}`;
  }

  // الخصومات
  const adl = $('#adminDedList');
  if (adl) {
    const total = sum(wDed);
    const groups = workers.map((w) => ({ w, list: wDed.filter((d) => d.workerUid === w.uid) }))
      .filter((g) => g.list.length);
    adl.innerHTML = `
      <div class="row" style="background:rgba(245,179,1,0.06)">
        <div class="row-main"><div class="row-title">إجمالي خصومات الأسبوع</div>
          <div class="row-sub">من ${dayShort(week())} لحد الخميس</div></div>
        <div class="amount">− ${money(total)}</div>
      </div>
      ${groups.length ? groups.map((g) => `
        <div class="section-title" style="padding:12px 14px 0"><span>${esc(g.w.name)}</span><span class="chip plain">− ${money(sum(g.list))}</span></div>
        ${g.list.map((d) => `
          <div class="row">
            <div class="row-main">
              <div class="row-title">${esc(d.taskTitle)}</div>
              <div class="row-sub">${dayLabel(d.dayId)}</div>
            </div>
            <div class="amount">− ${money(d.amount)}</div>
          </div>`).join('')}
      `).join('') : '<div class="empty">مفيش خصومات الأسبوع ده.</div>'}`;
  }
}

function paint() {
  if (!profile) return;
  if (profile.role === 'worker') paintWorker();
  else if (profile.role === 'admin') paintAdmin();
}

/* ---------------- الأحداث ---------------- */

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;

  if (act === 'login-tab') {
    $$('[data-act="login-tab"]').forEach((b) => b.classList.toggle('active', b === el));
    $('#workerForm').classList.toggle('hidden', el.dataset.tab !== 'worker');
    $('#adminPassForm').classList.toggle('hidden', el.dataset.tab !== 'admin');
    $('#adminForm').classList.toggle('hidden', el.dataset.tab !== 'admin');
    return;
  }

  if (act === 'logout') { await store.logout(); return; }

  if (act === 'tab') {
    if (rec.state === 'ready') recReset();
    ui.tab = el.dataset.tab;
    $$('[data-act="tab"]').forEach((b) => b.classList.toggle('active', b === el));
    $$('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== ui.tab));
    paint();
    return;
  }

  if (act === 'admin-tab') {
    ui.adminTab = el.dataset.tab;
    renderAdmin();
    paint();
    return;
  }

  if (act === 'rec-start') { await recStart(); return; }
  if (act === 'rec-stop') { recStop(); return; }
  if (act === 'rec-again') { recReset(); paintRec(); return; }
  if (act === 'rec-send') { await recSend(); return; }
  if (act === 'short-play') { el.disabled = true; await playShortage(el.dataset.id); el.disabled = false; return; }

  if (act === 'dlv-rec') {
    rec.target = 'delivery';
    await recStart();
    paintDelivery();
    return;
  }

  if (act === 'dlv-rec-clear') {
    recReset();
    rec.target = 'delivery';
    paintDelivery();
    return;
  }

  if (act === 'dlv-photo') { el.disabled = true; await showDlvPart(el.dataset.id, 'photo'); el.disabled = false; return; }
  if (act === 'dlv-audio') { el.disabled = true; await showDlvPart(el.dataset.id, 'audio'); el.disabled = false; return; }

  if (act === 'dlv-del') {
    if (!confirm('تمسح التسليم ده؟')) return;
    try { await store.removeDelivery(el.dataset.id); toast('اتمسح ✔'); }
    catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'admin-read-all') {
    dlvSeenSet(Date.now());
    paintAdminDeliveries();
    toast('اتعلّم كله مقروء');
    return;
  }

  if (act === 'short-del') {
    if (!confirm('تمسح التسجيل ده خالص؟ مش هيرجع تاني.')) return;
    try {
      await store.removeShortage(el.dataset.id);
      toast('اتمسح ✔');
    } catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'short-toggle') {
    try {
      await store.setShortageStatus(el.dataset.id, el.dataset.status);
      toast(el.dataset.status === 'done' ? 'اتعلم تم ✔' : 'رجّعته للنواقص');
    } catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'toggle') {
    const t = ui.tasks.find((x) => x.id === el.dataset.id);
    if (!t) return;
    if (t.status === 'missed') { toast('المهمة دي اتخصمت خلاص — كلم صاحب المصنع', true); return; }
    const next = t.status === 'done' ? 'open' : 'done';
    el.disabled = true;
    try {
      await store.setTaskStatus(t.id, next);
      if (next === 'done') toast('تمام ✔ اتعلّمت خلصت');
    } catch (e) { toast(authError(e), true); el.disabled = false; }
    return;
  }

  if (act === 'read-one') {
    const n = ui.notifications.find((x) => x.id === el.dataset.id);
    if (n && !n.read) { try { await store.markNotificationRead(n.id); } catch (e) { /* ignore */ } }
    return;
  }

  if (act === 'read-all') {
    setSeen(Date.now());
    paint();
    try { await store.markAllRead(profile.uid); } catch (e) { /* ignore */ }
    toast('اتعلّم كله مقروء');
    return;
  }

  if (act === 'set-status') {
    try { await store.setTaskStatus(el.dataset.id, el.dataset.status); toast('اتحدثت'); }
    catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'del-advance') {
    if (!confirm('تحذف السلفة دي؟')) return;
    try { await store.removeAdvance(el.dataset.id); toast('اتحذفت'); } catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'del-task') {
    if (!confirm('تحذف المهمة دي؟')) return;
    try { await store.removeTask(el.dataset.id); toast('اتحذفت'); } catch (e) { toast(authError(e), true); }
    return;
  }

  if (act === 'del-worker') {
    if (!confirm(`تحذف ${el.dataset.name}؟ هتتشال مهامه وخصوماته من الشاشة.`)) return;
    try { await store.removeWorker(el.dataset.id); toast('اتحذف'); } catch (e) { toast(authError(e), true); }
    return;
  }
});

document.addEventListener('submit', async (ev) => {
  const form = ev.target;
  ev.preventDefault();

  if (form.id === 'workerForm' && !profile) {
    const btn = form.querySelector('button[type="submit"]');
    const err = $('#loginErr');
    err.textContent = '';
    btn.disabled = true;
    try {
      await store.loginWorker(form.username.value, form.password.value);
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'adminPassForm') {
    const btn = form.querySelector('button[type="submit"]');
    const err = $('#adminPassErr');
    err.textContent = '';
    btn.disabled = true;
    try {
      await store.loginAdminPassword(form.username.value, form.password.value);
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'adminForm') {
    const btn = form.querySelector('button[type="submit"]');
    const err = $('#adminErr');
    err.textContent = '';
    btn.disabled = true;
    try {
      await store.loginAdmin();
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'workerForm' && profile && profile.role === 'admin') {
    const err = $('#workerErr');
    const btn = form.querySelector('button[type="submit"]');
    err.textContent = '';
    btn.disabled = true;
    try {
      await store.createWorker({
        name: form.name.value,
        username: form.username.value,
        password: form.password.value,
        phone: form.phone.value,
        weeklyBasePay: form.weeklyBasePay.value
      });
      form.reset();
      form.closest('details').open = false;
      toast('تمت إضافة العامل ✔');
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'activateForm') {
    const err = $('#activateErr');
    const btn = form.querySelector('button[type="submit"]');
    err.textContent = '';
    if (!form.uid.value.trim()) { err.textContent = 'حط كود الحساب الأول'; return; }
    btn.disabled = true;
    try {
      await store.activateWorker({
        uid: form.uid.value,
        name: form.name.value,
        username: form.username.value,
        phone: form.phone.value,
        weeklyBasePay: form.weeklyBasePay.value
      });
      form.reset();
      form.closest('details').open = false;
      toast('اتفعّل ✔ العامل يقدر يدخل دلوقتي');
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'advanceForm') {
    const err = $('#advanceErr');
    const btn = form.querySelector('button[type="submit"]');
    err.textContent = '';
    if (!form.workerUid.value) { err.textContent = 'أضف عامل الأول'; return; }
    if (!(Number(form.amount.value) > 0)) { err.textContent = 'اكتب مبلغ أكبر من صفر'; return; }
    btn.disabled = true;
    try {
      await store.createAdvance({
        workerUid: form.workerUid.value,
        amount: form.amount.value,
        dayId: form.day.value,
        weekStart: weekStartId(fromDayId(form.day.value)),
        note: form.note.value
      });
      form.amount.value = '';
      form.note.value = '';
      form.closest('details').open = false;
      toast('تمت إضافة السلفة ✔');
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'deliveryForm') {
    const err = $('#deliveryErr');
    const btn = form.querySelector('button[type="submit"]');
    err.textContent = '';
    const customer = String(form.customer.value || '').trim();
    if (!customer) { err.textContent = 'اكتب اسم العميل'; return; }
    const amount = Number(String(form.amount.value || '0').replace(/[^\d.]/g, '') || 0);
    if (!isFinite(amount) || amount < 0) { err.textContent = 'المبلغ غلط'; return; }
    btn.disabled = true;
    try {
      let photoBlob = null;
      const f = form.photo.files && form.photo.files[0];
      if (f) { try { photoBlob = await compressImage(f); } catch (e) { photoBlob = null; } }
      const useVoice = rec.target === 'delivery' && rec.blob && rec.blob.size;
      await store.createDelivery({
        customer,
        amount,
        note: form.note.value,
        photoBlob,
        audioBlob: useVoice ? rec.blob : null,
        audioMime: useVoice ? rec.mime : '',
        audioMs: useVoice ? rec.secs * 1000 : 0
      });
      form.reset();
      recReset();
      rec.target = 'delivery';
      toast('اتسجل ✔ نور هيشوف التسليم');
      paintDelivery();
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
    return;
  }

  if (form.id === 'taskForm') {
    const err = $('#taskErr');
    const btn = form.querySelector('button[type="submit"]');
    err.textContent = '';
    if (!form.workerUid.value) { err.textContent = 'أضف عامل الأول'; return; }
    const dueMs = cairoToMs(form.day.value, form.time.value);
    if (!(dueMs > Date.now())) {
      err.textContent = 'الميعاد ده عدّى — اختار ميعاد جاي (الافتراضي بكرة ٩ بالليل)';
      return;
    }
    btn.disabled = true;
    try {
      await store.createTask({
        workerUid: form.workerUid.value,
        title: form.title.value,
        deduction: form.deduction.value,
        dueAt: dueMs
      });
      form.title.value = '';
      form.closest('details').open = false;
      toast('تمت إضافة المهمة ✔');
    } catch (e) {
      err.textContent = authError(e);
    } finally { btn.disabled = false; }
  }
});

/* ---------------- الإقلاع ---------------- */

function attachSubs() {
  unsubs.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
  unsubs = [];
  if (!profile) return;

  if (profile.role === 'worker') {
    unsubs.push(store.watchTasks(profile.uid, (l) => { ui.tasks = l; paint(); }));
    unsubs.push(store.watchDeductions(profile.uid, (l) => { ui.deductions = l; paint(); }));
    unsubs.push(store.watchAdvances(profile.uid, (l) => { ui.advances = l; paint(); }));
    unsubs.push(store.watchNotifications(profile.uid, (l) => { ui.notifications = l; paint(); }));
    unsubs.push(store.watchShortages(profile.uid, (l) => { ui.shortages = l; paint(); }));
    unsubs.push(store.watchDeliveries(profile.uid, (l) => { ui.deliveries = l; paint(); }));
  } else if (profile.role === 'admin') {
    unsubs.push(store.watchWorkers((l) => { ui.workers = l; paint(); }));
    unsubs.push(store.watchTasks(null, (l) => { ui.tasks = l; paint(); }));
    unsubs.push(store.watchDeductions(null, (l) => { ui.deductions = l; paint(); }));
    unsubs.push(store.watchAdvances(null, (l) => { ui.advances = l; paint(); }));
    unsubs.push(store.watchShortages(null, (l) => { ui.shortages = l; paint(); }));
    unsubs.push(store.watchDeliveries(null, (l) => { ui.deliveries = l; paint(); }));
  }
}

async function boot() {
  const qp = new URLSearchParams(location.search);
  if (qp.get('tab')) ui.tab = qp.get('tab');
  if (qp.get('adminTab')) ui.adminTab = qp.get('adminTab');

  try {
    await store.init();
  } catch (e) {
    console.error(e);
    toast('مش قادر أوصل للسيرفر، اتأكد من النت', true);
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ignore */ });
  }

  if (DEMO) {
    const b = $('#demoBanner');
    b.classList.remove('hidden');
    b.innerHTML = 'وضع تجريبي — البيانات محفوظة على الجهاز بس ومش مربوطة بسيرفر.<br>ادخل كعامل: <b>walid</b> — كلمة السر <b>1234</b>';
  }

  store.onAuth((p) => {
    profile = p;
    attachSubs();
    render();
  });
}

boot();
