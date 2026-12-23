/* 最小 DOM 仿真：只实现 app.js 实际用到的 API，供 node 环境跑 UI 流程。
 * 支持 innerHTML 解析、简单选择器（#id/.class/tag/[attr]/[attr="v"] 及后代组合）、
 * dataset、classList、closest、click 事件派发。 */
'use strict';

var VOID_TAGS = {
  br: 1, img: 1, input: 1, meta: 1, link: 1, hr: 1,
  area: 1, base: 1, col: 1, embed: 1, source: 1, track: 1, wbr: 1
};

function decodeEntities(s) {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (all, body) {
    if (body[0] === '#') {
      var hex = body[1] === 'x' || body[1] === 'X';
      var code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return isNaN(code) ? all : String.fromCharCode(code);
    }
    var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return map[body] != null ? map[body] : all;
  });
}

function TextNode(text) {
  this.nodeType = 3;
  this.textContent = text;
  this.parentNode = null;
}

function Element(tagName) {
  this.nodeType = 1;
  this.tagName = tagName.toLowerCase();
  this.attributes = {};
  this.childNodes = [];
  this.parentNode = null;
  this._classes = {};
  this.style = {};
  this._listeners = {};
}

Object.defineProperty(Element.prototype, 'children', {
  get: function () {
    return this.childNodes.filter(function (n) { return n.nodeType === 1; });
  }
});

Object.defineProperty(Element.prototype, 'className', {
  get: function () {
    return Object.keys(this._classes).join(' ');
  },
  set: function (v) {
    this._classes = {};
    String(v || '').split(/\s+/).forEach(function (c) {
      if (c) this._classes[c] = true;
    }, this);
  }
});

Object.defineProperty(Element.prototype, 'classList', {
  get: function () {
    var self = this;
    return {
      add: function () {
        for (var i = 0; i < arguments.length; i++) self._classes[arguments[i]] = true;
      },
      remove: function () {
        for (var i = 0; i < arguments.length; i++) delete self._classes[arguments[i]];
      },
      contains: function (c) { return !!self._classes[c]; },
      toggle: function (c, force) {
        var on = force == null ? !self._classes[c] : !!force;
        if (on) self._classes[c] = true; else delete self._classes[c];
        return on;
      }
    };
  }
});

Object.defineProperty(Element.prototype, 'dataset', {
  get: function () {
    var out = {};
    var attrs = this.attributes;
    Object.keys(attrs).forEach(function (k) {
      if (k.indexOf('data-') !== 0) return;
      var name = k.slice(5).replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
      out[name] = attrs[k];
    });
    return out;
  }
});

Object.defineProperty(Element.prototype, 'id', {
  get: function () { return this.attributes.id || ''; },
  set: function (v) { this.setAttribute('id', v); }
});

Object.defineProperty(Element.prototype, 'value', {
  get: function () { return this.attributes.value != null ? this.attributes.value : ''; },
  set: function (v) { this.setAttribute('value', v == null ? '' : String(v)); }
});

Object.defineProperty(Element.prototype, 'disabled', {
  get: function () { return this.attributes.disabled != null; },
  set: function (v) {
    if (v) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }
});

Object.defineProperty(Element.prototype, 'textContent', {
  get: function () {
    return this.childNodes.map(function (n) {
      return n.nodeType === 3 ? n.textContent : n.textContent;
    }).join('');
  },
  set: function (v) {
    this.childNodes = [];
    if (v != null && String(v) !== '') {
      var t = new TextNode(String(v));
      t.parentNode = this;
      this.childNodes.push(t);
    }
  }
});

Object.defineProperty(Element.prototype, 'innerHTML', {
  get: function () {
    return this.childNodes.map(function (n) {
      if (n.nodeType === 3) return n.textContent;
      return serialize(n);
    }).join('');
  },
  set: function (html) {
    this.childNodes = [];
    parseInto(this, String(html == null ? '' : html));
  }
});

Element.prototype.getAttribute = function (name) {
  var k = String(name).toLowerCase();
  return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
};
Element.prototype.setAttribute = function (name, val) {
  this.attributes[String(name).toLowerCase()] = String(val == null ? '' : val);
  if (name.toLowerCase() === 'class') this.className = this.attributes['class'];
};
Element.prototype.hasAttribute = function (name) {
  return Object.prototype.hasOwnProperty.call(this.attributes, String(name).toLowerCase());
};
Element.prototype.removeAttribute = function (name) {
  delete this.attributes[String(name).toLowerCase()];
};

