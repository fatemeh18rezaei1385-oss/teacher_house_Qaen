/*
 * خانه معلم — مدیریت انبار
 * تمام کالاها و تراکنش‌های مصرف از APIهای بک‌اند (/api/inventory) خوانده و ذخیره می‌شوند (بدون localStorage).
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faNum = KM.faNum;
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

  var itemsList = [];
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

  function findItem(id) {
    for (var i = 0; i < itemsList.length; i++) {
      if (itemsList[i].id === id) return itemsList[i];
    }
    return null;
  }

  function applyRoleState() {
    var isAdmin = KM.isAdmin();
    var controls = form.querySelectorAll('input, select, button');
    for (var i = 0; i < controls.length; i++) {
      controls[i].disabled = !isAdmin;
    }
  }

  function render() {
    var isAdmin = KM.isAdmin();

    body.textContent = '';
    countEl.textContent = faNum(itemsList.length) + ' کالا';

    if (!itemsList.length) {
      var emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-row';
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 6;
      emptyCell.textContent = 'هنوز کالایی در انبار ثبت نشده است.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
      return;
    }

    itemsList.forEach(function (item) {
      var low = item.is_low_stock != null ? Boolean(item.is_low_stock) : KM.isLowStock(item);
      var tr = document.createElement('tr');
      if (low) tr.className = 'row-low';

      var nameCell = document.createElement('td');
      nameCell.textContent = (low ? '⚠️ ' : '') + (item.name || '—');

      var unitCell = document.createElement('td');
      unitCell.textContent = item.unit || '—';

      var stockCell = document.createElement('td');
      stockCell.className = 'stock-cell';
      stockCell.textContent = fmtQty(item.current_stock) + ' ' + (item.unit || '');

      var minCell = document.createElement('td');
      minCell.className = 'num';
      minCell.textContent = fmtQty(item.min_stock) + ' ' + (item.unit || '');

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
      actionCell.appendChild(outBtn);

      if (isAdmin) {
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

        actionCell.appendChild(editBtn);
        actionCell.appendChild(delBtn);
      }

      tr.appendChild(nameCell);
      tr.appendChild(unitCell);
      tr.appendChild(stockCell);
      tr.appendChild(minCell);
      tr.appendChild(statusCell);
      tr.appendChild(actionCell);
      body.appendChild(tr);
    });
  }

  async function loadInventory() {
    try {
      var list = await KM.apiFetch('/api/inventory');
      itemsList = Array.isArray(list) ? list : [];
    } catch (e) {
      itemsList = [];
    }
    render();
  }

  async function removeItem(id) {
    if (!KM.isAdmin()) {
      KM.showToast('حذف کالا فقط برای مدیر مجاز است.', 'error');
      return;
    }
    var item = findItem(id);
    if (!item) return;

    var ok = window.confirm(
      'آیا از حذف کالای ' + (item.name || '') + ' از انبار مطمئن هستید؟'
    );
    if (!ok) return;

    try {
      await KM.apiFetch('/api/inventory/' + encodeURIComponent(id), { method: 'DELETE' });
      if (activeItemId === id) closeModal();
      await loadInventory();
      KM.showToast('کالای ' + item.name + ' با موفقیت از انبار حذف شد.');
    } catch (e) {}
  }

  // ---------- ویرایش کالا ----------

  function ensureUnitOption(unit) {
    for (var i = 0; i < editUnit.options.length; i++) {
      if (editUnit.options[i].value === unit) return;
    }
    var opt = document.createElement('option');
    opt.value = unit;
    opt.textContent = unit;
    editUnit.appendChild(opt);
  }

  function openEdit(id) {
    if (!KM.isAdmin()) {
      KM.showToast('ویرایش کالا فقط برای مدیر مجاز است.', 'error');
      return;
    }
    var item = findItem(id);
    if (!item) return;
    editingItemId = id;
    editName.value = item.name || '';
    var unit = item.unit || 'کیلو';
    ensureUnitOption(unit);
    editUnit.value = unit;
    editStock.value = String(item.current_stock != null ? item.current_stock : 0);
    editModal.hidden = false;
    editName.focus();
  }

  function closeEdit() {
    editModal.hidden = true;
    editingItemId = null;
  }

  editForm.addEventListener('submit', async function (e) {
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

    var newStock = Math.round(num(editStock.value) * 100) / 100;
    var unit = editUnit.value;

    try {
      await KM.apiFetch('/api/inventory/' + encodeURIComponent(editingItemId), {
        method: 'PUT',
        body: {
          name: name,
          unit: unit,
          current_stock: newStock
        }
      });
      closeEdit();
      await loadInventory();
      KM.showToast('کالای ' + name + ' با موفقیت ویرایش شد.');
    } catch (err) {}
  });

  document.getElementById('closeEditModal').addEventListener('click', closeEdit);
  document.getElementById('cancelEdit').addEventListener('click', closeEdit);
  editModal.addEventListener('click', function (e) { if (e.target === editModal) closeEdit(); });

  // ---------- ثبت مصرف / خروج ----------

  function openModal(id) {
    var item = findItem(id);
    if (!item) return;
    activeItemId = id;
    useItemName.textContent = item.name || '—';
    useItemStock.textContent = fmtQty(item.current_stock) + ' ' + (item.unit || '');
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

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!KM.isAdmin()) {
      KM.showToast('افزودن کالای جدید فقط برای مدیر مجاز است.', 'error');
      return;
    }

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

    var minStockVal = minInput.value.trim() === '' ? 2 : num(minInput.value);

    try {
      await KM.apiFetch('/api/inventory', {
        method: 'POST',
        body: {
          name: name,
          unit: unitInput.value,
          current_stock: num(stockInput.value),
          min_stock: minStockVal
        }
      });
      form.reset();
      minInput.value = '۲';
      await loadInventory();
      KM.showToast('کالا به انبار اضافه شد.');
    } catch (err) {}
  });

  useForm.addEventListener('submit', async function (e) {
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
    if (amount > (Number(item.current_stock) || 0)) {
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

    var desc = useDesc.value.trim();
    var noteDate = KM.jalaliAsciiString(parsedDate.jy, parsedDate.jm, parsedDate.jd);
    var finalDesc = desc ? (desc + ' (' + noteDate + ')') : ('مصرف انبار — ' + noteDate);

    try {
      await KM.apiFetch('/api/inventory/transactions', {
        method: 'POST',
        body: {
          item_id: item.id,
          transaction_type: 'out',
          quantity: amount,
          description: finalDesc
        }
      });
      closeModal();
      await loadInventory();
      KM.showToast('مصرف ' + fmtQty(amount) + ' ' + (item.unit || '') + ' از «' + item.name + '» ثبت شد.');
    } catch (err) {}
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

  (async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    applyRoleState();
    await loadInventory();
  })();
})();
