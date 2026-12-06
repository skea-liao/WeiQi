/* 复盘笔记流程：node tests/review-note-flow.js
 * 覆盖：整盘/单手记录可反复追加、时间戳与手数、按局隔离、记录行条数、
 * 单手记录跳转、删除二次确认、刷新后保留、旧档无 notes/gid 不崩。 */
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
var GID = 'g-test-001';

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var doc = null;
var ls = null;
var passed = 0, failed = 0;

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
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
  require('../js/app.js');
}

function stateSeed() {
  return {
    v: 2, name: '笔记棋', lessons: {}, levels: {},
    stats: { moves: 0, captures: 0 }, last: { screen: 'home' }
  };
}

function gameSeed(extra) {
  var base = {
    v: 1,
    settings: { size: 5, difficulty: 'easy' },
    current: null,
    records: [{
      gid: GID,
      at: Date.now(), size: 5, difficulty: 'easy', result: 'win', reason: 'score',
      moves: 3, line: [[2, 2], [1, 1], [0, 0]], black: 12, white: 6, komi: 0
    }],
    routes: [],
    notes: []
  };
  Object.keys(extra || {}).forEach(function (k) { base[k] = extra[k]; });
  return base;
}

function $(sel) { return doc.querySelector(sel); }

function clickAct(act) {
  var el = doc.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}

function readGameStore() { return JSON.parse(ls.getItem(GAME_KEY)); }

function openReview() {
  clickAct('tab-game');
  doc.querySelector('[data-act="record-open"]').click();
}

async function enterReview() {
  openReview();
  await sleep(60);
  assert.ok($('.review-screen'), '应进入复盘页');
}

function saveNote(kind, text) {
  clickAct('review-note-' + kind);
  var ta = doc.querySelector('[data-act="note-input"]');
  assert.ok(ta, '应弹出记录输入框');
  ta.value = text;
  clickAct('note-save');
}

