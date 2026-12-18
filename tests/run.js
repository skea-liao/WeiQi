/* 零依赖测试：node tests/run.js
 * engine / ai / board 的纯函数回归 */
'use strict';

require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');

var Go = globalThis.Go;
var GoAI = globalThis.GoAI;
var BoardHit = globalThis.BoardHit;
var assert = require('assert');

var passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function board(size, black, white) {
  var b = Go.createBoard(size);
  (black || []).forEach(function (p) { b[p[1]][p[0]] = Go.BLACK; });
  (white || []).forEach(function (p) { b[p[1]][p[0]] = Go.WHITE; });
  return b;
}

console.log('engine');
t('落子提子：堵最后一口气吃掉白子', function () {
  var b = board(9, [[3, 4], [4, 3], [4, 5]], [[4, 4]]);
  var r = Go.play(b, 5, 4, Go.BLACK);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.captured.length, 1);
  assert.strictEqual(r.board[4][4], Go.EMPTY);
});

t('禁着点：四面受敌不能自杀', function () {
  var b = board(9, [], [[3, 4], [4, 3], [5, 4], [4, 5]]);
  var r = Go.play(b, 4, 4, Go.BLACK);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'suicide');
});

t('占点：已有棋子的点不能下', function () {
  var b = board(9, [[4, 4]], []);
  var r = Go.play(b, 4, 4, Go.WHITE);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'occupied');
});

t('越界：棋盘外不能下', function () {
  var b = board(5, [], []);
  assert.strictEqual(Go.play(b, 5, 0, Go.BLACK).reason, 'out');
});

t('打劫：提子后形成劫点，立即回提被禁', function () {
  var b = board(5, [[1, 0], [0, 1], [1, 2]], [[1, 1], [2, 0], [2, 2], [3, 1]]);
  var r = Go.play(b, 2, 1, Go.BLACK);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.captured.length, 1);
  assert.deepStrictEqual(r.ko, [1, 1]);
  var back = Go.play(r.board, 1, 1, Go.WHITE, { koPoint: r.ko });
  assert.strictEqual(back.ok, false);
  assert.strictEqual(back.reason, 'ko');
});

t('groupAt：连在一起的棋共享气', function () {
  var b = board(9, [[3, 4], [4, 4], [5, 4]], []);
  var g = Go.groupAt(b, 4, 4);
  assert.strictEqual(g.stones.length, 3);
  assert.strictEqual(g.liberties.length, 8);
});

t('encode/decode 往返一致', function () {
  var b = board(9, [[2, 2]], [[6, 6]]);
  var d = Go.decode(Go.encode(b), 9);
  assert.deepStrictEqual(d, b);
});

console.log('engine: 眼位与死活');
t('真眼：被己方围住的空点是眼', function () {
  var b = board(9, [[1, 0], [0, 1], [2, 1], [1, 2]], []);
  assert.strictEqual(Go.eyeAt(b, 1, 1, Go.BLACK), true);
});

t('假眼：对角有对方子则不是真眼', function () {
  var b = board(9, [[1, 0], [0, 1], [2, 1], [1, 2]], [[2, 2], [0, 2], [2, 0], [0, 0]]);
  assert.strictEqual(Go.eyeAt(b, 1, 1, Go.BLACK), false);
});

t('两只真眼是活棋', function () {
  var b = board(9,
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [4, 1], [2, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]], []);
  assert.strictEqual(Go.groupStatus(b, 1, 0), 'alive');
});

t('一口气且无眼是死棋', function () {
  var b = board(9, [[4, 4]], [[3, 4], [4, 3], [5, 4]]);
  assert.strictEqual(Go.groupStatus(b, 4, 4), 'dead');
});

