(function (global) {
  'use strict';

  function startGame(size, difficulty) {
    cancelAI();
    game = {
      size: size,
      difficulty: difficulty,
      gid: newGid(),
      board: Go.createBoard(size),
      moves: [],
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: false,
      thinking: false,
      passStreak: 0,
      deadSet: {},
      /* 白棋归属：'ai' 电脑执白（默认），'human' 真人执白；黑棋始终真人手动 */
      whiteControl: 'ai',
      /* 与 moves 平行的每手归属：'user' 真人 / 'ai' 电脑 */
      moveActors: []
    };
    coachState.viewNo = 0;
    coachState.latestNo = 0;
    coachState.open = false;
    coachState.ask = false;
    coachState.stuck = false;
    coachState.collapsed = false;
    lastScoreMoves = null; /* 新局重新起算形势条 */
    gameStore.settings.size = size;
    gameStore.settings.difficulty = difficulty;
    persistGame();
    closeDialog();
    go('game');
    maybeAIMove();
  }

  function whiteIsHuman() {
    return !!(game && game.whiteControl === 'human');
  }

  function maybeAIMove() {
    if (!game || game.over || game.paused || reviewState.active || game.turn !== WHITE) return;
    /* 真人执白：轮到白棋等待玩家手动落子，不自动调用 GoAI；普通对局与经典对局一致 */
    if (whiteIsHuman()) return;
    var token = ++aiToken;
    game.thinking = true;
    renderGameBoard();
    aiTimer = setTimeout(function () {
      if (token !== aiToken || !game || game.over) return;
      /* 定时器排队期间切换为真人执白：回调落地前二次拦截，避免旧定时器替白棋应手 */
      if (whiteIsHuman()) { game.thinking = false; return; }
      aiTimer = null;
      var mv = null;
      try {
        mv = GoAI.chooseMove(game.board, WHITE, {
          koPoint: game.koPoint,
          difficulty: game.difficulty,
          moveNumber: game.moves.length
        });
      } catch (e) { mv = null; }
      if (token !== aiToken || !game || game.over) return;
      game.thinking = false;
      if (!mv) { gameApplyPass(true); return; }
      gameApplyMove(mv.x, mv.y, WHITE);
    }, 380 + Math.random() * 360);
  }

  function gameApplyMove(x, y, color) {
    if (!game || game.over) return false;
    /* 手动落子方：黑棋始终真人；白棋仅在真人执白时为手动 */
    var manual = color === BLACK || (color === WHITE && game.whiteControl === 'human');
    /* 玩家落子前退出历史回看，回到当前手，避免在旧局面上继续操作 */
    if (manual) exitHintHistory();
    var res = Go.play(game.board, x, y, color, { koPoint: game.koPoint });
    if (!res.ok) {
      if (manual) {
        var bEl = $('#game-board-wrap .board');
        if (bEl) {
          bEl.classList.remove('shake');
          void bEl.offsetWidth;
          bEl.classList.add('shake');
        }
        vibrate(40);
        if (res.reason === 'occupied') toast('这里已经有棋子了');
        else if (res.reason === 'suicide') toast('这里不能下：自己没有气（禁着点）');
        else if (res.reason === 'ko') toast('打劫不能马上回提，先去别处下一手');
        else toast('这一手不能下');
      }
      return false;
    }

    var captured = res.captured.length;
    /* 手动方落子前危险预警（可开关，仅提示不拦截）：送吃 / 被打吃；自杀由引擎拦截 */
    if (manual && gameStore.settings.dangerWarning !== false && typeof Coach !== 'undefined' && Coach.analyzeDanger) {
      var danger = Coach.analyzeDanger(game.board, x, y, color, { koPoint: game.koPoint });
      if (danger) toast(danger.text, 2800);
    }
    var beforeBoard = game.board;
    game.board = res.board;
    game.moves.push([x, y]);
    var actor = color === BLACK ? 'user' : (game.whiteControl === 'human' ? 'user' : 'ai');
    (game.moveActors = game.moveActors || []).push(actor);
    game.koPoint = res.ko || null;
    game.lastMove = [x, y];
    game.captures[color === BLACK ? 'b' : 'w'] += captured;
    game.turn = color === BLACK ? WHITE : BLACK;
    game.passStreak = 0;

    /* 经典对弈：落子后更新目标状态机（仅局中，未决不当成死活结论） */
    if (game.classicGame && game.goalState) {
      Classic.updateGoal(game.board, game.goalState);
    }

    persistGame();
    renderGameBoard();
    if (game.classicGame) renderClassicBoard();
    maybeCoachNote(beforeBoard, game.board, [x, y], color, game.moves.length);

    if (captured > 0) {
      vibrate([15, 45, 15]);
      floatScoreOn('#game-board-wrap', game.size, x, y, captured);
      var whiteHuman = color === WHITE && game.whiteControl === 'human';
      toast(color === BLACK
        ? '提子成功！吃掉 ' + captured + ' 颗白棋'
        : (whiteHuman ? '白棋提走了黑棋 ' + captured + ' 颗子' : '电脑提走了你 ' + captured + ' 颗子'));
    }

    if (color === BLACK) maybeAIMove();
    return true;
  }

  function gameApplyPass(byWhite) {
    if (!game || game.over) return;
    cancelAI();
    /* 玩家停手前退出历史回看，回到当前手 */
    if (!byWhite) exitHintHistory();
    game.moves.push(null);
    var passActor = byWhite ? (game.whiteControl === 'human' ? 'user' : 'ai') : 'user';
    (game.moveActors = game.moveActors || []).push(passActor);
    game.koPoint = null;
    game.turn = byWhite ? BLACK : WHITE;
    game.passStreak = (game.passStreak || 0) + 1;
    persistGame();
    renderGameBoard();
    toast(byWhite ? '电脑停了一手' : '你停了一手');
    if (game.passStreak >= 2) {
      if (game.classicGame) { classicSettle('score'); return; }
      endGameByScore(); return;
    }
    if (!byWhite) maybeAIMove();
  }

  function endGameByScore() {
    if (!game || game.over) return;
    cancelAI();
    game.over = true;
    var komi = komiFor(game.size);
    /* 终局：先精确判死子，再用同一份死子集合数子 */
    game.deadSet = computeDeadSet(game.board);
    var sc = GoAI.estimate(game.board, komi, game.deadSet);
    var black = sc.black;
    var white = sc.white;
    var outcome = black > white ? 'win' : (white > black ? 'loss' : 'draw');
    /* 用同一份死子集合精确刷新一次形势条，再结算 */
    updateScoreBar(true);
    game.result = {
      reason: 'score',
      outcome: outcome,
      black: black,
      white: white,
      komi: komi,
      stones: { b: sc.stones.b, w: sc.stones.w },
      territory: { b: sc.territory.b, w: sc.territory.w },
      dead: sc.dead,
      neutral: sc.neutral
    };
    finishGame();
  }

  function resignGame() {
    if (!game || game.over) return;
    cancelAI();
    game.over = true;
    game.result = { reason: 'resign', outcome: 'loss' };
    finishGame();
  }

  function finishGame() {
    var rec = {
      at: Date.now(),
      gid: game.gid || ('g' + Date.now()),
      size: game.size,
      difficulty: game.difficulty,
      result: game.result.outcome,
      reason: game.result.reason,
      moves: game.moves.length,
      line: game.moves.slice(),   /* 存下棋谱，之后点记录可随时复盘 */
      setup: sanitizeSetupObj(game.setup),
      baseLine: sanitizeMoveList(game.baseLine),
      startMoveNo: sanitizeStartMoveNo(game.startMoveNo),
      captures: { b: game.captures.b, w: game.captures.w },
      whiteControl: game.whiteControl === 'human' ? 'human' : 'ai',
      moveActors: (game.moveActors || []).slice()
    };
    if (game.result.reason === 'score') {
      rec.black = game.result.black;
      rec.white = game.result.white;
      rec.komi = game.result.komi;
      rec.stones = game.result.stones;
      rec.territory = game.result.territory;
      rec.dead = game.result.dead;
    }
    gameStore.records.unshift(rec);
    gameStore.records = gameStore.records.slice(0, 50);
    gameStore.current = null;
    saveGameStore();
    render();
    if (gameStore.settings.coachAutoReview) setTimeout(startReview, 650);
    else showGameResultDialog();
  }

  function undoGame() {
    if (!game || game.over) return;
    cancelAI();
    var n = game.moves.length;
    if (n === 0) { toast('还没有可以悔的棋'); return; }
    /* 悔到本方上一手之前（玩家总是执黑先行） */
    var target = (n % 2 === 1) ? n - 1 : n - 2;
    if (target < 0) target = 0;
    game.moves = game.moves.slice(0, target);
    game.moveActors = (game.moveActors || []).slice(0, target);
    rebuildGame(game);
    game.thinking = false;
    game.passStreak = 0;
    game.over = false;
    game._coachNotes = null;   /* 棋谱变了，讲稿缓存作废 */
    coachState.ask = false;
    coachState.stuck = false;
    coachState.latestNo = game.moves.length;
    coachState.viewNo = game.moves.length;
    lastScoreMoves = null;   /* 手数变了，形势条重新起算 */
    persistGame();
    renderGameBoard();
    if (game.classicGame) renderClassicBoard();
    toast('已悔棋，重新落子吧');
  }

  /* 切换白棋归属：AI 执白 ↔ 真人执白。黑棋始终真人手动，不提供切换；普通对局与经典对局共用此开关。 */
  function toggleWhiteControl() {
    if (!game || game.over) return;
    cancelAI();
    game.whiteControl = game.whiteControl === 'human' ? 'ai' : 'human';
    game.thinking = false;
    persistGame();
    /* 切回 AI：当前轮到白棋则立即触发电脑应手；真人执白时等待玩家手动落子 */
    if (game.whiteControl === 'ai' && game.turn === WHITE) maybeAIMove();
    renderGameBoard();
    toast(game.whiteControl === 'human' ? '已切换为真人执白，轮到白棋请手动落子' : '已切换为电脑执白');
  }

  /* 渲染对局棋盘。view 需含 black/white/lastMove/historical：
     回看历史（historical）时禁用落子（play=false，不生成 data-play），点击落不到落子逻辑。 */
  function gameBoardHtml(view) {
    return boardHTML({
      size: game.size,
      black: view.black,
      white: view.white,
      lastMove: view.lastMove,
      play: !view.historical,
      animate: true,
      dead: view.historical ? {} : (game.deadSet || {})
    });
  }

  /* 终局死子判定：与关卡死活判定同一口径（analyzeLife 局部搜索），
     避免静态 groupStatus 漏掉直三 / 方四这类「不点也死」的形状。
     结果同时用于数子与棋盘上的半透明高亮。 */
  function computeDeadSet(board) {
    /* 默认带节点与耗时上限：终局一次性调用可接受，但不能卡住界面 */
    return Go.findDeadStones(board);
  }

  /* 形势条：每 5 手用 estimateScore(board, 0) 更新一次；force 用于终局精确刷新 */
  var lastScoreMoves = null;
  function updateScoreBar(force) {
    var label = $('#game-score-label');
    var barB = $('#score-bar-b');
    var barW = $('#score-bar-w');
    if (!label || !barB || !barW || !game) return;
    if (lastScoreMoves !== null && Math.abs(game.moves.length - lastScoreMoves) < 5 && !force) return;
    lastScoreMoves = game.moves.length;
    var sc = Go.estimateScore(game.board, 0, game.deadSet);
    var b = sc.black, w = sc.white;
    var total = Math.max(1, b + w);
    barB.style.width = (b / total * 100).toFixed(1) + '%';
    barW.style.width = (w / total * 100).toFixed(1) + '%';
    var diff = b - w;
    var txt = diff > 0 ? '黑领先 ' + diff + ' 子空'
      : (diff < 0 ? '白领先 ' + (-diff) + ' 子空' : '势均力敌');
    label.innerHTML = txt + ' <span class="sub-tip">（估算）</span>';
  }

  function gameStatusText(view) {
    if (!game) return '';
    if (game.over) return '对局结束';
    var v = view || gameViewAt(coachState.viewNo);
    if (v && v.historical) {
      return '回看 · 第 <b>' + v.viewNo + '</b> 手（当前第 ' + game.moves.length + ' 手）';
    }
    if (game.thinking) return '电脑正在想…';
    var no = (game.startMoveNo || 1) + game.moves.length;
    if (v && v.turn === BLACK) return '轮到你落子 · 第 <b>' + no + '</b> 手';
    if (game.whiteControl === 'human') return '轮到白棋落子 · 第 <b>' + no + '</b> 手';
    return '电脑回合 · 第 <b>' + no + '</b> 手';
  }

  function renderGameBoard() {
    if (!game) return;
    var holder = $('#game-board-holder');
    if (!holder) return;
    var v = gameViewAt(coachState.viewNo);
    var st = collectStones(v.board);
    holder.innerHTML = gameBoardHtml({
      black: st.black, white: st.white,
      lastMove: v.lastMove, historical: v.historical
    });
    var s = $('#game-status-text');
    if (s) s.innerHTML = gameStatusText(v);
    var capW = $('#game-cap-w'), capB = $('#game-cap-b');
    if (capW) capW.textContent = v.captures.w;
    if (capB) capB.textContent = v.captures.b;
    var gps = document.querySelectorAll('.game-players .gp');
    if (gps[0]) gps[0].classList.toggle('active', v.turn === WHITE);
    if (gps[1]) gps[1].classList.toggle('active', v.turn === BLACK);
    updateScoreBar(false);
    renderCoachPanel();
  }

  /* 按当前回看手数重绘对局 / 经典棋盘（翻看历史时棋盘跟着退） */
  function renderLiveBoardForView() {
    if (!game) return;
    if (route.screen === 'classic-game') renderClassicBoard();
    else if (route.screen === 'game' && !route.lobby && !reviewState.active) renderGameBoard();
  }

  /* 结束历史回看，回到当前手（落子 / 悔棋 / 停手等会改棋谱的动作前调用） */
  function exitHintHistory() {
    if (!game) return;
    coachState.latestNo = game.moves.length;
    if (coachState.viewNo < coachState.latestNo) coachState.viewNo = coachState.latestNo;
    coachState.stuck = false;
    coachState.ask = false;
    renderLiveBoardForView();
    renderCoachPanel();
    renderClassicCoach();
  }

  /* ---------------- 教练：对局实时提示 ---------------- */
  /* viewNo=当前显示手数；latestNo=最新手数；stuck=停在历史（新提示不强制切换）；
     collapsed=用户主动收起（明棋下不再自动弹出，点「有新提示」才展开） */

  function scoreSideGroup(value) {
    var group = value && typeof value === 'object' ? value : {};
    return {
      b: typeof group.b === 'number' && isFinite(group.b) ? group.b : 0,
      w: typeof group.w === 'number' && isFinite(group.w) ? group.w : 0
    };
  }

  /* 从对局记录还原出一盘已结束的对局，用于随时复盘。
     v3.0 唯一可复盘标准是非空 line；不再用内存中刚结束的对局兜底，避免刷新后行为不一致。 */
  function recordGame(rec, options) {
    var allowEmptyClassic = !!(options && options.allowEmpty);
    if (!rec || GAME_SIZES.indexOf(rec.size) < 0) return null;
    if (!allowEmptyClassic && !hasReviewableLine(rec)) return null;
    if (allowEmptyClassic && !Array.isArray(rec.line)) return null;
    var line = rec.line;
    var g = {
      size: rec.size,
      difficulty: rec.difficulty || 'novice',
      gid: rec.gid || ('g' + rec.at),
      classicId: rec.classicId || null,
      classicMeta: {
        name: rec.name || '',
        brief: rec.brief || '',
        category: rec.category || '',
        isTemplate: rec.isTemplate === true
      },
      setup: sanitizeSetupObj(rec.setup),
      baseLine: sanitizeMoveList(rec.baseLine),
      startMoveNo: sanitizeStartMoveNo(rec.startMoveNo),
      moves: line.map(sanitizeMove),
      /* 复盘记录的白棋归属：旧记录无字段默认电脑执白 */
      whiteControl: rec.whiteControl === 'human' ? 'human' : 'ai',
      moveActors: sanitizeActorList(rec.moveActors, line.length),
      board: null,
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: true,
      thinking: false,
      passStreak: 0,
      deadSet: {}
    };
    rebuildGame(g);
    g.result = {
      reason: rec.reason || 'score',
      outcome: rec.result || 'draw',
      black: typeof rec.black === 'number' ? rec.black : null,
      white: typeof rec.white === 'number' ? rec.white : null,
      komi: typeof rec.komi === 'number' ? rec.komi : null,
      stones: rec.stones ? scoreSideGroup(rec.stones) : null,
      territory: rec.territory ? scoreSideGroup(rec.territory) : null,
      dead: rec.dead ? scoreSideGroup(rec.dead) : null,
      neutral: typeof rec.neutral === 'number' ? rec.neutral : null
    };
    /* 旧存档未保存明细时，按重放后的终局棋盘补算活子、围空、死子，复盘仍能展示完整结算。 */
    if (g.result.reason === 'score' && (!g.result.stones || !g.result.territory || !g.result.dead || g.result.neutral === null)) {
      var komi = typeof g.result.komi === 'number' ? g.result.komi : komiFor(g.size);
      g.deadSet = computeDeadSet(g.board);
      var sc = GoAI.estimate(g.board, komi, g.deadSet);
      g.result.stones = sc.stones;
      g.result.territory = sc.territory;
      g.result.dead = sc.dead;
      g.result.neutral = sc.neutral;
    }
    return g;
  }

  /* 这一手能不能「先想后看」，判定逻辑在 coach.js（Coach.askTarget） */
  function coachAskTarget(n) {
    if (typeof Coach === 'undefined' || !Coach.askTarget) return null;
    return Coach.askTarget(n);
  }

  /* 一手讲稿：单手解读优先；电脑落子后没故事再补局面点评（与复盘同口径）。 */
  function computeMoveNote(beforeBoard, afterBoard, move, color, moveNo) {
    if (typeof Coach === 'undefined' || !Coach.buildMoveNote) return null;
    var note = null;
    /* 归属以落子当时记录在 moveActors 为准，不用当前开关倒标历史一手 */
    var stored = (game && game.moveActors && game.moveActors[moveNo - 1]) || (color === BLACK ? 'user' : 'ai');
    try {
      note = Coach.buildMoveNote(beforeBoard, move, color, {
        actor: stored, moveNo: moveNo
      });
    } catch (e) { note = null; }
    if (!note && afterBoard && color === WHITE && Coach.buildSituationNote) {
      try {
        note = Coach.buildSituationNote(afterBoard, {
          moveNo: moveNo, komi: 0, color: BLACK, includeScore: true
        });
      } catch (e) { note = null; }
    }
    return note;
  }

  /* 逐手讲稿缓存（只在内存，不写存档；刷新/重进后按需重建）。
     数组与 game.moves 对齐，第 i 项是第 i+1 手的讲稿，没故事则为 null。 */
  function ensureCoachNotes(game, upto) {
    if (!game || !game.moves) return [];
    var need = Math.min(upto == null ? game.moves.length : upto, game.moves.length);
    var arr = game._coachNotes || [];
    if (arr.length >= need) return arr;
    var board = baseBoardFromGame(game), ko = null, i, m, color, res;
    for (i = 0; i < need; i++) {
      if (arr[i] !== undefined) {
        m = game.moves[i];
        if (m) {
          res = Go.play(board, m[0], m[1], i % 2 === 0 ? BLACK : WHITE, { koPoint: ko });
          if (res.ok) { board = res.board; ko = res.ko || null; } else { ko = null; }
        } else { ko = null; }
        continue;
      }
      m = game.moves[i];
      color = i % 2 === 0 ? BLACK : WHITE;
      if (!m) { arr.push(null); ko = null; continue; }
      res = Go.play(board, m[0], m[1], color, { koPoint: ko });
      if (!res.ok) { arr.push(null); ko = null; continue; }
      arr.push(computeMoveNote(board, res.board, m, color, i + 1));
      board = res.board;
      ko = res.ko || null;
    }
    game._coachNotes = arr;
    return arr;
  }

  /* 当前面板那一手的讲稿 */
  function currentCoachNote() {
    if (!game || !game._coachNotes) return null;
    return coachState.viewNo > 0 ? game._coachNotes[coachState.viewNo - 1] : null;
  }

  function maybeCoachNote(beforeBoard, afterBoard, move, color, moveNo) {
    if (typeof Coach === 'undefined' || !Coach.buildMoveNote) return;
    coachState.ask = false;
    /* 教练计算走异步：落子动画先画完，讲稿下一帧再出（方案性能红线） */
    Coach.later(function () {
      var note = computeMoveNote(beforeBoard, afterBoard, move, color, moveNo);
      if (game) {
        ensureCoachNotes(game, moveNo - 1);
        if (!game._coachNotes) game._coachNotes = [];
        game._coachNotes.length = moveNo - 1;
        game._coachNotes[moveNo - 1] = note;
      }
      coachState.latestNo = moveNo;
      /* 明棋：没停在历史、也没被用户收起时，自动跟到最新一手 */
      if (!coachState.stuck && !coachState.collapsed && gameStore.settings.coachMode === 'auto') {
        coachState.viewNo = moveNo;
        coachState.open = true;
      }
      /* 用户先点了「老师有新提示」但讲稿还没到：讲稿生成后按同一口径展开；
         若这手本就无讲稿（普通一手），则保持收起，触发条留着，避免点了无反应还卡住 */
      if (coachState.wantOpen && !coachState.stuck && !coachState.collapsed) {
        coachState.wantOpen = false;
        if (note) {
          if (coachAskTarget(note) && gameStore.settings.coachMode === 'manual') {
            coachState.ask = true;
            coachState.open = false;
          } else {
            coachState.ask = false;
            coachState.open = true;
          }
        }
      }
      coachState.ask = false;
      renderCoachPanel();
    });
  }

  function closeCoach() {
    coachState.open = false;
    coachState.ask = false;
    coachState.collapsed = true;
    renderCoachPanel();
  }

  /* 面板头：‹ 第 N 手 › + 「新」角标 + 收起 */
  function coachCardHead(no, latest, withClose, label) {
    var badge = (no < latest) ? '<button class="coach-badge" data-act="coach-latest">新</button>' : '';
    return '<div class="coach-head">' +
      '<button class="coach-arrow" data-act="coach-prev"' + (no <= 1 ? ' disabled' : '') + '>‹</button>' +
      '<span>教练 · 第 ' + no + ' 手' + (label ? ' · ' + label : '') + '</span>' +
      '<button class="coach-arrow" data-act="coach-next"' + (no >= latest ? ' disabled' : '') + '>›</button>' +
      badge +
      (withClose ? '<button class="icon-btn coach-x" data-act="coach-close" aria-label="收起">✕</button>' : '') +
      '</div>';
  }

  function renderCoachPanel() {
    var el = $('#coach-panel');
    if (!el) return;
    if (game) coachState.latestNo = game.moves.length;
    if (coachState.viewNo > coachState.latestNo) coachState.viewNo = coachState.latestNo;
    var no = coachState.viewNo;
    var latest = coachState.latestNo;
    var notes = (game && game._coachNotes) ? game._coachNotes : [];
    var n = (no > 0 && no <= notes.length) ? notes[no - 1] : null;
    /* 切换讲稿（上一手/下一手/回到当前/记录跳转）时重置提示层级 */
    if (coachState.tierNoteNo !== no) {
      coachState.tierNoteNo = no;
      coachState.hintTier = 0;
    }
    var isAuto = gameStore.settings.coachMode === 'auto';
    var askPt = n ? coachAskTarget(n) : null;

    if (n && coachState.ask && askPt) {
      el.hidden = false;
      el.innerHTML = '<div class="coach-card ask">' +
        '<div class="coach-head">先想一想</div>' +
        '<div class="coach-line">你觉得现在该下哪？</div>' +
        '<div class="coach-detail">在棋盘上点一个交叉点，老师看看你想的和我想的是不是一处。</div>' +
        '<div class="coach-row">' +
        '<button class="btn ghost coach-key" data-act="coach-reveal">直接看答案</button>' +
        '<button class="btn ghost" data-act="coach-close">先不看</button>' +
        '</div></div>';
      return;
    }
    if (!coachState.open) {
      if (latest > 0) {
        el.hidden = false;
        el.innerHTML = '<button class="coach-trigger" data-act="coach-open"><span class="coach-dot"></span>老师有新提示（第 ' + latest + ' 手）</button>';
        return;
      }
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    if (!n) {
      /* 这手没讲稿：只在翻看历史时给占位；停在最新且无讲稿就安静隐藏 */
      if (no > 0 && no < latest) {
        el.hidden = false;
        el.innerHTML = '<div class="coach-card">' + coachCardHead(no, latest, true) +
          '<div class="coach-line" style="color:var(--ink-3)">这一手没有特别要讲的</div>' +
          '<div class="coach-row"><button class="btn ghost coach-key" data-act="coach-latest">回到当前</button></div></div>';
        return;
      }
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    var label = n.type === 'situation' ? '轮到你了' : (n.actor === 'ai' ? '电脑下的' : '你下的');
    var cls = n.actor === 'ai' ? '' : (n.tone === 'good' ? 'good' : (n.tone === 'bad' ? 'bad' : ''));
    var canAsk = askPt && !isAuto;
    el.innerHTML = '<div class="coach-card ' + cls + '">' +
      coachCardHead(no, latest, true, label) +
      '<div class="coach-line">' + esc(n.headline) + '</div>' +
      '<div class="coach-detail">' + esc(n.detail) + '</div>' +
      (n.actor === 'ai' && n.tone === 'good' ? '<div class="coach-detail ai-note">这是电脑的应手——它盯上了你的弱处，值得想想它为什么这么下。</div>' : '') +
      '<div class="coach-row">' +
      (no < latest ? '<button class="btn ghost coach-key" data-act="coach-latest">回到当前</button>' : '') +
      (canAsk ? '<button class="btn ghost coach-key" data-act="coach-ask">考考我</button>' : '') +
      (n.keyPoint ? '<button class="btn ghost coach-key" data-act="coach-key">看要点</button>' : '') +
      '</div></div>';
  }

  /* 对局中回看：提示记录弹层（不中断对局，电脑照下） */
  function openCoachLog() {
    if (!game) return;
    showDialog('<div class="sheet log-sheet"><h2>提示记录</h2>' +
      '<p class="sub-tip">正在整理这盘每一手的讲稿…</p></div>');
    Coach.later(function () {
      var notes = ensureCoachNotes(game, game.moves.length);
      var rows = '', i, nn, color;
      var actors = game.moveActors || [];
      for (i = 0; i < notes.length; i++) {
        nn = notes[i];
        var actor = actors[i] || (i % 2 === 0 ? 'user' : 'ai');
        color = i % 2 === 0 ? '黑' : (actor === 'user' ? '白·真人' : '白·电脑');
        rows += '<button class="log-row ' + (nn ? (nn.tone || '') : 'none') + '" data-act="log-goto" data-i="' + i + '">' +
          '<span class="log-no">' + (i + 1) + '</span>' +
          '<span class="log-c">' + color + '</span>' +
          '<span class="log-t">' + esc(nn ? nn.headline : '这手没有特别要讲的') + '</span>' +
          '</button>';
      }
      if (!rows) rows = '<p class="log-empty">还没有落子</p>';
      $('#dialog-root').innerHTML = '<div class="overlay">' +
        '<div class="sheet log-sheet">' +
        '<h2>提示记录</h2>' +
        '<p class="sub-tip">共 ' + notes.length + ' 手 · 点任意一手，回看教练当时怎么讲</p>' +
        '<div class="log-list">' + rows + '</div>' +
        '<div class="sheet-actions"><button class="btn ghost block" data-act="close-dialog">关闭</button></div>' +
        '</div></div>';
    });
  }

  function showKeyPoint(pt) {
    if (!game || !pt) return;
    var board = $('#game-board-wrap .board') || $('#classic-board-wrap .board');
    if (!board) return;
    var old = board.querySelector('.mark.ring.coach');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ring = document.createElement('span');
    ring.className = 'mark ring static coach';
    ring.style.left = posPct(game.size, pt[0]);
    ring.style.top = posPct(game.size, pt[1]);
    ring.style.width = cellPct(game.size, MARK_FACTOR.ring);
    ring.style.height = cellPct(game.size, MARK_FACTOR.ring);
    board.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 2600);
  }

  /* 复盘诊断：按当前查看手抢占窗口（±2 优先，其余每批 2 手），翻手时重算新窗口。
   * 只在「当前查看手的诊断从无到有」或「全部算完」时 render，其余批次静默后台算，
   * 避免每批全页重绘导致闪烁/滚动丢失/评价突然蹦出。 */
  function diagnoseAroundCurrent() {
    if (!reviewState.rev) return;
    var baseMoveNo = reviewState.startMoveNo || 1;
    var currentMoveNo = baseMoveNo + reviewState.index;
    var prevItems = (reviewState.diagnose && reviewState.diagnose.items) || [];
    var prevCurResult = null;
    for (var pi = 0; pi < prevItems.length; pi++) {
      if (prevItems[pi].moveNo === currentMoveNo) { prevCurResult = prevItems[pi].result; break; }
    }
    Coach.diagnoseTimeline(reviewState.rev, {
      index: reviewState.index,
      onBatch: function (state) {
        var done = !!(state && state.done);
        var items = state ? state.items : [];
        var curResult = null;
        for (var ci = 0; ci < items.length; ci++) {
          if (items[ci].moveNo === currentMoveNo) { curResult = items[ci].result; break; }
        }
        reviewState.diagnose = { analyzing: !done, items: items };
        if (curResult !== prevCurResult || done) render();
      }
    });
  }


  global.startGame = startGame;
  global.maybeAIMove = maybeAIMove;
  global.toggleWhiteControl = toggleWhiteControl;
  global.gameApplyMove = gameApplyMove;
  global.gameApplyPass = gameApplyPass;
  global.endGameByScore = endGameByScore;
  global.resignGame = resignGame;
  global.finishGame = finishGame;
  global.undoGame = undoGame;
  global.gameBoardHtml = gameBoardHtml;
  global.computeDeadSet = computeDeadSet;
  global.updateScoreBar = updateScoreBar;
  global.gameStatusText = gameStatusText;
  global.renderGameBoard = renderGameBoard;
  global.renderLiveBoardForView = renderLiveBoardForView;
  global.exitHintHistory = exitHintHistory;
  global.recordGame = recordGame;
  global.coachAskTarget = coachAskTarget;
  global.computeMoveNote = computeMoveNote;
  global.ensureCoachNotes = ensureCoachNotes;
  global.currentCoachNote = currentCoachNote;
  global.maybeCoachNote = maybeCoachNote;
  global.closeCoach = closeCoach;
  global.coachCardHead = coachCardHead;
  global.renderCoachPanel = renderCoachPanel;
  global.openCoachLog = openCoachLog;
  global.showKeyPoint = showKeyPoint;
  global.diagnoseAroundCurrent = diagnoseAroundCurrent;
  /* lastScoreMoves 为 game.js 私有状态，经访问器暴露给 app.js（经典棋局开局重置） */
  Object.defineProperty(global, 'lastScoreMoves', {
    configurable: true,
    get: function () { return lastScoreMoves; },
    set: function (v) { lastScoreMoves = v; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
