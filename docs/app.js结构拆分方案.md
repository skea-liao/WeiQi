# app.js 结构拆分方案

> 定稿：2026-12-10。拆分而非重写：函数体逐字搬运，行为不变；只迁移「函数定义位置」与「共享状态作用域（闭包 → global）」。

## 1. 背景与目标

`js/app.js` 单文件 5632 行，承载 18 个功能域、285 个函数，是当前最大的可维护性风险点。本方案将其拆为「编排层 app.js + 8 个域模块」，单文件行数降到 350–900，职责清晰，便于后续维护。

## 2. 约束

- **拆分而非重写**：函数体逐字搬运，不改逻辑、不改签名、不改行为。
- **版本一致性**：业务脚本有变 → 四处 bump（`js/app.js` APP_VERSION / `package.json` version / `js/changelog.js` 首条 v / `sw.js` CACHE_VERSION）+ README 同步。
- **测试纪律**：黑盒驱动（data-act 点击 + 断言渲染/localStorage），拆分后 render 路由 + data-act 分发 + boot 不变，断言全过。每阶段 `npm test` 验证。
- **文档纪律**：本方案只增不改；迭代方案 `docs/迭代方案-2026-12.md` 末尾追加拆分记录。

## 3. 目标结构

| 文件 | 职责 | 估计行数 |
|---|---|---|
| `js/core.js` | 共享状态 + 存储/sanitize + 进度元数据 + 导航/UI 工具 | ~900 |
| `js/home-ui.js` | 首页/路径/课程入口/关卡入口 | ~700 |
| `js/tree.js` | 解树课 | ~390 |
| `js/level.js` | 关卡练习（play/drill/variant/quiz） | ~660 |
| `js/game.js` | 对局 + 教练面板 | ~600 |
| `js/review.js` | 复盘中心 + 笔记/回收站 | ~620 |
| `js/classic-ui.js` | 经典棋局 UI（题库数据仍在 classics.js） | ~460 |
| `js/app.js` | 编排层（render 路由 + data-act 分发 + boot） | ~350 |

## 4. 状态共享（global 直接暴露）

`core.js` 把共享状态挂到 `global`：`state` / `gameStore` / `game` / `route` / `playSession` / `treeSession` / `reviewState` / `coachState` / `classicFilter` / `reviewFilters` 等；函数挂到 `global.viewHome` 等。功能域模块读 `global.state`。**调用处几乎零改动**（裸函数名仍解析到全局）。

## 5. 引入顺序（index.html + tests/*.js 的 require 同步）

```
store → cloudsync → engine → ai → board → lessons → levels → coach →
changelog → proverbs → classics → core → tree → level → game → review →
classic-ui → home-ui → app
```

`core.js` 必须在功能域模块之前（它们读 global.state）；`app.js` 编排层最后。tests/app-flow.js 等 8 个套件的 require 列表同步加新模块（只改 require，不改断言——测试黑盒不受内部函数位置影响）。

## 6. 迁移节奏（4 阶段，每阶段 npm test 全过即发版）

每阶段可独立交付、可独立回退。失败即回退该阶段，不连累其他阶段。

### 阶段 1：抽 core.js

迁入（app.js 闭包变量改 global 暴露）：

