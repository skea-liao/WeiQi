(function () {
  'use strict';

  var STORAGE_KEY = 'weiqi-first-step:v1';
  var APP_VERSION = '3.3.0';
  var BLACK = 1, WHITE = 2;

  var ICONS = {
    back: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    home: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5v8.2c0 .7-.6 1.3-1.3 1.3H5.3c-.7 0-1.3-.6-1.3-1.3z"/><path d="M9.5 20v-5.5h5V20"/></svg>',
    book: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5C4.7 19 4 18.3 4 17.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5-.7 1.5-1.5z"/></svg>',
    board: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9 3.8v16.4M15 3.8v16.4M3.8 9h16.4M3.8 15h16.4"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>',
    path: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="6" r="2.4"/><path d="M7.5 16.2c1.6-1.6 1.4-3.4 3.2-4.6 1.8-1.2 3.5-.3 4.6-2.1"/></svg>',
    review: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19"/><path d="M8 7h7M8 10.5h5"/></svg>',
    user: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.8-3.4 3.8-5.4 7.2-5.4s6.4 2 7.2 5.4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="10" rx="2.4"/><path d="M8.2 10V7.6a3.8 3.8 0 0 1 7.6 0V10"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 18h5M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2h5c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4.5h-4.5"/></svg>'
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  /* ---------------- 数据与路径 ---------------- */

  var LESSON_MAP = {};
  LESSONS.forEach(function (l) { LESSON_MAP[l.id] = l; });

  var PATH = [];
  var PRACTICE_IDS = [];
  CHAPTERS.forEach(function (ch) {
    ch.units.forEach(function (u) {
      u.teach.forEach(function (id) { PATH.push({ kind: 'teach', id: id, chapter: ch.id }); });
      u.practice.forEach(function (id) {
        PATH.push({ kind: 'practice', id: id, chapter: ch.id });
        PRACTICE_IDS.push(id);
      });
    });
  });

  var LEGACY_LEVEL_MAP = {
    '1': 'p-capture-one', '2': 'p-edge-two', '3': 'p-escape', '4': 'p-capture-two',
    '5': 'p-connect', '6': 'p-cut', '7': 'p-suicide-trap', '8': 'p-corner-capture',
    '9': 'p-edge-three', '10': 'p-two-groups', '11': 'p-rescue', '12': 'p-hunt-three'
  };
  var LEGACY_LESSON_MAP = {
    basics: 't-board', qi: 't-qi', capture: 't-capture', escape: 't-escape',
    connect: 't-connect', suicide: 't-suicide', corner: 't-corner', territory: 't-count'
  };

  /* ---------------- 状态与存储（含旧版迁移） ---------------- */

  function defaultState() {
    return {
      v: 2,
      name: '',
      createdAt: Date.now(),
      lessons: {},
      levels: {},
      stats: { moves: 0, captures: 0 },
      weakness: {},
      mistakes: [],
      last: { screen: 'home' }
    };
  }

  function normalizeLevelRecord(rec) {
    if (!rec || typeof rec !== 'object') return { passed: false, stars: 0, bestMoves: 99 };
    return {
      passed: !!rec.passed,
      stars: rec.stars || 0,
      bestMoves: rec.bestMoves || 99,
      at: rec.at || Date.now()
    };
  }

  var state = loadState();

  /* obj 可缺省（读 localStorage）；导入存档时直接传入待归一化的对象 */
  function loadState(obj) {
    try {
      if (obj === undefined) obj = Store.read(STORAGE_KEY, null);
      if (!obj || typeof obj !== 'object') return defaultState();

      var out = defaultState();
      out.name = typeof obj.name === 'string' ? obj.name : '';
      out.createdAt = obj.createdAt || Date.now();
      out.stats = {
        moves: obj.stats && typeof obj.stats.moves === 'number' ? obj.stats.moves : 0,
        captures: obj.stats && typeof obj.stats.captures === 'number' ? obj.stats.captures : 0
      };
      out.weakness = obj.weakness && typeof obj.weakness === 'object' && !Array.isArray(obj.weakness) ? obj.weakness : {};
      out.mistakes = Array.isArray(obj.mistakes)
        ? obj.mistakes.filter(function (m) { return m && typeof m === 'object'; }).slice(0, 100)
        : [];

      var lessons = {};
      var srcLessons = obj.lessons && typeof obj.lessons === 'object' ? obj.lessons : {};
      Object.keys(srcLessons).forEach(function (k) {
        var id = LEGACY_LESSON_MAP[k] || k;
        if (LESSON_MAP[id] && srcLessons[k]) lessons[id] = true;
      });
      out.lessons = lessons;

      var levels = {};
      var srcLevels = obj.levels && typeof obj.levels === 'object' ? obj.levels : {};
      Object.keys(srcLevels).forEach(function (k) {
        var id = LEGACY_LEVEL_MAP[k] || k;
        if (LEVEL_MAP[id]) levels[id] = normalizeLevelRecord(srcLevels[k]);
      });
      var anyPassed = Object.keys(levels).some(function (k) { return levels[k].passed; });
      var addedPlace = false;
      if (anyPassed && !(levels['p-place'] && levels['p-place'].passed)) {
        levels['p-place'] = { passed: true, stars: 3, bestMoves: 1, at: Date.now() };
        addedPlace = true;
      }
      out.levels = levels;

      var last = obj.last && typeof obj.last === 'object' ? obj.last : null;
      var migrated = obj.v !== 2 || addedPlace;
      if (last) {
        if ((last.screen === 'play' || last.screen === 'levels') && last.levelId) {
          var lid = LEGACY_LEVEL_MAP[String(last.levelId)] || last.levelId;
          if (LEVEL_MAP[lid] && LevelUnlockedIn(out, lid)) {
            if (last.session && typeof last.session.board === 'string' && last.screen === 'play') {
              var sm = typeof last.session.moves === 'number' && last.session.moves > 0
                ? Math.floor(last.session.moves) : 0;
              out.last = { screen: 'play', levelId: lid, session: { board: last.session.board, moves: sm } };
            } else {
              out.last = { screen: 'levels' };
            }
          }
        } else if (last.screen === 'lesson' && last.lessonId) {
          var lessonId = LEGACY_LESSON_MAP[last.lessonId] || last.lessonId;
          if (LESSON_MAP[lessonId]) {
            out.last = { screen: 'lesson', lessonId: lessonId, step: last.step || 0 };
          }
        }
      }
      if (out.last.screen === 'levels') out.last = { screen: 'path' };
      if (out.last.screen === 'lessons') out.last = { screen: 'path' };

      if (migrated) Store.write(STORAGE_KEY, out);
      return out;
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    Store.write(STORAGE_KEY, state);
    /* 云同步：本地每次保存后防抖静默推送（未登录或模块缺失时静默跳过） */
    if (typeof CloudSync !== 'undefined') CloudSync.schedulePush();
  }

  /* ---------------- 对局模式（独立存储，不改动学习进度） ---------------- */

  var GAME_KEY = 'weiqi-game:v1';
  /* 复盘记录回收站：纯设备本地删除状态，不纳入云同步（避免跨设备恢复冲突） */
  var TRASH_KEY = 'weiqi-review-trash';
  var GAME_SIZES = [5, 7, 9, 13, 19];
  var GAME_LEVELS = [
    { id: 'beginner', name: '入门', desc: '刚学棋，偶尔漏招' },
    { id: 'novice', name: '初级', desc: '会吃子，会自救' },
    { id: 'intermediate', name: '中级', desc: '战术清楚，少漏招' },
    { id: 'advanced', name: '高级', desc: '会算一步，少犯错' },
    { id: 'master', name: '挑战', desc: '对抗搜全开，大场全开' }
  ];
  /* 旧档 → 新档（读取时归一，不迁移不回写存档） */
  var LEGACY_LEVEL = { easy: 'beginner', normal: 'novice', hard: 'advanced' };
  function normalizeLevel(diff) {
    if (GAME_LEVELS.some(function (l) { return l.id === diff; })) return diff;
    return LEGACY_LEVEL[diff] || 'intermediate';
  }

  function defaultGameStore() {
    return {
      v: 1,
      settings: {
        size: 5, difficulty: 'beginner', coachMode: 'auto',
        coachStrict: false, coachAutoReview: false
      },
      records: [], routes: [], notes: [], current: null
    };
  }

  /* 生成一局棋的稳定身份，用于把复盘记录绑到具体某一局上 */
  function newGid() {
    return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* 清洗复盘记录：只保留合法字段，封顶 200 条（超出丢最旧） */
  function sanitizeNotes(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (!n || typeof n !== 'object') continue;
      var text = typeof n.text === 'string' ? n.text.slice(0, 500) : '';
      if (!text) continue;
      out.push({
        id: typeof n.id === 'string' && n.id ? n.id : ('n' + i),
        gameId: typeof n.gameId === 'string' ? n.gameId : '',
        kind: n.kind === 'move' ? 'move' : 'game',
        moveNo: (typeof n.moveNo === 'number' && n.moveNo > 0) ? n.moveNo : 0,
        text: text,
        at: typeof n.at === 'number' ? n.at : Date.now()
      });
    }
    return out.slice(-200);
  }

  /* 清洗历史存档里的非法着手：非数组元素一律视为停一手，避免重建时把脏数据当坐标 */
  function sanitizeMove(m) {
    if (!Array.isArray(m)) return null;
    var x = m[0], y = m[1];
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    if (x < 0 || y < 0 || x > 36 || y > 36) return null;
    return [x, y];
  }

  /* 清洗摆子列表 [color, x, y]，返回合法子数组（或 null） */
  function cleanStones(list) {
    var stones = [];
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!Array.isArray(s) || s.length < 3) continue;
      var color = s[0], x = s[1], y = s[2];
      if (color !== BLACK && color !== WHITE) continue;
      if (typeof x !== 'number' || typeof y !== 'number') continue;
      if (x < 1 || y < 1 || x > 36 || y > 36) continue;
      stones.push([color, x, y]);
    }
    return stones;
  }

  /* 对局存档里的 setup：对象 { stones: [...] }（与 baseBoardFromGame 一致） */
  function sanitizeSetupObj(setup) {
    if (!setup || typeof setup !== 'object' || !Array.isArray(setup.stones)) return null;
    var stones = cleanStones(setup.stones);
    return stones && stones.length ? { stones: stones } : null;
  }

  /* 经典标识：{ id, setup }，setup 为原始摆子数组 */
  function sanitizeClassic(c) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !Array.isArray(c.setup)) return null;
    var stones = cleanStones(c.setup);
    if (!stones || !stones.length) return null;
    return { id: c.id, setup: stones };
  }

  /* 路线记录：最多 50 条，超出丢最旧 */
  function sanitizeRoutes(routes) {
    if (!Array.isArray(routes)) return [];
    /* Classic 可能未加载（脚本未全部就绪/缓存错位）：退化为不校验目标状态，绝不让路线清洗抛错 */
    var goalStates = (typeof Classic !== 'undefined' && Classic && Array.isArray(Classic.GOAL_STATES))
      ? Classic.GOAL_STATES : [];
    var out = [];
    for (var i = 0; i < routes.length && out.length < 50; i++) {
      var r = routes[i];
      if (!r || typeof r !== 'object') continue;
      var stones = cleanStones(r.setup);
      if (!stones || !stones.length) continue;
      var moves = [];
      if (Array.isArray(r.moves)) {
        for (var j = 0; j < r.moves.length; j++) {
          /* 保留 pass 的 null 占位，避免重放时落子颜色与手数错位 */
          moves.push(sanitizeMove(r.moves[j]));
        }
      }
      var res = r.result && typeof r.result === 'object' ? r.result : null;
      /* 新字段可选，旧档无则归一化为默认值（null / 'unknown'） */
      var goalType = res && typeof res.goal === 'object' ? res.goal : null;
      out.push({
        gid: typeof r.gid === 'string' && r.gid ? r.gid : ('g' + (r.at || Date.now())),
        classicId: typeof r.classicId === 'string' ? r.classicId : '',
        size: typeof r.size === 'number' && r.size > 0 ? r.size : 13,
        setup: stones,
        moves: moves,
        result: {
          outcome: res && (res.outcome === 'win' || res.outcome === 'loss' || res.outcome === 'draw') ? res.outcome : 'draw',
          reason: res && typeof res.reason === 'string' ? res.reason : 'score',
          endKind: res && typeof res.endKind === 'string' ? res.endKind : 'pass',
          moveCount: typeof res.moveCount === 'number' ? res.moveCount : moves.length,
          goal: goalType ? {
            type: typeof goalType.type === 'string' ? goalType.type : 'unknown',
            state: typeof goalType.state === 'string' && goalStates.indexOf(goalType.state) >= 0
              ? goalType.state : 'unknown',
            title: typeof goalType.title === 'string' ? goalType.title : ''
          } : { type: 'unknown', state: 'unknown', title: '' },
          goalAt: typeof res.goalAt === 'number' ? res.goalAt : null,
          difficulty: normalizeLevel(typeof res.difficulty === 'string' ? res.difficulty
            : (typeof r.difficulty === 'string' ? r.difficulty : 'intermediate')),
          /* typeof null === 'object'：score 为 null（未数子的经典路线）时必须先判空，
             否则读取 null.black 抛异常，曾被 loadGameStore 整包吞掉、清空全部对局记录 */
          score: res && res.score && typeof res.score === 'object' ? {
            black: typeof res.score.black === 'number' ? res.score.black : 0,
            white: typeof res.score.white === 'number' ? res.score.white : 0
          } : null
        },
        at: typeof r.at === 'number' ? r.at : 0
      });
    }
    return out.slice(-50);
  }

  function sanitizeCurrent(cur) {
    if (!cur || typeof cur !== 'object' || !Array.isArray(cur.moves)) return null;
    if (GAME_SIZES.indexOf(cur.size) < 0) return null;
    if (cur.moves.length > 800) return null;
    var moves = [];
    for (var i = 0; i < cur.moves.length; i++) moves.push(sanitizeMove(cur.moves[i]));
    return {
      size: cur.size,
      difficulty: normalizeLevel(typeof cur.difficulty === 'string' ? cur.difficulty : 'intermediate'),
      moves: moves,
      setup: sanitizeSetupObj(cur.setup),
      classic: sanitizeClassic(cur.classic),
      gid: typeof cur.gid === 'string' && cur.gid ? cur.gid : newGid()
    };
  }

  /* 单字段清洗隔离：某字段清洗抛错只丢该字段（事故：路线清洗异常曾整包回退，连对局记录一起清空） */
  function safeField(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }

  /* v3.0：普通记录只有具备非空 line 才能逐手复盘。
     line 中的 null 是停一手的合法占位，不能据此删除整条记录。 */
  function hasReviewableLine(rec) {
    return !!(rec && Array.isArray(rec.line) && rec.line.length > 0);
  }

  function countUnreviewableRecords(records) {
    if (!Array.isArray(records)) return 0;
    return records.filter(function (r) {
      return r && typeof r === 'object' && !hasReviewableLine(r);
    }).length;
  }

  /* 最近一次 loadGameStore 因 dropUnreviewable 实际移除的记录数（仅内存状态） */
  var lastLoadDroppedUnreviewable = 0;

  /* obj 可缺省（读 localStorage）；导入存档时直接传入待清洗的对象。
     options.dropUnreviewable=true 用于导入/云端采纳，本地启动默认保留到首次进入复盘询问。 */
  function loadGameStore(obj, options) {
    lastLoadDroppedUnreviewable = 0;
    try {
      if (obj === undefined) obj = Store.read(GAME_KEY, null);
      if (!obj || typeof obj !== 'object') return defaultGameStore();
      var out = defaultGameStore();
      var st = obj.settings && typeof obj.settings === 'object' ? obj.settings : {};
      out.settings.size = GAME_SIZES.indexOf(st.size) >= 0 ? st.size : 5;
      out.settings.difficulty = normalizeLevel(typeof st.difficulty === 'string' ? st.difficulty : 'intermediate');
      out.settings.coachMode = st.coachMode === 'manual' ? 'manual' : 'auto';
      out.settings.coachStrict = st.coachStrict === true;
      out.settings.coachAutoReview = st.coachAutoReview === true;
      /* 分字段容错：任一字段清洗失败只丢该字段，绝不清空其它字段 */
      out.records = safeField(function () {
        var validObjects = Array.isArray(obj.records)
          ? obj.records.filter(function (r) { return r && typeof r === 'object'; }) : [];
        var candidates = options && options.dropUnreviewable
          ? validObjects.filter(hasReviewableLine) : validObjects;
        lastLoadDroppedUnreviewable = Math.max(0, validObjects.length - candidates.length);
        return candidates.slice(0, 50)
          .map(function (r, i) {
            var copy = {};
            for (var k in r) {
              if (Object.prototype.hasOwnProperty.call(r, k)) copy[k] = r[k];
            }
            if (typeof copy.gid !== 'string' || !copy.gid) {
              copy.gid = 'g' + (typeof copy.at === 'number' ? copy.at : ('idx' + i));
            }
            return copy;
          });
      }, []);
      out.routes = safeField(function () { return sanitizeRoutes(obj.routes); }, []);
      out.notes = safeField(function () { return sanitizeNotes(obj.notes); }, []);
      out.current = safeField(function () { return sanitizeCurrent(obj.current); }, null);
      /* 发现脏数据时顺手回写归一化结果，避免每次启动都带着坏档运行 */
      if (JSON.stringify(out) !== JSON.stringify(obj)) Store.write(GAME_KEY, out);
      return out;
    } catch (e) {
      return defaultGameStore();
    }
  }

  function saveGameStore() {
    Store.write(GAME_KEY, gameStore);
    /* 云同步：对局记录 / 复盘笔记保存同样防抖静默推送（与 saveState 同口径） */
    if (typeof CloudSync !== 'undefined') CloudSync.schedulePush();
  }

  /* ---------------- 复盘笔记：整盘 / 单手，可反复多条 ---------------- */

  function notesForGame(gid) {
    if (!gid) return [];
    return gameStore.notes.filter(function (n) { return n.gameId === gid; });
  }

  function noteCountForGame(gid) {
    return notesForGame(gid).length;
  }

  function addReviewNote(gid, kind, moveNo, text) {
    text = String(text == null ? '' : text).trim().slice(0, 500);
    if (!gid || !text) return null;
    var note = {
      id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      gameId: gid,
      kind: kind === 'move' ? 'move' : 'game',
      moveNo: kind === 'move' ? (moveNo || 0) : 0,
      text: text,
      at: Date.now()
    };
    gameStore.notes.push(note);
    gameStore.notes = gameStore.notes.slice(-200);
    saveGameStore();
    return note;
  }

  function deleteReviewNote(id) {
    var before = gameStore.notes.length;
    gameStore.notes = gameStore.notes.filter(function (n) { return n.id !== id; });
    if (gameStore.notes.length !== before) saveGameStore();
  }

  /* ---------------- 复盘记录编辑 ---------------- */

  function findReviewNote(id) {
    for (var i = 0; i < gameStore.notes.length; i++) {
      if (gameStore.notes[i].id === id) return gameStore.notes[i];
    }
    return null;
  }

  /* 编辑一条复盘记录：只改正文，保留手数归属与时间戳 */
  function editReviewNote(id, text) {
    text = String(text == null ? '' : text).trim().slice(0, 500);
    var n = findReviewNote(id);
    if (!n || !n.text) return false;
    n.text = text;
    saveGameStore();
    return true;
  }

  /* ---------------- 复盘记录回收站（纯本地） ---------------- */

  function getReviewTrash() {
    var raw = Store.read(TRASH_KEY, null);
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
  }

  function saveReviewTrash(trash) {
    if (!trash || typeof trash !== 'object') trash = {};
    if (typeof trash.ids !== 'object' || trash.ids === null || Array.isArray(trash.ids)) trash.ids = {};
    if (typeof trash.list !== 'object' || trash.list === null) trash.list = {};
    Store.write(TRASH_KEY, trash);
  }

  function putReviewNoteInTrash(note) {
    var trash = getReviewTrash() || {};
    if (typeof trash.ids !== 'object' || trash.ids === null || Array.isArray(trash.ids)) trash.ids = {};
    if (typeof trash.list !== 'object' || trash.list === null) trash.list = {};
    trash.ids[note.id] = true;
    trash.list[note.id] = JSON.parse(JSON.stringify(note));
    saveReviewTrash(trash);
  }

  function reviewNoteIdsInTrash() {
    var trash = getReviewTrash();
    var ids = [];
    if (trash && typeof trash.ids === 'object' && !Array.isArray(trash.ids)) {
      Object.keys(trash.ids).forEach(function (k) { if (trash.ids[k]) ids.push(k); });
    }
    return ids;
  }

  function restoreReviewNote(note) {
    if (!note || !note.id) return false;
    gameStore.notes.push({
      id: note.id,
      gameId: note.gameId,
      kind: note.kind === 'move' ? 'move' : 'game',
      moveNo: note.moveNo,
      text: note.text,
      at: note.at
    });
    gameStore.notes = gameStore.notes.slice(-200);
    var trash = getReviewTrash();
    if (trash && trash.ids) delete trash.ids[note.id];
    if (trash && trash.list) delete trash.list[note.id];
    saveReviewTrash(trash);
    saveGameStore();
    return true;
  }

  function deleteReviewNoteFromTrash(id) {
    var trash = getReviewTrash();
    if (!trash || typeof trash.ids !== 'object' || !trash.ids[id]) return false;
    delete trash.ids[id];
    delete trash.list[id];
    saveReviewTrash(trash);
    return true;
  }

  /* 回收站弹窗：列出被删记录，可恢复、彻底删除 */
  function showReviewTrashDialog() {
    var trash = getReviewTrash() || {};
    var ids = reviewNoteIdsInTrash();
    var rows = ids.map(function (id) {
      var n = trash.list && trash.list[id];
      if (!n) return '';
      var label = n.kind === 'move' ? ('第 ' + n.moveNo + ' 手') : '整盘';
      return '<div class="trash-row">' +
        '<div class="trash-row-main">' +
        '<span class="rv-note-tag' + (n.kind === 'move' ? ' move' : '') + '">' + label + '</span>' +
        '<span class="trash-row-text">' + esc(n.text) + '</span>' +
        '<time>' + fmtDateTime(n.at) + '</time>' +
        '</div>' +
        '<div class="trash-row-actions">' +
        '<button class="btn ghost" data-act="review-trash-restore" data-id="' + esc(id) + '">恢复</button>' +
        '<button class="btn danger" data-act="review-trash-purge" data-id="' + esc(id) + '">彻底删除</button>' +
        '</div>' +
        '</div>';
    }).join('');
    showDialog(
      '<div class="sheet">' +
      '<h2>回收站</h2>' +
      '<p>回收站内的记录仅保存在本机，不会被同步。</p>' +
      '<div class="trash-list">' + rows + '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn ghost block" data-act="review-trash-close">关闭</button>' +
      '</div>' +
      '</div>'
    );
  }

  /* 编辑一条复盘记录：预填现有正文，保存即写回 */
  function openReviewNoteEditDialog(id) {
    var note = findReviewNote(id);
    if (!note) { toast('这条记录已不存在'); return; }
    showDialog(
      '<div class="sheet">' +
      '<h2>编辑记录</h2>' +
      '<p>修改这条记录的正文，保存后生效。</p>' +
      '<div style="margin-top:14px">' +
      '<textarea id="review-note-edit-input" class="note-textarea" maxlength="500" rows="4"></textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="review-note-edit-save" data-id="' + esc(id) + '">保存修改</button>' +
      '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
      '</div>' +
      '</div>',
      'overlay-clear'
    );
    var ta = $('#review-note-edit-input');
    if (ta) {
      ta.value = note.text;
      ta.focus();
      if (ta.setSelectionRange) ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }

  /* 写记录弹层：kind=game 整盘；kind=move 当前手 */
  function openReviewNoteDialog(kind) {
    if (!reviewState.active || !reviewState.gid) { toast('这局还不能记笔记'); return; }
    var moveNo = kind === 'move' ? (reviewState.index + 1) : 0;
    if (kind === 'move' && !reviewState.timeline.length) { toast('还没有可记录的一手'); return; }
    var title = kind === 'move' ? '记第 ' + moveNo + ' 手' : '记整盘';
    showDialog(
      '<div class="sheet">' +
      '<h2>' + title + '</h2>' +
      '<p>' + (kind === 'move' ? '写下这一手的想法，保存后还能继续追加。' : '写下对整盘棋的总结，保存后还能继续追加。') + '</p>' +
      '<div style="margin-top:14px">' +
      '<textarea id="review-note-input" class="note-textarea" maxlength="500" rows="4" placeholder="例如：这手太急了，应该先补强自己的棋…"></textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="review-note-save" data-kind="' + kind + '" data-move="' + moveNo + '">保存记录</button>' +
      '<button class="btn ghost block" data-act="review-note-cancel">取消</button>' +
      '</div>' +
      '</div>',
      'overlay-clear'
    );
    var ta = $('#review-note-input');
    if (ta) ta.focus();
  }

  var gameStore = loadGameStore();
  var game = restoreGame(gameStore.current);
  var aiTimer = null;
  var aiToken = 0;

  /* v3.0 有效棋盘数据：无 line 的普通记录不算，但路线和笔记始终受保护。
     入参为 Store.buildExport 形状（{ game }），供 CloudSync 内容守卫复用。 */
  function saveHasReviewData(save) {
    var g = (save && save.game) || {};
    return !!(
      (Array.isArray(g.records) && g.records.some(hasReviewableLine)) ||
      (Array.isArray(g.routes) && g.routes.length) ||
      (Array.isArray(g.notes) && g.notes.length)
    );
  }

  function localSaveIsEmpty() {
    return !Object.keys(state.lessons).length && !Object.keys(state.levels).length &&
      !(state.stats && state.stats.moves) && !state.mistakes.length &&
      !gameStore.records.length && !gameStore.routes.length && !gameStore.notes.length &&
      !gameStore.current;
  }

  /* 清理确实移除过记录、且整个本地存档为空时，给云同步一次推送例外。
     必须在 saveState/saveGameStore 安排防抖推送之前调用。 */
  function armEmptyPushAfterCleanup(removedCount) {
    if (removedCount > 0 && localSaveIsEmpty() && typeof CloudSync !== 'undefined' &&
        CloudSync.armEmptyPushOnce) {
      CloudSync.armEmptyPushOnce();
    }
  }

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
  function baseBoardFromGame(g) {
    var board = Go.createBoard(g.size);
    var setup = g.setup;
    if (setup && Array.isArray(setup.stones) && setup.stones.length) {
      for (var i = 0; i < setup.stones.length; i++) {
        var s = setup.stones[i];
        if (!Array.isArray(s) || s.length < 3) continue;
        var color = s[0], x = s[1], y = s[2];
        if (color !== BLACK && color !== WHITE) continue;
        if (x < 1 || y < 1 || x > g.size || y > g.size) continue;
        board[y - 1][x - 1] = color;
      }
    }
    return board;
  }

  function rebuildGame(g) {
    var board = baseBoardFromGame(g);
    var caps = { b: 0, w: 0 }, ko = null, last = null;
    for (var i = 0; i < g.moves.length; i++) {
      var m = g.moves[i];
      var color = i % 2 === 0 ? BLACK : WHITE;
      if (!m) { ko = null; continue; }
      var r = Go.play(board, m[0], m[1], color, { koPoint: ko });
      if (r.ok) {
        board = r.board;
        caps[color === BLACK ? 'b' : 'w'] += r.captured.length;
        ko = r.ko || null;
        last = [m[0], m[1]];
      } else {
        ko = null;
      }
    }
    g.board = board;
    g.captures = caps;
    g.koPoint = ko;
    g.lastMove = last;
    g.turn = g.moves.length % 2 === 0 ? BLACK : WHITE;
    /* 从末尾连续 pass（null 占位）重建 passStreak，保证刷新后不会重复触发双方停手结算 */
    var ps = 0;
    for (var k = g.moves.length - 1; k >= 0; k--) {
      if (g.moves[k]) break;
      ps++;
    }
    g.passStreak = ps;
  }

  /* 取第 viewNo 手对应的回看局面（不改动 game 本体）：
     非「刻意回看历史」（stuck=false）时一律跟随当前手，避免落子后 viewNo 滞后被误判；
     stuck=true 且 viewNo < 当前手数时，从起始盘重放前 viewNo 手，此时落子被禁用（historical=true）。 */
  function gameViewAt(viewNo) {
    if (!game) return null;
    var total = game.moves.length;
    var stuck = coachState && coachState.stuck;
    var n = (stuck && viewNo != null) ? Math.max(0, Math.min(viewNo, total)) : total;
    if (n >= total) {
      return {
        board: game.board, lastMove: game.lastMove, captures: game.captures,
        turn: game.turn, viewNo: total, historical: false
      };
    }
    var board = baseBoardFromGame(game);
    var ko = null, last = null;
    var caps = { b: 0, w: 0 };
    for (var i = 0; i < n; i++) {
      var m = game.moves[i];
      if (!m) { ko = null; continue; }
      var color = i % 2 === 0 ? BLACK : WHITE;
      var r = Go.play(board, m[0], m[1], color, { koPoint: ko });
      if (r.ok) {
        board = r.board;
        caps[color === BLACK ? 'b' : 'w'] += r.captured.length;
        ko = r.ko || null;
        last = [m[0], m[1]];
      } else {
        ko = null;
      }
    }
    return {
      board: board, lastMove: last, captures: caps,
      turn: n % 2 === 0 ? BLACK : WHITE, viewNo: n, historical: true
    };
  }

  function restoreGame(cur) {
    if (!cur || !Array.isArray(cur.moves) || GAME_SIZES.indexOf(cur.size) < 0) return null;
    if (cur.over) return null;
    var g = {
      size: cur.size,
      difficulty: cur.difficulty || 'beginner',
      setup: cur.setup || null,
      classic: cur.classic || null,
      gid: cur.gid || newGid(),
      moves: cur.moves.slice(),
      board: null,
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: false,
      thinking: false,
      passStreak: 0,
      deadSet: {}
    };
    rebuildGame(g);
    /* 经典对局：凭存档里的 classic.id 找回题目定义（anchor/目标等） */
    if (g.classic && typeof Classic !== 'undefined') {
      g.classicGame = Classic.getById(g.classic.id) || null;
    }
    /* 经典对局续盘：重放 moves 重建目标状态机（开局 initGoal + 逐手 updateGoal），
       用独立棋盘重放，不污染 rebuildGame 已算好的 g.board */
    if (g.classicGame && typeof Classic !== 'undefined' && g.classicGame.objective) {
      var goalBoard = baseBoardFromGame(g);
      var goalKo = null;
      g.goalState = Classic.initGoal(g.classicGame.objective, goalBoard);
      for (var gi = 0; gi < g.moves.length; gi++) {
        var gm = g.moves[gi];
        if (!gm) { goalKo = null; continue; }
        var gr = Go.play(goalBoard, gm[0], gm[1], gi % 2 === 0 ? BLACK : WHITE, { koPoint: goalKo });
        if (gr.ok) { goalBoard = gr.board; goalKo = gr.ko || null; }
        Classic.updateGoal(goalBoard, g.goalState);
      }
    }
    return g;
  }

  function persistGame() {
    if (!game || game.over) {
      gameStore.current = null;
    } else {
      gameStore.current = {
        size: game.size,
        difficulty: game.difficulty,
        setup: game.setup || null,
        classic: game.classic || null,
        moves: game.moves,
        gid: game.gid || newGid()
      };
    }
    saveGameStore();
  }

  function cancelAI() {
    aiToken += 1;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    if (game) game.thinking = false;
  }

  /* ---------------- 进度计算 ---------------- */

  function lessonDone(id) { return !!state.lessons[id]; }
  function levelDone(id) { var r = state.levels[id]; return !!(r && r.passed); }

  /* 已连续通过到第几关：用于顺序解锁，避免旧版映射到后段关卡时把整条路都解开 */
  function frontierPracticeIndex(st) {
    var s = st || state;
    var last = -1;
    for (var i = 0; i < PRACTICE_IDS.length; i++) {
      var r = s.levels[PRACTICE_IDS[i]];
      if (r && r.passed) last = i;
      else break;
    }
    return last;
  }

  function LevelUnlockedIn(st, id) {
    var idx = PRACTICE_IDS.indexOf(id);
    if (idx < 0) return false;
    var rec = st.levels[id];
    if (rec && rec.passed) return true;
    return idx <= frontierPracticeIndex(st) + 1;
  }

  function isPracticeUnlocked(id) { return LevelUnlockedIn(state, id); }

  function lessonsDoneCount() {
    var n = 0;
    LESSONS.forEach(function (l) { if (state.lessons[l.id]) n++; });
    return n;
  }

  function levelsDoneCount() {
    var n = 0;
    LEVELS.forEach(function (l) { if (levelDone(l.id)) n++; });
    return n;
  }

  function totalStars() {
    var n = 0;
    LEVELS.forEach(function (l) {
      var r = state.levels[l.id];
      if (r && r.passed) n += r.stars || 1;
    });
    return n;
  }

  function practiceNo(id) { return PRACTICE_IDS.indexOf(id) + 1; }

  function stepIndexOf(kind, id) {
    for (var i = 0; i < PATH.length; i++) {
      if (PATH[i].kind === kind && PATH[i].id === id) return i;
    }
    return -1;
  }

  function nextStepAfter(kind, id) {
    var i = stepIndexOf(kind, id);
    if (i < 0 || i + 1 >= PATH.length) return null;
    return PATH[i + 1];
  }

  /* ---------------- 路由 ---------------- */

  var route = { screen: 'welcome' };
  var playSession = null;
  var treeSession = null;
  var lastRenderedScreen = null;

  /* 首页动态棋谚：进入首页即换，避免与上一次相同（进入即换，不设定时）。 */
  var homeProverb = null;
  var homeProverbIdx = -1;
  /* 首页「七章进阶路」手风琴展开状态：key=章节索引，默认全收起。 */
  var homeAccordion = {};

  /* 经典棋局：列表筛选 + 教练形势条模式 + 路线回放返回目标 */
  var classicFilter = { size: 'all', category: 'all' };
  var classicCoachMode = 'light';
  /* v3.0 复盘来源：review（复盘中心）/ classic（经典结算）/ game（实战当前局） */
  var reviewReturnSource = null;
  var reviewReturnScroll = 0;
  var reviewFilters = defaultReviewFilters();
  var reviewFilterDraft = defaultReviewFilters();
  var reviewFilterOpen = false;
  var reviewPromptShown = false;

  function defaultReviewFilters() {
    return {
      type: 'all', classicId: 'all', size: 'all', result: 'all',
      category: 'all', notes: 'all', time: 'all', sort: 'time-desc'
    };
  }

  var TAB_SCREENS = { home: 1, classic: 1, review: 1, game: 1, me: 1 };

  function go(screen, extra) {
    route = Object.assign({ screen: screen }, extra || {});
    render();
  }

  function markLast(last) {
    state.last = last;
    saveState();
  }

  /* ---------------- 通用 UI ---------------- */

  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2100);
  }

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  function showDialog(html, cls) {
    $('#dialog-root').innerHTML = '<div class="overlay' + (cls ? ' ' + cls : '') + '">' + html + '</div>';
  }

  function closeDialog() {
    $('#dialog-root').innerHTML = '';
    pendingAction = null;
    reviewFilterOpen = false;
  }

  /* 需要丢弃当前尝试的二次确认弹窗：confirmAct 为确认后执行的动作 */
  function showConfirmDiscard(title, text, confirmLabel, confirmAct) {
    pendingAction = confirmAct;
    showDialog(
      '<div class="sheet">' +
      '<h2>' + esc(title) + '</h2>' +
      '<p>' + esc(text) + '</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="classic-confirm-yes">' + esc(confirmLabel) + '</button>' +
      '<button class="btn ghost block" data-act="close-dialog">取消</button>' +
      '</div>' +
      '</div>'
    );
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 对局/尝试的日期时间：显示到小时分钟 */
  function fmtDateTime(ts) {
    var d = new Date(ts || Date.now());
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function progressBar(pct, jade) {
    return '<div class="progress-track"><div class="progress-fill' + (jade ? ' jade' : '') + '" style="width:' + pct + '%"></div></div>';
  }

  /* ---------------- 棋盘渲染 ---------------- */

  /* m：为坐标留出的边距（以路为单位），默认 0 */
  function cellPct(size, factor, m) {
    return (100 / (size + 2 * (m || 0)) * factor).toFixed(4) + '%';
  }
  function posPct(size, i, m) {
    m = m || 0;
    return ((i + 0.5 + m) / (size + 2 * m) * 100).toFixed(4) + '%';
  }

  var COL_LABELS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';

  function gridSVG(size, m) {
    m = m || 0;
    var lo = 0.5 + m, hi = size - 0.5 + m;
    /* viewBox 从 0 起：内容坐标即相对位置，与 posPct 保持一致 */
    var s = '<svg class="grid" viewBox="0 0 ' + (size + 2 * m) + ' ' + (size + 2 * m) + '" preserveAspectRatio="none" aria-hidden="true">';
    for (var i = 0; i < size; i++) {
      var p = i + 0.5 + m;
      s += '<line x1="' + lo + '" y1="' + p + '" x2="' + hi + '" y2="' + p + '" stroke="#4a3724" stroke-width="0.035" stroke-opacity="0.7"/>';
      s += '<line x1="' + p + '" y1="' + lo + '" x2="' + p + '" y2="' + hi + '" stroke="#4a3724" stroke-width="0.035" stroke-opacity="0.7"/>';
    }
    if (m > 0) {
      for (var k = 0; k < size; k++) {
        s += '<text x="' + (k + 0.5 + m) + '" y="' + (m * 0.5) + '" text-anchor="middle" dominant-baseline="central" font-size="0.32" fill="#1c130b" fill-opacity="0.95" font-weight="700">' + COL_LABELS[k] + '</text>';
        s += '<text x="' + (m * 0.5) + '" y="' + (k + 0.5 + m) + '" text-anchor="middle" dominant-baseline="central" font-size="0.32" fill="#1c130b" fill-opacity="0.95" font-weight="700">' + (size - k) + '</text>';
      }
    }
    var hoshi = [];
    if (size === 19) {
      [3, 9, 15].forEach(function (a) {
        [3, 9, 15].forEach(function (b) { hoshi.push([a, b]); });
      });
    } else if (size === 13) {
      [3, 6, 9].forEach(function (a) {
        [3, 6, 9].forEach(function (b) { hoshi.push([a, b]); });
      });
    } else if (size === 9) {
      hoshi = [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]];
    } else if (size === 7) {
      hoshi = [[2, 2], [4, 2], [3, 3], [2, 4], [4, 4]];
    } else if (size === 5) {
      hoshi = [[2, 2]];
    }
    hoshi.forEach(function (p) {
      s += '<circle cx="' + (p[0] + 0.5 + m) + '" cy="' + (p[1] + 0.5 + m) + '" r="0.075" fill="#4a3724" fill-opacity="0.82"/>';
    });
    s += '</svg>';
    return s;
  }

  var MARK_FACTOR = { ring: 0.68, dot: 0.2, num: 0.38, cross: 0.52, letter: 0.52, target: 1.06 };

  function boardHTML(opts) {
    opts = opts || {};
    var size = opts.size || 9;
    var black = opts.black || [];
    var white = opts.white || [];
    var marks = opts.marks || [];
    var targets = opts.targets || [];
    var lastMove = opts.lastMove || null;
    var animate = opts.animate !== false;
    /* 坐标边距：仅在需要时开启（如解树课），m 以路为单位 */
    var cm = (opts.coords === false || opts.mini) ? 0 : 0.42;
    /* 手数编号：键为 "x,y"，渲染在棋子上 */
    var numbers = opts.numbers || {};
    /* 死子高亮：键为 "x,y"，命中则棋子半透明（终局估算用） */
    var dead = opts.dead || {};

    var html = '<div class="board' + (opts.mini ? ' mini' : '') + (opts.fig ? ' fig' : '') + (cm ? ' coords' : '') + '"' +
      (opts.play ? ' data-play="1" data-size="' + size + '" data-margin="' + cm + '"' : '') +
      ' role="img" aria-label="围棋棋盘">' + gridSVG(size, cm);

    function stone(a, cls) {
      var isLast = !!lastMove && a[0] === lastMove[0] && a[1] === lastMove[1];
      var isDead = !!dead[a[0] + ',' + a[1]];
      var num = numbers[a[0] + ',' + a[1]];
      var inner = num ? '<span class="stone-num">' + num + '</span>' : '';
      return '<span class="stone ' + cls + (isLast ? ' last' : ' still') + (num ? ' has-num' : '') + (isDead ? ' dead' : '') + '" style="left:' +
        posPct(size, a[0], cm) + ';top:' + posPct(size, a[1], cm) + ';width:' + cellPct(size, 0.92, cm) + ';height:' + cellPct(size, 0.92, cm) + '">' + inner + '</span>';
    }
    black.forEach(function (p) { html += stone(p, 'b'); });
    white.forEach(function (p) { html += stone(p, 'w'); });

    targets.forEach(function (p) {
      html += '<span class="mark target" style="left:' + posPct(size, p[0], cm) + ';top:' + posPct(size, p[1], cm) +
        ';width:' + cellPct(size, MARK_FACTOR.target, cm) + ';height:' + cellPct(size, MARK_FACTOR.target, cm) + '"></span>';
    });

    marks.forEach(function (m) {
      var kind = m.kind || 'dot';
      var f = MARK_FACTOR[kind] || 0.3;
      var extra = kind === 'ring' && !animate ? ' static' : '';
      html += '<span class="mark ' + kind + extra + '" style="left:' + posPct(size, m.x, cm) + ';top:' + posPct(size, m.y, cm) +
        ';width:' + cellPct(size, f, cm) + ';height:' + cellPct(size, f, cm) + '">' + (m.label || '') + '</span>';
    });

    html += '</div>';
    return html;
  }

  /* ---------------- 欢迎页 ---------------- */

  function viewWelcome() {
    return '' +
      '<div class="screen welcome">' +
      '<div class="brand">' +
      '<div class="brand-logo"></div>' +
      '<div><div class="brand-name">GO · 入门到进阶</div><div class="brand-title">围棋第一步</div></div>' +
      '</div>' +
      '<h1>看懂围棋？<br>先下<em>第一手</em>。</h1>' +
      '<p class="welcome-lead">讲一个知识点，马上在棋盘上练一手。从吃子一路学到征子、打劫、双活、官子，手机打开即玩。</p>' +
      '<div class="feature-list">' +
      '<div class="feature"><div class="feature-ico">' + ICONS.book + '</div><div><b>讲练一体</b><small>每讲完一点，紧接着就是练习</small></div></div>' +
      '<div class="feature"><div class="feature-ico">' + ICONS.board + '</div><div><b>34 个进阶练习</b><small>7 章，从入门到收官，难度递增</small></div></div>' +
      '<div class="feature"><div class="feature-ico">' + ICONS.check + '</div><div><b>进度自动保存</b><small>老用户进度会自动迁移，不会丢</small></div></div>' +
      '</div>' +
      '<div class="name-field">' +
      '<label for="welcome-name">给自己起个名字</label>' +
      '<input id="welcome-name" class="name-input" maxlength="12" placeholder="例如：小棋手" autocomplete="nickname" value="' + esc(state.name) + '">' +
      '</div>' +
      '<button class="btn primary block" data-act="welcome-start">开始学棋</button>' +
      '<p class="welcome-note">无需注册，进度保存在这台手机上</p>' +
      '</div>';
  }

  /* ---------------- 首页 ---------------- */

  function levelIdExists(id) { return !!LEVEL_MAP[id]; }

  /* 从棋谚池随机取一条，避免与上一次相同（进入即换）。 */
  function pickProverb() {
    var pool = (typeof PROVERBS !== 'undefined' && PROVERBS) ? PROVERBS : [];
    if (!pool.length) return null;
    var idx;
    if (pool.length === 1) {
      idx = 0;
    } else {
      do {
        idx = Math.floor(Math.random() * pool.length);
      } while (idx === homeProverbIdx);
    }
    homeProverbIdx = idx;
    return pool[idx];
  }

  /* 章内步骤行（讲解课 + 练习关）：学习路径页与首页「七章进阶路」手风琴共用同一套 markup。 */
  function chapterStepRows(ci) {
    var ch = CHAPTERS[ci];
    var rows = '';
    ch.units.forEach(function (u) {
      u.teach.forEach(function (tid) {
        var lesson = LESSON_MAP[tid];
        if (!lesson) return;
        var done = lessonDone(tid);
        rows += '<button class="path-step teach' + (done ? ' done' : '') + '" data-act="open-lesson" data-id="' + tid + '" data-step="0">' +
          '<span class="step-body"><span class="step-no">讲解</span><b>' + esc(lesson.title) + '</b><small>' + esc(lesson.subtitle) + '</small></span>' +
          (done ? '<span class="step-state done">' + ICONS.check + '</span>' : '<span class="step-state">' + ICONS.book + '</span>') +
          '</button>';
      });
      u.practice.forEach(function (pid) {
        var lv = LEVEL_MAP[pid];
        if (!lv) return;
        var rec = state.levels[pid];
        var done = !!(rec && rec.passed);
        var unlocked = isPracticeUnlocked(pid);
        var isNext = unlocked && !done;
        var cls = 'path-step practice' + (done ? ' done' : '') + (!unlocked ? ' locked' : '') + (isNext ? ' next' : '');
        var right = !unlocked
          ? '<span class="step-state">' + ICONS.lock + '</span>'
          : done ? '<span class="step-state done">' + ICONS.check + '</span>' : '<span class="pill accent">挑战</span>';
        rows += '<button class="' + cls + '" data-act="open-level" data-id="' + pid + '">' +
          '<span class="step-body"><span class="step-no">练习 ' + practiceNo(pid) + ' · ' + esc(lv.tag) + '</span><b>' + esc(lv.title) + '</b><small>' + (unlocked ? esc(lv.goal) : '通过前面的练习后解锁') + '</small></span>' +
          right +
          '</button>';
      });
    });
    return '<div class="step-list">' + rows + '</div>';
  }

  function viewHome() {
    if (!homeProverb) homeProverb = pickProverb();
    var dayNo = Math.max(1, Math.ceil((Date.now() - (state.createdAt || Date.now())) / 86400000));

    var prov = homeProverb ? (homeProverb.t + (homeProverb.d ? '——' + homeProverb.d : '')) : '';

    var chapterRows = CHAPTERS.map(function (ch, ci) {
      var total = 0, done = 0;
      ch.units.forEach(function (u) { u.practice.forEach(function (pid) { total++; if (levelDone(pid)) done++; }); });
      var open = !!homeAccordion[ci];
      return '<div class="chapter-row-wrap">' +
        '<button class="chapter-head home-chapter-head' + (open ? ' open' : '') + '" data-act="home-accordion" data-chapter="' + ci + '">' +
        '<span class="chapter-badge">' + (ci + 1) + '</span>' +
        '<div><b>' + esc(ch.title) + '</b><small>' + esc(ch.subtitle) + '</small></div>' +
        '<span class="chapter-count">' + done + '/' + total + '</span>' +
        '<span class="chapter-arrow">' + (open ? '▾' : '›') + '</span>' +
        '</button>' +
        (open ? chapterStepRows(ci) : '') +
        '</div>';
    }).join('');

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="home-head">' +
      '<div class="avatar">' + esc((state.name || '棋').slice(0, 1)) + '</div>' +
      '<div class="home-hello"><small>第 ' + dayNo + ' 天 · 慢慢来</small><b>你好，' + esc(state.name || '小棋手') + '</b></div>' +
      '</div>' +
      (prov ? '<div class="proverb-quote"><b>棋谚</b><p>' + esc(prov) + '</p></div>' : '') +
      '<div class="entry-grid">' +
      '<button class="entry-card" data-act="home-open-path">' +
      '<span class="ec-ico">' + ICONS.book + '</span>' +
      '<b>学习知识练习</b><small>七章进阶，讲练一体</small>' +
      '</button>' +
      '<button class="entry-card" data-act="tab-classic">' +
      '<span class="ec-ico">' + ICONS.path + '</span>' +
      '<b>经典棋局</b><small>固定局面反复试走</small>' +
      '</button>' +
      '<button class="entry-card" data-act="tab-game">' +
      '<span class="ec-ico">' + ICONS.board + '</span>' +
      '<b>自由对局</b><small>空盘开局，和电脑下一盘</small>' +
      '</button>' +
      '</div>' +
      '<div class="section-title"><h2>七章进阶路</h2><span>讲一段，练一手</span></div>' +
      '<div class="chapter-list">' + chapterRows + '</div>' +
      '<p class="fade-note">进度已保存在本机，下次打开会自动接着来</p>' +
      '</div>';
  }

  /* ---------------- 学习路径 ---------------- */

  function viewPath() {
    var lvd = levelsDoneCount();
    var pct = Math.round(lvd / LEVELS.length * 100);

    var chaptersHTML = CHAPTERS.map(function (ch, ci) {
      var total = 0, done = 0;
      ch.units.forEach(function (u) { u.practice.forEach(function (pid) { total++; if (levelDone(pid)) done++; }); });
      return '<div class="path-chapter" id="path-chapter-' + ci + '">' +
        '<div class="chapter-head"><span class="chapter-badge">' + (ci + 1) + '</span><div><b>' + esc(ch.title) + '</b><small>' + esc(ch.subtitle) + '</small></div><span class="chapter-count">' + done + '/' + total + '</span></div>' +
        chapterStepRows(ci) +
        '</div>';
    }).join('');

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar sticky"><button class="icon-btn" data-act="path-back" aria-label="返回主页">' + ICONS.back + '</button><div class="topbar-title">学习路径</div><div class="topbar-sub">' + totalStars() + ' / ' + (LEVELS.length * 3) + ' 星</div></div>' +
      '<div class="levels-summary">' +
      '<div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div>' +
      '<div><b>' + (lvd === LEVELS.length ? '全部通关！' : '已通过 ' + lvd + ' / ' + LEVELS.length + ' 个练习') + '</b>' +
      '<small>' + (lvd === LEVELS.length ? '可以重玩，挑战三星。' : '讲解和练习交替进行，边学边下。') + '</small></div>' +
      '</div>' +
      chaptersHTML +
      '<p class="fade-note">练习按顺序解锁；每通过一个，自动打开下一个</p>' +
      '</div>';
  }

  /* ---------------- 讲解 ---------------- */

  function viewLesson() {
    var lesson = LESSON_MAP[route.lessonId];
    if (!lesson) { go('path'); return ''; }
    if (lesson.tree) return viewTreeLesson(lesson);
    var stepIdx = Math.min(route.step || 0, lesson.steps.length - 1);
    var step = lesson.steps[stepIdx];
    var fig = step.fig || { size: 9, black: [], white: [], marks: [] };
    var isLast = stepIdx === lesson.steps.length - 1;
    var dots = lesson.steps.map(function (_, i) {
      var cls = i === stepIdx ? 'on' : (i < stepIdx ? 'done' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    var nextStep = isLast ? nextStepAfter('teach', lesson.id) : null;
    var finishLabel = '学完了';
    if (nextStep && nextStep.kind === 'practice') finishLabel = '去练一练';

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="back-path" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(lesson.title) + '</div>' +
      '<div class="lesson-progress">' + dots + '</div>' +
      '</div>' +
      '<div class="lesson-stage" data-step="' + stepIdx + '">' +
      '<div class="fig-card"><div class="board-fig">' + boardHTML({
        size: fig.size, black: fig.black, white: fig.white, marks: fig.marks, fig: true, animate: false
      }) + '</div></div>' +
      '<h2 class="lesson-heading">' + esc(step.heading) + '</h2>' +
      '<p class="lesson-text">' + step.text + '</p>' +
      (stepIdx === 0 ? '<div class="lesson-tip"><span class="t">' + ICONS.bulb + '</span><span>看图就行，不用记文字。看完马上动手练。</span></div>' : '') +
      '</div>' +
      '<div class="lesson-actions">' +
      (stepIdx > 0 ? '<button class="btn ghost" data-act="lesson-prev">上一张</button>' : '') +
      '<button class="btn primary" data-act="' + (isLast ? 'lesson-finish' : 'lesson-next') + '">' + (isLast ? finishLabel : '下一步') + '</button>' +
      '</div>' +
      '</div>';
  }

  /* ---------------- 解树课 ---------------- */

  /* 解树颜色：用户色取帧数据 color（缺省黑）；AI 色取 reveal/followUp 的 color，缺省为用户色的对方 */
  function treeUserColor(fr) { return fr.color || BLACK; }
  function treeAiColor(fr, who) {
    var mv = who === 'followUp' ? fr.followUp : fr.reveal;
    return (mv && mv.color) || (fr.color === WHITE ? BLACK : WHITE);
  }

  function treeInitBoard(fr) {
    var src = fr.board || { size: 9, black: fr.tree ? [] : [], white: [] };
    if (!fr.board) {
      src = { size: 9, black: [], white: [] };
      var tree = treeSession ? treeSession.tree : null;
      if (tree) {
        src.black = tree.black || [];
        src.white = tree.white || [];
      }
    }
    var b = Go.createBoard(src.size || 9);
    (src.black || []).forEach(function (p) { b[p[1]][p[0]] = BLACK; });
    (src.white || []).forEach(function (p) { b[p[1]][p[0]] = WHITE; });
    return b;
  }

  function startTreeLesson(lesson) {
    var tree = lesson.tree;
    treeSession = {
      kind: 'tree', lessonId: lesson.id, tree: tree,
      frameIdx: 0, board: null, state: tree.observe ? 'observe' : 'idle',
      history: [], firstContact: !state.lessons[lesson.id],
      variantIdx: null, say: tree.intro || ''
    };
    treeSession.board = treeInitBoard(tree.frames[0]);
    if (!treeSession.say) treeSession.say = tree.frames[0].say;
    if (treeSession.firstContact && tree.frames.length > 1 && !tree.observe) {
      setTimeout(function () { treeAutoDemo(); }, 800);
    }
  }

  function treeStart() {
    if (!treeSession || treeSession.state !== 'observe') return;
    treeSession.state = 'idle';
    updateTreeSay(treeFrame().say);
    render();
    if (treeSession.firstContact && treeSession.tree.frames.length > 1) {
      setTimeout(function () { treeAutoDemo(); }, 800);
    }
  }

  /* 手数编号：先铺本帧棋盘上已有的手数（fr.numbers），再按落子顺序续编，numFrom 指定起始手数 */
  function treeNumbers(fr) {
    var nums = {};
    if (fr.numbers) for (var k in fr.numbers) nums[k] = fr.numbers[k];
    var base = fr.numFrom || 1;
    treeSession.history.forEach(function (h, i) {
      nums[h.at[0] + ',' + h.at[1]] = base + i;
    });
    return nums;
  }

  function treeAutoDemo() {
    if (!treeSession || treeSession.state !== 'idle') return;
    var fr = treeFrame();
    if (!fr || fr.at === 'elsewhere') return;
    var res = Go.play(treeSession.board, fr.at[0], fr.at[1], treeUserColor(fr), { koPoint: null });
    if (res.ok) {
      treeSession.board = res.board;
      treeSession.history.push({ at: fr.at, board: treeSession.board });
    }
    treeSession.state = 'busy';
    render();
    setTimeout(function () {
      if (fr.reveal && fr.reveal.by === 'ai' && fr.reveal.at) {
        var r2 = Go.play(treeSession.board, fr.reveal.at[0], fr.reveal.at[1], treeAiColor(fr, 'reveal'), { koPoint: null });
        if (r2.ok) {
          treeSession.board = r2.board;
          treeSession.history.push({ at: fr.reveal.at, board: treeSession.board });
        }
      }
      updateTreeSay(fr.reveal ? fr.reveal.say : fr.say);
      treeSession.state = fr.verdict === 'bad' ? 'failed' : 'solved';
      render();
      if (fr.followUp) {
        setTimeout(function () {
          var r3 = Go.play(treeSession.board, fr.followUp.at[0], fr.followUp.at[1], treeAiColor(fr, 'followUp'), { koPoint: null });
          if (r3.ok) {
            treeSession.board = r3.board;
            treeSession.history.push({ at: fr.followUp.at, board: treeSession.board });
          }
          updateTreeSay(fr.followUp.say);
          render();
        }, 1200);
      }
    }, 800);
  }

  function treeFrame() {
    return treeSession.tree.frames[treeSession.frameIdx];
  }

  function viewTreeLesson(lesson) {
    if (!treeSession || treeSession.lessonId !== lesson.id) startTreeLesson(lesson);
    var tree = treeSession.tree;
    if (treeSession.variantIdx != null) return viewTreeVariant(lesson);
    if (treeSession.state === 'observe') return viewTreeObserve(lesson);
    var fr = treeFrame();
    var st = treeSession.state;
    var stones = collectStones(treeSession.board);
    var isLast = treeSession.frameIdx >= tree.frames.length - 1;
    var buttons = '';
    if (st === 'idle' || st === 'playing') {
      buttons = '<button class="btn ghost" data-act="tree-undo"' + (treeSession.history.length ? '' : ' disabled') + '>回退一步</button>' +
        '<button class="btn ghost" data-act="tree-solution">看正解</button>' +
        '<button class="btn ghost" data-act="tree-retry">重试</button>';
    } else if (st === 'failed' || st === 'shown') {
      buttons = '<button class="btn ghost" data-act="tree-undo">回退一步</button>' +
        '<button class="btn ghost" data-act="tree-retry">再来一次</button>' +
        (isLast ? '' : '<button class="btn primary" data-act="tree-next">看正确下法</button>');
    } else if (st === 'solved') {
      buttons = isLast
        ? '<button class="btn primary block" data-act="tree-finish">学完了</button>'
        : '<button class="btn primary" data-act="tree-next">下一帧</button>';
    }
    var dots = tree.frames.map(function (_, i) {
      var cls = i === treeSession.frameIdx ? 'on' : (i < treeSession.frameIdx ? 'done' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="back-path" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(lesson.title) + '</div>' +
      '<div class="lesson-progress">' + dots + '</div>' +
      '</div>' +
      '<div class="tree-stage">' +
      '<div class="play-goal">' +
      '<div class="g-label">跟着走一遍</div>' +
      '<div class="g-text" id="tree-say">' + esc(treeSession.say) + '</div>' +
      '</div>' +
      '<div class="board-wrap" id="tree-board-wrap">' + boardHTML({
        size: (fr.board ? fr.board.size : 9), black: stones.black, white: stones.white,
        marks: fr.candidates || [], lastMove: treeSession.history.length ? treeSession.history[treeSession.history.length - 1].at : null,
        coords: true, numbers: treeNumbers(fr),
        play: true, animate: true
      }) + '</div>' +
      (st === 'failed' ? '<div class="tree-verdict bad">这一手不对，看看后果</div>' : '') +
      (st === 'solved' ? '<div class="tree-verdict good">走对了！</div>' : '') +
      (st === 'shown' ? '<div class="tree-verdict shown">看正解</div>' : '') +
      '<div class="play-tools tree-tools">' + buttons + '</div>' +
      '<div class="tip-bubble" id="tree-tip">' + esc(treeSession.say) + '</div>' +
      '</div>' +
      '</div>';
  }

  /* 解树课的观察屏：先看形状、找弱棋、数气，再动手 */
  function viewTreeObserve(lesson) {
    var tree = treeSession.tree;
    var ob = tree.observe || {};
    var stones = collectStones(treeInitBoard(tree.frames[0]));
    var marks = ob.marks || [];
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="back-path" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(lesson.title) + '</div>' +
      '<span class="pill">先观察</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">别急着下，先看清楚</div>' +
      '<div class="g-text" id="tree-say">' + esc(ob.say || treeSession.say) + '</div>' +
      '</div>' +
      '<div class="board-wrap observe-board" id="tree-board-wrap">' + boardHTML({
        size: (tree.size || (tree.frames[0].board ? tree.frames[0].board.size : 9)),
        black: stones.black, white: stones.white,
        marks: marks, coords: true, animate: false
      }) + '</div>' +
      '<div class="tip-bubble" id="tree-tip">' + esc(ob.note || '找出双方的弱棋，数一数各有几口气。') + '</div>' +
      '<button class="btn primary block observe-start" data-act="tree-start">我看明白了，开始动手</button>' +
      '</div>';
  }

  function viewTreeVariant(lesson) {
    var tree = treeSession.tree;
    var v = (tree.variants || [])[treeSession.variantIdx || 0];
    if (!v) return viewTreeLesson(lesson);
    var opts = (v.options || []).map(function (t, i) {
      return '<button class="quiz-opt" data-act="tree-variant-answer" data-i="' + i + '">' +
        '<span class="opt-key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-text">' + esc(t) + '</span></button>';
    }).join('');
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="back-path" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(lesson.title) + ' · 变式</div>' +
      '<span class="pill">变式</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">换个形状，还认得出来吗</div>' +
      '<div class="g-text">' + esc(v.question) + '</div>' +
      '</div>' +
      '<div class="fig-card"><div class="board-fig">' + boardHTML({
        size: v.fig.size, black: v.fig.black, white: v.fig.white, marks: v.fig.marks, fig: true, animate: false
      }) + '</div></div>' +
      '<div class="quiz-options">' + opts + '</div>' +
      '<div class="tip-bubble">' + esc(tree.conclusion || lesson.subtitle) + '</div>' +
      '</div>';
  }

  function updateTreeSay(text) {
    if (text) treeSession.say = text;
    var g = $('#tree-say');
    if (g && treeSession.say) g.textContent = treeSession.say;
    var tip = $('#tree-tip');
    if (tip && treeSession.say) tip.textContent = treeSession.say;
  }

  function treeResetFrame() {
    treeSession.board = treeInitBoard(treeFrame());
    treeSession.state = 'idle';
    treeSession.history = [];
    updateTreeSay(treeFrame().say);
  }

  function treeMove(x, y) {
    if (!treeSession || treeSession.state !== 'idle') return;
    var fr = treeFrame();
    var isCandidate = (fr.candidates || []).some(function (c) { return c.x === x && c.y === y; });
    if (fr.at === 'elsewhere') {
      if (isCandidate) {
        treeSession.state = 'failed';
        updateTreeSay('别接！下到别处去——候选点就是陷阱。');
        render();
        return;
      }
    } else {
      if (fr.at[0] !== x || fr.at[1] !== y) {
        treeSession.state = 'failed';
        updateTreeSay('这一手不在任务点上。回退一步，试试标记点。');
        render();
        return;
      }
    }
    var res = Go.play(treeSession.board, x, y, treeUserColor(fr), { koPoint: null });
    if (!res.ok) {
      var bEl = $('#tree-board-wrap .board');
      if (bEl) { bEl.classList.remove('shake'); void bEl.offsetWidth; bEl.classList.add('shake'); }
      return;
    }
    treeSession.board = res.board;
    treeSession.history.push({ at: [x, y], board: treeSession.board });
    treeSession.state = 'busy';
    render();
    setTimeout(function () { treeReveal(); }, 620);
  }

  function treeReveal() {
    var fr = treeFrame();
    if (fr.reveal) {
      if (fr.reveal.by === 'ai' && fr.reveal.at) {
        var aiColor = treeAiColor(fr, 'reveal');
        var res = Go.play(treeSession.board, fr.reveal.at[0], fr.reveal.at[1], aiColor, { koPoint: null });
        if (res.ok) {
          treeSession.board = res.board;
          treeSession.history.push({ at: fr.reveal.at, board: treeSession.board });
        }
      }
      updateTreeSay(fr.reveal.say);
      treeSession.state = fr.verdict === 'bad' ? 'failed' : 'solved';
      render();
      if (fr.followUp) {
        setTimeout(function () {
          if (fr.followUp.by === 'ai' && fr.followUp.at) {
            var res2 = Go.play(treeSession.board, fr.followUp.at[0], fr.followUp.at[1], treeAiColor(fr, 'followUp'), { koPoint: null });
            if (res2.ok) {
              treeSession.board = res2.board;
              treeSession.history.push({ at: fr.followUp.at, board: treeSession.board });
            }
          }
          updateTreeSay(fr.followUp.say);
          render();
        }, 1200);
      }
    } else {
      treeSession.state = 'solved';
      render();
    }
  }

  function treeUndo() {
    if (!treeSession || treeSession.history.length === 0) return;
    var last = treeSession.history.pop();
    treeSession.board = last.board;
    if (treeSession.history.length === 0) {
      treeSession.state = 'idle';
      updateTreeSay(treeFrame().say);
    } else {
      treeSession.state = 'idle';
    }
    render();
  }

  function treeShowSolution() {
    var fr = treeFrame();
    treeSession.state = 'shown';
    if (fr.at === 'elsewhere') {
      treeSession.board = treeInitBoard(fr);
      treeSession.history = [];
      updateTreeSay('正确做法：脱先，别接。看黑棋怎么提——');
      render();
      setTimeout(function () {
        var res = Go.play(treeSession.board, fr.reveal.at[0], fr.reveal.at[1], treeAiColor(fr, 'reveal'), { koPoint: null });
        if (res.ok) {
          treeSession.board = res.board;
          treeSession.history.push({ at: fr.reveal.at, board: treeSession.board });
        }
        updateTreeSay(fr.reveal.say);
        treeSession.state = 'solved';
        render();
        if (fr.followUp) {
          setTimeout(function () {
            var res2 = Go.play(treeSession.board, fr.followUp.at[0], fr.followUp.at[1], treeAiColor(fr, 'followUp'), { koPoint: null });
            if (res2.ok) {
              treeSession.board = res2.board;
              treeSession.history.push({ at: fr.followUp.at, board: treeSession.board });
            }
            updateTreeSay(fr.followUp.say);
            render();
          }, 1200);
        }
      }, 800);
    } else {
      var res = Go.play(treeSession.board, fr.at[0], fr.at[1], treeUserColor(fr), { koPoint: null });
      if (res.ok) {
        treeSession.board = res.board;
        treeSession.history.push({ at: fr.at, board: treeSession.board });
      }
      updateTreeSay('正解：' + fr.say);
      render();
      setTimeout(function () { treeReveal(); }, 620);
    }
  }

  function treeRetry() {
    treeResetFrame();
    render();
  }

  function treeNext() {
    var tree = treeSession.tree;
    if (treeSession.frameIdx < tree.frames.length - 1) {
      treeSession.frameIdx++;
      treeResetFrame();
      render();
    } else {
      treeFinish();
    }
  }

  function treeFinish() {
    var lesson = LESSON_MAP[treeSession.lessonId];
    if (!lesson) return;
    var tree = treeSession.tree;
    if (tree.variants && tree.variants.length) {
      treeSession.variantIdx = 0;
      render();
      return;
    }
    completeLesson(lesson);
  }

  function answerTreeVariant(i) {
    var lesson = LESSON_MAP[treeSession.lessonId];
    var tree = treeSession.tree;
    var v = (tree.variants || [])[treeSession.variantIdx || 0];
    if (!v) return;
    var opts = document.querySelectorAll('.quiz-opt');
    if (i === v.answer) {
      if (opts[i]) opts[i].classList.add('correct');
      vibrate(20);
      setTimeout(function () { completeLesson(lesson); }, 620);
    } else {
      if (opts[i]) {
        opts[i].classList.add('wrong');
        setTimeout(function () { if (opts[i]) opts[i].classList.remove('wrong'); }, 600);
      }
      vibrate(40);
      toast('再想想：' + (v.hint || '这形状和刚才那手像不像？'), 2600);
    }
  }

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

  function sessionPayload() {
    if (!playSession || playSession.kind !== 'play') return null;
    return {
      board: Go.encode(playSession.board),
      moves: playSession.moves,
      capturedTotal: playSession.capturedTotal,
      lastMove: playSession.lastMove,
      koPoint: playSession.koPoint
    };
  }

  function collectStones(board) {
    var size = board.length;
    var out = { black: [], white: [] };
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var v = board[y][x];
        if (v === BLACK) out.black.push([x, y]);
        else if (v === WHITE) out.white.push([x, y]);
      }
    }
    return out;
  }

  function viewPlay() {
    var level = LEVEL_MAP[route.levelId];
    if (!level) { go('path'); return ''; }
    if (level.type === 'quiz') {
      if (level.drill && playSession && playSession.kind === 'drill') {
        if (playSession.variantIdx != null) return viewVariant(level);
        return viewDrill(level);
      }
      return viewQuiz(level);
    }

    var size = level.size || 9;
    var s = playSession;
    var stones = collectStones(s.board);
    var hasReply = !!(level.replies && level.replies.length);

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">' + esc(level.tag) + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">目标</div>' +
      '<div class="g-text">' + esc(level.goal) + '</div>' +
      '</div>' +
      '<div class="board-wrap" id="play-board-wrap">' + boardHTML({
        size: size, black: stones.black, white: stones.white,
        targets: level.targets || [], lastMove: s.lastMove,
        play: true, animate: true
      }) + '</div>' +
      '<div class="play-status">' +
      '<span class="dot"></span>' +
      '<span id="play-status-text">' + playStatusText(level, s) + '</span>' +
      '</div>' +
      '<div class="play-tools">' +
      '<button class="btn ghost" data-act="play-hint">' + ICONS.bulb + ' 给点提示</button>' +
      '<button class="btn ghost" data-act="play-reset">' + ICONS.refresh + ' 重来</button>' +
      '</div>' +
      '<div class="tip-bubble" id="play-tip">' + esc(level.tip) + (hasReply ? '<br><span class="sub-tip">这一关白棋会自动应手，跟着变化走。</span>' : '') + '</div>' +
      '</div>';
  }

  function renderPlayBoard() {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || level.type === 'quiz') return;
    var size = level.size || 9;
    var wrap = $('#play-board-wrap');
    if (!wrap) return;
    var stones = collectStones(playSession.board);
    wrap.innerHTML = boardHTML({
      size: size, black: stones.black, white: stones.white,
      targets: level.targets || [], lastMove: playSession.lastMove,
      play: true, animate: true
    });
    var statusSpan = $('#play-status-text');
    if (statusSpan) statusSpan.innerHTML = playStatusText(level, playSession);
  }

  /* analyzeLife 结果按棋盘缓存：同一手的「关卡判定」与「状态文案」只搜一次 */
  var lifeMemo = { key: null, res: null };
  function analyzeLifeMemo(board, anchor) {
    var key = Go.encode(board) + '|' + anchor[0] + ',' + anchor[1];
    if (lifeMemo.key === key) return lifeMemo.res;
    var res = Go.analyzeLife(board, anchor[0], anchor[1], { toMove: WHITE });
    lifeMemo.key = key;
    lifeMemo.res = res;
    return res;
  }

  function playStatusText(level, s) {
    var txt = '轮到你落子 · 第 <b>' + s.moves + '</b> / ' + level.maxMoves + ' 手' +
      (s.capturedTotal > 0 ? ' · 已提 <b>' + s.capturedTotal + '</b> 子' : '');
    /* 死活关卡：用局部搜索实时展示目标棋块状态（静态 groupStatus 仅作预判） */
    if (level.life && level.anchor) {
      var res = analyzeLifeMemo(s.board, level.anchor);
      var label = res.status === 'alive' ? '活'
        : res.status === 'dead' ? '死'
        : res.status === 'seki' ? '双活' : '未定型';
      txt += ' · 目标棋块：<b>' + label + '</b>';
    }
    return txt;
  }

  function floatScore(x, y, n) {
    var board = $('.board[data-play]');
    if (!board) return;
    var size = (LEVEL_MAP[playSession.levelId].size) || 9;
    floatScoreOn(board, size, x, y, n);
  }

  function floatScoreOn(target, size, x, y, n) {
    var board = typeof target === 'string' ? $(target) : target;
    if (!board) return;
    var el = document.createElement('span');
    el.className = 'float-score';
    el.textContent = '+' + n;
    el.style.left = posPct(size, x);
    el.style.top = posPct(size, y);
    board.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1100);
  }

  function handleBoardTap(e) {
    var b = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (!b) return;
    if (treeSession) { if (treeSession.state === 'idle') treeMoveFromTap(b, e); return; }
    if (!playSession || playSession.done || playSession.busy || playSession.kind === 'quiz') return;
    var rect = b.getBoundingClientRect();
    var size = Number(b.dataset.size) || 9;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    playMove(hit.x, hit.y);
  }

  function treeMoveFromTap(b, e) {
    var rect = b.getBoundingClientRect();
    var size = Number(b.dataset.size) || 9;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    treeMove(hit.x, hit.y);
  }

  function playMove(x, y) {
    if (playSession && playSession.kind === 'drill') return drillMove(x, y);
    var level = LEVEL_MAP[playSession.levelId];
    var res = Go.play(playSession.board, x, y, BLACK, { koPoint: playSession.koPoint });

    if (!res.ok) {
      var boardEl = $('.board[data-play]');
      if (boardEl) {
        boardEl.classList.remove('shake');
        void boardEl.offsetWidth;
        boardEl.classList.add('shake');
      }
      vibrate(40);
      if (res.reason === 'occupied') toast('这里已经有棋子了，换个点吧');
      else if (res.reason === 'suicide') toast('这里不能下：自己一口气都没有（禁着点）');
      else if (res.reason === 'ko') toast('打劫不能立即回提，先去别处下一手');
      return;
    }

    playSession.board = res.board;
    playSession.moves += 1;
    playSession.capturedTotal += res.captured.length;
    playSession.lastMove = [x, y];
    playSession.koPoint = res.ko || null;
    state.stats.moves += 1;
    state.stats.captures += res.captured.length;

    /* 白棋自动应手 */
    var replyCaptured = [];
    if (level.replies && playSession.moves - 1 < level.replies.length) {
      var rp = level.replies[playSession.moves - 1];
      if (rp && (rp[0] !== x || rp[1] !== y)) {
        var rr = Go.play(playSession.board, rp[0], rp[1], WHITE, { koPoint: playSession.koPoint });
        if (rr.ok) {
          playSession.board = rr.board;
          replyCaptured = rr.captured;
          playSession.koPoint = rr.ko || playSession.koPoint;
        }
      }
    }

    markLast({ screen: 'play', levelId: level.id, session: sessionPayload() });
    renderPlayBoard();

    if (res.captured.length > 0) {
      vibrate([15, 45, 15]);
      toast('提子成功！吃掉 ' + res.captured.length + ' 颗白棋');
      floatScore(x, y, res.captured.length);
    } else if (replyCaptured.length > 0) {
      toast('白棋提走了你的 ' + replyCaptured.length + ' 颗子');
    }

    var ctx = {
      board: playSession.board,
      level: level,
      moves: playSession.moves,
      capturedTotal: playSession.capturedTotal,
      captured: res.captured,
      lastMove: [x, y]
    };

    var result = null;
    try { result = level.check(ctx); } catch (err) { result = null; }

    if (result === 'win') {
      setTimeout(function () { winLevel(level); }, 380);
      return;
    }
    if (result === 'fail') {
      setTimeout(function () { failLevel(level); }, 380);
      return;
    }
    if (playSession.moves >= level.maxMoves) {
      setTimeout(function () { failLevel(level); }, 450);
    }
  }

  /* ---------------- 练习：棋盘推演 ---------------- */

  function drillSteps(level) {
    return (level && level.drill && level.drill.steps) || [];
  }

  function drillColor(level) {
    return (level && level.drill && level.drill.role === 'white') ? WHITE : BLACK;
  }

  function drillUserTarget(level) {
    var steps = drillSteps(level);
    var step = steps[playSession.drillStep || 0];
    return step && step.by === 'user' ? step.at : null;
  }

  function drillStatusText(level) {
    var steps = drillSteps(level);
    var done = Math.min((playSession && playSession.drillStep) || 0, steps.length);
    return '轮到你 · 推演第 <b>' + Math.min(done + 1, steps.length) + '</b> / ' + steps.length + ' 步';
  }

  function updateDrillSay(text) {
    if (text) playSession.say = text;
    var g = $('#drill-goal');
    if (g && playSession.say) g.textContent = playSession.say;
    var tip = $('#play-tip');
    if (tip && playSession.say) tip.textContent = playSession.say;
  }

  function applyDrillStone(level, x, y, color) {
    var res = Go.play(playSession.board, x, y, color, { koPoint: playSession.koPoint });
    if (!res.ok) return false;
    playSession.board = res.board;
    playSession.moves += 1;
    playSession.capturedTotal += res.captured.length;
    playSession.lastMove = [x, y];
    playSession.koPoint = res.ko || null;
    return true;
  }

  function renderDrillBoard() {
    var level = LEVEL_MAP[playSession.levelId];
    var wrap = $('#play-board-wrap');
    if (!level || !wrap) return;
    var size = (level.fig && level.fig.size) || 9;
    var stones = collectStones(playSession.board);
    var target = drillUserTarget(level);
    wrap.innerHTML = boardHTML({
      size: size, black: stones.black, white: stones.white,
      targets: target ? [target] : [], lastMove: playSession.lastMove,
      play: true, animate: true
    });
    var st = $('#play-status-text');
    if (st) st.innerHTML = drillStatusText(level);
  }

  function viewDrill(level) {
    var size = (level.fig && level.fig.size) || 9;
    var stones = collectStones(playSession.board);
    var target = drillUserTarget(level);
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">推演</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">跟着走一遍</div>' +
      '<div class="g-text" id="drill-goal">' + esc(playSession.say || level.goal) + '</div>' +
      '</div>' +
      '<div class="board-wrap" id="play-board-wrap">' + boardHTML({
        size: size, black: stones.black, white: stones.white,
        targets: target ? [target] : [], lastMove: playSession.lastMove,
        play: true, animate: true
      }) + '</div>' +
      '<div class="play-status">' +
      '<span class="dot' + (drillColor(level) === WHITE ? ' white-dot' : '') + '"></span>' +
      '<span id="play-status-text">' + drillStatusText(level) + '</span>' +
      '</div>' +
      '<div class="play-tools">' +
      '<button class="btn ghost" data-act="play-hint">' + ICONS.bulb + ' 提示</button>' +
      '<button class="btn ghost" data-act="play-reset">' + ICONS.refresh + ' 重来</button>' +
      '</div>' +
      '<div class="tip-bubble" id="play-tip">' + esc(playSession.say || level.goal) + '</div>' +
      '</div>';
  }

  function drillHint(level) {
    var steps = drillSteps(level);
    var step = steps[playSession.drillStep || 0];
    if (!step) return;
    var size = (level.fig && level.fig.size) || 9;
    var board = $('#play-board-wrap .board');
    if (!board) return;
    var ring = document.createElement('span');
    ring.className = 'mark ring static';
    ring.style.left = posPct(size, step.at[0]);
    ring.style.top = posPct(size, step.at[1]);
    ring.style.width = cellPct(size, MARK_FACTOR.ring);
    ring.style.height = cellPct(size, MARK_FACTOR.ring);
    board.appendChild(ring);
    toast(step.hint || '看棋盘上的标记点', 2400);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 3000);
  }

  function advanceDrill(level) {
    var steps = drillSteps(level);
    var i = playSession.drillStep || 0;
    if (i >= steps.length) {
      /* 推演走完还有变体判断：先考「换个形状还认不认得」 */
      if (level.variants && level.variants.length) {
        playSession.busy = false;
        playSession.done = false;
        playSession.variantIdx = 0;
        render();
        return;
      }
      playSession.busy = false;
      playSession.done = true;
      renderDrillBoard();
      setTimeout(function () { winLevel(level); }, 420);
      return;
    }
    var step = steps[i];
    if (step.by === 'user') {
      playSession.busy = false;
      renderDrillBoard();
      return;
    }
    var aiColor = drillColor(level) === WHITE ? BLACK : WHITE;
    applyDrillStone(level, step.at[0], step.at[1], aiColor);
    playSession.drillStep = i + 1;
    updateDrillSay(step.say);
    renderDrillBoard();
    setTimeout(function () { advanceDrill(level); }, 680);
  }

  function drillMove(x, y) {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || !level.drill) return;
    var steps = drillSteps(level);
    var i = playSession.drillStep || 0;
    var step = steps[i];
    if (!step || step.by !== 'user') return;
    if (step.at[0] !== x || step.at[1] !== y) {
      playSession.wrong = (playSession.wrong || 0) + 1;
      toast(step.hint || '先下在标记点上，这一手是关键', 2400);
      var bEl = $('#play-board-wrap .board');
      if (bEl) { bEl.classList.remove('shake'); void bEl.offsetWidth; bEl.classList.add('shake'); }
      return;
    }
    applyDrillStone(level, x, y, drillColor(level));
    playSession.drillStep = i + 1;
    updateDrillSay(step.say);
    playSession.busy = true;
    renderDrillBoard();
    setTimeout(function () { advanceDrill(level); }, 620);
  }

  /* ---------------- 推演后的变体判断 ---------------- */

  function viewVariant(level) {
    var v = (level.variants || [])[playSession.variantIdx || 0];
    if (!v) return viewDrill(level);
    var figHTML = '<div class="fig-card"><div class="board-fig">' + boardHTML({
      size: v.fig.size, black: v.fig.black, white: v.fig.white, marks: v.fig.marks, fig: true, animate: false
    }) + '</div></div>';
    var opts = (v.options || []).map(function (t, i) {
      return '<button class="quiz-opt" data-act="variant-answer" data-i="' + i + '">' +
        '<span class="opt-key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-text">' + esc(t) + '</span></button>';
    }).join('');
    var total = level.variants.length;
    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">变体 ' + ((playSession.variantIdx || 0) + 1) + ' / ' + total + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">换个形状，还认得出来吗</div>' +
      '<div class="g-text">' + esc(v.question) + '</div>' +
      '</div>' +
      figHTML +
      '<div class="quiz-options">' + opts + '</div>' +
      '<div class="tip-bubble">' + esc(level.drill && level.drill.lesson ? level.drill.lesson : level.goal) + '</div>' +
      '</div>';
  }

  function answerVariant(i) {
    var level = LEVEL_MAP[playSession.levelId];
    if (!level || playSession.variantIdx == null || playSession.done) return;
    var v = (level.variants || [])[playSession.variantIdx];
    if (!v) return;
    var opts = document.querySelectorAll('.quiz-opt');
    if (i === v.answer) {
      if (opts[i]) opts[i].classList.add('correct');
      vibrate(20);
      var next = (playSession.variantIdx || 0) + 1;
      setTimeout(function () {
        if (next < (level.variants || []).length) {
          playSession.variantIdx = next;
          render();
        } else {
          winLevel(level);
        }
      }, 620);
    } else {
      playSession.wrong = (playSession.wrong || 0) + 1;
      if (opts[i]) {
        opts[i].classList.add('wrong');
        setTimeout(function () { if (opts[i]) opts[i].classList.remove('wrong'); }, 600);
      }
      vibrate(40);
      toast('再想想：' + (v.hint || '这形状和刚才那手像不像？'), 2600);
    }
  }

  /* ---------------- 练习：答题关 ---------------- */

  function viewQuiz(level) {
    var fig = level.fig;
    var figHTML = fig ? '<div class="fig-card"><div class="board-fig">' + boardHTML({
      size: fig.size, black: fig.black, white: fig.white, marks: fig.marks, fig: true, animate: false
    }) + '</div></div>' : '';
    var opts = level.options.map(function (t, i) {
      return '<button class="quiz-opt" data-act="quiz-answer" data-i="' + i + '">' +
        '<span class="opt-key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-text">' + esc(t) + '</span>' +
        '</button>';
    }).join('');

    return '' +
      '<div class="screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="play-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">练习 ' + practiceNo(level.id) + ' · ' + esc(level.title) + '</div>' +
      '<span class="pill">' + esc(level.tag) + '</span>' +
      '</div>' +
      '<div class="play-goal">' +
      '<div class="g-label">题目</div>' +
      '<div class="g-text">' + esc(level.question) + '</div>' +
      '</div>' +
      figHTML +
      '<div class="quiz-options">' + opts + '</div>' +
      '<div class="tip-bubble">' + esc(level.goal) + '。选一个最合适的答案。</div>' +
      '</div>';
  }

  function answerQuiz(i) {
    if (!playSession || playSession.kind !== 'quiz' || playSession.done) return;
    var level = LEVEL_MAP[playSession.levelId];
    var opts = document.querySelectorAll('.quiz-opt');
    if (i === level.answer) {
      playSession.done = true;
      if (opts[i]) opts[i].classList.add('correct');
      vibrate(20);
      setTimeout(function () { winLevel(level); }, 620);
    } else {
      playSession.wrong += 1;
      if (opts[i]) {
        opts[i].classList.add('wrong');
        setTimeout(function () { if (opts[i]) opts[i].classList.remove('wrong'); }, 600);
      }
      vibrate(40);
      toast('不太对，再想想');
    }
  }

  /* ---------------- 过关 / 失败 ---------------- */

  function winLevel(level) {
    /* result 记录终局结果，防止同一关重复颁奖（过关/失败/超时只认第一次） */
    if (!playSession || playSession.result) return;
    playSession.result = 'win';
    playSession.done = true;

    var moves = playSession.moves || 0;
    var isDrill = playSession.kind === 'drill';
    var stars;
    if (level.type === 'quiz') {
      var wrong = playSession.wrong || 0;
      stars = wrong === 0 ? 3 : (wrong <= 2 ? 2 : 1);
    } else {
      stars = moves <= level.par ? 3 : (moves <= level.par + 1 ? 2 : 1);
    }

    var rec = state.levels[level.id] || { stars: 0, bestMoves: 99 };
    rec.passed = true;
    rec.stars = Math.max(rec.stars || 0, stars);
    if (level.type !== 'quiz') rec.bestMoves = Math.min(rec.bestMoves || 99, moves);
    rec.at = Date.now();
    state.levels[level.id] = rec;
    markLast({ screen: 'path' });
    saveState();

    vibrate([20, 60, 20, 60, 30]);

    var next = nextStepAfter('practice', level.id);
    var nextBtn = '';
    if (next && next.kind === 'teach') {
      var nl = LESSON_MAP[next.id];
      nextBtn = '<button class="btn primary block" data-act="open-lesson" data-id="' + next.id + '" data-step="0">接着学：' + esc(nl.title) + '</button>';
    } else if (next && next.kind === 'practice') {
      var nv = LEVEL_MAP[next.id];
      nextBtn = '<button class="btn primary block" data-act="open-level" data-id="' + next.id + '">继续练习：' + esc(nv.title) + '</button>';
    } else {
      nextBtn = '<button class="btn primary block" data-act="tab-path">全部完成，回顾路径</button>';
    }

    var summary = isDrill
      ? esc((level.drill && level.drill.lesson) || level.explain || '')
      : (level.type === 'quiz'
        ? esc(level.explain || '')
        : esc(level.goal) + '<br>用了 ' + moves + ' 手' + (moves <= level.par ? '，干净利落！' : '，再来一次可以更省手。'));

    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal">' + ICONS.check + '</div>' +
      '<h2>' + (isDrill ? '推演走通了！' : (level.type === 'quiz' ? '答对了！' : '过关！')) + '</h2>' +
      '<div class="big-stars">' + [1, 2, 3].map(function (i) {
        return '<span class="' + (i <= stars ? 'on' : '') + '">★</span>';
      }).join('') + '</div>' +
      '<p>' + summary + '</p>' +
      '<div class="sheet-actions">' + nextBtn +
      '<div class="row"><button class="btn ghost" data-act="replay-level" data-id="' + level.id + '">再玩一次</button>' +
      '<button class="btn ghost" data-act="tab-path">回到路径</button></div>' +
      '</div>' +
      '</div>'
    );
  }

  function failLevel(level) {
    if (!playSession || playSession.result) return;
    playSession.result = 'fail';
    playSession.done = true;
    vibrate(80);
    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal fail">!</div>' +
      '<h2>还差一点点</h2>' +
      '<p>' + esc(level.tip) + '<br>点「再试一次」，重新下这盘棋。</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="replay-level" data-id="' + level.id + '">再试一次</button>' +
      '<button class="btn ghost block" data-act="tab-path">回到路径</button>' +
      '</div>' +
      '</div>'
    );
  }

  function showHint() {
    var level = LEVEL_MAP[route.levelId];
    if (playSession && playSession.kind === 'drill') { drillHint(level); return; }
    if (!level || level.type === 'quiz') return;
    var hints = level.hints || (level.hint ? [level.hint] : []);
    if (!hints.length) return;
    var idx = Math.min(playSession.moves, hints.length - 1);
    var h = hints[idx];
    var size = level.size || 9;
    var board = $('.board[data-play]');
    if (!board) return;
    var old = board.querySelector('.mark.ring');
    if (old) old.parentNode.removeChild(old);
    var ring = document.createElement('span');
    ring.className = 'mark ring static';
    ring.style.left = posPct(size, h[0]);
    ring.style.top = posPct(size, h[1]);
    ring.style.width = cellPct(size, MARK_FACTOR.ring);
    ring.style.height = cellPct(size, MARK_FACTOR.ring);
    board.appendChild(ring);
    toast(level.tip, 2600);
    setTimeout(function () {
      if (ring.parentNode) ring.parentNode.removeChild(ring);
    }, 3200);
  }

  /* ---------------- 对局：与电脑下棋 ---------------- */

  function levelMeta(id) {
    for (var i = 0; i < GAME_LEVELS.length; i++) {
      if (GAME_LEVELS[i].id === id) return GAME_LEVELS[i];
    }
    return GAME_LEVELS[0];
  }

  function komiFor(size) { return size >= 9 ? 6.5 : 0.5; }

  function startGame(size, difficulty) {
    cancelAI();
    game = {
      size: size,
      difficulty: difficulty,
      gid: newGid(),
      board: Go.createBoard(size),
      moves: [],
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: false,
      thinking: false,
      passStreak: 0,
      deadSet: {}
    };
    coachState.viewNo = 0;
    coachState.latestNo = 0;
    coachState.open = false;
    coachState.ask = false;
    coachState.stuck = false;
    coachState.collapsed = false;
    lastScoreMoves = null; /* 新局重新起算形势条 */
    gameStore.settings.size = size;
    gameStore.settings.difficulty = difficulty;
    persistGame();
    closeDialog();
    go('game');
    maybeAIMove();
  }

  function maybeAIMove() {
    if (!game || game.over || game.paused || reviewState.active || game.turn !== WHITE) return;
    var token = ++aiToken;
    game.thinking = true;
    renderGameBoard();
    aiTimer = setTimeout(function () {
      if (token !== aiToken || !game || game.over) return;
      aiTimer = null;
      var mv = null;
      try {
        mv = GoAI.chooseMove(game.board, WHITE, {
          koPoint: game.koPoint,
          difficulty: game.difficulty,
          moveNumber: game.moves.length
        });
      } catch (e) { mv = null; }
      if (token !== aiToken || !game || game.over) return;
      game.thinking = false;
      if (!mv) { gameApplyPass(true); return; }
      gameApplyMove(mv.x, mv.y, WHITE);
    }, 380 + Math.random() * 360);
  }

  function gameApplyMove(x, y, color) {
    if (!game || game.over) return false;
    /* 玩家落子前退出历史回看，回到当前手，避免在旧局面上继续操作 */
    if (color === BLACK) exitHintHistory();
    var res = Go.play(game.board, x, y, color, { koPoint: game.koPoint });
    if (!res.ok) {
      if (color === BLACK) {
        var bEl = $('#game-board-wrap .board');
        if (bEl) {
          bEl.classList.remove('shake');
          void bEl.offsetWidth;
          bEl.classList.add('shake');
        }
        vibrate(40);
        if (res.reason === 'occupied') toast('这里已经有棋子了');
        else if (res.reason === 'suicide') toast('这里不能下：自己没有气（禁着点）');
        else if (res.reason === 'ko') toast('打劫不能马上回提，先去别处下一手');
        else toast('这一手不能下');
      }
      return false;
    }

    var captured = res.captured.length;
    var beforeBoard = game.board;
    game.board = res.board;
    game.moves.push([x, y]);
    game.koPoint = res.ko || null;
    game.lastMove = [x, y];
    game.captures[color === BLACK ? 'b' : 'w'] += captured;
    game.turn = color === BLACK ? WHITE : BLACK;
    game.passStreak = 0;

    /* 经典对弈：落子后更新目标状态机（仅局中，未决不当成死活结论） */
    if (game.classicGame && game.goalState) {
      Classic.updateGoal(game.board, game.goalState);
    }

    persistGame();
    renderGameBoard();
    if (game.classicGame) renderClassicBoard();
    maybeCoachNote(beforeBoard, game.board, [x, y], color, game.moves.length);

    if (captured > 0) {
      vibrate([15, 45, 15]);
      floatScoreOn('#game-board-wrap', game.size, x, y, captured);
      toast(color === BLACK
        ? '提子成功！吃掉 ' + captured + ' 颗白棋'
        : '电脑提走了你 ' + captured + ' 颗子');
    }

    if (color === BLACK) maybeAIMove();
    return true;
  }

  function gameApplyPass(byWhite) {
    if (!game || game.over) return;
    cancelAI();
    /* 玩家停手前退出历史回看，回到当前手 */
    if (!byWhite) exitHintHistory();
    game.moves.push(null);
    game.koPoint = null;
    game.turn = byWhite ? BLACK : WHITE;
    game.passStreak = (game.passStreak || 0) + 1;
    persistGame();
    renderGameBoard();
    toast(byWhite ? '电脑停了一手' : '你停了一手');
    if (game.passStreak >= 2) {
      if (game.classicGame) { classicSettle('score'); return; }
      endGameByScore(); return;
    }
    if (!byWhite) maybeAIMove();
  }

  function endGameByScore() {
    if (!game || game.over) return;
    cancelAI();
    game.over = true;
    var komi = komiFor(game.size);
    /* 终局：先精确判死子，再用同一份死子集合数子 */
    game.deadSet = computeDeadSet(game.board);
    var sc = GoAI.estimate(game.board, komi, game.deadSet);
    var black = sc.black;
    var white = sc.white;
    var outcome = black > white ? 'win' : (white > black ? 'loss' : 'draw');
    /* 用同一份死子集合精确刷新一次形势条，再结算 */
    updateScoreBar(true);
    game.result = {
      reason: 'score',
      outcome: outcome,
      black: black,
      white: white,
      komi: komi,
      stones: { b: sc.stones.b, w: sc.stones.w },
      territory: { b: sc.territory.b, w: sc.territory.w },
      dead: sc.dead
    };
    finishGame();
  }

  function resignGame() {
    if (!game || game.over) return;
    cancelAI();
    game.over = true;
    game.result = { reason: 'resign', outcome: 'loss' };
    finishGame();
  }

  function finishGame() {
    var rec = {
      at: Date.now(),
      gid: game.gid || ('g' + Date.now()),
      size: game.size,
      difficulty: game.difficulty,
      result: game.result.outcome,
      reason: game.result.reason,
      moves: game.moves.length,
      line: game.moves.slice(),   /* 存下棋谱，之后点记录可随时复盘 */
      captures: { b: game.captures.b, w: game.captures.w }
    };
    if (game.result.reason === 'score') {
      rec.black = game.result.black;
      rec.white = game.result.white;
      rec.komi = game.result.komi;
    }
    gameStore.records.unshift(rec);
    gameStore.records = gameStore.records.slice(0, 50);
    gameStore.current = null;
    saveGameStore();
    render();
    if (gameStore.settings.coachAutoReview) setTimeout(startReview, 650);
    else showGameResultDialog();
  }

  function undoGame() {
    if (!game || game.over) return;
    cancelAI();
    var n = game.moves.length;
    if (n === 0) { toast('还没有可以悔的棋'); return; }
    /* 悔到本方上一手之前（玩家总是执黑先行） */
    var target = (n % 2 === 1) ? n - 1 : n - 2;
    if (target < 0) target = 0;
    game.moves = game.moves.slice(0, target);
    rebuildGame(game);
    game.thinking = false;
    game.passStreak = 0;
    game.over = false;
    game._coachNotes = null;   /* 棋谱变了，讲稿缓存作废 */
    coachState.ask = false;
    coachState.stuck = false;
    coachState.latestNo = game.moves.length;
    coachState.viewNo = game.moves.length;
    lastScoreMoves = null;   /* 手数变了，形势条重新起算 */
    persistGame();
    renderGameBoard();
    if (game.classicGame) renderClassicBoard();
    toast('已悔棋，重新落子吧');
  }

  /* 渲染对局棋盘。view 需含 black/white/lastMove/historical：
     回看历史（historical）时禁用落子（play=false，不生成 data-play），点击落不到落子逻辑。 */
  function gameBoardHtml(view) {
    return boardHTML({
      size: game.size,
      black: view.black,
      white: view.white,
      lastMove: view.lastMove,
      play: !view.historical,
      animate: true,
      dead: view.historical ? {} : (game.deadSet || {})
    });
  }

  /* 终局死子判定：与关卡死活判定同一口径（analyzeLife 局部搜索），
     避免静态 groupStatus 漏掉直三 / 方四这类「不点也死」的形状。
     结果同时用于数子与棋盘上的半透明高亮。 */
  function computeDeadSet(board) {
    /* 默认带节点与耗时上限：终局一次性调用可接受，但不能卡住界面 */
    return Go.findDeadStones(board);
  }

  /* 形势条：每 5 手用 estimateScore(board, 0) 更新一次；force 用于终局精确刷新 */
  var lastScoreMoves = null;
  function updateScoreBar(force) {
    var label = $('#game-score-label');
    var barB = $('#score-bar-b');
    var barW = $('#score-bar-w');
    if (!label || !barB || !barW || !game) return;
    if (lastScoreMoves !== null && Math.abs(game.moves.length - lastScoreMoves) < 5 && !force) return;
    lastScoreMoves = game.moves.length;
    var sc = Go.estimateScore(game.board, 0, game.deadSet);
    var b = sc.black, w = sc.white;
    var total = Math.max(1, b + w);
    barB.style.width = (b / total * 100).toFixed(1) + '%';
    barW.style.width = (w / total * 100).toFixed(1) + '%';
    var diff = b - w;
    var txt = diff > 0 ? '黑领先 ' + diff + ' 目'
      : (diff < 0 ? '白领先 ' + (-diff) + ' 目' : '势均力敌');
    label.innerHTML = txt + ' <span class="sub-tip">（估算）</span>';
  }

  function gameStatusText(view) {
    if (!game) return '';
    if (game.over) return '对局结束';
    var v = view || gameViewAt(coachState.viewNo);
    if (v && v.historical) {
      return '回看 · 第 <b>' + v.viewNo + '</b> 手（当前第 ' + game.moves.length + ' 手）';
    }
    if (game.thinking) return '电脑正在想…';
    var no = game.moves.length + 1;
    if (v && v.turn === BLACK) return '轮到你落子 · 第 <b>' + no + '</b> 手';
    return '电脑回合 · 第 <b>' + no + '</b> 手';
  }

  function renderGameBoard() {
    if (!game) return;
    var holder = $('#game-board-holder');
    if (!holder) return;
    var v = gameViewAt(coachState.viewNo);
    var st = collectStones(v.board);
    holder.innerHTML = gameBoardHtml({
      black: st.black, white: st.white,
      lastMove: v.lastMove, historical: v.historical
    });
    var s = $('#game-status-text');
    if (s) s.innerHTML = gameStatusText(v);
    var capW = $('#game-cap-w'), capB = $('#game-cap-b');
    if (capW) capW.textContent = v.captures.w;
    if (capB) capB.textContent = v.captures.b;
    var gps = document.querySelectorAll('.game-players .gp');
    if (gps[0]) gps[0].classList.toggle('active', v.turn === WHITE);
    if (gps[1]) gps[1].classList.toggle('active', v.turn === BLACK);
    updateScoreBar(false);
    renderCoachPanel();
  }

  /* 按当前回看手数重绘对局 / 经典棋盘（翻看历史时棋盘跟着退） */
  function renderLiveBoardForView() {
    if (!game) return;
    if (route.screen === 'classic-game') renderClassicBoard();
    else if (route.screen === 'game' && !route.lobby && !reviewState.active) renderGameBoard();
  }

  /* 结束历史回看，回到当前手（落子 / 悔棋 / 停手等会改棋谱的动作前调用） */
  function exitHintHistory() {
    if (!game) return;
    coachState.latestNo = game.moves.length;
    if (coachState.viewNo < coachState.latestNo) coachState.viewNo = coachState.latestNo;
    coachState.stuck = false;
    coachState.ask = false;
    renderLiveBoardForView();
    renderCoachPanel();
    renderClassicCoach();
  }

  /* ---------------- 教练：对局实时提示 ---------------- */
  /* viewNo=当前显示手数；latestNo=最新手数；stuck=停在历史（新提示不强制切换）；
     collapsed=用户主动收起（明棋下不再自动弹出，点「有新提示」才展开） */
  var coachState = { viewNo: 0, latestNo: 0, open: false, ask: false, stuck: false, collapsed: false, wantOpen: false };
  var reviewState = { active: false, size: 5, timeline: [], index: 0, summary: null, keyPoint: null, alt: null, record: null, gid: '', rev: null, diagnose: null };
  var liveGameBeforeReview = null;   /* 复盘历史记录时，先保住正在进行的那盘 */

  /* 从对局记录还原出一盘已结束的对局，用于随时复盘。
     v3.0 唯一可复盘标准是非空 line；不再用内存中刚结束的对局兜底，避免刷新后行为不一致。 */
  function recordGame(rec, options) {
    var allowEmptyClassic = !!(options && options.allowEmpty);
    if (!rec || GAME_SIZES.indexOf(rec.size) < 0) return null;
    if (!allowEmptyClassic && !hasReviewableLine(rec)) return null;
    if (allowEmptyClassic && !Array.isArray(rec.line)) return null;
    var line = rec.line;
    var g = {
      size: rec.size,
      difficulty: rec.difficulty || 'beginner',
      gid: rec.gid || ('g' + rec.at),
      setup: rec.setup || null,
      moves: line.map(sanitizeMove),
      board: null,
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: BLACK,
      over: true,
      thinking: false,
      passStreak: 0,
      deadSet: {}
    };
    rebuildGame(g);
    g.result = {
      reason: rec.reason || 'score',
      outcome: rec.result || 'draw',
      black: typeof rec.black === 'number' ? rec.black : null,
      white: typeof rec.white === 'number' ? rec.white : null,
      komi: typeof rec.komi === 'number' ? rec.komi : null
    };
    return g;
  }

  /* 这一手能不能「先想后看」，判定逻辑在 coach.js（Coach.askTarget） */
  function coachAskTarget(n) {
    if (typeof Coach === 'undefined' || !Coach.askTarget) return null;
    return Coach.askTarget(n);
  }

  /* 一手讲稿：单手解读优先；电脑落子后没故事再补局面点评（与复盘同口径）。 */
  function computeMoveNote(beforeBoard, afterBoard, move, color, moveNo) {
    if (typeof Coach === 'undefined' || !Coach.buildMoveNote) return null;
    var note = null;
    try {
      note = Coach.buildMoveNote(beforeBoard, move, color, {
        actor: color === BLACK ? 'user' : 'ai', moveNo: moveNo
      });
    } catch (e) { note = null; }
    if (!note && afterBoard && color === WHITE && Coach.buildSituationNote) {
      try {
        note = Coach.buildSituationNote(afterBoard, {
          moveNo: moveNo, komi: 0, color: BLACK, includeScore: true
        });
      } catch (e) { note = null; }
    }
    return note;
  }

  /* 逐手讲稿缓存（只在内存，不写存档；刷新/重进后按需重建）。
     数组与 game.moves 对齐，第 i 项是第 i+1 手的讲稿，没故事则为 null。 */
  function ensureCoachNotes(game, upto) {
    if (!game || !game.moves) return [];
    var need = Math.min(upto == null ? game.moves.length : upto, game.moves.length);
    var arr = game._coachNotes || [];
    if (arr.length >= need) return arr;
    var board = baseBoardFromGame(game), ko = null, i, m, color, res;
    for (i = 0; i < need; i++) {
      if (arr[i] !== undefined) {
        m = game.moves[i];
        if (m) {
          res = Go.play(board, m[0], m[1], i % 2 === 0 ? BLACK : WHITE, { koPoint: ko });
          if (res.ok) { board = res.board; ko = res.ko || null; } else { ko = null; }
        } else { ko = null; }
        continue;
      }
      m = game.moves[i];
      color = i % 2 === 0 ? BLACK : WHITE;
      if (!m) { arr.push(null); ko = null; continue; }
      res = Go.play(board, m[0], m[1], color, { koPoint: ko });
      if (!res.ok) { arr.push(null); ko = null; continue; }
      arr.push(computeMoveNote(board, res.board, m, color, i + 1));
      board = res.board;
      ko = res.ko || null;
    }
    game._coachNotes = arr;
    return arr;
  }

  /* 当前面板那一手的讲稿 */
  function currentCoachNote() {
    if (!game || !game._coachNotes) return null;
    return coachState.viewNo > 0 ? game._coachNotes[coachState.viewNo - 1] : null;
  }

  function maybeCoachNote(beforeBoard, afterBoard, move, color, moveNo) {
    if (typeof Coach === 'undefined' || !Coach.buildMoveNote) return;
    coachState.ask = false;
    /* 教练计算走异步：落子动画先画完，讲稿下一帧再出（方案性能红线） */
    Coach.later(function () {
      var note = computeMoveNote(beforeBoard, afterBoard, move, color, moveNo);
      if (game) {
        ensureCoachNotes(game, moveNo - 1);
        if (!game._coachNotes) game._coachNotes = [];
        game._coachNotes.length = moveNo - 1;
        game._coachNotes[moveNo - 1] = note;
      }
      coachState.latestNo = moveNo;
      /* 明棋：没停在历史、也没被用户收起时，自动跟到最新一手 */
      if (!coachState.stuck && !coachState.collapsed && gameStore.settings.coachMode === 'auto') {
        coachState.viewNo = moveNo;
        coachState.open = true;
      }
      /* 用户先点了「老师有新提示」但讲稿还没到：讲稿生成后按同一口径展开；
         若这手本就无讲稿（普通一手），则保持收起，触发条留着，避免点了无反应还卡住 */
      if (coachState.wantOpen && !coachState.stuck && !coachState.collapsed) {
        coachState.wantOpen = false;
        if (note) {
          if (coachAskTarget(note) && gameStore.settings.coachMode === 'manual') {
            coachState.ask = true;
            coachState.open = false;
          } else {
            coachState.ask = false;
            coachState.open = true;
          }
        }
      }
      coachState.ask = false;
      renderCoachPanel();
    });
  }

  function closeCoach() {
    coachState.open = false;
    coachState.ask = false;
    coachState.collapsed = true;
    renderCoachPanel();
  }

  /* 面板头：‹ 第 N 手 › + 「新」角标 + 收起 */
  function coachCardHead(no, latest, withClose, label) {
    var badge = (no < latest) ? '<button class="coach-badge" data-act="coach-latest">新</button>' : '';
    return '<div class="coach-head">' +
      '<button class="coach-arrow" data-act="coach-prev"' + (no <= 1 ? ' disabled' : '') + '>‹</button>' +
      '<span>教练 · 第 ' + no + ' 手' + (label ? ' · ' + label : '') + '</span>' +
      '<button class="coach-arrow" data-act="coach-next"' + (no >= latest ? ' disabled' : '') + '>›</button>' +
      badge +
      (withClose ? '<button class="icon-btn coach-x" data-act="coach-close" aria-label="收起">✕</button>' : '') +
      '</div>';
  }

  function renderCoachPanel() {
    var el = $('#coach-panel');
    if (!el) return;
    if (game) coachState.latestNo = game.moves.length;
    if (coachState.viewNo > coachState.latestNo) coachState.viewNo = coachState.latestNo;
    var no = coachState.viewNo;
    var latest = coachState.latestNo;
    var notes = (game && game._coachNotes) ? game._coachNotes : [];
    var n = (no > 0 && no <= notes.length) ? notes[no - 1] : null;
    var isAuto = gameStore.settings.coachMode === 'auto';
    var askPt = n ? coachAskTarget(n) : null;

    if (n && coachState.ask && askPt) {
      el.hidden = false;
      el.innerHTML = '<div class="coach-card ask">' +
        '<div class="coach-head">先想一想</div>' +
        '<div class="coach-line">你觉得现在该下哪？</div>' +
        '<div class="coach-detail">在棋盘上点一个交叉点，老师看看你想的和我想的是不是一处。</div>' +
        '<div class="coach-row">' +
        '<button class="btn ghost coach-key" data-act="coach-reveal">直接看答案</button>' +
        '<button class="btn ghost" data-act="coach-close">先不看</button>' +
        '</div></div>';
      return;
    }
    if (!coachState.open) {
      if (latest > 0) {
        el.hidden = false;
        el.innerHTML = '<button class="coach-trigger" data-act="coach-open"><span class="coach-dot"></span>老师有新提示（第 ' + latest + ' 手）</button>';
        return;
      }
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    if (!n) {
      /* 这手没讲稿：只在翻看历史时给占位；停在最新且无讲稿就安静隐藏 */
      if (no > 0 && no < latest) {
        el.hidden = false;
        el.innerHTML = '<div class="coach-card">' + coachCardHead(no, latest, true) +
          '<div class="coach-line" style="color:var(--ink-3)">这一手没有特别要讲的</div>' +
          '<div class="coach-row"><button class="btn ghost coach-key" data-act="coach-latest">回到当前</button></div></div>';
        return;
      }
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    var label = n.type === 'situation' ? '轮到你了' : (n.actor === 'ai' ? '电脑下的' : '你下的');
    var cls = n.actor === 'ai' ? '' : (n.tone === 'good' ? 'good' : (n.tone === 'bad' ? 'bad' : ''));
    var canAsk = askPt && !isAuto;
    el.innerHTML = '<div class="coach-card ' + cls + '">' +
      coachCardHead(no, latest, true, label) +
      '<div class="coach-line">' + esc(n.headline) + '</div>' +
      '<div class="coach-detail">' + esc(n.detail) + '</div>' +
      (n.actor === 'ai' && n.tone === 'good' ? '<div class="coach-detail ai-note">这是电脑的应手——它盯上了你的弱处，值得想想它为什么这么下。</div>' : '') +
      '<div class="coach-row">' +
      (no < latest ? '<button class="btn ghost coach-key" data-act="coach-latest">回到当前</button>' : '') +
      (canAsk ? '<button class="btn ghost coach-key" data-act="coach-ask">考考我</button>' : '') +
      (n.keyPoint ? '<button class="btn ghost coach-key" data-act="coach-key">看要点</button>' : '') +
      '</div></div>';
  }

  /* 对局中回看：提示记录弹层（不中断对局，电脑照下） */
  function openCoachLog() {
    if (!game) return;
    showDialog('<div class="sheet log-sheet"><h2>提示记录</h2>' +
      '<p class="sub-tip">正在整理这盘每一手的讲稿…</p></div>');
    Coach.later(function () {
      var notes = ensureCoachNotes(game, game.moves.length);
      var rows = '', i, nn, color;
      for (i = 0; i < notes.length; i++) {
        nn = notes[i];
        color = i % 2 === 0 ? '黑' : '白';
        rows += '<button class="log-row ' + (nn ? (nn.tone || '') : 'none') + '" data-act="log-goto" data-i="' + i + '">' +
          '<span class="log-no">' + (i + 1) + '</span>' +
          '<span class="log-c">' + color + '</span>' +
          '<span class="log-t">' + esc(nn ? nn.headline : '这手没有特别要讲的') + '</span>' +
          '</button>';
      }
      if (!rows) rows = '<p class="log-empty">还没有落子</p>';
      $('#dialog-root').innerHTML = '<div class="overlay">' +
        '<div class="sheet log-sheet">' +
        '<h2>提示记录</h2>' +
        '<p class="sub-tip">共 ' + notes.length + ' 手 · 点任意一手，回看教练当时怎么讲</p>' +
        '<div class="log-list">' + rows + '</div>' +
        '<div class="sheet-actions"><button class="btn ghost block" data-act="close-dialog">关闭</button></div>' +
        '</div></div>';
    });
  }

  function showKeyPoint(pt) {
    if (!game || !pt) return;
    var board = $('#game-board-wrap .board') || $('#classic-board-wrap .board');
    if (!board) return;
    var old = board.querySelector('.mark.ring.coach');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ring = document.createElement('span');
    ring.className = 'mark ring static coach';
    ring.style.left = posPct(game.size, pt[0]);
    ring.style.top = posPct(game.size, pt[1]);
    ring.style.width = cellPct(game.size, MARK_FACTOR.ring);
    ring.style.height = cellPct(game.size, MARK_FACTOR.ring);
    board.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 2600);
  }

  /* 复盘诊断：按当前查看手抢占窗口（±2 优先，其余每批 2 手），翻手时重算新窗口。
   * 只在「当前查看手的诊断从无到有」或「全部算完」时 render，其余批次静默后台算，
   * 避免每批全页重绘导致闪烁/滚动丢失/评价突然蹦出。 */
  function diagnoseAroundCurrent() {
    if (!reviewState.rev) return;
    var prevItems = (reviewState.diagnose && reviewState.diagnose.items) || [];
    var prevCurResult = null;
    for (var pi = 0; pi < prevItems.length; pi++) {
      if (prevItems[pi].moveNo === reviewState.index + 1) { prevCurResult = prevItems[pi].result; break; }
    }
    Coach.diagnoseTimeline(reviewState.rev, {
      index: reviewState.index,
      onBatch: function (state) {
        var done = !!(state && state.done);
        var items = state ? state.items : [];
        var curResult = null;
        for (var ci = 0; ci < items.length; ci++) {
          if (items[ci].moveNo === reviewState.index + 1) { curResult = items[ci].result; break; }
        }
        reviewState.diagnose = { analyzing: !done, items: items };
        if (curResult !== prevCurResult || done) render();
      }
    });
  }

  function startReview(rec, source, options) {
    var g = game;
    var fromRecord = null;
    var reviewSource = source || (rec ? 'review' : 'game');
    if (rec) {
      g = recordGame(rec, options);
      if (!g) { toast('这盘没有保存棋谱，无法复盘'); return; }
      fromRecord = rec;
    }
    if (!g || typeof Coach === 'undefined' || !Coach.reviewGame) { toast('暂时无法复盘'); return; }
    cancelAI();   /* 复盘期间冻结实战：电脑不再落子（决策①：不污染实际对局） */
    coachState.viewNo = 0;
    coachState.latestNo = 0;
    coachState.open = false;
    coachState.ask = false;
    coachState.stuck = false;
    coachState.collapsed = false;
    if (game) game._coachNotes = null;
    renderCoachPanel();
    toast('正在整理棋谱…');
    Coach.later(function () {
      var rev;
      try {
        rev = Coach.reviewGame(g.size, g.moves, {
          outcome: g.result ? g.result.outcome : null,
          komi: komiFor(g.size),
          strict: gameStore.settings.coachStrict === true,
          margin: (g.result && typeof g.result.black === 'number' && typeof g.result.white === 'number')
            ? g.result.black - g.result.white : null,
          setup: g.setup && Array.isArray(g.setup.stones) ? g.setup.stones : null
        });
      } catch (e) { toast('暂时无法复盘'); return; }
      closeDialog();
      if (fromRecord) liveGameBeforeReview = game;   /* 还原前先保住正在进行的那盘 */
      game = g;
      reviewReturnSource = reviewSource;
      reviewState = { active: true, size: rev.size, timeline: rev.timeline, index: 0, summary: rev.summary, keyPoint: null, alt: null, record: fromRecord, gid: g.gid || '', rev: rev, diagnose: { analyzing: true } };
      /* 复盘诊断：全量覆盖，优先当前手 ±2，之后每批 2 手；未算完显示「分析中…」 */
      diagnoseAroundCurrent();
      route.screen = reviewSource === 'review' ? 'review' : (reviewSource === 'classic' ? 'classic' : 'game');
      route.lobby = false;
      render();
    });
  }

  /* 退出复盘：按显式来源返回；实战当前局恢复后再接回电脑应手/结算弹窗 */
  function closeReview() {
    var rec = reviewState.record;
    var source = reviewReturnSource || (rec ? 'review' : 'game');
    var savedScroll = reviewReturnScroll;
    reviewReturnSource = null;
    reviewReturnScroll = 0;
    reviewState.active = false;
    reviewState.keyPoint = null;
    reviewState.alt = null;
    reviewState.record = null;
    reviewState.rev = null;
    if (typeof Coach !== 'undefined' && Coach.clearDiagSessions) Coach.clearDiagSessions();
    if (rec) {
      game = liveGameBeforeReview;
      liveGameBeforeReview = null;
      if (source === 'classic') { go('classic'); return; }
      if (source === 'review') {
        go('review');
        if (savedScroll) setTimeout(function () { window.scrollTo(0, savedScroll); }, 0);
        return;
      }
      route.screen = 'game';
      route.lobby = true;
      render();
      return;
    }
    render();
    if (game && game.over) showGameResultDialog();
    else if (game && game.turn === WHITE) maybeAIMove();
  }

  /* ---------------- 复盘中心：两类记录统一视图模型 ---------------- */

  function reviewTimeAt(value) {
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0;
  }

  function reviewOutcome(value) {
    return value === 'win' || value === 'loss' ? value : 'draw';
  }

  function reviewMoveCount(rec, fallbackLine) {
    if (rec && typeof rec.moves === 'number' && isFinite(rec.moves)) return Math.max(0, rec.moves);
    if (rec && rec.result && typeof rec.result.moveCount === 'number') return Math.max(0, rec.result.moveCount);
    return Array.isArray(fallbackLine) ? fallbackLine.length : 0;
  }

  function gameScoreSummary(rec, isClassic) {
    var result = (rec && rec.result) || {};
    var reason = isClassic ? (result.endKind || result.reason) : rec.reason;
    var score = isClassic ? result.score : rec;
    if (reason === 'resign') return '认输';
    if (reason === 'manual') return '手动结束';
    if (score && typeof score.black === 'number' && typeof score.white === 'number') {
      return '黑 ' + score.black + ' · 白 ' + score.white;
    }
    if (reason === 'score' || reason === 'pass' || (isClassic && result.reason === 'score')) return '数子';
    return isClassic ? '尝试结束' : '结束';
  }

  function classicNameForId(id) {
    if (!id || typeof Classic === 'undefined' || !Classic.getById) return '';
    var g = Classic.getById(id);
    return g && g.name ? g.name : '';
  }

  function buildReviewItems() {
    var items = [];
    gameStore.records.forEach(function (rec, index) {
      if (!rec || typeof rec !== 'object') return;
      var at = reviewTimeAt(rec.at);
      var moves = reviewMoveCount(rec, rec.line);
      items.push({
        kind: 'game', kindLabel: '对局', index: index, gid: rec.gid || '',
        at: at, size: rec.size, outcome: reviewOutcome(rec.result),
        moves: moves, noteCount: noteCountForGame(rec.gid || ''),
        classicId: '', classicName: '', category: '',
        title: (rec.size || '?') + ' 路 · ' + levelMeta(rec.difficulty).name,
        timeText: at ? fmtDateTime(at) : '时间未知',
        summary: gameScoreSummary(rec, false),
        canReview: hasReviewableLine(rec),
        rec: rec
      });
    });
    gameStore.routes.forEach(function (routeRec, index) {
      if (!routeRec || typeof routeRec !== 'object' || !routeRec.classicId) return;
      var at = reviewTimeAt(routeRec.at);
      var name = classicNameForId(routeRec.classicId) || '经典棋局（题目已不在题库）';
      var category = '';
      if (typeof Classic !== 'undefined' && Classic.getById) {
        var classic = Classic.getById(routeRec.classicId);
        category = classic && classic.category ? classic.category : '';
      }
      var result = routeRec.result || {};
      items.push({
        kind: 'classic', kindLabel: '经典', index: index, gid: routeRec.gid || '',
        at: at, size: routeRec.size, outcome: reviewOutcome(result.outcome),
        moves: reviewMoveCount(routeRec, routeRec.moves),
        noteCount: noteCountForGame(routeRec.gid || ''),
        classicId: routeRec.classicId, classicName: name, category: category,
        title: name + ' · ' + (routeRec.size || '?') + ' 路',
        timeText: at ? fmtDateTime(at) : '时间未知',
        summary: gameScoreSummary(routeRec, true),
        canReview: Array.isArray(routeRec.moves),
        rec: routeRec
      });
    });
    return items;
  }

  function reviewStableCompare(a, b) {
    if (a.kind !== b.kind) return a.kind === 'game' ? -1 : 1;
    return a.index - b.index;
  }

  function sortReviewItems(items, sort) {
    var list = items.slice();
    list.sort(function (a, b) {
      var av = a.at || 0, bv = b.at || 0;
      if (sort === 'time-asc') {
        if (!av || !bv) return av ? -1 : (bv ? 1 : reviewStableCompare(a, b));
        if (av !== bv) return av - bv;
        return reviewStableCompare(a, b);
      }
      if (sort === 'notes-desc' && a.noteCount !== b.noteCount) return b.noteCount - a.noteCount;
      if (sort === 'moves-desc' && a.moves !== b.moves) return b.moves - a.moves;
      if (!av || !bv) {
        if (av !== bv) return av ? -1 : 1;
        return reviewStableCompare(a, b);
      }
      if (av !== bv) return bv - av;
      return reviewStableCompare(a, b);
    });
    return list;
  }

  function filterReviewItems(items, f) {
    var now = Date.now();
    var dayMs = 7 * 24 * 60 * 60 * 1000;
    if (f.time === '30d') dayMs = 30 * 24 * 60 * 60 * 1000;
    return items.filter(function (it) {
      if (f.type !== 'all' && it.kind !== f.type) return false;
      if (f.classicId !== 'all' && it.classicId !== f.classicId) return false;
      if (f.size !== 'all' && String(it.size) !== String(f.size)) return false;
      if (f.result !== 'all' && it.outcome !== f.result) return false;
      if (f.category !== 'all' && (!it.category || it.category !== f.category)) return false;
      if (f.notes === 'has' && it.noteCount <= 0) return false;
      if (f.notes === 'none' && it.noteCount !== 0) return false;
      if (f.notes === '1-3' && (it.noteCount < 1 || it.noteCount > 3)) return false;
      if (f.notes === '4plus' && it.noteCount < 4) return false;
      if (f.time !== 'all' && (!it.at || it.at < now - dayMs)) return false;
      return true;
    });
  }

  function activeReviewFilterKeys(f) {
    return ['type', 'classicId', 'size', 'result', 'category', 'notes', 'time']
      .filter(function (k) { return f[k] !== 'all'; });
  }

  var REVIEW_FILTER_LABELS = {
    type: { all: '全部类型', game: '对局', classic: '经典' },
    result: { all: '全部胜负', win: '胜', loss: '负', draw: '和' },
    notes: { all: '全部笔记', has: '有笔记', none: '无笔记', '1-3': '1–3 条', '4plus': '4 条及以上' },
    time: { all: '全部时间', '7d': '最近 7 天', '30d': '最近 30 天' }
  };

  function reviewFilterTagLabel(key, value, items) {
    if (key === 'classicId') {
      var match = items.filter(function (it) { return it.classicId === value; })[0];
      return '棋局：' + (match ? match.classicName : value);
    }
    if (key === 'size') return value + ' 路';
    if (key === 'category') return '分类：' + value;
    var group = REVIEW_FILTER_LABELS[key];
    return group ? (key === 'type' ? '类型：' + group[value] : group[value]) : value;
  }

  function reviewRecordRowHtml(it) {
    var act = it.kind === 'game' ? 'record-open' : 'classic-route';
    var outcomeLabel = it.outcome === 'win' ? '胜' : (it.outcome === 'loss' ? '负' : '和');
    var noteTag = it.noteCount ? '<span class="rec-notes">记录 ' + it.noteCount + '</span>' : '';
    var go = it.canReview ? '<span class="rec-go">' + (it.kind === 'game' ? '复盘' : '回放') + '</span>' : '';
    return '<button class="record-row review-record-row' + (it.canReview ? '' : ' disabled') + '"' +
      ' data-act="' + act + '" data-kind="' + it.kind + '" data-index="' + it.index + '"' +
      ' data-gid="' + esc(it.gid) + '" data-at="' + (it.at || 0) + '" data-moves="' + it.moves + '">' +
      '<span class="rec-kind ' + it.kind + '">' + it.kindLabel + '</span>' +
      '<span class="rec-badge ' + it.outcome + '">' + outcomeLabel + '</span>' +
      '<span class="rec-info"><b>' + esc(it.title) + '</b>' +
      '<small>' + esc(it.timeText) + ' · ' + it.moves + ' 手 · ' + esc(it.summary) + noteTag + '</small></span>' +
      go + '</button>';
  }

  function reviewFilterOptionsHtml(key, options, value) {
    return options.map(function (o) {
      var ov = String(o.value);
      return '<button class="chip review-filter-chip' + (String(value) === ov ? ' on' : '') + '"' +
        ' data-act="review-filter-option" data-key="' + key + '" data-value="' + esc(ov) + '">' +
        esc(o.label) + '</button>';
    }).join('');
  }

  function reviewFilterGroupHtml(title, body) {
    return '<div class="review-filter-group"><h3>' + title + '</h3><div class="chip-row review-filter-options">' +
      body + '</div></div>';
  }

  function reviewFilterSheetHtml(items) {
    var f = reviewFilterDraft;
    var classicIds = [];
    var classicOptions = [{ value: 'all', label: '全部棋局' }];
    var sizes = [];
    items.forEach(function (it) {
      if (it.classicId && classicIds.indexOf(it.classicId) < 0) {
        classicIds.push(it.classicId);
        classicOptions.push({ value: it.classicId, label: it.classicName });
      }
      var sv = String(it.size);
      if (it.size && sizes.indexOf(sv) < 0) sizes.push(sv);
    });
    sizes.sort(function (a, b) { return Number(a) - Number(b); });
    var sizeOptions = [{ value: 'all', label: '全部路数' }].concat(sizes.map(function (s) {
      return { value: s, label: s + ' 路' };
    }));
    var categories = (typeof Classic !== 'undefined' && Classic.CLASSIC_CATEGORIES)
      ? Classic.CLASSIC_CATEGORIES : [];
    var categoryOptions = [{ value: 'all', label: '全部分类' }].concat(categories.map(function (c) {
      return { value: c, label: c };
    }));
    return '<div class="sheet review-filter-sheet">' +
      '<h2>筛选与排序</h2>' +
      reviewFilterGroupHtml('类型', reviewFilterOptionsHtml('type', [
        { value: 'all', label: '全部' }, { value: 'game', label: '对局' }, { value: 'classic', label: '经典' }
      ], f.type)) +
      reviewFilterGroupHtml('经典棋局', reviewFilterOptionsHtml('classicId', classicOptions, f.classicId)) +
      reviewFilterGroupHtml('路数', reviewFilterOptionsHtml('size', sizeOptions, f.size)) +
      reviewFilterGroupHtml('胜负', reviewFilterOptionsHtml('result', [
        { value: 'all', label: '全部' }, { value: 'win', label: '胜' },
        { value: 'loss', label: '负' }, { value: 'draw', label: '和' }
      ], f.result)) +
      reviewFilterGroupHtml('经典分类', reviewFilterOptionsHtml('category', categoryOptions, f.category)) +
      reviewFilterGroupHtml('笔记条数', reviewFilterOptionsHtml('notes', [
        { value: 'all', label: '全部' }, { value: 'has', label: '有笔记' },
        { value: 'none', label: '无笔记' }, { value: '1-3', label: '1–3 条' },
        { value: '4plus', label: '4 条及以上' }
      ], f.notes)) +
      reviewFilterGroupHtml('结束时间', reviewFilterOptionsHtml('time', [
        { value: 'all', label: '全部' }, { value: '7d', label: '最近 7 天' },
        { value: '30d', label: '最近 30 天' }
      ], f.time)) +
      reviewFilterGroupHtml('排序', reviewFilterOptionsHtml('sort', [
        { value: 'time-desc', label: '时间从新到旧' }, { value: 'time-asc', label: '时间从旧到新' },
        { value: 'notes-desc', label: '笔记从多到少' }, { value: 'moves-desc', label: '手数从多到少' }
      ], f.sort)) +
      '<div class="sheet-actions review-filter-actions">' +
      '<button class="btn primary block" data-act="review-filter-apply">应用筛选</button>' +
      '<button class="btn ghost block" data-act="review-filter-reset">重置全部</button>' +
      '<button class="btn ghost block" data-act="review-filter-cancel">取消</button>' +
      '</div></div>';
  }

  function openReviewFilterSheet() {
    reviewFilterDraft = Object.assign({}, reviewFilters);
    reviewFilterOpen = true;
    showDialog(reviewFilterSheetHtml(buildReviewItems()), 'overlay-clear');
  }

  function maybePromptReviewCleanup() {
    if (reviewPromptShown || reviewState.active) return;
    var count = countUnreviewableRecords(gameStore.records);
    if (count <= 0) { reviewPromptShown = true; return; }
    reviewPromptShown = true;
    showDialog(
      '<div class="sheet">' +
      '<h2>清理无法复盘的老记录？</h2>' +
      '<p>发现 ' + count + ' 条没有棋谱的老对局记录，无法逐手复盘。删除后不可恢复；这些记录上的复盘笔记会保留。</p>' +
      '<div class="sheet-actions">' +
      '<button class="btn danger block" data-act="review-purge-invalid-yes">删除这 ' + count + ' 条</button>' +
      '<button class="btn ghost block" data-act="review-purge-invalid-no">暂不删除</button>' +
      '</div></div>'
    );
  }

  function purgeUnreviewableRecords() {
    var before = gameStore.records.length;
    gameStore.records = gameStore.records.filter(hasReviewableLine);
    var removed = before - gameStore.records.length;
    if (removed > 0) {
      armEmptyPushAfterCleanup(removed);
      saveGameStore();
    }
    closeDialog();
    render();
    if (removed > 0) toast('已删除 ' + removed + ' 条无棋谱记录');
  }

  function viewReviewHub() {
    var allItems = buildReviewItems();
    var filtered = sortReviewItems(filterReviewItems(allItems, reviewFilters), reviewFilters.sort);
    var activeKeys = activeReviewFilterKeys(reviewFilters);
    var activeCount = activeKeys.length;
    var tags = activeKeys.map(function (key) {
      return '<button class="review-filter-tag" data-act="review-filter-remove" data-key="' + key + '">' +
        esc(reviewFilterTagLabel(key, reviewFilters[key], allItems)) + '<span aria-hidden="true">×</span></button>';
    }).join('');
    var typeCounts = { all: allItems.length, game: 0, classic: 0 };
    allItems.forEach(function (it) { typeCounts[it.kind]++; });
    var typeChips = ['all', 'game', 'classic'].map(function (type) {
      var label = type === 'all' ? '全部' : (type === 'game' ? '对局' : '经典');
      return '<button class="chip review-type-chip' + (reviewFilters.type === type ? ' on' : '') +
        '" data-act="review-type" data-type="' + type + '">' + label + ' · ' + typeCounts[type] + '</button>';
    }).join('');

    var listHtml;
    if (!allItems.length) {
      listHtml = '<div class="note-card review-empty"><h3>还没有对局或经典尝试</h3>' +
        '<p>去对局下一盘，或到经典棋局试一试，结束后就能在这里逐手复盘。</p>' +
        '<div class="review-empty-actions"><button class="btn primary" data-act="tab-game">去对局</button>' +
        '<button class="btn ghost" data-act="tab-classic">去经典</button></div></div>';
    } else if (!filtered.length) {
      listHtml = '<div class="note-card review-empty"><h3>没有符合条件的复盘记录</h3>' +
        '<p>试试放宽类型、时间或笔记条数条件。</p>' +
        '<button class="btn primary" data-act="review-filter-reset-empty">重置筛选</button></div>';
    } else {
      listHtml = '<div class="record-list review-record-list">' + filtered.map(reviewRecordRowHtml).join('') + '</div>';
    }

    return '' +
      '<div class="screen has-tabbar review-hub-screen">' +
      '<div class="topbar"><div class="topbar-title">复盘</div>' +
      '<div class="topbar-sub">共 ' + filtered.length + ' 局' +
      (filtered.length !== allItems.length ? ' · 全部 ' + allItems.length + ' 局' : '') + '</div></div>' +
      '<div class="review-toolbar">' +
      '<div class="chip-row review-type-row">' + typeChips + '</div>' +
      '<button class="btn ghost review-filter-button" data-act="review-filter-open">' +
      '筛选' + (activeCount ? '<span class="review-filter-count">' + activeCount + '</span>' : '') + '</button>' +
      '</div>' +
      (tags ? '<div class="review-active-filters">' + tags + '</div>' : '') +
      listHtml +
      '<p class="fade-note">复盘记录保存在本机；删除无棋谱老记录不会删除对应笔记。</p>' +
      '</div>';
  }

  function reviewStoneHtml(entry) {
    var alt = reviewState.alt;
    var board = alt ? alt.boardAfter : (entry ? entry.boardAfter : Go.createBoard(reviewState.size));
    var st = collectStones(board);
    var last = alt ? alt.move : (entry && entry.move ? entry.move : null);
    var kp = alt && alt.note && alt.note.keyPoint ? alt.note.keyPoint : reviewState.keyPoint;
    return boardHTML({
      size: reviewState.size,
      black: st.black,
      white: st.white,
      lastMove: last,
      targets: kp ? [kp] : [],
      play: false,
      animate: false
    });
  }

  /* 单条记录行 HTML（本手区与全盘区共用） */
  function reviewNoteRowHtml(n) {
    var label = n.kind === 'move' ? ('第 ' + n.moveNo + ' 手') : '整盘';
    var jump = n.kind === 'move' && n.moveNo > 0 && n.moveNo <= reviewState.timeline.length
      ? ' data-act="review-note-jump" data-move="' + n.moveNo + '"'
      : '';
    return '<div class="rv-note">' +
      '<button class="rv-note-main"' + (jump || ' data-act="review-note-none"') + '>' +
      '<span class="rv-note-head"><span class="rv-note-tag' + (n.kind === 'move' ? ' move' : '') + '">' + label + '</span>' +
      '<time>' + fmtDateTime(n.at) + '</time></span>' +
      '<span class="rv-note-text">' + esc(n.text) + '</span>' +
      '</button>' +
      '<button class="rv-note-edit" data-act="review-note-edit" data-id="' + esc(n.id) + '" title="编辑这条记录" aria-label="编辑这条记录">编辑</button>' +
      '<button class="rv-note-del" data-act="review-note-del" data-id="' + esc(n.id) + '" aria-label="删除这条记录">删除</button>' +
      '</div>';
  }

  /* 当前手数的记录：导航按钮下方，无外框，左竖线标记 */
  function reviewMoveNotesHtml() {
    var rs = reviewState;
    var moveNo = rs.index + 1;
    var list = notesForGame(rs.gid).filter(function (n) {
      return n.kind === 'move' && n.moveNo === moveNo;
    });
    if (!list.length) return '';
    list.sort(function (a, b) { return a.at - b.at; });
    var rows = list.map(reviewNoteRowHtml).join('');
    return '<div class="rv-move-notes">' +
      '<div class="section-title"><h2>第 ' + moveNo + ' 手 · 我的记录</h2><span>共 ' + list.length + ' 条</span></div>' +
      rows +
      '</div>';
  }

  /* 全盘记录：整盘 + 其他手数，分隔线隔开；点单手条跳到那一手 */
  function reviewAllNotesHtml() {
    var rs = reviewState;
    var moveNo = rs.index + 1;
    var list = notesForGame(rs.gid).filter(function (n) {
      return !(n.kind === 'move' && n.moveNo === moveNo);
    });
    if (!list.length) return '';
    var sorted = list.slice().sort(function (a, b) {
      if (a.kind !== b.kind) return a.kind === 'game' ? -1 : 1;
      if (a.kind === 'move' && a.moveNo !== b.moveNo) return a.moveNo - b.moveNo;
      return a.at - b.at;
    });
    var rows = sorted.map(reviewNoteRowHtml).join('');
    return '<div class="rv-notes rv-notes-all">' +
      '<div class="section-title"><h2>全盘记录</h2><span>点条目跳到那一手</span></div>' +
      rows +
      '</div>';
  }

  /* 空态：本手区与全盘区都无记录时显示 */
  function reviewNotesEmptyHtml() {
    return '<div class="rv-notes">' +
      '<div class="section-title"><h2>我的记录</h2><span>还没有记录</span></div>' +
      '<p class="rv-notes-empty">复盘时随时写下想法：可记整盘，也可记当前这一手，能反复追加。</p>' +
      '</div>';
  }

  function viewReview() {
    var rs = reviewState;
    var total = rs.timeline.length;
    var entry = total ? rs.timeline[rs.index] : null;
    var pills = '';
    for (var i = 0; i < total; i++) {
      pills += '<button class="rv-pill' + (i === rs.index ? ' on' : '') +
        (rs.timeline[i].illegal ? ' bad' : '') + '" data-act="review-goto" data-i="' + i + '">' + (i + 1) + '</button>';
    }
    if (!pills) pills = '<span class="rv-empty">还没有落子</span>';
    /* 先算当前手诊断结果：诊断就绪时只显示诊断卡，不重复显示单手笔记 */
    var diagResult = null;
    if (entry && !entry.illegal && entry.move && reviewState.diagnose) {
      var ditems0 = reviewState.diagnose.items || [];
      for (var di0 = 0; di0 < ditems0.length; di0++) {
        if (ditems0[di0].moveNo === rs.index + 1) { diagResult = ditems0[di0].result; break; }
      }
    }
    var noteHtml;
    if (diagResult) {
      noteHtml = '';
    } else if (entry && entry.illegal) {
      noteHtml = '<div class="note-card">这一手当时没能落子。</div>';
    } else if (entry && entry.note) {
      var n = entry.note;
      var cls = n.tone === 'bad' ? 'bad' : (n.tone === 'good' ? 'good' : '');
      noteHtml = '<div class="coach-card rv-hint ' + cls + '">' +
        '<div class="coach-head">第 ' + (rs.index + 1) + ' 手 · ' + (entry.color === BLACK ? '黑' : '白') + ' · ' + (entry.actor === 'user' ? '你下的' : '电脑下的') + '</div>' +
        '<div class="coach-line">' + esc(n.headline) + '</div>' +
        '<div class="coach-detail">' + esc(n.detail) + '</div>' +
        (n.keyPoint ? '<button class="btn ghost coach-key" data-act="review-key">看要点</button>' : '') +
        '</div>';
    } else {
      noteHtml = '<div class="note-card">这一手没有特别要讲的，可以继续翻看。</div>';
    }
    var canAlt = !!(entry && entry.boardBefore && entry.move && !entry.illegal);
    var altHtml = '';
    if (rs.alt) {
      var an = rs.alt.note;
      altHtml = '<div class="coach-card good rv-hint alt">' +
        '<div class="coach-head">换一手 · 第 ' + (rs.index + 1) + ' 手改下</div>' +
        '<div class="coach-line">' + (an ? esc(an.headline) : '换一条下法试试') + '</div>' +
        '<div class="coach-detail">' + (an ? esc(an.detail) : '电脑在同样局面给出的另一手，对比结果。') + '</div>' +
        '</div>';
    }
    /* 按手诊断结果：当前手有诊断结果则展示，未算完显示「分析中…」占位 */
    var diagHtml = '';
    if (diagResult) {
      var dcls = (diagResult.verdict === 'mistake' || diagResult.verdict === 'slow' || diagResult.verdict === 'blunder') ? 'bad' : (diagResult.verdict === 'good' ? 'good' : '');
      diagHtml = '<div class="coach-card rv-hint ' + dcls + ' diag-card">' +
        '<div class="coach-head">诊断 · 第 ' + (rs.index + 1) + ' 手</div>' +
        '<div class="coach-line">' + esc(diagResult.reason) + '</div>' +
        (diagResult.fix ? '<div class="coach-detail">建议改在' + Coach.coordName(rs.size, Array.isArray(diagResult.fix) ? diagResult.fix[0] : diagResult.fix.x, Array.isArray(diagResult.fix) ? diagResult.fix[1] : diagResult.fix.y) + '。</div>' : '') +
        '</div>';
    } else if (reviewState.diagnose && reviewState.diagnose.analyzing && entry && !entry.illegal && entry.move) {
      diagHtml = '<div class="coach-card rv-hint diag-card analyzing">' +
        '<div class="coach-head">诊断 · 第 ' + (rs.index + 1) + ' 手</div>' +
        '<div class="coach-line rs-analyzing">正在分析这一手与周围的走法，稍后给出评价。</div>' +
        '</div>';
    }
    var sum = rs.summary;
    function rsBlock(label, items, cls) {
      if (!items || !items.length) return '';
      /* F7：条目带 coords 时渲染「第 N 手（坐标）」；超 60 字截断省略 */
      var txt = items.map(function (p) {
        var head = '第 ' + p.moveNo + ' 手';
        if (p.coords && Coach && Coach.coordName) {
          head += '（' + Coach.coordName(reviewState.size, p.coords[0], p.coords[1]) + '）';
        }
        return head + ' ' + (p.text || '');
      }).join('；');
      if (txt.length > 60) txt = txt.slice(0, 60) + '…';
      return '<div class="rs-block ' + cls + '"><span class="rs-tag">' + esc(label) + '</span>' + esc(txt) + '</div>';
    }
    var analyzing = !reviewState.diagnose || reviewState.diagnose.analyzing;
    /* 模式归类块：按规则模式聚类的失分主题 */
    var patternHtml = '';
    if (sum && sum.themes && sum.themes.length) {
      var th = sum.themes.map(function (p) {
        return '<span class="rs-tag">' + esc(p.label) + '</span>' + esc(p.count);
      }).join(' ');
      patternHtml = '<div class="rs-block pattern"><span class="rs-tag">模式归类</span>' + esc(th) + '</div>';
    }
    /* 诊断定位块：主要失分点，带实际坐标与推荐坐标 */
    var trenderHtml = '';
    if (sum && sum.topLosses && sum.topLosses.length) {
      var tl = sum.topLosses.map(function (p) {
        var rec = '';
        if (p.recommended && typeof Coach === 'object' && Coach.coordName) {
          rec = '建议改在' + Coach.coordName(reviewState.size, p.recommended.x, p.recommended.y);
        }
        return '<div class="rs-tag">第 ' + p.moveNo + ' 手' + (p.pattern ? ' · ' + Coach.patternLabel(p.pattern) : '') + '</div>' +
          esc(p.text) + (rec ? ' <span class="rs-tag rec">' + rec + '</span>' : '');
      }).join('');
      trenderHtml = '<div class="rs-block trender">' + tl + '</div>';
    }
    var analyzingHtml = analyzing
      ? '<div class="rs-block analyzing"><span class="rs-tag">诊断中…</span><span class="rs-analyzing">正在分析本手与周围走法，稍后给出评价。</span></div>'
      : '';
    var sumHtml = sum
      ? '<div class="review-summary">' +
        '<div class="rs-line">' + esc(sum.overall) + '</div>' +
        '<div class="rs-advice">' + esc(sum.advice) + '</div>' +
        (sum.nextStep ? '<div class="rs-block nextstep"><span class="rs-tag">下一步</span>' + esc(sum.nextStep) + '</div>' : '') +
        rsBlock('你的亮点', sum.highlights, 'good') +
        rsBlock('你的问题', sum.mistakes, 'bad') +
        rsBlock('电脑的好棋', sum.aiGood, 'ai') +
        patternHtml +
        trenderHtml +
        analyzingHtml +
        '</div>'
      : '';
    var moveNotesHtml = reviewMoveNotesHtml();
    var allNotesHtml = reviewAllNotesHtml();
    var notesEmptyHtml = (!moveNotesHtml && !allNotesHtml) ? reviewNotesEmptyHtml() : '';
    return '' +
      '<div class="screen has-tabbar review-screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="review-close" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">复盘</div>' +
      '<span class="pill">共 ' + total + ' 手</span>' +
      '</div>' +
      '<div class="board-wrap review-board">' + reviewStoneHtml(entry) + '</div>' +
      '<div class="rv-timeline">' + pills + '</div>' +
      '<div class="review-nav">' +
      '<button class="btn ghost" data-act="review-prev"' + (rs.index <= 0 ? ' disabled' : '') + '>上一手</button>' +
      '<button class="btn ghost" data-act="review-note-game">记整盘</button>' +
      '<button class="btn ghost" data-act="review-note-move"' + (entry ? '' : ' disabled') + '>记 ' + (rs.index + 1) + ' 手</button>' +
      '<button class="btn ghost" data-act="review-next"' + (rs.index >= total - 1 ? ' disabled' : '') + '>下一手</button>' +
      (game && !game.over ? '<button class="btn ghost" data-act="review-close">返回实战</button>' : '') +
      '</div>' +
      moveNotesHtml +
      noteHtml +
      (canAlt ? '<div class="review-actions"><button class="btn ghost block" data-act="review-alt">如果换一手（看别的下法）</button></div>' : '') +
      altHtml +
      diagHtml +
      sumHtml +
      allNotesHtml +
      notesEmptyHtml +
      '</div>';
  }

  function handleGameTap(e) {
    if (!game || game.over) return;
    var asking = coachState.ask && coachAskTarget(currentCoachNote());
    if (!asking) {
      if (game.thinking) { toast('等电脑应一手'); return; }
      if (game.turn !== BLACK) return;
    }
    var b = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (!b) return;
    var rect = b.getBoundingClientRect();
    var size = game.size;
    var hit = BoardHit.hitPoint(rect, size, e.clientX, e.clientY, { margin: Number(b.dataset.margin) || 0 });
    if (!hit.valid) return;
    if (asking) { coachGuess(hit.x, hit.y); return; }
    gameApplyMove(hit.x, hit.y, BLACK);
  }

  function coachGuess(x, y) {
    var kp = coachAskTarget(currentCoachNote());
    if (!kp) { coachState.ask = false; renderCoachPanel(); return; }
    coachState.ask = false;
    coachState.open = true;
    if (kp[0] === x && kp[1] === y) {
      toast('好眼力，就是这里！');
    } else {
      toast('你点的是别处，看看老师为什么推荐 ●');
    }
    renderCoachPanel();
    showKeyPoint(kp);
  }

  function viewGame() {
    if (!game || route.lobby || game.over) return viewGameLobby();
    var size = game.size;
    var v = gameViewAt(coachState.viewNo);
    var stones = collectStones(v.board);
    var meta = levelMeta(game.difficulty);
    return '' +
      '<div class="screen has-tabbar game-screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="game-back" aria-label="返回">' + ICONS.back + '</button>' +
      '<div class="topbar-title">对局 · ' + size + ' 路</div>' +
      '<span class="pill">' + esc(meta.name) + '</span>' +
      '</div>' +
      '<div class="game-players">' +
      '<div class="gp' + (v.turn === WHITE ? ' active' : '') + '">' +
      '<span class="gp-stone w"></span><div><b>电脑</b><small>白棋 · 提 <span id="game-cap-w">' + v.captures.w + '</span> 子</small></div></div>' +
      '<div class="gp' + (v.turn === BLACK ? ' active' : '') + '">' +
      '<span class="gp-stone b"></span><div><b>' + esc(state.name || '你') + '</b><small>黑棋 · 提 <span id="game-cap-b">' + v.captures.b + '</span> 子</small></div></div>' +
      '</div>' +
      '<div class="board-wrap" id="game-board-wrap"><div id="game-board-holder">' + gameBoardHtml({
        black: stones.black, white: stones.white, lastMove: v.lastMove, historical: v.historical
      }) + '</div></div>' +
      '<div class="score-bar" id="game-score-bar">' +
      '<div class="score-bar-track"><span class="score-fill b" id="score-bar-b"></span><span class="score-fill w" id="score-bar-w"></span></div>' +
      '<div class="score-label" id="game-score-label">形势估算中…</div>' +
      '</div>' +
      '<div class="coach-panel" id="coach-panel" hidden></div>' +
      '<div class="play-status"><span class="dot' + (v.turn === WHITE ? ' white-dot' : '') + '"></span><span id="game-status-text">' + gameStatusText(v) + '</span></div>' +
      '<div class="game-tools">' +
      '<button class="btn ghost" data-act="game-undo">悔棋</button>' +
      '<button class="btn ghost" data-act="game-pass">停一手</button>' +
      '<button class="btn ghost" data-act="game-resign">认输</button>' +
      '<button class="btn ghost" data-act="game-restart">重开</button>' +
      '<button class="btn ghost" data-act="game-review">复盘</button>' +
      '<button class="btn ghost" data-act="game-coach-log">提示</button>' +
      '</div>' +
      '<p class="fade-note">你执黑先行，点交叉点落子。' + (size >= 13 ? '棋盘较大，落子前可以放大屏幕。' : '') + '</p>' +
      '</div>';
  }

  function viewGameLobby() {
    var s = gameStore.settings;
    var sizeChips = GAME_SIZES.map(function (n) {
      return '<button class="chip' + (s.size === n ? ' on' : '') + '" data-act="game-pick-size" data-size="' + n + '">' +
        n + ' 路' + (n === 5 || n === 7 ? '<small>推荐</small>' : '') + '</button>';
    }).join('');

    var diffChips = GAME_LEVELS.map(function (l) {
      return '<button class="chip diff' + (s.difficulty === l.id ? ' on' : '') + '" data-act="game-pick-level" data-level="' + l.id + '">' +
        '<b>' + l.name + '</b><small>' + l.desc + '</small></button>';
    }).join('');

    var resume = gameStore.current
      ? '<button class="btn jade block game-resume" data-act="game-resume">继续上一局（' + gameStore.current.size + ' 路）</button>'
      : '';

    return '' +
      '<div class="screen has-tabbar">' +
      '<div class="topbar"><div class="topbar-title">对局</div>' +
      '<div class="topbar-sub">和电脑下一盘 · 对局记录统一移到「复盘」</div></div>' +
      '<div class="game-hero">' +
      '<h2>和电脑下一盘</h2>' +
      '<p>你执黑先行。电脑会像初学者一样思考：先吃子、再自救，慢慢围空。</p>' +
      resume +
      '</div>' +
      '<div class="section-title"><h2>棋盘大小</h2><span>建议从 5 路、7 路开始</span></div>' +
      '<div class="chip-row">' + sizeChips + '</div>' +
      '<div class="section-title"><h2>电脑水平</h2><span>入门最友好</span></div>' +
      '<div class="chip-row">' + diffChips + '</div>' +
      '<div class="section-title"><h2>教练提示</h2><span>每手都能问老师</span></div>' +
      '<div class="chip-row">' +
      '<button class="chip' + (s.coachMode !== 'manual' ? ' on' : '') + '" data-act="game-coach-mode" data-mode="auto">明棋<small>每手都讲</small></button>' +
      '<button class="chip' + (s.coachMode === 'manual' ? ' on' : '') + '" data-act="game-coach-mode" data-mode="manual">先想后看<small>点开才讲</small></button>' +
      '</div>' +
      '<div class="setting-list">' +
      '<div class="setting-row"><div><b>复盘语言</b><small>默认说人话，严格模式会直接点出败着</small></div>' +
      '<button class="chip' + (s.coachStrict ? ' on' : '') + '" data-act="coach-strict" data-v="' + (s.coachStrict ? 0 : 1) + '">' + (s.coachStrict ? '严格' : '宽松') + '</button></div>' +
      '<div class="setting-row"><div><b>自动全盘复盘</b><small>对局结束自动进入复盘</small></div>' +
      '<button class="chip' + (s.coachAutoReview ? ' on' : '') + '" data-act="coach-auto-review" data-v="' + (s.coachAutoReview ? 0 : 1) + '">' + (s.coachAutoReview ? '开' : '关') + '</button></div>' +
      '</div>' +
      '<button class="btn primary block" style="margin-top:20px" data-act="game-start">开始对局</button>' +
      '<p class="fade-note">对局记录和设置保存在本机，不影响学习进度；历史对局请在底部「复盘」查看。</p>' +
      '</div>';
  }

  function showGameResultDialog() {
    if (!game || !game.result) return;
    var r = game.result;
    var title, detail, medalCls = 'win-medal', medalTxt = ICONS.check;

    if (r.reason === 'resign') {
      title = '这盘认输了';
      medalCls += ' fail';
      medalTxt = '负';
      detail = '认输也记在战绩里。下一盘试着先保住自己的棋。';
    } else if (r.outcome === 'win') {
      title = '你赢了！';
      detail = '黑棋 ' + r.black + ' 目，白棋 ' + r.white + ' 目（含贴目 ' + r.komi + '）。';
    } else if (r.outcome === 'loss') {
      title = '电脑赢下这盘';
      medalCls += ' fail';
      medalTxt = '负';
      detail = '黑棋 ' + r.black + ' 目，白棋 ' + r.white + ' 目（含贴目 ' + r.komi + '）。看清被吃掉的地方，再来一局。';
    } else {
      title = '平局';
      detail = '黑棋 ' + r.black + ' 目，白棋 ' + r.white + ' 目。';
    }
    var breakdown = '';
    if (r.reason === 'score') {
      detail += '<br><span class="sub-tip">点目为估算：棋子数加围空。</span>';
      /* 明细：活子 / 围空 / 死子 / 贴目 */
      breakdown += '<div class="score-breakdown">' +
        '<div><span>活子</span><b>黑 ' + r.stones.b + ' · 白 ' + r.stones.w + '</b></div>' +
        '<div><span>围空</span><b>黑 ' + r.territory.b + ' · 白 ' + r.territory.w + '</b></div>' +
        '<div><span>死子</span><b>黑 ' + r.dead.b + ' · 白 ' + r.dead.w + '</b></div>' +
        '<div><span>贴目</span><b>白 + ' + r.komi + '</b></div>' +
        '</div>';
      /* 可选死子高亮：半透明显示被判死的棋子（估算） */
      var st = collectStones(game.board);
      breakdown += '<div class="result-board">' +
        boardHTML({ size: game.size, black: st.black, white: st.white, dead: game.deadSet || {} }) +
        '</div><p class="sub-tip center">半透明棋子为估算死子</p>';
    }

    showDialog(
      '<div class="sheet">' +
      '<div class="' + medalCls + '">' + medalTxt + '</div>' +
      '<h2>' + title + '</h2>' +
      '<p>' + detail + '</p>' +
      breakdown +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="game-again">再来一局</button>' +
      '<button class="btn ghost block" data-act="game-review">复盘这盘</button>' +
      '<button class="btn ghost block" data-act="game-lobby">换个棋盘</button>' +
      '</div>' +
      '</div>'
    );
  }

  /* ---------------- 经典棋局（批次 2） ---------------- */

  /* 列表筛选维度：棋盘 9/13/19 + 分类（做活/提子/连接/杀棋）
   * 分类取值自 classics.js 的 CLASSIC_CATEGORIES，新增题若不标注则兜底「全部」 */
  var CLASSIC_FILTER_SIZES = [
    { id: 'all', name: '全部' },
    { id: '9', name: '9 路' },
    { id: '13', name: '13 路' },
    { id: '19', name: '19 路' }
  ];
  var CLASSIC_FILTER_CATEGORIES = (typeof Classic !== 'undefined' && Classic.CLASSIC_CATEGORIES ? Classic.CLASSIC_CATEGORIES : []).map(function (c) {
    return { id: c, name: c };
  });

  function classicMatchesFilter(g, f) {
    if (f.size !== 'all' && String(g.size) !== f.size) return false;
    if (f.category && f.category !== 'all' && (g.category || '') !== f.category) return false;
    return true;
  }

  function classicPlayCount(id) {
    var n = 0;
    for (var i = 0; i < gameStore.routes.length; i++) {
      if (gameStore.routes[i].classicId === id) n++;
    }
    return n;
  }

  /* 小棋盘缩略：只画摆子，不带交互 */
  function classicMiniBoard(g) {
    var black = [], white = [];
    for (var i = 0; i < g.setup.length; i++) {
      var s = g.setup[i];
      if (s[0] === BLACK) { black.push([s[1] - 1, s[2] - 1]); }
      else { white.push([s[1] - 1, s[2] - 1]); }
    }
    return boardHTML({ size: g.size, black: black, white: white, fig: true, mini: true });
  }

  /* 是否存在该局的进行中尝试（已下过手、未结束）：用于「继续当前 / 重新开始」判断 */
  function classicInProgress(id) {
    if (game && game.classic && !game.over && game.classic.id === id && game.moves.length > 0) return true;
    var cur = gameStore.current;
    return !!(cur && cur.classic && cur.classic.id === id && Array.isArray(cur.moves) && cur.moves.length > 0);
  }

  /* 点击局卡进入对弈：若该局已有进行中尝试，询问继续还是重开 */
  function classicOpenConfirmed(id) {
    var g = Classic.getById(id);
    if (!g) { go('classic'); return; }
    if (classicInProgress(id)) {
      showConfirmDiscard(
        '这局还有进行中的尝试',
        '你可以继续当前这盘，或丢弃当前尝试、重新开始。',
        '重新开始',
        function () { startClassic(id); }
      );
      return;
    }
    startClassic(id);
  }

  /* 摆好固定局面开一局：setup 静默写盘（不判提子/自杀），黑先 */
  function startClassic(id) {
    var g = Classic.getById(id);
    if (!g) { go('classic'); return; }
    cancelAI();
    var setupStones = g.setup.slice();
    game = {
      size: g.size,
      difficulty: gameStore.settings.difficulty || 'beginner',
      gid: newGid(),
      setup: { stones: setupStones },
      classic: { id: g.id, setup: setupStones },
      classicGame: g,
      board: null,
      moves: [],
      captures: { b: 0, w: 0 },
      lastMove: null,
      koPoint: null,
      turn: g.toMove,
      over: false,
      thinking: false,
      passStreak: 0,
      deadSet: {}
    };
    game.board = baseBoardFromGame(game);
    /* 目标状态机：开局初始化，记录目标块初始棋子等 */
    game.goalState = Classic.initGoal(g.objective, game.board);
    coachState.viewNo = 0; coachState.latestNo = 0; coachState.open = false;
    coachState.ask = false; coachState.stuck = false; coachState.collapsed = false;
    lastScoreMoves = null;
    persistGame();
    closeDialog();
    go('classic-game');
    maybeAIMove();
  }

  /* 路线记录：本盘结束存一条尝试（最近 50 条，超出丢最旧） */
  function pushClassicRoute() {
    if (!game || !game.classic) return;
    var goal = mapGoalResult(game.goalState);
    gameStore.routes.push({
      gid: game.gid || ('g' + Date.now()),
      classicId: game.classic.id,
      size: game.size,
      setup: game.classic.setup,
      moves: game.moves.slice(),
      result: {
        outcome: game.result.outcome,
        reason: game.result.reason,
        endKind: game.result.endKind || 'pass',
        moveCount: game.moves.length,
        goal: goal.goal,
        goalAt: goal.goalAt,
        difficulty: game.difficulty || 'intermediate',
        score: game.result && typeof game.result.black === 'number'
          ? { black: game.result.black, white: game.result.white }
          : null
      },
      at: Date.now()
    });
    gameStore.routes = gameStore.routes.slice(-50);
  }

  /* 局中目标态映射为结算态：achieved→achieved，failed→failed，
     pending→unresolved（未决，非死活结论），unknown→unknown。 */
  function mapGoalResult(goalState) {
    var st = (goalState && goalState.state) || 'unknown';
    if (st === 'achieved' || st === 'failed' || st === 'unresolved' || st === 'unknown') {
      return {
        goal: {
          type: (goalState && goalState.type) || 'unknown',
          state: st,
          title: (goalState && goalState.title) || ''
        },
        goalAt: st === 'achieved' ? (goalState && goalState.achievedAt) || null
          : (st === 'failed' ? (goalState && goalState.failedAt) || null : null)
      };
    }
    return {
      goal: { type: (goalState && goalState.type) || 'unknown', state: 'unresolved', title: '' },
      goalAt: null
    };
  }

  /* 结束本盘：reason = score（围棋规则结束：认输 / 双方连续 pass）/ manual（手动结束）。
     结算口径统一数子（中国规则：子 + 围空 + 贴目），与普通对局 endGameByScore 同口径，
     不跑死活判定，Go.analyzeLife 不参与经典局结算。
     opts.forceLoss：认输等强制负场景，直接记 loss，不依赖数子结果；opts.endKind 记录结束类型（resign/pass/manual）。 */
  function classicSettle(reason, opts) {
    opts = opts || {};
    if (!game || game.over || !game.classicGame) return;
    cancelAI();
    game.over = true;
    var komi = komiFor(game.size);
    game.deadSet = computeDeadSet(game.board);
    var sc = GoAI.estimate(game.board, komi, game.deadSet);
    var black = sc.black;
    var white = sc.white;
    var outcome = opts.forceLoss ? 'loss'
      : (black > white ? 'win' : (white > black ? 'loss' : 'draw'));
    /* 结算时把未终结的 pending 目标态映射为 unresolved（未决，非死活结论） */
    if (game.goalState && game.goalState.state === 'pending') {
      game.goalState = Classic.updateGoal(game.board, game.goalState);
      if (game.goalState.state === 'pending') game.goalState.state = 'unresolved';
    }
    game.result = {
      outcome: outcome,
      reason: reason,
      endKind: opts.endKind || (reason === 'manual' ? 'manual' : 'pass'),
      moveCount: game.moves.length,
      black: black,
      white: white,
      komi: komi,
      stones: { b: sc.stones.b, w: sc.stones.w },
      territory: { b: sc.territory.b, w: sc.territory.w },
      dead: sc.dead
    };
    pushClassicRoute();
    gameStore.current = null;
    saveGameStore();
    render();
    showClassicResultDialog();
  }

  /* 轻教练形势条：基于当前局面讲形势，不剧透正解。
     light=轻提示（默认）；answer=点出要点；off=关闭 */
  function classicCoachNote() {
    if (!game || game.over) return null;
    ensureCoachNotes(game, game.moves.length);
    var notes = game._coachNotes || [];
    /* 回看历史时取该手讲稿，保证提示与棋盘一致 */
    if (coachState.viewNo > 0 && coachState.viewNo <= notes.length && notes[coachState.viewNo - 1]) {
      return notes[coachState.viewNo - 1];
    }
    for (var i = notes.length - 1; i >= 0; i--) {
      if (notes[i]) return notes[i];
    }
    try {
      var focus = null;
      if (game.goalState && game.goalState.state !== 'unknown') {
        focus = {
          type: game.goalState.type,
          color: game.goalState.color,
          anchors: game.goalState.anchors,
          state: game.goalState.state,
          fact: game.classicGame.objective ? game.classicGame.objective.title : ''
        };
      }
      return Coach.buildSituationNote(game.board, { color: game.turn, komi: komiFor(game.size), focus: focus });
    } catch (e) { return null; }
  }

  function renderClassicBoard() {
    if (!game) return;
    var holder = $('#classic-board-holder');
    if (!holder) return;
    var v = gameViewAt(coachState.viewNo);
    var st = collectStones(v.board);
    var marks = [];
    var kp = null;
    if (classicCoachMode === 'answer' && !v.historical) {
      var note = classicCoachNote();
      if (note && note.keyPoint) kp = note.keyPoint;
    }
    if (kp) marks.push({ kind: 'ring', x: kp[0], y: kp[1] });
    holder.innerHTML = boardHTML({
      size: game.size,
      black: st.black,
      white: st.white,
      lastMove: v.lastMove,
      marks: marks,
      play: !v.historical,
      animate: true
    });
    var s = $('#classic-status-text');
    if (s) s.innerHTML = gameStatusText(v);
    renderClassicCoach();
  }

  /* 刷新经典棋局教练条（翻看历史时同步显示对应手数与「回到当前」） */
  function renderClassicCoach() {
    var slot = $('#classic-coach-slot');
    if (!slot) return;
    slot.innerHTML = classicCoachBarHtml();
  }

  function classicCoachBarHtml() {
    if (classicCoachMode === 'off') return '';
    var note = classicCoachNote();
    if (!note) return '';
    var cls = note.tone === 'bad' ? 'bad' : (note.tone === 'good' ? 'good' : '');
    var viewNo = coachState.viewNo;
    var latest = game ? game.moves.length : 0;
    var stepping = viewNo > 0 && viewNo < latest;
    var head = '教练 · 形势' + (stepping ? ' · 第 ' + viewNo + ' 手' : '');
    var kpHint = (classicCoachMode === 'answer' && note.keyPoint)
      ? '<div class="sub-tip">推荐要点在棋盘 ● 处，试试先想再点。</div>' : '';
    var nav = stepping ? '<div class="coach-row">' +
      '<button class="btn ghost" data-act="classic-coach-prev"' + (viewNo <= 1 ? ' disabled' : '') + '>‹</button>' +
      '<button class="btn ghost coach-key" data-act="classic-coach-latest">回到当前</button>' +
      '<button class="btn ghost" data-act="classic-coach-next"' + (viewNo >= latest ? ' disabled' : '') + '>›</button>' +
      '</div>' : '';
    return '<div class="classic-coach coach-card ' + cls + '">' +
      '<div class="coach-head">' + esc(head) + '</div>' +
      '<div class="coach-line">' + esc(note.headline) + '</div>' +
      '<div class="coach-detail">' + esc(note.detail) + '</div>' +
      kpHint + nav + '</div>';
  }

  /* 目标短文案：列表页卡片用，从 objective 取 */
  function goalShortText(g) {
    var o = g.objective;
    if (!o) return '黑先';
    if (o.title) return o.title;
    if (o.type === 'capture') return '提子';
    if (o.type === 'make-eyes') return '做活';
    if (o.type === 'connect') return '连接';
    return '黑先';
  }

  function viewClassic() {
    var sizes = CLASSIC_FILTER_SIZES.map(function (s) {
      return '<button class="chip' + (classicFilter.size === s.id ? ' on' : '') +
        '" data-act="classic-filter-size" data-size="' + s.id + '">' + s.name + '</button>';
    }).join('');

    var cats = [{ id: 'all', name: '全部' }].concat(CLASSIC_FILTER_CATEGORIES).map(function (c) {
      return '<button class="chip' + (classicFilter.category === c.id ? ' on' : '') +
        '" data-act="classic-filter-category" data-category="' + esc(c.id) + '">' + c.name + '</button>';
    }).join('');

    var games = CLASSIC_GAMES.filter(function (g) {
      return classicMatchesFilter(g, classicFilter);
    });

    var cards = games.map(function (g) {
      var goalTxt = goalShortText(g);
      return '<button class="classic-card" data-act="classic-open" data-id="' + g.id + '">' +
        '<div class="classic-thumb">' + classicMiniBoard(g) + '</div>' +
        '<div class="classic-info">' +
        '<b>' + esc(g.name) + '</b>' +
        '<small>' + esc(g.source) + '</small>' +
        '<span class="classic-meta">' + g.size + ' 路 · ' + esc(goalTxt) +
        ' · ' + esc(g.category || '综合') +
        ' · 已试 ' + classicPlayCount(g.id) + ' 次</span>' +
        '</div>' +
        '<span class="classic-go">对弈</span>' +
        '</button>';
    }).join('');

    if (!cards) {
      cards = '<div class="note-card" style="margin-top:16px"><h3>这个筛选下还没有棋局</h3>' +
        '<p>换个棋盘看看。</p></div>';
    }

    return '' +
      '<div class="screen has-tabbar classic-screen">' +
      '<div class="topbar"><div class="topbar-title">经典棋局</div>' +
      '<div class="topbar-sub">固定局面反复试走 · 同一盘棋，无数种下法</div></div>' +
      '<div class="chip-row classic-filter-row">' + sizes + '</div>' +
      '<div class="chip-row classic-filter-row">' + cats + '</div>' +
      '<div class="classic-list">' + cards + '</div>' +
      '<p class="fade-note">做过的尝试和路线回放统一移到底部「复盘」。</p>' +
      '</div>';
  }

  /* 目标卡：经典对弈页显示当前目标与达成状态（5 态） */
  function classicGoalCardHtml() {
    if (!game || !game.classicGame) return '';
    var g = game.classicGame;
    var o = g.objective || {};
    var st = (game.goalState && game.goalState.state) || 'unknown';
    var label = Classic.GOAL_LABELS[st] || '未知';
    var cls = st === 'achieved' ? 'goal-achieved' : (st === 'failed' ? 'goal-failed' : (st === 'pending' ? 'goal-pending' : 'goal-unknown'));
    var fact = Classic.goalFactText(game.board, o, game.goalState);
    return '<div class="goal-card ' + cls + '">' +
      '<div class="goal-head"><b>目标</b><span class="goal-state">' + esc(label) + '</span></div>' +
      '<div class="goal-text">' + esc(o.title || '未定义目标') + '</div>' +
      '<div class="goal-fact">' + esc(fact) + '</div>' +
      '</div>';
  }

  function viewClassicGame() {
    if (!game || !game.classicGame) { go('classic'); return ''; }
    var g = game.classicGame;
    var v = gameViewAt(coachState.viewNo);
    var diffChips = GAME_LEVELS.map(function (l) {
      return '<button class="chip diff' + (game.difficulty === l.id ? ' on' : '') +
        '" data-act="classic-diff" data-level="' + l.id + '">' +
        '<b>' + l.name + '</b><small>' + l.desc + '</small></button>';
    }).join('');

    var coachChips = '' +
      '<button class="chip' + (classicCoachMode === 'light' ? ' on' : '') +
        '" data-act="classic-coach-mode" data-mode="light">轻提示</button>' +
      '<button class="chip' + (classicCoachMode === 'answer' ? ' on' : '') +
        '" data-act="classic-coach-mode" data-mode="answer">推荐要点</button>' +
      '<button class="chip' + (classicCoachMode === 'off' ? ' on' : '') +
        '" data-act="classic-coach-mode" data-mode="off">关闭</button>';

    return '' +
      '<div class="screen classic-game-screen">' +
      '<div class="topbar">' +
      '<button class="icon-btn" data-act="classic-back" aria-label="返回列表">' + ICONS.back + '</button>' +
      '<div class="topbar-title">' + esc(g.name) + '</div>' +
      '<span class="pill">' + g.size + ' 路</span>' +
      '</div>' +
      '<p class="classic-brief">' + esc(g.brief || '') + '</p>' +
      classicGoalCardHtml() +
      '<div class="section-title"><h2>难度</h2><span>入门最友好</span></div>' +
      '<div class="chip-row">' + diffChips + '</div>' +
      '<div class="board-scroll" id="classic-board-wrap"><div id="classic-board-holder"></div></div>' +
      '<div id="classic-coach-slot">' + classicCoachBarHtml() + '</div>' +
      '<div class="play-status"><span class="dot' + (v.turn === WHITE ? ' white-dot' : '') + '"></span>' +
      '<span id="classic-status-text">' + gameStatusText(v) + '</span></div>' +
      '<div class="chip-row classic-coach-row">' + coachChips + '</div>' +
      '<div class="game-tools classic-tools">' +
      '<button class="btn ghost" data-act="classic-undo">悔棋</button>' +
      '<button class="btn ghost" data-act="classic-pass">停一手</button>' +
      '<button class="btn ghost" data-act="classic-resign">认输</button>' +
      '<button class="btn ghost" data-act="classic-end">结束本盘</button>' +
      '<button class="btn ghost" data-act="classic-again">再来一盘</button>' +
      '<button class="btn ghost" data-act="classic-switch">换局</button>' +
      '<button class="btn ghost" data-act="classic-coach-log">提示</button>' +
      '</div>' +
      '<p class="fade-note">你执黑先行，电脑执白。悔棋会撤回到你上一次落子之前。' +
      (game.size >= 13 ? '棋盘较大，可以上下左右滑动。' : '') + '</p>' +
      '</div>';
  }

  function showClassicResultDialog() {
    if (!game || !game.result) return;
    var r = game.result;
    var title, detail, medalCls = 'win-medal', medalTxt = ICONS.check;
    if (r.endKind === 'resign') {
      title = '认输';
      medalCls += ' fail';
      medalTxt = '认';
      detail = '你选择认输，本盘记负。共 ' + r.moveCount + ' 手。';
    } else if (r.outcome === 'win') {
      title = '黑胜';
      medalTxt = '胜';
      detail = '共 ' + r.moveCount + ' 手。';
    } else if (r.outcome === 'loss') {
      title = '白胜';
      medalCls += ' fail';
      medalTxt = '败';
      detail = '共 ' + r.moveCount + ' 手，换个下法再来一次。';
    } else {
      title = '和局';
      medalTxt = '和';
      detail = '共 ' + r.moveCount + ' 手。';
    }

    /* 目标结果区块：5 态，未决/未知与达成/未达成严格区分 */
    var gst = (game.goalState && game.goalState.state) || 'unknown';
    var gLabel = Classic.GOAL_LABELS[gst] || '未知';
    var gCls = gst === 'achieved' ? 'goal-achieved' : (gst === 'failed' ? 'goal-failed' : (gst === 'pending' ? 'goal-pending' : 'goal-unknown'));
    var gTitle = (game.classicGame && game.classicGame.objective && game.classicGame.objective.title) || '目标';
    var goalBlock = '<div class="sheet-block">' +
      '<div class="block-title">目标结果</div>' +
      '<div class="goal-card ' + gCls + '">' +
      '<div class="goal-head"><b>' + esc(gTitle) + '</b><span class="goal-state">' + esc(gLabel) + '</span></div>' +
      '<div class="goal-fact">' + esc(Classic.goalFactText(game.board, game.classicGame.objective, game.goalState)) + '</div>' +
      '</div></div>';

    /* 数子参考区块：与目标并列展示，不再只有数子 */
    var scoreBlock = '<div class="sheet-block">' +
      '<div class="block-title">数子参考</div>' +
      '<p class="sheet-detail">黑 ' + r.black + ' 子，白 ' + r.white + ' 子（贴目 ' + r.komi + '）。' +
      '中国规则数子口径，仅作参考，不作为目标达成结论。</p></div>';

    showDialog(
      '<div class="sheet">' +
      '<div class="' + medalCls + '">' + medalTxt + '</div>' +
      '<h2>' + title + '</h2>' +
      '<p>' + detail + '</p>' +
      goalBlock + scoreBlock +
      '<div class="sheet-actions">' +
      '<button class="btn primary block" data-act="classic-again">再来一盘</button>' +
      '<button class="btn ghost block" data-act="classic-switch">换局</button>' +
      '<button class="btn ghost block" data-act="classic-routes">看路线</button>' +
      '</div>' +
      '</div>'
    );
  }

  /* 回放一条路线：复用复盘（recordGame 支持 setup 还原初始局面） */
  function openClassicRoute(idx, source) {
    var r = gameStore.routes[idx];
    if (!r) { toast('这条尝试已经不在了'); return; }
    var rec = {
      gid: r.gid || ('g' + r.at),
      size: r.size,
      line: r.moves.slice(),
      setup: { stones: r.setup },
      reason: r.result.reason,
      result: r.result.outcome
    };
    /* 经典路线允许 0 着手（例如立即认输），固定局面本身就是合法复盘内容。
       给 recordGame 一个明确的 classic 来源，不改变普通记录非空 line 标准。 */
    startReview(rec, source || 'review', { allowEmpty: true });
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

  function swReg() {
    try {
      if (window.__weiqiSW) return window.__weiqiSW;
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg) window.__weiqiSW = reg;
        }).catch(function () {});
      }
    } catch (e) {}
    return window.__weiqiSW || null;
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

  /* 手动检查更新：强制浏览器比对 sw.js，有新版本由事件监听自动提示 */
  function checkUpdate() {
    var reg = swReg();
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
    var reg = swReg();
    if (reg) {
      bindSWUpdate(reg);
      /* 每次启动强制重新比对 sw.js：iOS 主屏 PWA 的自动检查可能延迟，
       * 显式 update() 保证每次打开都拿到最新版本号 */
      try { reg.update().catch(function () {}); } catch (e) {}
      return;
    }
    window.__weiqiSWReady = function (r) { bindSWUpdate(r); };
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
  /* 待确认对话框确认后要执行的动作（重开 / 换局等会丢弃当前尝试的操作） */
  var pendingAction = null;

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

  function downloadSave(blob, name) {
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
    toast(ok ? '已导出存档 JSON' : '已生成存档文本');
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
    state = loadState(payload.study);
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
      row('me-records-trash', '回收站', reviewNoteIdsInTrash().length + ' 条') +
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
      case 'review': html = reviewState.active ? viewReview() : viewReviewHub(); break;
      case 'classic': html = reviewState.active ? viewReview() : viewClassic(); break;
      case 'classic-game': html = viewClassicGame(); break;
      case 'me': html = viewMe(); break;
      default: html = viewHome();
    }
    $('#app').innerHTML = html;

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

    if ((route.screen === 'game' || route.screen === 'classic-game') && !route.lobby && !reviewState.active && game && !game.over && game.turn === WHITE && !game.thinking) {
      setTimeout(function () { maybeAIMove(); }, 140);
    }
  }

  function saveName(name) {
    state.name = (name || '').trim().slice(0, 12) || '小棋手';
    saveState();
  }

  function openLesson(id, step) {
    var lesson = LESSON_MAP[id];
    if (!lesson) return;
    if (lesson.tree) treeSession = null;
    markLast({ screen: 'lesson', lessonId: id, step: step || 0 });
    closeDialog();
    go('lesson', { lessonId: id, step: step || 0 });
  }

  function completeLesson(lesson) {
    var wasDone = !!state.lessons[lesson.id];
    state.lessons[lesson.id] = true;
    markLast({ screen: 'path' });
    treeSession = null;

    var next = nextStepAfter('teach', lesson.id);
    var primary;
    if (next && next.kind === 'practice') {
      var lv = LEVEL_MAP[next.id];
      primary = '<button class="btn primary block" data-act="open-level" data-id="' + next.id + '">马上练一练</button>';
    } else if (next && next.kind === 'teach') {
      var nl = LESSON_MAP[next.id];
      primary = '<button class="btn primary block" data-act="open-lesson" data-id="' + next.id + '" data-step="0">继续下一课</button>';
    } else {
      primary = '<button class="btn primary block" data-act="tab-path">回到学习路径</button>';
    }

    var body;
    if (lesson.tree) {
      body = '<div class="tree-summary">' +
        '<div class="ts-item"><span class="ts-label">目标</span><span class="ts-text">' + esc(lesson.subtitle) + '</span></div>' +
        '<div class="ts-item"><span class="ts-label">关键</span><span class="ts-text">' + esc(lesson.tree.conclusion || '') + '</span></div>' +
        '</div>';
    } else {
      body = '<p>' + esc(lesson.subtitle) + '<br>趁热打铁，马上去棋盘上练一手。</p>';
    }

    showDialog(
      '<div class="sheet">' +
      '<div class="win-medal">' + ICONS.check + '</div>' +
      '<h2>' + (wasDone ? '又复习了一遍' : '这个知识点学完了') + '</h2>' +
      body +
      '<div class="sheet-actions">' + primary +
      '<button class="btn ghost block" data-act="tab-path">回到路径</button>' +
      '</div>' +
      '</div>'
    );
  }

  function replayLevel(id) {
    closeDialog();
    if (!isPracticeUnlocked(id)) { toast('先通过前面的练习吧'); return; }
    startLevel(id, null);
  }

  function openLevel(id) {
    if (!isPracticeUnlocked(id)) { toast('先通过前面的练习，才能挑战这里'); return; }
    closeDialog();
    startLevel(id, null);
  }

  /* ---------------- 事件绑定 ---------------- */

  document.addEventListener('click', function (e) {
    var boardEl = e.target.closest ? e.target.closest('.board[data-play]') : null;
    if (boardEl) {
      if (route.screen === 'game' || route.screen === 'classic-game') handleGameTap(e);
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
        gameStore.settings.difficulty = btn.dataset.level || 'beginner';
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
      case 'game-start':
        startGame(gameStore.settings.size, gameStore.settings.difficulty);
        break;
      case 'game-resume':
        if (!game) game = restoreGame(gameStore.current);
        go('game');
        break;
      case 'game-back':
        closeDialog();
        gameStore.current = game && !game.over
          ? { size: game.size, difficulty: game.difficulty, moves: game.moves } : null;
        saveGameStore();
        cancelAI();
        go('game', { lobby: true });
        break;
      case 'game-undo': undoGame(); break;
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
        game.difficulty = btn.dataset.level || 'beginner';
        persistGame();
        render();
        break;
      }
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
            '<p>按数子结算（子 + 围空 + 贴目 ' + komiFor(game.size) + '）定胜负，这盘尝试会记进路线记录。</p>' +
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
        if (jumpNo > 0 && jumpNo <= reviewState.timeline.length) {
          reviewState.index = jumpNo - 1;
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
        try { altMove = GoAI.chooseMove(ae.boardBefore, ae.color, { difficulty: 'normal' }); } catch (e1) { altMove = null; }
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
        coachState.open = false;
        renderCoachPanel();
        break;
      case 'coach-close':
        closeCoach();
        break;
      case 'coach-reveal':
        coachState.ask = false;
        coachState.open = true;
        renderCoachPanel();
        var rv = coachAskTarget(currentCoachNote());
        if (rv) showKeyPoint(rv);
        break;
      case 'coach-key':
        var ck = currentCoachNote();
        if (ck && ck.keyPoint) showKeyPoint(ck.keyPoint);
        break;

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
