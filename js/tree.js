(function (global) {
  'use strict';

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

  global.treeUserColor = treeUserColor;
  global.treeAiColor = treeAiColor;
  global.treeInitBoard = treeInitBoard;
  global.startTreeLesson = startTreeLesson;
  global.treeStart = treeStart;
  global.treeNumbers = treeNumbers;
  global.treeAutoDemo = treeAutoDemo;
  global.treeFrame = treeFrame;
  global.viewTreeLesson = viewTreeLesson;
  global.viewTreeObserve = viewTreeObserve;
  global.viewTreeVariant = viewTreeVariant;
  global.updateTreeSay = updateTreeSay;
  global.treeResetFrame = treeResetFrame;
  global.treeMove = treeMove;
  global.treeReveal = treeReveal;
  global.treeUndo = treeUndo;
  global.treeShowSolution = treeShowSolution;
  global.treeRetry = treeRetry;
  global.treeNext = treeNext;
  global.treeFinish = treeFinish;
  global.answerTreeVariant = answerTreeVariant;
})(typeof window !== 'undefined' ? window : globalThis);
