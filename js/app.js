(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  window.$ = $;

  /* 启动时按全局已读好的存档重新初始化共享状态（core.js 的 state 为全局暴露） */
  window.state = loadState();
resetRuntimeState();

  /* ---------------- 数据与路径 ---------------- */

  /* ---------------- 状态与存储（含旧版迁移） ---------------- */

  /* obj 可缺省（读 localStorage）；导入存档时直接传入待归一化的对象 */
  /* ---------------- 对局模式（独立存储，不改动学习进度） ---------------- */

  /* 生成一局棋的稳定身份，用于把复盘记录绑到具体某一局上 */
  /* 清洗复盘记录：只保留合法字段，封顶 200 条（超出丢最旧） */
  /* 清洗历史存档里的非法着手：非数组元素一律视为停一手，避免重建时把脏数据当坐标 */
  /* 清洗摆子列表 [color, x, y]，返回合法子数组（或 null） */
  /* 对局存档里的 setup：对象 { stones: [...] }（与 baseBoardFromGame 一致） */
  /* 经典标识：{ id, setup }，setup 为原始摆子数组 */
  /* 路线记录：最多 50 条，超出丢最旧 */
  /* 单字段清洗隔离：某字段清洗抛错只丢该字段（事故：路线清洗异常曾整包回退，连对局记录一起清空） */
  /* v3.0：普通记录只有具备非空 line 才能逐手复盘。
     line 中的 null 是停一手的合法占位，不能据此删除整条记录。 */
  /* 最近一次 loadGameStore 因 dropUnreviewable 实际移除的记录数（仅内存状态） */
  /* obj 可缺省（读 localStorage）；导入存档时直接传入待清洗的对象。
     options.dropUnreviewable=true 用于导入/云端采纳，本地启动默认保留到首次进入复盘询问。 */
  /* v3.0 有效棋盘数据：无 line 的普通记录不算，但路线和笔记始终受保护。
     入参为 Store.buildExport 形状（{ game }），供 CloudSync 内容守卫复用。 */
  /* 清理确实移除过记录、且整个本地存档为空时，给云同步一次推送例外。
     必须在 saveState/saveGameStore 安排防抖推送之前调用。 */
  /* 云同步接线：数据访问与提示回调注入 CloudSync（模块缺失时不接入） */
  if (typeof CloudSync !== 'undefined') {
    CloudSync.init({
      getSave: function () { return Store.buildExport(state, gameStore); },
      isEmptyLocal: localSaveIsEmpty,
      hasGameData: saveHasReviewData,
      applyCloud: applyCloudSave,
      toast: function (msg) { toast(msg); }
    });
  }

  /* 起始盘公共入口：无 setup 时等价 Go.createBoard(size)；
     有 setup（经典棋局固定初始局面）时先静默写棋盘数组（直接写 board[y][x]，
     不走 Go.play，避免误判提子 / 自杀），再由调用方按 moves 重放。
     setup.stones 为 [color, x, y]，坐标 1 基（x 列 1..size，y 行 1..size）。 */
  /* 取第 viewNo 手对应的回看局面（不改动 game 本体）：
     非「刻意回看历史」（stuck=false）时一律跟随当前手，避免落子后 viewNo 滞后被误判；
     stuck=true 且 viewNo < 当前手数时，从起始盘重放前 viewNo 手，此时落子被禁用（historical=true）。 */
  /* ---------------- 进度计算 ---------------- */

  /* 已连续通过到第几关：用于顺序解锁，避免旧版映射到后段关卡时把整条路都解开 */
  /* ---------------- 路由 ---------------- */

  /* 首页动态棋谚：进入首页即换，避免与上一次相同（进入即换，不设定时）。 */
  /* 经典棋局：列表筛选 + 教练形势条模式 + 路线回放返回目标 */
  /* ---------------- 通用 UI ---------------- */

  /* 需要丢弃当前尝试的二次确认弹窗：confirmAct 为确认后执行的动作 */
  /* 对局/尝试的日期时间：显示到小时分钟 */
  /* ---------------- 棋盘渲染 ---------------- */

  /* m：为坐标留出的边距（以路为单位），默认 0 */
  /* ---------------- 欢迎页 ---------------- */

  function viewWelcome() {
    return '' +
      '<div class="screen welcome">' +
      '<div class="brand">' +
      '<div class="brand-logo"></div>' +
      '<div><div class="brand-name">GO · 入门到进阶</div><div class="brand-title">围棋第一步</div></div>' +
      '</div>' +
      '<h1>看懂围棋？<br>先下<em>第一手</em>。</h1>' +
      '<p class="welcome-lead">讲一个知识点，马上在棋盘上练一手。从吃子一路学到征子、打劫、双活、官子，手机打开即玩。</p>' +
      '<div class="feature-list">' +
      '<div class="feature"><div class="feature-ico">' + ICONS.book + '</div><div><b>讲练一体</b><small>每讲完一点，紧接着就是练习</small></div></div>' +
      '<div class="feature"><div class="feature-ico">' + ICONS.board + '</div><div><b>34 个进阶练习</b><small>7 章，从入门到收官，难度递增</small></div></div>' +
      '<div class="feature"><div class="feature-ico">' + ICONS.check + '</div><div><b>进度自动保存</b><small>老用户进度会自动迁移，不会丢</small></div></div>' +
      '</div>' +
      '<div class="name-field">' +
      '<label for="welcome-name">给自己起个名字</label>' +
      '<input id="welcome-name" class="name-input" maxlength="12" placeholder="例如：小棋手" autocomplete="nickname" value="' + esc(state.name) + '">' +
      '</div>' +
      '<button class="btn primary block" data-act="welcome-start">开始学棋</button>' +
      '<p class="welcome-note">无需注册，进度保存在这台手机上</p>' +
      '</div>';
  }

  /* ---------------- 首页 ---------------- */

  function levelIdExists(id) { return !!LEVEL_MAP[id]; }

  /* 从棋谚池随机取一条，避免与上一次相同（进入即换）。 */
  function pickProverb() {
    var pool = (typeof PROVERBS !== 'undefined' && PROVERBS) ? PROVERBS : [];
    if (!pool.length) return null;
    var idx;
    if (pool.length === 1) {
      idx = 0;
    } else {
      do {
        idx = Math.floor(Math.random() * pool.length);
      } while (idx === homeProverbIdx);
    }
    homeProverbIdx = idx;
    return pool[idx];
  }

  /* 章内步骤行（讲解课 + 练习关）：学习路径页与首页「七章进阶路」手风琴共用同一套 markup。 */
  function chapterStepRows(ci) {
    var ch = CHAPTERS[ci];
    var rows = '';
    ch.units.forEach(function (u) {
      u.teach.forEach(function (tid) {
        var lesson = LESSON_MAP[tid];
        if (!lesson) return;
        var done = lessonDone(tid);
        rows += '<button class="path-step teach' + (done ? ' done' : '') + '" data-act="open-lesson" data-id="' + tid + '" data-step="0">' +
          '<span class="step-body"><span class="step-no">讲解</span><b>' + esc(lesson.title) + '</b><small>' + esc(lesson.subtitle) + '</small></span>' +
          (done ? '<span class="step-state done">' + ICONS.check + '</span>' : '<span class="step-state">' + ICONS.book + '</span>') +
          '</button>';
      });
      u.practice.forEach(function (pid) {
        var lv = LEVEL_MAP[pid];
        if (!lv) return;
        var rec = state.levels[pid];
        var done = !!(rec && rec.passed);
        var unlocked = isPracticeUnlocked(pid);
        var isNext = unlocked && !done;
        var cls = 'path-step practice' + (done ? ' done' : '') + (!unlocked ? ' locked' : '') + (isNext ? ' next' : '');
        var right = !unlocked
          ? '<span class="step-state">' + ICONS.lock + '</span>'
          : done ? '<span class="step-state done">' + ICONS.check + '</span>' : '<span class="pill accent">挑战</span>';
        rows += '<button class="' + cls + '" data-act="open-level" data-id="' + pid + '">' +
          '<span class="step-body"><span class="step-no">练习 ' + practiceNo(pid) + ' · ' + esc(lv.tag) + '</span><b>' + esc(lv.title) + '</b><small>' + (unlocked ? esc(lv.goal) : '通过前面的练习后解锁') + '</small></span>' +
          right +
          '</button>';
      });
    });
    return '<div class="step-list">' + rows + '</div>';
  }

  function viewHome() {
    if (!homeProverb) homeProverb = pickProverb();
    var dayNo = Math.max(1, Math.ceil((Date.now() - (state.createdAt || Date.now())) / 86400000));

    var prov = homeProverb ? (homeProverb.t + (homeProverb.d ? '——' + homeProverb.d : '')) : '';

    var chapterRows = CHAPTERS.map(function (ch, ci) {
      var total = 0, done = 0;
      ch.units.forEach(function (u) { u.practice.forEach(function (pid) { total++; if (levelDone(pid)) done++; }); });
      var open = !!homeAccordion[ci];
      return '<div class="chapter-row-wrap">' +
        '<button class="chapter-head home-chapter-head' + (open ? ' open' : '') + '" data-act="home-accordion" data-chapter="' + ci + '">' +
        '<span class="chapter-badge">' + (ci + 1) + '</span>' +
        '<div><b>' + esc(ch.title) + '</b><small>' + esc(ch.subtitle) + '</small></div>' +
        '<span class="chapter-count">' + done + '/' + total + '</span>' +
        '<span class="chapter-arrow">' + (open ? '▾' : '›') + '</span>' +
        '</button>' +
        (open ? chapterStepRows(ci) : '') +
        '</div>';
    }).join('');

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="home-head">' +
      '<div class="avatar">' + esc((state.name || '棋').slice(0, 1)) + '</div>' +
      '<div class="home-hello"><small>第 ' + dayNo + ' 天 · 慢慢来</small><b>你好，' + esc(state.name || '小棋手') + '</b></div>' +
      '</div>' +
      (prov ? '<div class="proverb-quote"><b>棋谚</b><p>' + esc(prov) + '</p></div>' : '') +
      '<div class="entry-grid">' +
      '<button class="entry-card" data-act="home-open-path">' +
      '<span class="ec-ico">' + ICONS.book + '</span>' +
      '<b>学习知识练习</b><small>七章进阶，讲练一体</small>' +
      '</button>' +
      '<button class="entry-card" data-act="tab-classic">' +
      '<span class="ec-ico">' + ICONS.path + '</span>' +
      '<b>经典棋局</b><small>固定局面反复试走</small>' +
      '</button>' +
      '<button class="entry-card" data-act="tab-game">' +
      '<span class="ec-ico">' + ICONS.board + '</span>' +
      '<b>自由对局</b><small>空盘开局，和电脑下一盘</small>' +
      '</button>' +
      '</div>' +
      '<div class="section-title"><h2>七章进阶路</h2><span>讲一段，练一手</span></div>' +
      '<div class="chapter-list">' + chapterRows + '</div>' +
      '<p class="fade-note">进度已保存在本机，下次打开会自动接着来</p>' +
      '</div>';
  }

  /* ---------------- 学习路径 ---------------- */

  function viewPath() {
    var lvd = levelsDoneCount();
    var pct = Math.round(lvd / LEVELS.length * 100);

    var chaptersHTML = CHAPTERS.map(function (ch, ci) {
      var total = 0, done = 0;
      ch.units.forEach(function (u) { u.practice.forEach(function (pid) { total++; if (levelDone(pid)) done++; }); });
      return '<div class="path-chapter" id="path-chapter-' + ci + '">' +
        '<div class="chapter-head"><span class="chapter-badge">' + (ci + 1) + '</span><div><b>' + esc(ch.title) + '</b><small>' + esc(ch.subtitle) + '</small></div><span class="chapter-count">' + done + '/' + total + '</span></div>' +
        chapterStepRows(ci) +
        '</div>';
    }).join('');

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar sticky"><button class="icon-btn" data-act="path-back" aria-label="返回主页">' + ICONS.back + '</button><div class="topbar-title">学习路径</div><div class="topbar-sub">' + totalStars() + ' / ' + (LEVELS.length * 3) + ' 星</div></div>' +
      '<div class="levels-summary">' +
      '<div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div>' +
      '<div><b>' + (lvd === LEVELS.length ? '全部通关！' : '已通过 ' + lvd + ' / ' + LEVELS.length + ' 个练习') + '</b>' +
      '<small>' + (lvd === LEVELS.length ? '可以重玩，挑战三星。' : '讲解和练习交替进行，边学边下。') + '</small></div>' +
      '</div>' +
      chaptersHTML +
      '<p class="fade-note">练习按顺序解锁；每通过一个，自动打开下一个</p>' +
      '</div>';
  }

  /* ---------------- 讲解 ---------------- */

  function viewLesson() {
    var lesson = LESSON_MAP[route.lessonId];
    if (!lesson) { go('path'); return ''; }
    if (lesson.tree) return viewTreeLesson(lesson);
    var stepIdx = Math.min(route.step || 0, lesson.steps.length - 1);
    var step = lesson.steps[stepIdx];
    var fig = step.fig || { size: 9, black: [], white: [], marks: [] };
    var isLast = stepIdx === lesson.steps.length - 1;
    var dots = lesson.steps.map(function (_, i) {
      var cls = i === stepIdx ? 'on' : (i < stepIdx ? 'done' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    var nextStep = isLast ? nextStepAfter('teach', lesson.id) : null;
    var finishLabel = '学完了';
    if (nextStep && nextStep.kind === 'practice') finishLabel = '去练一练';

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="back-path" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(lesson.title) + '</div>' +
      '<div class="lesson-progress">' + dots + '</div>' +
      '</div>' +
      '<div class="lesson-stage" data-step="' + stepIdx + '">' +
      '<div class="fig-card"><div class="board-fig">' + boardHTML({
        size: fig.size, black: fig.black, white: fig.white, marks: fig.marks, fig: true, animate: false
      }) + '</div></div>' +
      '<h2 class="lesson-heading">' + esc(step.heading) + '</h2>' +
      '<p class="lesson-text">' + step.text + '</p>' +
      (stepIdx === 0 ? '<div class="lesson-tip"><span class="t">' + ICONS.bulb + '</span><span>看图就行，不用记文字。看完马上动手练。</span></div>' : '') +
      '</div>' +
      '<div class="lesson-actions">' +
      (stepIdx > 0 ? '<button class="btn ghost" data-act="lesson-prev">上一张</button>' : '') +
      '<button class="btn primary" data-act="' + (isLast ? 'lesson-finish' : 'lesson-next') + '">' + (isLast ? finishLabel : '下一步') + '</button>' +
      '</div>' +
      '</div>';
  }

  /* ---------------- 练习：棋盘关 ---------------- */

  function startLevel(id, session) {
    var level = LEVEL_MAP[id];
    if (!level) return;
    if (level.type === 'quiz' && level.drill) {
      var dsize = (level.fig && level.fig.size) || 9;
      var db = Go.createBoard(dsize);
      ((level.fig && level.fig.black) || []).forEach(function (p) { db[p[1]][p[0]] = BLACK; });
      ((level.fig && level.fig.white) || []).forEach(function (p) { db[p[1]][p[0]] = WHITE; });
      playSession = {
        levelId: id, kind: 'drill', board: db, moves: 0,
        capturedTotal: 0, lastMove: null, koPoint: null,
        done: false, result: null, drillStep: 0, variantIdx: null,
        say: level.drill.intro || level.goal
      };
      markLast({
        screen: 'play', levelId: id,
        session: { board: Go.encode(db), moves: 0, capturedTotal: 0, lastMove: null, koPoint: null }
      });
    } else if (level.type === 'quiz') {
      playSession = { levelId: id, kind: 'quiz', wrong: 0, done: false, result: null };
    } else {
      var size = level.size || 9;
      var board, moves = 0, capturedTotal = 0, lastMove = null, koPoint = null;
      if (session && session.board) {
        board = Go.decode(session.board, size);
        moves = session.moves || 0;
        capturedTotal = session.capturedTotal || 0;
        lastMove = session.lastMove || null;
        koPoint = session.koPoint || null;
      } else {
        board = Go.createBoard(size);
        (level.black || []).forEach(function (p) { board[p[1]][p[0]] = BLACK; });
        (level.white || []).forEach(function (p) { board[p[1]][p[0]] = WHITE; });
      }
      playSession = {
        levelId: id, kind: 'play', board: board, moves: moves,
        capturedTotal: capturedTotal, lastMove: lastMove, koPoint: koPoint, done: false, result: null
      };
      markLast({
        screen: 'play', levelId: id,
        session: {
          board: Go.encode(board), moves: moves,
          capturedTotal: capturedTotal, lastMove: lastMove, koPoint: koPoint
        }
      });
    }
    go('play', { levelId: id });
  }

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
      difficulty: gameStore.settings.difficulty || 'beginner',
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
      deadSet: {}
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

  /* 路线记录：本盘结束存一条尝试（最近 50 条，超出丢最旧） */
  function pushClassicRoute() {
    if (!game || !game.classic) return;
    var goal = mapGoalResult(game.goalState);
    gameStore.routes.push({
      gid: game.gid || ('g' + Date.now()),
      classicId: game.classic.id,
      size: game.size,
      setup: game.classic.setup,
      moves: game.moves.slice(),
      result: {
        outcome: game.result.outcome,
        reason: game.result.reason,
        endKind: game.result.endKind || 'pass',
        moveCount: game.moves.length,
        goal: goal.goal,
        goalAt: goal.goalAt,
        difficulty: game.difficulty || 'intermediate',
        score: game.result && typeof game.result.black === 'number'
          ? { black: game.result.black, white: game.result.white }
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
     结算口径统一数子（中国规则：子 + 围空 + 贴目），与普通对局 endGameByScore 同口径，
     不跑死活判定，Go.analyzeLife 不参与经典局结算。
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
      dead: sc.dead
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

    return '' +
      '<div class="screen has-tabbar classic-screen">' +
      '<div class="topbar"><div class="topbar-title">经典棋局</div>' +
      '<div class="topbar-sub">固定局面反复试走 · 同一盘棋，无数种下法</div></div>' +
      '<div class="chip-row classic-filter-row">' + sizes + '</div>' +
      '<div class="chip-row classic-filter-row">' + cats + '</div>' +
      '<div class="classic-list">' + cards + '</div>' +
      '<p class="fade-note">做过的尝试和路线回放统一移到底部「复盘」。</p>' +
      '</div>';
  }

  /* 目标卡：经典对弈页显示当前目标与达成状态（5 态） */
  function classicGoalCardHtml() {
    if (!game || !game.classicGame) return '';
    var g = game.classicGame;
    var o = g.objective || {};
    var st = (game.goalState && game.goalState.state) || 'unknown';
    var label = Classic.GOAL_LABELS[st] || '未知';
    var cls = st === 'achieved' ? 'goal-achieved' : (st === 'failed' ? 'goal-failed' : (st === 'pending' ? 'goal-pending' : 'goal-unknown'));
    var fact = Classic.goalFactText(game.board, o, game.goalState);
    return '<div class="goal-card ' + cls + '">' +
      '<div class="goal-head"><b>目标</b><span class="goal-state">' + esc(label) + '</span></div>' +
      '<div class="goal-text">' + esc(o.title || '未定义目标') + '</div>' +
      '<div class="goal-fact">' + esc(fact) + '</div>' +
      '</div>';
  }

  function viewClassicGame() {
    if (!game || !game.classicGame) { go('classic'); return ''; }
    var g = game.classicGame;
    var v = gameViewAt(coachState.viewNo);
    var diffChips = GAME_LEVELS.map(function (l) {
      return '<button class="chip diff' + (game.difficulty === l.id ? ' on' : '') +
        '" data-act="classic-diff" data-level="' + l.id + '">' +
        '<b>' + l.name + '</b><small>' + l.desc + '</small></button>';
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
      '</div>' +
      '<p class="classic-brief">' + esc(g.brief || '') + '</p>' +
      classicGoalCardHtml() +
      '<div class="section-title"><h2>难度</h2><span>入门最友好</span></div>' +
      '<div class="chip-row">' + diffChips + '</div>' +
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

    /* 目标结果区块：5 态，未决/未知与达成/未达成严格区分 */
    var gst = (game.goalState && game.goalState.state) || 'unknown';
    var gLabel = Classic.GOAL_LABELS[gst] || '未知';
    var gCls = gst === 'achieved' ? 'goal-achieved' : (gst === 'failed' ? 'goal-failed' : (gst === 'pending' ? 'goal-pending' : 'goal-unknown'));
    var gTitle = (game.classicGame && game.classicGame.objective && game.classicGame.objective.title) || '目标';
    var goalBlock = '<div class="sheet-block">' +
      '<div class="block-title">目标结果</div>' +
      '<div class="goal-card ' + gCls + '">' +
      '<div class="goal-head"><b>' + esc(gTitle) + '</b><span class="goal-state">' + esc(gLabel) + '</span></div>' +
      '<div class="goal-fact">' + esc(Classic.goalFactText(game.board, game.classicGame.objective, game.goalState)) + '</div>' +
      '</div></div>';

    /* 数子参考区块：与目标并列展示，不再只有数子 */
    var scoreBlock = '<div class="sheet-block">' +
      '<div class="block-title">数子参考</div>' +
      '<p class="sheet-detail">黑 ' + r.black + ' 子，白 ' + r.white + ' 子（贴目 ' + r.komi + '）。' +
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
    var rec = {
      gid: r.gid || ('g' + r.at),
      size: r.size,
      line: r.moves.slice(),
      setup: { stones: r.setup },
      reason: r.result.reason,
      result: r.result.outcome
    };
    /* 经典路线允许 0 着手（例如立即认输），固定局面本身就是合法复盘内容。
       给 recordGame 一个明确的 classic 来源，不改变普通记录非空 line 标准。 */
    startReview(rec, source || 'review', { allowEmpty: true });
  }

  /* ---------------- 我的 ---------------- */

  function changelogItemsHtml(log) {
    var html = '';
    for (var i = 0; i < log.length; i++) {
      var c = log[i];
      html += '<div style="margin-top:9px"><b>v' + esc(c.v) + '</b> · ' + esc(c.date) +
        (c.title ? ' · ' + esc(c.title) : '') + '</div>';
      if (c.items && c.items.length) {
        html += '<div style="padding-left:14px; color: var(--ink-3)">';
        for (var j = 0; j < c.items.length; j++) {
          html += '<div style="margin-top:3px">· ' + esc(c.items[j]) + '</div>';
        }
        html += '</div>';
      }
    }
    return html;
  }

  function changelogHtml() {
    var log = typeof CHANGELOG !== 'undefined' ? CHANGELOG : [];
    return changelogItemsHtml(log);
  }

  /* ---------------- 版本更新：检测 / 提示 / 手动检查 ---------------- */

  var SEEN_VERSION_KEY = 'weiqi-first-step:seen-version';

  function getSeenVersion() {
    var v = Store.read(SEEN_VERSION_KEY, '');
    return typeof v === 'string' ? v : '';
  }

  function setSeenVersion(v) {
    Store.write(SEEN_VERSION_KEY, v);
  }

  /* '2.1.0' 与 '2.0.9' 逐段按数字比较，返回 1 / 0 / -1 */
  function cmpVersion(a, b) {
    var pa = String(a || '').split('.');
    var pb = String(b || '').split('.');
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = parseInt(pa[i], 10) || 0;
      var y = parseInt(pb[i], 10) || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function swReg() {
    try {
      if (window.__weiqiSW) return window.__weiqiSW;
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg) window.__weiqiSW = reg;
        }).catch(function () {});
      }
    } catch (e) {}
    return window.__weiqiSW || null;
  }

  var pendingUpdate = null;

  function showUpdateBar() {
    var el = document.getElementById('update-bar');
    if (!el) {
      el = document.createElement('div');
      el.id = 'update-bar';
      el.className = 'update-bar';
      document.body.appendChild(el);
    }
    el.innerHTML =
      '<span class="ub-text">发现新版本 v' + esc(APP_VERSION) + '</span>' +
      '<span class="ub-actions">' +
      '<button class="ub-btn" data-act="sw-update-now">立即更新</button>' +
      '<button class="ub-btn ub-ghost" data-act="sw-update-log">看看更新</button>' +
      '</span>';
    el.classList.add('show');
  }

  function hideUpdateBar() {
    var el = document.getElementById('update-bar');
    if (el) el.classList.remove('show');
  }

  /* 有新版本时直接弹「版本与更新」清单（与「我的」页同口径），
   * 不再单弹「已更新到 vX」说明，避免多个弹窗先后出现 */
  function showWhatsNew() {
    setSeenVersion(APP_VERSION);
    showDialog(
      '<div class="sheet">' +
      '<h2>版本与更新</h2>' +
      '<div class="sheet-log">' + changelogHtml() + '</div>' +
      '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
      '</div>'
    );
  }

  /* 立即应用等待中的新 SW；接管后 controllerchange 会自动刷新页面 */
  function applyUpdate() {
    var w = pendingUpdate;
    if (!w) { checkUpdate(); return; }
    try { w.postMessage({ type: 'weiqi-skip-waiting' }); } catch (e) {}
    hideUpdateBar();
    toast('正在更新，稍候…');
  }

  /* 手动检查更新：强制浏览器比对 sw.js，有新版本由事件监听自动提示 */
  function checkUpdate() {
    var reg = swReg();
    if (!reg || !navigator.onLine) { toast('当前无法检查更新，稍后再试'); return; }
    toast('正在检查更新…');
    var done = false;
    function settle() {
      if (done) return;
      done = true;
      /* update() 完成后新 SW 已进入 waiting（updatefound 事件同步触发），
       * 有等待版本时交给底部提示条，不报「已是最新版本」 */
      if (pendingUpdate || (reg && reg.waiting)) {
        if (!pendingUpdate && reg.waiting) { pendingUpdate = reg.waiting; showUpdateBar(); }
        return;
      }
      toast('已是最新版本');
    }
    var timer = setTimeout(settle, 3000);
    try {
      reg.update().then(function () {
        clearTimeout(timer);
        /* 留一小段宽限，等 updatefound/statechange 事件落地再下结论 */
        setTimeout(settle, 200);
      }, function () {
        clearTimeout(timer);
        settle();
      });
    } catch (e) {
      clearTimeout(timer);
      settle();
    }
  }

  function bindSWUpdate(reg) {
    if (!reg) return;
    var onWaiting = function () {
      if (reg.waiting) {
        pendingUpdate = reg.waiting;
        showUpdateBar();
      }
    };
    if (reg.waiting) onWaiting();
    reg.addEventListener('updatefound', function () {
      var sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', function () {
        if (sw.state === 'installed' && reg.waiting) onWaiting();
      });
    });
  }

  function setupSWUpdate() {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker) return;
    /* 新 SW 接管（controllerchange）后自动刷新页面：无需手动点「立即更新」。
     * 仅在原本就有 controller 时刷新，避免首次注册 SW 时多刷一次。 */
    var swHadController = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloaded || !swHadController) return;
      swReloaded = true;
      window.location.reload();
    });
    var reg = swReg();
    if (reg) {
      bindSWUpdate(reg);
      /* 每次启动强制重新比对 sw.js：iOS 主屏 PWA 的自动检查可能延迟，
       * 显式 update() 保证每次打开都拿到最新版本号 */
      try { reg.update().catch(function () {}); } catch (e) {}
      return;
    }
    window.__weiqiSWReady = function (r) { bindSWUpdate(r); };
  }

  /* 进入应用时，若内容版本比上次看到的新，弹一次更新说明 */
  function announceNewVersion() {
    var seen = getSeenVersion();
    if (!seen) { setSeenVersion(APP_VERSION); return; }
    /* 有等待中的新 SW 时，交给底部提示条引导，避免弹窗叠加；
     * 弹窗前再复查一次（新 SW 可能在本函数之后才进入 waiting） */
    if (pendingUpdate) return;
    if (cmpVersion(APP_VERSION, seen) > 0) {
      setTimeout(function () {
        if (pendingUpdate) return;
        showWhatsNew();
      }, 600);
    }
  }

  /* ---------------- 数据：导出 / 导入 / 清除 / 分享 ---------------- */

  var pendingImport = null;
  /* 启动首拉进行中：applyCloudSave 暂不渲染，由 boot 统一路由 */
  var bootSyncPending = false;
  /* 进入复盘前暂存的实战对局，退出复盘时还原 */
  var liveGameBeforeReview = null;

  function exportSave() {
    var text = JSON.stringify(Store.buildExport(state, gameStore));
    /* 不支持下载的环境（含测试仿真）：把文本挂到全局，便于断言 */
    try { window.__weiqiExportText = text; } catch (e2) {}
    var name = 'weiqi-first-step-' + new Date().toISOString().slice(0, 10) + '.json';
    var blob = null;
    try { if (typeof Blob !== 'undefined') blob = new Blob([text], { type: 'application/json' }); } catch (e) {}
    /* 移动端（安装型 PWA）下脚本触发的 <a download> 下载会被系统拦截，
     * 优先用系统分享（iOS/安卓可调起分享面板把存档存到「文件」等位置），
     * 不支持分享的环境回退到常规下载 */
    if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      var file = (typeof File !== 'undefined') ? new File([blob], name, { type: 'application/json' }) : null;
      if (file) {
        try {
          navigator.share({ title: '围棋第一步 · 存档', text: '围棋第一步存档：' + name, files: [file] }).then(
            function () { toast('已调起系统分享，请选择保存位置'); },
            function () { downloadSave(blob, name); }
          );
          return;
        } catch (e3) { /* 不支持 files 分享，回退下载 */ }
      }
    }
    downloadSave(blob, name);
  }

  function downloadSave(blob, name) {
    var ok = false;
    try {
      if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        ok = true;
      }
    } catch (e) { ok = false; }
    toast(ok ? '已导出存档 JSON' : '已生成存档文本');
  }

  function importText(text) {
    var payload = null;
    try { payload = JSON.parse(String(text)); } catch (e) { payload = null; }
    var chk = payload ? Store.validateImport(payload) : { ok: false, reason: '不是有效的存档文件' };
    if (!chk.ok) { toast(chk.reason); return; }
    pendingImport = payload;
    showDialog(
      '<div class="sheet">' +
      '<h2>导入存档</h2>' +
      '<p>导入会覆盖当前的学习进度与对局记录，确定继续吗？</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="me-import-yes">覆盖并导入</button>' +
      '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
      '</div>' +
      '</div>'
    );
  }

  function applyImport() {
    if (!pendingImport) return;
    state = loadState(pendingImport.study);
    gameStore = loadGameStore(pendingImport.game, { dropUnreviewable: true });
    armEmptyPushAfterCleanup(lastLoadDroppedUnreviewable);
    saveState();
    saveGameStore();
    cancelAI();
    game = restoreGame(gameStore.current);
    pendingImport = null;
    closeDialog();
    go('home');
    toast('导入成功，已恢复进度');
  }

  /* 云端恢复：与导入同口径——用云端载荷重归一化 state / gameStore 并回写本地。
   * 落地校验：云端带棋盘数据而清洗后为空（清洗异常）→ 放弃本次采纳，保留本地，绝不静默清空。 */
  function applyCloudSave(payload) {
    var srcGame = (payload && payload.game) || {};
    var cloudHasGame = saveHasReviewData({ game: srcGame });
    var nextGame = loadGameStore(payload.game, { dropUnreviewable: true });
    var loadedHasGame = saveHasReviewData({ game: nextGame });
    if (cloudHasGame && !loadedHasGame) return;
    state = loadState(payload.study);
    gameStore = nextGame;
    armEmptyPushAfterCleanup(lastLoadDroppedUnreviewable);
    saveState();
    saveGameStore();
    cancelAI();
    game = restoreGame(gameStore.current);
    /* 启动首拉期间由 boot 统一路由，避免拉取落地时抢先渲染 */
    if (bootSyncPending) return;
    if (route.screen === 'welcome' && state.name) go('home');
    else render();
  }

  function clearAll() {
    Store.remove(STORAGE_KEY);
    Store.remove(GAME_KEY);
    state = defaultState();
    gameStore = defaultGameStore();
    cancelAI();
    game = null;
    pendingImport = null;
    closeDialog();
    go('home');
    toast('已清除全部数据');
  }

  function buildShareText() {
    var lvd = levelsDoneCount();
    var rec = gameStore.records && gameStore.records.length ? gameStore.records[0] : null;
    var last;
    if (!rec) {
      last = '还没有对局记录';
    } else {
      var res = rec.result === 'win' ? '胜' : (rec.result === 'loss' ? '负' : '和');
      var sz = typeof rec.size === 'number' ? rec.size + '路' : '';
      last = '最近' + sz + '对局' + res + (typeof rec.moves === 'number' ? '（' + rec.moves + ' 手）' : '');
    }
    return '我是' + (state.name || '小棋手') + '，在「围棋第一步」已经通过 ' + lvd + '/' + LEVELS.length +
      ' 关，累计落子 ' + (state.stats.moves || 0) + ' 手。' + last + '。\n围棋第一步 · 手机打开即玩';
  }

  function legacyCopyText(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand ? !!document.execCommand('copy') : false;
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function shareProgress() {
    var text = buildShareText();
    if (navigator.share) {
      try {
        navigator.share({ title: '围棋第一步', text: text }).catch(function () {});
        return;
      } catch (e) { /* 不支持时退回复制 */ }
    }
    var copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(text).then(function () {
          toast('已复制，去粘贴分享吧');
        }, function () {
          toast(legacyCopyText(text) ? '已复制，去粘贴分享吧' : '复制失败，请长按选择文本');
        });
        return;
      } catch (e) { copied = legacyCopyText(text); }
    }
    toast(copied || legacyCopyText(text) ? '已复制，去粘贴分享吧' : '复制失败，请长按选择文本');
  }

  function row(act, label, value, danger) {
    return '<button class="me-row' + (danger ? ' danger' : '') + '" data-act="' + act + '">' +
      '<span class="me-label">' + label + '</span>' +
      '<span class="me-value">' + (value || '') + '</span>' +
      '</button>';
  }

  function cloudLoggedIn() {
    return typeof CloudSync !== 'undefined' && !!CloudSync.status().loggedIn;
  }

  /* 「我的」页云同步区：未登录显示登录入口；已登录显示同步与更换 Token（退出登录在最底部单独成组） */
  function cloudRows() {
    if (typeof CloudSync === 'undefined') return '';
    var st = CloudSync.status();
    if (!st.loggedIn) {
      return row('cloud-login', '云端备份', '粘贴 GitHub Token 后自动云同步');
    }
    var last = st.lastSyncAt ? fmtDateTime(st.lastSyncAt) : '尚未同步';
    var account = esc(st.login) + (st.tokenTail ? ' · …' + esc(st.tokenTail) : '');
    return row('cloud-sync', '立即同步', '上次同步 ' + last) +
      row('cloud-relogin', '更换 Token', account);
  }

  /* 登录 / 更换 Token 共用的粘贴弹窗 */
  function showCloudLoginDialog() {
    showDialog(
      '<div class="sheet">' +
      '<h2>登录 GitHub</h2>' +
      '<p>在 GitHub 生成一个带 <b>repo</b> 权限的 <b>classic</b> Token（细粒度 Token 不支持仓库文件读写），粘贴到下面即可。' +
      '创建入口：<a href="https://github.com/settings/tokens/new?scopes=repo&amp;description=weiqi-cloudsync" target="_blank" rel="noopener">github.com/settings/tokens/new</a></p>' +
      '<p class="cloud-tip">Token 只保存在本机，用于读写你的 private 仓库存档文件。</p>' +
      '<textarea id="cloud-token-text" class="note-textarea import-text" rows="4" placeholder="粘贴 ghp_ 开头的 Token…"></textarea>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="cloud-login-save">登录并同步</button>' +
      '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
      '</div>' +
      '</div>'
    );
    var input = $('#cloud-token-text');
    if (input) input.focus();
  }

  function viewMe() {
    var logoutRow = cloudLoggedIn() ? row('cloud-logout', '退出登录', '', true) : '';
    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar"><div class="topbar-title">我的</div></div>' +
      '<button class="me-user" data-act="edit-name">' +
      '<span class="me-avatar">' + esc((state.name || '棋').slice(0, 1)) + '</span>' +
      '<span class="me-user-meta">' +
      '<span class="me-name">' + esc(state.name || '小棋手') + '</span>' +
      '<span class="me-since">从 ' + new Date(state.createdAt || Date.now()).toLocaleDateString('zh-CN') + ' 开始学棋</span>' +
      '</span>' +
      '</button>' +
      '<div class="me-group">' +
      cloudRows() +
      '</div>' +
      '<div class="me-group">' +
      row('me-records', '复盘记录', gameStore.records.length + ' 局对局 · ' +
        gameStore.routes.filter(function (r) { return r.classicId; }).length + ' 次经典') +
      row('me-records-trash', '回收站', reviewNoteIdsInTrash().length + ' 条') +
      row('me-export', '导出存档') +
      row('me-import', '导入存档') +
      '</div>' +
      '<div class="me-group">' +
      row('me-update', '检查更新') +
      row('me-changelog', '版本与更新', 'v' + esc(APP_VERSION)) +
      '</div>' +
      '<div class="me-group">' +
      row('me-desktop', '放到桌面') +
      row('me-clear', '清除数据', '', true) +
      logoutRow +
      '</div>' +
      '<p class="fade-note">围棋第一步 · 为初学者做的小应用</p>' +
      '</div>';
  }

  /* ---------------- 渲染与事件 ---------------- */

  function renderTabbar() {
    var tab = $('#tabbar');
    var items = [
      { id: 'home', label: '首页', icon: ICONS.home },
      { id: 'classic', label: '经典', icon: ICONS.path },
      { id: 'review', label: '复盘', icon: ICONS.review },
      { id: 'game', label: '对局', icon: ICONS.board },
      { id: 'me', label: '我的', icon: ICONS.user }
    ];
    tab.innerHTML = items.map(function (it) {
      return '<button data-act="tab-' + it.id + '" data-tab="' + it.id + '"><span class="ti">' + it.icon + '</span>' + it.label + '</button>';
    }).join('');
  }

  function render() {
    var html = '';
    /* 恢复存档等场景：未处于「刻意回看历史」（stuck）时，回看手数跟随当前手数 */
    if (game && !reviewState.active && !coachState.stuck) {
      coachState.latestNo = game.moves.length;
      if (coachState.viewNo !== game.moves.length) coachState.viewNo = game.moves.length;
    }
    if (route.screen === 'home' && lastRenderedScreen !== 'home') {
      homeProverb = pickProverb();
    }
    switch (route.screen) {
      case 'welcome': html = viewWelcome(); break;
      case 'home': html = viewHome(); break;
      case 'path': html = viewPath(); break;
      case 'lesson': html = viewLesson(); break;
      case 'play': html = viewPlay(); break;
      case 'game': html = reviewState.active ? viewReview() : viewGame(); break;
      case 'review': html = reviewState.active ? viewReview() : viewReviewHub(); break;
      case 'classic': html = reviewState.active ? viewReview() : viewClassic(); break;
      case 'classic-game': html = viewClassicGame(); break;
      case 'me': html = viewMe(); break;
      default: html = viewHome();
    }
    $('#app').innerHTML = html;

    /* 经典对弈页：棋盘与教练形势条在视图渲染后补一次 */
    if (route.screen === 'classic-game') renderClassicBoard();

    /* 恢复存档等场景：视图已渲染但没走 renderGameBoard，这里补一次形势条初始化 */
    if (route.screen === 'game' && !route.lobby) updateScoreBar(false);

    var tab = $('#tabbar');
    if (TAB_SCREENS[route.screen]) {
      tab.hidden = false;
      Array.prototype.forEach.call(tab.querySelectorAll('button'), function (b) {
        b.classList.toggle('on', b.dataset.tab === route.screen);
      });
    } else {
      tab.hidden = true;
    }

    if (lastRenderedScreen !== route.screen) window.scrollTo(0, 0);
    lastRenderedScreen = route.screen;

    if (route.screen === 'path' && route.chapter != null) {
      var target = $('#path-chapter-' + route.chapter);
      if (target) {
        if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        target.classList.add('flash');
        setTimeout(function () { target.classList.remove('flash'); }, 1400);
      }
    }

    if ((route.screen === 'game' || route.screen === 'classic-game') && !route.lobby && !reviewState.active && game && !game.over && game.turn === WHITE && !game.thinking) {
      setTimeout(function () { maybeAIMove(); }, 140);
    }
  }

  function saveName(name) {
    state.name = (name || '').trim().slice(0, 12) || '小棋手';
    saveState();
  }

  function openLesson(id, step) {
    var lesson = LESSON_MAP[id];
    if (!lesson) return;
    if (lesson.tree) treeSession = null;
    markLast({ screen: 'lesson', lessonId: id, step: step || 0 });
    closeDialog();
    go('lesson', { lessonId: id, step: step || 0 });
  }

  function completeLesson(lesson) {
    var wasDone = !!state.lessons[lesson.id];
    state.lessons[lesson.id] = true;
    markLast({ screen: 'path' });
    treeSession = null;

    var next = nextStepAfter('teach', lesson.id);
    var primary;
    if (next && next.kind === 'practice') {
      var lv = LEVEL_MAP[next.id];
      primary = '<button class="btn primary block" data-act="open-level" data-id="' + next.id + '">马上练一练</button>';
    } else if (next && next.kind === 'teach') {
      var nl = LESSON_MAP[next.id];
      primary = '<button class="btn primary block" data-act="open-lesson" data-id="' + next.id + '" data-step="0">继续下一课</button>';
    } else {
      primary = '<button class="btn primary block" data-act="tab-path">回到学习路径</button>';
    }

    var body;
    if (lesson.tree) {
      body = '<div class="tree-summary">' +
        '<div class="ts-item"><span class="ts-label">目标</span><span class="ts-text">' + esc(lesson.subtitle) + '</span></div>' +
        '<div class="ts-item"><span class="ts-label">关键</span><span class="ts-text">' + esc(lesson.tree.conclusion || '') + '</span></div>' +
        '</div>';
    } else {
      body = '<p>' + esc(lesson.subtitle) + '<br>趁热打铁，马上去棋盘上练一手。</p>';
    }

    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal">' + ICONS.check + '</div>' +
      '<h2>' + (wasDone ? '又复习了一遍' : '这个知识点学完了') + '</h2>' +
      body +
      '<div class="sheet-actions">' + primary +
      '<button class="btn ghost block" data-act="tab-path">回到路径</button>' +
      '</div>' +
      '</div>'
    );
  }

  function replayLevel(id) {
    closeDialog();
    if (!isPracticeUnlocked(id)) { toast('先通过前面的练习吧'); return; }
    startLevel(id, null);
  }

  function openLevel(id) {
    if (!isPracticeUnlocked(id)) { toast('先通过前面的练习，才能挑战这里'); return; }
    closeDialog();
    startLevel(id, null);
  }

  /* ---------------- 事件绑定 ---------------- */

  document.addEventListener('click', function (e) {
    var boardEl = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (boardEl) {
      if (route.screen === 'game' || route.screen === 'classic-game') handleGameTap(e);
      else handleBoardTap(e);
      return;
    }

    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.dataset.act;
    if (reviewState.active && act.indexOf('review-') !== 0) {
      if (reviewState.record) {
        game = liveGameBeforeReview;
        liveGameBeforeReview = null;
        reviewState.record = null;
      }
      reviewState.active = false;
      reviewReturnSource = null;
      reviewReturnScroll = 0;
    }

    switch (act) {
      case 'tab-game': closeDialog(); go('game'); break;
      case 'tab-review':
        closeDialog();
        if (route.screen === 'review' && !reviewState.active) maybePromptReviewCleanup();
        go('review');
        if (!reviewState.active) maybePromptReviewCleanup();
        break;
      case 'game-pick-size': {
        gameStore.settings.size = Number(btn.dataset.size) || 5;
        saveGameStore();
        render();
        break;
      }
      case 'game-pick-level': {
        gameStore.settings.difficulty = btn.dataset.level || 'beginner';
        saveGameStore();
        render();
        break;
      }
      case 'game-coach-mode':
        gameStore.settings.coachMode = btn.dataset.mode === 'manual' ? 'manual' : 'auto';
        saveGameStore();
        coachState.ask = false;
        coachState.collapsed = false;
        if (gameStore.settings.coachMode === 'auto') {
          coachState.open = true;
          coachState.viewNo = coachState.latestNo;
          coachState.stuck = false;
        } else {
          coachState.open = false;
        }
        renderCoachPanel();
        render();
        break;
      case 'coach-strict':
        gameStore.settings.coachStrict = btn.dataset.v === '1';
        saveGameStore();
        render();
        break;
      case 'coach-auto-review':
        gameStore.settings.coachAutoReview = btn.dataset.v === '1';
        saveGameStore();
        render();
        break;
      case 'game-start':
        startGame(gameStore.settings.size, gameStore.settings.difficulty);
        break;
      case 'game-resume':
        if (!game) game = restoreGame(gameStore.current);
        go('game');
        break;
      case 'game-back':
        closeDialog();
        gameStore.current = game && !game.over
          ? { size: game.size, difficulty: game.difficulty, moves: game.moves } : null;
        saveGameStore();
        cancelAI();
        go('game', { lobby: true });
        break;
      case 'game-undo': undoGame(); break;
      case 'game-pass':
        if (game && !game.over && game.turn === BLACK && !game.thinking) gameApplyPass(false);
        break;
      case 'game-resign':
        if (game && !game.over) {
          showDialog(
            '<div class="sheet">' +
            '<h2>要认输吗？</h2>' +
            '<p>这盘会记为一场负局。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="game-resign-yes">确认认输</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'game-resign-yes': closeDialog(); resignGame(); break;
      case 'game-restart':
        if (game) startGame(game.size, game.difficulty);
        break;
      case 'game-again':
        closeDialog();
        if (game) startGame(game.size, game.difficulty);
        else startGame(gameStore.settings.size, gameStore.settings.difficulty);
        break;
      case 'game-lobby':
        closeDialog();
        game = null;
        go('game', { lobby: true });
        break;

      /* ---------------- 经典棋局 ---------------- */
      case 'tab-classic':
        closeDialog(); markLast({ screen: 'classic' }); go('classic');
        break;
      case 'classic-filter-size':
        classicFilter.size = btn.dataset.size || 'all';
        render();
        break;
      case 'classic-filter-category':
        classicFilter.category = btn.dataset.category || 'all';
        render();
        break;
      case 'classic-open':
        classicOpenConfirmed(btn.dataset.id);
        break;
      case 'classic-back':
        closeDialog();
        if (game && !game.over) persistGame();
        cancelAI();
        go('classic');
        break;
      case 'classic-diff': {
        if (!game || game.over) break;
        game.difficulty = btn.dataset.level || 'beginner';
        persistGame();
        render();
        break;
      }
      case 'classic-coach-mode':
        classicCoachMode = btn.dataset.mode === 'answer' ? 'answer'
          : (btn.dataset.mode === 'off' ? 'off' : 'light');
        render();
        break;
      case 'classic-undo':
        if (game && !game.over && game.classicGame) undoGame();
        break;
      case 'classic-pass':
        /* 玩家停手：必须是玩家回合、非 AI 思考中、非历史回看，否则忽略 */
        if (game && !game.over && game.classicGame && !game.thinking && !coachState.stuck
          && game.turn === (game.classicGame.playerColor || BLACK)) {
          gameApplyPass(false);
        }
        break;
      case 'classic-resign':
        if (game && !game.over && game.classicGame) {
          showDialog(
            '<div class="sheet">' +
            '<h2>认输这盘？</h2>' +
            '<p>认输按失败结算，这盘尝试会记进路线记录。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="classic-resign-yes">认输结算</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'classic-resign-yes':
        closeDialog();
        classicSettle('score', { forceLoss: true, endKind: 'resign' });
        break;
      case 'classic-end':
        if (game && !game.over && game.classicGame) {
          showDialog(
            '<div class="sheet">' +
            '<h2>结束本盘？</h2>' +
            '<p>按数子结算（子 + 围空 + 贴目 ' + komiFor(game.size) + '）定胜负，这盘尝试会记进路线记录。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="classic-end-yes">结束并结算</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'classic-end-yes':
        closeDialog();
        classicSettle('manual');
        break;
      case 'classic-confirm-yes': {
        var act = pendingAction;
        closeDialog();
        if (act) act();
        break;
      }
      case 'classic-again':
        closeDialog();
        if (game && !game.over && game.moves && game.moves.length > 0) {
          showConfirmDiscard('重开这盘？', '当前这盘尝试会被丢弃，确定重开吗？', '重开', function () {
            var id = game && game.classic ? game.classic.id
              : (gameStore.current && gameStore.current.classic ? gameStore.current.classic.id : null);
            if (id) startClassic(id); else go('classic');
          });
        } else if (game && game.classic) {
          startClassic(game.classic.id);
        } else if (gameStore.current && gameStore.current.classic) {
          startClassic(gameStore.current.classic.id);
        } else {
          go('classic');
        }
        break;
      case 'classic-switch':
        closeDialog();
        if (game && !game.over && game.moves && game.moves.length > 0) {
          showConfirmDiscard('换局？', '当前这盘尝试会被丢弃，确定换局吗？', '换局', function () {
            game = null;
            gameStore.current = null;
            saveGameStore();
            go('classic');
          });
        } else {
          cancelAI();
          game = null;
          gameStore.current = null;
          saveGameStore();
          go('classic');
        }
        break;
      case 'classic-routes':
        closeDialog();
        if (game && game.gid) {
          var gidx = -1;
          for (var gi = 0; gi < gameStore.routes.length; gi++) {
            if (gameStore.routes[gi].gid === game.gid) { gidx = gi; break; }
          }
          if (gidx >= 0) { openClassicRoute(gidx, 'classic'); break; }
        }
        go('classic');
        break;
      case 'classic-route': {
        var ridx = Number(btn.dataset.index) || 0;
        reviewReturnScroll = window.pageYOffset || window.scrollY || 0;
        openClassicRoute(ridx, 'review');
        break;
      }
      case 'game-review': startReview(null, 'game'); break;
      case 'game-coach-log': openCoachLog(); break;
      case 'record-open': {
        var ridx = Number(btn.dataset.index) || 0;
        var rrec = gameStore.records[ridx];
        if (rrec) {
          reviewReturnScroll = window.pageYOffset || window.scrollY || 0;
          startReview(rrec, 'review');
        }
        break;
      }
      case 'review-type': {
        var nextType = btn.dataset.type || 'all';
        reviewFilters.type = nextType;
        if (nextType === 'game') {
          reviewFilters.classicId = 'all';
          reviewFilters.category = 'all';
        }
        render();
        break;
      }
      case 'review-filter-open':
        openReviewFilterSheet();
        break;
      case 'review-filter-option': {
        var fkey = btn.dataset.key;
        var fvalue = btn.dataset.value;
        if (!Object.prototype.hasOwnProperty.call(reviewFilterDraft, fkey)) break;
        reviewFilterDraft[fkey] = fvalue;
        if (fkey === 'classicId' && fvalue !== 'all') reviewFilterDraft.type = 'classic';
        if (fkey === 'category' && fvalue !== 'all') reviewFilterDraft.type = 'classic';
        if (fkey === 'type' && fvalue === 'game') {
          reviewFilterDraft.classicId = 'all';
          reviewFilterDraft.category = 'all';
        }
        showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
        break;
      }
      case 'review-filter-apply':
        reviewFilters = Object.assign({}, reviewFilterDraft);
        if (reviewFilters.type === 'game') {
          reviewFilters.classicId = 'all';
          reviewFilters.category = 'all';
        }
        closeDialog();
        render();
        break;
      case 'review-filter-cancel':
        closeDialog();
        break;
      case 'review-filter-reset':
        reviewFilterDraft = defaultReviewFilters();
        showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
        break;
      case 'review-filter-reset-empty':
        reviewFilters = defaultReviewFilters();
        render();
        break;
      case 'review-filter-remove': {
        var removeKey = btn.dataset.key;
        if (Object.prototype.hasOwnProperty.call(reviewFilters, removeKey) && removeKey !== 'sort') {
          reviewFilters[removeKey] = 'all';
          render();
        }
        break;
      }
      case 'review-purge-invalid-yes':
        purgeUnreviewableRecords();
        break;
      case 'review-purge-invalid-no':
        closeDialog();
        break;
      case 'review-close':
        closeReview();
        break;
      case 'review-prev':
        if (reviewState.index > 0) {
          reviewState.index--;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          diagnoseAroundCurrent();
          render();
        }
        break;
      case 'review-next':
        if (reviewState.index < reviewState.timeline.length - 1) {
          reviewState.index++;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          diagnoseAroundCurrent();
          render();
        }
        break;
      case 'review-goto':
        reviewState.index = Math.max(0, Math.min(Number(btn.dataset.i) || 0, reviewState.timeline.length - 1));
        reviewState.keyPoint = null;
        reviewState.alt = null;
        diagnoseAroundCurrent();
        render();
        break;
      case 'review-note-game':
        openReviewNoteDialog('game');
        break;
      case 'review-note-move':
        openReviewNoteDialog('move');
        break;
      case 'review-note-cancel':
        closeDialog();
        break;
      case 'review-note-save': {
        var nta = $('#review-note-input');
        var nkind = btn.dataset.kind === 'move' ? 'move' : 'game';
        var nmove = Number(btn.dataset.move) || 0;
        var ntext = nta ? nta.value : '';
        if (!ntext.trim()) { toast('写点内容再保存'); break; }
        if (!addReviewNote(reviewState.gid, nkind, nmove, ntext)) { toast('保存失败，请重试'); break; }
        closeDialog();
        render();
        toast('已记下这条记录');
        break;
      }
      case 'review-note-del': {
        var delId = btn.dataset.id || '';
        showDialog(
          '<div class="sheet">' +
          '<h2>移到回收站？</h2>' +
          '<p>移到回收站后，可在「我的 - 回收站」恢复。</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="review-note-del-yes" data-id="' + esc(delId) + '">移入回收站</button>' +
          '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      }
      case 'review-note-del-yes': {
        var delNote = findReviewNote(btn.dataset.id || '');
        if (delNote) putReviewNoteInTrash(delNote);
        deleteReviewNote(btn.dataset.id || '');
        closeDialog();
        render();
        toast('已移到回收站');
        break;
      }
      case 'review-note-edit':
        openReviewNoteEditDialog(btn.dataset.id || '');
        break;
      case 'review-note-edit-save': {
        var eta = $('#review-note-edit-input');
        var etext = eta ? eta.value : '';
        if (!etext.trim()) { toast('写点内容再保存'); break; }
        if (!editReviewNote(btn.dataset.id || '', etext)) { toast('保存失败，请重试'); break; }
        closeDialog();
        render();
        toast('已保存修改');
        break;
      }
      case 'review-note-jump': {
        var jumpNo = Number(btn.dataset.move) || 0;
        if (jumpNo > 0 && jumpNo <= reviewState.timeline.length) {
          reviewState.index = jumpNo - 1;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          render();
        }
        break;
      }
      case 'review-note-none':
        break;
      case 'review-key': {
        var rentry = reviewState.timeline[reviewState.index];
        if (rentry && rentry.note && rentry.note.keyPoint) {
          reviewState.keyPoint = rentry.note.keyPoint;
          reviewState.alt = null;
          render();
        }
        break;
      }
      case 'review-alt': {
        var ae = reviewState.timeline[reviewState.index];
        if (!ae || !ae.boardBefore || !ae.move || ae.illegal) { toast('这一手没有别的走法可看'); break; }
        if (typeof GoAI === 'undefined' || !GoAI.chooseMove) { toast('暂时无法推演'); break; }
        var altMove = null;
        try { altMove = GoAI.chooseMove(ae.boardBefore, ae.color, { difficulty: 'normal' }); } catch (e1) { altMove = null; }
        if (!altMove) { toast('电脑没有找到更好的下法'); break; }
        if (altMove.x === ae.move[0] && altMove.y === ae.move[1]) { toast('电脑也觉得这手不错'); break; }
        toast('正在推演…');
        Coach.later(function () {
          var altRes = Go.play(ae.boardBefore, altMove.x, altMove.y, ae.color, {});
          if (!altRes.ok) { toast('这一手不能下'); return; }
          var altNote = null;
          try {
            altNote = Coach.buildMoveNote(ae.boardBefore, [altMove.x, altMove.y], ae.color, {
              actor: ae.color === BLACK ? 'user' : 'ai', moveNo: ae.moveNo
            });
          } catch (e2) { altNote = null; }
          reviewState.alt = { move: [altMove.x, altMove.y], boardAfter: altRes.board, note: altNote, color: ae.color };
          reviewState.keyPoint = null;
          render();
        });
        break;
      }

      case 'welcome-start': {
        var input = $('#welcome-name');
        saveName(input ? input.value : '');
        markLast({ screen: 'home' });
        go('home');
        toast('欢迎，' + state.name + '！先从第一课开始吧');
        break;
      }
      case 'tab-home': markLast({ screen: 'home' }); go('home'); break;
      case 'home-accordion': {
        var ci = Number(btn.dataset.chapter);
        if (homeAccordion[ci]) delete homeAccordion[ci];
        else homeAccordion[ci] = true;
        render();
        break;
      }
      case 'home-open-path': {
        CHAPTERS.forEach(function (_, i) { homeAccordion[i] = true; });
        go('path', { chapter: 0 });
        break;
      }
      case 'tab-path': {
        closeDialog(); markLast({ screen: 'path' });
        var ch = btn.dataset.chapter;
        go('path', ch != null ? { chapter: Number(ch) || 0 } : {});
        break;
      }
      case 'tab-me': markLast({ screen: 'me' }); go('me'); break;

      case 'open-lesson': {
        openLesson(btn.dataset.id, Number(btn.dataset.step || 0));
        break;
      }
      case 'lesson-next': {
        var lesson = LESSON_MAP[route.lessonId];
        if (!lesson) break;
        var ni = Math.min((route.step || 0) + 1, lesson.steps.length - 1);
        markLast({ screen: 'lesson', lessonId: lesson.id, step: ni });
        go('lesson', { lessonId: lesson.id, step: ni });
        break;
      }
      case 'lesson-prev': {
        var lesson2 = LESSON_MAP[route.lessonId];
        if (!lesson2) break;
        var pi = Math.max((route.step || 0) - 1, 0);
        markLast({ screen: 'lesson', lessonId: lesson2.id, step: pi });
        go('lesson', { lessonId: lesson2.id, step: pi });
        break;
      }
      case 'lesson-finish': {
        var lesson3 = LESSON_MAP[route.lessonId];
        if (lesson3) completeLesson(lesson3);
        break;
      }
      case 'tree-start': treeStart(); break;
      case 'tree-undo': treeUndo(); break;
      case 'tree-solution': treeShowSolution(); break;
      case 'tree-retry': treeRetry(); break;
      case 'tree-next': treeNext(); break;
      case 'tree-finish': treeFinish(); break;
      case 'tree-variant-answer': answerTreeVariant(Number(btn.dataset.i)); break;
      case 'back-path':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;

      case 'open-level': openLevel(btn.dataset.id); break;
      case 'replay-level': replayLevel(btn.dataset.id); break;
      case 'play-back':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;
      case 'path-back':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;
      case 'play-hint': showHint(); break;
      case 'play-reset':
        if (playSession && route.levelId) {
          startLevel(route.levelId, null);
          toast('这一关已经重置');
        }
        break;
      case 'quiz-answer': answerQuiz(Number(btn.dataset.i)); break;
      case 'variant-answer': answerVariant(Number(btn.dataset.i)); break;
      case 'coach-prev':
        if (coachState.viewNo > 1) {
          if (game && (!game._coachNotes || game._coachNotes.length < coachState.latestNo)) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo--;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          coachState.collapsed = false;
          renderLiveBoardForView();
          renderCoachPanel();
          renderClassicCoach();
        }
        break;
      case 'coach-next':
        if (coachState.viewNo < coachState.latestNo) {
          if (game && (!game._coachNotes || game._coachNotes.length < coachState.latestNo)) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo++;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          coachState.collapsed = false;
          renderLiveBoardForView();
          renderCoachPanel();
          renderClassicCoach();
        }
        break;
      case 'coach-latest':
      case 'classic-coach-latest':
        coachState.viewNo = coachState.latestNo;
        coachState.stuck = false;
        coachState.ask = false;
        coachState.collapsed = false;
        renderLiveBoardForView();
        renderCoachPanel();
        renderClassicCoach();
        break;
      case 'classic-coach-prev':
        if (game && !game.over && coachState.viewNo > 1) {
          if (!game._coachNotes || game._coachNotes.length < coachState.latestNo) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo--;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          renderClassicBoard();
          renderClassicCoach();
        }
        break;
      case 'classic-coach-next':
        if (game && !game.over && coachState.viewNo < coachState.latestNo) {
          if (!game._coachNotes || game._coachNotes.length < coachState.latestNo) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo++;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          renderClassicBoard();
          renderClassicCoach();
        }
        break;
      case 'log-goto': {
        var li = Number(btn.dataset.i) || 0;
        closeDialog();
        if (!game) break;
        var lnotes = ensureCoachNotes(game, game.moves.length);
        coachState.latestNo = game.moves.length;
        coachState.viewNo = li + 1;
        coachState.stuck = coachState.viewNo < coachState.latestNo;
        coachState.ask = false;
        coachState.open = true;
        coachState.collapsed = false;
        renderLiveBoardForView();
        renderCoachPanel();
        renderClassicCoach();
        if (lnotes[li] && lnotes[li].keyPoint) showKeyPoint(lnotes[li].keyPoint);
        break;
      }
      case 'classic-coach-log':
        openCoachLog();
        break;
      case 'coach-open':
        /* 先想后看：默认先进「考考我」，让学生先点一个点 */
        coachState.viewNo = coachState.latestNo;
        coachState.stuck = false;
        coachState.collapsed = false;
        var cnote = currentCoachNote();
        if (cnote && coachAskTarget(cnote) && gameStore.settings.coachMode === 'manual') {
          coachState.ask = true;
          coachState.open = false;
        } else if (cnote) {
          coachState.ask = false;
          coachState.open = true;
        } else {
          /* 讲稿异步还没到：保持收起，等讲稿生成后自动展开 */
          coachState.wantOpen = true;
        }
        renderCoachPanel();
        break;
      case 'coach-ask':
        coachState.ask = true;
        coachState.open = false;
        renderCoachPanel();
        break;
      case 'coach-close':
        closeCoach();
        break;
      case 'coach-reveal':
        coachState.ask = false;
        coachState.open = true;
        renderCoachPanel();
        var rv = coachAskTarget(currentCoachNote());
        if (rv) showKeyPoint(rv);
        break;
      case 'coach-key':
        var ck = currentCoachNote();
        if (ck && ck.keyPoint) showKeyPoint(ck.keyPoint);
        break;

      case 'edit-name': {
        showDialog(
          '<div class="sheet">' +
          '<h2>改个名字</h2>' +
          '<p>名字会显示在首页。</p>' +
          '<div style="margin-top:18px"><input id="edit-name-input" class="name-input" maxlength="12" value="' + esc(state.name) + '"></div>' +
          '<div class="sheet-actions">' +
          '<button class="btn primary block" data-act="save-name">保存</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        var inp = $('#edit-name-input');
        if (inp) { inp.focus(); inp.select(); }
        break;
      }
      case 'save-name': {
        var ni2 = $('#edit-name-input');
        saveName(ni2 ? ni2.value : state.name);
        closeDialog();
        go('me');
        toast('名字已更新');
        break;
      }
      case 'close-dialog': closeDialog(); break;
      case 'sw-update-now': applyUpdate(); break;
      case 'sw-update-log': showWhatsNew(); break;
      case 'me-import':
        /* 移动端（安装型 PWA）下文件选择器会被系统拦截（连直接点击文件输入框都不弹框），
         * 改用粘贴导入：把导出的存档 JSON 内容粘贴进来，不依赖任何文件选择器，全端可用 */
        showDialog(
          '<div class="sheet">' +
          '<h2>导入存档</h2>' +
          '<p>把导出的存档 JSON 内容完整粘贴到下面。导入会覆盖当前的学习进度与对局记录。</p>' +
          '<textarea id="import-paste-text" class="note-textarea import-text" rows="8" placeholder="在此粘贴存档 JSON 内容…"></textarea>' +
          '<div class="sheet-actions">' +
          '<button class="btn primary block" data-act="me-import-paste">覆盖并导入</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        var ta = $('#import-paste-text');
        if (ta) ta.focus();
        break;
      case 'me-import-paste': {
        var ta2 = $('#import-paste-text');
        closeDialog();
        importText(ta2 ? ta2.value : '');
        break;
      }
      case 'me-export': exportSave(); break;
      case 'cloud-login':
      case 'cloud-relogin':
        if (typeof CloudSync === 'undefined') break;
        showCloudLoginDialog();
        break;
      case 'cloud-login-save': {
        if (typeof CloudSync === 'undefined') break;
        var tokenEl = $('#cloud-token-text');
        var tokenValue = tokenEl ? tokenEl.value : '';
        closeDialog();
        CloudSync.loginWithToken(tokenValue).then(function (res) {
          toast('已登录 GitHub（' + res.login + '），正在同步…');
          go('me');
          /* 登录后立刻同步一次；按真实结果提示，避免「假成功」 */
          CloudSync.syncNow().then(function (r) {
            if (r && r.pushed) toast('已登录并同步完成');
            else if (!(r && r.skipped)) toast('已登录，但同步失败：' + ((r && r.reason) || '未知原因'));
            go('me');
          });
        }, function (err) {
          toast(err && err.message ? err.message : 'GitHub 登录失败，请检查 Token');
          go('me');
        });
        break;
      }
      case 'cloud-sync': {
        if (typeof CloudSync === 'undefined') break;
        CloudSync.syncNow().then(function (r) {
          var msg;
          if (r.skipped) msg = '同步进行中，请稍候';
          else if (r.pulled && r.pushed) msg = '双向同步完成：云端数据已恢复到本地';
          else if (r.pulled) msg = '已从云端恢复；本地上传跳过（' + r.reason + '）';
          else if (r.pushed) msg = '同步完成：本地已上传云端';
          else msg = '同步失败：' + (r.reason || '未知原因');
          toast(msg);
          go('me');
        });
        break;
      }
      case 'cloud-logout':
        showDialog(
          '<div class="sheet">' +
          '<h2>退出 GitHub 登录</h2>' +
          '<p>退出后本机不再自动同步云端存档（云端数据不受影响，换设备登录可恢复）。确定退出吗？</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="cloud-logout-yes">确认退出</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      case 'cloud-logout-yes':
        if (typeof CloudSync !== 'undefined') CloudSync.logout();
        toast('已退出 GitHub 登录');
        go('me');
        break;
      case 'me-import-yes': applyImport(); break;
      case 'me-clear':
        showDialog(
          '<div class="sheet">' +
          '<h2>清除全部数据</h2>' +
          '<p>将删除这台设备上的学习进度、练习星级与对局记录，且无法恢复。确定继续吗？</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="me-clear-yes">确认清除</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      case 'me-clear-yes': clearAll(); break;
      case 'me-share': shareProgress(); break;
      case 'me-records': {
        closeDialog();
        go('review');
        maybePromptReviewCleanup();
        break;
      }
      case 'me-records-trash': {
        if (reviewNoteIdsInTrash().length === 0) { toast('回收站是空的'); break; }
        showReviewTrashDialog();
        break;
      }
      case 'review-trash-restore': {
        var trash = getReviewTrash() || {};
        var rn = trash.list && trash.list[btn.dataset.id];
        if (rn) restoreReviewNote(rn);
        render();
        showReviewTrashDialog();
        toast('已恢复');
        break;
      }
      case 'review-trash-purge': {
        deleteReviewNoteFromTrash(btn.dataset.id || '');
        render();
        showReviewTrashDialog();
        toast('已彻底删除');
        break;
      }
      case 'review-trash-close':
        closeDialog();
        break;
      case 'me-update': checkUpdate(); break;
      case 'me-changelog':
        showDialog(
          '<div class="sheet">' +
          '<h2>版本与更新</h2>' +
          '<div class="sheet-log">' + changelogHtml() + '</div>' +
          '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
          '</div>'
        );
        break;
      case 'me-desktop':
        showDialog(
          '<div class="sheet">' +
          '<h2>把「围棋第一步」放到桌面</h2>' +
          '<p>iPhone：Safari 底部「分享」→「添加到主屏幕」。<br>安卓：浏览器菜单里的「添加到主屏幕」。</p>' +
          '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
          '</div>'
        );
        break;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (e.target && e.target.id === 'welcome-name') {
      var btn = $('[data-act="welcome-start"]');
      if (btn) btn.click();
    } else if (e.target && e.target.id === 'edit-name-input') {
      var btn2 = $('[data-act="save-name"]');
      if (btn2) btn2.click();
    }
  });

  /* ---------------- 启动 ---------------- */

  function boot() {
    renderTabbar();
    /* 先绑定 SW 更新监听（可能同步置 pendingUpdate，底部「发现新版本」条）；
     * 版本说明弹窗改在 bootAfterSync（云端同步完成）后再弹，避免与
     * 「已从云端恢复」toast、底部更新条叠加 */
    setupSWUpdate();
    /* 启动保险：已登录时打开即先拉云端最新存档，完成或超时（5 秒）后再进首屏；
       失败 / 超时静默回退本地，不阻塞启动。 */
    if (typeof CloudSync === 'undefined' || !CloudSync.status().loggedIn) {
      bootAfterSync();
      return;
    }
    bootSyncPending = true;
    var appEl = $('#app');
    if (appEl) {
      appEl.innerHTML = '<div class="screen"><div class="topbar"><div class="topbar-title">正在同步云端…</div></div></div>';
    }
    /* 超时（5 秒）先进入首屏，不阻塞启动；晚到的拉取结果静默采纳，
     * 不弹「已从云端恢复」，避免与随后弹出的版本更新弹窗叠加 */
    var settled = false;
    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      bootSyncPending = false;
      bootAfterSync();
    }
    var timer = setTimeout(function () {
      CloudSync.silencePullToast();
      finish();
    }, 5000);
    CloudSync.pull().then(finish, finish);
  }

  function bootAfterSync() {
    /* 云端同步已结束（采纳提示已出），此时再弹版本说明，两者不叠加 */
    announceNewVersion();
    if (!state.name) {
      go('welcome');
      return;
    }

    var last = state.last || {};
    if (last.screen === 'play' && last.levelId && last.session && isPracticeUnlocked(last.levelId)) {
      var lv = LEVEL_MAP[last.levelId];
      if (lv && (last.session.moves || 0) < (lv.maxMoves || 1)) {
        startLevel(last.levelId, last.session);
        return;
      }
    }
    if (last.screen === 'lesson' && last.lessonId && LESSON_MAP[last.lessonId]) {
      go('lesson', { lessonId: last.lessonId, step: last.step || 0 });
      return;
    }
    go('home');
  }

  window.render = render;
  window.completeLesson = completeLesson;
  /* game.js 运行期经全局调用（跨模块解耦，阶段 4 经典 UI 迁移后归 classic.js） */
  window.classicSettle = classicSettle;
  window.renderClassicBoard = renderClassicBoard;
  window.renderClassicCoach = renderClassicCoach;
  Object.defineProperty(window, 'liveGameBeforeReview', {
    configurable: true,
    get: function () { return liveGameBeforeReview; },
    set: function (v) { liveGameBeforeReview = v; }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  window.render = render;
})();

