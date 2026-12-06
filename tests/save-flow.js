/* 存档导出 / 导入 / 清除 / 分享回归：node tests/save-flow.js
 * 用最小 DOM 仿真加载真实 app.js，派发点击与文件选择事件，断言 localStorage、渲染与提示。 */
'use strict';

global.window = global; // 模块直接引用 window

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');

var dom = require('./dom.js');
var assert = require('assert');
var Store = global.Store;

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';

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
  var def = function (k, v) {
    Object.defineProperty(global, k, { value: v, configurable: true, writable: true });
  };
  def('window', global);
  def('document', doc);
  def('navigator', { vibrate: function () {} });
  def('localStorage', ls);
  def('scrollTo', function () {});
  /* 仿真 FileReader：同步读出 file.text */
  function FakeFileReader() {}
  FakeFileReader.prototype.readAsText = function (f) {
    this.result = f && typeof f.text === 'string' ? f.text : '';
    if (this.onload) this.onload();
  };
  def('FileReader', FakeFileReader);
  Object.keys(seed || {}).forEach(function (k) { ls.setItem(k, JSON.stringify(seed[k])); });
  delete global.__weiqiExportText;
  delete require.cache[require.resolve('../js/app.js')];
  require('../js/app.js');
}

function $(sel) { return doc.querySelector(sel); }

function clickAct(act) {
  var el = doc.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}

