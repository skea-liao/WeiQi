/* 对局 AI：面向初学者的启发式围棋机器人（吃子 / 自救 / 打吃 / 一步预判） */
(function (global) {
  'use strict';

  var Go = global.Go;
  if (!Go) return;

  var EMPTY = 0, BLACK = 1, WHITE = 2;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  /* 三档难度：入门会漏招，进阶稳定，挑战会算一步 */
  var CONFIG = {
    easy:   { noise: 28, topK: 9, greedy: 0.32, missCapture: 0.50, missSave: 0.60, missLife: 0.65, lookahead: false, lifeW: 0 },
    normal: { noise: 10, topK: 4, greedy: 0.72, missCapture: 0.00, missSave: 0.00, missLife: 0.00, lookahead: true,  lifeW: 1 },
    hard:   { noise: 3,  topK: 2, greedy: 0.95, missCapture: 0.00, missSave: 0.00, missLife: 0.00, lookahead: true,  lifeW: 1 }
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

  /**
   * 候选点：由 Go.legalMoves 给出全部合法点（排除自杀与打劫），再优先保留已有棋子附近的点。
   * 附近点不足时回退到稍远范围，仍不足则用全部合法点，保证吃子点一定在候选内。
   */
  function candidates(board, stones, color, koPoint) {
    var n = board.length;
    if (!stones.length) {
      var hs = hoshi(n);
      var first = hs.length ? hs : [[(n - 1) >> 1, (n - 1) >> 1]];
      return first.map(function (p) { return { x: p[0], y: p[1] }; });
    }
    var legal = Go.legalMoves(board, color, koPoint || null).filter(function (p) {
      return board[p.y][p.x] === EMPTY;
    });
    function within(p, rad) {
      for (var i = 0; i < stones.length; i++) {
        if (Math.max(Math.abs(p.x - stones[i][0]), Math.abs(p.y - stones[i][1])) <= rad) return true;
      }
      return false;
    }
    var near = legal.filter(function (p) { return within(p, 2); });
    if (near.length < 6) near = legal.filter(function (p) { return within(p, 3); });
    if (!near.length) near = legal;
    return near;
  }

  /* 相邻且去重后的棋块锚点 */
  function adjacentGroups(board, x, y, targetColor) {
    var out = [], seen = {};
    for (var d = 0; d < DIRS.length; d++) {
      var nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!inBounds(board, nx, ny) || board[ny][nx] !== targetColor) continue;
      var g = Go.groupAt(board, nx, ny);
      if (!g.stones.length) continue;
      var key = g.stones[0].join(',');
      if (seen[key]) continue;
      seen[key] = true;
      out.push(g.stones[0]);
    }
    return out;
  }

  /* analyzeLife 结果缓存：同一盘搜索内复用，避免每个候选点重复计算 */
  var LIFE_CACHE = {};

  function lifeKey(board, anchor, attacker, toMove) {
    return Go.encode(board) + '|' + anchor[0] + ',' + anchor[1] + '|' + attacker + '|' + toMove;
  }

  /**
   * 死活评估：对 anchor 处的棋块做局部搜索。
   * @param attacker 主动进攻方颜色；@param toMove 轮到谁先走
   * 异常或引擎缺失时返回 null（不影响原有启发式）
   */
  function lifeStatus(board, anchor, attacker, toMove) {
    var key = lifeKey(board, anchor, attacker, toMove);
    if (LIFE_CACHE[key]) return LIFE_CACHE[key];
    try {
      /* 对局实时性优先：限定更浅的深度与更少节点，只做「会不会死」的快速判断 */
      var r = Go.analyzeLife(board, anchor[0], anchor[1], {
        attacker: attacker, toMove: toMove, depth: 5, maxNodes: 90, radius: 1
      });
      LIFE_CACHE[key] = r;
      return r;
    } catch (e) {
      return null;
    }
  }

  /** 开始一手新的选择前清空死活缓存（棋盘已变，旧结果不再有效） */
  function resetLifeCache() { LIFE_CACHE = {}; }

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
    var x = p.x, y = p.y, n = board.length;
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

    /* 死活奖惩：自己的棋不死，对方的棋要死（由 analyzeLife 判定，避免送死送吃）
       只在「有嫌疑」时才算：自己气紧、或对方被打吃/只剩两口气，保证实时性 */
    if (opts.lifeW) {
      var lifeScore = 0;
      var oppFirst = color === BLACK ? WHITE : BLACK;
      var selfFirst = color;

      /* 落子后自己这块棋：只有被打吃（一口气）时才有必死嫌疑，需确认会不会死 */
      if (libs <= 1) {
        var ownLife = lifeStatus(res.board, [x, y], opp, oppFirst);
        if (ownLife && ownLife.status === 'dead') lifeScore -= 160;
      }

      /* 相邻对方棋块：轮到对方先走也还是死的，说明已经吃住 */
      var oppGroups = adjacentGroups(res.board, x, y, opp);
      for (var gi = 0; gi < oppGroups.length; gi++) {
        var og2 = Go.groupAt(res.board, oppGroups[gi][0], oppGroups[gi][1]);
        if (og2.liberties.length > 3) continue;
        var ol = lifeStatus(res.board, oppGroups[gi], color, selfFirst);
        if (ol && ol.status === 'dead') lifeScore += 90;
      }
      /* 相邻己方棋块（不含刚落的子）：别把同伴送死 */
      var ownGroups = adjacentGroups(board, x, y, color);
      for (var gj = 0; gj < ownGroups.length; gj++) {
        var sg = Go.groupAt(res.board, ownGroups[gj][0], ownGroups[gj][1]);
        if (sg.liberties.length > 3) continue;
        var sl = lifeStatus(res.board, ownGroups[gj], opp, oppFirst);
        if (sl && sl.status === 'dead') lifeScore -= 90;
      }
      score += lifeScore * opts.lifeW;
    }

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
    resetLifeCache();
    var cands = candidates(board, stones, color, opts.koPoint);
    if (!cands.length) return null;

    var evalOpts = {
      koPoint: opts.koPoint || null,
      captureW: Math.random() < cfg.missCapture ? 0.04 : 1,
      saveW: Math.random() < cfg.missSave ? 0 : 1,
      /* 入门会「看不清死活」，偶尔忽略死活奖惩；进阶与挑战始终计算 */
      lifeW: cfg.lifeW * (Math.random() < cfg.missLife ? 0 : 1),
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
