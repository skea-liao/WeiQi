/* 固定开局模板：记录校验 / 清洗 / 去重纯函数，不依赖 DOM。
 * 模板由识谱编辑器人工微调后保存，存放在对局存档 gameStore.templates；
 * 开局时按 setup 静默写盘，与经典题库同口径（[color, x, y]，1 基）。 */
(function (global) {
  'use strict';

  var BLACK = 1;
  var WHITE = 2;
  var SIZES = [9, 13, 19];
  var MAX_TEMPLATES = 30;
  var MAX_NAME = 20;
  var MAX_NOTE = 120;

  function validSize(size) {
    return SIZES.indexOf(Number(size)) >= 0;
  }

  function sanitizeSetup(setup, size) {
    var seen = {};
    var out = [];
    var arr = Array.isArray(setup) ? setup : [];
    arr.forEach(function (s) {
      if (!Array.isArray(s) || s.length !== 3) return;
      var color = s[0], x = s[1], y = s[2];
      if (color !== BLACK && color !== WHITE) return;
      if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return;
      x = Math.round(x); y = Math.round(y);
      if (x < 1 || x > size || y < 1 || y > size) return;
      var key = x + ',' + y;
      seen[key] = [color, x, y];
    });
    Object.keys(seen).forEach(function (key) { out.push(seen[key]); });
    return out;
  }

  function normalizeTemplate(raw, index) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var size = Number(raw.size);
    if (!validSize(size)) return null;
    var name = String(raw.name == null ? '' : raw.name).trim().slice(0, MAX_NAME);
    if (!name) return null;
    var note = String(raw.note == null ? '' : raw.note).slice(0, MAX_NOTE);
    var setup = sanitizeSetup(raw.setup, size);
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) :
        ('t' + Date.now().toString(36) + (index != null ? '-' + index : '') + Math.random().toString(36).slice(2, 6)),
      name: name,
      note: note,
      size: size,
      setup: setup,
      at: typeof raw.at === 'number' && isFinite(raw.at) && raw.at > 0 ? raw.at : Date.now()
    };
  }

  function sanitizeList(list) {
    return (Array.isArray(list) ? list : [])
      .map(function (raw, i) { return normalizeTemplate(raw, i); })
      .filter(Boolean)
      .slice(0, MAX_TEMPLATES);
  }

  function sanitizeTrashList(list) {
    return (Array.isArray(list) ? list : [])
      .map(function (raw, i) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        var template = normalizeTemplate(raw.template || raw, i);
        if (!template) return null;
        var deletedAt = typeof raw.deletedAt === 'number' && isFinite(raw.deletedAt) && raw.deletedAt > 0
          ? Math.round(raw.deletedAt) : Date.now();
        var originalIndex = typeof raw.originalIndex === 'number' && Number.isInteger(raw.originalIndex) && raw.originalIndex >= 0
          ? raw.originalIndex : i;
        return { template: template, deletedAt: deletedAt, originalIndex: originalIndex };
      })
      .filter(Boolean)
      .slice(0, MAX_TEMPLATES);
  }

  /* 保存前校验：返回 { ok, reason, template }；失败时 reason 为用户可读提示。 */
  function validateTemplate(input) {
    var t = normalizeTemplate(input);
    if (!t) return { ok: false, reason: '请填写模板名称，并选择 9 / 13 / 19 路棋盘' };
    if (!t.setup.length) return { ok: false, reason: '棋盘上还没有棋子，无法保存为空模板' };
    return { ok: true, reason: '', template: t };
  }

  global.Templates = {
    BLACK: BLACK,
    WHITE: WHITE,
    SIZES: SIZES,
    MAX_TEMPLATES: MAX_TEMPLATES,
    sanitizeSetup: sanitizeSetup,
    normalizeTemplate: normalizeTemplate,
    sanitizeList: sanitizeList,
    sanitizeTrashList: sanitizeTrashList,
    validateTemplate: validateTemplate
  };
})(typeof window !== 'undefined' ? window : globalThis);
