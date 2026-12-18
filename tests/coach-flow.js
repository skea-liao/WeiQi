/* 教练系统回归：node tests/coach-flow.js
 * 覆盖：实时提示（明棋）、先想后看考校、复盘冻结与返回实战、推演变体判断、设置持久化。 */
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
var Go = global.Go;

var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* 轮询等待目标状态成立，超时返回 false。
 * 取代固定 sleep：等的是真实结果（落子写入/讲稿渲染），而非经验时长，更快且更稳。 */
async function waitFor(fn, timeout, interval) {
  var deadline = Date.now() + (timeout || 3000);
  var step = interval || 20;
  for (;;) {
    try { if (fn()) return true; } catch (e) { /* 状态尚未就绪，继续等 */ }
    if (Date.now() >= deadline) return false;
    await sleep(step);
  }
}

var doc = null, ls = null;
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
function tap(b, x, y, size) {
  var rect = b.getBoundingClientRect();
  var m = Number(b.getAttribute('data-margin')) || 0;
  var span = size + 2 * m;
  doc.__emit('click', {
    target: b,
    clientX: (x + 0.5 + m) / span * rect.width,
    clientY: (y + 0.5 + m) / span * rect.height
  });
}
function readGameStore() { return JSON.parse(ls.getItem(GAME_KEY)); }
function readState() { return JSON.parse(ls.getItem(STATE_KEY)); }

function baseState(coachMode) {
  var levels = {};
  // 把 p-net-quiz 之前的练习都标记为已通过，解锁枷这一关
  var ids = ['p-place', 'p-capture-one', 'p-capture-two', 'p-edge-two', 'p-corner-capture',
    'p-escape', 'p-connect', 'p-cut', 'p-suicide-trap', 'p-two-groups', 'p-edge-three',
    'p-hunt-three', 'p-double-atari', 'p-ladder'];
  ids.forEach(function (id) { levels[id] = { passed: true, stars: 3, at: 1 }; });
  return {
    v: 2, name: '测试棋手', createdAt: Date.now(),
    lessons: {}, levels: levels, stats: { moves: 0, captures: 0 },
    last: { screen: 'home' }
  };
}

function baseStore(coachMode) {
  return {
    v: 1,
    settings: { size: 9, difficulty: 'easy', coachMode: coachMode || 'auto', coachStrict: false, coachAutoReview: false },
    records: [], current: null
  };
}

async function startGame() {
  clickAct('tab-game');
  clickAct('game-start');
  await waitFor(function () { return doc.querySelector('#game-board-wrap .board'); }, 1500);
}

