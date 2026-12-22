(function (global) {
  'use strict';

  /* ---------------- 关卡练习（play / drill / variant / quiz） ---------------- */

  function sessionPayload() {
    if (!playSession || playSession.kind !== 'play') return null;
    return {
      board: Go.encode(playSession.board),
      moves: playSession.moves,
      capturedTotal: playSession.capturedTotal,
      lastMove: playSession.lastMove,
      koPoint: playSession.koPoint
    };
  }

  function collectStones(board) {
    var size = board.length;
    var out = { black: [], white: [] };
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var v = board[y][x];
        if (v === BLACK) out.black.push([x, y]);
        else if (v === WHITE) out.white.push([x, y]);
      }
    }
    return out;
  }

  function viewPlay() {
    var level = LEVEL_MAP[route.levelId];
    if (!level) { go('path'); return ''; }
    if (level.type === 'quiz') {
      if (level.drill && playSession && playSession.kind === 'drill') {
        if (playSession.variantIdx != null) return viewVariant(level);
        return viewDrill(level);
      }
      return viewQuiz(level);
    }

    var size = level.size || 9;
    var s = playSession;
    var stones = collectStones(s.board);
    var hasReply = !!(level.replies && level.replies.length);

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">' + esc(level.tag) + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">目标</div>' +
      '<div class="g-text">' + esc(level.goal) + '</div>' +
      '</div>' +
      '<div class="board-wrap" id="play-board-wrap">' + boardHTML({
        size: size, black: stones.black, white: stones.white,
        targets: level.targets || [], lastMove: s.lastMove,
        play: true, animate: true
      }) + '</div>' +
      '<div class="play-status">' +
      '<span class="dot"></span>' +
      '<span id="play-status-text">' + playStatusText(level, s) + '</span>' +
      '</div>' +
      '<div class="play-tools">' +
      '<button class="btn ghost" data-act="play-hint">' + ICONS.bulb + ' 给点提示</button>' +
      '<button class="btn ghost" data-act="play-reset">' + ICONS.refresh + ' 重来</button>' +
      '</div>' +
      '<div class="tip-bubble" id="play-tip">' + esc(level.tip) + (hasReply ? '<br><span class="sub-tip">这一关白棋会自动应手，跟着变化走。</span>' : '') + '</div>' +
      '</div>';
  }

  function renderPlayBoard() {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || level.type === 'quiz') return;
    var size = level.size || 9;
    var wrap = $('#play-board-wrap');
    if (!wrap) return;
    var stones = collectStones(playSession.board);
    wrap.innerHTML = boardHTML({
      size: size, black: stones.black, white: stones.white,
      targets: level.targets || [], lastMove: playSession.lastMove,
      play: true, animate: true
    });
    var statusSpan = $('#play-status-text');
    if (statusSpan) statusSpan.innerHTML = playStatusText(level, playSession);
  }

  /* analyzeLife 结果按棋盘缓存：同一手的「关卡判定」与「状态文案」只搜一次 */
  var lifeMemo = { key: null, res: null };
  function analyzeLifeMemo(board, anchor) {
    var key = Go.encode(board) + '|' + anchor[0] + ',' + anchor[1];
    if (lifeMemo.key === key) return lifeMemo.res;
    var res = Go.analyzeLife(board, anchor[0], anchor[1], { toMove: WHITE });
    lifeMemo.key = key;
    lifeMemo.res = res;
    return res;
  }

  function playStatusText(level, s) {
    var txt = '轮到你落子 · 第 <b>' + s.moves + '</b> / ' + level.maxMoves + ' 手' +
      (s.capturedTotal > 0 ? ' · 已提 <b>' + s.capturedTotal + '</b> 子' : '');
    /* 死活关卡：用局部搜索实时展示目标棋块状态（静态 groupStatus 仅作预判） */
    if (level.life && level.anchor) {
      var res = analyzeLifeMemo(s.board, level.anchor);
      var label = res.status === 'alive' ? '活'
        : res.status === 'dead' ? '死'
        : res.status === 'seki' ? '双活' : '未定型';
      txt += ' · 目标棋块：<b>' + label + '</b>';
    }
    return txt;
  }

  function floatScore(x, y, n) {
    var board = $('.board[data-play]');
    if (!board) return;
    var size = (LEVEL_MAP[playSession.levelId].size) || 9;
    floatScoreOn(board, size, x, y, n);
  }

  function floatScoreOn(target, size, x, y, n) {
    var board = typeof target === 'string' ? $(target) : target;
    if (!board) return;
    var el = document.createElement('span');
    el.className = 'float-score';
    el.textContent = '+' + n;
    el.style.left = posPct(size, x);
    el.style.top = posPct(size, y);
    board.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1100);
  }

  function handleBoardTap(e) {
    var b = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (!b) return;
    if (treeSession) { if (treeSession.state === 'idle') treeMoveFromTap(b, e); return; }
    if (!playSession || playSession.done || playSession.busy || playSession.kind === 'quiz') return;
    var rect = b.getBoundingClientRect();
    var size = Number(b.dataset.size) || 9;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    playMove(hit.x, hit.y);
  }

  function treeMoveFromTap(b, e) {
    var rect = b.getBoundingClientRect();
    var size = Number(b.dataset.size) || 9;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    treeMove(hit.x, hit.y);
  }

  function playMove(x, y) {
    if (playSession && playSession.kind === 'drill') return drillMove(x, y);
    var level = LEVEL_MAP[playSession.levelId];
    var res = Go.play(playSession.board, x, y, BLACK, { koPoint: playSession.koPoint });

    if (!res.ok) {
      var boardEl = $('.board[data-play]');
      if (boardEl) {
        boardEl.classList.remove('shake');
        void boardEl.offsetWidth;
        boardEl.classList.add('shake');
      }
      vibrate(40);
      if (res.reason === 'occupied') toast('这里已经有棋子了，换个点吧');
      else if (res.reason === 'suicide') toast('这里不能下：自己一口气都没有（禁着点）');
      else if (res.reason === 'ko') toast('打劫不能立即回提，先去别处下一手');
      return;
    }

    /* 落子前危险预警（可开关，仅提示不拦截）：送吃 / 被打吃 / 自杀由引擎拦截的禁着点 */
    if (gameStore.settings.dangerWarning !== false && typeof Coach !== 'undefined' && Coach.analyzeDanger) {
      var danger = Coach.analyzeDanger(playSession.board, x, y, BLACK, { koPoint: playSession.koPoint });
      if (danger) toast(danger.text, 2800);
    }

    playSession.board = res.board;
    playSession.moves += 1;
    playSession.capturedTotal += res.captured.length;
    playSession.lastMove = [x, y];
    playSession.koPoint = res.ko || null;
    state.stats.moves += 1;
    state.stats.captures += res.captured.length;

    /* 白棋自动应手 */
    var replyCaptured = [];
    if (level.replies && playSession.moves - 1 < level.replies.length) {
      var rp = level.replies[playSession.moves - 1];
      if (rp && (rp[0] !== x || rp[1] !== y)) {
        var rr = Go.play(playSession.board, rp[0], rp[1], WHITE, { koPoint: playSession.koPoint });
        if (rr.ok) {
          playSession.board = rr.board;
          replyCaptured = rr.captured;
          playSession.koPoint = rr.ko || playSession.koPoint;
        }
      }
    }

    markLast({ screen: 'play', levelId: level.id, session: sessionPayload() });
    renderPlayBoard();

    if (res.captured.length > 0) {
      vibrate([15, 45, 15]);
      toast('提子成功！吃掉 ' + res.captured.length + ' 颗白棋');
      floatScore(x, y, res.captured.length);
    } else if (replyCaptured.length > 0) {
      toast('白棋提走了你的 ' + replyCaptured.length + ' 颗子');
    }

    var ctx = {
      board: playSession.board,
      level: level,
      moves: playSession.moves,
      capturedTotal: playSession.capturedTotal,
      captured: res.captured,
      lastMove: [x, y]
    };

    var result = null;
    try { result = level.check(ctx); } catch (err) { result = null; }

    if (result === 'win') {
      setTimeout(function () { winLevel(level); }, 380);
      return;
    }
    if (result === 'fail') {
      setTimeout(function () { failLevel(level); }, 380);
      return;
    }
    if (playSession.moves >= level.maxMoves) {
      setTimeout(function () { failLevel(level); }, 450);
    }
  }

  /* ---------------- 练习：棋盘推演 ---------------- */

  function drillSteps(level) {
    return (level && level.drill && level.drill.steps) || [];
  }

  function drillColor(level) {
    return (level && level.drill && level.drill.role === 'white') ? WHITE : BLACK;
  }

  function drillUserTarget(level) {
    var steps = drillSteps(level);
    var step = steps[playSession.drillStep || 0];
    return step && step.by === 'user' ? step.at : null;
  }

  function drillStatusText(level) {
    var steps = drillSteps(level);
    var done = Math.min((playSession && playSession.drillStep) || 0, steps.length);
    return '轮到你 · 推演第 <b>' + Math.min(done + 1, steps.length) + '</b> / ' + steps.length + ' 步';
  }

  function updateDrillSay(text) {
    if (text) playSession.say = text;
    var g = $('#drill-goal');
    if (g && playSession.say) g.textContent = playSession.say;
    var tip = $('#play-tip');
    if (tip && playSession.say) tip.textContent = playSession.say;
  }

  function applyDrillStone(level, x, y, color) {
    var res = Go.play(playSession.board, x, y, color, { koPoint: playSession.koPoint });
    if (!res.ok) return false;
    playSession.board = res.board;
    playSession.moves += 1;
    playSession.capturedTotal += res.captured.length;
    playSession.lastMove = [x, y];
    playSession.koPoint = res.ko || null;
    return true;
  }

  function renderDrillBoard() {
    var level = LEVEL_MAP[playSession.levelId];
    var wrap = $('#play-board-wrap');
    if (!level || !wrap) return;
    var size = (level.fig && level.fig.size) || 9;
    var stones = collectStones(playSession.board);
    var target = drillUserTarget(level);
    wrap.innerHTML = boardHTML({
      size: size, black: stones.black, white: stones.white,
      targets: target ? [target] : [], lastMove: playSession.lastMove,
      play: true, animate: true
    });
    var st = $('#play-status-text');
    if (st) st.innerHTML = drillStatusText(level);
  }

  function viewDrill(level) {
    var size = (level.fig && level.fig.size) || 9;
    var stones = collectStones(playSession.board);
    var target = drillUserTarget(level);
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">推演</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">跟着走一遍</div>' +
      '<div class="g-text" id="drill-goal">' + esc(playSession.say || level.goal) + '</div>' +
      '</div>' +
      '<div class="board-wrap" id="play-board-wrap">' + boardHTML({
        size: size, black: stones.black, white: stones.white,
        targets: target ? [target] : [], lastMove: playSession.lastMove,
        play: true, animate: true
      }) + '</div>' +
      '<div class="play-status">' +
      '<span class="dot' + (drillColor(level) === WHITE ? ' white-dot' : '') + '"></span>' +
      '<span id="play-status-text">' + drillStatusText(level) + '</span>' +
      '</div>' +
      '<div class="play-tools">' +
      '<button class="btn ghost" data-act="play-hint">' + ICONS.bulb + ' 提示</button>' +
      '<button class="btn ghost" data-act="play-reset">' + ICONS.refresh + ' 重来</button>' +
      '</div>' +
      '<div class="tip-bubble" id="play-tip">' + esc(playSession.say || level.goal) + '</div>' +
      '</div>';
  }

  function drillHint(level) {
    var steps = drillSteps(level);
    var step = steps[playSession.drillStep || 0];
    if (!step) return;
    var size = (level.fig && level.fig.size) || 9;
    var board = $('#play-board-wrap .board');
    if (!board) return;
    var ring = document.createElement('span');
    ring.className = 'mark ring static';
    ring.style.left = posPct(size, step.at[0]);
    ring.style.top = posPct(size, step.at[1]);
    ring.style.width = cellPct(size, MARK_FACTOR.ring);
    ring.style.height = cellPct(size, MARK_FACTOR.ring);
    board.appendChild(ring);
    toast(step.hint || '看棋盘上的标记点', 2400);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 3000);
  }

  function advanceDrill(level) {
    var steps = drillSteps(level);
    var i = playSession.drillStep || 0;
    if (i >= steps.length) {
      /* 推演走完还有变体判断：先考「换个形状还认不认得」 */
      if (level.variants && level.variants.length) {
        playSession.busy = false;
        playSession.done = false;
        playSession.variantIdx = 0;
        render();
        return;
      }
      playSession.busy = false;
      playSession.done = true;
      renderDrillBoard();
      setTimeout(function () { winLevel(level); }, 420);
      return;
    }
    var step = steps[i];
    if (step.by === 'user') {
      playSession.busy = false;
      renderDrillBoard();
      return;
    }
    var aiColor = drillColor(level) === WHITE ? BLACK : WHITE;
    applyDrillStone(level, step.at[0], step.at[1], aiColor);
    playSession.drillStep = i + 1;
    updateDrillSay(step.say);
    renderDrillBoard();
    setTimeout(function () { advanceDrill(level); }, 680);
  }

  function drillMove(x, y) {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || !level.drill) return;
    var steps = drillSteps(level);
    var i = playSession.drillStep || 0;
    var step = steps[i];
    if (!step || step.by !== 'user') return;
    if (step.at[0] !== x || step.at[1] !== y) {
      playSession.wrong = (playSession.wrong || 0) + 1;
      toast(step.hint || '先下在标记点上，这一手是关键', 2400);
      var bEl = $('#play-board-wrap .board');
      if (bEl) { bEl.classList.remove('shake'); void bEl.offsetWidth; bEl.classList.add('shake'); }
      return;
    }
    applyDrillStone(level, x, y, drillColor(level));
    playSession.drillStep = i + 1;
    updateDrillSay(step.say);
    playSession.busy = true;
    renderDrillBoard();
    setTimeout(function () { advanceDrill(level); }, 620);
  }

  /* ---------------- 推演后的变体判断 ---------------- */

  function viewVariant(level) {
    var v = (level.variants || [])[playSession.variantIdx || 0];
    if (!v) return viewDrill(level);
    var figHTML = '<div class="fig-card"><div class="board-fig">' + boardHTML({
      size: v.fig.size, black: v.fig.black, white: v.fig.white, marks: v.fig.marks, fig: true, animate: false
    }) + '</div></div>';
    var opts = (v.options || []).map(function (t, i) {
      return '<button class="quiz-opt" data-act="variant-answer" data-i="' + i + '">' +
        '<span class="opt-key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-text">' + esc(t) + '</span></button>';
    }).join('');
    var total = level.variants.length;
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">变体 ' + ((playSession.variantIdx || 0) + 1) + ' / ' + total + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">换个形状，还认得出来吗</div>' +
      '<div class="g-text">' + esc(v.question) + '</div>' +
      '</div>' +
      figHTML +
      '<div class="quiz-options">' + opts + '</div>' +
      '<div class="tip-bubble">' + esc(level.drill && level.drill.lesson ? level.drill.lesson : level.goal) + '</div>' +
      '</div>';
  }

  function answerVariant(i) {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || playSession.variantIdx == null || playSession.done) return;
    var v = (level.variants || [])[playSession.variantIdx];
    if (!v) return;
    var opts = document.querySelectorAll('.quiz-opt');
    if (i === v.answer) {
      if (opts[i]) opts[i].classList.add('correct');
      vibrate(20);
      var next = (playSession.variantIdx || 0) + 1;
      setTimeout(function () {
        if (next < (level.variants || []).length) {
          playSession.variantIdx = next;
          render();
        } else {
          winLevel(level);
        }
      }, 620);
    } else {
      playSession.wrong = (playSession.wrong || 0) + 1;
      if (opts[i]) {
        opts[i].classList.add('wrong');
        setTimeout(function () { if (opts[i]) opts[i].classList.remove('wrong'); }, 600);
      }
      vibrate(40);
      toast('再想想：' + (v.hint || '这形状和刚才那手像不像？'), 2600);
    }
  }

  /* ---------------- 练习：答题关 ---------------- */

  function viewQuiz(level) {
    var fig = level.fig;
    var figHTML = fig ? '<div class="fig-card"><div class="board-fig">' + boardHTML({
      size: fig.size, black: fig.black, white: fig.white, marks: fig.marks, fig: true, animate: false
    }) + '</div></div>' : '';
    var opts = level.options.map(function (t, i) {
      return '<button class="quiz-opt" data-act="quiz-answer" data-i="' + i + '">' +
        '<span class="opt-key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-text">' + esc(t) + '</span>' +
        '</button>';
    }).join('');

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">' + esc(level.tag) + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">题目</div>' +
      '<div class="g-text">' + esc(level.question) + '</div>' +
      '</div>' +
      figHTML +
      '<div class="quiz-options">' + opts + '</div>' +
      '<div class="tip-bubble">' + esc(level.goal) + '。选一个最合适的答案。</div>' +
      '</div>';
  }

  function answerQuiz(i) {
    if (!playSession || playSession.kind !== 'quiz' || playSession.done) return;
    var level = LEVEL_MAP[playSession.levelId];
    var opts = document.querySelectorAll('.quiz-opt');
    if (i === level.answer) {
      playSession.done = true;
      if (opts[i]) opts[i].classList.add('correct');
      vibrate(20);
      setTimeout(function () { winLevel(level); }, 620);
    } else {
      playSession.wrong += 1;
      if (opts[i]) {
        opts[i].classList.add('wrong');
        setTimeout(function () { if (opts[i]) opts[i].classList.remove('wrong'); }, 600);
      }
      vibrate(40);
      toast('不太对，再想想');
    }
  }

  /* ---------------- 过关 / 失败 ---------------- */

  function winLevel(level) {
    /* result 记录终局结果，防止同一关重复颁奖（过关/失败/超时只认第一次） */
    if (!playSession || playSession.result) return;
    playSession.result = 'win';
    playSession.done = true;

    var moves = playSession.moves || 0;
    var isDrill = playSession.kind === 'drill';
    var stars;
    if (level.type === 'quiz') {
      var wrong = playSession.wrong || 0;
      stars = wrong === 0 ? 3 : (wrong <= 2 ? 2 : 1);
    } else {
      stars = moves <= level.par ? 3 : (moves <= level.par + 1 ? 2 : 1);
    }

    var rec = state.levels[level.id] || { stars: 0, bestMoves: 99 };
    rec.passed = true;
    rec.stars = Math.max(rec.stars || 0, stars);
    if (level.type !== 'quiz') rec.bestMoves = Math.min(rec.bestMoves || 99, moves);
    rec.at = Date.now();
    state.levels[level.id] = rec;
    /* 同类错题重练通过：按关卡与类型自动清除未掌握条目；手动已掌握条目保留 */
    if (typeof ReviewBook !== 'undefined' && state) {
      var clearPattern = level.tag ? 'tag:' + level.tag : '';
      state.mistakes = ReviewBook.clearPassedMistakes(state.mistakes || [], level.id, clearPattern);
    }
    markLast({ screen: 'path' });
    saveState();

    vibrate([20, 60, 20, 60, 30]);

    var next = nextStepAfter('practice', level.id);
    var nextBtn = '';
    if (next && next.kind === 'teach') {
      var nl = LESSON_MAP[next.id];
      nextBtn = '<button class="btn primary block" data-act="open-lesson" data-id="' + next.id + '" data-step="0">接着学：' + esc(nl.title) + '</button>';
    } else if (next && next.kind === 'practice') {
      var nv = LEVEL_MAP[next.id];
      nextBtn = '<button class="btn primary block" data-act="open-level" data-id="' + next.id + '">继续练习：' + esc(nv.title) + '</button>';
    } else {
      nextBtn = '<button class="btn primary block" data-act="tab-path">全部完成，回顾路径</button>';
    }

    var summary = isDrill
      ? esc((level.drill && level.drill.lesson) || level.explain || '')
      : (level.type === 'quiz'
        ? esc(level.explain || '')
        : esc(level.goal) + '<br>用了 ' + moves + ' 手' + (moves <= level.par ? '，干净利落！' : '，再来一次可以更省手。'));

    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal">' + ICONS.check + '</div>' +
      '<h2>' + (isDrill ? '推演走通了！' : (level.type === 'quiz' ? '答对了！' : '过关！')) + '</h2>' +
      '<div class="big-stars">' + [1, 2, 3].map(function (i) {
        return '<span class="' + (i <= stars ? 'on' : '') + '">★</span>';
      }).join('') + '</div>' +
      '<p>' + summary + '</p>' +
      '<div class="sheet-actions">' + nextBtn +
      '<div class="row"><button class="btn ghost" data-act="replay-level" data-id="' + level.id + '">再玩一次</button>' +
      '<button class="btn ghost" data-act="tab-path">回到路径</button></div>' +
      '</div>' +
      '</div>'
    );
  }

  function recordLevelMistake(level) {
    if (typeof ReviewBook === 'undefined' || !state) return;
    state.mistakes = ReviewBook.mergeMistakes(state.mistakes || [], [{
      levelId: level.id,
      pattern: 'tag:' + level.tag,
      label: level.tag,
      moveNo: playSession ? (playSession.moves || 0) : 0,
      text: level.goal || '',
      at: Date.now()
    }]);
    saveState();
  }

  function failLevel(level) {
    if (!playSession || playSession.result) return;
    playSession.result = 'fail';
    playSession.done = true;
    recordLevelMistake(level);
    vibrate(80);
    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal fail">!</div>' +
      '<h2>还差一点点</h2>' +
      '<p>' + esc(level.tip) + '<br>点「再试一次」，重新下这盘棋。</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="replay-level" data-id="' + level.id + '">再试一次</button>' +
      '<button class="btn ghost block" data-act="tab-path">回到路径</button>' +
      '</div>' +
      '</div>'
    );
  }

  function placeHintRing(h, size) {
    var board = $('.board[data-play]');
    if (!board) return;
    var old = board.querySelector('.mark.ring');
    if (old) old.parentNode.removeChild(old);
    var ring = document.createElement('span');
    ring.className = 'mark ring static';
    ring.style.left = posPct(size, h[0]);
    ring.style.top = posPct(size, h[1]);
    ring.style.width = cellPct(size, MARK_FACTOR.ring);
    ring.style.height = cellPct(size, MARK_FACTOR.ring);
    board.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 3200);
  }

  function showHint() {
    var level = LEVEL_MAP[route.levelId];
    if (playSession && playSession.kind === 'drill') { drillHint(level); return; }
    if (!level || level.type === 'quiz') return;
    var hints = level.hints || (level.hint ? [level.hint] : []);
    if (!hints.length) return;
    var idx = Math.min(playSession.moves, hints.length - 1);
    var h = hints[idx];
    var size = level.size || 9;
    /* 分步提示：方向 → 形状 → 坐标；前两层只给文字，最底层才在棋盘上标出落点 */
    if (playSession.hintTier == null) playSession.hintTier = 0;
    if (playSession.hintTier === 0) {
      playSession.hintTier = 1;
      toast('方向：先看目标——' + (level.goal || level.tip), 2600);
      return;
    }
    if (playSession.hintTier === 1) {
      playSession.hintTier = 2;
      toast('形状：找与目标棋子相邻、能堵住气的点', 2600);
      return;
    }
    placeHintRing(h, size);
    toast('坐标：看棋盘上的标记点', 2600);
  }

  function levelMeta(id) {
    for (var i = 0; i < GAME_LEVELS.length; i++) {
      if (GAME_LEVELS[i].id === id) return GAME_LEVELS[i];
    }
    return GAME_LEVELS[0];
  }

  function komiFor(size) { return size >= 9 ? 7.5 : 0.5; }

  global.sessionPayload = sessionPayload;
  global.collectStones = collectStones;
  global.viewPlay = viewPlay;
  global.renderPlayBoard = renderPlayBoard;
  global.analyzeLifeMemo = analyzeLifeMemo;
  global.playStatusText = playStatusText;
  global.floatScore = floatScore;
  global.floatScoreOn = floatScoreOn;
  global.handleBoardTap = handleBoardTap;
  global.treeMoveFromTap = treeMoveFromTap;
  global.playMove = playMove;
  global.drillSteps = drillSteps;
  global.drillColor = drillColor;
  global.drillUserTarget = drillUserTarget;
  global.drillStatusText = drillStatusText;
  global.updateDrillSay = updateDrillSay;
  global.applyDrillStone = applyDrillStone;
  global.renderDrillBoard = renderDrillBoard;
  global.viewDrill = viewDrill;
  global.drillHint = drillHint;
  global.advanceDrill = advanceDrill;
  global.drillMove = drillMove;
  global.viewVariant = viewVariant;
  global.answerVariant = answerVariant;
  global.viewQuiz = viewQuiz;
  global.answerQuiz = answerQuiz;
  global.winLevel = winLevel;
  global.failLevel = failLevel;
  global.showHint = showHint;
  global.levelMeta = levelMeta;
  global.komiFor = komiFor;
})(typeof window !== 'undefined' ? window : globalThis);
