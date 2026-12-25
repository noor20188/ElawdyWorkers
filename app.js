// واجهة تطبيق العمال — العوضي للاستيراد والتجارة
import { store, DEMO, authError } from './store.js?v=37';
import {
  dayId, weekStartId, dayLabel, dayShort, fmtTime, fmtDateTime, money,
  cairoNow, cairoToMs, ymd, p2, fromDayId
} from './util.js?v=37';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let profile = null;
let unsubs = [];
const ui = {
  tab: 'tasks',        // worker: tasks | deductions | notifications
  adminTab: 'workers', // admin: workers | tasks | deductions
  workers: [], tasks: [], deductions: [], advances: [], notifications: [], shortages: [],
  stockIn: [], stockVoice: [], stockUnit: 'كيلو', stockSupplier: null, stockDel: null, stockDelVoice: null,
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
      <button class="tab ${ui.tab === 'stock' ? 'active' : ''}" data-act="tab" data-tab="stock">الوارد</button>
      <button class="tab ${ui.tab === 'shortages' ? 'active' : ''}" data-act="tab" data-tab="shortages">النواقص</button>
      <button class="tab ${ui.tab === 'deductions' ? 'active' : ''}" data-act="tab" data-tab="deductions">حسابي</button>
      <button class="tab ${ui.tab === 'notifications' ? 'active' : ''}" data-act="tab" data-tab="notifications">الإشعارات <span class="badge hidden" id="badgeNotif"></span></button>
    </div>

    <div class="stack">
      <section class="card ${ui.tab === 'tasks' ? '' : 'hidden'}" data-panel="tasks">
        <div class="section-title" style="padding:12px 14px 0"><span>مهام النهاردة</span><span class="chip plain" id="tasksChip">—</span></div>
        <div id="taskList"></div>
      </section>

      <section class="card ${ui.tab === 'stock' ? '' : 'hidden'}" data-panel="stock">
        <div class="section-title" style="padding:12px 14px 0"><span>الوارد</span><span class="chip plain" id="stockChip">—</span></div>
        <div id="supplierBar" style="padding:14px 14px 0"></div>
        <div id="voiceBox" style="padding:12px 14px 0"></div>
        <details class="add-box" id="typedBox" style="margin:14px">
          <summary>أو سجّل بالكتابة</summary>
          ${stockFormHTML()}
        </details>
        <div id="stockList"></div>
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

const FEED_LABEL = { task: 'مهمة جديدة', missed: 'مهمة لم تُنجز', ded: 'خصم', adv: 'سلفة' };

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
  return out.filter((x) => x.ts).sort((a, b) => b.ts - a.ts);
}

/* ---------------- النواقص: التسجيل الصوتي ---------------- */

const rec = {
  state: 'idle', mediaRec: null, chunks: [], stream: null, blob: null, url: null,
  startedAt: 0, timer: null, secs: 0, mime: 'audio/webm', painted: '', audioEl: null
};

function recReset() {
  clearInterval(rec.timer);
  if (rec.stream) { try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } }
  if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) { /* ignore */ } }
  rec.state = 'idle'; rec.mediaRec = null; rec.chunks = []; rec.stream = null;
  rec.blob = null; rec.url = null; rec.secs = 0; rec.painted = '';
}

