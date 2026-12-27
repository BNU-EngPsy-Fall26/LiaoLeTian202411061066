/* ============================================================
   注意力实验室 · 应用骨架（状态、路由、工具函数）
   ============================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'attention-lab-v1';
  var VIEWS = ['home', 'stroop', 'change', 'results'];
  var current = null;

  var state = {
    participant: '',
    stroop: { trials: [], runId: 0 },
    change: { trials: [], runId: 0 },
    uploads: { at: '', runs: {}, results: [] }
  };

  var leaveHooks = [];
  var enterHooks = [];
  var pidInputs = [];

  /* ---------------- 存储 ---------------- */

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      /* 隐私模式等场景下忽略 */
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      if (typeof data.participant === 'string') state.participant = data.participant;
      if (data.stroop && Array.isArray(data.stroop.trials)) {
        state.stroop.trials = data.stroop.trials;
        state.stroop.runId = Number(data.stroop.runId) || 0;
      }
      if (data.change && Array.isArray(data.change.trials)) {
        state.change.trials = data.change.trials;
        state.change.runId = Number(data.change.runId) || 0;
      }
      if (data.uploads && typeof data.uploads === 'object') {
        state.uploads = {
          at: typeof data.uploads.at === 'string' ? data.uploads.at : '',
          runs: data.uploads.runs && typeof data.uploads.runs === 'object' ? data.uploads.runs : {},
          results: Array.isArray(data.uploads.results) ? data.uploads.results : []
        };
      }
    } catch (err) {
      /* 数据损坏时从空白开始 */
    }
  }

  function reset() {
    state.stroop = { trials: [], runId: 0 };
    state.change = { trials: [], runId: 0 };
    state.uploads = { at: '', runs: {}, results: [] };
    save();
  }

  /* ---------------- 路由 ---------------- */

  function applyView(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (view) {
      view.classList.toggle('active', view.id === 'view-' + name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.nav-btn'), function (btn) {
      btn.classList.toggle('is-active', btn.dataset.view === name);
    });
    window.scrollTo(0, 0);
  }

  function go(name) {
    if (VIEWS.indexOf(name) === -1) name = 'home';
    if (name === current) return;
    var from = current;
    leaveHooks.forEach(function (fn) { fn(from, name); });
    current = name;
    applyView(name);
    enterHooks.forEach(function (fn) { fn(name, from); });
  }

  function onHashChange() {
    go((location.hash || '#home').replace('#', ''));
  }

  /* ---------------- 参与者与全屏舞台 ---------------- */

  function bindParticipantInputs() {
    pidInputs = Array.prototype.slice.call(document.querySelectorAll('[data-pid]'));
    pidInputs.forEach(function (input) {
      input.value = state.participant;
      input.addEventListener('input', function () {
        state.participant = input.value.trim();
        pidInputs.forEach(function (other) {
          if (other !== input) other.value = state.participant;
        });
        input.classList.remove('is-invalid');
        var err = document.getElementById(input.id + '-error');
        if (err) err.hidden = true;
        save();
      });
    });
  }

  function requireParticipant(inputId) {
    if (state.participant) return true;
    var input = document.getElementById(inputId);
    var err = document.getElementById(inputId + '-error');
    if (input) {
      input.classList.add('is-invalid');
      input.focus();
      if (input.scrollIntoView) input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    if (err) err.hidden = false;
    return false;
  }

  function openOverlay(node) {
    if (!node) return;
    node.hidden = false;
    document.body.classList.add('is-overlay');
  }

  function closeOverlay(node) {
    if (node) node.hidden = true;
    document.body.classList.remove('is-overlay');
  }

  /* ---------------- 首页状态 ---------------- */

  function msText(value) {
    return (typeof value === 'number' && isFinite(value)) ? Math.round(value) + ' ms' : '—';
  }

  function refreshHome() {
    var wrap = document.getElementById('home-status');
    if (!wrap) return;
    var chips = [];

    var stroop = global.Lab.analysis.stroop(state.stroop.trials);
    if (stroop) {
      var parts = ['原版 ' + msText(stroop.original.effect)];
      if (stroop.separated) parts.push('空间分离 ' + msText(stroop.separated.effect));
      chips.push('<span class="chip chip--done">Stroop 已完成 · 干扰效应 ' + parts.join(' / ') + '</span>');
    } else {
      chips.push('<span class="chip">Stroop 未完成</span>');
    }

    var change = global.Lab.analysis.change(state.change.trials);
    if (change) {
      chips.push('<span class="chip chip--done">变化盲 已完成 · 觉察 ' + change.hits + '/' +
        change.n + '</span>');
    } else {
      chips.push('<span class="chip">变化盲 未完成</span>');
    }

    if (global.Lab.submit && (state.stroop.trials.length || state.change.trials.length)) {
      chips.push(global.Lab.submit.isUploaded()
        ? '<span class="chip chip--done">数据已上传</span>'
        : '<span class="chip">数据待上传</span>');
    }

    wrap.innerHTML = chips.join('');
  }

  /* ---------------- 工具函数 ---------------- */

  function mean(arr) {
    if (!arr || !arr.length) return 0;
    var sum = 0;
    for (var i = 0; i < arr.length; i++) sum += arr[i];
    return sum / arr.length;
  }

  function sd(arr) {
    if (!arr || arr.length < 2) return 0;
    var m = mean(arr);
    var acc = 0;
    for (var i = 0; i < arr.length; i++) acc += (arr[i] - m) * (arr[i] - m);
    return Math.sqrt(acc / (arr.length - 1));
  }

  function fmt(num, digits) {
    if (typeof num !== 'number' || !isFinite(num)) return '—';
    return num.toFixed(digits == null ? 0 : digits);
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    load();
    bindParticipantInputs();

    Array.prototype.forEach.call(document.querySelectorAll('.nav-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.dataset.view;
        if (location.hash === '#' + name) onHashChange();
        else location.hash = name;
      });
    });

    window.addEventListener('hashchange', onHashChange);

    onEnter(function (name) {
      if (name === 'home') refreshHome();
    });
  }

  function onEnter(fn) { enterHooks.push(fn); }
  function onLeave(fn) { leaveHooks.push(fn); }

  global.Lab = {
    state: state,
    save: save,
    reset: reset,
    go: go,
    mean: mean,
    sd: sd,
    fmt: fmt,
    shuffle: shuffle,
    pick: pick,
    escapeHtml: escapeHtml,
    onEnter: onEnter,
    onLeave: onLeave,
    refreshHome: refreshHome,
    requireParticipant: requireParticipant,
    openOverlay: openOverlay,
    closeOverlay: closeOverlay,
    getView: function () { return current; }
  };

  document.addEventListener('DOMContentLoaded', init);

  // 等所有模块注册好钩子后再进入首个视图
  window.addEventListener('load', function () {
    current = null;
    onHashChange();
  });
})(window);
