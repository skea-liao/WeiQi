/* 云同步：GitHub Token 登录 + private 仓库单文件同步（方案 docs/云同步方案.md v2，定稿 2026-12-06）。
 * 纯 fetch 实现，无 SDK 无依赖；token 与同步元数据存 localStorage。
 * 登录：用户在 GitHub 生成带 repo 权限的 classic Token，粘贴进 App 校验后保存。
 * 存储：固定仓库 skea-liao/weiqi-save 的 weiqi-save.json，登录后按固定路径直连 Contents API，
 *       无「发现」环节；推送前先读云端做内容守卫（云端更新则先采纳再推合并数据，无棋谱记录不算有效数据，推送拒绝守卫兜底），PUT 带 sha 乐观锁。
 * 数据访问与提示回调由 app.js 经 CloudSync.init 注入，本模块不直接依赖 Store / DOM。 */
(function (global) {
  'use strict';

  var API = 'https://api.github.com';

  /* 固定同步目标：private 仓库单文件，直连路径，新设备零配置 */
  var CONFIG = {
    owner: 'skea-liao',
    repo: 'weiqi-save',
    path: 'weiqi-save.json'
  };

  var PUSH_DEBOUNCE_MS = 10000;

  var TOKEN_KEY = 'weiqi-github-token';
  var META_KEY = 'weiqi-github-meta';

  var cfg = null; /* { getSave, isEmptyLocal, applyCloud, toast } */
  var pushTimer = null;
  var syncing = false;
  var pullSilent = false; /* 启动超时后晚到的拉取结果静默采纳，不弹「已从云端恢复」 */
  var emptyPushArmed = false; /* 一次性例外：清理无效记录后允许空本地走云端内容守卫 */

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

  function contentsUrl() {
    return API + '/repos/' + CONFIG.owner + '/' + CONFIG.repo + '/contents/' + CONFIG.path;
  }

  function api(method, url, body, token) {
    var headers = { 'Accept': 'application/json' };
    if (token) headers['Authorization'] = 'token ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    /* GET 防 HTTP 缓存：带时间戳参数，浏览器不得复用旧响应（曾致恢复后的云端数据读不到） */
    if (method === 'GET') {
      url = url + (url.indexOf('?') >= 0 ? '&' : '?') + '_=' + Date.now();
    }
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
   * GitHub 对「Token 无 repo 权限」的请求用 404 隐藏资源，因此 404 需要与「云端尚无存档」区分。 */
  function errText(err) {
    if (err && err.status === 401) return 'Token 无效或已过期';
    if (err && err.status === 403) return 'Token 权限不足（请确认已勾选 repo）';
    if (err && err.status === 404) return '云端存档不存在（首次同步将自动创建）';
    if (err && err.status === 409) return '云端存档已被其他设备更新，请重试';
    if (err && err.status === 429) return '请求过于频繁，稍后重试';
    if (err && err.status) return 'HTTP ' + err.status;
    return (err && err.message) || '网络异常';
  }

  /* base64 编解码（UTF-8 安全）：Node 测试环境走 Buffer，浏览器走 btoa/atob + unescape/escape 转换 */
  function b64Encode(text) {
    if (typeof Buffer !== 'undefined') return Buffer.from(text, 'utf8').toString('base64');
    return btoa(unescape(encodeURIComponent(text)));
  }

  function b64Decode(s) {
    if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf8');
    return decodeURIComponent(escape(atob(s)));
  }

  /* 读取云端存档文件：404（尚无文件）返回 null；其他错误抛出，交调用方兜底 */
  function readCloud(token) {
    return api('GET', contentsUrl(), null, token).then(function (res) {
      if (!res || typeof res.content !== 'string') return null;
      var data = null;
      try { data = JSON.parse(b64Decode(res.content)); } catch (e) { return null; }
      return { sha: res.sha || null, data: data };
    }, function (err) {
      if (err && err.status === 404) return null;
      throw err;
    });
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
      return { login: meta.login };
    }, function (err) {
      if (err && err.status === 401) throw new Error('Token 无效或已过期，请重新生成');
      if (err && err.status === 403) throw new Error('Token 权限不足，请确认已勾选 repo');
      throw err;
    });
  }

  function logout() {
    try {
      global.localStorage.removeItem(TOKEN_KEY);
      global.localStorage.removeItem(META_KEY);
    } catch (e) {}
  }

  function status() {
    var token = readToken();
    var meta = readMeta() || {};
    return {
      loggedIn: !!token,
      login: meta.login || '',
      lastSyncAt: meta.lastSyncAt || 0,
      tokenTail: token ? String(token).slice(-4) : ''
    };
  }

  /* ---------------- 拉取 / 推送 ---------------- */

  /* 内容守卫：存档里是否存在棋盘数据（对局记录/路线/复盘笔记）。
   * 时间戳可被旧值欺骗（换设备/换账号残留），内容不能——时间戳之外必须再过这一关。 */
  function gameHasData(save) {
    /* app.js 可注入 v3.0 口径：只有非空 line 的普通记录才算有效棋谱；
       未注入的独立单元测试保留原始数组长度语义。 */
    if (cfg && typeof cfg.hasGameData === 'function') return !!cfg.hasGameData(save);
    var g = (save && save.game) || {};
    return !!(g.records && g.records.length || g.routes && g.routes.length || g.notes && g.notes.length);
  }

  /* 拉取云端：本地为空直接采用云端；云端更新则覆盖本地并提示「已从云端恢复」。
   * 内容守卫：本地有棋盘数据而云端没有 → 不采纳（防止残缺云端抹掉本地记录）。
   * 失败静默放弃（返回 { adopted: false }），下次启动重试。 */
  function pull() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ adopted: false });
    return readCloud(token).then(function (cloud) {
      if (!cloud || !cloud.data) return { adopted: false };
      var cloudData = cloud.data;
      if (!cloudData.study || typeof cloudData.study !== 'object' || !cloudData.game) {
        return { adopted: false };
      }
      var meta = readMeta() || {};
      var localUpdatedAt = meta.localUpdatedAt || 0;
      var empty = cfg.isEmptyLocal();
      var localHasGame = gameHasData(cfg.getSave());
      var cloudHasGame = gameHasData(cloudData);
      if (!empty && localHasGame && !cloudHasGame) {
        return { adopted: false };
      }
      if (empty || (cloudData.updatedAt || 0) > localUpdatedAt || (!localHasGame && cloudHasGame)) {
        cfg.applyCloud(cloudData);
        meta.localUpdatedAt = cloudData.updatedAt || Date.now();
        meta.lastSyncAt = Date.now();
        writeMeta(meta);
        if (!empty && cfg.toast && !pullSilent) cfg.toast('已从云端恢复');
        return { adopted: true, reason: empty ? 'empty' : 'newer' };
      }
      return { adopted: false };
    }, function () {
      return { adopted: false };
    });
  }

  function buildContent(save) {
    return {
      app: 'weiqi-first-step',
      pkgVersion: 1,
      updatedAt: Date.now(),
      study: save.study,
      game: save.game
    };
  }

  /* 推送本地到云端（private 仓库单文件）。
   * 守卫：先读云端，云端更新且本地非空 → 先采纳云端再推合并数据，绝不盲覆盖。
   * sha 乐观锁：PUT 携带当前 sha；409 冲突 → 重读 sha 重推一次（最多 1 次）。
   * 本地为空时不推空数据覆盖云端。
   * 失败不抛错，但必须返回 pushed:false + reason，供调用方提示真实原因。 */
  function pushWithGuard(token, meta, attempt) {
    return readCloud(token).then(function (cloud) {
      var save = cfg.getSave();
      var content = buildContent(save);
      if (cloud && cloud.data && (cloud.data.updatedAt || 0) > (meta.localUpdatedAt || 0) &&
          (gameHasData(cloud.data) || !gameHasData(save))) {
        /* 采纳云端的前提：云端带棋盘数据，或本地本就没有棋盘数据（采纳不抹本地记录） */
        cfg.applyCloud(cloud.data);
        save = cfg.getSave();
        content = buildContent(save);
      }
      /* 内容守卫：云端有棋盘数据而本地没有 → 拒绝推送，防止残缺本地抹掉云端记录 */
      if (cloud && cloud.data && gameHasData(cloud.data) && !gameHasData(content)) {
        return { pushed: false, reason: '云端有对局记录而本地没有，已保留云端数据' };
      }
      var body = {
        message: 'weiqi-first-step save ' + content.updatedAt,
        content: b64Encode(JSON.stringify(content))
      };
      if (cloud && cloud.sha) body.sha = cloud.sha;
      return api('PUT', contentsUrl(), body, token).then(function () {
        meta.localUpdatedAt = content.updatedAt;
        meta.lastSyncAt = Date.now();
        writeMeta(meta);
        emptyPushArmed = false; /* 仅成功后解除；失败保留到下一次手动/自动重试 */
        return { pushed: true };
      }, function (err) {
        if (err && err.status === 409 && attempt < 1) {
          return pushWithGuard(token, readMeta() || {}, attempt + 1);
        }
        return { pushed: false, reason: errText(err) };
      });
    }, function (err) {
      return { pushed: false, reason: errText(err) };
    });
  }

  function push() {
    var token = readToken();
    if (!token || !cfg) return Promise.resolve({ pushed: false, reason: '未登录' });
    var meta = readMeta() || {};
    if (cfg.isEmptyLocal() && !emptyPushArmed) return Promise.resolve({ pushed: false, reason: '本地为空' });
    return pushWithGuard(token, meta, 0);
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
          reason: p.pushed ? '' : (p.reason || '推送失败'),
          pullReason: r.adopted ? '' : (r.reason || '')
        });
      });
    }, function (err) {
      return done({ pulled: false, pushed: false, skipped: false, reason: errText(err) });
    });
  }

  global.CloudSync = {
    init: function (config) { cfg = config; emptyPushArmed = false; },
    loginWithToken: loginWithToken,
    logout: logout,
    status: status,
    pull: pull,
    push: push,
    schedulePush: schedulePush,
    /* 仅由 app.js 在「确实过滤了无效记录且整体存档为空」时调用。
       不改变 pushWithGuard 的云端有效数据内容守卫。 */
    armEmptyPushOnce: function () { emptyPushArmed = true; },
    syncNow: syncNow,
    /* boot 超时后调用：晚到的拉取结果只采纳数据，不再弹「已从云端恢复」，
     * 避免与随后弹出的版本更新弹窗叠加 */
    silencePullToast: function () { pullSilent = true; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
