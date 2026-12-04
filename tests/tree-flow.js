/* 解树课数据校验：遍历断言分支合法、应手有效、文案非空 */
'use strict';

global.LESSONS = {};
require('../js/lessons.js');
require('../js/engine.js');

var Go = globalThis.Go;
var LESSONS = globalThis.LESSONS;
var assert = require('assert');

var passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function findLesson(id) {
  return LESSONS.find(function (l) { return l.id === id; });
}

function playMoves(board, moves) {
  var b = board;
  var last = null;
  moves.forEach(function (m) {
    var res = Go.play(b, m[0], m[1], m[2], { koPoint: last });
    assert.ok(res.ok, 'move (' + m[0] + ',' + m[1] + ') should be legal, got reason: ' + res.reason);
    b = res.board;
    if (res.ko) last = res.ko;
  });
  return b;
}

console.log('tree-flow: t-connect-die');

t('t-connect-die 有 tree 数据', function () {
  var l = findLesson('t-connect-die');
  assert.ok(l, 'lesson exists');
  assert.ok(l.tree, 'has tree data');
  assert.ok(l.tree.frames.length >= 2, 'at least 2 frames');
});

t('t-connect-die 帧 1：白接 (1,1) 后黑 (0,2) 提 3 子合法', function () {
  var l = findLesson('t-connect-die');
  var f = l.tree.frames[0];
  assert.deepStrictEqual(f.at, [1, 1], 'frame 0 target is (1,1)');
  assert.strictEqual(f.verdict, 'bad', 'frame 0 verdict is bad');
  assert.ok(f.reveal, 'frame 0 has reveal');
  assert.deepStrictEqual(f.reveal.at, [0, 2], 'reveal at (0,2)');
  assert.ok(f.reveal.say, 'reveal say non-empty');
  // Verify with engine
  var b = Go.createBoard(9);
  l.tree.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  l.tree.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var r1 = Go.play(b, 1, 1, Go.WHITE);
  assert.ok(r1.ok, 'white (1,1) legal');
  var r2 = Go.play(r1.board, 0, 2, Go.BLACK);
  assert.ok(r2.ok, 'black (0,2) legal');
  assert.strictEqual(r2.captured.length, 3, 'captures 3 stones');
});

t('t-connect-die 帧 2：白脱先后黑提合法', function () {
  var l = findLesson('t-connect-die');
  var f = l.tree.frames[1];
  assert.strictEqual(f.at, 'elsewhere', 'frame 1 target is elsewhere');
  assert.strictEqual(f.verdict, 'good', 'frame 1 verdict is good');
  assert.ok(f.reveal, 'frame 1 has reveal');
  assert.ok(f.reveal.say, 'reveal say non-empty');
  // Verify: white plays elsewhere, black captures
  var b = Go.createBoard(9);
  l.tree.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  l.tree.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var rw = Go.play(b, 5, 5, Go.WHITE);
  assert.ok(rw.ok, 'white elsewhere legal');
  var rb = Go.play(rw.board, f.reveal.at[0], f.reveal.at[1], Go.BLACK);
  assert.ok(rb.ok, 'black reveal move legal');
  assert.ok(rb.captured.length >= 1, 'captures at least 1');
});

t('t-connect-die 变式：镜像形状合法', function () {
  var l = findLesson('t-connect-die');
  assert.ok(l.tree.variants, 'has variants');
  assert.ok(l.tree.variants.length >= 1, 'at least 1 variant');
  var v = l.tree.variants[0];
  assert.ok(v.fig, 'variant has fig');
  assert.ok(v.question, 'variant question non-empty');
  assert.ok(v.options && v.options.length >= 2, 'variant has options');
  assert.ok(typeof v.answer === 'number', 'variant has answer index');
  assert.ok(v.explain, 'variant has explain');
  // Verify mirror shape: white connects at (7,7), black captures
  var b = Go.createBoard(9);
  v.fig.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  v.fig.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var rw = Go.play(b, 7, 7, Go.WHITE);
  assert.ok(rw.ok, 'white (7,7) legal');
  var g = Go.groupAt(rw.board, 7, 7);
  assert.strictEqual(g.liberties.length, 1, 'connected group has 1 liberty');
});

t('t-connect-die 所有帧文案非空', function () {
  var l = findLesson('t-connect-die');
  l.tree.frames.forEach(function (f, i) {
    assert.ok(f.say, 'frame ' + i + ' say non-empty');
    assert.ok(f.hint, 'frame ' + i + ' hint non-empty');
  });
  assert.ok(l.tree.conclusion, 'conclusion non-empty');
  assert.ok(l.tree.intro, 'intro non-empty');
});

console.log('tree-flow: t-endgame-gain');

