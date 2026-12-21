/*
 * خانه معلم — دفتر روزانه گزارش‌ها
 * تسویه‌شده‌ها از khane_moallem_paid_invoices و مشتریان حاضر از آرایه‌های فعال خوانده می‌شوند.
 * همه مبالغ در گزارش به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var faDigits = KM.faDigits;
  var toEnglishDigits = KM.toEnglishDigits;

  var dateInput = document.getElementById('reportDate');
  var dateBtn = document.getElementById('dateBtn');
  var printBtn = document.getElementById('printBtn');
  var exportBtn = document.getElementById('exportBtn');
  var deleteDayBtn = document.getElementById('deleteDayBtn');
  var clearAllBtn = document.getElementById('clearAllBtn');
  var toast = document.getElementById('toast');
  var monthlyTab = document.getElementById('monthlyTab');
  var tabMsg = document.getElementById('tabMsg');
  var paidBody = document.getElementById('paidBody');
  var paidEmpty = document.getElementById('paidEmpty');
  var stayBody = document.getElementById('stayBody');
  var stayEmpty = document.getElementById('stayEmpty');
  var paidCount = document.getElementById('paidCount');
  var stayCount = document.getElementById('stayCount');
  var printDate = document.getElementById('printDate');
  var cleaningBody = document.getElementById('cleaningBody');
  var cleaningEmpty = document.getElementById('cleaningEmpty');
  var cleaningCount = document.getElementById('cleaningCount');
  var occupiedCard = document.getElementById('occupiedCard');
  var statOccupiedNote = document.getElementById('statOccupiedNote');

  var statRevenue = document.getElementById('statRevenue');
  var statGuests = document.getElementById('statGuests');
  var statOccupied = document.getElementById('statOccupied');
  var statCosts = document.getElementById('statCosts');
  var statNet = document.getElementById('statNet');
  var netCard = document.getElementById('netCard');

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function statusBadge(kind, text) {
    var badge = document.createElement('span');
    badge.className = 'status-badge status-' + kind;
    badge.textContent = text;
    return badge;
  }

  function normPhone(value) {
    return toEnglishDigits(value || '').replace(/\D/g, '');
  }

  function customerKey(rec) {
    var phone = normPhone(rec.phone);
    return phone ? 'p:' + phone : 'n:' + String(rec.customerName || '').trim();
  }

  function selectedDate() {
    var p = KM.parseJalali(dateInput.value);
    return p ? KM.jalaliString(p.jy, p.jm, p.jd) : KM.todayJalali();
  }

  // ---------- بخش الف: تسویه‌شده‌ها ----------

  function paidForDate(date) {
    return KM.getPaidInvoices().filter(function (invoice) { return invoice.date === date; });
  }

  function renderPaid(invoices) {
    paidBody.textContent = '';
    paidCount.textContent = faNum(invoices.length) + ' فاکتور';
    paidEmpty.hidden = invoices.length > 0;

    invoices.forEach(function (invoice) {
      var tr = document.createElement('tr');
      tr.className = 'row-paid';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = invoice.customerName || '—';

      var phoneCell = document.createElement('td');
      phoneCell.textContent = invoice.phone ? faDigits(invoice.phone) : '—';

      var servicesCell = document.createElement('td');
      servicesCell.textContent = Array.isArray(invoice.services) && invoice.services.length
        ? invoice.services.join('، ')
        : '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num strong';
      totalCell.textContent = money(invoice.total);

      var timeCell = document.createElement('td');
      timeCell.className = 'num';
      timeCell.textContent = invoice.time ? faDigits(invoice.time) : '—';

      var payCell = document.createElement('td');
      var method = invoice.paymentMethod || 'ثبت نشده';
      var payBadge = document.createElement('span');
      payBadge.className = 'pay-method-badge' + (method === 'چک' ? ' is-check' : '');
      payBadge.textContent = method;
      payCell.appendChild(payBadge);
      if (invoice.checkDetails && invoice.checkDetails.dueDate) {
        var due = document.createElement('span');
        due.className = 'pay-check-sub';
        due.textContent = 'سررسید: ' + faDigits(invoice.checkDetails.dueDate);
        payCell.appendChild(due);
      }
      if (invoice.paymentNote) {
        var noteSpan = document.createElement('span');
        noteSpan.className = 'pay-note-sub';
        noteSpan.textContent = invoice.paymentNote;
        payCell.appendChild(noteSpan);
      }

      var statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge('paid', 'تسویه‌شده'));

      var actionCell = document.createElement('td');
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-invoice-btn';
      delBtn.textContent = 'حذف دستی';
      delBtn.addEventListener('click', function () { deleteInvoice(invoice.id); });
      actionCell.appendChild(delBtn);

      tr.appendChild(nameCell);
      tr.appendChild(phoneCell);
      tr.appendChild(servicesCell);
      tr.appendChild(totalCell);
      tr.appendChild(timeCell);
      tr.appendChild(payCell);
      tr.appendChild(statusCell);
      tr.appendChild(actionCell);
      paidBody.appendChild(tr);
    });
  }

  // ---------- بخش ب: در حال اقامت ----------

  function activeGroups() {
    var map = {};

    function add(rec, kind, amountToman, suiteName, checkIn) {
      var key = customerKey(rec);
      if (!map[key]) {
        map[key] = {
          name: rec.customerName || '—',
          phone: normPhone(rec.phone),
          suites: [],
          checkIn: '',
          total: 0
        };
      }
      var group = map[key];
      if (suiteName && group.suites.indexOf(suiteName) === -1) group.suites.push(suiteName);
      if (checkIn && (!group.checkIn || checkIn < group.checkIn)) group.checkIn = checkIn;
      group.total += Number(amountToman) || 0;
    }

    KM.activeReservations().forEach(function (r) {
      add(r, 'سوئیت', Number(r.totalPrice) || 0, r.suiteName, r.checkIn);
    });

    KM.getFoodOrders().filter(function (r) { return !r.settled; }).forEach(function (r) {
      add(r, 'غذا', Number(r.totalPrice) || 0, null, null);
    });

    KM.getHallEvents().filter(function (r) { return !r.settled; }).forEach(function (r) {
      add(r, 'مراسم', Number(r.totalPrice) || 0, null, r.date);
    });

    KM.getCateringOrders().filter(function (r) { return !r.settled; }).forEach(function (r) {
      add(r, 'نوشیدنی', Number(r.totalPrice) || 0, null, null);
    });

    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function renderStay(groups) {
    stayBody.textContent = '';
    stayCount.textContent = faNum(groups.length) + ' مشتری';
    stayEmpty.hidden = groups.length > 0;

    groups.forEach(function (group) {
      var tr = document.createElement('tr');
      tr.className = 'row-stay';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = group.name;

      var phoneCell = document.createElement('td');
      phoneCell.textContent = group.phone ? faDigits(group.phone) : '—';

      var suiteCell = document.createElement('td');
      suiteCell.textContent = group.suites.length ? group.suites.join('، ') : '—';

      var checkInCell = document.createElement('td');
      checkInCell.className = 'num';
      checkInCell.textContent = group.checkIn ? faDigits(group.checkIn) : '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num strong';
      totalCell.textContent = money(group.total);

      var statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge('stay', 'در حال اقامت'));

      tr.appendChild(nameCell);
      tr.appendChild(phoneCell);
      tr.appendChild(suiteCell);
      tr.appendChild(checkInCell);
      tr.appendChild(totalCell);
      tr.appendChild(statusCell);
      stayBody.appendChild(tr);
    });
  }

  // ---------- بخش ج: در حال نظافت ----------

  function cleaningReservations() {
    return KM.getReservations().filter(function (r) { return r.status === 'cleaning'; });
  }

  function renderCleaning(list) {
    cleaningBody.textContent = '';
    cleaningCount.textContent = faNum(list.length) + ' سوئیت';
    cleaningEmpty.hidden = list.length > 0;

    list.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.className = 'row-cleaning';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = r.customerName || '—';

      var phoneCell = document.createElement('td');
      phoneCell.textContent = r.phone ? faDigits(r.phone) : '—';

      var suiteCell = document.createElement('td');
      suiteCell.textContent = r.suiteName || '—';

      var statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge('cleaning', 'در حال نظافت'));

      tr.appendChild(nameCell);
      tr.appendChild(phoneCell);
      tr.appendChild(suiteCell);
      tr.appendChild(statusCell);
      cleaningBody.appendChild(tr);
    });
  }

  // ---------- حذف دستی رکورد تسویه‌شده ----------

  function deleteInvoice(id) {
    var invoice = KM.getPaidInvoices().filter(function (inv) { return inv.id === id; })[0];
    if (!invoice) return;

    var ok = window.confirm(
      'رکورد تسویه‌شده «' + (invoice.customerName || '—') + '» به مبلغ ' + money(invoice.total) +
      ' برای همیشه حذف شود؟'
    );
    if (!ok) return;

    var remaining = KM.getPaidInvoices().filter(function (inv) { return inv.id !== id; });
    if (!KM.savePaidInvoices(remaining)) {
      showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.');
      return;
    }

    // اگر رکورد امروز بود، همان مبلغ از صندوق امروز کم می‌شود.
    if (invoice.date === KM.todayJalali()) {
      var left = Math.max(0, KM.getRevenue() - (Number(invoice.total) || 0));
      if (KM.setRevenue) KM.setRevenue(left);
    }

    render();
    showToast('رکورد تسویه‌شده حذف شد.');
  }

  // ---------- رندر کلی ----------

  var currentInvoices = [];

  function render() {
    var date = selectedDate();
    if (dateInput.value !== date) dateInput.value = date;
    printDate.textContent = 'تاریخ گزارش: ' + faDigits(date);

    var invoices = paidForDate(date);
    var totalRevenue = invoices.reduce(function (sum, inv) { return sum + (Number(inv.total) || 0); }, 0);

    // مهمان‌های تسویه‌شده = مشتریان یکتا
    var guests = {};
    invoices.forEach(function (inv) {
      var key = normPhone(inv.phone) ? 'p:' + normPhone(inv.phone) : 'n:' + String(inv.customerName || '').trim();
      guests[key] = true;
    });

    statRevenue.textContent = money(totalRevenue);

    // هزینه‌ها و سود خالص همین تاریخ
    var totalCosts = KM.totalCostsForDate(date);
    var net = totalRevenue - totalCosts;
    if (statCosts) statCosts.textContent = money(totalCosts);
    if (statNet) statNet.textContent = money(net);
    if (netCard) netCard.className = 'stat-card ' + (net < 0 ? 'is-loss' : 'is-profit');

    statGuests.textContent = faNum(Object.keys(guests).length) + ' نفر';
    statOccupied.textContent = faNum(KM.activeReservations().length) + ' سوئیت';

    currentInvoices = invoices;
    renderPaid(invoices);
    renderStay(activeGroups());

    var cleaning = cleaningReservations();
    renderCleaning(cleaning);

    // رنگ کارت سوئیت‌ها بر اساس وضعیت
    occupiedCard.className = 'stat-card ' + (cleaning.length ? 'is-cleaning' : (KM.activeReservations().length ? 'is-occupied' : 'is-free'));
    statOccupiedNote.hidden = cleaning.length === 0;
    statOccupiedNote.textContent = cleaning.length ? faNum(cleaning.length) + ' سوئیت در حال نظافت' : '';
  }

  // ---------- خروجی CSV ----------

  function csvCell(value) {
    var text = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
    if (text.indexOf('"') !== -1 || text.indexOf(',') !== -1) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function downloadCsv() {
    var date = selectedDate();
    var rows = [['نام مشتری', 'شماره تماس', 'مبلغ (تومان)', 'تاریخ']];

    currentInvoices.forEach(function (invoice) {
      rows.push([
        invoice.customerName || '',
        normPhone(invoice.phone),
        String(Math.round(Number(invoice.total) || 0)),
        invoice.date || date
      ]);
    });

    var csv = rows.map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n');

    // BOM برای درست باز شدن فارسی در اکسل
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'khane-moallem-report-' + date.replace(/\//g, '-') + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- رویدادها ----------

  if (KM.attachDatePicker) KM.attachDatePicker(dateInput, dateBtn);
  dateInput.addEventListener('change', render);

  monthlyTab.addEventListener('click', function () {
    tabMsg.textContent = 'گزارش ماهانه به زودی اضافه می‌شود.';
  });

  printBtn.addEventListener('click', function () {
    window.print();
  });

  exportBtn.addEventListener('click', function () {
    if (!currentInvoices.length) {
      showToast('در این تاریخ تسویه‌ای ثبت نشده است.');
      return;
    }
    downloadCsv();
  });

  // ---------- پیام شناور ----------

  var flashKey = 'khane_moallem_report_flash';
  var toastTimer = null;

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 3200);
  }

  // ---------- پاک کردن گزارش یک روز ----------

  deleteDayBtn.addEventListener('click', function () {
    var date = selectedDate();
    var invoices = paidForDate(date);

    if (!invoices.length) {
      showToast('برای این تاریخ گزارشی برای پاک کردن وجود ندارد.');
      return;
    }

    var ok = window.confirm(
      'آیا از پاک کردن گزارش تاریخ ' + faDigits(date) +
      ' مطمئن هستید؟ این عمل قابل بازگشت نیست.'
    );
    if (!ok) return;

    var removedTotal = invoices.reduce(function (sum, inv) {
      return sum + (Number(inv.total) || 0);
    }, 0);

    // فقط آرشیو تسویه‌شده‌ها حذف می‌شود؛ رزروهای فعال دست نمی‌خورند.
    var remaining = KM.getPaidInvoices().filter(function (inv) {
      return inv.date !== date;
    });
    if (!KM.savePaidInvoices(remaining)) {
      showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.');
      return;
    }

    // اگر گزارش امروز پاک شد، همان مبلغ از صندوق امروز کم می‌شود.
    if (date === KM.todayJalali()) {
      var left = Math.max(0, KM.getRevenue() - removedTotal);
      if (KM.setRevenue) KM.setRevenue(left);
    }

    try { sessionStorage.setItem(flashKey, 'گزارش این روز با موفقیت پاک شد.'); } catch (e) {}
    window.location.reload();
  });

  // ---------- پاک کردن کل تاریخچه ----------

  clearAllBtn.addEventListener('click', function () {
    if (!KM.getPaidInvoices().length) {
      showToast('تاریخچه گزارش‌ها خالی است.');
      return;
    }

    var first = window.confirm(
      'آیا از پاک کردن کل تاریخچه گزارش‌ها مطمئن هستید؟ همه تسویه‌شده‌ها برای همیشه حذف می‌شوند.'
    );
    if (!first) return;

    var second = window.confirm(
      'تأیید نهایی: کل تاریخچه گزارش‌ها پاک شود؟ این عمل قابل بازگشت نیست.'
    );
    if (!second) return;

    if (!KM.savePaidInvoices([])) {
      showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.');
      return;
    }

    try { sessionStorage.setItem(flashKey, 'کل تاریخچه گزارش‌ها پاک شد.'); } catch (e) {}
    window.location.reload();
  });

  if (!dateInput.value) dateInput.value = KM.todayJalali();
  render();

  // پیام پس از رفرش
  try {
    var flash = sessionStorage.getItem(flashKey);
    if (flash) {
      sessionStorage.removeItem(flashKey);
      showToast(flash);
    }
  } catch (e) {}
})();
