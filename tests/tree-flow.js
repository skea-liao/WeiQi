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

function baseBoard(tree) {
  var b = Go.createBoard(9);
  (tree.black || []).forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  (tree.white || []).forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  return b;
}

console.log('tree-flow: t-connect-die');

t('t-connect-die 有 tree 数据与观察屏', function () {
  var l = findLesson('t-connect-die');
  assert.ok(l, 'lesson exists');
  assert.ok(l.tree, 'has tree data');
  assert.ok(l.tree.frames.length >= 2, 'at least 2 frames');
  assert.ok(l.tree.observe, 'has observe screen');
  assert.ok(l.tree.observe.say && l.tree.observe.note, 'observe say/note non-empty');
  assert.ok(l.tree.observe.marks && l.tree.observe.marks.length >= 1, 'observe has marks');
});

t('t-connect-die 全程用户执黑', function () {
  var l = findLesson('t-connect-die');
  l.tree.frames.forEach(function (f, i) {
    assert.strictEqual(f.color, Go.BLACK, 'frame ' + i + ' user plays black');
  });
});

t('帧 1：黑 (4,0) 打吃白二子，整块只剩 1 气', function () {
  var l = findLesson('t-connect-die');
  var f = l.tree.frames[0];
  assert.deepStrictEqual(f.at, [4, 0], 'frame 0 target is (4,0)');
  assert.strictEqual(f.verdict, 'good', 'frame 0 verdict is good');
  var b = baseBoard(l.tree);
  var g0 = Go.groupAt(b, 4, 1);
  assert.strictEqual(g0.liberties.length, 2, 'white pair has 2 liberties before');
  var r = Go.play(b, 4, 0, Go.BLACK);
  assert.ok(r.ok, 'black (4,0) legal');
  var g1 = Go.groupAt(r.board, 4, 1);
  assert.strictEqual(g1.liberties.length, 1, 'white pair in atari after (4,0)');
});

t('帧 1 reveal：白 (5,0) 粘上后整块仍只剩 1 气', function () {
  var l = findLesson('t-connect-die');
  var f = l.tree.frames[0];
  assert.deepStrictEqual(f.reveal.at, [5, 0], 'reveal at (5,0)');
  assert.strictEqual(f.reveal.color, Go.WHITE, 'reveal is white');
  assert.ok(f.reveal.say, 'reveal say non-empty');
  var b = baseBoard(l.tree);
  var r1 = Go.play(b, 4, 0, Go.BLACK);
  assert.ok(r1.ok, 'black (4,0) legal');
  var r2 = Go.play(r1.board, 5, 0, Go.WHITE);
  assert.ok(r2.ok, 'white (5,0) legal');
  var g = Go.groupAt(r2.board, 5, 0);
  assert.strictEqual(g.stones.length, 4, 'connected group has 4 stones');
  assert.strictEqual(g.liberties.length, 1, 'group still has only 1 liberty');
});

t('帧 2：棋盘已含黑 1、白 2，黑 (7,0) 提 4 子', function () {
  var l = findLesson('t-connect-die');
  var f = l.tree.frames[1];
  assert.ok(f.board, 'frame 1 carries board');
  assert.strictEqual(f.numFrom, 3, 'frame 1 numbering starts at 3');
  assert.deepStrictEqual(f.numbers, { '4,0': 1, '5,0': 2 }, 'frame 1 carries move numbers 1,2');
  assert.deepStrictEqual(f.at, [7, 0], 'frame 1 target is (7,0)');
  assert.strictEqual(f.verdict, 'good', 'frame 1 verdict is good');
  assert.ok(f.reveal && f.reveal.say, 'frame 1 reveal say non-empty');
  var b = Go.createBoard(9);
  f.board.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  f.board.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  assert.ok(Go.hasStone(b, 4, 0, Go.BLACK), 'black 1 on board');
  assert.ok(Go.hasStone(b, 5, 0, Go.WHITE), 'white 2 on board');
  var r = Go.play(b, 7, 0, Go.BLACK);
  assert.ok(r.ok, 'black (7,0) legal');
  assert.strictEqual(r.captured.length, 4, 'captures 4 white stones');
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

t('变式：示例二缩小形状，黑 1 打吃成立', function () {
  var l = findLesson('t-connect-die');
  assert.ok(l.tree.variants && l.tree.variants.length >= 1, 'has variants');
  var v = l.tree.variants[0];
  assert.ok(v.fig, 'variant has fig');
  assert.ok(v.question, 'variant question non-empty');
  assert.ok(v.options && v.options.length >= 2, 'variant has options');
  assert.ok(typeof v.answer === 'number', 'variant has answer index');
  assert.ok(v.explain, 'variant has explain');
  var b = Go.createBoard(9);
  v.fig.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  v.fig.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var g0 = Go.groupAt(b, 3, 6);
  assert.strictEqual(g0.liberties.length, 2, '3 white stones have 2 liberties');
  var r1 = Go.play(b, 3, 5, Go.BLACK);
  assert.ok(r1.ok, 'black (3,5) legal');
  var g1 = Go.groupAt(r1.board, 3, 6);
  assert.strictEqual(g1.liberties.length, 1, 'after black 1 the group is in atari');
  /* 黑 1 同时接通左边的黑棋 */
  assert.ok(Go.sameGroup(r1.board, [3, 5], [2, 5]), 'black 1 connects to left black');
});

t('变式：白粘上后仍 2 气，黑再打吃后提 6 子', function () {
  var l = findLesson('t-connect-die');
  var v = l.tree.variants[0];
  var b = Go.createBoard(9);
  v.fig.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  v.fig.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var r1 = Go.play(b, 3, 5, Go.BLACK);
  var r2 = Go.play(r1.board, 3, 7, Go.WHITE);
  assert.ok(r2.ok, 'white (3,7) connect legal');
  var g2 = Go.groupAt(r2.board, 3, 6);
  assert.strictEqual(g2.stones.length, 6, 'connected group has 6 stones');
  assert.strictEqual(g2.liberties.length, 2, 'connected group still has 2 liberties');
  var r3 = Go.play(r2.board, 1, 7, Go.BLACK);
  assert.ok(r3.ok, 'black (1,7) atari legal');
  var g3 = Go.groupAt(r3.board, 3, 6);
  assert.strictEqual(g3.liberties.length, 1, 'white group back in atari');
  var r4 = Go.play(r3.board, 2, 8, Go.BLACK);
  assert.ok(r4.ok, 'black (2,8) capture legal');
  assert.strictEqual(r4.captured.length, 6, 'captures all 6 white stones');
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
  var b = Go.createBoard(9);
  f.board.black.forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  f.board.white.forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  var ownedArea = function (sc) { return sc.stones.b + sc.territory.b; };
  var base = ownedArea(Go.estimateScore(b, 0));
  var r = Go.play(b, 3, 2, Go.BLACK);
  assert.ok(r.ok, 'black (3,2) legal');
  var after = ownedArea(Go.estimateScore(r.board, 0));
  assert.ok(after - base >= 5, 'gain >= 5, actual ' + (after - base));
});

t('t-endgame-gain 帧 2：先手打吃 (4,3) 合法', function () {
  var l = findLesson('t-endgame-gain');
  var f = l.tree.frames[1];
  assert.deepStrictEqual(f.at, [4, 3], 'frame 1 target is (4,3)');
  assert.strictEqual(f.verdict, 'good', 'frame 1 verdict is good');
  assert.ok(f.reveal, 'frame 1 has reveal');
  assert.ok(f.reveal.say, 'reveal say non-empty');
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

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
