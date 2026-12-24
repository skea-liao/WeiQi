(function (global) {
  'use strict';

  /* ---------------- 复盘笔记：整盘 / 单手，可反复多条 ---------------- */

  function notesForGame(gid) {
    if (!gid) return [];
    return gameStore.notes.filter(function (n) { return n.gameId === gid; });
  }

  function noteCountForGame(gid) {
    return notesForGame(gid).length;
  }

  var reviewSearchQuery = '';
  var reviewSearchFocused = false;
  var reviewArchiveMode = false;
  var reviewSelectedGids = [];
  var reviewHubItems = [];

  function memoText(rec) {
    return rec && typeof rec.memo === 'string' ? rec.memo.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  }

  function findReviewRecord(gid) {
    if (!gid) return null;
    for (var i = 0; i < gameStore.records.length; i++) {
      if (gameStore.records[i] && gameStore.records[i].gid === gid) {
        return { list: gameStore.records, index: i, rec: gameStore.records[i], kind: 'game' };
      }
    }
    for (var j = 0; j < gameStore.routes.length; j++) {
      if (gameStore.routes[j] && gameStore.routes[j].gid === gid) {
        return { list: gameStore.routes, index: j, rec: gameStore.routes[j], kind: 'classic' };
      }
    }
    return null;
  }

  function setReviewRecordArchived(gid, archived, skipSave) {
    var target = findReviewRecord(gid);
    if (!target) return false;
    target.rec.archived = archived === true;
    if (!skipSave) saveGameStore();
    return true;
  }

  function reviewSelectedIndex(gid) {
    return reviewSelectedGids.indexOf(gid);
  }

  function isReviewSelected(gid) {
    return reviewSelectedIndex(gid) >= 0;
  }

  function enterReviewArchiveMode() {
    reviewArchiveMode = true;
  }

  function exitReviewArchiveMode() {
    reviewArchiveMode = false;
    reviewSelectedGids = [];
  }

  function toggleReviewSelected(gid) {
    var idx = reviewSelectedIndex(gid);
    if (idx >= 0) reviewSelectedGids.splice(idx, 1);
    else reviewSelectedGids.push(gid);
  }

  function setReviewSelectedGids(gids) {
    reviewSelectedGids = (gids || []).filter(function (gid) { return !!gid; });
  }

  function archiveSelectedReviewRecords() {
    var count = 0;
    reviewSelectedGids.forEach(function (gid) {
      if (setReviewRecordArchived(gid, true, true)) count++;
    });
    if (count > 0) saveGameStore();
    exitReviewArchiveMode();
    return count;
  }

  function getReviewHubItems() {
    return reviewHubItems;
  }

  function getReviewSelectedGids() {
    return reviewSelectedGids.slice();
  }

  /* 批量勾选导出：把选中记录编码为多 GameTree 的 SGF 合集；找不到的 gid 计入 missing 跳过 */
  function selectedSgfCollection() {
    var gids = getReviewSelectedGids();
    var entries = [];
    var missing = [];
    gids.forEach(function (gid) {
      var target = findReviewRecord(gid);
      if (!target) { missing.push(gid); return; }
      entries.push({ rec: target.rec, notes: notesForGame(gid) });
    });
    var text = entries.length && typeof SGF !== 'undefined' && SGF.encodeMany
      ? SGF.encodeMany(entries) : '';
    return { text: text, count: entries.length, missing: missing };
  }

  function setReviewRecordMemo(gid, text) {
    var target = findReviewRecord(gid);
    if (!target) return false;
    target.rec.memo = memoText({ memo: text });
    saveGameStore();
    return true;
  }

  function setReviewSearchQuery(text) {
    reviewSearchQuery = String(text == null ? '' : text);
  }

  function setReviewSearchFocused(focused) {
    reviewSearchFocused = focused === true;
  }

  function restoreReviewSearchFocus() {
    if (!reviewSearchFocused) return;
    var input = document.querySelector('.review-search');
    if (!input) return;
    input.focus();
    if (input.setSelectionRange) input.setSelectionRange(input.value.length, input.value.length);
  }

  function openReviewMemoDialog(gid) {
    var target = findReviewRecord(gid);
    if (!target) { toast('这条复盘记录已不存在'); return; }
    showDialog(
      '<div class="sheet">' +
      '<h2>记录这盘的基本情况</h2>' +
      '<p>写几句开局问题、重点手或后续复盘方向，列表里会直接显示。</p>' +
      '<div style="margin-top:14px">' +
      '<textarea id="review-memo-input" class="note-textarea" maxlength="160" rows="4"></textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="review-memo-save" data-gid="' + esc(gid) + '">保存备注</button>' +
      '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
      '</div></div>',
      'overlay-clear'
    );
    var ta = $('#review-memo-input');
    if (ta) {
      ta.value = target.rec.memo || '';
      ta.focus();
      if (ta.setSelectionRange) ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }

  function addReviewNote(gid, kind, moveNo, text) {
    text = String(text == null ? '' : text).trim().slice(0, 500);
    if (!gid || !text) return null;
    var note = {
      id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      gameId: gid,
      kind: kind === 'move' ? 'move' : 'game',
      moveNo: kind === 'move' ? (moveNo || 0) : 0,
      text: text,
      at: Date.now()
    };
    gameStore.notes.push(note);
    gameStore.notes = gameStore.notes.slice(-200);
    saveGameStore();
    return note;
  }

  function deleteReviewNote(id) {
    var before = gameStore.notes.length;
    gameStore.notes = gameStore.notes.filter(function (n) { return n.id !== id; });
    if (gameStore.notes.length !== before) saveGameStore();
  }

  /* ---------------- 复盘记录编辑 ---------------- */

  function findReviewNote(id) {
    for (var i = 0; i < gameStore.notes.length; i++) {
      if (gameStore.notes[i].id === id) return gameStore.notes[i];
    }
    return null;
  }

  /* 编辑一条复盘记录：只改正文，保留手数归属与时间戳 */
  function editReviewNote(id, text) {
    text = String(text == null ? '' : text).trim().slice(0, 500);
    var n = findReviewNote(id);
    if (!n || !n.text) return false;
    n.text = text;
    saveGameStore();
    return true;
  }

  /* ---------------- 复盘记录回收站（纯本地） ---------------- */

  function getReviewTrash() {
    var raw = Store.read(TRASH_KEY, null);
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
  }

  function saveReviewTrash(trash) {
    if (!trash || typeof trash !== 'object') trash = {};
    if (typeof trash.ids !== 'object' || trash.ids === null || Array.isArray(trash.ids)) trash.ids = {};
    if (typeof trash.list !== 'object' || trash.list === null) trash.list = {};
    Store.write(TRASH_KEY, trash);
  }

  function putReviewNoteInTrash(note) {
    var trash = getReviewTrash() || {};
    if (typeof trash.ids !== 'object' || trash.ids === null || Array.isArray(trash.ids)) trash.ids = {};
    if (typeof trash.list !== 'object' || trash.list === null) trash.list = {};
    trash.ids[note.id] = true;
    trash.list[note.id] = JSON.parse(JSON.stringify(note));
    saveReviewTrash(trash);
  }

  function reviewNoteIdsInTrash() {
    var trash = getReviewTrash();
    var ids = [];
    if (trash && typeof trash.ids === 'object' && !Array.isArray(trash.ids)) {
      Object.keys(trash.ids).forEach(function (k) { if (trash.ids[k]) ids.push(k); });
    }
    return ids;
  }

  function restoreReviewNote(note) {
    if (!note || !note.id) return false;
    gameStore.notes.push({
      id: note.id,
      gameId: note.gameId,
      kind: note.kind === 'move' ? 'move' : 'game',
      moveNo: note.moveNo,
      text: note.text,
      at: note.at
    });
    gameStore.notes = gameStore.notes.slice(-200);
    var trash = getReviewTrash();
    if (trash && trash.ids) delete trash.ids[note.id];
    if (trash && trash.list) delete trash.list[note.id];
    saveReviewTrash(trash);
    saveGameStore();
    return true;
  }

  function deleteReviewNoteFromTrash(id) {
    var trash = getReviewTrash();
    if (!trash || typeof trash.ids !== 'object' || !trash.ids[id]) return false;
    delete trash.ids[id];
    delete trash.list[id];
    saveReviewTrash(trash);
    return true;
  }

  /* 回收站弹窗：列出被删记录，可恢复、彻底删除 */
  function showReviewTrashDialog() {
    var trash = getReviewTrash() || {};
    var ids = reviewNoteIdsInTrash();
    var rows = ids.map(function (id) {
      var n = trash.list && trash.list[id];
      if (!n) return '';
      var label = n.kind === 'move' ? ('第 ' + n.moveNo + ' 手') : '整盘';
      return '<div class="trash-row">' +
        '<div class="trash-row-main">' +
        '<span class="rv-note-tag' + (n.kind === 'move' ? ' move' : '') + '">' + label + '</span>' +
        '<span class="trash-row-text">' + esc(n.text) + '</span>' +
        '<time>' + fmtDateTime(n.at) + '</time>' +
        '</div>' +
        '<div class="trash-row-actions">' +
        '<button class="btn ghost" data-act="review-trash-restore" data-id="' + esc(id) + '">恢复</button>' +
        '<button class="btn danger" data-act="review-trash-purge" data-id="' + esc(id) + '">彻底删除</button>' +
        '</div>' +
        '</div>';
    }).join('');
    showDialog(
      '<div class="sheet">' +
      '<h2>回收站</h2>' +
      '<p>回收站内的记录仅保存在本机，不会被同步。</p>' +
      '<div class="trash-list">' + rows + '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn ghost block" data-act="review-trash-close">关闭</button>' +
      '</div>' +
      '</div>'
    );
  }

  /* 编辑一条复盘记录：预填现有正文，保存即写回 */
  function openReviewNoteEditDialog(id) {
    var note = findReviewNote(id);
    if (!note) { toast('这条记录已不存在'); return; }
    showDialog(
      '<div class="sheet">' +
      '<h2>编辑记录</h2>' +
      '<p>修改这条记录的正文，保存后生效。</p>' +
      '<div style="margin-top:14px">' +
      '<textarea id="review-note-edit-input" class="note-textarea" maxlength="500" rows="4"></textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="review-note-edit-save" data-id="' + esc(id) + '">保存修改</button>' +
      '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
      '</div>' +
      '</div>',
      'overlay-clear'
    );
    var ta = $('#review-note-edit-input');
    if (ta) {
      ta.value = note.text;
      ta.focus();
      if (ta.setSelectionRange) ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }

  /* 写记录弹层：kind=game 整盘；kind=move 当前手 */
  function openReviewNoteDialog(kind) {
    if (!reviewState.active || !reviewState.gid) { toast('这局还不能记笔记'); return; }
    var baseMoveNo = reviewState.startMoveNo || 1;
    var moveNo = kind === 'move' ? (baseMoveNo + reviewState.index) : 0;
    if (kind === 'move' && !reviewState.timeline.length) { toast('还没有可记录的一手'); return; }
    var title = kind === 'move' ? '记第 ' + moveNo + ' 手' : '记整盘';
    showDialog(
      '<div class="sheet">' +
      '<h2>' + title + '</h2>' +
      '<p>' + (kind === 'move' ? '写下这一手的想法，保存后还能继续追加。' : '写下对整盘棋的总结，保存后还能继续追加。') + '</p>' +
      '<div style="margin-top:14px">' +
      '<textarea id="review-note-input" class="note-textarea" maxlength="500" rows="4" placeholder="例如：这手太急了，应该先补强自己的棋…"></textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="review-note-save" data-kind="' + kind + '" data-move="' + moveNo + '">保存记录</button>' +
      '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
      '</div>' +
      '</div>',
      'overlay-clear'
    );
    var ta = $('#review-note-input');
    if (ta) ta.focus();
  }

  /* ---------------- 复盘中心 ---------------- */

  /* 进入复盘：从对局界面（liveGameBeforeReview 保存当前进行中的对局）或从复盘列表（fromRecord）恢复 */
  function startReview(rec, source, options) {
    var g = game;
    var fromRecord = null;
    var reviewSource = source || (rec ? 'review' : 'game');
    if (rec) {
      g = recordGame(rec, options);
      if (!g) { toast('这盘没有保存棋谱，无法复盘'); return; }
      fromRecord = rec;
    }
    if (!g || typeof Coach === 'undefined' || !Coach.reviewGame) { toast('暂时无法复盘'); return; }
    cancelAI();   /* 复盘期间冻结实战：电脑不再落子（决策①：不污染实际对局） */
    coachState.viewNo = 0;
    coachState.latestNo = 0;
    coachState.open = false;
    coachState.ask = false;
    coachState.stuck = false;
    coachState.collapsed = false;
    if (game) game._coachNotes = null;
    renderCoachPanel();
    toast('正在整理棋谱…');
    Coach.later(function () {
      var rev;
      try {
        rev = Coach.reviewGame(g.size, g.moves, {
          outcome: g.result ? g.result.outcome : null,
          komi: komiFor(g.size),
          strict: gameStore.settings.coachStrict === true,
          margin: (g.result && typeof g.result.black === 'number' && typeof g.result.white === 'number')
            ? g.result.black - g.result.white : null,
          setup: g.setup && Array.isArray(g.setup.stones) ? g.setup.stones : null,
          baseLine: g.baseLine || [],
          startMoveNo: g.startMoveNo || 1,
          whiteControl: g.whiteControl || 'ai',
          moveActors: g.moveActors || []
        });
      } catch (e) { toast('暂时无法复盘'); return; }
      closeDialog();
      if (fromRecord) liveGameBeforeReview = game;   /* 还原前先保住正在进行的那盘 */
      game = g;
      reviewReturnSource = reviewSource;
      reviewState = { active: true, size: rev.size, timeline: rev.timeline, index: 0, summary: rev.summary, keyPoint: null, alt: null, record: fromRecord, gid: g.gid || '', rev: rev, startMoveNo: g.startMoveNo || 1, diagnose: { analyzing: true } };
      /* 复盘失分点进入本地错题本：按类型分组，供复习列表重练同类局面（不做遗忘算法） */
      if (typeof ReviewBook !== 'undefined' && global.state) {
        var mistakeEntries = (rev.summary.topLosses || []).map(function (t) {
          return {
            levelId: '',
            pattern: t.pattern || 'captured',
            label: typeof Coach.mistakePatternLabel === 'function' ? Coach.mistakePatternLabel(t.pattern) : '',
            zone: t.zone || '',
            severity: t.severity === 'slow' ? 'slow' : 'mistake',
            moveNo: t.moveNo || 0,
            text: t.text || '',
            coords: Array.isArray(t.coords) ? t.coords : null,
            at: Date.now()
          };
        });
        global.state.mistakes = ReviewBook.mergeMistakes(global.state.mistakes || [], mistakeEntries);
        saveState();
      }
      /* 复盘诊断：全量覆盖，优先当前手 ±2，之后每批 2 手；未算完显示「分析中…」 */
      diagnoseAroundCurrent();
      route.screen = reviewSource === 'review' ? 'review' : (reviewSource === 'classic' ? 'classic' : 'game');
      route.lobby = false;
      render();
    });
  }

  /* 退出复盘：按显式来源返回；实战当前局恢复后再接回电脑应手/结算弹窗 */
  function closeReview() {
    var rec = reviewState.record;
    var source = reviewReturnSource || (rec ? 'review' : 'game');
    var savedScroll = reviewReturnScroll;
    reviewReturnSource = null;
    reviewReturnScroll = 0;
    reviewState.active = false;
    reviewState.keyPoint = null;
    reviewState.alt = null;
    reviewState.record = null;
    reviewState.rev = null;
    if (typeof Coach !== 'undefined' && Coach.clearDiagSessions) Coach.clearDiagSessions();
    if (rec) {
      game = liveGameBeforeReview;
      liveGameBeforeReview = null;
      if (source === 'classic') { go('classic'); return; }
      if (source === 'review') {
        go('review');
        if (savedScroll) setTimeout(function () { window.scrollTo(0, savedScroll); }, 0);
        return;
      }
      route.screen = 'game';
      route.lobby = true;
      render();
      return;
    }
    render();
    if (game && game.over) showGameResultDialog();
    else if (game && game.turn === WHITE) maybeAIMove();
  }

  /* 回到当前手之前的局面另开一盘普通对局：保留此前棋谱、提子、劫点和轮次，便于重下这一手。 */
  function restartReviewGameFromHere() {
    if (!reviewState.active || !game) { toast('当前没有可新开的复盘局面'); return false; }
    var entry = reviewState.timeline[reviewState.index];
    if (!entry || entry.illegal) { toast('这一手不能作为新局起点'); return false; }

    cancelAI();
    var source = game;
    var baseMoveNo = reviewState.startMoveNo || 1;
    var moveNo = baseMoveNo + reviewState.index;
    var sourceBaseLine = Array.isArray(source.baseLine) ? source.baseLine : [];
    var fresh = {
      size: source.size,
      difficulty: source.difficulty || gameStore.settings.difficulty || 'novice',
      setup: source.setup || null,
      classic: null,
      classicGame: null,
      baseLine: sourceBaseLine.concat(source.moves.slice(0, reviewState.index).map(sanitizeMove)),
      startMoveNo: moveNo,
      gid: newGid(),
      moves: [],
      board: null,
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: false,
      thinking: false,
      passStreak: 0,
      deadSet: {},
      whiteControl: source.whiteControl === 'human' ? 'human' : 'ai',
      moveActors: []
    };
    rebuildGame(fresh);

    reviewState.active = false;
    reviewState.record = null;
    reviewState.rev = null;
    reviewState.alt = null;
    reviewState.keyPoint = null;
    reviewState.diagnose = null;
    liveGameBeforeReview = null;
    reviewReturnSource = null;
    reviewReturnScroll = 0;
    if (typeof Coach !== 'undefined' && Coach.clearDiagSessions) Coach.clearDiagSessions();

    coachState.viewNo = fresh.moves.length;
    coachState.latestNo = fresh.moves.length;
    coachState.open = false;
    coachState.ask = false;
    coachState.stuck = false;
    coachState.collapsed = false;
    lastScoreMoves = null;

    game = fresh;
    persistGame();
    closeDialog();
    go('game');
    maybeAIMove();
    toast('已从第 ' + moveNo + ' 手局面新开一局');
    return true;
  }

  /* ---------------- 复盘中心：两类记录统一视图模型 ---------------- */

  function reviewTimeAt(value) {
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0;
  }

  function reviewOutcome(value) {
    return value === 'win' || value === 'loss' ? value : 'draw';
  }

  function reviewMoveCount(rec, fallbackLine) {
    if (rec && typeof rec.moves === 'number' && isFinite(rec.moves)) return Math.max(0, rec.moves);
    if (rec && rec.result && typeof rec.result.moveCount === 'number') return Math.max(0, rec.result.moveCount);
    return Array.isArray(fallbackLine) ? fallbackLine.length : 0;
  }

  function reviewScoreResult() {
    var r = game && game.result;
    return (r && typeof r.black === 'number' && typeof r.white === 'number') ? r : null;
  }

  function reviewScoreDetailData() {
    var r = reviewScoreResult();
    if (!r || r.reason !== 'score' || !game || !game.board) return null;
    if (typeof Go === 'undefined' || !Go.scoreDetails) return null;
    var komi = typeof r.komi === 'number' ? r.komi : 0;
    return Go.scoreDetails(game.board, komi, game.deadSet || {});
  }

  function scoreCoordName(x, y) {
    if (typeof Coach !== 'undefined' && Coach.coordName && game) {
      return Coach.coordName(game.size, x, y);
    }
    return x + ',' + y;
  }

  function scoreCoordsText(points) {
    if (!points || !points.length) return '无';
    return points.map(function (p) { return scoreCoordName(p[0], p[1]); }).join('、');
  }

  function scoreDeadMap(d) {
    var map = {};
    (d.dead.b || []).forEach(function (p) { map[p[0] + ',' + p[1]] = true; });
    (d.dead.w || []).forEach(function (p) { map[p[0] + ',' + p[1]] = true; });
    return map;
  }

  function scoreMarks(d) {
    var marks = [];
    (d.territory.b || []).forEach(function (p) { marks.push({ x: p[0], y: p[1], kind: 'area-b' }); });
    (d.territory.w || []).forEach(function (p) { marks.push({ x: p[0], y: p[1], kind: 'area-w' }); });
    (d.neutral || []).forEach(function (p) { marks.push({ x: p[0], y: p[1], kind: 'area-n' }); });
    (d.dead.b || []).concat(d.dead.w || []).forEach(function (p) {
      marks.push({ x: p[0], y: p[1], kind: 'dead-x', label: '×' });
    });
    return marks;
  }

  function scoreLegendHtml() {
    return '<div class="score-legend">' +
      '<span><i class="swatch live-b"></i>黑活子</span>' +
      '<span><i class="swatch live-w"></i>白活子</span>' +
      '<span><i class="swatch dead"></i>死子·不计分</span>' +
      '<span><i class="swatch area-b"></i>黑围空</span>' +
      '<span><i class="swatch area-w"></i>白围空</span>' +
      '<span><i class="swatch area-n"></i>中立空</span>' +
      '</div>';
  }

  function reviewScoreRowsHtml(d) {
    if (!d) return '';
    return '<div class="score-breakdown">' +
      '<div><span>活子</span><b>黑 ' + d.stones.b + ' · 白 ' + d.stones.w + '</b></div>' +
      '<div><span>围空</span><b>黑 ' + d.territoryCount.b + ' · 白 ' + d.territoryCount.w + '</b></div>' +
      '<div><span>死子（不计分）</span><b>黑 ' + d.deadCount.b + ' · 白 ' + d.deadCount.w + '</b></div>' +
      '<div><span>中立空（双方各半）</span><b>' + d.neutralCount + ' 处</b></div>' +
      '<div><span>贴目（白）</span><b>白 + ' + d.komi + '</b></div>' +
      '</div>';
  }

  function reviewScoreGroupHtml(title, desc, points, cls) {
    return '<div class="score-detail-group ' + cls + '">' +
      '<div class="score-detail-head"><b>' + esc(title) + '</b><span>' + (points ? points.length : 0) + ' 处</span></div>' +
      '<p>' + esc(desc) + '</p>' +
      '<div class="score-coords">' + esc(scoreCoordsText(points)) + '</div>' +
      '</div>';
  }

  function reviewScoreLastMove() {
    var timeline = reviewState.timeline || [];
    for (var i = timeline.length - 1; i >= 0; i--) {
      if (timeline[i] && timeline[i].move) return timeline[i].move;
    }
    return null;
  }

  function reviewScoreBoardHtml(d) {
    if (!d || !game) return '';
    var stones = collectStones(game.board);
    var lastMove = reviewScoreLastMove();
    var originalBoard = boardHTML({
      size: game.size,
      black: stones.black,
      white: stones.white,
      lastMove: lastMove,
      animate: false
    });
    var settledBoard = boardHTML({
      size: game.size,
      black: stones.black,
      white: stones.white,
      dead: scoreDeadMap(d),
      marks: scoreMarks(d),
      animate: false
    });
    return '<div class="score-board-stack">' +
      '<div class="score-board-card"><div class="score-board-title">原始终局棋盘</div>' +
      '<div class="result-board score-original-board">' + originalBoard + '</div></div>' +
      '<div class="score-board-card"><div class="score-board-title">结算判定棋盘</div>' +
      '<div class="result-board score-result-board">' + settledBoard + '</div></div>' +
      '</div>' + scoreLegendHtml() +
      '<p class="sub-tip center">上盘保留最后一手后的原始棋子；下盘底色块表示围空，带叉号的半透明棋子是死子，结算时拿掉、不计分。</p>';
  }

  function reviewScoreDetailHtml(r, d) {
    if (!r) return '';
    var scoreLine = '黑棋地盘 ' + r.black + '，白棋地盘 ' + r.white +
      (typeof r.komi === 'number' ? '（白含贴目 ' + r.komi + '）' : '') + '。';
    var rows = reviewScoreRowsHtml(d);
    var formula = '数子口径：黑地盘 = 黑活子 + 黑围空 + 中立空半数；白地盘 = 白活子 + 白围空 + 中立空半数 + 贴目。死子结算时拿掉，不计入双方地盘。';
    var groups = d ? (
      reviewScoreGroupHtml('黑活子', '棋盘上仍保留、计入黑方地盘的黑子。', d.live.b, 'black') +
      reviewScoreGroupHtml('白活子', '棋盘上仍保留、计入白方地盘的白子。', d.live.w, 'white') +
      reviewScoreGroupHtml('黑死子', '终局判定已死、结算时拿掉，不计分的黑子。', d.dead.b, 'black dead') +
      reviewScoreGroupHtml('白死子', '终局判定已死、结算时拿掉，不计分的白子。', d.dead.w, 'white dead') +
      reviewScoreGroupHtml('黑围空', '被黑子围住、计入黑方地盘的空点。', d.territory.b, 'black') +
      reviewScoreGroupHtml('白围空', '被白子围住、计入白方地盘的空点。', d.territory.w, 'white') +
      reviewScoreGroupHtml('中立空', '双方都未围住的空点，结算时由双方各占一半。', d.neutral, 'neutral')
    ) : '';
    return '<p class="sheet-detail score-summary-line">' + esc(scoreLine) + '</p>' +
      '<p class="sub-tip score-formula">' + esc(formula) + '</p>' + rows +
      reviewScoreBoardHtml(d) + '<div class="score-detail-list">' + groups + '</div>';
  }

  function reviewScoreButtonHtml() {
    if (!reviewScoreResult()) return '';
    return '<button class="score-fab" data-act="review-score" aria-label="查看结算明细">结算明细</button>';
  }

  function openReviewScoreDialog() {
    var r = reviewScoreResult();
    if (!r) return;
    var d = reviewScoreDetailData();
    showDialog(
      '<div class="sheet score-sheet">' +
      '<div class="score-sheet-head">' +
      '<button class="score-close-top" data-act="review-score-close" aria-label="关闭结算弹窗">' + ICONS.back + '</button>' +
      '<h2>终局结算</h2>' +
      '<span class="score-head-spacer" aria-hidden="true"></span>' +
      '</div>' +
      reviewScoreDetailHtml(r, d) +
      '<div class="sheet-actions"><button class="btn ghost block" data-act="review-score-close">关闭</button></div>' +
      '</div>'
    );
  }

  function gameScoreSummary(rec, isClassic) {
    var result = (rec && rec.result) || {};
    var reason = isClassic ? (result.endKind || result.reason) : rec.reason;
    var score = isClassic ? result.score : rec;
    if (reason === 'resign') return '认输';
    if (reason === 'manual') return '手动结束';
    if (score && typeof score.black === 'number' && typeof score.white === 'number') {
      return '黑 ' + score.black + ' · 白 ' + score.white;
    }
    if (reason === 'score' || reason === 'pass' || (isClassic && result.reason === 'score')) return '数子';
    return isClassic ? '尝试结束' : '结束';
  }

  function classicNameForId(id) {
    if (!id || typeof Classic === 'undefined' || !Classic.getById) return '';
    var g = Classic.getById(id);
    return g && g.name ? g.name : '';
  }

  function setupStones(setup) {
    if (Array.isArray(setup)) return setup;
    if (setup && Array.isArray(setup.stones)) return setup.stones;
    return [];
  }

  function setupSignature(setup) {
    return setupStones(setup)
      .map(function (stone) {
        if (!Array.isArray(stone) || stone.length < 3) return '';
        return stone[0] + ',' + stone[1] + ',' + stone[2];
      })
      .filter(Boolean)
      .sort()
      .join('|');
  }

  function findTemplateById(id) {
    if (!id) return null;
    var active = gameStore.templates || [];
    for (var i = 0; i < active.length; i++) {
      var tpl = active[i];
      if (tpl && tpl.id === id) return tpl;
    }
    var trash = gameStore.templateTrash || [];
    for (var j = 0; j < trash.length; j++) {
      var entry = trash[j];
      var trashed = entry && entry.template;
      if (trashed && trashed.id === id) return trashed;
    }
    return null;
  }

  function findTemplateBySetup(size, setup) {
    var signature = setupSignature(setup);
    if (!signature) return null;
    var active = gameStore.templates || [];
    for (var i = 0; i < active.length; i++) {
      var tpl = active[i];
      if (tpl && Number(tpl.size) === Number(size) && setupSignature(tpl.setup) === signature) return tpl;
    }
    var trash = gameStore.templateTrash || [];
    for (var j = 0; j < trash.length; j++) {
      var entry = trash[j];
      var trashed = entry && entry.template;
      if (trashed && Number(trashed.size) === Number(size) && setupSignature(trashed.setup) === signature) return trashed;
    }
    return null;
  }

  function findTemplateForRoute(routeRec) {
    var byId = findTemplateById(routeRec && routeRec.classicId);
    if (byId) return byId;
    return findTemplateBySetup(routeRec && routeRec.size, routeRec && routeRec.setup);
  }

  function classicMetaForRoute(routeRec) {
    var id = routeRec && routeRec.classicId;
    var classic = (typeof Classic !== 'undefined' && Classic.getById) ? Classic.getById(id) : null;
    var tpl = classic ? null : findTemplateForRoute(routeRec);
    var name = String((routeRec && routeRec.name) || '').trim() || (tpl && tpl.name ? tpl.name : '') || (classic && classic.name ? classic.name : '');
    var brief = String((routeRec && routeRec.brief) || '').trim() || (tpl && tpl.note ? tpl.note : '') || (classic && classic.brief ? classic.brief : '');
    var category = String((routeRec && routeRec.category) || '').trim() || (classic && classic.category ? classic.category : '');
    return {
      id: id,
      name: name || '',
      brief: brief,
      category: category,
      template: tpl,
      classic: classic,
      isTemplate: routeRec && routeRec.isTemplate === true || (!classic && !!tpl)
    };
  }

  function buildReviewItems() {
    var items = [];
    gameStore.records.forEach(function (rec, index) {
      if (!rec || typeof rec !== 'object') return;
      var at = reviewTimeAt(rec.at);
      var moves = reviewMoveCount(rec, rec.line);
      items.push({
        kind: 'game', kindLabel: '对局', index: index, gid: rec.gid || '',
        at: at, size: rec.size, outcome: reviewOutcome(rec.result),
        moves: moves, noteCount: noteCountForGame(rec.gid || ''),
        classicId: '', classicName: '', category: '',
        archived: rec.archived === true, memo: memoText(rec),
        whiteControl: rec.whiteControl === 'human' ? 'human' : 'ai',
        title: (rec.size || '?') + ' 路 · ' + levelMeta(rec.difficulty).name,
        timeText: at ? fmtDateTime(at) : '时间未知',
        summary: gameScoreSummary(rec, false),
        canReview: hasReviewableLine(rec),
        rec: rec
      });
    });
    gameStore.routes.forEach(function (routeRec, index) {
      if (!routeRec || typeof routeRec !== 'object' || !routeRec.classicId) return;
      var at = reviewTimeAt(routeRec.at);
      var meta = classicMetaForRoute(routeRec);
      var result = routeRec.result || {};
      var displayName = meta.name || '经典棋局（题目已不在题库）';
      items.push({
        kind: 'classic', kindLabel: '经典', index: index, gid: routeRec.gid || '',
        at: at, size: routeRec.size, outcome: reviewOutcome(result.outcome),
        moves: reviewMoveCount(routeRec, routeRec.moves),
        noteCount: noteCountForGame(routeRec.gid || ''),
        classicId: routeRec.classicId, classicName: displayName, category: meta.category,
        brief: meta.brief, isTemplate: meta.isTemplate,
        archived: routeRec.archived === true, memo: memoText(routeRec),
        title: displayName + ' · ' + (routeRec.size || '?') + ' 路',
        timeText: at ? fmtDateTime(at) : '时间未知',
        summary: gameScoreSummary(routeRec, true),
        canReview: Array.isArray(routeRec.moves),
        rec: routeRec
      });
    });
    return items;
  }

  function reviewStableCompare(a, b) {
    if (a.kind !== b.kind) return a.kind === 'game' ? -1 : 1;
    return a.index - b.index;
  }

  function sortReviewItems(items, sort) {
    var list = items.slice();
    list.sort(function (a, b) {
      var av = a.at || 0, bv = b.at || 0;
      if (sort === 'time-asc') {
        if (!av || !bv) return av ? -1 : (bv ? 1 : reviewStableCompare(a, b));
        if (av !== bv) return av - bv;
        return reviewStableCompare(a, b);
      }
      if (sort === 'notes-desc' && a.noteCount !== b.noteCount) return b.noteCount - a.noteCount;
      if (sort === 'moves-desc' && a.moves !== b.moves) return b.moves - a.moves;
      if (!av || !bv) {
        if (av !== bv) return av ? -1 : 1;
        return reviewStableCompare(a, b);
      }
      if (av !== bv) return bv - av;
      return reviewStableCompare(a, b);
    });
    return list;
  }

  function filterReviewItems(items, f) {
    var now = Date.now();
    var dayMs = 7 * 24 * 60 * 60 * 1000;
    if (f.time === '30d') dayMs = 30 * 24 * 60 * 60 * 1000;
    var wantArchived = f.archive === 'archived';
    var query = reviewSearchQuery.trim().toLowerCase();
    return items.filter(function (it) {
      if (!!it.archived !== wantArchived) return false;
      if (f.type !== 'all' && it.kind !== f.type) return false;
      if (f.classicId !== 'all' && it.classicId !== f.classicId) return false;
      if (f.size !== 'all' && String(it.size) !== String(f.size)) return false;
      if (f.result !== 'all' && it.outcome !== f.result) return false;
      if (f.category !== 'all' && (!it.category || it.category !== f.category)) return false;
      if (f.notes === 'has' && it.noteCount <= 0) return false;
      if (f.notes === 'none' && it.noteCount !== 0) return false;
      if (f.notes === '1-3' && (it.noteCount < 1 || it.noteCount > 3)) return false;
      if (f.notes === '4plus' && it.noteCount < 4) return false;
      if (f.time !== 'all' && (!it.at || it.at < now - dayMs)) return false;
      if (query) {
        var hay = [it.title, it.summary, it.memo, it.classicName, it.kindLabel].join(' ').toLowerCase();
        if (hay.indexOf(query) < 0) return false;
      }
      return true;
    });
  }

  function activeReviewFilterKeys(f) {
    return ['type', 'classicId', 'size', 'result', 'category', 'notes', 'time']
      .filter(function (k) { return f[k] !== 'all'; });
  }

  var REVIEW_FILTER_LABELS = {
    type: { all: '全部类型', game: '对局', classic: '经典' },
    result: { all: '全部胜负', win: '胜', loss: '负', draw: '和' },
    notes: { all: '全部笔记', has: '有笔记', none: '无笔记', '1-3': '1–3 条', '4plus': '4 条及以上' },
    time: { all: '全部时间', '7d': '最近 7 天', '30d': '最近 30 天' },
    archive: { active: '未归档', archived: '已归档' }
  };

  function reviewFilterTagLabel(key, value, items) {
    if (key === 'classicId') {
      var match = items.filter(function (it) { return it.classicId === value; })[0];
      return '棋局：' + (match ? match.classicName : value);
    }
    if (key === 'size') return value + ' 路';
    if (key === 'category') return '分类：' + value;
    var group = REVIEW_FILTER_LABELS[key];
    return group ? (key === 'type' ? '类型：' + group[value] : group[value]) : value;
  }

  function reviewRecordRowHtml(it, opts) {
    opts = opts || {};
    var selecting = opts.selecting === true;
    var selected = opts.selected === true;
    var archivedView = opts.archived === true;
    var openAct = it.kind === 'game' ? 'record-open' : 'classic-route';
    var rowAct = selecting ? 'review-select-row' : openAct;
    var outcomeLabel = it.outcome === 'win' ? '胜' : (it.outcome === 'loss' ? '负' : '和');
    var noteTag = it.noteCount ? '<span class="rec-notes">记录 ' + it.noteCount + '</span>' : '';
    var controlTag = it.kind === 'game' && it.whiteControl === 'human'
      ? '<span class="rec-badge human">真人执白</span>' : '';
    var memoHtml = it.memo ? '<span class="rec-memo">' + esc(it.memo) + '</span>' : '';
    var check = selecting ? '<span class="rec-check' + (selected ? ' on' : '') + '" aria-hidden="true">✓</span>' : '';
    var side;
    if (selecting) {
      side = '';
    } else if (archivedView) {
      side = '<span class="rec-restore" role="button" data-act="review-restore" data-gid="' + esc(it.gid) + '">恢复</span>';
    } else {
      side = '<span class="rec-memo-btn" role="button" data-act="review-memo-edit" data-gid="' + esc(it.gid) + '">✎</span>';
    }
    return '<button class="record-row review-record-row' + (it.canReview ? '' : ' disabled') + (selected ? ' selected' : '') + '"' +
      ' data-act="' + rowAct + '" data-kind="' + it.kind + '" data-index="' + it.index + '"' +
      ' data-gid="' + esc(it.gid) + '" data-at="' + (it.at || 0) + '" data-moves="' + it.moves + '">' +
      check +
      '<span class="rec-main">' +
      '<span class="rec-title-row"><span class="rec-kind ' + it.kind + '">' + it.kindLabel + '</span>' +
      '<span class="rec-badge ' + it.outcome + '">' + outcomeLabel + '</span>' + controlTag +
      '<b>' + esc(it.title) + '</b>' + noteTag + '</span>' +
      '<small>' + esc(it.timeText) + ' · ' + it.moves + ' 手 · ' + esc(it.summary) + '</small>' + memoHtml +
      '</span>' + side + '</button>';
  }

  function reviewFilterOptionsHtml(key, options, value) {
    return options.map(function (o) {
      var ov = String(o.value);
      return '<button class="chip review-filter-chip' + (String(value) === ov ? ' on' : '') + '"' +
        ' data-act="review-filter-option" data-key="' + key + '" data-value="' + esc(ov) + '">' +
        esc(o.label) + '</button>';
    }).join('');
  }

  function reviewFilterGroupHtml(title, body) {
    return '<div class="review-filter-group"><h3>' + title + '</h3><div class="chip-row review-filter-options">' +
      body + '</div></div>';
  }

  function reviewFilterSheetHtml(items) {
    var f = reviewFilterDraft;
    var classicIds = [];
    var classicOptions = [{ value: 'all', label: '全部棋局' }];
    var sizes = [];
    items.forEach(function (it) {
      if (it.classicId && classicIds.indexOf(it.classicId) < 0) {
        classicIds.push(it.classicId);
        classicOptions.push({ value: it.classicId, label: it.classicName });
      }
      var sv = String(it.size);
      if (it.size && sizes.indexOf(sv) < 0) sizes.push(sv);
    });
    sizes.sort(function (a, b) { return Number(a) - Number(b); });
    var sizeOptions = [{ value: 'all', label: '全部路数' }].concat(sizes.map(function (s) {
      return { value: s, label: s + ' 路' };
    }));
    var categories = (typeof Classic !== 'undefined' && Classic.CLASSIC_CATEGORIES)
      ? Classic.CLASSIC_CATEGORIES : [];
    var categoryOptions = [{ value: 'all', label: '全部分类' }].concat(categories.map(function (c) {
      return { value: c, label: c };
    }));
    return '<div class="sheet review-filter-sheet">' +
      '<h2>筛选与排序</h2>' +
      reviewFilterGroupHtml('类型', reviewFilterOptionsHtml('type', [
        { value: 'all', label: '全部' }, { value: 'game', label: '对局' }, { value: 'classic', label: '经典' }
      ], f.type)) +
      reviewFilterGroupHtml('经典棋局', reviewFilterOptionsHtml('classicId', classicOptions, f.classicId)) +
      reviewFilterGroupHtml('路数', reviewFilterOptionsHtml('size', sizeOptions, f.size)) +
      reviewFilterGroupHtml('胜负', reviewFilterOptionsHtml('result', [
        { value: 'all', label: '全部' }, { value: 'win', label: '胜' },
        { value: 'loss', label: '负' }, { value: 'draw', label: '和' }
      ], f.result)) +
      reviewFilterGroupHtml('经典分类', reviewFilterOptionsHtml('category', categoryOptions, f.category)) +
      reviewFilterGroupHtml('笔记条数', reviewFilterOptionsHtml('notes', [
        { value: 'all', label: '全部' }, { value: 'has', label: '有笔记' },
        { value: 'none', label: '无笔记' }, { value: '1-3', label: '1–3 条' },
        { value: '4plus', label: '4 条及以上' }
      ], f.notes)) +
      reviewFilterGroupHtml('结束时间', reviewFilterOptionsHtml('time', [
        { value: 'all', label: '全部' }, { value: '7d', label: '最近 7 天' },
        { value: '30d', label: '最近 30 天' }
      ], f.time)) +
      reviewFilterGroupHtml('排序', reviewFilterOptionsHtml('sort', [
        { value: 'time-desc', label: '时间从新到旧' }, { value: 'time-asc', label: '时间从旧到新' },
        { value: 'notes-desc', label: '笔记从多到少' }, { value: 'moves-desc', label: '手数从多到少' }
      ], f.sort)) +
      '<div class="sheet-actions review-filter-actions">' +
      '<button class="btn primary block" data-act="review-filter-apply">应用筛选</button>' +
      '<button class="btn ghost block" data-act="review-filter-reset">重置全部</button>' +
      '<button class="btn ghost block" data-act="review-filter-cancel">取消</button>' +
      '</div></div>';
  }

  function openReviewFilterSheet() {
    reviewFilterDraft = Object.assign({}, reviewFilters);
    reviewFilterOpen = true;
    showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
  }

  function maybePromptReviewCleanup() {
    if (reviewPromptShown || reviewState.active) return;
    var count = countUnreviewableRecords(gameStore.records);
    if (count <= 0) { reviewPromptShown = true; return; }
    reviewPromptShown = true;
    showDialog(
      '<div class="sheet">' +
      '<h2>清理无法复盘的老记录？</h2>' +
      '<p>发现 ' + count + ' 条没有棋谱的老对局记录，无法逐手复盘。删除后不可恢复；这些记录上的复盘笔记会保留。</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn danger block" data-act="review-purge-invalid-yes">删除这 ' + count + ' 条</button>' +
      '<button class="btn ghost block" data-act="review-purge-invalid-no">暂不删除</button>' +
      '</div></div>'
    );
  }

  function purgeUnreviewableRecords() {
    var before = gameStore.records.length;
    gameStore.records = gameStore.records.filter(function (r) { return r.archived === true || hasReviewableLine(r); });
    var removed = before - gameStore.records.length;
    if (removed > 0) {
      armEmptyPushAfterCleanup(removed);
      saveGameStore();
    }
    closeDialog();
    render();
    if (removed > 0) toast('已删除 ' + removed + ' 条无棋谱记录');
  }

  function viewReviewHub(archivedViewParam) {
    var archivedView = archivedViewParam === true;
    if (archivedView) exitReviewArchiveMode();
    var allItems = buildReviewItems();
    var viewFilter = Object.assign({}, reviewFilters, { archive: archivedView ? 'archived' : 'active' });
    var filtered = sortReviewItems(filterReviewItems(allItems, viewFilter), reviewFilters.sort);
    reviewHubItems = filtered;
    var activeKeys = activeReviewFilterKeys(reviewFilters);
    var activeCount = activeKeys.length;
    var tags = activeKeys.map(function (key) {
      return '<button class="review-filter-tag" data-act="review-filter-remove" data-key="' + key + '">' +
        esc(reviewFilterTagLabel(key, reviewFilters[key], allItems)) + '<span aria-hidden="true">×</span></button>';
    }).join('');
    var openCount = 0, archivedCount = 0;
    allItems.forEach(function (it) { if (it.archived) archivedCount++; else openCount++; });
    var typeCounts = { all: filtered.length, game: 0, classic: 0 };
    filtered.forEach(function (it) { typeCounts[it.kind]++; });
    var typeChips = ['all', 'game', 'classic'].map(function (type) {
      var label = type === 'all' ? '全部' : (type === 'game' ? '对局' : '经典');
      return '<button class="chip review-type-chip' + (reviewFilters.type === type ? ' on' : '') +
        '" data-act="review-type" data-type="' + type + '">' + label + ' · ' + typeCounts[type] + '</button>';
    }).join('');
    var entryButton;
    if (archivedView) {
      entryButton = '<button class="btn ghost review-mode-button" data-act="tab-me">返回我的</button>';
    } else if (reviewArchiveMode) {
      entryButton = '<button class="btn ghost review-mode-button" data-act="review-archive-mode-cancel">取消</button>';
    } else {
      entryButton = '<button class="btn ghost review-mode-button" data-act="review-archive-mode">归档</button>';
    }

    var listHtml;
    if (!allItems.length) {
      listHtml = '<div class="note-card review-empty"><h3>还没有对局或经典尝试</h3>' +
        '<p>去对局下一盘，或到经典棋局试一试，结束后就能在这里逐手复盘。</p>' +
        '<div class="review-empty-actions"><button class="btn primary" data-act="tab-game">去对局</button>' +
        '<button class="btn ghost" data-act="tab-classic">去经典</button></div></div>';
    } else if (!filtered.length) {
      listHtml = '<div class="note-card review-empty"><h3>' + (archivedView ? '归档记录为空' : '没有符合条件的复盘记录') + '</h3>' +
        '<p>试试放宽类型、时间或笔记条数条件。</p>' +
        '<button class="btn primary" data-act="review-filter-reset-empty">重置筛选</button></div>';
    } else {
      listHtml = '<div class="record-list review-record-list">' + filtered.map(function (it) {
        return reviewRecordRowHtml(it, {
          archived: archivedView,
          selecting: reviewArchiveMode && !archivedView,
          selected: isReviewSelected(it.gid)
        });
      }).join('');
    }

    var selectedCount = 0;
    filtered.forEach(function (it) { if (isReviewSelected(it.gid)) selectedCount++; });
    var allSelected = filtered.length > 0 && selectedCount === filtered.length;
    var selectActions = (!archivedView && reviewArchiveMode) ?
      '<div class="review-select-actions">' +
      '<button class="btn ghost" data-act="review-select-all">' + (allSelected ? '取消全选' : '全选') + '</button>' +
      '<button class="btn ghost" data-act="review-export-sgf-selected"' + (selectedCount ? '' : ' disabled') + '>导出 SGF（' + selectedCount + '）</button>' +
      '<button class="btn primary" data-act="review-archive-selected"' + (selectedCount ? '' : ' disabled') + '>归档所选（' + selectedCount + '）</button>' +
      '</div>' : '';

    return '' +
      '<div class="screen has-tabbar review-hub-screen">' +
      '<div class="topbar"><div class="topbar-title">' + (archivedView ? '归档' : '复盘') + '</div>' +
      '<div class="topbar-sub">共 ' + filtered.length + ' 局' +
      (filtered.length !== allItems.length ? ' · 全部 ' + allItems.length + ' 局' : '') + '</div></div>' +
      '<div class="review-toolbar">' +
      '<input class="review-search" type="search" placeholder="搜索标题、备注、比分" value="' + esc(reviewSearchQuery) + '">' +
      '<button class="btn ghost review-filter-button" data-act="review-filter-open">' +
      '筛选' + (activeCount ? '<span class="review-filter-count">' + activeCount + '</span>' : '') + '</button>' +
      '</div>' +
      '<div class="chip-row review-type-row">' + typeChips + entryButton + '</div>' +
      (tags ? '<div class="review-active-filters">' + tags + '</div>' : '') +
      listHtml + selectActions +
      '<p class="fade-note">复盘记录保存在本机；删除无棋谱老记录不会删除对应笔记。</p>' +
      '</div>';
  }

  function reviewStoneHtml(entry) {
    var alt = reviewState.alt;
    var board = alt ? alt.boardAfter : (entry ? entry.boardAfter : Go.createBoard(reviewState.size));
    var st = collectStones(board);
    var last = alt ? alt.move : (entry && entry.move ? entry.move : null);
    var kp = alt && alt.note && alt.note.keyPoint ? alt.note.keyPoint : reviewState.keyPoint;
    return boardHTML({
      size: reviewState.size,
      black: st.black,
      white: st.white,
      lastMove: last,
      targets: kp ? [kp] : [],
      play: false,
      animate: false
    });
  }

  /* 单条记录行 HTML（本手区与全盘区共用） */
  function reviewNoteRowHtml(n) {
    var label = n.kind === 'move' ? ('第 ' + n.moveNo + ' 手') : '整盘';
    var baseMoveNo = reviewState.startMoveNo || 1;
    var maxMoveNo = baseMoveNo + reviewState.timeline.length - 1;
    var jump = n.kind === 'move' && n.moveNo >= baseMoveNo && n.moveNo <= maxMoveNo
      ? ' data-act="review-note-jump" data-move="' + n.moveNo + '"'
      : '';
    return '<div class="rv-note">' +
      '<button class="rv-note-main"' + (jump || ' data-act="review-note-none"') + '>' +
      '<span class="rv-note-head"><span class="rv-note-tag' + (n.kind === 'move' ? ' move' : '') + '">' + label + '</span>' +
      '<time>' + fmtDateTime(n.at) + '</time></span>' +
      '<span class="rv-note-text">' + esc(n.text) + '</span>' +
      '</button>' +
      '<button class="rv-note-edit" data-act="review-note-edit" data-id="' + esc(n.id) + '" title="编辑这条记录" aria-label="编辑这条记录">编辑</button>' +
      '<button class="rv-note-del" data-act="review-note-del" data-id="' + esc(n.id) + '" aria-label="删除这条记录">删除</button>' +
      '</div>';
  }

  /* 当前手数的记录：导航按钮下方，无外框，左竖线标记 */
  function reviewMoveNotesHtml() {
    var rs = reviewState;
    var moveNo = (rs.startMoveNo || 1) + rs.index;
    var list = notesForGame(rs.gid).filter(function (n) {
      return n.kind === 'move' && n.moveNo === moveNo;
    });
    if (!list.length) return '';
    list.sort(function (a, b) { return a.at - b.at; });
    var rows = list.map(reviewNoteRowHtml).join('');
    return '<div class="rv-move-notes">' +
      '<div class="section-title"><h2>第 ' + moveNo + ' 手 · 我的记录</h2><span>共 ' + list.length + ' 条</span></div>' +
      rows +
      '</div>';
  }

  /* 全盘记录：整盘 + 其他手数，分隔线隔开；点单手条跳到那一手 */
  function reviewAllNotesHtml() {
    var rs = reviewState;
    var moveNo = (rs.startMoveNo || 1) + rs.index;
    var list = notesForGame(rs.gid).filter(function (n) {
      return !(n.kind === 'move' && n.moveNo === moveNo);
    });
    if (!list.length) return '';
    var sorted = list.slice().sort(function (a, b) {
      if (a.kind !== b.kind) return a.kind === 'game' ? -1 : 1;
      if (a.kind === 'move' && a.moveNo !== b.moveNo) return a.moveNo - b.moveNo;
      return a.at - b.at;
    });
    var rows = sorted.map(reviewNoteRowHtml).join('');
    return '<div class="rv-notes rv-notes-all">' +
      '<div class="section-title"><h2>全盘记录</h2><span>点条目跳到那一手</span></div>' +
      rows +
      '</div>';
  }

  /* 空态：本手区与全盘区都无记录时显示 */
  function reviewNotesEmptyHtml() {
    return '<div class="rv-notes">' +
      '<div class="section-title"><h2>我的记录</h2><span>还没有记录</span></div>' +
      '<p class="rv-notes-empty">复盘时随时写下想法：可记整盘，也可记当前这一手，能反复追加。</p>' +
      '</div>';
  }

  function viewReview() {
    var rs = reviewState;
    var total = rs.timeline.length;
    var entry = total ? rs.timeline[rs.index] : null;
    var baseMoveNo = rs.startMoveNo || 1;
    var currentMoveNo = baseMoveNo + rs.index;
    var pills = '';
    for (var i = 0; i < total; i++) {
      var pillMoveNo = rs.timeline[i].moveNo || (baseMoveNo + i);
      pills += '<button class="rv-pill' + (i === rs.index ? ' on' : '') +
        (rs.timeline[i].illegal ? ' bad' : '') + '" data-act="review-goto" data-i="' + i + '">' + pillMoveNo + '</button>';
    }
    if (!pills) pills = '<span class="rv-empty">还没有落子</span>';
    /* 先算当前手诊断结果：诊断就绪时只显示诊断卡，不重复显示单手笔记 */
    var diagResult = null;
    if (entry && !entry.illegal && entry.move && reviewState.diagnose) {
      var ditems0 = reviewState.diagnose.items || [];
      for (var di0 = 0; di0 < ditems0.length; di0++) {
        if (ditems0[di0].moveNo === currentMoveNo) { diagResult = ditems0[di0].result; break; }
      }
    }
    var noteHtml;
    if (diagResult) {
      noteHtml = '';
    } else if (entry && entry.illegal) {
      noteHtml = '<div class="note-card">这一手当时没能落子。</div>';
    } else if (entry && entry.note) {
      var n = entry.note;
      var cls = n.tone === 'bad' ? 'bad' : (n.tone === 'good' ? 'good' : '');
      noteHtml = '<div class="coach-card rv-hint ' + cls + '">' +
        '<div class="coach-head">第 ' + currentMoveNo + ' 手 · ' + (entry.color === BLACK ? '黑' : '白') + ' · ' + (entry.actor === 'user' ? '你下的' : '电脑下的') + '</div>' +
        '<div class="coach-line">' + esc(n.headline) + '</div>' +
        '<div class="coach-detail">' + esc(n.detail) + '</div>' +
        (n.keyPoint ? '<button class="btn ghost coach-key" data-act="review-key">看要点</button>' : '') +
        '</div>';
    } else {
      noteHtml = '<div class="note-card">这一手没有特别要讲的，可以继续翻看。</div>';
    }
    var canAlt = !!(entry && entry.boardBefore && entry.move && !entry.illegal);
    var canRestart = !!(entry && !entry.illegal);
    var altHtml = '';
    if (rs.alt) {
      var an = rs.alt.note;
      altHtml = '<div class="coach-card good rv-hint alt">' +
        '<div class="coach-head">换一手 · 第 ' + currentMoveNo + ' 手改下</div>' +
        '<div class="coach-line">' + (an ? esc(an.headline) : '换一条下法试试') + '</div>' +
        '<div class="coach-detail">' + (an ? esc(an.detail) : '电脑在同样局面给出的另一手，对比结果。') + '</div>' +
        '</div>';
    }
    /* 按手诊断结果：当前手有诊断结果则展示，未算完显示「分析中…」占位 */
    var diagHtml = '';
    if (diagResult) {
      var dcls = (diagResult.verdict === 'mistake' || diagResult.verdict === 'slow' || diagResult.verdict === 'blunder') ? 'bad' : (diagResult.verdict === 'good' ? 'good' : '');
      diagHtml = '<div class="coach-card rv-hint ' + dcls + ' diag-card">' +
        '<div class="coach-head">诊断 · 第 ' + currentMoveNo + ' 手</div>' +
        '<div class="coach-line">' + esc(diagResult.reason) + '</div>' +
        (diagResult.fix ? '<div class="coach-detail">建议改在' + Coach.coordName(rs.size, Array.isArray(diagResult.fix) ? diagResult.fix[0] : diagResult.fix.x, Array.isArray(diagResult.fix) ? diagResult.fix[1] : diagResult.fix.y) + '。</div>' : '') +
        '</div>';
    } else if (reviewState.diagnose && reviewState.diagnose.analyzing && entry && !entry.illegal && entry.move) {
      diagHtml = '<div class="coach-card rv-hint diag-card analyzing">' +
        '<div class="coach-head">诊断 · 第 ' + currentMoveNo + ' 手</div>' +
        '<div class="coach-line rs-analyzing">正在分析这一手与周围的走法，稍后给出评价。</div>' +
        '</div>';
    }
    var sum = rs.summary;
    function rsBlock(label, items, cls) {
      if (!items || !items.length) return '';
      /* F7：条目带 coords 时渲染「第 N 手（坐标）」；超 60 字截断省略 */
      var txt = items.map(function (p) {
        var head = '第 ' + p.moveNo + ' 手';
        if (p.coords && Coach && Coach.coordName) {
          head += '（' + Coach.coordName(reviewState.size, p.coords[0], p.coords[1]) + '）';
        }
        return head + ' ' + (p.text || '');
      }).join('；');
      if (txt.length > 60) txt = txt.slice(0, 60) + '…';
      return '<div class="rs-block ' + cls + '"><span class="rs-tag">' + esc(label) + '</span>' + esc(txt) + '</div>';
    }
    var analyzing = !reviewState.diagnose || reviewState.diagnose.analyzing;
    /* 模式归类块：按规则模式聚类的失分主题 */
    var patternHtml = '';
    if (sum && sum.themes && sum.themes.length) {
      var th = sum.themes.map(function (p) {
        return '<span class="rs-tag">' + esc(p.label) + '</span>' + esc(p.count);
      }).join(' ');
      patternHtml = '<div class="rs-block pattern"><span class="rs-tag">模式归类</span>' + esc(th) + '</div>';
    }
    /* 诊断定位块：主要失分点，带实际坐标与推荐坐标 */
    var trenderHtml = '';
    if (sum && sum.topLosses && sum.topLosses.length) {
      var tl = sum.topLosses.map(function (p) {
        var rec = '';
        if (p.recommended && typeof Coach === 'object' && Coach.coordName) {
          rec = '建议改在' + Coach.coordName(reviewState.size, p.recommended.x, p.recommended.y);
        }
        return '<div class="rs-tag">第 ' + p.moveNo + ' 手' + (p.pattern ? ' · ' + Coach.patternLabel(p.pattern) : '') + '</div>' +
          esc(p.text) + (rec ? ' <span class="rs-tag rec">' + rec + '</span>' : '');
      }).join('');
      trenderHtml = '<div class="rs-block trender">' + tl + '</div>';
    }
    var analyzingHtml = analyzing
      ? '<div class="rs-block analyzing"><span class="rs-tag">诊断中…</span><span class="rs-analyzing">正在分析本手与周围走法，稍后给出评价。</span></div>'
      : '';
    var sumHtml = sum
      ? '<div class="review-summary">' +
        '<div class="rs-line">' + esc(sum.overall) + '</div>' +
        '<div class="rs-advice">' + esc(sum.advice) + '</div>' +
        (sum.nextStep ? '<div class="rs-block nextstep"><span class="rs-tag">下一步</span>' + esc(sum.nextStep) + '</div>' : '') +
        rsBlock('你的亮点', sum.highlights, 'good') +
        rsBlock('你的问题', sum.mistakes, 'bad') +
        rsBlock('电脑的好棋', sum.aiGood, 'ai') +
        patternHtml +
        trenderHtml +
        analyzingHtml +
        '</div>'
      : '';
    var scoreButtonHtml = reviewScoreButtonHtml();
    var reviewMeta = (reviewState.record && reviewState.record.classicMeta) || (game && game.classicMeta) || null;
    var reviewNamePill = reviewMeta && reviewMeta.name ? '<span class="pill">' + esc(reviewMeta.name) + '</span>' : '';
    var moveNotesHtml = reviewMoveNotesHtml();
    var allNotesHtml = reviewAllNotesHtml();
    var notesEmptyHtml = (!moveNotesHtml && !allNotesHtml) ? reviewNotesEmptyHtml() : '';
    return '' +
      '<div class="screen has-tabbar review-screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="review-close" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">复盘</div>' +
      reviewNamePill +
      '<span class="pill">' + (baseMoveNo > 1 ? '第 ' + baseMoveNo + '–' + (baseMoveNo + total - 1) + ' 手' : '共 ' + total + ' 手') + '</span>' +
      scoreButtonHtml +
      '</div>' +
      '<div class="board-wrap review-board">' + reviewStoneHtml(entry) + '</div>' +
      '<div class="rv-timeline">' + pills + '</div>' +
      '<div class="review-nav">' +
      '<button class="btn ghost" data-act="review-prev"' + (rs.index <= 0 ? ' disabled' : '') + '>上一手</button>' +
      '<button class="btn ghost" data-act="review-note-game">记整盘</button>' +
      '<button class="btn ghost" data-act="review-note-move"' + (entry ? '' : ' disabled') + '>记 ' + currentMoveNo + ' 手</button>' +
      '<button class="btn ghost" data-act="review-restart"' + (canRestart ? '' : ' disabled') + '>从第 ' + currentMoveNo + ' 手重开</button>' +
      '<button class="btn ghost" data-act="review-next"' + (rs.index >= total - 1 ? ' disabled' : '') + '>下一手</button>' +
      (game && !game.over ? '<button class="btn ghost" data-act="review-close">返回实战</button>' : '') +
      '</div>' +
      moveNotesHtml +
      noteHtml +
      (canAlt ? '<div class="review-actions"><button class="btn ghost block" data-act="review-alt">如果换一手（看别的下法）</button></div>' : '') +
      altHtml +
      diagHtml +
      sumHtml +
      allNotesHtml +
      notesEmptyHtml +
      '</div>';
  }

  function handleGameTap(e) {
    if (!game || game.over) return;
    var asking = coachState.ask && coachAskTarget(currentCoachNote());
    /* 真人执白：白棋回合也允许手动落子；普通对局与经典对局共用此开关 */
    var whiteHuman = game.whiteControl === 'human';
    if (!asking) {
      if (game.thinking) { toast('等电脑应一手'); return; }
      if (game.turn !== BLACK && !(whiteHuman && game.turn === WHITE)) return;
    }
    var b = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (!b) return;
    var rect = b.getBoundingClientRect();
    var size = game.size;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    if (asking) { coachGuess(hit.x, hit.y); return; }
    var color = (whiteHuman && game.turn === WHITE) ? WHITE : BLACK;
    gameApplyMove(hit.x, hit.y, color);
  }

  function coachGuess(x, y) {
    var kp = coachAskTarget(currentCoachNote());
    if (!kp) { coachState.ask = false; renderCoachPanel(); return; }
    coachState.ask = false;
    coachState.open = true;
    if (kp[0] === x && kp[1] === y) {
      toast('好眼力，就是这里！');
    } else {
      toast('你点的是别处，看看老师为什么推荐 ●');
    }
    renderCoachPanel();
    showKeyPoint(kp);
  }

  function viewGame() {
    if (!game || route.lobby || game.over) return viewGameLobby();
    var size = game.size;
    var v = gameViewAt(coachState.viewNo);
    var stones = collectStones(v.board);
    var meta = levelMeta(game.difficulty);
    return '' +
      '<div class="screen has-tabbar game-screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="game-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">对局 · ' + size + ' 路</div>' +
      '<span class="pill">' + esc(meta.name) + '</span>' +
      '</div>' +
      '<div class="game-players">' +
      '<div class="gp' + (v.turn === WHITE ? ' active' : '') + '">' +
      '<span class="gp-stone w"></span><div><b>' + (game.whiteControl === 'human' ? '真人' : '电脑') + '</b><small>白棋 · 提 <span id="game-cap-w">' + v.captures.w + '</span> 子</small></div></div>' +
      '<div class="gp' + (v.turn === BLACK ? ' active' : '') + '">' +
      '<span class="gp-stone b"></span><div><b>' + esc(state.name || '你') + '</b><small>黑棋 · 提 <span id="game-cap-b">' + v.captures.b + '</span> 子</small></div></div>' +
      '</div>' +
      '<div class="board-wrap" id="game-board-wrap"><div id="game-board-holder">' + gameBoardHtml({
        black: stones.black, white: stones.white, lastMove: v.lastMove, historical: v.historical
      }) + '</div></div>' +
      '<div class="score-bar" id="game-score-bar">' +
      '<div class="score-bar-track"><span class="score-fill b" id="score-bar-b"></span><span class="score-fill w" id="score-bar-w"></span></div>' +
      '<div class="score-label" id="game-score-label">形势估算中…</div>' +
      '</div>' +
      '<div class="coach-panel" id="coach-panel" hidden></div>' +
      '<div class="play-status"><span class="dot' + (v.turn === WHITE ? ' white-dot' : '') + '"></span><span id="game-status-text">' + gameStatusText(v) + '</span></div>' +
      '<div class="game-tools">' +
      '<button class="btn ghost" data-act="game-undo">悔棋</button>' +
      '<button class="btn ghost" data-act="game-pass">停一手</button>' +
      '<button class="btn ghost" data-act="game-resign">认输</button>' +
      '<button class="btn ghost" data-act="game-restart">重开</button>' +
      '<button class="btn ghost" data-act="game-review">复盘</button>' +
      '<button class="btn ghost" data-act="game-coach-log">提示</button>' +
      '<button class="btn ghost" data-act="game-white-control">' + (game.whiteControl === 'human' ? 'AI 执白' : '真人执白') + '</button>' +
      '</div>' +
      '<p class="fade-note">你执黑先行，点交叉点落子。' + (size >= 13 ? '棋盘较大，落子前可以放大屏幕。' : '') + '</p>' +
      '</div>';
  }

  function viewGameLobby() {
    var s = gameStore.settings;
    var lobbySizes = [9, 13, 19];
    var sizeChips = lobbySizes.map(function (n) {
      return '<button class="chip size' + (s.size === n ? ' on' : '') + '" data-act="game-pick-size" data-size="' + n + '">' +
        n + ' 路</button>';
    }).join('');

    var diffChips = GAME_LEVELS.map(function (l) {
      return '<button class="chip diff' + (s.difficulty === l.id ? ' on' : '') + '" data-act="game-pick-level" data-level="' + l.id + '">' +
        l.name + '</button>';
    }).join('');

    var resume = gameStore.current
      ? '<button class="btn jade block game-resume" data-act="game-resume">继续上一局（' + gameStore.current.size + ' 路）</button>'
      : '';

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar"><div class="topbar-title">对局</div>' +
      '<div class="topbar-sub">和电脑下一盘 · 对局记录统一移到「复盘」</div></div>' +
      '<div class="game-hero">' +
      '<h2>和电脑下一盘</h2>' +
      '<p>你执黑先行。电脑会像初学者一样思考：先吃子、再自救，慢慢围空。</p>' +
      resume +
      '</div>' +
      '<div class="section-title"><h2>棋盘大小</h2><span>从 9 路开始</span></div>' +
      '<div class="chip-row lobby-chip-row">' + sizeChips + '</div>' +
      '<div class="section-title"><h2>电脑水平</h2><span>五档可选</span></div>' +
      '<div class="chip-row lobby-level-row">' + diffChips + '</div>' +
      '<div class="section-title"><h2>教练提示</h2><span>每手都能问老师</span></div>' +
      '<div class="chip-row lobby-chip-row">' +
      '<button class="chip' + (s.coachMode !== 'manual' ? ' on' : '') + '" data-act="game-coach-mode" data-mode="auto">明棋</button>' +
      '<button class="chip' + (s.coachMode === 'manual' ? ' on' : '') + '" data-act="game-coach-mode" data-mode="manual">先想后看</button>' +
      '</div>' +
      '<div class="setting-list">' +
      '<div class="setting-row"><div><b>复盘语言</b><small>默认说人话，严格模式会直接点出败着</small></div>' +
      '<button class="chip' + (s.coachStrict ? ' on' : '') + '" data-act="coach-strict" data-v="' + (s.coachStrict ? 0 : 1) + '">' + (s.coachStrict ? '严格' : '宽松') + '</button></div>' +
      '<div class="setting-row"><div><b>自动全盘复盘</b><small>对局结束自动进入复盘</small></div>' +
      '<button class="chip' + (s.coachAutoReview ? ' on' : '') + '" data-act="coach-auto-review" data-v="' + (s.coachAutoReview ? 0 : 1) + '">' + (s.coachAutoReview ? '开' : '关') + '</button></div>' +
      '<div class="setting-row"><div><b>落子危险预警</b><small>送吃、被打吃等明显危险时提醒，可关闭</small></div>' +
      '<button class="chip' + (s.dangerWarning !== false ? ' on' : '') + '" data-act="danger-warning" data-v="' + (s.dangerWarning !== false ? 0 : 1) + '">' + (s.dangerWarning !== false ? '开' : '关') + '</button></div>' +
      '<div class="setting-row"><div><b>坐标落点提示</b><small>关闭后教练只给方向和思路，不直接标出落点</small></div>' +
      '<button class="chip' + (s.hintCoordHidden === false ? ' on' : '') + '" data-act="hint-coord" data-v="' + (s.hintCoordHidden === false ? 1 : 0) + '">' + (s.hintCoordHidden === false ? '开' : '关') + '</button></div>' +
      '</div>' +
      '<button class="btn primary block lobby-start" data-act="game-start">开始对局</button>' +
      '<p class="fade-note">对局记录和设置保存在本机，不影响学习进度；历史对局请在底部「复盘」查看。</p>' +
      '</div>';
  }

  function showGameResultDialog() {
    if (!game || !game.result) return;
    var r = game.result;
    var title, detail, medalCls = 'win-medal', medalTxt = ICONS.check;

    if (r.reason === 'resign') {
      title = '这盘认输了';
      medalCls += ' fail';
      medalTxt = '负';
      detail = '认输也记在战绩里。下一盘试着先保住自己的棋。';
    } else if (r.outcome === 'win') {
      title = '你赢了！';
      detail = '黑棋地盘 ' + r.black + '，白棋地盘 ' + r.white + '（白含贴目 ' + r.komi + '）。';
    } else if (r.outcome === 'loss') {
      title = '电脑赢下这盘';
      medalCls += ' fail';
      medalTxt = '负';
      detail = '黑棋地盘 ' + r.black + '，白棋地盘 ' + r.white + '（白含贴目 ' + r.komi + '）。看清被吃掉的地方，再来一局。';
    } else {
      title = '平局';
      detail = '黑棋地盘 ' + r.black + '，白棋地盘 ' + r.white + '。';
    }
    var breakdown = '';
    if (r.reason === 'score') {
      detail += '<br><span class="sub-tip">数子估算：活子 + 围空 + 中立空半数；死子结算时拿掉，不计入双方地盘。</span>';
      /* 明细：活子 / 围空 / 死子 / 贴目 */
      breakdown += '<div class="score-breakdown">' +
        '<div><span>活子</span><b>黑 ' + r.stones.b + ' · 白 ' + r.stones.w + '</b></div>' +
        '<div><span>围空</span><b>黑 ' + r.territory.b + ' · 白 ' + r.territory.w + '</b></div>' +
        '<div><span>死子（不计分）</span><b>黑 ' + r.dead.b + ' · 白 ' + r.dead.w + '</b></div>' +
        '<div><span>中立空（双方各半）</span><b>' + (typeof r.neutral === 'number' ? r.neutral + ' 处' : '—') + '</b></div>' +
        '<div><span>贴目（白）</span><b>白 + ' + r.komi + '</b></div>' +
        '</div>';
      /* 可选死子高亮：半透明显示被判死的棋子（估算） */
      var st = collectStones(game.board);
      breakdown += '<div class="result-board">' +
        boardHTML({ size: game.size, black: st.black, white: st.white, dead: game.deadSet || {} }) +
        '</div><p class="sub-tip center">半透明棋子为估算死子</p>';
    }

    showDialog(
      '<div class="sheet">' +
      '<div class="' + medalCls + '">' + medalTxt + '</div>' +
      '<h2>' + title + '</h2>' +
      '<p>' + detail + '</p>' +
      breakdown +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="game-again">再来一局</button>' +
      '<button class="btn ghost block" data-act="game-review">复盘这盘</button>' +
      '<button class="btn ghost block" data-act="game-lobby">换个棋盘</button>' +
      '</div>' +
      '</div>'
    );
  }

  global.notesForGame = notesForGame;
  global.noteCountForGame = noteCountForGame;
  global.findReviewRecord = findReviewRecord;
  global.setReviewRecordArchived = setReviewRecordArchived;
  global.setReviewRecordMemo = setReviewRecordMemo;
  global.setReviewSearchQuery = setReviewSearchQuery;
  global.setReviewSearchFocused = setReviewSearchFocused;
  global.restoreReviewSearchFocus = restoreReviewSearchFocus;
  global.openReviewMemoDialog = openReviewMemoDialog;
  global.addReviewNote = addReviewNote;
  global.deleteReviewNote = deleteReviewNote;
  global.findReviewNote = findReviewNote;
  global.editReviewNote = editReviewNote;
  global.getReviewTrash = getReviewTrash;
  global.saveReviewTrash = saveReviewTrash;
  global.putReviewNoteInTrash = putReviewNoteInTrash;
  global.reviewNoteIdsInTrash = reviewNoteIdsInTrash;
  global.restoreReviewNote = restoreReviewNote;
  global.deleteReviewNoteFromTrash = deleteReviewNoteFromTrash;
  global.showReviewTrashDialog = showReviewTrashDialog;
  global.openReviewNoteEditDialog = openReviewNoteEditDialog;
  global.openReviewNoteDialog = openReviewNoteDialog;
  global.openReviewScoreDialog = openReviewScoreDialog;

  /* 错题复习列表：按类型分组，每组关联同类练习关卡；纯展示，交互走 app.js 动作 */
  function viewMistakes() {
    var st = global.state || {};
    var all = Array.isArray(st.mistakes) ? st.mistakes : [];
    var list = all.filter(function (m) { return !m.solved; });
    var mastered = all.filter(function (m) { return m.solved; });
    var groups = (typeof ReviewBook !== 'undefined' && ReviewBook.groupMistakes)
      ? ReviewBook.groupMistakes(list) : [];

    function levelTitle(id) {
      var lv = (global.LEVEL_MAP || {})[id];
      return lv ? (lv.title || id) : id;
    }

    function itemHtml(m, g, masteredFlag) {
      var meta = [m.zone, m.moveNo ? ('第 ' + m.moveNo + ' 手') : ''].filter(Boolean).join(' · ');
      var action = masteredFlag
        ? '<button class="chip" data-act="mistakes-unmastered" data-id="' + esc(m.id) + '">移回待练</button>'
        : '<button class="chip" data-act="mistakes-mastered" data-id="' + esc(m.id) + '">标记已掌握</button>';
      return '<div class="mistake-item' + (masteredFlag ? ' mastered' : '') + '">' +
        '<div class="mistake-text">' + esc(m.text || (g && g.label) || '') + '</div>' +
        (meta ? '<small class="mistake-meta">' + esc(meta) + '</small>' : '') +
        '<div class="chip-row">' + action + '</div></div>';
    }

    var body;
    if (!groups.length && !mastered.length) {
      body = '<div class="mistakes-empty"><p>还没有记录错题。</p>' +
        '<small>对局复盘后，失分点会按类型分组放在这里，方便重练同类局面。</small></div>';
    } else {
      body = groups.map(function (g) {
        var ids = (typeof ReviewBook !== 'undefined' && ReviewBook.relatedLevelIds)
          ? ReviewBook.relatedLevelIds(g.key) : [];
        var levelBtns = ids.map(function (id) {
          return '<button class="chip" data-act="mistakes-replay" data-id="' + esc(id) + '">' + esc(levelTitle(id)) + '</button>';
        }).join('');
        var items = g.items.map(function (m) { return itemHtml(m, g, false); }).join('');
        return '<div class="mistake-group"><div class="mistake-head"><b>' + esc(g.label) + '</b><span>' + g.count + ' 条</span></div>' +
          items + (levelBtns ? '<div class="chip-row">' + levelBtns + '</div>' : '') + '</div>';
      }).join('');
      if (mastered.length) {
        var masteredItems = mastered.map(function (m) { return itemHtml(m, null, true); }).join('');
        body += '<div class="mistake-group mastered-group"><div class="mistake-head"><b>已掌握</b><span>' +
          mastered.length + ' 条</span></div>' + masteredItems + '</div>';
      }
    }

    var trendHtml = '';
    if (typeof MistakeTrend !== 'undefined' && list.length) {
      var trend = MistakeTrend.summarize(list, { batch: 10 });
      if (trend.recentTotal > 0) {
        var rows = trend.types.map(function (t) {
          var arrow = t.trend === 'down' ? '↓' : (t.trend === 'up' ? '↑' : '—');
          var prev = t.previous > 0 ? ' · 上批 ' + t.previous : '';
          var sevParts = [];
          if (t.clear) sevParts.push('明显失误 ' + t.clear);
          if (t.slow) sevParts.push('可改进 ' + t.slow);
          return '<div class="trend-row">' +
            '<span class="trend-label">' + esc(t.label) + '</span>' +
            '<span class="trend-count">' + arrow + ' 近期 ' + t.recent + prev + '</span>' +
            (sevParts.length ? '<span class="trend-sev">' + sevParts.map(esc).join(' · ') + '</span>' : '') +
            '</div>';
        }).join('');
        trendHtml = '<div class="mistake-trend">' +
          '<div class="trend-head">失误趋势<small>近期 ' + trend.recentTotal + ' 条 · 明显失误 ' + trend.clearTotal +
          ' · 可改进 ' + trend.slowTotal + '</small></div>' + rows + '</div>';
      }
    }

    return '<div class="screen has-tabbar">' +
      '<div class="topbar sticky"><button class="icon-btn" data-act="mistakes-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">错题复习</div><div class="topbar-sub">' + all.length + ' 条</div></div>' +
      '<div class="mistakes-list">' + trendHtml + body + '</div></div>';
  }
  global.viewMistakes = viewMistakes;

  global.startReview = startReview;
  global.closeReview = closeReview;
  global.restartReviewGameFromHere = restartReviewGameFromHere;
  global.reviewTimeAt = reviewTimeAt;
  global.reviewOutcome = reviewOutcome;
  global.reviewMoveCount = reviewMoveCount;
  global.gameScoreSummary = gameScoreSummary;
  global.classicNameForId = classicNameForId;
  global.classicMetaForRoute = classicMetaForRoute;
  global.buildReviewItems = buildReviewItems;
  global.reviewStableCompare = reviewStableCompare;
  global.sortReviewItems = sortReviewItems;
  global.filterReviewItems = filterReviewItems;
  global.activeReviewFilterKeys = activeReviewFilterKeys;
  global.reviewFilterTagLabel = reviewFilterTagLabel;
  global.reviewRecordRowHtml = reviewRecordRowHtml;
  global.reviewFilterOptionsHtml = reviewFilterOptionsHtml;
  global.reviewFilterGroupHtml = reviewFilterGroupHtml;
  global.reviewFilterSheetHtml = reviewFilterSheetHtml;
  global.openReviewFilterSheet = openReviewFilterSheet;
  global.maybePromptReviewCleanup = maybePromptReviewCleanup;
  global.purgeUnreviewableRecords = purgeUnreviewableRecords;
  global.viewReviewHub = viewReviewHub;
  global.enterReviewArchiveMode = enterReviewArchiveMode;
  global.exitReviewArchiveMode = exitReviewArchiveMode;
  global.toggleReviewSelected = toggleReviewSelected;
  global.setReviewSelectedGids = setReviewSelectedGids;
  global.archiveSelectedReviewRecords = archiveSelectedReviewRecords;
  global.getReviewHubItems = getReviewHubItems;
  global.getReviewSelectedGids = getReviewSelectedGids;
  global.selectedSgfCollection = selectedSgfCollection;
  global.reviewStoneHtml = reviewStoneHtml;
  global.reviewNoteRowHtml = reviewNoteRowHtml;
  global.reviewMoveNotesHtml = reviewMoveNotesHtml;
  global.reviewAllNotesHtml = reviewAllNotesHtml;
  global.reviewNotesEmptyHtml = reviewNotesEmptyHtml;
  global.viewReview = viewReview;
  global.handleGameTap = handleGameTap;
  global.coachGuess = coachGuess;
  global.viewGame = viewGame;
  global.viewGameLobby = viewGameLobby;
  global.showGameResultDialog = showGameResultDialog;
})(typeof window !== 'undefined' ? window : globalThis);