function paintRec() {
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

function paintWorker() {
  paintRec();
  paintWorkerShortages();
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
      <button class="tab ${t === 'stock' ? 'active' : ''}" data-act="admin-tab" data-tab="stock">الوارد</button>
      <button class="tab ${t === 'shortages' ? 'active' : ''}" data-act="admin-tab" data-tab="shortages">النواقص <span class="badge hidden" id="badgeShort"></span></button>
      <button class="tab ${t === 'deductions' ? 'active' : ''}" data-act="admin-tab" data-tab="deductions">الخصومات</button>
      <button class="tab ${t === 'advances' ? 'active' : ''}" data-act="admin-tab" data-tab="advances">السلف</button>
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

      <section class="${t === 'stock' ? '' : 'hidden'}" data-panel="stock">
        <div class="card">
          <div class="section-title" style="padding:12px 14px 0"><span>الوارد</span><span class="chip plain" id="stockChip">—</span></div>
          <div id="supplierBar" style="padding:14px 14px 0"></div>
        <div id="voiceBox" style="padding:12px 14px 0"></div>
          <details class="add-box" id="typedBox" style="margin:14px">
            <summary>أو سجّل بالكتابة</summary>
            ${stockFormHTML()}
          </details>
          <div id="stockList"></div>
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
  paintStock();
}

/* ---------------- الوارد ---------------- */

const STOCK_UNITS = ['كيلو', 'قطعة', 'لفة', 'متر'];
const STOCK_SUPPLIERS = ['خلف', 'أحمد علي', 'أحمد عباس'];
const VOICE_MAX_SECS = 60;

const qtyLabel = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

function stockFormHTML() {
  return `
    <form class="form" id="stockForm" novalidate>
      <p class="hint" style="font-size:12.5px;color:var(--muted);margin:0 0 2px">المورد: <b id="typedSupplier" style="color:var(--gold)">—</b></p>
      <div class="field">
        <label for="stockItem">الصنف</label>
        <input id="stockItem" name="item" list="stockItemList" autocomplete="off" placeholder="اسم الصنف" />
        <datalist id="stockItemList"></datalist>
      </div>
      <div class="field">
        <label for="stockQty">الكمية أو الوزن</label>
        <input id="stockQty" name="qty" type="number" inputmode="decimal" step="any" min="0" placeholder="0" />
      </div>
      <div class="units" id="stockUnits">
        ${STOCK_UNITS.map((u) => `<button type="button" class="unit${u === ui.stockUnit ? ' on' : ''}" data-act="stock-unit" data-unit="${u}">${u}</button>`).join('')}
      </div>
      <button class="btn btn-gold btn-block" type="submit">سجّل الوارد</button>
      <p class="err" id="stockErr"></p>
    </form>`;
}

function stockFeed() {
  const typed = (ui.stockIn || []).map((x) => ({ ...x, kind: 'typed' }));
  const voice = (ui.stockVoice || []).map((x) => ({ ...x, kind: 'voice' }));
  return typed.concat(voice).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

const feedFor = (sup) => {
  const feed = stockFeed();
  if (!sup || sup === 'all') return feed;
  return feed.filter((e) => String(e.supplier || '') === sup);
};

function stockSuggestions() {
  const feed = stockFeed();
  const items = [...new Set(feed.map((x) => x.item).filter(Boolean))].slice(0, 30);
  const il = $('#stockItemList');
  if (il) il.innerHTML = items.map((s) => `<option value="${esc(s)}"></option>`).join('');
}

function paintSupplierBar() {
  const bar = $('#supplierBar');
  if (!bar) return;
  const feed = stockFeed();
  const isAdmin = profile && profile.role === 'admin';
  const cards = STOCK_SUPPLIERS.map((s) => {
    const n = feed.filter((e) => String(e.supplier || '') === s).length;
    const on = ui.stockSupplier === s ? ' on' : '';
    return `<button class="sup${on}" type="button" data-act="stock-supplier" data-sup="${esc(s)}">
        <span class="sup-name">${esc(s)}</span>
        <span class="sup-count">${n ? `${n} وارد` : 'لسه فاضي'}</span>
      </button>`;
  }).join('');
  const allBtn = isAdmin
    ? `<button class="sup all${ui.stockSupplier === 'all' ? ' on' : ''}" type="button" data-act="stock-supplier" data-sup="all">
        <span class="sup-name">الكل</span><span class="sup-count">${feed.length} سجل</span>
      </button>`
    : '';
  bar.innerHTML = `<div class="sups">${cards}</div>${allBtn}`;
}

/* --- الوارد بالصوت --- */

const vrec = {
  state: 'idle', mr: null, chunks: [], stream: null, blob: null, url: null,
  startedAt: 0, timer: null, secs: 0, mime: 'audio/webm', painted: '', note: '', audioEl: null,
  photoBlob: null, photoUrl: null
};

function vrecReset() {
  clearInterval(vrec.timer);
  if (vrec.stream) { try { vrec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } }
  if (vrec.url) { try { URL.revokeObjectURL(vrec.url); } catch (e) { /* ignore */ } }
  if (vrec.photoUrl) { try { URL.revokeObjectURL(vrec.photoUrl); } catch (e) { /* ignore */ } }
  vrec.state = 'idle'; vrec.mr = null; vrec.chunks = []; vrec.stream = null;
  vrec.blob = null; vrec.url = null; vrec.secs = 0; vrec.painted = '';
  vrec.photoBlob = null; vrec.photoUrl = null;
}

function paintVoice() {
  const box = $('#voiceBox');
  if (!box) return;
  const sup = ui.stockSupplier;
  const ready = !!sup && sup !== 'all';
  if (vrec.painted === vrec.state + '|' + sup && box.innerHTML.trim()) return;
  vrec.painted = vrec.state + '|' + sup;

  if (!ready) {
    box.innerHTML = '<p class="rec-hint" style="margin:0 0 4px">اختار المورد من فوق الأول (خلف / أحمد علي / أحمد عباس)، وبعدين سجّل اللي جابه.</p>';
    return;
  }

  if (vrec.state === 'recording') {
    box.innerHTML = `
      <button class="rec-btn rec-on" data-act="voice-stop">⏹<span>وقّف التسجيل</span></button>
      <p class="rec-hint">بيسجل… <b id="voiceTime">0:00</b> — قول: ${esc(sup)} جاب كذا عدد كذا</p>`;
    return;
  }

  if (vrec.state === 'ready') {
    box.innerHTML = `
      <div class="rec-ready">
        <audio controls src="${vrec.url}" style="width:100%"></audio>
        <div class="field" style="margin-top:10px">
          <label for="voiceNote">ملاحظة قصيرة (اختياري)</label>
          <input id="voiceNote" placeholder="مثال: ٢٥ كيلو شنط شفاف" value="${esc(vrec.note || '')}" />
        </div>
        <div class="field" style="margin-top:10px">
          <label for="voicePhoto">صورة البوليصة (من الكاميرا)</label>
          <input id="voicePhoto" type="file" accept="image/*" capture="environment" />
          <div id="voicePhotoPrev">${vrec.photoUrl ? `<img class="photo-thumb" src="${vrec.photoUrl}" alt="البوليصة" />` : ''}</div>
        </div>
        <div class="grid2" style="margin-top:10px">
          <button class="btn btn-ghost" type="button" data-act="voice-again">سجّل تاني</button>
          <button class="btn btn-gold" type="button" data-act="voice-send">ابعت لصاحب المصنع</button>
        </div>
        <p class="err" id="voiceErr"></p>
      </div>`;
    return;
  }

  box.innerHTML = `
    <button class="rec-btn" data-act="voice-start">🎤<span>اضغط واتكلم — ${esc(sup)}</span></button>
    <p class="rec-hint">اضغط، قول «${esc(sup)} جاب كذا عدد كذا»، واضغط تاني عشان توقف. أقصى حاجة دقيقة.</p>`;
}

async function shrinkImage(file, maxSide = 1400, quality = 0.72) {
  try {
    let src = null;
    if (window.createImageBitmap) {
      src = await createImageBitmap(file).catch(() => null);
    }
    if (!src) {
      src = await new Promise((res, rej) => {
        const img = new Image();
        const u = URL.createObjectURL(file);
        img.onload = () => { URL.revokeObjectURL(u); res(img); };
        img.onerror = (e) => { URL.revokeObjectURL(u); rej(e); };
        img.src = u;
      });
    }
    const w0 = src.width || 1200;
    const h0 = src.height || 1600;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(src, 0, 0, w, h);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    return blob || file;
  } catch (e) {
    return file;
  }
}

async function onVoicePhoto(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  const prev = $('#voicePhotoPrev');
  if (prev) prev.innerHTML = '<span class="hint">بيجهّز الصورة…</span>';
  const blob = await shrinkImage(file);
  if (vrec.photoUrl) { try { URL.revokeObjectURL(vrec.photoUrl); } catch (e) { /* ignore */ } }
  vrec.photoBlob = blob;
  vrec.photoUrl = URL.createObjectURL(blob);
  if (prev) prev.innerHTML = `<img class="photo-thumb" src="${vrec.photoUrl}" alt="البوليصة" />`;
}

function closeViewer() {
  const el = $('#imgView');
  if (el) el.remove();
}

async function openVoicePhoto(id) {
  const entry = (ui.stockVoice || []).find((x) => x.id === id);
  if (!entry) return;
  try {
    const blob = await store.getStockVoicePhoto(entry);
    if (!blob) { toast('مفيش صورة محفوظة للتسجيل ده', true); return; }
    closeViewer();
    const url = URL.createObjectURL(blob);
    const box = document.createElement('div');
    box.id = 'imgView';
    box.className = 'img-view';
    box.innerHTML = `<img src="${url}" alt="البوليصة" /><button class="img-close" type="button">✕</button>`;
    box.addEventListener('click', () => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } closeViewer(); });
    document.body.appendChild(box);
  } catch (e) {
    toast('مش قادر أفتح الصورة', true);
  }
}

