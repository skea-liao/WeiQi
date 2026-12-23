/* 经典棋局流程回归：node tests/classic-flow.js
 * 覆盖：列表渲染、点卡进对弈、摆子静默写盘、黑先、落子不自动结算、
 * 两种结束（手动 / 认输 / 连续 pass 均数子结算）、认输强制负 + endKind、
 * 停手回合校验、真实双方 pass、继续当前 / 重新开始、再来一盘、换局、
 * 路线记录与回放、看路线按 gid 直达、刷新后局面与路线不丢、旧档归一化。 */
'use strict';

global.window = global; // lessons.js / classics.js 直接引用 window

require('../js/store.js');
require('../js/engine.js');
require('../js/ai.js');
require('../js/board.js');
require('../js/lessons.js');
require('../js/levels.js');
require('../js/coach.js');
require('../js/classics.js');

var dom = require('./dom.js');
var assert = require('assert');
var Go = global.Go;

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';
var CLASSIC_ID = 'classic-corner-01';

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
  var w = global.window;
  function def(k, v) { Object.defineProperty(w, k, { value: v, configurable: true, writable: true }); }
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

function classicBoardEl() {
  var b = doc.querySelector('#classic-board-holder .board[data-play]');
  if (!b) throw new Error('找不到经典对弈棋盘');
  return b;
}

/* 把交叉点 (x,y)（0 基）换算成点击坐标；按棋盘 data-margin 换算 */
function tap(b, x, y, size) {
  var rect = b.getBoundingClientRect();
  var m = Number(b.getAttribute('data-margin')) || 0;
  var span = size + 2 * m;
  var cx = (x + 0.5 + m) / span * rect.width;
  var cy = (y + 0.5 + m) / span * rect.height;
  doc.__emit('click', { target: b, clientX: cx, clientY: cy });
}

function readGameStore() { return JSON.parse(ls.getItem(GAME_KEY)); }

function countStones() {
  return {
    black: doc.querySelectorAll('#classic-board-holder .stone.b').length,
    white: doc.querySelectorAll('#classic-board-holder .stone.w').length
  };
}

function baseSeed() {
  return {
    [STATE_KEY]: {
      v: 2, name: '经典棋手', createdAt: Date.now(),
      lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
      last: { screen: 'home' }
    },
    [GAME_KEY]: { v: 1, settings: { size: 13, difficulty: 'easy' }, records: [], routes: [], current: null }
  };
}

/* 让电脑在轮到它时停手（返回 null），用于稳定构造双方连续 pass */
var _origChoose = global.GoAI.chooseMove;
function forceAIPass() { global.GoAI.chooseMove = function () { return null; }; }
function restoreAI() { global.GoAI.chooseMove = _origChoose; }

/* 各题已知达成着法（0 基 [x,y]），按 id 映射；capture 类多手需透传 koPoint */
var SOLUTIONS = {
  'classic-corner-01': [[1, 0], [3, 0]],
  'classic-mid-02': [[5, 4], [5, 6]],
  'classic-edge-02': [[2, 0], [4, 0]],
  'classic-mid-01': [[7, 5]],
  'classic-mid-03': [[5, 5]],
  'classic-edge-01': [[4, 3]],
  'classic-corner-02': [[3, 0]]
};

/* 按 SOLUTIONS 在棋盘上依次落子（透传 koPoint），返回最终 evaluateGoal 状态；
 * 任一手非法则返回 null */
function tryAchieve(g, board) {
  var gs = Classic.initGoal(g.objective, board);
  var moves = SOLUTIONS[g.id] || [];
  var cur = board;
  var ko = null;
  for (var i = 0; i < moves.length; i++) {
    var m = moves[i];
    var r = Go.play(cur, m[0], m[1], g.playerColor, { koPoint: ko });
    if (!r.ok) return null;
    cur = r.board;
    ko = r.ko;
  }
  return Classic.evaluateGoal(cur, g.objective, gs).state;
}

/* 收集一局 setup 的摆子坐标集合（0 基 "x,y,color" 字符串），用于比较形状/位置 */
function stoneSet(g) {
  return g.setup.map(function (s) { return (s[1] - 1) + ',' + (s[2] - 1) + ',' + s[0]; }).sort();
}

