/*
 * خانه معلم — پذیرایی و نوشیدنی
 * تمام داده‌ها از APIهای /api/catering-items، /api/catering-orders و /api/reservations دریافت و ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var toEnglishDigits = KM.toEnglishDigits;

  var grid = document.getElementById('drinkGrid');
  var ordersBody = document.getElementById('ordersBody');
  var addDrinkBtn = document.getElementById('addDrinkBtn');

  var menuModal = document.getElementById('menuModal');
  var menuTitle = document.getElementById('menuTitle');
  var menuForm = document.getElementById('menuForm');
  var itemName = document.getElementById('itemName');
  var itemPrice = document.getElementById('itemPrice');
  var menuMsg = document.getElementById('menuMsg');

  var orderModal = document.getElementById('orderModal');
  var orderForm = document.getElementById('orderForm');
  var orderItemName = document.getElementById('orderItemName');
  var orderItemPrice = document.getElementById('orderItemPrice');
  var customerName = document.getElementById('customerName');
  var phone = document.getElementById('phone');
  var quantity = document.getElementById('quantity');
  var isCultural = document.getElementById('isCultural');
  var manualDiscount = document.getElementById('manualDiscount');
  var baseValue = document.getElementById('baseValue');
  var culturalLabel = document.getElementById('culturalLabel');
  var culturalValue = document.getElementById('culturalValue');
  var manualValue = document.getElementById('manualValue');
  var totalValue = document.getElementById('totalValue');
  var orderMsg = document.getElementById('orderMsg');

  var menu = [];
  var orders = [];
  var activeReservations = [];
  var editingItemId = null;
  var currentItem = null;

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function setMsg(el, text) {
    el.textContent = text || '';
  }

  function normalizePhone(val) {
    return toEnglishDigits(val || '').replace(/\D/g, '');
  }

  function readPercent() {
    var raw = toEnglishDigits(manualDiscount.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return { ok: true, percent: 0 };
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 100) return { ok: false, percent: 0 };
    return { ok: true, percent: n };
  }

  function readQuantity() {
    var raw = toEnglishDigits(quantity.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return 0;
    var n = Number(raw);
    return isFinite(n) ? Math.floor(n) : 0;
  }

  function findItem(id) {
    for (var i = 0; i < menu.length; i++) {
      if (String(menu[i].id) === String(id)) return menu[i];
    }
    return null;
  }

  function findActiveReservationForGuest(name, phoneDigits) {
    var n = String(name || '').trim().toLowerCase();
    for (var i = 0; i < activeReservations.length; i++) {
      var r = activeReservations[i];
      if (r.status === 'active' && phoneDigits && normalizePhone(r.guest_phone) === phoneDigits) {
        return r;
      }
    }
    for (var j = 0; j < activeReservations.length; j++) {
      var r2 = activeReservations[j];
      if (r2.status === 'active' && n && String(r2.guest_name || '').trim().toLowerCase() === n) {
        return r2;
      }
    }
    return null;
  }

  function sameJalali(a, b) {
    var pa = KM.parseJalali(a);
    var pb = KM.parseJalali(b);
    if (!pa || !pb) return String(a || '') === String(b || '');
    return pa.jy === pb.jy && pa.jm === pb.jm && pa.jd === pb.jd;
  }

  async function loadData() {
    try {
      var results = await Promise.all([
        KM.apiFetch('/api/catering-items'),
        KM.apiFetch('/api/catering-orders'),
        KM.apiFetch('/api/reservations?status=active')
      ]);
      menu = Array.isArray(results[0]) ? results[0] : [];
      orders = Array.isArray(results[1]) ? results[1] : [];
      activeReservations = Array.isArray(results[2]) ? results[2] : [];
      renderMenu();
      renderOrders();
    } catch (err) {
      grid.textContent = '';
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      empty.textContent = (err && err.message) || 'دریافت منوی پذیرایی ناموفق بود.';
      grid.appendChild(empty);
    }
  }

  function renderMenu() {
    grid.textContent = '';
    var admin = KM.isAdmin();

    if (!menu.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      empty.textContent = 'منو خالی است.';
      grid.appendChild(empty);
      return;
    }

    menu.forEach(function (item) {
      var card = document.createElement('article');
      card.className = 'drink-card';

      var head = document.createElement('div');
      head.className = 'drink-head';

      var title = document.createElement('h2');
      title.textContent = item.name;
      head.appendChild(title);

      if (admin) {
        var tools = document.createElement('div');
        tools.className = 'drink-tools';

        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'icon-btn edit';
        edit.textContent = '✏️';
        edit.title = 'ویرایش';
        edit.setAttribute('aria-label', 'ویرایش ' + item.name);
        edit.dataset.id = item.id;
        edit.dataset.action = 'edit';

        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'icon-btn del';
        del.textContent = '🗑️';
        del.title = 'حذف';
        del.setAttribute('aria-label', 'حذف ' + item.name);
        del.dataset.id = item.id;
        del.dataset.action = 'delete';

        tools.appendChild(edit);
        tools.appendChild(del);
        head.appendChild(tools);
      }

      var price = document.createElement('div');
      price.className = 'drink-price';
      price.textContent = money(item.price);

      var orderBtn = document.createElement('button');
      orderBtn.type = 'button';
      orderBtn.className = 'order-btn';
      orderBtn.textContent = 'ثبت سفارش';
      orderBtn.dataset.id = item.id;
      orderBtn.dataset.action = 'order';

      card.appendChild(head);
      card.appendChild(price);
      card.appendChild(orderBtn);
      grid.appendChild(card);
    });
  }

  function openMenuModal(item) {
    editingItemId = item ? item.id : null;
    menuTitle.textContent = item ? 'ویرایش آیتم' : 'افزودن آیتم جدید';
    menuForm.reset();
    itemName.value = item ? item.name : '';
    if (item) {
      KM.fillMoney(itemPrice, item.price);
    } else {
      itemPrice.value = '';
    }
    setMsg(menuMsg, '');
    menuModal.hidden = false;
    itemName.focus();
  }

  function closeMenuModal() {
    menuModal.hidden = true;
  }

  menuForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    var name = itemName.value.trim();
    var price = KM.moneyValue(itemPrice);

    if (!name || name.length < 2) return setMsg(menuMsg, 'نام آیتم را وارد کنید.');
    if (!price || price <= 0) return setMsg(menuMsg, 'قیمت باید عددی بزرگ‌تر از صفر باشد.');

    try {
      if (editingItemId) {
        await KM.apiFetch('/api/catering-items/' + encodeURIComponent(editingItemId), {
          method: 'PUT',
          body: { name: name, price: price }
        });
        KM.showToast('آیتم با موفقیت ویرایش شد.');
      } else {
        await KM.apiFetch('/api/catering-items', {
          method: 'POST',
          body: { name: name, price: price }
        });
        KM.showToast('آیتم جدید اضافه شد.');
      }
      closeMenuModal();
      await loadData();
    } catch (err) {
      setMsg(menuMsg, (err && err.message) || 'ذخیره آیتم ناموفق بود.');
    }
  });

  function recalc() {
    var percent = readPercent();
    var qty = readQuantity();
    var calc = KM.computeCateringPrice(
      currentItem ? currentItem.price : 0,
      qty,
      isCultural.checked,
      percent.ok ? percent.percent : 0
    );

    baseValue.textContent = money(calc.base);
    culturalLabel.textContent = isCultural.checked ? 'تخفیف فرهنگی (۱۰٪)' : 'تخفیف فرهنگی (اعمال نشده)';
    culturalValue.textContent = isCultural.checked ? '−' + money(calc.culturalDiscount) : money(0);
    manualValue.textContent = '−' + money(calc.manualDiscount);
    totalValue.textContent = money(calc.total);
  }

  function openOrderModal(item) {
    currentItem = item;
    orderForm.reset();
    isCultural.checked = false;
    manualDiscount.value = '0';
    quantity.value = '1';
    orderItemName.textContent = item.name;
    orderItemPrice.textContent = money(item.price);
    setMsg(orderMsg, '');
    recalc();
    orderModal.hidden = false;
    customerName.focus();
  }

  function closeOrderModal() {
    orderModal.hidden = true;
    currentItem = null;
  }

  orderForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!currentItem) return;

    var name = customerName.value.trim();
    var phoneDigits = normalizePhone(phone.value);
    var qty = readQuantity();
    var percent = readPercent();

    if (!name) return setMsg(orderMsg, 'نام مشتری را وارد کنید.');
    if (!/^0?\d{10}$/.test(phoneDigits)) return setMsg(orderMsg, 'شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (qty < 1) return setMsg(orderMsg, 'تعداد باید حداقل ۱ باشد.');
    if (!percent.ok) return setMsg(orderMsg, 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var reservation = findActiveReservationForGuest(name, phoneDigits);
    if (!reservation) {
      var noResMsg = 'رزرو فعالی برای این نام یا شماره تماس یافت نشد. ابتدا رزرو سوئیت ثبت کنید.';
      setMsg(orderMsg, noResMsg);
      return KM.showToast(noResMsg, 'error');
    }

    try {
      await KM.apiFetch('/api/catering-orders', {
        method: 'POST',
        body: {
          reservation_id: reservation.id,
          item_id: currentItem.id,
          quantity: qty,
          manual_discount_percent: percent.percent
        }
      });
      closeOrderModal();
      KM.showToast('سفارش نوشیدنی ثبت شد.');
      await loadData();
    } catch (err) {
      setMsg(orderMsg, (err && err.message) || 'ثبت سفارش ناموفق بود.');
    }
  });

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

      var item = document.createElement('td');
      item.textContent = order.item_name || '—';

      var qty = document.createElement('td');
      qty.textContent = faNum(order.quantity);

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
      tr.appendChild(item);
      tr.appendChild(qty);
      tr.appendChild(total);
      tr.appendChild(created);
      tr.appendChild(action);
      ordersBody.appendChild(tr);
    });
  }

  grid.addEventListener('click', async function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var item = findItem(btn.dataset.id);
    if (!item) return;

    if (btn.dataset.action === 'edit') {
      openMenuModal(item);
    } else if (btn.dataset.action === 'order') {
      openOrderModal(item);
    } else if (btn.dataset.action === 'delete') {
      if (!window.confirm('آیا از حذف «' + item.name + '» از منو مطمئن هستید؟')) return;
      try {
        await KM.apiFetch('/api/catering-items/' + encodeURIComponent(item.id), {
          method: 'DELETE'
        });
        KM.showToast('آیتم از منو حذف شد.');
        await loadData();
      } catch (err) {}
    }
  });

  ordersBody.addEventListener('click', async function (e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;
    if (!window.confirm('این سفارش حذف شود؟')) return;

    try {
      await KM.apiFetch('/api/catering-orders/' + encodeURIComponent(btn.dataset.orderId), {
        method: 'DELETE'
      });
      KM.showToast('سفارش نوشیدنی حذف شد.');
      await loadData();
    } catch (err) {}
  });

  addDrinkBtn.addEventListener('click', function () { openMenuModal(null); });
  document.getElementById('closeMenuModal').addEventListener('click', closeMenuModal);
  document.getElementById('cancelMenu').addEventListener('click', closeMenuModal);
  document.getElementById('closeOrderModal').addEventListener('click', closeOrderModal);
  document.getElementById('cancelOrder').addEventListener('click', closeOrderModal);

  menuModal.addEventListener('click', function (e) {
    if (e.target === menuModal) closeMenuModal();
  });
  orderModal.addEventListener('click', function (e) {
    if (e.target === orderModal) closeOrderModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!menuModal.hidden) closeMenuModal();
    if (!orderModal.hidden) closeOrderModal();
  });

  function syncCulturalFromReservation() {
    var res = findActiveReservationForGuest(customerName.value, normalizePhone(phone.value));
    if (res) {
      isCultural.checked = Boolean(res.is_cultural);
      recalc();
    }
  }

  quantity.addEventListener('input', function () { setMsg(orderMsg, ''); recalc(); });
  manualDiscount.addEventListener('input', function () { setMsg(orderMsg, ''); recalc(); });
  isCultural.addEventListener('change', function () { setMsg(orderMsg, ''); recalc(); });
  customerName.addEventListener('input', syncCulturalFromReservation);
  customerName.addEventListener('change', syncCulturalFromReservation);
  phone.addEventListener('input', syncCulturalFromReservation);
  phone.addEventListener('change', syncCulturalFromReservation);

  async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    if (addDrinkBtn) addDrinkBtn.hidden = !KM.isAdmin();
    await KM.loadServerSettings();
    await loadData();
  }

  init();
})();
