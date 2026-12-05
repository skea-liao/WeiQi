/* 经典棋局配置与工具
 * 首批内置自撰角部提子题（原拟赵治勋《死活百科全书（初级篇）》problem 85「边上长龙求活」，
 * 经引擎验算该题在 make-eyes / connect / capture 三语义下均无法给出非平凡可判定目标，
 * 按方案 §6.4 前置验算门槛换题，详见 docs/迭代方案-2026-12.md 批次1落地记录）。
 * 定位为固定局面反复练习，不追求「黑先净活 / 白先黑死」的经典死活结论；
 * 结算统一数子（见 app.js classicSettle），不依赖 Go.analyzeLife。
 * 挂载到 window.CLASSIC_GAMES / window.Classic。 */
(function () {
  'use strict';

  var BLACK = 1;
  var WHITE = 2;

  /* 目标状态机（5 态）：
   * pending    局中，目标尚未达成也未失败
   * achieved   局中，目标已达成
   * failed     局中，目标已失败（确定无法达成）
   * unresolved 结算时未达成也未失败——未决，非死活结论
   * unknown    旧档无目标数据——未知
   * unresolved / unknown 严格区别于 achieved / failed，不得把引擎未决当死活结论。 */
  var GOAL_STATES = ['pending', 'achieved', 'failed', 'unresolved', 'unknown'];
  var GOAL_LABELS = {
    pending: '进行中',
    achieved: '已达成',
    failed: '未达成',
    unresolved: '未决',
    unknown: '未知'
  };

  /* 目标类型（objective.type）语义：
   * make-eyes 锚点棋块做眼，Go.countEyes(board, group) ≥ 2 眼
   * connect    两锚点棋块连通，两锚点同属一块
   * capture    开局锚点所在块初始棋子全部被提 */
  var GOAL_TYPES = ['make-eyes', 'connect', 'capture'];

  /* 题库分类标签（可选字段，全题库取值一致；旧档无 category 时归一化兜底为「全部」） */
  var CLASSIC_CATEGORIES = ['做活', '提子', '连接', '杀棋'];

  /* setup 为 [color, x, y] 列表，color: 1=黑 2=白；x 列、y 行，原点左上，1 起。 */
  window.CLASSIC_GAMES = [
    {
      id: 'classic-corner-01',
      name: '角部提子做活',
      source: '自撰角部死活（原拟赵治勋《死活百科全书（初级篇）》problem 85，经引擎验算换题）',
      size: 9,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 1, 1], [1, 2, 2], [1, 3, 2], [1, 4, 2], [1, 5, 2], [1, 5, 1], [1, 1, 2],
        [2, 3, 1]
      ],
      objective: {
        type: 'capture',
        color: WHITE,
        anchors: [[3, 1]],
        title: '提掉角部直三中间的白子做活'
      },
      brief: '角部黑墙内直三空点中间有一颗白子，黑先提掉它，提后直三两端成两眼即活。',
      category: '提子'
    },
    {
      id: 'classic-edge-01',
      name: '边部提子做眼',
      source: '自撰边部死活（原拟边上长龙求活，经引擎验算换为边部提子做眼）',
      size: 9,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        /* 黑环围住 (4,4)=眼A、(5,4)=气L、(5,5)=白W */
        [1, 3, 3], [1, 4, 3], [1, 5, 3], [1, 6, 3],
        [1, 3, 4], [1, 6, 4],
        [1, 3, 5], [1, 4, 5], [1, 6, 5],
        [1, 3, 6], [1, 4, 6], [1, 5, 6], [1, 6, 6],
        /* 白 W=(5,5) 占第二眼位，唯一气 (5,4) */
        [2, 5, 5],
        /* 白围封住黑环外部气 */
        [2, 2, 3], [2, 3, 2], [2, 4, 2], [2, 5, 2], [2, 6, 2], [2, 7, 3],
        [2, 2, 4], [2, 7, 4],
        [2, 2, 5], [2, 7, 5],
        [2, 2, 6], [2, 3, 7], [2, 4, 7], [2, 5, 7], [2, 6, 7], [2, 7, 6]
      ],
      objective: {
        type: 'make-eyes',
        color: BLACK,
        anchors: [[3, 3]],
        title: '让黑棋做出两只真眼'
      },
      brief: '边部黑环已围出一眼，白子占住第二眼位，黑先提掉白子，黑环即成两只真眼做活。',
      category: '做活'
    },
    {
      id: 'classic-mid-01',
      name: '中腹补断连接',
      source: '自撰中腹连接（两团黑棋隔一空点，黑补一手即连）',
      size: 13,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 6, 6], [1, 6, 7], [1, 5, 6], [1, 7, 6],
        [1, 9, 6], [1, 9, 7], [1, 10, 6], [1, 10, 7]
      ],
      objective: {
        type: 'connect',
        color: BLACK,
        anchors: [[6, 6], [9, 6]],
        title: '把两团黑棋连在一起'
      },
      brief: '中腹两团黑棋被一个空点隔开，黑先在中间补一手，两团即连成一片。',
      category: '连接'
    },
    {
      id: 'classic-mid-02',
      name: '中腹提子做活',
      source: '自撰中腹死活（白一子两气，黑连下两手提净做活）',
      size: 13,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 5, 6], [1, 7, 6], [1, 5, 5], [1, 5, 7], [1, 7, 5], [1, 7, 7], [1, 6, 4], [1, 6, 8],
        [2, 6, 6]
      ],
      objective: {
        type: 'capture',
        color: WHITE,
        anchors: [[6, 6]],
        title: '提掉中腹白棋一子做活'
      },
      brief: '中腹白棋一子仅剩两气，黑先连下两手封死白棋扩展并提净，提后黑棋成活。',
      category: '提子'
    },
    {
      id: 'classic-edge-02',
      name: '边部直三提子',
      source: '自撰边部死活（边上直三空点中间白一子两气，黑连下两手提净，变式自 classic-corner-01 换边部形状）',
      size: 9,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 2, 1], [1, 6, 1], [1, 3, 2], [1, 4, 2], [1, 5, 2],
        [2, 4, 1]
      ],
      objective: {
        type: 'capture',
        color: WHITE,
        anchors: [[4, 1]],
        title: '提掉边部直三中间的白子'
      },
      brief: '边部黑墙围出直三空点，中间一颗白子仅剩两气，黑先连下两手封死并提净，提后黑墙成活。',
      category: '提子'
    },
    {
      id: 'classic-mid-03',
      name: '中腹纵断连接',
      source: '自撰中腹连接（两团黑棋纵向隔一空点，黑补一手即连，变式自 classic-mid-01 换间距方向）',
      size: 13,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 6, 4], [1, 6, 5], [1, 6, 7], [1, 6, 8]
      ],
      objective: {
        type: 'connect',
        color: BLACK,
        anchors: [[6, 5], [6, 7]],
        title: '把纵向两团黑棋连成一片'
      },
      brief: '中腹两团黑棋纵向隔一空点，黑先在空点补一手，两团即连成一片。',
      category: '连接'
    },
    {
      id: 'classic-corner-02',
      name: '角部两眼做活',
      source: '自撰角部死活（角部黑环已围一眼，白占第二眼位，黑提白做活，变式自 classic-edge-01 换眼位布局）',
      size: 9,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        /* 黑环围住 (2,2)=眼A、(4,1)=气L、(4,2)=白W（占眼B） */
        [1, 1, 1], [1, 2, 1], [1, 3, 1], [1, 5, 1], [1, 6, 1],
        [1, 1, 2], [1, 3, 2], [1, 5, 2], [1, 6, 2],
        [1, 1, 3], [1, 2, 3], [1, 3, 3], [1, 4, 3], [1, 5, 3], [1, 6, 3],
        /* 白 W=(4,2) 占第二眼位，唯一气 (4,1) */
        [2, 4, 2],
        /* 白围封住黑环右、下外侧气 */
        [2, 7, 1], [2, 7, 2], [2, 7, 3],
        [2, 1, 4], [2, 2, 4], [2, 3, 4], [2, 4, 4], [2, 5, 4], [2, 6, 4]
      ],
      objective: {
        type: 'make-eyes',
        color: BLACK,
        anchors: [[1, 1]],
        title: '让角部黑棋做出两只真眼'
      },
      brief: '角部黑环已围出一眼，白子占住第二眼位，黑先提掉白子，黑环即成两只真眼做活。',
      category: '做活'
    },
    {
      id: 'classic-dragon-01',
      name: '边上长龙求活',
      source: '赵治勋《死活百科全书（初级篇）》problem 85',
      size: 13,
      toMove: BLACK,
      playerColor: BLACK,
      setup: [
        [1, 2, 2], [1, 4, 2], [1, 3, 2], [1, 6, 3], [1, 6, 2], [1, 5, 2],
        [2, 6, 4], [2, 1, 2], [2, 7, 3], [2, 7, 2], [2, 3, 3],
        [2, 7, 4], [2, 4, 4], [2, 9, 2], [2, 3, 4], [2, 2, 3]
      ],
      /* 自由对局：起始固定布局、黑先自由落子，不配 objective 目标判定，
       * 目标卡走 unknown 兜底、卡片目标文案显示「黑先」。批次1 换题时被替换，
       * 现按用户需求单独恢复，不影响其余带目标的题库。 */
      brief: '黑一条长龙被白三面包围，黑先自由对弈，找活路。',
      category: '做活'
    }
  ];

  /* 判断坐标是否为合法交叉点 */
  function inBoard(board, x, y) {
    return Go.inBounds(board, x, y);
  }

  /* 目标达成判定：复用 Go.groupAt / Go.countEyes，不新引依赖。
   * 返回 { state, achieved, reason }。state 仅在局中取 pending / achieved / failed；
   * 结算态由调用方映射 unresolved / unknown。 */
  function evaluateGoal(board, objective, goalState) {
    var st = (goalState && goalState.state) || 'pending';
    var o = objective || {};
    var type = o.type;
    var color = o.color;
    var anchors = o.anchors || [];
    var i, g, ax, ay, groupId;

    /* 目标未开始或已终结，直接返回当前态，不再判 */
    if (st === 'achieved' || st === 'failed') return { state: st, achieved: st === 'achieved', reason: '已终结' };

    if (type === 'make-eyes') {
      if (!anchors.length) return { state: st, achieved: false, reason: '无锚点' };
      ax = anchors[0][0]; ay = anchors[0][1];
      if (!inBoard(board, ax, ay)) return { state: st, achieved: false, reason: '锚点越界' };
      var gb = board[ay - 1][ax - 1];
      if (gb !== color) return { state: 'failed', achieved: false, reason: '锚点非目标棋子' };
      g = Go.groupAt(board, ax - 1, ay - 1);
      if (!g || g.color !== color) return { state: st, achieved: false, reason: '锚点棋块不存在' };
      var eyes = Go.countEyes(board, g);
      if (eyes.length >= 2) return { state: 'achieved', achieved: true, reason: '已成两眼' };
      return { state: st, achieved: false, reason: '眼位不足' };
    }

    if (type === 'connect') {
      if (anchors.length < 2) return { state: st, achieved: false, reason: '连接需两锚点' };
      var infos = [];
      for (i = 0; i < anchors.length; i++) {
        ax = anchors[i][0]; ay = anchors[i][1];
        if (!inBoard(board, ax, ay)) return { state: st, achieved: false, reason: '锚点越界' };
        if (board[ay - 1][ax - 1] !== color) return { state: 'failed', achieved: false, reason: '锚点非目标棋子' };
        g = Go.groupAt(board, ax - 1, ay - 1);
        if (!g) return { state: st, achieved: false, reason: '锚点棋块不存在' };
        infos.push({ ax: ax, ay: ay });
      }
      /* 连通判定：复用引擎已有 Go.sameGroup，比较各锚点是否同属一块
       * （旧实现比较 groupAt 的 stones[0]，而 stones[0] 恒为各自起点，连通时也必不同，
       * 导致 connect 永远 pending；批次2 改用 sameGroup 修正，仍复用引擎能力，未新造判定） */
      var base = [infos[0].ax - 1, infos[0].ay - 1];
      for (i = 1; i < infos.length; i++) {
        if (!Go.sameGroup(board, base, [infos[i].ax - 1, infos[i].ay - 1])) {
          return { state: st, achieved: false, reason: '尚未连通' };
        }
      }
      return { state: 'achieved', achieved: true, reason: '两锚点已连通' };
    }

    if (type === 'capture') {
      if (!anchors.length) return { state: st, achieved: false, reason: '无锚点' };
      ax = anchors[0][0]; ay = anchors[0][1];
      if (!inBoard(board, ax, ay)) return { state: st, achieved: false, reason: '锚点越界' };
      /* capture 目标无 failed 态：只要开局初始棋子尚未全部被提，仍为 pending */
      if (!goalState || !goalState.targetStones) return { state: st, achieved: false, reason: '无初始棋子' };
      var remain = goalState.targetStones.filter(function (s) {
        return inBoard(board, s[0], s[1]) && board[s[1]][s[0]] === color;
      });
      if (remain.length === 0) return { state: 'achieved', achieved: true, reason: '目标棋子已全提' };
      return { state: st, achieved: false, reason: '目标棋子未全提' };
    }

    return { state: st, achieved: false, reason: '未知目标类型' };
  }

  /* 开局初始化目标状态：记录目标块初始棋子，供 capture 判定；make-eyes / connect 记录锚点归属。
   * 返回 goalState 对象；objective 缺失或非法时返回 { state:'unknown' }（未知态）。 */
  function initGoal(objective, board) {
    var o = objective || {};
    var type = o.type;
    if (GOAL_TYPES.indexOf(type) < 0) return { state: 'unknown', type: type || '', achievedAt: null, failedAt: null };
    var color = o.color;
    var anchors = o.anchors || [];
    var targetStones = [];
    var i, ax, ay, g;

    if (type === 'capture') {
      for (i = 0; i < anchors.length; i++) {
        ax = anchors[i][0]; ay = anchors[i][1];
        if (inBoard(board, ax, ay) && board[ay - 1][ax - 1] === color) {
          g = Go.groupAt(board, ax - 1, ay - 1);
          if (g) {
            for (var k = 0; k < g.stones.length; k++) targetStones.push(g.stones[k]);
          }
        }
      }
    }

    return {
      state: 'pending',
      type: type,
      color: color,
      anchors: anchors,
      title: o.title || '',
      targetStones: targetStones,
      achievedAt: null,
      failedAt: null
    };
  }

  /* 局中更新目标状态：根据当前棋盘判定，回写 achievedAt / failedAt。返回最新 goalState。 */
  function updateGoal(board, goalState) {
    if (!goalState || goalState.state === 'unknown') return goalState;
    var res = evaluateGoal(board, { type: goalState.type, color: goalState.color, anchors: goalState.anchors }, goalState);
    if (res.state === 'achieved' && !goalState.achievedAt) goalState.achievedAt = Date.now();
    if (res.state === 'failed' && !goalState.failedAt) goalState.failedAt = Date.now();
    goalState.state = res.state;
    return goalState;
  }

  /* 目标事实文案：给目标卡与教练讲稿用，只说棋盘事实，不空夸。 */
  function goalFactText(board, objective, goalState) {
    var o = objective || {};
    var st = (goalState && goalState.state) || 'unknown';
    var label = GOAL_LABELS[st] || '未知';
    if (st === 'unknown') return '目标：' + (o.title || '无') + '（未知）';
    var desc = o.title || (o.type || '');
    var facts = '目标：' + desc + '（' + label + '）';
    if (st === 'achieved') {
      facts += ' 已达成。';
    } else if (st === 'failed') {
      facts += ' 未达成。';
    } else {
      facts += ' 进行中。';
    }
    return facts;
  }

  window.Classic = {
    list: function () {
      return window.CLASSIC_GAMES || [];
    },
    getById: function (id) {
      var arr = window.CLASSIC_GAMES || [];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].id === id) return arr[i];
      }
      return null;
    },
    GOAL_STATES: GOAL_STATES,
    GOAL_LABELS: GOAL_LABELS,
    GOAL_TYPES: GOAL_TYPES,
    CLASSIC_CATEGORIES: CLASSIC_CATEGORIES,
    initGoal: initGoal,
    evaluateGoal: evaluateGoal,
    updateGoal: updateGoal,
    goalFactText: goalFactText
  };
})();
