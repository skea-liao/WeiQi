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

  /* ---------------- 局部死活搜索（严谨判定） ---------------- */

  /**
   * 对 (x, y) 处的棋块做局部 alpha-beta 死活搜索。
   *
   * 约定：
   *   - 目标棋块颜色 C = 棋盘上 (x, y) 的颜色；
   *   - opts.attacker：想杀这块棋的一方（默认 C 的对手）；
   *   - opts.toMove：下一手轮到谁（默认 attacker）；
   *   - opts.depth：搜索层数上限（默认 12）；
   *   - opts.maxNodes：节点上限（默认 2200），保证浏览器实时；
   *   - opts.radius：搜索区域相对棋块的外扩半径（默认 1）；
   *   - opts.koPoint：当前打劫禁着点（一般不用手动传）。
   *   - opts.deadline：耗时上限（Date.now() 时刻），搜索内部定期检查，超时即中止。
   *
   * 返回 { alive, status, proof, nodes, aborted }：
   *   status: 'alive' | 'dead' | 'seki' | 'unsettled'
   *   proof : 主变着法序列 [{ x, y, c, cap }]（从当前局面开始）
   *   alive : status 为 alive/seki 时为 true
   *
   * 说明：判定规则与 groupStatus 保持一致（两眼活、气≤1 死、气=2 且有眼双活），
   * 但会用搜索验证「看似有眼其实能被点死」「看似没眼其实能做活」的情形。
   */
  function analyzeLife(board, x, y, opts) {
    opts = opts || {};
    var g0 = groupAt(board, x, y);
    if (!g0.color) return { alive: false, status: 'dead', proof: [], nodes: 0, aborted: false };

    var n = board.length;
    var color = g0.color;
    var attacker = opts.attacker || (color === BLACK ? WHITE : BLACK);
    var startTurn = opts.toMove || attacker;
    var maxDepth = opts.depth || 12;
    var maxNodes = opts.maxNodes || 2200;
    var radius = opts.radius == null ? 1 : opts.radius;
    var deadline = opts.deadline || 0;
    var nodes = 0;
    var aborted = false;

    // 搜索区域：目标棋块的外接框再外扩 radius（默认 1，把对杀前沿包进来）
    var box = (function () {
      var g = groupAt(board, x, y);
      var x0 = x, x1 = x, y0 = y, y1 = y;
      var stones = g.color ? g.stones : [[x, y]];
      for (var i = 0; i < stones.length; i++) {
        if (stones[i][0] < x0) x0 = stones[i][0];
        if (stones[i][0] > x1) x1 = stones[i][0];
        if (stones[i][1] < y0) y0 = stones[i][1];
        if (stones[i][1] > y1) y1 = stones[i][1];
      }
      return {
        x0: Math.max(0, x0 - radius),
        x1: Math.min(n - 1, x1 + radius),
        y0: Math.max(0, y0 - radius),
        y1: Math.min(n - 1, y1 + radius)
      };
    })();

    // 棋块拥有多少个「被自己完全包围的空点区域」（真眼区域数）
    function enclosedEyeCount(b, g) {
      var seen = {};
      var own = {};
      for (var i = 0; i < g.stones.length; i++) own[g.stones[i].join(',')] = 1;
      var count = 0;
      var libs = g.liberties;
      for (i = 0; i < libs.length; i++) {
        var p = libs[i];
        var startKey = p.join(',');
        if (seen[startKey]) continue;
        var stack = [p];
        seen[startKey] = true;
        var enclosed = true;
        while (stack.length) {
          var cur = stack.pop();
          var ns = neighbors(cur[0], cur[1]);
          for (var d = 0; d < ns.length; d++) {
            var nx = ns[d][0], ny = ns[d][1];
            if (!inBounds(b, nx, ny)) continue;
            var nk = nx + ',' + ny;
            if (b[ny][nx] === EMPTY) {
              if (!seen[nk]) { seen[nk] = true; stack.push([nx, ny]); }
            } else if (b[ny][nx] === g.color) {
              if (!own[nk]) enclosed = false;   /* 与同方另一块共享，不算眼 */
            } else {
              enclosed = false;                 /* 贴着对方子，不算眼 */
            }
          }
        }
        if (enclosed) count++;
      }
      return count;
    }

    // 双活：目标块与相邻对方块都没有眼，且共享至少 2 口气
    function looksSeki(b, g) {
      if (!g.color || enclosedEyeCount(b, g) >= 1) return false;
      if (g.liberties.length < 2) return false;
      var opp = (g.color === BLACK) ? WHITE : BLACK;
      var checked = {};
      for (var i = 0; i < g.liberties.length; i++) {
        var ns = neighbors(g.liberties[i][0], g.liberties[i][1]);
        for (var j = 0; j < ns.length; j++) {
          var nx = ns[j][0], ny = ns[j][1];
          if (!inBounds(b, nx, ny) || b[ny][nx] !== opp) continue;
          var og = groupAt(b, nx, ny);
          var ck = nx + ',' + ny;
          if (checked[ck]) continue;
          checked[ck] = 1;
          if (enclosedEyeCount(b, og) >= 1) continue;
          var common = 0;
          for (var k = 0; k < og.liberties.length; k++) {
            if (g.liberties.some(function (p) { return p[0] === og.liberties[k][0] && p[1] === og.liberties[k][1]; })) common++;
          }
          if (common >= 2) return true;
        }
      }
      return false;
    }

    // 深度耗尽时的静态兜底
    function fallback(b) {
      var g = groupAt(b, x, y);
      if (!g.color || g.color !== color) return -1;
      if (g.liberties.length === 0) return -1;
      if (enclosedEyeCount(b, g) >= 2) return 1;
      if (g.liberties.length <= 1) return -1;
      return 0;
    }

    // 终局判定：返回 +1 活 / -1 死 / null 未结束
    function terminal(b) {
      var g = groupAt(b, x, y);
      if (!g.color || g.color !== color) return -1;
      if (g.liberties.length === 0) return -1;
      if (enclosedEyeCount(b, g) >= 2) return 1;
      return null;
    }

    // 候选点：目标棋块的气 + 相邻对方棋块的气，且限制在搜索区域内
    function candidatePoints(b) {
      var g = groupAt(b, x, y);
      if (!g.color) return [];
      var seen = {};
      var pts = [];
      function push(nx, ny) {
        var key = nx + ',' + ny;
        if (seen[key]) return;
        if (nx < box.x0 || nx > box.x1 || ny < box.y0 || ny > box.y1) return;
        if (b[ny][nx] !== EMPTY) return;
        seen[key] = 1;
        pts.push([nx, ny]);
      }
      var i;
      for (i = 0; i < g.liberties.length; i++) push(g.liberties[i][0], g.liberties[i][1]);
      var oppColor = (g.color === BLACK) ? WHITE : BLACK;
      var adjOpp = [];
      var seenOpp = {};
      for (i = 0; i < g.liberties.length; i++) {
        var p = g.liberties[i];
        var ns = neighbors(p[0], p[1]);
        for (var d = 0; d < ns.length; d++) {
          var nx = ns[d][0], ny = ns[d][1];
          if (!inBounds(b, nx, ny) || b[ny][nx] !== oppColor) continue;
          var ok = nx + ',' + ny;
          if (seenOpp[ok]) continue;
          seenOpp[ok] = 1;
          adjOpp.push([nx, ny]);
        }
      }
      for (i = 0; i < adjOpp.length; i++) {
        var n2 = neighbors(adjOpp[i][0], adjOpp[i][1]);
        for (var k = 0; k < n2.length; k++) push(n2[k][0], n2[k][1]);
      }
      return pts;
    }

    // 着法排序：优先提子、占据对杀要点、避免自己撞气，最多取前 8 手
    function orderedMoves(b, turn, koPoint) {
      var opp = (turn === BLACK) ? WHITE : BLACK;
      var g0 = groupAt(b, x, y);
      var eyes0 = g0.color ? enclosedEyeCount(b, g0) : 0;
      var libSet = {};
      if (g0.color) for (var q = 0; q < g0.liberties.length; q++) libSet[g0.liberties[q].join(',')] = 1;
      var scored = [];
      var pts = candidatePoints(b);
      for (var i = 0; i < pts.length; i++) {
        var r = play(b, pts[i][0], pts[i][1], turn, { koPoint: koPoint });
        if (!r.ok) continue;
        var s = 0;
        if (r.captured.length) s += 1000 + r.captured.length * 120;
        // 落在目标棋块的气上 = 对杀要点
        if (libSet[pts[i].join(',')]) s += 90;
        var g = groupAt(r.board, pts[i][0], pts[i][1]);
        if (g.color) {
          var libs = g.liberties.length;
          if (libs === 1) s -= 260;
          else if (libs === 2) s += 14;
          else if (libs >= 3) s += 26;
          if (libs >= 3 && enclosedEyeCount(r.board, g) >= 1) s += 46;
        }
        // 目标棋块的眼数变化：进攻方希望减少，防守方希望增加
        var gAfter = groupAt(r.board, x, y);
        if (gAfter.color) {
          var delta = enclosedEyeCount(r.board, gAfter) - eyes0;
          s += (turn === attacker ? -delta : delta) * 130;
        }
        var nx = pts[i][0], ny = pts[i][1];
        var nb = neighbors(nx, ny);
        for (var k = 0; k < nb.length; k++) {
          if (!inBounds(r.board, nb[k][0], nb[k][1])) continue;
          var v = r.board[nb[k][1]][nb[k][0]];
          if (v === opp) {
            var og = groupAt(r.board, nb[k][0], nb[k][1]);
            if (og.liberties.length === 1) s += 170 + og.stones.length * 10;
            else if (og.liberties.length === 2) s += 10;
          }
        }
        scored.push({ mv: pts[i], r: r, s: s });
      }
      scored.sort(function (a, b) { return b.s - a.s; });
      return scored.slice(0, 8);
    }

    function search(b, turn, depth, alpha, beta, koPoint) {
      nodes++;
      if (nodes > maxNodes || (deadline && (nodes & 63) === 0 && Date.now() > deadline)) {
        aborted = true;
        return { score: 0, line: [] };
      }
      var term = terminal(b);
      if (term != null) return { score: term, line: [] };
      if (depth <= 0) return { score: fallback(b), line: [] };

      var moves = orderedMoves(b, turn, koPoint);
      if (!moves.length) {
        // 无棋可下：防守方无应手则死，进攻方无手段则活
        return { score: turn === color ? -1 : 1, line: [] };
      }

      var maximizing = (turn === color);
      var best = maximizing ? -Infinity : Infinity;
      var bestLine = [];
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var child = search(m.r.board, turn === BLACK ? WHITE : BLACK,
          depth - 1, alpha, beta, m.r.ko || null);
        var line = [{ x: m.mv[0], y: m.mv[1], c: turn, cap: m.r.captured.length }]
          .concat(child.line);
        if (maximizing) {
          if (child.score > best) { best = child.score; bestLine = line; }
          if (best > alpha) alpha = best;
        } else {
          if (child.score < best) { best = child.score; bestLine = line; }
          if (best < beta) beta = best;
        }
        if (beta <= alpha || aborted) break;
      }
      if (best === Infinity || best === -Infinity) best = 0;
      return { score: best, line: bestLine };
    }

    var root = search(board, startTurn, maxDepth, -Infinity, Infinity, opts.koPoint || null);
    var gNow = groupAt(board, x, y);
    var status;
    if (root.score > 0) status = (gNow.color && looksSeki(board, gNow)) ? 'seki' : 'alive';
    else if (root.score < 0) status = 'dead';
    else status = (gNow.color && looksSeki(board, gNow)) ? 'seki'
      : (gNow.liberties.length <= 1 ? 'dead' : 'unsettled');

    return {
      alive: status === 'alive' || status === 'seki',
      status: status,
      proof: root.line,
      nodes: nodes,
      aborted: aborted
    };
  }

  /* ---------------- 终局死子判定与数子（中国规则：子 + 空） ---------------- */

  /**
   * 终局死子判定：对气较少、未直接判死的棋块做局部死活搜索（默认轮到对方先走），
   * 判定为死的整块标出来。与 analyzeLife 同一口径，避免「静态判定漏掉直三/方四等死形」。
   *
   * @param {Array<Array<number>>} board
   * @param {Object} [opts]
   * @param {number} [opts.maxLibs=5]  只检查气 <= maxLibs 的块（大气块不可能是死子）
   * @param {number} [opts.depth=8]    每块搜索深度上限
   * @param {number} [opts.maxNodes=120] 每块节点上限
   * @param {number} [opts.budget=1200] 本次调用累计节点上限
   * @param {number} [opts.timeBudget=250] 本次调用累计耗时上限（毫秒），避免卡住界面
   * @param {number} [opts.groupTime=30]   单块搜索的时间片（毫秒），防止一块吃光预算
   * @returns {Object} 死子映射 { "x,y": true }
   */
  function findDeadStones(board, opts) {
    opts = opts || {};
    var maxLibs = opts.maxLibs == null ? 5 : opts.maxLibs;
    var maxNodes = opts.maxNodes || 120;
    var depth = opts.depth || 8;
    var budget = opts.budget || 1200;
    var timeBudget = opts.timeBudget == null ? 250 : opts.timeBudget;
    var groupTime = opts.groupTime || 30;
    var start = Date.now();
    var endAt = start + timeBudget;
    var dead = {};

    var groups = collectGroups(board);
    var cands = [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g.color || !g.stones.length) continue;
      /* 只剩一口气：不用搜索即可确定是死子 */
      if (g.liberties.length <= 1) {
        for (var d0 = 0; d0 < g.stones.length; d0++) dead[g.stones[d0].join(',')] = true;
        continue;
      }
      if (g.liberties.length > maxLibs) continue;
      cands.push(g);
    }
    /* 气少的更可能是死子，优先判定，预算花在刀刃上 */
    cands.sort(function (a, b) { return a.liberties.length - b.liberties.length; });

    var used = 0;
    for (var j = 0; j < cands.length; j++) {
      var now = Date.now();
      if (used >= budget || now >= endAt) break;
      var cg = cands[j];
      var opp = cg.color === BLACK ? WHITE : BLACK;
      var r = analyzeLife(board, cg.stones[0][0], cg.stones[0][1], {
        attacker: opp, toMove: opp, depth: depth, maxNodes: maxNodes,
        deadline: Math.min(endAt, now + groupTime)
      });
      if (r) used += r.nodes || 0;
      if (r && r.status === 'dead') {
        for (var s = 0; s < cg.stones.length; s++) {
          dead[cg.stones[s].join(',')] = true;
        }
      }
    }
    return dead;
  }

  /* ---------- 局面静态评估（教学向，9/13/19 统一口径） ---------- */
  /* diff = black - white（含贴目）。轻量：清死子 → 数子数空 → 中立区按影响力分配 → 厚薄微调。
   * opts.light 跳过第 4 步厚薄微调。按 Go.encode 缓存，目标 ≤3ms/次。 */
  var _evalCache = {};
  var _evalCacheKeys = [];
  function evaluatePosition(board, komi, opts) {
    opts = opts || {};
    var n = board.length;
    var key = Go.encode(board) + '|' + (komi || 0) + '|' + (opts.light ? 1 : 0);
    if (Object.prototype.hasOwnProperty.call(_evalCache, key)) return _evalCache[key];

    var b = board.map(function (r) { return r.slice(); });
    /* 1. 清死子（轻量静态版：仅移除 0 气块，不做 findDeadStones 搜索） */
    var dead = 0, removed = true;
    while (removed) {
      removed = false;
      for (var y = 0; y < n && !removed; y++) {
        for (var x = 0; x < n && !removed; x++) {
          var c = b[y][x];
          if (c === EMPTY) continue;
          if (Go.libertyCount(b, x, y) === 0) {
            var g0 = Go.groupAt(b, x, y);
            g0.stones.forEach(function (s) { b[s[1]][s[0]] = EMPTY; });
            dead += g0.stones.length;
            removed = true;
          }
        }
      }
    }

    /* 2. 影响力图：己方棋子向四周贡献 1/(1+r)，半径 K=5 截断（切比雪夫距离） */
    var K = 5;
    var infl = [];
    for (var yy = 0; yy < n; yy++) infl.push(new Array(n).fill(0));
    var blacks = [], whites = [];
    for (var y2 = 0; y2 < n; y2++) {
      for (var x2 = 0; x2 < n; x2++) {
        if (b[y2][x2] === BLACK) blacks.push([x2, y2]);
        else if (b[y2][x2] === WHITE) whites.push([x2, y2]);
      }
    }
    function addInfl(stones, sign) {
      stones.forEach(function (s) {
        for (var dy = -K; dy <= K; dy++) {
          for (var dx = -K; dx <= K; dx++) {
            if (dx === 0 && dy === 0) continue;
            var r = Math.max(Math.abs(dx), Math.abs(dy));
            if (r > K) continue;
            var nx = s[0] + dx, ny = s[1] + dy;
            if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
            infl[ny][nx] += sign / (1 + r);
          }
        }
      });
    }
    addInfl(blacks, 1);
    addInfl(whites, -1);

    /* 3. 数子数空 + 中立区按影响力归属 */
    var blackStones = 0, whiteStones = 0, blackTerritory = 0, whiteTerritory = 0, neutral = 0;
    for (var y3 = 0; y3 < n; y3++) {
      for (var x3 = 0; x3 < n; x3++) {
        var c3 = b[y3][x3];
        if (c3 === BLACK) blackStones++;
        else if (c3 === WHITE) whiteStones++;
        else {
          var v = infl[y3][x3];
          if (v > 0.5) blackTerritory++;
          else if (v < -0.5) whiteTerritory++;
          else neutral++;
        }
      }
    }

    /* 4. 厚薄微调（气/连接小权重），light 跳过 */
    var blackThick = 0, whiteThick = 0;
    if (!opts.light) {
      function thickness(color) {
        var total = 0, seen = {};
        for (var y4 = 0; y4 < n; y4++) {
          for (var x4 = 0; x4 < n; x4++) {
            if (b[y4][x4] !== color) continue;
            var g = Go.groupAt(b, x4, y4);
            var key2 = g.stones[0].join(',');
            if (seen[key2]) continue;
            seen[key2] = true;
            var libs = Go.libertyCount(b, g.stones[0][0], g.stones[0][1]);
            var conn = g.stones.length - 1;
            total += libs * 0.4 + conn * 0.3;
          }
        }
        return total;
      }
      blackThick = thickness(BLACK) * 0.25;
      whiteThick = thickness(WHITE) * 0.25;
    }

    var black = blackStones + blackTerritory + blackThick;
    var white = whiteStones + whiteTerritory + (komi || 0) + whiteThick;
    var result = {
      black: black, white: white, diff: black - white, dead: dead, neutral: neutral,
      blackTerritory: blackTerritory, whiteTerritory: whiteTerritory,
      blackStones: blackStones, whiteStones: whiteStones
    };
    if (_evalCacheKeys.length > 400) {
      delete _evalCache[_evalCacheKeys.shift()];
    }
    _evalCache[key] = result;
    _evalCacheKeys.push(key);
    return result;
  }

  /**
   * 终局数子明细：返回活子、死子、围空、中立空的坐标与计数。
   * @param {Array<Array<number>>} board 终局棋盘
   * @param {number} [komi] 贴目
   * @param {Object} [deadSet] 由 findDeadStones 得到的死子映射
   */
  function scoreDetails(board, komi, deadSet) {
    var n = board.length;
    var work = clone(board);
    var dead = { b: [], w: [] };
    var deadSeen = {};

    function addDead(x, y, color) {
      var key = x + ',' + y;
      if (deadSeen[key]) return;
      deadSeen[key] = true;
      if (color === BLACK) dead.b.push([x, y]);
      else if (color === WHITE) dead.w.push([x, y]);
    }

    if (deadSet) {
      var keys = Object.keys(deadSet);
      for (var di = 0; di < keys.length; di++) {
        var dp = keys[di].split(',');
        var dx = Number(dp[0]), dy = Number(dp[1]);
        if (!inBounds(work, dx, dy)) continue;
        var dc = work[dy][dx];
        if (dc === BLACK || dc === WHITE) {
          addDead(dx, dy, dc);
          work[dy][dx] = EMPTY;
        }
      }
    }

    var changed = true;
    while (changed) {
      changed = false;
      var groups = collectGroups(work);
      for (var gi = 0; gi < groups.length; gi++) {
        var g = groups[gi];
        var eyes = countEyes(work, g);
        if (eyes.length >= 2) continue;
        if (g.liberties.length > 1) continue;
        for (var s = 0; s < g.stones.length; s++) {
          var st = g.stones[s];
          if (work[st[1]][st[0]] !== EMPTY) {
            addDead(st[0], st[1], g.color);
            work[st[1]][st[0]] = EMPTY;
            changed = true;
          }
        }
      }
    }

    var live = { b: [], w: [] };
    var territory = { b: [], w: [] };
    var neutral = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var v = work[y][x];
        if (v === BLACK) live.b.push([x, y]);
        else if (v === WHITE) live.w.push([x, y]);
      }
    }

    var seen = {};
    for (var fy = 0; fy < n; fy++) {
      for (var fx = 0; fx < n; fx++) {
        var fv = work[fy][fx];
        var fkey = fx + ',' + fy;
        if (fv !== EMPTY || seen[fkey]) continue;
        var stack = [[fx, fy]], touchB = false, touchW = false;
        var region = [];
        seen[fkey] = true;
        while (stack.length) {
          var cur = stack.pop();
          region.push(cur);
          var ns = neighbors(cur[0], cur[1]);
          for (var d = 0; d < ns.length; d++) {
            var nx = ns[d][0], ny = ns[d][1];
            if (!inBounds(work, nx, ny) || seen[nx + ',' + ny]) continue;
            var nv = work[ny][nx];
            if (nv === EMPTY) { seen[nx + ',' + ny] = true; stack.push([nx, ny]); }
            else if (nv === BLACK) touchB = true;
            else if (nv === WHITE) touchW = true;
          }
        }
        if (touchB && !touchW) territory.b = territory.b.concat(region);
        else if (touchW && !touchB) territory.w = territory.w.concat(region);
        else neutral = neutral.concat(region);
      }
    }

    var neutralShare = neutral.length / 2;
    return {
      komi: komi || 0,
      live: live,
      dead: dead,
      territory: territory,
      neutral: neutral,
      stones: { b: live.b.length, w: live.w.length },
      territoryCount: { b: territory.b.length, w: territory.w.length },
      deadCount: { b: dead.b.length, w: dead.w.length },
      neutralCount: neutral.length,
      neutralShare: neutralShare,
      black: live.b.length + territory.b.length + neutralShare,
      white: live.w.length + territory.w.length + neutralShare + (komi || 0)
    };
  }

  /**
   * 终局数子。先移除死子，再数子与空。
   * @param {Object} [deadSet] 由 findDeadStones 得到的死子映射；不传则退回内置启发式。
   */
  function estimateScore(board, komi, deadSet) {
    var d = scoreDetails(board, komi, deadSet);
    return {
      black: d.black,
      white: d.white,
      komi: d.komi,
      stones: d.stones,
      territory: d.territoryCount,
      dead: d.deadCount,
      neutral: d.neutralCount,
      details: d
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
    analyzeLife: analyzeLife,
    findDeadStones: findDeadStones,
    scoreDetails: scoreDetails,
    estimateScore: estimateScore,
    evaluatePosition: evaluatePosition,
    legalMoves: legalMoves,
    encode: encode,
    decode: decode
  };
})(typeof window !== 'undefined' ? window : globalThis);
