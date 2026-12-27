/* ============================================================
   结果统计、图表与数据导出
   ============================================================ */
(function (global) {
  'use strict';

  var Lab = global.Lab;
  var el = {};

  var VARIANT_NAME = {
    original: '原版（字带颜色）',
    separated: '空间分离版'
  };

  /* ---------------- 格式化 ---------------- */

  function msText(value) {
    return (typeof value === 'number' && isFinite(value)) ? Math.round(value) + ' ms' : '—';
  }

  function signedValue(value) {
    return (typeof value === 'number' && isFinite(value))
      ? (value > 0 ? '+' : '') + Math.round(value)
      : '—';
  }

  function pct(value) {
    return (typeof value === 'number' && isFinite(value)) ? Math.round(value * 100) + '%' : '—';
  }

  function stat(label, value, unit) {
    return '<div class="stat"><span class="stat-label">' + label + '</span><strong>' +
      value + '</strong><em>' + unit + '</em></div>';
  }

  function barRows(items) {
    var max = 0;
    items.forEach(function (it) { if (it.value > max) max = it.value; });
    if (!max) max = 1;

    return '<div class="chart">' + items.map(function (it) {
      var width = it.pct != null ? it.pct : Math.max(2, (it.value / max) * 100);
      return '<div class="chart-row">' +
        '<span class="chart-label">' + it.label + '</span>' +
        '<span class="chart-track"><span class="chart-bar" style="width:' + width +
          '%;background:' + (it.color || 'var(--accent)') + '"></span></span>' +
        '<span class="chart-value">' + it.text + '</span>' +
        '</div>';
    }).join('') + '</div>';
  }

  /* ---------------- Stroop ---------------- */

  function stroopConclusion(s) {
    if (!s.separated) {
      return '本次只完成了原版段，无法比较两种格式的干扰效应。';
    }
    if (!isFinite(s.diff)) {
      return '有效试次不足，暂时无法比较两种格式的干扰效应。';
    }
    if (s.diff < -10) {
      return '结果<strong>支持预测</strong>：空间分离版的干扰效应比原版小约 ' +
        Math.round(Math.abs(s.diff)) + ' 毫秒。颜色离开字身后，阅读习惯对颜色判断的干扰减弱。';
    }
    if (s.diff > 10) {
      return '结果<strong>与预测相反</strong>：空间分离版的干扰效应比原版大约 ' + Math.round(s.diff) +
        ' 毫秒。单次测量的噪声较大，也可能与练习顺序或策略差异有关。';
    }
    return '两种格式的干扰效应几乎相同（相差约 ' + Math.round(Math.abs(s.diff)) +
      ' 毫秒），本次<strong>未观察到</strong>空间分离带来的减弱。';
  }

  function renderStroop() {
    var s = Lab.analysis.stroop(Lab.state.stroop.trials);
    if (!s) { el.stroopPanel.hidden = true; return; }
    el.stroopPanel.hidden = false;

    var rows = s.variants.map(function (v) {
      return '<tr>' +
        '<td>' + VARIANT_NAME[v.key] + '</td>' +
        '<td>' + msText(v.congruent) + '</td>' +
        '<td>' + msText(v.incongruent) + '</td>' +
        '<td><strong>' + signedValue(v.effect) + (isFinite(v.effect) ? ' ms' : '') + '</strong></td>' +
        '<td>' + pct(v.accuracy) + '</td>' +
        '<td>' + v.n + '</td>' +
        '</tr>';
    }).join('');

    var bars = [];
    s.variants.forEach(function (v) {
      var prefix = v.key === 'separated' ? '分离' : '原版';
      bars.push({ label: prefix + ' · 一致', value: v.congruent, text: msText(v.congruent), color: '#12a594' });
      bars.push({ label: prefix + ' · 不一致', value: v.incongruent, text: msText(v.incongruent), color: '#e5484d' });
    });

    var countText = s.variants.map(function (v) {
      return VARIANT_NAME[v.key] + ' ' + v.n + ' 试次（一致 ' + v.nCongruent + ' / 不一致 ' + v.nIncongruent + '）';
    }).join('；');

    el.stroopPanel.innerHTML =
      '<div class="results-head">' +
        '<p class="eyebrow">范式一 · Stroop</p>' +
        '<p class="hint">正式试次 ' + s.n + ' 个</p>' +
      '</div>' +
      '<h2>冲突解决与空间分离</h2>' +
      '<div class="summary-grid">' +
        stat('原版干扰效应', signedValue(s.original ? s.original.effect : NaN), 'ms') +
        stat('空间分离干扰效应', signedValue(s.separated ? s.separated.effect : NaN), 'ms') +
        stat('差值（分离 − 原版）', signedValue(s.diff), 'ms') +
        stat('总正确率', pct(s.accuracy), '%') +
      '</div>' +
      '<div class="table-wrap">' +
        '<table class="data-table">' +
          '<thead><tr><th>条件</th><th>一致</th><th>不一致</th><th>干扰效应</th><th>正确率</th><th>试次</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>' +
      barRows(bars) +
      '<p class="note">' + stroopConclusion(s) +
        '　干扰效应 = 不一致 − 一致，仅统计正确且非极端值的试次。</p>' +
      '<p class="hint" style="margin-top:10px">' + countText +
        '。这里的平均值来自你一个人，单次测量波动较大；要检验效应，需要看多名被试的平均。</p>';
  }

  /* ---------------- 变化盲 ---------------- */

  function renderChange() {
    var c = Lab.analysis.change(Lab.state.change.trials);
    if (!c) { el.changePanel.hidden = true; return; }
    el.changePanel.hidden = false;

    var items = c.trials.map(function (t, i) {
      if (t.hit) {
        return {
          label: '场景 ' + (i + 1),
          value: t.detectSec,
          text: Lab.fmt(t.detectSec, 1) + ' s',
          color: '#4f46e5'
        };
      }
      return {
        label: '场景 ' + (i + 1),
        value: 0,
        pct: 100,
        text: '未觉察',
        color: '#d92d36'
      };
    });

    el.changePanel.innerHTML =
      '<div class="results-head">' +
        '<p class="eyebrow">范式二 · 变化盲</p>' +
        '<p class="hint">场景 ' + c.n + ' 个</p>' +
      '</div>' +
      '<h2>视觉觉察与注意分配</h2>' +
      '<div class="summary-grid">' +
        stat('觉察命中', c.hits + '/' + c.n, '') +
        stat('平均觉察时间', Lab.fmt(c.meanDetect, 1), 's') +
        stat('命中率', pct(c.n ? c.hits / c.n : NaN), '%') +
        stat('误点总次数', String(c.misses), '次') +
      '</div>' +
      barRows(items) +
      '<p class="note">变化盲是正常的知觉现象：当变化发生在未被注意的位置，即使画面反复闪烁，我们也可能长时间看不到。' +
        (c.hits < c.n ? '本次有 ' + (c.n - c.hits) + ' 个场景在时限内没有被觉察。' : '') +
        '平均觉察时间越短，说明你在该场景中的注意覆盖越有效。</p>';
  }

  /* ---------------- 渲染入口 ---------------- */

  function render() {
    var hasStroop = Lab.state.stroop.trials.length > 0;
    var hasChange = Lab.state.change.trials.length > 0;

    el.empty.hidden = hasStroop || hasChange;
    el.content.hidden = !(hasStroop || hasChange);

    if (el.empty.hidden) {
      renderStroop();
      renderChange();
    }
    if (Lab.submit) Lab.submit.renderStatus();
  }

  /* ---------------- 导出 ---------------- */

  function download(text, filename) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 0);
  }

  function csvCell(value) {
    var s = value == null ? '' : String(value);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv() {
    var rows = [[
      'task', 'block', 'variant', 'trial', 'condition', 'stimulus',
      'response', 'correct', 'rt_ms', 'detect_s', 'misses'
    ]];

    Lab.state.stroop.trials.forEach(function (t) {
      rows.push([
        'stroop', t.block, t.variant || 'original', t.trial, t.condition,
        '词:' + t.word + '/色:' + t.ink,
        t.response, t.correct ? 1 : 0, t.rt, '', ''
      ]);
    });

    Lab.state.change.trials.forEach(function (t) {
      rows.push([
        'change', 'main', '', t.index, t.changeType, '',
        t.hit ? 'hit' : 'miss', t.hit ? 1 : 0, '', t.detectSec, t.misses
      ]);
    });

    var csv = rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');

    var code = (Lab.state.participant || 'anonymous').replace(/[^\w\-]+/g, '_');
    var d = new Date();
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
      pad(d.getHours()) + pad(d.getMinutes());

    download('\uFEFF' + csv, 'attention-lab_' + code + '_' + stamp + '.csv');
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  /* ---------------- 初始化 ---------------- */

  function init() {
    el.empty = document.getElementById('results-empty');
    el.content = document.getElementById('results-content');
    el.stroopPanel = document.getElementById('results-stroop');
    el.changePanel = document.getElementById('results-change');

    document.getElementById('export-csv').addEventListener('click', exportCsv);

    document.getElementById('reset-data').addEventListener('click', function () {
      if (!confirm('确定清空本机保存的全部实验数据吗？此操作不可撤销。')) return;
      Lab.reset();
      render();
      Lab.refreshHome();
      if (Lab.submit) Lab.submit.initStatus();
    });

    Lab.onEnter(function (name) {
      if (name === 'results') render();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  global.ResultsView = { render: render, exportCsv: exportCsv };
})(window);
