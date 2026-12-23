/*
 * خانه معلم — صفحه رزرو سوئیت
 * تمام داده‌ها از APIهای /api/suites و /api/reservations دریافت و ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var money = KM.money;
  var faDigits = KM.faDigits;
  var toEnglishDigits = KM.toEnglishDigits;

  var grid = document.getElementById('suiteGrid');

  var reserveModal = document.getElementById('reserveModal');
  var reserveTitle = document.getElementById('reserveTitle');
  var reserveForm = document.getElementById('reserveForm');
  var nameInput = document.getElementById('customerName');
  var phoneInput = document.getElementById('phone');
  var culturalInput = document.getElementById('isCultural');
  var manualInput = document.getElementById('manualDiscount');
  var checkInInput = document.getElementById('checkIn');
  var checkInTime = document.getElementById('checkInTime');
  var checkOutInput = document.getElementById('checkOut');
  var checkOutTime = document.getElementById('checkOutTime');
  var nightsValue = document.getElementById('nightsValue');
  var baseValue = document.getElementById('baseValue');
  var culturalValue = document.getElementById('culturalValue');
  var manualValue = document.getElementById('manualValue');
  var totalValue = document.getElementById('totalValue');
  var formMsg = document.getElementById('formMsg');
  var submitBtn = reserveForm.querySelector('button[type="submit"]');

  var detailsModal = document.getElementById('detailsModal');
  var detailsList = document.getElementById('detailsList');
  var settleBtn = document.getElementById('settleBtn');

  var suites = [];
  var activeReservations = [];
  var current = null; // { suite, reservation }

  // ---------- ابزار ----------

  function addDaysJalali(str, days) {
    var p = KM.parseJalali(str);
    if (!p) return str;
    var g = KM.toGregorian(p.jy, p.jm, p.jd);
    var d = new Date(Date.UTC(g.gy, g.gm - 1, g.gd));
    d.setUTCDate(d.getUTCDate() + days);
    var j = KM.toJalaali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    return KM.jalaliString(j.jy, j.jm, j.jd);
  }

  function normalizeDate(value) {
    var p = KM.parseJalali(value);
    return p ? KM.jalaliString(p.jy, p.jm, p.jd) : null;
  }

  function normalizeTime(value) {
    var v = toEnglishDigits(value).trim();
    var m = v.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    var h = Number(m[1]);
    var min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return (h < 10 ? '0' + h : String(h)) + ':' + (min < 10 ? '0' + min : String(min));
  }

  function setMsg(text) {
    formMsg.textContent = text || '';
  }

  function open(el) { el.hidden = false; }
  function close(el) { el.hidden = true; }

  function addMetaItem(listEl, label, value) {
    var li = document.createElement('li');
    li.appendChild(document.createTextNode(label + ': '));
    var b = document.createElement('b');
    b.textContent = value;
    li.appendChild(b);
    listEl.appendChild(li);
  }

  function findSuite(id) {
    var numId = Number(id);
    for (var i = 0; i < suites.length; i++) {
      if (Number(suites[i].id) === numId) return suites[i];
    }
    return null;
  }

  function findActiveReservation(suiteId) {
    var numId = Number(suiteId);
    for (var i = 0; i < activeReservations.length; i++) {
      if (Number(activeReservations[i].suite_id) === numId && activeReservations[i].status === 'active') {
        return activeReservations[i];
      }
    }
    return null;
  }

  function readPercent() {
    var raw = toEnglishDigits(manualInput.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return { ok: true, percent: 0 };
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 100) return { ok: false, percent: 0 };
    return { ok: true, percent: n };
  }

  function stayText(reservation) {
    var from = faDigits(reservation.check_in_date || '') + (reservation.check_in_time ? ' ساعت ' + faDigits(reservation.check_in_time) : '');
    var to = faDigits(reservation.check_out_date || '') + (reservation.check_out_time ? ' ساعت ' + faDigits(reservation.check_out_time) : '');
    return 'از ' + from + ' تا ' + to;
  }

  // ---------- بارگذاری از سرور ----------

  async function loadData() {
    try {
      var results = await Promise.all([
        KM.apiFetch('/api/suites'),
        KM.apiFetch('/api/reservations?status=active')
      ]);
      suites = Array.isArray(results[0]) ? results[0] : [];
      activeReservations = Array.isArray(results[1]) ? results[1] : [];
      renderGrid();
    } catch (err) {
      grid.textContent = '';
      var empty = document.createElement('p');
      empty.textContent = (err && err.message) || 'دریافت لیست سوئیت‌ها ناموفق بود.';
      grid.appendChild(empty);
    }
  }

  // ---------- تقویم شمسی ----------

  var picker = document.createElement('div');
  picker.className = 'dp';
  picker.hidden = true;
  picker.innerHTML =
    '<div class="dp-head">' +
      '<button type="button" class="dp-nav" data-nav="prev" aria-label="ماه قبل">›</button>' +
      '<span class="dp-title"></span>' +
      '<button type="button" class="dp-nav" data-nav="next" aria-label="ماه بعد">‹</button>' +
    '</div>' +
    '<div class="dp-week"></div>' +
    '<div class="dp-grid"></div>' +
    '<div class="dp-foot"><button type="button" data-pick="today">امروز</button><button type="button" data-pick="close">بستن</button></div>';
  document.body.appendChild(picker);

  var dpTitle = picker.querySelector('.dp-title');
  var dpWeek = picker.querySelector('.dp-week');
  var dpGrid = picker.querySelector('.dp-grid');
  var dpYear = 1405;
  var dpMonth = 1;
  var dpInput = null;

  ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].forEach(function (d) {
    var s = document.createElement('span');
    s.textContent = d;
    dpWeek.appendChild(s);
  });

  function renderPicker() {
    dpTitle.textContent = KM.JALALI_MONTHS[dpMonth - 1] + ' ' + faDigits(dpYear);
    dpGrid.textContent = '';

    var first = KM.toGregorian(dpYear, dpMonth, 1);
    var weekday = new Date(Date.UTC(first.gy, first.gm - 1, first.gd)).getUTCDay();
    var offset = (weekday + 1) % 7;
    var len = KM.jalaaliMonthLength(dpYear, dpMonth);
    var selected = dpInput ? KM.parseJalali(dpInput.value) : null;
    var today = KM.todayJalaliObj();

    for (var i = 0; i < offset; i++) {
      var empty = document.createElement('span');
      empty.className = 'dp-day dp-empty';
      dpGrid.appendChild(empty);
    }

    for (var d = 1; d <= len; d++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dp-day';
      btn.textContent = faDigits(d);
      btn.dataset.day = d;
      if (selected && selected.jy === dpYear && selected.jm === dpMonth && selected.jd === d) {
        btn.classList.add('is-selected');
      }
      if (today.jy === dpYear && today.jm === dpMonth && today.jd === d) {
        btn.classList.add('is-today');
      }
      dpGrid.appendChild(btn);
    }
  }

  function positionPicker() {
    if (!dpInput || picker.hidden) return;
    var r = dpInput.getBoundingClientRect();
    var w = 268;
    var left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    var top = r.bottom + 6;
    var h = picker.offsetHeight;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    picker.style.left = left + 'px';
    picker.style.top = top + 'px';
  }

  function openPicker(input) {
    dpInput = input;
    var p = KM.parseJalali(input.value) || KM.todayJalaliObj();
    dpYear = p.jy;
    dpMonth = p.jm;
    renderPicker();
    picker.hidden = false;
    positionPicker();
  }

  function closePicker() {
    picker.hidden = true;
    dpInput = null;
  }

  function pickDate(day) {
    if (!dpInput) return;
    dpInput.value = KM.jalaliString(dpYear, dpMonth, day);
    dpInput.dispatchEvent(new Event('change', { bubbles: true }));
    closePicker();
  }

  picker.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      if (nav.dataset.nav === 'prev') {
        dpMonth -= 1;
        if (dpMonth < 1) { dpMonth = 12; dpYear -= 1; }
      } else {
        dpMonth += 1;
        if (dpMonth > 12) { dpMonth = 1; dpYear += 1; }
      }
      renderPicker();
      positionPicker();
      return;
    }

    var day = e.target.closest('.dp-day:not(.dp-empty)');
    if (day && day.dataset.day) {
      pickDate(Number(day.dataset.day));
      return;
    }

    var pick = e.target.closest('[data-pick]');
    if (pick) {
      if (pick.dataset.pick === 'today') {
        var t = KM.todayJalaliObj();
        dpYear = t.jy;
        dpMonth = t.jm;
        pickDate(t.jd);
      } else {
        closePicker();
      }
    }
  });

  document.addEventListener('mousedown', function (e) {
    if (picker.hidden) return;
    if (picker.contains(e.target)) return;
    if (dpInput && dpInput === e.target) return;
    closePicker();
  });

  window.addEventListener('resize', positionPicker);
  window.addEventListener('scroll', function () {
    if (!picker.hidden) positionPicker();
  }, true);

  [checkInInput, checkOutInput].forEach(function (input) {
    input.addEventListener('focus', function () { openPicker(input); });
    input.addEventListener('click', function () { openPicker(input); });
    input.addEventListener('change', function () {
      var p = KM.parseJalali(input.value);
      if (p) input.value = KM.jalaliString(p.jy, p.jm, p.jd);
      recalc();
    });
  });

  document.getElementById('checkInBtn').addEventListener('click', function () { openPicker(checkInInput); });
  document.getElementById('checkOutBtn').addEventListener('click', function () { openPicker(checkOutInput); });

  // ---------- نمایش کارت‌ها ----------

  function renderGrid() {
    grid.textContent = '';
    suites.forEach(function (suite) {
      var reservation = findActiveReservation(suite.id);
      var isBusy = suite.status === 'occupied' || Boolean(reservation);
      var isCleaning = !isBusy && suite.status === 'cleaning';

      var card = document.createElement('article');
      card.className = 'suite-card' + (isBusy ? ' is-busy' : (isCleaning ? ' is-cleaning' : ''));

      var head = document.createElement('div');
      head.className = 'suite-head';

      var title = document.createElement('h2');
      title.textContent = suite.name || ('سوئیت ' + faNum(suite.suite_number || suite.id));

      var badge = document.createElement('span');
      badge.className = 'badge ' + (isBusy ? 'busy' : (isCleaning ? 'cleaning' : 'free'));
      badge.textContent = isBusy ? 'اشغال' : (isCleaning ? 'در حال نظافت' : 'خالی');

      head.appendChild(title);
      head.appendChild(badge);

      var tags = document.createElement('div');
      tags.className = 'suite-tags';
      var bedsTag = document.createElement('span');
      bedsTag.className = 'tag';
      bedsTag.textContent = faNum(suite.capacity || 2) + ' خوابه';
      tags.appendChild(bedsTag);
      if (suite.is_vip) {
        var vipTag = document.createElement('span');
        vipTag.className = 'tag vip';
        vipTag.textContent = 'VIP';
        tags.appendChild(vipTag);
      }

      var meta = document.createElement('ul');
      meta.className = 'suite-meta';
      addMetaItem(meta, 'دستشویی', suite.bath_location === 'outside' ? 'بیرون' : 'داخل');
      addMetaItem(meta, 'قیمت آزاد', money(suite.base_price));
      addMetaItem(meta, 'قیمت فرهنگی', money(suite.cultural_price));

      if (reservation) {
        addMetaItem(meta, 'مشتری', reservation.guest_name || '—');
        addMetaItem(meta, 'مبلغ نهایی', money(reservation.final_amount));
      } else if (isCleaning) {
        addMetaItem(meta, 'وضعیت', 'تسویه شده / منتظر نظافت');
      }

      var desc = document.createElement('p');
      desc.className = 'suite-desc';
      desc.textContent = suite.description || suite.category || '';

      card.appendChild(head);
      card.appendChild(tags);
      card.appendChild(meta);

      if (reservation) {
        var stay = document.createElement('p');
        stay.className = 'suite-stay';
        stay.textContent = stayText(reservation);
        card.appendChild(stay);
      } else if (isCleaning) {
        var note = document.createElement('p');
        note.className = 'suite-stay';
        note.textContent = 'تسویه شده است. بعد از پایان نظافت، دکمه «پایان نظافت» را بزنید.';
        card.appendChild(note);
      }

      card.appendChild(desc);

      var actions = document.createElement('div');
      actions.className = 'suite-actions';

      if (isBusy || isCleaning) {
        var blocked = document.createElement('button');
        blocked.type = 'button';
        blocked.className = 'suite-btn reserve';
        blocked.textContent = 'رزرو';
        blocked.disabled = true;
        blocked.title = 'این سوئیت اشغال است. برای رزرو جدید اول تسویه کنید.';
        actions.appendChild(blocked);
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      if (isCleaning) {
        btn.className = 'suite-btn clean';
        btn.textContent = '✅ پایان نظافت (آماده تحویل)';
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = 'clean-done';
      } else if (reservation) {
        btn.className = 'suite-btn details';
        btn.textContent = 'جزئیات / تسویه';
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = 'details';
      } else if (isBusy) {
        btn.className = 'suite-btn clean';
        btn.textContent = 'آماده‌سازی';
        btn.disabled = !KM.isAdmin();
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = 'mark-empty';
      } else {
        btn.className = 'suite-btn reserve';
        btn.textContent = 'رزرو';
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = 'reserve';
      }
      actions.appendChild(btn);

      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  // ---------- محاسبه زنده ----------

  function dateError() {
    var inRaw = String(checkInInput.value || '').trim();
    var outRaw = String(checkOutInput.value || '').trim();
    if (!inRaw || !outRaw) return '';
    var diff = KM.jalaliDiffDays(inRaw, outRaw);
    if (diff === null) return 'تاریخ ورود و خروج را کامل وارد کنید. نمونه: ۱۴۰۵/۰۹/۲۰';
    if (diff < 1) return 'تاریخ خروج باید حداقل یک روز بعد از تاریخ ورود باشد.';
    return '';
  }

  function recalc() {
    var nights = KM.nightsBetween(checkInInput.value, checkOutInput.value);
    var percent = readPercent();
    var suite = current ? current.suite : null;
    var calc = KM.computePrice(suite, culturalInput.checked, nights, percent.ok ? percent.percent : 0);

    nightsValue.textContent = faNum(nights);
    baseValue.textContent = money(calc.base);
    culturalValue.textContent = '−' + money(calc.culturalDiscount);
    manualValue.textContent = '−' + money(calc.manualDiscount);
    totalValue.textContent = money(calc.total);

    var err = dateError();
    if (!err && nights < 1) err = 'تعداد شب باید حداقل ۱ باشد.';
    if (!err && !percent.ok) err = 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.';
    setMsg(err);
    submitBtn.disabled = !!err;

    return { nights: nights, calc: calc, percentOk: percent.ok, error: err };
  }

  // ---------- پایان نظافت ----------

  async function finishCleaning(suite) {
    var suiteTitle = suite.name || ('سوئیت ' + faNum(suite.id));
    if (!window.confirm('آیا نظافت ' + suiteTitle + ' تمام شده است؟')) return;

    try {
      await KM.apiFetch('/api/suites/' + encodeURIComponent(suite.id) + '/end-cleaning', {
        method: 'POST'
      });
      KM.showToast(suiteTitle + ' آماده تحویل شد.');
      await loadData();
    } catch (err) {
      // پیام خطا توسط apiFetch نمایش داده شده است
    }
  }

  async function markEmpty(suite) {
    var suiteTitle = suite.name || ('سوئیت ' + faNum(suite.id));
    if (!window.confirm('وضعیت ' + suiteTitle + ' به «خالی» تغییر کند؟')) return;

    try {
      await KM.apiFetch('/api/suites/' + encodeURIComponent(suite.id) + '/status', {
        method: 'PUT',
        body: { status: 'empty' }
      });
      KM.showToast('وضعیت ' + suiteTitle + ' به‌روزرسانی شد.');
      await loadData();
    } catch (err) {}
  }

  // ---------- مودال رزرو ----------

  function openReserve(suite) {
    if (findActiveReservation(suite.id) || suite.status === 'occupied') {
      KM.showToast('این سوئیت اشغال است. برای رزرو جدید اول تسویه کنید.', 'error');
      return;
    }
    if (suite.status === 'cleaning') {
      KM.showToast('این سوئیت در حال نظافت است. اول «پایان نظافت» را بزنید.', 'error');
      return;
    }
    current = { suite: suite, reservation: null };
    reserveTitle.textContent = 'رزرو ' + (suite.name || ('سوئیت ' + faNum(suite.id)));
    reserveForm.reset();
    culturalInput.checked = false;
    manualInput.value = '0';
    setMsg('');

    var today = KM.todayJalali();
    checkInInput.value = today;
    checkOutInput.value = addDaysJalali(today, 1);
    checkInTime.value = faDigits('14:00');
    checkOutTime.value = faDigits('12:00');

    recalc();
    open(reserveModal);
    nameInput.focus();
  }

  // ---------- مودال جزئیات ----------

  function openDetails(suite, reservation) {
    current = { suite: suite, reservation: reservation };
    detailsList.textContent = '';

    addMetaItem(detailsList, 'سوئیت', suite.name || ('سوئیت ' + faNum(suite.id)));
    addMetaItem(detailsList, 'مشتری', reservation.guest_name || '—');
    addMetaItem(detailsList, 'شماره تماس', reservation.guest_phone ? faDigits(reservation.guest_phone) : '—');
    addMetaItem(detailsList, 'ورود', faDigits(reservation.check_in_date || '—') + (reservation.check_in_time ? ' — ساعت ' + faDigits(reservation.check_in_time) : ''));
    addMetaItem(detailsList, 'خروج', faDigits(reservation.check_out_date || '—') + (reservation.check_out_time ? ' — ساعت ' + faDigits(reservation.check_out_time) : ''));
    addMetaItem(detailsList, 'تعداد شب', faNum(reservation.nights_count || 0));
    addMetaItem(detailsList, 'مبلغ پایه', money(reservation.base_amount));
    addMetaItem(detailsList, 'تخفیف فرهنگی', '−' + money(reservation.cultural_discount_amount));
    addMetaItem(
      detailsList,
      'تخفیف دستی' + (reservation.manual_discount_percent ? ' (' + faNum(reservation.manual_discount_percent) + '٪)' : ''),
      '−' + money(reservation.manual_discount_amount)
    );
    addMetaItem(detailsList, 'مبلغ نهایی', money(reservation.final_amount));

    open(detailsModal);
  }

  // ---------- رویدادها ----------

  grid.addEventListener('click', function (e) {
    var btn = e.target.closest('.suite-btn');
    if (!btn) return;
    var suite = findSuite(btn.dataset.suiteId);
    if (!suite) return;

    if (btn.dataset.action === 'clean-done') {
      finishCleaning(suite);
    } else if (btn.dataset.action === 'mark-empty') {
      markEmpty(suite);
    } else if (btn.dataset.action === 'reserve') {
      openReserve(suite);
    } else if (btn.dataset.action === 'details') {
      var reservation = findActiveReservation(suite.id);
      if (reservation) openDetails(suite, reservation);
    }
  });

  culturalInput.addEventListener('change', function () {
    setMsg('');
    recalc();
  });

  manualInput.addEventListener('input', function () {
    var p = readPercent();
    setMsg(p.ok ? '' : 'درصد تخفیف بین ۰ تا ۱۰۰ باشد.');
    recalc();
  });

  reserveForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    var suite = current && current.suite;
    if (!suite) return;

    var name = nameInput.value.trim();
    var phone = toEnglishDigits(phoneInput.value).replace(/[\s-]/g, '');
    var inDate = normalizeDate(checkInInput.value);
    var outDate = normalizeDate(checkOutInput.value);
    var inTime = normalizeTime(checkInTime.value);
    var outTime = normalizeTime(checkOutTime.value);
    var percent = readPercent();

    if (!name || name.length < 2) return setMsg('نام مشتری را کامل وارد کنید.');
    if (!/^0?\d{10}$/.test(phone)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!inDate) return setMsg('تاریخ ورود معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۰');
    if (!outDate) return setMsg('تاریخ خروج معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۳');
    if (!inTime) return setMsg('ساعت ورود را انتخاب کنید.');
    if (!outTime) return setMsg('ساعت خروج را انتخاب کنید.');
    if (!percent.ok) return setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var diff = KM.jalaliDiffDays(inDate, outDate);
    if (diff === null || diff < 1) {
      setMsg('تاریخ خروج باید بعد از تاریخ ورود باشد.');
      return KM.showToast('تاریخ خروج باید بعد از تاریخ ورود باشد.', 'error');
    }

    submitBtn.disabled = true;
    try {
      await KM.apiFetch('/api/reservations', {
        method: 'POST',
        body: {
          suite_id: Number(suite.id),
          guest_name: name,
          guest_phone: phone,
          check_in_date: toEnglishDigits(inDate),
          check_out_date: toEnglishDigits(outDate),
          check_in_time: inTime,
          check_out_time: outTime,
          is_cultural: culturalInput.checked,
          manual_discount_percent: percent.percent
        }
      });

      close(reserveModal);
      KM.showToast('رزرو ' + (suite.name || ('سوئیت ' + faNum(suite.id))) + ' با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setMsg((err && err.message) || 'ثبت رزرو انجام نشد.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById('closeModal').addEventListener('click', function () {
    closePicker();
    close(reserveModal);
  });
  document.getElementById('cancelReserve').addEventListener('click', function () {
    closePicker();
    close(reserveModal);
  });
  document.getElementById('closeDetails').addEventListener('click', function () { close(detailsModal); });
  document.getElementById('closeDetails2').addEventListener('click', function () { close(detailsModal); });

  reserveModal.addEventListener('click', function (e) {
    if (e.target === reserveModal) {
      closePicker();
      close(reserveModal);
    }
  });
  detailsModal.addEventListener('click', function (e) {
    if (e.target === detailsModal) close(detailsModal);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!picker.hidden) {
      closePicker();
      return;
    }
    if (!reserveModal.hidden) close(reserveModal);
    if (!detailsModal.hidden) close(detailsModal);
  });

  settleBtn.addEventListener('click', async function () {
    var suite = current && current.suite;
    var reservation = current && current.reservation;
    if (!suite || !reservation) return;

    var suiteTitle = suite.name || ('سوئیت ' + faNum(suite.id));
    if (!window.confirm('رزرو ' + suiteTitle + ' تسویه و به وضعیت نظافت منتقل شود؟')) return;

    settleBtn.disabled = true;
    try {
      await KM.apiFetch('/api/reservations/' + encodeURIComponent(reservation.id) + '/check-out', {
        method: 'POST'
      });
      close(detailsModal);
      KM.showToast('رزرو ' + suiteTitle + ' تسویه شد و سوئیت در حال نظافت است.');
      await loadData();
    } catch (err) {
      // پیام خطا نمایش داده شده است
    } finally {
      settleBtn.disabled = false;
    }
  });

  async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    await KM.loadServerSettings();
    await loadData();
  }

  init();
})();
