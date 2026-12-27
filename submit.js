/* ============================================================
   数据提交：把完成的实验数据上传到课程注意实验室
   ============================================================ */
(function (global) {
  'use strict';

  var Lab = global.Lab;
  var params = new URLSearchParams(location.search);

  // 项目码见课程项目页；也可用 ?project=XXXXXX 覆盖
  var PROJECT = params.get('project') || '7TDVBB';
  // 注意实验室收数服务；也可用 ?lab=http://127.0.0.1:8000 覆盖（本地调试用）
  var LAB = (params.get('lab') || 'https://attention-lab-production.up.railway.app').replace(/\/$/, '');

  var busy = false;
  var lastStatus = { text: '尚未上传', kind: 'idle' };

  /* ---------------- 数据打包 ---------------- */

  function stroopTrials(list) {
    return list.map(function (t) {
      return {
        cond: t.condition,
        ink: t.ink,
        word: t.word,
        rt: t.rt,
        correct: t.correct ? 1 : 0
      };
    });
  }

  function changeTrials(list) {
    return list.map(function (t) {
      return {
        cond: t.changeType,
        ink: '',
        word: '',
        rt: Math.round((t.detectSec || 0) * 1000),
        correct: t.hit ? 1 : 0
      };
    });
  }

  function bundles() {
    var main = Lab.state.stroop.trials.filter(function (t) { return t.block === 'main'; });
    var original = main.filter(function (t) { return t.variant !== 'separated'; });
    var separated = main.filter(function (t) { return t.variant === 'separated'; });
    var out = [];

    if (original.length) out.push({ experiment: 'stroop', trials: stroopTrials(original) });
    if (separated.length) out.push({ experiment: 'stroop_separated', trials: stroopTrials(separated) });
    if (Lab.state.change.trials.length) {
      out.push({ experiment: 'change_blindness', trials: changeTrials(Lab.state.change.trials) });
    }
    return out;
  }

  function currentRunId(experiment) {
    if (experiment === 'change_blindness') return Lab.state.change.runId || 0;
    return Lab.state.stroop.runId || 0;
  }

  function pendingBundles() {
    var runs = (Lab.state.uploads && Lab.state.uploads.runs) || {};
    return bundles().filter(function (b) {
      return runs[b.experiment] !== currentRunId(b.experiment);
    });
  }

  function hasAllTasks() {
    var main = Lab.state.stroop.trials.filter(function (t) { return t.block === 'main'; });
    return main.length > 0 && Lab.state.change.trials.length > 0;
  }

  function isUploaded() {
    var all = bundles();
    return all.length > 0 && pendingBundles().length === 0;
  }

  /* ---------------- 状态展示 ---------------- */

  function setStatus(text, kind) {
    lastStatus = { text: text, kind: kind || 'idle' };
    renderStatus();
  }

  function renderStatus() {
    var node = document.getElementById('upload-status');
    if (node) {
      node.textContent = lastStatus.text;
      node.className = 'upload-status upload-status--' + lastStatus.kind;
    }
    var btn = document.getElementById('upload-now');
    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? '上传中…' : '上传全部数据';
    }
  }

  function timeText(iso) {
    try {
      return new Date(iso).toLocaleString('zh-CN', { hour12: false });
    } catch (e) {
      return iso;
    }
  }

  function initStatus() {
    var all = bundles();
    if (!all.length) {
      setStatus('还没有可上传的数据。', 'idle');
      return;
    }
    if (!Lab.state.uploads.at) {
      setStatus('尚未上传。两项任务都完成后会自动上传，也可以现在手动上传。', 'idle');
      return;
    }
    if (pendingBundles().length) {
      setStatus('有新的数据尚未上传（上次上传：' + timeText(Lab.state.uploads.at) + '）。', 'warn');
      return;
    }
    setStatus('✓ 已上传（' + timeText(Lab.state.uploads.at) + '）。', 'ok');
  }

  /* ---------------- 上传 ---------------- */

  function post(experiment, trials) {
    return fetch(LAB + '/api/hw2/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: PROJECT,
        experiment: experiment,
        participant: Lab.state.participant || 'anonymous',
        trials: trials,
        meta: {
          site: 'attention-lab',
          ua: navigator.userAgent.slice(0, 80),
          w: window.innerWidth,
          h: window.innerHeight
        }
      })
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!data || data.ok !== true) {
          var reason = (data && (data.msg || data.error)) || ('HTTP ' + res.status);
          throw new Error(reason);
        }
        return data;
      });
    });
  }

  function uploadBundles(list) {
    if (busy || !list.length) return Promise.resolve({ skipped: true });
    busy = true;
    setStatus('正在上传 ' + list.length + ' 个实验的数据…', 'busy');

    var results = [];
    var chain = Promise.resolve();

    list.forEach(function (bundle) {
      chain = chain.then(function () {
        return post(bundle.experiment, bundle.trials);
      }).then(function (data) {
        results.push({
          experiment: bundle.experiment,
          n: bundle.trials.length,
          participants: data.participants
        });
        if (!Lab.state.uploads.runs) Lab.state.uploads.runs = {};
        Lab.state.uploads.runs[bundle.experiment] = currentRunId(bundle.experiment);
        Lab.save();
      });
    });

    return chain.then(function () {
      busy = false;
      Lab.state.uploads.at = new Date().toISOString();
      Lab.state.uploads.results = results;
      Lab.save();

      var summary = results.map(function (r) {
        return r.experiment + '（' + r.n + ' 试次，已有 ' + r.participants + ' 名被试）';
      }).join('；');
      setStatus('✓ 上传成功：' + summary, 'ok');
      Lab.refreshHome();
      return { ok: true, results: results };
    }).catch(function (err) {
      busy = false;
      var message = (err && err.message) ? err.message : '网络错误';
      setStatus('✗ 上传失败：' + message + '。数据仍保存在本机，可稍后重试。', 'error');
      return { ok: false, error: err };
    });
  }

  function uploadAll(options) {
    options = options || {};
    if (busy) return Promise.resolve({ skipped: true });
    var list = options.all ? bundles() : pendingBundles();
    if (!list.length) {
      setStatus('没有需要上传的新数据。', 'warn');
      return Promise.resolve({ skipped: true });
    }
    return uploadBundles(list);
  }

  // 每完成一个任务后调用：两项任务都完成时自动上传新数据
  function afterTaskFinished() {
    if (!bundles().length) return;
    if (!hasAllTasks()) {
      if (!busy) setStatus('已完成一个任务，两项任务都完成后会自动上传。', 'idle');
      return;
    }
    var pending = pendingBundles();
    if (!pending.length) return;
    uploadBundles(pending);
  }

  function onManualUpload() {
    if (busy) return;
    var all = bundles();
    if (!all.length) {
      setStatus('还没有可上传的数据。', 'warn');
      return;
    }
    var pending = pendingBundles();
    if (pending.length < all.length) {
      if (!confirm('部分数据已经上传过，重复上传会产生重复记录（可在项目页按被试名删除）。仍要上传全部数据吗？')) return;
      uploadAll({ all: true });
      return;
    }
    uploadAll();
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    var btn = document.getElementById('upload-now');
    if (btn) btn.addEventListener('click', onManualUpload);
    var code = document.getElementById('upload-project');
    if (code) code.textContent = PROJECT;
    initStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  Lab.submit = {
    project: PROJECT,
    lab: LAB,
    bundles: bundles,
    pendingBundles: pendingBundles,
    isUploaded: isUploaded,
    uploadAll: uploadAll,
    afterTaskFinished: afterTaskFinished,
    renderStatus: renderStatus,
    initStatus: initStatus
  };
})(window);
