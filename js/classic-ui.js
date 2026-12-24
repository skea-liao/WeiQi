(function (global) {
  'use strict';

/* ---------------- 经典棋局（批次 2） ---------------- */

/* 列表筛选维度：棋盘 9/13/19 + 分类（做活/提子/连接/杀棋）
 * 分类取值自 classics.js 的 CLASSIC_CATEGORIES，新增题若不标注则兜底「全部」 */
var CLASSIC_FILTER_SIZES = [
  { id: 'all', name: '全部' },
  { id: '9', name: '9 路' },
  { id: '13', name: '13 路' },
  { id: '19', name: '19 路' }
];
var CLASSIC_FILTER_CATEGORIES = (typeof Classic !== 'undefined' && Classic.CLASSIC_CATEGORIES ? Classic.CLASSIC_CATEGORIES : []).map(function (c) {
  return { id: c, name: c };
});

function classicMatchesFilter(g, f) {
  if (f.size !== 'all' && String(g.size) !== f.size) return false;
  if (f.category && f.category !== 'all' && (g.category || '') !== f.category) return false;
  return true;
}

function classicPlayCount(id) {
  var n = 0;
  for (var i = 0; i < gameStore.routes.length; i++) {
    if (gameStore.routes[i].classicId === id) n++;
  }
  return n;
}

/* 小棋盘缩略：只画摆子，不带交互 */
function classicMiniBoard(g) {
  var black = [], white = [];
  for (var i = 0; i < g.setup.length; i++) {
    var s = g.setup[i];
    if (s[0] === BLACK) { black.push([s[1] - 1, s[2] - 1]); }
    else { white.push([s[1] - 1, s[2] - 1]); }
  }
  return boardHTML({ size: g.size, black: black, white: white, fig: true, mini: true });
}

/* 是否存在该局的进行中尝试（已下过手、未结束）：用于「继续当前 / 重新开始」判断 */
function classicInProgress(id) {
  if (game && game.classic && !game.over && game.classic.id === id && game.moves.length > 0) return true;
  var cur = gameStore.current;
  return !!(cur && cur.classic && cur.classic.id === id && Array.isArray(cur.moves) && cur.moves.length > 0);
}

/* 点击局卡进入对弈：若该局已有进行中尝试，询问继续还是重开 */
function classicOpenConfirmed(id) {
  var g = Classic.getById(id);
  if (!g) { go('classic'); return; }
  if (classicInProgress(id)) {
    showConfirmDiscard(
      '这局还有进行中的尝试',
      '你可以继续当前这盘，或丢弃当前尝试、重新开始。',
      '重新开始',
      function () { startClassic(id); }
    );
    return;
  }
  startClassic(id);
}

/* 摆好固定局面开一局：setup 静默写盘（不判提子/自杀），黑先 */
function startClassic(id) {
  var g = Classic.getById(id);
  if (!g) { go('classic'); return; }
  cancelAI();
  var setupStones = g.setup.slice();
  game = {
    size: g.size,
    difficulty: gameStore.settings.difficulty || 'novice',
    gid: newGid(),
    setup: { stones: setupStones },
    classic: { id: g.id, setup: setupStones },
    classicGame: g,
    board: null,
    moves: [],
    captures: { b: 0, w: 0 },
    lastMove: null,
    koPoint: null,
    turn: g.toMove,
    over: false,
    thinking: false,
    passStreak: 0,
    deadSet: {},
    /* 开局默认电脑执白；对局中可通过归属开关切换为真人执白 */
    whiteControl: 'ai',
    moveActors: []
  };
  game.board = baseBoardFromGame(game);
  /* 目标状态机：开局初始化，记录目标块初始棋子等 */
  game.goalState = Classic.initGoal(g.objective, game.board);
  coachState.viewNo = 0; coachState.latestNo = 0; coachState.open = false;
  coachState.ask = false; coachState.stuck = false; coachState.collapsed = false;
  lastScoreMoves = null;
  persistGame();
  closeDialog();
  go('classic-game');
  maybeAIMove();
}

/* 自定义模板开局：复用经典对局盘面，无目标判定（objective 为空 → unknown 态） */
function startTemplateGame(tpl) {
  if (!tpl) { go('classic'); return; }
  cancelAI();
  var setupStones = (tpl.setup || []).slice();
  game = {
    size: tpl.size,
    difficulty: gameStore.settings.difficulty || 'novice',
    gid: newGid(),
    setup: { stones: setupStones },
    classic: { id: tpl.id, setup: setupStones },
    classicGame: { id: tpl.id, name: tpl.name, size: tpl.size, setup: setupStones, brief: tpl.note || '', objective: null },
    board: null,
    moves: [],
    captures: { b: 0, w: 0 },
    lastMove: null,
    koPoint: null,
    turn: 1,
    over: false,
    thinking: false,
    passStreak: 0,
    deadSet: {},
    whiteControl: 'ai',
    moveActors: []
  };
  game.board = baseBoardFromGame(game);
  game.goalState = Classic.initGoal(null, game.board);
  coachState.viewNo = 0; coachState.latestNo = 0; coachState.open = false;
  coachState.ask = false; coachState.stuck = false; coachState.collapsed = false;
  lastScoreMoves = null;
  persistGame();
  closeDialog();
  go('classic-game');
  maybeAIMove();
}

/* 路线记录：本盘结束存一条尝试（最近 50 条，超出丢最旧） */
function pushClassicRoute() {
  if (!game || !game.classic) return;
  var goal = mapGoalResult(game.goalState);
  var classicMeta = game.classicGame || {};
  gameStore.routes.push({
    gid: game.gid || ('g' + Date.now()),
    classicId: game.classic.id,
    size: game.size,
    name: classicMeta.name || '',
    brief: classicMeta.brief || '',
    category: classicMeta.category || '',
    isTemplate: classicMeta.objective == null,
    setup: game.classic.setup,
    moves: game.moves.slice(),
    moveActors: (game.moveActors || []).slice(),
    result: {
      outcome: game.result.outcome,
      reason: game.result.reason,
      endKind: game.result.endKind || 'pass',
      moveCount: game.moves.length,
      goal: goal.goal,
      goalAt: goal.goalAt,
      difficulty: game.difficulty || 'intermediate',
      score: game.result && typeof game.result.black === 'number'
        ? {
            black: game.result.black,
            white: game.result.white,
            komi: game.result.komi,
            stones: game.result.stones,
            territory: game.result.territory,
            dead: game.result.dead,
            neutral: game.result.neutral
          }
        : null
    },
    at: Date.now()
  });
  gameStore.routes = gameStore.routes.slice(-50);
}

/* 局中目标态映射为结算态：achieved→achieved，failed→failed，
   pending→unresolved（未决，非死活结论），unknown→unknown。 */
function mapGoalResult(goalState) {
  var st = (goalState && goalState.state) || 'unknown';
  if (st === 'achieved' || st === 'failed' || st === 'unresolved' || st === 'unknown') {
    return {
      goal: {
        type: (goalState && goalState.type) || 'unknown',
        state: st,
        title: (goalState && goalState.title) || ''
      },
      goalAt: st === 'achieved' ? (goalState && goalState.achievedAt) || null
        : (st === 'failed' ? (goalState && goalState.failedAt) || null : null)
    };
  }
  return {
    goal: { type: (goalState && goalState.type) || 'unknown', state: 'unresolved', title: '' },
    goalAt: null
  };
}

/* 结束本盘：reason = score（围棋规则结束：认输 / 双方连续 pass）/ manual（手动结束）。
   结算口径统一数子（中国规则：活子 + 围空 + 中立空半数 + 贴目），与普通对局 endGameByScore 同口径；
   死子由 findDeadStones 标记，局部死活判断复用 analyzeLife。
   opts.forceLoss：认输等强制负场景，直接记 loss，不依赖数子结果；opts.endKind 记录结束类型（resign/pass/manual）。 */
function classicSettle(reason, opts) {
  opts = opts || {};
  if (!game || game.over || !game.classicGame) return;
  cancelAI();
  game.over = true;
  var komi = komiFor(game.size);
  game.deadSet = computeDeadSet(game.board);
  var sc = GoAI.estimate(game.board, komi, game.deadSet);
  var black = sc.black;
  var white = sc.white;
  var outcome = opts.forceLoss ? 'loss'
    : (black > white ? 'win' : (white > black ? 'loss' : 'draw'));
  /* 结算时把未终结的 pending 目标态映射为 unresolved（未决，非死活结论） */
  if (game.goalState && game.goalState.state === 'pending') {
    game.goalState = Classic.updateGoal(game.board, game.goalState);
    if (game.goalState.state === 'pending') game.goalState.state = 'unresolved';
  }
  game.result = {
    outcome: outcome,
    reason: reason,
    endKind: opts.endKind || (reason === 'manual' ? 'manual' : 'pass'),
    moveCount: game.moves.length,
    black: black,
    white: white,
    komi: komi,
    stones: { b: sc.stones.b, w: sc.stones.w },
    territory: { b: sc.territory.b, w: sc.territory.w },
    dead: sc.dead,
    neutral: sc.neutral
  };
  pushClassicRoute();
  gameStore.current = null;
  saveGameStore();
  render();
  showClassicResultDialog();
}

/* 轻教练形势条：基于当前局面讲形势，不剧透正解。
   light=轻提示（默认）；answer=点出要点；off=关闭 */
function classicCoachNote() {
  if (!game || game.over) return null;
  ensureCoachNotes(game, game.moves.length);
  var notes = game._coachNotes || [];
  /* 回看历史时取该手讲稿，保证提示与棋盘一致 */
  if (coachState.viewNo > 0 && coachState.viewNo <= notes.length && notes[coachState.viewNo - 1]) {
    return notes[coachState.viewNo - 1];
  }
  for (var i = notes.length - 1; i >= 0; i--) {
    if (notes[i]) return notes[i];
  }
  try {
    var focus = null;
    if (game.goalState && game.goalState.state !== 'unknown') {
      focus = {
        type: game.goalState.type,
        color: game.goalState.color,
        anchors: game.goalState.anchors,
        state: game.goalState.state,
        fact: game.classicGame.objective ? game.classicGame.objective.title : ''
      };
    }
    return Coach.buildSituationNote(game.board, { color: game.turn, komi: komiFor(game.size), focus: focus });
  } catch (e) { return null; }
}

function renderClassicBoard() {
  if (!game) return;
  var holder = $('#classic-board-holder');
  if (!holder) return;
  var v = gameViewAt(coachState.viewNo);
  var st = collectStones(v.board);
  var marks = [];
  var kp = null;
  if (classicCoachMode === 'answer' && !v.historical) {
    var note = classicCoachNote();
    if (note && note.keyPoint) kp = note.keyPoint;
  }
  if (kp) marks.push({ kind: 'ring', x: kp[0], y: kp[1] });
  holder.innerHTML = boardHTML({
    size: game.size,
    black: st.black,
    white: st.white,
    lastMove: v.lastMove,
    marks: marks,
    play: !v.historical,
    animate: true
  });
  var s = $('#classic-status-text');
  if (s) s.innerHTML = gameStatusText(v);
  renderClassicCoach();
}

/* 刷新经典棋局教练条（翻看历史时同步显示对应手数与「回到当前」） */
function renderClassicCoach() {
  var slot = $('#classic-coach-slot');
  if (!slot) return;
  slot.innerHTML = classicCoachBarHtml();
}

function classicCoachBarHtml() {
  if (classicCoachMode === 'off') return '';
  var note = classicCoachNote();
  if (!note) return '';
  var cls = note.tone === 'bad' ? 'bad' : (note.tone === 'good' ? 'good' : '');
  var viewNo = coachState.viewNo;
  var latest = game ? game.moves.length : 0;
  var stepping = viewNo > 0 && viewNo < latest;
  var head = '教练 · 形势' + (stepping ? ' · 第 ' + viewNo + ' 手' : '');
  var kpHint = (classicCoachMode === 'answer' && note.keyPoint)
    ? '<div class="sub-tip">推荐要点在棋盘 ● 处，试试先想再点。</div>' : '';
  var nav = stepping ? '<div class="coach-row">' +
    '<button class="btn ghost" data-act="classic-coach-prev"' + (viewNo <= 1 ? ' disabled' : '') + '>‹</button>' +
    '<button class="btn ghost coach-key" data-act="classic-coach-latest">回到当前</button>' +
    '<button class="btn ghost" data-act="classic-coach-next"' + (viewNo >= latest ? ' disabled' : '') + '>›</button>' +
    '</div>' : '';
  return '<div class="classic-coach coach-card ' + cls + '">' +
    '<div class="coach-head">' + esc(head) + '</div>' +
    '<div class="coach-line">' + esc(note.headline) + '</div>' +
    '<div class="coach-detail">' + esc(note.detail) + '</div>' +
    kpHint + nav + '</div>';
}

/* 目标短文案：列表页卡片用，从 objective 取 */
function goalShortText(g) {
  var o = g.objective;
  if (!o) return '黑先';
  if (o.title) return o.title;
  if (o.type === 'capture') return '提子';
  if (o.type === 'make-eyes') return '做活';
  if (o.type === 'connect') return '连接';
  return '黑先';
}

function viewClassic() {
  var sizes = CLASSIC_FILTER_SIZES.map(function (s) {
    return '<button class="chip' + (classicFilter.size === s.id ? ' on' : '') +
      '" data-act="classic-filter-size" data-size="' + s.id + '">' + s.name + '</button>';
  }).join('');

  var cats = [{ id: 'all', name: '全部' }].concat(CLASSIC_FILTER_CATEGORIES).map(function (c) {
    return '<button class="chip' + (classicFilter.category === c.id ? ' on' : '') +
      '" data-act="classic-filter-category" data-category="' + esc(c.id) + '">' + c.name + '</button>';
  }).join('');

  var games = CLASSIC_GAMES.filter(function (g) {
    return classicMatchesFilter(g, classicFilter);
  });

  var cards = games.map(function (g) {
    var goalTxt = goalShortText(g);
    return '<button class="classic-card" data-act="classic-open" data-id="' + g.id + '">' +
      '<div class="classic-thumb">' + classicMiniBoard(g) + '</div>' +
      '<div class="classic-info">' +
      '<b>' + esc(g.name) + '</b>' +
      '<small>' + esc(g.source) + '</small>' +
      '<span class="classic-meta">' + g.size + ' 路 · ' + esc(goalTxt) +
      ' · ' + esc(g.category || '综合') +
      ' · 已试 ' + classicPlayCount(g.id) + ' 次</span>' +
      '</div>' +
      '<span class="classic-go">对弈</span>' +
      '</button>';
  }).join('');

  if (!cards) {
    cards = '<div class="note-card" style="margin-top:16px"><h3>这个筛选下还没有棋局</h3>' +
      '<p>换个棋盘看看。</p></div>';
  }

  var templateHtml = (typeof global.templateSectionHtml === 'function') ? global.templateSectionHtml() : '';

  return '' +
    '<div class="screen has-tabbar classic-screen">' +
    '<div class="topbar"><div class="topbar-title">经典棋局</div>' +
    '<div class="topbar-sub">固定局面反复试走 · 同一盘棋，无数种下法</div></div>' +
    '<div class="template-entry-row">' +
    '<button class="btn ghost block" data-act="template-add">生成模板</button>' +
    '<button class="btn ghost block" data-act="template-my-list">我的模板</button>' +
    '</div>' +
    '<div class="chip-row classic-filter-row">' + sizes + '</div>' +
    '<div class="chip-row classic-filter-row">' + cats + '</div>' +
    '<div class="classic-list">' + cards + '</div>' +
    templateHtml +
    '<p class="fade-note">做过的尝试和路线回放统一移到底部「复盘」。</p>' +
    '</div>';
}

/* 目标弹窗信息：仅内置经典题（objective 非空）存在 */
function goalDialogInfo() {
  if (!game || !game.classicGame || !game.classicGame.objective) return null;
  var o = game.classicGame.objective || {};
  var st = (game.goalState && game.goalState.state) || 'unknown';
  var label = Classic.GOAL_LABELS[st] || '未知';
  var cls = st === 'achieved' ? 'goal-achieved' : (st === 'failed' ? 'goal-failed' : (st === 'pending' ? 'goal-pending' : 'goal-unknown'));
  var fact = Classic.goalFactText(game.board, o, game.goalState);
  return { objective: o, state: st, label: label, cls: cls, fact: fact };
}

function goalMoreButtonHtml() {
  if (!goalDialogInfo()) return '';
  return '<button type="button" class="icon-btn goal-more-btn" data-act="classic-goal-dialog" aria-label="目标" title="目标">⋯</button>';
}

function showClassicGoalDialog() {
  var info = goalDialogInfo();
  if (!info) return;
  var title = info.objective.title || '未定义目标';
  showDialog(
    '<div class="sheet">' +
    '<h2>目标</h2>' +
    '<div class="goal-card ' + info.cls + '">' +
    '<div class="goal-head"><b>' + esc(title) + '</b><span class="goal-state">' + esc(info.label) + '</span></div>' +
    '<div class="goal-fact">' + esc(info.fact) + '</div>' +
    '</div>' +
    '<div class="sheet-actions"><button class="btn ghost block" data-act="close-dialog">关闭</button></div>' +
    '</div>'
  );
}

function viewClassicGame() {
  if (!game || !game.classicGame) { go('classic'); return ''; }
  var g = game.classicGame;
  var v = gameViewAt(coachState.viewNo);
  var diffChips = GAME_LEVELS.map(function (l) {
    var active = game.difficulty === l.id ? ' on' : '';
    return '<button class="chip diff diff-compact' + active +
      '" data-act="classic-diff" data-level="' + l.id + '">' + l.name + '</button>';
  }).join('');

  var coachChips = '' +
    '<button class="chip' + (classicCoachMode === 'light' ? ' on' : '') +
      '" data-act="classic-coach-mode" data-mode="light">轻提示</button>' +
    '<button class="chip' + (classicCoachMode === 'answer' ? ' on' : '') +
      '" data-act="classic-coach-mode" data-mode="answer">推荐要点</button>' +
    '<button class="chip' + (classicCoachMode === 'off' ? ' on' : '') +
      '" data-act="classic-coach-mode" data-mode="off">关闭</button>';

  return '' +
    '<div class="screen classic-game-screen">' +
    '<div class="topbar">' +
    '<button class="icon-btn" data-act="classic-back" aria-label="返回列表">' + ICONS.back + '</button>' +
    '<div class="topbar-title">' + esc(g.name) + '</div>' +
    '<span class="pill">' + g.size + ' 路</span>' +
    goalMoreButtonHtml() +
    '</div>' +
    '<p class="classic-brief">' + esc(g.brief || '') + '</p>' +
    '<div class="chip-row compact">' + diffChips + '</div>' +
    '<div class="board-scroll" id="classic-board-wrap"><div id="classic-board-holder"></div></div>' +
    '<div id="classic-coach-slot">' + classicCoachBarHtml() + '</div>' +
    '<div class="play-status"><span class="dot' + (v.turn === WHITE ? ' white-dot' : '') + '"></span>' +
    '<span id="classic-status-text">' + gameStatusText(v) + '</span></div>' +
    '<div class="chip-row classic-coach-row">' + coachChips + '</div>' +
    '<div class="game-tools classic-tools">' +
    '<button class="btn ghost" data-act="classic-undo">悔棋</button>' +
    '<button class="btn ghost" data-act="classic-pass">停一手</button>' +
    '<button class="btn ghost" data-act="classic-resign">认输</button>' +
    '<button class="btn ghost" data-act="classic-end">结束本盘</button>' +
    '<button class="btn ghost" data-act="classic-again">再来一盘</button>' +
    '<button class="btn ghost" data-act="classic-switch">换局</button>' +
    '<button class="btn ghost" data-act="classic-coach-log">提示</button>' +
    '<button class="btn ghost" data-act="game-white-control">' + (game.whiteControl === 'human' ? 'AI 执白' : '真人执白') + '</button>' +
    '</div>' +
    '<p class="fade-note">你执黑先行，电脑执白。悔棋会撤回到你上一次落子之前。' +
    (game.size >= 13 ? '棋盘较大，可以上下左右滑动。' : '') + '</p>' +
    '</div>';
}

function showClassicResultDialog() {
  if (!game || !game.result) return;
  var r = game.result;
  var title, detail, medalCls = 'win-medal', medalTxt = ICONS.check;
  if (r.endKind === 'resign') {
    title = '认输';
    medalCls += ' fail';
    medalTxt = '认';
    detail = '你选择认输，本盘记负。共 ' + r.moveCount + ' 手。';
  } else if (r.outcome === 'win') {
    title = '黑胜';
    medalTxt = '胜';
    detail = '共 ' + r.moveCount + ' 手。';
  } else if (r.outcome === 'loss') {
    title = '白胜';
    medalCls += ' fail';
    medalTxt = '败';
    detail = '共 ' + r.moveCount + ' 手，换个下法再来一次。';
  } else {
    title = '和局';
    medalTxt = '和';
    detail = '共 ' + r.moveCount + ' 手。';
  }

  /* 目标结果区块：5 态，未决/未知与达成/未达成严格区分；自定义模板无目标时不渲染 */
  var objective = game.classicGame && game.classicGame.objective;
  var goalBlock = '';
  if (objective) {
    var gst = (game.goalState && game.goalState.state) || 'unknown';
    var gLabel = Classic.GOAL_LABELS[gst] || '未知';
    var gCls = gst === 'achieved' ? 'goal-achieved' : (gst === 'failed' ? 'goal-failed' : (gst === 'pending' ? 'goal-pending' : 'goal-unknown'));
    var gTitle = objective.title || '目标';
    goalBlock = '<div class="sheet-block">' +
      '<div class="block-title">目标结果</div>' +
      '<div class="goal-card ' + gCls + '">' +
      '<div class="goal-head"><b>' + esc(gTitle) + '</b><span class="goal-state">' + esc(gLabel) + '</span></div>' +
      '<div class="goal-fact">' + esc(Classic.goalFactText(game.board, objective, game.goalState)) + '</div>' +
      '</div></div>';
  }

  /* 数子参考区块：与目标并列展示，不再只有数子 */
  var scoreBlock = '<div class="sheet-block">' +
    '<div class="block-title">数子参考</div>' +
    '<p class="sheet-detail">黑地盘 ' + r.black + '，白地盘 ' + r.white + '（白含贴目 ' + r.komi + '）。' +
    '中国规则数子口径，仅作参考，不作为目标达成结论。</p></div>';

  showDialog(
    '<div class="sheet">' +
    '<div class="' + medalCls + '">' + medalTxt + '</div>' +
    '<h2>' + title + '</h2>' +
    '<p>' + detail + '</p>' +
    goalBlock + scoreBlock +
    '<div class="sheet-actions">' +
    '<button class="btn primary block" data-act="classic-again">再来一盘</button>' +
    '<button class="btn ghost block" data-act="classic-switch">换局</button>' +
    '<button class="btn ghost block" data-act="classic-routes">看路线</button>' +
    '</div>' +
    '</div>'
  );
}

/* 回放一条路线：复用复盘（recordGame 支持 setup 还原初始局面） */
function openClassicRoute(idx, source) {
  var r = gameStore.routes[idx];
  if (!r) { toast('这条尝试已经不在了'); return; }
  var score = (r.result && r.result.score) || null;
  var resolved = typeof classicMetaForRoute === 'function' ? classicMetaForRoute(r) : null;
  var rec = {
    gid: r.gid || ('g' + r.at),
    size: r.size,
    classicId: r.classicId,
    name: resolved && resolved.name ? resolved.name : (r.name || ''),
    brief: resolved && resolved.brief ? resolved.brief : (r.brief || ''),
    category: resolved && resolved.category ? resolved.category : (r.category || ''),
    isTemplate: resolved ? resolved.isTemplate : (r.isTemplate === true),
    line: r.moves.slice(),
    setup: { stones: r.setup },
    reason: r.result.reason,
    result: r.result.outcome,
    black: score ? score.black : null,
    white: score ? score.white : null,
    komi: score ? score.komi : null,
    stones: score ? score.stones : null,
    territory: score ? score.territory : null,
    dead: score ? score.dead : null,
    neutral: score ? score.neutral : null,
    moveActors: Array.isArray(r.moveActors) ? r.moveActors.slice() : []
  };
  /* 经典路线允许 0 着手（例如立即认输），固定局面本身就是合法复盘内容。
     给 recordGame 一个明确的 classic 来源，不改变普通记录非空 line 标准。 */
  startReview(rec, source || 'review', { allowEmpty: true });
}
  global.CLASSIC_FILTER_SIZES = CLASSIC_FILTER_SIZES;
  global.CLASSIC_FILTER_CATEGORIES = CLASSIC_FILTER_CATEGORIES;
  global.classicMatchesFilter = classicMatchesFilter;
  global.classicPlayCount = classicPlayCount;
  global.classicMiniBoard = classicMiniBoard;
  global.classicInProgress = classicInProgress;
  global.classicOpenConfirmed = classicOpenConfirmed;
  global.startClassic = startClassic;
  global.startTemplateGame = startTemplateGame;
  global.pushClassicRoute = pushClassicRoute;
  global.mapGoalResult = mapGoalResult;
  global.classicSettle = classicSettle;
  global.classicCoachNote = classicCoachNote;
  global.renderClassicBoard = renderClassicBoard;
  global.renderClassicCoach = renderClassicCoach;
  global.classicCoachBarHtml = classicCoachBarHtml;
  global.goalShortText = goalShortText;
  global.viewClassic = viewClassic;
  global.showClassicGoalDialog = showClassicGoalDialog;
  global.viewClassicGame = viewClassicGame;
  global.showClassicResultDialog = showClassicResultDialog;
  global.openClassicRoute = openClassicRoute;
})(typeof window !== 'undefined' ? window : globalThis);
