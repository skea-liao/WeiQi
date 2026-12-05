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
      brief: '角部黑墙内直三空点中间有一颗白子，黑先提掉它，提后直三两端成两眼即活。'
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
        infos.push({ id: g.stones[0], ax: ax, ay: ay });
      }
      /* 任一锚点被提视为失败 */
      var refId = infos[0].id;
      for (i = 1; i < infos.length; i++) {
        if (infos[i].id !== refId) return { state: st, achieved: false, reason: '尚未连通' };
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
    initGoal: initGoal,
    evaluateGoal: evaluateGoal,
    updateGoal: updateGoal,
    goalFactText: goalFactText
  };
})();
