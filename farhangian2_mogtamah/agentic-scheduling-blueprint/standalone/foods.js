/*
 * خانه معلم — صفحه سفارش غذا
 * سفارش‌ها در localStorage (کلید khane_moallem_foods) ذخیره می‌شوند.
 * همه مبالغ به تومان هستند.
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

  var selectedFood = null;
  var successTimer = null;

  // ---------- ابزار ----------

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

  // اگر نام غذا را عوض کردی و در منو باشد، قیمت همان غذا حساب می‌شود.
  function resolveFood() {
    var typed = foodInput.value.trim();
    var foods = KM.getFoods();
    for (var i = 0; i < foods.length; i++) {
      if (foods[i].name === typed) return foods[i];
    }
    return selectedFood;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function showSuccess() {
    successMsg.hidden = false;
    if (successTimer) clearTimeout(successTimer);
    successTimer = setTimeout(function () { successMsg.hidden = true; }, 4000);
  }

  // ---------- کارت‌های غذا ----------

  function renderFoods() {
    grid.textContent = '';
    KM.getFoods().forEach(function (food) {
      var card = document.createElement('article');
      card.className = 'food-card';

      var title = document.createElement('h2');
      title.textContent = food.name;

      var price = document.createElement('p');
      price.className = 'food-price';
      price.innerHTML = 'قیمت آزاد: <b>' + money(food.price) + '</b>';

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

  // ---------- لیست سفارش‌های امروز ----------

  function todayOrders() {
    var today = KM.todayJalali();
    return KM.getFoodOrders().filter(function (order) {
      return KM.jalaliDateOfISO(order.createdAt) === today;
    });
  }

  function renderOrders() {
    ordersBody.textContent = '';
    var orders = todayOrders();

    if (!orders.length) {
      var tr = document.createElement('tr');
      tr.className = 'empty-row';
      var td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = 'امروز سفارشی ثبت نشده است.';
      tr.appendChild(td);
      ordersBody.appendChild(tr);
      return;
    }

    orders.forEach(function (order) {
      var tr = document.createElement('tr');

      var name = document.createElement('td');
      name.textContent = order.customerName || '—';

      var food = document.createElement('td');
      food.textContent = order.foodName || '—';

      var qty = document.createElement('td');
      qty.textContent = faNum(order.quantity) + ' پرس';

      var total = document.createElement('td');
      total.className = 'total-cell';
      total.textContent = money(order.totalPrice);

      var created = document.createElement('td');
      created.textContent = KM.formatJalaliFromISO(order.createdAt);

      var action = document.createElement('td');
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del-btn';
      del.textContent = 'حذف';
      del.dataset.orderId = order.id;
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

  // ---------- محاسبه زنده ----------

  function recalc() {
    var percent = readPercent();
    var qty = readQuantity();
    var calc = KM.computeFoodPrice(resolveFood(), qty, culturalInput.checked, percent.ok ? percent.percent : 0);

    baseValue.textContent = money(calc.base);
    culturalValue.textContent = '−' + money(calc.culturalDiscount);
    manualValue.textContent = '−' + money(calc.manualDiscount);
    totalValue.textContent = money(calc.total);

    return { calc: calc, percentOk: percent.ok, quantity: qty };
  }

  // ---------- مودال ----------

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
    var food = KM.getFood(btn.dataset.foodId);
    if (food) openOrder(food);
  });

  [quantityInput, manualInput, foodInput].forEach(function (input) {
    input.addEventListener('input', function () {
      setMsg('');
      recalc();
    });
  });
  culturalInput.addEventListener('change', function () {
    setMsg('');
    recalc();
  });

  // ---------- ثبت سفارش ----------

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = nameInput.value.trim();
    var phone = toEnglishDigits(phoneInput.value).replace(/[\s-]/g, '');
    var food = resolveFood();
    var foodName = foodInput.value.trim();
    var quantity = readQuantity();
    var percent = readPercent();

    if (!name) return setMsg('نام مشتری را وارد کنید.');
    if (!phone) return setMsg('شماره تماس را وارد کنید.');
    if (!/^0?\d{10}$/.test(phone)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!foodName) return setMsg('نام غذا را وارد کنید.');
    if (!food || quantity < 1) return setMsg('تعداد پرس باید عددی بزرگ‌تر از صفر باشد.');
    if (!percent.ok) return setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var isCultural = culturalInput.checked;
    var calc = KM.computeFoodPrice(food, quantity, isCultural, percent.percent);

    var order = {
      id: KM.makeId(),
      foodName: foodName,
      customerName: name,
      phone: phone,
      quantity: calc.quantity,
      basePrice: calc.base,
      isCultural: isCultural,
      culturalDiscount: calc.culturalDiscount,
      manualDiscountPercent: calc.percent,
      manualDiscountAmount: calc.manualDiscount,
      totalPrice: calc.total,
      createdAt: new Date().toISOString()
    };

    var list = KM.getFoodOrders();
    list.push(order);
    if (!KM.saveFoodOrders(list)) return setMsg('ذخیره سفارش ممکن نشد. فضای مرورگر را بررسی کنید.');

    closeOrder();
    showSuccess();
    renderOrders();
  });

  document.getElementById('closeModal').addEventListener('click', closeOrder);
  document.getElementById('cancelOrder').addEventListener('click', closeOrder);
  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeOrder();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) closeOrder();
  });

  // ---------- حذف سفارش ----------

  ordersBody.addEventListener('click', function (e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;

    if (!window.confirm('این سفارش حذف شود؟')) return;

    var list = KM.getFoodOrders().filter(function (o) { return o.id !== btn.dataset.orderId; });
    KM.saveFoodOrders(list);
    renderOrders();
  });

  renderFoods();
  renderOrders();
})();
