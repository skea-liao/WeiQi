/* 对局流程回归：node tests/app-flow.js
 * 用最小 DOM 仿真加载真实 app.js，派发点击驱动对局流程，断言 localStorage 与渲染结果。 */
'use strict';

global.window = global; // lessons.js 直接引用 window

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');

var dom = require('./dom.js');
var assert = require('assert');
var Go = global.Go;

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

function boardEl() {
  var b = doc.querySelector('#game-board-wrap .board[data-play]');
  if (!b) throw new Error('找不到对局棋盘');
  return b;
}

/* 把交叉点 (x,y) 换算成点击坐标（rect 默认 560x560，交叉点在格中心；按棋盘 data-margin 换算） */
function tap(b, x, y, size) {
  var rect = b.getBoundingClientRect();
  var m = Number(b.getAttribute('data-margin')) || 0;
  var span = size + 2 * m;
  var cx = (x + 0.5 + m) / span * rect.width;
  var cy = (y + 0.5 + m) / span * rect.height;
  doc.__emit('click', { target: b, clientX: cx, clientY: cy });
}

function readState() { return JSON.parse(ls.getItem(STATE_KEY)); }
function readGameStore() { return JSON.parse(ls.getItem(GAME_KEY)); }

/* 构造「轮到白棋但白棋无合法点」的 5 路残局：
   黑占满除 (1,1)、(1,3) 外的所有点；两个空点互不相连，白下进去都是自杀。 */
function deadEndMoves() {
  var pts = [];
  for (var y = 0; y < 5; y++) {
    for (var x = 0; x < 5; x++) {
      if ((x === 1 && y === 1) || (x === 1 && y === 3)) continue;
      pts.push([x, y]);
    }
  }
  var moves = [];
  for (var i = 0; i < pts.length; i++) {
    moves.push(pts[i]);
    if (i < pts.length - 1) moves.push(null);
  }
  return moves;
}