async function main() {
  /* ---------- 明棋模式：落子后教练面板出讲稿 ---------- */
  await boot({ [STATE_KEY]: baseState('auto'), [GAME_KEY]: baseStore('auto') });
  clickAct('tab-game');

  await t('大厅：有「明棋 / 先想后看」切换', function () {
    assert.ok(doc.querySelector('[data-act="game-coach-mode"].on'), '应有当前模式高亮');
  });

  await t('明棋：设置里能切到「先想后看」', function () {
    var chip = doc.querySelector('[data-act="game-coach-mode"][data-mode="manual"]');
    assert.ok(chip, '应有「先想后看」按钮');
    chip.click();
    var st = readGameStore();
    assert.strictEqual(st.settings.coachMode, 'manual');
    assert.strictEqual(doc.querySelector('[data-act="game-coach-mode"].on').dataset.mode, 'manual');
  });

  await t('设置：复盘宽松度与自动复盘可持久化', function () {
    clickAct('coach-strict');
    clickAct('coach-auto-review');
    var st = readGameStore();
    assert.strictEqual(st.settings.coachStrict, true);
    assert.strictEqual(st.settings.coachAutoReview, true);
  });

  clickAct('game-start');
  await sleep(60);

  await t('明棋：页面上有教练面板容器', function () {
    assert.ok($('#coach-panel'), '应渲染 #coach-panel');
    assert.strictEqual($('#coach-panel').innerHTML, '', '初始应无内容');
  });

  var saw = false;
  for (var i = 0; i < 6 && !saw; i++) {
    var b = doc.querySelector('#game-board-wrap .board[data-play]');
    if (!b) break;
    /* 找第一个空点下 */
    var size = Number(b.dataset.size) || 9, done = false;
    for (var y = 0; y < size && !done; y++) for (var x = 0; x < size; x++) {
      if (!doc.querySelector('.stone.b[data-x="' + x + '"][data-y="' + y + '"]') &&
          !doc.querySelector('.stone.w[data-x="' + x + '"][data-y="' + y + '"]')) {
        tap(b, x, y, size); done = true; break;
      }
    }
    if (!done) break;
    await waitFor(function () {
      var p = $('#coach-panel');
      return p && p.innerHTML !== '' && p.innerHTML.indexOf('coach-') >= 0;
    }, 2000);
    var p = $('#coach-panel');
    if (p && p.innerHTML.indexOf('coach-') >= 0 && p.innerHTML !== '') saw = true;
  }
  await t('明棋：落子后教练给出实时讲稿', function () { assert.ok(saw, '教练面板应出现讲稿'); });

  /* ---------- 先想后看：先考校再给答案 ---------- */
  await boot({ [STATE_KEY]: baseState('manual'), [GAME_KEY]: baseStore('manual') });
  await startGame();

  await t('先想后看：askTarget 判定逻辑正确', function () {
    var b = Go.createBoard(9);
    b[1][1] = 1; b[1][3] = 1; b[1][2] = 2;   // 白 (2,1) 剩 (2,0)/(2,2) 两气，黑下 (2,2) 成打吃
    var before = Go.clone(b);
    Go.play(b, 2, 2, 1, {});
    var atari = Coach.buildMoveNote(before, [2, 2], 1, { actor: 'ai', moveNo: 4 });
    assert.ok(atari, '打吃应生成讲稿');
    assert.deepStrictEqual(Coach.askTarget(atari), atari.keyPoint, '打吃应可考校');
    assert.deepStrictEqual(atari.keyPoint, [2, 0], '打吃的要点应是那最后一口气');

    var cap = Go.createBoard(9);
    cap[0][0] = 2; cap[1][0] = 1; cap[0][1] = 1;
    var capBefore = Go.clone(cap);
    Go.play(cap, 2, 0, 1, {});   // 黑提白 (0,0)
    var capNote = Coach.buildMoveNote(capBefore, [2, 0], 1, { actor: 'ai', moveNo: 5 });
    assert.strictEqual(Coach.askTarget(capNote), null, '提子这手不该考校（keyPoint 就是刚下的点）');

    var st = Coach.buildSituationNote(b, { moveNo: 6, color: 1, includeScore: true });
    assert.ok(st && st.keyPoint, '局面讲稿应给出学生下一手');
    assert.deepStrictEqual(Coach.askTarget(st), st.keyPoint, '局面讲稿应可考校');
  });

  await t('打吃讲稿：给出被吃方的逃活提示（可逃/难逃）', function () {
    /* 黑 (0,1)(0,2) 两口气 (1,1)(1,2)，白下 (1,1) 打吃；黑抢先 (1,2) 可连出 */
    var esc = Go.createBoard(9);
    esc[1][0] = 1; esc[2][0] = 1; esc[0][0] = 2; esc[3][0] = 2;
    var escBefore = Go.clone(esc);
    Go.play(esc, 1, 1, 2, {});
    var escNote = Coach.buildMoveNote(escBefore, [1, 1], 2, { actor: 'ai', moveNo: 4 });
    assert.ok(escNote, '打吃应生成讲稿');
    assert.ok(escNote.detail.indexOf('连出逃活') >= 0, '可逃时应提示抢先落子连出');
    assert.ok(escNote.detail.indexOf('B7') >= 0, '逃活点坐标应与棋盘标签一致（B7）');

    /* 同形但 (2,1) 四周被白封死：黑无处可逃 */
    var dead = Go.createBoard(9);
    dead[1][0] = 1; dead[2][0] = 1;
    dead[0][0] = 2; dead[3][0] = 2; dead[0][1] = 2; dead[3][1] = 2; dead[1][2] = 2; dead[2][2] = 2;
    var deadBefore = Go.clone(dead);
    Go.play(dead, 1, 1, 2, {});
    var deadNote = Coach.buildMoveNote(deadBefore, [1, 1], 2, { actor: 'ai', moveNo: 4 });
    assert.ok(deadNote, '打吃应生成讲稿');
    assert.ok(deadNote.detail.indexOf('很难直接逃出') >= 0, '无处可逃时应如实告知');
  });

  await t('复盘：区分你的好棋 / 你的败着 / 电脑的好棋', function () {
    /* 黑第 5 手脱离战场，白第 6 手提掉黑两子：败着应归你，提子应归电脑 */
    var rev = Coach.reviewGame(9, [[0, 0], [1, 0], [0, 1], [0, 2], [8, 8], [1, 1]], { outcome: 'loss', margin: -6 });
    assert.strictEqual(rev.timeline[4].actor, 'user', '第 5 手应是你下的');
    assert.strictEqual(rev.timeline[5].actor, 'ai', '第 6 手应是电脑下的');
    assert.strictEqual(rev.summary.mistakes.length, 1, '应只记一次你的败着');
    assert.strictEqual(rev.summary.mistakes[0].moveNo, 5, '败着应是第 5 手');
    assert.ok(rev.summary.overall.indexOf('第 5 手') >= 0, '综合评价要点名第 5 手');
    var aiNos = rev.summary.aiGood.map(function (p) { return p.moveNo; });
    assert.ok(aiNos.indexOf(6) >= 0, '电脑提子要记为电脑的好棋');
    assert.ok(!rev.summary.highlights.some(function (p) { return p.moveNo === 6; }), '电脑的好棋不能算成你的亮点');

    /* 黑第 3 手提掉白一子：好棋应归你 */
    var rev2 = Coach.reviewGame(9, [[1, 0], [0, 0], [0, 1]], { outcome: 'win', margin: 8 });
    assert.ok(rev2.summary.highlights.some(function (p) { return p.moveNo === 3; }), '你提子要记为你的好棋');
    assert.strictEqual(rev2.summary.mistakes.length, 0, '这盘不该有你的败着');
    assert.ok(rev2.summary.overall.indexOf('赢') >= 0, '赢棋的综合评价应提赢');

    var rev3 = Coach.reviewGame(5, [[3, 3]], { baseLine: [[1, 1], [2, 2], [3, 3]], startMoveNo: 4 });
    assert.strictEqual(rev3.timeline[0].moveNo, 4, '分支后手号应从原复盘承接');
    assert.strictEqual(rev3.timeline[0].color, 2, '基础局面过后轮到白棋');
    var beforeBoard = rev3.timeline[0].boardBefore;
    var beforeBlack = beforeBoard.flat().filter(function (v) { return v === 1; }).length;
    var beforeWhite = beforeBoard.flat().filter(function (v) { return v === 2; }).length;
    assert.strictEqual(beforeBlack, 2, '复盘基础局面应保留分支前已有黑子');
    assert.strictEqual(beforeWhite, 1, '复盘基础局面应保留分支前已有白子');
  });

  await t('F3：headline 去掉「——这手是」后缀，phase 保留在结构化字段', function () {
    var b = Go.createBoard(9);
    b[3][2] = 1; b[3][4] = 1; b[2][3] = 1;
    var before = Go.clone(b);
    Go.play(b, 3, 3, 2, {});
    var note = Coach.buildMoveNote(before, [3, 3], 2, { actor: 'user', moveNo: 1 });
    assert.ok(note, '送吃应生成讲稿');
    assert.ok(note.headline.indexOf('——这手是') < 0, 'headline 不应带「——这手是」后缀，实际=' + note.headline);
    assert.strictEqual(typeof note.phase, 'string', 'phase 应保留在结构化字段不上屏');
  });

  var triggered = false, asked = false, revealed = false;
  for (var j = 0; j < 10 && !revealed; j++) {
    var b2 = doc.querySelector('#game-board-wrap .board[data-play]');
    if (!b2) break;
    var sz = Number(b2.dataset.size) || 9, done2 = false;
    for (var y2 = 0; y2 < sz && !done2; y2++) for (var x2 = 0; x2 < sz; x2++) {
      if (!doc.querySelector('.stone.b[data-x="' + x2 + '"][data-y="' + y2 + '"]') &&
          !doc.querySelector('.stone.w[data-x="' + x2 + '"][data-y="' + y2 + '"]')) {
        tap(b2, x2, y2, sz); done2 = true; break;
      }
    }
    if (!done2) break;
    await waitFor(function () { return doc.querySelector('[data-act="coach-open"]'); }, 2000);
    var trg = doc.querySelector('[data-act="coach-open"]');
    if (trg) {
      triggered = true;
      trg.click();
      var gotAsk = await waitFor(function () { return $('.coach-card.ask'); }, 1200);
      if (gotAsk) {
        asked = true;
        clickAct('coach-reveal');
        await waitFor(function () { return $('.coach-card') && !$('.coach-card.ask'); }, 1500);
        if ($('.coach-card')) revealed = true;
      } else if ($('.coach-card')) {
        revealed = true;   // 这手不可考，点开直接讲
      }
    }
  }
  await t('先想后看：出现「老师有新提示」并能进入考校/看答案', function () {
    assert.ok(triggered, '应出现老师有新提示');
    assert.ok(revealed, '点击后应给出答案（考校或直接讲稿）');
  });

  /* ---------- 复盘：冻结实战 + 返回实战 ---------- */
  await boot({ [STATE_KEY]: baseState('auto'), [GAME_KEY]: baseStore('auto') });
  await startGame();
  var b3 = doc.querySelector('#game-board-wrap .board[data-play]');
  var mBeforeTap = readGameStore().current ? readGameStore().current.moves.length : 0;
  tap(b3, 0, 0, Number(b3.dataset.size) || 9);
  await waitFor(function () {
    var c = readGameStore().current;
    return c && c.moves.length >= mBeforeTap + 2;   /* 用户一手 + 电脑一手 */
  }, 3000);
  var movesBefore = readGameStore().current.moves.length;

  clickAct('game-review');
  await waitFor(function () { return $('.rv-timeline') && doc.querySelector('[data-act="review-close"]'); }, 1500);
  await t('复盘：渲染出时间轴与「返回实战」', function () {
    assert.ok($('.rv-timeline'), '应有手数时间轴');
    assert.ok(doc.querySelector('[data-act="review-close"]'), '应有返回实战入口');
  });

  await sleep(800);   /* 冻结观察窗：覆盖一个完整 AI 回合即可证明实战被冻结 */
  await t('复盘：期间电脑不再落子（实战被冻结）', function () {
    var now = readGameStore().current.moves.length;
    assert.strictEqual(now, movesBefore, '复盘期间手数不应变化');
  });

  clickAct('review-close');
  await waitFor(function () { return doc.querySelector('#game-board-wrap .board'); }, 1500);
  await t('返回实战：回到对局且未被污染', function () {
    assert.ok(doc.querySelector('#game-board-wrap .board'), '应回到对局棋盘');
    assert.strictEqual(readGameStore().current.moves.length, movesBefore, '手数保持不变');
  });

  /* ---------- 提示记录：面板翻手 + 弹层回看 ---------- */
  await boot({ [STATE_KEY]: baseState('auto'), [GAME_KEY]: baseStore('auto') });
  await startGame();

  /* 依次尝试各点，落进空点即返回（测试不假设 DOM 上有坐标标记） */
  function playAny() {
    var cur = readGameStore().current;
    var b = doc.querySelector('#game-board-wrap .board[data-play]');
    if (!b) return false;
    var size = Number(b.dataset.size) || 9;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var before = cur ? cur.moves.length : 0;
      tap(b, x, y, size);
      var after = readGameStore().current ? readGameStore().current.moves.length : 0;
      if (after > before) return true;
    }
    return false;
  }

  playAny();
  await waitFor(function () { return $('#coach-panel').innerHTML.indexOf('第 2 手') >= 0; }, 3000);   /* 用户第 1 手 + 电脑第 2 手 */

  await t('提示记录：面板显示最新一手', function () {
    assert.ok($('#coach-panel').innerHTML.indexOf('第 2 手') >= 0, '应显示第 2 手');
  });

  await t('提示记录：可翻回上一手，棋盘随之锁定', function () {
    clickAct('coach-prev');
    assert.ok($('#coach-panel').innerHTML.indexOf('第 1 手') >= 0, '应显示第 1 手');
    assert.ok(!doc.querySelector('#game-board-wrap .board[data-play]'), '回看历史时棋盘不应可落子');
    assert.ok(doc.querySelector('[data-act="coach-latest"]'), '应有「回到当前」按钮');
  });

  await t('提示记录：一键回到当前，棋盘恢复可落子', function () {
    clickAct('coach-latest');
    assert.ok($('#coach-panel').innerHTML.indexOf('第 2 手') >= 0, '应回到第 2 手');
    assert.ok(doc.querySelector('#game-board-wrap .board[data-play]'), '应恢复可落子');
  });

  playAny();
  await waitFor(function () {
    var c = readGameStore().current;
    return c && c.moves.length >= 4;   /* 用户第 3 手 + 电脑第 4 手 */
  }, 3000);

  await t('提示记录：弹层列出每一手', async function () {
    clickAct('game-coach-log');
    await waitFor(function () { return doc.querySelectorAll('.log-row').length > 0; }, 1500);
    var rows = doc.querySelectorAll('.log-row');
    assert.ok(rows.length >= 4, '应列出至少 4 手，实际 ' + rows.length);
  });

  await t('提示记录：点任一手跳转主面板并锁定棋盘', function () {
    var row0 = doc.querySelector('.log-row[data-i="0"]');
    assert.ok(row0, '应有第 1 手行');
    row0.click();
    assert.ok(!$('#dialog-root').innerHTML, '弹层应关闭');
    assert.ok($('#coach-panel').innerHTML.indexOf('第 1 手') >= 0, '应跳到第 1 手');
    assert.ok(!doc.querySelector('#game-board-wrap .board[data-play]'), '跳回历史手时棋盘应锁定');
  });

  await t('提示记录：明棋可收起，收起后不再自动弹出', function () {
    clickAct('coach-close');
    assert.ok(doc.querySelector('[data-act="coach-open"]'), '收起后应出现「有新提示」');
  });

  await t('提示记录：点「有新提示」重新展开', function () {
    clickAct('coach-open');
    assert.ok(!doc.querySelector('[data-act="coach-open"]'), '展开后不应再有 trigger');
  });

  /* ---------- 推演关：枷走完后出变体判断 ---------- */
  await boot({ [STATE_KEY]: baseState('auto'), [GAME_KEY]: baseStore('auto') });
  clickAct('home-open-path');
  await waitFor(function () { return doc.querySelector('[data-act="open-level"][data-id="p-net-quiz"]'); }, 1500);
  var lvlBtn = doc.querySelector('[data-act="open-level"][data-id="p-net-quiz"]');
  await t('枷：路径页能找到这一关', function () { assert.ok(lvlBtn, '应渲染 p-net-quiz 入口'); });
  lvlBtn.click();
  await waitFor(function () { return doc.querySelector('#play-board-wrap .board[data-play]'); }, 1500);

  var drillBoard = function () { return doc.querySelector('#play-board-wrap .board[data-play]'); };
  await t('枷：进入推演页', function () { assert.ok(drillBoard(), '应有推演棋盘'); });

  var seq = [[1, 3], [3, 3], [3, 4]];
  for (var k = 0; k < seq.length; k++) {
    var db = drillBoard();
    if (!db) break;
    tap(db, seq[k][0], seq[k][1], 7);
    /* 等电脑应手完成、学生步解锁；变体页出现即提前收尾 */
    await waitFor(function () { return doc.querySelector('.quiz-opt'); }, 1500);
    if (doc.querySelector('.quiz-opt')) break;
  }

  await t('枷：推演走完后出现变体判断', function () {
    assert.ok(doc.querySelector('.quiz-opt'), '变体应给出选项');
    assert.ok($('.topbar-title').textContent.indexOf('接不归') < 0, '不应还是答题页');
  });

  await t('变体：答错会提示再想，答对过关', async function () {
    var opts = doc.querySelectorAll('.quiz-opt');
    assert.ok(opts.length >= 2, '变体至少两个选项');
    opts[opts.length - 1].click();          // 选最后一个（错）
    await sleep(120);
    assert.ok(doc.querySelector('.quiz-opt'), '答错后应留在变体页');
    var right = doc.querySelector('.quiz-opt[data-i="0"]');
    right.click();
    await waitFor(function () { var d = $('#dialog-root'); return d && d.innerHTML; }, 2500);
    var dlg = $('#dialog-root');
    assert.ok(dlg && dlg.innerHTML, '答对应弹出过关结算');
    assert.ok(dlg.innerHTML.indexOf('★') >= 0, '结算应含星级');
  });
}

main().then(function () {
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) process.exit(1);
}).catch(function (e) {
  console.error('执行出错:', e && e.stack || e);
  process.exit(1);
});
