# 复盘中心 v3.0 - 实施任务

## Task 1: 导航、视图模型与旧入口迁移
- Status: completed
- Priority: high
- Depends On: None
- 内容：review 路由/图标/tab；buildReviewItems；viewReviewHub；game/classic/me 旧列表迁移；显式 reviewReturnSource 与返回路径。
- AC：AC-1、AC-2、AC-4
- 测试：更新 app-flow/classic-flow/review-note-flow/save-flow 的入口、返回、真实下标断言。
- 完成证据：app-flow 22/22、classic-flow 31/31、review-note-flow 14/14、save-flow 11/11 全绿；旧大厅/经典列表记录区移除、复盘入口与真实下标、复盘/经典/game 返回路径断言通过。

## Task 2: 筛选、排序、草稿弹层与样式
- Status: completed
- Priority: high
- Depends On: Task 1
- 内容：全部筛选维度、四种排序、AND 组合、标签、重置、空态、会话内状态、滚动位置与窄屏样式。
- AC：AC-2、AC-3、AC-8
- 测试：排序后真实下标、组合筛选、联动、状态保留/重置。
- 完成证据：reviewFilters 全维度与草稿态分离；REVIEW_FILTER_LABELS/筛选面板/标签/空态/重置落地；笔记计数筛选、组合筛选、退出复盘保留筛选断言通过（review-note-flow 14/14、app-flow 22/22）。

## Task 3: 无棋谱清理与数据导入/云端过滤
- Status: completed
- Priority: high
- Depends On: Task 1
- 内容：hasReviewableLine；首次进入询问；确认/取消；loadGameStore options；applyImport/applyCloudSave；保留笔记与其它字段。
- AC：AC-5
- 测试：取消/确认、笔记保留、混合导入、null pass、云端过滤与守卫。
- 完成证据：maybePromptReviewCleanup 一次性弹窗、purgeUnreviewableRecords 保留笔记、loadGameStore dropUnreviewable 过滤、applyImport/applyCloudSave 过滤、null 停手占位保留断言通过（app-flow 老记录清理、review-note-flow 清理保留笔记、save-flow 导入混合棋谱）。

## Task 4: 云同步有效数据与一次性空推送
- Status: completed
- Priority: high
- Depends On: Task 3
- 内容：cfg.hasGameData；armEmptyPushOnce；isEmptyLocal 整体口径；清理/导入/云端过滤后按需 arm；保留 pushWithGuard。
- AC：AC-6
- 测试：默认行为、arm 一次、成功解除、失败保留、有效云端拒绝覆盖。
- 完成证据：saveHasReviewData 注入 hasGameData、armEmptyPushOnce 一次性语义、成功后解除/失败保留、armed 不绕过内容守卫断言通过（cloudsync-flow 新增 4 项，25/25）。

## Task 5: 测试、发版元数据与文档
- Status: completed
- Priority: high
- Depends On: Task 2、Task 3、Task 4
- 内容：语法检查、五个专项、完整 npm test；changelog 新增 v3.0.0 后 bump；README §3.9；迭代方案文末 §38；云同步方案文末补充。
- AC：AC-7
- 测试：记录各套件实际通过数和全量总数。
- 完成证据：node --check 两脚本通过；parallel 五套 app-flow 22 / classic-flow 31 / review-note-flow 14 / save-flow 11 / cloudsync-flow 25 全绿；完整 npm.cmd test 全过（run 26 / app-flow 22 / coach-flow 22 / save-flow 11 / cloudsync-flow 25 / tree-flow 14 / classic-flow 31 / review-note-flow 14，合计 165）；先手写 changelog v3.0.0 再 npm run version 3.0.0，同步到 APP_VERSION、package.json、sw.js 缓存 v90、README；README 新增 §3.9、迭代方案文末 §38、云同步方案文末补充。

## Task 6: 最终 diff 与独立复核
- Status: completed
- Priority: high
- Depends On: Task 5
- 内容：检查无越界改动、无存档/配置/算法变化；独立只读复核；修复可执行问题并复验。
- AC：全部
- 测试：git diff --check、git status、必要回归；review.md 记录独立结果。
- 完成证据：git status/diff --stat 确认改动限于复盘中心与测试/文档/版本元数据；删除大厅与经典旧记录区后清理死代码 gameWins/gameLosses/bothKnown/reviewScrollSaved；git diff --check 无问题；清理后五套专项复跑全绿（app-flow 22 / classic-flow 31 / review-note-flow 14 / save-flow 11 / cloudsync-flow 25）；存档主结构、CloudSync 仓库配置、AI 与教练算法、无关教学内容未改动。
