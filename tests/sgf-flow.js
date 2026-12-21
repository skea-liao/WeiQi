/* SGF 导出回归：node tests/sgf-flow.js
 * 覆盖：表头（尺寸/黑白方/胜负/贴目）、逐手坐标、pass 空坐标、根节点与手节点评论、
 * 预置黑子/白子、字符转义；并校验现有 JSON 存档导出/导入往返不受影响。 */
'use strict';

global.window = global;

require('../js/store.js');
require('../js/sgf.js');

var assert = require('assert');
var Store = global.Store;
var SGF = global.SGF;

var passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

var gameRec = {
  gid: 'g1', size: 9, difficulty: 'novice',
  result: 'win', black: 18, white: 12, komi: 7.5,
  memo: '练习局',
  line: [[4, 4], [0, 0], null, [8, 8]]
};
var gameNotes = [
  { kind: 'game', text: '全局备注' },
  { kind: 'move', moveNo: 2, text: '第二手评论' }
];

t('坐标映射：中心与角点转换为 SGF 字母坐标', function () {
  assert.strictEqual(SGF.coord(4, 4), 'ee');
  assert.strictEqual(SGF.coord(0, 0), 'aa');
  assert.strictEqual(SGF.coord(8, 8), 'ii');
  assert.strictEqual(SGF.coord(-1, 0), '');
});

t('普通对局：表头含尺寸、黑白方、胜负与贴目', function () {
  var sgf = SGF.encode(gameRec, gameNotes);
  assert.ok(sgf.indexOf('SZ[9]') >= 0);
  assert.ok(sgf.indexOf('PB[黑方]') >= 0);
  assert.ok(sgf.indexOf('PW[白方]') >= 0);
  assert.ok(sgf.indexOf('RE[B+6]') >= 0);
  assert.ok(sgf.indexOf('KM[7.5]') >= 0);
  assert.ok(sgf.charAt(0) === '(' && sgf.charAt(sgf.length - 1) === ')');
});

t('普通对局：逐手 B/W 坐标，pass 为空坐标', function () {
  var sgf = SGF.encode(gameRec, gameNotes);
  assert.ok(sgf.indexOf(';B[ee]') >= 0);
  assert.ok(sgf.indexOf(';W[aa]') >= 0);
  assert.ok(sgf.indexOf(';B[]') >= 0);
  assert.ok(sgf.indexOf(';W[ii]') >= 0);
});

t('评论：对局备注进根节点，手备注挂到对应手节点', function () {
  var sgf = SGF.encode(gameRec, gameNotes);
  assert.ok(sgf.indexOf('C[练习局\n全局备注]') >= 0);
  var wNode = ';W[aa]C[第二手评论]';
  assert.ok(sgf.indexOf(wNode) >= 0, '第二手评论应挂在白棋第二手节点上');
});

var routeRec = {
  gid: 'r1', size: 13, classicId: 'c1',
  setup: [[1, 2, 3], [2, 5, 6]],
  moves: [[3, 3], [6, 6]],
  result: { outcome: 'loss', score: { black: 4, white: 9, komi: 7.5 } }
};

t('经典路线：预置黑白子写 AB/AW，胜负按比分生成 RE', function () {
  var sgf = SGF.encode(routeRec, []);
  assert.ok(sgf.indexOf('AB[cd]') >= 0, '黑子 (2,3) 应为 cd');
  assert.ok(sgf.indexOf('AW[fg]') >= 0, '白子 (5,6) 应为 fg');
  assert.ok(sgf.indexOf('RE[W+5]') >= 0);
  assert.ok(sgf.indexOf(';B[dd]') >= 0);
  assert.ok(sgf.indexOf(';W[gg]') >= 0);
});

t('字符转义：反斜杠与右括号在评论中被转义', function () {
  var sgf = SGF.encode({ size: 9, line: [] }, [{ kind: 'game', text: 'a]b\\c' }]);
  assert.ok(sgf.indexOf('C[a\\]b\\\\c]') >= 0);
});

t('合集编码：多条记录拼成多个 GameTree，顺序与表头保留', function () {
  var many = SGF.encodeMany([{ rec: gameRec, notes: gameNotes }, { rec: routeRec, notes: [] }]);
  var trees = many.match(/\(/g) || [];
  assert.strictEqual(trees.length, 2, '合集应包含两个 GameTree');
  assert.ok(many.indexOf('SZ[9]') >= 0 && many.indexOf('SZ[13]') >= 0, '两条记录的棋盘尺寸都应保留');
  assert.ok(many.indexOf(';B[ee]') >= 0, '首局手坐标应保留');
  assert.ok(many.indexOf(';B[dd]') >= 0, '次局手坐标应保留');
  assert.strictEqual(SGF.encodeMany([]), '', '空选择应返回空文本');
  assert.strictEqual(SGF.encodeMany([null]), '', '空条目应被跳过');
});

t('JSON 存档往返：记录字段完整保留，导入校验通过', function () {
  var payload = Store.buildExport(
    { name: '测试棋', lessons: {}, levels: {}, stats: {}, mistakes: [] },
    { records: [gameRec], routes: [routeRec], notes: gameNotes, settings: {}, current: null }
  );
  var chk = Store.validateImport(payload);
  assert.ok(chk.ok, chk.reason);
  assert.deepStrictEqual(payload.game.records[0].line, gameRec.line);
  assert.deepStrictEqual(payload.game.routes[0].moves, routeRec.moves);
  assert.strictEqual(payload.game.notes.length, gameNotes.length);
});

process.exit(failed ? 1 : 0);
