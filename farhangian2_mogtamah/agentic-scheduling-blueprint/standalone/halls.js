/*
 * خانه معلم — رزرو مراسم
 * تمام داده‌ها از APIهای /api/ceremonies و /api/foods دریافت و ذخیره می‌شوند.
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

  var events = [];
  var foods = [];
  var selectedFoods = [];
  var editingId = null;

  function toman(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function setMsg(text) {
    formMsg.textContent = text || '';
  }

  function pad2(n) {
    return Number(n) < 10 ? '0' + Number(n) : String(Number(n));
  }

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

  function findFoodById(id) {
    for (var i = 0; i < foods.length; i++) {
      if (String(foods[i].id) === String(id)) return foods[i];
    }
    return null;
  }

  function findEventById(id) {
    for (var i = 0; i < events.length; i++) {
      if (String(events[i].id) === String(id)) return events[i];
    }
    return null;
  }

  function populateFoodSelect() {
    foodSelect.textContent = '';
    foods.forEach(function (food) {
      var option = document.createElement('option');
      option.value = food.id;
      option.textContent = food.name + ' — ' + toman(food.price);
      foodSelect.appendChild(option);
    });
  }

  async function loadData() {
    try {
      var results = await Promise.all([
        KM.apiFetch('/api/ceremonies'),
        KM.apiFetch('/api/foods')
      ]);
      events = Array.isArray(results[0]) ? results[0] : [];
      foods = Array.isArray(results[1]) ? results[1] : [];
      populateFoodSelect();
      renderEvents();
    } catch (err) {
      eventsBody.textContent = '';
      var tr = document.createElement('tr');
      tr.className = 'empty-row';
      var td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = (err && err.message) || 'دریافت لیست مراسم‌ها ناموفق بود.';
      tr.appendChild(td);
      eventsBody.appendChild(tr);
    }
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
      total.textContent = toman(Math.round(Number(item.price) * Number(item.quantity)));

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

  function recalc() {
    var type = KM.getHallEventType(typeSelect.value);
    var hours = readNumber(hoursInput.value);
    var guests = readNumber(guestsInput.value);
    var percent = readPercent();
    var start = parseStart(startInput.value);
    var end = start && isFinite(hours) ? computeEnd(start.minutes, hours) : null;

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
    if (!isFinite(hours) || hours <= 0) err = 'مدت زمان باید بزرگ‌تر از صفر باشد.';
    else if (hours > 24) err = 'مدت زمان مراسم نمی‌تواند بیشتر از ۲۴ ساعت باشد.';
    else if (!isFinite(guests) || guests < 1) err = 'تعداد مهمانان باید حداقل ۱ نفر باشد.';
    else if (!percent.ok) err = 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.';
    setMsg(err);
    submitBtn.disabled = !!err;
  }

  function renderEvents() {
    eventsBody.textContent = '';
    var visible = events.filter(function (ev) { return ev.status !== 'cancelled'; });

    if (!visible.length) {
      var tr = document.createElement('tr');
      tr.className = 'empty-row';
      var td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'هنوز مراسمی ثبت نشده است.';
      tr.appendChild(td);
      eventsBody.appendChild(tr);
      return;
    }

    var admin = KM.isAdmin();

    visible.forEach(function (ev) {
      var tr = document.createElement('tr');

      var name = document.createElement('td');
      name.textContent = ev.customer_name || '—';

      var type = document.createElement('td');
      type.textContent = ev.event_label || ev.ceremony_type || '—';
      if (ev.has_food) {
        var tag = document.createElement('span');
        tag.className = 'tag-food';
        tag.textContent = 'با غذا';
        type.appendChild(document.createTextNode(' '));
        type.appendChild(tag);
      }

      var date = document.createElement('td');
      date.textContent = KM.formatJalali(ev.event_date_jalali);

      var time = document.createElement('td');
      time.textContent = KM.formatTimeFromISO(ev.start_datetime) + ' تا ' + KM.formatTimeFromISO(ev.end_datetime);

      var hoursCell = document.createElement('td');
      hoursCell.textContent = faNum(ev.duration_hours) + ' ساعت';

      var guests = document.createElement('td');
      guests.textContent = faNum(ev.guests_count) + ' نفر';

      var total = document.createElement('td');
      total.className = 'total-cell';
      total.textContent = toman(ev.final_amount);

      var action = document.createElement('td');
      action.className = 'actions-cell';

      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'edit-btn';
      edit.textContent = '✏️ ویرایش';
      edit.dataset.eventId = ev.id;
      edit.disabled = Boolean(ev.is_settled);
      action.appendChild(edit);

      if (admin) {
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'del-btn';
        del.textContent = 'حذف مراسم';
        del.dataset.eventId = ev.id;
        del.disabled = Boolean(ev.is_settled);
        action.appendChild(del);
      }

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

  function openModal(event) {
    form.reset();
    editingId = event ? event.id : null;
    modalTitle.textContent = event ? 'ویرایش مراسم' : 'ثبت مراسم جدید';
    submitBtn.textContent = event ? 'ذخیره تغییرات' : 'ثبت مراسم';
    setMsg('');

    if (event) {
      var mapped = KM.getHallEventType(event.ceremony_type || event.event_type);
      if (mapped) typeSelect.value = mapped.key;
      nameInput.value = event.customer_name || '';
      phoneInput.value = event.customer_phone || '';
      foodInput.checked = !!event.has_food;
      culturalInput.checked = !!event.is_cultural;
      manualInput.value = event.manual_discount_percent || 0;
      dateInput.value = event.event_date_jalali ? KM.faDigits(event.event_date_jalali) : KM.todayJalali();
      startInput.value = KM.formatTimeFromISO(event.start_datetime);
      hoursInput.value = event.duration_hours != null ? event.duration_hours : 1;
      guestsInput.value = event.guests_count != null ? event.guests_count : 1;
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
        var p = Number(item.unit_price != null ? item.unit_price : item.price);
        if (isFinite(q) && q > 0 && isFinite(p)) {
          selectedFoods.push({
            food_id: item.food_id || '',
            name: item.name,
            price: p,
            quantity: q
          });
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
    if (KM.closeDatePicker) KM.closeDatePicker();
  }

  KM.getHallEventTypes().forEach(function (type) {
    var option = document.createElement('option');
    option.value = type.key;
    option.textContent = type.label;
    typeSelect.appendChild(option);
  });

  addFoodBtn.addEventListener('click', function () {
    var food = findFoodById(foodSelect.value);
    var qty = Math.floor(readNumber(foodQuantity.value));

    if (!food) return setFoodMsg('یک غذا از منو انتخاب کنید.');
    if (!isFinite(qty) || qty < 1) {
      setFoodMsg('تعداد پرس باید حداقل ۱ باشد.');
      return KM.showToast('تعداد پرس باید حداقل ۱ باشد.', 'error');
    }

    // سرور فعلاً یک نوع غذا به ازای هر مراسم دریافت می‌کند
    selectedFoods = [{ food_id: food.id, name: food.name, price: Number(food.price), quantity: qty }];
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

  if (KM.attachDatePicker) KM.attachDatePicker(dateInput, document.getElementById('eventDateBtn'));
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

  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    var name = nameInput.value.trim();
    var phoneDigits = toEnglishDigits(phoneInput.value).replace(/[\s-]/g, '');
    var dateParsed = KM.parseJalali(dateInput.value);
    var start = parseStart(startInput.value);
    var hours = readNumber(hoursInput.value);
    var guests = Math.floor(readNumber(guestsInput.value));
    var percent = readPercent();
    var type = KM.getHallEventType(typeSelect.value);

    if (!name || name.length < 2) return setMsg('نام مشتری را وارد کنید.');
    if (!/^0?\d{10}$/.test(phoneDigits)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!type) return setMsg('نوع مراسم را انتخاب کنید.');
    if (!dateParsed) return setMsg('تاریخ مراسم معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۰');
    if (!start) return setMsg('ساعت شروع معتبر نیست. نمونه: ۱۸ یا ۱۸:۰۰');
    if (!isFinite(hours) || hours <= 0) return setMsg('مدت زمان باید بزرگ‌تر از صفر باشد.');
    if (hours > 24) return setMsg('مدت زمان مراسم نمی‌تواند بیشتر از ۲۴ ساعت باشد.');
    if (!isFinite(guests) || guests < 1) return setMsg('تعداد مهمانان باید حداقل ۱ نفر باشد.');
    if (!percent.ok) return setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');
    if (foodInput.checked && !selectedFoods.length) return setMsg('برای مراسم با غذا، یک غذا انتخاب کنید.');

    var startIso = KM.jalaliToIsoTehran(
      KM.jalaliAsciiString(dateParsed.jy, dateParsed.jm, dateParsed.jd),
      start.text
    );
    if (!startIso) return setMsg('تبدیل تاریخ و ساعت شروع ناموفق بود.');

    var payload = {
      ceremony_type: type.apiType,
      customer_name: name,
      customer_phone: phoneDigits,
      start_datetime: startIso,
      duration_hours: hours,
      guests_count: guests,
      has_food: foodInput.checked,
      is_cultural: culturalInput.checked,
      manual_discount_percent: percent.percent
    };

    if (foodInput.checked && selectedFoods[0]) {
      payload.food_id = selectedFoods[0].food_id;
      payload.food_quantity = selectedFoods[0].quantity;
    }

    submitBtn.disabled = true;
    try {
      if (editingId) {
        await KM.apiFetch('/api/ceremonies/' + encodeURIComponent(editingId), {
          method: 'PUT',
          body: payload
        });
        KM.showToast('تغییرات مراسم ذخیره شد.');
      } else {
        await KM.apiFetch('/api/ceremonies', {
          method: 'POST',
          body: payload
        });
        KM.showToast('مراسم با موفقیت ثبت شد.');
      }
      closeModal();
      await loadData();
    } catch (err) {
      setMsg((err && err.message) || 'ثبت مراسم انجام نشد.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  eventsBody.addEventListener('click', async function (e) {
    var editBtn = e.target.closest('.edit-btn');
    if (editBtn) {
      var target = findEventById(editBtn.dataset.eventId);
      if (target) openModal(target);
      return;
    }

    var delBtn = e.target.closest('.del-btn');
    if (!delBtn) return;
    if (!window.confirm('آیا از حذف این مراسم مطمئن هستید؟')) return;

    try {
      await KM.apiFetch('/api/ceremonies/' + encodeURIComponent(delBtn.dataset.eventId), {
        method: 'DELETE'
      });
      KM.showToast('مراسم حذف شد.');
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