Element.prototype.appendChild = function (node) {
  if (node.parentNode) node.parentNode.removeChild(node);
  node.parentNode = this;
  this.childNodes.push(node);
  return node;
};
Element.prototype.removeChild = function (node) {
  var i = this.childNodes.indexOf(node);
  if (i >= 0) this.childNodes.splice(i, 1);
  node.parentNode = null;
  return node;
};
Element.prototype.addEventListener = function (type, fn) {
  (this._listeners[type] = this._listeners[type] || []).push(fn);
};
Element.prototype.__emit = function (type, ev) {
  ev = ev || {};
  ev.type = type;
  ev.target = this;
  (this._listeners[type] || []).slice().forEach(function (fn) { fn(ev); });
};
Element.prototype.focus = function () { this.__emit('focus'); };
Element.prototype.select = function () {};
Element.prototype.click = function () {
  document.__emit('click', { target: this });
};
Element.prototype.getBoundingClientRect = function () {
  return this._rect || { left: 0, top: 0, width: 560, height: 560 };
};

/* ---------------- 选择器 ---------------- */

function parseSimple(sel) {
  var s = sel.trim();
  var out = { tag: null, id: null, classes: [], attrs: [] };
  var i = 0;
  while (i < s.length) {
    var c = s[i];
    if (c === '*') { i++; continue; }
    if (c === '.') {
      var m = /^\.([\w-]+)/.exec(s.slice(i));
      if (!m) return null;
      out.classes.push(m[1]);
      i += m[0].length;
    } else if (c === '#') {
      var m2 = /^#([\w-]+)/.exec(s.slice(i));
      if (!m2) return null;
      out.id = m2[1];
      i += m2[0].length;
    } else if (c === '[') {
      var m3 = /^\[([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]'"]+)))?\]/.exec(s.slice(i));
      if (!m3) return null;
      var val = m3[2] != null ? m3[2] : (m3[3] != null ? m3[3] : m3[4]);
      out.attrs.push({ name: m3[1], value: val });
      i += m3[0].length;
    } else {
      var m4 = /^[a-zA-Z][\w-]*/.exec(s.slice(i));
      if (!m4) return null;
      out.tag = m4[0].toLowerCase();
      i += m4[0].length;
    }
  }
  return out;
}

function matchSimple(el, part) {
  if (el.nodeType !== 1) return false;
  if (part.tag && el.tagName !== part.tag) return false;
  if (part.id && el.id !== part.id) return false;
  for (var i = 0; i < part.classes.length; i++) {
    if (!el.classList.contains(part.classes[i])) return false;
  }
  for (var j = 0; j < part.attrs.length; j++) {
    var a = part.attrs[j];
    var got = el.getAttribute(a.name);
    if (got === null) return false;
    if (a.value != null && got !== a.value) return false;
  }
  return true;
}

function splitSelector(sel) {
  return sel.trim().split(/\s+/).map(parseSimple);
}

function matchChain(el, parts) {
  if (!parts.length || !matchSimple(el, parts[parts.length - 1])) return false;
  var node = el.parentNode;
  for (var k = parts.length - 2; k >= 0; k--) {
    while (node && node.nodeType === 1 && !matchSimple(node, parts[k])) node = node.parentNode;
    if (!node || node.nodeType !== 1) return false;
    node = node.parentNode;
  }
  return true;
}

Element.prototype.matches = function (sel) {
  return matchChain(this, splitSelector(sel));
};
Element.prototype.closest = function (sel) {
  var parts = splitSelector(sel);
  var node = this;
  while (node && node.nodeType === 1) {
    if (matchChain(node, parts)) return node;
    node = node.parentNode;
  }
  return null;
};

function walk(root, fn) {
  root.childNodes.forEach(function (n) {
    if (n.nodeType === 1) {
      fn(n);
      walk(n, fn);
    }
  });
}

Element.prototype.querySelectorAll = function (sel) {
  var parts = splitSelector(sel);
  var out = [];
  walk(this, function (el) { if (matchChain(el, parts)) out.push(el); });
  return out;
};
Element.prototype.querySelector = function (sel) {
  var all = this.querySelectorAll(sel);
  return all.length ? all[0] : null;
};

/* ---------------- 解析 ---------------- */

function serialize(el) {
  var tag = el.tagName;
  var attrs = '';
  Object.keys(el.attributes).forEach(function (k) {
    attrs += ' ' + k + '="' + el.attributes[k] + '"';
  });
  if (VOID_TAGS[tag]) return '<' + tag + attrs + '>';
  return '<' + tag + attrs + '>' + el.innerHTML + '</' + tag + '>';
}

function parseAttrs(str) {
  var attrs = {};
  var re = /([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  var m;
  while ((m = re.exec(str))) {
    var val = m[2] != null ? m[2] : (m[3] != null ? m[3] : (m[4] != null ? m[4] : ''));
    attrs[m[1].toLowerCase()] = val;
  }
  return attrs;
}

function parseInto(parent, html) {
  var stack = [parent];
  var i = 0;
  function top() { return stack[stack.length - 1]; }
  while (i < html.length) {
    if (html[i] === '<') {
      if (html.startsWith('</', i)) {
        var cm = /^<\/\s*[a-zA-Z][\w-]*\s*>/.exec(html.slice(i));
        if (cm) { if (stack.length > 1) stack.pop(); i += cm[0].length; } else i++;
        continue;
      }
      var om = /^<([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/.exec(html.slice(i));
      if (!om) { i++; continue; }
      var tag = om[1].toLowerCase();
      var el = new Element(tag);
      var attrs = parseAttrs(om[2]);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      top().appendChild(el);
      var selfClose = om[3] === '/' || !!VOID_TAGS[tag];
      if (!selfClose) stack.push(el);
      i += om[0].length;
    } else {
      var next = html.indexOf('<', i);
      if (next === -1) next = html.length;
      var text = decodeEntities(html.slice(i, next));
      if (text) {
        var t = new TextNode(text);
        t.parentNode = top();
        top().childNodes.push(t);
      }
      i = next;
    }
  }
}

/* ---------------- Document ---------------- */

function Document() {
  this.nodeType = 9;
  this.childNodes = [];
  this.readyState = 'complete';
  this._listeners = {};
  this.documentElement = null;
  this.body = null;

  var self = this;
  var shell = new Element('div'); shell.setAttribute('id', 'app-shell');
  var app = new Element('main'); app.setAttribute('id', 'app');
  var tab = new Element('nav'); tab.setAttribute('id', 'tabbar'); tab.setAttribute('class', 'tabbar');
  tab.hidden = true;
  shell.appendChild(app);
  shell.appendChild(tab);
  var toast = new Element('div'); toast.setAttribute('id', 'toast'); toast.setAttribute('class', 'toast');
  var dialog = new Element('div'); dialog.setAttribute('id', 'dialog-root');
  this.documentElement = new Element('html');
  this.body = new Element('body');
  this.body.appendChild(shell);
  this.body.appendChild(toast);
  this.body.appendChild(dialog);
  this.documentElement.appendChild(this.body);
  this.appendChild(this.documentElement);
}

Document.prototype = Object.create(Element.prototype);
Document.prototype.constructor = Document;
Document.prototype.createElement = function (tag) { return new Element(tag); };
Document.prototype.querySelectorAll = function (sel) {
  var parts = splitSelector(sel);
  var out = [];
  walk(this, function (el) { if (matchChain(el, parts)) out.push(el); });
  return out;
};
Document.prototype.querySelector = function (sel) {
  var all = this.querySelectorAll(sel);
  return all.length ? all[0] : null;
};
Document.prototype.getElementById = function (id) {
  return this.querySelector('#' + id);
};
Document.prototype.addEventListener = function (type, fn) {
  (this._listeners[type] = this._listeners[type] || []).push(fn);
};
Document.prototype.__emit = function (type, ev) {
  ev = ev || {};
  ev.type = type;
  ev.preventDefault = ev.preventDefault || function () {};
  (this._listeners[type] || []).slice().forEach(function (fn) { fn(ev); });
};

/* ---------------- localStorage ---------------- */

function createLocalStorage() {
  var map = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem: function (k, v) { map[String(k)] = String(v); },
    removeItem: function (k) { delete map[String(k)]; },
    clear: function () { map = {}; },
    _dump: function () { return map; }
  };
}

module.exports = {
  createDocument: function () { return new Document(); },
  createLocalStorage: createLocalStorage,
  Element: Element
};
