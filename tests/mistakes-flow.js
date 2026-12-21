/* 错题复习入口流程：node tests/mistakes-flow.js
 * 覆盖：从「我的」页点击进入错题复习（有错题状态）、返回「我的」、空错题状态渲染；
 * 校验动作绑定、路由切换、视图标题与返回按钮。 */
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

function mistake(id, pattern, label, at) {
  return {
    id: id, levelId: '', pattern: pattern, label: label, zone: '左上角',
    moveNo: 3, text: '连接后只剩一气', coords: [1, 1], reviewCount: 1, solved: false, at: at
  };
}

function boot(mistakes) {
  ls = dom.createLocalStorage();
  doc = dom.createDocument();
  function def(k, v) { Object.defineProperty(global, k, { value: v, configurable: true, writable: true }); }
  def('window', global);
  def('document', doc);
  def('navigator', { vibrate: function () {} });
  def('localStorage', ls);
  def('scrollTo', function () {});
  ls.setItem(STATE_KEY, JSON.stringify({
    v: 2, name: '错题入口测试', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
    mistakes: mistakes || []
  }));
  ls.setItem(GAME_KEY, JSON.stringify({
    v: 1, settings: { size: 9, difficulty: 'easy' }, current: null, records: [], routes: [], notes: []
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
function clickAct(act) {
  var el = doc.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}

async function main() {
  boot([
    mistake('m1', 'sacrifice', '送吃送子', 1734700000000),
    mistake('m2', 'missed-atari', '漏打吃', 1734700001000)
  ]);

  await t('从我的页进入错题复习：路由切换到 mistakes，渲染标题与返回按钮', function () {
    clickAct('tab-me');
    assert.ok($('[data-act="open-mistakes"]'), '我的页应存在错题复习入口');
    clickAct('open-mistakes');
    assert.strictEqual(global.route.screen, 'mistakes');
    var app = $('#app').innerHTML;
    assert.ok(app.indexOf('错题复习') >= 0, '应渲染错题复习视图标题');
    assert.ok($('[data-act="mistakes-back"]'), '应存在返回按钮');
    assert.ok(app.indexOf('送吃送子') >= 0, '应渲染已有错题分组');
  });

  await t('点击返回回到我的页，错题入口重新出现', function () {
    clickAct('mistakes-back');
    assert.strictEqual(global.route.screen, 'me');
    assert.ok($('[data-act="open-mistakes"]'), '返回后应回到我的页并显示错题入口');
  });

  boot([]);
  await t('空错题状态：进入复习视图显示空态提示，不报错', function () {
    clickAct('tab-me');
    clickAct('open-mistakes');
    assert.strictEqual(global.route.screen, 'mistakes');
    var app = $('#app').innerHTML;
    assert.ok(app.indexOf('还没有记录错题') >= 0, '空态应显示引导提示');
    assert.ok($('[data-act="mistakes-back"]'), '空态视图同样应提供返回按钮');
  });

  await sleep(60);
  if (failed) { console.error('\n失败 ' + failed + ' 项'); process.exit(1); }
  console.log('\n错题复习入口流程全部通过。');
}

main();
