/* 教练层：把引擎分析翻译成「人话讲稿」。
   一处生成，处处渲染：教学推演、对局实时提示、复盘共用同一套 CoachNote。 */
(function (global) {
  'use strict';

  var Go = global.Go;
  if (!Go) return;

  var BLACK = 1, WHITE = 2;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  function other(c) { return c === BLACK ? WHITE : BLACK; }
  function cname(c) { return c === BLACK ? '黑' : '白'; }

  /* 方位词：口里说方位，棋盘上同步高亮 */
  function zoneName(size, x, y) {
    var third = size / 3;
    var h = x < third ? '左' : (x >= size - third ? '右' : '中');
    var v = y < third ? '上' : (y >= size - third ? '下' : '中');
    if (h === '中' && v === '中') return '中腹';
    if (h === '中') return v + '边';
    if (v === '中') return h + '边';
    return h + v + '角';
  }

  /* 相邻且去重后的棋块 [{anchor, group}] */
  function adjacentGroups(board, x, y, color) {
    var out = [], seen = {};
    for (var d = 0; d < DIRS.length; d++) {
      var nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!Go.inBounds(board, nx, ny) || board[ny][nx] !== color) continue;
      var g = Go.groupAt(board, nx, ny);
      if (!g.stones.length) continue;
      var k = g.stones[0].join(',');
      if (seen[k]) continue;
      seen[k] = 1;
      out.push({ anchor: g.stones[0], group: g });
    }
    return out;
  }

  /**
   * 更严的真眼判定（只给讲稿用，不动 engine，避免影响死活与终局数子）。
   * engine 的 eyeAt 只看单点四邻，单颗子也会被算出「眼」；这里改为按空点连通区域判定：
   * 一个眼位区域的正交边界必须全是本色（或界外），对角按贴边 / 角放宽。
   */
  function countTrueEyes(board, group) {
    var color = group.color;
    if (!color) return [];
    var opp = other(color);
    var seen = {};
    var eyes = [];
    var libs = group.liberties || [];
    var i, j;
    for (i = 0; i < libs.length; i++) {
      var start = libs[i];
      var sk = start[0] + ',' + start[1];
      if (seen[sk]) continue;

      var region = [];
      var stack = [start];
      seen[sk] = true;
      while (stack.length) {
        var cur = stack.pop();
        region.push(cur);
        var ons = [[cur[0], cur[1] - 1], [cur[0] + 1, cur[1]], [cur[0], cur[1] + 1], [cur[0] - 1, cur[1]]];
        for (j = 0; j < 4; j++) {
          var nx = ons[j][0], ny = ons[j][1];
          if (!Go.inBounds(board, nx, ny) || board[ny][nx] !== 0) continue;
          var kk = nx + ',' + ny;
          if (seen[kk]) continue;
          seen[kk] = true;
          stack.push([nx, ny]);
        }
      }

      var oppDiag = 0, edge = false, corner = false, ok = true;
      for (j = 0; j < region.length; j++) {
        var p = region[j];
        var orth = [[p[0], p[1] - 1], [p[0] + 1, p[1]], [p[0], p[1] + 1], [p[0] - 1, p[1]]];
        for (var a = 0; a < 4; a++) {
          var ax = orth[a][0], ay = orth[a][1];
          if (!Go.inBounds(board, ax, ay)) { edge = true; continue; }
          var v = board[ay][ax];
          if (v !== 0 && v !== color) { ok = false; break; }
        }
        if (!ok) break;
        var diag = [[p[0] - 1, p[1] - 1], [p[0] + 1, p[1] - 1], [p[0] - 1, p[1] + 1], [p[0] + 1, p[1] + 1]];
        var outDiag = 0;
        for (var b = 0; b < 4; b++) {
          var dx = diag[b][0], dy = diag[b][1];
          if (!Go.inBounds(board, dx, dy)) { outDiag++; continue; }
          if (board[dy][dx] === opp) oppDiag++;
        }
        if (outDiag >= 2) corner = true;
      }
      if (!ok) continue;
      if (corner) { if (oppDiag === 0) eyes.push(start); }
      else if (edge) { if (oppDiag <= 1) eyes.push(start); }
      else if (oppDiag === 0) eyes.push(start);
    }
    return eyes;
  }

  /**
   * 单手解读：比较落子前后的提子、气数、连接、眼位变化，输出结构化事实。
   * @param {Array<Array<number>>} board 落子前棋盘
   * @param {number[]} move [x, y]
   * @param {number} color 落子方
   * @param {Object} [opts] { koPoint }
   * @returns {Object|null} 落子非法时返回 null
   */
  function classifyMove(board, move, color, opts) {
    opts = opts || {};
    var x = move[0], y = move[1];
    var res = Go.play(board, x, y, color, { koPoint: opts.koPoint || null });
    if (!res.ok) return null;

    var opp = other(color);
    var after = res.board;
    var selfBefore = adjacentGroups(board, x, y, color);
    var oppBefore = adjacentGroups(board, x, y, opp);

    var own = Go.groupAt(after, x, y);
    var ownLibs = own.liberties.length;
    var ownStones = own.stones.length;
    var ownEyes = countTrueEyes(after, own).length;

    var selfLibsBefore = null, joinedStones = 0, i;
    for (i = 0; i < selfBefore.length; i++) {
      var sg = selfBefore[i].group;
      if (selfLibsBefore === null || sg.liberties.length < selfLibsBefore) selfLibsBefore = sg.liberties.length;
      joinedStones += sg.stones.length;
    }

    var atariOpp = [];
    var oppLibsMin = null;
    var oppStonesThreat = 0;
    var brokeEye = 0;
    var seenOpp = {};
    for (i = 0; i < oppBefore.length; i++) {
      var anchor = oppBefore[i].anchor;
      var ok = anchor[0] + ',' + anchor[1];
      if (seenOpp[ok]) continue;
      seenOpp[ok] = 1;
      var ogAfter = Go.groupAt(after, anchor[0], anchor[1]);
      if (!ogAfter.color || ogAfter.color !== opp) continue;
      var beforeEyes = countTrueEyes(board, oppBefore[i].group).length;
      var afterEyes = countTrueEyes(after, ogAfter).length;
      if (afterEyes < beforeEyes) brokeEye += (beforeEyes - afterEyes);
      var libs = ogAfter.liberties.length;
      if (oppLibsMin === null || libs < oppLibsMin) oppLibsMin = libs;
      oppStonesThreat += ogAfter.stones.length;
      if (libs === 1) atariOpp.push({ stones: ogAfter.stones.length, libs: 1, lib: ogAfter.liberties[0] });
    }

    return {
      ok: true,
      x: x, y: y, color: color,
      captured: res.captured.length,
      ownLibs: ownLibs,
      ownStones: ownStones,
      ownEyes: ownEyes,
      selfLibsBefore: selfLibsBefore,
      joined: selfBefore.length,
      joinedStones: joinedStones,
      saved: selfLibsBefore === 1 && ownLibs >= 2,
      cut: oppBefore.length >= 2,
      atariOpp: atariOpp,
      oppLibsMin: oppLibsMin,
      oppStonesThreat: oppStonesThreat,
      brokeEye: brokeEye,
      zone: zoneName(board.length, x, y),
      boardAfter: after
    };
  }

  function mkNote(type, actor, moveNo) {
    return {
      type: type, moveNo: moveNo || 0, actor: actor || 'user',
      headline: '', detail: '', libs: null, status: 'unsettled',
      keyPoint: null, proof: [], markKind: 'ring', tone: 'neutral', at: null
    };
  }

  /* 四要素自检：对象 + 数字都要在；凑不齐宁可沉默，不可空讲 */
  function hasDigit(s) {
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 48 && c <= 57) return true;
    }
    return false;
  }

  function speak(note) {
    if (!note || !note.headline || !note.detail) return null;
    if (!hasDigit(note.headline + note.detail)) return null;
    return note;
  }

  /**
   * 生成单手讲稿（CoachNote）。返回 null 表示「没什么可讲」，调用方应保持沉默。
   */
  function buildMoveNote(board, move, color, opts) {
    opts = opts || {};
    var f = classifyMove(board, move, color, opts);
    if (!f) return null;
    var actor = opts.actor || (color === BLACK ? 'user' : 'ai');
    var who = cname(color), foe = cname(other(color));
    var note = mkNote('move', actor, opts.moveNo);
    note.at = [f.x, f.y];
    note.libs = f.ownLibs;

    if (f.captured > 0) {
      note.headline = who + '棋吃掉 ' + f.captured + ' 子';
      note.detail = '在' + f.zone + '提掉 ' + f.captured + ' 颗' + foe + '棋，自己这块现在有 ' + f.ownLibs + ' 口气。';
      note.tone = 'good';
      note.markKind = 'dot';
      note.keyPoint = [f.x, f.y];
      return speak(note);
    }

    if (f.atariOpp.length) {
      var a = f.atariOpp[0];
      note.headline = '打吃！' + foe + '棋只剩 1 口气';
      note.detail = f.zone + '这块' + foe + '棋有 ' + a.stones + ' 颗，只剩最后 1 口气，下 ● 就能提掉。';
      note.tone = 'good';
      note.keyPoint = a.lib;
      return speak(note);
    }

    if (f.ownLibs <= 1) {
      note.headline = '小心，这手自己只剩 1 口气';
      note.detail = '这块' + who + '棋（' + f.ownStones + ' 颗）落下去只剩 1 口气，对方随时能提，得赶紧找出路。';
      note.tone = 'bad';
      note.status = 'dead';
      return speak(note);
    }

    if (f.saved) {
      note.headline = '逃出来了，' + who + '棋缓过一口气';
      note.detail = '这块' + who + '棋原来只剩 1 口气，这手接上后变成 ' + f.ownLibs + ' 口气，暂时安全。';
      note.tone = 'good';
      return speak(note);
    }

    if (f.cut) {
      note.headline = '这手把' + foe + '棋切成两块';
      note.detail = f.zone + '这一手插在 ' + f.oppStonesThreat + ' 颗' + foe + '棋中间，把' + foe + '棋分成 2 块，互相照应不上。';
      note.tone = 'good';
      return speak(note);
    }

    if (f.brokeEye > 0) {
      note.headline = '点掉' + foe + '棋 ' + f.brokeEye + ' 只眼';
      note.detail = f.zone + '这块' + foe + '棋少了一只眼，被压到 ' + f.ownLibs + ' 口气，做活更难了。';
      note.tone = 'good';
      note.keyPoint = [f.x, f.y];
      return speak(note);
    }

    if (f.ownEyes >= 2) {
      note.headline = who + '棋做出两只眼';
      note.detail = '这块' + who + '棋（' + f.ownStones + ' 颗）围出 2 只真眼，已经活干净，谁也吃不掉。';
      note.tone = 'good';
      return speak(note);
    }

    if (f.ownEyes === 1 && f.ownStones >= 2) {
      note.headline = who + '棋围出一只眼';
      note.detail = '这块' + who + '棋有 ' + f.ownStones + ' 颗，围出 1 只真眼，再做出第二只就活了。';
      note.tone = 'good';
      return speak(note);
    }

    if (f.joined >= 2) {
      note.headline = '连成一片，气变多了';
      note.detail = f.joined + ' 块' + who + '棋接到一起，现在共 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。';
      note.tone = 'good';
      return speak(note);
    }

    if (f.joined === 1) {
      note.headline = who + '棋往' + f.zone + '长了一手';
      note.detail = '接上自己的棋后，这块' + who + '棋有 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。';
      return speak(note);
    }

    if (f.oppLibsMin !== null && f.oppLibsMin <= 2) {
      note.headline = '贴住' + foe + '棋，把它压到 ' + f.oppLibsMin + ' 口气';
      note.detail = f.zone + '这一手紧贴 ' + f.oppStonesThreat + ' 颗' + foe + '棋，对方只剩 ' + f.oppLibsMin + ' 口气。';
      note.tone = 'good';
      return speak(note);
    }

    return null;
  }

  /**
   * 局面点评：只在「有故事」时说话。
   * 与单手讲稿的区别：这条讲稿的 keyPoint 是「轮到学生下的下一手」，
   * 供「先想后看」考校用，所以 actor 固定标 'user'（问的是学生）。
   * @param {Array<Array<number>>} board 当前局面
   * @param {Object} [opts] { moveNo, komi, color(轮到谁, 默认黑), rec(推荐点, 可选), focus(经典局目标块, 可选) }
   *   focus：经典对弈传入 { type, color, anchors, state, fact }，讲稿聚焦目标块而非泛讲全盘；
   *   不传 focus 时行为与原全盘点评一致。
   */
  function buildSituationNote(board, opts) {
    opts = opts || {};
    var turn = opts.color == null ? BLACK : opts.color;
    var rec = opts.rec || null;

    /* 经典对弈：有目标块时聚焦目标块，不泛讲全盘 */
    if (opts.focus) {
      var note = buildFocusNote(board, opts.focus, turn, rec);
      if (note) return note;
    }

    var groups = Go.collectGroups(board);
    var atari = [], unsettled = [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var libs = g.liberties.length;
      if (libs === 1) atari.push(g);
      else if (libs >= 2 && libs <= 4 && countTrueEyes(board, g).length < 2) unsettled.push(g);
    }
    var note = mkNote('situation', 'user', opts.moveNo);

    /* 一口气的棋：能提就提（对方），不能提就救（自己） */
    if (atari.length) {
      atari.sort(function (p, q) { return q.stones.length - p.stones.length; });
      var a = atari[0];
      var z = zoneName(board.length, a.stones[0][0], a.stones[0][1]);
      var kp = a.liberties[0];
      if (a.color !== turn) {
        note.headline = cname(a.color) + '棋有一块只剩 1 口气';
        note.detail = z + '这块' + cname(a.color) + '棋（' + a.stones.length + ' 颗）只剩最后 1 口气，下 ● 就能提掉。';
        note.tone = 'good';
        note.libs = 1;
        note.keyPoint = kp;
        return speak(note);
      }
      note.headline = '你有一块棋只剩 1 口气，危险';
      note.detail = z + '你这块' + cname(a.color) + '棋（' + a.stones.length + ' 颗）只剩 1 口气，下 ● 把它接出来才安全。';
      note.tone = 'bad';
      note.status = 'dead';
      note.libs = 1;
      note.keyPoint = kp;
      return speak(note);
    }

    /* 气紧又没眼的棋：点出在哪一块、该走哪 */
    if (unsettled.length) {
      unsettled.sort(function (p, q) { return p.liberties.length - q.liberties.length; });
      var u = unsettled[0];
      var uz = zoneName(board.length, u.stones[0][0], u.stones[0][1]);
      var uLibs = u.liberties.length;
      if (u.color === turn) {
        note.headline = '你这块棋还没活稳';
        note.detail = uz + '你这块' + cname(u.color) + '棋（' + u.stones.length + ' 颗）只有 ' + uLibs + ' 口气、做不出两只眼，下 ● 先把手拉长。';
        note.tone = 'bad';
        note.libs = uLibs;
        note.keyPoint = pickNear(u.liberties, rec);
        return speak(note);
      }
      note.headline = cname(u.color) + '棋还没活稳';
      note.detail = uz + '这块' + cname(u.color) + '棋（' + u.stones.length + ' 颗）只有 ' + uLibs + ' 口气，下 ● 贴住它，让它做不出两只眼。';
      note.libs = uLibs;
      note.keyPoint = pickNear(u.liberties, rec);
      return speak(note);
    }

    /* 均势无事：可选形势。不每手都刷屏，隔几手报一次，或差距拉大时报 */
    if (opts.includeScore) {
      var sc = Go.estimateScore(board, opts.komi || 0);
      var diff = sc.black - sc.white;
      var no = opts.moveNo || 0;
      if (no % 5 !== 0 && Math.abs(diff) < 10) return null;
      note.headline = '局面平稳';
      note.detail = '盘面估算黑 ' + sc.black + ' 目、白 ' + sc.white + ' 目' +
        (diff > 0 ? '，黑领先 ' + diff + ' 目。' : (diff < 0 ? '，白领先 ' + (-diff) + ' 目。' : '，双方一样。'));
      note.keyPoint = rec;
      return speak(note);
    }

    return null;
  }

  /* 经典对弈目标块讲稿：聚焦目标块而非泛讲全盘。
   * focus = { type, color, anchors, state, fact, targetStones? }。
   * 只讲棋盘事实（几子、几气、几眼、是否连通/被提），不空夸、不把未决当死活结论。 */
  function buildFocusNote(board, focus, turn, rec) {
    var f = focus || {};
    var type = f.type;
    var color = f.color;
    var anchors = f.anchors || [];
    var state = f.state || 'pending';
    var ax, ay, g;
    var note = mkNote('situation', 'user', 0);

    if (state === 'achieved') {
      note.headline = '目标达成';
      note.detail = (f.fact || '目标') + '：已达成。';
      note.tone = 'good';
      note.status = 'alive';
      return speak(note);
    }
    if (state === 'failed') {
      note.headline = '目标未达成';
      note.detail = (f.fact || '目标') + '：已无法达成。';
      note.tone = 'bad';
      note.status = 'dead';
      return speak(note);
    }
    if (state !== 'pending') return null;

    if (type === 'capture') {
      if (!anchors.length) return null;
      ax = anchors[0][0]; ay = anchors[0][1];
      if (!Go.inBounds(board, ax, ay) || board[ay][ax] !== color) {
        note.headline = '目标已达成';
        note.detail = (f.fact || '目标棋子') + '已被提掉。';
        note.tone = 'good'; note.status = 'alive';
        return speak(note);
      }
      g = Go.groupAt(board, ax, ay);
      if (!g) return null;
      var libs = g.liberties.length;
      var z = zoneName(board.length, ax, ay);
      note.headline = z + cname(color) + '子剩 ' + libs + ' 口气';
      note.detail = (f.fact || '提掉目标棋子') + '：这子还有 ' + libs + ' 口气，下 ● 收气提掉。';
      note.tone = libs <= 1 ? 'good' : 'neutral';
      note.libs = libs;
      note.keyPoint = pickNear(g.liberties, rec);
      return speak(note);
    }

    if (type === 'make-eyes') {
      if (!anchors.length) return null;
      ax = anchors[0][0]; ay = anchors[0][1];
      if (!Go.inBounds(board, ax, ay) || board[ay][ax] !== color) return null;
      g = Go.groupAt(board, ax, ay);
      if (!g) return null;
      var eyes = Go.countEyes(board, g);
      var z2 = zoneName(board.length, ax, ay);
      note.headline = z2 + cname(color) + '块已有 ' + eyes.length + ' 只眼';
      note.detail = (f.fact || '做活') + '：当前 ' + eyes.length + ' 只眼，还差 ' + (2 - eyes.length) + ' 只。';
      note.tone = eyes.length >= 2 ? 'good' : 'neutral';
      note.libs = g.liberties.length;
      note.keyPoint = pickNear(g.liberties, rec);
      return speak(note);
    }

    if (type === 'connect') {
      if (anchors.length < 2) return null;
      var infos = [];
      var ok = true;
      for (var i = 0; i < anchors.length; i++) {
        ax = anchors[i][0]; ay = anchors[i][1];
        if (!Go.inBounds(board, ax, ay) || board[ay][ax] !== color) { ok = false; break; }
        var gg = Go.groupAt(board, ax, ay);
        if (!gg) { ok = false; break; }
        infos.push(gg);
      }
      if (!ok) return null;
      var g1 = Go.groupAt(board, anchors[0][0], anchors[0][1]);
      /* 同属一块：第二锚点落点出现在第一锚点棋块的棋子列表中 */
      var connected = false;
      if (g1) {
        for (var si = 0; si < g1.stones.length; si++) {
          if (g1.stones[si][0] === anchors[1][0] && g1.stones[si][1] === anchors[1][1]) { connected = true; break; }
        }
      }
      var zc = zoneName(board.length, anchors[0][0], anchors[0][1]);
      note.headline = zc + (connected ? '两块已连通' : '两块尚未连通');
      note.detail = (f.fact || '连接') + (connected ? '：已连成一块。' : '：还差一手把两块接起来。');
      note.tone = connected ? 'good' : 'neutral';
      note.libs = infos[0].liberties.length;
      note.keyPoint = pickNear(infos[0].liberties, rec);
      return speak(note);
    }

    return null;
  }

  /* 推荐点里挑一个离目标最近的；没有推荐就用第一个 */
  function pickNear(points, rec) {
    if (!points || !points.length) return null;
    if (!rec) return points[0];
    var best = null, bd = 1e9;
    for (var i = 0; i < points.length; i++) {
      var d = Math.abs(points[i][0] - rec[0]) + Math.abs(points[i][1] - rec[1]);
      if (d < bd) { bd = d; best = points[i]; }
    }
    return best;
  }

  /* 起始盘：先静默摆上 setup 子（[color,x,y]，1 基），不走 Go.play，避免误判提子/自杀 */
  function createBoardWithSetup(size, setup) {
    var board = Go.createBoard(size);
    if (Array.isArray(setup)) {
      for (var i = 0; i < setup.length; i++) {
        var s = setup[i];
        if (!Array.isArray(s) || s.length < 3) continue;
        var color = s[0], x = s[1], y = s[2];
        if (color !== BLACK && color !== WHITE) continue;
        if (x < 1 || y < 1 || x > size || y > size) continue;
        board[y - 1][x - 1] = color;
      }
    }
    return board;
  }

  /**
   * 复盘：从空盘（或带 setup 的固定局面）逐手重放，生成时间线。
   * @param {number} size
   * @param {Array<Array<number>|null>} moves
   * @param {Object} [opts] { outcome, strict, komi, margin, userColor, setup }
   */
  function reviewGame(size, moves, opts) {
    opts = opts || {};
    var userColor = opts.userColor == null ? BLACK : opts.userColor;
    var board = createBoardWithSetup(size, opts.setup);
    var timeline = [];
    var i;
    for (i = 0; i < moves.length; i++) {
      var m = moves[i];
      var color = i % 2 === 0 ? BLACK : WHITE;
      var entry = {
        moveNo: i + 1, color: color,
        actor: color === userColor ? 'user' : 'ai',
        move: m, boardBefore: board, boardAfter: board,
        note: null, captured: 0, verdict: 'neutral'
      };
      if (!m) { entry.pass = true; timeline.push(entry); continue; }
      var note = null;
      try { note = buildMoveNote(board, m, color, { actor: entry.actor, moveNo: i + 1 }); } catch (e) { note = null; }
      var res = Go.play(board, m[0], m[1], color, {});
      if (!res.ok) { entry.illegal = true; timeline.push(entry); continue; }
      entry.note = note;
      entry.captured = res.captured.length;
      board = res.board;
      entry.boardAfter = board;
      timeline.push(entry);
    }

    /* 败着常要等对方应一手才暴露，判定统一放在重放之后 */
    var highlight = [], mistake = [], aiGood = [];
    for (i = 0; i < timeline.length; i++) {
      var t = timeline[i];
      if (t.illegal || t.pass || !t.move) continue;
      var next = timeline[i + 1];
      var isUser = t.actor === 'user';
      var gotCaptured = next && !next.pass && !next.illegal && next.color !== t.color && next.captured >= 2;
      var selfBad = !!(t.note && t.note.tone === 'bad');

      if (isUser && (gotCaptured || selfBad)) {
        t.verdict = 'bad';
        var foe = cname(other(t.color));
        var text = selfBad && t.note
          ? t.note.headline
          : '那块棋被' + foe + '棋连提 ' + next.captured + ' 子';
        mistake.push({ moveNo: t.moveNo, type: selfBad ? 'self' : 'captured', text: text });
        continue;
      }
      if (t.captured >= 1 || (t.note && t.note.tone === 'good')) {
        t.verdict = 'good';
        var desc = (t.note && t.note.headline) ? t.note.headline : ('提掉 ' + t.captured + ' 子');
        if (isUser) highlight.push({ moveNo: t.moveNo, text: desc });
        else aiGood.push({ moveNo: t.moveNo, text: desc });
      }
    }

    function nos(list) {
      return list.map(function (p) { return '第 ' + p.moveNo + ' 手'; }).join('、');
    }
    function winText(margin) {
      return (typeof margin === 'number' && margin > 0) ? ('你赢 ' + margin + ' 目') : '你赢了';
    }

    var outcome = opts.outcome;
    var margin = typeof opts.margin === 'number' ? opts.margin : null;
    var overall;
    if (!moves.length) {
      overall = '还没有落子，先下起来吧。';
    } else if (mistake.length) {
      var first = mistake[0];
      var reason = first.type === 'self'
        ? '第 ' + first.moveNo + ' 手那一下让自己的棋变危（' + first.text + '）'
        : '第 ' + first.moveNo + ' 手后，' + first.text;
      if (mistake.length > 1) reason += '；本盘这样的问题共 ' + mistake.length + ' 次（' + nos(mistake) + '）';
      if (outcome === 'win') overall = '这盘' + winText(margin) + '，但 ' + reason + '。赢归赢，这个漏洞下次会被对手抓住。';
      else if (outcome === 'loss') overall = '这盘的问题很集中：' + reason + '。把这一处的气算清，是最快的一截进步。';
      else overall = '这盘的核心问题：' + reason + '。';
    } else if (highlight.length) {
      var h = highlight[0];
      if (outcome === 'win') overall = '这盘' + winText(margin) + '，赢得干净：没送对手大礼，第 ' + h.moveNo + ' 手（' + h.text + '）最值钱。';
      else if (outcome === 'loss') overall = '这盘虽然输了，但你没犯大错，第 ' + h.moveNo + ' 手（' + h.text + '）是亮点，输在最后的差距。';
      else overall = '这盘双方都没犯大错，第 ' + h.moveNo + ' 手（' + h.text + '）是亮点。';
    } else if (outcome === 'win') {
      overall = '这盘' + winText(margin) + '，全程没给对手翻盘的机会。';
    } else if (outcome === 'loss') {
      overall = '这盘整体偏被动，好在没送出大礼，差距是一点一点被拉开的。';
    } else {
      overall = '这盘势均力敌，双方都没犯明显错误。';
    }

    var advice;
    if (mistake.length) {
      if (mistake[0].type === 'self') advice = '落子前先把那块棋的气数一遍：少于 3 气就先长气，别急着贴上去。';
      else advice = '以后遇到这种正面硬碰，先算「这手走完自己还剩几口气」，少于 2 气就换个地方下。';
      if (mistake.length > 1) advice += ' 这盘同样的亏吃了 ' + mistake.length + ' 次，下次重点盯住。';
    } else if (highlight.length) {
      advice = '第 ' + highlight[0].moveNo + ' 手这种先算气、再出手的节奏，就是赢棋的习惯，保持住。';
    } else if (aiGood.length) {
      advice = '这盘你下得稳，但电脑第 ' + aiGood[0].moveNo + ' 手（' + aiGood[0].text + '）值得琢磨：它比你先看到了那一处。';
    } else {
      advice = '这盘没有明显失误，继续按你的节奏下。';
    }

    if (opts.strict === true && mistake.length) {
      overall = '直说：' + overall;
      advice += ' 这是本场最大失分点，下一步建议专练「先数气，再落子」。';
    }

    return {
      size: size,
      timeline: timeline,
      summary: {
        overall: overall,
        advice: advice,
        total: moves.length,
        highlights: highlight.slice(0, 4),
        mistakes: mistake.slice(0, 4),
        aiGood: aiGood.slice(0, 4)
      }
    };
  }

  /* 异步封装：教练计算放到下一帧，避免卡住落子动画 */
  function later(fn, cb) {
    setTimeout(function () {
      var out = null;
      try { out = fn(); } catch (e) { out = null; }
      if (typeof cb === 'function') cb(out);
    }, 0);
  }

  /* 这一手能不能「先想后看」：
     局面讲稿问的就是学生下一手，一律可考；
     单手讲稿要 actor=ai（电脑刚下完）且 keyPoint 不是它自己刚下的那点。 */
  function askTarget(note) {
    if (!note || !note.keyPoint) return null;
    if (note.type === 'situation') return note.keyPoint;
    if (note.actor !== 'ai') return null;
    if (note.at && note.at[0] === note.keyPoint[0] && note.at[1] === note.keyPoint[1]) return null;
    return note.keyPoint;
  }

  global.Coach = {
    classifyMove: classifyMove,
    buildMoveNote: buildMoveNote,
    buildSituationNote: buildSituationNote,
    reviewGame: reviewGame,
    later: later,
    askTarget: askTarget,
    zoneName: zoneName
  };
})(typeof window !== 'undefined' ? window : globalThis);
