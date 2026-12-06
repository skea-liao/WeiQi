/* 云同步：GitHub Token 登录 + private Gist 单文档同步（方案 docs/云同步方案.md，定稿 2026-12-05）。
 * 纯 fetch 实现，无 SDK 无依赖；token 与同步元数据存 localStorage。
 * 登录：用户在 GitHub 生成带 gist 权限的 Token，粘贴进 App 校验后保存。
 * 说明：GitHub 设备码接口（github.com/login/device/code）不返回 CORS 头，浏览器无法直接调用，故改用 Token。
 * 数据访问与提示回调由 app.js 经 CloudSync.init 注入，本模块不直接依赖 Store / DOM。 */
(function (global) {
  'use strict';

  var API = 'https://api.github.com';
  var GIST_FILE = 'weiqi-save.json';
  var GIST_DESC = 'weiqi-first-step 云存档';
  var PUSH_DEBOUNCE_MS = 10000;

  var TOKEN_KEY = 'weiqi-github-token';
  var META_KEY = 'weiqi-github-meta';

  var cfg = null; /* { getSave, isEmptyLocal, applyCloud, toast } */
  var pushTimer = null;
  var syncing = false;

  /* ---------------- localStorage（容错，与 store.js 同风格） ---------------- */

  function readToken() {
    try { return global.localStorage.getItem(TOKEN_KEY) || null; } catch (e) { return null; }
  }

  function readMeta() {
    try {
      var raw = global.localStorage.getItem(META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function writeMeta(meta) {
    try { global.localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  /* ---------------- GitHub API ---------------- */

  function api(method, url, body, token) {
    var headers = { 'Accept': 'application/json' };
    if (token) headers['Authorization'] = 'token ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(url, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (!res) throw new Error('网络请求失败，请检查网络后重试');
      if (!res.ok) {
        var err = new Error('HTTP ' + res.status);
        err.status = res.status;
        throw err;
      }
      if (typeof res.json === 'function') return res.json();
      return Promise.resolve(res);
    }, function () {
      throw new Error('网络请求失败，请检查网络后重试');
    });
  }

  /* 把网络/HTTP 错误翻成可读原因，供失败提示使用。
   * GitHub 对「Token 无 gist 权限」的请求用 404 隐藏资源，因此 404 实际是权限问题，
   * 不能提示成「找不到云端存档」，否则会误导成云端没有数据。 */
  function errText(err) {
    if (err && err.status === 401) return 'Token 无效或已过期';
    if (err && err.status === 403) return 'Token 权限不足（请确认已勾选 user 与 gist）';
    if (err && err.status === 404) return '云端存档不存在（可能已被删除，重新同步将重建）';
    if (err && err.status === 429) return '请求过于频繁，稍后重试';
    if (err && err.status) return 'HTTP ' + err.status;
    return (err && err.message) || '网络异常';
  }

  /* 按 ID 直接读取 Gist。常规同步优先走此路径，绕开列表端点。
   * 任意失败（不存在、无权限、网络错误）都返回 null，交由调用方兜底，不抛错。 */
  function getGist(id, token) {
    return api('GET', API + '/gists/' + id, null, token).then(function (gist) {
      if (gist && gist.id === id && gist.files && gist.files[GIST_FILE]) return gist;
      return null;
    }, function () { return null; });
  }

  /* 按 description 标识找到本应用的 Gist，没有或列表端点异常都返回 null（首次发现兜底） */
  function findGist(token) {
    return api('GET', API + '/user/gists?per_page=100', null, token).then(function (list) {
      var arr = Array.isArray(list) ? list : [];
      for (var i = 0; i < arr.length; i++) {
        if (String(arr[i].description || '').indexOf('weiqi-first-step') >= 0) return arr[i];
      }
      return null;
    }, function () { return null; });
  }

  function gistContent(gist) {
    var f = gist && gist.files && gist.files[GIST_FILE];
    return f && typeof f.content === 'string' ? JSON.parse(f.content) : null;
  }

  /* ---------------- 登录：粘贴 Token ---------------- */

  function loginWithToken(raw) {
    var token = String(raw || '').trim();
    if (!token) return Promise.reject(new Error('请先粘贴 GitHub Token'));
    return api('GET', API + '/user', null, token).then(function (user) {
      try { global.localStorage.setItem(TOKEN_KEY, token); } catch (e) {}
      var meta = readMeta() || {};
      meta.login = (user && user.login) || '';
      writeMeta(meta);
      return { login: meta.login, gistId: meta.gistId || null };
    }, function (err) {
      if (err && err.status === 401) throw new Error('Token 无效或已过期，请重新生成');
      if (err && err.status === 403) throw new Error('Token 权限不足，请确认已勾选 user 与 gist');
      throw err;
    });
  }

  function logout() {
    try {
      global.localStorage.removeItem(TOKEN_KEY);
      global.localStorage.removeItem(META_KEY);
    } catch (e) {}
  }

  /* 新设备手动填写云端 Gist ID：列表端点对个别账号恒定 404、无法自动发现，
   * 首次同步成功的设备会显示存档 ID，新设备粘贴后即可直连拉取。 */
  function setGistId(id) {
    var meta = readMeta() || {};
    var v = String(id || '').trim();
    if (!v) return false;
    meta.gistId = v;
    writeMeta(meta);
    return true;
  }

  function status() {
    var token = readToken();
    var meta = readMeta() || {};
    return {
      loggedIn: !!token,
      login: meta.login || '',
      gistId: meta.gistId || null,
      lastSyncAt: meta.lastSyncAt || 0,
      tokenTail: token ? String(token).slice(-4) : ''
    };
  }

  /* ---------------- 拉取 / 推送 ---------------- */

  /* 拉取云端：本地为空直接采用云端；云端更新则覆盖本地并提示「已从云端恢复」。
   * 无 gistId 且列表端点不可用时返回 needGistId，提示新设备手动填写存档 ID。
   * 失败静默放弃（返回 { adopted: false }），下次启动重试。 */
  function pull() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ adopted: false });
    var meta = readMeta() || {};
    if (!meta.gistId) return Promise.resolve({ adopted: false, needGistId: true });
    /* 已有 gistId 直接读该 Gist，绕开列表端点。 */
    return getGist(meta.gistId, token).then(function (gist) {
      if (!gist) return { adopted: false };
      var cloud = gistContent(gist);
      if (!cloud || !cloud.study || typeof cloud.study !== 'object' || !cloud.game) {
        return { adopted: false };
      }
      var localUpdatedAt = meta.localUpdatedAt || 0;
      var empty = cfg.isEmptyLocal();
      if (empty || (cloud.updatedAt || 0) > localUpdatedAt) {
        cfg.applyCloud(cloud);
        meta.localUpdatedAt = cloud.updatedAt || Date.now();
        meta.lastSyncAt = Date.now();
        writeMeta(meta);
        if (!empty && cfg.toast) cfg.toast('已从云端恢复');
        return { adopted: true, reason: empty ? 'empty' : 'newer' };
      }
      return { adopted: false };
    });
  }

  /* 推送本地到云端（private Gist 单文档）。
   * 失败不抛错，但必须返回 pushed:false + reason，供调用方提示真实原因。 */
  function push() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ pushed: false, reason: '未登录' });
    var save = cfg.getSave();
    var content = {
      app: 'weiqi-first-step',
      pkgVersion: 1,
      updatedAt: Date.now(),
      study: save.study,
      game: save.game
    };
    var text = JSON.stringify(content);
    var meta = readMeta() || {};
    /* 已有 gistId：直接更新该 Gist；否则先尝试发现。列表端点异常时不再阻断，直接新建。 */
    var discover = meta.gistId ? getGist(meta.gistId, token) : findGist(token);
    return discover.then(function (gist) {
      var useExisting = !!(gist && gist.id);
      var url = useExisting ? API + '/gists/' + gist.id : API + '/gists';
      var body = useExisting
        ? { description: GIST_DESC, files: buildFiles(text) }
        : { description: GIST_DESC, public: false, files: buildFiles(text) };
      return api(useExisting ? 'PATCH' : 'POST', url, body, token).then(function (res) {
        meta.gistId = useExisting ? gist.id : res.id;
        meta.localUpdatedAt = content.updatedAt;
        meta.lastSyncAt = Date.now();
        writeMeta(meta);
        return { pushed: true, gistId: meta.gistId };
      }, function (err) {
        return { pushed: false, reason: errText(err) };
      });
    });
  }

  function buildFiles(text) {
    var files = {};
    files[GIST_FILE] = { content: text };
    return files;
  }

  /* 保存后调用：防抖 10 秒静默推送，多次保存只推一次 */
  function schedulePush() {
    if (!readToken() || pushTimer) return;
    pushTimer = setTimeout(function () {
      pushTimer = null;
      push().catch(function () {});
    }, PUSH_DEBOUNCE_MS);
  }

  /* 手动触发一次全量同步：先拉取（必要时恢复本地），再推送。
   * 永不 reject：返回 { pulled, pushed, skipped, reason }，失败时 pushed=false 且带原因。
   * 调用方必须按 pushed 判断，避免把「静默失败」当成同步成功。 */
  function syncNow() {
    if (syncing) {
      return Promise.resolve({ pulled: false, pushed: false, skipped: true, reason: '同步进行中' });
    }
    syncing = true;
    function done(r) { syncing = false; return r; }
    return pull().then(function (r) {
      return push().then(function (p) {
        return done({
          pulled: !!r.adopted,
          pushed: !!p.pushed,
          skipped: false,
          needGistId: !!r.needGistId,
          gistId: p.gistId || null,
          reason: p.pushed ? '' : (p.reason || '推送失败')
        });
      });
    }, function (err) {
      return done({ pulled: false, pushed: false, skipped: false, reason: errText(err) });
    });
  }

  global.CloudSync = {
    init: function (config) { cfg = config; },
    loginWithToken: loginWithToken,
    logout: logout,
    setGistId: setGistId,
    status: status,
    pull: pull,
    push: push,
    schedulePush: schedulePush,
    syncNow: syncNow
  };
})(typeof window !== 'undefined' ? window : globalThis);
