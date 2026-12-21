/* 失误趋势收口回归：node tests/mistake-trend-flow.js
 * 覆盖：批次切分、按类型计数、明显失误/可改进分组、与上一批对比的趋势方向、
 * 已清除条目排除、定性标签保留；并校验错题条目经状态归一化后 severity 不丢失。 */
'use strict';

global.window = global;

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');
require('../js/review-book.js');
require('../js/mistake-trend.js');
require('../js/core.js');

var assert = require('assert');
var MT = global.MistakeTrend;
var RB = global.ReviewBook;

var passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function entry(pattern, severity, at, extra) {
  return Object.assign({
    levelId: 'x', pattern: pattern, label: '', severity: severity,
    coords: [0, 0], at: at, text: ''
  }, extra || {});
}

function buildEntries() {
  return [
    entry('missed-atari', 'mistake', 12),
    entry('missed-atari', 'mistake', 11),
    entry('missed-atari', 'slow', 10),
    entry('sacrifice', 'slow', 9),
    entry('sacrifice', 'mistake', 8),
    entry('missed-atari', 'mistake', 7),
    entry('missed-atari', 'mistake', 6),
    entry('sacrifice', 'mistake', 5),
    entry('sacrifice', 'mistake', 4),
    entry('edge-split', 'mistake', 3, { solved: true })
  ];
}

t('批次切分：最近一批与上一批分别计数，已清除条目不纳入', function () {
  var sum = MT.summarize(buildEntries(), { batch: 5 });
  assert.strictEqual(sum.recentTotal, 5);
  assert.strictEqual(sum.previousTotal, 4);
  assert.strictEqual(sum.types.filter(function (x) { return x.key === 'edge-split'; }).length, 0, 'solved 条目应被排除');
});

t('按类型统计：明显失误/可改进分组，并与上一批对比得出趋势方向', function () {
  var sum = MT.summarize(buildEntries(), { batch: 5 });
  var atari = sum.types.filter(function (x) { return x.key === 'missed-atari'; })[0];
  var sacrifice = sum.types.filter(function (x) { return x.key === 'sacrifice'; })[0];
  assert.strictEqual(atari.recent, 3);
  assert.strictEqual(atari.clear, 2);
  assert.strictEqual(atari.slow, 1);
  assert.strictEqual(atari.previous, 2);
  assert.strictEqual(atari.delta, 1);
  assert.strictEqual(atari.trend, 'up');
  assert.strictEqual(sacrifice.recent, 2);
  assert.strictEqual(sacrifice.slow, 1);
  assert.strictEqual(sacrifice.previous, 2);
  assert.strictEqual(sacrifice.delta, 0);
  assert.strictEqual(sacrifice.trend, 'flat');
});

t('总量汇总：明显失误与可改进项分别计数，未知严重度归入明显失误', function () {
  var sum = MT.summarize(buildEntries(), { batch: 5 });
  assert.strictEqual(sum.clearTotal, 3);
  assert.strictEqual(sum.slowTotal, 2);
  var raw = [entry('captured', '', 1)];
  var one = MT.summarize(raw, { batch: 5 });
  assert.strictEqual(one.types[0].clear, 1);
  assert.strictEqual(one.types[0].slow, 0);
});

t('排序：近期次数降序；定性标签沿用错题本标签映射', function () {
  var sum = MT.summarize(buildEntries(), { batch: 5 });
  assert.strictEqual(sum.types[0].key, 'missed-atari');
  assert.strictEqual(sum.types[0].label, RB.labelOf('missed-atari'));
  assert.ok(sum.types[0].label && sum.types[0].label !== 'missed-atari');
});

t('减少趋势：上一批出现而近期消失的类型 trend 为 down', function () {
  var list = [
    entry('missed-atari', 'mistake', 4), entry('missed-atari', 'mistake', 3),
    entry('captured', 'mistake', 2), entry('captured', 'mistake', 1)
  ];
  var s = MT.summarize(list, { batch: 2 });
  var c = s.types.filter(function (x) { return x.key === 'captured'; })[0];
  assert.strictEqual(c.recent, 0);
  assert.strictEqual(c.previous, 2);
  assert.strictEqual(c.trend, 'down');
});

t('空输入：各计数归零，类型列表为空', function () {
  var empty = MT.summarize([], { batch: 5 });
  assert.strictEqual(empty.recentTotal, 0);
  assert.strictEqual(empty.previousTotal, 0);
  assert.strictEqual(empty.clearTotal, 0);
  assert.strictEqual(empty.slowTotal, 0);
  assert.deepStrictEqual(empty.types, []);
});

t('错题合并保留严重度；状态归一化后 severity 不丢失', function () {
  var merged = RB.mergeMistakes([], [
    entry('sacrifice', 'slow', 1, { coords: [1, 1] }),
    entry('sacrifice', 'slow', 2, { coords: [1, 1] })
  ]);
  assert.strictEqual(merged[0].severity, 'slow');
  var st = global.loadState({
    mistakes: [entry('sacrifice', 'slow', 3, { coords: [2, 2] })]
  });
  assert.strictEqual(st.mistakes[0].severity, 'slow');
});

process.exit(failed ? 1 : 0);
