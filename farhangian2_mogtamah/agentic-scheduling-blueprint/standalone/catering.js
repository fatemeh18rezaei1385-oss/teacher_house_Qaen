/*
 * خانه معلم — پذیرایی و نوشیدنی
 * منو در localStorage (khane_moallem_drinks_menu) و سفارش‌ها در
 * khane_moallem_catering_orders ذخیره می‌شوند. قیمت‌ها به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var toEnglishDigits = KM.toEnglishDigits;

  var grid = document.getElementById('drinkGrid');
  var ordersBody = document.getElementById('ordersBody');

  var menuModal = document.getElementById('menuModal');
  var menuTitle = document.getElementById('menuTitle');
  var menuForm = document.getElementById('menuForm');
  var itemName = document.getElementById('itemName');
  var itemPrice = document.getElementById('itemPrice');
  var menuMsg = document.getElementById('menuMsg');

  var orderModal = document.getElementById('orderModal');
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

  var editingItemId = null;
  var currentItem = null;

  // ---------- ابزار ----------

  function money(n) {
    return faNum(n) + ' تومان';
  }

  function setMsg(el, text) {
    el.textContent = text || '';
  }

  function readPrice(value) {
    var raw = toEnglishDigits(value).replace(/[٬,\s]/g, '').trim();
    if (!raw) return NaN;
    var n = Number(raw);
    return isFinite(n) && n > 0 ? Math.round(n) : NaN;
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

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- منو ----------

  function renderMenu() {
    grid.textContent = '';
    var menu = KM.getDrinkMenu();

    if (!menu.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      empty.textContent = 'منو خالی است. با دکمه بالا آیتم جدید اضافه کن.';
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

      head.appendChild(title);
      head.appendChild(tools);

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

  // ---------- مودال منو ----------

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

  menuForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = itemName.value.trim();
    var price = KM.moneyValue(itemPrice);

    if (!name) return setMsg(menuMsg, 'نام آیتم را وارد کنید.');
    if (isNaN(price)) return setMsg(menuMsg, 'قیمت باید عددی بزرگ‌تر از صفر باشد.');

    var menu = KM.getDrinkMenu();

    if (editingItemId) {
      var found = false;
      for (var i = 0; i < menu.length; i++) {
        if (menu[i].id === editingItemId) {
          menu[i].name = name;
          menu[i].price = price;
          found = true;
          break;
        }
      }
      if (!found) return setMsg(menuMsg, 'این آیتم پیدا نشد. صفحه را دوباره باز کن.');
    } else {
      menu.push({ id: KM.makeId(), name: name, price: price });
    }

    if (!KM.saveDrinkMenu(menu)) return setMsg(menuMsg, 'ذخیره منو ممکن نشد. فضای مرورگر را بررسی کنید.');

    closeMenuModal();
    renderMenu();
  });

  // ---------- مودال سفارش ----------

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

    return { calc: calc, percentOk: percent.ok, qty: qty };
  }

  function openOrderModal(item) {
    currentItem = item;
    orderFormReset();
    orderItemName.textContent = item.name;
    orderItemPrice.textContent = money(item.price);
    setMsg(orderMsg, '');
    recalc();
    orderModal.hidden = false;
    customerName.focus();
  }

  function orderFormReset() {
    document.getElementById('orderForm').reset();
    isCultural.checked = false;
    manualDiscount.value = '0';
    quantity.value = '1';
  }

  function closeOrderModal() {
    orderModal.hidden = true;
    currentItem = null;
  }

  document.getElementById('orderForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!currentItem) return;

    var name = customerName.value.trim();
    var phoneValue = toEnglishDigits(phone.value).replace(/[\s-]/g, '');
    var qty = readQuantity();
    var percent = readPercent();

    if (!name) return setMsg(orderMsg, 'نام مشتری را وارد کنید.');
    if (!phoneValue) return setMsg(orderMsg, 'شماره تماس را وارد کنید.');
    if (!/^0?\d{10}$/.test(phoneValue)) return setMsg(orderMsg, 'شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (qty < 1) return setMsg(orderMsg, 'تعداد باید حداقل ۱ باشد.');
    if (!percent.ok) return setMsg(orderMsg, 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var calc = KM.computeCateringPrice(currentItem.price, qty, isCultural.checked, percent.percent);

    var order = {
      id: KM.makeId(),
      itemId: currentItem.id,
      itemName: currentItem.name,
      customerName: name,
      phone: phoneValue,
      quantity: calc.quantity,
      unitPrice: calc.unitPrice,
      basePrice: calc.base,
      isCultural: isCultural.checked,
      culturalDiscount: calc.culturalDiscount,
      manualDiscountPercent: calc.percent,
      manualDiscountAmount: calc.manualDiscount,
      totalPrice: calc.total,
      createdAt: new Date().toISOString()
    };

    var list = KM.getCateringOrders();
    list.push(order);
    if (!KM.saveCateringOrders(list)) return setMsg(orderMsg, 'ذخیره سفارش ممکن نشد. فضای مرورگر را بررسی کنید.');

    closeOrderModal();
    renderOrders();
  });

  // ---------- سفارش‌های امروز ----------

  function todayOrders() {
    var today = KM.todayJalali();
    return KM.getCateringOrders().filter(function (order) {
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

      var item = document.createElement('td');
      item.textContent = order.itemName || '—';

      var qty = document.createElement('td');
      qty.textContent = faNum(order.quantity);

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
      tr.appendChild(item);
      tr.appendChild(qty);
      tr.appendChild(total);
      tr.appendChild(created);
      tr.appendChild(action);
      ordersBody.appendChild(tr);
    });
  }

  // ---------- رویدادها ----------

  var cardToItem = function (id) { return KM.getDrink(id); };

  grid.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;

    var item = cardToItem(btn.dataset.id);
    if (!item) return;

    if (btn.dataset.action === 'edit') {
      openMenuModal(item);
    } else if (btn.dataset.action === 'order') {
      openOrderModal(item);
    } else if (btn.dataset.action === 'delete') {
      if (!window.confirm('آیا از حذف «' + item.name + '» از منو مطمئن هستی؟')) return;
      var menu = KM.getDrinkMenu().filter(function (d) { return d.id !== btn.dataset.id; });
      KM.saveDrinkMenu(menu);
      renderMenu();
    }
  });

  ordersBody.addEventListener('click', function (e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;
    if (!window.confirm('این سفارش حذف شود؟')) return;

    var list = KM.getCateringOrders().filter(function (o) { return o.id !== btn.dataset.orderId; });
    KM.saveCateringOrders(list);
    renderOrders();
  });

  document.getElementById('addDrinkBtn').addEventListener('click', function () { openMenuModal(null); });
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

  quantity.addEventListener('input', function () { setMsg(orderMsg, ''); recalc(); });
  manualDiscount.addEventListener('input', function () { setMsg(orderMsg, ''); recalc(); });
  isCultural.addEventListener('change', function () { setMsg(orderMsg, ''); recalc(); });

  renderMenu();
  renderOrders();
})();
