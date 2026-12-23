/* 棋盘照片识谱：纯前端、纯函数识别，不依赖联网 AI 服务。
 * 输入为归一化像素网格（Node 测试可直接构造，浏览器适配器从 canvas 取样），
 * 输出每个交叉点的黑白子 / 空位 / 待确认。不确定的交叉点一律标 pending，
 * 保存成模板时 pending 留空，绝不误填棋子。
 * 坐标约定：matrix[y][x]，x/y 均 0 基；setup 为 [color, x, y]，1 基，与经典题库一致。 */
(function (global) {
  'use strict';

  var BLACK = 1;
  var WHITE = 2;
  var EMPTY = 0;
  var SIZES = [9, 13, 19];

  function luminance(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  /* 阈值集中在一处，便于测试覆盖与后续调参。
   * 分类以“中心相对局部背景（外环带）的明暗对比”为主，固定绝对亮度只作兜底：
   * blackDark：黑子中心绝对亮度上限；blackGap：中心相对局部背景的暗部对比。
   * whiteLight：白子中心绝对亮度下限；whiteGap：中心相对外环背景的亮部对比；
   * 空位米色背景与白子都偏亮，因此白子必须明显亮于局部背景，避免网格线 / 纸斑误判。
   * pendingMin/Max：明暗差落在窄带、轮廓模糊 → 待确认，不当作空位也不当作棋子。
   * edgeMargin：布点内缩边距，避免照片裁切/边距把边缘交叉点落到边框或留白上。 */
  var THRESHOLDS = {
    blackDark: 95,
    blackGap: 26,
    whiteLight: 215,
    whiteGap: 20,
    pendingMinLum: 105,
    pendingMaxLum: 165,
    pendingMinGap: 10,
    pendingMaxGap: 50,
    edgeMargin: 0.06
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  /* 单个交叉点分类。center：中心小块平均亮度；inner：内环带平均；outer：外环带（局部背景）。
   * 返回 { color: 0|1|2, pending: bool }；pending 时 color 恒为 0（空位）。
   * 空位米色背景与白子都偏亮，因此白子必须明显亮于外环局部背景；
   * 空位中心与环带亮度接近，对比不足即判空。 */
  function classifyCell(center, inner, outer) {
    var t = THRESHOLDS;
    if (typeof center !== 'number' || !isFinite(center) ||
        typeof inner !== 'number' || !isFinite(inner) ||
        typeof outer !== 'number' || !isFinite(outer)) {
      return { color: EMPTY, pending: true };
    }
    var bg = outer;
    var darkGap = bg - center;      /* 黑子中心比背景暗 → 正值 */
    var brightGap = center - bg;  /* 白子中心比背景亮 → 正值 */

    if (center < t.blackDark && darkGap >= t.blackGap) {
      return { color: BLACK, pending: false };
    }
    if (brightGap >= t.whiteGap && center >= t.whiteLight) {
      return { color: WHITE, pending: false };
    }
    /* 明暗差处于不确定窄带、且中心亮度本身介于黑白之间：轮廓模糊 / 光照不均，留待人工确认 */
    var absGap = Math.max(darkGap, brightGap);
    if (center >= t.pendingMinLum && center <= t.pendingMaxLum &&
        absGap >= t.pendingMinGap && absGap <= t.pendingMaxGap) {
      return { color: EMPTY, pending: true };
    }
    return { color: EMPTY, pending: false };
  }

  function pixelAt(grid, rows, cols, fx, fy) {
    var py = Math.max(0, Math.min(rows - 1, Math.round(fy * (rows - 1))));
    var px = Math.max(0, Math.min(cols - 1, Math.round(fx * (cols - 1))));
    var p = grid[py] && grid[py][px];
    if (!p) return { r: 255, g: 255, b: 255 };
    return { r: p.r, g: p.g, b: p.b };
  }

  /* 小块平均亮度：3×3 邻域采样，避免单点高光 / 纸斑造成误判。 */
  function patchLum(grid, rows, cols, fx, fy, radius) {
    var sum = 0, n = 0;
    for (var oy = -1; oy <= 1; oy++) {
      for (var ox = -1; ox <= 1; ox++) {
        var p = pixelAt(grid, rows, cols, clamp01(fx + ox * radius), clamp01(fy + oy * radius));
        sum += luminance(p.r, p.g, p.b);
        n++;
      }
    }
    return sum / n;
  }

  /* 环带四个方向小块平均；inner 靠近棋子边缘，outer 代表棋子外圈的局部棋盘底色。 */
  function ringAvg(grid, rows, cols, fx, fy, offset, radius) {
    var pts = [
      [fx - offset, fy], [fx + offset, fy], [fx, fy - offset], [fx, fy + offset]
    ];
    var sum = 0;
    for (var i = 0; i < pts.length; i++) {
      sum += patchLum(grid, rows, cols, clamp01(pts[i][0]), clamp01(pts[i][1]), radius);
    }
    return sum / pts.length;
  }

  /* 从像素网格扫描整个棋盘。grid: rows×cols 的 {r,g,b}；size: 9/13/19。
   * 交叉点在内缩边距内按均匀网格布点（照片倾斜 / 透视畸变由人工微调阶段纠正，识别阶段不做透视校正）。
   * 返回 size×size 的 matrix，每项 { color, pending, confidence, background }。 */
  function scanGrid(grid, size) {
    if (SIZES.indexOf(size) < 0) throw new Error('不支持的棋盘路数：' + size);
    var rows = (grid || []).length;
    var cols = rows && grid[0] ? grid[0].length : 0;
    if (!rows || !cols) return emptyMatrix(size);

    var m = THRESHOLDS.edgeMargin;
    var matrix = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      var fy = m + (y + 0.5) / size * (1 - 2 * m);
      for (var x = 0; x < size; x++) {
        var fx = m + (x + 0.5) / size * (1 - 2 * m);
        var center = patchLum(grid, rows, cols, fx, fy, 0.012);
        var inner = ringAvg(grid, rows, cols, fx, fy, 0.045, 0.010);
        var outer = ringAvg(grid, rows, cols, fx, fy, 0.095, 0.010);
        var res = classifyCell(center, inner, outer);
        var confidence = res.pending ? 0.2 : 0.9;
        row.push({
          color: res.color,
          pending: res.pending,
          confidence: confidence,
          background: Math.round(outer)
        });
      }
      matrix.push(row);
    }
    return matrix;
  }

  function emptyMatrix(size) {
    var m = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      for (var x = 0; x < size; x++) row.push({ color: EMPTY, pending: false, confidence: 0 });
      m.push(row);
    }
    return m;
  }

  /* matrix → setup [color, x, y]（1 基）。pending 与空位不写入，避免误填。 */
  function matrixToSetup(matrix) {
    var setup = [];
    for (var y = 0; y < matrix.length; y++) {
      for (var x = 0; x < matrix[y].length; x++) {
        var cell = matrix[y][x];
        if (!cell || cell.pending || !cell.color) continue;
        setup.push([cell.color, x + 1, y + 1]);
      }
    }
    return setup;
  }

  /* setup → matrix（人工微调的初始基线；pending 标记在编辑器流程中另行维护）。 */
  function setupToMatrix(setup, size) {
    var matrix = emptyMatrix(size);
    (setup || []).forEach(function (s) {
      var color = s[0], x = s[1] - 1, y = s[2] - 1;
      if (x < 0 || x >= size || y < 0 || y >= size) return;
      if (color !== BLACK && color !== WHITE) return;
      matrix[y][x] = { color: color, pending: false, confidence: 1 };
    });
    return matrix;
  }

  function cloneMatrix(matrix) {
    return matrix.map(function (row) {
      return row.map(function (cell) {
        return { color: cell.color, pending: cell.pending, confidence: cell.confidence || 0 };
      });
    });
  }

  global.BoardScan = {
    BLACK: BLACK,
    WHITE: WHITE,
    EMPTY: EMPTY,
    SIZES: SIZES,
    THRESHOLDS: THRESHOLDS,
    luminance: luminance,
    classifyCell: classifyCell,
    scanGrid: scanGrid,
    emptyMatrix: emptyMatrix,
    matrixToSetup: matrixToSetup,
    setupToMatrix: setupToMatrix,
    cloneMatrix: cloneMatrix
  };
})(typeof window !== 'undefined' ? window : globalThis);
