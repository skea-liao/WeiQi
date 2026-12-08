/* 诊断基准测试（不入 CI 主链，手动跑）：node tests/benchmark.js
 * 9/13 路固定局面标注正手与典型错手，断言诊断一致率 ≥ 80%、topLosses 含标注错手。 */
'use strict';

global.window = global;

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/coach.js');

var assert = require('assert');
var Coach = global.Coach;
var Go = global.Go;

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function emptyBoard(size) {
  var b = [];
  for (var x = 0; x < size; x++) { b[x] = []; for (var y = 0; y < size; y++) b[x][y] = 0; }
  return b;
}

function place(board, x, y, color) { board[y][x] = color; }

/* 固定基准用例：每条标注 expectedVerdict 与 expectedPattern（null 表示不限） */
var CASES = [
  /* ---- 9 路 ---- */
  { label: '9路·正手·空盘天元', size: 9, setup: [], move: [4, 4], color: 2,
    expectedVerdict: 'good', expectedPattern: null },
  { label: '9路·送吃', size: 9,
    setup: [[3, 2, 1], [3, 4, 1], [2, 3, 1]], move: [3, 3], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'sacrifice' },
  { label: '9路·漏打吃', size: 9,
    setup: [[0, 0, 1]], move: [0, 1], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'missed-atari' },
  { label: '9路·拆边一线', size: 9,
    setup: [[0, 0, 1], [1, 0, 1], [0, 2, 1], [1, 2, 1]], move: [0, 1], color: 2,
    expectedVerdict: 'slow', expectedPattern: 'edge-split' },
  { label: '9路·自杀', size: 9,
    setup: [[2, 3, 1], [3, 2, 1], [3, 4, 1], [4, 3, 1]], move: [3, 3], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'suicide' },
  { label: '9路·漏提', size: 9,
    setup: [[0, 0, 1]], move: [5, 5], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'missed-capture' },

  /* ---- 13 路 ---- */
  { label: '13路·正手·空盘天元', size: 13, setup: [], move: [6, 6], color: 2,
    expectedVerdict: 'good', expectedPattern: null },
  { label: '13路·送吃', size: 13,
    setup: [[6, 5, 1], [6, 7, 1], [5, 6, 1]], move: [6, 6], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'sacrifice' },
  { label: '13路·漏打吃', size: 13,
    setup: [[0, 0, 1]], move: [0, 1], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'missed-atari' },
  { label: '13路·拆边一线', size: 13,
    setup: [[0, 0, 1], [1, 0, 1], [0, 2, 1], [1, 2, 1]], move: [0, 1], color: 2,
    expectedVerdict: 'slow', expectedPattern: 'edge-split' },
  { label: '13路·自杀', size: 13,
    setup: [[5, 6, 1], [6, 5, 1], [6, 7, 1], [7, 6, 1]], move: [6, 6], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'suicide' },
  { label: '13路·漏提', size: 13,
    setup: [[0, 0, 1]], move: [6, 6], color: 2,
    expectedVerdict: 'mistake', expectedPattern: 'missed-capture' }
];

async function main() {
  /* ---- 诊断一致率 ---- */
  var correct = 0, total = CASES.length;
  await t('诊断一致率 ≥ 80%', async function () {
    for (var i = 0; i < CASES.length; i++) {
      var c = CASES[i];
      var b = emptyBoard(c.size);
      for (var s = 0; s < c.setup.length; s++) place(b, c.setup[s][0], c.setup[s][1], c.setup[s][2]);
      var d = Coach.diagnoseMove(b, c.move, c.color);
      if (!d) continue;
      var ok = d.verdict === c.expectedVerdict;
      if (c.expectedPattern) ok = ok && d.pattern === c.expectedPattern;
      if (ok) correct++;
      else console.log('    不一致: ' + c.label + ' → verdict=' + d.verdict + ' pattern=' + d.pattern +
        '（期望 verdict=' + c.expectedVerdict + ' pattern=' + c.expectedPattern + '）');
    }
    var rate = correct / total;
    console.log('    一致率: ' + correct + '/' + total + ' = ' + (rate * 100).toFixed(0) + '%');
    assert.ok(rate >= 0.8, '诊断一致率应 ≥ 80%，实际 ' + (rate * 100).toFixed(0) + '%');
  });

  /* ---- topLosses 含标注错手 ---- */
  await t('topLosses 含标注错手', function () {
    /* 用 opts.setup 预置白棋，第 1 手黑送吃（selfBad→verdict=bad→mistake） */
    var size = 9;
    var moves = [[3, 3], [7, 7], [7, 4], [8, 8], [8, 7]];
    var rev = Coach.reviewGame(size, moves, {
      black: 5, white: 4,
      /* 1-based: 白 (4,3)(4,5)(3,4) 围 0-based (3,3) */
      setup: [[2, 4, 3], [2, 4, 5], [2, 3, 4]]
    });
    var topLosses = rev.summary.topLosses;
    assert.ok(Array.isArray(topLosses) && topLosses.length > 0, 'topLosses 应有内容');
    /* 第 1 手送吃应出现在 topLosses */
    var moveNos = topLosses.map(function (p) { return p.moveNo; });
    assert.ok(moveNos.indexOf(1) >= 0,
      'topLosses 应含第 1 手送吃，实际 moveNos=' + JSON.stringify(moveNos));
    /* 确认带坐标与 pattern */
    var loss = topLosses[0];
    assert.ok(Array.isArray(loss.coords), 'topLosses 每项应带 coords');
    assert.ok(loss.pattern, 'topLosses 每项应带 pattern');
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) {
  console.error('测试运行异常：', e && e.stack || e);
  process.exit(1);
});
