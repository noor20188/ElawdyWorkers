// أدوات التاريخ والوقت — كل الحسابات بتوقيت القاهرة

export const TZ = 'Africa/Cairo';

const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MO = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export const p2 = (n) => String(n).padStart(2, '0');

/** الوقت الحالي في القاهرة كـ Date بنفس أرقام الساعة المحلية */
export function cairoNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return new Date(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
}

export const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** يوم العمل في القاهرة: 2026-12-20 */
export function dayId(now = new Date()) { return ymd(cairoNow(now)); }

/** بداية أسبوع القبض (الخميس) — الخميس اللي فات أو النهاردة */
export function weekStartId(now = new Date()) {
  const c = cairoNow(now);
  const back = (c.getDay() - 4 + 7) % 7;
  c.setDate(c.getDate() - back);
  return ymd(c);
}

/** من "2026-12-17" لكائن تاريخ محلي */
export function fromDayId(id) {
  const [y, m, d] = id.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function dayLabel(id) {
  const d = fromDayId(id);
  return `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`;
}

export function dayShort(id) {
  const d = fromDayId(id);
  return `${d.getDate()} ${MO[d.getMonth()]}`;
}

export function fmtTime(dateOrMs) {
  const d = cairoNow(new Date(dateOrMs));
  let h = d.getHours();
  const suffix = h < 12 ? 'ص' : 'م';
  h = h % 12 || 12;
  return `${h}:${p2(d.getMinutes())} ${suffix}`;
}

export function fmtDateTime(dateOrMs) {
  const d = cairoNow(new Date(dateOrMs));
  return `${dayShort(ymd(d))} — ${fmtTime(dateOrMs)}`;
}

export function money(n) {
  const v = Number(n || 0);
  return `${v.toLocaleString('en-US')} ج.م`;
}

export function isSameDay(ms, id = dayId()) {
  return dayId(new Date(ms)) === id;
}

/** تاريخ + وقت بتوقيت القاهرة → مللي ثانية (بيظبط نفسه لو فيه توقيت صيفي) */
export function cairoToMs(day, time = '21:00') {
  const [y, m, d] = String(day).split('-').map(Number);
  const [hh, mm] = String(time).split(':').map(Number);
  let ms = new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
  for (let i = 0; i < 2; i++) {
    const c = cairoNow(new Date(ms));
    const target = new Date(y, m - 1, d, hh, mm, 0, 0);
    const diff = target.getTime() - c.getTime();
    if (Math.abs(diff) < 60000) break;
    ms += diff;
  }
  return ms;
}
