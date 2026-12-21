/* 失误趋势收口：纯函数汇总错题本记录，按类型统计近期批次次数并与上一批对比。
 * 只做轻量趋势（增多 / 持平 / 减少）与定性分组：明显失误（mistake）/ 可改进项（slow），
 * 不套等级评分；教练原有定性标签（pattern label）原样保留。 */
(function (global) {
  'use strict';

  function normSeverity(s) {
    return s === 'slow' ? 'slow' : (s === 'mistake' ? 'mistake' : 'mistake');
  }

  function labelFor(key, rawLabel) {
    if (rawLabel) return rawLabel;
    if (typeof global.ReviewBook !== 'undefined' && global.ReviewBook.labelOf) {
      return global.ReviewBook.labelOf(key);
    }
    return key || '其他';
  }

  /* entries: [{ pattern, label, severity, at, solved }]
   * opts.batch: 每批条数，默认 10；最近一批与紧随其后的上一批对比。 */
  function summarize(entries, opts) {
    opts = opts || {};
    var batch = typeof opts.batch === 'number' && isFinite(opts.batch) && opts.batch > 0
      ? Math.floor(opts.batch) : 10;

    var list = (entries || []).filter(function (e) { return e && !e.solved; })
      .map(function (e) {
        return {
          key: e.pattern || 'captured',
          label: typeof e.label === 'string' ? e.label : '',
          severity: normSeverity(e.severity),
          at: typeof e.at === 'number' && isFinite(e.at) ? e.at : 0
        };
      }).sort(function (a, b) { return b.at - a.at; });

    var recent = list.slice(0, batch);
    var previous = list.slice(batch, batch * 2);

    function bucket(arr, field) {
      var map = {};
      arr.forEach(function (e) {
        if (!map[e.key]) {
          map[e.key] = {
            key: e.key, label: labelFor(e.key, e.label),
            recent: 0, previous: 0, clear: 0, slow: 0
          };
        }
        map[e.key][field]++;
        map[e.key][e.severity === 'slow' ? 'slow' : 'clear']++;
      });
      return map;
    }

    var recentMap = bucket(recent, 'recent');
    var prevMap = bucket(previous, 'previous');
    Object.keys(prevMap).forEach(function (k) {
      if (!recentMap[k]) {
        recentMap[k] = { key: k, label: prevMap[k].label, recent: 0, previous: 0, clear: 0, slow: 0 };
      }
    });

    var types = Object.keys(recentMap).map(function (k) {
      var t = recentMap[k];
      t.previous = prevMap[k] ? prevMap[k].clear + prevMap[k].slow : 0;
      t.delta = t.recent - t.previous;
      t.trend = t.delta < 0 ? 'down' : (t.delta > 0 ? 'up' : 'flat');
      return t;
    }).sort(function (a, b) { return b.recent - a.recent || b.previous - a.previous; });

    return {
      batch: batch,
      recentTotal: recent.length,
      previousTotal: previous.length,
      clearTotal: recent.filter(function (e) { return e.severity === 'mistake'; }).length,
      slowTotal: recent.filter(function (e) { return e.severity === 'slow'; }).length,
      types: types
    };
  }

  global.MistakeTrend = { summarize: summarize, normSeverity: normSeverity };
})(typeof window !== 'undefined' ? window : globalThis);
