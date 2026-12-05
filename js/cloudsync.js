/* 云同步：GitHub 设备码登录 + private Gist 单文档同步（方案 docs/云同步方案.md，定稿 2026-12-05）。
 * 纯 fetch 实现，无 SDK 无依赖；token 与同步元数据存 localStorage。
 * 数据访问与提示回调由 app.js 经 CloudSync.init 注入，本模块不直接依赖 Store / DOM。 */
(function (global) {
  'use strict';

  /* GitHub OAuth App 的 client_id（设备码流程无 secret，可公开）。
   * 前置：GitHub → Settings → Developer settings → OAuth Apps → New OAuth App，
   * 必须勾选 Enable Device Flow，Redirect URI 必填（设备码流程不会真的跳转，任填本站地址即可），
   * 不要勾 Expire user access tokens（本模块未实现 refresh_token 续期）。 */
  var CLIENT_ID = 'Ov23liEHQZct8VQagBAk';

  var DEVICE_URL = 'https://github.com/login/device/code';
  var TOKEN_URL = 'https://github.com/login/oauth/access_token';
  var API = 'https://api.github.com';
  var GIST_FILE = 'weiqi-save.json';
  var GIST_DESC = 'weiqi-first-step 云存档';
  var PUSH_DEBOUNCE_MS = 10000;

  var TOKEN_KEY = 'weiqi-github-token';
  var META_KEY = 'weiqi-github-meta';

  var cfg = null; /* { getSave, isEmptyLocal, applyCloud, toast } */
  var pending = null; /* 设备码流程上下文 { device_code, interval } */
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
      if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
      if (typeof res.json === 'function') return res.json();
      return Promise.resolve(res);
    });
  }

  /* 按 description 标识找到本应用的 Gist，没有返回 null */
  function findGist(token) {
    return api('GET', API + '/user/gists?per_page=100', null, token).then(function (list) {
      var arr = Array.isArray(list) ? list : [];
      for (var i = 0; i < arr.length; i++) {
        if (String(arr[i].description || '').indexOf('weiqi-first-step') >= 0) return arr[i];
      }
      return null;
    });
  }

  function gistContent(gist) {
    var f = gist && gist.files && gist.files[GIST_FILE];
    return f && typeof f.content === 'string' ? JSON.parse(f.content) : null;
  }

  /* ---------------- 登录：设备码流程 ---------------- */

  function login(onDeviceCode) {
    var cid = (cfg && cfg.clientId) || CLIENT_ID;
    if (!cid) return Promise.reject(new Error('GitHub 登录尚未配置（client_id 缺失）'));
    return api('POST', DEVICE_URL, {
      client_id: cid,
      scope: 'gist read:user'
    }).then(function (dc) {
      pending = { device_code: dc.device_code, interval: dc.interval || 5 };
      if (onDeviceCode) {
        onDeviceCode({
          userCode: dc.user_code,
          verifyUrl: dc.verification_uri || 'https://github.com/login/device'
        });
      }
      return poll();
    });
  }

  function poll() {
    var ctx = pending;
    return new Promise(function (resolve, reject) {
      function attempt() {
        api('POST', TOKEN_URL, {
          client_id: (cfg && cfg.clientId) || CLIENT_ID,
          device_code: ctx.device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        }).then(function (r) {
          if (r && r.access_token) {
            try { global.localStorage.setItem(TOKEN_KEY, r.access_token); } catch (e) {}
            return api('GET', API + '/user', null, r.access_token);
          }
          var err = new Error((r && r.error) || '授权失败');
          err.pending = !!(r && (r.error === 'authorization_pending' || r.error === 'slow_down'));
          throw err;
        }).then(function (user) {
          var meta = readMeta() || {};
          meta.login = user.login;
          writeMeta(meta);
          pending = null;
          resolve({ login: user.login, gistId: meta.gistId || null });
        }, function (err) {
          if (err && err.pending) {
            if (err.message === 'slow_down') ctx.interval = (ctx.interval || 5) + 1;
            setTimeout(attempt, (ctx.interval || 5) * 1000);
            return;
          }
          pending = null;
          reject(err);
        });
      }
      attempt();
    });
  }

  function logout() {
    try {
      global.localStorage.removeItem(TOKEN_KEY);
      global.localStorage.removeItem(META_KEY);
    } catch (e) {}
  }

  function status() {
    var meta = readMeta() || {};
    return {
      loggedIn: !!readToken(),
      login: meta.login || '',
      gistId: meta.gistId || null,
      lastSyncAt: meta.lastSyncAt || 0
    };
  }

  /* ---------------- 拉取 / 推送 ---------------- */

  /* 拉取云端：本地为空直接采用云端；云端更新则覆盖本地并提示「已从云端恢复」。
   * 失败静默放弃（返回 { adopted: false }），下次启动重试。 */
  function pull() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ adopted: false });
    return findGist(token).then(function (gist) {
      if (!gist) return { adopted: false };
      var cloud = gistContent(gist);
      if (!cloud || !cloud.study || typeof cloud.study !== 'object' || !cloud.game) {
        return { adopted: false };
      }
      var meta = readMeta() || {};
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
    }, function () { return { adopted: false }; });
  }

  /* 推送本地到云端（private Gist 单文档），失败静默放弃。 */
  function push() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ pushed: false });
    var save = cfg.getSave();
    var content = {
      app: 'weiqi-first-step',
      pkgVersion: 1,
      updatedAt: Date.now(),
      study: save.study,
      game: save.game
    };
    var text = JSON.stringify(content);
    return findGist(token).then(function (gist) {
      var meta = readMeta() || {};
      var url = gist ? API + '/gists/' + gist.id : API + '/gists';
      var body = gist
        ? { description: GIST_DESC, files: buildFiles(text) }
        : { description: GIST_DESC, public: false, files: buildFiles(text) };
      return api(gist ? 'PATCH' : 'POST', url, body, token).then(function (res) {
        meta.gistId = gist ? gist.id : res.id;
        meta.localUpdatedAt = content.updatedAt;
        meta.lastSyncAt = Date.now();
        writeMeta(meta);
        return { pushed: true, gistId: meta.gistId };
      });
    }, function () { return { pushed: false }; });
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

  /* 手动触发一次全量同步：先拉取（必要时恢复本地），再推送 */
  function syncNow() {
    if (syncing) return Promise.resolve({ skipped: true });
    syncing = true;
    return pull().then(function (r) {
      return push().then(function () {
        syncing = false;
        return { pulled: r.adopted, pushed: true };
      }, function (e) { syncing = false; throw e; });
    }, function (e) { syncing = false; throw e; });
  }

  global.CloudSync = {
    init: function (config) { cfg = config; },
    login: login,
    logout: logout,
    status: status,
    pull: pull,
    push: push,
    schedulePush: schedulePush,
    syncNow: syncNow
  };
})(typeof window !== 'undefined' ? window : globalThis);
