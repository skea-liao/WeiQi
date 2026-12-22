/* 错题本 + 危险预警 + 提示分层回归：node tests/review-book-flow.js
 * 覆盖：错题去重/分组/关联关卡/关卡清除；analyzeDanger 自杀/打吃/安全；hintLayers 三层字段。 */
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

var assert = require('assert');
var Go = global.Go;
var RB = global.ReviewBook;
var Coach = global.Coach;
var B = Go.BLACK, W = Go.WHITE;

var passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

t('错题合并：同关卡+类型+坐标去重，复习次数累加', function () {
  var entries = [
    { levelId: 'p-escape', pattern: 'missed-atari', coords: [1, 1], text: 'a', at: 1 },
    { levelId: 'p-escape', pattern: 'missed-atari', coords: [1, 1], text: 'a', at: 2 }
  ];
  var list = RB.mergeMistakes([], entries);
  assert.equal(list.length, 1);
  assert.equal(list[0].reviewCount, 2);
  assert.equal(list[0].at, 2);
});

t('错题合并：手动已掌握(solved)条目保留，不被新记录顶回待练', function () {
  var old = [{ id: 'm1', levelId: 'p-escape', pattern: 'captured', coords: [0, 0], solved: true, at: 1 }];
  var list = RB.mergeMistakes(old, [{ levelId: 'x', pattern: 'captured', coords: [2, 2], at: 2 }]);
  assert.equal(list.length, 2);
  assert.equal(list[0].solved, true);
  assert.equal(list[1].levelId, 'x');
});

t('分组：按模式聚合，数量降序，组内时间倒序', function () {
  var list = [
    { levelId: 'a', pattern: 'captured', coords: [0, 0], at: 1 },
    { levelId: 'b', pattern: 'missed-atari', coords: [0, 0], at: 1 },
    { levelId: 'c', pattern: 'missed-atari', coords: [1, 1], at: 3 },
    { levelId: 'd', pattern: 'missed-atari', coords: [2, 2], at: 2 }
  ];
  var groups = RB.groupMistakes(list);
  assert.equal(groups[0].key, 'missed-atari');
  assert.equal(groups[0].count, 3);
  assert.equal(groups[0].items[0].at, 3);
  assert.equal(groups[1].key, 'captured');
});

t('关联关卡：模式映射返回已存在关卡；tag 前缀按标签匹配', function () {
  var ids = RB.relatedLevelIds('missed-atari');
  assert.ok(ids.indexOf('p-capture-one') >= 0);
  var tagIds = RB.relatedLevelIds('tag:逃子');
  assert.deepEqual(tagIds, ['p-escape']);
});

t('清除关卡错题：removeLevelMistakes 只删指定关卡', function () {
  var list = [
    { levelId: 'p-escape', pattern: 'captured', coords: [0, 0] },
    { levelId: 'p-capture-one', pattern: 'captured', coords: [1, 1] }
  ];
  var rest = RB.removeLevelMistakes(list, 'p-escape');
  assert.equal(rest.length, 1);
  assert.equal(rest[0].levelId, 'p-capture-one');
});

t('过关自动清除：按关卡或类型清除未掌握，手动已掌握保留', function () {
  var list = [
    { id: 'a', levelId: 'p-escape', pattern: 'tag:逃子', coords: [0, 0], solved: false },
    { id: 'b', levelId: 'p-capture-one', pattern: 'missed-atari', coords: [1, 1], solved: false },
    { id: 'c', levelId: 'p-escape', pattern: 'tag:逃子', coords: [2, 2], solved: true }
  ];
  var rest = RB.clearPassedMistakes(list, 'p-escape', 'tag:逃子');
  assert.equal(rest.length, 2);
  assert.equal(rest[0].id, 'b');
  assert.equal(rest[1].id, 'c');
});

t('标记已掌握 / 取消掌握：只影响指定条目 id', function () {
  var list = [{ id: 'a', solved: false }, { id: 'b', solved: false }];
  var m = RB.setMastered(list, 'a', true);
  assert.equal(m[0].solved, true);
  assert.equal(m[1].solved, false);
  var back = RB.setMastered(m, 'a', false);
  assert.equal(back[0].solved, false);
  assert.equal(back[1].solved, false);
});

function boardWith(stones, size) {
  var b = Go.createBoard(size);
  stones.forEach(function (s) { b[s[1]][s[0]] = s[2]; });
  return b;
}

t('危险预警：自杀点返回 suicide', function () {
  var b = boardWith([[2, 1, W], [2, 3, W], [1, 2, W], [3, 2, W]], 5);
  var d = Coach.analyzeDanger(b, 2, 2, B, {});
  assert.ok(d);
  assert.equal(d.kind, 'suicide');
  assert.ok(d.text);
});

t('危险预警：开阔落子安全返回 null', function () {
  var b = Go.createBoard(5);
  var d = Coach.analyzeDanger(b, 2, 2, B, {});
  assert.strictEqual(d, null);
});

t('危险预警：落子后仅剩一气返回打吃/送吃预警', function () {
  // 黑锚点 (2,2) 被白三面围住，新子 (2,3) 接上后整体只剩 (1,3) 一气
  var b = boardWith([
    [1, 2, W], [3, 2, W], [2, 1, W],
    [3, 3, W], [2, 4, W],
    [2, 2, B]
  ], 5);
  var d = Coach.analyzeDanger(b, 2, 3, B, {});
  assert.ok(d);
  assert.ok(d.kind === 'atari' || d.kind === 'sacrifice');
  assert.ok(d.text);
});

t('提示分层：hintLayers 输出方向/形状/坐标三层', function () {
  var note = { zone: '左下角', phase: 'escape', headline: '救出被围的黑棋', keyPoint: [2, 3] };
  var layers = Coach.hintLayers(note);
  assert.equal(layers.direction, '左下角');
  assert.equal(layers.shape, '救出被打吃的棋');
  assert.deepEqual(layers.coord, [2, 3]);
  var empty = Coach.hintLayers(null);
  assert.deepEqual(empty, { direction: '', shape: '', coord: null });
});

process.exit(failed ? 1 : 0);
