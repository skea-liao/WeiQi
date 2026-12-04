/* 经典棋局配置与工具
 * 首批内置赵治勋《死活百科全书（初级篇）》problem 85「边上长龙求活」。
 * 定位为固定局面反复练习，不追求「黑先净活 / 白先黑死」的经典死活结论；
 * 结算统一数子（见 app.js classicSettle），不依赖 Go.analyzeLife。
 * 挂载到 window.CLASSIC_GAMES / window.Classic。 */
(function () {
  'use strict';

  var BLACK = 1;
  var WHITE = 2;

  /* setup 为 [color, x, y] 列表，color: 1=黑 2=白；x 列、y 行，原点左上，1 起。 */
  window.CLASSIC_GAMES = [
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
      goal: 'live',
      anchor: [2, 2],
      brief: '黑一条长龙被白三面包围，找活路。'
    }
  ];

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
    }
  };
})();
