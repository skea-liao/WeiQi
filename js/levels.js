/* 练习关卡与统一学习路径：讲解与实操交替编排，黑棋先行 */
(function (global) {
  'use strict';

  var B = 1, W = 2;

  var CORNER_STARS = [[2, 2], [6, 2], [2, 6], [6, 6]];

  function hasAnyWhite(board, pts) {
    for (var i = 0; i < pts.length; i++) {
      if (Go.hasStone(board, pts[i][0], pts[i][1], W)) return true;
    }
    return false;
  }

  function captureTargets(targets) {
    return function (ctx) {
      return hasAnyWhite(ctx.board, targets) ? null : 'win';
    };
  }

  function noWhite() {
    return function (ctx) {
      for (var y = 0; y < ctx.board.length; y++) {
        for (var x = 0; x < ctx.board.length; x++) {
          if (ctx.board[y][x] === W) return null;
        }
      }
      return 'win';
    };
  }

  function escapeCheck(anchor, minLibs) {
    return function (ctx) {
      var g = Go.groupAt(ctx.board, anchor[0], anchor[1]);
      if (!g.stones.length) return 'fail';
      return g.liberties.length >= minLibs ? 'win' : null;
    };
  }

  function connectCheck(a, b, minLibs) {
    return function (ctx) {
      if (!Go.sameGroup(ctx.board, a, b)) return null;
      return Go.libertyCount(ctx.board, a[0], a[1]) >= minLibs ? 'win' : null;
    };
  }

  function uniqueWhiteGroups(board, x, y) {
    var seen = {};
    var count = 0;
    var ns = Go.neighbors(x, y);
    for (var i = 0; i < ns.length; i++) {
      var nx = ns[i][0], ny = ns[i][1];
      if (!Go.inBounds(board, nx, ny) || board[ny][nx] !== W) continue;
      var g = Go.groupAt(board, nx, ny);
      var first = g.stones[0];
      var sig = first[0] + ',' + first[1];
      if (seen[sig]) continue;
      seen[sig] = true;
      count++;
    }
    return count;
  }

  function cutCheck() {
    return function (ctx) {
      if (!ctx.lastMove) return null;
      return uniqueWhiteGroups(ctx.board, ctx.lastMove[0], ctx.lastMove[1]) >= 2 ? 'win' : null;
    };
  }

  function pointCheck(p) {
    return function (ctx) {
      if (!ctx.lastMove) return null;
      return ctx.lastMove[0] === p[0] && ctx.lastMove[1] === p[1] ? 'win' : null;
    };
  }

  /**
   * 死活关卡判定：以 Go.analyzeLife 的局部搜索为准。
   * level.life = { goal: 'live' | 'kill' }，level.anchor 为目标棋块上的锚点。
   * 轮到对方走时仍能活 → 'live' 胜；轮到对方走仍死 → 'kill' 胜。
   */
  function lifeCheck(goal) {
    return function (ctx) {
      var lv = ctx.level || {};
      if (!lv.anchor) return null;
      var g = Go.groupAt(ctx.board, lv.anchor[0], lv.anchor[1]);
      if (!g.color) return goal === 'kill' ? 'win' : 'fail';
      var res = Go.analyzeLife(ctx.board, lv.anchor[0], lv.anchor[1], { toMove: W });
      if (goal === 'live') return res.alive ? 'win' : null;
      return res.status === 'dead' ? 'win' : null;
    };
  }

  var BASE_SCORE_CACHE = {};

  /**
   * 官子关卡判定：黑方目数相对开局基准的增长达到 target 即胜。
   * level.gainTarget = 目标增益（目）。
   */
  function gainCheck(target) {
    var ownedArea = function (sc) { return sc.stones.b + sc.territory.b; };
    return function (ctx) {
      var lv = ctx.level || {};
      var key = lv.id || 'anon';
      if (!BASE_SCORE_CACHE[key]) {
        var size = lv.size || 9;
        var b = Go.createBoard(size);
        (lv.black || []).forEach(function (p) { b[p[1]][p[0]] = B; });
        (lv.white || []).forEach(function (p) { b[p[1]][p[0]] = W; });
        BASE_SCORE_CACHE[key] = ownedArea(Go.estimateScore(b, 0));
      }
      var now = ownedArea(Go.estimateScore(ctx.board, 0));
      return now - BASE_SCORE_CACHE[key] >= target ? 'win' : null;
    };
  }

  var LEVELS = [
    /* ---------- 第一章：落子与气 ---------- */
    {
      id: 'p-place', type: 'play', title: '落下第一子', tag: '入门',
      goal: '在棋盘上任意交叉点落下一颗黑子',
      tip: '点棋盘上的任意交叉点，感受一下落子。',
      par: 1, maxMoves: 1, black: [], white: [],
      hint: [4, 4], hints: [[4, 4]], solution: [[4, 4]],
      check: function (ctx) { return ctx.moves >= 1 ? 'win' : null; }
    },
    {
      id: 'p-capture-one', type: 'play', title: '吃一颗子', tag: '吃子',
      goal: '吃掉被围住的那颗白棋',
      tip: '白棋只剩一口气，找到它最后的气。',
      par: 1, maxMoves: 2,
      black: [[3, 4], [4, 3], [5, 4]], white: [[4, 4]],
      targets: [[4, 4]], hint: [4, 5], hints: [[4, 5]], solution: [[4, 5]],
      check: captureTargets([[4, 4]])
    },
    {
      id: 'p-capture-two', type: 'play', title: '一次吃两颗', tag: '吃子',
      goal: '把这两颗连着的白棋一起吃掉',
      tip: '先堵住其中一口气，它们就只剩最后一口气。',
      par: 2, maxMoves: 2,
      black: [[2, 3], [5, 3], [3, 2], [4, 2]], white: [[3, 3], [4, 3]],
      targets: [[3, 3], [4, 3]], hint: [3, 4], hints: [[3, 4], [4, 4]], solution: [[3, 4], [4, 4]],
      check: captureTargets([[3, 3], [4, 3]])
    },
    {
      id: 'p-edge-two', type: 'play', title: '边上的两口气', tag: '吃子',
      goal: '吃掉贴在右边的那颗白棋',
      tip: '边上的白棋只有两口气，上下各堵一手。',
      par: 2, maxMoves: 2,
      black: [[7, 4]], white: [[8, 4]],
      targets: [[8, 4]], hint: [8, 3], hints: [[8, 3], [8, 5]], solution: [[8, 3], [8, 5]],
      check: captureTargets([[8, 4]])
    },
    {
      id: 'p-corner-capture', type: 'play', title: '角上吃子', tag: '吃子',
      goal: '吃掉缩在角上的白棋',
      tip: '角上的棋子只有两口气，依次堵住就行。',
      par: 2, maxMoves: 2,
      black: [], white: [[0, 0]],
      targets: [[0, 0]], hint: [1, 0], hints: [[1, 0], [0, 1]], solution: [[1, 0], [0, 1]],
      check: captureTargets([[0, 0]])
    },
    {
      id: 'p-escape', type: 'play', title: '快逃！', tag: '逃子',
      goal: '让这块黑棋脱离危险（至少有 2 口气）',
      tip: '黑棋只剩一口气了，唯一的出口在右下。',
      par: 1, maxMoves: 3,
      black: [[4, 4], [5, 4]],
      white: [[3, 4], [6, 4], [4, 3], [5, 3], [4, 5]],
      anchor: [4, 4], hint: [5, 5], hints: [[5, 5]], solution: [[5, 5]],
      check: escapeCheck([4, 4], 2)
    },

    /* ---------- 第二章：连接、切断与数气 ---------- */
    {
      id: 'p-connect', type: 'play', title: '连成一片', tag: '连接',
      goal: '把两块黑棋连成一整块',
      tip: '两块黑棋都只剩一口气，连接点只有一个。',
      par: 1, maxMoves: 3,
      black: [[2, 4], [4, 4]],
      white: [[1, 4], [2, 3], [2, 5], [5, 4], [4, 3], [4, 5]],
      hint: [3, 4], hints: [[3, 4]], solution: [[3, 4]],
      check: connectCheck([2, 4], [4, 4], 2)
    },
    {
      id: 'p-cut', type: 'play', title: '切断白棋', tag: '切断',
      goal: '抢在白棋前面，下在它们中间',
      tip: '白棋两颗子只差中间一点就连上了，别让它连！',
      par: 1, maxMoves: 3,
      black: [[4, 3], [4, 5]], white: [[3, 4], [5, 4]],
      hint: [4, 4], hints: [[4, 4]], solution: [[4, 4]],
      check: cutCheck()
    },
    {
      id: 'p-suicide-trap', type: 'play', title: '别掉进陷阱', tag: '禁着点',
      goal: '吃掉右边的白棋，中间那个点是陷阱',
      tip: '中间的空点四周全是白棋，下进去就是自杀。',
      par: 1, maxMoves: 3,
      black: [[7, 4], [8, 3]],
      white: [[3, 4], [4, 3], [5, 4], [4, 5], [8, 4]],
      targets: [[8, 4]], hint: [8, 5], hints: [[8, 5]], solution: [[8, 5]],
      check: captureTargets([[8, 4]])
    },
    {
      id: 'p-two-groups', type: 'play', title: '连续吃子', tag: '吃子',
      goal: '把两块白棋都吃掉',
      tip: '两颗白棋各剩一口气，一手解决一个。',
      par: 2, maxMoves: 2,
      black: [[1, 2], [2, 1], [2, 3], [5, 6], [6, 5], [6, 7]],
      white: [[2, 2], [6, 6]],
      targets: [[2, 2], [6, 6]], hint: [3, 2], hints: [[3, 2], [7, 6]], solution: [[3, 2], [7, 6]],
      check: captureTargets([[2, 2], [6, 6]])
    },
    {
      id: 'p-edge-three', type: 'play', title: '边上三颗子', tag: '吃子',
      goal: '一次吃掉边上三颗白棋',
      tip: '它们连成一片，共用两口气，从两头收气。',
      par: 2, maxMoves: 2,
      black: [[1, 8], [5, 8], [3, 7]], white: [[2, 8], [3, 8], [4, 8]],
      targets: [[2, 8], [3, 8], [4, 8]], hint: [2, 7], hints: [[2, 7], [4, 7]], solution: [[2, 7], [4, 7]],
      check: captureTargets([[2, 8], [3, 8], [4, 8]])
    },
    {
      id: 'p-hunt-three', type: 'play', title: '三子围猎', tag: '吃子',
      goal: '三手之内吃掉中间三颗白棋',
      tip: '上边的三颗白棋有三口气，一口一口收。',
      par: 3, maxMoves: 3,
      black: [[2, 4], [6, 4], [3, 3], [4, 3], [5, 3]],
      white: [[3, 4], [4, 4], [5, 4]],
      targets: [[3, 4], [4, 4], [5, 4]], hint: [4, 5], hints: [[3, 5], [5, 5], [4, 5]], solution: [[3, 5], [5, 5], [4, 5]],
      check: captureTargets([[3, 4], [4, 4], [5, 4]])
    },

    /* ---------- 第三章：打吃、征子、枷 ---------- */
    {
      id: 'p-double-atari', type: 'play', title: '一手双打', tag: '手筋',
      goal: '用一手棋同时打吃两块白棋',
      tip: '找那个同时挨着两块白棋的空点。',
      par: 1, maxMoves: 2,
      black: [[2, 4], [3, 3], [4, 6], [5, 5]], white: [[3, 4], [4, 5]],
      targets: [[3, 4], [4, 5]], hint: [4, 4], hints: [[4, 4]], solution: [[4, 4]],
      check: function (ctx) {
        if (!Go.hasStone(ctx.board, 3, 4, W) || !Go.hasStone(ctx.board, 4, 5, W)) return null;
        return (Go.libertyCount(ctx.board, 3, 4) === 1 && Go.libertyCount(ctx.board, 4, 5) === 1) ? 'win' : null;
      }
    },
    {
      id: 'p-ladder', type: 'play', title: '征子到边线', tag: '征子',
      goal: '一路打吃，把白棋赶到边线提掉',
      tip: '白棋每次只能往一口气上逃，追着它打吃，别松手。',
      par: 5, maxMoves: 5,
      black: [[4, 3], [3, 4], [4, 2], [4, 1]], white: [[3, 3]],
      targets: [[3, 3]],
      hint: [2, 3], hints: [[2, 3], [2, 2], [3, 0], [1, 1], [1, 0]],
      solution: [[2, 3], [2, 2], [3, 0], [1, 1], [1, 0]],
      replies: [[3, 2], [3, 1], [2, 1], [2, 0]],
      check: noWhite()
    },
    {
      id: 'p-net-quiz', type: 'quiz', title: '枷：网住白棋', tag: '枷',
      goal: '亲手走出「枷」',
      question: '白棋想从下面跑出去，黑棋该从哪里罩住它？',
      fig: { size: 7, black: [[1, 2], [3, 2], [2, 1]], white: [[2, 2]], marks: [{ x: 1, y: 3, kind: 'ring' }] },
      explain: '枷不贴身紧气，而是从外侧一手罩住所有出路。',
      drill: {
        role: 'black',
        intro: '你执黑。白棋想从下面跑出去，在 ● 处罩住它。',
        steps: [
          { by: 'user', at: [1, 3], hint: '就下标记点，从外侧罩住', say: '黑棋罩住了。白棋只剩 1 口气，看它往哪跑。' },
          { by: 'ai', at: [2, 3], say: '白棋往下跑，黑棋接着封。' },
          { by: 'user', at: [3, 3], hint: '封住右侧', say: '右边一封，白棋又只剩 1 口气。' },
          { by: 'ai', at: [2, 4], say: '白棋还想往下跑。' },
          { by: 'user', at: [3, 4], hint: '再封一路', say: '黑棋一路封口，白棋被关在窄道里，气越跑越少。' }
        ],
        lesson: '枷：不贴身紧气，而是从外侧罩住对方所有出路，让它跑不掉。'
      },
      variants: [
        { fig: { size: 7, black: [[5, 4], [3, 4], [4, 5]], white: [[4, 4]], marks: [{ x: 5, y: 3, kind: 'ring' }] },
          question: '换个方向：白棋想从上面跑，黑棋下 ● 罩住，它还跑得掉吗？',
          options: ['跑不掉，又被罩住了', '跑得掉，从 ● 冲出去', '要先紧气才有用'],
          answer: 0,
          hint: '枷不看方向，只看有没有把出路全封住。',
          explain: '同一手「罩」：换个方向，只要封住所有出路，结果一样。' }
      ]
    },
    {
      id: 'p-connect-die-quiz', type: 'quiz', title: '接不归', tag: '手筋',
      goal: '亲手走出「接不归」',
      question: '黑先，怎么吃掉这两颗白子？',
      fig: { size: 9, black: [[1, 6], [1, 5], [2, 4], [2, 3], [2, 2], [1, 2], [3, 1], [4, 2]], white: [[0, 2], [1, 7], [1, 4], [1, 3], [1, 1], [2, 7], [2, 6], [2, 5], [2, 1], [4, 5]], marks: [{ x: 0, y: 4, kind: 'ring' }] },
      options: ['打吃这两颗白子；白接上后整块仍只剩一口气，再一把提掉', '先把自己的两颗黑子连起来', '白棋气还多，先等等'],
      answer: 0,
      explain: '接不归：先动手打吃弱棋。白接上以后整块只有一口气，反而被一把提掉。',
      drill: {
        role: 'black',
        intro: '你执黑。左边这两颗白子只有两口气——先动手，吃掉它。',
        steps: [
          { by: 'user', at: [0, 4], hint: '下在标记点上，打吃白二子', say: '黑1打吃！白二子只剩一口气了。' },
          { by: 'ai', at: [0, 3], say: '白2只能粘上。数一数，整块还是只剩一口气。' },
          { by: 'user', at: [0, 1], hint: '填掉最后一口气', say: '黑3提掉白棋 4 子——接不归成功！' }
        ],
        lesson: '接不归：先打吃弱棋；对方接上以后整块仍只有一口气，反而被一把提掉。'
      },
      variants: [
        { fig: { size: 9, black: [[6, 5], [4, 5], [6, 6], [3, 6], [3, 7], [4, 8], [3, 8]], white: [[5, 6], [4, 6], [4, 7], [6, 7], [5, 8]], marks: [{ x: 5, y: 6, kind: 'ring' }, { x: 4, y: 6, kind: 'ring' }, { x: 4, y: 7, kind: 'ring' }] },
          question: '换个形状：黑先，白棋那 3 颗子只有两口气，第一手走哪里？',
          options: ['打吃这 3 颗白子，同时接通上面的黑棋', '先把上面那颗黑棋向外逃', '直接收气，逼白棋来接'],
          answer: 0,
          hint: '先数气：黑1打吃的同时，要能接上自己的黑棋。',
          explain: '同样是接不归：白棋粘上后整块仍只有两口气，最后还是被一把提掉。' }
      ]
    },

    /* ---------- 第四章：打劫与扑 ---------- */
    {
      id: 'p-ko-quiz', type: 'quiz', title: '打劫规则', tag: '打劫',
      goal: '理解打劫为什么不能立即回提',
      question: '黑棋在标记处提掉白子后，白棋能马上提回来吗？',
      fig: { size: 5, black: [[1, 0], [0, 1], [1, 2]], white: [[1, 1], [2, 0], [2, 2], [3, 1]], marks: [{ x: 2, y: 1, kind: 'ring' }] },
      options: ['能，提子本来就可以来回提', '不能，必须先到别处找劫材', '不能，而且永远不能再提'],
      answer: 1,
      explain: '打劫规则禁止立即回提，否则会无限循环。白棋要先下劫材，等黑棋应了才能提回。'
    },
    {
      id: 'p-ko-threat-quiz', type: 'quiz', title: '劫材', tag: '打劫',
      goal: '理解劫材的作用',
      question: '“劫材”指的是什么？',
      options: ['在别处下的一手，逼对方应对，好让自己回头提劫', '一颗用来吃的棋子', '棋盘上的空点'],
      answer: 0,
      explain: '劫材就是别处的威胁。劫材越大，对方越不敢不理，你就有机会提劫。'
    },
    {
      id: 'p-throw-in-quiz', type: 'quiz', title: '扑', tag: '手筋',
      goal: '亲手走出「扑」',
      question: '白棋围出一个虎口，黑棋把子送进去会怎样？',
      fig: { size: 7, black: [[0, 1], [1, 0], [0, 2], [0, 3], [1, 4], [2, 0], [3, 3], [2, 4], [4, 1], [3, 0], [4, 2]], white: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1]], marks: [{ x: 2, y: 2, kind: 'ring' }] },
      explain: '扑不是乱送，而是通过弃子收紧对方气、制造倒扑或劫争。',
      drill: {
        role: 'black',
        intro: '你执黑。白棋围了一圈，中间有个虎口。把子送到 ● 处，看看会怎样。',
        steps: [
          { by: 'user', at: [2, 2], hint: '送进虎口', say: '黑棋送了一子。白棋会提掉它。' },
          { by: 'ai', at: [3, 2], say: '白棋提掉黑子。现在白棋整块只剩 1 口气。' },
          { by: 'user', at: [2, 2], hint: '再下回原处', say: '黑棋再下回来，白棋 7 颗子全被提走。' }
        ],
        lesson: '扑：故意送一子让对方提，趁对方形状变坏，再回头提掉整块。'
      },
      variants: [
        { fig: { size: 7, black: [[6, 5], [5, 6], [6, 4], [6, 3], [5, 2], [4, 6], [3, 3], [4, 2], [2, 5], [3, 6], [2, 4]], white: [[5, 5], [5, 4], [5, 3], [4, 5], [4, 3], [3, 5]], marks: [{ x: 4, y: 4, kind: 'ring' }] },
          question: '换个方向：黑棋在 ● 扑进去，白棋提了它就能活吗？',
          options: ['不能，提完整块还是死', '能，提了就安全了', '白棋不用提'],
          answer: 0,
          hint: '白棋提掉以后，再数一次整块棋的气。',
          explain: '扑的关键不在送一子，而在对方提完后形状变坏——这里提完还是只有一口气。' }
      ]
    },
    {
      id: 'p-snapback', type: 'play', title: '倒扑', tag: '手筋',
      goal: '先用扑送一子，再提回整块白棋',
      tip: '第一手故意送吃，白棋只能提；提完之后，它反而只剩一口气。',
      par: 2, maxMoves: 2,
      black: [[0, 1], [1, 0], [0, 2], [0, 3], [1, 4], [2, 4], [4, 2], [3, 4], [4, 3], [3, 1], [2, 0]],
      white: [[1, 1], [1, 2], [1, 3], [2, 3], [3, 2], [3, 3]],
      targets: [[1, 1], [1, 2], [1, 3], [2, 3], [3, 2], [3, 3]],
      hint: [2, 2], hints: [[2, 2], [2, 2]],
      solution: [[2, 2], [2, 2]],
      replies: [[2, 1]],
      check: noWhite()
    },

    /* ---------- 第五章：死活与双活 ---------- */
    {
      id: 'p-two-eyes-quiz', type: 'quiz', title: '数真眼', tag: '死活',
      goal: '学会数眼',
      question: '这块黑棋有几只真眼？',
      fig: {
        size: 9,
        black: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [4, 1], [2, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]],
        marks: [{ x: 1, y: 1, kind: 'ring' }, { x: 3, y: 1, kind: 'ring' }]
      },
      options: ['1 只', '2 只', '0 只'],
      answer: 1,
      explain: '两个互不相连的真眼，白棋无法同时填满，这块棋是活棋。'
    },
    {
      id: 'p-false-eye-quiz', type: 'quiz', title: '真眼还是假眼', tag: '死活',
      goal: '区分真眼与假眼',
      question: '图中黑棋围出的这个空点，是哪一种？',
      fig: {
        size: 9,
        black: [[1, 2], [2, 1], [3, 2], [2, 3]],
        white: [[1, 1], [3, 1], [1, 3], [3, 3]],
        marks: [{ x: 2, y: 2, kind: 'ring' }]
      },
      options: ['真眼', '假眼', '双活'],
      answer: 1,
      explain: '四周的黑子没有连成一片，白棋可以从弱点挤进来，所以这是假眼，不算眼。'
    },
    {
      id: 'p-seki-quiz', type: 'quiz', title: '双活', tag: '双活',
      goal: '认识双活',
      question: '黑白两块棋共用两口气，谁先填谁吃亏。这种局面叫什么？',
      fig: (function () {
        var white = [];
        for (var y = 0; y < 5; y++) for (var x = 0; x < 5; x++) {
          var p = x + ',' + y;
          if (p === '1,0' || p === '1,1' || p === '0,0' || p === '2,0') continue;
          white.push([x, y]);
        }
        return { size: 5, black: [[1, 0], [1, 1]], white: white, marks: [{ x: 0, y: 0, kind: 'dot' }, { x: 2, y: 0, kind: 'dot' }] };
      })(),
      options: ['双活', '打劫', '征子'],
      answer: 0,
      explain: '双方都不能动手，两块棋都活，这就是双活（seki）。'
    },
    {
      id: 'p-capture-four', type: 'play', title: '杀棋收气', tag: '杀棋',
      goal: '两手持掉这一排四颗白棋',
      tip: '四颗白棋共用两口气，先收一边，再收另一边。',
      par: 2, maxMoves: 2,
      black: [[2, 3], [3, 3], [4, 3], [5, 3], [3, 5], [4, 5], [5, 5], [6, 4]],
      white: [[2, 4], [3, 4], [4, 4], [5, 4]],
      targets: [[2, 4], [3, 4], [4, 4], [5, 4]],
      hint: [2, 5], hints: [[2, 5], [1, 4]], solution: [[2, 5], [1, 4]],
      check: captureTargets([[2, 4], [3, 4], [4, 4], [5, 4]])
    },
    {
      id: 'p-life-1', type: 'play', title: '直三做活', tag: '死活',
      goal: '在直三里做出两只眼，让这块黑棋活下来',
      tip: '直三的先手要点在正中间：占到中间，就分成了两只眼。',
      par: 1, maxMoves: 2,
      black: [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]],
      white: (function () {
        var ws = [];
        for (var y = 0; y <= 6; y++) ws.push([1, y], [5, y]);
        for (var x = 1; x <= 5; x++) ws.push([x, 0], [x, 6]);
        return ws;
      })(),
      life: { goal: 'live' }, anchor: [3, 1],
      hint: [3, 3], hints: [[3, 3]], solution: [[3, 3]],
      check: lifeCheck('live')
    },
    {
      id: 'p-kill-1', type: 'play', title: '直三点杀', tag: '死活',
      goal: '点中白棋直三的要害，杀掉这块白棋',
      tip: '和做活是同一个要点：占到直三正中，白棋就做不出两只眼。',
      par: 1, maxMoves: 2,
      white: [[2, 1], [3, 1], [4, 1], [2, 2], [4, 2], [2, 3], [4, 3], [2, 4], [4, 4], [2, 5], [3, 5], [4, 5]],
      black: (function () {
        var bs = [];
        for (var y = 0; y <= 6; y++) bs.push([1, y], [5, y]);
        for (var x = 1; x <= 5; x++) bs.push([x, 0], [x, 6]);
        return bs;
      })(),
      life: { goal: 'kill' }, anchor: [3, 1],
      hint: [3, 3], hints: [[3, 3]], solution: [[3, 3]],
      check: lifeCheck('kill')
    },

    /* ---------- 第六章：布局、官子、数目 ---------- */
    {
      id: 'p-opening', type: 'play', title: '占角', tag: '布局',
      goal: '黑先，在任意一个角上的星位落子',
      tip: '角上的小圆点就是星位，四个角任选一个。',
      par: 1, maxMoves: 3, black: [], white: [],
      hint: [2, 2], hints: [[2, 2]],
      solution: [[2, 2]],
      check: function (ctx) {
        if (!ctx.lastMove) return null;
        for (var i = 0; i < CORNER_STARS.length; i++) {
          if (ctx.lastMove[0] === CORNER_STARS[i][0] && ctx.lastMove[1] === CORNER_STARS[i][1]) return 'win';
        }
        return null;
      }
    },
    {
      id: 'p-endgame-1', type: 'play', title: '先手收官', tag: '官子',
      goal: '下在标记处，封住白棋从上方进来的官子',
      tip: '这一手是先手：白棋若不理，上方的大空就归黑棋了。',
      par: 1, maxMoves: 2,
      black: [[0, 0], [1, 0], [2, 0], [3, 0]], white: [[6, 0], [7, 0], [8, 0]],
      targets: [[4, 0]], hint: [4, 0], hints: [[4, 0]], solution: [[4, 0]],
      check: pointCheck([4, 0])
    },
    {
      id: 'p-endgame-2', type: 'play', title: '顺手收子', tag: '官子',
      goal: '收官时顺手提掉角上的白子',
      tip: '角上白子只剩一口气，收官时别放过。',
      par: 1, maxMoves: 2,
      black: [[7, 8]], white: [[8, 8]],
      targets: [[8, 8]], hint: [8, 7], hints: [[8, 7]], solution: [[8, 7]],
      check: captureTargets([[8, 8]])
    },
    {
      id: 'p-count-quiz', type: 'quiz', title: '数目', tag: '数目',
      goal: '学会数空',
      question: '黑棋在左上角围住了几目空？（每个空点算 1 目）',
      fig: { size: 9, black: [[2, 0], [2, 1], [2, 2], [1, 2], [0, 2]], white: [] },
      options: ['3 目', '4 目', '5 目'],
      answer: 1,
      explain: '空点是 (0,0)、(1,0)、(0,1)、(1,1)，一共 4 个，所以是 4 目。'
    },
    {
      id: 'p-komi-quiz', type: 'quiz', title: '贴目', tag: '规则',
      goal: '理解贴目与胜负',
      question: '9 路棋盘共 81 个交叉点，黑棋贴 3¾ 子。黑棋大约要超过多少子才算赢？',
      options: ['41 子', '45 子', '50 子'],
      answer: 1,
      explain: '81 的一半是 40.5，再加上贴 3.75 子的影响，黑棋一般要 45 子以上才稳。'
    },
    {
      id: 'p-endgame-3', type: 'play', title: '封角收官', tag: '官子',
      goal: '找到角上最大的一手，把中立区变成 5 目黑空',
      tip: '角上这个点能把整片中立区圈进黑空，是这一带最大的一手。',
      par: 1, maxMoves: 2,
      black: [[1, 0], [2, 0], [3, 0], [0, 1], [0, 2], [0, 3], [3, 1], [1, 3], [2, 3], [3, 3]],
      white: [[5, 1], [5, 2], [5, 3], [6, 2], [4, 4], [5, 4], [6, 4], [7, 2], [7, 3], [7, 4], [4, 2]],
      gainTarget: 5,
      hint: [3, 2], hints: [[3, 2]], solution: [[3, 2]],
      check: gainCheck(5)
    },

    /* ---------- 第七章：综合 ---------- */
    {
      id: 'p-rescue', type: 'play', title: '吃子解围', tag: '综合',
      goal: '吃掉白棋，救出被围的黑棋',
      tip: '黑棋只剩一口气，但白棋也只剩一口气。',
      par: 1, maxMoves: 2,
      black: [[4, 4], [7, 4], [6, 3], [6, 5]],
      white: [[3, 4], [4, 3], [4, 5], [6, 4]],
      targets: [[6, 4]], anchor: [4, 4], hint: [5, 4], hints: [[5, 4]], solution: [[5, 4]],
      check: function (ctx) {
        var g = Go.groupAt(ctx.board, 4, 4);
        if (!g.stones.length) return 'fail';
        if (ctx.capturedTotal > 0 && g.liberties.length >= 2) return 'win';
        return null;
      }
    },
    {
      id: 'p-ladder-2', type: 'play', title: '征子进阶', tag: '征子',
      goal: '换一个方向，把白棋一路征到边线',
      tip: '每一手都要打吃，注意白棋逃跑的方向。',
      par: 5, maxMoves: 5,
      black: [[4, 3], [5, 4], [4, 2], [4, 1]], white: [[5, 3]],
      targets: [[5, 3]],
      hint: [6, 3], hints: [[6, 3], [6, 2], [5, 0], [7, 1], [7, 0]],
      solution: [[6, 3], [6, 2], [5, 0], [7, 1], [7, 0]],
      replies: [[5, 2], [5, 1], [6, 1], [6, 0]],
      check: noWhite()
    }
  ];

  var LEVEL_MAP = {};
  LEVELS.forEach(function (lv) { LEVEL_MAP[lv.id] = lv; });

  /* ---------- 章节：讲解 → 练习 交替 ---------- */
  var CHAPTERS = [
    {
      id: 'c1', title: '落子与气', subtitle: '从交叉点、气到吃子',
      units: [
        { teach: ['t-board'], practice: ['p-place'] },
        { teach: ['t-qi'], practice: ['p-capture-one'] },
        { teach: ['t-capture'], practice: ['p-capture-two'] },
        { teach: ['t-corner'], practice: ['p-edge-two', 'p-corner-capture'] },
        { teach: ['t-escape'], practice: ['p-escape'] }
      ]
    },
    {
      id: 'c2', title: '连接与切断', subtitle: '联络、分断、数气收气',
      units: [
        { teach: ['t-connect'], practice: ['p-connect'] },
        { teach: ['t-cut'], practice: ['p-cut'] },
        { teach: ['t-suicide'], practice: ['p-suicide-trap'] },
        { teach: ['t-multi'], practice: ['p-two-groups', 'p-edge-three', 'p-hunt-three'] }
      ]
    },
    {
      id: 'c3', title: '打吃与手筋', subtitle: '双打、征子、枷、接不归',
      units: [
        { teach: ['t-atari'], practice: ['p-double-atari'] },
        { teach: ['t-ladder'], practice: ['p-ladder'] },
        { teach: ['t-net'], practice: ['p-net-quiz'] },
        { teach: ['t-connect-die'], practice: ['p-connect-die-quiz'] }
      ]
    },
    {
      id: 'c4', title: '打劫与扑', subtitle: '劫争、劫材、弃子手筋',
      units: [
        { teach: ['t-ko'], practice: ['p-ko-quiz'] },
        { teach: ['t-ko-threat'], practice: ['p-ko-threat-quiz'] },
        { teach: ['t-throw-in'], practice: ['p-throw-in-quiz', 'p-snapback'] }
      ]
    },
    {
      id: 'c5', title: '死活与双活', subtitle: '真眼假眼、做活杀棋、双活',
      units: [
        { teach: ['t-eye'], practice: ['p-two-eyes-quiz'] },
        { teach: ['t-eye-false'], practice: ['p-false-eye-quiz'] },
        { teach: ['t-seki'], practice: ['p-seki-quiz'] },
        { teach: ['t-kill', 't-life-straight-three'], practice: ['p-capture-four', 'p-life-1', 'p-kill-1'] }
      ]
    },
    {
      id: 'c6', title: '布局与官子', subtitle: '占角、收官、数目、贴目',
      units: [
        { teach: ['t-opening'], practice: ['p-opening'] },
        { teach: ['t-endgame', 't-endgame-gain'], practice: ['p-endgame-1', 'p-endgame-2', 'p-endgame-3'] },
        { teach: ['t-count'], practice: ['p-count-quiz'] },
        { teach: ['t-komi'], practice: ['p-komi-quiz'] }
      ]
    },
    {
      id: 'c7', title: '综合实战', subtitle: '把吃子、征子、对杀串起来',
      units: [
        { teach: ['t-summary'], practice: ['p-rescue', 'p-ladder-2'] }
      ]
    }
  ];

  global.LEVELS = LEVELS;
  global.LEVEL_MAP = LEVEL_MAP;
  global.CHAPTERS = CHAPTERS;
})(typeof window !== 'undefined' ? window : globalThis);