- 常量：`STORAGE_KEY` / `APP_VERSION` / `BLACK` / `WHITE` / `ICONS` / `$` / `LESSON_MAP` / `PATH` / `PRACTICE_IDS` / `LEGACY_LEVEL_MAP` / `LEGACY_LESSON_MAP` / `GAME_KEY` / `TRASH_KEY` / `GAME_SIZES` / `GAME_LEVELS` / `LEGACY_LEVEL` / `COL_LABELS` / `MARK_FACTOR` / `TAB_SCREENS`
- 状态：`state` / `gameStore` / `game` / `route` / `playSession` / `treeSession` / `reviewState` / `coachState` / `classicFilter` / `classicCoachMode` / `reviewReturnSource` / `reviewReturnScroll` / `reviewFilters` / `reviewFilterDraft` / `reviewFilterOpen` / `reviewPromptShown` / `lastRenderedScreen` / `homeProverb` / `homeProverbIdx` / `homeAccordion` / `lastLoadDroppedUnreviewable` / `aiTimer` / `aiToken`
- 存储/sanitize：`defaultState` / `normalizeLevelRecord` / `loadState` / `saveState` / `normalizeLevel` / `defaultGameStore` / `newGid` / `sanitizeNotes` / `sanitizeMove` / `cleanStones` / `sanitizeSetupObj` / `sanitizeClassic` / `sanitizeRoutes` / `sanitizeCurrent` / `safeField` / `hasReviewableLine` / `countUnreviewableRecords` / `loadGameStore` / `saveGameStore` / `restoreGame` / `persistGame` / `cancelAI` / `saveHasReviewData` / `localSaveIsEmpty` / `armEmptyPushAfterCleanup` / `baseBoardFromGame` / `rebuildGame` / `gameViewAt`
- 进度元数据：`lessonDone` / `levelDone` / `frontierPracticeIndex` / `LevelUnlockedIn` / `isPracticeUnlocked` / `lessonsDoneCount` / `levelsDoneCount` / `totalStars` / `practiceNo` / `stepIndexOf` / `nextStepAfter`
- 导航/UI 工具：`go` / `markLast` / `toast` / `vibrate` / `showDialog` / `closeDialog` / `showConfirmDiscard` / `esc` / `fmtDateTime` / `progressBar` / `cellPct` / `posPct` / `gridSVG` / `boardHTML` / `defaultReviewFilters`

app.js 改为：删除上述定义，改为 `global.xxx = xxx` 暴露（或直接在 core.js 末尾挂 global，app.js 不再重复）。`index.html` 在 `classics.js` 之后、`app.js` 之前插入 `<script src="js/core.js"></script>`。tests require 同步加 core。

### 阶段 2：抽 tree.js + review.js

- `tree.js`：`treeUserColor` / `treeAiColor` / `treeInitBoard` / `startTreeLesson` / `treeStart` / `treeNumbers` / `treeAutoDemo` / `treeFrame` / `viewTreeLesson` / `viewTreeObserve` / `viewTreeVariant` / `updateTreeSay` / `treeResetFrame` / `treeMove` / `treeReveal` / `treeUndo` / `treeShowSolution` / `treeRetry` / `treeNext` / `treeFinish` / `answerTreeVariant`
- `review.js`：`startReview` / `closeReview` / `reviewTimeAt` / `reviewOutcome` / `reviewMoveCount` / `gameScoreSummary` / `classicNameForId` / `buildReviewItems` / `reviewStableCompare` / `sortReviewItems` / `filterReviewItems` / `activeReviewFilterKeys` / `reviewFilterTagLabel` / `reviewRecordRowHtml` / `reviewFilterOptionsHtml` / `reviewFilterGroupHtml` / `reviewFilterSheetHtml` / `openReviewFilterSheet` / `maybePromptReviewCleanup` / `purgeUnreviewableRecords` / `viewReviewHub` / `reviewStoneHtml` / `reviewNoteRowHtml` / `reviewMoveNotesHtml` / `reviewAllNotesHtml` / `reviewNotesEmptyHtml` / `viewReview` / `handleGameTap` / `coachGuess` / `viewGame` / `viewGameLobby` / `showGameResultDialog` / `notesForGame` / `noteCountForGame` / `addReviewNote` / `deleteReviewNote` / `findReviewNote` / `editReviewNote` / `getReviewTrash` / `saveReviewTrash` / `putReviewNoteInTrash` / `reviewNoteIdsInTrash` / `restoreReviewNote` / `deleteReviewNoteFromTrash` / `showReviewTrashDialog` / `openReviewNoteEditDialog` / `openReviewNoteDialog`

index.html 插入 `tree.js` / `review.js`（core 之后、level 之前）；tests require 同步加。

### 阶段 3：抽 level.js + game.js