t('t-endgame-gain 有 tree 数据', function () {
  var l = findLesson('t-endgame-gain');
  assert.ok(l, 'lesson exists');
  assert.ok(l.tree, 'has tree data');
  assert.ok(l.tree.frames.length >= 2, 'at least 2 frames');
});

t('t-endgame-gain 帧 1：封角 (3,2) 增益 >= 5 目', function () {
  var l = findLesson('t-endgame-gain');
  var f = l.tree.frames[0];
  assert.deepStrictEqual(f.at, [3, 2], 'frame 0 target is (3,2)');
  assert.strictEqual(f.verdict, 'good', 'frame 0 verdict is good');
  assert.ok(f.reveal, 'frame 0 has reveal');
  assert.ok(f.reveal.say, 'reveal say non-empty');
  // Verify with engine
  var b = Go.createBoard(9);
  f.board.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  f.board.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var base = Go.estimateScore(b, 0).black;
  var r = Go.play(b, 3, 2, Go.BLACK);
  assert.ok(r.ok, 'black (3,2) legal');
  var after = Go.estimateScore(r.board, 0).black;
  assert.ok(after - base >= 5, 'gain >= 5, actual ' + (after - base));
});

t('t-endgame-gain 帧 2：先手打吃 (4,3) 合法', function () {
  var l = findLesson('t-endgame-gain');
  var f = l.tree.frames[1];
  assert.deepStrictEqual(f.at, [4, 3], 'frame 1 target is (4,3)');
  assert.strictEqual(f.verdict, 'good', 'frame 1 verdict is good');
  assert.ok(f.reveal, 'frame 1 has reveal');
  assert.ok(f.reveal.say, 'reveal say non-empty');
  // Verify with engine
  var b = Go.createBoard(9);
  f.board.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  f.board.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var r = Go.play(b, 4, 3, Go.BLACK);
  assert.ok(r.ok, 'black (4,3) legal');
  var g = Go.groupAt(r.board, 4, 2);
  assert.strictEqual(g.liberties.length, 1, 'white group has 1 liberty after atari');
});

t('t-endgame-gain 所有帧文案非空', function () {
  var l = findLesson('t-endgame-gain');
  l.tree.frames.forEach(function (f, i) {
    assert.ok(f.say, 'frame ' + i + ' say non-empty');
    assert.ok(f.hint, 'frame ' + i + ' hint non-empty');
  });
  assert.ok(l.tree.conclusion, 'conclusion non-empty');
});

t('两课 candidates 非空', function () {
  ['t-connect-die', 't-endgame-gain'].forEach(function (id) {
    var l = findLesson(id);
    l.tree.frames.forEach(function (f, i) {
      assert.ok(f.candidates && f.candidates.length >= 1, id + ' frame ' + i + ' has candidates');
    });
  });
});

t('两课帧与应手均显式指定颜色', function () {
  ['t-connect-die', 't-endgame-gain'].forEach(function (id) {
    var l = findLesson(id);
    l.tree.frames.forEach(function (f, i) {
      assert.ok(f.color === 1 || f.color === 2, id + ' frame ' + i + ' has explicit color');
      if (f.reveal && f.reveal.at) {
        assert.ok(f.reveal.color === 1 || f.reveal.color === 2, id + ' frame ' + i + ' reveal has explicit color');
      }
      if (f.followUp && f.followUp.at) {
        assert.ok(f.followUp.color === 1 || f.followUp.color === 2, id + ' frame ' + i + ' followUp has explicit color');
      }
    });
  });
});

t('接不归第 2 帧提子过程与话术一致', function () {
  var l = findLesson('t-connect-die');
  var fr = l.tree.frames[1];
  /* 白脱先后：黑 (1,1) 应先提 (2,1)（该子此前只剩这一口气），再打吃 (1,2) */
  var b = Go.createBoard(9);
  var B = 1, W = 2;
  l.tree.black.concat(l.tree.white).forEach(function (p) {
    var c = l.tree.black.indexOf(p) >= 0 ? B : W;
    var r = Go.play(b, p[0], p[1], c, { koPoint: null });
    b = r.board;
  });
  var r1 = Go.play(b, 3, 3, W, { koPoint: null });
  assert.ok(r1.ok, '白脱先合法');
  var r2 = Go.play(r1.board, fr.reveal.at[0], fr.reveal.at[1], fr.reveal.color, { koPoint: null });
  assert.ok(r2.ok, '黑 (1,1) 合法');
  assert.deepStrictEqual(r2.captured, [[2, 1]], '黑 (1,1) 提掉的正是 (2,1)');
  var r3 = Go.play(r2.board, fr.followUp.at[0], fr.followUp.at[1], fr.followUp.color, { koPoint: null });
  assert.ok(r3.ok, '黑 (0,2) 合法');
  assert.deepStrictEqual(r3.captured, [[1, 2]], '黑 (0,2) 提掉的正是 (1,2)');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