async function vrecStart() {
  if (!ui.stockSupplier || ui.stockSupplier === 'all') { toast('اختار المورد الأول', true); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    toast('المتصفح ده مش بيسجل صوت', true);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
      : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    vrec.mr = mr;
    vrec.chunks = [];
    vrec.stream = stream;
    vrec.mime = mr.mimeType || mime || 'audio/webm';
    mr.ondataavailable = (e) => { if (e.data && e.data.size) vrec.chunks.push(e.data); };
    mr.onstop = () => {
      try { vrec.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ }
      vrec.blob = new Blob(vrec.chunks, { type: vrec.mime });
      vrec.url = URL.createObjectURL(vrec.blob);
      vrec.state = 'ready';
      vrec.painted = '';
      paintVoice();
    };
    mr.start();
    vrec.state = 'recording';
    vrec.startedAt = Date.now();
    vrec.secs = 0;
    vrec.painted = '';
    paintVoice();
    clearInterval(vrec.timer);
    vrec.timer = setInterval(() => {
      vrec.secs = Math.floor((Date.now() - vrec.startedAt) / 1000);
      const el = $('#voiceTime');
      if (el) el.textContent = `0:${String(Math.min(59, vrec.secs)).padStart(2, '0')}`;
      if (vrec.secs >= VOICE_MAX_SECS) vrecStop();
    }, 500);
  } catch (e) {
    toast('مش قادر أفتح المايك — اسمح للمتصفح بالوصول للمايك', true);
  }
}

