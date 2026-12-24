/*
 * خانه معلم — صفحه سفارش غذا
 * تمام داده‌ها از APIهای /api/foods، /api/food-orders و /api/reservations خوانده و ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var money = KM.money;
  var toEnglishDigits = KM.toEnglishDigits;

  var grid = document.getElementById('foodGrid');
  var ordersBody = document.getElementById('ordersBody');
  var successMsg = document.getElementById('successMsg');

  var modal = document.getElementById('orderModal');
  var form = document.getElementById('orderForm');
  var nameInput = document.getElementById('customerName');
  var phoneInput = document.getElementById('phone');
  var foodInput = document.getElementById('foodName');
  var quantityInput = document.getElementById('quantity');
  var culturalInput = document.getElementById('isCultural');
  var manualInput = document.getElementById('manualDiscount');
  var baseValue = document.getElementById('baseValue');
  var culturalValue = document.getElementById('culturalValue');
  var manualValue = document.getElementById('manualValue');
  var totalValue = document.getElementById('totalValue');
  var formMsg = document.getElementById('formMsg');
  var submitBtn = form.querySelector('button[type="submit"]');

  var foods = [];
  var orders = [];
  var activeReservations = [];
  var selectedFood = null;
  var successTimer = null;

  function setMsg(text) {
    formMsg.textContent = text || '';
  }

  function readPercent() {
    var raw = toEnglishDigits(manualInput.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return { ok: true, percent: 0 };
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 100) return { ok: false, percent: 0 };
    return { ok: true, percent: n };
  }

  function readQuantity() {
    var raw = toEnglishDigits(quantityInput.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return 0;
    var n = Number(raw);
    return isFinite(n) ? Math.floor(n) : 0;
  }

  function findFoodById(id) {
    for (var i = 0; i < foods.length; i++) {
      if (String(foods[i].id) === String(id)) return foods[i];
    }
    return null;
  }

  function resolveFood() {
    var typed = foodInput.value.trim();
    for (var i = 0; i < foods.length; i++) {
      if (foods[i].name === typed) return foods[i];
    }
    return selectedFood;
  }

  function normalizePhone(val) {
    return toEnglishDigits(val || '').replace(/\D/g, '');
  }

  // یافتن رزرو فعال مرتبط با شماره تماس یا نام مهمان
  function findActiveReservationForGuest(name, phone) {
    var p = normalizePhone(phone);
    var n = String(name || '').trim().toLowerCase();

    for (var i = 0; i < activeReservations.length; i++) {
      var r = activeReservations[i];
      if (r.status !== 'active') continue;
      if (p && normalizePhone(r.guest_phone) === p) return r;
    }
    for (var j = 0; j < activeReservations.length; j++) {
      var r2 = activeReservations[j];
      if (r2.status !== 'active') continue;
      if (n && String(r2.guest_name || '').trim().toLowerCase() === n) return r2;
    }
    return null;
  }

  function showSuccess() {
    successMsg.hidden = false;
    if (successTimer) clearTimeout(successTimer);
    successTimer = setTimeout(function () { successMsg.hidden = true; }, 4000);
  }

  async function loadData() {
    try {
      var results = await Promise.all([
        KM.apiFetch('/api/foods'),
        KM.apiFetch('/api/food-orders'),
        KM.apiFetch('/api/reservations?status=active')
      ]);
      foods = Array.isArray(results[0]) ? results[0] : [];
      orders = Array.isArray(results[1]) ? results[1] : [];
      activeReservations = Array.isArray(results[2]) ? results[2] : [];
      renderFoods();
      renderOrders();
    } catch (err) {
      grid.textContent = '';
      var msg = document.createElement('p');
      msg.textContent = (err && err.message) || 'دریافت منوی غذا ناموفق بود.';
      grid.appendChild(msg);
    }
  }

  function renderFoods() {
    grid.textContent = '';
    foods.forEach(function (food) {
      var card = document.createElement('article');
      card.className = 'food-card';

      var title = document.createElement('h2');
      title.textContent = food.name;

      var price = document.createElement('p');
      price.className = 'food-price';
      price.appendChild(document.createTextNode('قیمت آزاد: '));
      var b = document.createElement('b');
      b.textContent = money(food.price);
      price.appendChild(b);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'food-btn';
      btn.textContent = 'افزودن به سفارش';
      btn.dataset.foodId = food.id;

      card.appendChild(title);
      card.appendChild(price);
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }

  function sameJalali(a, b) {
    var pa = KM.parseJalali(a);
    var pb = KM.parseJalali(b);
    if (!pa || !pb) return String(a || '') === String(b || '');
    return pa.jy === pb.jy && pa.jm === pb.jm && pa.jd === pb.jd;
  }

  function renderOrders() {
    ordersBody.textContent = '';
    var today = KM.todayJalali();
    var todayOrders = orders.filter(function (order) {
      if (order.order_date_jalali) return sameJalali(order.order_date_jalali, today);
      return KM.jalaliDateOfISO(order.created_at) === today;
    });

    if (!todayOrders.length) {
      var tr = document.createElement('tr');
      tr.className = 'empty-row';
      var td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = 'امروز سفارشی ثبت نشده است.';
      tr.appendChild(td);
      ordersBody.appendChild(tr);
      return;
    }

    todayOrders.forEach(function (order) {
      var tr = document.createElement('tr');

      var name = document.createElement('td');
      name.textContent = order.customer_name || '—';

      var food = document.createElement('td');
      food.textContent = order.food_name || '—';

      var qty = document.createElement('td');
      qty.textContent = faNum(order.quantity) + ' پرس';

      var total = document.createElement('td');
      total.className = 'total-cell';
      total.textContent = money(order.final_amount);

      var created = document.createElement('td');
      created.textContent = KM.formatJalaliFromISO(order.created_at);

      var action = document.createElement('td');
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del-btn';
      del.textContent = 'حذف';
      del.dataset.orderId = order.id;
      del.disabled = Boolean(order.is_settled);
      action.appendChild(del);

      tr.appendChild(name);
      tr.appendChild(food);
      tr.appendChild(qty);
      tr.appendChild(total);
      tr.appendChild(created);
      tr.appendChild(action);
      ordersBody.appendChild(tr);
    });
  }

  function recalc() {
    var percent = readPercent();
    var qty = readQuantity();
    var calc = KM.computeFoodPrice(resolveFood(), qty, culturalInput.checked, percent.ok ? percent.percent : 0);

    baseValue.textContent = money(calc.base);
    culturalValue.textContent = '−' + money(calc.culturalDiscount);
    manualValue.textContent = '−' + money(calc.manualDiscount);
    totalValue.textContent = money(calc.total);
  }

  function openOrder(food) {
    selectedFood = food;
    form.reset();
    culturalInput.checked = false;
    manualInput.value = '0';
    quantityInput.value = '1';
    foodInput.value = food.name;
    setMsg('');
    successMsg.hidden = true;

    recalc();
    modal.hidden = false;
    nameInput.focus();
  }

  function closeOrder() {
    modal.hidden = true;
  }

  grid.addEventListener('click', function (e) {
    var btn = e.target.closest('.food-btn');
    if (!btn) return;
    var food = findFoodById(btn.dataset.foodId);
    if (food) openOrder(food);
  });

  function syncCulturalFromReservation() {
    var res = findActiveReservationForGuest(nameInput.value, phoneInput.value);
    if (res) {
      culturalInput.checked = Boolean(res.is_cultural);
      recalc();
    }
  }

  [quantityInput, manualInput, foodInput].forEach(function (input) {
    input.addEventListener('input', function () {
      setMsg('');
      recalc();
    });
  });
  [nameInput, phoneInput].forEach(function (input) {
    input.addEventListener('input', syncCulturalFromReservation);
    input.addEventListener('change', syncCulturalFromReservation);
  });
  culturalInput.addEventListener('change', function () {
    setMsg('');
    recalc();
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    var name = nameInput.value.trim();
    var phone = normalizePhone(phoneInput.value);
    var food = resolveFood();
    var quantity = readQuantity();
    var percent = readPercent();

    if (!name) return setMsg('نام مشتری را وارد کنید.');
    if (!/^0?\d{10}$/.test(phone)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!food) return setMsg('یک غذای معتبر از منو انتخاب کنید.');
    if (quantity < 1) return setMsg('تعداد پرس باید عددی بزرگ‌تر از صفر باشد.');
    if (!percent.ok) return setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var reservation = findActiveReservationForGuest(name, phone);
    if (!reservation) {
      var noResMsg = 'رزرو فعالی برای این نام یا شماره تماس یافت نشد. ابتدا رزرو سوئیت ثبت کنید.';
      setMsg(noResMsg);
      return KM.showToast(noResMsg, 'error');
    }

    submitBtn.disabled = true;
    try {
      await KM.apiFetch('/api/food-orders', {
        method: 'POST',
        body: {
          reservation_id: reservation.id,
          food_id: food.id,
          quantity: quantity,
          manual_discount_percent: percent.percent
        }
      });

      closeOrder();
      showSuccess();
      KM.showToast('سفارش غذا با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setMsg((err && err.message) || 'ثبت سفارش غذا ناموفق بود.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById('closeModal').addEventListener('click', closeOrder);
  document.getElementById('cancelOrder').addEventListener('click', closeOrder);
  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeOrder();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) closeOrder();
  });

  ordersBody.addEventListener('click', async function (e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;
    if (!window.confirm('این سفارش حذف شود؟')) return;

    try {
      await KM.apiFetch('/api/food-orders/' + encodeURIComponent(btn.dataset.orderId), {
        method: 'DELETE'
      });
      KM.showToast('سفارش غذا حذف شد.');
      await loadData();
    } catch (err) {}
  });

  async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    await KM.loadServerSettings();
    await loadData();
  }

  init();
})();
