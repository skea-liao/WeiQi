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
  if (typeof global.requestAnimationFrame !== 'function') global.requestAnimationFrame = function (cb) { cb(); };
  ls.setItem(STATE_KEY, JSON.stringify({
    v: 2, name: '模板测试', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
    weakness: {}, mistakes: []
  }));
  ls.setItem(GAME_KEY, JSON.stringify({
    v: 1,
    settings: { size: 9, difficulty: 'novice', coachMode: 'auto', coachStrict: false, coachAutoReview: false, dangerWarning: true, hintCoordHidden: true },
    records: [], routes: [], notes: [], templates: [], templateTrash: []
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

function templateCards() { return doc.querySelectorAll('.template-card'); }
function cardByName(name) {
  var cards = templateCards();
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].innerHTML.indexOf(name) >= 0) return cards[i];
  }
  return null;
}
function actionButton(card, act) { return card.querySelector('[data-act="' + act + '"]'); }
function classicReviewItem(items) {
  for (var i = 0; i < items.length; i++) {
    if (items[i].kind === 'classic') return items[i];
  }
  return null;
}
function openCardMenu(card) {
  var more = actionButton(card, 'template-more');
  assert.ok(more);
  more.click();
  return more;
}
function menuItem(act) { return $('[data-act="' + act + '"]'); }

