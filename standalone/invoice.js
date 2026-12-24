/*
 * خانه معلم — صدور فاکتور و تسویه
 * تمام جستجوها، پیش‌نمایش و تسویه از APIهای بک‌اند (/api/invoices/*) انجام می‌شوند (بدون localStorage).
 * همه مبالغ در فاکتور به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var faDigits = KM.faDigits;
  var toEnglishDigits = KM.toEnglishDigits;

  var searchForm = document.getElementById('searchForm');
  var searchInput = document.getElementById('searchInput');
  var searchMsg = document.getElementById('searchMsg');
  var resultsSection = document.getElementById('resultsSection');
  var resultList = document.getElementById('resultList');
  var invoiceCard = document.getElementById('invoiceCard');
  var invoiceActions = document.getElementById('invoiceActions');
  var paySection = document.getElementById('paySection');
  var payMethods = Array.prototype.slice.call(document.querySelectorAll('.pay-method'));
  var paySimplePanel = document.getElementById('paySimplePanel');
  var paySimpleNote = document.getElementById('paySimpleNote');
  var payNote = document.getElementById('payNote');
  var payCheckPanel = document.getElementById('payCheckPanel');
  var payGatewayPanel = document.getElementById('payGatewayPanel');
  var checkNumber = document.getElementById('checkNumber');
  var checkBank = document.getElementById('checkBank');
  var checkDueDate = document.getElementById('checkDueDate');
  var checkDueBtn = document.getElementById('checkDueBtn');
  var checkAmount = document.getElementById('checkAmount');
  var checkError = document.getElementById('checkError');
  var gatewayMsg = document.getElementById('gatewayMsg');
  var confirmGateway = document.getElementById('confirmGateway');
  var itemsBody = document.getElementById('itemsBody');

  var lastGroups = [];
  var currentGroup = null;
  var selectedMethod = null;
  var gatewayTimer = null;
  var isSettling = false;

  // نگاشت نوع آیتم سرور به برچسب و کلاس ظاهری
  var KIND_META = {
    suite: { label: 'سوئیت', cls: 'kind-suite' },
    food: { label: 'غذا', cls: 'kind-food' },
    catering: { label: 'نوشیدنی', cls: 'kind-drink' },
    ceremony: { label: 'مراسم', cls: 'kind-hall' }
  };

  // نگاشت روش پرداخت UI به مقدار مجاز API
  var METHOD_TO_API = {
    'نقدی': 'cash',
    'کارت به کارت': 'card',
    'چک': 'cheque',
    'درگاه': 'online_demo'
  };

  // ---------- ابزار ----------

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function kindInfo(rawKind) {
    return KIND_META[rawKind] || { label: String(rawKind || 'سرویس'), cls: 'kind-suite' };
  }

  function countRecords(group) {
    if (group && group.counts) {
      return (Number(group.counts.reservations) || 0) +
        (Number(group.counts.food_orders) || 0) +
        (Number(group.counts.catering_orders) || 0) +
        (Number(group.counts.ceremonies) || 0);
    }
    return Array.isArray(group && group.items) ? group.items.length : 0;
  }

  function renderResults(groups) {
    lastGroups = groups;
    resultList.textContent = '';

    groups.forEach(function (group, idx) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-btn';
      btn.dataset.index = String(idx);

      var left = document.createElement('div');
      var name = document.createElement('div');
      name.className = 'r-name';
      name.textContent = group.customer_name || '—';

      var meta = document.createElement('div');
      meta.className = 'r-meta';
      var phoneText = group.customer_phone ? faDigits(group.customer_phone) : 'بدون شماره';
      meta.textContent = phoneText + ' — ' + faNum(countRecords(group)) + ' سابقه';
      left.appendChild(name);
      left.appendChild(meta);

      var total = document.createElement('div');
      total.className = 'r-total';
      total.textContent = money(group.final_amount);

      btn.appendChild(left);
      btn.appendChild(total);

      li.appendChild(btn);
      resultList.appendChild(li);
    });

    resultsSection.hidden = groups.length < 2;
  }

  // ---------- نمایش فاکتور ----------

  function renderInvoice(summary) {
    currentGroup = summary;
    var items = Array.isArray(summary.items) ? summary.items : [];

    document.getElementById('invNumber').textContent = 'پیش‌فاکتور';
    document.getElementById('invDate').textContent = KM.todayJalali();
    document.getElementById('invCustomerName').textContent = summary.customer_name || '—';
    document.getElementById('invCustomerPhone').textContent = summary.customer_phone
      ? faDigits(summary.customer_phone)
      : '—';
    document.getElementById('invCulturalWrap').hidden = !summary.is_cultural;
    document.getElementById('invStatusWrap').hidden = true;
    resetPaySection(false);

    itemsBody.textContent = '';

    items.forEach(function (item) {
      var meta = kindInfo(item.kind);
      var tr = document.createElement('tr');

      var descCell = document.createElement('td');
      var kindSpan = document.createElement('span');
      kindSpan.className = 'item-kind ' + meta.cls;
      kindSpan.textContent = meta.label;
      descCell.appendChild(kindSpan);
      descCell.appendChild(document.createTextNode(' ' + (item.description || '—')));
      if (item.sub_description) {
        var sub = document.createElement('div');
        sub.className = 'item-sub';
        sub.textContent = item.sub_description;
        descCell.appendChild(sub);
      }

      var qtyCell = document.createElement('td');
      qtyCell.className = 'num';
      qtyCell.textContent = item.quantity_label ? faDigits(item.quantity_label) : '—';

      var unitCell = document.createElement('td');
      unitCell.className = 'num';
      unitCell.textContent = money(item.unit_price);

      var discountCell = document.createElement('td');
      discountCell.className = 'num';
      var itemDisc = Number(item.discount_amount) || 0;
      discountCell.textContent = itemDisc > 0 ? '−' + money(itemDisc) : '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num';
      totalCell.textContent = money(item.total_price);

      tr.appendChild(descCell);
      tr.appendChild(qtyCell);
      tr.appendChild(unitCell);
      tr.appendChild(discountCell);
      tr.appendChild(totalCell);
      itemsBody.appendChild(tr);
    });

    var sumBase = Number(summary.base_amount) || 0;
    var sumDiscount = Number(summary.discount_amount) || 0;
    var sumTotal = Number(summary.final_amount) || 0;

    document.getElementById('sumBase').textContent = money(sumBase);
    document.getElementById('sumDiscount').textContent = money(sumDiscount);
    document.getElementById('sumTotal').textContent = money(sumTotal);

    invoiceCard.hidden = false;
    invoiceActions.hidden = false;
    paySection.hidden = false;

    KM.fillMoney(checkAmount, sumTotal);
  }

  async function openPreview(group) {
    try {
      var preview = await KM.apiFetch('/api/invoices/preview', {
        method: 'POST',
        body: {
          customer_name: group.customer_name || '',
          customer_phone: group.customer_phone || ''
        }
      });
      renderInvoice(preview);
    } catch (e) {
      if (group && Array.isArray(group.items) && group.items.length) {
        renderInvoice(group);
      }
    }
  }

  // ---------- روش پرداخت ----------

  function resetPaySection(settled) {
    if (gatewayTimer) { clearTimeout(gatewayTimer); gatewayTimer = null; }
    selectedMethod = null;
    payMethods.forEach(function (btn) {
      btn.classList.remove('is-active');
      btn.disabled = !!settled;
    });
    paySimplePanel.hidden = true;
    payCheckPanel.hidden = true;
    payGatewayPanel.hidden = true;
    confirmGateway.hidden = true;
    checkError.textContent = '';
    gatewayMsg.textContent = '';
    gatewayMsg.className = 'gateway-msg';
  }

  function fillSimpleNote(amountText, methodText) {
    paySimpleNote.textContent = '';
    paySimpleNote.appendChild(document.createTextNode('مبلغ '));
    var amtEl = document.createElement('b');
    amtEl.textContent = amountText;
    paySimpleNote.appendChild(amtEl);
    paySimpleNote.appendChild(document.createTextNode(' به روش '));
    var methodEl = document.createElement('b');
    methodEl.textContent = methodText;
    paySimpleNote.appendChild(methodEl);
    paySimpleNote.appendChild(document.createTextNode(' دریافت شد. با تأیید، فاکتور تسویه می‌شود.'));
  }

  function selectMethod(method) {
    if (!currentGroup) return;
    selectedMethod = method;
    payMethods.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.method === method);
    });

    paySimplePanel.hidden = method !== 'نقدی' && method !== 'کارت به کارت';
    payCheckPanel.hidden = method !== 'چک';
    payGatewayPanel.hidden = method !== 'درگاه';
    checkError.textContent = '';

    var totalAmount = Number(currentGroup.final_amount) || 0;

    if (!paySimplePanel.hidden) {
      fillSimpleNote(money(totalAmount), method);
      payNote.value = '';
    }

    if (method === 'چک') {
      checkNumber.value = '';
      checkBank.value = '';
      checkDueDate.value = '';
      KM.fillMoney(checkAmount, totalAmount);
      checkNumber.focus();
    }

    if (method === 'درگاه') {
      if (gatewayTimer) clearTimeout(gatewayTimer);
      gatewayMsg.textContent = 'در حال انتقال به درگاه پرداخت...';
      gatewayMsg.className = 'gateway-msg';
      confirmGateway.hidden = true;
      gatewayTimer = setTimeout(function () {
        gatewayMsg.textContent = 'پرداخت آنلاین با موفقیت انجام شد.';
        gatewayMsg.className = 'gateway-msg ok';
        confirmGateway.hidden = false;
        gatewayTimer = null;
      }, 2000);
    }
  }

  // ---------- تسویه ----------

  async function settleCustomer(group, methodLabel, note, chequeDetails) {
    if (isSettling || !group) return;
    var apiMethod = METHOD_TO_API[methodLabel];
    if (!apiMethod) {
      KM.showToast('روش پرداخت نامعتبر است.', 'error');
      return;
    }

    isSettling = true;
    var payload = {
      customer_name: group.customer_name || '',
      customer_phone: group.customer_phone || '',
      payment_method: apiMethod
    };
    if (note) payload.payment_reference = note;
    if (chequeDetails) payload.cheque = chequeDetails;

    try {
      var res = await KM.apiFetch('/api/invoices/settle', {
        method: 'POST',
        body: payload
      });

      var hadSuite = Array.isArray(res && res.suites_moved_to_cleaning) && res.suites_moved_to_cleaning.length > 0;
      var invNo = res && res.invoice_number ? ' (' + res.invoice_number + ')' : '';
      var msg = hadSuite
        ? 'فاکتور' + invNo + ' تسویه شد و سوئیت به وضعیت «در حال نظافت» رفت.'
        : 'فاکتور' + invNo + ' با موفقیت تسویه شد.';

      invoiceCard.hidden = true;
      invoiceActions.hidden = true;
      paySection.hidden = true;
      resultsSection.hidden = true;
      currentGroup = null;
      lastGroups = [];
      resetPaySection(false);
      searchInput.value = '';
      searchMsg.textContent = msg;
      searchMsg.className = 'search-msg success-msg';
      KM.showToast(msg);
    } catch (e) {
      // پیام خطا توسط KM.apiFetch نمایش داده می‌شود
    } finally {
      isSettling = false;
    }
  }

  // ---------- رویدادها ----------

  searchForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    var query = searchInput.value.trim();

    invoiceCard.hidden = true;
    invoiceActions.hidden = true;
    paySection.hidden = true;
    currentGroup = null;
    resultsSection.hidden = true;
    searchMsg.textContent = '';
    searchMsg.className = 'search-msg';

    if (!query) {
      searchMsg.textContent = 'نام یا شماره تماس را وارد کن.';
      return;
    }

    try {
      var groups = await KM.apiFetch('/api/invoices/search?q=' + encodeURIComponent(query));
      groups = Array.isArray(groups) ? groups : [];

      if (!groups.length) {
        searchMsg.textContent = 'برای این عبارت سابقه‌ای پیدا نشد.';
        return;
      }

      if (groups.length === 1) {
        searchMsg.textContent = '';
        await openPreview(groups[0]);
      } else {
        searchMsg.textContent = faNum(groups.length) + ' مشتری پیدا شد. یکی را انتخاب کن.';
        renderResults(groups);
      }
    } catch (err) {}
  });

  resultList.addEventListener('click', async function (e) {
    var btn = e.target.closest('.result-btn');
    if (!btn) return;
    var idx = Number(btn.dataset.index);
    var group = lastGroups[idx];
    if (!group) return;

    resultsSection.hidden = true;
    searchMsg.textContent = '';
    searchMsg.className = 'search-msg';
    await openPreview(group);
  });

  document.getElementById('printBtn').addEventListener('click', function () {
    window.print();
  });

  payMethods.forEach(function (btn) {
    btn.addEventListener('click', function () { selectMethod(btn.dataset.method); });
  });

  document.getElementById('confirmSimple').addEventListener('click', function () {
    if (!currentGroup || !selectedMethod) return;
    settleCustomer(currentGroup, selectedMethod, payNote.value.trim(), null);
  });

  document.getElementById('confirmCheck').addEventListener('click', function () {
    if (!currentGroup) return;

    var number = toEnglishDigits(checkNumber.value).replace(/[^\d]/g, '');
    var bank = checkBank.value.trim();
    var parsedDue = KM.parseJalali(checkDueDate.value);
    var amount = KM.moneyValue(checkAmount);

    if (!number) {
      checkError.textContent = 'شماره چک را وارد کنید.';
      checkNumber.focus();
      return;
    }
    if (!bank) {
      checkError.textContent = 'نام بانک را وارد کنید.';
      checkBank.focus();
      return;
    }
    if (!parsedDue) {
      checkError.textContent = 'تاریخ سررسید را به شکل ۱۴۰۵/۱۰/۰۵ وارد کنید.';
      checkDueDate.focus();
      return;
    }
    if (!amount) {
      checkError.textContent = 'مبلغ چک را وارد کنید.';
      checkAmount.focus();
      return;
    }
    checkError.textContent = '';

    settleCustomer(currentGroup, 'چک', '', {
      cheque_number: number,
      bank_name: bank,
      due_date: KM.jalaliAsciiString(parsedDue.jy, parsedDue.jm, parsedDue.jd),
      amount: Math.round(amount)
    });
  });

  confirmGateway.addEventListener('click', function () {
    if (!currentGroup) return;
    settleCustomer(currentGroup, 'درگاه', '', null);
  });

  if (KM.attachDatePicker) KM.attachDatePicker(checkDueDate, checkDueBtn);

  (async function init() {
    await KM.requireSession();
  })();
})();
