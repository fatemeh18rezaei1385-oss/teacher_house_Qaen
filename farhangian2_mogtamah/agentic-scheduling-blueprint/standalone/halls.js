/*
 * خانه معلم — رزرو مراسم
 * همه مبلغ‌ها به تومان محاسبه و ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var toEnglishDigits = KM.toEnglishDigits;

  var modal = document.getElementById('eventModal');
  var form = document.getElementById('eventForm');
  var typeSelect = document.getElementById('eventType');
  var nameInput = document.getElementById('customerName');
  var phoneInput = document.getElementById('phone');
  var foodInput = document.getElementById('hasFood');
  var dateInput = document.getElementById('eventDate');
  var startInput = document.getElementById('startTime');
  var hoursInput = document.getElementById('hours');
  var guestsInput = document.getElementById('guestsCount');
  var culturalInput = document.getElementById('isCultural');
  var manualInput = document.getElementById('manualDiscount');

  var foodSection = document.getElementById('foodSection');
  var foodSelect = document.getElementById('foodSelect');
  var foodQuantity = document.getElementById('foodQuantity');
  var addFoodBtn = document.getElementById('addFoodBtn');
  var foodList = document.getElementById('foodList');
  var foodMsg = document.getElementById('foodMsg');
  var foodValue = document.getElementById('foodValue');

  var selectedFoods = [];

  var hourlyValue = document.getElementById('hourlyValue');
  var cateringValue = document.getElementById('cateringValue');
  var subtotalValue = document.getElementById('subtotalValue');
  var culturalValue = document.getElementById('culturalValue');
  var manualValue = document.getElementById('manualValue');
  var totalValue = document.getElementById('totalValue');
  var rateNote = document.getElementById('rateNote');
  var endTimeText = document.getElementById('endTimeText');
  var durationText = document.getElementById('durationText');
  var culturalLabel = document.getElementById('culturalLabel');
  var cateringNote = document.getElementById('cateringNote');
  var formMsg = document.getElementById('formMsg');

  var eventsBody = document.getElementById('eventsBody');
  var modalTitle = document.getElementById('eventTitle');
  var submitBtn = form.querySelector('button[type="submit"]');

  var editingId = null;

  // ---------- ابزار ----------

  function toman(n) {
    return faNum(n) + ' تومان';
  }

  function setMsg(text) {
    formMsg.textContent = text || '';
  }

  function pad2(n) {
    return Number(n) < 10 ? '0' + Number(n) : String(Number(n));
  }

  // ساعت شروع را می‌خواند: «۱۸»، «18»، «۱۸:۳۰» یا «18:30»
  function parseStart(value) {
    var s = toEnglishDigits(value).trim().replace(/[.٫،]/g, ':');
    if (!s) return null;
    var m = s.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (!m) return null;
    var h = Number(m[1]);
    var min = m[2] ? Number(m[2]) : 0;
    if (h > 23 || min > 59) return null;
    return { minutes: h * 60 + min, text: pad2(h) + ':' + pad2(min) };
  }

  // ساعت پایان = ساعت شروع + مدت زمان (اگر از نصفه شب گذشت، برمی‌گردد)
  function computeEnd(startMinutes, hours) {
    var mins = Math.round(Number(hours) * 60);
    if (!isFinite(mins) || mins <= 0) return null;
    var total = ((startMinutes + mins) % 1440 + 1440) % 1440;
    return {
      minutes: mins,
      text: pad2(Math.floor(total / 60)) + ':' + pad2(total % 60)
    };
  }

  function durationLabel(mins) {
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    var parts = [];
    if (h) parts.push(faNum(h) + ' ساعت');
    if (m) parts.push(faNum(m) + ' دقیقه');
    if (!parts.length) parts.push('۰ ساعت');
    return parts.join(' و ') + ' (' + faNum(mins) + ' دقیقه)';
  }

  function readNumber(value) {
    var raw = toEnglishDigits(value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return NaN;
    return Number(raw);
  }

  function readPercent() {
    var raw = toEnglishDigits(manualInput.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return { ok: true, percent: 0 };
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 100) return { ok: false, percent: 0 };
    return { ok: true, percent: n };
  }

  function foodLineTotal(item) {
    return toman(Math.round(Number(item.price) * Number(item.quantity)));
  }

  function renderFoodList() {
    foodList.textContent = '';
    if (!selectedFoods.length) {
      var empty = document.createElement('li');
      empty.className = 'food-empty';
      empty.textContent = 'هنوز غذایی اضافه نشده است.';
      foodList.appendChild(empty);
      return;
    }

    selectedFoods.forEach(function (item, index) {
      var li = document.createElement('li');

      var name = document.createElement('span');
      name.className = 'food-name';
      name.textContent = item.name + ' × ' + faNum(item.quantity);

      var total = document.createElement('span');
      total.className = 'food-total';
      total.textContent = foodLineTotal(item);

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'food-del';
      del.textContent = '×';
      del.dataset.index = index;
      del.setAttribute('aria-label', 'حذف ' + item.name);

      li.appendChild(name);
      li.appendChild(total);
      li.appendChild(del);
      foodList.appendChild(li);
    });
  }

  function setFoodMsg(text) {
    foodMsg.textContent = text || '';
  }

  function toggleFoodSection() {
    foodSection.hidden = !foodInput.checked;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- محاسبه زنده ----------

  function recalc() {
    var type = KM.getHallEventType(typeSelect.value);
    var hours = readNumber(hoursInput.value);
    var guests = readNumber(guestsInput.value);
    var percent = readPercent();
    var start = parseStart(startInput.value);
    var rawHours = readNumber(hoursInput.value);
    var end = start && isFinite(rawHours) ? computeEnd(start.minutes, rawHours) : null;

    endTimeText.textContent = end ? KM.faDigits(end.text) : '—';
    durationText.textContent = end ? 'مدت: ' + durationLabel(end.minutes) : 'مدت: —';

    var calc = KM.computeHallPrice(
      typeSelect.value,
      foodInput.checked,
      isFinite(hours) ? hours : 0,
      isFinite(guests) ? guests : 0,
      culturalInput.checked,
      percent.ok ? percent.percent : 0,
      selectedFoods
    );

    var rates = KM.getHallRates();
    var hourlyRate = type ? (type.key === 'meeting' ? rates.meetingHourly : rates.ceremonyHourly) : 0;
    rateNote.textContent = foodInput.checked
      ? '(با غذا معاف)'
      : (type ? '(نرخ ' + toman(hourlyRate) + ' در ساعت)' : '');
    cateringNote.textContent = '(' + toman(foodInput.checked ? rates.cateringWithFood : rates.cateringWithoutFood) + ' × ' + faNum(calc.guests) + ' نفر)';

    hourlyValue.textContent = toman(calc.hourlyCost);
    cateringValue.textContent = toman(calc.cateringCost);
    foodValue.textContent = toman(calc.foodCost);
    subtotalValue.textContent = toman(calc.subtotal);
    culturalLabel.textContent = culturalInput.checked ? 'تخفیف فرهنگی (۱۰٪)' : 'تخفیف فرهنگی (اعمال نشده)';
    culturalValue.textContent = culturalInput.checked ? '−' + toman(calc.culturalDiscount) : toman(0);
    manualValue.textContent = '−' + toman(calc.manualDiscount);
    totalValue.textContent = toman(calc.total);

    var err = '';
    var hoursRaw = readNumber(hoursInput.value);
    var guestsRaw = readNumber(guestsInput.value);
    if (!isFinite(hoursRaw) || hoursRaw <= 0) err = 'مدت زمان باید بزرگ‌تر از صفر باشد.';
    else if (!isFinite(guestsRaw) || guestsRaw < 1) err = 'تعداد مهمانان باید حداقل ۱ نفر باشد.';
    else if (!percent.ok) err = 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.';
    setMsg(err);
    submitBtn.disabled = !!err;

    return { calc: calc, percentOk: percent.ok, error: err };
  }

  // ---------- لیست مراسم ----------

  function renderEvents() {
    eventsBody.textContent = '';
    var events = KM.getHallEvents().slice().sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    if (!events.length) {
      var tr = document.createElement('tr');
      tr.className = 'empty-row';
      var td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'هنوز مراسمی ثبت نشده است.';
      tr.appendChild(td);
      eventsBody.appendChild(tr);
      return;
    }

    events.forEach(function (ev) {
      var tr = document.createElement('tr');

      var name = document.createElement('td');
      name.textContent = ev.customerName || '—';

      var type = document.createElement('td');
      type.textContent = ev.eventType || '—';
      if (ev.hasFood) {
        var tag = document.createElement('span');
        tag.className = 'tag-food';
        tag.textContent = 'با غذا';
        type.appendChild(document.createTextNode(' '));
        type.appendChild(tag);
      }

      var date = document.createElement('td');
      date.textContent = KM.formatJalali(ev.date);

      var time = document.createElement('td');
      time.textContent = (ev.startTime || '—') + ' تا ' + (ev.endTime || '—');

      var hoursCell = document.createElement('td');
      hoursCell.textContent = faNum(ev.hours) + ' ساعت';

      var guests = document.createElement('td');
      guests.textContent = faNum(ev.guestsCount) + ' نفر';

      var total = document.createElement('td');
      total.className = 'total-cell';
      total.textContent = toman(ev.totalPrice);

      var action = document.createElement('td');
      action.className = 'actions-cell';

      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'edit-btn';
      edit.textContent = '✏️ ویرایش';
      edit.dataset.eventId = ev.id;

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del-btn';
      del.textContent = 'حذف مراسم';
      del.dataset.eventId = ev.id;

      action.appendChild(edit);
      action.appendChild(del);

      tr.appendChild(name);
      tr.appendChild(type);
      tr.appendChild(date);
      tr.appendChild(time);
      tr.appendChild(hoursCell);
      tr.appendChild(guests);
      tr.appendChild(total);
      tr.appendChild(action);
      eventsBody.appendChild(tr);
    });
  }

  // ---------- مودال ----------

  function openModal(event) {
    form.reset();
    editingId = event ? event.id : null;
    modalTitle.textContent = event ? 'ویرایش مراسم' : 'ثبت مراسم جدید';
    submitBtn.textContent = event ? 'ذخیره تغییرات' : 'ثبت مراسم';
    setMsg('');

    if (event) {
      var type = KM.getHallEventTypes().filter(function (t) { return t.label === event.eventType; })[0];
      if (type) typeSelect.value = type.key;
      nameInput.value = event.customerName || '';
      phoneInput.value = event.phone || '';
      foodInput.checked = !!event.hasFood;
      culturalInput.checked = !!event.isCultural;
      manualInput.value = event.manualDiscountPercent || 0;
      dateInput.value = event.date || KM.todayJalali();
      startInput.value = event.startTime || KM.faDigits('18:00');
      hoursInput.value = event.hours != null ? event.hours : 1;
      guestsInput.value = event.guestsCount != null ? event.guestsCount : 1;
    } else {
      foodInput.checked = false;
      culturalInput.checked = false;
      manualInput.value = '0';
      guestsInput.value = '1';
      startInput.value = KM.faDigits('18:00');
      hoursInput.value = '4';
      dateInput.value = KM.todayJalali();
    }

    selectedFoods = [];
    if (event && Array.isArray(event.foods)) {
      event.foods.forEach(function (item) {
        var q = Number(item.quantity);
        var p = Number(item.price);
        if (isFinite(q) && q > 0 && isFinite(p)) {
          selectedFoods.push({ name: item.name, price: p, quantity: q });
        }
      });
    }
    foodQuantity.value = '1';
    setFoodMsg('');
    renderFoodList();
    toggleFoodSection();

    recalc();
    modal.hidden = false;
    nameInput.focus();
  }

  function closeModal() {
    modal.hidden = true;
    KM.closeDatePicker();
  }

  KM.getHallEventTypes().forEach(function (type) {
    var option = document.createElement('option');
    option.value = type.key;
    option.textContent = type.label;
    typeSelect.appendChild(option);
  });

  KM.getFoods().forEach(function (food) {
    var option = document.createElement('option');
    option.value = food.id;
    option.textContent = food.name + ' — ' + toman(food.price);
    foodSelect.appendChild(option);
  });

  addFoodBtn.addEventListener('click', function () {
    var food = KM.getFood(foodSelect.value);
    var qty = Math.floor(readNumber(foodQuantity.value));

    if (!food) return setFoodMsg('یک غذا از منو انتخاب کن.');
    if (!isFinite(qty) || qty < 1) {
      setFoodMsg('تعداد پرس باید حداقل ۱ باشد.');
      return KM.showToast('تعداد پرس باید حداقل ۱ باشد.', 'error');
    }

    var existing = null;
    for (var i = 0; i < selectedFoods.length; i++) {
      if (selectedFoods[i].name === food.name) { existing = selectedFoods[i]; break; }
    }
    if (existing) {
      existing.quantity += qty;
    } else {
      selectedFoods.push({ name: food.name, price: food.price, quantity: qty });
    }

    foodQuantity.value = '1';
    setFoodMsg('');
    renderFoodList();
    setMsg('');
    recalc();
  });

  foodList.addEventListener('click', function (e) {
    var btn = e.target.closest('.food-del');
    if (!btn) return;
    selectedFoods.splice(Number(btn.dataset.index), 1);
    setFoodMsg('');
    renderFoodList();
    recalc();
  });

  document.getElementById('newEventBtn').addEventListener('click', function () { openModal(null); });
  document.getElementById('closeModal').addEventListener('click', closeModal);
  document.getElementById('cancelEvent').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });

  KM.attachDatePicker(dateInput, document.getElementById('eventDateBtn'));
  dateInput.addEventListener('change', function () { setMsg(''); recalc(); });

  startInput.addEventListener('change', function () {
    var start = parseStart(startInput.value);
    if (start) startInput.value = KM.faDigits(start.text);
    setMsg('');
    recalc();
  });
  startInput.addEventListener('input', function () { setMsg(''); recalc(); });

  [hoursInput, guestsInput, manualInput, typeSelect].forEach(function (input) {
    input.addEventListener('input', function () { setMsg(''); recalc(); });
    input.addEventListener('change', function () { setMsg(''); recalc(); });
  });
  foodInput.addEventListener('change', function () {
    setMsg('');
    toggleFoodSection();
    recalc();
  });
  culturalInput.addEventListener('change', function () { setMsg(''); recalc(); });

  // ---------- ثبت ----------

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = nameInput.value.trim();
    var phone = toEnglishDigits(phoneInput.value).replace(/[\s-]/g, '');
    var date = KM.parseJalali(dateInput.value);
    var start = parseStart(startInput.value);
    var hours = readNumber(hoursInput.value);
    var end = start && isFinite(hours) ? computeEnd(start.minutes, hours) : null;
    var guests = readNumber(guestsInput.value);
    var percent = readPercent();
    var type = KM.getHallEventType(typeSelect.value);

    if (!name) return setMsg('نام مشتری را وارد کنید.');
    if (!phone) return setMsg('شماره تماس را وارد کنید.');
    if (!/^0?\d{10}$/.test(phone)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!type) return setMsg('نوع مراسم را انتخاب کنید.');
    if (!date) return setMsg('تاریخ مراسم معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۰');
    if (!start) return setMsg('ساعت شروع معتبر نیست. نمونه: ۱۸ یا ۱۸:۰۰');
    if (!isFinite(hours) || hours <= 0) {
      setMsg('مدت زمان باید بزرگ‌تر از صفر باشد.');
      return KM.showToast('مدت زمان باید بزرگ‌تر از صفر باشد.', 'error');
    }
    if (!end) return setMsg('ساعت پایان حساب نشد. ساعت شروع و مدت زمان را بررسی کن.');
    if (!isFinite(guests) || guests < 1) {
      setMsg('تعداد مهمانان باید حداقل ۱ نفر باشد.');
      return KM.showToast('تعداد مهمانان باید حداقل ۱ نفر باشد.', 'error');
    }
    if (!percent.ok) {
      setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');
      return KM.showToast('درصد تخفیف بین ۰ تا ۱۰۰ باشد.', 'error');
    }
    if (foodInput.checked && !selectedFoods.length) return setMsg('برای مراسم با غذا، حداقل یک غذا اضافه کن.');

    dateInput.value = KM.jalaliString(date.jy, date.jm, date.jd);
    var calc = KM.computeHallPrice(type.key, foodInput.checked, hours, guests, culturalInput.checked, percent.percent, selectedFoods);

    var event = {
      id: editingId || KM.makeId(),
      customerName: name,
      phone: phone,
      eventType: type.label,
      hasFood: foodInput.checked,
      date: KM.jalaliString(date.jy, date.jm, date.jd),
      startTime: KM.faDigits(start.text),
      endTime: KM.faDigits(end.text),
      hours: calc.hours,
      guestsCount: calc.guests,
      isCultural: culturalInput.checked,
      manualDiscountPercent: calc.percent,
      foods: foodInput.checked ? selectedFoods.map(function (item) {
        return { name: item.name, price: item.price, quantity: item.quantity };
      }) : [],
      basePrice: calc.subtotal,
      culturalDiscount: calc.culturalDiscount,
      manualDiscountAmount: calc.manualDiscount,
      totalPrice: calc.total,
      createdAt: new Date().toISOString()
    };

    var list = KM.getHallEvents();

    if (editingId) {
      var index = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === editingId) { index = i; break; }
      }
      if (index === -1) return setMsg('این مراسم پیدا نشد. صفحه را دوباره باز کن.');
      event.createdAt = list[index].createdAt || event.createdAt;
      list[index] = event;
    } else {
      list.push(event);
    }

    if (!KM.saveHallEvents(list)) {
      setMsg('ذخیره مراسم ممکن نشد. فضای مرورگر را بررسی کنید.');
      return KM.showToast('ذخیره مراسم ممکن نشد. فضای مرورگر را بررسی کنید.', 'error');
    }

    closeModal();
    renderEvents();
    KM.showToast(editingId ? 'تغییرات مراسم ذخیره شد.' : 'مراسم با موفقیت ثبت شد.');
  });

  // ---------- حذف مراسم ----------

  eventsBody.addEventListener('click', function (e) {
    var editBtn = e.target.closest('.edit-btn');
    if (editBtn) {
      var target = KM.getHallEvents().filter(function (ev) { return ev.id === editBtn.dataset.eventId; })[0];
      if (target) openModal(target);
      return;
    }

    var btn = e.target.closest('.del-btn');
    if (!btn) return;

    if (!window.confirm('آیا از حذف این مراسم مطمئن هستید؟')) return;

    var list = KM.getHallEvents().filter(function (ev) { return ev.id !== btn.dataset.eventId; });
    KM.saveHallEvents(list);
    renderEvents();
    KM.showToast('مراسم حذف شد.');
  });

  renderEvents();
})();