function vrecStop() {
  clearInterval(vrec.timer);
  if (vrec.mr && vrec.mr.state !== 'inactive') vrec.mr.stop();
}

/* --- حفظ مؤقت للوارد لو النت فصل (Offline Queue) --- */
const OQ_DB = 'elawdy-offline-q';
const OQ_STORE = 'voice_queue';

function oqOpen() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(OQ_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(OQ_STORE)) {
        req.result.createObjectStore(OQ_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

async function oqAdd(item) {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readwrite');
    tx.objectStore(OQ_STORE).add({ ...item, createdAt: Date.now() });
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function oqAll() {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readonly');
    const req = tx.objectStore(OQ_STORE).getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = () => rej(req.error);
  });
}

async function oqDel(id) {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readwrite');
    tx.objectStore(OQ_STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

let oqFlushing = false;
async function flushOfflineQueue() {
  if (oqFlushing || !navigator.onLine) return;
  oqFlushing = true;
  try {
    const items = await oqAll();
    if (!items.length) return;
    let sent = 0;
    for (const item of items) {
      try {
        await store.createStockVoice({
          supplier: item.supplier,
          note: item.note,
          mime: item.mime,
          durationMs: item.durationMs,
          blob: item.blob,
          photo: item.photo || null
        });
        await oqDel(item.id);
        sent++;
      } catch (e) {
        if (!navigator.onLine) break;
      }
    }
    if (sent > 0) toast(`تم إرسال ${sent} وارد محفوظ تلقائياً ✔`);
  } catch (e) { /* ignore */ } finally {
    oqFlushing = false;
  }
}

window.addEventListener('online', () => { flushOfflineQueue(); });

async function vrecSend() {
  const noteEl = $('#voiceNote');
  vrec.note = noteEl ? noteEl.value : '';
  const sup = ui.stockSupplier;
  if (!sup || sup === 'all') { toast('اختار المورد الأول', true); return; }
  if (!vrec.blob || !vrec.blob.size) { toast('سجّل حاجة الأول', true); return; }
  const btn = document.querySelector('[data-act="voice-send"]');
  const err = $('#voiceErr');
  if (btn) { btn.disabled = true; btn.textContent = 'بيتبعت…'; }

  const payload = {
    supplier: sup, note: vrec.note, mime: vrec.mime, durationMs: vrec.secs * 1000,
    blob: vrec.blob, photo: vrec.photoBlob
  };

  if (!navigator.onLine) {
    try {
      await oqAdd(payload);
      toast('النت فاصل — اتحفظ على الموبايل وهيتبعت تلقائياً أول ما النت يرجع ✔');
      vrecReset();
      paintVoice();
      return;
    } catch (e) { /* fallback to normal error */ }
  }

  try {
    await store.createStockVoice(payload);
    toast('اتبعت ✔ صاحب المصنع هيسمعه');
    vrecReset();
    paintVoice();
  } catch (e) {
    const msg = String(e && (e.code || e.message) || '');
    if (!navigator.onLine || /network|offline|unavailable|fetch/i.test(msg)) {
      try {
        await oqAdd(payload);
        toast('النت ضعيف — اتحفظ على الموبايل وهيتبعت تلقائياً أول ما النت يرجع ✔');
        vrecReset();
        paintVoice();
        return;
      } catch (qe) { /* ignore */ }
    }
    if (err) err.textContent = authError(e);
    toast(authError(e), true);
    if (btn) { btn.disabled = false; btn.textContent = 'ابعت لصاحب المصنع'; }
  }
}

async function playVoice(id) {
  const entry = (ui.stockVoice || []).find((x) => x.id === id);
  if (!entry) return;
  try {
    const blob = await store.getStockVoiceAudio(entry);
    if (!blob) { toast('مفيش تسجيل محفوظ للتسجيل ده', true); return; }
    if (vrec.audioEl) { try { vrec.audioEl.pause(); } catch (e) { /* ignore */ } }
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    vrec.audioEl = a;
    a.onended = () => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } };
    await a.play();
  } catch (e) {
    toast('مش قادر أشغل التسجيل', true);
  }
}

function paintStock() {
  paintSupplierBar();
  paintVoice();

  const typedLabel = $('#typedSupplier');
  if (typedLabel) {
    typedLabel.textContent = (ui.stockSupplier && ui.stockSupplier !== 'all') ? ui.stockSupplier : 'اختار المورد من فوق';
  }

  const list = $('#stockList');
  if (!list) return;
  const isAdmin = profile && profile.role === 'admin';
  const feed = feedFor(ui.stockSupplier);
  const chip = $('#stockChip');
  if (chip) chip.textContent = feed.length ? `${feed.length} سجل` : 'فاضي';

  if (!feed.length) {
    list.innerHTML = ui.stockSupplier
      ? '<div class="empty">لسه مفيش وارد من المورد ده.</div>'
      : '<div class="empty">اختار المورد من فوق عشان تشوف اللي جابه.</div>';
    stockSuggestions();
    return;
  }

  list.innerHTML = feed.map((e) => {
    if (e.kind === 'voice') {
      return `
    <div class="row">
      <div class="row-main">
        <div class="row-title">🎤 تسجيل صوتي${e.note ? ` — ${esc(e.note)}` : ''}</div>
        <div class="row-sub">${esc(e.supplier || '')} · سجله ${esc(e.workerName || '')}${e.createdAt ? ` — ${fmtDateTime(e.createdAt)}` : ''}${e.durationMs ? ` · ${Math.round(e.durationMs / 1000)} ثانية` : ''}</div>
      </div>
      <div class="row-side">
        <button class="btn btn-ghost btn-sm" type="button" data-act="voice-play" data-id="${e.id}">▶ اسمع</button>
        ${e.photoChunks ? `<button class="btn btn-ghost btn-sm" type="button" data-act="voice-photo" data-id="${e.id}">📷 البوليصة</button>` : ''}
        ${isAdmin ? `<button class="del${ui.stockDelVoice === e.id ? ' armed' : ''}" type="button" data-act="voice-del" data-id="${e.id}">${ui.stockDelVoice === e.id ? 'متأكد؟' : 'حذف'}</button>` : ''}
      </div>
    </div>`;
    }
    return `
    <div class="row">
      <div class="row-main">
        <div class="row-title">${esc(e.item)} <span class="qty">${qtyLabel(e.qty)} ${esc(e.unit || '')}</span></div>
        <div class="row-sub">${esc(e.supplier || '')} · سجله ${esc(e.workerName || '')}${e.createdAt ? ` — ${fmtDateTime(e.createdAt)}` : ''}</div>
      </div>
      ${isAdmin ? `<button class="del${ui.stockDel === e.id ? ' armed' : ''}" type="button" data-act="stock-del" data-id="${e.id}">${ui.stockDel === e.id ? 'متأكد؟' : 'حذف'}</button>` : ''}
    </div>`;
  }).join('');
  stockSuggestions();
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

  if (act === 'stock-unit') {
    ui.stockUnit = el.dataset.unit;
    $$('[data-act="stock-unit"]').forEach((b) => b.classList.toggle('on', b === el));
    return;
  }

  if (act === 'stock-supplier') {
    const sup = el.dataset.sup;
    if (ui.stockSupplier !== sup) {
      if (vrec.state !== 'idle') vrecReset();
      ui.stockSupplier = sup;
      paintStock();
    }
    return;
  }

  if (act === 'voice-start') { await vrecStart(); return; }
  if (act === 'voice-stop') { vrecStop(); return; }
  if (act === 'voice-again') { vrecReset(); paintVoice(); return; }
  if (act === 'voice-send') { await vrecSend(); return; }

  if (act === 'voice-photo') {
    el.disabled = true;
    await openVoicePhoto(el.dataset.id);
    el.disabled = false;
    return;
  }

  if (act === 'voice-play') {
    el.disabled = true;
    await playVoice(el.dataset.id);
    el.disabled = false;
    return;
  }

  if (act === 'voice-del') {
    const id = el.dataset.id;
    if (!id) return;
    if (ui.stockDelVoice !== id) {
      ui.stockDelVoice = id;
      paintStock();
      toast('دوس تاني عشان يتحذف');
      setTimeout(() => { if (ui.stockDelVoice === id) { ui.stockDelVoice = null; paintStock(); } }, 4000);
      return;
    }
    ui.stockDelVoice = null;
    try { await store.removeStockVoice(id); toast('اتحذف'); }
    catch (e) { toast(authError(e), true); }
    paintStock();
    return;
  }

  if (act === 'stock-del') {
    const id = el.dataset.id;
    if (!id) return;
    if (ui.stockDel !== id) {
      ui.stockDel = id;
      paintStock();
      toast('دوس تاني عشان يتحذف');
      setTimeout(() => { if (ui.stockDel === id) { ui.stockDel = null; paintStock(); } }, 4000);
      return;
    }
    ui.stockDel = null;
    try { await store.removeStockIn(id); toast('اتحذف'); }
    catch (e) { toast(authError(e), true); }
    paintStock();
    return;
  }

  if (act === 'rec-start') { await recStart(); return; }
  if (act === 'rec-stop') { recStop(); return; }
  if (act === 'rec-again') { recReset(); paintRec(); return; }
  if (act === 'rec-send') { await recSend(); return; }
  if (act === 'short-play') { el.disabled = true; await playShortage(el.dataset.id); el.disabled = false; return; }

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

document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el && el.id === 'voicePhoto') await onVoicePhoto(el);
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

  if (form.id === 'stockForm') {
    const err = $('#stockErr');
    const btn = form.querySelector('button[type="submit"]');
    const supplier = ui.stockSupplier && ui.stockSupplier !== 'all' ? ui.stockSupplier : '';
    const item = form.item.value.trim();
    const qty = Number(form.qty.value);
    err.textContent = '';
    if (!supplier) { err.textContent = 'اختار المورد من فوق الأول'; return; }
    if (!item) { err.textContent = 'اكتب اسم الصنف'; form.item.focus(); return; }
    if (!(qty > 0)) { err.textContent = 'اكتب الكمية أو الوزن'; form.qty.focus(); return; }
    btn.disabled = true;
    btn.textContent = 'بيتسجل…';
    try {
      await store.createStockIn({ supplier, item, qty, unit: ui.stockUnit });
      form.item.value = '';
      form.qty.value = '';
      toast('اتسجل ✓');
      setTimeout(() => { const s = $('#stockItem'); if (s) s.focus(); }, 60);
    } catch (e) {
      err.textContent = authError(e);
    } finally {
      btn.disabled = false;
      btn.textContent = 'سجّل الوارد';
    }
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

  // أي اشتراك بيفشل ما يوقّفش التطبيق — بنسجله ونكمل
  const sub = (fn) => {
    try { unsubs.push(fn()); } catch (e) { console.error('sub', e); }
  };
  const watch = (fn, apply) => sub(() => fn((l) => { apply(l); paint(); }));

  if (!profile) return;

  flushOfflineQueue();

  // إشعارات فورية على الموبايل عند وصول تنبيه جديد
  const seenNotifIds = new Set();
  let notifReady = false;
  function showDeviceNotif(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body: body || '', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar' };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, opts)).catch(() => {
        try { new Notification(title, opts); } catch (e) { /* ignore */ }
      });
    } else {
      try { new Notification(title, opts); } catch (e) { /* ignore */ }
    }
  }
  if ('Notification' in window && Notification.permission === 'default') {
    document.addEventListener('click', () => {
      if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    }, { once: true });
  }

  if (profile.role === 'worker') {
    watch((cb) => store.watchTasks(profile.uid, cb), (l) => { ui.tasks = l; });
    watch((cb) => store.watchDeductions(profile.uid, cb), (l) => { ui.deductions = l; });
    watch((cb) => store.watchAdvances(profile.uid, cb), (l) => { ui.advances = l; });
    watch((cb) => store.watchNotifications(profile.uid, cb), (l) => {
      if (!notifReady) {
        l.forEach((n) => seenNotifIds.add(n.id));
        notifReady = true;
      } else {
        l.filter((n) => !n.read && !seenNotifIds.has(n.id)).forEach((n) => {
          seenNotifIds.add(n.id);
          showDeviceNotif(n.title || 'إشعار جديد', n.body || '');
        });
      }
      ui.notifications = l;
    });
    watch((cb) => store.watchShortages(profile.uid, cb), (l) => { ui.shortages = l; });
    watch((cb) => store.watchStockIn(cb), (l) => { ui.stockIn = l; });
    watch((cb) => store.watchStockVoice(cb), (l) => { ui.stockVoice = l; });
  } else if (profile.role === 'admin') {
    watch((cb) => store.watchWorkers(cb), (l) => { ui.workers = l; });
    watch((cb) => store.watchTasks(null, cb), (l) => { ui.tasks = l; });
    watch((cb) => store.watchDeductions(null, cb), (l) => { ui.deductions = l; });
    watch((cb) => store.watchAdvances(null, cb), (l) => { ui.advances = l; });
    watch((cb) => store.watchShortages(null, cb), (l) => { ui.shortages = l; });
    watch((cb) => store.watchStockIn(cb), (l) => { ui.stockIn = l; });
    watch((cb) => store.watchStockVoice(cb), (l) => { ui.stockVoice = l; });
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
