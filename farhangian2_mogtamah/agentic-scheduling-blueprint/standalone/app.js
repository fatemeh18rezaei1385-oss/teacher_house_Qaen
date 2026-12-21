/*
 * خانه معلم — داده و منطق مشترک صفحه‌ها
 * رزروها در localStorage ذخیره می‌شوند (بدون بک‌اند).
 * همه قیمت‌ها به «تومان» ذخیره و محاسبه می‌شوند.
 */
(function (global) {
  'use strict';

  var AUTH_KEY = 'khaneMoallemAuth';
  var RESERVATIONS_KEY = 'khane_moallem_reservations';
  var FOODS_KEY = 'khane_moallem_foods';
  var HALLS_KEY = 'khane_moallem_halls';
  var DRINKS_KEY = 'khane_moallem_drinks_menu';
  var CATERING_ORDERS_KEY = 'khane_moallem_catering_orders';
  var SETTINGS_KEY = 'khane_moallem_settings';
  var TOTAL_REVENUE_KEY = 'khane_moallem_total_revenue';
  var PAID_INVOICES_KEY = 'khane_moallem_paid_invoices';
  var COSTS_KEY = 'khane_moallem_costs';
  var INVENTORY_KEY = 'khane_moallem_inventory';
  var INVENTORY_LOGS_KEY = 'khane_moallem_inventory_logs';

  // گروه‌بندی سوئیت‌ها بر اساس اطلاعات پایه
  var GROUPS = [
    { ids: [4, 5], beds: 2, bath: 'outside', category: 'اقتصادی', description: 'ارزان‌ترین سوئیت', vip: false, free: 800000, cultural: 600000 },
    { ids: [2, 3, 8, 9, 10, 11], beds: 2, bath: 'inside', category: 'متوسط', description: 'سوئیت متوسط', vip: false, free: 900000, cultural: 700000 },
    { ids: [1, 6, 7], beds: 3, bath: 'inside', category: 'متوسط', description: 'سوئیت متوسط', vip: false, free: 1300000, cultural: 1100000 },
    { ids: [12, 13], beds: 4, bath: 'inside', category: 'VIP', description: 'سوئیت VIP عالی', vip: true, free: 1500000, cultural: 1300000 }
  ];

  var SUITES = [];
  GROUPS.forEach(function (g) {
    g.ids.forEach(function (id) {
      SUITES.push({
        id: id,
        name: 'سوئیت ' + faNum(id),
        beds: g.beds,
        bath: g.bath,
        category: g.category,
        description: g.description,
        vip: g.vip,
        free: g.free,
        cultural: g.cultural,
        baseFree: g.free,
        baseCultural: g.cultural
      });
    });
  });
  SUITES.sort(function (a, b) { return a.id - b.id; });

  // عدد را با جداکننده کاما و رقم فارسی برمی‌گرداند: 1300000 ← ۱,۳۰۰,۰۰۰
  function faNum(n) {
    var num = Number(n);
    if (!isFinite(num)) return String(n);
    return faDigits(groupThousands(num));
  }

  function money(n) {
    return faNum(n) + ' تومان';
  }

  function getSuite(id) {
    for (var i = 0; i < SUITES.length; i++) {
      if (SUITES[i].id === Number(id)) return SUITES[i];
    }
    return null;
  }

  function getReservations() {
    try {
      var raw = localStorage.getItem(RESERVATIONS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveReservations(list) {
    try {
      localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  // رزرو فعال هر سوئیت (یا null)
  function activeReservation(suiteId) {
    var list = getReservations();
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].suiteId) === Number(suiteId) && list[i].status === 'active') return list[i];
    }
    return null;
  }

  function activeReservations() {
    return getReservations().filter(function (r) { return r.status === 'active'; });
  }

  // رزرو در حال نظافت هر سوئیت (یا null)
  function cleaningReservation(suiteId) {
    var list = getReservations();
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].suiteId) === Number(suiteId) && list[i].status === 'cleaning') return list[i];
    }
    return null;
  }

  // وضعیت نمایشی سوئیت: «free»، «busy» یا «cleaning»
  function suiteState(suiteId) {
    if (activeReservation(suiteId)) return 'busy';
    if (cleaningReservation(suiteId)) return 'cleaning';
    return 'free';
  }

  // ---------- منو و سفارش غذا ----------

  var FOODS = [
    { id: 'chelo-kabab', name: 'چلو کباب', price: 600000, basePrice: 600000 },
    { id: 'chelo-morgh', name: 'چلو مرغ', price: 400000, basePrice: 400000 },
    { id: 'joojeh-kabab', name: 'جوجه کباب', price: 500000, basePrice: 500000 },
    { id: 'vaziri', name: 'وزیری', price: 700000, basePrice: 700000 }
  ];

  var FOOD_CULTURAL_PERCENT = 10;

  function getFoods() { return FOODS; }

  function getFood(id) {
    for (var i = 0; i < FOODS.length; i++) {
      if (FOODS[i].id === id) return FOODS[i];
    }
    return null;
  }

  function getFoodOrders() {
    try {
      var raw = localStorage.getItem(FOODS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveFoodOrders(list) {
    try {
      localStorage.setItem(FOODS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  /*
   * محاسبه قیمت سفارش غذا (تومان):
   * پایه = قیمت غذا × پرس
   * تخفیف فرهنگی = ۱۰٪ پایه
   * تخفیف دستی = درصدی از مبلغ بعد از تخفیف فرهنگی
   */
  function computeFoodPrice(food, quantity, isCultural, manualPercent) {
    var qty = Math.max(1, Math.floor(Number(quantity) || 0));
    if (!food) return { base: 0, culturalDiscount: 0, manualDiscount: 0, total: 0, percent: 0, quantity: qty };

    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var base = food.price * qty;
    var culturalDiscount = isCultural ? Math.round(base * FOOD_CULTURAL_PERCENT / 100) : 0;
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

  // ---------- تنظیمات قیمت‌ها ----------

  function validNumber(value, fallback) {
    var n = Number(value);
    return isFinite(n) && n >= 0 ? n : fallback;
  }

  /*
   * ساختار ذخیره:
   * { suites: { id: {free, cultural} }, foods: { id: price },
   *   hall: {ceremonyHourly, meetingHourly, cateringWithFood, cateringWithoutFood},
   *   drinks: { id: price } }
   */
  function defaultSettings() {
    var s = { suites: {}, foods: {}, hall: {}, drinks: {} };

    SUITES.forEach(function (su) {
      s.suites[su.id] = { free: su.baseFree, cultural: su.baseCultural };
    });
    FOODS.forEach(function (f) {
      s.foods[f.id] = f.basePrice;
    });
    s.hall = {
      ceremonyHourly: 2500000,
      meetingHourly: 1000000,
      cateringWithFood: 50000,
      cateringWithoutFood: 30000
    };
    DEFAULT_DRINKS.forEach(function (d) {
      s.drinks[d.id] = d.price;
    });

    return s;
  }

  function mergeSettings(parsed) {
    var defs = defaultSettings();
    var s = { suites: {}, foods: {}, hall: {}, drinks: {} };

    Object.keys(defs.suites).forEach(function (id) {
      var p = (parsed.suites && parsed.suites[id]) || {};
      s.suites[id] = {
        free: validNumber(p.free, defs.suites[id].free),
        cultural: validNumber(p.cultural, defs.suites[id].cultural)
      };
    });

    Object.keys(defs.foods).forEach(function (id) {
      s.foods[id] = validNumber(parsed.foods && parsed.foods[id], defs.foods[id]);
    });

    ['ceremonyHourly', 'meetingHourly', 'cateringWithFood', 'cateringWithoutFood'].forEach(function (k) {
      s.hall[k] = validNumber(parsed.hall && parsed.hall[k], defs.hall[k]);
    });

    Object.keys(defs.drinks).forEach(function (id) {
      s.drinks[id] = validNumber(parsed.drinks && parsed.drinks[id], defs.drinks[id]);
    });
    // نوشیدنی‌های سفارشی که کاربر اضافه کرده
    Object.keys(parsed.drinks || {}).forEach(function (id) {
      if (!(id in s.drinks)) s.drinks[id] = validNumber(parsed.drinks[id], 0);
    });

    return s;
  }

  function getSettings() {
    var raw = null;
    try { raw = localStorage.getItem(SETTINGS_KEY); } catch (e) {}

    if (!raw) {
      var defs = defaultSettings();
      saveSettings(defs);
      return defs;
    }

    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') {
      var fallback = defaultSettings();
      saveSettings(fallback);
      return fallback;
    }

    return mergeSettings(parsed);
  }

  // ---------- درآمد صندوق ----------

  // جمع مبلغ فاکتورهای تسویه‌شده امروز (تومان)
  // مقدار به شکل { date: '۱۴۰۵/۰۹/۲۰', amount: 123 } ذخیره می‌شود تا روز عوض شود صفر باشد.
  function getRevenue() {
    var raw = null;
    try { raw = localStorage.getItem(TOTAL_REVENUE_KEY); } catch (e) { return 0; }
    if (!raw) return 0;

    try {
      var obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && obj.date) {
        return obj.date === todayJalali() ? (Number(obj.amount) || 0) : 0;
      }
    } catch (e) {}

    // مقدار قدیمی (عدد ساده)
    var n = Number(raw);
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  function setRevenue(amount) {
    var value = { date: todayJalali(), amount: Math.max(0, Math.round(Number(amount) || 0)) };
    try { localStorage.setItem(TOTAL_REVENUE_KEY, JSON.stringify(value)); } catch (e) {}
    return value.amount;
  }

  function addRevenue(amount) {
    var add = Number(amount);
    if (!isFinite(add) || add <= 0) return getRevenue();
    return setRevenue(getRevenue() + add);
  }

  function resetRevenue() {
    return setRevenue(0);
  }

  // ---------- فاکتورهای تسویه‌شده ----------

  function getPaidInvoices() {
    try {
      var raw = localStorage.getItem(PAID_INVOICES_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function savePaidInvoices(list) {
    try {
      localStorage.setItem(PAID_INVOICES_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function addPaidInvoice(invoice) {
    var list = getPaidInvoices();
    list.push(invoice);
    return savePaidInvoices(list);
  }

  // ---------- هزینه‌های خانه معلم ----------

  function getCosts() {
    try {
      var raw = localStorage.getItem(COSTS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveCosts(list) {
    try {
      localStorage.setItem(COSTS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function addCost(cost) {
    var list = getCosts();
    list.push(cost);
    return saveCosts(list);
  }

  function costsForDate(date) {
    return getCosts().filter(function (c) { return c.date === date; });
  }

  // جمع هزینه‌های یک تاریخ (تومان)
  function totalCostsForDate(date) {
    return costsForDate(date).reduce(function (sum, c) { return sum + (Number(c.amount) || 0); }, 0);
  }

  // ---------- انبار مواد اولیه ----------

  function getInventory() {
    try {
      var raw = localStorage.getItem(INVENTORY_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveInventory(list) {
    try {
      localStorage.setItem(INVENTORY_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getInventoryLogs() {
    try {
      var raw = localStorage.getItem(INVENTORY_LOGS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveInventoryLogs(list) {
    try {
      localStorage.setItem(INVENTORY_LOGS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  // آیا موجودی کالا به حد هشدار رسیده یا کمتر شده است؟
  function isLowStock(item) {
    var stock = Number(item && item.stock) || 0;
    var min = item && item.minStock != null ? Number(item.minStock) : 2;
    return stock <= min;
  }

  function nowTime() {
    var d = new Date();
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' + h : String(h)) + ':' + (m < 10 ? '0' + m : String(m));
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      return true;
    } catch (e) {
      return false;
    }
  }

  // قیمت‌های در حافظه را با تنظیمات هماهنگ می‌کند
  function applyPricing() {
    var s = getSettings();

    SUITES.forEach(function (su) {
      var p = s.suites[su.id] || {};
      su.free = validNumber(p.free, su.baseFree);
      su.cultural = validNumber(p.cultural, su.baseCultural);
    });

    FOODS.forEach(function (f) {
      f.price = validNumber(s.foods[f.id], f.basePrice);
    });
  }

  function getHallRates() {
    var h = getSettings().hall;
    return {
      ceremonyHourly: h.ceremonyHourly,
      meetingHourly: h.meetingHourly,
      cateringWithFood: h.cateringWithFood,
      cateringWithoutFood: h.cateringWithoutFood
    };
  }

  // ---------- سالن مراسم ----------

  // نرخ هر ساعت به تومان است.
  var HALL_EVENT_TYPES = [
    { key: 'ceremony', label: 'عقد / عروسی / شادی', hourlyRate: 2500000 },
    { key: 'mourning', label: 'ختم / تعزیه', hourlyRate: 2500000 },
    { key: 'meeting', label: 'جلسه اداری', hourlyRate: 1000000 }
  ];

  var HALL_CATERING_WITH_FOOD = 50000;
  var HALL_CATERING_WITHOUT_FOOD = 30000;
  var HALL_CULTURAL_PERCENT = 10;

  function getHallEventTypes() { return HALL_EVENT_TYPES; }

  function getHallEventType(key) {
    for (var i = 0; i < HALL_EVENT_TYPES.length; i++) {
      if (HALL_EVENT_TYPES[i].key === key) return HALL_EVENT_TYPES[i];
    }
    return null;
  }

  function getHallEvents() {
    try {
      var raw = localStorage.getItem(HALLS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveHallEvents(list) {
    try {
      localStorage.setItem(HALLS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  /*
   * محاسبه قیمت مراسم (تومان):
   * هزینه ساعتی = نرخ ساعت × ساعت (اگر با غذا باشد صفر)
   * پذیرایی = ۵۰٬۰۰۰ با غذا / ۳۰٬۰۰۰ بدون غذا، ضربدر تعداد مهمان
   * تخفیف فرهنگی = ۱۰٪ (ساعتی + پذیرایی)
   * تخفیف دستی = درصدی از مبلغ بعد از تخفیف فرهنگی
   */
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

    // نرخ‌ها از تنظیمات می‌آیند
    var rates = getHallRates();

    // قدم ۱: هزینه ساعتی. با غذا، نرخ هر ساعت صفر است.
    var hourlyRate = type ? (type.key === 'meeting' ? rates.meetingHourly : rates.ceremonyHourly) : 0;
    if (hasFood) hourlyRate = 0;
    var hourlyCost = Math.round(hourlyRate * h);

    // قدم ۲: هزینه پذیرایی به تومان
    var cateringRate = hasFood ? rates.cateringWithFood : rates.cateringWithoutFood;
    var cateringCost = cateringRate * g;

          // هزینه غذا: قیمت منو به تومان است

    var foodCost = 0;
    var foodItems = Array.isArray(foods) ? foods : [];
    if (hasFood) {
      foodItems.forEach(function (item) {
        var q = Number(item && item.quantity);
        var p = Number(item && item.price);
        if (isFinite(q) && q > 0 && isFinite(p) && p > 0) foodCost += Math.round(p * q);
      });
    }

    // قدم ۳: جمع پایه
    var subtotal = hasFood ? (foodCost + cateringCost) : (hourlyCost + cateringCost);

    // قدم ۴: تخفیف‌ها؛ هر کدام فقط وقتی فعال است
    var culturalDiscount = isCultural ? Math.round(subtotal * HALL_CULTURAL_PERCENT / 100) : 0;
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

  // آیا تاریخ شمسی امروز یا بعد از امروز است؟
  function isUpcomingJalali(dateStr) {
    var diff = jalaliDiffDays(todayJalali(), dateStr);
    return diff !== null && diff >= 0;
  }

  // ---------- پذیرایی و نوشیدنی ----------

  // پیش‌فرض‌ها به تومان هستند.
  var DEFAULT_DRINKS = [
    { id: 'drink-soda', name: 'نوشابه', price: 55000 },
    { id: 'drink-water', name: 'آب معدنی', price: 40000 }
  ];

  function seedDrinkMenu() {
    var prices = getSettings().drinks || {};
    return DEFAULT_DRINKS.map(function (d) {
      return { id: d.id, name: d.name, price: validNumber(prices[d.id], d.price) };
    });
  }

  function getDrinkMenu() {
    var raw = null;
    try { raw = localStorage.getItem(DRINKS_KEY); } catch (e) { return seedDrinkMenu(); }

    // اگر کلید نبود، منوی پیش‌فرض ذخیره می‌شود. اگر لیست خالی باشد، خالی می‌ماند.
    if (raw === null) {
      var seeded = seedDrinkMenu();
      saveDrinkMenu(seeded);
      return seeded;
    }

    var list;
    try {
      list = JSON.parse(raw);
    } catch (e) {
      return [];
    }
    if (!Array.isArray(list)) return [];

    // قیمت ذخیره‌شده در تنظیمات بر منو اولویت دارد
    var prices = getSettings().drinks || {};
    list.forEach(function (item) {
      if (item && item.id in prices) item.price = validNumber(prices[item.id], item.price);
    });

    return list;
  }

  function saveDrinkMenu(list) {
    try {
      localStorage.setItem(DRINKS_KEY, JSON.stringify(list));
      syncDrinkSettings(list);
      return true;
    } catch (e) {
      return false;
    }
  }

  // قیمت نوشیدنی‌ها را در تنظیمات هم به‌روز نگه می‌دارد
  function syncDrinkSettings(list) {
    var s = getSettings();
    s.drinks = s.drinks || {};
    list.forEach(function (item) {
      if (item && item.id) s.drinks[item.id] = validNumber(item.price, 0);
    });
    saveSettings(s);
  }

  function getDrink(id) {
    var list = getDrinkMenu();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function getCateringOrders() {
    try {
      var raw = localStorage.getItem(CATERING_ORDERS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveCateringOrders(list) {
    try {
      localStorage.setItem(CATERING_ORDERS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  // قیمت آیتم به تومان است.
  function computeCateringPrice(unitPrice, quantity, isCultural, manualPercent) {
    var qty = Math.max(1, Math.floor(Number(quantity) || 0));
    var unit = Number(unitPrice);
    if (!isFinite(unit) || unit < 0) unit = 0;
    unit = Math.round(unit);

    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var base = unit * qty;
    var culturalDiscount = isCultural ? Math.round(base * 10 / 100) : 0;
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

  // ---------- تقویم جلالی (شمسی) ----------

  var JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  // تبدیل تاریخ میلادی به عدد روز (مبنای الگوریتم jalaali-js)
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

  // ---------- ورودی اعداد ----------

  // رقم‌های فارسی و عربی را به رقم انگلیسی تبدیل می‌کند: ۱۴ ← 14 ، ١٤ ← 14
  function normalizeDigits(value) {
    return toEnglishDigits(value);
  }

  // جداکننده هزارگان با کاما: 1300000 ← 1,300,000
  function groupThousands(value) {
    var text = String(value == null ? '' : value).trim();
    var negative = text.charAt(0) === '-';
    if (negative) text = text.slice(1);
    var parts = text.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (negative ? '−' : '') + parts.join('.');
  }

  // «1400»، «14:00» یا «2» ← «14:00» / «02:00»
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

  // «1405/09/20» و «1405-09-20» ← «1405/09/20» (رقم انگلیسی)
  function normalizeDateValue(value) {
    var text = normalizeDigits(value).trim().replace(/[.\-]/g, '/').replace(/\s*\/\s*/g, '/');
    var m = text.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return '';
    var p = parseJalali(m[1] + '/' + m[2] + '/' + m[3]);
    return p ? p.jy + '/' + pad2(p.jm) + '/' + pad2(p.jd) : '';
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

  // فیلدهای type=number رقم فارسی را قبول نمی‌کنند؛ به text تبدیل می‌شوند.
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

  // هنگام تایپ: رقم انگلیسی و بدون کاما (تا محاسبه زنده درست کار کند)
  function onDigitInput(el) {
    if (el.hasAttribute('data-time') || el.hasAttribute('data-date')) {
      var plain = normalizeDigits(el.value);
      if (plain !== el.value) el.value = plain;
      return;
    }

    var cleaned = normalizeDigits(el.value).replace(/[٬,]/g, '');

    // فیلد مبلغ: همین لحظه رقم فارسی و کاما گذاشته می‌شود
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

  // هنگام خروج از فیلد: نمایش با رقم فارسی و کاما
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

  // فیلد مبلغ: فقط رقم‌ها نگه داشته می‌شوند، با رقم فارسی و کاما نشان داده می‌شوند.
  // مکان‌نما بعد از همان تعداد رقمی که کاربر تایپ کرده برمی‌گردد.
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
    try { el.setSelectionRange(pos, pos); } catch (e) { /* type=text لازم است */ }
  }

  // مبلغ تومان را داخل فیلد می‌گذارد: 1000000 ← «۱,۰۰۰,۰۰۰»
  function fillMoney(input, toman) {
    if (!input) return;
    var amount = Math.max(0, Math.round(Number(toman) || 0));
    input.value = amount ? faDigits(groupThousands(String(amount))) : '';
  }

  // مقدار عددی فیلد مبلغ، بدون کاما (همیشه به تومان)
  function moneyValue(input) {
    if (!input) return 0;
    var digits = normalizeDigits(input.value).replace(/\D/g, '');
    if (!digits) return 0;
    return Math.round(Number(digits));
  }

  // همه فیلدهای عددی صفحه را با یک شنونده روی document می‌گیرد.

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

  function todayJalaliObj() {
    var d = new Date();
    return toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  // تاریخ امروز به صورت رشته شمسی، مثلاً «۱۴۰۵/۰۹/۲۰»
  function todayJalali() {
    var t = todayJalaliObj();
    return faDigits(t.jy + '/' + pad2(t.jm) + '/' + pad2(t.jd));
  }

  function jalaliString(jy, jm, jd) {
    return faDigits(jy + '/' + pad2(jm) + '/' + pad2(jd));
  }

  // رشته شمسی را می‌خواند. خروجی null یعنی تاریخ معتبر نیست.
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

  // اختلاف روز بین دو تاریخ شمسی. اگر نامعتبر باشد null می‌دهد.
  function jalaliDiffDays(checkIn, checkOut) {
    var a = parseJalali(checkIn);
    var b = parseJalali(checkOut);
    if (!a || !b) return null;
    return j2d(b.jy, b.jm, b.jd) - j2d(a.jy, a.jm, a.jd);
  }

  // تعداد شب: اختلاف روز، و اگر همان روز باشد حداقل ۱ شب.
  function nightsBetween(checkIn, checkOut) {
    var diff = jalaliDiffDays(checkIn, checkOut);
    if (diff === null || diff < 0) return 0;
    return diff === 0 ? 1 : diff;
  }

  // تاریخ و ساعت یک زمان میلادی (ISO) به شمسی: «۱۴۰۵/۰۹/۲۰ - ۱۴:۳۰»
  function formatJalaliFromISO(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    var j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return jalaliString(j.jy, j.jm, j.jd) + ' - ' + faDigits(pad2(d.getHours()) + ':' + pad2(d.getMinutes()));
  }

  // فقط بخش تاریخ شمسی یک زمان ISO: «۱۴۰۵/۰۹/۲۰»
  function jalaliDateOfISO(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return jalaliString(j.jy, j.jm, j.jd);
  }

  // نمایش خوانا: «۲۰ آذر ۱۴۰۵»
  function formatJalali(str) {
    var p = parseJalali(str);
    if (!p) return str || '—';
    return faDigits(p.jd) + ' ' + JALALI_MONTHS[p.jm - 1] + ' ' + faDigits(p.jy);
  }

  var CULTURAL_DISCOUNT_PER_NIGHT = 200000; // تومان، به ازای هر شب

  /*
   * محاسبه کامل قیمت (همه مبالغ به تومان):
   * مبلغ پایه = قیمت آزاد × شب
   * تخفیف فرهنگی = ۲۰۰,۰۰۰ × شب
   * تخفیف دستی = درصدی از مبلغ بعد از تخفیف فرهنگی
   * مبلغ نهایی = پایه - فرهنگی - دستی
   */
  function computePrice(suite, isCultural, nights, manualPercent) {
    if (!suite || nights < 1) {
      return { base: 0, culturalDiscount: 0, manualDiscount: 0, total: 0, percent: 0, nights: 0 };
    }
    var percent = Number(manualPercent);
    if (!isFinite(percent) || percent < 0) percent = 0;
    if (percent > 100) percent = 100;

    var base = suite.free * nights;
    var culturalDiscount = isCultural ? CULTURAL_DISCOUNT_PER_NIGHT * nights : 0;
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

  function makeId() {
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /*
   * پیام شناور (Toast) در گوشه صفحه.
   * kind = 'ok' برای موفقیت (سبز) و 'error' برای خطا (قرمز).
   */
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
    void el.offsetWidth; // انیمیشن برای پیام تکراری هم دوباره اجرا می‌شود
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 3200);
  }

  global.KhaneMoallem = {
    AUTH_KEY: AUTH_KEY,
    RESERVATIONS_KEY: RESERVATIONS_KEY,
    SUITES: SUITES,
    faNum: faNum,
    money: money,
    getSuite: getSuite,
    getReservations: getReservations,
    saveReservations: saveReservations,
    activeReservation: activeReservation,
    activeReservations: activeReservations,
    cleaningReservation: cleaningReservation,
    suiteState: suiteState,
    nightsBetween: nightsBetween,
    jalaliDiffDays: jalaliDiffDays,
    computePrice: computePrice,
    CULTURAL_DISCOUNT_PER_NIGHT: CULTURAL_DISCOUNT_PER_NIGHT,
    todayJalali: todayJalali,
    todayJalaliObj: todayJalaliObj,
    jalaliString: jalaliString,
    parseJalali: parseJalali,
    formatJalali: formatJalali,
    toJalaali: toJalaali,
    toGregorian: toGregorian,
    jalaaliMonthLength: jalaaliMonthLength,
    JALALI_MONTHS: JALALI_MONTHS,
    FOODS_KEY: FOODS_KEY,
    getFoods: getFoods,
    getFood: getFood,
    getFoodOrders: getFoodOrders,
    saveFoodOrders: saveFoodOrders,
    computeFoodPrice: computeFoodPrice,
    FOOD_CULTURAL_PERCENT: FOOD_CULTURAL_PERCENT,
    formatJalaliFromISO: formatJalaliFromISO,
    jalaliDateOfISO: jalaliDateOfISO,
    HALLS_KEY: HALLS_KEY,
    getHallEventTypes: getHallEventTypes,
    getHallEventType: getHallEventType,
    getHallEvents: getHallEvents,
    saveHallEvents: saveHallEvents,
    computeHallPrice: computeHallPrice,
    isUpcomingJalali: isUpcomingJalali,
    DRINKS_KEY: DRINKS_KEY,
    CATERING_ORDERS_KEY: CATERING_ORDERS_KEY,
    getDrinkMenu: getDrinkMenu,
    saveDrinkMenu: saveDrinkMenu,
    getDrink: getDrink,
    getCateringOrders: getCateringOrders,
    saveCateringOrders: saveCateringOrders,
    computeCateringPrice: computeCateringPrice,
    SETTINGS_KEY: SETTINGS_KEY,
    TOTAL_REVENUE_KEY: TOTAL_REVENUE_KEY,
    getRevenue: getRevenue,
    addRevenue: addRevenue,
    setRevenue: setRevenue,
    resetRevenue: resetRevenue,
    PAID_INVOICES_KEY: PAID_INVOICES_KEY,
    getPaidInvoices: getPaidInvoices,
    savePaidInvoices: savePaidInvoices,
    addPaidInvoice: addPaidInvoice,
    COSTS_KEY: COSTS_KEY,
    getCosts: getCosts,
    saveCosts: saveCosts,
    addCost: addCost,
    costsForDate: costsForDate,
    totalCostsForDate: totalCostsForDate,
    INVENTORY_KEY: INVENTORY_KEY,
    INVENTORY_LOGS_KEY: INVENTORY_LOGS_KEY,
    getInventory: getInventory,
    saveInventory: saveInventory,
    getInventoryLogs: getInventoryLogs,
    saveInventoryLogs: saveInventoryLogs,
    isLowStock: isLowStock,
    nowTime: nowTime,
    getSettings: getSettings,
    saveSettings: saveSettings,
    defaultSettings: defaultSettings,
    applyPricing: applyPricing,
    getHallRates: getHallRates,
    syncDrinkSettings: syncDrinkSettings,
    faDigits: faDigits,
    toEnglishDigits: toEnglishDigits,
    normalizeDigits: normalizeDigits,
    groupThousands: groupThousands,
    normalizeTimeValue: normalizeTimeValue,
    normalizeDateValue: normalizeDateValue,
    attachDigitInputs: attachDigitInputs,
    moneyValue: moneyValue,
    fillMoney: fillMoney,
    makeId: makeId,
    showToast: showToast
  };

  /*
   * انتقال یک‌باره داده‌های قدیمی از «هزار تومان» به «تومان».
   * سوئیت، غذا و نرخ ساعت مراسم در نسخه قدیمی هزار تومانی بودند؛
   * مراسم، نوشیدنی و فاکتورها از قبل تومانی هستند و دست نمی‌خورند.
   */
  function migrateToToman() {
    var FLAG = 'khane_moallem_currency_toman';
    try {
      if (localStorage.getItem(FLAG) === '1') return;
    } catch (e) {
      return;
    }

    function scaleKeys(obj, keys) {
      if (!obj || typeof obj !== 'object') return;
      keys.forEach(function (k) {
        if (obj[k] != null && isFinite(Number(obj[k]))) obj[k] = Math.round(Number(obj[k]) * 1000);
      });
    }

    // تنظیمات قیمت
    try {
      var rawSettings = localStorage.getItem(SETTINGS_KEY);
      if (rawSettings) {
        var s = JSON.parse(rawSettings);
        if (s && typeof s === 'object') {
          Object.keys(s.suites || {}).forEach(function (id) { scaleKeys(s.suites[id], ['free', 'cultural']); });
          Object.keys(s.foods || {}).forEach(function (id) {
            if (s.foods[id] != null && isFinite(Number(s.foods[id]))) s.foods[id] = Math.round(Number(s.foods[id]) * 1000);
          });
          scaleKeys(s.hall, ['ceremonyHourly', 'meetingHourly']);
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
        }
      }
    } catch (e) {}

    // رزرو سوئیت
    try {
      var rawRes = localStorage.getItem(RESERVATIONS_KEY);
      if (rawRes) {
        var reservations = JSON.parse(rawRes);
        if (Array.isArray(reservations)) {
          reservations.forEach(function (r) {
            scaleKeys(r, ['basePrice', 'culturalDiscount', 'manualDiscount', 'totalPrice']);
          });
          localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations));
        }
      }
    } catch (e) {}

    // سفارش غذا
    try {
      var rawFoods = localStorage.getItem(FOODS_KEY);
      if (rawFoods) {
        var foodOrders = JSON.parse(rawFoods);
        if (Array.isArray(foodOrders)) {
          foodOrders.forEach(function (o) {
            scaleKeys(o, ['basePrice', 'culturalDiscount', 'manualDiscountAmount', 'totalPrice']);
          });
          localStorage.setItem(FOODS_KEY, JSON.stringify(foodOrders));
        }
      }
    } catch (e) {}

    // مراسم: فقط قیمت غذاهای انتخاب‌شده قدیمی هزار تومانی است
    try {
      var rawHalls = localStorage.getItem(HALLS_KEY);
      if (rawHalls) {
        var halls = JSON.parse(rawHalls);
        if (Array.isArray(halls)) {
          halls.forEach(function (ev) {
            if (Array.isArray(ev.foods)) {
              ev.foods.forEach(function (item) {
                if (item && item.price != null && isFinite(Number(item.price))) {
                  item.price = Math.round(Number(item.price) * 1000);
                }
              });
            }
          });
          localStorage.setItem(HALLS_KEY, JSON.stringify(halls));
        }
      }
    } catch (e) {}

    try { localStorage.setItem(FLAG, '1'); } catch (e) {}
  }

  migrateToToman();

  // قیمت‌های ذخیره‌شده را روی سوئیت‌ها و غذاها اعمال کن
  applyPricing();

  // تبدیل و قالب‌بندی اعداد در همه فیلدهای ورودی
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachDigitInputs);
  } else {
    attachDigitInputs();
  }
})(window);
