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
    encode: encode,
    decode: decode
  };
})(window);
