/* 识谱纯函数回归：node tests/board-scan-flow.js
 * 合成像素网格覆盖黑/白/空/待确认四类交叉点；校验 pending 不写入 setup、往返转换与路数校验。
 * 另附旧纸棋盘合成场景：米色背景、深黑子、米白子、空位、模糊点，断言空位不误判白、
 * 已知黑白不丢失、模糊点保守 pending。 */
'use strict';

global.window = global;
require('../js/board-scan.js');

var assert = require('assert');
var Scan = global.BoardScan;
var passed = 0, failed = 0;

function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

var WOOD = { r: 196, g: 172, b: 128 };
var PAPER = { r: 214, g: 196, b: 162 };
var GRID = 128;

function makeGrid(bg) {
  var g = [];
  for (var y = 0; y < GRID; y++) {
    var row = [];
    for (var x = 0; x < GRID; x++) row.push({ r: bg.r, g: bg.g, b: bg.b });
    g.push(row);
  }
  return g;
}

function pix(ix, iy, size) {
  var m = Scan.THRESHOLDS.edgeMargin;
  var fx = m + (ix + 0.5) / size * (1 - 2 * m);
  var fy = m + (iy + 0.5) / size * (1 - 2 * m);
  return [
    Math.round(fx * (GRID - 1)),
    Math.round(fy * (GRID - 1))
  ];
}

function paintBlock(g, ix, iy, size, color, radius) {
  var c = pix(ix, iy, size);
  var r = radius || 3;
  for (var y = c[1] - r; y <= c[1] + r; y++) {
    for (var x = c[0] - r; x <= c[0] + r; x++) {
      if (y < 0 || y >= GRID || x < 0 || x >= GRID) continue;
      g[y][x] = { r: color.r, g: color.g, b: color.b };
    }
  }
}

function paintRim(g, ix, iy, size, color, dist) {
  var c = pix(ix, iy, size);
  for (var y = c[1] - dist; y <= c[1] + dist; y++) {
    for (var x = c[0] - dist; x <= c[0] + dist; x++) {
      if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1])) !== dist) continue;
      if (y < 0 || y >= GRID || x < 0 || x >= GRID) continue;
      g[y][x] = { r: color.r, g: color.g, b: color.b };
    }
  }
}

var BLACK_PIXEL = { r: 30, g: 30, b: 30 };
var WHITE_PIXEL = { r: 246, g: 246, b: 246 };
var WHITE_RIM = { r: 196, g: 196, b: 196 };

t('黑子：中心小块暗、比局部背景暗出阈值 → 识别为黑', function () {
  var g = makeGrid(WOOD);
  paintBlock(g, 4, 4, 9, BLACK_PIXEL, 5);
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[4][4].color, Scan.BLACK);
  assert.equal(m[4][4].pending, false);
  assert.equal(m[0][0].color, Scan.EMPTY);
});

t('白子：中心小块亮、明显亮于局部背景 → 识别为白', function () {
  var g = makeGrid(WOOD);
  paintBlock(g, 2, 6, 9, WHITE_PIXEL, 5);
  paintRim(g, 2, 6, 9, WHITE_RIM, 8);
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[6][2].color, Scan.WHITE);
  assert.equal(m[6][2].pending, false);
});

t('空位：均匀木色 → 空且非待确认', function () {
  var g = makeGrid(WOOD);
  var m = Scan.scanGrid(g, 9);
  m.forEach(function (row) {
    row.forEach(function (cell) {
      assert.equal(cell.color, Scan.EMPTY);
      assert.equal(cell.pending, false);
    });
  });
});

t('不确定：明暗差落在窄带 → pending 留空，不误填棋子', function () {
  var g = makeGrid(WOOD);
  paintBlock(g, 3, 3, 9, { r: 150, g: 150, b: 150 }, 5);
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[3][3].pending, true);
  assert.equal(m[3][3].color, Scan.EMPTY);
});

t('旧纸棋盘合成：空位不误判白，已知黑白不丢失，模糊点保守 pending', function () {
  var g = makeGrid(PAPER);
  paintBlock(g, 2, 2, 13, BLACK_PIXEL, 5);
  var offWhite = { r: 238, g: 232, b: 214 };
  var whiteRim = { r: 188, g: 176, b: 150 };
  paintBlock(g, 9, 4, 13, offWhite, 5);
  paintRim(g, 9, 4, 13, whiteRim, 8);
  paintBlock(g, 6, 6, 13, { r: 150, g: 148, b: 140 }, 5);

  var m = Scan.scanGrid(g, 13);
  assert.equal(m[2][2].color, Scan.BLACK);
  assert.equal(m[4][9].color, Scan.WHITE);
  assert.equal(m[6][6].pending, true);
  assert.equal(m[6][6].color, Scan.EMPTY);

  m.forEach(function (row, y) {
    row.forEach(function (cell, x) {
      if ((x === 2 && y === 2) || (x === 9 && y === 4) || (x === 6 && y === 6)) return;
      assert.equal(cell.color, Scan.EMPTY, '空位 (' + x + ',' + y + ') 不应判为棋子');
      assert.notEqual(cell.color, Scan.WHITE, '米色空位不得误判白子 (' + x + ',' + y + ')');
    });
  });
});

t('setup 转换：pending 与空位不写入；setup→matrix 往返一致', function () {
  var g = makeGrid(WOOD);
  paintBlock(g, 1, 1, 9, BLACK_PIXEL, 5);
  paintBlock(g, 7, 2, 9, WHITE_PIXEL, 5);
  paintRim(g, 7, 2, 9, WHITE_RIM, 8);
  paintBlock(g, 5, 5, 9, { r: 150, g: 150, b: 150 }, 5);
  var m = Scan.scanGrid(g, 9);
  var setup = Scan.matrixToSetup(m);
  assert.equal(setup.length, 2);
  assert.deepEqual(setup[0], [Scan.BLACK, 2, 2]);
  assert.deepEqual(setup[1], [Scan.WHITE, 8, 3]);

  var back = Scan.setupToMatrix(setup, 9);
  assert.equal(back[1][1].color, Scan.BLACK);
  assert.equal(back[2][7].color, Scan.WHITE);
  assert.equal(back[5][5].color, Scan.EMPTY);
});

t('路数校验：5 路等非支持尺寸抛错', function () {
  assert.throws(function () { Scan.scanGrid(makeGrid(WOOD), 5); });
  assert.throws(function () { Scan.scanGrid(makeGrid(WOOD), 21); });
});

process.exit(failed ? 1 : 0);