async function main() {
  boot();

  await t('经典页显示两个模板入口；空模板区块可定位到 #my-templates', function () {
    clickAct('tab-classic');
    assert.strictEqual(global.route.screen, 'classic');
    var entries = doc.querySelectorAll('.template-entry-row .btn');
    assert.equal(entries.length, 2);
    assert.equal(entries[0].dataset.act, 'template-add');
    assert.equal(entries[1].dataset.act, 'template-my-list');
    var section = $('#my-templates.template-list');
    assert.ok(section);
    assert.strictEqual(doc.querySelector('[data-act="template-open"]'), null);
    entries[1].click();
    assert.ok(section);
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

  await t('编辑器输入框聚焦与视口 resize 时按手动视口偏移滚动', function () {
    var vpHeight = 500;
    var vpTop = 20;
    var gap = 12;
    var rects = {
      name: { top: 360, height: 64, bottom: 424, left: 0, right: 64, width: 64 },
      note: { top: 420, height: 120, bottom: 540, left: 0, right: 120, width: 120 }
    };
    function expectedDy(rect) {
      var available = Math.max(vpHeight - gap * 2, rect.height);
      var targetTop = rect.height >= available
        ? vpTop + gap
        : vpTop + gap + (available - rect.height) / 2;
      return rect.top - targetTop;
    }
    var vpListeners = { resize: [] };
    global.visualViewport = {
      height: vpHeight,
      offsetTop: vpTop,
      pageTopOffset: 0,
      addEventListener: function (type, fn) {
        (vpListeners[type] = vpListeners[type] || []).push(fn);
      }
    };
    var scrollDy = [];
    global.scrollBy = function (x, y) {
      assert.equal(x, 0);
      scrollDy.push(y);
    };
    global.render();

    var nameInput = $('#template-name-input');
    var noteInput = $('#template-note-input');
    assert.ok(nameInput);
    assert.ok(noteInput);
    nameInput.getBoundingClientRect = function () { return rects.name; };
    noteInput.getBoundingClientRect = function () { return rects.note; };

    nameInput.focus();
    assert.equal(scrollDy[0], expectedDy(rects.name));

    noteInput.focus();
    assert.equal(scrollDy[1], expectedDy(rects.note));

    doc.activeElement = noteInput;
    vpListeners.resize.forEach(function (fn) { fn(); });
    assert.equal(scrollDy[scrollDy.length - 1], expectedDy(rects.note));

    doc.activeElement = nameInput;
    vpListeners.resize.forEach(function (fn) { fn(); });
    assert.equal(scrollDy[scrollDy.length - 1], expectedDy(rects.name));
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
    var card = doc.querySelector('.template-card');
    var openRow = card.querySelector('.template-open-btn');
    assert.equal(openRow.parentNode, card);
    assert.strictEqual(card.querySelector('.template-card-actions'), null);
    var moreBtn = card.querySelector('.template-more-btn');
    assert.ok(moreBtn);
    assert.equal(moreBtn.getAttribute('aria-label'), '模板操作');
    var directActs = ['template-edit', 'template-up', 'template-down', 'template-delete'];
    directActs.forEach(function (act) {
      assert.strictEqual(card.querySelector('[data-act="' + act + '"]'), null);
    });
    assert.ok(openRow.querySelector('.classic-thumb'));
    assert.ok(openRow.querySelector('.classic-info'));
    assert.ok(openRow.querySelector('.classic-go'));
    assert.strictEqual(openRow.querySelector('.classic-info .classic-go'), null);
    assert.ok(openRow.querySelector('.classic-thumb .board'));

    moreBtn.click();
    var menuItems = doc.querySelectorAll('.template-menu-item');
    assert.equal(menuItems.length, 4);
    assert.equal(menuItem('template-edit').dataset.id, moreBtn.dataset.id);
    assert.ok(menuItem('template-up').disabled);
    assert.ok(menuItem('template-down').disabled);
    assert.ok(menuItem('template-delete').className.indexOf('danger') >= 0);
  });

  await t('选择模板开局：进入经典对局页，初始摆子与编辑器一致；无目标卡与紧凑难度区', async function () {
    clickAct('template-open');
    assert.strictEqual(global.route.screen, 'classic-game');
    assert.equal(global.game.size, 9);
    var stones = global.game.setup.stones;
    assert.deepEqual(stones[0], [1, 2, 2]);
    assert.deepEqual(stones[1], [2, 6, 6]);

    assert.strictEqual(doc.querySelector('.goal-card'), null);
    assert.strictEqual(doc.querySelector('.goal-toggle'), null);
    assert.strictEqual(doc.querySelector('[data-act="classic-goal-dialog"]'), null);
    assert.ok(doc.body.innerHTML.indexOf('未定义目标') < 0);
    assert.strictEqual(doc.querySelector('.section-title'), null);
    assert.equal(doc.querySelector('.classic-brief').textContent, '测试备注');

    var diffButtons = doc.querySelectorAll('.chip.diff-compact');
    assert.equal(diffButtons.length, 3);
    ['初级', '中级', '高级'].forEach(function (name, i) {
      assert.equal(diffButtons[i].textContent, name);
      assert.strictEqual(diffButtons[i].querySelector('small'), null);
    });

    clickAct('classic-end');
    clickAct('classic-end-yes');
    var sheet = doc.querySelector('.sheet');
    assert.ok(sheet);
    assert.ok(sheet.textContent.indexOf('目标结果') < 0);
    assert.strictEqual(sheet.querySelector('.goal-card'), null);
    assert.equal(sheet.querySelectorAll('.sheet-block').length, 1);
    assert.ok(sheet.textContent.indexOf('数子参考') >= 0);

    var route = global.gameStore.routes[0];
    assert.equal(route.name, '角部练习', '模板路线应保存模板名称');
    assert.equal(route.brief, '测试备注', '模板路线应保存模板备注');
    assert.strictEqual(route.isTemplate, true, '模板路线应标记为模板');
    /* 模拟旧记录：路线本身未保存名称、模板 id 也已变化，渲染时按开局棋子序列补查 */
    route.classicId = 'missing-template-id';
    delete route.name;
    delete route.brief;
    delete route.isTemplate;
    var activeItem = classicReviewItem(global.buildReviewItems());
    assert.ok(activeItem, '复盘列表应有模板路线项');
    assert.equal(activeItem.classicName, '角部练习', '活跃模板名称应用于复盘卡片标题');
    assert.equal(activeItem.title, '角部练习 · 9 路', '复盘卡片标题应显示模板名与路数');
    assert.equal(activeItem.brief, '测试备注', '活跃模板备注应随名称兜底回填');
    assert.strictEqual(activeItem.isTemplate, true, 'setup 匹配到的路线应标记为模板');

    var builtin = Classic.list()[0];
    var builtinRoute = {
      classicId: builtin.id, size: builtin.size,
      setup: global.gameStore.templates[0].setup,
      moves: [], result: {}, at: Date.now()
    };
    var builtinMeta = global.classicMetaForRoute(builtinRoute);
    assert.equal(builtinMeta.name, builtin.name, '内置经典题不应被模板 setup 匹配覆盖');
    assert.strictEqual(builtinMeta.isTemplate, false, '内置经典题不应被标记为模板');

    global.openClassicRoute(0, 'classic');
    await sleep(60);
    assert.strictEqual(global.route.screen, 'classic');
    assert.equal(global.game.classicMeta.name, '角部练习', '进入复盘后的对局元信息应携带解析出的模板名');
    assert.ok(doc.body.innerHTML.indexOf('角部练习') >= 0, '复盘页顶部上下文应显示模板名');
    global.closeReview();
    clickAct('tab-classic');
    assert.strictEqual(global.route.screen, 'classic');
  });

  await t('删除模板先进入回收站：活跃列表清空，回收站保留完整模板与原始序号', function () {
    assert.strictEqual(global.route.screen, 'classic');
    var old = global.gameStore.templates[0];
    openCardMenu(cardByName(old.name));
    menuItem('template-delete').click();
    assert.equal(global.gameStore.templates.length, 0);
    assert.equal(global.gameStore.templateTrash.length, 1);
    var entry = global.gameStore.templateTrash[0];
    assert.equal(entry.template.id, old.id);
    assert.equal(entry.template.name, old.name);
    assert.equal(entry.template.setup.length, 2);
    assert.equal(entry.originalIndex, 0);
    assert.strictEqual(doc.querySelector('[data-act="template-open"]'), null);


    var oldRoute = global.gameStore.routes[0];
    oldRoute.classicId = 'missing-template-id';
    delete oldRoute.name;
    delete oldRoute.brief;
    delete oldRoute.isTemplate;
    var trashItem = classicReviewItem(global.buildReviewItems());
    assert.ok(trashItem, '模板进入回收站后复盘列表仍应有路线项');
    assert.equal(trashItem.classicName, '角部练习', '回收站模板名称应兜底用于复盘卡片标题');
    assert.equal(trashItem.brief, '测试备注', '回收站模板备注应随名称兜底回填');
    assert.strictEqual(trashItem.isTemplate, true, '回收站 setup 匹配到的路线应标记为模板');
  });

  await t('回收站恢复：模板回到活跃列表，回收站清空', function () {
    clickAct('template-trash');
    assert.ok($('[data-act="template-trash-restore"]'));
    assert.ok($('[data-act="template-trash-purge"]'));
    clickAct('template-trash-restore');
    assert.equal(global.gameStore.templates.length, 1);
    assert.equal(global.gameStore.templateTrash.length, 0);
    assert.equal(global.gameStore.templates[0].name, '角部练习');
  });

  await t('新增第二个模板后上下移动：相邻顺序交换并持久化', function () {
    clickAct('template-add');
    tapBoard(2, 2, 9);
    clickSel('[data-act="template-tool"][data-tool="white"]');
    tapBoard(6, 6, 9);
    var nameInput = $('#template-name-input');
    nameInput.value = '边角练习';
    var noteInput = $('#template-note-input');
    noteInput.value = '第二个模板';
    clickAct('template-save');
    assert.equal(global.gameStore.templates.length, 2);
    assert.deepEqual(global.gameStore.templates.map(function (t) { return t.name; }), ['角部练习', '边角练习']);

    var firstCard = cardByName('角部练习');
    openCardMenu(firstCard);
    assert.ok(menuItem('template-up').disabled);
    assert.ok(!menuItem('template-down').disabled);
    menuItem('template-down').click();
    assert.deepEqual(global.gameStore.templates.map(function (t) { return t.name; }), ['边角练习', '角部练习']);

    var topCard = cardByName('边角练习');
    openCardMenu(topCard);
    assert.ok(menuItem('template-up').disabled);
    assert.ok(!menuItem('template-down').disabled);
    clickAct('close-dialog');

    var bottomCard = cardByName('角部练习');
    openCardMenu(bottomCard);
    assert.ok(!menuItem('template-up').disabled);
    assert.ok(menuItem('template-down').disabled);
    menuItem('template-up').click();
    assert.deepEqual(global.gameStore.templates.map(function (t) { return t.name; }), ['角部练习', '边角练习']);
  });

  await t('编辑模板：回填名称备注与棋盘，保存更新原卡片且不新增重复', function () {
    var old = global.gameStore.templates[0];
    var oldId = old.id;
    var card = cardByName('角部练习');
    openCardMenu(card);
    menuItem('template-edit').click();
    assert.strictEqual(global.route.screen, 'template-edit');
    var draft = global.getTemplateDraft();
    assert.equal(draft.templateId, oldId);
    assert.equal(draft.name, old.name);
    assert.equal(draft.note, old.note);
    assert.equal(draft.size, 9);
    assert.equal(draft.matrix[1][1].color, global.BLACK);
    assert.equal(draft.matrix[5][5].color, global.WHITE);

    $('#template-name-input').value = '角部练习-改';
    $('#template-note-input').value = '备注改';
    clickAct('template-save');
    assert.equal(global.gameStore.templates.length, 2);
    var updated = global.gameStore.templates.find(function (t) { return t.id === oldId; });
    assert.ok(updated);
    assert.equal(updated.name, '角部练习-改');
    assert.equal(updated.note, '备注改');
    var ids = global.gameStore.templates.map(function (t) { return t.id; });
    assert.equal(new Set(ids).size, 2);
  });

  await t('导出再导入：活跃模板顺序与回收站记录不丢失', function () {
    var second = global.gameStore.templates[1];
    openCardMenu(cardByName(second.name));
    menuItem('template-delete').click();
    assert.equal(global.gameStore.templates.length, 1);
    assert.equal(global.gameStore.templateTrash.length, 1);

    var payload = Store.buildExport(global.state, global.gameStore);
    var reloaded = global.loadGameStore(payload.game, { dropUnreviewable: false });
    assert.deepEqual(reloaded.templates.map(function (t) { return t.name; }), ['角部练习-改']);
    assert.equal(reloaded.templateTrash.length, 1);
    assert.equal(reloaded.templateTrash[0].template.name, second.name);
    assert.equal(reloaded.templateTrash[0].originalIndex, 1);
  });

  await t('彻底删除：回收站条目消失，活跃模板不受影响', function () {
    clickAct('template-trash');
    clickAct('template-trash-purge');
    assert.equal(global.gameStore.templates.length, 1);
    assert.equal(global.gameStore.templateTrash.length, 0);
  });

  await sleep(60);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\n模板识谱流程全部通过。');
}

main();