t('estimateScore：死子被移除并计入对方', function () {
  /* 黑围角，角内一颗白死子 */
  var b = board(9,
    [[1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
    [[1, 1]]);
  var sc = Go.estimateScore(b, 0);
  assert.strictEqual(sc.dead.w, 1);
  assert.ok(sc.black > sc.white);
  assert.ok(sc.details, '结算结果应附坐标明细');
  assert.strictEqual(sc.details.live.b.length, sc.stones.b);
  assert.strictEqual(sc.details.live.w.length, sc.stones.w);
  assert.strictEqual(sc.details.territory.b.length, sc.territory.b);
  assert.strictEqual(sc.details.territory.w.length, sc.territory.w);
  assert.strictEqual(sc.details.dead.w.length, sc.dead.w);
});

t('scoreDetails：双方接触的中立空点各半计入双方', function () {
  var black = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [0, 3], [1, 3], [0, 4], [1, 4], [2, 4]];
  var white = [[3, 0], [4, 0], [3, 1], [4, 1], [3, 2], [4, 2], [3, 3], [4, 3], [3, 4], [4, 4]];
  var b = board(5, black, white);
  assert.strictEqual(Go.groupStatus(b, 0, 0), 'seki');
  assert.strictEqual(Go.groupStatus(b, 3, 0), 'seki');
  var d = Go.scoreDetails(b, 0);
  assert.strictEqual(d.live.b.length, 13);
  assert.strictEqual(d.live.w.length, 10);
  assert.strictEqual(d.neutralCount, 2);
  assert.strictEqual(d.neutralShare, 1);
  assert.strictEqual(d.black, 14);
  assert.strictEqual(d.white, 11);
});

t('legalMoves：空棋盘 9 路有 81 个合法点', function () {
  var b = Go.createBoard(9);
  assert.strictEqual(Go.legalMoves(b, Go.BLACK).length, 81);
});

console.log('ai');
t('chooseMove：空棋盘会选星位附近', function () {
  var b = Go.createBoard(9);
  var mv = GoAI.chooseMove(b, Go.BLACK, { difficulty: 'normal' });
  assert.ok(mv && mv.x >= 0 && mv.x < 9 && mv.y >= 0 && mv.y < 9);
});

t('chooseMove：能吃掉对方时会吃', function () {
  var b = board(9, [[3, 4], [4, 3], [4, 5]], [[4, 4]]);
  var mv = GoAI.chooseMove(b, Go.BLACK, { difficulty: 'hard' });
  assert.deepStrictEqual([mv.x, mv.y], [5, 4]);
});

t('AI：先手吃住被打吃的白棋', function () {
  /* 白 (7,8)(8,7) 相连只剩一口气，黑下 (8,8) 即可吃掉 */
  var b = board(9, [[7, 7], [8, 6], [6, 8]], [[7, 8], [8, 7]]);
  for (var i = 0; i < 5; i++) {
    var mv = GoAI.chooseMove(b, Go.BLACK, { difficulty: 'hard' });
    assert(mv && mv.x === 8 && mv.y === 8, '应下 (8,8) 吃白，实际 ' + JSON.stringify(mv));
  }
});

t('AI：不把棋送进必死的虎口', function () {
  /* (4,3) 是陷阱：黑下进去后整块只剩 (4,5) 一口气，白下 (4,5) 即可提光。 */
  var b = board(9, [[3, 3], [4, 4]], [[2, 3], [3, 2], [3, 4], [5, 3], [4, 2], [5, 4]]);
  var mv = GoAI.chooseMove(b, Go.BLACK, { difficulty: 'hard' });
  assert(!(mv && mv.x === 4 && mv.y === 3), '不应下 (4,3) 送死，实际 ' + JSON.stringify(mv));
});

t('AI：候选点全部合法（不含自杀点）', function () {
  var b = board(9, [], [[3, 4], [4, 3], [5, 4], [4, 5]]);
  var legal = {};
  Go.legalMoves(b, Go.BLACK, null).forEach(function (p) { legal[p.x + ',' + p.y] = 1; });
  for (var i = 0; i < 20; i++) {
    var mv = GoAI.chooseMove(b, Go.BLACK, { difficulty: 'normal' });
    if (!mv) continue;
    assert(legal[mv.x + ',' + mv.y], '着手 (' + mv.x + ',' + mv.y + ') 必须是合法点');
  }
});

t('AI：终局只剩自紧气坏棋时，挑战档也应停一手', function () {
  var b = Go.decode('112222022/011212222/101111222/111112212/121011111/222111210/222212211/222222221/202222021', 9);
  assert(Go.legalMoves(b, Go.WHITE, null).length > 0, '局面应仍有合法点，用于覆盖“有合法点但应停手”的分支');
  for (var i = 0; i < 5; i++) {
    var mv = GoAI.chooseMove(b, Go.WHITE, { difficulty: 'master' });
    assert.strictEqual(mv, null, '全盘坏棋时 AI 应停一手，实际 ' + JSON.stringify(mv));
  }
});

t('难度归一：旧档映射到初级 / 中级 / 高级', function () {
  assert.strictEqual(GoAI.normalizeLevel('easy'), 'novice');
  assert.strictEqual(GoAI.normalizeLevel('beginner'), 'novice');
  assert.strictEqual(GoAI.normalizeLevel('normal'), 'intermediate');
  assert.strictEqual(GoAI.normalizeLevel('hard'), 'advanced');
  assert.strictEqual(GoAI.normalizeLevel('master'), 'advanced');
});

t('三档搜索参数逐级增强', function () {
  var novice = GoAI.levelConfig('novice');
  var intermediate = GoAI.levelConfig('intermediate');
  var advanced = GoAI.levelConfig('advanced');
  assert(novice.searchNodes < intermediate.searchNodes, '中级节点预算应高于初级');
  assert(intermediate.searchNodes < advanced.searchNodes, '高级节点预算应高于中级');
  assert(novice.noise > intermediate.noise && intermediate.noise > advanced.noise, '随机噪声应逐级下降');
  assert(intermediate.oppTop >= novice.oppTop && advanced.oppTop >= intermediate.oppTop, '对手候选宽度应逐级加宽');
  assert(advanced.depth > intermediate.depth, '高级应比中级多一层推演');
});

console.log('board');
t('hitPoint：点在交叉点上命中', function () {
  var rect = { left: 0, top: 0, width: 900, height: 900 };
  var h = BoardHit.hitPoint(rect, 9, 450, 450);
  assert.strictEqual(h.valid, true);
  assert.deepStrictEqual([h.x, h.y], [4, 4]);
});

t('hitPoint：点在两线中间视为无效', function () {
  var rect = { left: 0, top: 0, width: 900, height: 900 };
  var h = BoardHit.hitPoint(rect, 9, 450, 400);
  assert.strictEqual(h.valid, false);
});

t('clampPoint：越界坐标被夹回棋盘', function () {
  assert.deepStrictEqual(BoardHit.clampPoint(9, -3, 99), { x: 0, y: 8 });
});

console.log('engine · analyzeLife 局部死活');
t('直三：白先点眼为死，黑占中点后做活', function () {
  var black = [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]];
  var white = [];
  for (var y = 0; y <= 6; y++) white.push([1, y], [5, y]);
  for (var x = 1; x <= 5; x++) white.push([x, 0], [x, 6]);
  var b = board(9, black, white);
  var r1 = Go.analyzeLife(b, 3, 1, { toMove: Go.WHITE });
  assert.strictEqual(r1.status, 'dead', '白先点眼应为死');
  var b1 = Go.play(b, 3, 3, Go.BLACK).board;
  var r2 = Go.analyzeLife(b1, 3, 1, { toMove: Go.WHITE });
  assert.strictEqual(r2.alive, true, '黑占中点后应为活');
  var b2 = Go.play(b, 3, 2, Go.BLACK).board;
  var r3 = Go.analyzeLife(b2, 3, 1, { toMove: Go.WHITE });
  assert.strictEqual(r3.status, 'dead', '黑误走后仍为死');
});

