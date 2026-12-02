/* 极简围棋规则引擎：提子、气、自杀判定、打劫禁着 */
(function (global) {
  'use strict';

  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  var EMPTY = 0, BLACK = 1, WHITE = 2;

  function createBoard(size) {
    var b = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      for (var x = 0; x < size; x++) row.push(EMPTY);
      b.push(row);
    }
    return b;
  }

  function clone(board) {
    return board.map(function (row) { return row.slice(); });
  }

  function inBounds(board, x, y) {
    return y >= 0 && y < board.length && x >= 0 && x < board.length;
  }

  function neighbors(x, y) {
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      out.push([x + DIRS[i][0], y + DIRS[i][1]]);
    }
    return out;
  }

  function groupAt(board, x, y) {
    var color = board[y][x];
    if (!color) return { color: EMPTY, stones: [], liberties: [] };
    var seen = {};
    var stack = [[x, y]];
    var stones = [];
    var libSet = {};
    seen[x + ',' + y] = true;
    while (stack.length) {
      var cur = stack.pop();
      stones.push(cur);
      var ns = neighbors(cur[0], cur[1]);
      for (var i = 0; i < ns.length; i++) {
        var nx = ns[i][0], ny = ns[i][1];
        if (!inBounds(board, nx, ny)) continue;
        var v = board[ny][nx];
        if (v === EMPTY) {
          libSet[nx + ',' + ny] = true;
        } else if (v === color && !seen[nx + ',' + ny]) {
          seen[nx + ',' + ny] = true;
          stack.push([nx, ny]);
        }
      }
    }
    var liberties = Object.keys(libSet).map(function (k) {
      var p = k.split(',');
      return [Number(p[0]), Number(p[1])];
    });
    return { color: color, stones: stones, liberties: liberties };
  }

  function libertyCount(board, x, y) {
    return groupAt(board, x, y).liberties.length;
  }

  function sameGroup(board, a, b) {
    var x = a[0], y = a[1];
    if (!inBounds(board, x, y) || !board[y][x]) return false;
    var g = groupAt(board, x, y);
    for (var i = 0; i < g.stones.length; i++) {
      if (g.stones[i][0] === b[0] && g.stones[i][1] === b[1]) return true;
    }
    return false;
  }

  /**
   * 落子，返回 { ok, reason, board, captured, ko }
   * reason: occupied | suicide | out | ko
   * opts.koPoint: 本轮禁止立即回提的点 [x, y]
   */
  function play(board, x, y, color, opts) {
    if (!inBounds(board, x, y)) return { ok: false, reason: 'out' };
    if (board[y][x] !== EMPTY) return { ok: false, reason: 'occupied' };
    if (opts && opts.koPoint && opts.koPoint[0] === x && opts.koPoint[1] === y) {
      return { ok: false, reason: 'ko' };
    }
    var nb = clone(board);
    nb[y][x] = color;
    var opp = color === BLACK ? WHITE : BLACK;
    var captured = [];
    var ns = neighbors(x, y);
    for (var i = 0; i < ns.length; i++) {
      var nx = ns[i][0], ny = ns[i][1];
      if (!inBounds(nb, nx, ny)) continue;
      if (nb[ny][nx] === opp) {
        var g = groupAt(nb, nx, ny);
        if (g.liberties.length === 0) {
          for (var j = 0; j < g.stones.length; j++) {
            var s = g.stones[j];
            nb[s[1]][s[0]] = EMPTY;
            captured.push([s[0], s[1]]);
          }
        }
      }
    }
    if (captured.length === 0) {
      var own = groupAt(nb, x, y);
      if (own.liberties.length === 0) return { ok: false, reason: 'suicide' };
    }
    var koPoint = null;
    if (captured.length === 1) {
      var ownGroup = groupAt(nb, x, y);
      if (ownGroup.stones.length === 1 && ownGroup.liberties.length === 1) {
        koPoint = captured[0];
      }
    }
    return { ok: true, reason: null, board: nb, captured: captured, ko: koPoint };
  }

  function countColor(board, color) {
    var n = 0;
    for (var y = 0; y < board.length; y++) {
      for (var x = 0; x < board.length; x++) {
        if (board[y][x] === color) n++;
      }
    }
    return n;
  }

  function hasStone(board, x, y, color) {
    return inBounds(board, x, y) && board[y][x] === color;
  }

  /* ---------------- 棋块收集与眼位 ---------------- */

  /** 收集棋盘上所有棋块：[{ color, stones, liberties, eyes }] */
  function collectGroups(board) {
    var n = board.length;
    var seen = {};
    var groups = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var c = board[y][x];
        if (c === EMPTY || seen[x + ',' + y]) continue;
        var g = groupAt(board, x, y);
        for (var i = 0; i < g.stones.length; i++) seen[g.stones[i].join(',')] = true;
        g.eyes = countEyes(board, g);
        groups.push(g);
      }
    }
    return groups;
  }

  /** 判断 (x,y) 是否为 color 的真眼（空点） */
  function eyeAt(board, x, y, color) {
    if (!inBounds(board, x, y) || board[y][x] !== EMPTY) return false;
    var opp = color === BLACK ? WHITE : BLACK;
    var n = board.length;
    var orth = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var i = 0; i < orth.length; i++) {
      var ox = x + orth[i][0], oy = y + orth[i][1];
      if (inBounds(board, ox, oy) && board[oy][ox] === opp) return false;
    }
    var diag = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    var oppDiag = 0, outDiag = 0;
    for (var d = 0; d < diag.length; d++) {
      var dx = x + diag[d][0], dy = y + diag[d][1];
      if (!inBounds(board, dx, dy)) outDiag++;
      else if (board[dy][dx] === opp) oppDiag++;
    }
    if (outDiag >= 2) return oppDiag === 0;   /* 角上：对角不能有对方子 */
    return oppDiag <= 1;                       /* 边 / 中央：最多一个对方对角 */
  }

  /** 数一个棋块拥有的真眼数 */
  function countEyes(board, group) {
    var eyes = [];
    for (var i = 0; i < group.liberties.length; i++) {
      var p = group.liberties[i];
      if (eyeAt(board, p[0], p[1], group.color)) eyes.push(p);
    }
    return eyes;
  }

  /**
   * 棋块状态：alive（两只真眼）| dead（明显死）| seki（双活）| unsettled
   * 教学用途的简化判定，终局数子以此为准。
   */
  function groupStatus(board, x, y) {
    var g = groupAt(board, x, y);
    if (!g.color) return null;
    if (countEyes(board, g).length >= 2) return 'alive';

    var opp = g.color === BLACK ? WHITE : BLACK;
    /* 双活：与相邻对方块共享 >=2 口公气，且对方也无两只眼 */
    var shared = false;
    for (var i = 0; i < g.liberties.length; i++) {
      var lp = g.liberties[i];
      var ns = neighbors(lp[0], lp[1]);
      for (var j = 0; j < ns.length; j++) {
        var nx = ns[j][0], ny = ns[j][1];
        if (!inBounds(board, nx, ny) || board[ny][nx] !== opp) continue;
        var og = groupAt(board, nx, ny);
        if (countEyes(board, og).length >= 2) continue;
        var common = 0;
        for (var k = 0; k < og.liberties.length; k++) {
          var q = og.liberties[k];
          for (var m = 0; m < g.liberties.length; m++) {
            if (g.liberties[m][0] === q[0] && g.liberties[m][1] === q[1]) { common++; break; }
          }
        }
        if (common >= 2 && g.liberties.length >= 2) { shared = true; break; }
      }
      if (shared) break;
    }
    if (shared) return 'seki';
    if (g.liberties.length <= 1) return 'dead';
    return 'unsettled';
  }

  /* ---------------- 终局数子（中国规则：子 + 空，含死子判定） ---------------- */

  /**
   * 终局数子。先移除明显死子，再数子与空。
   * @returns {{black:number, white:number, komi:number, territory:{b,w}, dead:{b,w}, neutral:number}}
   */
  function estimateScore(board, komi) {
    var n = board.length;
    var work = clone(board);
    var deadB = 0, deadW = 0;

    /* 反复移除「无两只眼且气 <= 1」的块，直到稳定 */
    var changed = true;
    while (changed) {
      changed = false;
      var groups = collectGroups(work);
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        var eyes = countEyes(work, g);
        if (eyes.length >= 2) continue;
        if (g.liberties.length > 1) continue;
        for (var s = 0; s < g.stones.length; s++) {
          var st = g.stones[s];
          if (work[st[1]][st[0]] !== EMPTY) {
            work[st[1]][st[0]] = EMPTY;
            if (g.color === BLACK) deadB++; else deadW++;
            changed = true;
          }
        }
      }
    }

    /* 数空点归属 */
    var seen = {};
    var terrB = 0, terrW = 0, neutral = 0;
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var v = work[y][x];
        var key = x + ',' + y;
        if (v !== EMPTY) continue;
        if (seen[key]) continue;
        var stack = [[x, y]], count = 0, touchB = false, touchW = false;
        seen[key] = true;
        while (stack.length) {
          var cur = stack.pop();
          count++;
          var ns = neighbors(cur[0], cur[1]);
          for (var d = 0; d < ns.length; d++) {
            var nx = ns[d][0], ny = ns[d][1];
            if (!inBounds(work, nx, ny) || seen[nx + ',' + ny]) continue;
            var nv = work[ny][nx];
            if (nv === EMPTY) { seen[nx + ',' + ny] = true; stack.push([nx, ny]); }
            else if (nv === BLACK) touchB = true;
            else touchW = true;
          }
        }
        if (touchB && !touchW) terrB += count;
        else if (touchW && !touchB) terrW += count;
        else neutral += count;
      }
    }

    var black = countColor(work, BLACK) + terrB;
    var white = countColor(work, WHITE) + terrW + (komi || 0);
    return {
      black: black, white: white, komi: komi || 0,
      stones: { b: countColor(work, BLACK), w: countColor(work, WHITE) },
      territory: { b: terrB, w: terrW },
      dead: { b: deadB, w: deadW },
      neutral: neutral
    };
  }

  /* ---------------- 合法落点 ---------------- */

  /** 返回 color 的所有合法落点 [{x,y}]（含打劫禁着判断） */
  function legalMoves(board, color, koPoint) {
    var n = board.length;
    var out = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (board[y][x] !== EMPTY) continue;
        var r = play(board, x, y, color, { koPoint: koPoint || null });
        if (r.ok) out.push({ x: x, y: y });
      }
    }
    return out;
  }

  /** 序列化 / 反序列化棋盘，用于断点续玩 */
  function encode(board) {
    return board.map(function (row) {
      return row.map(function (v) { return v; }).join('');
    }).join('/');
  }

  function decode(str, size) {
    if (typeof str !== 'string') return createBoard(size);
    var rows = str.split('/');
    if (rows.length !== size) return createBoard(size);
    var b = [];
    for (var y = 0; y < size; y++) {
      if (rows[y].length !== size) return createBoard(size);
      var row = [];
      for (var x = 0; x < size; x++) {
        var v = Number(rows[y][x]);
        row.push(v === 1 || v === 2 ? v : 0);
      }
      b.push(row);
    }
    return b;
  }

  global.Go = {
    EMPTY: EMPTY,
    BLACK: BLACK,
    WHITE: WHITE,
    createBoard: createBoard,
    clone: clone,
    inBounds: inBounds,
    neighbors: neighbors,
    groupAt: groupAt,
    libertyCount: libertyCount,
    sameGroup: sameGroup,
    play: play,
    countColor: countColor,
    hasStone: hasStone,
    collectGroups: collectGroups,
    eyeAt: eyeAt,
    countEyes: countEyes,
    groupStatus: groupStatus,
    estimateScore: estimateScore,
    legalMoves: legalMoves,
    encode: encode,
    decode: decode
  };
})(typeof window !== 'undefined' ? window : globalThis);
