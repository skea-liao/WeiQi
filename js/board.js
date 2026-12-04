/* 棋盘坐标命中：把屏幕点击换算成交叉点，含容错与吸附 */
(function (global) {
  'use strict';

  /**
   * 将点击坐标换算为棋盘交叉点。
   * @param {{left:number,top:number,width:number,height:number}} rect 棋盘矩形
   * @param {number} size 路数
   * @param {number} clientX 视口横坐标
   * @param {number} clientY 视口纵坐标
   * @param {{tolerance?:number, margin?:number}} [opts] tolerance 容错（单位：格），默认 0.45；margin 坐标边距（格）
   * @returns {{x:number,y:number,valid:boolean,dist:number,raw:{px:number,py:number}}}
   */
  function hitPoint(rect, size, clientX, clientY, opts) {
    var tolerance = (opts && typeof opts.tolerance === 'number') ? opts.tolerance : 0.45;
    var m = (opts && typeof opts.margin === 'number') ? opts.margin : 0;
    var span = size + 2 * m;
    var px = (clientX - rect.left) / rect.width * span - m;
    var py = (clientY - rect.top) / rect.height * span - m;
    var x = Math.round(px - 0.5);
    var y = Math.round(py - 0.5);
    var cx = x + 0.5, cy = y + 0.5;
    var dx = px - cx, dy = py - cy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var valid = x >= 0 && x < size && y >= 0 && y < size && dist <= tolerance;
    return { x: x, y: y, valid: valid, dist: dist, raw: { px: px, py: py } };
  }

  /** 把任意棋盘坐标夹到合法交叉点（用于吸附） */
  function clampPoint(size, px, py) {
    var x = Math.round(px - 0.5);
    var y = Math.round(py - 0.5);
    if (x < 0) x = 0; if (x > size - 1) x = size - 1;
    if (y < 0) y = 0; if (y > size - 1) y = size - 1;
    return { x: x, y: y };
  }

  global.BoardHit = { hitPoint: hitPoint, clampPoint: clampPoint };
})(typeof window !== 'undefined' ? window : globalThis);
