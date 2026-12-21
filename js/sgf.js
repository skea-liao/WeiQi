/* SGF 导出：把对局 / 经典路线记录编码为标准 SGF（FF[4]）；本模块只导出，不解析。
 * 兼容两种记录形状：
 *   普通对局 record：line / black / white / komi / whiteControl / memo
 *   经典路线 route：moves / setup（石子数组）/ result.score / memo
 * 教练评论：game 类备注进根节点 C[]，move 类备注挂到对应手节点 C[]。 */
(function (global) {
  'use strict';

  var LETTERS = 'abcdefghijklmnopqrs';

  function escapeText(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/\]/g, '\\]')
      .replace(/\r\n?/g, '\n');
  }

  /* 内部坐标 [x, y] → SGF 两字母坐标；非法点返回空串（pass 用空坐标） */
  function coord(x, y) {
    if (typeof x !== 'number' || typeof y !== 'number' || x < 0 || y < 0) return '';
    if (x >= LETTERS.length || y >= LETTERS.length) return '';
    return LETTERS[x] + LETTERS[y];
  }

  function outcomeOf(rec) {
    if (typeof rec.result === 'string') return rec.result;
    if (rec.result && typeof rec.result === 'object') return rec.result.outcome || 'draw';
    return 'draw';
  }

  function scoreOf(rec) {
    var b, w, komi;
    if (typeof rec.black === 'number' && typeof rec.white === 'number') {
      b = rec.black;
      w = rec.white;
      komi = typeof rec.komi === 'number' ? rec.komi : null;
    } else if (rec.result && rec.result.score) {
      b = rec.result.score.black;
      w = rec.result.score.white;
      komi = rec.result.score.komi;
    }
    return { black: b, white: w, komi: komi };
  }

  function resultProp(rec) {
    var outcome = outcomeOf(rec);
    var sc = scoreOf(rec);
    if (outcome === 'win') {
      if (typeof sc.black === 'number' && typeof sc.white === 'number') return 'B+' + (sc.black - sc.white);
      return 'B+';
    }
    if (outcome === 'loss') {
      if (typeof sc.black === 'number' && typeof sc.white === 'number') return 'W+' + (sc.white - sc.black);
      return 'W+';
    }
    return 'Draw';
  }

  function setupStones(rec) {
    var stones = Array.isArray(rec.setup) ? rec.setup
      : (rec.setup && Array.isArray(rec.setup.stones) ? rec.setup.stones : []);
    return stones.filter(function (s) { return Array.isArray(s) && s.length >= 3; })
      .map(function (s) { return { color: s[0], x: s[1], y: s[2] }; });
  }

  function movesOf(rec) {
    if (Array.isArray(rec.line)) return rec.line;
    if (Array.isArray(rec.moves)) return rec.moves;
    return [];
  }

  /* notes: [{ kind: 'game' | 'move', moveNo, text }]，调用方从 gameStore.notes 按 gid 筛好传入 */
  function encode(rec, notes) {
    rec = rec || {};
    notes = Array.isArray(notes) ? notes : [];
    var size = typeof rec.size === 'number' && rec.size > 0 ? rec.size : 9;
    var sc = scoreOf(rec);

    var props = [];
    props.push('FF[4]');
    props.push('GM[1]');
    props.push('SZ[' + size + ']');
    props.push('PB[' + escapeText('黑方') + ']');
    props.push('PW[' + escapeText('白方') + ']');
    props.push('RE[' + escapeText(resultProp(rec)) + ']');
    if (typeof sc.komi === 'number' && isFinite(sc.komi)) props.push('KM[' + sc.komi + ']');
    if (rec.difficulty) props.push('AP[weiqi-first-step:' + escapeText(String(rec.difficulty)) + ']');

    var setup = setupStones(rec);
    var ab = [], aw = [];
    setup.forEach(function (s) {
      var c = coord(s.x, s.y);
      if (!c) return;
      if (s.color === 1) ab.push(c);
      else if (s.color === 2) aw.push(c);
    });
    if (ab.length) props.push('AB[' + ab.join('][') + ']');
    if (aw.length) props.push('AW[' + aw.join('][') + ']');

    var gameNotes = notes.filter(function (n) { return n.kind !== 'move'; })
      .map(function (n) { return n.text; }).filter(Boolean);
    if (typeof rec.memo === 'string' && rec.memo) gameNotes.unshift(rec.memo);
    if (gameNotes.length) props.push('C[' + escapeText(gameNotes.join('\n')) + ']');

    var moveNotes = {};
    notes.filter(function (n) { return n.kind === 'move' && n.moveNo > 0; })
      .forEach(function (n) {
        (moveNotes[n.moveNo] = moveNotes[n.moveNo] || []).push(n.text);
      });

    var moves = movesOf(rec);
    var nodes = [];
    moves.forEach(function (m, i) {
      var color = i % 2 === 0 ? 'B' : 'W';
      var mv = Array.isArray(m) ? coord(m[0], m[1]) : '';
      var node = ';' + color + '[' + mv + ']';
      var cn = moveNotes[i + 1];
      if (cn && cn.length) node += 'C[' + escapeText(cn.join('\n')) + ']';
      nodes.push(node);
    });

    return '(' + props.join(' ') + nodes.join('') + ')';
  }

  /* entries: [{ rec, notes }]；多条记录拼成标准 SGF 合集（多个 GameTree 顺序串联） */
  function encodeMany(entries) {
    var trees = (entries || []).map(function (entry) {
      if (!entry) return '';
      return encode(entry.rec, entry.notes);
    }).filter(Boolean);
    return trees.join('\n');
  }

  global.SGF = { encode: encode, encodeMany: encodeMany, coord: coord, escapeText: escapeText };
})(typeof window !== 'undefined' ? window : globalThis);
