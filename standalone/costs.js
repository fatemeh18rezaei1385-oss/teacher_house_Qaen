/*
 * خانه معلم — مدیریت هزینه‌ها
 * تمام هزینه‌ها از APIهای بک‌اند (/api/costs) خوانده و ذخیره می‌شوند (بدون localStorage).
 * همه مبالغ به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var faDigits = KM.faDigits;

  var form = document.getElementById('costForm');
  var typeInput = document.getElementById('costType');
  var amountInput = document.getElementById('costAmount');
  var descInput = document.getElementById('costDesc');
  var dateInput = document.getElementById('costDate');
  var dateBtn = document.getElementById('costDateBtn');
  var body = document.getElementById('costBody');
  var countEl = document.getElementById('costCount');
  var todayTotalEl = document.getElementById('todayTotal');

  var editModal = document.getElementById('editModal');
  var editForm = document.getElementById('editForm');
  var editType = document.getElementById('editType');
  var editDesc = document.getElementById('editDesc');
  var editAmount = document.getElementById('editAmount');
  var editDate = document.getElementById('editDate');
  var editDateBtn = document.getElementById('editDateBtn');

  var costsList = [];
  var editingId = null;

  // نگاشت برچسب‌های فارسی فرم به مقادیر مجاز بک‌اند و برعکس
  var LABEL_TO_API = {
    'قبض آب': 'bills',
    'قبض برق': 'bills',
    'قبض گاز': 'bills',
    'قبض تلفن': 'bills',
    'حقوق پرسنل': 'salary',
    'تعمیرات': 'repairs',
    'ضایعات و حمل': 'waste',
    'بیمه': 'insurance',
    'لوازم مصرفی': 'consumables',
    'سایر': 'other'
  };

  var API_TO_LABEL = {
    bills: 'قبض آب',
    salary: 'حقوق پرسنل',
    repairs: 'تعمیرات',
    waste: 'ضایعات و حمل',
    insurance: 'بیمه',
    consumables: 'لوازم مصرفی',
    other: 'سایر'
  };

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function mapCostType(label) {
    return LABEL_TO_API[label] || 'other';
  }

  function normJalaliDate(str) {
    return KM.normalizeDateValue(str || '');
  }

  function findCost(id) {
    for (var i = 0; i < costsList.length; i++) {
      if (costsList[i].id === id) return costsList[i];
    }
    return null;
  }

  function computeTodayTotal(list) {
    var todayAscii = normJalaliDate(KM.todayJalali());
    var sum = 0;
    list.forEach(function (item) {
      if (normJalaliDate(item.cost_date) === todayAscii) {
        sum += Number(item.amount) || 0;
      }
    });
    return sum;
  }

  function render() {
    var isAdmin = KM.isAdmin();

    body.textContent = '';
    countEl.textContent = faNum(costsList.length) + ' مورد';

    if (!costsList.length) {
      var emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-row';
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 5;
      emptyCell.textContent = 'هنوز هزینه‌ای ثبت نشده است.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
    } else {
      costsList.forEach(function (cost) {
        var tr = document.createElement('tr');

        var dateCell = document.createElement('td');
        dateCell.className = 'num';
        dateCell.textContent = cost.cost_date ? faDigits(cost.cost_date) : '—';

        var typeCell = document.createElement('td');
        typeCell.textContent = cost.cost_type_label || cost.cost_type || '—';

        var descCell = document.createElement('td');
        descCell.className = 'desc';
        descCell.textContent = cost.description || '—';

        var amountCell = document.createElement('td');
        amountCell.className = 'amount';
        amountCell.textContent = money(cost.amount);

        var actionCell = document.createElement('td');
        if (isAdmin) {
          var actions = document.createElement('div');
          actions.className = 'row-actions';

          var editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'edit-btn';
          editBtn.textContent = '✏️ ویرایش';
          editBtn.addEventListener('click', function () { openEdit(cost.id); });

          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'del-btn';
          delBtn.textContent = 'حذف';
          delBtn.addEventListener('click', function () { removeCost(cost.id); });

          actions.appendChild(editBtn);
          actions.appendChild(delBtn);
          actionCell.appendChild(actions);
        } else {
          actionCell.textContent = '—';
        }

        tr.appendChild(dateCell);
        tr.appendChild(typeCell);
        tr.appendChild(descCell);
        tr.appendChild(amountCell);
        tr.appendChild(actionCell);
        body.appendChild(tr);
      });
    }

    todayTotalEl.textContent = money(computeTodayTotal(costsList));
  }

  async function loadCosts() {
    try {
      var res = await KM.apiFetch('/api/costs');
      costsList = res && Array.isArray(res.items) ? res.items : [];
    } catch (e) {
      costsList = [];
    }
    render();
  }

  async function removeCost(id) {
    if (!KM.isAdmin()) {
      KM.showToast('حذف هزینه فقط برای مدیر مجاز است.', 'error');
      return;
    }
    var cost = findCost(id);
    if (!cost) return;

    var ok = window.confirm(
      'هزینه «' + (cost.cost_type_label || cost.cost_type || '') + '» به مبلغ ' + money(cost.amount) + ' حذف شود؟'
    );
    if (!ok) return;

    try {
      await KM.apiFetch('/api/costs/' + encodeURIComponent(id), { method: 'DELETE' });
      KM.showToast('هزینه حذف شد.');
      await loadCosts();
    } catch (e) {}
  }

  // ---------- ویرایش هزینه ----------

  function openEdit(id) {
    if (!KM.isAdmin()) {
      KM.showToast('ویرایش هزینه فقط برای مدیر مجاز است.', 'error');
      return;
    }
    var cost = findCost(id);
    if (!cost) return;
    editingId = id;

    editType.value = API_TO_LABEL[cost.cost_type] || 'سایر';
    editDesc.value = cost.description || '';
    editDate.value = cost.cost_date ? faDigits(cost.cost_date) : KM.todayJalali();
    KM.fillMoney(editAmount, cost.amount);

    editModal.hidden = false;
    editDesc.focus();
  }

  function closeEdit() {
    editModal.hidden = true;
    editingId = null;
  }

  editForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!editingId) return;

    var amount = KM.moneyValue(editAmount);
    var desc = editDesc.value.trim();
    var parsedDate = KM.parseJalali(editDate.value);

    if (!amount) {
      KM.showToast('مبلغ هزینه را وارد کنید.', 'error');
      editAmount.focus();
      return;
    }
    if (!desc) {
      KM.showToast('توضیحات هزینه را وارد کنید.', 'error');
      editDesc.focus();
      return;
    }
    if (!parsedDate) {
      KM.showToast('تاریخ را به شکل ۱۴۰۵/۰۹/۲۰ وارد کنید.', 'error');
      editDate.focus();
      return;
    }

    var label = editType.value;
    try {
      await KM.apiFetch('/api/costs/' + encodeURIComponent(editingId), {
        method: 'PUT',
        body: {
          cost_type: mapCostType(label),
          amount: Math.round(amount),
          description: desc,
          cost_date: KM.jalaliAsciiString(parsedDate.jy, parsedDate.jm, parsedDate.jd)
        }
      });
      closeEdit();
      await loadCosts();
      KM.showToast('هزینه «' + label + '» با موفقیت ویرایش شد.');
    } catch (err) {}
  });

  document.getElementById('closeEditModal').addEventListener('click', closeEdit);
  document.getElementById('cancelEdit').addEventListener('click', closeEdit);
  editModal.addEventListener('click', function (e) { if (e.target === editModal) closeEdit(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !editModal.hidden) closeEdit();
  });

  if (KM.attachDatePicker) {
    KM.attachDatePicker(dateInput, dateBtn);
    KM.attachDatePicker(editDate, editDateBtn);
  }

  // ---------- ثبت هزینه جدید ----------

  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    var amount = KM.moneyValue(amountInput);
    var desc = descInput.value.trim();
    var parsedDate = KM.parseJalali(dateInput.value);

    if (!amount) {
      KM.showToast('مبلغ هزینه را وارد کنید.', 'error');
      amountInput.focus();
      return;
    }
    if (!desc) {
      KM.showToast('توضیحات هزینه را وارد کنید.', 'error');
      descInput.focus();
      return;
    }
    if (!parsedDate) {
      KM.showToast('تاریخ را به شکل ۱۴۰۵/۰۹/۲۰ وارد کنید.', 'error');
      dateInput.focus();
      return;
    }

    var apiType = mapCostType(typeInput.value);
    var fullDesc = desc;
    if (apiType === 'bills' && fullDesc.indexOf(typeInput.value) === -1) {
      fullDesc = typeInput.value + ' — ' + desc;
    }

    try {
      await KM.apiFetch('/api/costs', {
        method: 'POST',
        body: {
          cost_type: apiType,
          amount: Math.round(amount),
          description: fullDesc,
          cost_date: KM.jalaliAsciiString(parsedDate.jy, parsedDate.jm, parsedDate.jd)
        }
      });
      form.reset();
      dateInput.value = KM.todayJalali();
      typeInput.value = 'سایر';
      await loadCosts();
      KM.showToast('هزینه با موفقیت ثبت شد.');
    } catch (err) {}
  });

  dateInput.value = KM.todayJalali();

  (async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    await loadCosts();
  })();
})();
