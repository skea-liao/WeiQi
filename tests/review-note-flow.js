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
  require('../js/core.js');

  require('../js/tree.js');

  require('../js/review.js');

  require('../js/level.js');

  require('../js/game.js');

  require('../js/classic-ui.js');

  require('../js/home-ui.js');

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
  clickAct('tab-review');
  doc.querySelector('[data-act="record-open"]').click();
}

async function enterReview() {
  openReview();
  await sleep(60);
  assert.ok($('.review-screen'), '应进入复盘页');
}

function applyFilter(key, value) {
  clickAct('review-filter-open');
  var option = doc.querySelector('[data-act="review-filter-option"][data-key="' + key + '"][data-value="' + value + '"]');
  assert.ok(option, '缺少筛选项 ' + key + '=' + value);
  option.click();
  clickAct('review-filter-apply');
}

function note(id, gid, text) {
  return { id: id, gameId: gid, kind: 'game', moveNo: 0, text: text, at: Date.now() };
}

function saveNote(kind, text) {
  clickAct('review-note-' + kind);
  var ta = $('#review-note-input');
  assert.ok(ta, '应弹出记录输入框');
  ta.value = text;
  clickAct('review-note-save');
}

async function main() {
  boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: gameSeed() });

  await t('记录行初始不显示条数标记', function () {
    clickAct('tab-review');
    var row = doc.querySelector('[data-act="record-open"]');
    assert.strictEqual(row.querySelector('.rec-notes'), null, '无记录不应显示条数');
  });

  await t('进入复盘：有记整盘/记当前手入口与空态', async function () {
    await enterReview();
    assert.ok($('[data-act="review-note-game"]'), '应有记整盘按钮');
    assert.ok($('[data-act="review-note-move"]'), '应有记当前手按钮');
    assert.ok($('.rv-notes-empty'), '应有空态提示');
    assert.strictEqual($('.rv-pill.on').textContent, '1', '复盘应从第一手开始');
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
    /* 时间轴共 3 手，默认停在第 1 手 */
    saveNote('move', '第一手占角更稳');
    var data = readGameStore();
    assert.strictEqual(data.notes.length, 2, '应累计 2 条');
    var mn = data.notes[1];
    assert.strictEqual(mn.kind, 'move');
    assert.strictEqual(mn.moveNo, 1, '应记为第 1 手');
    assert.ok(mn.at >= data.notes[0].at, '新记录时间戳不应更早');

    var pill = doc.querySelectorAll('.rv-pill')[2];
    pill.click();
    saveNote('move', '第三手应该先补棋');
    data = readGameStore();
    assert.strictEqual(data.notes.length, 3, '应可反复追加');
    assert.strictEqual(data.notes[2].moveNo, 3, '应记为第 3 手');
    assert.strictEqual(doc.querySelectorAll('.rv-note').length, 3, '列表应有 3 条');
  });

  await t('记录按本手在前、全盘在后排列', function () {
    var tags = Array.prototype.map.call(doc.querySelectorAll('.rv-note-tag'), function (el) {
      return el.textContent;
    });
    assert.deepStrictEqual(tags, ['第 3 手', '整盘', '第 1 手'], '顺序应为本手 + 整盘 + 其余手数升序');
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

  await t('删除移入回收站：确认后 notes 少一条、回收站有一条', function () {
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
    var trash = JSON.parse(ls.getItem('weiqi-review-trash'));
    assert.ok(trash && trash.ids && Object.keys(trash.ids).length === 1, '回收站应有 1 条');
  });

  await t('回收站：我的页入口显示条数，恢复后记录加回', function () {
    clickAct('tab-me');
    var trashRow = doc.querySelector('[data-act="me-records-trash"]');
    assert.ok(trashRow, '我的页应有回收站入口');
    assert.ok(trashRow.textContent.indexOf('1 条') >= 0, '回收站行应显示 1 条');
    trashRow.click();
    assert.ok($('.trash-list .trash-row'), '回收站弹窗应列出记录');
    assert.ok($('[data-act="review-trash-restore"]'), '应有恢复按钮');
    assert.ok($('[data-act="review-trash-purge"]'), '应有彻底删除按钮');
    clickAct('review-trash-restore');
    assert.strictEqual(readGameStore().notes.length, 3, '恢复后 notes 应加回一条');
    var trash = JSON.parse(ls.getItem('weiqi-review-trash'));
    assert.ok(!trash || !trash.ids || Object.keys(trash.ids).length === 0, '恢复后回收站应清空');
    clickAct('review-trash-close');
  });

  await t('编辑记录：预填原文、保存后正文更新', async function () {
    clickAct('tab-review');
    doc.querySelector('[data-act="record-open"]').click();
    await sleep(60);
    var editBtn = null;
    var noteRows = doc.querySelectorAll('.rv-note');
    for (var ri = 0; ri < noteRows.length; ri++) {
      var tagEl = noteRows[ri].querySelector('.rv-note-tag');
      if (tagEl && tagEl.textContent === '整盘') {
        editBtn = noteRows[ri].querySelector('[data-act="review-note-edit"]');
        break;
      }
    }
    assert.ok(editBtn, '整盘记录应有编辑按钮');
    editBtn.click();
    var ta = $('#review-note-edit-input');
    assert.ok(ta, '应弹出编辑输入框');
    assert.ok(ta.value.indexOf('整盘总结：开局太急') >= 0, '应预填原文');
    ta.value = '整盘总结：开局太急，中盘稳住';
    clickAct('review-note-edit-save');
    var data = readGameStore();
    assert.strictEqual(data.notes.length, 3, '编辑不新增条数');
    var updated = data.notes.filter(function (n) { return n.kind === 'game'; })[0];
    assert.strictEqual(updated.text, '整盘总结：开局太急，中盘稳住', '正文应更新');
    assert.ok(Array.prototype.some.call(doc.querySelectorAll('.rv-note-text'), function (el) {
      return el.textContent.indexOf('整盘总结：开局太急，中盘稳住') >= 0;
    }), '列表应显示新正文');
  });

  await t('回收站彻底删除：记录从回收站移除且 notes 不变', function () {
    var notesBefore = readGameStore().notes.length;
    var del = doc.querySelector('[data-act="review-note-del"]');
    del.click();
    clickAct('review-note-del-yes');
    assert.strictEqual(readGameStore().notes.length, notesBefore - 1, '删除后 notes 少一条');
    clickAct('tab-me');
    doc.querySelector('[data-act="me-records-trash"]').click();
    assert.ok($('.trash-list .trash-row'), '回收站弹窗应列出记录');
    clickAct('review-trash-purge');
    var trash = JSON.parse(ls.getItem('weiqi-review-trash'));
    assert.ok(!trash || !trash.ids || Object.keys(trash.ids).length === 0, '彻底删除后回收站应为空');
    assert.strictEqual(readGameStore().notes.length, notesBefore - 1, '彻底删除不影响 notes');
    clickAct('review-trash-close');
  });

  await t('刷新后记录保留，记录行显示条数', async function () {
    var saved = readGameStore();
    boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: saved });
    clickAct('tab-review');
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

  await t('笔记计数筛选：有/无、1–3、4+ 与行条数一致', function () {
    var records = [
      { gid: 'n0', at: 1000, size: 5, result: 'win', moves: 1, line: [[2, 2]] },
      { gid: 'n1', at: 2000, size: 5, result: 'loss', moves: 1, line: [[2, 2]] },
      { gid: 'n3', at: 3000, size: 5, result: 'draw', moves: 1, line: [[2, 2]] },
      { gid: 'n4', at: 4000, size: 5, result: 'win', moves: 1, line: [[2, 2]] }
    ];
    /* 明确构造 n1=1、n3=2、n4=4 */
    var notes = [
      note('a1', 'n1', '1'), note('a2', 'n3', '2a'), note('a3', 'n3', '2b'),
      note('a4', 'n4', '4a'), note('a5', 'n4', '4b'), note('a6', 'n4', '4c'), note('a7', 'n4', '4d')
    ];
    boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: gameSeed({ records: records, notes: notes, routes: [] }) });
    clickAct('tab-review');
    function gids() {
      return Array.prototype.map.call(doc.querySelectorAll('[data-act="record-open"]'), function (r) {
        return r.dataset.gid;
      }).join(',');
    }
    assert.strictEqual(gids(), 'n4,n3,n1,n0', '默认时间倒序且保留全部 4 条');
    var n4row = doc.querySelector('[data-gid="n4"]');
    assert.ok(n4row.querySelector('.rec-notes').textContent.indexOf('4') >= 0);
    applyFilter('notes', 'has');
    assert.strictEqual(gids(), 'n4,n3,n1', '有笔记应排除 n0');
    applyFilter('notes', 'none');
    assert.strictEqual(gids(), 'n0', '无笔记只保留 n0');
    applyFilter('notes', '1-3');
    assert.strictEqual(gids(), 'n3,n1', '1–3 条包含 1 和 2');
    applyFilter('notes', '4plus');
    assert.strictEqual(gids(), 'n4', '4+ 只保留 n4');
    clickAct('review-filter-remove');
    assert.strictEqual(doc.querySelectorAll('[data-act="record-open"]').length, 4, '移除条件恢复全部');
  });

  await t('确认清理无棋谱记录：删除记录但保留其笔记', function () {
    var records = [
      { gid: 'bad-old', at: 1000, size: 5, result: 'loss', moves: 9 },
      { gid: 'good', at: 2000, size: 5, result: 'win', moves: 1, line: [[2, 2]] }
    ];
    boot({ [STATE_KEY]: stateSeed(), [GAME_KEY]: gameSeed({
      records: records,
      notes: [note('keep-note', 'bad-old', '无棋谱记录上的笔记')],
      routes: []
    }) });
    clickAct('tab-review');
    assert.ok($('[data-act="review-purge-invalid-yes"]'));
    clickAct('review-purge-invalid-yes');
    var saved = readGameStore();
    assert.deepStrictEqual(saved.records.map(function (r) { return r.gid; }), ['good'], '只删除无 line 记录');
    assert.strictEqual(saved.notes.length, 1, '对应笔记必须保留');
    assert.strictEqual(saved.notes[0].text, '无棋谱记录上的笔记');
    assert.ok(!$('[data-act="review-purge-invalid-yes"]'), '确认后关闭弹层');
    assert.strictEqual(doc.querySelectorAll('[data-act="record-open"]').length, 1);
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) {
  console.error('测试运行异常：', e && e.stack || e);
  process.exit(1);
});