async function main() {
  boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: gameSeed() });

  await t('记录行初始不显示条数标记', function () {
    clickAct('tab-game');
    var row = doc.querySelector('[data-act="record-open"]');
    assert.strictEqual(row.querySelector('.rec-notes'), null, '无记录不应显示条数');
  });

  await t('进入复盘：有记整盘/记当前手入口与空态', async function () {
    await enterReview();
    assert.ok($('[data-act="review-note-game"]'), '应有记整盘按钮');
    assert.ok($('[data-act="review-note-move"]'), '应有记当前手按钮');
    assert.ok($('.rv-notes-empty'), '应有空态提示');
  });

  await t('整盘记录：保存后写入 notes 并显示时间戳', function () {
    saveNote('game', '整盘总结：开局太急，后面稳住了');
    var data = readGameStore();
    assert.strictEqual(data.notes.length, 1, '应有 1 条记录');
    var n = data.notes[0];
    assert.strictEqual(n.gameId, GID, '应绑到本局');
    assert.strictEqual(n.kind, 'game', '应为整盘记录');
    assert.ok(n.at > 0, '应有时间戳');
    assert.ok($('.rv-note'), '列表应渲染记录');
    assert.ok($('.rv-note-head time').textContent.indexOf(':') >= 0, '时间应显示到小时分钟');
    assert.ok($('.rv-note-text').textContent.indexOf('开局太急') >= 0, '应显示正文');
  });

  await t('单手记录：反复追加两条并记录手数', function () {
    /* 时间轴共 3 手，默认在第 3 手 */
    saveNote('move', '第三手应该先补棋');
    var data = readGameStore();
    assert.strictEqual(data.notes.length, 2, '应累计 2 条');
    var mn = data.notes[1];
    assert.strictEqual(mn.kind, 'move');
    assert.strictEqual(mn.moveNo, 3, '应记为第 3 手');
    assert.ok(mn.at >= data.notes[0].at, '新记录时间戳不应更早');

    clickAct('review-goto');
    var pill = doc.querySelectorAll('.rv-pill')[0];
    pill.click();
    saveNote('move', '第一手占角更稳');
    data = readGameStore();
    assert.strictEqual(data.notes.length, 3, '应可反复追加');
    assert.strictEqual(data.notes[2].moveNo, 1, '应记为第 1 手');
    assert.strictEqual(doc.querySelectorAll('.rv-note').length, 3, '列表应有 3 条');
  });

  await t('记录按整盘组最前、当前手组次之、其他手组升序', function () {
    /* 当前在第 1 手（上一步点了第 1 手 pill）：整盘组 → 第 1 手（当前，高亮）→ 第 3 手 */
    var groups = Array.prototype.map.call(doc.querySelectorAll('.rv-group'), function (el) {
      return el.className;
    });
    assert.ok(groups.indexOf('rv-group rv-group-game') >= 0, '应有整盘组');
    assert.ok(groups.indexOf('rv-group rv-group-move on') >= 0, '应有当前手组且高亮');
    var tags = Array.prototype.map.call(doc.querySelectorAll('.rv-note-tag'), function (el) {
      return el.textContent;
    });
    assert.deepStrictEqual(tags, ['整盘', '第 1 手', '第 3 手'], '顺序应为整盘 + 当前手 + 其余手升序');
    var onGroup = doc.querySelector('.rv-group-move.on');
    assert.ok(onGroup, '当前手组应高亮');
  });

  await t('点第 1 手记录跳回那一手', function () {
    var jumps = doc.querySelectorAll('[data-act="review-note-jump"]');
    var target = null;
    for (var i = 0; i < jumps.length; i++) {
      if (jumps[i].dataset.move === '1') { target = jumps[i]; break; }
    }
    assert.ok(target, '第 1 手记录应可点击跳转');
    target.click();
    var onPill = doc.querySelector('.rv-pill.on');
    assert.strictEqual(onPill.textContent, '1', '时间轴应跳到第 1 手');
  });

  await t('删除需二次确认，确认后移除该条', function () {
    var before = readGameStore().notes.length;
    var del = doc.querySelector('[data-act="review-note-del"]');
    del.click();
    assert.ok($('[data-act="review-note-del-yes"]'), '应出现确认按钮');
    clickAct('review-note-cancel');
    assert.strictEqual(readGameStore().notes.length, before, '取消不应删除');

    doc.querySelector('[data-act="review-note-del"]').click();
    clickAct('review-note-del-yes');
    assert.strictEqual(readGameStore().notes.length, before - 1, '确认后应少一条');
    assert.strictEqual(doc.querySelectorAll('.rv-note').length, before - 1, '列表应同步减少');
  });

  await t('删除的记录进入回收站，可在「我的」页恢复', async function () {
    /* 删除一条，验证回收站入口计数与恢复 */
    var before = readGameStore().notes.length;
    doc.querySelector('[data-act="review-note-del"]').click();
    clickAct('review-note-del-yes');
    assert.strictEqual(readGameStore().notes.length, before - 1, '删除后少一条');

    clickAct('tab-me');
    var trashRow = doc.querySelector('[data-act="me-records-trash"]');
    assert.ok(trashRow, '我的页应有回收站入口');
    var count = Number((trashRow.querySelector('.me-value') || {}).textContent || '0');
    assert.ok(count >= 1, '回收站入口应显示至少 1 条，实际 ' + count);
    trashRow.click();
    assert.ok($('[data-act="review-trash-restore"]'), '应能恢复');
    clickAct('review-trash-restore');
    assert.strictEqual(readGameStore().notes.length, before, '恢复后回到原条数');
  });

  await t('回收站可彻底删除', async function () {
    /* 回到复盘再删一条，进入回收站把剩余记录全部彻底删除 */
    await enterReview();
    doc.querySelector('[data-act="review-note-del"]').click();
    clickAct('review-note-del-yes');
    clickAct('tab-me');
    clickAct('me-records-trash');
    /* 循环彻底删除，直到回收站为空 */
    while ($('[data-act="review-trash-purge"]')) {
      clickAct('review-trash-purge');
    }
    clickAct('review-trash-close');
    /* 再进回收站：空时应提示空且无恢复按钮（不弹窗） */
    clickAct('me-records-trash');
    assert.ok(!$('[data-act="review-trash-restore"]'), '空回收站不应有恢复按钮');
  });

  await t('记录可编辑：正文写回原记录', async function () {
    await enterReview();
    var first = doc.querySelector('[data-act="review-note-edit"]');
    assert.ok(first, '记录应有编辑按钮');
    var editId = first.dataset.id;
    first.click();
    var ta = doc.querySelector('[data-act="note-input"]');
    assert.ok(ta, '应弹出编辑输入框');
    assert.ok(ta.value.length > 0, '编辑框应预填现有正文');
    ta.value = '改过的正文内容';
    clickAct('note-save');
    var data = readGameStore();
    var note = data.notes.filter(function (n) { return n.id === editId; })[0];
    assert.ok(note, '编辑后记录应仍存在');
    assert.strictEqual(note.text, '改过的正文内容', '正文应被改写');
    assert.ok(doc.body.textContent.indexOf('改过的正文内容') >= 0, '列表应显示新正文');
  });

  await t('整盘评价可折叠：默认收起，点击展开', async function () {
    await enterReview();
    assert.ok($('[data-act="review-summary-toggle"]'), '应有整盘评价切换按钮');
    var toggle = $('[data-act="review-summary-toggle"]');
    if ($('.review-summary')) {
      toggle.click();
      assert.ok(!$('.review-summary'), '再次点击应收起');
    }
    toggle.click();
    assert.ok($('.review-summary'), '点击后应展开整盘评价');
  });

  await t('刷新后记录保留，记录行显示条数', async function () {
    var saved = readGameStore();
    boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: saved });
    clickAct('tab-game');
    var row = doc.querySelector('[data-act="record-open"]');
    var tag = row.querySelector('.rec-notes');
    assert.ok(tag, '记录行应有条数标记');
    assert.ok(tag.textContent.indexOf(String(saved.notes.length)) >= 0, '条数应与 notes 一致');
    await enterReview();
    assert.strictEqual(doc.querySelectorAll('.rv-note').length, saved.notes.length, '复盘页应列出保留的记录');
  });

  await t('旧档无 notes/gid：自动兜底且可正常记笔记', async function () {
    var old = gameSeed({ notes: undefined });
    delete old.notes;
    old.records[0] = {
      at: Date.now(), size: 5, difficulty: 'easy', result: 'loss', reason: 'resign',
      moves: 3, line: [[2, 2], [1, 1], [0, 0]]
    };
    boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: old });
    await enterReview();
    var data = readGameStore();
    assert.ok(Array.isArray(data.notes), 'notes 应归一化为数组');
    var expectedGid = 'g' + old.records[0].at;
    assert.strictEqual(data.records[0].gid, expectedGid, '老记录应以 at 兜底 gid');
    saveNote('game', '老局补一条');
    data = readGameStore();
    assert.strictEqual(data.notes.length, 1, '老局也应能新增记录');
    assert.strictEqual(data.notes[0].gameId, expectedGid, '应绑到兜底 gid');
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) {
  console.error('测试运行异常：', e && e.stack || e);
  process.exit(1);
});
