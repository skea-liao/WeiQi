/* 本地存储封装：统一 JSON 读写与容错，业务代码不再直接碰 localStorage */
(function (global) {
  'use strict';

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  /* ---------------- 存档导出 / 导入校验（纯函数，便于测试） ---------------- */

  var SAVE_APP = 'weiqi-first-step';
  var PKG_VERSION = 1;

  /* 把学习进度与对局数据整理成可下载的存档对象 */
  function buildExport(study, game) {
    study = study || {};
    game = game || {};
    var created = study.createdAt;
    var studyOut = {
      v: 2,
      name: typeof study.name === 'string' ? study.name : '',
      lessons: study.lessons && typeof study.lessons === 'object' ? study.lessons : {},
      levels: study.levels && typeof study.levels === 'object' ? study.levels : {},
      stats: study.stats && typeof study.stats === 'object' ? study.stats : {},
      weakness: study.weakness && typeof study.weakness === 'object' && !Array.isArray(study.weakness) ? study.weakness : {},
      mistakes: Array.isArray(study.mistakes) ? study.mistakes : []
    };
    /* 合法数值开始时间原样导出；非法或缺省时不带字段，由 loadState 兜底 */
    if (typeof created === 'number' && isFinite(created) && created > 0) {
      studyOut.createdAt = created;
    }
    return {
      app: SAVE_APP,
      pkgVersion: PKG_VERSION,
      exportedAt: Date.now(),
      study: studyOut,
      game: {
        records: Array.isArray(game.records) ? game.records : [],
        routes: Array.isArray(game.routes) ? game.routes : [],
        notes: Array.isArray(game.notes) ? game.notes : [],
        templates: Array.isArray(game.templates) ? game.templates : [],
        templateTrash: Array.isArray(game.templateTrash) ? game.templateTrash : [],
        settings: game.settings && typeof game.settings === 'object' ? game.settings : {},
        current: game.current || null
      }
    };
  }

  /* 导入前校验：非本应用、缺字段一律拦截，返回 { ok, reason } */
  function validateImport(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, reason: '不是有效的存档文件' };
    }
    if (obj.app !== SAVE_APP || typeof obj.pkgVersion !== 'number') {
      return { ok: false, reason: '不是本应用的存档' };
    }
    if (!obj.study || typeof obj.study !== 'object' || Array.isArray(obj.study)) {
      return { ok: false, reason: '存档内容损坏' };
    }
    if (!obj.game || typeof obj.game !== 'object' || Array.isArray(obj.game)) {
      return { ok: false, reason: '存档内容损坏' };
    }
    return { ok: true };
  }

  global.Store = {
    read: read, write: write, remove: remove,
    buildExport: buildExport, validateImport: validateImport
  };
})(typeof window !== 'undefined' ? window : globalThis);
