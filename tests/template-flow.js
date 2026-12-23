/* 模板识谱流程回归：node tests/template-flow.js
 * DOM 仿真覆盖：经典页进入编辑器 → 手动摆子 → 空名校验拦截 → 保存模板 → 卡片开局 → 删除模板。 */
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
require('../js/mistake-trend.js');
require('../js/sgf.js');
require('../js/board-scan.js');
require('../js/templates.js');
require('../js/classics.js');

var dom = require('./dom.js');
var assert = require('assert');

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var doc = null;
var ls = null;
var passed = 0, failed = 0;

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function boot() {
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
  ls.setItem(STATE_KEY, JSON.stringify({
    v: 2, name: '模板测试', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
    weakness: {}, mistakes: []
  }));
  ls.setItem(GAME_KEY, JSON.stringify({
    v: 1,
    settings: { size: 9, difficulty: 'novice', coachMode: 'auto', coachStrict: false, coachAutoReview: false, dangerWarning: true, hintCoordHidden: true },
    records: [], routes: [], notes: [], templates: []
  }));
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
function clickSel(sel) {
  var el = doc.querySelector(sel);
  if (!el) throw new Error('找不到元素 ' + sel);
  el.click();
  return el;
}
function clickAct(act) { return clickSel('[data-act="' + act + '"]'); }

function tapBoard(x, y, size) {
  var board = doc.querySelector('.board[data-play]');
  if (!board) throw new Error('找不到编辑器棋盘');
  var m = Number(board.dataset.margin) || 0;
  var span = size + 2 * m;
  var rect = board.getBoundingClientRect();
  var clientX = rect.left + ((x + 0.5 + m) / span) * rect.width;
  var clientY = rect.top + ((y + 0.5 + m) / span) * rect.height;
  doc.__emit('click', { target: board, clientX: clientX, clientY: clientY });
}

async function main() {
  boot();

  await t('经典页显示模板入口；无模板时不渲染模板卡片', function () {
    clickAct('tab-classic');
    assert.strictEqual(global.route.screen, 'classic');
    var addBtn = $('[data-act="template-add"]');
    assert.ok(addBtn);
    assert.ok(addBtn.classList.contains('block'));
    assert.strictEqual(doc.querySelector('[data-act="template-open"]'), null);
  });

  await t('图片选择入口：label 内嵌 file input，standalone 与粘贴提示渲染', function () {
    global.matchMedia = function () { return { matches: true, media: 'display-mode: standalone' }; };
    clickAct('template-add');
    assert.strictEqual(global.route.screen, 'template-edit');
    var board = doc.querySelector('.board[data-play]');
    assert.ok(board);
    assert.equal(board.dataset.size, '9');
    assert.strictEqual(doc.querySelector('.template-cell'), null);
    assert.equal(doc.querySelectorAll('.stone').length, 0);
    assert.equal(doc.querySelectorAll('.mark').length, 0);
    var draft = global.getTemplateDraft();
    draft.matrix[3][3] = { color: 0, pending: true, confidence: 0.2 };
    global.render();
    assert.equal(doc.querySelectorAll('.mark').length, 1);
    assert.ok($('[data-act="template-tool"]'));
    assert.ok($('[data-act="template-save"]'));
    var label = doc.querySelector('label[for="template-image-file"]');
    assert.ok(label);
    var fileInput = label.querySelector('#template-image-file');
    assert.ok(fileInput);
    assert.strictEqual(fileInput.parentNode, label);
    assert.equal(fileInput.id, 'template-image-file');
    assert.equal(fileInput.getAttribute('accept'), 'image/*');
    assert.strictEqual(fileInput.hasAttribute('capture'), false);
    assert.strictEqual(doc.querySelector('[data-act="template-pick-image"]'), null);
    assert.ok(doc.querySelector('.template-pick-warn'));
    assert.ok(doc.querySelector('.template-pick-hint'));
    assert.equal(doc.querySelectorAll('.template-screen').length, 1);
    assert.equal(doc.querySelectorAll('#template-image-file').length, 1);
    assert.equal(doc.querySelectorAll('.template-pick-btn').length, 1);
    assert.equal(doc.querySelectorAll('[data-act="template-save"]').length, 1);
    global.render();
    assert.equal(doc.querySelectorAll('.template-screen').length, 1);
    assert.equal(doc.querySelectorAll('#template-image-file').length, 1);
    assert.equal(doc.querySelectorAll('.template-pick-btn').length, 1);
    assert.equal(doc.querySelectorAll('[data-act="template-save"]').length, 1);
  });

  await t('残留旧视图被清空：二次 render 后编辑器 screen、输入框与按钮仍各只有一个', function () {
    var app = doc.querySelector('#app');
    var stale = doc.createElement('div');
    stale.className = 'template-screen';
    app.appendChild(stale);
    global.render();
    assert.equal(doc.querySelectorAll('.template-screen').length, 1);
    assert.equal(doc.querySelectorAll('#template-image-file').length, 1);
    assert.equal(doc.querySelectorAll('.template-pick-btn').length, 1);
    assert.equal(doc.querySelectorAll('[data-act="template-save"]').length, 1);
  });

  await t('粘贴图片 Blob 进入识别；非图片粘贴被忽略', function () {
    var received = null;
    global.FileReader = function () {
      this.readAsDataURL = function (file) {
        received = file;
        if (this.onload) this.onload({ target: { result: 'data:image/png;base64,x' } });
      };
    };
    global.Image = function () {};
    var fakeFile = { name: 'board.png', size: 1 };
    doc.__emit('paste', {
      clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: function () { return fakeFile; } }] },
      preventDefault: function () {}
    });
    assert.strictEqual(received, fakeFile);
    var before = received;
    doc.__emit('paste', {
      clipboardData: { items: [{ kind: 'string', type: 'text/plain', getAsFile: null }] },
      preventDefault: function () {}
    });
    assert.strictEqual(received, before);
    var fileInput = $('#template-image-file');
    fileInput.files = { 0: fakeFile, length: 1 };
    doc.__emit('change', { target: fileInput });
    assert.strictEqual(received, fakeFile);
  });

  await t('路数切换：13 / 19 / 9 路棋盘 data-size 正确，旧方格按钮不再出现', function () {
    clickSel('[data-act="template-size"][data-size="13"]');
    var board13 = doc.querySelector('.board[data-play]');
    assert.equal(board13.dataset.size, '13');
    assert.strictEqual(doc.querySelector('.template-cell'), null);
    clickSel('[data-act="template-size"][data-size="19"]');
    var board19 = doc.querySelector('.board[data-play]');
    assert.equal(board19.dataset.size, '19');
    assert.strictEqual(doc.querySelector('.template-cell'), null);
    clickSel('[data-act="template-size"][data-size="9"]');
    var board9 = doc.querySelector('.board[data-play]');
    assert.equal(board9.dataset.size, '9');
    assert.strictEqual(doc.querySelector('.template-cell'), null);
  });

  await t('棋盘点击按命中换算落子：黑子 (2,2)、白子 (6,6)；空名称保存被拦截', function () {
    tapBoard(1, 1, 9);
    clickSel('[data-act="template-tool"][data-tool="white"]');
    tapBoard(5, 5, 9);
    clickAct('template-save');
    assert.equal(global.gameStore.templates.length, 0);
  });

  await t('填写名称备注后保存：模板落库，返回经典页并渲染卡片', function () {
    var nameInput = $('#template-name-input');
    nameInput.value = '角部练习';
    var noteInput = $('#template-note-input');
    noteInput.value = '测试备注';
    clickAct('template-save');
    assert.strictEqual(global.route.screen, 'classic');
    assert.equal(global.gameStore.templates.length, 1);
    var tpl = global.gameStore.templates[0];
    assert.equal(tpl.name, '角部练习');
    assert.equal(tpl.note, '测试备注');
    assert.equal(tpl.size, 9);
    assert.ok($('[data-act="template-open"]'));
    var openBtn = $('[data-act="template-open"]');
    assert.ok(openBtn.innerHTML.indexOf('角部练习') >= 0);
  });

  await t('选择模板开局：进入经典对局页，初始摆子与编辑器一致', function () {
    clickAct('template-open');
    assert.strictEqual(global.route.screen, 'classic-game');
    assert.equal(global.game.size, 9);
    var stones = global.game.setup.stones;
    assert.deepEqual(stones[0], [1, 2, 2]);
    assert.deepEqual(stones[1], [2, 6, 6]);
  });

  await t('删除模板：卡片从列表移除', function () {
    clickAct('classic-back');
    assert.strictEqual(global.route.screen, 'classic');
    clickAct('template-delete');
    assert.equal(global.gameStore.templates.length, 0);
    assert.strictEqual(doc.querySelector('[data-act="template-open"]'), null);
  });

  await sleep(60);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\n模板识谱流程全部通过。');
}

main();
