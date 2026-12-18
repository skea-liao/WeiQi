/* 对局 AI：面向初学者的启发式围棋机器人（吃子 / 自救 / 打吃 / 一步预判） */
(function (global) {
  'use strict';

  var Go = global.Go;
  if (!Go) return;

  var EMPTY = 0, BLACK = 1, WHITE = 2;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  /* 三档难度：初级对齐旧高级基线；中级加宽两层推演；高级三层推演且零随机。 */
  var CONFIG = {
    novice:       { noise: 4, topK: 2, greedy: 0.95, missCapture: 0.00, missSave: 0.00, missLife: 0.00, lookahead: true, lifeW: 1, patternW: 0.9, search: true, searchNodes: 300, oppTop: 3, selfTop: 1, depth: 2 },
    intermediate: { noise: 2, topK: 2, greedy: 0.98, missCapture: 0.00, missSave: 0.00, missLife: 0.00, lookahead: true, lifeW: 1, patternW: 1.0, search: true, searchNodes: 600, oppTop: 5, selfTop: 2, depth: 2 },
    advanced:     { noise: 0, topK: 1, greedy: 1.00, missCapture: 0.00, missSave: 0.00, missLife: 0.00, lookahead: true, lifeW: 1, patternW: 1.0, search: true, searchNodes: 1000, oppTop: 5, selfTop: 3, depth: 3 }
  };
  /* 旧档 → 新档（读取时归一，不迁移不回写存档） */
  var LEGACY_LEVEL = {
    easy: 'novice', normal: 'intermediate', hard: 'advanced',
    beginner: 'novice', novice: 'novice', intermediate: 'intermediate',
    advanced: 'advanced', master: 'advanced'
  };
  function normalizeLevel(diff) {
    if (CONFIG[diff]) return diff;
    return LEGACY_LEVEL[diff] || 'intermediate';
  }

  function inBounds(board, x, y) {
    return y >= 0 && y < board.length && x >= 0 && x < board.length;
  }

  /* 完整评估（含死活搜索）的候选数量下限：候选多时也不只看 topK，避免漏掉大局观的一手 */
  var DEEP_MIN = 12;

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
  /* 全局大场点：空区中心、星位、拆边点（己方棋子 2 格外向外拆点）。
   * 只在「棋子附近 2–3 格」之外追加，不改战术启发式，用于修掉「不会占大场」。 */
  function bigPoints(board, color) {
    var n = board.length;
    var out = [];
    var seen = {};
    function add(x, y, size) {
      if (x < 0 || y < 0 || x >= n || y >= n) return;
      if (board[y][x] !== EMPTY) return;
      var key = x + ',' + y;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ x: x, y: y, size: size });
    }
    /* 星位（未占） */
    hoshi(n).forEach(function (h) { add(h[0], h[1]); });
    /* 拆边点：己方棋子沿直线 2 格外（跳过 1 格）的向外拆点 */
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (board[y][x] !== color) continue;
        for (var d = 0; d < 4; d++) {
          var mx = x + DIRS[d][0], my = y + DIRS[d][1];
          var ex = x + DIRS[d][0] * 2, ey = y + DIRS[d][1] * 2;
          if (mx >= 0 && my >= 0 && mx < n && my < n && board[my][mx] === EMPTY) add(ex, ey);
        }
      }
    }
    /* 空区中心：每个不少于 4 目的空区取几何中心最近的空点 */
    var regionSeen = {};
    for (var ry = 0; ry < n; ry++) {
      for (var rx = 0; rx < n; rx++) {
        if (board[ry][rx] !== EMPTY || regionSeen[rx + ',' + ry]) continue;
        var stack = [[rx, ry]], pts = [];
        regionSeen[rx + ',' + ry] = true;
        while (stack.length) {
          var cur = stack.pop();
          pts.push(cur);
          for (var k = 0; k < 4; k++) {
            var nx = cur[0] + DIRS[k][0], ny = cur[1] + DIRS[k][1];
            if (!inBounds(board, nx, ny)) continue;
            if (board[ny][nx] === EMPTY && !regionSeen[nx + ',' + ny]) {
              regionSeen[nx + ',' + ny] = true;
              stack.push([nx, ny]);
            }
          }
        }
        if (pts.length >= 4) {
          var cx = 0, cy = 0;
          for (var i = 0; i < pts.length; i++) { cx += pts[i][0]; cy += pts[i][1]; }
          cx = Math.round(cx / pts.length);
          cy = Math.round(cy / pts.length);
          var best = null, bestD = Infinity;
          for (var j = 0; j < pts.length; j++) {
            var dd = (pts[j][0] - cx) * (pts[j][0] - cx) + (pts[j][1] - cy) * (pts[j][1] - cy);
            if (dd < bestD) { bestD = dd; best = pts[j]; }
          }
          if (best) add(best[0], best[1], pts.length);
        }
      }
    }
    return out;
  }

  /* 大场价值分档（§3.3）：空区规模越大，作为全局大场点时轻奖励越高
   * ≥12 目 +28；≥6 目 +18；其余 +8 */
  function bigBonusSize(size) {
    if (size >= 12) return 28;
    if (size >= 6) return 18;
    return 8;
  }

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
        var s = stones[i];
        if (Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y)) <= rad) return true;
      }
      return false;
    }
    var near = legal.filter(function (p) { return within(p, 2); });
    if (near.length < 6) near = legal.filter(function (p) { return within(p, 3); });
    if (!near.length) near = legal;
    /* 追加全局大场点（去重），战术强点仍由 evaluate 排序优先 */
    var bigSet = {};
    bigPoints(board, color).forEach(function (b) { bigSet[b.x + ',' + b.y] = true; });
    var all = near.slice();
    near.forEach(function (p) { delete bigSet[p.x + ',' + p.y]; });
    Object.keys(bigSet).forEach(function (key) {
      var parts = key.split(',');
      all.push({ x: +parts[0], y: +parts[1] });
    });
    return all;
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

  /* 5×5 邻域（Chebyshev 半径 2）内某色的棋子列表（空棋盘邻域按边界补零） */
  function nbStones(board, x, y, color, r) {
    var out = [];
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        var mx = x + dx, my = y + dy;
        if (mx < 0 || my < 0 || mx >= board.length || my >= board.length) continue;
        if (board[my][mx] === color) out.push([mx, my]);
      }
    }
    return out;
  }

  /* 同线两子间隔 2–3 格（距离 3–4）且中间无对方打断 → 正常拆型（己方拆二拆三） */
  function hasSplitPair(board, x, y, color) {
    var own = nbStones(board, x, y, color, 2);
    for (var i = 0; i < own.length; i++) {
      var a = own[i];
      for (var j = i + 1; j < own.length; j++) {
        var b = own[j];
        if (a[0] !== b[0] && a[1] !== b[1]) continue; /* 必须同线 */
        var d = a[0] === b[0] ? Math.abs(a[1] - b[1]) : Math.abs(a[0] - b[0]);
        if (d !== 3 && d !== 4) continue;
        var midOpp = false;
        if (a[0] === b[0]) {
          var lo = Math.min(a[1], b[1]) + 1, hi = Math.max(a[1], b[1]) - 1;
          for (var m = lo; m <= hi; m++) if (board[m][a[0]] !== EMPTY && board[m][a[0]] !== color) { midOpp = true; break; }
        } else {
          var lo = Math.min(a[0], b[0]) + 1, hi = Math.max(a[0], b[0]) - 1;
          for (var c = lo; c <= hi; c++) if (board[y][c] !== EMPTY && board[y][c] !== color) { midOpp = true; break; }
        }
        if (!midOpp) return true;
      }
    }
    return false;
  }

  /* 己方两子同线相邻（距离 1）且沿该线附近无对方打断 → 可拆出（立二拆三） */
  function splitLineClean(board, x, y, a, b, color) {
    var hasOpp = false;
    if (a[0] === b[0]) {
      var along = a[0];
      var lo = Math.min(a[1], b[1]) - 3, hi = Math.max(a[1], b[1]) + 3;
      for (var m = lo; m <= hi; m++) {
        if (!inBounds(board, m, along)) break;
        var v = board[m][along];
        if (v !== EMPTY && v !== color) { hasOpp = true; break; }
      }
    } else {
      var along = y;
      var lo = Math.min(a[0], b[0]) - 3, hi = Math.max(a[0], b[0]) + 3;
      for (var c = lo; c <= hi; c++) {
        var v = board[along][c];
        if (v !== EMPTY && v !== color) { hasOpp = true; break; }
      }
    }
    return !hasOpp;
  }

  function hasStandSplit(board, x, y, color) {
    var own = nbStones(board, x, y, color, 2);
    for (var i = 0; i < own.length; i++) {
      var a = own[i];
      for (var j = i + 1; j < own.length; j++) {
        var b = own[j];
        if (a[0] !== b[0] && a[1] !== b[1]) continue;
        var d = a[0] === b[0] ? Math.abs(a[1] - b[1]) : Math.abs(a[0] - b[0]);
        if (d !== 1) continue;
        if (!splitLineClean(board, x, y, a, b, color)) continue;
        var split;
        if (a[0] === b[0]) {
          var yMin = Math.min(a[1], b[1]), yMax = Math.max(a[1], b[1]);
          split = [yMin - 3, yMin - 4, yMax + 3, yMax + 4];
        } else {
          var xMin = Math.min(a[0], b[0]), xMax = Math.max(a[0], b[0]);
          split = [xMin - 3, xMin - 4, xMax + 3, xMax + 4];
        }
        for (var k = 0; k < split.length; k++) {
          var sx = split[k];
          var ex = a[0] === b[0] ? a[0] : split[k];
          if (sx < 0 || sx >= board.length) continue;
          if (board[sx][ex] === EMPTY) return true;
        }
      }
    }
    return false;
  }

  /* 己方四子成方（2×2）；角部 2×2 不判（角部后置，仅中腹/边判定） */
  function twoByTwo(board, x, y, color) {
    var n = board.length;
    for (var px = 0; px + 1 < n; px++) {
      for (var py = 0; py + 1 < n; py++) {
        if (board[py][px] === color && board[py][px + 1] === color &&
            board[py + 1][px] === color && board[py + 1][px + 1] === color) return true;
      }
    }
    return false;
  }

  function cornerOfCell(n, x, y) {
    if (x <= 1 && y <= 1) return true;
    if (x <= 1 && y >= n - 2) return true;
    if (x >= n - 2 && y <= 1) return true;
    if (x >= n - 2 && y >= n - 2) return true;
    return false;
  }

  function hasCornerTwoByTwo(board, n, color) {
    for (var px = 0; px + 1 < n; px++) {
      for (var py = 0; py + 1 < n; py++) {
        if (board[py][px] === color && board[py][px + 1] === color &&
            board[py + 1][px] === color && board[py + 1][px + 1] === color) {
          if (cornerOfCell(n, px, py) || cornerOfCell(n, px + 1, py) ||
              cornerOfCell(n, px, py + 1) || cornerOfCell(n, px + 1, py + 1)) return true;
        }
      }
    }
    return false;
  }

  /* 对方在 5×5 邻域内存在 2×2 愚形且紧贴落点（可作进攻点）→ 点愚形 */
  function oppTwoByTwoNear(board, x, y, color) {
    var opp = color === BLACK ? WHITE : BLACK;
    for (var px = 0; px + 1 < board.length && !oppTwoByTwoNear.found; px++) {
      for (var py = 0; py + 1 < board.length && !oppTwoByTwoNear.found; py++) {
        if (board[py][px] === opp && board[py][px + 1] === opp &&
            board[py + 1][px] === opp && board[py + 1][px + 1] === opp) {
          var xs = [px, px + 1, px + 1, px + 1], ys = [py, py + 1, py + 1, py + 1];
          for (var i = 0; i < 4; i++) {
            var mx = xs[i], my = ys[i];
            if (Math.max(Math.abs(mx - x), Math.abs(my - y)) <= 1) { oppTwoByTwoNear.found = true; break; }
          }
        }
      }
    }
    return oppTwoByTwoNear.found;
  }

  /* 棋形模式分：拆二拆三/立二拆三 + 点愚形；愚形方 −（角部不判） */
  function patternScore(board, x, y, color) {
    var s = 0;
    if (hasSplitPair(board, x, y, color)) s += 16;
    if (hasStandSplit(board, x, y, color)) s += 14;
    if (!hasCornerTwoByTwo(board, board.length, color)) {
      if (twoByTwo(board, x, y, color)) s -= 12;
    }
    if (oppTwoByTwoNear(board, x, y, color)) s += 12;
    return s;
  }

  /* 一线长蛇：落点 dist=0（一线）且沿该线邻域有 ≥4 连续己方子 */
  function lineSnake(board, x, y, color) {
    var n = board.length;
    var dist = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (dist !== 0) return 0;
    if (x === 0 || x === n - 1) {
      /* 水平一线：同行，沿列方向（x 轴）统计 */
      var count = 0;
      for (var k = 1; k <= 5; k++) {
        if (inBounds(board, y, x + k) && board[y][x + k] === color) { count++; if (count >= 4) break; } else break;
      }
      if (count < 4) { count = 0; for (var k2 = 1; k2 <= 5; k2++) {
        if (inBounds(board, y, x - k2) && board[y][x - k2] === color) { count++; if (count >= 4) break; } else break;
      } }
      return count;
    }
    /* 垂直一线：同列，沿行方向（y 轴）统计 */
    var count = 0;
    for (var k = 1; k <= 5; k++) {
      if (inBounds(board, y + k, x) && board[y + k][x] === color) { count++; if (count >= 4) break; } else break;
    }
    if (count < 4) { count = 0; for (var k2 = 1; k2 <= 5; k2++) {
      if (inBounds(board, y - k2, x) && board[y - k2][x] === color) { count++; if (count >= 4) break; } else break;
    } }
    return count;
  }

  /* 厚味不补：相邻己方棋块中，有 ≥6 子且气 ≥3 的厚块（无战术收益时轻减分） */
  function thickNear(board, x, y, color) {
    var groups = adjacentGroups(board, x, y, color);
    for (var i = 0; i < groups.length; i++) {
      var g = Go.groupAt(board, groups[i][0], groups[i][1]);
      if (g.stones.length >= 6 && g.liberties.length >= 3) return true;
    }
    return false;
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
    var patternW = opts.patternW != null ? opts.patternW : CONFIG.intermediate.patternW;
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
    score += ownAdj * 3 + oppAdj * 5;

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
       只在「有嫌疑」时才算：自己气紧、或对方被打吃/只剩两口气，保证实时性
       light 模式跳过：先给全部候选做轻量排序，只对靠前的候选做完整评估 */
    if (opts.lifeW && !opts.light) {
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
    if (!opts.light && !res.captured.length && saved === 0) {
      var owner = regionOwner(board, x, y);
      if (owner.color === color) score -= 70;
      else if (owner.color === opp) score -= 45;
    }

    /* 效率惩罚 + 棋形模式（§3.1/§3.2，light 排序路径同样生效，纯邻域计数 O(1)）。
     * 豁免：吃子/救棋/打吃收益 >0 时跳过全部效率惩罚（战术优先）；模式分与效率分都按 patternW 缩放。 */
    var ownNb = nbStones(board, x, y, color, 2);
    var totalOwnInNb = ownNb.length;
    var exploit = res.captured.length > 0;
    var rescue = saved > 0;
    var atari = threats > 0;
    if (!exploit && !rescue && !atari) {
      var pw = patternW;
      /* 1. 过度集中：5×5 邻域己方 ≥8 子 */
      if (totalOwnInNb >= 8) score -= 20 * pw;
      /* 2. 一线长蛇：落点 dist=0 且同线己方连续 ≥4 子（与现有 dist===0 -10 叠加） */
      if (lineSnake(board, x, y, color) >= 4) score -= 12 * pw;
      /* 3. 厚味不补：己方 ≥6 子且气 ≥3 的厚块旁落子 */
      if (thickNear(board, x, y, color)) score -= 10 * pw;
    }
    /* 4. 棋形模式分：命中分 × patternW（拆二拆三/立二拆三 + 点愚形；愚形方 −，角部不判） */
    score += patternScore(board, x, y, color) * patternW;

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
        var kill = Go.play(res.board, lib[0], lib[1], opp, { koPoint: res.ko || null });
        if (kill.ok && kill.captured.length) danger += kill.captured.length;
      }
      score -= danger * 120;
    }

    return { score: score, x: x, y: y };
  }

  /* 对抗搜：我方候选 → 对方应手 → 我方回应；高级档再补一层对方应手。
   * 叶子评估统一换算到当前 AI 视角；节点/时间超限时自动裁剪，不阻塞落子。 */
  function adversarialSearch(board, color, cfg, evalOpts, ranked, budget, komi) {
    var top = ranked.slice(0, 8);
    if (!top.length) return null;
    var nodes = 0;
    var start = Date.now();
    function timeUp() { return nodes > budget || (Date.now() - start) > 300; }
    /* 启发式排序某色的候选（轻量） */
    function rankFor(bd, col) {
      var st = stoneList(bd);
      var cs = candidates(bd, st, col, null);
      var lo = {};
      for (var k in evalOpts) lo[k] = evalOpts[k];
      lo.light = true;
      var arr = [];
      for (var i = 0; i < cs.length; i++) {
        var e = evaluate(bd, cs[i], col, lo);
        if (e) arr.push(e);
      }
      arr.sort(function (a, b) { return b.score - a.score; });
      return arr;
    }
    /* 叶子整盘评估：黑方看 black-white，白方取反，避免搜索按黑方视角选点。 */
    function leaf(bd) {
      nodes++;
      var ep = Go.evaluatePosition(bd, komi || 0, { light: true });
      return color === BLACK ? ep.diff : -ep.diff;
    }
    var opp = color === BLACK ? WHITE : BLACK;
    var best = null, bestVal = -Infinity, bestHeur = 0;
    for (var m = 0; m < top.length; m++) {
      if (timeUp()) break;
      var mv = top[m];
      /* 战术启发式（完整评估，含死活/威胁）作为主信号 */
      var heur = evaluate(board, mv, color, evalOpts);
      var heurScore = heur ? heur.score : 0;
      var r1 = Go.play(board, mv.x, mv.y, color);
      if (!r1.ok) continue;
      var oppCands = rankFor(r1.board, opp).slice(0, cfg.oppTop || 3);
      var myVal = -Infinity;
      for (var o = 0; o < oppCands.length; o++) {
        if (timeUp()) { myVal = myVal === -Infinity ? 0 : myVal; break; }
        var ov = oppCands[o];
        var r2 = Go.play(r1.board, ov.x, ov.y, opp);
        if (!r2.ok) continue;
        var myCands = rankFor(r2.board, color).slice(0, cfg.selfTop || 1);
        var leafVal = leaf(r2.board);
        var bestMy = -Infinity;
        for (var mm = 0; mm < myCands.length; mm++) {
          var r3 = Go.play(r2.board, myCands[mm].x, myCands[mm].y, color);
          if (!r3.ok) continue;
          var v;
          if (cfg.depth >= 3) {
            var oppReplies = rankFor(r3.board, opp).slice(0, 3);
            var oppBest = Infinity;
            for (var q = 0; q < oppReplies.length; q++) {
              var r4 = Go.play(r3.board, oppReplies[q].x, oppReplies[q].y, opp);
              if (!r4.ok) continue;
              var replyVal = leaf(r4.board);
              if (replyVal < oppBest) oppBest = replyVal;
            }
            if (oppBest === Infinity) oppBest = leaf(r3.board);
            v = oppBest + myCands[mm].score * 0.1;
          } else {
            v = leaf(r3.board) + myCands[mm].score * 0.1;
          }
          if (v > bestMy) bestMy = v;
        }
        if (bestMy === -Infinity) bestMy = leafVal;
        /* 对方最小化我方收益；若该应手已让本候选不优于当前根节点选择，剩余应手无需再看。 */
        if (bestMy < myVal || myVal === -Infinity) myVal = bestMy;
        if (myVal !== -Infinity && bestVal !== -Infinity && myVal <= bestVal) break;
      }
      if (myVal === -Infinity) myVal = leaf(r1.board);
      /* 战术启发式为主、整盘评估为辅：避免对抗搜覆盖掉吃子/救棋等强战术手 */
      var final = heurScore + 5 * myVal;
      if (final > bestVal) { bestVal = final; best = mv; bestHeur = heurScore; }
    }
    return best ? { x: best.x, y: best.y, score: bestVal, heurScore: bestHeur } : null;
  }

  /**
   * 选择一手。
   * @returns {{x:number,y:number}|null} null 表示停一手
   */
  function chooseMove(board, color, opts) {
    opts = opts || {};
    var level = normalizeLevel(opts.difficulty);
    var cfg = CONFIG[level] || CONFIG.intermediate;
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
      hoshi: hoshi(board.length),
      /* 模式分与效率惩罚按档缩放（§3.4） */
      patternW: cfg.patternW
    };

    /* 两段式：候选点可能多达 260+（19 路），若每个都做死活搜索单步会到秒级。
       先用轻量评估（跳过死活搜索与地域归属）给全部候选排序，
       再只对靠前的少数候选做完整评估，兼顾棋力与实时性。 */
    var lightOpts = {};
    for (var k in evalOpts) lightOpts[k] = evalOpts[k];
    lightOpts.light = true;

    /* 大场点（空区中心/星位/拆边）轻奖励，使中盘「占大场」能与弱战术手竞争；
     * 按空区规模分档（§3.3）：≥12 目 +28，≥6 目 +18，其余 +8 */
    var bigSize = {};
    bigPoints(board, color).forEach(function (b) { bigSize[b.x + ',' + b.y] = b.size; });

    var ranked = [];
    for (var i = 0; i < cands.length; i++) {
      var rl = evaluate(board, cands[i], color, lightOpts);
      if (rl) {
        var bs = bigSize[cands[i].x + ',' + cands[i].y];
        if (bs != null) rl.score += bigBonusSize(bs);
        ranked.push(rl);
      }
    }
    if (!ranked.length) return null;
    ranked.sort(function (a, b) { return b.score - a.score; });

    var deepCount = Math.min(ranked.length, Math.max(cfg.topK, DEEP_MIN));
    var scored = [];
    for (var j = 0; j < deepCount; j++) {
      var rd = evaluate(board, ranked[j], color, evalOpts);
      if (!rd) continue;
      rd.score += (Math.random() * 2 - 1) * cfg.noise;
      scored.push(rd);
    }
    if (!scored.length) return null;
    scored.sort(function (a, b) { return b.score - a.score; });

    /* 全盘都不划算时停一手，交给对手；对抗搜也不能绕过这个终局判断。
       已下子数按总格数比例判断，避免棋盘边长口径导致中盘误停手。 */
    if (scored[0].score < -25 && stones.length > board.length * board.length * 0.75) return null;

    /* 对抗搜只修正启发式候选；搜索选点回比完整启发式评分，明显更差时回退。 */
    if (cfg.search) {
      var searchPick = adversarialSearch(board, color, cfg, evalOpts, ranked, cfg.searchNodes, opts.komi);
      if (searchPick) {
        var searchEval = evaluate(board, searchPick, color, evalOpts);
        if (searchEval && searchEval.score >= scored[0].score) {
          return { x: searchPick.x, y: searchPick.y };
        }
      }
    }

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

  global.GoAI = {
    chooseMove: chooseMove,
    normalizeLevel: normalizeLevel,
    levelConfig: function (level) { return CONFIG[normalizeLevel(level)]; },
    estimate: function (board, komi, deadSet) { return Go.estimateScore(board, komi, deadSet); },
    legalMoves: function (board, color, koPoint) { return Go.legalMoves(board, color, koPoint); },
    groupStatus: function (board, x, y) { return Go.groupStatus(board, x, y); },
    hoshi: hoshi,
    _evaluate: evaluate
  };
})(typeof window !== 'undefined' ? window : globalThis);
