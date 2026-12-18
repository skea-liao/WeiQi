/* 云同步流程（仓库文件口径 v2）：node tests/cloudsync-flow.js
 * mock fetch + 最小 DOM 覆盖：粘贴 Token 登录（成功 / 无效 / 空值）；
 * 云端 404 首次建档（PUT 无 sha）；已有文件采纳 / 云端更旧不动；本地为空直接采纳；
 * 推送守卫（云端新 → 先采纳云端再推合并）；409 sha 冲突重读重推一次；
 * 推送防抖；本地为空不推空数据；「我的」页 UI 全流程（真实 app.js）。 */
'use strict';

global.window = global; // 模块直接引用 window

require('../js/store.js');
require('../js/cloudsync.js');

var dom = require('./dom.js');
var assert = require('assert');
var CloudSync = global.CloudSync;

var TOKEN_KEY = 'weiqi-github-token';
var META_KEY = 'weiqi-github-meta';
var CONTENTS = 'https://api.github.com/repos/skea-liao/weiqi-save/contents/weiqi-save.json';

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

function b64(text) { return Buffer.from(text, 'utf8').toString('base64'); }

/* 按 URL + 方法精确匹配的 fetch mock；handler(n, method, calls) 返回响应 */
function mockFetch(routes) {
  var calls = [];
  global.fetch = function (url, opts) {
    var key = String(url).split('?')[0];
    var method = (opts && opts.method) || 'GET';
    calls.push({
      url: String(url),
      method: method,
      body: opts && opts.body,
      headers: (opts && opts.headers) || {}
    });
    var route = routes[key];
    var out = typeof route === 'function' ? route(calls.length, method, calls) : route;
    return Promise.resolve(out || jsonRes({}));
  };
  return calls;
}

function localStores() {
  var ls = dom.createLocalStorage();
  var doc = dom.createDocument();
  return { ls: ls, doc: doc };
}

/* cloudsync 单元测试用独立 localStorage（CloudSync 读写 global.localStorage） */
global.localStorage = dom.createLocalStorage();

function installDom(ls, doc) {
  Object.defineProperty(global, 'document', { value: doc, configurable: true, writable: true });
  Object.defineProperty(global, 'localStorage', { value: ls, configurable: true, writable: true });
  Object.defineProperty(global, 'navigator', { value: { vibrate: function () {} }, configurable: true, writable: true });
  Object.defineProperty(global, 'scrollTo', { value: function () {}, configurable: true, writable: true });
}

/* cloudsync 单元测试：注入记录型 cfg，不加载 app.js；empty 控制 isEmptyLocal。
 * getSave 返回可变对象，applyCloud 采纳云端后随之更新（模拟真实 state 替换）。 */
function useRecorderCfg(empty) {
  var applied = [];
  var toasts = [];
  var save = {
    study: { name: '测试棋', lessons: { 't-qi': true }, levels: {}, stats: { moves: 3 }, weakness: {}, mistakes: [] },
    game: { records: [{ id: 'g1' }], routes: [], notes: [], settings: {}, current: null }
  };
  CloudSync.init({
    getSave: function () { return save; },
    isEmptyLocal: function () { return !!empty; },
    applyCloud: function (payload) {
      applied.push(payload);
      save = { study: payload.study, game: payload.game };
    },
    toast: function (msg) { toasts.push(msg); }
  });
  return { applied: applied, toasts: toasts };
}

function seedCloud(updatedAt, studyName, sha) {
  var payload = {
    app: 'weiqi-first-step', pkgVersion: 1, updatedAt: updatedAt,
    study: { name: studyName || '云端棋', lessons: {}, levels: {}, stats: {}, weakness: {}, mistakes: [] },
    game: { records: [], routes: [], notes: [], settings: {}, current: null }
  };
  return { sha: sha || 'sha-1', content: b64(JSON.stringify(payload)) };
}

