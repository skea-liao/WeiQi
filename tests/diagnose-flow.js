/* 复盘诊断回归：node tests/diagnose-flow.js
 * 覆盖：坐标名、五类错误规则库、双轨诊断（规则库优先 + 引擎参照兜底）、
 * 时间线按需诊断、reviewGame summary 新字段（topLosses/themes/phaseTrending）。 */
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

/* 轮询等待诊断分帧完成，取代固定 sleep */
async function waitFor(fn, timeout) {
  var deadline = Date.now() + (timeout || 3000);
  for (;;) {
    try { if (fn()) return true; } catch (e) { /* 尚未就绪 */ }
    if (Date.now() >= deadline) return false;
    await sleep(20);
  }
}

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

async function main() {
  await t('coordName：列 A..H、J..T 跳 I，行号自下而上（与棋盘标签一致）', function () {
    assert.strictEqual(Coach.coordName(9, 2, 3), 'C6');
    assert.strictEqual(Coach.coordName(9, 8, 0), 'J9');
    assert.strictEqual(Coach.coordName(19, 18, 18), 'T1');
    assert.strictEqual(Coach.coordName(5, 7, 4), 'H1');
  });

  await t('detectPattern：送吃（自己只剩 1 口气且未提子）', function () {
    var b = emptyBoard(9);
    place(b, 3, 2, 1); place(b, 3, 4, 1); place(b, 2, 3, 1);
    var out = Coach.detectPattern(b, [3, 3], 2);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].pattern, 'sacrifice');
    assert.deepStrictEqual(out[0].fix, [4, 3]);
    assert.ok(out[0].text.indexOf('E6') >= 0, '讲稿带坐标');
  });

  await t('detectPattern：漏打吃（对方块处 1 气未提）', function () {
    var b = emptyBoard(9);
    place(b, 0, 0, 1);
    var out = Coach.detectPattern(b, [0, 1], 2);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].pattern, 'missed-atari');
    assert.deepStrictEqual(out[0].fix, [1, 0]);
  });

  await t('detectPattern：撞气自杀（落子后 0 口气）', function () {
    var b = emptyBoard(9);
    place(b, 2, 3, 1); place(b, 3, 2, 1); place(b, 3, 4, 1); place(b, 4, 3, 1);
    var out = Coach.detectPattern(b, [3, 3], 2);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].pattern, 'suicide');
    assert.deepStrictEqual(out[0].fix, [3, 3]);
  });

  await t('detectPattern：漏提（盘上低气块未收）', function () {
    var b = emptyBoard(9);
    place(b, 0, 0, 1);   /* 白 (0,0) 角落只剩 2 口气 */
    var out = Coach.detectPattern(b, [5, 5], 2);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].pattern, 'missed-capture');
    assert.ok([[0, 1], [1, 0]].some(function (l) { return l[0] === out[0].fix[0] && l[1] === out[0].fix[1]; }), 'fix 应是白 (0,0) 的气');
  });

  await t('detectPattern：拆边一线（插分对方且落在一线）', function () {
    var b = emptyBoard(9);
    place(b, 0, 0, 1); place(b, 1, 0, 1);
    place(b, 0, 2, 1); place(b, 1, 2, 1);
    var out = Coach.detectPattern(b, [0, 1], 2);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].pattern, 'edge-split');
    assert.strictEqual(out[0].severity, 'slow');
  });

  await t('detectPattern：普通好手不报模式', function () {
    var b = emptyBoard(9);
    var out = Coach.detectPattern(b, [4, 4], 2);
    assert.deepStrictEqual(out, []);
  });

  await t('diagnoseMove：规则库命中走规则轨', function () {
    var b = emptyBoard(9);
    place(b, 3, 2, 1); place(b, 3, 4, 1); place(b, 2, 3, 1);
    var d = Coach.diagnoseMove(b, [3, 3], 2);
    assert.strictEqual(d.verdict, 'mistake');
    assert.strictEqual(d.pattern, 'sacrifice');
    assert.deepStrictEqual(d.fix, { x: 4, y: 3 });
    assert.deepStrictEqual(d.fixPV, [[4, 3]]);
    assert.strictEqual(d.source, 'rules');
    assert.ok(d.reason.indexOf('电脑推荐') === -1 && d.reason.indexOf('正手') === -1);
  });

  await t('diagnoseMove：规则未命中走引擎参照轨，称「电脑推荐」', function () {
    var b = emptyBoard(9);
    var d = Coach.diagnoseMove(b, [4, 4], 2);
    assert.ok(d, '引擎参照应给出结果');
    assert.strictEqual(d.source, 'ai');
    assert.strictEqual(d.pattern, null);
    assert.ok(d.reason.indexOf('电脑推荐') >= 0);
    assert.ok(d.reason.indexOf('正手') === -1);
    assert.ok(typeof d.fix.x === 'number' && typeof d.fix.y === 'number');
  });

  await t('diagnoseMove：引擎不可用返回 null（走旧兜底）', function () {
    var b = emptyBoard(9);
    var saved = global.GoAI;
    global.GoAI = null;
    try {
      var d = Coach.diagnoseMove(b, [4, 4], 2);
      assert.strictEqual(d, null);
    } finally {
      global.GoAI = saved;
    }
  });

  await t('diagnoseTimeline：全量覆盖，优先窗口 ±2，之后每批 2 手', async function () {
    var size = 9;
    var b = emptyBoard(size);
    var moves = [], cur = b;
    var seq = [[0, 0], [1, 0], [0, 1], [0, 2], [8, 8], [1, 1]];
    var colors = [2, 1, 2, 1, 2, 1];
    for (var i = 0; i < seq.length; i++) {
      var r = Go.play(cur, seq[i][0], seq[i][1], colors[i]);
      cur = r.board;
      moves.push({ x: seq[i][0], y: seq[i][1], color: colors[i] });
    }
    var rev = Coach.reviewGame(size, moves, { strict: true });
    var batches = [];
    var firstBatchMoveNos = null;
    var state = Coach.diagnoseTimeline(rev, {
      index: 0,
      onBatch: function (s) {
        batches.push(s.done);
        if (firstBatchMoveNos === null) {
          firstBatchMoveNos = s.items.filter(function (it) { return it.result; })
            .map(function (it) { return it.moveNo; }).sort();
        }
      }
    });
    assert.strictEqual(state.analyzing, true);
    assert.strictEqual(state.items.length, 6, '全量覆盖所有手数');
    var ok = await waitFor(function () {
      return batches.length > 0 && batches[batches.length - 1] === true;
    });
    assert.ok(ok, '诊断应在超时前完成');
    assert.strictEqual(batches[batches.length - 1], true, '最终批次 done');
    var filled = state.items.filter(function (it) { return it.result; }).length;
    assert.strictEqual(filled, state.items.length, '每手都应有诊断结果');
    var bad = state.items.filter(function (it) { return it.result && it.result.verdict !== 'good'; });
    assert.ok(bad.length >= 1, '第 5 手 (8,8) 应被判为问题手');
    assert.deepStrictEqual(firstBatchMoveNos, [1, 2, 3], '首批优先当前手 ±2 窗口');
  });

  await t('diagnoseTimeline：切换手号重算新窗口，已算结果保留', async function () {
    var size = 9;
    var moves = [], cur = emptyBoard(size);
    var seq = [[0, 0], [1, 0], [0, 1], [0, 2], [8, 8], [1, 1], [2, 2], [3, 3]];
    var colors = [2, 1, 2, 1, 2, 1, 2, 1];
    for (var i = 0; i < seq.length; i++) {
      var r = Go.play(cur, seq[i][0], seq[i][1], colors[i]);
      cur = r.board;
      moves.push({ x: seq[i][0], y: seq[i][1], color: colors[i] });
    }
    var rev = Coach.reviewGame(size, moves, {});
    var items = null;
    Coach.diagnoseTimeline(rev, { index: 0, onBatch: function (s) { items = s.items; } });
    /* 首批尚未算完前翻到第 7 手：重算窗口 4..6，不清空已有结果 */
    Coach.diagnoseTimeline(rev, { index: 6, onBatch: function (s) { items = s.items; } });
    var ok = await waitFor(function () {
      return items && items.length === 8 && items.every(function (it) { return it.result; });
    });
    assert.ok(ok, '两个窗口的诊断都应算完');
    assert.ok(items[6].result && items[6].result.verdict, '翻到的第 7 手有诊断结果');
  });

  await t('reviewGame summary：新字段 topLosses/themes，旧字段保留', function () {
    var size = 9;
    var moves = [[0, 0], [1, 0], [0, 1], [0, 2], [8, 8], [1, 1]];
    var rev = Coach.reviewGame(size, moves, { strict: true });
    var sum = rev.summary;
    assert.ok(sum.overall && sum.advice, '旧字段保留');
    assert.strictEqual(sum.total, 6);
    assert.ok(Array.isArray(sum.highlights) && Array.isArray(sum.mistakes) && Array.isArray(sum.aiGood));
    assert.ok(Array.isArray(sum.topLosses), 'topLosses 为数组');
    assert.strictEqual(sum.topLosses.length, 1);
    assert.strictEqual(sum.topLosses[0].moveNo, 5);
    assert.deepStrictEqual(sum.topLosses[0].coords, [8, 8]);
    assert.ok(Array.isArray(sum.themes));
    assert.strictEqual(sum.phaseTrending, null, '短局不出趋势');
  });

  await t('reviewGame summary：长局出 phaseTrending（粗略）', function () {
    var size = 9;
    var moves = [];
    var dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    var x = 4, y = 4, d = 0;
    for (var i = 0; i < 40; i++) {
      var nx = x + dirs[d][0], ny = y + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || moves.some(function (m) { return m[0] === nx && m[1] === ny; })) {
        d = (d + 1) % 4; nx = x + dirs[d][0]; ny = y + dirs[d][1];
      }
      moves.push([nx, ny]);
      x = nx; y = ny;
    }
    var rev = Coach.reviewGame(size, moves, {});
    var sum = rev.summary;
    assert.ok(sum.phaseTrending, '40 手应出趋势');
    assert.strictEqual(sum.phaseTrending.rough, true);
    assert.ok(sum.phaseTrending.trend);
    assert.ok(Array.isArray(sum.phaseTrending.turningMoves), '转折点数组');
  });

  await t('phaseTrending：每 10 手一段领先变化，lead 变号记为转折点', function () {
    var size = 9;
    /* 前段：第 9 手黑脱先、第 10 手白 (0,2) 提掉黑角 3 子（第 9 手判 bad，lead 为负）；
     * 后段：第 15 手黑 (8,7) 提掉白 (8,8)（判 good，lead 转正）→ 转折点在第 11 手 */
    var moves = [
      [0, 0], [2, 2], [1, 0], [3, 3], [0, 1], [1, 1], [4, 4], [2, 0], [6, 6], [0, 2],
      [6, 8], [8, 8], [7, 8], [5, 5], [8, 7], [0, 6]
    ];
    var rev = Coach.reviewGame(size, moves, {});
    var sum = rev.summary;
    assert.ok(sum.phaseTrending, '16 手应出趋势');
    assert.strictEqual(sum.phaseTrending.segments, 2, '每 10 手一段');
    assert.deepStrictEqual(sum.phaseTrending.turningMoves, [11], 'lead 变号的手为转折点');
    assert.strictEqual(sum.phaseTrending.trend, '前段落后、后段追上，趋势向好');
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) process.exit(1);
}

main().catch(function (e) { console.error(e); process.exit(1); });