t('白直三：黑点中后白死', function () {
  var white = [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]];
  var black = [];
  for (var y = 0; y <= 6; y++) black.push([1, y], [5, y]);
  for (var x = 1; x <= 5; x++) black.push([x, 0], [x, 6]);
  var b = board(9, black, white);
  var r1 = Go.analyzeLife(b, 3, 1, { attacker: Go.BLACK, toMove: Go.WHITE });
  assert.strictEqual(r1.alive, true, '白先可活');
  var b1 = Go.play(b, 3, 3, Go.BLACK).board;
  var r2 = Go.analyzeLife(b1, 3, 1, { attacker: Go.BLACK, toMove: Go.WHITE });
  assert.strictEqual(r2.status, 'dead', '黑点中后应为死');
});

console.log('engine · 官子关卡');
t('官子：黑 (3,2) 封角增益 >= 5 目', function () {
  var black = [[1, 0], [2, 0], [3, 0], [0, 1], [0, 2], [0, 3], [3, 1], [1, 3], [2, 3], [3, 3]];
  var white = [[5, 1], [5, 2], [5, 3], [6, 2], [4, 4], [5, 4], [6, 4], [7, 2], [7, 3], [7, 4], [4, 2]];
  var ownedArea = function (sc) { return sc.stones.b + sc.territory.b; };
  var b = board(9, black, white);
  var base = ownedArea(Go.estimateScore(b, 0));
  var r = Go.play(b, 3, 2, Go.BLACK);
  assert.strictEqual(r.ok, true);
  var after = ownedArea(Go.estimateScore(r.board, 0));
  assert.ok(after - base >= 5, '增益应 >= 5 目，实际 ' + (after - base));
});

