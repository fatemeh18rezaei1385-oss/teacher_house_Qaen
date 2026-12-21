/*
 * خانه معلم — تقویم شمسی مشترک
 * بعد از app.js لود شود. استفاده: KM.attachDatePicker(input, button)
 */
(function () {
  'use strict';

  var KM = window.KhaneMoallem;
  var faDigits = KM.faDigits;

  var picker = document.createElement('div');
  picker.className = 'dp';
  picker.hidden = true;
  picker.innerHTML =
    '<div class="dp-head">' +
      '<button type="button" class="dp-nav" data-nav="prev" aria-label="ماه قبل">›</button>' +
      '<span class="dp-title"></span>' +
      '<button type="button" class="dp-nav" data-nav="next" aria-label="ماه بعد">‹</button>' +
    '</div>' +
    '<div class="dp-week"></div>' +
    '<div class="dp-grid"></div>' +
    '<div class="dp-foot"><button type="button" data-pick="today">امروز</button><button type="button" data-pick="close">بستن</button></div>';
  document.body.appendChild(picker);

  var dpTitle = picker.querySelector('.dp-title');
  var dpWeek = picker.querySelector('.dp-week');
  var dpGrid = picker.querySelector('.dp-grid');
  var dpYear = 1405;
  var dpMonth = 1;
  var dpInput = null;

  ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].forEach(function (d) {
    var s = document.createElement('span');
    s.textContent = d;
    dpWeek.appendChild(s);
  });

  function render() {
    dpTitle.textContent = KM.JALALI_MONTHS[dpMonth - 1] + ' ' + faDigits(dpYear);
    dpGrid.textContent = '';

    var first = KM.toGregorian(dpYear, dpMonth, 1);
    var weekday = new Date(Date.UTC(first.gy, first.gm - 1, first.gd)).getUTCDay();
    var offset = (weekday + 1) % 7; // شنبه ستون اول
    var len = KM.jalaaliMonthLength(dpYear, dpMonth);
    var selected = dpInput ? KM.parseJalali(dpInput.value) : null;
    var today = KM.todayJalaliObj();

    for (var i = 0; i < offset; i++) {
      var empty = document.createElement('span');
      empty.className = 'dp-day dp-empty';
      dpGrid.appendChild(empty);
    }

    for (var d = 1; d <= len; d++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dp-day';
      btn.textContent = faDigits(d);
      btn.dataset.day = d;
      if (selected && selected.jy === dpYear && selected.jm === dpMonth && selected.jd === d) {
        btn.classList.add('is-selected');
      }
      if (today.jy === dpYear && today.jm === dpMonth && today.jd === d) {
        btn.classList.add('is-today');
      }
      dpGrid.appendChild(btn);
    }
  }

  function position() {
    if (!dpInput || picker.hidden) return;
    var r = dpInput.getBoundingClientRect();
    var w = 268;
    var left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    var top = r.bottom + 6;
    var h = picker.offsetHeight;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    picker.style.left = left + 'px';
    picker.style.top = top + 'px';
  }

  function open(input) {
    dpInput = input;
    var p = KM.parseJalali(input.value) || KM.todayJalaliObj();
    dpYear = p.jy;
    dpMonth = p.jm;
    render();
    picker.hidden = false;
    position();
  }

  function close() {
    picker.hidden = true;
    dpInput = null;
  }

  function pick(day) {
    if (!dpInput) return;
    dpInput.value = KM.jalaliString(dpYear, dpMonth, day);
    dpInput.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  }

  picker.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      if (nav.dataset.nav === 'prev') {
        dpMonth -= 1;
        if (dpMonth < 1) { dpMonth = 12; dpYear -= 1; }
      } else {
        dpMonth += 1;
        if (dpMonth > 12) { dpMonth = 1; dpYear += 1; }
      }
      render();
      position();
      return;
    }

    var day = e.target.closest('.dp-day:not(.dp-empty)');
    if (day && day.dataset.day) {
      pick(Number(day.dataset.day));
      return;
    }

    var btn = e.target.closest('[data-pick]');
    if (btn) {
      if (btn.dataset.pick === 'today') {
        var t = KM.todayJalaliObj();
        dpYear = t.jy;
        dpMonth = t.jm;
        pick(t.jd);
      } else {
        close();
      }
    }
  });

  document.addEventListener('mousedown', function (e) {
    if (picker.hidden) return;
    if (picker.contains(e.target)) return;
    if (dpInput && dpInput === e.target) return;
    close();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !picker.hidden) close();
  });

  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);

  KM.attachDatePicker = function (input, button) {
    if (!input) return;
    input.addEventListener('focus', function () { open(input); });
    input.addEventListener('click', function () { open(input); });
    input.addEventListener('change', function () {
      var p = KM.parseJalali(input.value);
      if (p) input.value = KM.jalaliString(p.jy, p.jm, p.jd);
    });
    if (button) button.addEventListener('click', function () { open(input); });
  };

  KM.closeDatePicker = close;
})();
