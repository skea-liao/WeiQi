/* 错题复习本：纯函数分组 / 去重 / 关联关卡，不依赖 DOM。
 * 闭环口径：复盘诊断出的失分点与关卡失败记录到本地；按错误类型分组；
 * 每组关联同类练习关卡，重练通过后清除对应错题。不做遗忘曲线等复杂算法。 */
(function (global) {
  'use strict';

  /* pattern（教练诊断模式）→ 同类练习关卡 id；tag: 前缀表示按关卡标签归类。 */
  var PATTERN_LEVELS = {
    'missed-atari': ['p-capture-one', 'p-capture-two'],
    'missed-capture': ['p-capture-two', 'p-edge-two'],
    'sacrifice': ['p-escape', 'p-connect'],
    'suicide': ['p-suicide-trap'],
    'edge-split': ['p-edge-two', 'p-corner-capture'],
    'captured': ['p-escape']
  };
  var FALLBACK_LEVELS = ['p-escape', 'p-capture-one'];

  function labelOf(pattern) {
    if (pattern && pattern.indexOf('tag:') === 0) return pattern.slice(4);
    if (typeof global.Coach !== 'undefined' && global.Coach.mistakePatternLabel) {
      return global.Coach.mistakePatternLabel(pattern);
    }
    return pattern || '被提的块';
  }

  function normalizeEntry(e) {
    if (!e || typeof e !== 'object') return null;
    var coords = Array.isArray(e.coords) && e.coords.length === 2 &&
      typeof e.coords[0] === 'number' && typeof e.coords[1] === 'number' &&
      isFinite(e.coords[0]) && isFinite(e.coords[1])
      ? [e.coords[0], e.coords[1]] : null;
    var levelId = typeof e.levelId === 'string' && e.levelId ? String(e.levelId).slice(0, 40) : '';
    var pattern = typeof e.pattern === 'string' && e.pattern ? String(e.pattern).slice(0, 40) : '';
    var entry = {
      id: typeof e.id === 'string' && e.id ? e.id : ('m' + Math.random().toString(36).slice(2, 8)),
      levelId: levelId,
      pattern: pattern,
      label: typeof e.label === 'string' ? e.label.slice(0, 40) : '',
      zone: typeof e.zone === 'string' ? e.zone.slice(0, 20) : '',
      severity: e.severity === 'slow' ? 'slow' : (e.severity === 'mistake' ? 'mistake' : ''),
      moveNo: typeof e.moveNo === 'number' && isFinite(e.moveNo) ? Math.max(0, Math.floor(e.moveNo)) : 0,
      text: typeof e.text === 'string' ? e.text.slice(0, 120) : '',
      coords: coords,
      reviewCount: typeof e.reviewCount === 'number' && e.reviewCount >= 0 ? Math.floor(e.reviewCount) : 0,
      solved: e.solved === true,
      at: typeof e.at === 'number' && isFinite(e.at) && e.at > 0 ? e.at : Date.now()
    };
    if (!entry.levelId && !entry.pattern && !entry.text) return null;
    return entry;
  }

  function sameEntry(a, b) {
    return a.levelId === b.levelId && (a.pattern || '') === (b.pattern || '') &&
      !!a.coords && !!b.coords && a.coords[0] === b.coords[0] && a.coords[1] === b.coords[1];
  }

  /* 合并新错题：同关卡 + 同类型 + 同坐标视为重复，累加复习次数；
   * 手动标记已掌握（solved）的条目保留在列表，不被新合并覆盖或清除。 */
  function mergeMistakes(list, entries, cap) {
    cap = cap || 100;
    var out = (list || []).slice();
    (entries || []).forEach(function (raw) {
      var e = normalizeEntry(raw);
      if (!e) return;
      var dup = -1;
      for (var i = 0; i < out.length; i++) {
        if (sameEntry(out[i], e)) { dup = i; break; }
      }
      if (dup >= 0) {
        if (out[dup].solved) return; /* 已掌握条目不被新记录顶回待练 */
        out[dup].reviewCount = (out[dup].reviewCount || 0) + 1;
        out[dup].at = e.at;
        if (e.text) out[dup].text = e.text;
        if (e.label) out[dup].label = e.label;
        if (e.severity) out[dup].severity = e.severity;
      } else {
        e.reviewCount = (e.reviewCount || 0) + 1;
        out.push(e);
      }
    });
    return out.slice(-cap);
  }

  /* 按错误类型分组，组内按时间倒序；分组按数量降序。 */
  function groupMistakes(list) {
    var map = {};
    (list || []).forEach(function (e) {
      var key = e.pattern || 'captured';
      if (!map[key]) {
        map[key] = { key: key, label: e.label || labelOf(key), count: 0, items: [] };
      }
      map[key].count++;
      map[key].items.push(e);
    });
    return Object.keys(map).map(function (k) {
      var g = map[k];
      g.items.sort(function (a, b) { return b.at - a.at; });
      return g;
    }).sort(function (a, b) { return b.count - a.count; });
  }

  function levelIdsByTag(tag) {
    var map = global.LEVEL_MAP || {};
    return Object.keys(map).filter(function (id) {
      return map[id] && map[id].tag === tag;
    });
  }

  /* 某类错题关联的可重练关卡；tag: 前缀按标签匹配，其余按模式映射。 */
  function relatedLevelIds(pattern) {
    var map = global.LEVEL_MAP || {};
    var ids;
    if (pattern && pattern.indexOf('tag:') === 0) {
      ids = levelIdsByTag(pattern.slice(4));
    } else {
      ids = PATTERN_LEVELS[pattern || ''] || FALLBACK_LEVELS;
    }
    return ids.filter(function (id) { return map[id]; });
  }

  /* 某关重练通过后，清除记录在该关名下的错题。 */
  function removeLevelMistakes(list, levelId) {
    return (list || []).filter(function (e) { return e.levelId !== levelId; });
  }

  /* 过关自动清除（双保险之一）：按关卡 id 或错题类型清除未掌握条目；
   * 手动标记已掌握（solved=true）的条目保留在列表，不被自动清除。 */
  function clearPassedMistakes(list, levelId, pattern) {
    return (list || []).filter(function (e) {
      if (e.solved) return true;
      if (levelId && e.levelId === levelId) return false;
      if (pattern && e.pattern === pattern) return false;
      return true;
    });
  }

  /* 手动标记 / 取消已掌握（双保险之二：已掌握条目独立保留，不参与自动清除）。 */
  function setMastered(list, id, mastered) {
    return (list || []).map(function (e) {
      if (e.id !== id) return e;
      var copy = {};
      for (var k in e) { if (Object.prototype.hasOwnProperty.call(e, k)) copy[k] = e[k]; }
      copy.solved = mastered === true;
      return copy;
    });
  }

  global.ReviewBook = {
    mergeMistakes: mergeMistakes,
    groupMistakes: groupMistakes,
    relatedLevelIds: relatedLevelIds,
    removeLevelMistakes: removeLevelMistakes,
    clearPassedMistakes: clearPassedMistakes,
    setMastered: setMastered,
    levelIdsByTag: levelIdsByTag,
    labelOf: labelOf,
    normalizeEntry: normalizeEntry
  };
})(typeof window !== 'undefined' ? window : globalThis);