- `level.js`：`sessionPayload` / `collectStones` / `viewPlay` / `renderPlayBoard` / `lifeMemo` / `analyzeLifeMemo` / `playStatusText` / `floatScore` / `floatScoreOn` / `handleBoardTap` / `treeMoveFromTap` / `playMove` / `drillSteps` / `drillColor` / `drillUserTarget` / `drillStatusText` / `updateDrillSay` / `applyDrillStone` / `renderDrillBoard` / `viewDrill` / `drillHint` / `advanceDrill` / `drillMove` / `viewVariant` / `answerVariant` / `viewQuiz` / `answerQuiz` / `winLevel` / `failLevel` / `showHint` / `levelMeta` / `komiFor`
- `game.js`：`startGame` / `maybeAIMove` / `gameApplyMove` / `gameApplyPass` / `endGameByScore` / `resignGame` / `finishGame` / `undoGame` / `gameBoardHtml` / `computeDeadSet` / `lastScoreMoves` / `updateScoreBar` / `gameStatusText` / `renderGameBoard` / `renderLiveBoardForView` / `exitHintHistory` / `recordGame` / `coachAskTarget` / `computeMoveNote` / `ensureCoachNotes` / `currentCoachNote` / `maybeCoachNote` / `closeCoach` / `coachCardHead` / `renderCoachPanel` / `openCoachLog` / `showKeyPoint` / `diagnoseAroundCurrent`

index.html 插入 `level.js` / `game.js`；tests require 同步加。

### 阶段 4：抽 classic-ui.js + home-ui.js，app.js 瘦身为编排层

- `classic-ui.js`：`CLASSIC_FILTER_CATEGORIES` / `classicMatchesFilter` / `classicPlayCount` / `classicMiniBoard` / `classicInProgress` / `classicOpenConfirmed` / `startClassic` / `pushClassicRoute` / `mapGoalResult` / `classicSettle` / `classicCoachNote` / `renderClassicBoard` / `renderClassicCoach` / `classicCoachBarHtml` / `goalShortText` / `viewClassic` / `classicGoalCardHtml` / `viewClassicGame` / `showClassicResultDialog` / `openClassicRoute`
- `home-ui.js`：`viewWelcome` / `levelIdExists` / `pickProverb` / `chapterStepRows` / `viewHome` / `viewPath` / `viewLesson` / `openLesson` / `completeLesson` / `replayLevel` / `openLevel` / `startLevel` / `saveName`
- `app.js` 编排层保留：`render` / `renderTabbar` / `boot` / `bootAfterSync` / `changelogItemsHtml` / `changelogHtml` / `getSeenVersion` / `setSeenVersion` / `cmpVersion` / `swReg` / `showUpdateBar` / `hideUpdateBar` / `showWhatsNew` / `applyUpdate` / `checkUpdate` / `bindSWUpdate` / `setupSWUpdate` / `announceNewVersion` / `exportSave` / `downloadSave` / `importText` / `applyImport` / `applyCloudSave` / `clearAll` / `buildShareText` / `legacyCopyText` / `shareProgress` / `row` / `cloudLoggedIn` / `cloudRows` / `showCloudLoginDialog` / `viewMe` / data-act 事件分发

index.html 插入 `classic-ui.js` / `home-ui.js`；tests require 同步加。最终 `npm test` 全过 + 发版。

## 7. 测试与发版纪律

- 测试：黑盒驱动，拆分后 render 路由 + data-act 分发 + boot 不变，断言全过。每阶段 `npm test` 验证。
- 发版：业务脚本有变 → 四处 bump + README 同步。分阶段各发一版，不推半成品。
- 文档：`docs/迭代方案-2026-12.md` 末尾追加拆分记录（只增不改）。

## 8. 风险与缓解

- 全局命名空间污染 → 项目自有命名、无第三方冲突；先 global 直接暴露，观察，必要时再收命名空间。
- 引用顺序错致 undefined → core 最先加载，tests require 顺序同步。
- 拆分引入 bug → 分阶段、每阶段测试验证、可独立回退。

## 9. 交付格式（每阶段）

- 改了哪些文件（新增模块 + app.js + index.html + tests require）
- `npm test` 结果（全过项数）
- 是否推送（是/否）+ 版本号/缓存号
- 迭代方案追加记录