function bootApp(seed) {
  var st = localStores();
  installDom(st.ls, st.doc);
  /* study 补齐 isEmptyLocal 判定所需的默认字段（stats.moves 等），避免被误判为空 */
  var study = { name: '测试棋', lessons: {}, levels: {}, stats: { moves: 3 }, weakness: {}, mistakes: [] };
  if (seed) {
    var src = seed.study || seed;
    Object.keys(src).forEach(function (k) { study[k] = src[k]; });
  }
  st.ls.setItem('weiqi-first-step:v1', JSON.stringify(study));
  st.ls.setItem('weiqi-game:v1', JSON.stringify({ records: [], routes: [], notes: [], settings: {}, current: null }));
  /* app.js 裸全局依赖：必须先加载 engine/board/lessons/levels/coach，再加载 app.js */
  ['engine.js', 'ai.js', 'board.js', 'lessons.js', 'levels.js', 'coach.js'].forEach(function (f) {
    require('../js/' + f);
  });
  delete require.cache[require.resolve('../js/app.js')];
  require('../js/core.js');

  require('../js/tree.js');

  require('../js/review.js');

  require('../js/level.js');

  require('../js/game.js');

  require('../js/classic-ui.js');

  require('../js/home-ui.js');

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

  ['云端为空（404）：登录后本地数据自动建档（PUT 无 sha）', async function () {
    useRecorderCfg(false);
    var calls = mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'tester' }); },
      [CONTENTS]: function (n, method) {
        if (method === 'GET') return errRes(404); /* 云端为空，首次建档 */
        return jsonRes({ sha: 'sha-new' });
      }
    });
    await CloudSync.loginWithToken('tok-3');
    var r = await CloudSync.syncNow();
    assert.strictEqual(r.pulled, false, '云端为空不应拉取采纳');
    assert.strictEqual(r.pushed, true);
    var put = calls.filter(function (c) { return c.url === CONTENTS && c.method === 'PUT'; })[0];
    assert.ok(put, '未建档（PUT contents）');
    assert.strictEqual(JSON.parse(put.body).sha, undefined, '首次建档 PUT 不应带 sha');
    var content = JSON.parse(Buffer.from(JSON.parse(put.body).content, 'base64').toString('utf8'));
    assert.strictEqual(content.app, 'weiqi-first-step');
    assert.strictEqual(content.study.name, '测试棋', '云端内容应来自本地');
    var st = CloudSync.status();
    assert.ok(st.lastSyncAt > 0, '应记录上次同步时间');
  }],

  ['已有文件且云端更新：覆盖本地并提示「已从云端恢复」', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-4');
    var cloudResp = seedCloud(2000, '云端棋');
    var payload = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    payload.game.records = [{ id: 'g9' }];
    cloudResp.content = b64(JSON.stringify(payload));
    var calls = mockFetch({
      [CONTENTS]: function () { return jsonRes(cloudResp); }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true);
    assert.strictEqual(r.reason, 'newer');
    assert.strictEqual(cfg.applied.length, 1, '应覆盖本地一次');
    assert.strictEqual(cfg.applied[0].study.name, '云端棋');
    assert.deepStrictEqual(cfg.toasts, ['已从云端恢复']);
    var meta = JSON.parse(lsGet(META_KEY));
    assert.strictEqual(meta.localUpdatedAt, 2000, '本地时间戳应跟到云端');
    assert.ok(calls[0].url.indexOf('_=') >= 0, 'GET 应带缓存破坏参数，防止读到旧响应');
  }],

  ['启动超时后晚到的拉取结果静默采纳（不弹「已从云端恢复」）', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-silent');
    var cloudResp = seedCloud(2000, '云端棋');
    var payload = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    payload.game.records = [{ id: 'g9' }];
    cloudResp.content = b64(JSON.stringify(payload));
    mockFetch({
      [CONTENTS]: function () { return jsonRes(cloudResp); }
    });
    /* 模拟 boot 5 秒超时先放行：晚到的 pull 结果只采纳数据，不弹提示 */
    CloudSync.silencePullToast();
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true, '晚到的结果仍应采纳云端');
    assert.strictEqual(r.reason, 'newer');
    assert.strictEqual(cfg.applied.length, 1, '数据仍应覆盖本地');
    assert.deepStrictEqual(cfg.toasts, [], '超时后晚到的拉取不应再弹「已从云端恢复」');
  }],

  ['本地为空：直接采用云端（即使云端时间戳更旧）', async function () {
    var cfg = useRecorderCfg(true);
    lsSet(META_KEY, { gistId: null, localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-5');
    mockFetch({
      [CONTENTS]: function () { return jsonRes(seedCloud(2000, '云端棋')); }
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
      [CONTENTS]: function () { return jsonRes(seedCloud(2000, '云端棋')); }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, false);
    assert.strictEqual(cfg.applied.length, 0, '云端更旧不应覆盖本地');
    assert.deepStrictEqual(cfg.toasts, []);
  }],

  ['推送守卫：云端更新时先采纳云端再推合并数据，不盲覆盖', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-guard');
    var calls = mockFetch({
      [CONTENTS]: function () {
        var resp = seedCloud(5000, '云端新棋');
        var pl = JSON.parse(Buffer.from(resp.content, 'base64').toString('utf8'));
        pl.game.records = [{ id: 'g-cloud' }];
        resp.content = b64(JSON.stringify(pl));
        return jsonRes(resp);
      }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, true);
    assert.strictEqual(cfg.applied.length, 1, '守卫应先采纳云端一次');
    assert.strictEqual(cfg.applied[0].study.name, '云端新棋', '采纳的应是云端数据');
    var gets = calls.filter(function (c) { return c.method === 'GET'; }).length;
    var puts = calls.filter(function (c) { return c.method === 'PUT'; }).length;
    assert.ok(gets >= 1, '推送前应先读云端（守卫）');
    assert.strictEqual(puts, 1, '只应推一次');
    var put = calls.filter(function (c) { return c.method === 'PUT'; })[0];
    var content = JSON.parse(Buffer.from(JSON.parse(put.body).content, 'base64').toString('utf8'));
    assert.strictEqual(content.study.name, '云端新棋', '推送内容应是采纳云端后的合并数据');
  }],

  ['拉取守卫：本地有对局记录而云端没有 → 不采纳（即使云端时间戳更新）', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-pull-guard');
    mockFetch({
      [CONTENTS]: function () { return jsonRes(seedCloud(5000, '云端残缺棋')); }
    });
    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, false, '云端缺棋盘数据不应覆盖本地');
    assert.strictEqual(cfg.applied.length, 0, '不应采纳残缺云端');
    assert.deepStrictEqual(cfg.toasts, []);
  }],

  ['推送守卫：本地无对局记录而云端有 → 拒绝推送，不发 PUT', async function () {
    var toasts = [];
    var save = {
      study: { name: '新设备棋', lessons: { 't-qi': true }, levels: {}, stats: { moves: 3 }, weakness: {}, mistakes: [] },
      game: { records: [], routes: [], notes: [], settings: {}, current: null }
    };
    CloudSync.init({
      getSave: function () { return save; },
      isEmptyLocal: function () { return false; },
      applyCloud: function () {},
      toast: function (msg) { toasts.push(msg); }
    });
    lsSet(META_KEY, { localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-push-guard');
    var cloudResp = seedCloud(1000, '云端棋');
    var cpayload = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    cpayload.game.records = [{ id: 'g9' }];
    cloudResp.content = b64(JSON.stringify(cpayload));
    var calls = mockFetch({
      [CONTENTS]: function () { return jsonRes(cloudResp); }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false, '残缺本地不应覆盖有数据的云端');
    assert.ok(String(r.reason).indexOf('对局记录') >= 0, '失败原因应说明内容守卫：' + r.reason);
    var puts = calls.filter(function (c) { return c.method === 'PUT'; });
    assert.strictEqual(puts.length, 0, '守卫拦截时不应发出 PUT');
  }],

  ['云端无对局记录而本地有 → 推送允许（残缺云端的恢复路径）', async function () {
    var cfg = useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-restore');
    var calls = mockFetch({
      [CONTENTS]: function () { return jsonRes(seedCloud(5000, '云端残缺棋')); }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, true, '本地有记录时应允许推送以恢复云端');
    var put = calls.filter(function (c) { return c.method === 'PUT'; })[0];
    var content = JSON.parse(Buffer.from(JSON.parse(put.body).content, 'base64').toString('utf8'));
    assert.strictEqual((content.game.records || []).length, 1, '推送内容应带本地对局记录');
  }],

  ['409 冲突：重读 sha 重推一次后成功', async function () {
    useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-409');
    /* 调用序：GET(sha-old) → PUT 409 → GET(sha-new) → PUT 成功（calls 已含当前调用） */
    var calls = mockFetch({
      [CONTENTS]: function (n, method, calls) {
        var puts = calls.filter(function (c) { return c.method === 'PUT'; }).length;
        if (method === 'PUT') return puts === 1 ? errRes(409) : jsonRes({ sha: 'sha-new' });
        return jsonRes(seedCloud(1000, '云端棋', n === 1 ? 'sha-old' : 'sha-new'));
      }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, true, '409 后重读 sha 重推应成功');
    var puts = calls.filter(function (c) { return c.method === 'PUT'; });
    assert.strictEqual(puts.length, 2, '应重推一次');
    assert.strictEqual(JSON.parse(puts[1].body).sha, 'sha-new', '重推应带新 sha');
  }],

  ['409 连续冲突：最多重推一次，仍失败带原因', async function () {
    useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-409x');
    /* 每次 PUT 都 409：GET → PUT409 → GET → PUT409 → 放弃 */
    var calls = mockFetch({
      [CONTENTS]: function (n, method) {
        if (method === 'PUT') return errRes(409);
        return jsonRes(seedCloud(1000, '云端棋'));
      }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false);
    assert.ok(r.reason.indexOf('其他设备') >= 0, '应带 409 原因');
    assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 2, '最多重推一次');
  }],

  ['本地为空：不推空数据覆盖云端', async function () {
    var cfg = useRecorderCfg(true);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-empty');
    var calls = mockFetch({
      [CONTENTS]: function () { return jsonRes(seedCloud(2000, '云端棋')); }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false, '本地为空不应推送');
    assert.strictEqual(cfg.applied.length, 0, '不应采纳云端（push 不做拉取语义）');
    assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 0, '不应发 PUT');
  }],

  ['armEmptyPushOnce：未 arm 跳过；arm 后成功推送；成功后再次为空仍跳过', async function () {
    var cfg = useRecorderCfg(true);
    lsSet(META_KEY, { localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-arm-once');
    var cloudResp = seedCloud(1000, '云端空档');
    var cp = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    cp.game.records = [{ id: 'invalid-old' }];
    cloudResp.content = b64(JSON.stringify(cp));
    var calls = mockFetch({ [CONTENTS]: function () { return jsonRes(cloudResp); } });
    var first = await CloudSync.push();
    assert.strictEqual(first.pushed, false);
    assert.strictEqual(first.reason, '本地为空');
    assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 0);

    CloudSync.armEmptyPushOnce();
    var second = await CloudSync.push();
    assert.strictEqual(second.pushed, true, 'armed 应允许一次空存档进入守卫并 PUT');
    assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 1);

    var third = await CloudSync.push();
    assert.strictEqual(third.pushed, false);
    assert.strictEqual(third.reason, '本地为空', '成功后必须解除 arm');
    assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 1);
  }],

  ['arm 后 PUT 失败：保留 armed，下一次重试不需重新 arm', async function () {
    useRecorderCfg(true);
    lsSet(META_KEY, { localUpdatedAt: 5000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-arm-retry');
    var puts = 0;
    mockFetch({
      [CONTENTS]: function (n, method) {
        if (method === 'PUT') { puts++; return errRes(500); }
        return jsonRes(seedCloud(1000, '云端空档'));
      }
    });
    CloudSync.armEmptyPushOnce();
    var first = await CloudSync.push();
    assert.strictEqual(first.pushed, false);
    assert.strictEqual(puts, 1);
    global.fetch = function (url, opts) {
      var method = (opts && opts.method) || 'GET';
      if (method === 'PUT') { puts++; return Promise.resolve(jsonRes({ sha: 'sha-ok' })); }
      return Promise.resolve(jsonRes(seedCloud(1000, '云端空档')));
    };
    var second = await CloudSync.push();
    assert.strictEqual(second.pushed, true, '失败后 arm 不应解除');
    assert.strictEqual(puts, 2);
  }],

  ['armed 不绕过内容守卫：云端有效棋谱/路线/笔记仍拒绝空覆盖', async function () {
    var variants = [
      { records: [{ gid: 'valid', line: [[2, 2]] }], routes: [], notes: [] },
      { records: [], routes: [{ gid: 'route-1', moves: [[2, 2]] }], notes: [] },
      { records: [], routes: [], notes: [{ id: 'note-1', text: '保护笔记' }] }
    ];
    for (var i = 0; i < variants.length; i++) {
      var cloudGame = variants[i];
      CloudSync.init({
        getSave: function () {
          return { study: { name: '空本地' }, game: { records: [], routes: [], notes: [], current: null } };
        },
        isEmptyLocal: function () { return true; },
        hasGameData: function (save) {
          var g = (save && save.game) || {};
          return !!(
            (Array.isArray(g.records) && g.records.some(function (r) {
              return r && Array.isArray(r.line) && r.line.length;
            })) ||
            (Array.isArray(g.routes) && g.routes.length) ||
            (Array.isArray(g.notes) && g.notes.length)
          );
        },
        applyCloud: function () { throw new Error('旧云端不应在较旧时间戳分支被采纳'); },
        toast: function () {}
      });
      lsSet(META_KEY, { localUpdatedAt: 5000, login: 'tester' });
      lsSet(TOKEN_KEY, 'tok-arm-guard-' + i);
      var resp = seedCloud(1000, '云端有效数据');
      var payload = JSON.parse(Buffer.from(resp.content, 'base64').toString('utf8'));
      payload.game = cloudGame;
      resp.content = b64(JSON.stringify(payload));
      var calls = mockFetch({ [CONTENTS]: function () { return jsonRes(resp); } });
      CloudSync.armEmptyPushOnce();
      var r = await CloudSync.push();
      assert.strictEqual(r.pushed, false, '第 ' + i + ' 种有效云端应拒绝');
      assert.ok(r.reason.indexOf('云端有对局记录') >= 0);
      assert.strictEqual(calls.filter(function (c) { return c.method === 'PUT'; }).length, 0,
        '第 ' + i + ' 种有效云端不得被空存档覆盖');
    }
  }],

  ['注入 hasGameData：无 line 记录不算有效棋谱，路线和笔记仍有效', function () {
    var seen = [];
    CloudSync.init({
      getSave: function () { return { game: { records: [] } }; },
      isEmptyLocal: function () { return true; },
      hasGameData: function (save) {
        var g = (save && save.game) || {};
        var value = !!(
          (Array.isArray(g.records) && g.records.some(function (r) { return r.line && r.line.length; })) ||
          (Array.isArray(g.routes) && g.routes.length) ||
          (Array.isArray(g.notes) && g.notes.length)
        );
        seen.push(value);
        return value;
      },
      applyCloud: function () {}, toast: function () {}
    });
    /* 通过 pull 的守卫间接验证回调被使用，避免暴露内部 gameHasData */
    lsSet(TOKEN_KEY, 'tok-has-game');
    lsSet(META_KEY, { localUpdatedAt: 5000 });
    var resp = seedCloud(1000, '只有无效记录');
    var payload = JSON.parse(Buffer.from(resp.content, 'base64').toString('utf8'));
    payload.game.records = [{ gid: 'no-line' }];
    resp.content = b64(JSON.stringify(payload));
    mockFetch({ [CONTENTS]: function () { return jsonRes(resp); } });
    return CloudSync.pull().then(function (r) {
      assert.strictEqual(r.adopted, true, '本地为空时应允许采纳仅含无效记录的云端');
      assert.ok(seen.length >= 2, '本地和云端都应走注入判断');
    });
  }],

  ['推送防抖：多次保存只排一个定时器，触发后 PUT 带 sha', async function () {
    useRecorderCfg(false);
    lsSet(META_KEY, { localUpdatedAt: 1000, login: 'tester' });
    lsSet(TOKEN_KEY, 'tok-7');
    var calls = mockFetch({
      [CONTENTS]: function () { return jsonRes(seedCloud(1000, '云端棋')); }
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
    var put = calls.filter(function (c) { return c.url === CONTENTS && c.method === 'PUT'; })[0];
    assert.ok(put, '未 PUT 存档文件');
    assert.strictEqual(JSON.parse(put.body).sha, 'sha-1', '已有文件时 PUT 应带 sha 乐观锁');
    var content = JSON.parse(Buffer.from(JSON.parse(put.body).content, 'base64').toString('utf8'));
    assert.strictEqual(content.study.name, '测试棋', 'PUT 内容应来自本地');
  }],

  ['推送失败静默放弃：PUT 403 返回 pushed:false 带原因', async function () {
    useRecorderCfg(false);
    lsSet(TOKEN_KEY, 'tok-8');
    mockFetch({
      [CONTENTS]: function () { return errRes(403); }
    });
    var r = await CloudSync.push();
    assert.strictEqual(r.pushed, false);
    assert.ok(r.reason.indexOf('Token 权限不足') >= 0, '应带权限不足原因');
  }],

  ['「我的」页：粘贴 Token 登录后显示用户名与同步/退出', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'github-user' }); },
      [CONTENTS]: function (n, method) {
        if (method === 'GET') return errRes(404); /* 云端为空，登录后自动建档 */
        return jsonRes({ sha: 'sha-x' });
      }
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
    assert.ok(!$('[data-act="cloud-gistid"]'), '固定路径口径不应再有填写存档 ID 入口');
    var syncRow = $('[data-act="cloud-sync"]');
    assert.ok(syncRow.textContent.indexOf('立即同步') >= 0, '同步入口应命名为「立即同步」');
    assert.ok(syncRow.textContent.indexOf('上次同步') >= 0, '应显示上次同步时间');
    var reloginRow = $('[data-act="cloud-relogin"]');
    assert.ok(reloginRow.textContent.indexOf('github-user') >= 0, '应显示登录用户名');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), 'tok-live', 'token 应存进本机');

    clickAct('cloud-sync');
    await sleep(50);
    assert.ok($('#toast').textContent.length > 0, '点立即同步应给出结果提示');
    clickAct('cloud-logout');
    assert.ok($('[data-act="cloud-logout-yes"]'), '点退出应弹确认框而非直接退出');
    assert.ok($('[data-act="close-dialog"]'), '确认框应提供取消');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), 'tok-live', '确认前不应已退出');
    clickAct('cloud-logout-yes');
    assert.ok($('[data-act="cloud-login"]'), '退出后应回到登录入口');
    assert.ok(!$('[data-act="cloud-logout"]'), '退出后不应再显示退出按钮');
    assert.strictEqual(st.ls.getItem(TOKEN_KEY), null, '退出应清除 token');
  }],

  ['云端恢复缺 createdAt：保留本地合法开始时间', async function () {
    var localCreatedAt = 1700000000000;
    var st = bootApp({ name: '本地棋', createdAt: localCreatedAt });
    st.ls.setItem(TOKEN_KEY, 'tok-keep-created');
    st.ls.setItem(META_KEY, JSON.stringify({ login: 'tester', localUpdatedAt: 1000 }));

    var cloudResp = seedCloud(9000, '云端棋');
    var payload = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    delete payload.study.createdAt;
    cloudResp.content = b64(JSON.stringify(payload));
    mockFetch({ [CONTENTS]: function () { return jsonRes(cloudResp); } });

    var r = await CloudSync.pull();
    assert.strictEqual(r.adopted, true, '云端更新应被采纳');
    var saved = JSON.parse(st.ls.getItem('weiqi-first-step:v1'));
    assert.strictEqual(saved.createdAt, localCreatedAt, '云端缺少开始时间时应保留本地合法 createdAt');
  }],

  ['「我的」页：同步失败提示具体原因，不弹成功文案', async function () {
    mockFetch({
      [CONTENTS]: function () { return errRes(403); }
    });
    var st = bootApp({ name: '测试棋' });
    st.ls.setItem(TOKEN_KEY, 'tok-403b');
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/classic-ui.js');

  require('../js/home-ui.js');

  require('../js/app.js');
    await sleep(30); /* 等启动首拉结束（失败回退本地）再交互 */
    clickAct('tab-me');
    clickAct('cloud-sync');
    await sleep(30);
    var toastEl = document.querySelector('#toast');
    assert.ok(toastEl.textContent.indexOf('同步失败') >= 0, '失败应提示「同步失败」');
    assert.ok(toastEl.textContent.indexOf('Token 权限不足') >= 0, '失败应带具体原因');
    assert.ok(toastEl.textContent.indexOf('已与云端同步') < 0, '不应误报成功');
  }],

  ['「我的」页显示 Token 尾号，更换 Token 后尾号随之更新', async function () {
    mockFetch({
      'https://api.github.com/user': function () { return jsonRes({ login: 'github-user' }); },
      [CONTENTS]: function (n, method) {
        if (method === 'GET') return errRes(404);
        return jsonRes({ sha: 'sha-y' });
      }
    });
    var st = bootApp({ name: '测试棋' });
    st.ls.setItem(TOKEN_KEY, 'ghp_aaaaaaaa1234');
    st.ls.setItem(META_KEY, JSON.stringify({ login: 'github-user', localUpdatedAt: 0, lastSyncAt: 0 }));
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/classic-ui.js');

  require('../js/home-ui.js');

  require('../js/app.js');
    await sleep(30); /* 等启动首拉结束（云端 404，回退本地）再交互 */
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
  }],

  ['启动保险：已登录时打开先拉云端，落地后再渲染', async function () {
    var cloudResp = seedCloud(2000, '云端棋');
    var pl = JSON.parse(Buffer.from(cloudResp.content, 'base64').toString('utf8'));
    pl.game.records = [{ id: 'g9', gid: 'g9', result: 'win', size: 9, moves: 12, line: [[1, 2]], at: 1796536712000 }];
    pl.game.notes = [{ id: 'n1', gameId: 'g9', kind: 'game', moveNo: 0, text: '云端笔记', at: 1796536712000 }];
    cloudResp.content = b64(JSON.stringify(pl));
    mockFetch({
      [CONTENTS]: function () { return jsonRes(cloudResp); }
    });
    var st = bootApp({ name: '本地棋' });
    st.ls.setItem(TOKEN_KEY, 'tok-boot');
    st.ls.setItem(META_KEY, JSON.stringify({ login: 'tester', localUpdatedAt: 1000, lastSyncAt: 0 }));
    delete require.cache[require.resolve('../js/app.js')];
    require('../js/classic-ui.js');

  require('../js/home-ui.js');

  require('../js/app.js');
    await sleep(40); /* 等启动首拉完成 */
    var g = JSON.parse(st.ls.getItem('weiqi-game:v1'));
    assert.strictEqual(g.records.length, 1, '启动首拉应把云端对局记录落地');
    assert.strictEqual(g.notes.length, 1, '启动首拉应把云端复盘笔记落地');
    clickAct('tab-review');
    var rows = document.querySelectorAll('[data-act="record-open"]');
    assert.ok(rows.length >= 1, '启动首拉落地后复盘中心应立即显示对局记录');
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
