/*
 * خانه معلم — تنظیمات قیمت‌ها
 * تمام نرخ‌ها از APIهای بک‌اند (/api/suites، /api/foods، /api/catering-items، /api/settings) خوانده و ذخیره می‌شوند (بدون localStorage).
 * همه قیمت‌ها به «تومان» هستند.
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;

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
  var initialHall = {};
  var successTimer = null;

  // ---------- ابزار ----------

  function makeInput(className) {
    var input = document.createElement('input');
    input.type = 'text';
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('data-money', '');
    if (className) input.className = className;
    return input;
  }

  function moneyCell(cell, amount, disabled) {
    var input = makeInput();
    KM.fillMoney(input, amount);
    input.disabled = Boolean(disabled);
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

  function applyRoleState() {
    var isAdmin = KM.isAdmin();
    saveBtn.disabled = !isAdmin;
    ceremonyHourly.disabled = !isAdmin;
    meetingHourly.disabled = !isAdmin;
    cateringWithFood.disabled = !isAdmin;
    cateringWithoutFood.disabled = !isAdmin;
    if (!isAdmin) {
      showError('ویرایش قیمت‌ها و تنظیمات فقط برای مدیر سامانه مجاز است (حالت فقط‌خواندنی).');
    }
  }

  // ---------- ساخت ردیف‌ها ----------

  function renderSuites(list) {
    var disabled = !KM.isAdmin();
    suiteBody.textContent = '';
    suiteRows = [];

    list.forEach(function (suite) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = suite.name || ('سوئیت ' + suite.id);
      if (suite.is_vip) {
        var tag = document.createElement('span');
        tag.className = 'vip-tag';
        tag.textContent = 'VIP';
        nameCell.appendChild(tag);
      }

      var basePrice = Number(suite.base_price) || 0;
      var culturalPrice = Number(suite.cultural_price) || 0;

      var freeCell = document.createElement('td');
      var freeField = moneyCell(freeCell, basePrice, disabled);
      freeField.input.dataset.suiteId = String(suite.id);
      freeField.input.dataset.field = 'free';

      var culturalCell = document.createElement('td');
      var culturalField = moneyCell(culturalCell, culturalPrice, disabled);
      culturalField.input.dataset.suiteId = String(suite.id);
      culturalField.input.dataset.field = 'cultural';

      tr.appendChild(nameCell);
      tr.appendChild(freeCell);
      tr.appendChild(culturalCell);
      suiteBody.appendChild(tr);

      suiteRows.push({
        id: suite.id,
        name: suite.name || ('سوئیت ' + suite.id),
        origFree: basePrice,
        origCultural: culturalPrice,
        free: freeField,
        cultural: culturalField
      });
    });
  }

  function renderFoods(list) {
    var disabled = !KM.isAdmin();
    foodBody.textContent = '';
    foodRows = [];

    list.forEach(function (food) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = food.name || '—';

      var price = Number(food.price) || 0;
      var priceCell = document.createElement('td');
      var field = moneyCell(priceCell, price, disabled);
      field.input.dataset.foodId = String(food.id);

      tr.appendChild(nameCell);
      tr.appendChild(priceCell);
      foodBody.appendChild(tr);

      foodRows.push({
        id: food.id,
        name: food.name || 'غذا',
        origPrice: price,
        price: field
      });
    });
  }

  function renderDrinks(list) {
    var disabled = !KM.isAdmin();
    drinkBody.textContent = '';
    drinkRows = [];

    list.forEach(function (drink) {
      var tr = document.createElement('tr');

      var nameCell = document.createElement('td');
      nameCell.className = 'name-cell';
      nameCell.textContent = drink.name || '—';

      var price = Number(drink.price) || 0;
      var priceCell = document.createElement('td');
      var field = moneyCell(priceCell, price, disabled);
      field.input.dataset.drinkId = String(drink.id);

      tr.appendChild(nameCell);
      tr.appendChild(priceCell);
      drinkBody.appendChild(tr);

      drinkRows.push({
        id: drink.id,
        name: drink.name || 'نوشیدنی',
        origPrice: price,
        price: field
      });
    });
  }

  function renderHall(settingsMap) {
    var map = settingsMap || {};
    var rates = KM.getHallRates();

    var wedding = isFinite(Number(map.ceremony_hourly_rate_wedding))
      ? Number(map.ceremony_hourly_rate_wedding)
      : rates.ceremonyHourly;
    var office = isFinite(Number(map.ceremony_hourly_rate_office))
      ? Number(map.ceremony_hourly_rate_office)
      : rates.meetingHourly;
    var withFood = isFinite(Number(map.ceremony_reception_with_food))
      ? Number(map.ceremony_reception_with_food)
      : rates.cateringWithFood;
    var withoutFood = isFinite(Number(map.ceremony_reception_without_food))
      ? Number(map.ceremony_reception_without_food)
      : rates.cateringWithoutFood;

    initialHall = {
      ceremonyHourly: wedding,
      meetingHourly: office,
      cateringWithFood: withFood,
      cateringWithoutFood: withoutFood
    };

    KM.fillMoney(ceremonyHourly, wedding);
    KM.fillMoney(meetingHourly, office);
    KM.fillMoney(cateringWithFood, withFood);
    KM.fillMoney(cateringWithoutFood, withoutFood);
  }

  async function loadAll() {
    var results = await Promise.allSettled([
      KM.apiFetch('/api/suites'),
      KM.apiFetch('/api/foods'),
      KM.apiFetch('/api/catering-items'),
      KM.loadServerSettings()
    ]);

    var suites = results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : [];
    var foods = results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : [];
    var drinks = results[2].status === 'fulfilled' && Array.isArray(results[2].value) ? results[2].value : [];
    var settingsMap = results[3].status === 'fulfilled' && results[3].value ? results[3].value : {};

    renderSuites(suites);
    renderFoods(foods);
    renderDrinks(drinks);
    renderHall(settingsMap);
  }

  // ---------- ذخیره ----------

  saveBtn.addEventListener('click', async function () {
    if (!KM.isAdmin()) {
      return showError('ویرایش تنظیمات فقط برای مدیر سامانه مجاز است.');
    }

    showError('');

    var suiteUpdates = [];
    for (var i = 0; i < suiteRows.length; i++) {
      var row = suiteRows[i];
      var free = KM.moneyValue(row.free.input);
      var cultural = KM.moneyValue(row.cultural.input);
      if (!free || !cultural) {
        return showError('قیمت ' + row.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      }
      if (cultural > free) {
        return showError('نرخ فرهنگی ' + row.name + ' نمی‌تواند بیشتر از نرخ آزاد باشد.');
      }
      if (free !== row.origFree || cultural !== row.origCultural) {
        suiteUpdates.push({ id: row.id, base_price: free, cultural_price: cultural });
      }
    }

    var foodUpdates = [];
    for (var j = 0; j < foodRows.length; j++) {
      var f = foodRows[j];
      var price = KM.moneyValue(f.price.input);
      if (!price) return showError('قیمت ' + f.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      if (price !== f.origPrice) {
        foodUpdates.push({ id: f.id, price: price });
      }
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

    var drinkUpdates = [];
    for (var k = 0; k < drinkRows.length; k++) {
      var d = drinkRows[k];
      var dPrice = KM.moneyValue(d.price.input);
      if (!dPrice) return showError('قیمت ' + d.name + ' باید عددی بزرگ‌تر از صفر باشد.');
      if (dPrice !== d.origPrice) {
        drinkUpdates.push({ id: d.id, price: dPrice });
      }
    }

    var hallChanged =
      hall.ceremonyHourly !== initialHall.ceremonyHourly ||
      hall.meetingHourly !== initialHall.meetingHourly ||
      hall.cateringWithFood !== initialHall.cateringWithFood ||
      hall.cateringWithoutFood !== initialHall.cateringWithoutFood;

    saveBtn.disabled = true;
    try {
      var tasks = [];

      suiteUpdates.forEach(function (s) {
        tasks.push(KM.apiFetch('/api/suites/' + encodeURIComponent(s.id), {
          method: 'PUT',
          body: { base_price: s.base_price, cultural_price: s.cultural_price }
        }));
      });

      foodUpdates.forEach(function (f) {
        tasks.push(KM.apiFetch('/api/foods/' + encodeURIComponent(f.id), {
          method: 'PUT',
          body: { price: f.price }
        }));
      });

      drinkUpdates.forEach(function (d) {
        tasks.push(KM.apiFetch('/api/catering-items/' + encodeURIComponent(d.id), {
          method: 'PUT',
          body: { price: d.price }
        }));
      });

      if (hallChanged) {
        tasks.push(KM.apiFetch('/api/settings', {
          method: 'PUT',
          body: {
            settings: {
              ceremony_hourly_rate_wedding: hall.ceremonyHourly,
              ceremony_hourly_rate_office: hall.meetingHourly,
              ceremony_reception_with_food: hall.cateringWithFood,
              ceremony_reception_without_food: hall.cateringWithoutFood
            }
          }
        }));
      }

      if (tasks.length > 0) {
        await Promise.all(tasks);
      }

      await loadAll();
      showSuccess();
    } catch (e) {
      showError((e && e.message) || 'ذخیره تنظیمات با خطا مواجه شد.');
    } finally {
      saveBtn.disabled = !KM.isAdmin();
    }
  });

  (async function init() {
    var user = await KM.requireSession();
    if (!user) return;
    applyRoleState();
    await loadAll();
  })();
})();