async function main() {
  /* ---------- 场景一：残局恢复 → 电脑停一手 → 玩家停一手 → 数子终局 ---------- */
  boot({
    [STATE_KEY]: {
      v: 2, name: '测试棋手', createdAt: Date.now(),
      lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
      last: { screen: 'home' }
    },
    [GAME_KEY]: {
      v: 1, settings: { size: 9, difficulty: 'easy' }, records: [],
      current: { size: 5, difficulty: 'easy', moves: deadEndMoves() }
    }
  });

  await t('启动：有名字时直接进入首页，底部标签栏可见', function () {
    assert.ok($('.home-chapter-head'), '首页应渲染章节列表');
    assert.strictEqual($('#welcome-name'), null, '老用户不应再看到欢迎页');
    var tabLabels = Array.prototype.map.call(doc.querySelectorAll('#tabbar button'), function (b) {
      return b.dataset.tab;
    });
    assert.deepStrictEqual(tabLabels, ['home', 'classic', 'review', 'game', 'me']);
    assert.strictEqual($('#tabbar').hidden, false);
  });

  clickAct('tab-game');
  await t('进入对局页：渲染出棋盘与对局信息', function () {
    assert.ok(boardEl(), '应对局页应有棋盘');
    assert.ok($('#game-status-text'), '应有状态文案');
    assert.ok($('.game-players .gp'), '应有双方信息');
  });

  await sleep(1500);
  await t('电脑无合法点时会自动停一手', function () {
    var gs = readGameStore();
    assert.ok(gs.current, '进行中应对局已存档');
    assert.strictEqual(gs.current.moves.length, 46, '原 45 手 + 电脑停一手');
    assert.strictEqual(JSON.parse(ls.getItem(GAME_KEY)).current.moves[45], null);
    assert.ok($('#toast').textContent.indexOf('停了一手') >= 0);
  });

  clickAct('game-pass');
  await t('双方停一手后按数子终局，并写入对局记录', function () {
    var gs = readGameStore();
    assert.strictEqual(gs.current, null, '终局后不再保留当前对局');
    assert.strictEqual(gs.records.length, 1);
    var rec = gs.records[0];
    assert.strictEqual(rec.reason, 'score');
    assert.ok(['win', 'loss', 'draw'].indexOf(rec.result) >= 0, '应有胜负结果');
    assert.strictEqual(rec.size, 5);
    assert.strictEqual(rec.moves, 47);
    assert.ok(Array.isArray(rec.line) && rec.line.length === 47, '记录应保存完整棋谱');
    assert.ok(rec.stones && typeof rec.stones.b === 'number' && typeof rec.stones.w === 'number', '记录应保存活子明细');
    assert.ok(rec.territory && typeof rec.territory.b === 'number' && typeof rec.territory.w === 'number', '记录应保存围空明细');
    assert.ok(rec.dead && typeof rec.dead.b === 'number' && typeof rec.dead.w === 'number', '记录应保存死子明细');
    assert.ok($('[data-act="game-again"]'), '终局弹窗应提供再来一局');
  });

  clickAct('game-lobby');
  await t('终局后可回到对局大厅', function () {
    assert.ok($('[data-act="game-start"]'), '大厅应有开始按钮');
    assert.ok($('[data-act="game-pick-size"]'), '大厅应有棋盘大小选择');
  });

  /* ---------- 场景二：新对局 → 落子 → 电脑应手 → 返回续玩 → 悔棋 ---------- */
  clickAct('game-start');
  await t('重新开局：写入空的当前对局存档', function () {
    var gs = readGameStore();
    assert.deepStrictEqual(gs.current.moves, []);
    assert.strictEqual(gs.settings.size, 9);
  });

  tap(boardEl(), 2, 2, 9);
  await t('点击交叉点落子：存档一手且轮到电脑', function () {
    var gs = readGameStore();
    assert.deepStrictEqual(gs.current.moves, [[2, 2]]);
    assert.ok($('#game-status-text').innerHTML.indexOf('电脑正在想') >= 0,
      '电脑思考中状态应为「电脑正在想…」，实际 ' + $('#game-status-text').innerHTML);
  });

  await sleep(1500);
  await t('电脑应手后轮次回到玩家', function () {
    var gs = readGameStore();
    assert.strictEqual(gs.current.moves.length, 2, '应轮到玩家（共 2 手）');
    var w = gs.current.moves[1];
    assert.ok(w && w[0] >= 0 && w[0] < 9 && w[1] >= 0 && w[1] < 9, '电脑着手应在棋盘内');
    assert.ok($('#game-status-text').innerHTML.indexOf('轮到你落子') >= 0);
  });

  clickAct('game-back');
  await t('返回大厅：保存当前对局并提供继续入口', function () {
    var gs = readGameStore();
    assert.strictEqual(gs.current.moves.length, 2, '离开时应保存进度');
    assert.ok($('[data-act="game-resume"]'), '大厅应出现继续上一局');
  });

  clickAct('game-resume');
  await t('继续上一局：恢复棋盘与手数', function () {
    assert.ok(boardEl(), '恢复后应有棋盘');
    var blacks = doc.querySelectorAll('#game-board-holder .stone.b').length;
    var whites = doc.querySelectorAll('#game-board-holder .stone.w').length;
    assert.ok(blacks >= 1 && whites >= 1, '应同时有黑白棋子，实际 黑' + blacks + ' 白' + whites);
  });

  clickAct('game-undo');
  await t('悔棋：撤掉双方这一轮，手数归零', function () {
    var gs = readGameStore();
    assert.deepStrictEqual(gs.current.moves, [], '悔棋后应无着手');
    assert.ok($('#toast').textContent.indexOf('已悔棋') >= 0);
  });

  /* ---------- 场景三：认输结算 ---------- */
  clickAct('game-resign');
  await t('认输前弹出确认框', function () {
    assert.ok($('[data-act="game-resign-yes"]'), '应有确认认输按钮');
    assert.ok($('[data-act="close-dialog"]'), '应有取消按钮');
  });

  clickAct('game-resign-yes');
  await t('确认认输：记为负局并清理当前对局', function () {
    var gs = readGameStore();
    assert.strictEqual(gs.current, null);
    assert.strictEqual(gs.records.length, 2);
    var rec = gs.records[0];
    assert.strictEqual(rec.reason, 'resign');
    assert.strictEqual(rec.result, 'loss');
    assert.strictEqual(rec.difficulty, 'novice');
  });

  clickAct('game-again');
  await t('再来一局：用同一设置重开', function () {
    var gs = readGameStore();
    assert.deepStrictEqual(gs.current.moves, []);
    assert.strictEqual(gs.current.size, 9);
    assert.strictEqual(gs.current.difficulty, 'novice');
  });

  /* ---------- 场景四：损坏存档的归一化 ---------- */
  async function bootWith(stateVal, gameVal) {
    ls = dom.createLocalStorage();
    doc = dom.createDocument();
    var w = global.window;
    function def(k, v) { Object.defineProperty(w, k, { value: v, configurable: true, writable: true }); }
    def('document', doc); def('localStorage', ls); def('navigator', { vibrate: function () {} });
    def('scrollTo', function () {});
    if (stateVal !== undefined) ls.setItem(STATE_KEY, stateVal);
    if (gameVal !== undefined) ls.setItem(GAME_KEY, gameVal);
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/classic-ui.js');

  require('../js/home-ui.js');

  require('../js/app.js');
    return doc;
  }

  await (async function () {
    await bootWith(
      JSON.stringify({ v: 2, name: '坏档', last: { screen: 'home' } }),
      JSON.stringify({ v: 1, settings: { size: 999 }, records: [], current: { size: 999, moves: [[1, 1]] } }));
    await t('损坏存档：棋盘尺寸越界时丢弃当前对局并回落默认设置', function () {
      var gs = readGameStore();
      assert.strictEqual(gs.current, null, '应丢弃越界对局');
      assert.strictEqual(gs.settings.size, 9, '应回落默认棋盘');
    });

    await bootWith(
      JSON.stringify({ v: 2, name: '坏档', last: { screen: 'home' } }),
      JSON.stringify({ v: 1, settings: { size: 9 }, records: [], current: { size: 5, moves: [5, 'ab', null, [0, 0], [99, 99]] } }));
    await t('损坏存档：非法着手被清洗为停一手，合法着手保留', function () {
      assert.deepStrictEqual(readGameStore().current.moves, [null, null, null, [0, 0], null]);
    });

    await bootWith(
      JSON.stringify({ v: 2, name: '坏档', stats: 'abc', levels: {}, last: { screen: 'play', levelId: 'p-capture-one', session: { board: {}, moves: -3 } } }),
      undefined);
    await t('损坏存档：续玩断点字段异常时放弃续玩，正常落到首页', function () {
      var head = doc.querySelector('.home-head');
      assert.ok(head, '应渲染首页');
      assert.ok(head.textContent.indexOf('坏档') >= 0, '名字不应丢失');
    });

    await bootWith(
      JSON.stringify({ v: 1, name: '旧档', stats: 'abc', lessons: {}, last: {} }),
      undefined);
    await t('旧版本迁移：stats 非对象时被归一化为 0', function () {
      assert.strictEqual(readState().stats.moves, 0);
      assert.strictEqual(readState().name, '旧档');
    });
  })();

  /* ---------- 场景五：对局记录迁入复盘中心 ---------- */
  await (async function () {
    await bootWith(
      JSON.stringify({ v: 2, name: '记录棋', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 }, last: { screen: 'home' } }),
      JSON.stringify({
        v: 1, settings: { size: 9, difficulty: 'easy' }, current: null,
        records: [{
          at: Date.now(), size: 5, difficulty: 'easy', result: 'win', reason: 'score',
          moves: 3, line: [[2, 2], [1, 1], [0, 0]], black: 12, white: 6, komi: 0
        }]
      })
    );

    await t('对局大厅删除记录区，记录行改在复盘中心并带复盘入口', function () {
      clickAct('tab-game');
      assert.ok($('[data-act="game-start"]'), '大厅保留开始按钮');
      assert.strictEqual($('[data-act="record-open"]'), null, '大厅不应再有记录行');
      assert.ok($('#app').textContent.indexOf('胜') < 0 || !$('.record-list'), '不应显示旧胜负统计区');
      clickAct('tab-review');
      var row = doc.querySelector('[data-act="record-open"]');
      assert.ok(row, '复盘中心应有可点击的记录行');
      assert.strictEqual(row.dataset.index, '0', '首条原数组下标应为 0');
      assert.strictEqual(row.dataset.kind, 'game');
      assert.ok(row.classList.contains('review-record-row'), '复盘中心应有可点击的记录行');
    });

    await t('点击记录进入复盘，时间轴手数正确', async function () {
      doc.querySelector('[data-act="record-open"]').click();
      await sleep(60);
      assert.ok($('.review-screen'), '应进入复盘页');
      var scoreBtn = $('.score-fab');
      assert.ok(scoreBtn, '棋盘外上方应有结算按钮');
      assert.strictEqual($('.review-board .score-fab'), null, '结算按钮不应压在棋盘上');
      assert.ok($('.topbar .score-fab'), '结算按钮应并入复盘顶部标题栏');
      scoreBtn.click();
      await sleep(60);
      assert.ok($('.score-close-top'), '结算弹窗顶部应有返回关闭按钮');
      var breakdown = $('.score-breakdown');
      assert.ok(breakdown, '结算弹窗应展示明细');
      var scoreText = breakdown.textContent;
      assert.ok(scoreText.indexOf('活子') >= 0 && scoreText.indexOf('围空') >= 0 && scoreText.indexOf('死子') >= 0, '应展示活子、围空、死子明细');
      var detailGroups = doc.querySelectorAll('.score-detail-group');
      assert.ok(detailGroups.length >= 6, '弹窗应分组列出活子、死子、围空与中立空');
      var detailText = doc.querySelector('.score-detail-list').textContent;
      ['活子', '死子', '围空', '中立空'].forEach(function (label) {
        assert.ok(detailText.indexOf(label) >= 0, '明细应包含：' + label);
      });
      assert.ok($('.score-original-board'), '弹窗应先展示原始终局棋盘');
      assert.ok($('.score-result-board'), '弹窗再展示结算判定棋盘');
      assert.ok($('.score-legend'), '结算棋盘应展示色块图例');
      assert.strictEqual(doc.querySelectorAll('.rv-pill').length, 3, '应有 3 手时间轴');
      assert.ok($('.tabbar [data-tab="review"]').classList.contains('on'), '复盘 tab 应保持高亮');
    });

    await t('从复盘第 2 手重开：回到该手之前的局面并进入普通对局', async function () {
      var pills = doc.querySelectorAll('.rv-pill');
      assert.strictEqual(pills.length, 3, '复盘应有 3 手');
      pills[1].click();
      await sleep(60);

      var restartBtn = $('[data-act="review-restart"]');
      assert.ok(restartBtn, '复盘页应有重开当前局面的按钮');
      assert.ok(restartBtn.textContent.indexOf('第 2 手') >= 0, '按钮应标明当前手数');
      restartBtn.click();
      await sleep(60);

      assert.ok($('.game-screen'), '应进入普通对局页');
      assert.strictEqual($('.review-screen'), null, '不应停在复盘页');
      var gs = readGameStore();
      assert.deepStrictEqual(gs.current.baseLine, [[2, 2]], '新局应把分支前的第 1 手保存在基础局面中');
      assert.deepStrictEqual(gs.current.moves, [], '新局暂不包含分支之后的新手');
      assert.strictEqual(gs.current.size, 5, '新局应继承棋盘大小');
      assert.strictEqual(gs.current.classic, null, '新开对局不应继承经典目标');
      assert.strictEqual(gs.current.startMoveNo, 2, '新局手号应从原复盘第 2 手承接');
      assert.ok(gs.current.gid, '新局应有独立 gid');
      assert.strictEqual(gs.records.length, 1, '原复盘记录应保持不变');
      assert.strictEqual(global.game.turn, global.WHITE, '第 2 手轮到白棋');
      assert.strictEqual(doc.querySelectorAll('#game-board-wrap .stone.b').length, 1, '新局棋盘应保留基础局面的黑子');
      assert.strictEqual(doc.querySelectorAll('#game-board-wrap .stone.w').length, 0, '新局棋盘不应已有白子');

      var savedRec = {
        size: 5,
        line: [],
        setup: { stones: [[global.BLACK, 1, 1]] },
        baseLine: [[2, 2]],
        startMoveNo: 2,
        reason: 'pass',
        result: 'draw'
      };
      var restored = global.recordGame(savedRec);
      assert.ok(restored, '基础局面仍应可复盘还原');
      assert.deepStrictEqual(restored.baseLine, [[2, 2]], '还原记录应保留分支前基础局面棋谱');
      assert.deepStrictEqual(restored.moves, [], '还原记录只包含分支之后的新手棋谱');
      assert.ok(restored.setup && restored.setup.stones.length === 1, '还原记录应保留固定摆子局面');
      var restoredBlack = restored.board.flat().filter(function (v) { return v === global.BLACK; }).length;
      assert.strictEqual(restoredBlack, 2, '复盘还原的基础局面应保留固定摆子与原有黑子');
    });

    await t('换一手推演使用 intermediate 档', async function () {
      clickAct('tab-review');
      doc.querySelector('[data-act="record-open"]').click();
      await sleep(60);
      var orig = global.GoAI.chooseMove;
      var captured = null;
      global.GoAI.chooseMove = function (b, c, o) { captured = o && o.difficulty; return orig.call(this, b, c, o); };
      try {
        var altBtn = $('[data-act="review-alt"]');
        assert.ok(altBtn, '复盘页应出现「如果换一手」按钮');
        altBtn.click();
        await sleep(80);
        assert.strictEqual(captured, 'intermediate', '换一手应使用 intermediate 档，实际 ' + captured);
      } finally {
        global.GoAI.chooseMove = orig;
      }
    });

    await t('退出记录复盘回到复盘中心并保留筛选', function () {
      clickAct('review-close');
      assert.ok($('[data-act="review-filter-open"]'), '应回到复盘中心');
      assert.strictEqual($('.review-screen'), null, '不应还停在逐手复盘页');
      assert.ok($('.tabbar [data-tab="review"]').classList.contains('on'));
    });

    await bootWith(
      JSON.stringify({ v: 2, name: '旧记录棋', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 }, last: { screen: 'home' } }),
      JSON.stringify({
        v: 1, settings: { size: 9, difficulty: 'easy' }, current: null,
        records: [{ at: Date.now(), size: 5, difficulty: 'easy', result: 'loss', reason: 'resign', moves: 9 }]
      })
    );

    await t('老记录首次进入复盘中心：询问清理，取消后可点行提示且本次不重复询问', function () {
      clickAct('tab-review');
      assert.ok($('[data-act="review-purge-invalid-no"]'), '应显示清理确认');
      assert.ok($('.sheet p').textContent.indexOf('笔记会保留') >= 0);
      clickAct('review-purge-invalid-no');
      var row = doc.querySelector('[data-act="record-open"]');
      assert.ok(row, '取消后老记录行仍应渲染');
      assert.ok(row.classList.contains('disabled'), '无棋谱不应可复盘');
      row.click();
      assert.ok($('#toast').textContent.indexOf('没有保存棋谱') >= 0, '应提示无法复盘');
      clickAct('tab-home');
      clickAct('tab-review');
      assert.ok(!$('[data-act="review-purge-invalid-no"]'), '本次会话不应重复询问');
      assert.strictEqual(readGameStore().records.length, 1, '取消不应删除');
    });
  })();

  /* ---------- 场景六：复盘讲评渲染回归（F4/F6/F7 渲染层） ---------- */
  await (async function () {
    /* 黑第 7 手 (1,1)：白第 2/4/6 手占 (0,1)(2,1)(1,0) 三面包围，落子后只剩 1 口气
       → 送吃（sacrifice），进 mistakes/topLosses，诊断卡判 mistake 标红。 */
    await bootWith(
      JSON.stringify({ v: 2, name: '讲评棋', lessons: {}, levels: {}, stats: { moves: 0, captures: 0 }, last: { screen: 'home' } }),
      JSON.stringify({
        v: 1, settings: { size: 9, difficulty: 'easy' }, current: null,
        records: [{
          at: Date.now(), size: 5, difficulty: 'easy', result: 'loss', reason: 'score',
          moves: 7, line: [[3, 3], [0, 1], [4, 4], [2, 1], [0, 4], [1, 0], [1, 1]],
          black: 8, white: 7, komi: 0
        }]
      })
    );

    await t('渲染无双重转义：诊断定位块中文映射、无字面 span/英文标识', async function () {
      clickAct('tab-review');
      doc.querySelector('[data-act="record-open"]').click();
      await sleep(400);
      var sum = $('.review-summary');
      assert.ok(sum, '应渲染综合评价区');
      var txt = sum.textContent;
      assert.ok(txt.indexOf('<span') < 0, '不应出现转义后的字面 span 标签：' + txt);
      assert.ok(txt.indexOf('sacrifice') < 0 && txt.indexOf('missed-capture') < 0, '不应露出英文 pattern 标识：' + txt);
      assert.ok(txt.indexOf('送吃送子') >= 0, 'pattern 应映射为中文：' + txt);
    });

    await t('blunder 标红：问题手诊断卡带 bad 类（blunder 与 mistake/slow 同分支）', async function () {
      /* 翻到第 7 手（送吃），诊断卡按当前手渲染 */
      var pill7 = doc.querySelector('[data-act="review-goto"][data-i="6"]');
      assert.ok(pill7, '应有第 7 手时间轴');
      pill7.click();
      var card = null;
      var deadline = Date.now() + 1500;
      for (;;) {
        card = $('.diag-card');
        if (card && !card.classList.contains('analyzing')) break;
        if (Date.now() > deadline) break;
        await sleep(30);
      }
      assert.ok(card, '诊断卡应渲染完成');
      assert.ok(card.classList.contains('bad'), '问题手诊断卡应标红，实际 class=' + card.className);
    });

    await t('mistakes 带坐标：你的问题块渲染「第 N 手（坐标）」', function () {
      var block = $('.rs-block.bad');
      assert.ok(block, '应渲染你的问题块');
      assert.ok(block.textContent.indexOf('第 7 手（B4）') >= 0, '问题条目应带坐标：' + block.textContent);
    });
  })();

  /* ---------- 场景七：五档难度 UI 与旧档读取映射 ---------- */
  await (async function () {
    await boot({
      [STATE_KEY]: {
        v: 2, name: '五档棋', createdAt: Date.now(),
        lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
        last: { screen: 'home' }
      },
      [GAME_KEY]: { v: 1, settings: { size: 9, difficulty: 'hard', coachMode: 'auto' }, records: [], current: null }
    });
    clickAct('tab-game');
    await sleep(120);
    var levels = Array.prototype.map.call(doc.querySelectorAll('[data-act="game-pick-level"]'), function (b) {
      return b.dataset.level;
    });
    assert.deepStrictEqual(levels, ['novice', 'intermediate', 'advanced']);
    assert.strictEqual($('[data-act="game-pick-level"][data-level="advanced"]').classList.contains('on'), true,
      '旧档 hard 读取应归一为高级（advanced 高亮）');
    var chipAdv = doc.querySelector('[data-act="game-pick-level"][data-level="advanced"]');
    chipAdv.click();
    await sleep(120);
    var gs2 = readGameStore();
    assert.strictEqual(gs2.settings.difficulty, 'advanced', '切换高级档应写入高级档位');
    await sleep(120);
    var gs3 = readGameStore();
    assert.strictEqual(gs3.settings.difficulty, 'advanced', '切换后档位保持高级');
    clickAct('tab-review');
    clickAct('tab-game');
  })();

  /* ---------- 场景七·补：AI 定时器排队期间切换真人，旧定时器不得应手 ---------- */
  await (async function () {
    await boot({
      [STATE_KEY]: {
        v: 2, name: '定时器棋', createdAt: Date.now(),
        lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
        last: { screen: 'home' }
      },
      [GAME_KEY]: { v: 1, settings: { size: 9, difficulty: 'novice' }, records: [], current: null }
    });
    clickAct('tab-game');
    clickAct('game-start');
    await t('AI 应答排队期间切真人：旧定时器取消，白棋不自动应手', async function () {
      tap(boardEl(), 2, 2, 9);
      clickAct('game-white-control');
      await sleep(1300);
      var gs = readGameStore();
      assert.strictEqual(gs.current.whiteControl, 'human');
      assert.deepStrictEqual(gs.current.moves, [[2, 2]], '排队中的 AI 定时器切换后不得替白棋落子');
    });
  })();

  /* ---------- 场景八：白棋归属切换（AI 执白 ↔ 真人执白） ---------- */
  await (async function () {
    await boot({
      [STATE_KEY]: {
        v: 2, name: '归属棋', createdAt: Date.now(),
        lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
        last: { screen: 'home' }
      },
      [GAME_KEY]: { v: 1, settings: { size: 9, difficulty: 'novice' }, records: [], current: null }
    });
    clickAct('tab-game');
    clickAct('game-start');
    await t('新对局默认电脑执白，存档 current 带 whiteControl=ai', function () {
      var gs = readGameStore();
      assert.strictEqual(gs.current.whiteControl, 'ai');
      assert.ok($('[data-act="game-white-control"]'), '对局页应有白棋归属切换按钮');
    });

    clickAct('game-white-control');
    await t('切换为真人执白：存档记 human，轮到白棋不自动调用 AI', async function () {
      var gs = readGameStore();
      assert.strictEqual(gs.current.whiteControl, 'human');
      tap(boardEl(), 2, 2, 9);
      await sleep(1300);
      gs = readGameStore();
      assert.deepStrictEqual(gs.current.moves, [[2, 2]], '真人执白时黑棋落子后白棋不应自动应手');
      assert.ok($('#game-status-text').innerHTML.indexOf('轮到白棋落子') >= 0,
        '真人执白回合状态应为「轮到白棋落子」，实际 ' + $('#game-status-text').innerHTML);
    });

    await t('真人白棋手动落子：白棋点击生效，轮次回到黑棋', function () {
      tap(boardEl(), 4, 4, 9);
      var gs = readGameStore();
      assert.strictEqual(gs.current.moves.length, 2, '白棋手动落子后应有两手');
      assert.deepStrictEqual(gs.current.moves[1], [4, 4]);
      assert.strictEqual(global.game.turn, global.BLACK, '白棋落子后轮到黑棋');
      assert.deepStrictEqual(global.game.moveActors, ['user', 'user'], '两手真人手都应记为 user');
    });

    clickAct('game-white-control');
    await t('切回电脑执白：存档恢复 ai，后续 AI 白棋记为 ai', async function () {
      var gs = readGameStore();
      assert.strictEqual(gs.current.whiteControl, 'ai');
      tap(boardEl(), 6, 6, 9);
      await sleep(1300);
      var actors = global.game.moveActors;
      assert.strictEqual(actors.length, global.game.moves.length, 'actor 数组与棋谱手数平行');
      assert.strictEqual(actors[2], 'user', '黑棋第三手为真人');
      if (global.game.moves.length === 4) assert.strictEqual(actors[3], 'ai', 'AI 白棋应手记为 ai');
    });

    await t('复盘记录：旧记录无 whiteControl 默认 ai，human 记录原样保留', function () {
      var oldRec = { size: 9, line: [[2, 2]], reason: 'score', result: 'draw' };
      var restoredOld = global.recordGame(oldRec);
      assert.strictEqual(restoredOld.whiteControl, 'ai');
      var humanRec = { size: 9, line: [[2, 2], [4, 4]], reason: 'score', result: 'draw', whiteControl: 'human' };
      var restoredHuman = global.recordGame(humanRec);
      assert.strictEqual(restoredHuman.whiteControl, 'human');
    });

    await t('每手 actor 存档贯通：显式数组保留，旧记录按颜色兜底', function () {
      var actorRec = { size: 9, line: [[2, 2], [4, 4]], reason: 'score', result: 'draw', moveActors: ['user', 'user'] };
      var restoredActor = global.recordGame(actorRec);
      assert.deepStrictEqual(restoredActor.moveActors, ['user', 'user']);
      var oldActor = global.recordGame({ size: 9, line: [[2, 2], [4, 4]], reason: 'score', result: 'draw' });
      assert.deepStrictEqual(oldActor.moveActors, ['user', 'ai']);
    });

    await t('复盘时间轴按存档 actor 标注，不用当前开关倒标历史手', function () {
      var rev = global.Coach.reviewGame(9, [[2, 2], [4, 4]], { moveActors: ['user', 'user'] });
      assert.strictEqual(rev.timeline[0].actor, 'user');
      assert.strictEqual(rev.timeline[1].actor, 'user');
      var rev2 = global.Coach.reviewGame(9, [[2, 2], [4, 4]], {});
      assert.strictEqual(rev2.timeline[0].actor, 'user');
      assert.strictEqual(rev2.timeline[1].actor, 'ai');
    });
  })();

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) {
  console.error('测试运行异常：', e && e.stack || e);
  process.exit(1);
});
