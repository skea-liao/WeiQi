/* 发版一致性检查：版本号 / 缓存号在代码与 README 之间不得漂移。
 * 由 `npm test` 最前调用；任一不符即退出码 1，避免「改了两处漏了一处」。 */
'use strict';

var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }

var failed = 0;
function ok(msg) { console.log('  ok  ' + msg); }
function bad(msg) { console.error('  x ' + msg); failed++; }
function check(cond, msg) { if (cond) ok(msg); else bad(msg); }

var pkg = JSON.parse(read('package.json'));
var app = read('js/app.js');
var changelog = read('js/changelog.js');
var core = read('js/core.js');
var sw = read('sw.js');
var readme = read('README.md');

var appV = (app.match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1] ||
            (core.match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1];
var clV = (changelog.match(/v:\s*'([^']+)'/) || [])[1];
var cache = (sw.match(/CACHE_VERSION\s*=\s*'([^']+)'/) || [])[1];

check(appV === pkg.version, 'APP_VERSION(' + appV + ') 与 package.json(' + pkg.version + ') 一致');
check(clV === pkg.version, 'changelog 首条(' + clV + ') 与 package.json(' + pkg.version + ') 一致');
check(/^v\d+$/.test(cache || ''), 'sw.js CACHE_VERSION 格式合法(' + cache + ')');
check(readme.indexOf('当前版本（v' + pkg.version + '）') >= 0, 'README 功能页当前版本号为 v' + pkg.version);
check(readme.indexOf('当前版本：**v' + pkg.version + '**') >= 0, 'README 部署页当前版本号为 v' + pkg.version);
check(readme.indexOf('weiqi-first-step-' + cache) >= 0, 'README 缓存号与 sw.js 一致(' + cache + ')');

if (failed) {
  console.error('\n一致性检查未通过：' + failed + ' 处不一致');
  process.exit(1);
}
console.log('\n一致性检查通过');
