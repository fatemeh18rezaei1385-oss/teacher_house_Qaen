/*
 * خانه معلم — کلاینت مشترک API، احراز هویت JWT و ابزارهای تاریخ/اعداد
 * تمام داده‌های عملیاتی از APIهای بک‌اند (/api/*) خوانده و ذخیره می‌شوند (بدون ذخیره داده در localStorage).
 * تنها توکن JWT با کلید barino_token در مرورگر نگهداری می‌شود.
 */
(function (global) {
  'use strict';

  var TOKEN_KEY = 'barino_token';
  var LEGACY_AUTH_KEY = 'khaneMoallemAuth';

  // وضعیت کاربر جاری (فقط در حافظه صفحه)
  var currentUser = null;
  var currentRates = {
    ceremonyHourly: 2500000,
    meetingHourly: 1000000,
    cateringWithFood: 50000,
    cateringWithoutFood: 30000,
    culturalDiscountPercent: 10,
    foodCulturalDiscountPercent: 10,
    suiteCulturalDiscount: 200000
  };

  // ---------- مدیریت توکن و ارتباط با API ----------

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function clearToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_AUTH_KEY);
      sessionStorage.removeItem(LEGACY_AUTH_KEY);
    } catch (e) {}
    currentUser = null;
  }

  function redirectToLogin() {
    if (!/login\.html$/i.test(window.location.pathname || '')) {
      window.location.replace('login.html');
    }
  }

  async function apiFetch(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    var token = getToken();

    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    var body = opts.body;
    if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    var response;
    try {
      response = await fetch(path, {
        method: opts.method || 'GET',
        headers: headers,
        body: body
      });
    } catch (networkErr) {
      var netMsg = 'اتصال به سرور برقرار نشد. لطفاً دوباره تلاش کنید.';
      if (!opts.silent) showToast(netMsg, 'error');
      var errObj = new Error(netMsg);
      errObj.status = 0;
      throw errObj;
    }

    var data = null;
    var contentType = response.headers.get('content-type') || '';
    if (contentType.indexOf('application/json') !== -1) {
      try {
        data = await response.json();
      } catch (e) {
        data = null;
      }
    }

    if (response.status === 401) {
      clearToken();
      if (!opts.noRedirect) redirectToLogin();
      var authErr = new Error((data && data.message) || 'نشست کاربری منقضی شده است. لطفاً دوباره وارد شوید.');
      authErr.status = 401;
      authErr.data = data;
      throw authErr;
    }

    if (!response.ok) {
      var errMsg =
        (data && data.message) ||
        (response.status === 403
          ? 'شما اجازه دسترسی به این عملیات را ندارید.'
          : response.status === 404
            ? 'اطلاعات مورد نظر یافت نشد.'
            : response.status === 409
              ? 'تداخل در ثبت اطلاعات وجود دارد.'
              : response.status === 503
                ? 'پایگاه داده در حال حاضر در دسترس نیست.'
                : 'خطا در انجام عملیات.');
      if (!opts.silent) showToast(errMsg, 'error');
      var httpErr = new Error(errMsg);
      httpErr.status = response.status;
      httpErr.data = data;
      throw httpErr;
    }

    return data;
  }

  async function requireSession() {
    var token = getToken();
    if (!token) {
      clearToken();
      redirectToLogin();
      return null;
    }
    try {
      var user = await apiFetch('/api/auth/me', { silent: true });
      currentUser = user;
      return user;
    } catch (err) {
      if (err && err.status === 401) return null;
      showToast((err && err.message) || 'بررسی نشست کاربری با خطا مواجه شد.', 'error');
      return null;
    }
  }

  async function logout() {
    try {
      if (getToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST', silent: true, noRedirect: true });
      }
    } catch (e) {
      // خطای خروج سمت سرور نباید مانع پاک شدن توکن سمت کلاینت شود
    } finally {
      clearToken();
      window.location.href = 'login.html';
    }
  }

  function getCurrentUser() {
    return currentUser;
  }

  function isAdmin() {
    return Boolean(currentUser && currentUser.role === 'ADMIN');
  }

  // دریافت تنظیمات نرخ‌ها از سرور و همگام‌سازی در حافظه صفحه
  async function loadServerSettings() {
    try {
      var map = await apiFetch('/api/settings', { silent: true });
      if (map && typeof map === 'object') {
        if (isFinite(Number(map.ceremony_hourly_rate_wedding))) {
          currentRates.ceremonyHourly = Number(map.ceremony_hourly_rate_wedding);
        } else if (isFinite(Number(map.ceremony_hourly_rate))) {
          currentRates.ceremonyHourly = Number(map.ceremony_hourly_rate);
        }
        if (isFinite(Number(map.ceremony_hourly_rate_office))) {
          currentRates.meetingHourly = Number(map.ceremony_hourly_rate_office);
        } else if (isFinite(Number(map.meeting_hourly_rate))) {
          currentRates.meetingHourly = Number(map.meeting_hourly_rate);
        }
        if (isFinite(Number(map.ceremony_reception_with_food))) {
          currentRates.cateringWithFood = Number(map.ceremony_reception_with_food);
        } else if (isFinite(Number(map.catering_with_food_per_person))) {
          currentRates.cateringWithFood = Number(map.catering_with_food_per_person);
        }
        if (isFinite(Number(map.ceremony_reception_without_food))) {
          currentRates.cateringWithoutFood = Number(map.ceremony_reception_without_food);
        } else if (isFinite(Number(map.catering_without_food_per_person))) {
          currentRates.cateringWithoutFood = Number(map.catering_without_food_per_person);
        }
        if (isFinite(Number(map.cultural_discount_percent))) {
          currentRates.culturalDiscountPercent = Number(map.cultural_discount_percent);
        }
        if (isFinite(Number(map.food_cultural_discount_percent))) {
          currentRates.foodCulturalDiscountPercent = Number(map.food_cultural_discount_percent);
        }
        if (isFinite(Number(map.suite_cultural_discount))) {
          currentRates.suiteCulturalDiscount = Number(map.suite_cultural_discount);
        } else if (isFinite(Number(map.suite_cultural_discount_per_night))) {
          currentRates.suiteCulturalDiscount = Number(map.suite_cultural_discount_per_night);
        }
      }
      return map || {};
    } catch (e) {
      return {};
    }
  }

  function getHallRates() {
    return {
      ceremonyHourly: currentRates.ceremonyHourly,
      meetingHourly: currentRates.meetingHourly,
      cateringWithFood: currentRates.cateringWithFood,
      cateringWithoutFood: currentRates.cateringWithoutFood
    };
  }

  // ---------- قالب‌بندی اعداد و مبالغ ----------

  function faNum(n) {
    var num = Number(n);
    if (!isFinite(num)) return String(n);
    return faDigits(groupThousands(num));
  }

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  // ---------- انواع مراسم (نگاشت کلید فرانت‌اند ↔ بک‌اند) ----------

  var HALL_EVENT_TYPES = [
    { key: 'ceremony', apiType: 'wedding', label: 'عقد / عروسی / شادی', hourlyRate: 2500000 },
    { key: 'mourning', apiType: 'condolence', label: 'ختم / تعزیه', hourlyRate: 2500000 },
    { key: 'meeting', apiType: 'office', label: 'جلسه اداری', hourlyRate: 1000000 }
  ];

  function getHallEventTypes() { return HALL_EVENT_TYPES; }

  function getHallEventType(key) {
    for (var i = 0; i < HALL_EVENT_TYPES.length; i++) {
      if (HALL_EVENT_TYPES[i].key === key || HALL_EVENT_TYPES[i].apiType === key) {
        return HALL_EVENT_TYPES[i];
      }
    }
    return null;
  }

  // ---------- محاسبه‌های پیش‌نمایش سمت کلاینت (محاسبه نهایی سمت سرور است) ----------

  function computePrice(suite, isCultural, nights, manualPercent) {
    if (!suite || nights < 1) {
      return { base: 0, culturalDiscount: 0, manualDiscount: 0, total: 0, percent: 0, nights: 0 };
    }
    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var freeRate = Number(suite.base_price != null ? suite.base_price : suite.free) || 0;
    var culturalRate = Number(suite.cultural_price != null ? suite.cultural_price : suite.cultural);
    var perNightDiscount = isFinite(culturalRate)
      ? Math.max(freeRate - culturalRate, 0)
      : currentRates.suiteCulturalDiscount;

    var base = freeRate * nights;
    var culturalDiscount = isCultural ? perNightDiscount * nights : 0;
    var afterCultural = Math.max(base - culturalDiscount, 0);
    var manualDiscount = Math.round(afterCultural * percent / 100);
    var total = Math.max(afterCultural - manualDiscount, 0);

    return {
      base: base,
      culturalDiscount: culturalDiscount,
      manualDiscount: manualDiscount,
      total: total,
      percent: percent,
      nights: nights
    };
  }

  function computeFoodPrice(food, quantity, isCultural, manualPercent) {
    var qty = Math.max(1, Math.floor(Number(quantity) || 0));
    if (!food) return { base: 0, culturalDiscount: 0, manualDiscount: 0, total: 0, percent: 0, quantity: qty };

    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var base = (Number(food.price) || 0) * qty;
    var discPct = currentRates.foodCulturalDiscountPercent;
    var culturalDiscount = isCultural ? Math.round(base * discPct / 100) : 0;
    var afterCultural = Math.max(base - culturalDiscount, 0);
    var manualDiscount = Math.round(afterCultural * percent / 100);
    var total = Math.max(afterCultural - manualDiscount, 0);

    return {
      base: base,
      culturalDiscount: culturalDiscount,
      manualDiscount: manualDiscount,
      total: total,
      percent: percent,
      quantity: qty
    };
  }

  function computeCateringPrice(unitPrice, quantity, isCultural, manualPercent) {
    var qty = Math.max(1, Math.floor(Number(quantity) || 0));
    var unit = Number(unitPrice);
    if (!isFinite(unit) || unit < 0) unit = 0;
    unit = Math.round(unit);

    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var base = unit * qty;
    var culturalDiscount = isCultural ? Math.round(base * currentRates.culturalDiscountPercent / 100) : 0;
    var afterCultural = Math.max(base - culturalDiscount, 0);
    var manualDiscount = percent > 0 ? Math.round(afterCultural * percent / 100) : 0;
    var total = Math.max(afterCultural - manualDiscount, 0);

    return {
      unitPrice: unit,
      quantity: qty,
      base: base,
      culturalDiscount: culturalDiscount,
      manualDiscount: manualDiscount,
      total: total,
      percent: percent
    };
  }

  function computeHallPrice(eventKey, hasFood, hours, guests, isCultural, manualPercent, foods) {
    var type = getHallEventType(eventKey);

    var h = Number(hours);
    if (!isFinite(h) || h < 0) h = 0;
    var g = Number(guests);
    if (!isFinite(g) || g < 0) g = 0;
    g = Math.floor(g);

    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var rates = getHallRates();
    var hourlyRate = type ? (type.key === 'meeting' ? rates.meetingHourly : rates.ceremonyHourly) : 0;
    if (hasFood) hourlyRate = 0;
    var hourlyCost = Math.round(hourlyRate * h);

    var cateringRate = hasFood ? rates.cateringWithFood : rates.cateringWithoutFood;
    var cateringCost = cateringRate * g;

    var foodCost = 0;
    var foodItems = Array.isArray(foods) ? foods : [];
    if (hasFood) {
      foodItems.forEach(function (item) {
        var q = Number(item && item.quantity);
        var p = Number(item && item.price);
        if (isFinite(q) && q > 0 && isFinite(p) && p > 0) foodCost += Math.round(p * q);
      });
    }

    var subtotal = hasFood ? (foodCost + cateringCost) : (hourlyCost + cateringCost);
    var culturalDiscount = isCultural ? Math.round(subtotal * currentRates.culturalDiscountPercent / 100) : 0;
    var afterCultural = Math.max(subtotal - culturalDiscount, 0);
    var manualDiscount = percent > 0 ? Math.round(afterCultural * percent / 100) : 0;
    var total = Math.max(afterCultural - manualDiscount, 0);

    return {
      hourlyRate: hourlyRate,
      hourlyCost: hourlyCost,
      foodCost: foodCost,
      foodItems: foodItems,
      cateringRate: cateringRate,
      cateringCost: cateringCost,
      subtotal: subtotal,
      culturalDiscount: culturalDiscount,
      manualDiscount: manualDiscount,
      total: total,
      percent: percent,
      hours: h,
      guests: g
    };
  }

  function isLowStock(item) {
    var stock = Number(item && (item.current_stock != null ? item.current_stock : item.stock)) || 0;
    var min = item && (item.min_stock != null ? Number(item.min_stock) : (item.minStock != null ? Number(item.minStock) : 2));
    return stock <= min;
  }

  // ---------- تقویم جلالی (شمسی) ----------

  var JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
      + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div(mod(j, 1461), 4) * 5 + 308;
    var gd = div(mod(i, 153), 5) + 1;
    var gm = mod(div(i, 153), 12) + 1;
    var gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }

  function jalCal(jy, withoutLeap) {
    var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    var bl = breaks.length;
    var gy = jy + 621;
    var leapJ = -14;
    var jp = breaks[0];
    var jm, jump, leap, leapG, march, n, i;

    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('سال جلالی نامعتبر: ' + jy);

    for (i = 1; i < bl; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;

    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;

    if (!withoutLeap) {
      if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
      leap = mod(mod(n + 1, 33) - 1, 4);
      if (leap === -1) leap = 4;
    }

    return { leap: leap, gy: gy, march: march };
  }

  function j2d(jy, jm, jd) {
    var r = jalCal(jy, true);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    var gy = d2g(jdn).gy;
    var jy = gy - 621;
    var r = jalCal(jy, false);
    var jdn1f = g2d(gy, 3, r.march);
    var jd, jm, k;

    k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + div(k, 31);
        jd = mod(k, 31) + 1;
        return { jy: jy, jm: jm, jd: jd };
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }

  function toJalaali(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function toGregorian(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }
  function isLeapJalaaliYear(jy) { return jalCal(jy, false).leap === 0; }

  function jalaaliMonthLength(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isLeapJalaaliYear(jy) ? 30 : 29;
  }

  function faDigits(str) {
    return String(str).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; });
  }

  function toEnglishDigits(str) {
    return String(str || '')
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
  }

  function normalizeDigits(value) {
    return toEnglishDigits(value);
  }

  function groupThousands(value) {
    var text = String(value == null ? '' : value).trim();
    var negative = text.charAt(0) === '-';
    if (negative) text = text.slice(1);
    var parts = text.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (negative ? '−' : '') + parts.join('.');
  }

  function normalizeTimeValue(value) {
    var text = normalizeDigits(value).trim().replace(/[\s.٫،:]+/g, ':');
    if (!text || text === ':') return '';
    var m = text.match(/^(\d{1,2})(?::?(\d{1,2}))?$/);
    if (!m) return '';
    var h = Number(m[1]);
    var min = m[2] ? Number(m[2]) : 0;
    if (h > 23 || min > 59) return '';
    return pad2(h) + ':' + pad2(min);
  }

  function normalizeDateValue(value) {
    var text = normalizeDigits(value).trim().replace(/[.\-]/g, '/').replace(/\s*\/\s*/g, '/');
    var m = text.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return '';
    var p = parseJalali(m[1] + '/' + m[2] + '/' + m[3]);
    return p ? p.jy + '/' + pad2(p.jm) + '/' + pad2(p.jd) : '';
  }

  function jalaliToGregorianIso(jalaliStr) {
    var p = parseJalali(jalaliStr);
    if (!p) return null;
    var g = toGregorian(p.jy, p.jm, p.jd);
    return g.gy + '-' + pad2(g.gm) + '-' + pad2(g.gd);
  }

  function jalaliToIsoTehran(jalaliStr, timeStr) {
    var isoDate = jalaliToGregorianIso(jalaliStr);
    var t = normalizeTimeValue(timeStr || '00:00') || '00:00';
    if (!isoDate) return null;
    return isoDate + 'T' + t + ':00+03:30';
  }

  function isNumericInput(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    var type = String(el.type || '').toLowerCase();
    var mode = String(el.getAttribute('inputmode') || '').toLowerCase();
    return type === 'number' || type === 'tel' || mode === 'numeric' || mode === 'decimal' ||
      el.hasAttribute('data-time') || el.hasAttribute('data-date');
  }

  function isDecimalInput(el) {
    return String(el.getAttribute('inputmode') || '').toLowerCase() === 'decimal';
  }

  function upgradeNumberInputs(root) {
    var inputs = (root || document).querySelectorAll('input[type="number"]');
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (!el.getAttribute('inputmode')) {
        el.setAttribute('inputmode', String(el.step || '').indexOf('.') === -1 ? 'numeric' : 'decimal');
      }
      el.type = 'text';
    }
  }

  function onDigitInput(el) {
    if (el.hasAttribute('data-time') || el.hasAttribute('data-date')) {
      var plain = normalizeDigits(el.value);
      if (plain !== el.value) el.value = plain;
      return;
    }

    var cleaned = normalizeDigits(el.value).replace(/[٬,]/g, '');

    if (el.hasAttribute('data-money')) {
      formatMoneyInput(el);
      return;
    }

    if (isDecimalInput(el)) {
      cleaned = cleaned.replace(/[^\d.]/g, '');
      var dot = cleaned.indexOf('.');
      if (dot !== -1) {
        cleaned = cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '');
      }
    } else {
      cleaned = cleaned.replace(/[^\d]/g, '');
    }
    if (cleaned !== el.value) el.value = cleaned;
  }

  function onDigitBlur(el) {
    if (el.hasAttribute('data-time')) {
      var t = normalizeTimeValue(el.value);
      if (t) el.value = faDigits(t);
      return;
    }

    if (el.hasAttribute('data-date')) {
      var d = normalizeDateValue(el.value);
      if (d) el.value = faDigits(d);
      return;
    }

    var raw = normalizeDigits(el.value).replace(/[٬,\s]/g, '');
    if (!raw) return;

    if (isDecimalInput(el)) {
      var num = Number(raw);
      if (isFinite(num)) el.value = faDigits(String(Math.round(num * 100) / 100));
      return;
    }

    if (String(el.type || '').toLowerCase() === 'tel') {
      el.value = faDigits(raw);
      return;
    }

    var digits = raw.replace(/\D/g, '');
    if (!digits) return;
    el.value = faDigits(groupThousands(digits));
  }

  var digitInputsReady = false;

  function formatMoneyInput(el) {
    var caret = el.selectionStart;
    var raw = el.value;
    var digitsBeforeCaret = normalizeDigits(raw.slice(0, caret == null ? raw.length : caret)).replace(/\D/g, '').length;
    var digits = normalizeDigits(raw).replace(/\D/g, '');
    var formatted = digits ? faDigits(groupThousands(digits)) : '';
    if (formatted === raw) return;
    el.value = formatted;
    var pos = 0;
    var seen = 0;
    while (pos < formatted.length && seen < digitsBeforeCaret) {
      if ('۰۱۲۳۴۵۶۷۸۹'.indexOf(formatted.charAt(pos)) !== -1) seen++;
      pos++;
    }
    try { el.setSelectionRange(pos, pos); } catch (e) {}
  }

  function fillMoney(input, toman) {
    if (!input) return;
    var amount = Math.max(0, Math.round(Number(toman) || 0));
    input.value = amount ? faDigits(groupThousands(String(amount))) : '';
  }

  function moneyValue(input) {
    if (!input) return 0;
    var digits = normalizeDigits(input.value).replace(/\D/g, '');
    if (!digits) return 0;
    return Math.round(Number(digits));
  }

  function attachDigitInputs() {
    if (digitInputsReady) return;
    digitInputsReady = true;
    upgradeNumberInputs(document);

    document.addEventListener('input', function (e) {
      if (isNumericInput(e.target)) onDigitInput(e.target);
    });

    document.addEventListener('focusout', function (e) {
      if (isNumericInput(e.target)) onDigitBlur(e.target);
    });
  }

  function tehranDateParts(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) return null;
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tehran',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      var map = {};
      for (var i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      var hh = Number(map.hour);
      if (hh === 24) hh = 0;
      return {
        gy: Number(map.year),
        gm: Number(map.month),
        gd: Number(map.day),
        hh: hh,
        mm: Number(map.minute)
      };
    } catch (e) {
      return {
        gy: d.getFullYear(),
        gm: d.getMonth() + 1,
        gd: d.getDate(),
        hh: d.getHours(),
        mm: d.getMinutes()
      };
    }
  }

  function todayJalaliObj() {
    var p = tehranDateParts(new Date());
    return toJalaali(p.gy, p.gm, p.gd);
  }

  function todayJalali() {
    var t = todayJalaliObj();
    return faDigits(t.jy + '/' + pad2(t.jm) + '/' + pad2(t.jd));
  }

  function jalaliString(jy, jm, jd) {
    return faDigits(jy + '/' + pad2(jm) + '/' + pad2(jd));
  }

  function jalaliAsciiString(jy, jm, jd) {
    return jy + '/' + pad2(jm) + '/' + pad2(jd);
  }

  function parseJalali(str) {
    var s = toEnglishDigits(str).trim();
    var m = s.match(/^(\d{3,4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})$/);
    if (!m) return null;
    var jy = Number(m[1]);
    var jm = Number(m[2]);
    var jd = Number(m[3]);
    if (jy < 1200 || jy > 1600) return null;
    if (jm < 1 || jm > 12) return null;
    if (jd < 1 || jd > jalaaliMonthLength(jy, jm)) return null;
    return { jy: jy, jm: jm, jd: jd };
  }

  function jalaliDiffDays(checkIn, checkOut) {
    var a = parseJalali(checkIn);
    var b = parseJalali(checkOut);
    if (!a || !b) return null;
    return j2d(b.jy, b.jm, b.jd) - j2d(a.jy, a.jm, a.jd);
  }

  function nightsBetween(checkIn, checkOut) {
    var diff = jalaliDiffDays(checkIn, checkOut);
    if (diff === null || diff < 0) return 0;
    return diff === 0 ? 1 : diff;
  }

  function formatJalaliFromISO(iso) {
    var p = tehranDateParts(new Date(iso));
    if (!p) return '—';
    var j = toJalaali(p.gy, p.gm, p.gd);
    return jalaliString(j.jy, j.jm, j.jd) + ' - ' + faDigits(pad2(p.hh) + ':' + pad2(p.mm));
  }

  function jalaliDateOfISO(iso) {
    var p = tehranDateParts(new Date(iso));
    if (!p) return '';
    var j = toJalaali(p.gy, p.gm, p.gd);
    return jalaliString(j.jy, j.jm, j.jd);
  }

  function formatTimeFromISO(iso) {
    var p = tehranDateParts(new Date(iso));
    if (!p) return '—';
    return faDigits(pad2(p.hh) + ':' + pad2(p.mm));
  }

  function formatJalali(str) {
    var p = parseJalali(str);
    if (!p) return str || '—';
    return faDigits(p.jd) + ' ' + JALALI_MONTHS[p.jm - 1] + ' ' + faDigits(p.jy);
  }

  function isUpcomingJalali(dateStr) {
    var diff = jalaliDiffDays(todayJalali(), dateStr);
    return diff !== null && diff >= 0;
  }

  function nowTime() {
    var p = tehranDateParts(new Date());
    return pad2(p.hh) + ':' + pad2(p.mm);
  }

  // ---------- پیام شناور (Toast) ----------

  var toastTimer = null;

  function ensureToastStyle() {
    if (document.getElementById('kmToastStyle')) return;
    var style = document.createElement('style');
    style.id = 'kmToastStyle';
    style.textContent =
      '.km-toast{position:fixed;bottom:1.4rem;inset-inline-start:1.4rem;z-index:200;' +
      'max-width:min(90vw,360px);padding:.85rem 1.2rem;border-radius:12px;color:#fff;' +
      'font-family:Vazir,system-ui,sans-serif;font-size:.88rem;font-weight:700;line-height:1.7;' +
      'box-shadow:0 10px 30px rgba(0,31,25,.28);opacity:0;transform:translateY(14px);' +
      'transition:opacity .2s ease,transform .2s ease;pointer-events:none;}' +
      '.km-toast.is-visible{opacity:1;transform:translateY(0);}' +
      '.km-toast.ok{background:#0a7a5d;}' +
      '.km-toast.err{background:#b22d00;}';
    document.head.appendChild(style);
  }

  function showToast(text, kind) {
    if (!text) return;
    ensureToastStyle();
    var el = document.getElementById('kmToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kmToast';
      el.className = 'km-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = 'km-toast ' + (kind === 'error' ? 'err' : 'ok');
    el.textContent = text;
    void el.offsetWidth;
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 3500);
  }

  global.KhaneMoallem = {
    TOKEN_KEY: TOKEN_KEY,
    getToken: getToken,
    clearToken: clearToken,
    apiFetch: apiFetch,
    requireSession: requireSession,
    logout: logout,
    getCurrentUser: getCurrentUser,
    isAdmin: isAdmin,
    loadServerSettings: loadServerSettings,
    faNum: faNum,
    money: money,
    nightsBetween: nightsBetween,
    jalaliDiffDays: jalaliDiffDays,
    computePrice: computePrice,
    computeFoodPrice: computeFoodPrice,
    computeCateringPrice: computeCateringPrice,
    computeHallPrice: computeHallPrice,
    todayJalali: todayJalali,
    todayJalaliObj: todayJalaliObj,
    jalaliString: jalaliString,
    jalaliAsciiString: jalaliAsciiString,
    jalaliToGregorianIso: jalaliToGregorianIso,
    jalaliToIsoTehran: jalaliToIsoTehran,
    parseJalali: parseJalali,
    formatJalali: formatJalali,
    formatJalaliFromISO: formatJalaliFromISO,
    jalaliDateOfISO: jalaliDateOfISO,
    formatTimeFromISO: formatTimeFromISO,
    toJalaali: toJalaali,
    toGregorian: toGregorian,
    jalaaliMonthLength: jalaaliMonthLength,
    JALALI_MONTHS: JALALI_MONTHS,
    getHallEventTypes: getHallEventTypes,
    getHallEventType: getHallEventType,
    getHallRates: getHallRates,
    isUpcomingJalali: isUpcomingJalali,
    isLowStock: isLowStock,
    nowTime: nowTime,
    faDigits: faDigits,
    toEnglishDigits: toEnglishDigits,
    normalizeDigits: normalizeDigits,
    groupThousands: groupThousands,
    normalizeTimeValue: normalizeTimeValue,
    normalizeDateValue: normalizeDateValue,
    attachDigitInputs: attachDigitInputs,
    moneyValue: moneyValue,
    fillMoney: fillMoney,
    showToast: showToast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachDigitInputs);
  } else {
    attachDigitInputs();
  }
})(window);
