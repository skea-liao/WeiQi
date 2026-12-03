/* 发布前检查（在 `npm test` 之后运行）：查看工作区状态并提示推送。
 * package.json 中配置为 `npm run release` = `npm test && node tests/release.js`。 */
'use strict';

var cp = require('child_process');
var path = require('path');

var root = path.join(__dirname, '..');

var dirty = '';
try {
  dirty = cp.execSync('git status --porcelain', { cwd: root, encoding: 'utf8' }).trim();
} catch (e) {
  dirty = '';
}

console.log('\n== 工作区 ==');
if (dirty) {
  console.log(dirty);
  console.log('\n提示：发布前请先提交（git add -A && git commit）。');
} else {
  console.log('工作区干净，可以推送。');
}

console.log('\n== 下一步 ==');
console.log('git push origin main   # GitHub Pages 将自动构建发布');
