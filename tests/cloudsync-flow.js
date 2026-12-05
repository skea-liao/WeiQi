/* 云同步流程：node tests/cloudsync-flow.js
 * mock fetch + 最小 DOM 覆盖：设备码拿码 → 轮询成功 → token 保存；
 * Gist 首次创建 / 已有则比较 updatedAt；本地为空用云端、云端新覆盖本地；
 * 推送防抖；登录态展示（真实 app.js「我的」页）。 */
'use strict';

global.window = global; // 模块直接引用 window

require('../js/store.js');
require('../js/cloudsync.js');

var dom = require('./dom.js');
var assert = require('assert');
var CloudSync = global.CloudSync;

var TOKEN_KEY = 'weiqi-github-token';
var META_KEY = 'weiqi-github-meta';
var STATE_KEY = 'weiqi-first-step:v1';
var GAME_KEY = 'weiqi-game:v1';

var passed = 0, failed = 0;

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function jsonRes(data) {
  return { ok: true, status: 200, json: function () { return Promise.resolve(data); } };
}

/* 按 URL 精确匹配的 fetch mock；handler 返回响应或响应工厂（第 n 次调用） */
function mockFetch(routes) {
  var calls = [];
  global.fetch = function (url, opts) {
    var key = String(url).split('?')[0];
    calls.push({ url: String(url), method: (opts && opts.method) || 'GET', body: opts && opts.body });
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
    clientId: 'test-client',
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

function seedGist(updatedAt, studyName) {
  var content = JSON.stringify({
    app: 'weiqi-first-step', pkgVersion: 1, updatedAt: updatedAt,
    study: { name: studyName || '云端棋', lessons: {}, levels: {}, stats: {}, weakness: {}, mistakes: [] },
    game: { records: [], routes: [], notes: [], settings: {}, current: null }
  });
  return {
    id: 'gist-1',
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
  ['设备码拿码 → 轮询成功 → token 保存、登录态可见', async function () {
    var calls = mockFetch({
      'https://github.com/login/device/code': function () {
        return jsonRes({ user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', device_code: 'dev-1', interval: 0.01, expires_in: 900 });
      },
      'https://github.com/login/oauth/access_token': function () {
        return jsonRes({ access_token: 'tok-1', token_type: 'bearer' });
      },
      'https://api.github.com/user': function () {
        return jsonRes({ login: 'tester' });
      }
    });
    var seen = null;
    CloudSync.init({ clientId: 'test-client' });
    var res = await CloudSync.login(function (dc) { seen = dc; });
    assert.strictEqual(seen.userCode, 'ABCD-1234', '用户码未回传 UI');
    assert.ok(seen.verifyUrl.indexOf('github.com/login/device') >= 0, '验证链接缺失');
    assert.strictEqual(res.login, 'tester');
    assert.strictEqual(lsGet(TOKEN_KEY), 'tok-1', 'token 未保存');
    var st = CloudSync.status();
    assert.strictEqual(st.loggedIn, true);
    assert.strictEqual(st.login, 'tester');
    assert.ok(calls.some(function (c) { return c.url.indexOf('/login/device/code') >= 0 && c.method === 'POST'; }), '未请求设备码');
    assert.ok(calls.some(function (c) { return c.url.indexOf('/login/oauth/access_token') >= 0; }), '未轮询 token');
    CloudSync.logout();
    assert.strictEqual(CloudSync.status().loggedIn, false, '退出后应未登录');
  }],

  ['轮询遇 authorization_pending 自动重试后成功', async function () {
    var n = 0;
    mockFetch({
      'https://github.com/login/device/code': function () {
        return jsonRes({ user_code: 'WXYZ-5678', verification_uri: 'https://github.com/login/device', device_code: 'dev-2', interval: 0.01, expires_in: 900 });
      },
      'https://github.com/login/oauth/access_token': function () {
        n++;
        return n === 1
          ? jsonRes({ error: 'authorization_pending' })
          : jsonRes({ access_token: 'tok-2', token_type: 'bearer' });
      },
      'https://api.github.com/user': function () {
        return jsonRes({ login: 'tester2' });
      }
    });
    CloudSync.init({ clientId: 'test-client' });
    var res = await CloudSync.login(function () {});
    assert.strictEqual(n, 2, 'pending 后应再轮询一次');    assert.strictEqual(res.login, 'tester2');
    assert.strictEqual(lsGet(TOKEN_KEY), 'tok-2');
  }],

  ['云端为空：首次登录后本地数据自动创建 private Gist', async function () {
    var cfg = useRecorderCfg(false);
    var calls = mockFetch({
      'https://github.com/login/device/code': function () {
        return jsonRes({ user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', device_code: 'dev-1', interval: 0.01, expires_in: 900 });
      },
      'https://github.com/login/oauth/access_token': function () {
        return jsonRes({ access_token: 'tok-3', token_type: 'bearer' });
      },
      'https://api.github.com/user': function () {
        return jsonRes({ login: 'tester' });
      },
      'https://api.github.com/user/gists': function () {
        return jsonRes([]); // 云端为空
      },
      'https://api.github.com/gists': function () {
        return jsonRes({ id: 'gist-new' });
      }
    });
    await CloudSync.login(function () {});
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
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-4');
    mockFetch({
      'https://api.github.com/user/gists': function () {
        return jsonRes([seedGist(2000, '云端棋')]);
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
    lsSet(META_KEY, { localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-5');
    mockFetch({
      'https://api.github.com/user/gists': function () {
        return jsonRes([seedGist(2000, '云端棋')]);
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
    lsSet(META_KEY, { localUpdatedAt: 3000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-6');
    mockFetch({
      'https://api.github.com/user/gists': function () {
        return jsonRes([seedGist(2000, '云端棋')]);
      }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, false);
    assert.strictEqual(cfg.applied.length, 0, '云端更旧不应覆盖本地');
    assert.deepStrictEqual(cfg.toasts, []);
  }],

  ['推送防抖：多次保存只排一个定时器，触发后 PATCH 已有 Gist', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { gistId: 'gist-1', localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-7');
    var calls = mockFetch({
      'https://api.github.com/user/gists': function () {
        return jsonRes([seedGist(1000, '云端棋')]);
      },
      'https://api.github.com/gists/gist-1': function () {
        return jsonRes({ id: 'gist-1' });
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
    var patch = calls.filter(function (c) { return c.url === 'https://api.github.com/gists/gist-1' && c.method === 'PATCH'; })[0];
    assert.ok(patch, '未 PATCH 已有 Gist');
    var content = JSON.parse(JSON.parse(patch.body).files['weiqi-save.json'].content);
    assert.strictEqual(content.study.name, '测试棋', 'PATCH 内容应来自本地');
    assert.ok(content.updatedAt >= 1000);
  }],

  ['推送失败静默放弃：返回 pushed:false 不抛错', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(TOKEN_KEY, 'tok-8');
    mockFetch({
      'https://api.github.com/user/gists': function () {
        return { ok: false, status: 500, json: function () { return Promise.resolve({}); } };
      }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false);
  }],

  ['「我的」页登录态展示：未登录显示入口，登录后显示用户名与同步/退出', async function () {
    var calls = mockFetch({
      'https://api.github.com/user/gists': function () { return jsonRes([]); }
    });
    var st = bootApp({ name: '测试棋' });
    clickAct('tab-me');
    assert.ok($('[data-act="cloud-login"]'), '未登录应显示 GitHub 登录入口');
    assert.ok(!$('[data-act="cloud-sync"]'), '未登录不应显示立即同步');

    /* 模拟已登录（token + 元数据），走真实拉取路径 */
    st.ls.setItem(TOKEN_KEY, 'tok-9');
    st.ls.setItem(META_KEY, JSON.stringify({ login: 'github-user', localUpdatedAt: 0, lastSyncAt: 1730000000000 }));
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/app.js');
    clickAct('tab-me');
    assert.ok($('[data-act="cloud-sync"]'), '已登录应显示立即同步');
    assert.ok($('[data-act="cloud-logout"]'), '已登录应显示退出登录');
    var syncRow = $('[data-act="cloud-sync"]');
    assert.ok(syncRow.textContent.indexOf('github-user') >= 0, '应显示登录用户名');
    assert.ok(syncRow.textContent.indexOf('上次同步') >= 0, '应显示上次同步时间');
    await sleep(20); // 等启动拉取落定

    clickAct('cloud-logout');
    assert.ok($('[data-act="cloud-login"]'), '退出后应回到登录入口');
    assert.ok(!$('[data-act="cloud-logout"]'), '退出后不应再显示退出按钮');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), null, '退出应清除 token');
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
