/*
 * خانه معلم — صفحه رزرو سوئیت
 * تاریخ‌ها شمسی (جلالی) و ساعت‌ها به شکل رشته ذخیره می‌شوند.
 * همه مبالغ به تومان هستند.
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

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function readPercent() {
    var raw = toEnglishDigits(manualInput.value).replace(/[٬,\s]/g, '').trim();
    if (raw === '') return { ok: true, percent: 0 };
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 100) return { ok: false, percent: 0 };
    return { ok: true, percent: n };
  }

  function stayText(reservation) {
    var from = reservation.checkIn + (reservation.checkInTime ? ' ساعت ' + reservation.checkInTime : '');
    var to = reservation.checkOut + (reservation.checkOutTime ? ' ساعت ' + reservation.checkOutTime : '');
    return 'از ' + from + ' تا ' + to;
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
    var offset = (weekday + 1) % 7; // شنبه ستون اول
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
      handleDateChange(input);
    });
  });

  document.getElementById('checkInBtn').addEventListener('click', function () { openPicker(checkInInput); });
  document.getElementById('checkOutBtn').addEventListener('click', function () { openPicker(checkOutInput); });

  // ---------- نمایش کارت‌ها ----------

  function renderGrid() {
    grid.textContent = '';
    KM.SUITES.forEach(function (suite) {
      var reservation = KM.activeReservation(suite.id);
      var cleaning = reservation ? null : KM.cleaningReservation(suite.id);
      var card = document.createElement('article');
      card.className = 'suite-card' + (reservation ? ' is-busy' : (cleaning ? ' is-cleaning' : ''));

      var head = document.createElement('div');
      head.className = 'suite-head';

      var title = document.createElement('h2');
      title.textContent = suite.name;

      var badge = document.createElement('span');
      badge.className = 'badge ' + (reservation ? 'busy' : (cleaning ? 'cleaning' : 'free'));
      badge.textContent = reservation ? 'اشغال' : (cleaning ? 'در حال نظافت' : 'خالی');

      head.appendChild(title);
      head.appendChild(badge);

      var tags = document.createElement('div');
      tags.className = 'suite-tags';
      tags.innerHTML =
        '<span class="tag">' + faNum(suite.beds) + ' خوابه</span>' +
        (suite.vip ? '<span class="tag vip">VIP</span>' : '');

      var meta = document.createElement('ul');
      meta.className = 'suite-meta';
      meta.innerHTML =
        '<li>دستشویی: <b>' + (suite.bath === 'outside' ? 'بیرون' : 'داخل') + '</b></li>' +
        '<li>قیمت آزاد: <b>' + money(suite.free) + '</b></li>' +
        '<li>قیمت فرهنگی: <b>' + money(suite.cultural) + '</b></li>';

      if (reservation) {
        meta.innerHTML += '<li>مشتری: <b>' + escapeHtml(reservation.customerName || '—') + '</b></li>';
        meta.innerHTML += '<li>مبلغ نهایی: <b>' + money(reservation.totalPrice) + '</b></li>';
      } else if (cleaning) {
        meta.innerHTML += '<li>مشتری قبلی: <b>' + escapeHtml(cleaning.customerName || '—') + '</b></li>';
        meta.innerHTML += '<li>تسویه: <b>انجام شده</b></li>';
      }

      var desc = document.createElement('p');
      desc.className = 'suite-desc';
      desc.textContent = suite.description;

      card.appendChild(head);
      card.appendChild(tags);
      card.appendChild(meta);

      if (reservation) {
        var stay = document.createElement('p');
        stay.className = 'suite-stay';
        stay.textContent = stayText(reservation);
        card.appendChild(stay);
      } else if (cleaning) {
        var note = document.createElement('p');
        note.className = 'suite-stay';
        note.textContent = 'تسویه شده است. بعد از پایان نظافت، دکمه «پایان نظافت» را بزنید.';
        card.appendChild(note);
      }

      card.appendChild(desc);

      var actions = document.createElement('div');
      actions.className = 'suite-actions';

      // سوئیت اشغال یا در حال نظافت: دکمه رزرو غیرفعال و خاکستری می‌شود.
      if (reservation || cleaning) {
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
      if (cleaning) {
        btn.className = 'suite-btn clean';
        btn.textContent = '✅ پایان نظافت (آماده تحویل)';
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = 'clean-done';
      } else {
        btn.className = 'suite-btn ' + (reservation ? 'details' : 'reserve');
        btn.textContent = reservation ? 'جزئیات / تسویه' : 'رزرو';
        btn.dataset.suiteId = suite.id;
        btn.dataset.action = reservation ? 'details' : 'reserve';
      }
      actions.appendChild(btn);

      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  // ---------- محاسبه زنده ----------

  // خطای تاریخ‌ها: خروج قبل از ورود ممنوع است.
  function dateError() {
    var inRaw = String(checkInInput.value || '').trim();
    var outRaw = String(checkOutInput.value || '').trim();
    if (!inRaw || !outRaw) return '';
    var diff = KM.jalaliDiffDays(inRaw, outRaw);
    if (diff === null) return 'تاریخ ورود و خروج را کامل وارد کنید. نمونه: ۱۴۰۵/۰۹/۲۰';
    if (diff < 0) return 'تاریخ خروج نباید قبل از تاریخ ورود باشد.';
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

  function handleDateChange() {
    recalc();
  }

  // ---------- پایان نظافت ----------

  function finishCleaning(suite) {
    var ok = window.confirm('آیا نظافت ' + suite.name + ' تمام شده است؟');
    if (!ok) return;

    var list = KM.getReservations();
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].suiteId) === Number(suite.id) && list[i].status === 'cleaning') {
        list[i].status = 'empty';
        list[i].cleanedAt = new Date().toISOString();
        found = true;
      }
    }

    if (!found) {
      KM.showToast('رزروی در حال نظافت برای این سوئیت پیدا نشد.', 'error');
      renderGrid();
      return;
    }

    if (!KM.saveReservations(list)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    renderGrid();
    KM.showToast(suite.name + ' آماده تحویل شد.');
  }

  // ---------- مودال رزرو ----------

  function openReserve(suite) {
    if (KM.activeReservation(suite.id)) {
      KM.showToast('این سوئیت اشغال است. برای رزرو جدید اول تسویه کنید.', 'error');
      return;
    }
    if (KM.cleaningReservation(suite.id)) {
      KM.showToast('این سوئیت در حال نظافت است. اول «پایان نظافت» را بزنید.', 'error');
      return;
    }
    current = { suite: suite, reservation: null };
    reserveTitle.textContent = 'رزرو ' + suite.name;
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

    var nights = Number(reservation.nights) || 0;
    var calc = KM.computePrice(suite, !!reservation.isCultural, nights, Number(reservation.manualPercent) || 0);
    var base = reservation.basePrice != null ? reservation.basePrice : calc.base;
    var culturalDiscount = reservation.culturalDiscount != null ? reservation.culturalDiscount : calc.culturalDiscount;
    var manualDiscount = reservation.manualDiscount != null ? reservation.manualDiscount : 0;
    var total = reservation.totalPrice != null ? reservation.totalPrice : calc.total;

    detailsList.innerHTML =
      '<li>سوئیت: <b>' + suite.name + '</b></li>' +
      '<li>مشتری: <b>' + escapeHtml(reservation.customerName || '—') + '</b></li>' +
      '<li>شماره تماس: <b>' + escapeHtml(reservation.phone || '—') + '</b></li>' +
      '<li>ورود: <b>' + reservation.checkIn + (reservation.checkInTime ? ' — ساعت ' + reservation.checkInTime : '') + '</b></li>' +
      '<li>خروج: <b>' + reservation.checkOut + (reservation.checkOutTime ? ' — ساعت ' + reservation.checkOutTime : '') + '</b></li>' +
      '<li>تعداد شب: <b>' + faNum(nights) + '</b></li>' +
      '<li>مبلغ پایه: <b>' + money(base) + '</b></li>' +
      '<li>تخفیف فرهنگی: <b>−' + money(culturalDiscount) + '</b></li>' +
      '<li>تخفیف دستی' + (reservation.manualPercent ? ' (' + faNum(reservation.manualPercent) + '٪)' : '') + ': <b>−' + money(manualDiscount) + '</b></li>' +
      '<li>مبلغ نهایی: <b>' + money(total) + '</b></li>';

    open(detailsModal);
  }

  // ---------- رویدادها ----------

  grid.addEventListener('click', function (e) {
    var btn = e.target.closest('.suite-btn');
    if (!btn) return;
    var suite = KM.getSuite(btn.dataset.suiteId);
    if (!suite) return;

    if (btn.dataset.action === 'clean-done') {
      finishCleaning(suite);
      return;
    }

    if (btn.dataset.action === 'reserve') {
      if (KM.activeReservation(suite.id)) {
        KM.showToast('این سوئیت اشغال است. برای رزرو جدید اول تسویه کنید.', 'error');
        return;
      }
      if (KM.cleaningReservation(suite.id)) {
        KM.showToast('این سوئیت در حال نظافت است. اول «پایان نظافت» را بزنید.', 'error');
        return;
      }
      openReserve(suite);
    } else {
      var reservation = KM.activeReservation(suite.id);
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

  reserveForm.addEventListener('submit', function (e) {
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

    if (!name) return setMsg('نام مشتری را وارد کنید.');
    if (!phone) return setMsg('شماره تماس را وارد کنید.');
    if (!/^0?\d{10}$/.test(phone)) return setMsg('شماره تماس معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹');
    if (!inDate) return setMsg('تاریخ ورود معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۰');
    if (!outDate) return setMsg('تاریخ خروج معتبر نیست. نمونه: ۱۴۰۵/۰۹/۲۳');
    if (!inTime) return setMsg('ساعت ورود را انتخاب کنید.');
    if (!outTime) return setMsg('ساعت خروج را انتخاب کنید.');
    if (!percent.ok) return setMsg('درصد تخفیف بین ۰ تا ۱۰۰ باشد.');

    var diff = KM.jalaliDiffDays(inDate, outDate);
    if (diff === null || diff < 0) {
      setMsg('تاریخ خروج نباید قبل از تاریخ ورود باشد.');
      return KM.showToast('تاریخ خروج نباید قبل از تاریخ ورود باشد.', 'error');
    }

    var nights = KM.nightsBetween(inDate, outDate);
    if (nights < 1) {
      setMsg('تعداد شب باید حداقل ۱ باشد.');
      return KM.showToast('تعداد شب باید حداقل ۱ باشد.', 'error');
    }

    if (KM.activeReservation(suite.id)) {
      setMsg('این سوئیت در این لحظه رزرو شده است.');
      return KM.showToast('این سوئیت در این لحظه رزرو شده است.', 'error');
    }

    var isCultural = culturalInput.checked;
    var calc = KM.computePrice(suite, isCultural, nights, percent.percent);

    var reservation = {
      id: KM.makeId(),
      suiteId: suite.id,
      suiteName: suite.name,
      customerName: name,
      phone: phone,
      isCultural: isCultural,
      checkIn: inDate,
      checkInTime: faDigits(inTime),
      checkOut: outDate,
      checkOutTime: faDigits(outTime),
      nights: nights,
      basePrice: calc.base,
      culturalDiscount: calc.culturalDiscount,
      manualDiscount: calc.manualDiscount,
      manualPercent: calc.percent,
      totalPrice: calc.total,
      status: 'active'
    };

    var list = KM.getReservations();
    list.push(reservation);
    if (!KM.saveReservations(list)) {
      setMsg('ذخیره رزرو ممکن نشد. فضای مرورگر را بررسی کنید.');
      return KM.showToast('ذخیره رزرو ممکن نشد. فضای مرورگر را بررسی کنید.', 'error');
    }

    checkInInput.value = inDate;
    checkOutInput.value = outDate;
    close(reserveModal);
    renderGrid();
    KM.showToast('رزرو ' + suite.name + ' با موفقیت ثبت شد.');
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

  document.getElementById('settleBtn').addEventListener('click', function () {
    var suite = current && current.suite;
    var reservation = current && current.reservation;
    if (!suite || !reservation) return;

    var ok = window.confirm('رزرو ' + suite.name + ' تسویه و آزاد شود؟');
    if (!ok) return;

    var list = KM.getReservations();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === reservation.id) {
        list[i].status = 'cleaning';
        list[i].settled = true;
        list[i].settledAt = new Date().toISOString();
        break;
      }
    }
    KM.saveReservations(list);
    close(detailsModal);
    renderGrid();
    KM.showToast('رزرو ' + suite.name + ' تسویه شد و سوئیت در حال نظافت است.');
  });

  renderGrid();
})();
