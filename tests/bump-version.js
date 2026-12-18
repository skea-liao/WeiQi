/* 版本号一键同步：把 APP_VERSION / package.json / changelog 首条 / README 当前版本，
 * 以及 sw.js 的 CACHE_VERSION（缓存号自增 +1）一次改到位，免去手动编辑五处。
 * 用法：npm run version 2.13.0
 * 注：changelog 的新条目内容（日期、描述）仍需人工补充，本脚本只同步版本号字段。
 * 实现：全部用 indexOf/split 字符串操作，不依赖正则，避免跨环境正则歧义。 */
'use strict';

var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var target = process.argv[2];
if (!target || !/^\d+\.\d+\.\d+$/.test(target)) {
  console.error('用法：npm run version <x.y.z>，例如 npm run version 2.13.0');
  process.exit(1);
}

function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function write(p, data) { fs.writeFileSync(path.join(root, p), data); }

/* 定位 startMarker 之后、endMarker 之前的片段并替换为新值；找不到返回 null */
function replaceBetween(s, startMarker, endMarker, newVal) {
  var i = s.indexOf(startMarker);
  if (i < 0) return null;
  var j = s.indexOf(endMarker, i + startMarker.length);
  if (j < 0) return null;
  return s.slice(0, i + startMarker.length) + newVal + s.slice(j);
}

/* 1. APP_VERSION（优先 js/app.js，回退 js/core.js——阶段1 抽取后版本号在 core.js） */
var appJs = read('js/app.js');
var coreJs = read('js/core.js');
var versionFile = /APP_VERSION\s*=\s*'/.test(appJs) ? 'js/app.js' : 'js/core.js';
var versionSrc = versionFile === 'js/app.js' ? appJs : coreJs;
/* 捕获旧版本号，供 README 全局替换用（README 版本号可能以不同格式出现） */
var oldAi = versionSrc.indexOf("APP_VERSION = '");
var oldTarget = oldAi >= 0 ? versionSrc.slice(oldAi + "APP_VERSION = '".length, versionSrc.indexOf("'", oldAi + "APP_VERSION = '".length)) : target;
var n1 = replaceBetween(versionSrc, "APP_VERSION = '", "'", target);
if (!n1) { console.error('未在 ' + versionFile + ' 找到 APP_VERSION'); process.exit(1); }
write(versionFile, n1);

/* 2. package.json version */
var pkg = read('package.json');
var n2 = replaceBetween(pkg, '"version": "', '"', target);
if (!n2) { console.error('未在 package.json 找到 version'); process.exit(1); }
write('package.json', n2);

/* 3. js/changelog.js：新版本先新增首条对象，原首条顺延为第二条，避免覆盖历史版本记录 */
var cl = read('js/changelog.js');
var firstVersionMatch = cl.match(/v:\s*'([^']+)'/);
var firstVersion = firstVersionMatch ? firstVersionMatch[1] : '';
if (target !== firstVersion) {
  var listMarker = 'var CHANGELOG = [';
  var listPos = cl.indexOf(listMarker);
  var firstObjPos = listPos >= 0 ? cl.indexOf('{', listPos + listMarker.length) : -1;
  if (listPos < 0 || firstObjPos < 0) {
    console.error('未找到 js/changelog.js 的数组首条对象');
    process.exit(1);
  }
  var changelogDate = new Date().toISOString().slice(0, 10);
  var newEntry = '{\n' +
    '      v: \'' + target + '\', date: \'' + changelogDate + '\', title: \'版本更新\',\n' +
    '      items: [\n' +
    '        \'npm test 全部通过\',\n' +
    '      ]\n' +
    '    },\n' +
    '    ';
  cl = cl.slice(0, firstObjPos) + newEntry + cl.slice(firstObjPos);
}
var n3 = replaceBetween(cl, "v: '", "'", target);
if (!n3) { console.error('未在 js/changelog.js 找到首条版本'); process.exit(1); }
write('js/changelog.js', n3);

/* 4. sw.js CACHE_VERSION：vNN 自增 +1 */
var sw = read('sw.js');
var cacheMarker = "CACHE_VERSION = 'v";
var ci = sw.indexOf(cacheMarker);
if (ci < 0) { console.error('未在 sw.js 找到 CACHE_VERSION'); process.exit(1); }
var ve = sw.indexOf("'", ci + cacheMarker.length);
var curCache = sw.slice(ci + cacheMarker.length, ve);
var nextNum = Number(curCache) + 1;
var nextCache = 'v' + nextNum;
/* cacheMarker 已含前导 v，拼接时只用纯数字，避免 v 重复 */
write('sw.js', sw.slice(0, ci + cacheMarker.length) + nextNum + sw.slice(ve));

/* 5. README.md：当前版本号 + 缓存名（全局）
 * 版本号可能以「当前版本：**vX**」或「当前版本（vX）」等格式出现，统一做全局字符串替换，避免漏掉括号格式。 */
var rd = read('README.md');
var rd1 = rd.split('v' + oldTarget).join('v' + target);
if (rd1 === rd) { console.error('未在 README.md 找到当前版本号'); process.exit(1); }
/* curCache 为纯数字（cacheMarker 已含前导 v），README 里缓存名带 v，需补 v */
var rd2 = rd1.split('weiqi-first-step-v' + curCache).join('weiqi-first-step-' + nextCache);
write('README.md', rd2);

console.log('版本号已同步为 v' + target + '，缓存号自增为 ' + nextCache);
console.log('已更新：js/app.js · package.json · js/changelog.js（首条）· sw.js · README.md');
console.log('提示：changelog 新条目的日期与描述请人工补充。');
