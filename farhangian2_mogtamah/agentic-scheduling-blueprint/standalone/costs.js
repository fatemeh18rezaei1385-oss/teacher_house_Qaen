/*
 * خانه معلم — مدیریت هزینه‌ها
 * هزینه‌ها در آرایه khane_moallem_costs در localStorage ذخیره می‌شوند.
 * همه مبالغ به تومان هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var faDigits = KM.faDigits;
  var toEnglishDigits = KM.toEnglishDigits;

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

  var editingId = null;

  function money(n) {
    return faNum(Math.round(Number(n) || 0)) + ' تومان';
  }

  function render() {
    var list = KM.getCosts().slice().sort(function (a, b) {
      var da = String(a.date || '');
      var db = String(b.date || '');
      if (da !== db) return da < db ? 1 : -1;
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
    });

    body.textContent = '';
    countEl.textContent = faNum(list.length) + ' مورد';

    if (!list.length) {
      var emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-row';
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 5;
      emptyCell.textContent = 'هنوز هزینه‌ای ثبت نشده است.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
    } else {
      list.forEach(function (cost) {
        var tr = document.createElement('tr');

        var dateCell = document.createElement('td');
        dateCell.className = 'num';
        dateCell.textContent = cost.date ? faDigits(cost.date) : '—';

        var typeCell = document.createElement('td');
        typeCell.textContent = cost.type || '—';

        var descCell = document.createElement('td');
        descCell.className = 'desc';
        descCell.textContent = cost.description || '—';

        var amountCell = document.createElement('td');
        amountCell.className = 'amount';
        amountCell.textContent = money(cost.amount);

        var actionCell = document.createElement('td');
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

        tr.appendChild(dateCell);
        tr.appendChild(typeCell);
        tr.appendChild(descCell);
        tr.appendChild(amountCell);
        tr.appendChild(actionCell);
        body.appendChild(tr);
      });
    }

    todayTotalEl.textContent = money(KM.totalCostsForDate(KM.todayJalali()));
  }

  function findCost(id) {
    return KM.getCosts().filter(function (c) { return c.id === id; })[0] || null;
  }

  function removeCost(id) {
    var cost = findCost(id);
    if (!cost) return;

    var ok = window.confirm('هزینه «' + (cost.type || '') + '» به مبلغ ' + money(cost.amount) + ' حذف شود؟');
    if (!ok) return;

    var remaining = KM.getCosts().filter(function (c) { return c.id !== id; });
    if (!KM.saveCosts(remaining)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }
    render();
    KM.showToast('هزینه حذف شد.');
  }

  // ---------- ویرایش هزینه ----------

  function openEdit(id) {
    var cost = findCost(id);
    if (!cost) return;
    editingId = id;

    editType.value = cost.type || 'سایر';
    editDesc.value = cost.description || '';
    editDate.value = cost.date || KM.todayJalali();
    KM.fillMoney(editAmount, cost.amount);

    editModal.hidden = false;
    editDesc.focus();
  }

  function closeEdit() {
    editModal.hidden = true;
    editingId = null;
  }

  editForm.addEventListener('submit', function (e) {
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

    var list = KM.getCosts();
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === editingId) {
        list[i].type = editType.value;
        list[i].description = desc;
        list[i].amount = Math.round(amount);
        list[i].date = KM.jalaliString(parsedDate.jy, parsedDate.jm, parsedDate.jd);
        list[i].updatedAt = Date.now();
        found = true;
        break;
      }
    }
    if (!found) {
      closeEdit();
      return;
    }
    if (!KM.saveCosts(list)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    var name = editType.value;
    closeEdit();
    render();
    KM.showToast('هزینه «' + name + '» با موفقیت ویرایش شد.');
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

  form.addEventListener('submit', function (e) {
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

    var cost = {
      id: KM.makeId(),
      type: typeInput.value,
      description: desc,
      amount: Math.round(amount),
      date: KM.jalaliString(parsedDate.jy, parsedDate.jm, parsedDate.jd),
      createdAt: Date.now()
    };

    if (!KM.addCost(cost)) {
      KM.showToast('ذخیره هزینه ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    form.reset();
    dateInput.value = KM.todayJalali();
    typeInput.value = 'سایر';
    render();
    KM.showToast('هزینه با موفقیت ثبت شد.');
  });

  dateInput.value = KM.todayJalali();
  render();
})();
