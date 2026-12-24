(function (global) {
  'use strict';

  var STORAGE_KEY = 'weiqi-first-step:v1';
  var APP_VERSION = '3.13.19';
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
  function sanitizeMistakeEntry(m) {
    if (!m || typeof m !== 'object') return null;
    var coords = Array.isArray(m.coords) && m.coords.length === 2 &&
      typeof m.coords[0] === 'number' && typeof m.coords[1] === 'number'
      ? [m.coords[0], m.coords[1]] : null;
    var levelId = typeof m.levelId === 'string' && m.levelId ? String(m.levelId).slice(0, 40) : '';
    var pattern = typeof m.pattern === 'string' && m.pattern ? String(m.pattern).slice(0, 40) : '';
    var label = typeof m.label === 'string' ? m.label.slice(0, 40) : '';
    var zone = typeof m.zone === 'string' ? m.zone.slice(0, 20) : '';
    var severity = m.severity === 'slow' ? 'slow' : (m.severity === 'mistake' ? 'mistake' : '');
    var text = typeof m.text === 'string' ? m.text.slice(0, 120) : '';
    var entry = {
      id: typeof m.id === 'string' && m.id ? m.id : ('m' + Math.random().toString(36).slice(2, 8)),
      levelId: levelId,
      pattern: pattern,
      label: label,
      zone: zone,
      severity: severity,
      moveNo: typeof m.moveNo === 'number' && isFinite(m.moveNo) ? Math.max(0, Math.floor(m.moveNo)) : 0,
      text: text,
      coords: coords,
      reviewCount: typeof m.reviewCount === 'number' && m.reviewCount >= 0 ? Math.floor(m.reviewCount) : 0,
      solved: m.solved === true,
      at: typeof m.at === 'number' && isFinite(m.at) && m.at > 0 ? m.at : Date.now()
    };
    if (!entry.levelId && !entry.pattern && !entry.text) return null;
    return entry;
  }
  function loadState(obj) {
    try {
      if (obj === undefined) obj = Store.read(STORAGE_KEY, null);
      if (!obj || typeof obj !== 'object') return defaultState();

      var out = defaultState();
      out.name = typeof obj.name === 'string' ? obj.name : '';
      var createdAt = obj.createdAt;
      out.createdAt = (typeof createdAt === 'number' && isFinite(createdAt) && createdAt > 0)
        ? createdAt : Date.now();
      out.stats = {
        moves: obj.stats && typeof obj.stats.moves === 'number' ? obj.stats.moves : 0,
        captures: obj.stats && typeof obj.stats.captures === 'number' ? obj.stats.captures : 0
      };
      out.weakness = obj.weakness && typeof obj.weakness === 'object' && !Array.isArray(obj.weakness) ? obj.weakness : {};
      out.mistakes = Array.isArray(obj.mistakes)
        ? obj.mistakes.map(sanitizeMistakeEntry).filter(Boolean).slice(0, 100)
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
  var GAME_KEY = 'weiqi-game:v1';
  var TRASH_KEY = 'weiqi-review-trash';
  var GAME_SIZES = [5, 7, 9, 13, 19];
  var GAME_LEVELS = [
    { id: 'novice', name: '初级', desc: '局部战术稳定，不送明显送死手' },
    { id: 'intermediate', name: '中级', desc: '两层推演，会补强、连接和守根据地' },
    { id: 'advanced', name: '高级', desc: '三层推演，零随机，战术优先并兼顾官子' }
  ];
  var LEGACY_LEVEL = {
    easy: 'novice', normal: 'intermediate', hard: 'advanced',
    beginner: 'novice', novice: 'novice', intermediate: 'intermediate',
    advanced: 'advanced', master: 'advanced'
  };
  function normalizeLevel(diff) {
    if (GAME_LEVELS.some(function (l) { return l.id === diff; })) return diff;
    return LEGACY_LEVEL[diff] || 'intermediate';
  }
  function defaultGameStore() {
    return {
      v: 1,
      settings: {
        size: 9, difficulty: 'novice', coachMode: 'auto',
        coachStrict: false, coachAutoReview: false,
        dangerWarning: true, hintCoordHidden: true
      },
      records: [], routes: [], notes: [], templates: [], templateTrash: [], current: null
    };
  }
  function newGid() {
    return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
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
  function sanitizeMove(m) {
    if (!Array.isArray(m)) return null;
    var x = m[0], y = m[1];
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    if (x < 0 || y < 0 || x > 36 || y > 36) return null;
    return [x, y];
  }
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
  function sanitizeStartMoveNo(value) {
    return typeof value === 'number' && isFinite(value) && value >= 1 ? Math.floor(value) : null;
  }
  function sanitizeMoveList(list) {
    if (!Array.isArray(list)) return [];
    return list.map(sanitizeMove);
  }
  function sanitizeSetupObj(setup) {
    if (!setup || typeof setup !== 'object' || !Array.isArray(setup.stones)) return null;
    var stones = cleanStones(setup.stones);
    return stones && stones.length ? { stones: stones } : null;
  }
  function sanitizeMemo(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  }
  function sanitizeScoreGroup(value) {
    var group = value && typeof value === 'object' ? value : {};
    return {
      b: typeof group.b === 'number' && isFinite(group.b) ? group.b : 0,
      w: typeof group.w === 'number' && isFinite(group.w) ? group.w : 0
    };
  }
  function sanitizeClassic(c) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !Array.isArray(c.setup)) return null;
    var stones = cleanStones(c.setup);
    if (!stones || !stones.length) return null;
    return { id: c.id, setup: stones };
  }
  /* 每手归属（'user' 真人 / 'ai' 电脑），与 moves 平行；旧档缺字段按颜色兜底：黑 user、白 ai */
  function sanitizeActorList(list, moveCount) {
    var n = Math.max(0, Number(moveCount) || 0);
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = Array.isArray(list) ? list[i] : null;
      out.push(a === 'ai' || a === 'user' ? a : (i % 2 === 0 ? 'user' : 'ai'));
    }
    return out;
  }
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
        archived: r.archived === true,
        memo: sanitizeMemo(r.memo),
        setup: stones,
        moves: moves,
        moveActors: sanitizeActorList(r.moveActors, moves.length),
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
            white: typeof res.score.white === 'number' ? res.score.white : 0,
            komi: typeof res.score.komi === 'number' && isFinite(res.score.komi) ? res.score.komi : null,
            stones: sanitizeScoreGroup(res.score.stones),
            territory: sanitizeScoreGroup(res.score.territory),
            dead: sanitizeScoreGroup(res.score.dead)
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
      baseLine: sanitizeMoveList(cur.baseLine),
      startMoveNo: sanitizeStartMoveNo(cur.startMoveNo),
      /* 白棋归属：'ai' 电脑执白（默认），'human' 真人执白；旧档无字段归一化为 ai */
      whiteControl: cur.whiteControl === 'human' ? 'human' : 'ai',
      moveActors: sanitizeActorList(cur.moveActors, moves.length),
      gid: typeof cur.gid === 'string' && cur.gid ? cur.gid : newGid()
    };
  }
  function safeField(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function hasReviewableLine(rec) {
    return !!(rec && ((Array.isArray(rec.line) && rec.line.length > 0) ||
      (Array.isArray(rec.baseLine) && rec.baseLine.length > 0)));
  }
  function countUnreviewableRecords(records) {
    if (!Array.isArray(records)) return 0;
    return records.filter(function (r) {
      return r && typeof r === 'object' && r.archived !== true && !hasReviewableLine(r);
    }).length;
  }
  var lastLoadDroppedUnreviewable = 0;
  function loadGameStore(obj, options) {
    lastLoadDroppedUnreviewable = 0;
    try {
      if (obj === undefined) obj = Store.read(GAME_KEY, null);
      if (!obj || typeof obj !== 'object') return defaultGameStore();
      var out = defaultGameStore();
      var st = obj.settings && typeof obj.settings === 'object' ? obj.settings : {};
      out.settings.size = (st.size === 9 || st.size === 13 || st.size === 19) ? st.size : 9;
      out.settings.difficulty = normalizeLevel(typeof st.difficulty === 'string' ? st.difficulty : 'intermediate');
      out.settings.coachMode = st.coachMode === 'manual' ? 'manual' : 'auto';
      out.settings.coachStrict = st.coachStrict === true;
      out.settings.coachAutoReview = st.coachAutoReview === true;
      out.settings.dangerWarning = st.dangerWarning !== false;
      out.settings.hintCoordHidden = st.hintCoordHidden !== false;
      /* 分字段容错：任一字段清洗失败只丢该字段，绝不清空其它字段 */
      out.records = safeField(function () {
        var validObjects = Array.isArray(obj.records)
          ? obj.records.filter(function (r) { return r && typeof r === 'object'; }) : [];
        var candidates = options && options.dropUnreviewable
          ? validObjects.filter(function (r) { return r.archived === true || hasReviewableLine(r); }) : validObjects;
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
            copy.archived = r.archived === true;
            copy.memo = sanitizeMemo(r.memo);
            return copy;
          });
      }, []);
      out.routes = safeField(function () { return sanitizeRoutes(obj.routes); }, []);
      out.notes = safeField(function () { return sanitizeNotes(obj.notes); }, []);
      out.templates = safeField(function () {
        return typeof Templates !== 'undefined' ? Templates.sanitizeList(obj.templates) : [];
      }, []);
      out.templateTrash = safeField(function () {
        return typeof Templates !== 'undefined' ? Templates.sanitizeTrashList(obj.templateTrash) : [];
      }, []);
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
  var gameStore = loadGameStore();
  var game = restoreGame(gameStore.current);
  var aiTimer = null;
  var aiToken = 0;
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
  function armEmptyPushAfterCleanup(removedCount) {
    if (removedCount > 0 && localSaveIsEmpty() && typeof CloudSync !== 'undefined' &&
        CloudSync.armEmptyPushOnce) {
      CloudSync.armEmptyPushOnce();
    }
  }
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
    var baseLine = Array.isArray(g.baseLine) ? g.baseLine : [];
    var sequence = baseLine.concat(g.moves || []);
    var caps = { b: 0, w: 0 }, ko = null, last = null;
    for (var i = 0; i < sequence.length; i++) {
      var m = sequence[i];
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
    g.turn = sequence.length % 2 === 0 ? BLACK : WHITE;
    /* 从末尾连续 pass（null 占位）重建 passStreak，保证刷新后不会重复触发双方停手结算 */
    var ps = 0;
    for (var k = g.moves.length - 1; k >= 0; k--) {
      if (g.moves[k]) break;
      ps++;
    }
    g.passStreak = ps;
  }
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
    var baseLine = Array.isArray(game.baseLine) ? game.baseLine : [];
    var sequence = baseLine.concat(game.moves.slice(0, n));
    var board = baseBoardFromGame(game);
    var ko = null, last = null;
    var caps = { b: 0, w: 0 };
    for (var i = 0; i < sequence.length; i++) {
      var m = sequence[i];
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
      turn: sequence.length % 2 === 0 ? BLACK : WHITE, viewNo: n, historical: true
    };
  }
  function restoreGame(cur) {
    if (!cur || !Array.isArray(cur.moves) || GAME_SIZES.indexOf(cur.size) < 0) return null;
    if (cur.over) return null;
    var g = {
      size: cur.size,
      difficulty: cur.difficulty || 'novice',
      setup: cur.setup || null,
      classic: cur.classic || null,
      baseLine: sanitizeMoveList(cur.baseLine),
      startMoveNo: sanitizeStartMoveNo(cur.startMoveNo),
      gid: cur.gid || newGid(),
      moves: cur.moves.slice(),
      /* 白棋归属：旧档无字段默认电脑执白；普通对局与经典对局均按存档开关保存 */
      whiteControl: cur.whiteControl === 'human' ? 'human' : 'ai',
      moveActors: sanitizeActorList(cur.moveActors, cur.moves.length),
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
    /* 经典对局：凭存档里的 classic.id 找回题目定义；定义缺失（脚本未加载等）时
       仍以 classic 存档作为经典局标记，避免续局被当成普通对局显示切换按钮。 */
    if (g.classic) {
      var def = (typeof Classic !== 'undefined' && Classic.getById) ? Classic.getById(g.classic.id) : null;
      g.classicGame = def || g.classic;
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
        baseLine: sanitizeMoveList(game.baseLine),
        startMoveNo: sanitizeStartMoveNo(game.startMoveNo),
        whiteControl: game.whiteControl === 'human' ? 'human' : 'ai',
        moveActors: sanitizeActorList(game.moveActors, game.moves.length),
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
  function lessonDone(id) { return !!state.lessons[id]; }
  function levelDone(id) { var r = state.levels[id]; return !!(r && r.passed); }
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
  var route = { screen: 'welcome' };
  var playSession = null;
  var treeSession = null;
  var lastRenderedScreen = null;
  var homeProverb = null;
  var homeProverbIdx = -1;
  var homeAccordion = {};
  var classicFilter = { size: 'all', category: 'all' };
  var classicCoachMode = 'light';
  var reviewReturnSource = null;
  var reviewReturnScroll = 0;
  var reviewFilters = defaultReviewFilters();
  var reviewFilterDraft = defaultReviewFilters();
  var reviewFilterOpen = false;
  var reviewPromptShown = false;
  function defaultReviewFilters() {
    return {
      type: 'all', classicId: 'all', size: 'all', result: 'all',
      category: 'all', notes: 'all', time: 'all', sort: 'time-desc', archive: 'active'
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
  function fmtDateTime(ts) {
    var d = new Date(ts || Date.now());
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function progressBar(pct, jade) {
    return '<div class="progress-track"><div class="progress-fill' + (jade ? ' jade' : '') + '" style="width:' + pct + '%"></div></div>';
  }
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
  var MARK_FACTOR = { ring: 0.68, dot: 0.2, num: 0.38, cross: 0.52, letter: 0.52, target: 1.06, 'area-b': 0.88, 'area-w': 0.88, 'area-n': 0.88, 'dead-x': 0.72 };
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
  var coachState = { viewNo: 0, latestNo: 0, open: false, ask: false, stuck: false, collapsed: false, wantOpen: false, hintTier: 0 };
  var reviewState = { active: false, size: 5, timeline: [], index: 0, summary: null, keyPoint: null, alt: null, record: null, gid: '', rev: null, diagnose: null };

  /* ---- 全局暴露：定义从 app.js 的闭包迁出为全局共享，供功能域模块与 app.js 读取 ---- */

global.STORAGE_KEY = STORAGE_KEY;
global.APP_VERSION = APP_VERSION;
global.BLACK = BLACK;
global.WHITE = WHITE;
global.ICONS = ICONS;
global.LESSON_MAP = LESSON_MAP;
global.PATH = PATH;
global.PRACTICE_IDS = PRACTICE_IDS;
global.LEGACY_LEVEL_MAP = LEGACY_LEVEL_MAP;
global.LEGACY_LESSON_MAP = LEGACY_LESSON_MAP;
global.GAME_KEY = GAME_KEY;
global.TRASH_KEY = TRASH_KEY;
global.GAME_SIZES = GAME_SIZES;
global.GAME_LEVELS = GAME_LEVELS;
global.LEGACY_LEVEL = LEGACY_LEVEL;
global.COL_LABELS = COL_LABELS;
global.MARK_FACTOR = MARK_FACTOR;
global.TAB_SCREENS = TAB_SCREENS;
global.pendingAction = null;
global.defaultState = defaultState;
global.normalizeLevelRecord = normalizeLevelRecord;
global.loadState = loadState;
global.saveState = saveState;
/* 重新从 localStorage 装载共享运行时状态（gameStore/game/会话态/筛选态）。
 * 浏览器里 app.js 每次页面加载只跑一次；测试里 app.js 会被反复 require，
 * core.js 只加载一次，需借此函数在每次 app.js 启动时重置，避免跨 boot 残留旧数据。 */
function resetRuntimeState() {
  gameStore = loadGameStore();
  game = restoreGame(gameStore.current);
  reviewState = { active: false, record: null, index: 0, size: 5, line: [], black: 12, white: 6, komi: 0, notes: {}, returnSource: 'game', returnScroll: 0, rev: 0 };
  coachState = { panel: null, viewNo: 0 };
  playSession = null;
  treeSession = null;
  lastRenderedScreen = null;
  homeProverb = null;
  homeProverbIdx = 0;
  classicCoachMode = false;
  reviewFilters = defaultReviewFilters();
  reviewFilterDraft = defaultReviewFilters();
  reviewFilterOpen = false;
  reviewPromptShown = false;
  reviewReturnSource = null;
  reviewReturnScroll = 0;
  lastLoadDroppedUnreviewable = false;
  aiTimer = null;
  aiToken = 0;
  pendingAction = null;
  route = { screen: 'welcome' };
}
global.resetRuntimeState = resetRuntimeState;
global.normalizeLevel = normalizeLevel;
global.defaultGameStore = defaultGameStore;
global.newGid = newGid;
global.sanitizeNotes = sanitizeNotes;
global.sanitizeMove = sanitizeMove;
global.cleanStones = cleanStones;
global.sanitizeSetupObj = sanitizeSetupObj;
global.sanitizeMoveList = sanitizeMoveList;
global.sanitizeStartMoveNo = sanitizeStartMoveNo;
global.sanitizeClassic = sanitizeClassic;
global.sanitizeActorList = sanitizeActorList;
global.sanitizeRoutes = sanitizeRoutes;
global.sanitizeCurrent = sanitizeCurrent;
global.safeField = safeField;
global.hasReviewableLine = hasReviewableLine;
global.countUnreviewableRecords = countUnreviewableRecords;
global.loadGameStore = loadGameStore;
global.saveGameStore = saveGameStore;
global.restoreGame = restoreGame;
global.persistGame = persistGame;
global.cancelAI = cancelAI;
global.saveHasReviewData = saveHasReviewData;
global.localSaveIsEmpty = localSaveIsEmpty;
global.armEmptyPushAfterCleanup = armEmptyPushAfterCleanup;
global.baseBoardFromGame = baseBoardFromGame;
global.rebuildGame = rebuildGame;
global.gameViewAt = gameViewAt;
global.lessonDone = lessonDone;
global.levelDone = levelDone;
global.frontierPracticeIndex = frontierPracticeIndex;
global.LevelUnlockedIn = LevelUnlockedIn;
global.isPracticeUnlocked = isPracticeUnlocked;
global.lessonsDoneCount = lessonsDoneCount;
global.levelsDoneCount = levelsDoneCount;
global.totalStars = totalStars;
global.practiceNo = practiceNo;
global.stepIndexOf = stepIndexOf;
global.nextStepAfter = nextStepAfter;
global.reviewState = reviewState;
global.coachState = coachState;
global.go = go;
global.markLast = markLast;
global.toast = toast;
global.vibrate = vibrate;
global.showDialog = showDialog;
global.closeDialog = closeDialog;
global.showConfirmDiscard = showConfirmDiscard;
global.esc = esc;
global.fmtDateTime = fmtDateTime;
global.progressBar = progressBar;
global.cellPct = cellPct;
global.posPct = posPct;
global.gridSVG = gridSVG;
global.boardHTML = boardHTML;
global.defaultReviewFilters = defaultReviewFilters;
global.homeAccordion = homeAccordion;
global.classicFilter = classicFilter;
/* 以下变量会被重新赋值（route/game/gameStore/reviewState/playSession/treeSession/
 * lastRenderedScreen/homeProverb/homeProverbIdx/classicCoachMode/reviewReturnSource/
 * reviewReturnScroll/reviewFilters/reviewFilterDraft/reviewFilterOpen/reviewPromptShown/
 * lastLoadDroppedUnreviewable/aiTimer/aiToken），必须用访问器属性桥接闭包变量与全局，
 * 否则 global 上留的是初始值引用，重新赋值后两侧读写不一致。 */
[
  'gameStore', 'game', 'route', 'reviewState', 'coachState', 'playSession', 'treeSession',
  'lastRenderedScreen', 'homeProverb', 'homeProverbIdx', 'classicCoachMode',
  'reviewReturnSource', 'reviewReturnScroll', 'reviewFilters', 'reviewFilterDraft',
  'reviewFilterOpen', 'reviewPromptShown', 'lastLoadDroppedUnreviewable', 'aiTimer', 'aiToken'
].forEach(function (k) {
  Object.defineProperty(global, k, {
    configurable: true,
    get: function () { return eval(k); },
    set: function (v) { eval(k + ' = v'); }
  });
});
})(typeof window !== 'undefined' ? window : globalThis);
