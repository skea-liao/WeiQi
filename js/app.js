(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  window.$ = $;

  /* 启动时按全局已读好的存档重新初始化共享状态（core.js 的 state 为全局暴露） */
  window.state = loadState();
resetRuntimeState();

  /* ---------------- 数据与路径 ---------------- */

  /* ---------------- 状态与存储（含旧版迁移） ---------------- */

  /* obj 可缺省（读 localStorage）；导入存档时直接传入待归一化的对象 */
  /* ---------------- 对局模式（独立存储，不改动学习进度） ---------------- */

  /* 生成一局棋的稳定身份，用于把复盘记录绑到具体某一局上 */
  /* 清洗复盘记录：只保留合法字段，封顶 200 条（超出丢最旧） */
  /* 清洗历史存档里的非法着手：非数组元素一律视为停一手，避免重建时把脏数据当坐标 */
  /* 清洗摆子列表 [color, x, y]，返回合法子数组（或 null） */
  /* 对局存档里的 setup：对象 { stones: [...] }（与 baseBoardFromGame 一致） */
  /* 经典标识：{ id, setup }，setup 为原始摆子数组 */
  /* 路线记录：最多 50 条，超出丢最旧 */
  /* 单字段清洗隔离：某字段清洗抛错只丢该字段（事故：路线清洗异常曾整包回退，连对局记录一起清空） */
  /* v3.0：普通记录只有具备非空 line 才能逐手复盘。
     line 中的 null 是停一手的合法占位，不能据此删除整条记录。 */
  /* 最近一次 loadGameStore 因 dropUnreviewable 实际移除的记录数（仅内存状态） */
  /* obj 可缺省（读 localStorage）；导入存档时直接传入待清洗的对象。
     options.dropUnreviewable=true 用于导入/云端采纳，本地启动默认保留到首次进入复盘询问。 */
  /* v3.0 有效棋盘数据：无 line 的普通记录不算，但路线和笔记始终受保护。
     入参为 Store.buildExport 形状（{ game }），供 CloudSync 内容守卫复用。 */
  /* 清理确实移除过记录、且整个本地存档为空时，给云同步一次推送例外。
     必须在 saveState/saveGameStore 安排防抖推送之前调用。 */
  /* 云同步接线：数据访问与提示回调注入 CloudSync（模块缺失时不接入） */
  if (typeof CloudSync !== 'undefined') {
    CloudSync.init({
      getSave: function () { return Store.buildExport(state, gameStore); },
      isEmptyLocal: localSaveIsEmpty,
      hasGameData: saveHasReviewData,
      applyCloud: applyCloudSave,
      toast: function (msg) { toast(msg); }
    });
  }

  /* 起始盘公共入口：无 setup 时等价 Go.createBoard(size)；
     有 setup（经典棋局固定初始局面）时先静默写棋盘数组（直接写 board[y][x]，
     不走 Go.play，避免误判提子 / 自杀），再由调用方按 moves 重放。
     setup.stones 为 [color, x, y]，坐标 1 基（x 列 1..size，y 行 1..size）。 */
  /* 取第 viewNo 手对应的回看局面（不改动 game 本体）：
     非「刻意回看历史」（stuck=false）时一律跟随当前手，避免落子后 viewNo 滞后被误判；
     stuck=true 且 viewNo < 当前手数时，从起始盘重放前 viewNo 手，此时落子被禁用（historical=true）。 */
  /* ---------------- 进度计算 ---------------- */

  /* 已连续通过到第几关：用于顺序解锁，避免旧版映射到后段关卡时把整条路都解开 */
  /* ---------------- 路由 ---------------- */

  /* 首页动态棋谚：进入首页即换，避免与上一次相同（进入即换，不设定时）。 */
  /* 经典棋局：列表筛选 + 教练形势条模式 + 路线回放返回目标 */
  /* ---------------- 通用 UI ---------------- */

  /* 需要丢弃当前尝试的二次确认弹窗：confirmAct 为确认后执行的动作 */
  /* 对局/尝试的日期时间：显示到小时分钟 */
  /* ---------------- 棋盘渲染 ---------------- */

  /* m：为坐标留出的边距（以路为单位），默认 0 */

  /* ---------------- 练习：棋盘关 ---------------- */

  function startLevel(id, session) {
    var level = LEVEL_MAP[id];
    if (!level) return;
    if (level.type === 'quiz' && level.drill) {
      var dsize = (level.fig && level.fig.size) || 9;
      var db = Go.createBoard(dsize);
      ((level.fig && level.fig.black) || []).forEach(function (p) { db[p[1]][p[0]] = BLACK; });
      ((level.fig && level.fig.white) || []).forEach(function (p) { db[p[1]][p[0]] = WHITE; });
      playSession = {
        levelId: id, kind: 'drill', board: db, moves: 0,
        capturedTotal: 0, lastMove: null, koPoint: null,
        done: false, result: null, drillStep: 0, variantIdx: null,
        say: level.drill.intro || level.goal
      };
      markLast({
        screen: 'play', levelId: id,
        session: { board: Go.encode(db), moves: 0, capturedTotal: 0, lastMove: null, koPoint: null }
      });
    } else if (level.type === 'quiz') {
      playSession = { levelId: id, kind: 'quiz', wrong: 0, done: false, result: null };
    } else {
      var size = level.size || 9;
      var board, moves = 0, capturedTotal = 0, lastMove = null, koPoint = null;
      if (session && session.board) {
        board = Go.decode(session.board, size);
        moves = session.moves || 0;
        capturedTotal = session.capturedTotal || 0;
        lastMove = session.lastMove || null;
        koPoint = session.koPoint || null;
      } else {
        board = Go.createBoard(size);
        (level.black || []).forEach(function (p) { board[p[1]][p[0]] = BLACK; });
        (level.white || []).forEach(function (p) { board[p[1]][p[0]] = WHITE; });
      }
      playSession = {
        levelId: id, kind: 'play', board: board, moves: moves,
        capturedTotal: capturedTotal, lastMove: lastMove, koPoint: koPoint, done: false, result: null
      };
      markLast({
        screen: 'play', levelId: id,
        session: {
          board: Go.encode(board), moves: moves,
          capturedTotal: capturedTotal, lastMove: lastMove, koPoint: koPoint
        }
      });
    }
    go('play', { levelId: id });
  }
  /* ---------------- 我的 ---------------- */

  function changelogItemsHtml(log) {
    var html = '';
    for (var i = 0; i < log.length; i++) {
      var c = log[i];
      html += '<div style="margin-top:9px"><b>v' + esc(c.v) + '</b> · ' + esc(c.date) +
        (c.title ? ' · ' + esc(c.title) : '') + '</div>';
      if (c.items && c.items.length) {
        html += '<div style="padding-left:14px; color: var(--ink-3)">';
        for (var j = 0; j < c.items.length; j++) {
          html += '<div style="margin-top:3px">· ' + esc(c.items[j]) + '</div>';
        }
        html += '</div>';
      }
    }
    return html;
  }

  function changelogHtml() {
    var log = typeof CHANGELOG !== 'undefined' ? CHANGELOG : [];
    return changelogItemsHtml(log);
  }

  /* ---------------- 版本更新：检测 / 提示 / 手动检查 ---------------- */

  var SEEN_VERSION_KEY = 'weiqi-first-step:seen-version';

  function getSeenVersion() {
    var v = Store.read(SEEN_VERSION_KEY, '');
    return typeof v === 'string' ? v : '';
  }

  function setSeenVersion(v) {
    Store.write(SEEN_VERSION_KEY, v);
  }

  /* '2.1.0' 与 '2.0.9' 逐段按数字比较，返回 1 / 0 / -1 */
  function cmpVersion(a, b) {
    var pa = String(a || '').split('.');
    var pb = String(b || '').split('.');
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = parseInt(pa[i], 10) || 0;
      var y = parseInt(pb[i], 10) || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  var swRegistrationPromise = null;

  function swReg() {
    try {
      if (window.__weiqiSW) return Promise.resolve(window.__weiqiSW);
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        if (!swRegistrationPromise) {
          swRegistrationPromise = navigator.serviceWorker.getRegistration().then(function (reg) {
            if (reg) window.__weiqiSW = reg;
            return reg || null;
          }).catch(function () { return null; });
        }
        return swRegistrationPromise;
      }
    } catch (e) {}
    return Promise.resolve(null);
  }

  var pendingUpdate = null;

  function showUpdateBar() {
    var el = document.getElementById('update-bar');
    if (!el) {
      el = document.createElement('div');
      el.id = 'update-bar';
      el.className = 'update-bar';
      document.body.appendChild(el);
    }
    el.innerHTML =
      '<span class="ub-text">发现新版本 v' + esc(APP_VERSION) + '</span>' +
      '<span class="ub-actions">' +
      '<button class="ub-btn" data-act="sw-update-now">立即更新</button>' +
      '<button class="ub-btn ub-ghost" data-act="sw-update-log">看看更新</button>' +
      '</span>';
    el.classList.add('show');
  }

  function hideUpdateBar() {
    var el = document.getElementById('update-bar');
    if (el) el.classList.remove('show');
  }

  /* 有新版本时直接弹「版本与更新」清单（与「我的」页同口径），
   * 不再单弹「已更新到 vX」说明，避免多个弹窗先后出现 */
  function showWhatsNew() {
    setSeenVersion(APP_VERSION);
    showDialog(
      '<div class="sheet">' +
      '<h2>版本与更新</h2>' +
      '<div class="sheet-log">' + changelogHtml() + '</div>' +
      '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
      '</div>'
    );
  }

  /* 立即应用等待中的新 SW；接管后 controllerchange 会自动刷新页面 */
  function applyUpdate() {
    var w = pendingUpdate;
    if (!w) { checkUpdate(); return; }
    try { w.postMessage({ type: 'weiqi-skip-waiting' }); } catch (e) {}
    hideUpdateBar();
    toast('正在更新，稍候…');
  }

  /* 手动检查更新：等待注册就绪后强制浏览器比对 sw.js，有新版本由事件监听自动提示 */
  function checkUpdate() {
    swReg().then(function (reg) {
      if (!reg || !navigator.onLine) { toast('当前无法检查更新，稍后再试'); return; }
      toast('正在检查更新…');
      var done = false;
      function settle() {
        if (done) return;
        done = true;
        /* update() 完成后新 SW 已进入 waiting（updatefound 事件同步触发），
         * 有等待版本时交给底部提示条，不报「已是最新版本」 */
        if (pendingUpdate || (reg && reg.waiting)) {
          if (!pendingUpdate && reg.waiting) { pendingUpdate = reg.waiting; showUpdateBar(); }
          return;
        }
        toast('已是最新版本');
      }
      var timer = setTimeout(settle, 3000);
      try {
        reg.update().then(function () {
          clearTimeout(timer);
          /* 留一小段宽限，等 updatefound/statechange 事件落地再下结论 */
          setTimeout(settle, 200);
        }, function () {
          clearTimeout(timer);
          settle();
        });
      } catch (e) {
        clearTimeout(timer);
        settle();
      }
    });
  }

  function bindSWUpdate(reg) {
    if (!reg) return;
    var onWaiting = function () {
      if (reg.waiting) {
        pendingUpdate = reg.waiting;
        showUpdateBar();
      }
    };
    if (reg.waiting) onWaiting();
    reg.addEventListener('updatefound', function () {
      var sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', function () {
        if (sw.state === 'installed' && reg.waiting) onWaiting();
      });
    });
  }

  function setupSWUpdate() {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker) return;
    /* 新 SW 接管（controllerchange）后自动刷新页面：无需手动点「立即更新」。
     * 仅在原本就有 controller 时刷新，避免首次注册 SW 时多刷一次。 */
    var swHadController = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloaded || !swHadController) return;
      swReloaded = true;
      window.location.reload();
    });
    swReg().then(function (reg) {
      if (!reg) return;
      bindSWUpdate(reg);
      /* 每次启动强制重新比对 sw.js：iOS 主屏 PWA 的自动检查可能延迟，
       * 显式 update() 保证每次打开都拿到最新版本号 */
      try { reg.update().catch(function () {}); } catch (e) {}
    });
    window.__weiqiSWReady = function (r) {
      window.__weiqiSW = r;
      bindSWUpdate(r);
      try { r.update().catch(function () {}); } catch (e) {}
    };
  }

  /* 进入应用时，若内容版本比上次看到的新，弹一次更新说明 */
  function announceNewVersion() {
    var seen = getSeenVersion();
    if (!seen) { setSeenVersion(APP_VERSION); return; }
    /* 有等待中的新 SW 时，交给底部提示条引导，避免弹窗叠加；
     * 弹窗前再复查一次（新 SW 可能在本函数之后才进入 waiting） */
    if (pendingUpdate) return;
    if (cmpVersion(APP_VERSION, seen) > 0) {
      setTimeout(function () {
        if (pendingUpdate) return;
        showWhatsNew();
      }, 600);
    }
  }

  /* ---------------- 数据：导出 / 导入 / 清除 / 分享 ---------------- */

  var pendingImport = null;
  /* 启动首拉进行中：applyCloudSave 暂不渲染，由 boot 统一路由 */
  var bootSyncPending = false;
  /* 进入复盘前暂存的实战对局，退出复盘时还原 */
  var liveGameBeforeReview = null;
  /* 识谱编辑器草稿：matrix / original 基线 / 撤销栈 / 工具 / 移动选中点 */
  var templateDraft = null;

  function exportSave() {
    var text = JSON.stringify(Store.buildExport(state, gameStore));
    /* 不支持下载的环境（含测试仿真）：把文本挂到全局，便于断言 */
    try { window.__weiqiExportText = text; } catch (e2) {}
    var name = 'weiqi-first-step-' + new Date().toISOString().slice(0, 10) + '.json';
    var blob = null;
    try { if (typeof Blob !== 'undefined') blob = new Blob([text], { type: 'application/json' }); } catch (e) {}
    /* 移动端（安装型 PWA）下脚本触发的 <a download> 下载会被系统拦截，
     * 优先用系统分享（iOS/安卓可调起分享面板把存档存到「文件」等位置），
     * 不支持分享的环境回退到常规下载 */
    if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      var file = (typeof File !== 'undefined') ? new File([blob], name, { type: 'application/json' }) : null;
      if (file) {
        try {
          navigator.share({ title: '围棋第一步 · 存档', text: '围棋第一步存档：' + name, files: [file] }).then(
            function () { toast('已调起系统分享，请选择保存位置'); },
            function () { downloadSave(blob, name); }
          );
          return;
        } catch (e3) { /* 不支持 files 分享，回退下载 */ }
      }
    }
    downloadSave(blob, name);
  }

  function downloadSave(blob, name, label) {
    var ok = false;
    try {
      if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        ok = true;
      }
    } catch (e) { ok = false; }
    toast(ok ? ('已导出' + (label || '存档 JSON')) : '已生成存档文本');
  }

  function importText(text) {
    var payload = null;
    try { payload = JSON.parse(String(text)); } catch (e) { payload = null; }
    var chk = payload ? Store.validateImport(payload) : { ok: false, reason: '不是有效的存档文件' };
    if (!chk.ok) { toast(chk.reason); return; }
    pendingImport = payload;
    showDialog(
      '<div class="sheet">' +
      '<h2>导入存档</h2>' +
      '<p>导入会覆盖当前的学习进度与对局记录，确定继续吗？</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="me-import-yes">覆盖并导入</button>' +
      '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
      '</div>' +
      '</div>'
    );
  }

  function applyImport() {
    if (!pendingImport) return;
    state = loadState(pendingImport.study);
    gameStore = loadGameStore(pendingImport.game, { dropUnreviewable: true });
    armEmptyPushAfterCleanup(lastLoadDroppedUnreviewable);
    saveState();
    saveGameStore();
    cancelAI();
    game = restoreGame(gameStore.current);
    pendingImport = null;
    closeDialog();
    go('home');
    toast('导入成功，已恢复进度');
  }

  /* 云端恢复：与导入同口径——用云端载荷重归一化 state / gameStore 并回写本地。
   * 落地校验：云端带棋盘数据而清洗后为空（清洗异常）→ 放弃本次采纳，保留本地，绝不静默清空。 */
  function applyCloudSave(payload) {
    var srcGame = (payload && payload.game) || {};
    var cloudHasGame = saveHasReviewData({ game: srcGame });
    var nextGame = loadGameStore(payload.game, { dropUnreviewable: true });
    var loadedHasGame = saveHasReviewData({ game: nextGame });
    if (cloudHasGame && !loadedHasGame) return;
    var cloudStudy = (payload && payload.study) || {};
    var validCreated = function (v) { return typeof v === 'number' && isFinite(v) && v > 0; };
    var localCreatedAt = state && state.createdAt;
    var keepLocalCreatedAt = validCreated(localCreatedAt) && !validCreated(cloudStudy.createdAt);
    state = loadState(cloudStudy);
    /* 云端 study 缺开始时间或时间非法时保留本地已有合法 createdAt，避免开始日期被重置为今天 */
    if (keepLocalCreatedAt) state.createdAt = localCreatedAt;
    gameStore = nextGame;
    armEmptyPushAfterCleanup(lastLoadDroppedUnreviewable);
    saveState();
    saveGameStore();
    cancelAI();
    game = restoreGame(gameStore.current);
    /* 启动首拉期间由 boot 统一路由，避免拉取落地时抢先渲染 */
    if (bootSyncPending) return;
    if (route.screen === 'welcome' && state.name) go('home');
    else render();
  }

  function clearAll() {
    Store.remove(STORAGE_KEY);
    Store.remove(GAME_KEY);
    state = defaultState();
    gameStore = defaultGameStore();
    cancelAI();
    if (typeof exitReviewArchiveMode === 'function') exitReviewArchiveMode();
    game = null;
    pendingImport = null;
    closeDialog();
    go('home');
    toast('已清除全部数据');
  }

  function buildShareText() {
    var lvd = levelsDoneCount();
    var rec = gameStore.records && gameStore.records.length ? gameStore.records[0] : null;
    var last;
    if (!rec) {
      last = '还没有对局记录';
    } else {
      var res = rec.result === 'win' ? '胜' : (rec.result === 'loss' ? '负' : '和');
      var sz = typeof rec.size === 'number' ? rec.size + '路' : '';
      last = '最近' + sz + '对局' + res + (typeof rec.moves === 'number' ? '（' + rec.moves + ' 手）' : '');
    }
    return '我是' + (state.name || '小棋手') + '，在「围棋第一步」已经通过 ' + lvd + '/' + LEVELS.length +
      ' 关，累计落子 ' + (state.stats.moves || 0) + ' 手。' + last + '。\n围棋第一步 · 手机打开即玩';
  }

  function legacyCopyText(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand ? !!document.execCommand('copy') : false;
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function shareProgress() {
    var text = buildShareText();
    if (navigator.share) {
      try {
        navigator.share({ title: '围棋第一步', text: text }).catch(function () {});
        return;
      } catch (e) { /* 不支持时退回复制 */ }
    }
    var copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(text).then(function () {
          toast('已复制，去粘贴分享吧');
        }, function () {
          toast(legacyCopyText(text) ? '已复制，去粘贴分享吧' : '复制失败，请长按选择文本');
        });
        return;
      } catch (e) { copied = legacyCopyText(text); }
    }
    toast(copied || legacyCopyText(text) ? '已复制，去粘贴分享吧' : '复制失败，请长按选择文本');
  }

  function row(act, label, value, danger) {
    return '<button class="me-row' + (danger ? ' danger' : '') + '" data-act="' + act + '">' +
      '<span class="me-label">' + label + '</span>' +
      '<span class="me-value">' + (value || '') + '</span>' +
      '</button>';
  }

  function cloudLoggedIn() {
    return typeof CloudSync !== 'undefined' && !!CloudSync.status().loggedIn;
  }

  /* 「我的」页云同步区：未登录显示登录入口；已登录显示同步与更换 Token（退出登录在最底部单独成组） */
  function cloudRows() {
    if (typeof CloudSync === 'undefined') return '';
    var st = CloudSync.status();
    if (!st.loggedIn) {
      return row('cloud-login', '云端备份', '粘贴 GitHub Token 后自动云同步');
    }
    var last = st.lastSyncAt ? fmtDateTime(st.lastSyncAt) : '尚未同步';
    var account = esc(st.login) + (st.tokenTail ? ' · …' + esc(st.tokenTail) : '');
    return row('cloud-sync', '立即同步', '上次同步 ' + last) +
      row('cloud-relogin', '更换 Token', account);
  }

  /* 登录 / 更换 Token 共用的粘贴弹窗 */
  function showCloudLoginDialog() {
    showDialog(
      '<div class="sheet">' +
      '<h2>登录 GitHub</h2>' +
      '<p>在 GitHub 生成一个带 <b>repo</b> 权限的 <b>classic</b> Token（细粒度 Token 不支持仓库文件读写），粘贴到下面即可。' +
      '创建入口：<a href="https://github.com/settings/tokens/new?scopes=repo&amp;description=weiqi-cloudsync" target="_blank" rel="noopener">github.com/settings/tokens/new</a></p>' +
      '<p class="cloud-tip">Token 只保存在本机，用于读写你的 private 仓库存档文件。</p>' +
      '<textarea id="cloud-token-text" class="note-textarea import-text" rows="4" placeholder="粘贴 ghp_ 开头的 Token…"></textarea>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="cloud-login-save">登录并同步</button>' +
      '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
      '</div>' +
      '</div>'
    );
    var input = $('#cloud-token-text');
    if (input) input.focus();
  }

  function viewMe() {
    var logoutRow = cloudLoggedIn() ? row('cloud-logout', '退出登录', '', true) : '';
    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar"><div class="topbar-title">我的</div></div>' +
      '<button class="me-user" data-act="edit-name">' +
      '<span class="me-avatar">' + esc((state.name || '棋').slice(0, 1)) + '</span>' +
      '<span class="me-user-meta">' +
      '<span class="me-name">' + esc(state.name || '小棋手') + '</span>' +
      '<span class="me-since">从 ' + new Date(state.createdAt || Date.now()).toLocaleDateString('zh-CN') + ' 开始学棋</span>' +
      '</span>' +
      '</button>' +
      '<div class="me-group">' +
      cloudRows() +
      '</div>' +
      '<div class="me-group">' +
      row('me-records', '复盘记录', gameStore.records.length + ' 局对局 · ' +
        gameStore.routes.filter(function (r) { return r.classicId; }).length + ' 次经典') +
      row('me-records-archive', '复盘归档',
        gameStore.records.filter(function (r) { return r.archived === true; }).length +
        gameStore.routes.filter(function (r) { return r.archived === true; }).length + ' 局') +
      row('me-records-trash', '回收站', reviewNoteIdsInTrash().length + ' 条') +
      row('open-mistakes', '错题复习', (state.mistakes || []).length + ' 条待练') +
      row('me-export', '导出存档') +
      row('me-import', '导入存档') +
      '</div>' +
      '<div class="me-group">' +
      row('me-update', '检查更新') +
      row('me-changelog', '版本与更新', 'v' + esc(APP_VERSION)) +
      '</div>' +
      '<div class="me-group">' +
      row('me-desktop', '放到桌面') +
      row('me-clear', '清除数据', '', true) +
      logoutRow +
      '</div>' +
      '<p class="fade-note">围棋第一步 · 为初学者做的小应用</p>' +
      '</div>';
  }

  /* ---------------- 识谱模板编辑器 ---------------- */

  function freshDraft(size) {
    var matrix = BoardScan.emptyMatrix(size);
    return {
      templateId: null,
      size: size,
      matrix: matrix,
      original: BoardScan.cloneMatrix(matrix),
      history: [],
      tool: 'black',
      selected: null,
      imageUrl: '',
      name: '',
      note: ''
    };
  }

  function draftPushHistory() {
    templateDraft.history.push(BoardScan.cloneMatrix(templateDraft.matrix));
    if (templateDraft.history.length > 50) templateDraft.history.shift();
  }

  function draftApplyCell(x, y) {
    var d = templateDraft;
    var cell = d.matrix[y][x];
    if (d.tool === 'move') {
      if (d.selected) {
        var sx = d.selected.x, sy = d.selected.y;
        var src = d.matrix[sy][sx];
        if (sx === x && sy === y) { d.selected = null; return; }
        draftPushHistory();
        d.matrix[y][x] = { color: src.color, pending: false, confidence: 1 };
        d.matrix[sy][sx] = { color: 0, pending: false, confidence: 0 };
        d.selected = null;
      } else if (cell.color) {
        d.selected = { x: x, y: y };
      }
      return;
    }
    draftPushHistory();
    if (d.tool === 'black') {
      cell.color = BLACK; cell.pending = false; cell.confidence = 1;
    } else if (d.tool === 'white') {
      cell.color = WHITE; cell.pending = false; cell.confidence = 1;
    } else {
      cell.color = 0; cell.pending = false; cell.confidence = 0;
    }
  }

  function handleTemplateBoardTap(e, boardEl) {
    if (!templateDraft) return;
    var rect = boardEl.getBoundingClientRect();
    var size = Number(boardEl.dataset.size) || templateDraft.size;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, {
      margin: Number(boardEl.dataset.margin) || 0
    });
    if (!hit.valid) return;
    draftApplyCell(hit.x, hit.y);
    render();
  }

  function draftUndo() {
    if (!templateDraft.history.length) { toast('没有可撤销的操作'); return; }
    templateDraft.matrix = templateDraft.history.pop();
    templateDraft.selected = null;
  }

  var templateKeyboardViewportBound = false;

  function scrollTemplateFieldIntoView(input) {
    if (!input || !input.parentNode || typeof input.getBoundingClientRect !== 'function') return;
    var rect = input.getBoundingClientRect();
    var vp = window.visualViewport;
    var vpTop = 0;
    var vpHeight = window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) || 0;
    if (vp) {
      vpHeight = vp.height || vpHeight;
      vpTop = vp.offsetTop || vp.pageTopOffset || 0;
    } else {
      vpTop = window.pageYOffset || window.scrollY || 0;
    }
    if (!vpHeight) return;

    var gap = 12;
    var fieldHeight = rect.height || 0;
    var available = Math.max(vpHeight - gap * 2, fieldHeight);
    var targetTop = fieldHeight >= available
      ? vpTop + gap
      : vpTop + gap + (available - fieldHeight) / 2;
    var dy = rect.top - targetTop;
    if (Math.abs(dy) <= 4) return;
    if (typeof window.scrollBy === 'function') window.scrollBy(0, dy);
    else if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, (window.pageYOffset || window.scrollY || 0) + dy);
    }
  }

  function liftTemplateField(input) {
    [0, 80, 180, 300].forEach(function (delay) {
      if (delay === 0) scrollTemplateFieldIntoView(input);
      else setTimeout(function () { scrollTemplateFieldIntoView(input); }, delay);
    });
  }

  function bindTemplateViewportLift() {
    if (templateKeyboardViewportBound) return;
    var vp = window.visualViewport;
    if (!vp || typeof vp.addEventListener !== 'function') return;
    templateKeyboardViewportBound = true;
    vp.addEventListener('resize', function () {
      var active = document.activeElement;
      if (!active || (active.id !== 'template-name-input' && active.id !== 'template-note-input')) return;
      scrollTemplateFieldIntoView(active);
    });
  }

  function bindTemplateEditorFields() {
    ['template-name-input', 'template-note-input'].forEach(function (id) {
      var input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('focus', function () {
        liftTemplateField(input);
      });
    });
    bindTemplateViewportLift();
  }

  function draftReset() {
    templateDraft.matrix = BoardScan.cloneMatrix(templateDraft.original);
    templateDraft.history = [];
    templateDraft.selected = null;
  }

  function draftClear() {
    draftPushHistory();
    templateDraft.matrix = BoardScan.emptyMatrix(templateDraft.size);
    templateDraft.selected = null;
  }

  function isStandaloneMode() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return !!(navigator.standalone === true);
  }

  function viewTemplateEdit() {
    var d = templateDraft || freshDraft(9);
    var sizeChips = Templates.SIZES.map(function (s) {
      return '<button class="chip' + (d.size === s ? ' on' : '') + '" data-act="template-size" data-size="' + s + '">' + s + ' 路</button>';
    }).join('');
    var toolDefs = [['black', '黑子'], ['white', '白子'], ['erase', '删除'], ['move', '移动']];
    var toolChips = toolDefs.map(function (t) {
      return '<button class="chip' + (d.tool === t[0] ? ' on' : '') + '" data-act="template-tool" data-tool="' + t[0] + '">' + t[1] + '</button>';
    }).join('');
    var black = [], white = [], marks = [];
    for (var my = 0; my < d.size; my++) {
      for (var mx = 0; mx < d.size; mx++) {
        var cell = d.matrix[my][mx];
        if (cell.color === BLACK) black.push([mx, my]);
        else if (cell.color === WHITE) white.push([mx, my]);
        else if (cell.pending) marks.push({ x: mx, y: my, kind: 'cross', label: '？' });
      }
    }
    var board = boardHTML({
      size: d.size, black: black, white: white, marks: marks,
      coords: true, play: true
    });
    var photo = d.imageUrl ? '<img class="template-photo" src="' + esc(d.imageUrl) + '" alt="棋盘照片">' : '';
    var standaloneHint = isStandaloneMode()
      ? '<p class="template-pick-hint template-pick-warn">安装到桌面后若打不开相册，请用浏览器打开本页，或直接手动摆子。</p>'
      : '';
    var pasteHint = '<p class="template-pick-hint">也可直接粘贴棋盘截图（⌘ / Ctrl + V）。</p>';
    return '<div class="screen has-tabbar template-screen">' +
      '<div class="topbar"><button class="icon-btn" data-act="template-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">识谱摆棋</div></div>' +
      '<div class="chip-row template-row">' + sizeChips + '</div>' +
      '<div class="chip-row template-row">' + toolChips + '</div>' +
      photo +
      '<div class="chip-row template-row"><label class="chip template-pick-btn" for="template-image-file">' +
      '<input type="file" id="template-image-file" class="template-file-input" accept="image/*" aria-label="选择棋盘照片">拍照 / 上传照片</label></div>' +
      standaloneHint + pasteHint +
      '<div class="template-board" data-act="template-board" data-size="' + d.size + '">' + board + '</div>' +
      '<div class="chip-row template-row template-actions">' +
      '<button class="chip" data-act="template-undo">撤销</button>' +
      '<button class="chip" data-act="template-reset">恢复原始识别</button>' +
      '<button class="chip" data-act="template-clear">清空棋盘</button>' +
      '</div>' +
      '<div class="template-form">' +
      '<input id="template-name-input" class="name-input" maxlength="20" placeholder="模板名称" value="' + esc(d.name) + '">' +
      '<textarea id="template-note-input" class="note-textarea" rows="3" maxlength="120" placeholder="备注（可选）">' + esc(d.note) + '</textarea>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn primary block" data-act="template-save">保存为固定模板</button></div>' +
      '</div>';
  }

  function templateSectionHtml() {
    var list = gameStore.templates || [];
    var trash = gameStore.templateTrash || [];
    var cards = list.map(function (t, idx) {
      var black = [], white = [];
      (t.setup || []).forEach(function (s) {
        if (s[0] === BLACK) black.push([s[1] - 1, s[2] - 1]);
        else white.push([s[1] - 1, s[2] - 1]);
      });
      var thumb = boardHTML({ size: t.size, black: black, white: white, fig: true, mini: true });
      var id = esc(t.id);
      var isFirst = idx === 0;
      var isLast = idx === list.length - 1;
      return '<div class="classic-card template-card">' +
        '<button class="template-open-btn" data-act="template-open" data-id="' + id + '">' +
        '<div class="classic-thumb">' + thumb + '</div>' +
        '<div class="classic-info"><b>' + esc(t.name) + '</b>' +
        (t.note ? '<small>' + esc(t.note) + '</small>' : '') +
        '<span class="classic-meta">' + t.size + ' 路 · 自定义模板</span></div>' +
        '<span class="classic-go">对弈</span></button>' +
        '<button class="template-more-btn" type="button" data-act="template-more" data-id="' + id + '" aria-label="模板操作" title="模板操作">⋯</button>' +
        '</div>';
    }).join('');
    var body = list.length
      ? '<div class="classic-list">' + cards + '</div>'
      : '<p class="fade-note">还没有自定义模板。</p>';
    return '<div id="my-templates" class="template-list">' +
      '<div class="section-title"><h2>我的模板</h2>' +
      '<button class="template-trash-link" data-act="template-trash">回收站' +
      (trash.length ? ' (' + trash.length + ')' : '') + '</button></div>' + body + '</div>';
  }
  window.templateSectionHtml = templateSectionHtml;
  window.recognizeTemplateImage = recognizeTemplateImage;
  window.getTemplateDraft = function () { return templateDraft; };
  window.swReg = swReg;
  window.checkUpdate = checkUpdate;
  window.bindSWUpdate = bindSWUpdate;
  window.setupSWUpdate = setupSWUpdate;

  function activeTemplateList() { return Array.isArray(gameStore.templates) ? gameStore.templates : []; }
  function trashTemplateList() { return Array.isArray(gameStore.templateTrash) ? gameStore.templateTrash : []; }
  function cloneTemplate(tpl) { return JSON.parse(JSON.stringify(tpl)); }
  function findTemplateIndex(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return i; }
    return -1;
  }

  function saveTemplate() {
    var nameInput = $('#template-name-input');
    var noteInput = $('#template-note-input');
    var d = templateDraft;
    d.name = nameInput ? nameInput.value : '';
    d.note = noteInput ? noteInput.value : '';
    var setup = BoardScan.matrixToSetup(d.matrix);
    var res = Templates.validateTemplate({ name: d.name, note: d.note, size: d.size, setup: setup });
    if (!res.ok) { toast(res.reason); return; }
    var tpl = res.template;
    var list = activeTemplateList().slice();
    if (d.templateId) {
      var old = null;
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === d.templateId) { old = list[i]; idx = i; break; }
      }
      tpl.id = d.templateId;
      if (old) tpl.at = old.at;
      if (idx >= 0) list[idx] = tpl; else list.push(tpl);
    } else {
      list.push(tpl);
    }
    gameStore.templates = list;
    saveGameStore();
    templateDraft = null;
    go('classic');
    toast('模板已保存，可在经典页选择开局');
  }

  function startTemplateById(id) {
    var tpl = null;
    var list = activeTemplateList();
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { tpl = list[i]; break; } }
    if (typeof window.startTemplateGame === 'function') window.startTemplateGame(tpl);
    else go('classic');
  }

  function editTemplate(id) {
    var list = activeTemplateList();
    var idx = findTemplateIndex(list, id);
    if (idx < 0) return;
    var tpl = list[idx];
    var matrix = BoardScan.setupToMatrix(tpl.setup, tpl.size);
    templateDraft = {
      templateId: tpl.id,
      size: tpl.size,
      matrix: matrix,
      original: BoardScan.cloneMatrix(matrix),
      history: [],
      tool: 'black',
      selected: null,
      imageUrl: '',
      name: tpl.name,
      note: tpl.note
    };
    go('template-edit');
  }

  function deleteTemplate(id) {
    var list = activeTemplateList();
    var idx = findTemplateIndex(list, id);
    if (idx < 0) return;
    var tpl = list[idx];
    var trash = trashTemplateList().slice();
    trash.push({
      template: cloneTemplate(tpl),
      deletedAt: Date.now(),
      originalIndex: idx
    });
    gameStore.templates = list.filter(function (x) { return x.id !== id; });
    gameStore.templateTrash = trash;
    saveGameStore();
    render();
    toast('模板已移入回收站，可在回收站恢复');
  }

  function restoreTemplate(id) {
    var trash = trashTemplateList();
    var idx = trash.findIndex(function (x) { return x.template && x.template.id === id; });
    if (idx < 0) return;
    var entry = trash[idx];
    trash.splice(idx, 1);
    var list = activeTemplateList().slice();
    var pos = typeof entry.originalIndex === 'number' && Number.isInteger(entry.originalIndex) && entry.originalIndex >= 0
      ? entry.originalIndex : list.length;
    if (pos > list.length) pos = list.length;
    list.splice(pos, 0, cloneTemplate(entry.template));
    gameStore.templates = list;
    gameStore.templateTrash = trash;
    saveGameStore();
  }

  function purgeTemplate(id) {
    var trash = trashTemplateList().slice();
    var idx = trash.findIndex(function (x) { return x.template && x.template.id === id; });
    if (idx < 0) return;
    trash.splice(idx, 1);
    gameStore.templateTrash = trash;
    saveGameStore();
  }

  function moveTemplate(id, dir) {
    var list = activeTemplateList().slice();
    var idx = findTemplateIndex(list, id);
    var next = idx + dir;
    if (idx < 0 || next < 0 || next >= list.length) return;
    var tpl = list[idx];
    list[idx] = list[next];
    list[next] = tpl;
    gameStore.templates = list;
    saveGameStore();
    render();
  }

  function showTemplateMenu(id) {
    var list = activeTemplateList();
    var idx = findTemplateIndex(list, id);
    if (idx < 0) return;
    var tpl = list[idx];
    var first = idx === 0;
    var last = idx === list.length - 1;
    function menuItem(act, label, danger, disabled) {
      return '<button class="template-menu-item' + (danger ? ' danger' : '') + '" data-act="' + act + '" data-id="' + id + '"' +
        (disabled ? ' disabled' : '') + '>' + label + '</button>';
    }
    var items = menuItem('template-edit', '编辑', false, false) +
      menuItem('template-up', '上移', false, first) +
      menuItem('template-down', '下移', false, last) +
      menuItem('template-delete', '删除', true, false);
    showDialog(
      '<div class="sheet"><h2>' + esc(tpl.name) + '</h2>' +
      '<div class="template-menu-list">' + items + '</div>' +
      '<div class="sheet-actions"><button class="btn ghost block" data-act="close-dialog">关闭</button></div></div>'
    );
  }

  function showTemplateTrashDialog() {
    var trash = trashTemplateList();
    var rows = trash.map(function (entry) {
      var tpl = entry.template;
      return '<div class="trash-row">' +
        '<div class="trash-row-main">' +
        '<span class="rv-note-tag">' + tpl.size + ' 路</span>' +
        '<span class="trash-row-text">' + esc(tpl.name) + '</span>' +
        (tpl.note ? '<small>' + esc(tpl.note) + '</small>' : '') +
        '<time>' + fmtDateTime(entry.deletedAt) + '</time>' +
        '</div>' +
        '<div class="trash-row-actions">' +
        '<button class="btn ghost" data-act="template-trash-restore" data-id="' + esc(tpl.id) + '">恢复</button>' +
        '<button class="btn danger" data-act="template-trash-purge" data-id="' + esc(tpl.id) + '">彻底删除</button>' +
        '</div></div>';
    }).join('');
    if (!rows) rows = '<p class="fade-note">模板回收站是空的。</p>';
    showDialog(
      '<div class="sheet">' +
      '<h2>模板回收站</h2>' +
      '<p>恢复会放回原来的位置；彻底删除后无法找回。</p>' +
      '<div class="trash-list">' + rows + '</div>' +
      '<div class="sheet-actions"><button class="btn ghost block" data-act="template-trash-close">关闭</button></div>' +
      '</div>'
    );
  }

  function recognizeTemplateImage(file) {
    if (typeof FileReader === 'undefined' || typeof Image === 'undefined') { toast('当前环境不支持图片识别'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var S = 128;
          var canvas = document.createElement('canvas');
          canvas.width = S; canvas.height = S;
          var ctx = canvas.getContext('2d');
          var iw = img.naturalWidth || img.width || S;
          var ih = img.naturalHeight || img.height || S;
          var scale = Math.min(S / iw, S / ih);
          var dw = Math.max(1, Math.round(iw * scale));
          var dh = Math.max(1, Math.round(ih * scale));
          var dx = Math.round((S - dw) / 2);
          var dy = Math.round((S - dh) / 2);
          ctx.fillStyle = '#ebdcc4';
          ctx.fillRect(0, 0, S, S);
          ctx.drawImage(img, dx, dy, dw, dh);
          var data = ctx.getImageData(0, 0, S, S).data;
          var grid = [];
          for (var y = 0; y < S; y++) {
            var row = [];
            for (var x = 0; x < S; x++) {
              var i = (y * S + x) * 4;
              row.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
            }
            grid.push(row);
          }
          templateDraft.matrix = BoardScan.scanGrid(grid, templateDraft.size);
          templateDraft.original = BoardScan.cloneMatrix(templateDraft.matrix);
          templateDraft.history = [];
          templateDraft.selected = null;
          templateDraft.imageUrl = (typeof URL !== 'undefined' && URL.createObjectURL) ? URL.createObjectURL(file) : '';
        } catch (err) {
          toast('图片识别失败，请手动摆棋');
        }
        render();
      };
      img.onerror = function () { toast('图片读取失败，请手动摆棋'); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- 渲染与事件 ---------------- */

  function renderTabbar() {
    var tab = $('#tabbar');
    var items = [
      { id: 'home', label: '首页', icon: ICONS.home },
      { id: 'classic', label: '经典', icon: ICONS.path },
      { id: 'review', label: '复盘', icon: ICONS.review },
      { id: 'game', label: '对局', icon: ICONS.board },
      { id: 'me', label: '我的', icon: ICONS.user }
    ];
    tab.innerHTML = items.map(function (it) {
      return '<button data-act="tab-' + it.id + '" data-tab="' + it.id + '"><span class="ti">' + it.icon + '</span>' + it.label + '</button>';
    }).join('');
  }

  function render() {
    var html = '';
    /* 恢复存档等场景：未处于「刻意回看历史」（stuck）时，回看手数跟随当前手数 */
    if (game && !reviewState.active && !coachState.stuck) {
      coachState.latestNo = game.moves.length;
      if (coachState.viewNo !== game.moves.length) coachState.viewNo = game.moves.length;
    }
    if (route.screen === 'home' && lastRenderedScreen !== 'home') {
      homeProverb = pickProverb();
    }
    switch (route.screen) {
      case 'welcome': html = viewWelcome(); break;
      case 'home': html = viewHome(); break;
      case 'path': html = viewPath(); break;
      case 'lesson': html = viewLesson(); break;
      case 'play': html = viewPlay(); break;
      case 'game': html = reviewState.active ? viewReview() : viewGame(); break;
      case 'review': html = reviewState.active ? viewReview() : viewReviewHub(route.archiveList === true); break;
      case 'classic': html = reviewState.active ? viewReview() : viewClassic(); break;
      case 'classic-game': html = viewClassicGame(); break;
      case 'me': html = viewMe(); break;
      case 'mistakes': html = typeof window.viewMistakes === 'function' ? window.viewMistakes() : ''; break;
      case 'template-edit': {
        /* 极端情况下（旧缓存视图残留 / 重复挂载）先清空同名 screen，避免编辑器叠加堆叠 */
        var appEl = $('#app');
        if (appEl && appEl.querySelector('.template-screen')) appEl.innerHTML = '';
        html = viewTemplateEdit();
        break;
      }
      default: html = viewHome();
    }
    $('#app').innerHTML = html;
    if (route.screen === 'template-edit') bindTemplateEditorFields();
    if (route.screen === 'review' && !reviewState.active) restoreReviewSearchFocus();

    /* 经典对弈页：棋盘与教练形势条在视图渲染后补一次 */
    if (route.screen === 'classic-game') renderClassicBoard();

    /* 恢复存档等场景：视图已渲染但没走 renderGameBoard，这里补一次形势条初始化 */
    if (route.screen === 'game' && !route.lobby) updateScoreBar(false);

    var tab = $('#tabbar');
    if (TAB_SCREENS[route.screen]) {
      tab.hidden = false;
      Array.prototype.forEach.call(tab.querySelectorAll('button'), function (b) {
        b.classList.toggle('on', b.dataset.tab === route.screen);
      });
    } else {
      tab.hidden = true;
    }

    if (lastRenderedScreen !== route.screen) window.scrollTo(0, 0);
    lastRenderedScreen = route.screen;

    if (route.screen === 'path' && route.chapter != null) {
      var target = $('#path-chapter-' + route.chapter);
      if (target) {
        if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        target.classList.add('flash');
        setTimeout(function () { target.classList.remove('flash'); }, 1400);
      }
    }

    if ((route.screen === 'game' || route.screen === 'classic-game') && !route.lobby && !reviewState.active && game && !game.over && game.turn === WHITE && !game.thinking && game.whiteControl !== 'human') {
      setTimeout(function () { maybeAIMove(); }, 140);
    }
  }


  /* ---------------- 事件绑定 ---------------- */

  document.addEventListener('click', function (e) {
    var boardEl = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (boardEl) {
      if (route.screen === 'template-edit') handleTemplateBoardTap(e, boardEl);
      else if (route.screen === 'game' || route.screen === 'classic-game') handleGameTap(e);
      else handleBoardTap(e);
      return;
    }

    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.dataset.act;
    if (reviewState.active && act.indexOf('review-') !== 0) {
      if (reviewState.record) {
        game = liveGameBeforeReview;
        liveGameBeforeReview = null;
        reviewState.record = null;
      }
      reviewState.active = false;
      reviewReturnSource = null;
      reviewReturnScroll = 0;
    }

    switch (act) {
      case 'tab-game': closeDialog(); go('game'); break;
      case 'tab-review':
        closeDialog();
        if (route.screen === 'review' && !reviewState.active) maybePromptReviewCleanup();
        go('review');
        if (!reviewState.active) maybePromptReviewCleanup();
        break;
      case 'game-pick-size': {
        gameStore.settings.size = Number(btn.dataset.size) || 5;
        saveGameStore();
        render();
        break;
      }
      case 'game-pick-level': {
        gameStore.settings.difficulty = btn.dataset.level || 'novice';
        saveGameStore();
        render();
        break;
      }
      case 'game-coach-mode':
        gameStore.settings.coachMode = btn.dataset.mode === 'manual' ? 'manual' : 'auto';
        saveGameStore();
        coachState.ask = false;
        coachState.collapsed = false;
        if (gameStore.settings.coachMode === 'auto') {
          coachState.open = true;
          coachState.viewNo = coachState.latestNo;
          coachState.stuck = false;
        } else {
          coachState.open = false;
        }
        renderCoachPanel();
        render();
        break;
      case 'coach-strict':
        gameStore.settings.coachStrict = btn.dataset.v === '1';
        saveGameStore();
        render();
        break;
      case 'coach-auto-review':
        gameStore.settings.coachAutoReview = btn.dataset.v === '1';
        saveGameStore();
        render();
        break;
      case 'danger-warning':
        gameStore.settings.dangerWarning = btn.dataset.v === '1';
        saveGameStore();
        render();
        break;
      case 'hint-coord':
        gameStore.settings.hintCoordHidden = btn.dataset.v !== '1';
        saveGameStore();
        render();
        break;
      case 'game-start':
        startGame(gameStore.settings.size, gameStore.settings.difficulty);
        break;
      case 'game-resume':
        if (!game) game = restoreGame(gameStore.current);
        go(game && game.classicGame ? 'classic-game' : 'game');
        break;
      case 'game-back':
        closeDialog();
        persistGame();
        cancelAI();
        go('game', { lobby: true });
        break;
      case 'game-undo': undoGame(); break;
      case 'game-white-control':
        if (game && !game.over) { toggleWhiteControl(); render(); }
        break;
      case 'game-pass':
        if (game && !game.over && game.turn === BLACK && !game.thinking) gameApplyPass(false);
        break;
      case 'game-resign':
        if (game && !game.over) {
          showDialog(
            '<div class="sheet">' +
            '<h2>要认输吗？</h2>' +
            '<p>这盘会记为一场负局。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="game-resign-yes">确认认输</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'game-resign-yes': closeDialog(); resignGame(); break;
      case 'game-restart':
        if (game) startGame(game.size, game.difficulty);
        break;
      case 'game-again':
        closeDialog();
        if (game) startGame(game.size, game.difficulty);
        else startGame(gameStore.settings.size, gameStore.settings.difficulty);
        break;
      case 'game-lobby':
        closeDialog();
        game = null;
        go('game', { lobby: true });
        break;

      /* ---------------- 经典棋局 ---------------- */
      case 'tab-classic':
        closeDialog(); markLast({ screen: 'classic' }); go('classic');
        break;
      case 'classic-filter-size':
        classicFilter.size = btn.dataset.size || 'all';
        render();
        break;
      case 'classic-filter-category':
        classicFilter.category = btn.dataset.category || 'all';
        render();
        break;
      case 'classic-open':
        classicOpenConfirmed(btn.dataset.id);
        break;
      case 'classic-back':
        closeDialog();
        if (game && !game.over) persistGame();
        cancelAI();
        go('classic');
        break;
      case 'classic-diff': {
        if (!game || game.over) break;
        game.difficulty = btn.dataset.level || 'novice';
        persistGame();
        render();
        break;
      }
      case 'classic-goal-toggle':
        toggleClassicGoal();
        render();
        break;
      case 'classic-coach-mode':
        classicCoachMode = btn.dataset.mode === 'answer' ? 'answer'
          : (btn.dataset.mode === 'off' ? 'off' : 'light');
        render();
        break;
      case 'classic-undo':
        if (game && !game.over && game.classicGame) undoGame();
        break;
      case 'classic-pass':
        /* 玩家停手：必须是玩家回合、非 AI 思考中、非历史回看，否则忽略 */
        if (game && !game.over && game.classicGame && !game.thinking && !coachState.stuck
          && game.turn === (game.classicGame.playerColor || BLACK)) {
          gameApplyPass(false);
        }
        break;
      case 'classic-resign':
        if (game && !game.over && game.classicGame) {
          showDialog(
            '<div class="sheet">' +
            '<h2>认输这盘？</h2>' +
            '<p>认输按失败结算，这盘尝试会记进路线记录。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="classic-resign-yes">认输结算</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'classic-resign-yes':
        closeDialog();
        classicSettle('score', { forceLoss: true, endKind: 'resign' });
        break;
      case 'classic-end':
        if (game && !game.over && game.classicGame) {
          showDialog(
            '<div class="sheet">' +
            '<h2>结束本盘？</h2>' +
            '<p>按数子结算（活子 + 围空 + 中立空半数 + 贴目 ' + komiFor(game.size) + '）定胜负，这盘尝试会记进路线记录。</p>' +
            '<div class="sheet-actions">' +
            '<button class="btn primary block" data-act="classic-end-yes">结束并结算</button>' +
            '<button class="btn ghost block" data-act="close-dialog">继续下</button>' +
            '</div>' +
            '</div>'
          );
        }
        break;
      case 'classic-end-yes':
        closeDialog();
        classicSettle('manual');
        break;
      case 'classic-confirm-yes': {
        var act = pendingAction;
        closeDialog();
        if (act) act();
        break;
      }
      case 'classic-again':
        closeDialog();
        if (game && !game.over && game.moves && game.moves.length > 0) {
          showConfirmDiscard('重开这盘？', '当前这盘尝试会被丢弃，确定重开吗？', '重开', function () {
            var id = game && game.classic ? game.classic.id
              : (gameStore.current && gameStore.current.classic ? gameStore.current.classic.id : null);
            if (id) startClassic(id); else go('classic');
          });
        } else if (game && game.classic) {
          startClassic(game.classic.id);
        } else if (gameStore.current && gameStore.current.classic) {
          startClassic(gameStore.current.classic.id);
        } else {
          go('classic');
        }
        break;
      case 'classic-switch':
        closeDialog();
        if (game && !game.over && game.moves && game.moves.length > 0) {
          showConfirmDiscard('换局？', '当前这盘尝试会被丢弃，确定换局吗？', '换局', function () {
            game = null;
            gameStore.current = null;
            saveGameStore();
            go('classic');
          });
        } else {
          cancelAI();
          game = null;
          gameStore.current = null;
          saveGameStore();
          go('classic');
        }
        break;
      case 'classic-routes':
        closeDialog();
        if (game && game.gid) {
          var gidx = -1;
          for (var gi = 0; gi < gameStore.routes.length; gi++) {
            if (gameStore.routes[gi].gid === game.gid) { gidx = gi; break; }
          }
          if (gidx >= 0) { openClassicRoute(gidx, 'classic'); break; }
        }
        go('classic');
        break;
      case 'classic-route': {
        var ridx = Number(btn.dataset.index) || 0;
        reviewReturnScroll = window.pageYOffset || window.scrollY || 0;
        openClassicRoute(ridx, 'review');
        break;
      }
      case 'game-review': startReview(null, 'game'); break;
      case 'game-coach-log': openCoachLog(); break;
      case 'record-open': {
        var ridx = Number(btn.dataset.index) || 0;
        var rrec = gameStore.records[ridx];
        if (rrec) {
          reviewReturnScroll = window.pageYOffset || window.scrollY || 0;
          startReview(rrec, 'review');
        }
        break;
      }
      case 'review-type': {
        var nextType = btn.dataset.type || 'all';
        reviewFilters.type = nextType;
        if (nextType === 'game') {
          reviewFilters.classicId = 'all';
          reviewFilters.category = 'all';
        }
        render();
        break;
      }
      case 'review-archive-mode':
        enterReviewArchiveMode();
        render();
        break;
      case 'review-archive-mode-cancel':
        exitReviewArchiveMode();
        render();
        break;
      case 'review-select-row':
        toggleReviewSelected(btn.dataset.gid || '');
        render();
        break;
      case 'review-select-all': {
        var hubGids = getReviewHubItems().map(function (it) { return it.gid; });
        var currentSelected = getReviewSelectedGids();
        var allSelected = hubGids.length > 0 && hubGids.every(function (gid) {
          return currentSelected.indexOf(gid) >= 0;
        });
        setReviewSelectedGids(allSelected ? [] : hubGids);
        render();
        break;
      }
      case 'review-archive-selected': {
        var archivedCount = archiveSelectedReviewRecords();
        if (archivedCount > 0) toast('已归档 ' + archivedCount + ' 局，复盘列表不再显示');
        render();
        break;
      }
      case 'review-export-sgf-selected': {
        var bundle = typeof selectedSgfCollection === 'function'
          ? selectedSgfCollection() : { text: '', count: 0, missing: [] };
        if (!bundle.count) { toast('请先勾选要导出的复盘记录'); break; }
        var sgfText = bundle.text;
        try { window.__weiqiSgfText = sgfText; } catch (e2) {}
        var sgfName = 'weiqi-review-' + new Date().toISOString().slice(0, 10) + '-' + bundle.count + '.sgf';
        var sgfBlob = null;
        try { if (typeof Blob !== 'undefined') sgfBlob = new Blob([sgfText], { type: 'application/x-go-sgf' }); } catch (e) {}
        downloadSave(sgfBlob, sgfName, 'SGF 棋谱合集');
        break;
      }
      case 'me-records-archive':
        closeDialog();
        go('review', { archiveList: true });
        break;
      case 'review-restore':
        if (setReviewRecordArchived(btn.dataset.gid || '', false)) {
          toast('已恢复到复盘列表');
          render();
        }
        break;
      case 'review-memo-edit':
        openReviewMemoDialog(btn.dataset.gid || '');
        break;
      case 'review-memo-save': {
        var memoInput = $('#review-memo-input');
        var memoGid = btn.dataset.gid || '';
        if (!setReviewRecordMemo(memoGid, memoInput ? memoInput.value : '')) {
          toast('保存失败，请重试');
          break;
        }
        closeDialog();
        render();
        toast('备注已保存');
        break;
      }
      case 'review-filter-open':
        openReviewFilterSheet();
        break;
      case 'review-filter-option': {
        var fkey = btn.dataset.key;
        var fvalue = btn.dataset.value;
        if (!Object.prototype.hasOwnProperty.call(reviewFilterDraft, fkey)) break;
        reviewFilterDraft[fkey] = fvalue;
        if (fkey === 'classicId' && fvalue !== 'all') reviewFilterDraft.type = 'classic';
        if (fkey === 'category' && fvalue !== 'all') reviewFilterDraft.type = 'classic';
        if (fkey === 'type' && fvalue === 'game') {
          reviewFilterDraft.classicId = 'all';
          reviewFilterDraft.category = 'all';
        }
        showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
        break;
      }
      case 'review-filter-apply':
        reviewFilters = Object.assign({}, reviewFilterDraft);
        if (reviewFilters.type === 'game') {
          reviewFilters.classicId = 'all';
          reviewFilters.category = 'all';
        }
        closeDialog();
        render();
        break;
      case 'review-filter-cancel':
        closeDialog();
        break;
      case 'review-filter-reset':
        reviewFilterDraft = defaultReviewFilters();
        showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
        break;
      case 'review-filter-reset-empty':
        reviewFilters = defaultReviewFilters();
        render();
        break;
      case 'review-filter-remove': {
        var removeKey = btn.dataset.key;
        if (Object.prototype.hasOwnProperty.call(reviewFilters, removeKey) && removeKey !== 'sort') {
          reviewFilters[removeKey] = 'all';
          render();
        }
        break;
      }
      case 'review-purge-invalid-yes':
        purgeUnreviewableRecords();
        break;
      case 'review-purge-invalid-no':
        closeDialog();
        break;
      case 'review-close':
        closeReview();
        break;
      case 'review-score':
        openReviewScoreDialog();
        break;
      case 'review-score-close':
        closeDialog();
        break;
      case 'review-prev':
        if (reviewState.index > 0) {
          reviewState.index--;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          diagnoseAroundCurrent();
          render();
        }
        break;
      case 'review-next':
        if (reviewState.index < reviewState.timeline.length - 1) {
          reviewState.index++;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          diagnoseAroundCurrent();
          render();
        }
        break;
      case 'review-goto':
        reviewState.index = Math.max(0, Math.min(Number(btn.dataset.i) || 0, reviewState.timeline.length - 1));
        reviewState.keyPoint = null;
        reviewState.alt = null;
        diagnoseAroundCurrent();
        render();
        break;
      case 'review-note-game':
        openReviewNoteDialog('game');
        break;
      case 'review-note-move':
        openReviewNoteDialog('move');
        break;
      case 'review-restart':
        restartReviewGameFromHere();
        break;
      case 'review-note-cancel':
        closeDialog();
        break;
      case 'review-note-save': {
        var nta = $('#review-note-input');
        var nkind = btn.dataset.kind === 'move' ? 'move' : 'game';
        var nmove = Number(btn.dataset.move) || 0;
        var ntext = nta ? nta.value : '';
        if (!ntext.trim()) { toast('写点内容再保存'); break; }
        if (!addReviewNote(reviewState.gid, nkind, nmove, ntext)) { toast('保存失败，请重试'); break; }
        closeDialog();
        render();
        toast('已记下这条记录');
        break;
      }
      case 'review-note-del': {
        var delId = btn.dataset.id || '';
        showDialog(
          '<div class="sheet">' +
          '<h2>移到回收站？</h2>' +
          '<p>移到回收站后，可在「我的 - 回收站」恢复。</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="review-note-del-yes" data-id="' + esc(delId) + '">移入回收站</button>' +
          '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      }
      case 'review-note-del-yes': {
        var delNote = findReviewNote(btn.dataset.id || '');
        if (delNote) putReviewNoteInTrash(delNote);
        deleteReviewNote(btn.dataset.id || '');
        closeDialog();
        render();
        toast('已移到回收站');
        break;
      }
      case 'review-note-edit':
        openReviewNoteEditDialog(btn.dataset.id || '');
        break;
      case 'review-note-edit-save': {
        var eta = $('#review-note-edit-input');
        var etext = eta ? eta.value : '';
        if (!etext.trim()) { toast('写点内容再保存'); break; }
        if (!editReviewNote(btn.dataset.id || '', etext)) { toast('保存失败，请重试'); break; }
        closeDialog();
        render();
        toast('已保存修改');
        break;
      }
      case 'review-note-jump': {
        var jumpNo = Number(btn.dataset.move) || 0;
        var baseMoveNo = reviewState.startMoveNo || 1;
        if (jumpNo >= baseMoveNo && jumpNo < baseMoveNo + reviewState.timeline.length) {
          reviewState.index = jumpNo - baseMoveNo;
          reviewState.keyPoint = null;
          reviewState.alt = null;
          render();
        }
        break;
      }
      case 'review-note-none':
        break;
      case 'review-key': {
        var rentry = reviewState.timeline[reviewState.index];
        if (rentry && rentry.note && rentry.note.keyPoint) {
          reviewState.keyPoint = rentry.note.keyPoint;
          reviewState.alt = null;
          render();
        }
        break;
      }
      case 'review-alt': {
        var ae = reviewState.timeline[reviewState.index];
        if (!ae || !ae.boardBefore || !ae.move || ae.illegal) { toast('这一手没有别的走法可看'); break; }
        if (typeof GoAI === 'undefined' || !GoAI.chooseMove) { toast('暂时无法推演'); break; }
        var altMove = null;
        try { altMove = GoAI.chooseMove(ae.boardBefore, ae.color, { difficulty: 'intermediate' }); } catch (e1) { altMove = null; }
        if (!altMove) { toast('电脑没有找到更好的下法'); break; }
        if (altMove.x === ae.move[0] && altMove.y === ae.move[1]) { toast('电脑也觉得这手不错'); break; }
        toast('正在推演…');
        Coach.later(function () {
          var altRes = Go.play(ae.boardBefore, altMove.x, altMove.y, ae.color, {});
          if (!altRes.ok) { toast('这一手不能下'); return; }
          var altNote = null;
          try {
            altNote = Coach.buildMoveNote(ae.boardBefore, [altMove.x, altMove.y], ae.color, {
              actor: ae.color === BLACK ? 'user' : 'ai', moveNo: ae.moveNo
            });
          } catch (e2) { altNote = null; }
          reviewState.alt = { move: [altMove.x, altMove.y], boardAfter: altRes.board, note: altNote, color: ae.color };
          reviewState.keyPoint = null;
          render();
        });
        break;
      }

      case 'welcome-start': {
        var input = $('#welcome-name');
        saveName(input ? input.value : '');
        markLast({ screen: 'home' });
        go('home');
        toast('欢迎，' + state.name + '！先从第一课开始吧');
        break;
      }
      case 'tab-home': markLast({ screen: 'home' }); go('home'); break;
      case 'home-accordion': {
        var ci = Number(btn.dataset.chapter);
        if (homeAccordion[ci]) delete homeAccordion[ci];
        else homeAccordion[ci] = true;
        render();
        break;
      }
      case 'home-open-path': {
        CHAPTERS.forEach(function (_, i) { homeAccordion[i] = true; });
        go('path', { chapter: 0 });
        break;
      }
      case 'tab-path': {
        closeDialog(); markLast({ screen: 'path' });
        var ch = btn.dataset.chapter;
        go('path', ch != null ? { chapter: Number(ch) || 0 } : {});
        break;
      }
      case 'tab-me': markLast({ screen: 'me' }); go('me'); break;

      case 'open-lesson': {
        openLesson(btn.dataset.id, Number(btn.dataset.step || 0));
        break;
      }
      case 'lesson-next': {
        var lesson = LESSON_MAP[route.lessonId];
        if (!lesson) break;
        var ni = Math.min((route.step || 0) + 1, lesson.steps.length - 1);
        markLast({ screen: 'lesson', lessonId: lesson.id, step: ni });
        go('lesson', { lessonId: lesson.id, step: ni });
        break;
      }
      case 'lesson-prev': {
        var lesson2 = LESSON_MAP[route.lessonId];
        if (!lesson2) break;
        var pi = Math.max((route.step || 0) - 1, 0);
        markLast({ screen: 'lesson', lessonId: lesson2.id, step: pi });
        go('lesson', { lessonId: lesson2.id, step: pi });
        break;
      }
      case 'lesson-finish': {
        var lesson3 = LESSON_MAP[route.lessonId];
        if (lesson3) completeLesson(lesson3);
        break;
      }
      case 'tree-start': treeStart(); break;
      case 'tree-undo': treeUndo(); break;
      case 'tree-solution': treeShowSolution(); break;
      case 'tree-retry': treeRetry(); break;
      case 'tree-next': treeNext(); break;
      case 'tree-finish': treeFinish(); break;
      case 'tree-variant-answer': answerTreeVariant(Number(btn.dataset.i)); break;
      case 'back-path':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;

      case 'open-level': openLevel(btn.dataset.id); break;
      case 'open-mistakes': go('mistakes'); break;
      case 'mistakes-back': go('me'); break;
      case 'mistakes-replay': openLevel(btn.dataset.id); break;
      case 'mistakes-mastered':
        if (typeof ReviewBook !== 'undefined') {
          state.mistakes = ReviewBook.setMastered(state.mistakes || [], btn.dataset.id, true);
          saveState(); render();
        }
        break;
      case 'mistakes-unmastered':
        if (typeof ReviewBook !== 'undefined') {
          state.mistakes = ReviewBook.setMastered(state.mistakes || [], btn.dataset.id, false);
          saveState(); render();
        }
        break;
      case 'template-add':
        templateDraft = freshDraft(9);
        go('template-edit');
        break;
      case 'template-back':
        templateDraft = null;
        go('classic');
        break;
      case 'template-size': {
        var newSize = Number(btn.dataset.size) || 9;
        templateDraft.size = newSize;
        templateDraft.matrix = BoardScan.emptyMatrix(newSize);
        templateDraft.original = BoardScan.cloneMatrix(templateDraft.matrix);
        templateDraft.history = [];
        templateDraft.selected = null;
        render();
        break;
      }
      case 'template-tool':
        templateDraft.tool = btn.dataset.tool;
        render();
        break;
      case 'template-undo': draftUndo(); render(); break;
      case 'template-reset': draftReset(); render(); break;
      case 'template-clear': draftClear(); render(); break;
      case 'template-save': saveTemplate(); break;
      case 'template-open': startTemplateById(btn.dataset.id); break;
      case 'template-my-list': {
        var target = $('#my-templates');
        if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' });
        break;
      }
      case 'template-more': showTemplateMenu(btn.dataset.id); break;
      case 'template-edit': closeDialog(); editTemplate(btn.dataset.id); break;
      case 'template-up': closeDialog(); moveTemplate(btn.dataset.id, -1); break;
      case 'template-down': closeDialog(); moveTemplate(btn.dataset.id, 1); break;
      case 'template-delete': closeDialog(); deleteTemplate(btn.dataset.id); break;
      case 'template-trash': showTemplateTrashDialog(); break;
      case 'template-trash-restore':
        restoreTemplate(btn.dataset.id);
        render();
        showTemplateTrashDialog();
        toast('模板已恢复');
        break;
      case 'template-trash-purge':
        purgeTemplate(btn.dataset.id);
        render();
        showTemplateTrashDialog();
        toast('模板已彻底删除');
        break;
      case 'template-trash-close': closeDialog(); break;
      case 'replay-level': replayLevel(btn.dataset.id); break;
      case 'play-back':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;
      case 'path-back':
        closeDialog();
        markLast({ screen: 'home' });
        go('home');
        break;
      case 'play-hint': showHint(); break;
      case 'play-reset':
        if (playSession && route.levelId) {
          startLevel(route.levelId, null);
          toast('这一关已经重置');
        }
        break;
      case 'quiz-answer': answerQuiz(Number(btn.dataset.i)); break;
      case 'variant-answer': answerVariant(Number(btn.dataset.i)); break;
      case 'coach-prev':
        if (coachState.viewNo > 1) {
          if (game && (!game._coachNotes || game._coachNotes.length < coachState.latestNo)) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo--;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          coachState.collapsed = false;
          renderLiveBoardForView();
          renderCoachPanel();
          renderClassicCoach();
        }
        break;
      case 'coach-next':
        if (coachState.viewNo < coachState.latestNo) {
          if (game && (!game._coachNotes || game._coachNotes.length < coachState.latestNo)) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo++;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          coachState.collapsed = false;
          renderLiveBoardForView();
          renderCoachPanel();
          renderClassicCoach();
        }
        break;
      case 'coach-latest':
      case 'classic-coach-latest':
        coachState.viewNo = coachState.latestNo;
        coachState.stuck = false;
        coachState.ask = false;
        coachState.collapsed = false;
        renderLiveBoardForView();
        renderCoachPanel();
        renderClassicCoach();
        break;
      case 'classic-coach-prev':
        if (game && !game.over && coachState.viewNo > 1) {
          if (!game._coachNotes || game._coachNotes.length < coachState.latestNo) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo--;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          renderClassicBoard();
          renderClassicCoach();
        }
        break;
      case 'classic-coach-next':
        if (game && !game.over && coachState.viewNo < coachState.latestNo) {
          if (!game._coachNotes || game._coachNotes.length < coachState.latestNo) ensureCoachNotes(game, coachState.latestNo);
          coachState.viewNo++;
          coachState.stuck = coachState.viewNo < coachState.latestNo;
          coachState.ask = false;
          renderClassicBoard();
          renderClassicCoach();
        }
        break;
      case 'log-goto': {
        var li = Number(btn.dataset.i) || 0;
        closeDialog();
        if (!game) break;
        var lnotes = ensureCoachNotes(game, game.moves.length);
        coachState.latestNo = game.moves.length;
        coachState.viewNo = li + 1;
        coachState.stuck = coachState.viewNo < coachState.latestNo;
        coachState.ask = false;
        coachState.open = true;
        coachState.collapsed = false;
        renderLiveBoardForView();
        renderCoachPanel();
        renderClassicCoach();
        if (lnotes[li] && lnotes[li].keyPoint) showKeyPoint(lnotes[li].keyPoint);
        break;
      }
      case 'classic-coach-log':
        openCoachLog();
        break;
      case 'coach-open':
        /* 先想后看：默认先进「考考我」，让学生先点一个点 */
        coachState.viewNo = coachState.latestNo;
        coachState.stuck = false;
        coachState.collapsed = false;
        var cnote = currentCoachNote();
        if (cnote && coachAskTarget(cnote) && gameStore.settings.coachMode === 'manual') {
          coachState.ask = true;
          coachState.open = false;
        } else if (cnote) {
          coachState.ask = false;
          coachState.open = true;
        } else {
          /* 讲稿异步还没到：保持收起，等讲稿生成后自动展开 */
          coachState.wantOpen = true;
        }
        renderCoachPanel();
        break;
      case 'coach-ask':
        coachState.ask = true;
        coachState.hintTier = 0;
        coachState.open = false;
        renderCoachPanel();
        break;
      case 'coach-close':
        closeCoach();
        break;
      case 'coach-reveal':
        coachState.ask = false;
        coachState.open = true;
        coachState.hintTier = 0;
        renderCoachPanel();
        var rv = coachAskTarget(currentCoachNote());
        if (rv) showKeyPoint(rv);
        break;
      case 'coach-key': {
        var ck = currentCoachNote();
        if (!ck) break;
        var layers = (typeof Coach !== 'undefined' && Coach.hintLayers)
          ? Coach.hintLayers(ck)
          : { direction: '', shape: '', coord: ck.keyPoint || null };
        if (coachState.hintTier == null) coachState.hintTier = 0;
        var coordAllowed = gameStore.settings.hintCoordHidden === false;
        if (coachState.hintTier === 0) {
          coachState.hintTier = 1;
          toast('方向：' + (layers.direction || '先看局面要点'), 2400);
        } else if (coachState.hintTier === 1) {
          coachState.hintTier = 2;
          toast('思路：' + (layers.shape || '找相邻的弱棋'), 2400);
        } else if (layers.coord) {
          if (coordAllowed) showKeyPoint(layers.coord);
          else toast('坐标落点已隐藏；想直接看落点可在大厅设置打开坐标提示', 2400);
        }
        break;
      }

      case 'edit-name': {
        showDialog(
          '<div class="sheet">' +
          '<h2>改个名字</h2>' +
          '<p>名字会显示在首页。</p>' +
          '<div style="margin-top:18px"><input id="edit-name-input" class="name-input" maxlength="12" value="' + esc(state.name) + '"></div>' +
          '<div class="sheet-actions">' +
          '<button class="btn primary block" data-act="save-name">保存</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        var inp = $('#edit-name-input');
        if (inp) { inp.focus(); inp.select(); }
        break;
      }
      case 'save-name': {
        var ni2 = $('#edit-name-input');
        saveName(ni2 ? ni2.value : state.name);
        closeDialog();
        go('me');
        toast('名字已更新');
        break;
      }
      case 'close-dialog': closeDialog(); break;
      case 'sw-update-now': applyUpdate(); break;
      case 'sw-update-log': showWhatsNew(); break;
      case 'me-import':
        /* 移动端（安装型 PWA）下文件选择器会被系统拦截（连直接点击文件输入框都不弹框），
         * 改用粘贴导入：把导出的存档 JSON 内容粘贴进来，不依赖任何文件选择器，全端可用 */
        showDialog(
          '<div class="sheet">' +
          '<h2>导入存档</h2>' +
          '<p>把导出的存档 JSON 内容完整粘贴到下面。导入会覆盖当前的学习进度与对局记录。</p>' +
          '<textarea id="import-paste-text" class="note-textarea import-text" rows="8" placeholder="在此粘贴存档 JSON 内容…"></textarea>' +
          '<div class="sheet-actions">' +
          '<button class="btn primary block" data-act="me-import-paste">覆盖并导入</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        var ta = $('#import-paste-text');
        if (ta) ta.focus();
        break;
      case 'me-import-paste': {
        var ta2 = $('#import-paste-text');
        closeDialog();
        importText(ta2 ? ta2.value : '');
        break;
      }
      case 'me-export': exportSave(); break;
      case 'cloud-login':
      case 'cloud-relogin':
        if (typeof CloudSync === 'undefined') break;
        showCloudLoginDialog();
        break;
      case 'cloud-login-save': {
        if (typeof CloudSync === 'undefined') break;
        var tokenEl = $('#cloud-token-text');
        var tokenValue = tokenEl ? tokenEl.value : '';
        closeDialog();
        CloudSync.loginWithToken(tokenValue).then(function (res) {
          toast('已登录 GitHub（' + res.login + '），正在同步…');
          go('me');
          /* 登录后立刻同步一次；按真实结果提示，避免「假成功」 */
          CloudSync.syncNow().then(function (r) {
            if (r && r.pushed) toast('已登录并同步完成');
            else if (!(r && r.skipped)) toast('已登录，但同步失败：' + ((r && r.reason) || '未知原因'));
            go('me');
          });
        }, function (err) {
          toast(err && err.message ? err.message : 'GitHub 登录失败，请检查 Token');
          go('me');
        });
        break;
      }
      case 'cloud-sync': {
        if (typeof CloudSync === 'undefined') break;
        CloudSync.syncNow().then(function (r) {
          var msg;
          if (r.skipped) msg = '同步进行中，请稍候';
          else if (r.pulled && r.pushed) msg = '双向同步完成：云端数据已恢复到本地';
          else if (r.pulled) msg = '已从云端恢复；本地上传跳过（' + r.reason + '）';
          else if (r.pushed) msg = '同步完成：本地已上传云端';
          else msg = '同步失败：' + (r.reason || '未知原因');
          toast(msg);
          go('me');
        });
        break;
      }
      case 'cloud-logout':
        showDialog(
          '<div class="sheet">' +
          '<h2>退出 GitHub 登录</h2>' +
          '<p>退出后本机不再自动同步云端存档（云端数据不受影响，换设备登录可恢复）。确定退出吗？</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="cloud-logout-yes">确认退出</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      case 'cloud-logout-yes':
        if (typeof CloudSync !== 'undefined') CloudSync.logout();
        toast('已退出 GitHub 登录');
        go('me');
        break;
      case 'me-import-yes': applyImport(); break;
      case 'me-clear':
        showDialog(
          '<div class="sheet">' +
          '<h2>清除全部数据</h2>' +
          '<p>将删除这台设备上的学习进度、练习星级与对局记录，且无法恢复。确定继续吗？</p>' +
          '<div class="sheet-actions">' +
          '<button class="btn danger block" data-act="me-clear-yes">确认清除</button>' +
          '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
          '</div>' +
          '</div>'
        );
        break;
      case 'me-clear-yes': clearAll(); break;
      case 'me-share': shareProgress(); break;
      case 'me-records': {
        closeDialog();
        go('review');
        maybePromptReviewCleanup();
        break;
      }
      case 'me-records-trash': {
        if (reviewNoteIdsInTrash().length === 0) { toast('回收站是空的'); break; }
        showReviewTrashDialog();
        break;
      }
      case 'review-trash-restore': {
        var trash = getReviewTrash() || {};
        var rn = trash.list && trash.list[btn.dataset.id];
        if (rn) restoreReviewNote(rn);
        render();
        showReviewTrashDialog();
        toast('已恢复');
        break;
      }
      case 'review-trash-purge': {
        deleteReviewNoteFromTrash(btn.dataset.id || '');
        render();
        showReviewTrashDialog();
        toast('已彻底删除');
        break;
      }
      case 'review-trash-close':
        closeDialog();
        break;
      case 'me-update': checkUpdate(); break;
      case 'me-changelog':
        showDialog(
          '<div class="sheet">' +
          '<h2>版本与更新</h2>' +
          '<div class="sheet-log">' + changelogHtml() + '</div>' +
          '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
          '</div>'
        );
        break;
      case 'me-desktop':
        showDialog(
          '<div class="sheet">' +
          '<h2>把「围棋第一步」放到桌面</h2>' +
          '<p>iPhone：Safari 底部「分享」→「添加到主屏幕」。<br>安卓：浏览器菜单里的「添加到主屏幕」。</p>' +
          '<div class="sheet-actions"><button class="btn primary block" data-act="close-dialog">知道了</button></div>' +
          '</div>'
        );
        break;
    }
  });

  document.addEventListener('focusin', function (e) {
    var input = e.target && e.target.closest ? e.target.closest('.review-search') : null;
    if (input) setReviewSearchFocused(true);
  });
  document.addEventListener('focusout', function (e) {
    var input = e.target && e.target.closest ? e.target.closest('.review-search') : null;
    if (input) setReviewSearchFocused(false);
  });
  document.addEventListener('input', function (e) {
    var input = e.target && e.target.closest ? e.target.closest('.review-search') : null;
    if (!input) return;
    setReviewSearchQuery(input.value);
    render();
  });

  document.addEventListener('change', function (e) {
    var fileInput = e.target && e.target.id === 'template-image-file' ? e.target : null;
    if (fileInput && fileInput.files && fileInput.files[0] && templateDraft) {
      recognizeTemplateImage(fileInput.files[0]);
    }
    if (fileInput) fileInput.value = '';
  });

  document.addEventListener('paste', function (e) {
    if (!templateDraft) return;
    var cd = e.clipboardData;
    if (!cd || !cd.items) return;
    var items = cd.items;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item && item.kind === 'file' && typeof item.type === 'string' && item.type.indexOf('image/') === 0) {
        var file = item.getAsFile ? item.getAsFile() : null;
        if (file) {
          recognizeTemplateImage(file);
          if (e.preventDefault) e.preventDefault();
          return;
        }
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (e.target && e.target.id === 'welcome-name') {
      var btn = $('[data-act="welcome-start"]');
      if (btn) btn.click();
    } else if (e.target && e.target.id === 'edit-name-input') {
      var btn2 = $('[data-act="save-name"]');
      if (btn2) btn2.click();
    }
  });

  /* ---------------- 启动 ---------------- */

  function boot() {
    renderTabbar();
    /* 先绑定 SW 更新监听（可能同步置 pendingUpdate，底部「发现新版本」条）；
     * 版本说明弹窗改在 bootAfterSync（云端同步完成）后再弹，避免与
     * 「已从云端恢复」toast、底部更新条叠加 */
    setupSWUpdate();
    /* 启动保险：已登录时打开即先拉云端最新存档，完成或超时（5 秒）后再进首屏；
       失败 / 超时静默回退本地，不阻塞启动。 */
    if (typeof CloudSync === 'undefined' || !CloudSync.status().loggedIn) {
      bootAfterSync();
      return;
    }
    bootSyncPending = true;
    var appEl = $('#app');
    if (appEl) {
      appEl.innerHTML = '<div class="screen"><div class="topbar"><div class="topbar-title">正在同步云端…</div></div></div>';
    }
    /* 超时（5 秒）先进入首屏，不阻塞启动；晚到的拉取结果静默采纳，
     * 不弹「已从云端恢复」，避免与随后弹出的版本更新弹窗叠加 */
    var settled = false;
    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      bootSyncPending = false;
      bootAfterSync();
    }
    var timer = setTimeout(function () {
      CloudSync.silencePullToast();
      finish();
    }, 5000);
    CloudSync.pull().then(finish, finish);
  }

  function bootAfterSync() {
    /* 云端同步已结束（采纳提示已出），此时再弹版本说明，两者不叠加 */
    announceNewVersion();
    if (!state.name) {
      go('welcome');
      return;
    }

    var last = state.last || {};
    if (last.screen === 'play' && last.levelId && last.session && isPracticeUnlocked(last.levelId)) {
      var lv = LEVEL_MAP[last.levelId];
      if (lv && (last.session.moves || 0) < (lv.maxMoves || 1)) {
        startLevel(last.levelId, last.session);
        return;
      }
    }
    if (last.screen === 'lesson' && last.lessonId && LESSON_MAP[last.lessonId]) {
      go('lesson', { lessonId: last.lessonId, step: last.step || 0 });
      return;
    }
    go('home');
  }

  window.render = render;
  window.startLevel = startLevel;
  window.completeLesson = completeLesson;
  /* game.js 运行期经全局调用（跨模块解耦，阶段 4 经典 UI 迁移后归 home-ui.js / classic-ui.js） */
  window.classicSettle = classicSettle;
  window.renderClassicBoard = renderClassicBoard;
  window.renderClassicCoach = renderClassicCoach;
  Object.defineProperty(window, 'liveGameBeforeReview', {
    configurable: true,
    get: function () { return liveGameBeforeReview; },
    set: function (v) { liveGameBeforeReview = v; }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  window.render = render;
})();

