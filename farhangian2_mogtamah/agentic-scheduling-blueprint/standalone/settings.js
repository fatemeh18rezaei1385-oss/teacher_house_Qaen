/*
 * خانه معلم — تنظیمات قیمت‌ها
 * همه قیمت‌ها در یک آبجکت (khane_moallem_settings) ذخیره می‌شوند.
 * همه قیمت‌ها به «تومان» ذخیره می‌شوند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var toEnglishDigits = KM.toEnglishDigits;

  var suiteBody = document.getElementById('suiteBody');
  var foodBody = document.getElementById('foodBody');
  var drinkBody = document.getElementById('drinkBody');
  var successMsg = document.getElementById('successMsg');
  var formMsg = document.getElementById('formMsg');
  var saveBtn = document.getElementById('saveBtn');

  var ceremonyHourly = document.getElementById('ceremonyHourly');
  var meetingHourly = document.getElementById('meetingHourly');
  var cateringWithFood = document.getElementById('cateringWithFood');
  var cateringWithoutFood = document.getElementById('cateringWithoutFood');

  var suiteRows = [];
  var foodRows = [];
  var drinkRows = [];
  var successTimer = null;

  // ---------- ابزار ----------

  function readNumber(value) {
    var raw = toEnglishDigits(value).replace(/[٬,\s]/g, '').trim();
    if (!raw) return NaN;
    var n = Number(raw);
    return isFinite(n) && n > 0 ? Math.round(n) : NaN;
  }

  function makeInput(className) {
    var input = document.createElement('input');
    input.type = 'text';
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('data-money', '');
    if (className) input.className = className;
    return input;
  }

  // یک فیلد ساده مبلغ (تومان) در خانه جدول
  function moneyCell(cell, amount) {
    var input = makeInput();
    KM.fillMoney(input, amount);
    cell.appendChild(input);
    return { input: input };
  }

  function showSuccess() {
    successMsg.hidden = false;
    if (successTimer) clearTimeout(successTimer);
    successTimer = setTimeout(function () { successMsg.hidden = true; }, 4000);
  }

  function showError(text) {
    formMsg.textContent = text;
  }

  // ---------- ساخت ردیف‌ها ----------

  function renderSuites() {
    suiteBody.textContent = '';
    suiteRows = [];

    KM.SUITES.forEach(function (suite) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = suite.name;
      if (suite.vip) {
        var tag = document.createElement('span');
        tag.className = 'vip-tag';
        tag.textContent = 'VIP';
        nameCell.appendChild(tag);
      }

      var freeCell = document.createElement('td');
      var freeField = moneyCell(freeCell, suite.free);
      freeField.input.dataset.suiteId = suite.id;
      freeField.input.dataset.field = 'free';

      var culturalCell = document.createElement('td');
      var culturalField = moneyCell(culturalCell, suite.cultural);
      culturalField.input.dataset.suiteId = suite.id;
      culturalField.input.dataset.field = 'cultural';

      tr.appendChild(nameCell);
      tr.appendChild(freeCell);
      tr.appendChild(culturalCell);
      suiteBody.appendChild(tr);

      suiteRows.push({ id: suite.id, name: suite.name, free: freeField, cultural: culturalField });
    });
  }

  function renderFoods() {
    foodBody.textContent = '';
    foodRows = [];

    KM.getFoods().forEach(function (food) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = food.name;

      var priceCell = document.createElement('td');
      var field = moneyCell(priceCell, food.price);
      field.input.dataset.foodId = food.id;

      tr.appendChild(nameCell);
      tr.appendChild(priceCell);
      foodBody.appendChild(tr);

      foodRows.push({ id: food.id, name: food.name, price: field });
    });
  }

  function renderDrinks() {
    drinkBody.textContent = '';
    drinkRows = [];

    KM.getDrinkMenu().forEach(function (drink) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = drink.name;

      var priceCell = document.createElement('td');
      var field = moneyCell(priceCell, drink.price);
      field.input.dataset.drinkId = drink.id;

      tr.appendChild(nameCell);
      tr.appendChild(priceCell);
      drinkBody.appendChild(tr);

      drinkRows.push({ id: drink.id, name: drink.name, price: field });
    });
  }

  function renderHall() {
    var rates = KM.getHallRates();
    KM.fillMoney(ceremonyHourly, rates.ceremonyHourly);
    KM.fillMoney(meetingHourly, rates.meetingHourly);
    KM.fillMoney(cateringWithFood, rates.cateringWithFood);
    KM.fillMoney(cateringWithoutFood, rates.cateringWithoutFood);
  }

  // ---------- ذخیره ----------

  saveBtn.addEventListener('click', function () {
    showError('');

    var suites = {};
    for (var i = 0; i < suiteRows.length; i++) {
      var row = suiteRows[i];
      var free = KM.moneyValue(row.free.input);
      var cultural = KM.moneyValue(row.cultural.input);
      if (!free || !cultural) {
        return showError('قیمت ' + row.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      }
      suites[row.id] = { free: free, cultural: cultural };
    }

    var foods = {};
    for (var j = 0; j < foodRows.length; j++) {
      var f = foodRows[j];
      var price = KM.moneyValue(f.price.input);
      if (!price) return showError('قیمت ' + f.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      foods[f.id] = price;
    }

    var hall = {
      ceremonyHourly: KM.moneyValue(ceremonyHourly),
      meetingHourly: KM.moneyValue(meetingHourly),
      cateringWithFood: KM.moneyValue(cateringWithFood),
      cateringWithoutFood: KM.moneyValue(cateringWithoutFood)
    };
    if (!hall.ceremonyHourly || !hall.meetingHourly ||
        !hall.cateringWithFood || !hall.cateringWithoutFood) {
      return showError('قیمت‌های مراسم باید عددی بزرگ‌تر از صفر باشند.');
    }

    var drinks = {};
    for (var k = 0; k < drinkRows.length; k++) {
      var d = drinkRows[k];
      var dPrice = KM.moneyValue(d.price.input);
      if (!dPrice) return showError('قیمت ' + d.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      drinks[d.id] = dPrice;
    }

    var settings = { suites: suites, foods: foods, hall: hall, drinks: drinks };
    if (!KM.saveSettings(settings)) return showError('ذخیره تنظیمات ممکن نشد. فضای مرورگر را بررسی کنید.');

    // قیمت منوی نوشیدنی‌ها هم هماهنگ می‌شود
    var menu = KM.getDrinkMenu();
    menu.forEach(function (item) {
      if (drinks[item.id] != null) item.price = drinks[item.id];
    });
    KM.saveDrinkMenu(menu);

    KM.applyPricing();
    showSuccess();
  });

  renderSuites();
  renderFoods();
  renderDrinks();
  renderHall();
})();
