/*
 * خانه معلم — مدیریت انبار
 * کالاها در khane_moallem_inventory و تراکنش‌های مصرف در khane_moallem_inventory_logs ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
  var faDigits = KM.faDigits;
  var toEnglishDigits = KM.toEnglishDigits;

  var form = document.getElementById('itemForm');
  var nameInput = document.getElementById('itemName');
  var unitInput = document.getElementById('itemUnit');
  var stockInput = document.getElementById('itemStock');
  var minInput = document.getElementById('itemMin');

  var body = document.getElementById('itemBody');
  var countEl = document.getElementById('itemCount');

  var modal = document.getElementById('useModal');
  var useForm = document.getElementById('useForm');
  var useItemName = document.getElementById('useItemName');
  var useItemStock = document.getElementById('useItemStock');
  var useAmount = document.getElementById('useAmount');
  var useDate = document.getElementById('useDate');
  var useDesc = document.getElementById('useDesc');
  var useDateBtn = document.getElementById('useDateBtn');

  var editModal = document.getElementById('editModal');
  var editForm = document.getElementById('editForm');
  var editName = document.getElementById('editName');
  var editUnit = document.getElementById('editUnit');
  var editStock = document.getElementById('editStock');

  var activeItemId = null;
  var editingItemId = null;

  function num(value) {
    var text = toEnglishDigits(value).replace(/[^\d.]/g, '');
    var n = Number(text);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function fmtQty(n) {
    var value = Number(n) || 0;
    return faNum(Math.round(value * 100) / 100);
  }

  function render() {
    var list = KM.getInventory();
    body.textContent = '';
    countEl.textContent = faNum(list.length) + ' کالا';

    if (!list.length) {
      var emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-row';
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 6;
      emptyCell.textContent = 'هنوز کالایی در انبار ثبت نشده است.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
      return;
    }

    list.forEach(function (item) {
      var low = KM.isLowStock(item);
      var tr = document.createElement('tr');
      if (low) tr.className = 'row-low';

      var nameCell = document.createElement('td');
      nameCell.textContent = (low ? '⚠️ ' : '') + (item.name || '—');

      var unitCell = document.createElement('td');
      unitCell.textContent = item.unit || '—';

      var stockCell = document.createElement('td');
      stockCell.className = 'stock-cell';
      stockCell.textContent = fmtQty(item.stock) + ' ' + (item.unit || '');

      var minCell = document.createElement('td');
      minCell.className = 'num';
      minCell.textContent = fmtQty(item.minStock) + ' ' + (item.unit || '');

      var statusCell = document.createElement('td');
      var badge = document.createElement('span');
      badge.className = 'badge ' + (low ? 'badge-low' : 'badge-ok');
      badge.textContent = low ? '⚠️ کمبود موجودی' : 'موجود';
      statusCell.appendChild(badge);

      var actionCell = document.createElement('td');
      actionCell.className = 'actions-cell';
      var outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.className = 'out-btn';
      outBtn.textContent = 'ثبت مصرف / خروج';
      outBtn.addEventListener('click', function () { openModal(item.id); });

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'edit-item-btn';
      editBtn.textContent = '✏️ ویرایش';
      editBtn.title = 'ویرایش مشخصات کالا';
      editBtn.addEventListener('click', function () { openEdit(item.id); });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-item-btn';
      delBtn.textContent = '🗑️ حذف کالا';
      delBtn.title = 'حذف کالا از انبار';
      delBtn.addEventListener('click', function () { removeItem(item.id); });

      actionCell.appendChild(outBtn);
      actionCell.appendChild(editBtn);
      actionCell.appendChild(delBtn);

      tr.appendChild(nameCell);
      tr.appendChild(unitCell);
      tr.appendChild(stockCell);
      tr.appendChild(minCell);
      tr.appendChild(statusCell);
      tr.appendChild(actionCell);
      body.appendChild(tr);
    });
  }

  // حذف کالا فقط از آرایه انبار؛ تاریخچه مصرف (logs) دست نمی‌خورد.
  function removeItem(id) {
    var item = findItem(id);
    if (!item) return;

    var ok = window.confirm(
      'آیا از حذف کالای ' + (item.name || '') + ' از انبار مطمئن هستید؟ این عمل قابل بازگشت نیست.'
    );
    if (!ok) return;

    var remaining = KM.getInventory().filter(function (i) { return i.id !== id; });
    if (!KM.saveInventory(remaining)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    if (activeItemId === id) closeModal();
    render();
    KM.showToast('کالای ' + item.name + ' با موفقیت از انبار حذف شد.');
  }

  function findItem(id) {
    return KM.getInventory().filter(function (i) { return i.id === id; })[0] || null;
  }

  // ---------- ویرایش کالا ----------

  function openEdit(id) {
    var item = findItem(id);
    if (!item) return;
    editingItemId = id;
    editName.value = item.name || '';
    var unit = item.unit || 'کیلو';
    var known = ['کیلو', 'کیسه', 'دبه'];
    if (known.indexOf(unit) === -1) {
      var opt = document.createElement('option');
      opt.value = unit;
      opt.textContent = unit;
      editUnit.appendChild(opt);
    }
    editUnit.value = unit;
    editStock.value = String(item.stock != null ? item.stock : 0);
    editModal.hidden = false;
    editName.focus();
  }

  function closeEdit() {
    editModal.hidden = true;
    editingItemId = null;
  }

  editForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!editingItemId) return;

    var name = editName.value.trim();
    if (!name) {
      KM.showToast('نام کالا را وارد کنید.', 'error');
      editName.focus();
      return;
    }
    if (editStock.value.trim() === '') {
      KM.showToast('موجودی فعلی را وارد کنید.', 'error');
      editStock.focus();
      return;
    }

    var newStock = num(editStock.value);
    var unit = editUnit.value;
    var list = KM.getInventory();
    var found = false;

    for (var i = 0; i < list.length; i++) {
      if (list[i].id === editingItemId) {
        list[i].name = name;
        list[i].unit = unit;
        list[i].stock = Math.round(newStock * 100) / 100;
        list[i].updatedAt = Date.now();
        found = true;
        break;
      }
    }

    if (!found) {
      closeEdit();
      return;
    }
    if (!KM.saveInventory(list)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    // تاریخچه مصرف (logs) دست نمی‌خورد و فقط خود کالا به‌روز می‌شود.
    closeEdit();
    render();
    KM.showToast('کالای ' + name + ' با موفقیت ویرایش شد.');
  });

  document.getElementById('closeEditModal').addEventListener('click', closeEdit);
  document.getElementById('cancelEdit').addEventListener('click', closeEdit);
  editModal.addEventListener('click', function (e) { if (e.target === editModal) closeEdit(); });

  function openModal(id) {
    var item = findItem(id);
    if (!item) return;
    activeItemId = id;
    useItemName.textContent = item.name || '—';
    useItemStock.textContent = fmtQty(item.stock) + ' ' + (item.unit || '');
    useAmount.value = '';
    useDesc.value = '';
    useDate.value = KM.todayJalali();
    modal.hidden = false;
    useAmount.focus();
  }

  function closeModal() {
    modal.hidden = true;
    activeItemId = null;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = nameInput.value.trim();
    if (!name) {
      KM.showToast('نام کالا را وارد کنید.', 'error');
      nameInput.focus();
      return;
    }
    if (stockInput.value.trim() === '') {
      KM.showToast('موجودی اولیه را وارد کنید.', 'error');
      stockInput.focus();
      return;
    }

    var item = {
      id: KM.makeId(),
      name: name,
      unit: unitInput.value,
      stock: num(stockInput.value),
      minStock: minInput.value.trim() === '' ? 2 : num(minInput.value),
      createdAt: Date.now()
    };

    var list = KM.getInventory();
    list.push(item);
    if (!KM.saveInventory(list)) {
      KM.showToast('ذخیره کالا ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    form.reset();
    minInput.value = '۲';
    render();
    KM.showToast('کالا به انبار اضافه شد.');
  });

  useForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var item = findItem(activeItemId);
    if (!item) {
      closeModal();
      return;
    }

    var amount = num(useAmount.value);
    if (!amount) {
      KM.showToast('تعداد مصرفی را وارد کنید.', 'error');
      useAmount.focus();
      return;
    }
    if (amount > (Number(item.stock) || 0)) {
      KM.showToast('تعداد مصرفی از موجودی بیشتر است.', 'error');
      useAmount.focus();
      return;
    }

    var parsedDate = KM.parseJalali(useDate.value);
    if (!parsedDate) {
      KM.showToast('تاریخ را به شکل ۱۴۰۵/۰۹/۲۰ وارد کنید.', 'error');
      useDate.focus();
      return;
    }

    var date = KM.jalaliString(parsedDate.jy, parsedDate.jm, parsedDate.jd);
    var desc = useDesc.value.trim();

    var list = KM.getInventory();
    var saved = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === item.id) {
        list[i].stock = Math.round(((Number(list[i].stock) || 0) - amount) * 100) / 100;
        saved = true;
        break;
      }
    }
    if (!saved) {
      closeModal();
      return;
    }
    if (!KM.saveInventory(list)) {
      KM.showToast('ذخیره تغییرات ممکن نشد. دوباره تلاش کنید.', 'error');
      return;
    }

    var logs = KM.getInventoryLogs();
    logs.push({
      id: KM.makeId(),
      itemId: item.id,
      itemName: item.name,
      unit: item.unit,
      amount: amount,
      date: date,
      description: desc,
      createdAt: Date.now()
    });
    KM.saveInventoryLogs(logs);

    closeModal();
    render();
    KM.showToast('مصرف ' + fmtQty(amount) + ' ' + (item.unit || '') + ' از «' + item.name + '» ثبت شد.');
  });

  document.getElementById('closeUseModal').addEventListener('click', closeModal);
  document.getElementById('cancelUse').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!modal.hidden) closeModal();
    if (!editModal.hidden) closeEdit();
  });

  if (KM.attachDatePicker) KM.attachDatePicker(useDate, useDateBtn);

  render();
})();