async function main() {
  /* ---------- 场景一：列表 → 点卡进对弈 ---------- */
  boot(baseSeed());

  await t('Tabbar「经典」落地：列表标题、棋盘筛选条与卡片', function () {
    clickAct('tab-classic');
    assert.ok($('.topbar-title') && $('.topbar-title').textContent.indexOf('经典棋局') >= 0,
      '应有「经典棋局」标题');
    assert.ok($('[data-act="classic-filter-size"]'), '应有棋盘筛选条');
    assert.ok(!$('[data-act="classic-filter-diff"]'), '难度筛选已移除（题库未标注难度）');
    var card = doc.querySelector('[data-act="classic-open"]');
    assert.ok(card, '应有经典卡片');
    assert.ok(card.textContent.indexOf('角部提子做活') >= 0, '卡片应含局名');
    assert.ok(card.textContent.indexOf('9 路') >= 0, '卡片应含路数');
    assert.ok(card.textContent.indexOf('提掉角部直三中间的白子做活') >= 0, '卡片应含目标');
    assert.ok(card.textContent.indexOf('自撰') >= 0, '卡片应含来源');
    assert.ok(card.querySelector('.classic-thumb .board'), '卡片应有小棋盘缩略');
  });

  await t('筛选条：切到 19 路时首批 1 局被过滤并给出空态', function () {
    clickAct('classic-filter-size');
    var sizeBtn = doc.querySelector('[data-act="classic-filter-size"][data-size="19"]');
    sizeBtn.click();
    assert.ok(!doc.querySelector('[data-act="classic-open"]'), '19 路下首批无局');
    assert.ok($('.note-card'), '应给出空态提示');
    var allBtn = doc.querySelector('[data-act="classic-filter-size"][data-size="all"]');
    allBtn.click();
    assert.ok(doc.querySelector('[data-act="classic-open"]'), '切回全部后卡片回来');
  });

  await t('分类筛选条：存在并可按 category 过滤卡片', function () {
    assert.ok($('[data-act="classic-filter-category"]'), '应有分类筛选条');
    function names() {
      return Array.prototype.map.call(doc.querySelectorAll('[data-act="classic-open"]'),
        function (el) { return el.textContent; });
    }
    var makeEyes = doc.querySelector('[data-act="classic-filter-category"][data-category="做活"]');
    makeEyes.click();
    var ne = names().join('|');
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-open"]').length, 3, '做活类应 3 局（边部+角部变式+长龙）');
    assert.ok(ne.indexOf('边部提子做眼') >= 0, '做活类含边部提子做眼');
    assert.ok(ne.indexOf('角部两眼做活') >= 0, '做活类含角部两眼做活');
    assert.ok(ne.indexOf('边上长龙求活') >= 0, '做活类含边上长龙求活');
    var connect = doc.querySelector('[data-act="classic-filter-category"][data-category="连接"]');
    connect.click();
    var nc = names().join('|');
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-open"]').length, 2, '连接类应 2 局（横断+纵断变式）');
    assert.ok(nc.indexOf('中腹补断连接') >= 0, '连接类含中腹补断连接');
    assert.ok(nc.indexOf('中腹纵断连接') >= 0, '连接类含中腹纵断连接');
    var capture = doc.querySelector('[data-act="classic-filter-category"][data-category="提子"]');
    capture.click();
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-open"]').length, 3, '提子类应 3 局（角部+中腹+边部变式）');
    var allCat = doc.querySelector('[data-act="classic-filter-category"][data-category="all"]');
    allCat.click();
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-open"]').length, 8, '全部分类应 8 局');
  });

  await t('卡片文案：含分类标签，来源与目标不变', function () {
    var card = doc.querySelector('[data-act="classic-open"]');
    assert.ok(card.textContent.indexOf('综合') < 0, '有分类的题不应显示综合兜底');
    var capture = doc.querySelector('[data-act="classic-filter-category"][data-category="提子"]');
    capture.click();
    var c0 = doc.querySelector('[data-act="classic-open"]');
    assert.ok(c0.textContent.indexOf('提子') >= 0, '卡片应含分类标签');
    assert.ok(c0.textContent.indexOf('自撰') >= 0, '来源不变');
    assert.ok(c0.textContent.indexOf('提掉') >= 0, '目标不变');
    doc.querySelector('[data-act="classic-filter-category"][data-category="all"]').click();
  });

  clickAct('classic-open');
  await t('点卡进对弈：固定局面静默摆上盘，黑先行走', function () {
    var b = classicBoardEl();
    assert.strictEqual(b.getAttribute('data-size'), '9', '应为 9 路棋盘');
    var st = countStones();
    assert.strictEqual(st.black, 7, '黑子应为 7 颗');
    assert.strictEqual(st.white, 1, '白子应为 1 颗');
    assert.ok($('#classic-status-text').textContent.indexOf('轮到你落子') >= 0, '应轮到黑先');
    var gs = readGameStore();
    assert.ok(gs.current, '进行中对局应静默写盘');
    assert.strictEqual(gs.current.classic.id, CLASSIC_ID, '存档应带 classic 标识');
    assert.strictEqual(gs.current.setup.stones.length, 8, 'setup 应保存 8 子');
    assert.deepStrictEqual(gs.current.moves, [], '开局应无着手');
  });

  /* ---------- 场景二：落子不自动结算 ---------- */
  /* 0 基 (4,4) = 9 路中心，仅作一次合法落子，验证不再自动结算 */
  tap(classicBoardEl(), 4, 4, 9);
  await t('黑走一手：不自动结算，对局继续（旧口径在此会提前判活）', function () {
    var gs = readGameStore();
    assert.ok(gs.current, '落子后不应自动结算，当前对局仍在');
    assert.strictEqual(gs.routes.length, 0, '不应因落子而记路线');
    assert.strictEqual(gs.current.moves.length, 1, '应记下这 1 手');
    assert.ok($('#classic-status-text').textContent.indexOf('对局结束') < 0, '对局未结束');
  });

  /* ---------- 场景三：手动结束（数子结算） ---------- */
  clickAct('classic-end');
  await t('结束本盘：二次确认后按数子结算', function () {
    assert.ok($('[data-act="classic-end-yes"]'), '应有结束确认按钮');
    clickAct('classic-end-yes');
    var gs = readGameStore();
    assert.strictEqual(gs.current, null, '结算后清空当前对局');
    assert.strictEqual(gs.routes.length, 1, '应记第一条路线');
    var r = gs.routes[0];
    assert.strictEqual(r.classicId, CLASSIC_ID);
    assert.ok(['win', 'loss', 'draw'].indexOf(r.result.outcome) >= 0, '应有数子结果');
    assert.strictEqual(r.result.reason, 'manual', '手动结束记 manual');
    assert.strictEqual(r.result.endKind, 'manual', '手动结束 endKind=manual');
    assert.strictEqual(r.result.moveCount, 1, '应记 1 手');
    assert.ok($('[data-act="classic-again"]'), '结果页应提供再来一盘');
    assert.ok($('.sheet h2').textContent.indexOf('胜') >= 0 ||
      $('.sheet h2').textContent.indexOf('和') >= 0 ||
      $('.sheet h2').textContent.indexOf('负') >= 0, '应显示数子结果标题');
  });

  clickAct('classic-again');
  await t('再来一盘：回到同一固定局面', function () {
    var st = countStones();
    assert.strictEqual(st.black, 7, '黑子复位');
    assert.strictEqual(st.white, 1, '白子复位');
    assert.deepStrictEqual(readGameStore().current.moves, [], '着手清零');
    assert.strictEqual(readGameStore().current.classic.id, CLASSIC_ID);
  });

  /* ---------- 场景四：认输（强制负 + endKind=resign） ---------- */
  clickAct('classic-resign');
  await t('认输：强制记负，outcome=loss、reason=score、endKind=resign', function () {
    assert.ok($('[data-act="classic-resign-yes"]'), '应有认输确认按钮');
    clickAct('classic-resign-yes');
    var gs = readGameStore();
    assert.strictEqual(gs.routes.length, 2, '应记第二条路线');
    assert.strictEqual(gs.routes[1].result.outcome, 'loss', '认输记失败');
    assert.strictEqual(gs.routes[1].result.reason, 'score', '认输并入 score');
    assert.strictEqual(gs.routes[1].result.endKind, 'resign', '认输 endKind=resign');
    assert.ok($('.sheet h2').textContent.indexOf('认输') >= 0, '结果页标题应为认输');
  });

  clickAct('classic-again');

  /* ---------- 场景五：连续 pass（真实双方停手，数子结算） ---------- */
  forceAIPass();
  await t('连续停手：玩家停手后电脑也停手，真触发双方停手结算', async function () {
    clickAct('classic-pass');
    await sleep(950);
    var gs = readGameStore();
    assert.strictEqual(gs.current, null, '连续 pass 后应结算');
    assert.strictEqual(gs.routes.length, 3, '应记第三条路线');
    assert.strictEqual(gs.routes[2].result.reason, 'score', '自然终局记 score');
    assert.strictEqual(gs.routes[2].result.endKind, 'pass', '双方停手 endKind=pass');
    assert.strictEqual(gs.routes[2].moves.length, 2, '应记录两手停手（null 占位）');
    assert.deepStrictEqual(gs.routes[2].moves, [null, null], '停手应保留 null 占位');
    assert.ok(['win', 'loss', 'draw'].indexOf(gs.routes[2].result.outcome) >= 0, '应有数子结果');
  });
  restoreAI();

  /* ---------- 场景五（续）：停手回合校验 ---------- */
  clickAct('classic-again');
  await t('停手校验：单次停手不结算，非玩家回合（思考中）点停手被忽略', function () {
    clickAct('classic-pass');
    var gs = readGameStore();
    assert.ok(gs.current, '单次停手不应结算');
    assert.strictEqual(gs.current.moves.length, 1, '应记 1 手停手');
    assert.strictEqual(gs.routes.length, 3, '不应产生路线');
    /* 此时轮到电脑、且 thinking=true，再点停手应被忽略 */
    clickAct('classic-pass');
    var gs2 = readGameStore();
    assert.strictEqual(gs2.current.moves.length, 1, '非玩家回合停手被忽略，手数不变');
    assert.strictEqual(gs2.routes.length, 3, '仍未结算');
  });
  /* 让电脑补一手停手，干净收尾（结算出第四条路线，结果弹窗留待看路线测试） */
  forceAIPass();
  await sleep(950);
  restoreAI();

  /* ---------- 场景六：看路线按 gid 直达 ---------- */
  await t('看路线：结果页直达本盘回放（按 gid 匹配），关闭仍回经典列表', async function () {
    clickAct('classic-routes');
    await sleep(200);
    assert.ok($('.review-screen'), '应进入该盘回放页');
    clickAct('review-close');
    assert.ok(!$('.review-screen'), '回放应可关闭');
    assert.ok($('.topbar-title').textContent.indexOf('经典棋局') >= 0, '经典结算入口关闭后应回经典列表');
  });

  /* ---------- 场景七：换局回列表 + 路线列表与回放 ---------- */
  clickAct('classic-open');            /* 从列表再进一局（无进行中尝试，直接进入） */
  tap(classicBoardEl(), 4, 4, 9);     /* 留一手进行中尝试 */
  clickAct('classic-switch');
  await t('换局：有进行中尝试时二次确认，经典列表不再显示我的尝试', function () {
    assert.ok($('[data-act="classic-confirm-yes"]'), '有进行中尝试应二次确认');
    clickAct('classic-confirm-yes');
    assert.ok($('.topbar-title').textContent.indexOf('经典棋局') >= 0, '回到列表');
    assert.ok(!$('.section-title') || $('.section-title').textContent.indexOf('我的尝试') < 0, '不应再有我的尝试区');
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-route"]').length, 0, '经典列表不应列路线');
    clickAct('tab-review');
    assert.strictEqual(doc.querySelectorAll('[data-act="classic-route"]').length, 4, '复盘中心应列 4 条尝试');
  });

  await t('点路线进入回放：使用真实 routes 下标，时间轴与手数一致', async function () {
    var gs = readGameStore();
    var withMove = -1;
    for (var i = 0; i < gs.routes.length; i++) {
      if (gs.routes[i].moves.some(function (m) { return m; })) { withMove = i; break; }
    }
    assert.ok(withMove >= 0, '应存在带着手数的路线');
    var first = doc.querySelector('[data-act="classic-route"][data-index="' + withMove + '"]');
    assert.ok(first, '排序后仍应能按原下标定位到目标路线');
    var idx = withMove;
    var capturedRecord = null;
    var originalRecordGame = global.recordGame;
    global.recordGame = function (rec, options) {
      capturedRecord = rec;
      return originalRecordGame(rec, options);
    };
    first.click();
    await sleep(60);
    global.recordGame = originalRecordGame;
    var sourceRoute = readGameStore().routes[idx];
    assert.ok(capturedRecord, '复盘记录应传入 recordGame');
    assert.equal(capturedRecord.name, sourceRoute.name, '复盘记录应携带路线名称');
    assert.equal(capturedRecord.brief, sourceRoute.brief, '复盘记录应携带路线说明');
    assert.ok($('.review-screen'), '应进入复盘页');
    var routes = readGameStore().routes;
    assert.strictEqual(doc.querySelectorAll('.rv-pill').length, routes[idx].moves.length,
      '复盘手数应与路线记录一致');
    /* 复盘棋盘 = 初始固定摆子 + 重放的新子（setup 加载修复的回归断言） */
    assert.ok(doc.querySelector('.review-board .board'), '应有复盘棋盘');
    assert.strictEqual(doc.querySelectorAll('.review-board .stone.b').length, 8,
      '复盘棋盘黑子 = 初始 7 + 新下 1');
    assert.strictEqual(doc.querySelectorAll('.review-board .stone.w').length, 1,
      '复盘棋盘白子 = 初始 1');
  });

  await t('回放退出：回到复盘中心且经典 tab 高亮', function () {
    clickAct('review-close');
    assert.ok($('[data-act="review-filter-open"]'), '应回到复盘中心');
    assert.ok($('.tabbar [data-tab="review"]').classList.contains('on'));
    assert.strictEqual($('.review-screen'), null, '不应停在逐手复盘页');
    clickAct('tab-classic');
    assert.ok($('.topbar-title').textContent.indexOf('经典棋局') >= 0, '可再回经典列表');
  });

  /* ---------- 场景八：继续当前 / 重新开始 ---------- */
  boot(baseSeed());
  await t('继续当前：该局有进行中尝试时，点卡询问继续或重开', function () {
    clickAct('tab-classic');
    clickAct('classic-open');           /* 开局（无着手，直接进入） */
    tap(classicBoardEl(), 4, 4, 9);   /* 黑走一手，留下进行中尝试 */
    clickAct('classic-back');          /* 返回列表，对局已静默存盘 */
    clickAct('classic-open');          /* 再次点卡：应弹确认 */
    assert.ok($('[data-act="classic-confirm-yes"]'), '应有「重新开始」确认');
    clickAct('classic-confirm-yes');   /* 确认重开 */
    assert.ok(readGameStore().current.moves.length === 0, '重开后着手清零');
    assert.strictEqual(readGameStore().current.classic.id, CLASSIC_ID, '重开仍为本局');
  });

  /* ---------- 场景八·补：经典局同样支持 AI / 真人执白切换，续局与存档贯通 ---------- */
  await t('经典局续局：保留经典路由与归属开关，真人白手动落子，切回 AI 恢复应手', async function () {
    var def = Classic.getById(CLASSIC_ID);
    var seed = baseSeed();
    seed[GAME_KEY].current = {
      size: def.size,
      difficulty: 'novice',
      setup: { stones: def.setup.slice() },
      classic: { id: def.id, setup: def.setup.slice() },
      baseLine: [],
      startMoveNo: 1,
      gid: 'classic-resume-1',
      moves: [[4, 4]],
      /* 经典局存档保留真人执白开关，恢复后不被归一为 ai */
      whiteControl: 'human',
      moveActors: ['user', 'user']
    };
    boot(seed);
    /* 大厅「继续上一局」仅在内存无对局对象、存档有 current 时显示 */
    global.game = null;
    clickAct('tab-game');
    assert.ok($('[data-act="game-resume"]'), '大厅应显示「继续上一局」');
    clickAct('game-resume');
    assert.ok($('#classic-board-holder .board[data-play]'), '续局应回到经典对弈棋盘，而不是普通对局页');
    assert.ok($('[data-act="game-white-control"]'), '经典对局同样显示归属切换按钮');
    assert.ok(global.game && global.game.classicGame, 'classicGame 标记在续局恢复后保留');
    var gs = readGameStore();
    assert.strictEqual(gs.current.classic.id, CLASSIC_ID, '存档中的经典题标识保留');
    assert.strictEqual(gs.current.whiteControl, 'human', '经典局存档的真人执白归属恢复后保留');

    /* 真人执白：白棋回合等待手动落子，不自动调用 GoAI */
    assert.strictEqual(global.game.turn, global.WHITE, '一手黑棋后轮到白棋');
    tap(classicBoardEl(), 6, 6, 9);
    assert.strictEqual(global.game.moves.length, 2, '真人白棋手动落子后应有两手');
    assert.strictEqual(global.game.moveActors[1], 'user', '真人白棋这一手记为 user');
    assert.strictEqual(global.game.turn, global.BLACK, '白棋落子后轮到黑棋');

    /* 切回电脑执白：存档恢复 ai，黑棋落子后 AI 自动应手 */
    clickAct('game-white-control');
    assert.strictEqual(global.game.whiteControl, 'ai');
    assert.strictEqual(readGameStore().current.whiteControl, 'ai', '切回 AI 后存档同步为 ai');
    tap(classicBoardEl(), 2, 2, 9);
    await sleep(1300);
    var actors = global.game.moveActors;
    assert.strictEqual(actors.length, global.game.moves.length, 'actor 数组与经典局棋谱平行');
    assert.strictEqual(actors[2], 'user', '黑棋第三手为真人');
    if (global.game.moves.length === 4) assert.strictEqual(actors[3], 'ai', '切回 AI 后白棋应手记为 ai');

    /* 返回列表后完整经典存档仍在，classic 标识与归属不被精简字段覆盖 */
    clickAct('classic-back');
    var gs2 = readGameStore();
    assert.ok(gs2.current && gs2.current.classic && gs2.current.classic.id === CLASSIC_ID,
      '返回后当前对局仍保留 classic 标识');
    assert.strictEqual(gs2.current.whiteControl, 'ai', '返回后归属与当前开关一致');
    /* 隔离后续用例：清空进行中对局，避免把本盘经典存档带到「刷新恢复」场景 */
    boot(baseSeed());
  });

  /* ---------- 场景九：刷新后局面与路线不丢 ---------- */
  var saved = readGameStore();
  boot(baseSeed());
  ls.setItem(GAME_KEY, JSON.stringify(saved));
  delete require.cache[require.resolve('../js/app.js')];
  require('../js/core.js');

  require('../js/tree.js');

  require('../js/review.js');

  require('../js/level.js');

  require('../js/game.js');

  require('../js/classic-ui.js');

  require('../js/home-ui.js');

  require('../js/app.js');

  await t('刷新恢复：进行中经典对局回到对弈页，路线保留', function () {
    clickAct('tab-classic');
    clickAct('classic-open');
    var st = countStones();
    assert.strictEqual(st.black, 7, '恢复后黑子仍在');
    assert.strictEqual(st.white, 1, '恢复后白子仍在');
    assert.ok(readGameStore().routes.length === 0, '该局无路线（未结算）');
  });

  /* ---------- 场景十：旧档归一化 ---------- */
  boot({
    [STATE_KEY]: {
      v: 2, name: '旧档', createdAt: Date.now(),
      lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
      last: { screen: 'home' }
    },
    [GAME_KEY]: {
      v: 1, settings: { size: 13, difficulty: 'easy' }, records: [],
      current: null
    }
  });

  await t('旧档无 routes/classic 字段：归一化兜底不崩', function () {
    var gs = readGameStore();
    assert.ok(Array.isArray(gs.routes), 'routes 应归一化为数组');
    assert.strictEqual(gs.routes.length, 0);
    clickAct('tab-classic');
    assert.ok(doc.querySelector('[data-act="classic-open"]'), '列表正常渲染');
  });

  await t('旧档进行中对局无 classic 字段：归一化后照常续玩', function () {
    boot({
      [STATE_KEY]: {
        v: 2, name: '旧档', createdAt: Date.now(),
        lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
        last: { screen: 'game' }
      },
      [GAME_KEY]: {
        v: 1, settings: { size: 13, difficulty: 'easy' }, records: [],
        current: { size: 13, difficulty: 'easy', moves: [[2, 2]] }
      }
    });
    clickAct('tab-game');
    var nb = doc.querySelector('#game-board-wrap .board[data-play]');
    assert.ok(nb, '旧档对局应照常渲染普通棋盘');
    assert.strictEqual(readGameStore().current.classic, null, '无 classic 字段归一化为 null');
  });

  /* ---------- 场景十一：目标模型 5 态与达成判定 ---------- */
  await t('目标模型：initGoal 开局为 pending，capture 目标记录初始棋子', function () {
    var g = Classic.getById(CLASSIC_ID);
    assert.ok(g.objective, '应有 objective');
    var board = Go.createBoard(g.size);
    for (var i = 0; i < g.setup.length; i++) {
      var s = g.setup[i];
      board[s[2] - 1][s[1] - 1] = s[0];
    }
    var gs = Classic.initGoal(g.objective, board);
    assert.strictEqual(gs.state, 'pending', '开局应为 pending');
    assert.strictEqual(gs.type, 'capture');
    assert.strictEqual(gs.targetStones.length, 1, 'capture 目标应记录 1 枚初始白子');
    /* 未提时 evaluateGoal 仍 pending */
    var ev = Classic.evaluateGoal(board, g.objective, gs);
    assert.strictEqual(ev.state, 'pending', '未提应为 pending，不得判死活');
  });

  await t('目标模型：提掉目标白子后达成 achieved', function () {
    var g = Classic.getById(CLASSIC_ID);
    var board = Go.createBoard(g.size);
    for (var i = 0; i < g.setup.length; i++) {
      var s = g.setup[i];
      board[s[2] - 1][s[1] - 1] = s[0];
    }
    var gs = Classic.initGoal(g.objective, board);
    /* 直接清掉目标白子模拟提子 */
    board[0][2] = 0;
    var ev = Classic.evaluateGoal(board, g.objective, gs);
    assert.strictEqual(ev.state, 'achieved', '目标棋子被提应为 achieved');
  });

  await t('题库全量：8 局（7 局目标题 + 1 局自由对局）', function () {
    var games = Classic.list();
    assert.strictEqual(games.length, 8, '题库应为 8 局（7 局目标题 + 1 局自由对局）');
    var goals = games.filter(function (g) { return g.objective; });
    assert.strictEqual(goals.length, 7, '目标题应为 7 局（4 局母题 + 3 局变式）');
    var types = {};
    var ids = {};
    goals.forEach(function (g) {
      ids[g.id] = true;
      types[g.objective.type] = true;
      /* 每局字段完整 + category 取值合法 */
      assert.ok(g.id && g.name && g.source && g.size && g.setup && g.objective && g.brief,
        g.id + ' 字段应完整');
      assert.ok(Classic.CLASSIC_CATEGORIES.indexOf(g.category) >= 0,
        g.id + ' category 应取自 CLASSIC_CATEGORIES');
      assert.ok(SOLUTIONS[g.id], g.id + ' 应有已知达成着法（SOLUTIONS）');
    });
    assert.ok(types['make-eyes'] && types['connect'] && types['capture'],
      '三语义 make-eyes/connect/capture 各至少 1 局');
    /* 逐局用引擎验算：开局非平凡（非 achieved）+ 存在达成路径 */
    var achievedMap = { 'make-eyes': false, 'connect': false, 'capture': false };
    goals.forEach(function (g) {
      var board = Go.createBoard(g.size);
      for (var i = 0; i < g.setup.length; i++) {
        var s = g.setup[i];
        board[s[2] - 1][s[1] - 1] = s[0];
      }
      var gs = Classic.initGoal(g.objective, board);
      var ev = Classic.evaluateGoal(board, g.objective, gs);
      /* 开局不得开局即达成（非平凡） */
      assert.notStrictEqual(ev.state, 'achieved', g.id + ' 开局不应即达成');
      /* 存在达成路径 */
      var st = tryAchieve(g, board);
      assert.strictEqual(st, 'achieved', g.id + ' 应存在达成路径（可达成）');
      achievedMap[g.objective.type] = true;
    });
    assert.ok(achievedMap['make-eyes'] && achievedMap['connect'] && achievedMap['capture'],
      '三语义各至少 1 局可达成');
  });

  await t('自由对局 classic-dragon-01：无目标、黑先、可构建棋盘', function () {
    var g = Classic.getById('classic-dragon-01');
    assert.ok(g, 'classic-dragon-01 应存在');
    assert.ok(!g.objective, '自由对局不应配 objective');
    assert.strictEqual(g.toMove, 1, '黑先');
    var board = Go.createBoard(g.size);
    for (var i = 0; i < g.setup.length; i++) {
      var s = g.setup[i];
      board[s[2] - 1][s[1] - 1] = s[0];
    }
    assert.strictEqual(Classic.initGoal(g.objective, board).state, 'unknown', '无目标应为 unknown 态');
  });

  await t('批次3 变式题库：3 道变式与母题同语义、不同形状/位置、可达成', function () {
    /* 变式与母题对应关系：变式 id -> 母题 id（同语义，换形状/位置） */
    var variants = [
      { id: 'classic-edge-02', base: 'classic-corner-01' },
      { id: 'classic-mid-03', base: 'classic-mid-01' },
      { id: 'classic-corner-02', base: 'classic-edge-01' }
    ];
    /* 母题集合，用于断言变式不在母题中 */
    var baseIds = {};
    Classic.list().forEach(function (g) {
      baseIds[g.id] = true;
    });
    variants.forEach(function (v) {
      var g = Classic.getById(v.id);
      var base = Classic.getById(v.base);
      assert.ok(g, v.id + ' 变式应存在');
      assert.ok(base, v.base + ' 母题应存在');
      /* 同语义 */
      assert.strictEqual(g.objective.type, base.objective.type,
        v.id + ' 与母题 ' + v.base + ' 应同语义（' + g.objective.type + '）');
      /* 变式不在母题集合外（即确为题库成员，且与母题 id 不同） */
      assert.ok(baseIds[v.id], v.id + ' 应属题库');
      assert.notStrictEqual(v.id, v.base, '变式 id 应与母题 id 不同');
      /* 摆子坐标集合不同（不同形状/位置） */
      var setA = stoneSet(base);
      var setB = stoneSet(g);
      assert.notDeepStrictEqual(setB, setA,
        v.id + ' 摆子应与母题 ' + v.base + ' 不同形状/位置');
      /* 开局非平凡 + 可达成 */
      var board = Go.createBoard(g.size);
      for (var i = 0; i < g.setup.length; i++) {
        var s = g.setup[i];
        board[s[2] - 1][s[1] - 1] = s[0];
      }
      var gs = Classic.initGoal(g.objective, board);
      var ev = Classic.evaluateGoal(board, g.objective, gs);
      assert.notStrictEqual(ev.state, 'achieved', v.id + ' 开局不应即达成');
      var st = tryAchieve(g, board);
      assert.strictEqual(st, 'achieved', v.id + ' 变式应可达成');
      /* category 合法 */
      assert.ok(Classic.CLASSIC_CATEGORIES.indexOf(g.category) >= 0,
        v.id + ' category 应合法');
    });
    /* 变式覆盖三语义 */
    var vTypes = {};
    variants.forEach(function (v) {
      vTypes[Classic.getById(v.id).objective.type] = true;
    });
    assert.ok(vTypes['make-eyes'] && vTypes['connect'] && vTypes['capture'],
      '3 道变式应覆盖 make-eyes/connect/capture 三语义');
  });

  await t('connect 判定：补一手后两锚点同属一块判 achieved', function () {
    var g = Classic.getById('classic-mid-01');
    var board = Go.createBoard(g.size);
    for (var i = 0; i < g.setup.length; i++) {
      var s = g.setup[i];
      board[s[2] - 1][s[1] - 1] = s[0];
    }
    var gs = Classic.initGoal(g.objective, board);
    var ev0 = Classic.evaluateGoal(board, g.objective, gs);
    assert.strictEqual(ev0.state, 'pending', '开局未连通应 pending');
    var r = Go.play(board, 7, 5, 1); /* 0 基 (7,5) = 1 基 (8,6) 连接点 */
    assert.ok(r.ok, '连接点应可落子');
    var ev1 = Classic.evaluateGoal(r.board, g.objective, gs);
    assert.strictEqual(ev1.state, 'achieved', '补一手后应判两锚点连通');
  });

  await t('目标模型：make-eyes 眼位不足时 pending，锚点被提判 failed', function () {
    var board = Go.createBoard(9);
    /* 黑两子被白四面围住、无眼位（气点邻白，均非真眼），眼位不足 */
    board[4][4] = 1; board[4][5] = 1;
    board[3][4] = 2; board[5][4] = 2; board[4][3] = 2;
    board[3][5] = 2; board[5][5] = 2; board[4][6] = 2;
    var gs = Classic.initGoal({ type: 'make-eyes', color: 1, anchors: [[5, 5]] }, board);
    var ev = Classic.evaluateGoal(board, { type: 'make-eyes', color: 1, anchors: [[5, 5]] }, gs);
    assert.strictEqual(ev.state, 'pending', '眼位不足仍 pending');
    /* 锚点被提（非目标棋子）应 failed */
    board[4][4] = 0; board[4][5] = 0;
    var ev2 = Classic.evaluateGoal(board, { type: 'make-eyes', color: 1, anchors: [[5, 5]] }, gs);
    assert.strictEqual(ev2.state, 'failed', '锚点被提应 failed');
  });

  await t('目标入口：topbar 三点打开目标弹窗；页面不保留整行目标卡片', function () {
    boot(baseSeed());
    clickAct('tab-classic');
    clickAct('classic-open');
    var more = $('[data-act="classic-goal-dialog"]');
    assert.ok(more, 'topbar 右侧应有三点目标按钮');
    assert.strictEqual(more.getAttribute('aria-label'), '目标');
    assert.strictEqual(doc.querySelector('.goal-card'), null, '对局页不保留整行目标卡片');
    assert.strictEqual(doc.querySelector('.goal-toggle'), null, '对局页不保留折叠切换按钮');
    assert.strictEqual(doc.querySelector('.goal-body'), null, '对局页不保留目标详情主体');
    assert.ok(doc.body.innerHTML.indexOf('提掉角部直三中间的白子做活') < 0, '对局页不显示目标标题');

    clickAct('classic-goal-dialog');
    var sheet = $('.sheet');
    assert.ok(sheet, '点击三点后应打开目标弹窗');
    assert.ok(sheet.textContent.indexOf('目标') >= 0, '弹窗标题应为「目标」');
    assert.ok(sheet.textContent.indexOf('进行中') >= 0, '弹窗应显示当前目标状态');
    assert.ok(sheet.textContent.indexOf('提掉角部直三中间的白子做活') >= 0, '弹窗应显示目标标题');
    var fact = sheet.querySelector('.goal-fact');
    assert.ok(fact && fact.textContent.trim(), '弹窗应显示目标说明');
    assert.ok($('[data-act="close-dialog"]'), '弹窗应有关闭按钮');

    assert.strictEqual(doc.querySelector('.section-title'), null);
    assert.ok(doc.body.innerHTML.indexOf('入门最友好') < 0);
    var diffButtons = doc.querySelectorAll('.chip.diff-compact');
    assert.equal(diffButtons.length, 3);
    ['初级', '中级', '高级'].forEach(function (name, i) {
      assert.equal(diffButtons[i].textContent, name);
      assert.strictEqual(diffButtons[i].querySelector('small'), null);
    });
  });

  await t('结果页双区块：目标结果 + 数子参考并列', function () {
    clickAct('close-dialog');
    clickAct('classic-end');
    clickAct('classic-end-yes');
    var sheet = $('.sheet');
    assert.ok(sheet, '应有结果弹窗');
    assert.ok(sheet.textContent.indexOf('目标结果') >= 0, '应有目标结果区块');
    assert.ok(sheet.textContent.indexOf('数子参考') >= 0, '应有数子参考区块');
    assert.strictEqual(sheet.querySelectorAll('.sheet-block').length, 2, '应为双区块');
  });

  await t('路线新字段：结算后 route 含 endKind/goal/goalAt/difficulty/score 与经典题名称', function () {
    var gs = readGameStore();
    var r = gs.routes[gs.routes.length - 1];
    var classic = Classic.getById(CLASSIC_ID);
    assert.strictEqual(r.result.endKind, 'manual', 'endKind 字段');
    assert.ok(r.result.goal, '应有 goal 字段');
    assert.ok(Classic.GOAL_STATES.indexOf(r.result.goal.state) >= 0, 'goal.state 应为合法态');
    assert.ok('goalAt' in r.result, '应有 goalAt 字段');
    assert.ok(r.result.difficulty, '应有 difficulty 字段');
    assert.ok(r.result.score && typeof r.result.score.black === 'number', '应有 score 字段');
    assert.equal(r.name, classic.name, '内置经典路线应保存题目标题');
    assert.equal(r.brief, classic.brief, '内置经典路线应保存题目说明');
    assert.strictEqual(r.isTemplate, false, '内置经典路线不应标记为模板');
    var sc = r.result.score;
    assert.ok(sc.stones && typeof sc.stones.b === 'number' && typeof sc.stones.w === 'number', '路线 score 应保留活子明细');
    assert.ok(sc.territory && typeof sc.territory.b === 'number' && typeof sc.territory.w === 'number', '路线 score 应保留围空明细');
    assert.ok(sc.dead && typeof sc.dead.b === 'number' && typeof sc.dead.w === 'number', '路线 score 应保留死子明细');

    var items = global.buildReviewItems();
    var item = null;
    for (var i = 0; i < items.length; i++) {
      if (items[i].kind === 'classic') { item = items[i]; break; }
    }
    assert.ok(item, '复盘列表应有经典路线项');
    assert.equal(item.classicName, classic.name, '复盘标题名称应来自内置题库');
    assert.equal(item.title, classic.name + ' · ' + classic.size + ' 路', '复盘卡片标题应使用解析后的经典题名称');
  });

  await t('未决目标映射：结算时未达成目标态为 unresolved，非死活结论', function () {
    boot(baseSeed());
    clickAct('tab-classic');
    clickAct('classic-open');
    tap(classicBoardEl(), 4, 4, 9);       /* 不提子，仅走一手 */
    clickAct('classic-end');
    clickAct('classic-end-yes');
    var gs = readGameStore();
    var r = gs.routes[gs.routes.length - 1];
    assert.strictEqual(r.result.goal.state, 'unresolved', '未达成未失败应为 unresolved');
  });

  await t('sanitize 归一化：旧路线无新字段时补默认值', function () {
    var old = {
      [STATE_KEY]: {
        v: 2, name: '旧档', createdAt: Date.now(),
        lessons: {}, levels: {}, stats: { moves: 0, captures: 0 },
        last: { screen: 'home' }
      },
      [GAME_KEY]: {
        v: 1, settings: { size: 13, difficulty: 'easy' }, records: [],
        routes: [{
          gid: 'g1', classicId: 'classic-dragon-01', size: 13,
          setup: [[1, 1, 1]], moves: [[1, 1]],
          result: { outcome: 'win', reason: 'score', moveCount: 1 },
          at: 100
        }],
        current: null
      }
    };
    boot(old);
    var gs = readGameStore();
    var r = gs.routes[0];
    assert.strictEqual(r.result.endKind, 'pass', '旧档 endKind 兜底');
    assert.strictEqual(r.result.goal.state, 'unknown', '旧档 goal 兜底 unknown');
    assert.ok('goalAt' in r.result, '旧档补 goalAt 字段');
    assert.ok(r.result.difficulty, '旧档补 difficulty 字段');
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) {
  console.error('测试运行异常：', e && e.stack || e);
  process.exit(1);
});
