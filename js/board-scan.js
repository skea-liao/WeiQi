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

  /* 阈值集中在一处，便于测试覆盖与后续调参：
   * blackDark：中心亮度低于此值判黑；blackGap：中心须比周围暗出该差值才算黑子投影。
   * whiteLight：中心亮度高于此值判白；whiteGap：白子周围阴影比中心暗出该差值。
   * pendingGap：明暗差落在窄带内、轮廓不够确定 → 待确认，不当作空位也不当作棋子。 */
  var THRESHOLDS = {
    blackDark: 80,
    blackGap: 25,
    whiteLight: 185,
    whiteGap: 15,
    pendingMinLum: 100,
    pendingMaxLum: 165,
    pendingMinGap: 10,
    pendingMaxGap: 35
  };

  /* 单个交叉点分类。输入中心与周围环带亮度（0–255）。
   * 返回 { color: 0|1|2, pending: bool }；pending 时 color 恒为 0（空位）。
   * 判定以中心亮度为主、环带对比为辅，避免邻点棋子把相邻空位误判成白子。 */
  function classifyLuminance(lumCenter, lumRing) {
    var t = THRESHOLDS;
    if (typeof lumCenter !== 'number' || !isFinite(lumCenter) ||
        typeof lumRing !== 'number' || !isFinite(lumRing)) {
      return { color: EMPTY, pending: true };
    }
    var gap = lumRing - lumCenter; /* 黑子中心比环带暗 → 正值；白子中心亮、环带有阴影 → 负值 */

    if (lumCenter < t.blackDark && gap > t.blackGap) {
      return { color: BLACK, pending: false };
    }
    if (lumCenter > t.whiteLight && gap < -t.whiteGap) {
      return { color: WHITE, pending: false };
    }
    /* 明暗差处于不确定窄带、且中心亮度本身介于黑白之间：轮廓模糊 / 光照不均，留待人工确认 */
    var absGap = Math.abs(gap);
    if (lumCenter >= t.pendingMinLum && lumCenter <= t.pendingMaxLum &&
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

  /* 从像素网格扫描整个棋盘。grid: rows×cols 的 {r,g,b}；size: 9/13/19。
   * 交叉点按均匀网格布点（照片倾斜 / 畸变由人工微调阶段纠正，识别阶段不做透视校正）。
   * 返回 size×size 的 matrix，每项 { color, pending, confidence }。 */
  function scanGrid(grid, size) {
    if (SIZES.indexOf(size) < 0) throw new Error('不支持的棋盘路数：' + size);
    var rows = (grid || []).length;
    var cols = rows && grid[0] ? grid[0].length : 0;
    if (!rows || !cols) return emptyMatrix(size);

    var matrix = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      var fy = (y + 0.5) / size;
      for (var x = 0; x < size; x++) {
        var fx = (x + 0.5) / size;
        var center = pixelAt(grid, rows, cols, fx, fy);
        /* 环带四个方向采样取平均，代表棋子外圈 / 棋盘底色 */
        var ringSamples = [
          pixelAt(grid, rows, cols, Math.max(0, fx - 0.07), fy),
          pixelAt(grid, rows, cols, Math.min(1, fx + 0.07), fy),
          pixelAt(grid, rows, cols, fx, Math.max(0, fy - 0.07)),
          pixelAt(grid, rows, cols, fx, Math.min(1, fy + 0.07))
        ];
        var ringLum = ringSamples.reduce(function (sum, p) {
          return sum + luminance(p.r, p.g, p.b);
        }, 0) / ringSamples.length;
        var res = classifyLuminance(luminance(center.r, center.g, center.b), ringLum);
        var confidence = res.pending ? 0.2 : 0.9;
        row.push({ color: res.color, pending: res.pending, confidence: confidence });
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
    classifyLuminance: classifyLuminance,
    scanGrid: scanGrid,
    emptyMatrix: emptyMatrix,
    matrixToSetup: matrixToSetup,
    setupToMatrix: setupToMatrix,
    cloneMatrix: cloneMatrix
  };
})(typeof window !== 'undefined' ? window : globalThis);
