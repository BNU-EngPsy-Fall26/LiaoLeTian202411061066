/* ============================================================
   变化盲任务（闪烁范式 / flicker paradigm）
   ============================================================ */
(function (global) {
  'use strict';

  var Lab = global.Lab;

  var PALETTE = ['#e5484d', '#3e63dd', '#12a594', '#f5a623', '#8e4ec6', '#e93d82', '#5f6572'];
  var SHAPES = ['circle', 'square', 'triangle', 'diamond', 'ring'];
  var TYPE_LABEL = { color: '颜色', shape: '形状', size: '大小', position: '位置' };

  var TOTAL_TRIALS = 4;
  var READY_MS = 800;
  var SCENE_MS = 620;
  var BLANK_MS = 220;
  var REVEAL_MS = 1200;
  var MAX_MS = 45000;

  var el = {};
  var ctx = null;
  var W = 0;
  var H = 0;
  var bgColor = '#f7f8fa';

  var sceneA = [];
  var sceneB = [];
  var target = null;
  var lastFrame = 'blank';

  var phase = 'idle';    // idle | ready | flicker | reveal | done
  var trialIndex = 0;
  var records = [];
  var trialStart = 0;
  var cycles = 0;
  var misses = 0;
  var marks = [];
  var timers = [];

  /* ---------------- 工具 ---------------- */

  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function stat(label, value, unit) {
    return '<div class="stat"><span class="stat-label">' + label + '</span><strong>' +
      value + '</strong><em>' + unit + '</em></div>';
  }

  /* ---------------- 画布 ---------------- */

  function resize() {
    if (!el.canvas) return;

    W = Math.max(280, Math.min(1080, Math.round(window.innerWidth * 0.92)));
    var maxHeight = Math.max(240, window.innerHeight - 230);
    H = Math.round(Math.min(W * 0.58, maxHeight));

    var dpr = window.devicePixelRatio || 1;
    el.canvas.style.width = W + 'px';
    el.canvas.style.height = H + 'px';
    el.canvas.width = Math.round(W * dpr);
    el.canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }

  function redraw() {
    if (!W || !H) return;
    if (phase === 'reveal') { revealChange(); return; }
    if (phase === 'flicker') { drawScene(lastFrame); return; }
    drawReady();
  }

  function paintBackground() {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);
  }

  function drawReady() {
    paintBackground();
    ctx.fillStyle = '#a8b0bd';
    ctx.font = '300 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', W / 2, H / 2);
    ctx.textAlign = 'start';
  }

  function drawObject(o) {
    var x = o.x * W;
    var y = o.y * H;
    var s = o.s * H;

    ctx.fillStyle = o.color;
    ctx.strokeStyle = o.color;
    ctx.lineWidth = Math.max(2, s * 0.18);

    if (o.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(x, y, s / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.shape === 'square') {
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    } else if (o.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.56);
      ctx.lineTo(x + s * 0.52, y + s * 0.42);
      ctx.lineTo(x - s * 0.52, y + s * 0.42);
      ctx.closePath();
      ctx.fill();
    } else if (o.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.56);
      ctx.lineTo(x + s * 0.5, y);
      ctx.lineTo(x, y + s * 0.56);
      ctx.lineTo(x - s * 0.5, y);
      ctx.closePath();
      ctx.fill();
    } else if (o.shape === 'ring') {
      ctx.beginPath();
      ctx.arc(x, y, s * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMarks() {
    var now = performance.now();
    marks = marks.filter(function (m) { return m.until > now; });
    marks.forEach(function (m) {
      ctx.strokeStyle = 'rgba(217, 45, 54, .85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(m.x - 6, m.y - 6);
      ctx.lineTo(m.x + 6, m.y + 6);
      ctx.moveTo(m.x + 6, m.y - 6);
      ctx.lineTo(m.x - 6, m.y + 6);
      ctx.stroke();
    });
  }

  function drawScene(kind) {
    lastFrame = kind;
    paintBackground();
    if (kind === 'A') {
      sceneA.forEach(drawObject);
    } else if (kind === 'B') {
      sceneB.forEach(drawObject);
    }
    drawMarks();
  }

  /* ---------------- 场景生成 ---------------- */

  function buildScene() {
    var cols = W >= 760 ? 6 : 5;
    var rows = 3;
    var mx = 0.07;
    var my = 0.11;
    var cw = (1 - 2 * mx) / cols;
    var ch = (1 - 2 * my) / rows;
    var objs = [];

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        objs.push({
          x: mx + cw * (c + 0.5) + (Math.random() - 0.5) * cw * 0.24,
          y: my + ch * (r + 0.5) + (Math.random() - 0.5) * ch * 0.22,
          s: 0.072 + Math.random() * 0.018,
          shape: Lab.pick(SHAPES),
          color: Lab.pick(PALETTE)
        });
      }
    }
    return objs;
  }

  function applyChange(obj, type) {
    if (type === 'color') {
      var colors = PALETTE.filter(function (c) { return c !== obj.color; });
      obj.color = Lab.pick(colors);
    } else if (type === 'shape') {
      var shapes = SHAPES.filter(function (s) { return s !== obj.shape; });
      obj.shape = Lab.pick(shapes);
    } else if (type === 'size') {
      obj.s = obj.s * (Math.random() < 0.5 ? 0.58 : 1.6);
    } else if (type === 'position') {
      var dx = Math.random() < 0.5 ? -0.052 : 0.052;
      obj.x = Math.min(0.96, Math.max(0.04, obj.x + dx));
    }
  }

  /* ---------------- 试次流程 ---------------- */

  function startRun() {
    if (!Lab.requireParticipant('change-pid')) return;

    clearTimers();
    records = [];
    trialIndex = 0;
    marks = [];
    el.intro.hidden = true;
    el.done.hidden = true;
    Lab.openOverlay(el.run);
    phase = 'ready';
    resize();
    beginTrial();
  }

  function beginTrial() {
    clearTimers();
    if (trialIndex >= TOTAL_TRIALS) { finishRun(); return; }

    marks = [];
    phase = 'ready';
    el.progress.textContent = '场景 ' + (trialIndex + 1) + ' / ' + TOTAL_TRIALS;
    el.hint.textContent = '准备…';

    var base = buildScene();
    sceneA = base;
    sceneB = base.map(function (o) { return Object.assign({}, o); });

    var ti = Math.floor(Math.random() * base.length);
    var type = Lab.pick(['color', 'shape', 'size', 'position']);
    target = { index: ti, type: type };
    applyChange(sceneB[ti], type);

    drawReady();
    updateHud();
    later(READY_MS, beginFlicker);
  }

  function beginFlicker() {
    phase = 'flicker';
    cycles = 0;
    misses = 0;
    tickCounter = 0;
    trialStart = performance.now();
    el.hint.textContent = '找到变化后，点击它出现的位置';
    loop();
    later(MAX_MS, function () {
      if (phase === 'flicker') finishTrial(false, MAX_MS / 1000);
    });
  }

  function loop() {
    if (phase !== 'flicker') return;
    var slot = tickSlot();
    if (slot === 0) {
      cycles += 1;
      drawScene('A');
    } else if (slot === 2) {
      drawScene('B');
    } else {
      drawScene('blank');
    }
    later(slot === 0 || slot === 2 ? SCENE_MS : BLANK_MS, loop);
  }

  var tickCounter = 0;
  function tickSlot() {
    var slot = tickCounter % 4;
    tickCounter += 1;
    return slot;
  }

  function onCanvasClick(e) {
    if (phase !== 'flicker') return;
    var rect = el.canvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;

    var a = sceneA[target.index];
    var b = sceneB[target.index];
    var radius = Math.max(26, b.s * H * 0.95);
    var dB = Math.hypot(x - b.x * W, y - b.y * H);
    var dA = Math.hypot(x - a.x * W, y - a.y * H);

    if (Math.min(dA, dB) <= radius) {
      finishTrial(true, (performance.now() - trialStart) / 1000);
    } else {
      misses += 1;
      marks.push({ x: x, y: y, until: performance.now() + 900 });
      updateHud();
      drawScene(lastFrame);
    }
  }

  function finishTrial(hit, detectSec) {
    if (phase !== 'flicker') return;
    clearTimers();
    phase = 'reveal';

    records.push({
      index: trialIndex + 1,
      changeType: target.type,
      hit: hit,
      detectSec: Math.round(detectSec * 100) / 100,
      cycles: cycles,
      misses: misses
    });

    el.hint.textContent = hit
      ? '找到了：' + TYPE_LABEL[target.type] + '发生变化'
      : '变化出现在虚线圈出的位置';
    updateHud();
    revealChange();

    trialIndex += 1;
    later(REVEAL_MS, beginTrial);
  }

  function revealChange() {
    if (!target) return;
    drawScene('B');
    var a = sceneA[target.index];
    var b = sceneB[target.index];
    ctx.save();
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ring(a.x * W, a.y * H, Math.max(22, a.s * H * 0.95));
    ctx.strokeStyle = 'rgba(79, 70, 229, .45)';
    ring(b.x * W, b.y * H, Math.max(22, b.s * H * 0.95));
    ctx.restore();
  }

  function ring(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function giveUp() {
    if (phase !== 'flicker') return;
    finishTrial(false, (performance.now() - trialStart) / 1000);
  }

  function finishRun() {
    phase = 'done';
    clearTimers();
    Lab.state.change = { trials: records.slice(), runId: Date.now() };
    Lab.save();
    Lab.closeOverlay(el.run);
    el.done.hidden = false;
    renderSummary();
    Lab.refreshHome();
    if (Lab.submit) Lab.submit.afterTaskFinished();
  }

  function stop() {
    clearTimers();
    phase = 'idle';
    marks = [];
    Lab.closeOverlay(el.run);
    el.done.hidden = true;
    el.intro.hidden = false;
  }

  function requestExit() {
    if (phase !== 'ready' && phase !== 'flicker' && phase !== 'reveal') return;
    if (!confirm('退出会丢弃本次未完成的数据，确定退出吗？')) return;
    stop();
  }

  /* ---------------- 界面 ---------------- */

  function updateHud() {
    el.progress.textContent = '场景 ' + Math.min(trialIndex + 1, TOTAL_TRIALS) + ' / ' + TOTAL_TRIALS;
    var done = records.length;
    var hits = records.filter(function (r) { return r.hit; }).length;
    var totalMiss = records.reduce(function (sum, r) { return sum + r.misses; }, 0);
    el.stats.textContent = '已完成 ' + done + ' · 觉察 ' + hits + ' · 误点 ' + totalMiss;
  }

  function renderSummary() {
    var s = Lab.analysis.change(records);
    if (!s) { el.summary.innerHTML = ''; return; }
    el.summary.innerHTML =
      stat('觉察命中', s.hits + '/' + s.n, '') +
      stat('平均觉察时间', Lab.fmt(s.meanDetect, 1), 's') +
      stat('总误点次数', String(s.misses), '次');
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    el.intro = document.getElementById('change-intro');
    el.run = document.getElementById('change-run');
    el.done = document.getElementById('change-done');
    el.frame = document.getElementById('change-frame');
    el.canvas = document.getElementById('change-canvas');
    el.progress = document.getElementById('change-progress');
    el.stats = document.getElementById('change-stats');
    el.hint = document.getElementById('change-hint');
    el.summary = document.getElementById('change-summary');

    ctx = el.canvas.getContext('2d');

    document.getElementById('change-start').addEventListener('click', startRun);
    document.getElementById('change-giveup').addEventListener('click', giveUp);
    document.getElementById('change-exit').addEventListener('click', requestExit);
    el.canvas.addEventListener('pointerdown', onCanvasClick);

    document.addEventListener('keydown', function (e) {
      if (phase === 'flicker' && e.key === 'Escape') requestExit();
      if (phase === 'ready' && e.key === 'Escape') requestExit();
    });

    window.addEventListener('resize', function () {
      if (phase === 'ready' || phase === 'flicker' || phase === 'reveal') resize();
    });

    Lab.onLeave(function (from) {
      if (from === 'change' && phase !== 'idle' && phase !== 'done') stop();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  global.ChangeTask = { start: startRun, stop: stop };
})(window);
