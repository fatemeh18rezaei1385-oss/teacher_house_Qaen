import { normalizeDigits } from './normalizeDigits.js';

const DIV = (a, b) => Math.trunc(a / b);
const MOD = (a, b) => a - Math.trunc(a / b) * b;

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
  1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    return null;
  }

  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + DIV(jump, 33) * 8 + DIV(MOD(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + DIV(n, 33) * 8 + DIV(MOD(n, 33) + 3, 4);
  if (MOD(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = DIV(gy, 4) - DIV((DIV(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + DIV(jump + 4, 33) * 33;
  }
  let leap = MOD(MOD(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d =
    DIV((gy + DIV(gm - 8, 6) + 100100) * 1461, 4) +
    DIV(153 * MOD(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - DIV(DIV(gy + 100100 + DIV(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + DIV(DIV(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = DIV(MOD(j, 1461), 4) * 5 + 308;
  const gd = DIV(MOD(i, 153), 5) + 1;
  const gm = MOD(DIV(i, 153), 12) + 1;
  const gy = DIV(j, 1461) - 100100 + DIV(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  if (!r) return null;
  return (
    g2d(r.gy, 3, r.march) +
    (jm - 1) * 31 -
    DIV(jm, 7) * (jm - 7) +
    jd -
    1
  );
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  if (!r) return null;
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + DIV(k, 31);
      const jd = MOD(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  const jm = 7 + DIV(k, 30);
  const jd = MOD(k, 30) + 1;
  return { jy, jm, jd };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function isValidJalaliDate(jy, jm, jd) {
  if (jm < 1 || jm > 12 || jd < 1) return false;
  const r = jalCal(jy);
  if (!r) return false;
  const maxDay = jm <= 6 ? 31 : jm <= 11 ? 30 : r.leap === 0 ? 30 : 29;
  return jd <= maxDay;
}

export function isValidGregorianDate(gy, gm, gd) {
  if (gm < 1 || gm > 12 || gd < 1 || gd > 31) return false;
  const date = new Date(Date.UTC(gy, gm - 1, gd));
  return (
    date.getUTCFullYear() === gy &&
    date.getUTCMonth() === gm - 1 &&
    date.getUTCDate() === gd
  );
}

/**
 * تبدیل ورودی تاریخ شمسی (YYYY/MM/DD) یا میلادی (YYYY-MM-DD) به هر دو قالب استاندارد و تعداد روز ژولین.
 * @param {string} rawDate
 * @returns {{ jalali: string, gregorian: string, jdn: number } | null}
 */
export function parseReservationDate(rawDate) {
  if (typeof rawDate !== 'string') return null;
  const normalized = normalizeDigits(rawDate).trim();

  // فرمت شمسی YYYY/MM/DD
  const jalaliMatch = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(normalized);
  if (jalaliMatch) {
    const jy = Number.parseInt(jalaliMatch[1], 10);
    const jm = Number.parseInt(jalaliMatch[2], 10);
    const jd = Number.parseInt(jalaliMatch[3], 10);
    if (!isValidJalaliDate(jy, jm, jd)) return null;
    const jdn = j2d(jy, jm, jd);
    if (jdn === null) return null;
    const g = d2g(jdn);
    return {
      jalali: `${jy}/${pad2(jm)}/${pad2(jd)}`,
      gregorian: `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`,
      jdn,
    };
  }

  // فرمت میلادی YYYY-MM-DD
  const gregMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (gregMatch) {
    const gy = Number.parseInt(gregMatch[1], 10);
    const gm = Number.parseInt(gregMatch[2], 10);
    const gd = Number.parseInt(gregMatch[3], 10);
    if (!isValidGregorianDate(gy, gm, gd)) return null;
    const jdn = g2d(gy, gm, gd);
    const j = d2j(jdn);
    if (!j) return null;
    return {
      jalali: `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`,
      gregorian: `${gy}-${pad2(gm)}-${pad2(gd)}`,
      jdn,
    };
  }

  return null;
}

/**
 * محاسبه تعداد شب بین تاریخ ورود و خروج.
 */
export function calculateNights(checkInParsed, checkOutParsed) {
  return checkOutParsed.jdn - checkInParsed.jdn;
}

/**
 * دریافت تاریخ شمسی امروز (YYYY/MM/DD) در منطقه زمانی Asia/Tehran.
 * @returns {string}
 */
export function getTodayJalali() {
  const tehranIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const parsed = parseReservationDate(tehranIso);
  return parsed ? parsed.jalali : '1405/01/01';
}
