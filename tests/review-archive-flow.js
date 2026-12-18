/* 复盘归档与备注流程：node tests/review-archive-flow.js
 * 覆盖：归档后离开默认复盘列表、归档页可恢复、备注写入卡片并参与搜索、归档记录不进入默认筛选。 */
'use strict';

global.window = global;

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');

var dom = require('./dom.js');
var assert = require('assert');

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';
var OPEN_GID = 'g-open-memo';
var ARCHIVE_GID = 'g-archived-memo';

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
    size: 5,
    difficulty: 'easy',
    result: 'win',
    reason: 'score',
    moves: 3,
    line: [[2, 2], [1, 1], [0, 0]],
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
function $$(sel) { return Array.prototype.slice.call(doc.querySelectorAll(sel)); }
function readGameStore() { return JSON.parse(ls.getItem(GAME_KEY)); }
function clickAct(act) {
  var el = doc.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}
function clickArchiveList() {
  clickAct('tab-me');
  var el = doc.querySelector('[data-act="me-records-archive"]');
  if (!el) throw new Error('找不到「复盘归档」入口');
  el.click();
}
function clickGid(act, gid) {
  var el = doc.querySelector('[data-act="' + act + '"][data-gid="' + gid + '"]');
  if (!el) throw new Error('找不到 ' + act + ' / ' + gid);
  el.click();
  return el;
}
function rowFor(gid) {
  return doc.querySelector('[data-act="record-open"][data-gid="' + gid + '"]');
}

async function main() {
  boot({
    [STATE_KEY]: { v: 2, name: '归档测试', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 }, last: { screen: 'home' } },
    [GAME_KEY]: {
      v: 1,
      settings: { size: 5, difficulty: 'easy' },
      current: null,
      records: [record(OPEN_GID, false, '开局漏吃白二子'), record(ARCHIVE_GID, true, '旧棋待以后回看')],
      routes: [],
      notes: []
    }
  });

  await t('默认列表只显示未归档记录，并展示备注', function () {
    clickAct('tab-review');
    assert.ok(rowFor(OPEN_GID), '未归档记录应在默认列表');
    assert.ok(!rowFor(ARCHIVE_GID), '已归档记录不应出现在默认列表');
    assert.ok(rowFor(OPEN_GID).textContent.indexOf('开局漏吃白二子') >= 0, '卡片应显示手动备注');
  });

  await t('归档记录在归档页显示，默认搜索不命中归档备注', function () {
    setReviewSearchQuery('旧棋待以后回看');
    clickAct('tab-review');
    assert.ok(!rowFor(ARCHIVE_GID), '默认列表的搜索不应命中归档记录');
    clickArchiveList();
    var archivedRow = rowFor(ARCHIVE_GID);
    assert.ok(archivedRow, '归档页应显示已归档记录');
    assert.ok(archivedRow.textContent.indexOf('旧棋待以后回看') >= 0, '归档卡片应显示备注');
    setReviewSearchQuery('');
  });

  await t('归档后可从归档页恢复回默认列表', function () {
    clickGid('review-restore', ARCHIVE_GID);
    clickAct('tab-review');
    assert.ok(rowFor(ARCHIVE_GID), '恢复后记录应回到默认列表');
    var data = readGameStore();
    var restored = data.records.filter(function (r) { return r.gid === ARCHIVE_GID; })[0];
    assert.strictEqual(restored.archived, false, '存档中的归档标记应清除');
  });

  await t('备注弹窗保存后写回记录并显示在卡片上', function () {
    clickGid('review-memo-edit', ARCHIVE_GID);
    var input = $('#review-memo-input');
    assert.ok(input, '应打开备注输入框');
    assert.ok(input.value.indexOf('旧棋待以后回看') >= 0, '应预填原备注');
    input.value = '边角连接需要补棋，重点看第 6 手';
    clickGid('review-memo-save', ARCHIVE_GID);
    var data = readGameStore();
    var saved = data.records.filter(function (r) { return r.gid === ARCHIVE_GID; })[0];
    assert.strictEqual(saved.memo, '边角连接需要补棋，重点看第 6 手', '备注应持久化');
    assert.ok(rowFor(ARCHIVE_GID).textContent.indexOf('边角连接需要补棋') >= 0, '卡片应显示新备注');
  });

  await t('勾选模式可批量归档，归档页出现后默认列表隐藏', function () {
    clickAct('review-archive-mode');
    var selectRow = doc.querySelector('[data-act="review-select-row"][data-gid="' + OPEN_GID + '"]');
    assert.ok(selectRow, '勾选模式应显示可勾选的未归档记录');
    selectRow.click();
    clickAct('review-archive-selected');
    assert.ok(!rowFor(OPEN_GID), '归档后默认列表应隐藏该记录');
    clickArchiveList();
    assert.ok(rowFor(OPEN_GID), '归档页应显示刚归档的记录');
    var data = readGameStore();
    var archived = data.records.filter(function (r) { return r.gid === OPEN_GID; })[0];
    assert.strictEqual(archived.archived, true, '存档中的归档标记应置为 true');
  });

  await sleep(60);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\n归档与备注流程全部通过。');
}

main();
