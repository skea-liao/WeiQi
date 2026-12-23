/* SW 更新流程回归：node tests/sw-update-flow.js
 * 覆盖：swReg 以 Promise 缓存 registration；注册待定时手动检查不抛错，
 * 就绪后触发 update；ready 回调保存 registration 并 update；waiting 显示更新条。 */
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

var doc = null;
var ls = null;
var updateCalls = 0;
var passed = 0;
var failed = 0;

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function makeReg() {
  return {
    waiting: null,
    installing: null,
    addEventListener: function () {},
    update: function () { updateCalls += 1; return Promise.resolve(); }
  };
}

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function boot(reg) {
  ls = dom.createLocalStorage();
  doc = dom.createDocument();
  function def(k, v) { Object.defineProperty(global, k, { value: v, configurable: true, writable: true }); }
  def('window', global);
  def('document', doc);
  def('localStorage', ls);
  def('scrollTo', function () {});
  def('navigator', {
    onLine: true,
    controller: null,
    serviceWorker: {
      getRegistration: function () { return Promise.resolve(reg); },
      addEventListener: function () {}
    }
  });
  ls.setItem(STATE_KEY, JSON.stringify({
    v: 2, name: 'SW测试', createdAt: Date.now(), lessons: {}, levels: {},
    stats: { moves: 0, captures: 0 }, mistakes: []
  }));
  ls.setItem(GAME_KEY, JSON.stringify({
    v: 1, settings: { size: 9, difficulty: 'novice' },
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

async function main() {
  var reg = makeReg();
  boot(reg);

  await t('swReg 返回 Promise 并解析到当前 registration', function () {
    return global.swReg().then(function (r) { assert.strictEqual(r, reg); });
  });

  await t('注册待定时手动检查不抛错；就绪后触发 reg.update()', function () {
    var resolvePending;
    var pending = new Promise(function (r) { resolvePending = r; });
    global.navigator.serviceWorker.getRegistration = function () { return pending; };
    updateCalls = 0;
    assert.doesNotThrow(function () { global.checkUpdate(); });
    resolvePending(reg);
    return sleep(20).then(function () { assert.ok(updateCalls >= 1); });
  });

  await t('ready 回调保存 registration 并触发 update', function () {
    var reg2 = makeReg();
    updateCalls = 0;
    global.__weiqiSWReady(reg2);
    assert.strictEqual(global.window.__weiqiSW, reg2);
    assert.ok(updateCalls >= 1);
  });

  await t('waiting 版本绑定后显示更新提示条', function () {
    var waiting = { state: 'installed' };
    reg.waiting = waiting;
    global.bindSWUpdate(reg);
    var bar = doc.querySelector('#update-bar');
    assert.ok(bar);
    assert.ok(bar.classList.contains('show'));
  });

  await sleep(30);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\nSW 更新流程全部通过。');
}

main();
