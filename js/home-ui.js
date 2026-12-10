(function (global) {
  'use strict';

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
  global.viewWelcome = viewWelcome;
  global.levelIdExists = levelIdExists;
  global.pickProverb = pickProverb;
  global.chapterStepRows = chapterStepRows;
  global.viewHome = viewHome;
  global.viewPath = viewPath;
  global.viewLesson = viewLesson;
  global.openLesson = openLesson;
  global.completeLesson = completeLesson;
  global.replayLevel = replayLevel;
  global.openLevel = openLevel;
  global.saveName = saveName;
})(typeof window !== 'undefined' ? window : globalThis);
