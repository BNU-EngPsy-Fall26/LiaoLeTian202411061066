/* ============================================================
   数据分析：Stroop 干扰效应与变化盲指标
   ============================================================ */
(function (global) {
  'use strict';

  var Lab = global.Lab;
  var mean = Lab.mean;
  var sd = Lab.sd;

  function variantOf(trial) {
    return trial.variant === 'separated' ? 'separated' : 'original';
  }

  function accuracy(list) {
    if (!list.length) return NaN;
    var n = 0;
    for (var i = 0; i < list.length; i++) if (list[i].correct) n += 1;
    return n / list.length;
  }

  function variantStat(key, list) {
    if (!list.length) return null;

    var valid = list.filter(function (t) { return t.correct && !t.timeout; });
    var rts = valid.map(function (t) { return t.rt; });
    var limit = rts.length > 4 ? mean(rts) + 2.5 * sd(rts) : Infinity;

    function condMean(condition) {
      var vals = valid
        .filter(function (t) { return t.condition === condition && t.rt <= limit; })
        .map(function (t) { return t.rt; });
      return vals.length ? mean(vals) : NaN;
    }

    var congruent = condMean('congruent');
    var incongruent = condMean('incongruent');

    return {
      key: key,
      n: list.length,
      nCongruent: list.filter(function (t) { return t.condition === 'congruent'; }).length,
      nIncongruent: list.filter(function (t) { return t.condition === 'incongruent'; }).length,
      congruent: congruent,
      incongruent: incongruent,
      effect: (isFinite(congruent) && isFinite(incongruent)) ? incongruent - congruent : NaN,
      accuracy: accuracy(list)
    };
  }

  function stroop(trials) {
    var main = (trials || []).filter(function (t) { return t.block === 'main'; });
    if (!main.length) return null;

    var groups = { original: [], separated: [] };
    main.forEach(function (t) { groups[variantOf(t)].push(t); });

    var variants = ['original', 'separated']
      .map(function (key) { return variantStat(key, groups[key]); })
      .filter(Boolean);

    var original = null;
    var separated = null;
    variants.forEach(function (v) {
      if (v.key === 'original') original = v;
      else separated = v;
    });

    var diff = NaN;
    if (original && separated && isFinite(original.effect) && isFinite(separated.effect)) {
      diff = separated.effect - original.effect;
    }

    return {
      n: main.length,
      accuracy: accuracy(main),
      variants: variants,
      original: original,
      separated: separated,
      diff: diff
    };
  }

  function change(trials) {
    var list = trials || [];
    if (!list.length) return null;

    var hits = list.filter(function (t) { return t.hit; });
    var misses = 0;
    list.forEach(function (t) { misses += (t.misses || 0); });

    return {
      n: list.length,
      hits: hits.length,
      meanDetect: hits.length ? mean(hits.map(function (t) { return t.detectSec; })) : NaN,
      misses: misses,
      trials: list
    };
  }

  Lab.analysis = { stroop: stroop, change: change };
})(window);
