/* 识谱纯函数回归：node tests/board-scan-flow.js
 * 合成像素网格覆盖黑/白/空/待确认四类交叉点；校验 pending 不写入 setup、往返转换与路数校验。 */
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

function makeGrid(size, painter) {
  var g = [];
  for (var y = 0; y < size; y++) {
    var row = [];
    for (var x = 0; x < size; x++) {
      var p = { r: WOOD.r, g: WOOD.g, b: WOOD.b };
      if (painter) painter(p, x, y);
      row.push(p);
    }
    g.push(row);
  }
  return g;
}

t('黑子：中心暗、比环带暗出阈值 → 识别为黑', function () {
  var g = makeGrid(9, function (p, x, y) {
    if (x === 4 && y === 4) { p.r = 28; p.g = 28; p.b = 28; }
  });
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[4][4].color, Scan.BLACK);
  assert.equal(m[4][4].pending, false);
  assert.equal(m[0][0].color, Scan.EMPTY);
});

t('白子：中心亮、环带较暗 → 识别为白', function () {
  var g = makeGrid(9, function (p, x, y) {
    if (x === 2 && y === 6) { p.r = 246; p.g = 246; p.b = 246; }
  });
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[6][2].color, Scan.WHITE);
  assert.equal(m[6][2].pending, false);
});

t('空位：均匀木色 → 空且非待确认', function () {
  var g = makeGrid(9);
  var m = Scan.scanGrid(g, 9);
  m.forEach(function (row) {
    row.forEach(function (cell) {
      assert.equal(cell.color, Scan.EMPTY);
      assert.equal(cell.pending, false);
    });
  });
});

t('不确定：明暗差落在窄带 → pending 留空，不误填棋子', function () {
  var g = makeGrid(9, function (p, x, y) {
    if (x === 3 && y === 3) { p.r = 150; p.g = 150; p.b = 150; }
  });
  var m = Scan.scanGrid(g, 9);
  assert.equal(m[3][3].pending, true);
  assert.equal(m[3][3].color, Scan.EMPTY);
});

t('setup 转换：pending 与空位不写入；setup→matrix 往返一致', function () {
  var g = makeGrid(9, function (p, x, y) {
    if (x === 1 && y === 1) { p.r = 28; p.g = 28; p.b = 28; }
    if (x === 7 && y === 2) { p.r = 246; p.g = 246; p.b = 246; }
    if (x === 5 && y === 5) { p.r = 150; p.g = 150; p.b = 150; }
  });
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
  assert.throws(function () { Scan.scanGrid(makeGrid(9), 5); });
  assert.throws(function () { Scan.scanGrid(makeGrid(9), 21); });
});

process.exit(failed ? 1 : 0);
