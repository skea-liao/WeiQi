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

  global.Store = { read: read, write: write, remove: remove };
})(typeof window !== 'undefined' ? window : globalThis);