function readState() { return JSON.parse(ls.getItem(STATE_KEY)); }
function readGame() { return JSON.parse(ls.getItem(GAME_KEY)); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function goMe() { clickAct('tab-me'); }

function pasteImport(text) {
  clickAct('me-import');
  var ta = $('#import-paste-text');
  if (!ta) throw new Error('找不到导入粘贴框');
  ta.value = text;
  clickAct('me-import-paste');
  return ta;
}

function baseSeed() {
  return {
    name: '测试棋',
    levels: { 'p-place': { passed: true, stars: 2 } },
    lessons: {},
    stats: { moves: 7, captures: 2 },
    last: { screen: 'home' }
  };
}

var SUITE = [
  ['Store.buildExport / validateImport 纯函数', function () {
    var p = Store.buildExport({ name: 'A', stats: { moves: 3 }, weakness: {}, mistakes: [] }, { records: [], settings: {} });
    assert.strictEqual(p.app, 'weiqi-first-step');
    assert.strictEqual(typeof p.pkgVersion, 'number');
    assert.strictEqual(p.study.name, 'A');
    assert.deepStrictEqual(p.study.mistakes, []);
    assert.ok(p.game);

    assert.strictEqual(Store.validateImport(null).ok, false);
    assert.strictEqual(Store.validateImport({}).ok, false);
    assert.strictEqual(Store.validateImport({ app: 'other', pkgVersion: 1, study: {}, game: {} }).ok, false);
    assert.strictEqual(Store.validateImport({ app: 'weiqi-first-step', pkgVersion: '1', study: {}, game: {} }).ok, false);
    assert.strictEqual(Store.validateImport({ app: 'weiqi-first-step', pkgVersion: 1, study: null, game: {} }).ok, false);
    assert.strictEqual(Store.validateImport({ app: 'weiqi-first-step', pkgVersion: 1, study: {}, game: [] }).ok, false);
    assert.strictEqual(Store.validateImport({ app: 'weiqi-first-step', pkgVersion: 1, study: {}, game: {} }).ok, true);
  }],

  ['「我的」页出现数据区入口，「更多」内含检查更新/放到桌面/清除', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], settings: {}, current: null } });
    goMe();
    assert.ok($('[data-act="me-export"]'), '缺少导出按钮');
    assert.ok($('[data-act="me-import"]'), '缺少导入按钮');
    assert.ok($('[data-act="me-import"]') && $('[data-act="me-import"]').textContent.indexOf('导入存档') >= 0, '导入入口文案缺失');
    assert.ok($('[data-act="me-share"]'), '缺少分享按钮');
    assert.ok($('[data-act="me-more"]'), '缺少更多入口');
    clickAct('me-more');
    assert.ok($('[data-act="me-clear"]'), '更多弹层缺少清除按钮');
    assert.ok($('[data-act="me-update"]'), '更多弹层缺少检查更新');
    assert.ok($('[data-act="me-desktop"]'), '更多弹层缺少放到桌面');
  }],

  ['导出：生成 JSON 并包含学习进度与对局数据', function () {
    boot({
      [STATE_KEY]: Object.assign(baseSeed(), { levels: { 'p-place': { passed: true, stars: 3 }, 'p-capture-one': { passed: true, stars: 1 } } }),
      [GAME_KEY]: { records: [{ id: 'g1', result: 'win' }], settings: { size: 9 }, current: null }
    });
    goMe();
    clickAct('me-export');
    var raw = global.__weiqiExportText;
    assert.ok(raw, '未产出存档文本');
    var p = JSON.parse(raw);
    assert.strictEqual(p.app, 'weiqi-first-step');
    assert.strictEqual(p.study.name, '测试棋');
    assert.strictEqual(p.study.levels['p-place'].stars, 3);
    assert.strictEqual(p.game.records.length, 1);
    assert.deepStrictEqual(p.study.weakness, {});
    assert.deepStrictEqual(p.study.mistakes, []);
  }],

  ['导入：二次确认后覆盖当前进度与对局', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], settings: {}, current: null } });
    goMe();
    var payload = {
      app: 'weiqi-first-step', pkgVersion: 1,
      study: { v: 2, name: '导入棋', lessons: {}, levels: { 'p-capture-two': { passed: true, stars: 2 } }, stats: { moves: 11, captures: 3 }, last: { screen: 'path' } },
      game: { records: [{ id: 'g9', result: 'win', size: 9, difficulty: 'hard', moves: 24 }], settings: { size: 9, difficulty: 'hard' }, current: null }
    };
    pasteImport(JSON.stringify(payload));
    assert.ok($('.overlay'), '未弹出导入确认');
    assert.strictEqual(readState().name, '测试棋', '确认前不应覆盖');
    clickAct('me-import-yes');
    assert.strictEqual(readState().name, '导入棋');
    assert.strictEqual(readState().levels['p-capture-two'].stars, 2);
    assert.strictEqual(readState().stats.moves, 11);
    assert.strictEqual(readGame().records.length, 1);
    assert.strictEqual(readGame().settings.difficulty, 'hard');
    assert.ok(!$('.overlay'), '确认后应关闭弹窗');
  }],

  ['导入旧档：缺失字段补默认（weakness/mistakes/current）', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], settings: {}, current: null } });
    goMe();
    var payload = {
      app: 'weiqi-first-step', pkgVersion: 1,
      study: { v: 2, name: '旧档棋', lessons: {}, levels: {}, stats: { moves: 4, captures: 1 }, last: { screen: 'home' } },
      game: { records: [], settings: {}, current: { size: 99, moves: [] } }
    };
    pasteImport(JSON.stringify(payload));
    clickAct('me-import-yes');
    var st = readState();
    assert.deepStrictEqual(st.weakness, {});
    assert.deepStrictEqual(st.mistakes, []);
    assert.strictEqual(st.stats.moves, 4);
    assert.strictEqual(readGame().current, null);
  }],

  ['导入非法数据一律拦截且不覆盖', async function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], settings: {}, current: null } });
    goMe();
    var before = ls.getItem(STATE_KEY);

    pasteImport('{oops not json');
    assert.strictEqual(readState().name, '测试棋', '坏 JSON 不应覆盖');
    assert.ok($('#toast').textContent.indexOf('不是有效') >= 0, '坏 JSON 未提示');

    pasteImport(JSON.stringify({ app: 'some-other-app', pkgVersion: 1, study: {}, game: {} }));
    assert.strictEqual(readState().name, '测试棋', '非本应用存档不应覆盖');
    assert.ok($('#toast').textContent.indexOf('不是本应用') >= 0, '非本应用未提示');

    pasteImport(JSON.stringify({ app: 'weiqi-first-step', pkgVersion: 1, study: 'x', game: {} }));
    assert.strictEqual(readState().name, '测试棋', '损坏存档不应覆盖');

    assert.strictEqual(ls.getItem(STATE_KEY), before, 'localStorage 不应被非法导入改动');
  }],

  ['清除：需二次确认，确认后删除两份数据并回首页', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [{ id: 'g1' }], settings: {}, current: null } });
    goMe();
    clickAct('me-more');
    clickAct('me-clear');
    assert.ok($('.overlay'), '未弹出清除确认');
    assert.ok(ls.getItem(STATE_KEY), '确认前不应删除');
    clickAct('me-clear-yes');
    assert.strictEqual(ls.getItem(STATE_KEY), null, '学习进度未删除');
    assert.strictEqual(ls.getItem(GAME_KEY), null, '对局记录未删除');
    assert.ok(!$('#welcome-name'), '清除后不应回到取名页');
    assert.ok($('#toast').textContent.indexOf('已清除') >= 0, '清除未提示');
  }],

  ['对局保存：复盘笔记保存后触发云同步防抖推送', async function () {
    boot({
      [STATE_KEY]: baseSeed(),
      [GAME_KEY]: { records: [{ id: 'g1', gid: 'g1', size: 9, moves: 10, line: [1, 2] }], settings: {}, current: null }
    });
    var pushed = 0;
    global.CloudSync = { schedulePush: function () { pushed++; } };
    clickAct('tab-game');
    clickAct('record-open');
    await sleep(60);
    clickAct('review-note-move');
    var ta = $('#review-note-input');
    assert.ok(ta, '复盘笔记弹窗应有输入框');
    ta.value = '这手太急了';
    clickAct('review-note-save');
    assert.ok(pushed >= 1, '对局保存（复盘笔记）应触发云同步推送');
    assert.strictEqual(JSON.parse(ls.getItem(GAME_KEY)).notes.length, 1, '笔记应写入对局存档');
    delete global.CloudSync;
  }],
  ['导入：路线 result.score 为 null 时，对局记录不被清洗异常吞掉', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], routes: [], notes: [], settings: {}, current: null } });
    goMe();
    var payload = {
      app: 'weiqi-first-step', pkgVersion: 1,
      study: baseSeed(),
      game: {
        records: [{ id: 'g1', gid: 'g1', size: 9, moves: 12, line: [1, 2], result: 'win', at: 1796536712000 }],
        routes: [{
          gid: 'g2', classicId: 'classic-corner-01', size: 9,
          setup: [[1, 3, 3], [2, 4, 3]], moves: [[3, 3]],
          result: {
            outcome: 'win', reason: 'score', endKind: 'pass', moveCount: 1,
            goal: { type: 'make-eyes', state: 'achieved', title: '做活' },
            goalAt: 1, difficulty: 'normal', score: null
          },
          at: 1796536712000
        }],
        notes: [{ id: 'n1', gameId: 'g1', kind: 'game', moveNo: 0, text: '测试笔记', at: 1796536712000 }],
        settings: {}, current: null
      }
    };
    pasteImport(JSON.stringify(payload));
    clickAct('me-import-yes');
    var g = readGame();
    assert.strictEqual(g.records.length, 1, '对局记录不应因路线清洗异常被整包清空');
    assert.strictEqual(g.routes.length, 1, '带目标字段的路线应能落地');
    assert.strictEqual(g.notes.length, 1, '复盘笔记应能落地');
  }],
  ['分享：无系统分享时走剪贴板文案', function () {
    boot({
      [STATE_KEY]: Object.assign(baseSeed(), { stats: { moves: 19, captures: 2 } }),
      [GAME_KEY]: { records: [{ id: 'g1', result: 'loss', size: 9, moves: 31 }], settings: {}, current: null }
    });
    goMe();
    var captured = null;
    global.navigator.clipboard = {
      writeText: function (text) { captured = text; return Promise.resolve(); }
    };
    clickAct('me-share');
    assert.ok(captured, '未复制分享文本');
    assert.ok(captured.indexOf('测试棋') >= 0, '缺少昵称');
    assert.ok(captured.indexOf('围棋第一步') >= 0, '缺少产品名');
    assert.ok(captured.indexOf('1/34') >= 0, '缺少过关进度');
  }],

  ['分享：支持 navigator.share 时优先系统分享', function () {
    boot({ [STATE_KEY]: baseSeed(), [GAME_KEY]: { records: [], settings: {}, current: null } });
    goMe();
    var shared = null;
    global.navigator.share = function (opts) { shared = opts; return Promise.resolve(); };
    clickAct('me-share');
    assert.ok(shared, '未调用系统分享');
    assert.ok(shared.text.indexOf('测试棋') >= 0, '分享文本缺少昵称');
  }]
];

(async function main() {
  console.log('存档流程测试:');
  for (var i = 0; i < SUITE.length; i++) {
    await t(SUITE[i][0], SUITE[i][1]);
  }
  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  process.exit(failed ? 1 : 0);
})();
