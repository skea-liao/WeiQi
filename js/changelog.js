/* 版本日志：由 index.html 在 app.js 之前引入，app.js 读取后在「我的」页展示。
 * 日期口径：2.0.0 起以实际发布日为准；更早条目为按提交记录推算的估算日期。 */
(function (global) {
  'use strict';

  var CHANGELOG = [
    {
      v: '3.4.3', date: '2026-12-10', title: '阶段 4：抽取 js/classic-ui.js + js/home-ui.js，app.js 瘦身为编排层',
      items: [
        '新增 js/classic-ui.js：经典棋局 UI 域 22 个函数（CLASSIC_FILTER_SIZES / CLASSIC_FILTER_CATEGORIES / classicMatchesFilter / classicPlayCount / classicMiniBoard / classicInProgress / classicOpenConfirmed / startClassic / pushClassicRoute / mapGoalResult / classicSettle / classicCoachNote / renderClassicBoard / renderClassicCoach / classicCoachBarHtml / goalShortText / viewClassic / classicGoalCardHtml / viewClassicGame / showClassicResultDialog / openClassicRoute）逐字抽取到新文件，IIFE 末尾挂 global（先于 app.js 加载）',
        '新增 js/home-ui.js：首页/路径/课程入口域 12 个函数（viewWelcome / levelIdExists / pickProverb / chapterStepRows / viewHome / viewPath / viewLesson / saveName / openLesson / completeLesson / replayLevel / openLevel）逐字抽取到新文件，IIFE 末尾挂 global（先于 app.js 加载）',
        'app.js 瘦身为编排层：删除两域已迁函数，保留 window.startLevel = startLevel 桥接（home-ui 的 replayLevel/openLevel 调用 startLevel），挂载区注释同步归 home-ui.js / classic-ui.js',
        'index.html 在 game.js 之后、app.js 前插入 classic-ui.js / home-ui.js；6 个测试套件 require 顺序同步为 core → tree → review → level → game → classic-ui → home-ui → app',
        '回归底线：npm test 全部通过（199 项），每阶段可独立回退',
      ]
    },
    {
      v: '3.4.2', date: '2026-12-10', title: '阶段 3：抽取 js/level.js + js/game.js',
      items: [
        '关卡练习域 31 个函数（sessionPayload/collectStones/viewPlay/renderPlayBoard/analyzeLifeMemo/playStatusText/floatScore/floatScoreOn/handleBoardTap/treeMoveFromTap/playMove/drillSteps/drillColor/drillUserTarget/drillStatusText/updateDrillSay/applyDrillStone/renderDrillBoard/viewDrill/drillHint/advanceDrill/drillMove/viewVariant/answerVariant/viewQuiz/answerQuiz/winLevel/failLevel/showHint/levelMeta/komiFor）逐字抽取到新文件 js/level.js（IIFE，先于 app.js 加载），含 lifeMemo 死活缓存',
        '对局/教练域 27 个函数（startGame/maybeAIMove/gameApplyMove/gameApplyPass/endGameByScore/resignGame/finishGame/undoGame/gameBoardHtml/computeDeadSet/updateScoreBar/gameStatusText/renderGameBoard/renderLiveBoardForView/exitHintHistory 等教练提示与诊断函数，至 diagnoseAroundCurrent）逐字抽取到新文件 js/game.js，lastScoreMoves 用访问器桥接',
        'game.js 运行期调用的 classicSettle/renderClassicBoard/renderClassicCoach 暂挂 window（阶段 4 经典 UI 迁移后归 classic.js）',
        'index.html 与 6 个测试套件 require 同步（core → tree → review → level → game → app）',
        '回归底线：npm test 全部通过，每阶段可独立回退'
      ]
    },
    {
      v: '3.4.2', date: '2026-12-10', title: '阶段 3：抽取 js/level.js + js/game.js',
      items: [
        '关卡练习域 31 个函数（sessionPayload/collectStones/viewPlay/renderPlayBoard/analyzeLifeMemo/playStatusText/floatScore/floatScoreOn/handleBoardTap/treeMoveFromTap/playMove/drillSteps/drillColor/drillUserTarget/drillStatusText/updateDrillSay/applyDrillStone/renderDrillBoard/viewDrill/drillHint/advanceDrill/drillMove/viewVariant/answerVariant/viewQuiz/answerQuiz/winLevel/failLevel/showHint/levelMeta/komiFor）逐字抽取到新文件 js/level.js（IIFE，先于 app.js 加载），含 lifeMemo 死活缓存',
        '对局/教练域 27 个函数（startGame/maybeAIMove/gameApplyMove/gameApplyPass/endGameByScore/resignGame/finishGame/undoGame/gameBoardHtml/computeDeadSet/updateScoreBar/gameStatusText/renderGameBoard/renderLiveBoardForView/exitHintHistory 等教练提示与诊断函数，至 diagnoseAroundCurrent）逐字抽取到新文件 js/game.js，lastScoreMoves 用访问器桥接',
        'game.js 运行期调用的 classicSettle/renderClassicBoard/renderClassicCoach 暂挂 window（阶段 4 经典 UI 迁移后归 classic.js）',
        'index.html 与 6 个测试套件 require 同步（core → tree → review → level → game → app）',
        '回归底线：npm test 全部通过，每阶段可独立回退'
      ]
    },
    {
      v: '3.4.1', date: '2026-12-10', title: '修复阶段 2 后手机端无法进入',
      items: [
        '阶段 2 抽取后 app.js IIFE 内用 global.xxx = xxx 暴露函数到全局，但 app.js 的 IIFE 未接收 global 参数，浏览器中 global 未定义导致 ReferenceError，整个应用无法启动',
        '修复：将 global.collectStones 等 13 处 global. 改为 window.，Object.defineProperty(global,...) 改为 Object.defineProperty(window,...)，与阶段 1 core.js 的 window 暴露口径一致'
      ]
    },
    {
      v: '3.4.0', date: '2026-12-10', title: '阶段 2：抽取 js/tree.js + js/review.js',
      items: [
        '解树课 21 个函数（treeUserColor/treeAiColor/treeInitBoard/startTreeLesson/treeStart/treeNumbers/treeAutoDemo/treeFrame/viewTreeLesson/viewTreeObserve/viewTreeVariant/updateTreeSay/treeResetFrame/treeMove/treeReveal/treeUndo/treeShowSolution/treeRetry/treeNext/treeFinish/answerTreeVariant）逐字抽取到新文件 js/tree.js（IIFE，先于 app.js 加载），函数体逐字搬运、不改逻辑/签名/行为，直接挂 global',
        '复盘中心 46 个函数（startReview/closeReview/reviewTimeAt/reviewOutcome/reviewMoveCount/gameScoreSummary/classicNameForId/buildReviewItems/reviewStableCompare/sortReviewItems/filterReviewItems/activeReviewFilterKeys/reviewFilterTagLabel/reviewRecordRowHtml/reviewFilterOptionsHtml/reviewFilterGroupHtml/reviewFilterSheetHtml/openReviewFilterSheet/maybePromptReviewCleanup/purgeUnreviewableRecords/viewReviewHub/reviewStoneHtml/reviewNoteRowHtml/reviewMoveNotesHtml/reviewAllNotesHtml/reviewNotesEmptyHtml/viewReview/handleGameTap/coachGuess/viewGame/viewGameLobby/showGameResultDialog/notesForGame/noteCountForGame/addReviewNote/deleteReviewNote/findReviewNote/editReviewNote/getReviewTrash/saveReviewTrash/putReviewNoteInTrash/reviewNoteIdsInTrash/restoreReviewNote/deleteReviewNoteFromTrash/showReviewTrashDialog/openReviewNoteEditDialog/openReviewNoteDialog）逐字抽取到新文件 js/review.js，app.js 改为依赖 global 暴露',
        'tree/review 依赖的 14 个 app.js 辅助函数（collectStones/completeLesson/recordGame/komiFor/renderCoachPanel/diagnoseAroundCurrent/maybeAIMove/levelMeta/gameBoardHtml/gameStatusText/coachAskTarget/currentCoachNote/gameApplyMove/showKeyPoint）挂 global；liveGameBeforeReview 用访问器桥接闭包变量与 global，函数间调用仍走裸函数名解析到全局，调用点零改动',
        'index.html 在 core.js 之后、app.js 之前插入 tree.js/review.js；6 个测试套件 require 同步（core → tree → review → app），tree-flow 只测数据不加载 app.js 无需改动',
        '回归底线：npm test 全部通过（一致性 6 + run 29 + app 26 + coach 24 + diagnose 19 + save 11 + cloudsync 25 + tree 14 + classic 31 + review-note 14 = 195 项），每阶段可独立回退'
      ]
    },
    {
      v: '3.3.1', date: '2026-12-10', title: '阶段 1：抽取 js/core.js 共享层',
      items: [
        '将 app.js 的共享状态与基础设施逐字抽取到新文件 js/core.js（IIFE，先于 app.js 加载），函数体逐字搬运、不改逻辑/签名/行为，不引入 WeiQi 命名空间，直接挂 global',
        '被重新赋值的运行时状态（route/game/gameStore/reviewState/coachState/playSession/treeSession/筛选态/AI 计时等）用访问器属性桥接闭包变量与 global，测试环境重 require app.js 时经 resetRuntimeState() 按当前 localStorage 重置，避免跨 boot 残留',
        'app.js 补回 window.render/window.$，boot 前重置运行时状态；6 个测试套件在 require app.js 前 require core.js',
        '回归底线：npm test 全部通过（一致性 6 + run 29 + app 26 + coach 24 + diagnose 19 + save 11 + cloudsync 25 + tree 14 + classic 31 + review-note 14 = 195 项）'
      ]
    },
    {
      v: '3.3.0', date: '2026-12-10', title: 'AI 棋形与大局观 · 批次 2：大场价值排序',
      items: [
        'chooseMove 大场点轻奖励由固定 +18 改为按空区规模分档（§3.3）：空区 ≥12 目 +28、≥6 目 +18、其余 +8；bigPoints 返回结构改为 {x,y,size}，补记每个空区规模，选择处按规模取档',
        'patternW 分层缩放与战术启发式（吃子/救棋/打吃/气/连接/贴边/星位）均不动，仅替换大场点奖励分档',
        '回归底线：run.js AI 段 5 项（空盘星位/会吃/先手吃住/不送虎口/候选合法）全过；classic-flow 强制停手路径不受影响'
      ]
    },
    {
      v: '3.2.1', date: '2026-12-10', title: 'AI 棋形与大局观 · 批次 1：效率惩罚 + 棋形模式库',
      items: [
        'AI 评估加入效率惩罚（仅落在无战术收益的落点才生效，吃子/救棋/打吃收益 >0 时全部豁免，战术优先）：过度集中落点 5×5 邻域己方 ≥8 子减分、一线长蛇落点（一线且同线己方连续 ≥4）叠加减分、厚味旁落子减分',
        '新增棋形模式库（5×5 邻域模板查表，9/13/19 通用）：拆二拆三、立二拆三、对方愚形方要点落子加分，命中分按 patternW 缩放',
        'CONFIG 五档新增 patternW：beginner 0.3 / novice 0.5 / intermediate 0.75 / advanced 0.9 / master 1.0，模式分与效率惩罚统一按 patternW 缩放，权重保守、均可回退'
      ]
    },
    {
      v: '3.2.0', date: '2026-12-09', title: 'AI 棋力升级 · 批次 C：五档难度 UI',
      items: [
        '难度由三档改为五档：入门 / 初级 / 中级 / 高级 / 挑战，高级档配合批次 B 的 2 层对抗搜，挑战档大场全开',
        '旧档 easy/normal/hard 读取时自动归一（easy→入门、normal→初级、hard→高级），不迁移、不回写存档'
      ]
    },
    {
      v: '3.1.8', date: '2026-12-09', title: 'AI 棋力升级 · 批次 B：局面评估器 + 2 层对抗搜',
      items: [
        'engine.js 新增 Go.evaluatePosition：清死子 → 数子数空 → 中立区按影响力分配 → 厚薄微调，9/13/19 统一口径，按局面缓存',
        'ai.js 高级档开启 2 层对抗搜：前 8 候选 → 对方 top3 应 → 我方 top1 再下，节点 ≤300、超时自动跳过不阻塞落子',
        '战术启发式为主、整盘评估为辅，对抗搜不覆盖吃子/救棋等强战术手；终局仍走精确结算',
        '19 路最坏单步实测 553ms，低于 620ms 红线'
      ]
    },
    {
      v: '3.1.7', date: '2026-12-09', title: 'AI 棋力升级 · 批次 A：占大场',
      items: [
        'AI 候选点新增全局大场点：空区中心、星位、己方棋子 2 格外向外拆点，修复「不会占大场」',
        '保留原有战术启发式（吃子/救棋/打吃/气/连接），只做候选扩充与排序，不重写评估',
        '大场点在中盘能与弱战术手竞争，中盘观感明显提升'
      ]
    },
    {
      v: '3.1.6', date: '2026-12-09', title: '复盘诊断流畅度修复',
      items: [
        '翻看旧棋局时电脑评价不再一截一截地蹦：诊断改为静默后台分批计算，只在当前手的评价从无到有或全部算完时刷新页面，消除闪烁与滚动位置丢失',
        '当前手的诊断评价就绪后不再重复显示单手讲评卡，两张评价卡合并为一张诊断卡',
        '退出复盘时清理诊断会话，避免多次复盘累积占用内存'
      ]
    },
    {
      v: '3.1.5', date: '2026-12-09', title: '复盘讲评修复与教学化',
      items: [
        '修复误导性讲评：对方应对推演只报真实可用的点（切断时报粘回点、提子时报能扩大收益的点），远处或落子后没好处的漏提不再误报',
        '讲评不再出现「——这手是X」这类生硬后缀；失误类型统一显示中文名（送吃送子 / 漏打吃 / 撞气自杀 / 漏提子 / 拆边一线）',
        '复盘条目都带坐标（如「第 5 手（H3）」），败笔在诊断卡标红',
        '教学化：每种失误讲清「这手看起来为什么对、实际错在哪」；建议按你的最高频失误给具体动作（如「本盘最高频失误是漏提子（2 次）——见 2 气孤子先提」）',
        '同类失误 ≥2 次会在综合评价里点出「本盘你的系统性弱点」；电脑的好棋改从你的视角讲',
        '亮点收紧：只有真正提子或占到关键点的手才算你的亮点；分段趋势只看有明确好坏判定的手'
      ]
    },
    {
      v: '3.1.4', date: '2026-12-08', title: '更新提示流程修正',
      items: [
        '检查更新不再误判「已是最新版本」：等 sw.js 比对完成并留出事件宽限后才下结论，确实有新版本时直接给底部「发现新版本」提示条',
        '检测到新版本时直接弹「版本与更新」清单，不再先弹「已更新到 vX」说明再弹清单，多个弹窗合为一个'
      ]
    },
    {
      v: '3.1.3', date: '2026-12-08', title: '教练讲稿升级：按执黑/执白分视角评价',
      items: [
        '白棋落子：从你（黑棋）视角解读——这手是进攻还是防守、对你构成什么威胁、你要不要应对，不再只报「白棋吃掉 N 子」的事实',
        '黑棋落子：从你视角解读——这手是进攻/防守/逃跑/布局、对双方局面影响如何、对方可能怎么应，不再泛泛报气数',
        '每手讲稿带攻防定性（进攻/防守/逃跑/布局），有对方应对推演时给出「对方可能在 X 应对」',
        '白棋败笔（自己只剩 1 气）明确标为败笔并提示你趁机反打吃，不再只说「小心」'
      ]
    },
    {
      v: '3.1.2', date: '2026-12-08', title: '教练提示修正：坐标口径统一 + 打吃给逃活建议',
      items: [
        '口播坐标与棋盘标签统一为自下而上编号（如最底行是 1、最顶行是 9），不再出现「说 E11、盘上标 E3」的错位',
        '打吃提示补上被吃方视角：可连出时提示「抢先在 B7 落子即可连出逃活」，确实无处可逃时如实说明并建议打吃对方反先，不再只讲提子方',
        '送吃/漏提讲稿同样按逃活可行性改写：先判断能不能连出再给建议，诊断卡坐标与棋盘标签一致'
      ]
    },
    {
      v: '3.1.1', date: '2026-12-08', title: '复盘诊断补齐：全手覆盖 + 按手呈现 + 分段趋势',
      items: [
        '诊断覆盖全部手数：不再只算当前手 ±2，其余手按每批 2 手分帧补齐，翻到任何一手都有评价',
        '翻手即时抢占：上一手/下一手/跳转时间轴时，围绕新手重新优先诊断（已算结果保留不重算）',
        '复盘页按手显示诊断卡：问题手标红并给出建议改在坐标（如「建议改在 E4」），未算完的手显示「分析中…」占位',
        '趋势改为每 10 手一段的领先变化，标注 lead 变号的手为转折点（如「领先变化出现在第 11 手前后」）',
        '趋势门槛修正：≥15 手即出趋势，13 路短局也能看到前后段对比'
      ]
    },
    {
      v: '3.1.0', date: '2026-12-08', title: 'AI 棋力与讲评升级：复盘诊断引擎',
      items: [
        '复盘新增「诊断中…」区块：按当前查看手 ±2 优先抢占诊断，之后每批 2 手分帧算完，不再一次性卡顿',
        '新增五类初学者错误规则库（送吃、漏打吃、撞气自杀、拆边一线、漏提），每条带坐标与修复建议',
        '双轨诊断：规则库优先命中走规则轨，未命中用引擎 easy 档参照兜底，推荐一律称「电脑推荐」',
        '复盘 summary 扩展：topLosses（失分点 Top3 带坐标与推荐点）、themes（模式聚类）、phaseTrending（后段趋势粗略标注）',
        '复盘 summary 渲染新区块：模式标签、失分点列表（实际坐标 vs 推荐坐标）、诊断中提示',
        '换一手推演档位 easy → normal，推荐质量提升',
        '讲稿关键点位带坐标名（如 C4），棋盘同步高亮'
      ]
    },
    {
      v: '3.0.4', date: '2026-12-07', title: '修复：更新后页面不自动刷新',
      items: [
        '点「立即更新」后页面没变化——新版本 Service Worker 接管后页面不会自动刷新，一直跑旧代码；现在接管后自动刷新，无需手动点更新',
        '此前只有手动关掉重开才能拿到新版本，现在打开 App 即自动更新到最新版'
      ]
    },
    {
      v: '3.0.3', date: '2026-12-07', title: '复盘页提示卡素雅化',
      items: [
        '电脑提示与「换一手」结果卡改用素雅格式：无外框阴影，仅左侧竖线区分（电脑提示蓝、换一手 jade），字号收紧，与「我的记录」风格统一',
        '换一手兜底说明文案精简为一句'
      ]
    },
    {
      v: '3.0.2', date: '2026-12-07', title: '复盘页排版：本手记录上移、电脑提示下移',
      items: [
        '复盘页「我的记录」拆为两段：当前手数的记录紧跟导航按钮下方（无外框、左侧竖线标记），电脑提示卡排在其后，其余手数与整盘记录收在底部「全盘记录」区',
        '点到第 N 手时只显示该手的记录，写了几条显示几条；整盘记录归入全盘区不占本手区',
        '「如果换一手」按钮移至电脑提示下方；全盘记录区用分隔线与本手区分隔'
      ]
    },
    {
      v: '3.0.1', date: '2026-12-07', title: '复盘记录卡片正文占满整行',
      items: [
        '「我的记录」每条卡片正文恢复满宽，「编辑 / 删除」改为贴右上角浮动，不再在右侧空出一整列空白'
      ]
    },
    {
      v: '3.0.0', date: '2026-12-07', title: '复盘中心：对局与经典记录统一入口、跨类型筛选排序',
      items: [
        '底部导航改为「首页 / 经典 / 复盘 / 对局 / 我的」，新增「复盘」页',
        '对局大厅与经典列表不再各自维护记录区，普通对局记录和经典尝试统一迁入复盘中心，「我的」页记录入口同样进入复盘中心',
        '两类记录按结束时间跨类型混排；支持类型、经典局名、路数、胜负、经典分类、笔记条数、最近 7/30 天筛选，以及时间 / 笔记数 / 手数排序',
        '筛选排序只改展示顺序，行上保留原数组下标，点击一定打开对应那一局；已启用筛选以标签显示、可逐项移除',
        '复盘来源分为复盘中心 / 经典结算 / 实战对局三种，关闭后分别回到复盘中心（并恢复滚动）、经典列表、对局大厅；笔记、换一手、返回实战行为不变',
        '没有棋谱的老对局记录首次进入复盘中心时询问后批量删除，删除只清记录、对应复盘笔记保留',
        '导入存档与采纳云端存档时自动过滤无 line / line 非数组 / 空数组的普通记录；null 是停手占位，属有效棋谱保留',
        '云同步有效数据判断改为看有效棋谱 / 经典路线 / 复盘笔记；新增一次性空存档推送例外，仅在清理后确认本地为空时生效，内容守卫仍拒绝空覆盖'
      ]
    },
    {
      v: '2.21.17', date: '2026-12-06', title: '修复启动时云端同步提示与版本更新弹窗叠加',
      items: [
        '云端拉取超过 5 秒时先进入首屏，晚到的同步结果静默采纳，不再弹出「已从云端恢复」提示，避免与版本更新弹窗先后叠加',
        '启动顺序固定：先云端同步（含提示），完成或超时后再弹版本更新说明'
      ]
    },
    {
      v: '2.21.16', date: '2026-12-06', title: '复盘页按钮文案精简、单行不换行',
      items: [
        '「记第 N 手」按钮文案改为「记 N 手」',
        '复盘页四个按钮文字均单行显示不换行（字号微调保证一行放得下）'
      ]
    },
    {
      v: '2.21.15', date: '2026-12-06', title: '复盘页操作按钮并成一排',
      items: [
        '复盘页「上一手 / 记整盘 / 记第 N 手 / 下一手」四个按钮合并为一排，按此顺序排列',
        '「返回实战」仍在对局未结束时保留在该排末尾'
      ]
    },
    {
      v: '2.21.14', date: '2026-12-06', title: '复盘记录可编辑，删除进回收站',
      items: [
        '复盘记录可直接编辑：已保存的记录点「编辑」即可修改正文，保存后生效',
        '删除记录改为移入回收站（二次确认），可在「我的 - 回收站」恢复或彻底删除',
        '「我的」页新增「回收站」入口并显示条数；回收站仅存本机，不参与云同步'
      ]
    },
    {
      v: '2.21.13', date: '2026-12-06', title: '修复「版本与更新」条目顺序错乱',
      items: [
        '修复版本历史条目顺序错乱（2.21.12 之后直接跳 2.21.9）与 v2.21.11 条目丢失问题，版本历史恢复连续',
        '发版时 changelog 条目改为新增而非覆盖，版本号 bump 流程修正'
      ]
    },
    {
      v: '2.21.12', date: '2026-12-06', title: '版本更新提示改到云端同步之后弹出',
      items: [
        '「已更新到 vX」版本说明弹窗移到云端同步完成后再判断弹出，不再与「已从云端恢复」toast、底部更新条叠加',
        '启动仍先绑定 SW 更新监听，底部「发现新版本」条照旧优先引导'
      ]
    },
    {
      v: '2.21.11', date: '2026-12-06', title: '修复手机端更新提示被云同步弹窗干扰',
      items: [
        '启动时先绑定版本更新监听再判断是否弹「已更新到 vX」，避免与云同步提示、底部更新条先后叠加',
        '「已更新到」弹窗弹出前二次复查是否有待应用的新版本，有则交给底部「立即更新」提示条引导',
        '每次打开应用强制重新比对 sw.js，iOS 主屏 PWA 也能及时拿到新版本'
      ]
    },
    {
      v: '2.21.10', date: '2026-12-06', title: '复盘从第一手开始',
      items: [
        '进入复盘页默认停在第一手，按「下一手」逐步重放，不再直接跳到最后一手'
      ]
    },
    {
      v: '2.21.9', date: '2026-12-06', title: '复盘记录：背后棋盘不再虚化',
      items: [
        '写复盘记录时背后的棋盘保持清晰可读（去掉弹层虚化遮罩），方便边写边看盘面'
      ]
    },
    {
      v: '2.21.8', date: '2026-12-06', title: '「我的」页重排',
      items: [
        '按常用顺序重排：云同步 → 对局记录 / 导出存档 / 导入存档 → 检查更新 / 版本与更新 → 放到桌面 / 清除数据 / 退出登录',
        '新增「对局记录」入口，点击直达对局页记录区',
        '移除学习进度、练习星星、对局战绩、分享成绩入口；用户卡去掉徽章，只留名字与学棋起始日',
        '检查更新独立成行，不再收进「更多」；退出登录移到页面最底部单独成组'
      ]
    },
    {
      v: '2.21.7', date: '2026-12-06', title: '「我的」页排版修复与精简',
      items: [
        '修复「立即同步」左侧标题被右侧长描述挤成竖排：标题固定单行，右侧说明单行省略',
        '「我的」页精简：学习进度与星星合并一行，云同步文案缩短，检查更新 / 放到桌面 / 清除数据收进「更多」'
      ]
    },
    {
      v: '2.21.6', date: '2026-12-06', title: '启动即拉取云端',
      items: [
        '打开应用时若已登录，先拉取云端最新存档（最多等待 5 秒）再进首屏，失败或超时回退本地，不阻塞启动',
        '启动拉取落地时不再抢先渲染，避免与首屏路由互相覆盖'
      ]
    },
    {
      v: '2.21.5', date: '2026-12-06', title: '云端恢复修复：对局记录不再被清空',
      items: [
        '修复：经典路线 result.score 为 null 时清洗抛异常，被整包 try/catch 吞掉后对局库被重置为空（云端恢复后对局记录、路线、笔记全部消失）',
        '对局存档加载改为分字段容错，任一字段清洗失败只丢该字段，绝不清空对局记录',
        '云端恢复落地校验：云端带对局数据而清洗后为空时放弃采纳、保留本地并提示，不再静默清空'
      ]
    },
    {
      v: '2.21.4', date: '2026-12-06', title: '对局保存触发云同步',
      items: [
        '修复：对局记录 / 复盘笔记保存后不再只靠手动「立即同步」，与学习进度同口径自动防抖上传云端'
      ]
    },
    {
      v: '2.21.3', date: '2026-12-06', title: '云端同步修复：拉取防缓存 + 双向结果提示',
      items: [
        '修复：云端读取曾命中浏览器 HTTP 缓存导致恢复后的数据拉不下来（GET 加缓存破坏参数）',
        '「云端备份」入口改名「立即同步」，明确双向语义：先拉云端最新数据，再上传本地更改',
        '同步结果分情况提示：双向完成 / 仅恢复 / 仅上传 / 失败带原因，不再一律报「已同步」'
      ]
    },
    {
      v: '2.21.2', date: '2026-12-06', title: '云同步数据丢失修复：内容守卫',
      items: [
        '修复：新设备（本地无对局记录）曾可推送覆盖云端含对局记录的存档，导致记录丢失',
        '拉取/推送新增内容守卫：云端缺对局记录不覆盖本地、本地缺对局记录不覆盖云端，时间戳之外再过内容一关',
        '云端存档已从 git 提交历史恢复（本次事故数据无损找回）'
      ]
    },
    {
      v: '2.21.1', date: '2026-12-06', title: '退出 GitHub 登录加确认弹窗',
      items: [
        '「退出 GitHub 登录」改为二次确认后才退出，避免误触直接退出（云端数据不受影响）'
      ]
    },
    {
      v: '2.21.0', date: '2026-12-06', title: '云同步换后端：private 仓库单文件',
      items: [
        '云同步存储由 GitHub Gist 改为 private 仓库单文件（weiqi-save 仓库的 weiqi-save.json）：固定路径直连，不再按 description 搜索 Gist，消灭「列表端点 404 / 找不到云端存档 / 新设备填存档 ID」一整类问题',
        '推送前先读云端做时间戳守卫：云端更新则先采纳云端再推合并数据，旧数据不再盲覆盖新数据；PUT 带 sha 乐观锁，409 冲突自动重读重推一次',
        '新设备零配置：登录即直连云端存档，无需手动填写任何 ID；Token 改为需 repo 权限的 classic Token',
        '「填写云端存档 ID」入口退役；旧 Gist 里的历史存档不迁移（数据仍可在旧 Gist 里手动导出）'
      ]
    },
    {
      v: '2.20.6', date: '2026-12-06', title: '云同步支持新设备填写存档 ID',
      items: [
        '修复：新设备无法自动发现云端 Gist（列表端点对该账号恒定 404）——首次同步成功的设备会显示「云端存档 ID」，新设备登录后在「我的」页「填写云端存档 ID」粘贴即可完成首次同步',
        '登录后无存档 ID 时同步提示改为引导填写，不再静默失败'
      ]
    },
    {
      v: '2.20.5', date: '2026-12-06', title: '云同步绕开列表端点异常',
      items: [
        '修复：个别账号 GET /user/gists 恒定 404 导致同步链路整体失败——改为已有 gistId 时直连 GET/PATCH /gists/{id}，列表端点仅作首次发现兜底，列表异常时不再阻断、直接新建 Gist',
        '404 报错文案修正为「云端存档不存在（可能已被删除，重新同步将重建）」，不再误报权限问题'
      ]
    },
    {
      v: '2.20.4', date: '2026-12-06', title: '云同步权限提示修正',
      items: [
        '修正：列 Gist 返回 404 的提示，由「缺少 gist 权限」改为「需用 classic Token 并勾选 user 与 gist」（该端点需 user scope，仅勾 gist 会 404）',
        '403 权限不足提示同步改为「需勾选 user 与 gist」'
      ]
    },
    {
      v: '2.20.3', date: '2026-12-05', title: '云同步可辨识 Token 并一步更换',
      items: [
        '修复：列 Gist 返回 404 时提示「Token 缺少 gist 权限（需用 classic Token 并勾选 gist）」，不再误报「找不到云端存档」',
        '「我的」页云端备份显示当前 Token 尾号 4 位，并新增「更换 GitHub Token」——直接粘贴新 Token 覆盖，无需先退出登录',
        '登录弹窗注明须用 classic Token 并勾选 gist（细粒度 Token 不支持 gist）'
      ]
    },
    {
      v: '2.20.2', date: '2026-12-05', title: '修复云同步「假成功」',
      items: [
        '修复：同步失败时不再误报「已与云端同步」，改为提示具体原因（Token 权限不足 / Token 无效 / 网络异常）',
        '「立即同步」与登录后同步都按真实结果提示；同步进行中重复点击提示「同步中」而不是成功',
        '自动保存后的 10 秒防抖推送仍按设计静默，失败留待下次启动重试'
      ]
    },
    {
      v: '2.20.1', date: '2026-12-05', title: '云同步登录改为粘贴 Token',
      items: [
        '修复：GitHub 设备码接口不支持浏览器跨域（登录报 Failed to fetch），云同步登录改为粘贴 GitHub Token',
        '登录弹窗内置 Token 创建入口（预勾 gist 权限），校验通过后只存本机；无效/权限不足给中文提示',
        '同步逻辑不变：private Gist 单文档、保存后 10 秒防抖推送、启动与登录时自动拉取'
      ]
    },
    {
      v: '2.20.0', date: '2026-12-05', title: 'GitHub 云同步',
      items: [
        '新增 GitHub 云同步：设备码登录 GitHub，存档自动同步到 private Gist，换设备登录即恢复',
        '「我的」页新增云端备份：GitHub 登录 / 立即同步 / 退出登录，显示登录名与上次同步时间',
        '本地每次保存后 10 秒防抖静默推送；启动与登录时自动拉取，云端更新则恢复并提示'
      ]
    },
    {
      v: '2.19.0', date: '2026-12-05', title: '恢复经典棋局「边上长龙求活」',
      items: [
        '恢复最早批次2 的经典棋局 classic-dragon-01「边上长龙求活」（赵治勋《死活百科全书（初级篇）》problem 85）：作为起始固定的自由对局加回经典题库，保留原始布局、黑先，不配目标判定规则；列表卡片目标文案显示「黑先」、对弈页目标卡走未知兜底。题库现为 8 局（7 局目标题 + 1 局自由对局）'
      ]
    },
    {
      v: '2.18.0', date: '2026-12-05', title: '导入存档改为粘贴导入',
      items: [
        '修复导入存档：安卓（小米浏览器等 WebView 型浏览器）与 iOS 安装型 PWA 均会拦截文件选择器，点「导入存档」不弹文件选择、无任何反应（label 转发点击同样无效）；改为粘贴导入——点「导入存档」弹出粘贴框，把导出的存档 JSON 内容完整粘贴进来即可导入，不依赖任何文件选择器，桌面、安卓、iOS 全端可用'
      ]
    },
    {
      v: '2.17.1', date: '2026-12-05', title: '修复导入导出（手机端）',
      items: [
        '修复导出存档：移动端（安装型 PWA）下脚本触发的 <a download> 下载会被系统拦截，此前只弹「已导出存档 JSON」的假提示、实际没有文件落盘；改为优先调起系统分享（navigator.share，iOS/安卓可调起分享面板把存档存到「文件」等位置），不支持分享的环境回退到常规下载',
        '修复导入存档：移动端 Safari 安装型 PWA 禁止脚本激活文件选择器，此前点「导入存档」无反应；「导入存档」行由按钮改为关联隐藏文件控件的 label，用户直接点该行由浏览器原生激活文件选择器，绕开脚本触发限制（桌面/安卓同样生效）'
      ]
    },
    {
      v: '2.17.0', date: '2026-12-05', title: '棋盘坐标加深加粗',
      items: [
        '棋盘坐标统一加深加黑：颜色由 #4a3724 / 透明度 0.7 改为 #1c130b / 透明度 0.95，字号由 0.3 微调至 0.32，字重由 600 加粗到 700，坐标更显眼、不暗沉',
        '对局、复盘、练习、解说等所有默认显示坐标的棋盘同步生效；缩略图（mini）仍不显示坐标'
      ]
    },
    {
      v: '2.16.0', date: '2026-12-05', title: '所有棋盘默认显示坐标',
      items: [
        '对局、复盘、练习、解说等所有棋盘默认带上坐标（横向字母 A 起、纵向数字 1 起），方便落子定位、解说指位与写复盘记录',
        '坐标改为小字号紧凑排布：坐标边距从 0.9 收到 0.42、字号从 0.5 缩到 0.3，棋盘本身不再被明显缩小；缩略图（mini）仍不显示坐标',
        '修复导入存档：导入用的隐藏文件选择器改用视觉隐藏而非 display:none，避免移动端 PWA 下点「导入存档」无法弹出文件选择器'
      ]
    },
    {
      v: '2.15.0', date: '2026-12-05', title: '经典棋局变式题库扩编',
      items: [
        '题库由 4 局扩到 7 局，新增 3 道变式题（classic-edge-02 边部直三提子 / classic-mid-03 中腹纵断连接 / classic-corner-02 角部两眼做活），与母题同语义、换形状/位置，覆盖三语义 make-eyes / connect / capture',
        '变式与母题对应关系：capture 角部→边部形状、connect 横向→纵向方向、make-eyes 边部→角部眼位布局；id 沿用 classic-<部位>-<序号> 命名',
        '3 道变式均经引擎验算目标可判定、可达成、非平凡（make-eyes 不得开局即达成、connect 不得开局已连通、capture 须能干净提掉目标块），验算脚本置于工作区外不入仓',
        '目标模型复用批次1/2 已落地的 Classic.initGoal / evaluateGoal，不新引依赖、不新造判定逻辑，未改动已修复的 connect 判定（Go.sameGroup）',
        '经典列表 / 筛选 / 卡片 / 路线 / 结算均走现有路径，变式题直接复用，不改动 endKind / goal / goalAt / difficulty / score 口径与 sanitizeRoutes 归一化',
        '分叉对比（正解着法 vs 常见错手）本批降级未落地：方案 §6.4 批次3 定义为「两次路线分叉对比」，未定义每题分叉数据结构，强行落地将触及结算/回放核心口径，按降级条款仅追加变式题'
      ]
    },
    {
      v: '2.14.0', date: '2026-12-05', title: '经典棋局扩题库与分类筛选',
      items: [
        '题库由 1 局扩到 4 局，覆盖 make-eyes / connect / capture 三语义各至少 1 题，覆盖角部、边部、中腹不同形状，路数以 9 / 13 路小棋盘为主',
        '每题新增可选 category 字段（做活 / 提子 / 连接 / 杀棋），经典列表页新增分类筛选条，与棋盘筛选条并列，新字段可选、旧档归一化兜底',
        '修复 connect 判定：改用引擎已有 Go.sameGroup 判定两锚点是否同属一块，修正旧实现比较 groupAt stones[0] 导致连通时仍判未达成的缺陷',
        '每道新题经引擎验算目标可判定、可达成、非平凡（make-eyes 不得开局即达成、connect 不得开局已连通、capture 须能干净提掉目标块），验算脚本置于工作区外不入仓',
        '经典列表卡片文案随 category 展示，来源与目标不变；路线与结算复用批次1已落地的 endKind / goal / goalAt / difficulty / score 口径，不改动'
      ]
    },
    {
      v: '2.13.0', date: '2026-12-05', title: '经典棋局目标训练最小闭环',
      items: [
        '经典棋局落地目标模型：make-eyes / connect / capture 三语义，复用引擎能力，不新引依赖',
        '目标 5 态状态机 pending / achieved / failed / unresolved / unknown，未决与未知严格区别于达成/未达成，不把引擎未决当死活结论',
        '经典对弈页新增目标卡，显示当前目标与达成状态；结果页目标结果与数子参考双区块并列展示',
        '路线记录新增 endKind / goal / goalAt / difficulty / score 字段，可选且旧档归一化，导出导入自动覆盖',
        '教练讲稿在经典对弈时聚焦目标块，不泛讲全盘',
        'problem 85 经引擎验算三语义均无法给出非平凡可判定目标，按方案换题为自撰「角部提子做活」（9 路，黑先提直三中间白子）'
      ]
    },
    {
      v: '2.12.5', date: '2026-12-05', title: '经典棋局正确性与连续性修复',
      items: [
        '停手（pass）增加回合、思考、历史回看校验：非玩家回合或电脑思考中点停手被忽略，不再能乱点停手',
        '认输强制记负：结果与路线明确标注 endKind=resign，不再依赖数子恰好判负',
        '该局已有进行中尝试时，点卡询问「继续当前 / 重新开始」；重开、换局在有进行中尝试时二次确认',
        '刷新或重新进入时从末尾连续停手重建 passStreak，避免重复触发双方停手结算',
        '路线记录保留停手的 null 占位，复盘重放落子颜色与手数不再错位',
        '移除读不到题库数据的难度筛选（入门/进阶/死活），列表只保留棋盘筛选',
        '「求正解」改为「推荐要点」，悔一手文案改为「悔棋」并说明撤回口径',
        '结果页「看路线」按本盘 gid 直达对应尝试的回放'
      ]
    },
    {
      v: '2.12.4', date: '2026-12-05', title: '复盘可写整盘/单手记录，列表显示日期与条数',
      items: [
        '对局记录与经典棋局「我的尝试」每一条都显示日期时间，精确到小时分钟',
        '复盘页新增「记整盘」和「记当前手」，可反复追加多条，每条带时间戳',
        '记录按整盘、单手分组列出，点单手记录可跳回那一手；单条可删除（需二次确认）',
        '对局记录与经典尝试行显示该局记录条数；复盘记录随存档导出、导入和保留'
      ]
    },
    {
      v: '2.12.3', date: '2026-12-05', title: '回看历史提示时棋盘同步重放',
      items: [
        '翻看历史提示时，棋盘同步重放到对应手数的局面，提示与棋盘一一对应',
        '回看历史时棋盘锁定、禁止落子，新增「一键回到当前」按钮，点回即可继续下棋',
        '经典棋局补上逐手翻看入口：形势条支持 ‹ › 翻手与回到当前，棋盘随之联动',
        '落子、悔棋、停手时自动退出历史回看，回到当前手继续对局'
      ]
    },
    {
      v: '2.12.2', date: '2026-12-04', title: '经典棋局复盘加载初始固定棋盘',
      items: [
        '复盘回放原来只显示新下的棋、看不到初始摆子，现在复盘会先摆上固定局面再逐手重放'
      ]
    },
    {
      v: '2.12.1', date: '2026-12-04', title: '经典对弈页难度排版对齐对局大厅',
      items: [
        '难度区改为「标题 + 副标题」单独一行，选择 chips 独占一行，与对局大厅排版一致'
      ]
    },
    {
      v: '2.12.0', date: '2026-12-04', title: '经典棋局对弈（批次 2 · MVP）',
      items: [
        '新增「经典棋局」：首批内置赵治勋《死活百科全书》problem 85「边上长龙求活」（13 路，黑先做活）',
        '经典棋局列表页：棋盘 / 难度筛选、卡片缩略，点卡进入对弈',
        '经典对弈：顶部条、难度选择（含 AI 扰动）、可滑动棋盘、轻教练形势条（轻提示 / 求正解 / 关闭）、悔一手 / 结束 / 再来一盘 / 换局',
        '结束结算：手动结束、自然终局（认输 / 双方连续 pass）两种，统一按数子（子 + 围空 + 贴目）定胜负，结果页含再来一盘 / 换局 / 看路线',
        '路线记录：我的尝试列表、点击回放、旧档归一化与导出导入自动覆盖新字段'
      ]
    },
    {
      v: '2.11.3', date: '2026-12-04', title: '首页「七章进阶路」复用学习路径版式',
      items: [
        '手风琴章头与展开后的步骤行改用学习路径的同一套样式，两处页面效果一致'
      ]
    },
    {
      v: '2.11.2', date: '2026-12-04', title: '版本号刷新以触发 Service Worker 更新',
      items: [
        '递增缓存版本号，确保手机端 Service Worker 重新接管并加载最新资源'
      ]
    },
    {
      v: '2.11.1', date: '2026-12-04', title: '学习路径页顶部冻结并加返回主页按钮',
      items: [
        '学习路径页顶部加「返回主页」按钮，下拉长列表时顶部冻结不随内容滚走'
      ]
    },
    {
      v: '2.11.0', date: '2026-12-04', title: '取消首页继续练习模块，统一返回跳主页面',
      items: [
        '首页移除「继续从这里」深色卡与继续练习/继续学习入口，进度仍可在「七章进阶路」手风琴查看',
        '讲解课/解树课返回按钮由跳学习路径改为跳主页面（首页）',
        '练习/题目/推演/变体页返回按钮统一跳主页面（首页）'
      ]
    },
    {
      v: '2.10.1', date: '2026-12-04', title: '首页视觉与返回导航微调',
      items: [
        '首页「继续从这里」深色卡装饰圆缩小，整体不再压页面',
        '三入口卡统一为同一柔和底色，去掉花哨的三色渐变',
        '练习页返回按钮改为回到主页面（首页），不再跳学习路径'
      ]
    },
    {
      v: '2.10.0', date: '2026-12-04', title: '经典棋局对弈·批次1：重放起点改造与首页改版',
      items: [
        '抽公共起始盘入口 baseBoardFromGame，rebuildGame / ensureCoachNotes / recordGame 统一走它，经典固定局面可静默落子后按手数重放',
        'Tabbar「学习」改为「经典」（首页 / 经典 / 对局 / 我的），学习内容收入首页「七章进阶路」手风琴，可展开收缩',
        '首页改版：问候条 → 动态棋谚引语 → 三入口卡（学习知识练习 / 经典棋局 / 自由对局）→「继续从这里」主卡',
        '新增 js/proverbs.js 棋谚池，进入首页随机取一条，避免连续两次相同'
      ]
    },
    {
      v: '2.9.1', date: '2026-12-04', title: '练习关卡不再与讲解课重复',
      items: [
        '接不归练习关换用新形状：主线旋转 90°、变式左右镜像，与讲解课的示例不再雷同'
      ]
    },
    {
      v: '2.9.0', date: '2026-12-04', title: '接不归改黑先，新增观察屏与坐标手数',
      items: [
        '「接不归」按入门文章重写：全程你执黑，先观察找弱棋、数气，再动手打吃',
        '解树课新增独立观察屏；棋盘带 A–J 列、9–1 行坐标，棋子上标 1/2/3 手数',
        '文章示例二做成变式选择题；配套练习关卡同步改为黑先'
      ]
    },
    {
      v: '2.8.3', date: '2026-12-04', title: '接不归第 2 帧话术与实际棋理对齐',
      items: [
        '黑 (1,1) 实际是「先提 (2,1) 再打吃 (1,2)」，话术按引擎验算的过程改写，不再说「整块只剩一口气」'
      ]
    },
    {
      v: '2.8.2', date: '2026-12-04', title: '修复解树课流程断头路',
      items: [
        '坏示范帧看完后果后，新增「看正确下法」按钮通往正解帧，不再困在原地只能重试',
        '接不归第 2 帧话术修正：黑 (1,1) 是打吃，再下 (0,2) 才提走两颗白子'
      ]
    },
    {
      v: '2.8.1', date: '2026-12-04', title: '修复解树课落子颜色接反',
      items: [
        '接不归：你执白、AI 执黑。此前颜色写反，导致「黑提 3 子」的演示着法非法不落子，棋盘上看不到提子过程',
        '自动放样例按判定结果显示成败，官子课首帧不再被误判为失败'
      ]
    },
    {
      v: '2.8.0', date: '2026-12-04', title: '样板课上线：接不归与官子价值改为解树课',
      items: [
        '接不归（t-connect-die）改为解树课：先走 → 看后果 → 讲原理 → 变式',
        '官子价值（t-endgame-gain）改为解树课：封角 5 目 vs 先手打吃，对比先手优先',
        '新增 tests/tree-flow.js 校验解树数据合法性'
      ]
    },
    {
      v: '2.7.1', date: '2026-12-03', title: '学习路径去掉练习星星',
      items: [
        '已完成的练习卡片只保留右侧打钩，去掉旁边的星星'
      ]
    },
    {
      v: '2.7.0', date: '2026-12-03', title: '版本与更新列出全部历史批次',
      items: [
        '「我的」页「版本与更新」弹层列出全部历史版本，不再只显示最近三条'
      ]
    },
    {
      v: '2.6.0', date: '2026-12-03', title: '复盘分清「你下的」和「电脑下的」',
      items: [
        '每手讲稿标明是你下的还是电脑下的，电脑的好棋不再算成你的战绩',
        '全盘复盘把你的好棋、你的败着、电脑的好棋分开列出',
        '综合评价只针对你的棋，点名具体手数和原因，给出可执行的练习建议',
        '对局中电脑的应手单独标注，并附一句「它为什么这么下」的引导'
      ]
    },
    {
      v: '2.5.0', date: '2026-12-03', title: '学习路径更清爽，首页可跳章节',
      items: [
        '学习路径卡片去掉左侧图标，已完成打勾统一放在右侧，不再杂乱',
        '首页「七章进阶路」点击任意章节，直接跳到学习路径对应章节并高亮'
      ]
    },
    {
      v: '2.4.0', date: '2026-12-03', title: '教练提示可翻看、可回看',
      items: [
        '教练面板新增「‹ 第 N 手 ›」翻手，随时回看每一手的讲稿',
        '电脑落子不再顶掉你正在看的提示：新提示以「新」角标提醒，主动翻才切换',
        '对局底部新增「提示」按钮：提示记录弹层逐手列出，点任意一手回看，不中断对局',
        '提示讲稿按需重放棋谱计算，与复盘同口径，不写入存档'
      ]
    },
    {
      v: '2.3.0', date: '2026-12-03', title: '对局记录可点击复盘',
      items: [
        '「对局」大厅点击任意对局记录，直接进入该盘的复盘',
        '对局记录保存完整棋谱，下完后可随时回看；旧记录无棋谱时提示无法复盘',
        '复盘历史记录时不影响正在进行的那盘对局'
      ]
    },
    {
      v: '2.2.0', date: '2026-12-03', title: '更新可见可用',
      items: [
        '有新版本时底部弹出提示条，可直接查看更新了哪些并一键更新',
        '「我的」页新增「检查更新」，手动检查新版本',
        '修复旧版本页面长期停留在缓存、更新不生效的问题'
      ]
    },
    {
      v: '2.1.0', date: '2026-12-03', title: '数据自主与文本分享',
      items: [
        '「我的」页新增数据区：导出 / 导入 / 清除存档，导入与清除均需二次确认',
        '存档为单个 JSON 文件，保存学习进度与对局记录，换设备后可导入恢复',
        '新增「分享成绩」：一键生成文本，支持系统分享与复制'
      ]
    },
    {
      v: '2.0.0', date: '2026-12-03', title: '教练系统',
      items: [
        '每手回评与「这一手做了什么」讲稿：吃子、紧气、被叫吃、连接、切断、破眼、先手、逃子、弃子',
        '教练面板三种模式（自动 / 手动 / 关闭）、严苛模式、残局复盘',
        '对局页随时向教练提问：目标点提示与变化图推演'
      ]
    },
    {
      v: '1.4.0', date: '2026-11-25', title: '可靠性加固',
      items: ['对局流程 14 项自动化回归（入口 / 续玩 / 悔棋 / 结算）']
    },
    {
      v: '1.3.0', date: '2026-11-20', title: '本地存档',
      items: ['加入对局大厅与断点续玩（独立存储，不改动学习进度）']
    },
    {
      v: '1.2.0', date: '2026-11-14', title: '练习升级',
      items: ['部分关卡答案点扩展为有序变体', '加入三档电脑难度与 19 路棋盘']
    },
    {
      v: '1.1.0', date: '2026-11-08', title: '练习量级扩充',
      items: ['练习从 12 关扩到 31 关', '修复短气块在搜索深度不足时被误判活棋的问题']
    },
    {
      v: '1.0.0', date: '2026-11-01', title: '首个完整版本',
      items: ['7 章学习路径 + 31 个关卡', '手机优先界面与离线缓存']
    }
  ];

  global.CHANGELOG = CHANGELOG;
})(typeof window !== 'undefined' ? window : globalThis);
