/* ============================================================
   Stroop 色词任务：原版 vs 空间分离版（顺序随机平衡）
   ============================================================ */
(function (global) {
  'use strict';

  var Lab = global.Lab;

  var COLORS = [
    { id: 'red', word: '红', hex: '#ff4d4d', code: 'KeyD', key: 'D' },
    { id: 'green', word: '绿', hex: '#33cc66', code: 'KeyF', key: 'F' },
    { id: 'blue', word: '蓝', hex: '#4d8dff', code: 'KeyJ', key: 'J' },
    { id: 'yellow', word: '黄', hex: '#ffd633', code: 'KeyK', key: 'K' }
  ];

  var VARIANT = {
    original: { name: '原版', hint: '按【字】的颜色作答' },
    separated: { name: '空间分离版', hint: '按【色块】的颜色作答' }
  };

  var PRACTICE_N = 8;      // 练习试次（每色 1 次一致 + 1 次不一致）
  var BLOCK_N = 24;        // 每段正式试次（一致 12 / 不一致 12）
  var FIXATION_MS = 500;
  var MAX_RT = 2500;
  var FEEDBACK_MS = 500;
  var PRACTICE_INTRO_MS = 1800;
  var BLOCK_INTRO_MS = 2400;

  var el = {};
  var blocks = [];
  var blockIdx = 0;
  var trialIdx = 0;
  var phase = 'idle';          // idle | running | done
  var awaiting = false;
  var pendingPresent = false;
  var presentToken = 0;
  var t0 = 0;
  var timers = [];
  var records = [];

  /* ---------------- 工具 ---------------- */

  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function colorById(id) {
    for (var i = 0; i < COLORS.length; i++) {
      if (COLORS[i].id === id) return COLORS[i];
    }
    return null;
  }

  function setMsg(text, color) {
    el.msg.textContent = text || '';
    el.msg.style.color = color || '#ffd54a';
  }

  function signedValue(value) {
    if (typeof value !== 'number' || !isFinite(value)) return '—';
    return (value > 0 ? '+' : '') + Math.round(value);
  }

  function stat(label, value, unit) {
    return '<div class="stat"><span class="stat-label">' + label + '</span><strong>' +
      value + '</strong><em>' + unit + '</em></div>';
  }

  /* ---------------- 试次生成（条件平衡） ---------------- */

  function buildBlock(variant, congruentCount) {
    var inks = [];
    var perColor = congruentCount / COLORS.length;

    for (var c = 0; c < COLORS.length; c++) {
      for (var k = 0; k < perColor; k++) inks.push(COLORS[c]);
    }

    var list = [];
    inks.forEach(function (ink) {
      list.push({ ink: ink, word: ink, congruent: true, variant: variant });
      var others = COLORS.filter(function (o) { return o.id !== ink.id; });
      list.push({ ink: ink, word: Lab.pick(others), congruent: false, variant: variant });
    });
    return Lab.shuffle(list);
  }

  /* ---------------- 流程 ---------------- */

  function start() {
    if (!Lab.requireParticipant('stroop-pid')) return;

    clearTimers();
    records = [];
    pendingPresent = false;
    presentToken += 1;

    var order = Math.random() < 0.5 ? ['original', 'separated'] : ['separated', 'original'];
    blocks = [
      { kind: 'practice', variant: 'original', trials: buildBlock('original', PRACTICE_N / 2) },
      { kind: 'main', variant: order[0], trials: buildBlock(order[0], BLOCK_N / 2) },
      { kind: 'main', variant: order[1], trials: buildBlock(order[1], BLOCK_N / 2) }
    ];

    blockIdx = 0;
    trialIdx = 0;
    phase = 'running';

    el.intro.hidden = true;
    el.done.hidden = true;
    Lab.openOverlay(el.run);
    startBlock();
  }

  function startBlock() {
    var block = blocks[blockIdx];
    trialIdx = 0;
    awaiting = false;
    pendingPresent = false;
    presentToken += 1;

    el.word.textContent = '';
    el.word.style.opacity = '1';
    el.patch.style.visibility = 'hidden';

    var label = block.kind === 'practice'
      ? '练习'
      : '第 ' + blockIdx + ' 段 · ' + VARIANT[block.variant].name;
    el.block.textContent = label;
    el.hint.textContent = VARIANT[block.variant].hint;

    setMsg(block.kind === 'practice'
      ? '练习：' + VARIANT[block.variant].hint
      : label + '　' + VARIANT[block.variant].hint);

    updateHud();
    later(block.kind === 'practice' ? PRACTICE_INTRO_MS : BLOCK_INTRO_MS, function () {
      if (phase !== 'running') return;
      setMsg('');
      runTrial();
    });
  }

  function runTrial() {
    if (phase !== 'running') return;
    var block = blocks[blockIdx];
    if (!block || trialIdx >= block.trials.length) return;

    awaiting = false;
    pendingPresent = false;
    setMsg('');
    el.word.style.opacity = '1';
    el.word.textContent = '+';
    el.word.style.color = '#ffffff';
    el.word.style.fontSize = '58px';
    el.patch.style.visibility = 'hidden';

    later(FIXATION_MS, present);
  }

  function present() {
    if (phase !== 'running') return;
    var tr = blocks[blockIdx].trials[trialIdx];

    el.word.textContent = tr.word.word;
    el.word.style.fontSize = '';
    if (tr.variant === 'separated') {
      el.word.style.color = '#9aa3b2';
      el.patch.style.background = tr.ink.hex;
      el.patch.style.visibility = 'visible';
    } else {
      el.word.style.color = tr.ink.hex;
      el.patch.style.visibility = 'hidden';
    }

    // 等浏览器真正把刺激画出来，再开始计时
    pendingPresent = true;
    var token = ++presentToken;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!pendingPresent || token !== presentToken || phase !== 'running') return;
        pendingPresent = false;
        t0 = performance.now();
        awaiting = true;
        later(MAX_RT, function () {
          if (awaiting) respond(null);
        });
      });
    });
  }

  function respond(colorId) {
    if (phase !== 'running' || !awaiting) return;
    awaiting = false;

    var rt = performance.now() - t0;
    var block = blocks[blockIdx];
    var tr = block.trials[trialIdx];
    var timeout = colorId === null;
    var correct = !timeout && colorId === tr.ink.id;
    var answered = colorById(colorId);

    records.push({
      index: records.length,
      block: block.kind,
      variant: tr.variant,
      trial: trialIdx + 1,
      word: tr.word.word,
      ink: tr.ink.word,
      condition: tr.congruent ? 'congruent' : 'incongruent',
      response: timeout ? '未反应' : answered.word,
      correct: correct,
      timeout: timeout,
      rt: Math.round(timeout ? MAX_RT : rt)
    });

    el.word.style.opacity = '0';
    if (timeout) {
      setMsg('太慢了', '#ffd54a');
    } else if (!correct) {
      setMsg('✗', '#ff6b6b');
    }
    updateHud();

    later(FEEDBACK_MS, function () {
      setMsg('');
      el.word.style.opacity = '1';
      advance();
    });
  }

  function advance() {
    var block = blocks[blockIdx];
    trialIdx += 1;

    if (trialIdx < block.trials.length) {
      updateHud();
      runTrial();
      return;
    }

    blockIdx += 1;
    if (blockIdx >= blocks.length) {
      finish();
      return;
    }
    updateHud();
    startBlock();
  }

  function finish() {
    phase = 'done';
    clearTimers();
    pendingPresent = false;
    presentToken += 1;

    Lab.state.stroop = { trials: records.slice(), runId: Date.now() };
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
    awaiting = false;
    pendingPresent = false;
    presentToken += 1;

    Lab.closeOverlay(el.run);
    el.done.hidden = true;
    el.intro.hidden = false;
  }

  function requestExit() {
    if (phase !== 'running') return;
    if (!confirm('退出会丢弃本次未完成的数据，确定退出吗？')) return;
    stop();
  }

  /* ---------------- 界面 ---------------- */

  function updateHud() {
    var block = blocks[blockIdx];
    if (!block) return;

    var done = Math.min(trialIdx + 1, block.trials.length) + '/' + block.trials.length;
    el.progress.textContent = block.kind === 'practice' ? '练习 ' + done : '第 ' + blockIdx + ' 段 ' + done;

    var main = records.filter(function (r) { return r.block === 'main'; });
    if (main.length) {
      var acc = main.filter(function (r) { return r.correct; }).length / main.length;
      el.accuracy.textContent = '正确率 ' + Math.round(acc * 100) + '%';
    } else {
      el.accuracy.textContent = '正确率 —';
    }
  }

  function renderSummary() {
    var s = Lab.analysis.stroop(records);
    if (!s) { el.summary.innerHTML = ''; el.doneNote.textContent = ''; return; }

    el.summary.innerHTML =
      stat('原版干扰效应', signedValue(s.original ? s.original.effect : NaN), 'ms') +
      stat('空间分离干扰效应', signedValue(s.separated ? s.separated.effect : NaN), 'ms') +
      stat('差值（分离 − 原版）', signedValue(s.diff), 'ms') +
      stat('总正确率', Lab.fmt(s.accuracy * 100, 0), '%');

    el.doneNote.textContent = conclusion(s);
  }

  function conclusion(s) {
    if (!s.separated) {
      return '本次只完成了原版段，暂时无法比较两种格式的干扰效应。';
    }
    if (!isFinite(s.original.effect) || !isFinite(s.separated.effect) || !isFinite(s.diff)) {
      return '有效试次不足，暂时无法比较两种格式的干扰效应。';
    }
    if (s.diff < -10) {
      return '结果符合预测：空间分离版的干扰效应比原版小约 ' + Math.round(Math.abs(s.diff)) +
        ' 毫秒，说明颜色离开字身后，字义的干扰明显减弱。';
    }
    if (s.diff > 10) {
      return '结果与预测相反：空间分离版的干扰效应比原版大约 ' + Math.round(s.diff) +
        ' 毫秒。单次测量噪声较大，也可能与练习或策略差异有关。';
    }
    return '两种格式的干扰效应几乎相同（相差约 ' + Math.round(Math.abs(s.diff)) +
      ' 毫秒），本次未观察到空间分离带来的减弱。';
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    el.intro = document.getElementById('stroop-intro');
    el.run = document.getElementById('stroop-run');
    el.done = document.getElementById('stroop-done');
    el.block = document.getElementById('stroop-block');
    el.progress = document.getElementById('stroop-progress');
    el.accuracy = document.getElementById('stroop-accuracy');
    el.msg = document.getElementById('stroop-msg');
    el.word = document.getElementById('stroop-word');
    el.patch = document.getElementById('stroop-patch');
    el.hint = document.getElementById('stroop-hint');
    el.summary = document.getElementById('stroop-summary');
    el.doneNote = document.getElementById('stroop-done-note');

    document.getElementById('stroop-start').addEventListener('click', start);
    document.getElementById('stroop-exit').addEventListener('click', requestExit);

    Array.prototype.forEach.call(document.querySelectorAll('#stroop-legend .legend-key'), function (btn) {
      btn.addEventListener('click', function () {
        if (phase === 'running' && awaiting) respond(btn.dataset.color);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (phase !== 'running') return;
      if (e.key === 'Escape') {
        requestExit();
        return;
      }
      if (!awaiting || e.metaKey || e.ctrlKey || e.altKey) return;

      for (var i = 0; i < COLORS.length; i++) {
        if (COLORS[i].code === e.code || e.key === String(i + 1)) {
          e.preventDefault();
          respond(COLORS[i].id);
          return;
        }
      }
    });

    Lab.onLeave(function (from) {
      if (from === 'stroop' && phase === 'running') stop();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  global.StroopTask = { start: start, stop: stop };
})(window);
