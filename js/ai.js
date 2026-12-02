/* 对局 AI：面向初学者的启发式围棋机器人（吃子 / 自救 / 打吃 / 一步预判） */
(function (global) {
  'use strict';

  var Go = global.Go;
  if (!Go) return;

  var EMPTY = 0, BLACK = 1, WHITE = 2;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  /* 三档难度：入门会漏招，进阶稳定，挑战会算一步 */
  var CONFIG = {
    easy:   { noise: 28, topK: 9, greedy: 0.32, missCapture: 0.50, missSave: 0.60, lookahead: false },
    normal: { noise: 10, topK: 4, greedy: 0.72, missCapture: 0.00, missSave: 0.00, lookahead: true },
    hard:   { noise: 3,  topK: 2, greedy: 0.95, missCapture: 0.00, missSave: 0.00, lookahead: true }
  };

  function inBounds(board, x, y) {
    return y >= 0 && y < board.length && x >= 0 && x < board.length;
  }

  /* 星位 */
  function hoshi(n) {
    var pts = [];
    if (n === 19) {
      [3, 9, 15].forEach(function (a) {
        [3, 9, 15].forEach(function (b) { pts.push([a, b]); });
      });
    } else if (n === 13) {
      [3, 6, 9].forEach(function (a) {
        [3, 6, 9].forEach(function (b) { pts.push([a, b]); });
      });
    } else if (n === 9) {
      pts = [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]];
    } else if (n === 7) {
      pts = [[2, 2], [4, 2], [3, 3], [2, 4], [4, 4]];
    } else if (n === 5) {
      pts = [[2, 2]];
    }
    return pts;
  }

  function stoneList(board) {
    var out = [];
    for (var y = 0; y < board.length; y++) {
      for (var x = 0; x < board.length; x++) {
        if (board[y][x] !== EMPTY) out.push([x, y]);
      }
    }
    return out;
  }

  /* 候选点：只考虑已有棋子附近，避免无意义远手，也保证吃子在候选内 */
  function candidates(board, stones) {
    var n = board.length;
    if (!stones.length) {
      var hs = hoshi(n);
      return hs.length ? hs : [[(n - 1) >> 1, (n - 1) >> 1]];
    }
    var empties = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (board[y][x] === EMPTY) empties.push([x, y]);
      }
    }
    function within(p, rad) {
      for (var i = 0; i < stones.length; i++) {
        if (Math.max(Math.abs(p[0] - stones[i][0]), Math.abs(p[1] - stones[i][1])) <= rad) return true;
      }
      return false;
    }
    var near = empties.filter(function (p) { return within(p, 2); });
    if (near.length < 6) near = empties.filter(function (p) { return within(p, 3); });
    if (!near.length) near = empties;
    return near;
  }

  /* 这个空点所在的空区归谁：全被一方包围就属于那方，否则 0 */
  function regionOwner(board, x, y) {
    var stack = [[x, y]], seen = {}, count = 0;
    var touchB = false, touchW = false;
    seen[x + ',' + y] = true;
    while (stack.length) {
      var cur = stack.pop();
      count++;
      for (var d = 0; d < DIRS.length; d++) {
        var nx = cur[0] + DIRS[d][0], ny = cur[1] + DIRS[d][1];
        if (!inBounds(board, nx, ny)) continue;
        var v = board[ny][nx];
        if (v === BLACK) touchB = true;
        else if (v === WHITE) touchW = true;
        else if (!seen[nx + ',' + ny]) { seen[nx + ',' + ny] = true; stack.push([nx, ny]); }
      }
    }
    if (touchB && !touchW) return { color: BLACK, size: count };
    if (touchW && !touchB) return { color: WHITE, size: count };
    return { color: 0, size: count };
  }

  function evaluate(board, p, color, opts) {
    var x = p[0], y = p[1], n = board.length;
    var opp = color === BLACK ? WHITE : BLACK;
    var res = Go.play(board, x, y, color, { koPoint: opts.koPoint });
    if (!res.ok) return null;

    var score = 0;
    score += res.captured.length * 150 * opts.captureW;

    /* 救活自己只剩一口气的棋块 */
    var saved = 0;
    for (var d = 0; d < DIRS.length; d++) {
      var nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!inBounds(board, nx, ny) || board[ny][nx] !== color) continue;
      var g = Go.groupAt(board, nx, ny);
      if (g.liberties.length === 1) saved += g.stones.length;
    }
    score += saved * 115 * opts.saveW;

    /* 落子后自己这块棋的气 */
    var own = Go.groupAt(res.board, x, y);
    var libs = own.liberties.length;
    if (libs === 1) score -= 105;
    else if (libs === 2) score += 7;
    else score += Math.min(libs, 6) * 3;
    score += Math.min(own.stones.length, 6) * 4;

    /* 贴着自己 / 贴着对方 */
    var ownAdj = 0, oppAdj = 0;
    for (var d2 = 0; d2 < DIRS.length; d2++) {
      var mx = x + DIRS[d2][0], my = y + DIRS[d2][1];
      if (!inBounds(board, mx, my)) continue;
      if (board[my][mx] === color) ownAdj++;
      else if (board[my][mx] === opp) oppAdj++;
    }
    score += ownAdj * 6 + oppAdj * 5;

    /* 打吃对方 */
    var threats = 0;
    for (var d3 = 0; d3 < DIRS.length; d3++) {
      var tx = x + DIRS[d3][0], ty = y + DIRS[d3][1];
      if (!inBounds(res.board, tx, ty) || res.board[ty][tx] !== opp) continue;
      var og = Go.groupAt(res.board, tx, ty);
      if (og.liberties.length === 1) threats += og.stones.length;
      else if (og.liberties.length === 2) threats += 0.5;
    }
    score += threats * 22;

    /* 边角偏好：三四线好，一线差（小棋盘不惩罚） */
    if (n >= 9) {
      var dist = Math.min(x, y, n - 1 - x, n - 1 - y);
      if (dist === 0) score -= 10;
      else if (dist === 1) score -= 2;
      else if (dist === 2) score += 5;
      else if (dist === 3) score += 4;
    }

    /* 开局占星位 */
    if (opts.early) {
      for (var h = 0; h < opts.hoshi.length; h++) {
        if (opts.hoshi[h][0] === x && opts.hoshi[h][1] === y) { score += 30; break; }
      }
    }

    /* 往自己的空里填子没有收益，往对方空里填也没有，只是送棋 */
    if (!res.captured.length && saved === 0) {
      var owner = regionOwner(board, x, y);
      if (owner.color === color) score -= 70;
      else if (owner.color === opp) score -= 45;
    }

    /* 一步预判：下完后对方能不能马上吃掉我们一块 */
    if (opts.lookahead) {
      var danger = 0;
      var seen = {};
      for (var d4 = 0; d4 < DIRS.length; d4++) {
        var ax = x + DIRS[d4][0], ay = y + DIRS[d4][1];
        if (!inBounds(res.board, ax, ay) || res.board[ay][ax] !== color) continue;
        var ag = Go.groupAt(res.board, ax, ay);
        if (ag.liberties.length !== 1) continue;
        var key = ag.stones[0].join(',');
        if (seen[key]) continue;
        seen[key] = true;
        var lib = ag.liberties[0];
        var kill = Go.play(res.board, lib[0], lib[1], opp, {});
        if (kill.ok && kill.captured.length) danger += kill.captured.length;
      }
      score -= danger * 120;
    }

    return { score: score, x: x, y: y };
  }

  /**
   * 选择一手。
   * @returns {{x:number,y:number}|null} null 表示停一手
   */
  function chooseMove(board, color, opts) {
    opts = opts || {};
    var cfg = CONFIG[opts.difficulty] || CONFIG.easy;
    var stones = stoneList(board);
    var cands = candidates(board, stones);
    if (!cands.length) return null;

    var evalOpts = {
      koPoint: opts.koPoint || null,
      captureW: Math.random() < cfg.missCapture ? 0.04 : 1,
      saveW: Math.random() < cfg.missSave ? 0 : 1,
      lookahead: cfg.lookahead,
      early: stones.length < board.length,
      hoshi: hoshi(board.length)
    };

    var scored = [];
    for (var i = 0; i < cands.length; i++) {
      var r = evaluate(board, cands[i], color, evalOpts);
      if (!r) continue;
      r.score += (Math.random() * 2 - 1) * cfg.noise;
      scored.push(r);
    }
    if (!scored.length) return null;
    scored.sort(function (a, b) { return b.score - a.score; });

    /* 全盘都不划算时停一手，交给对手 */
    if (scored[0].score < -25 && stones.length > board.length) return null;

    var pool = scored.slice(0, Math.min(cfg.topK, scored.length));
    pool = pool.filter(function (m) { return m.score >= pool[0].score - 80; });
    if (!pool.length) pool = [scored[0]];

    var idx = 0;
    if (pool.length > 1 && Math.random() > cfg.greedy) {
      idx = 1 + Math.floor(Math.random() * (pool.length - 1));
    }
    var pick = pool[idx] || pool[0];
    return { x: pick.x, y: pick.y };
  }

  /* 中国规则点目：子 + 围空 */
  function score(board) {
    var n = board.length;
    var res = { black: 0, white: 0, territory: { b: 0, w: 0 }, neutral: 0 };
    var seen = [];
    for (var y = 0; y < n; y++) {
      seen.push([]);
      for (var x = 0; x < n; x++) seen[y].push(false);
    }
    for (var yy = 0; yy < n; yy++) {
      for (var xx = 0; xx < n; xx++) {
        var v = board[yy][xx];
        if (v === BLACK) { res.black++; continue; }
        if (v === WHITE) { res.white++; continue; }
        if (seen[yy][xx]) continue;

        var stack = [[xx, yy]], count = 0, touchB = false, touchW = false;
        seen[yy][xx] = true;
        while (stack.length) {
          var cur = stack.pop();
          count++;
          for (var d = 0; d < DIRS.length; d++) {
            var nx = cur[0] + DIRS[d][0], ny = cur[1] + DIRS[d][1];
            if (!inBounds(board, nx, ny) || seen[ny][nx]) continue;
            var nv = board[ny][nx];
            if (nv === EMPTY) { seen[ny][nx] = true; stack.push([nx, ny]); }
            else if (nv === BLACK) touchB = true;
            else touchW = true;
          }
        }
        if (touchB && !touchW) res.territory.b += count;
        else if (touchW && !touchB) res.territory.w += count;
        else res.neutral += count;
      }
    }
    return res;
  }

  global.GoAI = {
    chooseMove: chooseMove,
    score: score,
    estimate: function (board, komi) { return Go.estimateScore(board, komi); },
    legalMoves: function (board, color, koPoint) { return Go.legalMoves(board, color, koPoint); },
    groupStatus: function (board, x, y) { return Go.groupStatus(board, x, y); },
    hoshi: hoshi
  };
})(typeof window !== 'undefined' ? window : globalThis);
