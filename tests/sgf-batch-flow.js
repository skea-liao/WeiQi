/* 批量勾选 SGF 导出流程：node tests/sgf-batch-flow.js
 * 覆盖：勾选模式批量操作区 SGF 按钮位于归档按钮左侧；选中多条记录复用现有勾选状态；
 * 合集文本包含多个 GameTree，备注随记录带出；不存在的 gid 跳过并计入 missing；不恢复单卡片按钮。 */
'use strict';

global.window = global;

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');
require('../js/sgf.js');

var dom = require('./dom.js');
var assert = require('assert');

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';
var GID_A = 'g-batch-a';
var GID_B = 'g-batch-b';
var GID_C = 'g-batch-archived';

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var doc = null;
var ls = null;
var passed = 0, failed = 0;

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function record(gid, archived, memo) {
  return {
    gid: gid,
    at: Date.now(),
    size: 9,
    difficulty: 'easy',
    result: 'win',
    reason: 'score',
    moves: 2,
    line: [[2, 2], [1, 1]],
    black: 12,
    white: 6,
    komi: 0,
    archived: archived === true,
    memo: memo
  };
}

function boot(seed) {
  ls = dom.createLocalStorage();
  doc = dom.createDocument();
  function def(k, v) { Object.defineProperty(global, k, { value: v, configurable: true, writable: true }); }
  def('window', global);
  def('document', doc);
  def('navigator', { vibrate: function () {} });
  def('localStorage', ls);
  def('scrollTo', function () {});
  Object.keys(seed || {}).forEach(function (k) { ls.setItem(k, JSON.stringify(seed[k])); });
  delete require.cache[require.resolve('../js/app.js')];
  require('../js/core.js');
  require('../js/tree.js');
  require('../js/review.js');
  require('../js/level.js');
  require('../js/game.js');
  require('../js/classic-ui.js');
  require('../js/home-ui.js');
  require('../js/app.js');
}

function $(sel) { return doc.querySelector(sel); }
function clickAct(act) {
  var el = doc.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}
function clickRowSelect(gid) {
  var el = doc.querySelector('[data-act="review-select-row"][data-gid="' + gid + '"]');
  if (!el) throw new Error('找不到勾选行 ' + gid);
  el.click();
}

async function main() {
  boot({
    [STATE_KEY]: { v: 2, name: '批量 SGF 测试', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 }, last: { screen: 'home' } },
    [GAME_KEY]: {
      v: 1,
      settings: { size: 9, difficulty: 'easy' },
      current: null,
      records: [
        record(GID_A, false, '甲局复盘'),
        record(GID_B, false, '乙局复盘'),
        record(GID_C, true, '旧棋归档')
      ],
      routes: [],
      notes: [
        { id: 'n1', gameId: GID_A, kind: 'game', moveNo: 0, text: '甲局全局备注', at: 1 },
        { id: 'n2', gameId: GID_B, kind: 'move', moveNo: 1, text: '乙局首手评论', at: 2 }
      ]
    }
  });

  await t('勾选模式操作区：SGF 按钮在归档按钮左侧，未选中时禁用', function () {
    clickAct('tab-review');
    clickAct('review-archive-mode');
    var actions = $('.review-select-actions');
    assert.ok(actions, '应渲染批量操作区');
    var children = Array.prototype.slice.call(actions.children);
    var acts = children.map(function (el) { return el.dataset.act; });
    assert.deepStrictEqual(acts, ['review-select-all', 'review-export-sgf-selected', 'review-archive-selected'],
      'SGF 按钮应位于归档所选按钮左侧');
    var sgfBtn = $('[data-act="review-export-sgf-selected"]');
    assert.ok(sgfBtn.hasAttribute('disabled'), '未勾选记录时 SGF 按钮应禁用');
  });

  await t('勾选两条记录后复用选中 gid 集合，按钮计数更新', function () {
    clickRowSelect(GID_A);
    clickRowSelect(GID_B);
    assert.deepStrictEqual(getReviewSelectedGids(), [GID_A, GID_B], '选中 gid 顺序应与勾选一致');
    var sgfBtn = $('[data-act="review-export-sgf-selected"]');
    assert.ok(!sgfBtn.hasAttribute('disabled'), '勾选后 SGF 按钮应可用');
    assert.ok(sgfBtn.textContent.indexOf('2') >= 0, '按钮文案应显示选中条数 2');
  });

  await t('合集编码：两条记录各成一个 GameTree，备注与标题随记录带出，幽灵 gid 跳过', function () {
    setReviewSelectedGids([GID_A, GID_B, 'ghost-gid']);
    var bundle = selectedSgfCollection();
    assert.strictEqual(bundle.count, 2, '只编码存在的两条记录');
    assert.deepStrictEqual(bundle.missing, ['ghost-gid'], '找不到的 gid 计入 missing');
    var trees = bundle.text.match(/\(/g) || [];
    assert.strictEqual(trees.length, 2, '合集应包含两个 GameTree');
    assert.ok(bundle.text.indexOf('甲局复盘') >= 0, '首局备注应进入合集');
    assert.ok(bundle.text.indexOf('乙局复盘') >= 0, '次局备注应进入合集');
    assert.ok(bundle.text.indexOf('甲局全局备注') >= 0, '首局全局备注应进入根节点');
    assert.ok(bundle.text.indexOf('乙局首手评论') >= 0, '次局手备注应挂入手节点');
  });

  await t('点击批量导出动作：合集文本挂到全局供下载，与编码结果一致', function () {
    setReviewSelectedGids([GID_A, GID_B]);
    var expected = selectedSgfCollection().text;
    clickAct('review-export-sgf-selected');
    assert.strictEqual(window.__weiqiSgfText, expected, '导出文本应与合集编码结果一致');
    assert.ok(window.__weiqiSgfText.charAt(0) === '(' && window.__weiqiSgfText.slice(-1) === ')', '合集应为完整 SGF 文本');
  });

  await t('不恢复单卡片 SGF 按钮：记录行上不存在单条导出入口', function () {
    assert.ok(!$('[data-act="review-export-sgf"]'), '单卡片 SGF 按钮不应出现');
  });

  await sleep(60);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\n批量勾选 SGF 导出流程全部通过。');
}

main();
