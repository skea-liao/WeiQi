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

  /* 棋子坐标名：列 A..H、J..T（跳过 I），行号自下而上 1 基（与棋盘坐标标签一致，
   * 棋盘最顶行标 size、最底行标 1）。x,y 为 0 基棋盘坐标（y 自上而下）。 */
  function coordName(size, x, y) {
    var letters = 'ABCDEFGHJKLMNOPQRST';
    var col = x < letters.length ? x : letters.length - 1;
    return letters.charAt(col) + (size - y);
  }

  /* pattern 中文映射（F4）：五模式全覆盖，未知兜底「其他失误」，渲染层不再吐英文标识。 */
  var PATTERN_LABELS = {
    'sacrifice': '送吃送子',
    'missed-atari': '漏打吃',
    'suicide': '撞气自杀',
    'missed-capture': '漏提子',
    'edge-split': '拆边一线'
  };
  function patternLabel(pattern) {
    return PATTERN_LABELS[pattern] || '其他失误';
  }
  /* 失误条目 pattern 中文映射：无 pattern（被提类）兜底「被提的块」 */
  function mistakePatternLabel(pattern) {
    return pattern ? patternLabel(pattern) : '被提的块';
  }

  /* 要点落子能否连出逃活：在 after 棋盘上模拟 color 于 lib 落子，
   * 与原块连成一体后整块 ≥2 口气才算逃出（否则仍是送吃/自杀）。 */
  function canEscapeAt(after, color, lib) {
    try {
      /* play 内部会克隆棋盘，新盘在 res.board 上，不能查旧盘 */
      var res = Go.play(Go.clone(after), lib[0], lib[1], color, {});
      if (!res.ok) return false;
      var g = Go.groupAt(res.board, lib[0], lib[1]);
      return !!(g && g.liberties.length >= 2);
    } catch (e) { return false; }
  }

  /* 对手（opp 方）在 point 落子后己方损失是否扩大：能提掉己方子，
   * 或把己方连上的棋块打到只剩 1 气（打吃）。只认真实收益，不认空点。 */
  function oppGainAt(after, opp, point) {
    try {
      var res = Go.play(Go.clone(after), point[0], point[1], opp, {});
      if (!res.ok) return false;
      if (res.captured.length > 0) return true;
      var g = Go.groupAt(res.board, point[0], point[1]);
      return !!(g && g.color === other(opp) && g.liberties.length === 1);
    } catch (e) { return false; }
  }

  /* F2 安全验证：color 在 point 落子后能提掉对方子，或己方连上的块 ≥2 气，
   * 才算安全的收气点；否则换点/不报。 */
  function safeCapturePoint(board, color, point) {
    try {
      var res = Go.play(Go.clone(board), point[0], point[1], color, {});
      if (!res.ok) return false;
      if (res.captured.length > 0) return true;
      var g = Go.groupAt(res.board, point[0], point[1]);
      return !!(g && g.color === color && g.liberties.length >= 2);
    } catch (e) { return false; }
  }

  /* 对手（opp 方）在 after 局面下的最优应对点（轻量启发式，不调 AI）：
   * - 己方被打吃 → 对方会来提，在气点上落子（气点必为空点）
   * - 己方提子 → 对方会尝试回提或反打吃附近（只推荐落子后己方损失扩大的点）
   * - 己方切断 → 对方会粘回两块被切棋的真公共气点（验空，无则无明显应对）
   * - 其余 → null（无明显应对）
   * 三个分支返回点一律验空，且不得是己方刚落子的位置。 */
  function predictOpponentResponse(f, boardBefore) {
    if (!f || !f.ok) return null;
    var opp = other(f.color);
    var after = f.boardAfter;
    function emptyAt(p) {
      return Go.inBounds(after, p[0], p[1]) && after[p[1]][p[0]] === 0;
    }
    if (f.atariOpp.length) {
      var a = f.atariOpp[0];
      return emptyAt(a.lib) ? a.lib : null;
    }
    if (f.captured > 0) {
      /* 对方被提的位置附近：只推荐「落子后己方损失扩大」的点 */
      for (var d = 0; d < DIRS.length; d++) {
        var nx = f.x + DIRS[d][0], ny = f.y + DIRS[d][1];
        if (!Go.inBounds(after, nx, ny) || after[ny][nx] !== 0) continue;
        if (oppGainAt(after, opp, [nx, ny])) return [nx, ny];
      }
      return null;
    }
    if (f.cut && boardBefore) {
      /* 对方被切断：返回被切两块棋的真公共气点（粘回），验空 */
      var oppBefore = adjacentGroups(boardBefore, f.x, f.y, opp);
      if (oppBefore.length >= 2) {
        var libsA = oppBefore[0].group.liberties || [];
        for (var i = 0; i < libsA.length; i++) {
          var p = libsA[i];
          var common = true;
          for (var j = 1; j < oppBefore.length; j++) {
            var gl = oppBefore[j].group.liberties || [];
            var found = false;
            for (var k = 0; k < gl.length; k++) {
              if (gl[k][0] === p[0] && gl[k][1] === p[1]) { found = true; break; }
            }
            if (!found) { common = false; break; }
          }
          if (common && emptyAt(p)) return p;
        }
      }
      return null;
    }
    return null;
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
   * 落子前危险预判：只报高可信、初学者一眼能懂的三类——
   * 自杀（禁着点）、送吃（连上原本只剩 1 气的块后仍 1 气）、被打吃（落子后己方块只剩 1 气）。
   * 返回 null 表示安全；否则 { kind, text, lib, stones }。仅预警提示，不拦截落子。
   */
  function analyzeDanger(board, x, y, color, opts) {
    opts = opts || {};
    if (!Go.inBounds(board, x, y) || board[y][x]) return null;
    var res = Go.play(board, x, y, color, { koPoint: opts.koPoint || null });
    if (!res.ok) {
      if (res.reason === 'suicide') {
        return { kind: 'suicide', text: '这个点落子后没有气，是禁着点，换个有气的位置', lib: null, stones: 0 };
      }
      return null;
    }
    var own = Go.groupAt(res.board, x, y);
    if (!own.color) return null;
    if (own.liberties.length === 1) {
      var before = adjacentGroups(board, x, y, color);
      var joinedAtRisk = before.some(function (b) { return b.group.liberties.length === 1; });
      var kind = joinedAtRisk ? 'sacrifice' : 'atari';
      var text = kind === 'sacrifice'
        ? '这手把只剩 1 气的棋连在一起，对方下一手就能提掉，先别送吃'
        : '落子后这块棋只剩 1 口气，对方马上可以打吃，先想好怎么逃';
      return { kind: kind, text: text, lib: own.liberties[0] || null, stones: own.stones.length };
    }
    return null;
  }

  var PHASE_LABELS = {
    escape: '救出被打吃的棋', attack: '进攻对方的弱棋',
    defense: '补强自己的棋', develop: '在开阔处展开'
  };

  /* 分步提示层级：direction=方向（区域），shape=形状/思路，coord=坐标落点（最底层，默认隐藏）。 */
  function hintLayers(note) {
    if (!note) return { direction: '', shape: '', coord: null };
    var direction = note.zone || '';
    var shape = (note.phase && PHASE_LABELS[note.phase]) || note.headline || '';
    return { direction: direction, shape: shape, coord: note.keyPoint || null };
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

    /* 攻防定性：attack=对对方构成直接威胁（提子/打吃/切断/点眼）；
     * defense=巩固自己（逃活/做眼/连厚）；其余为 develop（布局发展）。 */
    var capturedN = res.captured.length;
    var cutFlag = oppBefore.length >= 2;
    var savedFlag = selfLibsBefore === 1 && ownLibs >= 2;
    var attack = capturedN > 0 || atariOpp.length > 0 || cutFlag || brokeEye > 0;
    var defense = savedFlag || ownEyes >= 2 ||
      (selfLibsBefore !== null && selfLibsBefore <= 2 && ownLibs > selfLibsBefore);
    var phase;
    if (selfLibsBefore === 1 && ownLibs >= 2) phase = 'escape';
    else if (attack) phase = 'attack';
    else if (defense) phase = 'defense';
    else phase = 'develop';

    return {
      ok: true,
      x: x, y: y, color: color,
      captured: capturedN,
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
      attack: attack,
      defense: defense,
      phase: phase,
      zone: zoneName(board.length, x, y),
      boardAfter: after
    };
  }

  function mkNote(type, actor, moveNo, size) {
    return {
      type: type, moveNo: moveNo || 0, actor: actor || 'user', size: size || 0,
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
    /* 关键点位带坐标名，讲稿里可直接指位（如「要点 C4」） */
    if (note.keyPoint && note.size) {
      note.detail += '（要点 ' + coordName(note.size, note.keyPoint[0], note.keyPoint[1]) + '）';
    }
    return note;
  }

  /**
   * 生成单手讲稿（CoachNote）。返回 null 表示「没什么可讲」，调用方应保持沉默。
   * 按执黑/执白分视角：actor=ai（白棋）时从用户（黑棋）视角解读威胁与应对；
   * actor=user（黑棋）时从用户视角解读这手的攻防定性、局面影响与对方可能应对。
   */
  function buildMoveNote(board, move, color, opts) {
    opts = opts || {};
    var f = classifyMove(board, move, color, opts);
    if (!f) return null;
    var actor = opts.actor || (color === BLACK ? 'user' : 'ai');
    var who = cname(color), foe = cname(other(color));
    var note = mkNote('move', actor, opts.moveNo, board.length);
    note.at = [f.x, f.y];
    note.libs = f.ownLibs;
    var oppResp = predictOpponentResponse(f, board);
    var oppRespStr = oppResp
      ? '对方可能在' + coordName(board.length, oppResp[0], oppResp[1]) + '应对。'
      : '';
    note.phase = f.phase;

    if (f.captured > 0) {
      if (actor === 'ai') {
        note.headline = who + '棋吃掉 ' + f.captured + ' 子';
        note.detail = '白棋在' + f.zone + '提掉你 ' + f.captured + ' 颗子。对你的形势有直接损失，' +
          '对方这手让白棋厚了，接下来可能继续施压。' + oppRespStr;
      } else {
        note.headline = '你吃掉 ' + f.captured + ' 子';
        note.detail = '你在' + f.zone + '提掉白棋 ' + f.captured + ' 颗子，对局面有利。' + oppRespStr;
      }
      note.tone = 'good';
      note.markKind = 'dot';
      note.keyPoint = [f.x, f.y];
      return speak(note);
    }

    if (f.atariOpp.length) {
      var a = f.atariOpp[0];
      var escapeStr = canEscapeAt(f.boardAfter, other(color), a.lib)
        ? '对方抢先在' + coordName(board.length, a.lib[0], a.lib[1]) + '落子即可连出逃活。'
        : '这块棋很难直接逃出，可以考虑先打吃对方反先。';
      if (actor === 'ai') {
        note.headline = '白棋打吃你的棋';
        note.detail = f.zone + '这块你 ' + a.stones + ' 颗子只剩 1 口气。' + escapeStr +
          '你要注意：对方这手是进攻，你得赶紧应对。';
      } else {
        note.headline = '你打吃白棋';
        note.detail = f.zone + '这块白棋 ' + a.stones + ' 颗只剩 1 口气。' + escapeStr + oppRespStr;
      }
      note.tone = 'good';
      note.keyPoint = a.lib;
      return speak(note);
    }

    if (f.ownLibs <= 1) {
      if (actor === 'ai') {
        note.headline = '白棋这手让自己只剩 1 口气——败笔';
        note.detail = f.zone + '这块白棋（' + f.ownStones + ' 颗）落下去只剩 1 口气。' +
          '你要注意：对方随时能提，这是白棋的漏洞，你可以趁机反打吃。';
      } else {
        note.headline = '这手让自己只剩 1 口气——败笔';
        note.detail = f.zone + '这块你的棋（' + f.ownStones + ' 颗）落下去只剩 1 口气。' +
          '对方随时能提，赶紧找出路。';
      }
      note.tone = 'bad';
      note.status = 'dead';
      return speak(note);
    }

    if (f.saved) {
      if (actor === 'ai') {
        note.headline = '白棋这手在逃跑——原来只剩 1 口气，现在 ' + f.ownLibs + ' 口气';
        note.detail = f.zone + '这块白棋缓过一口气。你要注意：对方暂时吃不掉，但白棋还没活稳，可以继续施压。';
      } else {
        note.headline = '你逃出来了';
        note.detail = f.zone + '这块你的棋原来只剩 1 口气，这手接上后变 ' + f.ownLibs + ' 口气，暂时安全。' + oppRespStr;
      }
      note.tone = 'good';
      return speak(note);
    }

    if (f.cut) {
      if (actor === 'ai') {
        note.headline = '白棋这手切断你的棋';
        note.detail = f.zone + '白棋插在你 ' + f.oppStonesThreat + ' 颗子中间，把你的棋分成 2 块。' +
          '你要注意：你的棋被分开了，互相照应不上，得赶紧补一手。';
      } else {
        note.headline = '你切断白棋';
        note.detail = f.zone + '你插在白棋 ' + f.oppStonesThreat + ' 颗子中间，把白棋分成 2 块。' + oppRespStr;
      }
      note.tone = 'good';
      return speak(note);
    }

    if (f.brokeEye > 0) {
      if (actor === 'ai') {
        note.headline = '白棋点掉你 ' + f.brokeEye + ' 只眼';
        note.detail = f.zone + '这块你的棋少了一只眼，被压到 ' + f.ownLibs + ' 口气。' +
          '你要注意：做活更难了，得赶紧补一手或找外气。';
      } else {
        note.headline = '你点掉白棋 ' + f.brokeEye + ' 只眼';
        note.detail = f.zone + '这块白棋少了一只眼，被压到 ' + f.ownLibs + ' 口气。' + oppRespStr;
      }
      note.tone = 'good';
      note.keyPoint = [f.x, f.y];
      return speak(note);
    }

    if (f.ownEyes >= 2) {
      if (actor === 'ai') {
        note.headline = '白棋做出两只眼';
        note.detail = f.zone + '这块白棋（' + f.ownStones + ' 颗）围出 2 只真眼，已经活干净。' +
          '你要注意：这块棋谁也吃不掉，别浪费棋子，去别处抢实地。';
      } else {
        note.headline = '你做出两只眼';
        note.detail = f.zone + '这块你的棋（' + f.ownStones + ' 颗）围出 2 只真眼，已经活干净。' + oppRespStr;
      }
      note.tone = 'good';
      return speak(note);
    }

    if (f.ownEyes === 1 && f.ownStones >= 2) {
      if (actor === 'ai') {
        note.headline = '白棋围出一只眼';
        note.detail = f.zone + '这块白棋有 ' + f.ownStones + ' 颗，围出 1 只真眼。' +
          '你要注意：再做出第二只就活了，得赶紧点眼或压外气。';
      } else {
        note.headline = '你围出一只眼';
        note.detail = f.zone + '这块你的棋有 ' + f.ownStones + ' 颗，围出 1 只真眼，再做出第二只就活了。' + oppRespStr;
      }
      note.tone = 'good';
      return speak(note);
    }

    if (f.joined >= 2) {
      if (actor === 'ai') {
        note.headline = '白棋连成一片';
        note.detail = f.zone + f.joined + ' 块白棋接到一起，共 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。' +
          '你要注意：对方厚了，你不好打入，去别处抢位。';
      } else {
        note.headline = '你连成一片';
        note.detail = f.zone + f.joined + ' 块你的棋接到一起，共 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。' + oppRespStr;
      }
      note.tone = 'good';
      return speak(note);
    }

    if (f.joined === 1) {
      if (actor === 'ai') {
        note.headline = '白棋往' + f.zone + '长了一手';
        note.detail = f.zone + '白棋接上自己的棋后，这块有 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。' +
          '你要注意：对方在扩张，你可以趁势挂角或打入薄处。';
      } else {
        note.headline = '你往' + f.zone + '长了一手';
        note.detail = f.zone + '你接上自己的棋后，这块有 ' + f.ownStones + ' 颗、' + f.ownLibs + ' 口气。' + oppRespStr;
      }
      return speak(note);
    }

    if (f.oppLibsMin !== null && f.oppLibsMin <= 2) {
      if (actor === 'ai') {
        note.headline = '白棋贴住你的棋';
        note.detail = f.zone + '白棋紧贴你 ' + f.oppStonesThreat + ' 颗子，你只剩 ' + f.oppLibsMin + ' 口气。' +
          '你要注意：对方在压你的气，你得赶紧长气或做眼。';
      } else {
        note.headline = '你贴住白棋';
        note.detail = f.zone + '你紧贴白棋 ' + f.oppStonesThreat + ' 颗子，对方只剩 ' + f.oppLibsMin + ' 口气。' + oppRespStr;
      }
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
    var note = mkNote('situation', 'user', opts.moveNo, board.length);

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
      note.detail = '盘面估算黑 ' + sc.black + ' 子空、白 ' + sc.white + ' 子空' +
        (diff > 0 ? '，黑领先 ' + diff + ' 子空。' : (diff < 0 ? '，白领先 ' + (-diff) + ' 子空。' : '，双方一样。'));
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
    var note = mkNote('situation', 'user', 0, board.length);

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

  /* T4：电脑好棋的用户视角文案——从「对方这手对你构成什么威胁」出发，
   * 不复用白棋视角的 headline（那会写出「白棋连成一片」这类与用户无关的话）。 */
  function aiGoodEntryText(t, size) {
    var coord = coordName(size, t.move[0], t.move[1]);
    var f = null;
    try { f = classifyMove(t.boardBefore, t.move, t.color, {}); } catch (e) { f = null; }
    if (!f) return '对方这手（第 ' + t.moveNo + ' 手 ' + coord + '）值得留意。';
    if (f.captured > 0) {
      return '对方在' + f.zone + '提掉你 ' + f.captured + ' 子（第 ' + t.moveNo + ' 手 ' + coord + '），你的棋被削了一块。';
    }
    if (f.atariOpp.length) {
      var a = f.atariOpp[0];
      return '对方打吃你的棋（第 ' + t.moveNo + ' 手 ' + coord + '）：' + f.zone + '这块你 ' +
        a.stones + ' 颗只剩 1 口气，要注意逃活。';
    }
    if (f.cut) {
      return '对方切断你的棋（第 ' + t.moveNo + ' 手 ' + coord + '），你的棋被分成 ' +
        f.oppStonesThreat + ' 颗的两块，得赶紧补。';
    }
    if (f.brokeEye > 0) {
      return '对方点掉你 ' + f.brokeEye + ' 只眼（第 ' + t.moveNo + ' 手 ' + coord + '），做活更难了。';
    }
    if (f.ownEyes >= 2) {
      return '对方做出两只眼（第 ' + t.moveNo + ' 手 ' + coord + '），这块已经活净，别再浪费子力。';
    }
    if (f.saved) {
      return '对方这手（第 ' + t.moveNo + ' 手 ' + coord + '）把危险棋救活了，你要留意这块。';
    }
    return '对方在' + f.zone + '下了一手（第 ' + t.moveNo + ' 手 ' + coord + '），留意它的意图。';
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
    /* 每手归属优先取存档的 moveActors；旧记录缺数组时按颜色兜底（黑 user、白 ai） */
    var actors = Array.isArray(opts.moveActors) ? opts.moveActors : [];
    var startMoveNo = Math.max(1, parseInt(opts.startMoveNo, 10) || 1);
    var moveOffset = startMoveNo - 1;
    var baseLine = Array.isArray(opts.baseLine) ? opts.baseLine : [];
    var board = createBoardWithSetup(size, opts.setup);
    var baseKo = null;
    for (var bi = 0; bi < baseLine.length; bi++) {
      var bm = baseLine[bi];
      if (!bm) { baseKo = null; continue; }
      var br = Go.play(board, bm[0], bm[1], bi % 2 === 0 ? BLACK : WHITE, { koPoint: baseKo });
      if (br.ok) { board = br.board; baseKo = br.ko || null; } else { baseKo = null; }
    }
    var timeline = [];
    var i;
    for (i = 0; i < moves.length; i++) {
      var m = moves[i];
      var color = (baseLine.length + i) % 2 === 0 ? BLACK : WHITE;
      var moveNo = moveOffset + i + 1;
      var fallbackActor = color === userColor ? 'user' : 'ai';
      var entry = {
        moveNo: moveNo, color: color,
        actor: actors[i] === 'user' || actors[i] === 'ai' ? actors[i] : fallbackActor,
        move: m, boardBefore: board, boardAfter: board,
        note: null, captured: 0, verdict: 'neutral'
      };
      if (!m) { entry.pass = true; timeline.push(entry); continue; }
      var note = null;
      try { note = buildMoveNote(board, m, color, { actor: entry.actor, moveNo: moveNo }); } catch (e) { note = null; }
      var res = Go.play(board, m[0], m[1], color, {});
      if (!res.ok) { entry.illegal = true; timeline.push(entry); continue; }
      entry.note = note;
      entry.captured = res.captured.length;
      board = res.board;
      entry.boardAfter = board;
      timeline.push(entry);
    }

    /* 败着常要等对方应一手才暴露，判定统一放在重放之后。
     * F5：己方被提 ≥1 子即纳入失误判定（原 ≥2）。
     * F7/T5：三类条目统一带 coords + zone；亮点收紧为 captured>0 或 keyPoint 非空。 */
    var highlight = [], mistake = [], aiGood = [];
    for (i = 0; i < timeline.length; i++) {
      var t = timeline[i];
      if (t.illegal || t.pass || !t.move) continue;
      var next = timeline[i + 1];
      var isUser = t.actor === 'user';
      var gotCaptured = next && !next.pass && !next.illegal && next.color !== t.color && next.captured >= 1;
      var selfBad = !!(t.note && t.note.tone === 'bad');
      var zone = zoneName(size, t.move[0], t.move[1]);

      if (isUser && (gotCaptured || selfBad)) {
        t.verdict = 'bad';
        var foe = cname(other(t.color));
        var text = selfBad && t.note
          ? t.note.headline
          : '那块棋被' + foe + '棋连提 ' + next.captured + ' 子';
        var pat0 = patternOf(t.boardBefore, t.move, t.color);
        mistake.push({
          moveNo: t.moveNo, type: selfBad ? 'self' : 'captured',
          text: text, coords: [t.move[0], t.move[1]], zone: zone,
          pattern: pat0 ? pat0.pattern : null
        });
        continue;
      }
      /* T5：亮点收紧——只收 verdict good 且 captured>0 或 keyPoint 非空的手 */
      if (t.captured >= 1 || (t.note && t.note.tone === 'good' && t.note.keyPoint)) {
        t.verdict = 'good';
        if (isUser) highlight.push({ moveNo: t.moveNo, text: t.note ? t.note.headline : ('提掉 ' + t.captured + ' 子'), coords: [t.move[0], t.move[1]], zone: zone });
        else aiGood.push({ moveNo: t.moveNo, text: aiGoodEntryText(t, size), coords: [t.move[0], t.move[1]], zone: zone });
      }
    }

    function nos(list) {
      return list.map(function (p) { return '第 ' + p.moveNo + ' 手'; }).join('、');
    }
    function winText(margin) {
      return (typeof margin === 'number' && margin > 0) ? ('你赢 ' + margin + ' 子空') : '你赢了';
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
    /* T2：advice 分型建议表——按最高频失误类型给带坐标与手数的可执行动作，
     * 替代固定模板。在 topLosses 生成后调用（依赖 topLosses[0]）。 */
    function buildAdvice() {
      if (mistake.length) {
        var top = topLosses[0];
        var moveNo = top ? top.moveNo : mistake[0].moveNo;
        var coord = top ? coordName(size, top.coords[0], top.coords[1]) : '';
        var base;
        if (top && top.pattern === 'sacrifice') base = '第 ' + moveNo + ' 手（' + coord + '）先长气再碰：连上后只剩 1 气就别连。';
        else if (top && top.pattern === 'missed-atari') base = '第 ' + moveNo + ' 手（' + coord + '）这手就该提：对方 1 气的块直接收掉。';
        else if (top && top.pattern === 'missed-capture') base = '第 ' + moveNo + ' 手（' + coord + '）附近先收气：对方 ≤2 气的块落子收掉。';
        else if (top && top.pattern === 'suicide') base = '第 ' + moveNo + ' 手（' + coord + '）这手没气，换个有气的点下。';
        else if (top && top.pattern === 'edge-split') base = '第 ' + moveNo + ' 手（' + coord + '）退到二线再拆，别顶在一线。';
        else base = '第 ' + moveNo + ' 手（' + coord + '）被提的块先长气再碰。';
        advice = base;
        if (mistake.length > 1) advice += ' 这盘同样的亏吃了 ' + mistake.length + ' 次。';
      } else if (highlight.length) {
        advice = '第 ' + highlight[0].moveNo + ' 手这种先算气、再出手的节奏，就是赢棋的习惯，保持住。';
      } else if (aiGood.length) {
        advice = '这盘你下得稳，但电脑第 ' + aiGood[0].moveNo + ' 手（' + aiGood[0].text + '）值得琢磨：它比你先看到了那一处。';
      } else {
        advice = '这盘没有明显失误，继续按你的节奏下。';
      }
    }

    if (opts.strict === true && mistake.length) {
      overall = '直说：' + overall;
      advice += ' 这是本场最大失分点，下一步建议专练「先数气，再落子」。';
    }

    /* 按新字段生成补充评价（旧字段整体保留，仅追加，不覆盖）。 */
    function entryAt(moveNo) {
      for (var i = 0; i < timeline.length; i++) if (timeline[i].moveNo === moveNo) return timeline[i];
      return null;
    }
    function patternOf(boardBefore, move, color) {
      var f = detectPattern(boardBefore, move, color);
      return f.length ? f[0] : null;
    }
    /* topLosses：按严重度排序的失分点 Top3，带实际坐标、推荐坐标与人话。 */
    var topLosses = [];
    for (var mi = 0; mi < mistake.length; mi++) {
      var e = entryAt(mistake[mi].moveNo);
      if (!e) continue;
      var pat = patternOf(e.boardBefore, e.move, e.color);
      topLosses.push({
        moveNo: mistake[mi].moveNo,
        text: mistake[mi].text,
        severity: (pat && pat.severity === 'slow') ? 'slow' : 'mistake',
        coords: [e.move[0], e.move[1]],
        recommended: pat ? { x: pat.fix[0], y: pat.fix[1] } : null,
        pattern: pat ? pat.pattern : null
      });
    }
    topLosses.sort(function (a, b) {
      var wa = a.severity === 'mistake' ? 0 : 1, wb = b.severity === 'mistake' ? 0 : 1;
      if (wa !== wb) return wa - wb;
      return a.moveNo - b.moveNo;
    });
    topLosses = topLosses.slice(0, 3);
    buildAdvice();

    /* T3：mistakes 按区域+pattern 双聚类，出现 ≥2 次的主题进 themes。 */
    var themes = {};
    for (var ti = 0; ti < mistake.length; ti++) {
      var mk = mistake[ti];
      var key = (mk.pattern || 'captured') + '|' + (mk.zone || '');
      themes[key] = (themes[key] || 0) + 1;
    }
    themes = Object.keys(themes).map(function (k) {
      var parts = k.split('|');
      return {
        label: mistakePatternLabel(parts[0]) + (parts[1] ? '（' + parts[1] + '一带）' : ''),
        count: themes[k]
      };
    }).filter(function (th) { return th.count >= 2; })
      .sort(function (a, b) { return b.count - a.count; });
    themes = themes.slice(0, 5);

    /* phaseTrending：每 10 手一段的领先变化，找 lead 变号的手为转折点；
     * lead 按诊断 verdict 计分（good/bad），段内无 verdict 的手不计分；
     * T7：段长不足 3 手（计分手数 <3）不计段；总手数不足 15 手不出趋势（粗略）。 */
    var phaseTrending = null;
    var total = timeline.length;
    if (total >= 15) {
      var segs = [];
      for (var s = 0; s < total; s += 10) {
        var seg = timeline.slice(s, Math.min(total, s + 10));
        var lead = 0, scored = 0;
        for (var q = 0; q < seg.length; q++) {
          var sen = seg[q];
          if (sen.illegal || sen.pass || !sen.move) continue;
          if (sen.verdict === 'good') { lead += (sen.actor === 'user' ? 1 : -1); scored++; }
          else if (sen.verdict === 'bad') { lead += (sen.actor === 'user' ? -1 : 1); scored++; }
        }
        if (scored >= 3) segs.push({ from: s, lead: lead, moveNo: seg[0] ? seg[0].moveNo : null });
      }
      var turningMoves = [];
      for (var w = 1; w < segs.length; w++) {
        var prevLead = segs[w - 1].lead, curLead = segs[w].lead;
        if (prevLead !== 0 && curLead !== 0 && (prevLead < 0) !== (curLead < 0)) {
          turningMoves.push(segs[w].moveNo);
        }
      }
      var firstLead = segs.length ? segs[0].lead : 0, lastLead = segs.length ? segs[segs.length - 1].lead : 0;
      var trend;
      if (firstLead < 0 && lastLead >= 0) trend = '前段落后、后段追上，趋势向好';
      else if (firstLead >= 0 && lastLead < 0) trend = '前段领先、后段被反超，需重点回查后段';
      else if (lastLead > firstLead) trend = '后段失误减少，趋势向好';
      else if (lastLead < firstLead) trend = '后段失误不减，需重点回查后段处理';
      else trend = '前后段节奏稳定';
      phaseTrending = { rough: true, segments: segs.length, turningMoves: turningMoves, trend: trend };
    }

    if (topLosses.length) {
      advice += ' 诊断还定位到 ' + topLosses.length + ' 处主要失分点（' + topLosses.map(function (p) {
        return '第 ' + p.moveNo + ' 手' + (p.pattern ? '（' + patternLabel(p.pattern) + '）' : '');
      }).join('、') + '）：' + topLosses.map(function (p) {
        return p.moveNo + ' 实际在' + coordName(size, p.coords[0], p.coords[1]) +
          (p.recommended ? '、建议改在' + coordName(size, p.recommended.x, p.recommended.y) : '') + '（' + p.text + '）';
      }).join('；') + '。';
    }
    if (phaseTrending) {
      overall += ' 趋势（粗略）：' + phaseTrending.trend + '。';
      if (phaseTrending.turningMoves && phaseTrending.turningMoves.length) {
        overall += '领先变化出现在第 ' + phaseTrending.turningMoves.join('、') + ' 手前后。';
      }
    }
    /* T3：overall 追加系统性弱点（出现 ≥2 次的失误主题）。 */
    if (themes.length) {
      overall += ' 本盘你的系统性弱点：' + themes.map(function (th) {
        return th.label + ' ' + th.count + ' 次';
      }).join('、') + '。';
    }

    /* T6：nextStep——按最高频失误给一条可执行动作（仅文案，不联动练习入口）。 */
    var nextStep = null;
    if (mistake.length) {
      var freq = {};
      for (var fi = 0; fi < mistake.length; fi++) {
        var fk = mistake[fi].pattern || 'captured';
        freq[fk] = (freq[fk] || 0) + 1;
      }
      var topPat = Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a]; })[0];
      var actionMap = {
        'missed-capture': '落子前先扫一遍对方 ≤2 气的块',
        'missed-atari': '看到对方 1 气的块就提，别先走别处',
        'sacrifice': '连上后先数气，只剩 1 气就别连',
        'suicide': '落子前看四周，下去没气的点不下',
        'edge-split': '拆边退到二线再拆，别顶在一线',
        'captured': '被提的块先长气再碰'
      };
      nextStep = '本盘最高频失误是' + mistakePatternLabel(topPat) + '（' + freq[topPat] + ' 次）——' +
        (actionMap[topPat] || '落子前先把那块棋的气数一遍') + '。';
    }

    return {
      size: size,
      timeline: timeline,
      summary: {
        overall: overall,
        advice: advice,
        nextStep: nextStep,
        total: moves.length,
        highlights: highlight.slice(0, 4),
        mistakes: mistake.slice(0, 4),
        aiGood: aiGood.slice(0, 4),
        phaseTrending: phaseTrending,
        topLosses: topLosses,
        themes: themes
      }
    };
  }

  /* 五类初学者错误规则库（高可信，输出带坐标的模式结果）。
   * 规则只判事实（气数、提子、是否被切、是否在一线），不判死活结论；
   * 每条带 fix（正确落点）与 fixPV（修复动作序列）。 */
  function mkPattern(pattern, severity, text, f, fix, fixPV) {
    return {
      pattern: pattern, severity: severity,
      fix: fix, fixPV: fixPV, text: text, at: [f.x, f.y]
    };
  }

  function detectPattern(board, move, color) {
    var out = [];
    var f = classifyMove(board, move, color, {});
    if (!f) {
      /* 落子非法（自杀着）时 classifyMove 返回 null，直接按自杀着报出 */
      var pr = Go.play(board, move[0], move[1], color, {});
      if (pr && pr.ok === false && pr.reason === 'suicide') {
        out.push(mkPattern('suicide', 'mistake',
          '这手撞在自己方的气里直接被提：自己 0 口气。先别下这手，换个有气的点。' +
            '直觉来源：这手看起来能下，但四周都是自己的棋，下去就没气。',
          { x: move[0], y: move[1] }, [move[0], move[1]], [[move[0], move[1]]]));
      }
      return out;
    }
    var at = [f.x, f.y];
    var oppName = cname(other(color));
    var captured = f.captured, ownLibs = f.ownLibs;

    /* 撞气自杀：落子后自己 0 口气（自杀着，引擎判非法） */
    if (captured === 0 && ownLibs === 0) {
      out.push(mkPattern('suicide', 'mistake',
        '这手撞在自己方的气里直接被提：自己 0 口气。先别下这手，换个有气的点。' +
          '直觉来源：这手看起来能下，但四周都是自己的棋，下去就没气。', f, [f.x, f.y], [[f.x, f.y]]));
    }

    /* 漏打吃：对方已有 1 气块却没立刻提掉 */
    if (captured === 0 && f.atariOpp.length) {
      var a1 = f.atariOpp[0];
      out.push(mkPattern('missed-atari', 'mistake',
        '对方这 ' + a1.stones + ' 颗棋只剩 1 口气，现在就去提：在' + coordName(board.length, a1.lib[0], a1.lib[1]) + '落子即可提掉。' +
          '直觉来源：这手看起来在别处更急，其实对方这 ' + a1.stones + ' 颗只剩一口气，提子就在眼前。', f, a1.lib, [a1.lib]));
    }

    /* 漏提：盘上对方有低气（≤2 气）的块却没去收（与漏打吃区分：未处于 1 气）。
     * F2：只扫与本手距离 ≤ size/3 的对方块（相关性过滤）；候选收气点必须
     * 「落子后能提子或己方 ≥2 气」才报（安全验证），否则换点/不报。 */
    if (captured === 0 && f.atariOpp.length === 0 && typeof Go.collectGroups === 'function') {
      var radius = Math.floor(board.length / 3);
      var candidates = [];
      var allGroups = Go.collectGroups(board);
      for (var gi = 0; gi < allGroups.length; gi++) {
        var gg = allGroups[gi];
        if (gg.color !== other(color) || gg.liberties.length > 2 || !gg.liberties.length) continue;
        /* 相关性过滤：与本手距离 ≤ size/3 的对方块才扫 */
        var gdist = Infinity;
        for (var si = 0; si < gg.stones.length; si++) {
          var dd = Math.max(Math.abs(gg.stones[si][0] - f.x), Math.abs(gg.stones[si][1] - f.y));
          if (dd < gdist) gdist = dd;
        }
        if (gdist > radius) continue;
        candidates.push({ group: gg, libs: gg.liberties.length, dist: gdist });
      }
      candidates.sort(function (a, b) { return a.libs - b.libs || a.dist - b.dist; });
      for (var ci = 0; ci < candidates.length; ci++) {
        var cg = candidates[ci].group;
        var fix = null;
        for (var li = 0; li < cg.liberties.length; li++) {
          var lp = cg.liberties[li];
          if (safeCapturePoint(board, color, lp)) { fix = lp; break; }
        }
        if (fix) {
          out.push(mkPattern('missed-capture', 'mistake',
            '盘上这处' + oppName + '棋只剩 ' + candidates[ci].libs + ' 口气，你却没去收气提掉：' +
              (candidates[ci].libs === 1
                ? '在' + coordName(board.length, fix[0], fix[1]) + '落子即可提掉。'
                : '先在' + coordName(board.length, fix[0], fix[1]) + '收一口气，下一手再收掉。') +
              '直觉来源：这处' + oppName + '棋只剩 ' + candidates[ci].libs + ' 气，你的棋离它 ' +
              candidates[ci].dist + ' 格没收气。',
            f, fix, [fix]));
          break;
        }
      }
    }

    var edgeSplit = false;

    /* 拆边一线：插在对方棋形中间分成两块，且落子点在一线（第一行或第一列） */
    if (f.cut && (f.x === 0 || f.y === 0)) {
      edgeSplit = true;
      var oppAdj = adjacentGroups(board, f.x, f.y, other(color));
      var cFix = null;
      if (oppAdj.length >= 2) {
        var g2 = oppAdj[1].group;
        for (var li = 0; li < g2.liberties.length; li++) {
          var lp = g2.liberties[li];
          if (lp[0] === 0 || lp[1] === 0) { cFix = [lp[0], lp[1]]; break; }
        }
        if (!cFix) cFix = g2.liberties.length ? [g2.liberties[0][0], g2.liberties[0][1]] : [g2.stones[0][0], g2.stones[0][1]];
      }
      out.push(mkPattern('edge-split', 'slow',
        '拆边落在了一线：这手把' + oppName + '棋割成 ' + oppAdj.length + ' 块，应走' + coordName(board.length, cFix[0], cFix[1]) + '把两块接回来。' +
          '直觉来源：这手看起来在分断对方，但落在一线反而把自己顶死，应退到二线再拆。', f, cFix, [cFix]));
    }

    /* 送吃：自己落子后只剩 1 口气，却没提掉对方任何子（白白送出去）；拆边一线已报则不再叠加 */
    if (!edgeSplit && captured === 0 && ownLibs === 1 && f.atariOpp.length === 0) {
      var own = Go.groupAt(f.boardAfter, f.x, f.y);
      var fix = own && own.liberties.length ? own.liberties[0] : [f.x, f.y];
      out.push(mkPattern('sacrifice', 'mistake',
        canEscapeAt(board, color, fix)
          ? '这手把' + oppName + '的提子机会送了出去：自己只剩 ' + ownLibs + ' 口气。先别送，在' + coordName(board.length, fix[0], fix[1]) + '连出或找活路。' +
            '直觉来源：这手看起来能连上，但连上后只剩一口气，对方下一手就提。'
          : '这手把' + oppName + '的提子机会送了出去：自己只剩 ' + ownLibs + ' 口气，很难直接逃出，先考虑打吃对方反先。' +
            '直觉来源：这手看起来能连上，但连上后只剩一口气，对方下一手就提。',
        f, fix, [fix]));
    }

    return out;
  }

  /* 双轨诊断：规则库优先（高可信），规则库未命中时用现有 AI 的 novice 档做参照兜底。
   * 失败返回 null，由调用方走旧事实描述兜底；推荐一律称「电脑推荐」，不含「正手」字样。
   * @param {Array<Array<number>>} board 落子前棋盘
   * @param {Array} move [x,y]
   * @param {number} color 落子方
   * @param {Object} [opts] { moveNo }
   * @returns {Object|null} 诊断结果；规则未命中且引擎参照不可用或未给出时返回 null */
  function diagnoseMove(board, move, color, opts) {
    opts = opts || {};
    var x = move[0], y = move[1];

    var rules = detectPattern(board, move, color);
    if (rules.length) {
      var r = rules[0];
      return {
        verdict: r.severity === 'slow' ? 'slow' : 'mistake',
        pattern: r.pattern,
        fix: { x: r.fix[0], y: r.fix[1] },
        fixPV: [r.fix],
        reason: r.text,
        ref: null,
        killed: 0,
        source: 'rules'
      };
    }

    var GoAI = global.GoAI;
    if (GoAI && typeof GoAI.chooseMove === 'function') {
      var ref = GoAI.chooseMove(board, color, { difficulty: 'novice' });
      if (ref) {
        var dx = Math.abs(ref.x - x), dy = Math.abs(ref.y - y);
        var dist = Math.max(dx, dy);
        var killF = classifyMove(board, move, color, {});
        var killed = killF && killF.ownLibs <= 1 && killF.captured === 0 ? 3 : 0;
        var verdict;
        if (ref.x === x && ref.y === y) verdict = 'good';
        else if (dist <= 2) verdict = 'solid';
        else if (dist <= 6) verdict = 'slow';
        else verdict = killed >= 3 ? 'blunder' : 'mistake';
        var coord = coordName(board.length, ref.x, ref.y);
        return {
          verdict: verdict,
          pattern: null,
          fix: { x: ref.x, y: ref.y },
          fixPV: [ref],
          reason: '电脑推荐落子 ' + coord +
            (ref.x === x && ref.y === y ? '，与你的手一致，这手很稳。'
              : '（与你差 ' + dist + ' 档），这手偏保守，参考电脑建议。'),
          ref: { x: ref.x, y: ref.y },
          killed: killed,
          source: 'ai'
        };
      }
    }
    return null;
  }

  /* 时间线诊断：覆盖全部手数——优先当前查看手 ±2，之后每批 2 手；
   * 切换手号重算新窗口（已算过的手保留结果）；计算走 Coach.later 分帧，
   * 未算完由调用方显示「分析中…」。同一复盘 rev 复用会话，避免翻手重复全算。 */
  var diagSessions = new Map();

  function diagnoseTimeline(rev, opts) {
    opts = opts || {};
    var timeline = rev && rev.timeline ? rev.timeline : [];
    var index = typeof opts.index === 'number' ? opts.index : 0;
    var session = diagSessions.get(rev);
    if (!session || session.timeline !== timeline) {
      session = { timeline: timeline, items: [] };
      for (var i = 0; i < timeline.length; i++) {
        session.items.push({
          moveNo: timeline[i].moveNo,
          color: timeline[i].color,
          result: null,
          item: timeline[i]
        });
      }
      diagSessions.set(rev, session);
    }
    var items = session.items;

    function finishState(state) {
      if (typeof opts.onBatch === 'function') opts.onBatch(state);
    }

    function undiagnosed() {
      var out = [];
      for (var j = 0; j < items.length; j++) if (!items[j].result) out.push(j);
      return out;
    }

    function compute(indices) {
      later(function () {
        for (var k = 0; k < indices.length; k++) {
          var e = items[indices[k]].item;
          items[indices[k]].result = diagnoseMove(e.boardBefore, e.move, e.color, { moveNo: e.moveNo });
        }
        finishState({ done: undiagnosed().length === 0, items: items });
      });
    }

    /* 优先窗口 ±2（一批算完），其余未算手每批 2 手 */
    var pending = undiagnosed();
    if (!pending.length) {
      finishState({ done: true, items: items });
      return { analyzing: false, items: items };
    }
    var lo = Math.max(0, index - 2), hi = Math.min(items.length - 1, index + 2);
    var queue = [];
    var windowIdx = [];
    for (var w = lo; w <= hi; w++) {
      if (pending.indexOf(w) >= 0) windowIdx.push(w);
    }
    if (windowIdx.length) queue.push(windowIdx);
    var restIdx = pending.filter(function (p) { return p < lo || p > hi; });
    for (var r3 = 0; r3 < restIdx.length; r3 += 2) queue.push(restIdx.slice(r3, r3 + 2));
    var analyzing = true;
    var qi = 0;
    (function nextBatch() {
      if (qi >= queue.length) {
        analyzing = false;
        finishState({ done: true, items: items });
        return;
      }
      compute(queue[qi]);
      qi++;
      later(nextBatch);
    })();
    return { analyzing: analyzing, items: items };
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
    zoneName: zoneName,
    coordName: coordName,
    patternLabel: patternLabel,
    mistakePatternLabel: mistakePatternLabel,
    detectPattern: detectPattern,
    diagnoseMove: diagnoseMove,
    diagnoseTimeline: diagnoseTimeline,
    analyzeDanger: analyzeDanger,
    hintLayers: hintLayers,
    clearDiagSessions: function () { diagSessions.clear(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
