/*
 * خانه معلم — دفتر روزانه گزارش‌ها
 * تمام داده‌ها از APIهای بک‌اند (/api/reports/* و /api/suites) خوانده می‌شوند (بدون localStorage).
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

  var PAYMENT_LABELS = {
    cash: 'نقدی',
    card: 'کارت به کارت',
    card_to_card: 'کارت به کارت',
    cheque: 'چک',
    online_demo: 'درگاه',
    gateway_demo: 'درگاه'
  };

  var currentInvoices = [];
  var toastTimer = null;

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

  function selectedParsedDate() {
    var p = KM.parseJalali(dateInput.value);
    return p || KM.todayJalaliObj();
  }

  function selectedDateDisplay() {
    var p = selectedParsedDate();
    return KM.jalaliString(p.jy, p.jm, p.jd);
  }

  function selectedDateAscii() {
    var p = selectedParsedDate();
    return KM.jalaliAsciiString(p.jy, p.jm, p.jd);
  }

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 3200);
  }

  function applyRoleState() {
    var isAdmin = KM.isAdmin();
    if (netCard) netCard.hidden = !isAdmin;
    if (deleteDayBtn) deleteDayBtn.hidden = !isAdmin;
    if (clearAllBtn) clearAllBtn.hidden = !isAdmin;
  }

  // ---------- بخش الف: تسویه‌شده‌ها ----------

  function renderPaid(invoices) {
    var isAdmin = KM.isAdmin();
    paidBody.textContent = '';
    paidCount.textContent = faNum(invoices.length) + ' فاکتور';
    paidEmpty.hidden = invoices.length > 0;

    invoices.forEach(function (invoice) {
      var tr = document.createElement('tr');
      tr.className = 'row-paid';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = invoice.customer_name || '—';

      var phoneCell = document.createElement('td');
      phoneCell.textContent = invoice.customer_phone ? faDigits(invoice.customer_phone) : '—';

      var servicesCell = document.createElement('td');
      servicesCell.textContent = invoice.invoice_number || '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num strong';
      totalCell.textContent = money(invoice.final_amount);

      var timeCell = document.createElement('td');
      timeCell.className = 'num';
      timeCell.textContent = invoice.paid_at ? KM.formatTimeFromISO(invoice.paid_at) : '—';

      var payCell = document.createElement('td');
      var methodLabel = PAYMENT_LABELS[invoice.payment_method] || invoice.payment_method || 'ثبت نشده';
      var payBadge = document.createElement('span');
      payBadge.className = 'pay-method-badge' + (methodLabel === 'چک' ? ' is-check' : '');
      payBadge.textContent = methodLabel;
      payCell.appendChild(payBadge);
      if (invoice.payment_reference) {
        var noteSpan = document.createElement('span');
        noteSpan.className = 'pay-note-sub';
        noteSpan.textContent = invoice.payment_reference;
        payCell.appendChild(noteSpan);
      }

      var statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge('paid', 'تسویه‌شده'));

      var actionCell = document.createElement('td');
      if (isAdmin) {
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'del-invoice-btn';
        delBtn.textContent = 'حذف روزانه';
        delBtn.title = 'حذف تکی فاکتور فعال نیست؛ از دکمه حذف گزارش همین روز استفاده کنید.';
        delBtn.addEventListener('click', function () {
          showToast('برای حذف آرشیو این تاریخ از دکمه «پاک کردن گزارش این روز» استفاده کنید.');
        });
        actionCell.appendChild(delBtn);
      } else {
        actionCell.textContent = '—';
      }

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

  function renderStay(list) {
    stayBody.textContent = '';
    stayCount.textContent = faNum(list.length) + ' رزرو';
    stayEmpty.hidden = list.length > 0;

    list.forEach(function (item) {
      var tr = document.createElement('tr');
      tr.className = 'row-stay';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = item.guest_name || '—';

      var phoneCell = document.createElement('td');
      phoneCell.textContent = item.guest_phone ? faDigits(item.guest_phone) : '—';

      var suiteCell = document.createElement('td');
      suiteCell.textContent = item.suite_name || '—';

      var checkInCell = document.createElement('td');
      checkInCell.className = 'num';
      checkInCell.textContent = item.check_in_date ? faDigits(item.check_in_date) : '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num strong';
      totalCell.textContent = money(item.final_amount);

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

  function renderCleaning(suites) {
    cleaningBody.textContent = '';
    cleaningCount.textContent = faNum(suites.length) + ' سوئیت';
    cleaningEmpty.hidden = suites.length > 0;

    suites.forEach(function (suite) {
      var tr = document.createElement('tr');
      tr.className = 'row-cleaning';

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = '—';

      var phoneCell = document.createElement('td');
      phoneCell.textContent = '—';

      var suiteCell = document.createElement('td');
      suiteCell.textContent = suite.name || ('سوئیت ' + suite.id);

      var statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge('cleaning', 'در حال نظافت'));

      tr.appendChild(nameCell);
      tr.appendChild(phoneCell);
      tr.appendChild(suiteCell);
      tr.appendChild(statusCell);
      cleaningBody.appendChild(tr);
    });
  }

  // ---------- رندر کلی ----------

  async function render() {
    var displayDate = selectedDateDisplay();
    var asciiDate = selectedDateAscii();
    if (dateInput.value !== displayDate) dateInput.value = displayDate;
    printDate.textContent = 'تاریخ گزارش: ' + faDigits(displayDate);
    if (tabMsg) tabMsg.textContent = '';

    var results = await Promise.allSettled([
      KM.apiFetch('/api/reports/daily?date=' + encodeURIComponent(asciiDate)),
      KM.apiFetch('/api/suites?status=cleaning', { silent: true })
    ]);

    var report = results[0].status === 'fulfilled' && results[0].value ? results[0].value : null;
    var cleaningSuites = results[1].status === 'fulfilled' && Array.isArray(results[1].value)
      ? results[1].value
      : [];

    var invoices = report && Array.isArray(report.settled_invoices) ? report.settled_invoices : [];
    var activeList = report && Array.isArray(report.active_reservations_list)
      ? report.active_reservations_list
      : [];
    var totalRevenue = report ? Number(report.revenue) || 0 : 0;
    var totalCosts = report ? Number(report.costs) || 0 : 0;
    var net = report && report.net_profit != null ? Number(report.net_profit) : (totalRevenue - totalCosts);

    var guests = {};
    invoices.forEach(function (inv) {
      var ph = normPhone(inv.customer_phone);
      var key = ph ? 'p:' + ph : 'n:' + String(inv.customer_name || '').trim();
      guests[key] = true;
    });

    statRevenue.textContent = money(totalRevenue);
    if (statCosts) statCosts.textContent = money(totalCosts);
    if (KM.isAdmin()) {
      if (statNet) statNet.textContent = money(net);
      if (netCard) netCard.className = 'stat-card ' + (net < 0 ? 'is-loss' : 'is-profit');
    }

    statGuests.textContent = faNum(Object.keys(guests).length) + ' نفر';
    var activeCount = report ? Number(report.active_reservations) || activeList.length : 0;
    statOccupied.textContent = faNum(activeCount) + ' سوئیت';

    currentInvoices = invoices;
    renderPaid(invoices);
    renderStay(activeList);
    renderCleaning(cleaningSuites);

    occupiedCard.className = 'stat-card ' + (cleaningSuites.length ? 'is-cleaning' : (activeCount ? 'is-occupied' : 'is-free'));
    statOccupiedNote.hidden = cleaningSuites.length === 0;
    statOccupiedNote.textContent = cleaningSuites.length
      ? faNum(cleaningSuites.length) + ' سوئیت در حال نظافت'
      : '';
  }

  // ---------- خروجی CSV (با ایمن‌سازی در برابر تزریق فرمول) ----------

  function csvCell(value) {
    var text = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
    if (/^[=+\-@\t\r]/.test(text)) {
      text = "'" + text;
    }
    if (text.indexOf('"') !== -1 || text.indexOf(',') !== -1) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function downloadCsv() {
    var dateAscii = selectedDateAscii();
    var rows = [['شماره فاکتور', 'نام مشتری', 'شماره تماس', 'مبلغ (تومان)', 'تاریخ']];

    currentInvoices.forEach(function (invoice) {
      rows.push([
        invoice.invoice_number || '',
        invoice.customer_name || '',
        normPhone(invoice.customer_phone),
        String(Math.round(Number(invoice.final_amount) || 0)),
        invoice.payment_date || dateAscii
      ]);
    });

    var csv = rows.map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n');

    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'khane-moallem-report-' + dateAscii.replace(/\//g, '-') + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- رویدادها ----------

  if (KM.attachDatePicker) KM.attachDatePicker(dateInput, dateBtn);
  dateInput.addEventListener('change', render);

  monthlyTab.addEventListener('click', async function () {
    if (!KM.isAdmin()) {
      tabMsg.textContent = 'گزارش ماهانه فقط برای مدیر سامانه در دسترس است.';
      return;
    }
    var p = selectedParsedDate();
    var monthDays = KM.jalaaliMonthLength(p.jy, p.jm);
    var fromStr = KM.jalaliAsciiString(p.jy, p.jm, 1);
    var toStr = KM.jalaliAsciiString(p.jy, p.jm, monthDays);
    var monthName = KM.JALALI_MONTHS[p.jm - 1] || '';

    try {
      var mReport = await KM.apiFetch(
        '/api/reports/monthly?from=' + encodeURIComponent(fromStr) + '&to=' + encodeURIComponent(toStr)
      );
      if (mReport) {
        tabMsg.textContent =
          'خلاصه ' + monthName + ' ' + faDigits(String(p.jy)) + ': ' +
          'درآمد ' + money(mReport.total_revenue) + ' | ' +
          'هزینه ' + money(mReport.total_costs) + ' | ' +
          'سود خالص ' + money(mReport.net_profit) + ' | ' +
          faNum(mReport.settled_count || 0) + ' تسویه';
      }
    } catch (e) {
      tabMsg.textContent = '';
    }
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

  // ---------- پاک کردن گزارش یک روز (فقط ADMIN) ----------

  deleteDayBtn.addEventListener('click', async function () {
    if (!KM.isAdmin()) return;

    var displayDate = selectedDateDisplay();
    var gregorianDate = KM.jalaliToGregorianIso(selectedDateAscii());
    if (!gregorianDate) {
      showToast('تاریخ انتخاب‌شده نامعتبر است.');
      return;
    }

    if (!currentInvoices.length) {
      showToast('برای این تاریخ گزارشی برای پاک کردن وجود ندارد.');
      return;
    }

    var ok = window.confirm(
      'آیا از پاک کردن گزارش تاریخ ' + faDigits(displayDate) +
      ' مطمئن هستید؟ این عمل برای فاکتورهای این روز اعمال می‌شود.'
    );
    if (!ok) return;

    try {
      await KM.apiFetch('/api/reports/daily/' + encodeURIComponent(gregorianDate), {
        method: 'DELETE'
      });
      showToast('گزارش این روز با موفقیت پاک شد.');
      await render();
    } catch (e) {}
  });

  // ---------- پاک کردن کل تاریخچه (فقط ADMIN) ----------

  clearAllBtn.addEventListener('click', async function () {
    if (!KM.isAdmin()) return;

    var first = window.confirm(
      'آیا از پاک کردن کل تاریخچه گزارش‌ها مطمئن هستید؟ همه تسویه‌شده‌ها از گزارش‌ها حذف می‌شوند.'
    );
    if (!first) return;

    var second = window.confirm(
      'تأیید نهایی: کل تاریخچه گزارش‌ها پاک شود؟'
    );
    if (!second) return;

    try {
      await KM.apiFetch('/api/reports/all', {
        method: 'DELETE',
        body: { confirm: true }
      });
      showToast('کل تاریخچه گزارش‌ها پاک شد.');
      await render();
    } catch (e) {}
  });

  if (!dateInput.value) dateInput.value = KM.todayJalali();

  (async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    applyRoleState();
    await render();
  })();
})();
