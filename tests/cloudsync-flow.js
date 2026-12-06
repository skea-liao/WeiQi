/* 云同步流程：node tests/cloudsync-flow.js
 * mock fetch + 最小 DOM 覆盖：粘贴 Token 登录（成功 / 无效 / 空值）；
 * Gist 首次创建 / 已有则比较 updatedAt；本地为空用云端、云端新覆盖本地；
 * 推送防抖；「我的」页粘贴 Token 全流程（真实 app.js）。 */
'use strict';

global.window = global; // 模块直接引用 window

require('../js/store.js');
require('../js/cloudsync.js');

var dom = require('./dom.js');
var assert = require('assert');
var CloudSync = global.CloudSync;

var TOKEN_KEY = 'weiqi-github-token';
var META_KEY = 'weiqi-github-meta';

var passed = 0, failed = 0;

async function t(name, fn) {
  try {
    global.localStorage.clear();
    await fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.log('  FAIL ' + name + ' :: ' + e.message);
  }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function jsonRes(data) {
  return { ok: true, status: 200, json: function () { return Promise.resolve(data); } };
}

function errRes(status) {
  return { ok: false, status: status, json: function () { return Promise.resolve({ message: 'error' }); } };
}

/* 按 URL 精确匹配的 fetch mock；handler 返回响应或响应工厂（第 n 次调用） */
function mockFetch(routes) {
  var calls = [];
  global.fetch = function (url, opts) {
    var key = String(url).split('?')[0];
    calls.push({
      url: String(url),
      method: (opts && opts.method) || 'GET',
      body: opts && opts.body,
      headers: (opts && opts.headers) || {}
    });
    var route = routes[key];
    var out = typeof route === 'function' ? route(calls.length) : route;
    return Promise.resolve(out || jsonRes({}));
  };
  return calls;
}

function localStores() {
  var ls = dom.createLocalStorage();
  var doc = dom.createDocument();
  return { ls: ls, doc: doc };
}

/* 单元测试用独立 localStorage（CloudSync 读写 global.localStorage） */
global.localStorage = dom.createLocalStorage();

function installDom(ls, doc) {
  Object.defineProperty(global, 'document', { value: doc, configurable: true, writable: true });
  Object.defineProperty(global, 'localStorage', { value: ls, configurable: true, writable: true });
  Object.defineProperty(global, 'navigator', { value: { vibrate: function () {} }, configurable: true, writable: true });
  Object.defineProperty(global, 'scrollTo', { value: function () {}, configurable: true, writable: true });
}

/* cloudsync 单元测试：注入记录型 cfg，不加载 app.js；empty 控制 isEmptyLocal */
function useRecorderCfg(empty) {
  var applied = [];
  var toasts = [];
  CloudSync.init({
    getSave: function () {
      return {
        study: { name: '测试棋', lessons: { 't-qi': true }, levels: {}, stats: { moves: 3 }, weakness: {}, mistakes: [] },
        game: { records: [{ id: 'g1' }], routes: [], notes: [], settings: {}, current: null }
      };
    },
    isEmptyLocal: function () { return !!empty; },
    applyCloud: function (payload) { applied.push(payload); },
    toast: function (msg) { toasts.push(msg); }
  });
  return { applied: applied, toasts: toasts };
}

function seedGist(updatedAt, studyName, id) {
  var content = JSON.stringify({
    app: 'weiqi-first-step', pkgVersion: 1, updatedAt: updatedAt,
    study: { name: studyName || '云端棋', lessons: {}, levels: {}, stats: {}, weakness: {}, mistakes: [] },
    game: { records: [], routes: [], notes: [], settings: {}, current: null }
  });
  return {
    id: id || 'gist-1',
    description: 'weiqi-first-step 云存档',
    files: { 'weiqi-save.json': { content: content } }
  };
}

function bootApp(seed) {
  var st = localStores();
  installDom(st.ls, st.doc);
  Object.keys(seed || {}).forEach(function (k) { st.ls.setItem(k, JSON.stringify(seed[k])); });
  /* app.js 裸全局依赖：必须先加载 engine/board/lessons/levels/coach，再加载 app.js */
  ['engine.js', 'ai.js', 'board.js', 'lessons.js', 'levels.js', 'coach.js'].forEach(function (f) {
    require('../js/' + f);
  });
  delete require.cache[require.resolve('../js/app.js')];
  require('../js/app.js');
  return st;
}

function $(sel) { return document.querySelector(sel); }
function clickAct(act) {
  var el = document.querySelector('[data-act="' + act + '"]');
  if (!el) throw new Error('找不到按钮 data-act=' + act);
  el.click();
  return el;
}

var SUITE = [
  ['粘贴 Token 登录成功：校验 /user 后保存 token', async function () {
    var calls = mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'tester' }); }
    });
    var res = await CloudSync.loginWithToken('  tok-1  ');
    assert.strictEqual(res.login, 'tester');
    assert.strictEqual(lsGet(TOKEN_KEY), 'tok-1', 'token 未保存或未去除首尾空格');
    var st = CloudSync.status();
    assert.strictEqual(st.loggedIn, true);
    assert.strictEqual(st.login, 'tester');
    assert.strictEqual(calls.length, 1, '应只请求一次 /user');
    assert.strictEqual(calls[0].method, 'GET');
    assert.ok(calls[0].url.indexOf('/user') >= 0);
    assert.strictEqual(calls[0].headers.Authorization, 'token tok-1', '未带 Authorization 头');
    CloudSync.logout();
    assert.strictEqual(CloudSync.status().loggedIn, false, '退出后应未登录');
    assert.strictEqual(lsGet(TOKEN_KEY), null, '退出应清除 token');
  }],

  ['Token 无效（401）：中文提示且不保存 token', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return errRes(401); }
    });
    var msg = '';
    try { await CloudSync.loginWithToken('bad-token'); } catch (e) { msg = e.message; }
    assert.strictEqual(msg, 'Token 无效或已过期，请重新生成');
    assert.strictEqual(lsGet(TOKEN_KEY), null, '失败不应保存 token');
    assert.strictEqual(CloudSync.status().loggedIn, false);
  }],

  ['空 Token：直接提示，不发请求', async function () {
    var calls = mockFetch({});
    var msg = '';
    try { await CloudSync.loginWithToken('   '); } catch (e) { msg = e.message; }
    assert.strictEqual(msg, '请先粘贴 GitHub Token');
    assert.strictEqual(calls.length, 0, '空值不应发起请求');
  }],

  ['云端为空：登录后本地数据自动创建 private Gist', async function () {
    useRecorderCfg(false);
    var calls = mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'tester' }); },
      'https://api.github.com/user/gists': function () { return jsonRes([]); },
      'https://api.github.com/gists': function () { return jsonRes({ id: 'gist-new' }); }
    });
    await CloudSync.loginWithToken('tok-3');
    var r = await CloudSync.syncNow();
    assert.strictEqual(r.pulled, false, '云端为空不应拉取采纳');
    assert.strictEqual(r.pushed, true);
    var create = calls.filter(function (c) { return c.url === 'https://api.github.com/gists' && c.method === 'POST'; })[0];
    assert.ok(create, '未创建 Gist');
    var body = JSON.parse(create.body);
    assert.strictEqual(body.public, false, 'Gist 应为 private');
    assert.strictEqual(body.description, 'weiqi-first-step 云存档');
    var content = JSON.parse(body.files['weiqi-save.json'].content);
    assert.strictEqual(content.app, 'weiqi-first-step');
    assert.strictEqual(content.study.name, '测试棋', '云端内容应来自本地');
    assert.strictEqual(content.game.records.length, 1);
    assert.ok(typeof content.updatedAt === 'number');
    var st = CloudSync.status();
    assert.strictEqual(st.gistId, 'gist-new');
    assert.ok(st.lastSyncAt > 0, '应记录上次同步时间');
  }],

  ['已有 Gist 且云端更新：覆盖本地并提示「已从云端恢复」', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { gistId: 'gist-1', localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-4');
    mockFetch({
      'https://api.github.com/gists/gist-1': function () {
        return jsonRes(seedGist(2000, '云端棋'));
      }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true);
    assert.strictEqual(r.reason, 'newer');
    assert.strictEqual(cfg.applied.length, 1, '应覆盖本地一次');
    assert.strictEqual(cfg.applied[0].study.name, '云端棋');
    assert.deepStrictEqual(cfg.toasts, ['已从云端恢复']);
    var meta = JSON.parse(lsGet(META_KEY));
    assert.strictEqual(meta.localUpdatedAt, 2000, '本地时间戳应跟到云端');
  }],

  ['本地为空：直接采用云端（即使云端时间戳更旧）', async function () {
    var cfg = useRecorderCfg(true);
    lsSet(META_KEY, { gistId: 'gist-1', localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-5');
    mockFetch({
      'https://api.github.com/gists/gist-1': function () {
        return jsonRes(seedGist(2000, '云端棋'));
      }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true);
    assert.strictEqual(r.reason, 'empty');
    assert.strictEqual(cfg.applied.length, 1);
    assert.strictEqual(cfg.applied[0].study.name, '云端棋');
    assert.deepStrictEqual(cfg.toasts, [], '本地为空直接采用不应提示覆盖');
  }],

  ['云端更旧：本地数据不动', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { gistId: 'gist-1', localUpdatedAt: 3000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-6');
    mockFetch({
      'https://api.github.com/gists/gist-1': function () {
        return jsonRes(seedGist(2000, '云端棋'));
      }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, false);
    assert.strictEqual(cfg.applied.length, 0, '云端更旧不应覆盖本地');
    assert.deepStrictEqual(cfg.toasts, []);
  }],

  ['无 gistId 时拉取返回 needGistId，不调列表端点', async function () {
    useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-nogist');
    var calls = mockFetch({});
    var r = await CloudSync.pull();
    assert.strictEqual(r.needGistId, true, '无 gistId 应提示需填写存档 ID');
    assert.strictEqual(r.adopted, false);
    assert.strictEqual(calls.length, 0, '列表端点已废弃，不应发请求');
  }],

  ['setGistId：填写后拉取走直连并采纳云端', async function () {
    var cfg = useRecorderCfg(true);
    lsSet(TOKEN_KEY, 'tok-setgid');
    mockFetch({
      'https://api.github.com/gists/gist-9': function () {
        return jsonRes(seedGist(2000, '云端棋', 'gist-9'));
      }
    });
    assert.strictEqual(CloudSync.setGistId('  gist-9  '), true, '应去除首尾空格并保存');
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true);
    assert.strictEqual(r.reason, 'empty');
    assert.strictEqual(cfg.applied.length, 1);
    assert.strictEqual(CloudSync.status().gistId, 'gist-9', 'status 应同步 gistId');
    assert.strictEqual(CloudSync.setGistId(''), false, '空值不应保存');
  }],

  ['推送防抖：多次保存只排一个定时器，触发后 PATCH 已有 Gist', async function () {
    useRecorderCfg(false);
    lsSet(META_KEY, { gistId: 'gist-1', localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-7');
    var calls = mockFetch({
      'https://api.github.com/gists/gist-1': function () {
        return jsonRes(seedGist(1000, '云端棋'));
      }
    });
    var realSetTimeout = global.setTimeout;
    var captured = [];
    global.setTimeout = function (fn, ms) { captured.push({ fn: fn, ms: ms }); return { fake: captured.length }; };
    CloudSync.schedulePush();
    CloudSync.schedulePush();
    CloudSync.schedulePush();
    global.setTimeout = realSetTimeout;
    assert.strictEqual(captured.length, 1, '防抖应只排一个定时器');
    assert.strictEqual(captured[0].ms, 10000, '防抖间隔应为 10 秒');
    captured[0].fn(); // 手动触发推送
    await sleep(20);
    assert.strictEqual(calls.filter(function (c) { return c.url.indexOf('/user/gists') >= 0; }).length, 0, '有 gistId 时不应调用列表端点');
    var patch = calls.filter(function (c) { return c.url === 'https://api.github.com/gists/gist-1' && c.method === 'PATCH'; })[0];
    assert.ok(patch, '未 PATCH 已有 Gist');
    var content = JSON.parse(JSON.parse(patch.body).files['weiqi-save.json'].content);
    assert.strictEqual(content.study.name, '测试棋', 'PATCH 内容应来自本地');
    assert.ok(content.updatedAt >= 1000);
  }],

  ['推送失败静默放弃：POST 建档失败返回 pushed:false 不抛错', async function () {
    useRecorderCfg(false);
    lsSet(TOKEN_KEY, 'tok-8');
    mockFetch({
      'https://api.github.com/user/gists': function () { return jsonRes([]); },
      'https://api.github.com/gists': function () { return errRes(403); }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false);
    assert.ok(r.reason.indexOf('Token 权限不足') >= 0, '应带权限不足原因');
  }],

  ['列表端点 403 不阻断：仍能新建 Gist 完成同步', async function () {
    useRecorderCfg(false);
    lsSet(TOKEN_KEY, 'tok-403');
    mockFetch({
      'https://api.github.com/user/gists': function () { return errRes(403); },
      'https://api.github.com/gists': function () { return jsonRes({ id: 'gist-403' }); }
    });
    var r = await CloudSync.syncNow();
    assert.strictEqual(r.pushed, true, '列表 403 不应阻断新建');
    assert.strictEqual(r.gistId, 'gist-403');
  }],

  ['「我的」页：粘贴 Token 登录后显示用户名与同步/退出', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'github-user' }); },
      'https://api.github.com/user/gists': function () { return jsonRes([]); },
      'https://api.github.com/gists': function () { return jsonRes({ id: 'gist-new' }); }
    });
    var st = bootApp({ name: '测试棋' });
    clickAct('tab-me');
    assert.ok($('[data-act="cloud-login"]'), '未登录应显示登录入口');
    assert.ok(!$('[data-act="cloud-sync"]'), '未登录不应显示立即同步');

    clickAct('cloud-login');
    var ta = $('#cloud-token-text');
    assert.ok(ta, '登录弹窗应有 Token 输入框');
    assert.ok($('[data-act="cloud-login-save"]'), '登录弹窗应有登录并同步按钮');
    ta.value = 'tok-live';
    clickAct('cloud-login-save');
    await sleep(50);

    assert.ok($('[data-act="cloud-sync"]'), '登录后应显示立即同步');
    assert.ok($('[data-act="cloud-logout"]'), '登录建档后应显示退出登录');
    assert.ok(!$('[data-act="cloud-gistid"]'), '有存档 ID 时不应显示填写入口');
    var syncRow = $('[data-act="cloud-sync"]');
    assert.ok(syncRow.textContent.indexOf('github-user') >= 0, '应显示登录用户名');
    assert.ok(syncRow.textContent.indexOf('上次同步') >= 0, '应显示上次同步时间');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), 'tok-live', 'token 应存进本机');

    clickAct('cloud-logout');
    assert.ok($('[data-act="cloud-login"]'), '退出后应回到登录入口');
    assert.ok(!$('[data-act="cloud-logout"]'), '退出后不应再显示退出按钮');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), null, '退出应清除 token');
  }],

  ['「我的」页：登录后填写云端存档 ID 并完成新设备首次同步', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'tester' }); },
      'https://api.github.com/user/gists': function () { return errRes(404); },
      'https://api.github.com/gists': function () { return errRes(403); },
      'https://api.github.com/gists/gist-shared': function () {
        return jsonRes(seedGist(2000, '云端棋', 'gist-shared'));
      }
    });
    var st = bootApp({ name: '测试棋' });
    clickAct('tab-me');
    clickAct('cloud-login');
    $('#cloud-token-text').value = 'tok-live2';
    clickAct('cloud-login-save');
    await sleep(40);
    assert.ok($('[data-act="cloud-gistid"]'), '新设备应显示填写存档 ID 入口');

    clickAct('cloud-gistid');
    var ta = $('#cloud-gistid-text');
    assert.ok(ta, '填写弹窗应有存档 ID 输入框');
    assert.ok($('[data-act="cloud-gistid-save"]'), '填写弹窗应有保存并同步按钮');
    ta.value = 'gist-shared';
    clickAct('cloud-gistid-save');
    await sleep(40);

    assert.ok($('[data-act="cloud-logout"]'), '填写后应显示退出登录');
    assert.ok($('[data-act="cloud-logout"]').textContent.indexOf('gist-shared') >= 0, '应显示云端存档 ID');
    var toastEl = document.querySelector('#toast');
    assert.ok(toastEl.textContent.indexOf('已从云端恢复') >= 0, '应提示已从云端恢复');
    var meta = JSON.parse(st.ls.getItem(META_KEY));
    assert.strictEqual(meta.gistId, 'gist-shared', '存档 ID 应写入本地元数据');
  }],

  ['「我的」页：同步失败提示具体原因，不弹成功文案', async function () {
    mockFetch({
      'https://api.github.com/user/gists': function () { return errRes(403); },
      'https://api.github.com/gists': function () { return errRes(403); }
    });
    var st = bootApp({ name: '测试棋' });
    st.ls.setItem(TOKEN_KEY, 'tok-403b');
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/app.js');
    clickAct('tab-me');
    clickAct('cloud-sync');
    await sleep(30);
    var toastEl = document.querySelector('#toast');
    assert.ok(toastEl.textContent.indexOf('同步失败') >= 0, '失败应提示「同步失败」');
    assert.ok(toastEl.textContent.indexOf('Token 权限不足') >= 0, '失败应带具体原因');
    assert.ok(toastEl.textContent.indexOf('已与云端同步') < 0, '不应误报成功');
  }],

  ['列表端点 404 不阻断：仍能新建 Gist 完成同步', async function () {
    useRecorderCfg(false);
    lsSet(TOKEN_KEY, 'tok-404');
    mockFetch({
      'https://api.github.com/user/gists': function () { return errRes(404); },
      'https://api.github.com/gists': function () { return jsonRes({ id: 'gist-404' }); }
    });
    var r = await CloudSync.syncNow();
    assert.strictEqual(r.pushed, true, '列表 404 不应阻断新建');
    assert.strictEqual(r.gistId, 'gist-404');
  }],

  ['「我的」页显示 Token 尾号，更换 Token 后尾号随之更新', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'github-user' }); },
      'https://api.github.com/user/gists': function () { return jsonRes([]); },
      'https://api.github.com/gists': function () { return jsonRes({ id: 'gist-tail' }); }
    });
    var st = bootApp({ name: '测试棋' });
    st.ls.setItem(TOKEN_KEY, 'ghp_aaaaaaaa1234');
    st.ls.setItem(META_KEY, JSON.stringify({ login: 'github-user', localUpdatedAt: 0, lastSyncAt: 0 }));
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/app.js');
    clickAct('tab-me');
    var html = document.querySelector('#app').textContent;
    assert.ok(html.indexOf('…1234') >= 0, '应显示 Token 尾号 1234');
    assert.ok($('[data-act="cloud-relogin"]'), '已登录应显示更换 Token 入口');

    clickAct('cloud-relogin');
    var ta = $('#cloud-token-text');
    assert.ok(ta, '更换 Token 应直接弹出粘贴框，无需先退出登录');
    ta.value = 'ghp_bbbbbbbb9999';
    clickAct('cloud-login-save');
    await sleep(40);
    var html2 = document.querySelector('#app').textContent;
    assert.ok(html2.indexOf('…9999') >= 0, '换 Token 后尾号应更新为 9999');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), 'ghp_bbbbbbbb9999', '新 Token 应覆盖旧 Token');
  }]
];

function lsGet(k) { return global.localStorage.getItem(k); }
function lsSet(k, v) { global.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }

(async function main() {
  console.log('云同步流程测试:');
  for (var i = 0; i < SUITE.length; i++) {
    await t(SUITE[i][0], SUITE[i][1]);
  }
  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  process.exit(failed ? 1 : 0);
})();
