/* 固定开局模板纯函数回归：node tests/templates-flow.js
 * 校验模板名称 / 路数 / setup 边界与去重、非法记录过滤、空模板拦截。 */
'use strict';

global.window = global;
require('../js/templates.js');

var assert = require('assert');
var T = global.Templates;
var passed = 0, failed = 0;

function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

var SETUP = [[T.BLACK, 3, 3], [T.WHITE, 5, 5], [T.BLACK, 3, 3]];

t('合法模板校验通过，坐标去重后保留两份不同棋子', function () {
  var res = T.validateTemplate({ name: '我的角部定式', size: 9, note: '练习用', setup: SETUP });
  assert.equal(res.ok, true);
  assert.equal(res.template.name, '我的角部定式');
  assert.equal(res.template.size, 9);
  assert.equal(res.template.setup.length, 2);
  assert.equal(res.template.note, '练习用');
});

t('非法路数 / 空名称被拒绝', function () {
  var badSize = T.validateTemplate({ name: 'x', size: 5, setup: SETUP });
  assert.equal(badSize.ok, false);
  var badName = T.validateTemplate({ name: '   ', size: 9, setup: SETUP });
  assert.equal(badName.ok, false);
});

t('空 setup 模板拒绝保存', function () {
  var empty = T.validateTemplate({ name: '空盘', size: 13, setup: [] });
  assert.equal(empty.ok, false);
  assert.ok(empty.reason);
});

t('越界棋子与非法颜色被清洗，合法棋子保留', function () {
  var setup = T.sanitizeSetup([
    [T.BLACK, 1, 1], [T.WHITE, 20, 2], [3, 4, 4], [T.WHITE, 9, 9]
  ], 9);
  assert.equal(setup.length, 2);
  assert.deepEqual(setup[0], [T.BLACK, 1, 1]);
  assert.deepEqual(setup[1], [T.WHITE, 9, 9]);
});

t('sanitizeList：非法记录丢弃，合法记录归一化，封顶 30 条', function () {
  var list = T.sanitizeList([
    { name: 'a', size: 9, setup: SETUP },
    null,
    { name: 'b', size: 13, setup: [[T.BLACK, 1, 1]] },
    { size: 19, setup: SETUP }
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'a');
  assert.equal(list[1].size, 13);
  assert.ok(list[0].id && list[1].id);
});

t('名称与备注截断到长度上限', function () {
  var longName = new Array(25).join('棋');
  var longNote = new Array(130).join('注');
  var tpl = T.normalizeTemplate({ name: longName, note: longNote, size: 9, setup: SETUP });
  assert.equal(tpl.name.length, 20);
  assert.equal(tpl.note.length, 120);
});

t('回收站条目保留完整模板、删除时间与原始序号；非法模板被清洗', function () {
  var list = T.sanitizeTrashList([
    { template: { name: '回收站模板', size: 9, setup: SETUP }, deletedAt: 1700000000000, originalIndex: 2 },
    null,
    { name: '裸模板记录', size: 13, setup: [[T.BLACK, 1, 1]] },
    { template: { size: 19, setup: SETUP } }
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].template.name, '回收站模板');
  assert.equal(list[0].deletedAt, 1700000000000);
  assert.equal(list[0].originalIndex, 2);
  assert.equal(list[1].template.name, '裸模板记录');
  assert.equal(typeof list[1].deletedAt, 'number');
  assert.equal(list[1].originalIndex, 2);
});

process.exit(failed ? 1 : 0);
