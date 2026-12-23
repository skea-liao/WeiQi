/* 测试调度器：一致性检查前置，其余脚本并行执行，避免串行累加。
 * 用法：
 *   node tests/parallel.js            # 全量（consistency + 7 个并行）
 *   node tests/parallel.js coach-flow # 只跑指定子集（按脚本名，可多个）
 * package.json 中 `npm test` 即指向本文件，npm test -- <名> 可传子集。 */
'use strict';

var cp = require('child_process');
var path = require('path');

var root = path.join(__dirname, '..');
var SCRIPTS = ['run', 'app-flow', 'coach-flow', 'diagnose-flow', 'save-flow', 'cloudsync-flow', 'tree-flow', 'classic-flow', 'review-note-flow', 'review-archive-flow', 'review-book-flow', 'mistakes-flow', 'mistake-trend-flow', 'sgf-flow', 'sgf-batch-flow', 'board-scan-flow', 'templates-flow', 'template-flow', 'sw-update-flow'];

function runOne(name) {
  return new Promise(function (resolve) {
    var file = path.join(__dirname, name + '.js');
    var p = cp.spawn(process.execPath, [file], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    var out = '';
    p.stdout.on('data', function (d) { out += d; });
    p.stderr.on('data', function (d) { out += d; });
    p.on('error', function (e) { resolve({ name: name, code: 1, out: out + '\n' + (e && e.message) }); });
    p.on('exit', function (code) { resolve({ name: name, code: code || 0, out: out }); });
  });
}

function main() {
  var args = process.argv.slice(2).map(function (a) { return a.replace(/\.js$/, ''); });
  var subset = args.filter(function (a) { return SCRIPTS.indexOf(a) >= 0; });
  var targets;

  if (subset.length) {
    targets = subset;
  } else {
    /* 全量：先跑一致性门禁，失败即终止，不再浪费后续并行开销 */
    var c = cp.spawnSync(process.execPath, [path.join(__dirname, 'consistency.js')], { cwd: root, encoding: 'utf8' });
    var cOut = (c.stdout || '') + (c.stderr || '');
    console.log(cOut.trim());
    if (c.status !== 0) {
      console.log('一致性检查失败，终止。');
      process.exit(1);
    }
    targets = SCRIPTS;
  }

  console.log('\n== 并行测试：' + targets.join(' / ') + ' ==\n');

  Promise.all(targets.map(runOne)).then(function (results) {
    results.forEach(function (r) {
      console.log('\n--- ' + r.name + ' (exit ' + r.code + ') ---');
      console.log(r.out.trim());
    });
    var failed = results.filter(function (r) { return r.code !== 0; });
    if (failed.length) {
      console.log('\n== 失败：' + failed.map(function (r) { return r.name; }).join(', ') + ' ==');
      process.exit(1);
    }
    console.log('\n全部测试通过。');
  });
}

main();
