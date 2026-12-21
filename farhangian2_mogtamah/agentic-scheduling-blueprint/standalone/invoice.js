/*
 * خانه معلم — صدور فاکتور
 * سوابق چهار بخش (سوئیت، غذا، مراسم، نوشیدنی) را از localStorage می‌خواند،
 * بر اساس مشتری گروه‌بندی می‌کند و یک فاکتور واحد نمایش می‌دهد.
 * همه مبالغ در فاکتور به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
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

  var currentGroup = null;
  var selectedMethod = null;
  var gatewayTimer = null;

  // ---------- ابزار ----------

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function normPhone(value) {
    return toEnglishDigits(value || '').replace(/\D/g, '');
  }

  function normName(value) {
    return String(value == null ? '' : value).trim();
  }

  function allRecords() {
    return {
      suites: KM.getReservations(),
      foods: KM.getFoodOrders(),
      halls: KM.getHallEvents(),
      drinks: KM.getCateringOrders()
    };
  }

  // ---------- ساخت اقلام فاکتور ----------

  function suiteItem(rec) {
    var nights = Number(rec.nights) || 0;
    var base = Number(rec.basePrice) || 0;
    var discount = (Number(rec.culturalDiscount) || 0) + (Number(rec.manualDiscount) || 0);
    var total = Number(rec.totalPrice) || 0;

    var stay = 'از ' + (rec.checkIn || '—') + ' تا ' + (rec.checkOut || '—');
    if (rec.checkInTime) stay += ' (ورود ' + rec.checkInTime + ')';
    if (rec.checkOutTime) stay += ' (خروج ' + rec.checkOutTime + ')';

    return {
      kind: 'سوئیت',
      kindClass: 'kind-suite',
      desc: (rec.suiteName || 'سوئیت') + ' — ' + stay,
      qty: faNum(nights) + ' شب',
      unit: nights ? base / nights : base,
      discount: discount,
      total: total
    };
  }

  function foodItem(rec) {
    var qty = Number(rec.quantity) || 0;
    var base = Number(rec.basePrice) || 0;
    var discount = (Number(rec.culturalDiscount) || 0) + (Number(rec.manualDiscountAmount) || 0);
    var total = Number(rec.totalPrice) || 0;

    return {
      kind: 'غذا',
      kindClass: 'kind-food',
      desc: rec.foodName || 'غذا',
      qty: faNum(qty) + ' پرس',
      unit: qty ? base / qty : base,
      discount: discount,
      total: total
    };
  }

  function hallItem(rec) {
    var guests = Number(rec.guestsCount) || 0;
    var total = Number(rec.totalPrice) || 0;
    var hasBreakdown = rec.basePrice != null;
    var base = hasBreakdown ? Number(rec.basePrice) : total;
    var discount = hasBreakdown
      ? ((Number(rec.culturalDiscount) || 0) + (Number(rec.manualDiscountAmount) || 0))
      : 0;

    var desc = (rec.eventType || 'مراسم') + (rec.hasFood ? ' (با غذا)' : ' (بدون غذا)');
    var sub = '';
    if (Array.isArray(rec.foods) && rec.foods.length) {
      sub = 'غذا: ' + rec.foods.map(function (f) {
        return f.name + ' × ' + faNum(f.quantity);
      }).join('، ');
    }

    var qtyText = faNum(guests) + ' نفر';
    if (rec.hours) qtyText += ' / ' + faNum(rec.hours) + ' ساعت';

    return {
      kind: 'مراسم',
      kindClass: 'kind-hall',
      desc: desc + ' — ' + (rec.date || '—') + ' ساعت ' + (rec.startTime || '—') + ' تا ' + (rec.endTime || '—'),
      sub: sub,
      qty: qtyText,
      unit: guests ? base / guests : base,
      discount: discount,
      total: total
    };
  }

  function drinkItem(rec) {
    var qty = Number(rec.quantity) || 0;
    var total = Number(rec.totalPrice) || 0;
    var discount = (Number(rec.culturalDiscount) || 0) + (Number(rec.manualDiscountAmount) || 0);
    var base = (Number(rec.basePrice) || 0);

    return {
      kind: 'نوشیدنی',
      kindClass: 'kind-drink',
      desc: rec.itemName || 'نوشیدنی',
      qty: faNum(qty) + ' عدد',
      unit: Number(rec.unitPrice) || (qty ? base / qty : base),
      discount: discount,
      total: total
    };
  }

  function itemsOf(group) {
    var items = [];
    group.records.forEach(function (entry) {
      if (entry.type === 'suites') items.push(suiteItem(entry.rec));
      else if (entry.type === 'foods') items.push(foodItem(entry.rec));
      else if (entry.type === 'halls') items.push(hallItem(entry.rec));
      else if (entry.type === 'drinks') items.push(drinkItem(entry.rec));
    });
    return items;
  }

  function groupTotal(group) {
    return itemsOf(group).reduce(function (sum, item) { return sum + item.total; }, 0);
  }

  function isGroupSettled(group) {
    return group.records.every(function (entry) {
      if (entry.type === 'suites') return entry.rec.status !== 'active';
      return !!entry.rec.settled;
    });
  }

  function isGroupCultural(group) {
    return group.records.some(function (entry) { return !!entry.rec.isCultural; });
  }

  // ---------- جستجو ----------

  // فقط رکوردهای باز و قابل تسویه را برمی‌گرداند؛ رکوردهای تسویه‌شده و در حال نظافت دیده نمی‌شوند.
  function isOpenRecord(type, rec) {
    if (type === 'suites') return rec.status === 'active';
    return !rec.settled;
  }

  // کلید یکتای مشتری: اول شماره تماس، بعد نام.
  function recordKey(rec) {
    var phone = normPhone(rec.phone);
    return phone ? 'p:' + phone : 'n:' + normName(rec.customerName);
  }

  function collectGroups(query) {
    var q = String(query || '').trim();
    var qPhone = normPhone(q);
    var qName = toEnglishDigits(q).toLowerCase();

    var map = {};
    var all = allRecords();

    ['suites', 'foods', 'halls', 'drinks'].forEach(function (type) {
      all[type].forEach(function (rec) {
        var name = normName(rec.customerName);
        var phone = normPhone(rec.phone);

        var nameMatch = qName && toEnglishDigits(name).toLowerCase().indexOf(qName) !== -1;
        var phoneMatch = qPhone && phone.indexOf(qPhone) !== -1;
        if (!nameMatch && !phoneMatch) return;
        if (!isOpenRecord(type, rec)) return;

        var key = phone ? 'p:' + phone : 'n:' + name;
        if (!map[key]) map[key] = { key: key, name: name || '—', phone: phone, records: [] };
        map[key].records.push({ type: type, rec: rec });
      });
    });

    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function renderResults(groups) {
    resultList.textContent = '';
    groups.forEach(function (group) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-btn';

      var left = document.createElement('div');
      var name = document.createElement('div');
      name.className = 'r-name';
      name.textContent = group.name;
      var meta = document.createElement('div');
      meta.className = 'r-meta';
      meta.textContent = (group.phone || 'بدون شماره') + ' — ' + faNum(group.records.length) + ' سابقه';
      left.appendChild(name);
      left.appendChild(meta);

      var total = document.createElement('div');
      total.className = 'r-total';
      total.textContent = money(groupTotal(group));

      btn.appendChild(left);
      btn.appendChild(total);
      btn.dataset.key = group.key;

      li.appendChild(btn);
      resultList.appendChild(li);
    });

    resultsSection.hidden = groups.length < 2;
  }

  // ---------- نمایش فاکتور ----------

  function renderInvoice(group) {
    currentGroup = group;
    var items = itemsOf(group);

    document.getElementById('invNumber').textContent = 'INV-' + String(Date.now()).slice(-6);
    document.getElementById('invDate').textContent = KM.todayJalali();
    document.getElementById('invCustomerName').textContent = group.name;
    document.getElementById('invCustomerPhone').textContent = group.phone || '—';
    document.getElementById('invCulturalWrap').hidden = !isGroupCultural(group);

    var settled = isGroupSettled(group);
    document.getElementById('invStatusWrap').hidden = !settled;
    resetPaySection(settled);

    itemsBody.textContent = '';
    var sumBase = 0;
    var sumDiscount = 0;
    var sumTotal = 0;

    items.forEach(function (item) {
      var tr = document.createElement('tr');

      var descCell = document.createElement('td');
      var kind = document.createElement('span');
      kind.className = 'item-kind ' + item.kindClass;
      kind.textContent = item.kind;
      descCell.appendChild(kind);
      descCell.appendChild(document.createTextNode(' ' + item.desc));
      if (item.sub) {
        var sub = document.createElement('div');
        sub.className = 'item-sub';
        sub.textContent = item.sub;
        descCell.appendChild(sub);
      }

      var qtyCell = document.createElement('td');
      qtyCell.className = 'num';
      qtyCell.textContent = item.qty;

      var unitCell = document.createElement('td');
      unitCell.className = 'num';
      unitCell.textContent = money(item.unit);

      var discountCell = document.createElement('td');
      discountCell.className = 'num';
      discountCell.textContent = item.discount > 0 ? '−' + money(item.discount) : '—';

      var totalCell = document.createElement('td');
      totalCell.className = 'num';
      totalCell.textContent = money(item.total);

      tr.appendChild(descCell);
      tr.appendChild(qtyCell);
      tr.appendChild(unitCell);
      tr.appendChild(discountCell);
      tr.appendChild(totalCell);
      itemsBody.appendChild(tr);

      // مبلغ پایه هر قلم = تخفیف + مبلغ کل
      sumBase += item.total + item.discount;
      sumDiscount += item.discount;
      sumTotal += item.total;
    });

    document.getElementById('sumBase').textContent = money(sumBase);
    document.getElementById('sumDiscount').textContent = money(sumDiscount);
    document.getElementById('sumTotal').textContent = money(sumTotal);

    invoiceCard.hidden = false;
    invoiceActions.hidden = false;
    paySection.hidden = false;

    KM.fillMoney(checkAmount, sumTotal);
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

    if (!paySimplePanel.hidden) {
      paySimpleNote.innerHTML = 'مبلغ <b>' + money(groupTotal(currentGroup)) + '</b> به روش <b>' + method +
        '</b> دریافت شد. با تأیید، فاکتور تسویه می‌شود.';
      payNote.value = '';
    }

    if (method === 'چک') {
      checkNumber.value = '';
      checkBank.value = '';
      checkDueDate.value = '';
      KM.fillMoney(checkAmount, groupTotal(currentGroup));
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

  function settleCustomer(group, method, note, checkDetails) {
    var total = groupTotal(group);

    // کپی فاکتور برای دفتر گزارش‌ها
    var items = itemsOf(group);
    var sumBase = 0;
    var sumDiscount = 0;
    var services = [];
    items.forEach(function (item) {
      sumBase += item.total + item.discount;
      sumDiscount += item.discount;
      if (services.indexOf(item.kind) === -1) services.push(item.kind);
    });

    KM.addPaidInvoice({
      id: 'PAY-' + Date.now(),
      customerName: group.name,
      phone: group.phone,
      services: services,
      base: Math.round(sumBase),
      discount: Math.round(sumDiscount),
      total: Math.round(total),
      items: items.map(function (item) {
        return {
          kind: item.kind,
          desc: item.desc,
          qty: item.qty,
          unit: Math.round(item.unit),
          discount: Math.round(item.discount),
          total: Math.round(item.total)
        };
      }),
      paymentMethod: method || 'نقدی',
      paymentNote: note || '',
      checkDetails: checkDetails || null,
      date: KM.todayJalali(),
      time: KM.nowTime(),
      createdAt: new Date().toISOString()
    });

    // سوئیت‌های باز این مشتری حذف نمی‌شوند؛ به وضعیت «در حال نظافت» می‌روند.
    // بقیه رکوردهای همین شخص (غذا، مراسم، پذیرایی) کامل از localStorage پاک می‌شوند.
    var phone = normPhone(group.phone);
    var name = normName(group.name);

    function belongsToCustomer(rec) {
      var recPhone = normPhone(rec.phone);
      if (phone) return recPhone === phone;
      return !recPhone && normName(rec.customerName) === name;
    }

    var reservations = KM.getReservations().map(function (r) {
      if (!belongsToCustomer(r) || r.status !== 'active') return r;
      r.status = 'cleaning';
      r.settled = true;
      r.settledAt = new Date().toISOString();
      return r;
    });
    KM.saveReservations(reservations);

    KM.saveFoodOrders(KM.getFoodOrders().filter(function (r) { return !belongsToCustomer(r); }));
    KM.saveHallEvents(KM.getHallEvents().filter(function (r) { return !belongsToCustomer(r); }));
    KM.saveCateringOrders(KM.getCateringOrders().filter(function (r) { return !belongsToCustomer(r); }));

    // مبلغ نهایی به درآمد امروز اضافه می‌شود
    if (total > 0) KM.addRevenue(total);

    var hadSuite = group.records.some(function (entry) { return entry.type === 'suites'; });
    var msg = hadSuite
      ? 'فاکتور تسویه شد، سوئیت به وضعیت «در حال نظافت» رفت و مبلغ به درآمد امروز اضافه شد'
      : 'فاکتور تسویه شد و مبلغ به درآمد امروز اضافه شد';
    try { sessionStorage.setItem('khane_moallem_invoice_flash', msg); } catch (e) {}

    invoiceCard.hidden = true;
    invoiceActions.hidden = true;
    paySection.hidden = true;
    resultsSection.hidden = true;
    searchMsg.textContent = msg;
    searchMsg.className = 'search-msg success-msg';
    currentGroup = null;

    setTimeout(function () { window.location.reload(); }, 1600);
  }

  // ---------- رویدادها ----------

  searchForm.addEventListener('submit', function (e) {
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

    var groups = collectGroups(query);

    if (!groups.length) {
      searchMsg.textContent = 'برای این عبارت سابقه‌ای پیدا نشد.';
      return;
    }

    if (groups.length === 1) {
      searchMsg.textContent = '';
      renderInvoice(groups[0]);
    } else {
      searchMsg.textContent = faNum(groups.length) + ' مشتری پیدا شد. یکی را انتخاب کن.';
      renderResults(groups);
    }
  });

  resultList.addEventListener('click', function (e) {
    var btn = e.target.closest('.result-btn');
    if (!btn) return;

    var groups = collectGroups(searchInput.value.trim());
    var group = groups.filter(function (g) { return g.key === btn.dataset.key; })[0];
    if (!group) return;

    resultsSection.hidden = true;
    searchMsg.textContent = '';
    searchMsg.className = 'search-msg';
    renderInvoice(group);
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
      number: number,
      bank: bank,
      dueDate: KM.jalaliString(parsedDue.jy, parsedDue.jm, parsedDue.jd),
      amount: Math.round(amount)
    });
  });

  confirmGateway.addEventListener('click', function () {
    if (!currentGroup) return;
    settleCustomer(currentGroup, 'درگاه', '', null);
  });

  if (KM.attachDatePicker) KM.attachDatePicker(checkDueDate, checkDueBtn);

  // پیام موفقیت بعد از رفرش صفحه
  try {
    var flash = sessionStorage.getItem('khane_moallem_invoice_flash');
    if (flash) {
      sessionStorage.removeItem('khane_moallem_invoice_flash');
      searchMsg.textContent = flash;
      searchMsg.className = 'search-msg success-msg';
    }
  } catch (e) {}
})();