console.log('engine · 终局死子判定');
t('findDeadStones：直三黑块白先判死并整块标出', function () {
  var black = [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]];
  var white = [];
  for (var y = 0; y <= 6; y++) white.push([1, y], [5, y]);
  for (var x = 1; x <= 5; x++) white.push([x, 0], [x, 6]);
  var b = board(9, black, white);
  var dead = Go.findDeadStones(b, { maxLibs: 5 });
  assert.strictEqual(dead['3,1'], true, '直三黑块应判死');
  assert.strictEqual(Object.keys(dead).length, 12, '整块 12 子都应标记');
});

t('estimateScore：传入 deadSet 优先移除死子', function () {
  /* 静态 groupStatus 判不出这块死棋（气有 3 口），但 analyzeLife 能 */
  var black = [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]];
  var white = [];
  for (var y = 0; y <= 6; y++) white.push([1, y], [5, y]);
  for (var x = 1; x <= 5; x++) white.push([x, 0], [x, 6]);
  var b = board(9, black, white);
  var before = Go.estimateScore(b, 0);
  var dead = Go.findDeadStones(b, { maxLibs: 5 });
  var after = Go.estimateScore(b, 0, dead);
  assert.ok(after.dead.b > 0, '应移除黑死子');
  assert.ok(after.black < before.black, '死子不应计入黑方活子与地');
});

console.log('engine · 局面静态评估 evaluatePosition');
t('evaluatePosition：已知简单局面 diff 方向与死子数', function () {
  var b = board(9, [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 2]], [[8, 8], [7, 8]]);
  var ep = Go.evaluatePosition(b, 0, { light: false });
  assert.ok(ep.diff > 0, '黑多子应领先');
  assert.strictEqual(ep.dead, 0, '无死子');
  assert.ok(ep.blackStones === 6 && ep.whiteStones === 2, '子数正确');
});
t('evaluatePosition：轻量模式跳过厚薄微调', function () {
  var b = board(9, [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 2]], [[8, 8], [7, 8]]);
  var full = Go.evaluatePosition(b, 0, { light: false });
  var light = Go.evaluatePosition(b, 0, { light: true });
  assert.ok(full.black >= light.black && full.white >= light.white, '厚薄微调只增不减');
  assert.strictEqual(full.dead, light.dead, '死子口径一致');
});
t('evaluatePosition：单方包围空计入己方地，双方接触空为中立', function () {
  /* 黑围住左上一块独立空（无白子接触） */
  var black = [[0, 0], [1, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [3, 0], [2, 0]];
  var b = board(9, black, []);
  var ep = Go.evaluatePosition(b, 0, { light: true });
  assert.ok(ep.blackTerritory > 0, '单方包围的空应计入黑地');
  assert.strictEqual(ep.whiteTerritory, 0, '白无子无地');
  /* 双方接触的空（黑左上、白右下，中间大片中立） */
  var b2 = board(9, [[0, 0], [1, 0], [0, 1]], [[8, 8], [7, 8], [8, 7]]);
  var ep2 = Go.evaluatePosition(b2, 0, { light: true });
  assert.ok(ep2.neutral > 0, '双方接触的大片空应为中立');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
