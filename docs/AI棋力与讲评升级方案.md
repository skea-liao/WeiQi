# AI 棋力与讲评升级方案

> 状态：待用户确认定稿（按项目「大改动流程」，本方案未经用户确认不得动业务代码）
> 日期：2026-12-08
> 触发：用户反馈三个问题——①AI 每手/整盘评价水平低；②讲评不带棋盘坐标；③挑战档 AI 棋力仍弱，要求大幅提升并重新划分电脑水平

---

## 1. 背景与根因（只读排查结论）

排查范围：`js/ai.js`、`js/engine.js`、`js/coach.js`、`js/app.js`（GAME_LEVELS / 复盘渲染 / 换一手）。

| # | 现象 | 根因 | 证据 |
|---|---|---|---|
| 1 | 挑战档棋力低 | `GoAI.chooseMove` 是「候选启发式打分 + 单步预判」，不是对弈搜索；三档只调 `noise/topK/greedy/漏看概率`，评估器决定棋力上限，调参无解 | `js/ai.js:12-16`（CONFIG）、`js/ai.js:150-274`（evaluate） |
| 2 | 挑战档仍弱（隐藏主因） | 候选点只看已有棋子周围 2–3 格（`candidates()`），19 路上无人下的大场/星位根本不在候选内 | `js/ai.js:60-80` |
| 3 | 评价水平低 | `reviewGame` 只靠「下一手被提≥2 子」+ `note.tone==='bad'` 找第一个败着，整盘评价是固定模板套第一个错；不问「这手该下哪」，说不出亏几目、正手在哪 | `js/coach.js:547-606` |
| 4 | 评价无法定价 | 没有中盘局面评估口径：`Go.estimateScore` 是终局数子，终局前不可用；AI 与评价各说各话 | `js/engine.js:571-648` |
| 5 | 讲评不带坐标 | 讲稿只有 `zoneName()` 方位词，没有与棋盘显示一致的坐标函数 | `js/coach.js:16-24` |

三处问题同一条根因链：**缺一个统一、可给每手定价的局面评估器**。AI 棋力、评价质量、坐标讲解都从它派生。

## 2. 目标

1. AI 棋力大幅提升：挑战档为真正的搜索型 AI；难度重新划分为五档，强弱真实拉开。
2. 评价质变：从「描述发生了什么」变为「用统一目数尺度诊断每一步代价，给出带坐标的正手与变化」。
3. 讲评全部带坐标，与棋盘显示同口径。
4. 手机实时性不破：实战 AI 单步决策在现有 620ms 延迟内；复盘诊断异步分帧。

## 3. 总体设计：一套评估口径，三处受益

```
Go.evaluatePosition(board, komi, opts)   ← 新增，engine.js
        │
        ├─ js/ai.js   搜索型 AI（叶子评估用它）
        ├─ js/coach.js 每手诊断（实际手 vs 推荐手的目数差）
        └─ js/coach.js 整盘走势（分阶段领先变化）
```

**核心不变量**：AI 认为的好手 = 评价说的好手（同一评估函数），用户看到的「正手」与 AI 实战下的棋同源。

### 3.1 局面评估器（engine.js 新增）

```js
Go.evaluatePosition(board, komi, opts) -> {
  black, white,            // 含贴目的双方目数（white 已加 komi）
  diff,                    // black - white，正为黑领先
  territory: { b, w, neutral },   // 数空归属
  dead: { b, w },          // 判死的子数
  influence: { b, w }      // 双方影响力度量（中立区分配依据）
}
```

口径（教学向，9/13/19 路统一）：

1. **清死子（轻量版）**：静态递归移除「无两只真眼且气≤1」的块直到稳定（复用现有 `collectGroups/countEyes`），**不做** findDeadStones 的搜索——实时性红线。死子计入对方利益。
2. **数子 + 数空**：独占空区全归包围方（复用现有 flood-fill 口径）。
3. **中立区按影响力度量分配**：每个己方棋子向四周贡献影响力（曼哈顿距离 r 处贡献 `1/(1+r)`，半径 K 截断，K=5）；中立空点得分 = Σ己方影响 − Σ对方影响，正归黑、负归白。产出 `influence.b/w`。这一步取代「中立区算谁都不算」，是中盘评估的关键。
4. **厚薄微调**：气数与连接数以小权重计入（复用 ai.js evaluate 中的气/连接启发式，权重压低），避免评估器只会数地。

性能：19 路全盘一次评估 O(n²) 级，实测目标 ≤ 3ms；`opts.light` 可跳过第 4 步。

### 3.2 搜索型 AI（重写 js/ai.js）

**接口不变**：`GoAI.chooseMove(board, color, opts)` 仍返回 `{x,y}|null`；新增可选 `opts.returnPV`，返回 `{ move:{x,y}, pv:[{x,y,c}...], score }`（教练诊断用）。

- **迭代加深 alpha-beta**：深度按难度 2→4→6，逐层扩展；置换表以 `Go.encode(board)+'|'+turn` 为键。
- **候选点修复**：现有启发式排序（保留吃子/打吃/救棋强项）+ **全局大场点**（空区中心、星位、开拆点：己方棋子 2 格外的向外拆点），修掉「不会占大场」。
- **叶子评估** = `Go.evaluatePosition` + 即时奖励小项（提子×150、救棋×115、打吃×22——保留，避免搜索叶子太钝）。
- **节点/时限预算**（难度决定，超时自动降深度返回当前最优）：

| 档 id | 名称 | 深度 | 节点预算 | 误差率 | 说明 |
|---|---|---|---|---|---|
| `beginner` | 入门 | 不搜索 | — | 高 | 现有启发式 + 高 noise，趣味优先 |
| `novice` | 初级 | 2 | 400 | 中 | 会吃子自救 |
| `intermediate` | 中级 | 4 | 1200 | 低 | 会算两步 |
| `advanced` | 高级 | 6 | 3000 | 极低 | 全局判断 |
| `challenge` | 挑战 | 6 | 5000 | 极低 | 同高级 + 大场点全开 |

- **存档兼容**：旧档 `easy/normal/hard` 映射 `easy→beginner、normal→novice、hard→intermediate`（sanitize 处归一，未知值落 beginner）。旧档不迁移、不回写，读取时映射即可。

### 3.3 坐标函数（coach.js 新增）

```js
Coach.coordName(size, x, y) -> 'C4'   // 列 A..T 跳 I（A-H, J-T），行号自上而下 1..size
```

与棋盘显示坐标同口径（`boardHTML` 的 cm 边距 + 坐标渲染一致）。注入 `buildMoveNote`（headline/detail 的关键点位）、`buildSituationNote`（keyPoint/要点描述）、`buildFocusNote`、换一手讲稿。

### 3.4 每手诊断（coach.js 新增，评价质变核心）

```js
Coach.diagnoseMove(board, move, color, opts) -> {
  verdict: 'sharp'|'solid'|'slow'|'mistake'|'blunder',  // 好手/正着/缓手/失误/败着
  loss: number|null,        // 相对推荐手的目数亏损（正=亏）
  bestMove: {x,y}|null,    // 推荐正手（挑战档搜索）
  bestPV: [{x,y,c}...],    // 正手后续 2-4 手变化
  reason: string            // 带坐标的人话解释
} | null                    // 搜索失败/预算不足时返回 null，走旧事实描述兜底
```

判定阈值（目）：`loss<1` sharp / `1–3` solid / `3–8` slow / `>8` 或整块死/被提≥3 子 mistake / `>15` 或送死 blunder。

### 3.5 整盘评价重构（reviewGame）

- `reviewGame` 签名与 timeline 结构不变（讲稿部分照旧），**诊断维度异步分批填充**：新增 `Coach.diagnoseTimeline(rev, onBatch)`，每批 2 手、`Coach.later` 分帧，app.js 进入复盘后调用，翻到手时未算完的手显示「分析中…」。
- summary 扩展（旧字段 `overall/advice/highlights/mistakes/aiGood` 保留，渲染层不破）：
  - `phaseTrend`：每 10 手一段的领先变化（`黑领先 3 目 → 白领先 2 目`），找**转折点**（lead 变号的手，带坐标）。
  - `topLosses`：亏损 Top3（手数 + 实际坐标 + 正手坐标 + 亏损目 + 一句人话）。
  - `themes`：败着类型聚类（如「气没数清 ×3」），advice 落到具体坐标与正手。
- `overall/advice` 改为按 topLosses/phaseTrend 生成，不再固定模板套第一个错。
- 换一手（review-alt）档位 `easy → challenge`（`js/app.js:5062`）。

## 4. 落地批次（每批独立发版）

- **批次 A · AI 棋力**：`js/engine.js`（evaluatePosition）+ `js/ai.js`（搜索重写）+ `js/app.js`（GAME_LEVELS 五档 + sanitize 映射 + 难度选择 UI）。不含评价。
- **批次 B · 评价与坐标**：`js/coach.js`（coordName / diagnoseMove / diagnoseTimeline / reviewGame 扩展 / 讲稿坐标）+ `js/app.js`（复盘 summary 新区块渲染 + 换一手档位）。

两批都 bump 版本四处 + 缓存号 + README，`npm run release` 全过后推 main。

## 5. 测试清单

- `tests/run.js`（引擎/AI 纯函数）：evaluatePosition 基本盘（已知简单局面断言 diff 方向与死子数）、中立区影响力分配（单方包围空 vs 双方接触空）、五档 chooseMove 各返回合法手、旧档 difficulty 映射。
- `tests/coach-flow.js`：coordName（角/边/中、跳 I）、buildMoveNote detail 含坐标、diagnoseMove（构造明确失误局面断言 verdict/loss>0/bestMove 非空；预算不足返回 null 兜底）、reviewGame summary 新字段（phaseTrend/topLosses 非空且带坐标）。
- `tests/app-flow.js`：GAME_LEVELS 五档渲染与切换、旧档 hard 读取映射为中级。
- 回归：现有 chooseMove 用例（星位/吃子/打吃/救棋/禁着）语义不变。

## 6. 边界比对（与现有文档/代码）

- 《复盘中心方案-v3.0.md》：不动记录模型、筛选排序、云同步边界；仅在 review summary 渲染层扩展区块。
- 《迭代方案-2026-12.md》§19 已落地系统参考：coach API（buildMoveNote/buildSituationNote 签名与 opts 兼容）、drill 协议、store.js 存档字段均不改；解树课不受影响。
- 《待实现的最新方案（经典棋局对弈）》：经典对弈复用 GoAI，自动受益，不改 classics.js。
- 《运行效率整改方案》：性能红线一致（AI 单步 ≤ 620ms 决策延迟；评估器轻量版不做死子搜索）。
- 存档：difficulty 字符串读取时映射，不迁移不重写；`weiqi-game:v1` 结构不变。

## 7. 风险

1. 19 路挑战档搜索耗时 → 节点预算 + 时限自动降深度；批次 A 落地前实测 19 路最坏耗时，超线则挑战档节点预算下调。
2. 影响力度量为教学向简化，非精确围棋 AI 目数 → 讲稿措辞用「估算」，不用「精确」。
3. 诊断异步分批 → 未算完的手显示「分析中…」，不阻塞复盘进入。
4. 评估器改动牵动数子口径 → 终局数子仍走 `estimateScore`/`findDeadStones`，evaluatePosition 只服务 AI 与评价，两条线不混用。

## 8. 待用户确认

1. 五档命名：入门 / 初级 / 中级 / 高级 / 挑战；旧档 hard → 中级（而非挑战），是否认可？
2. 中立区按影响力度量分配（教学向简化口径），是否认可？
3. 分两批发版（先棋力、后评价），是否认可？
4. 挑战档 19 路节点预算 5000 的实测上限，批次 A 内先实测再定稿参数。

---

## §9 决策确认（2026-12-08）

用户已确认 §8 四点均按建议执行：五档命名（入门 / 初级 / 中级 / 高级 / 挑战）、中立区影响力度量、先棋力后评价两批发版、挑战档节点预算先实测。

**需二次拍板**：深度评审发现「旧档 hard → 中级」与用户「大幅提升棋力」的预期相反——选过「挑战」的用户会感到 AI 变弱。建议改为 **hard → 高级**，「挑战」为新增最高档。其余三点不变。

## §10 深度评审（目标 / 可行性 / 效果 / 可实操 / 冲突 / 更优解）

**目标**：「大幅提升」「质变」均无量化判据，改完无法证伪。须补最小基准集：固定局面（9 / 13 路若干）标注正手与典型错手，测正手命中率、低级漏招率、评价 Top3 与人工标注一致率。并校准预期：纯静态无依赖做不到强围棋 AI，可承诺「9 / 13 路不犯一眼可见的低级错误；19 路复杂对杀仍有局限」。

**可行性**：① alpha-beta 在围棋分支因子大、评估不连续，depth6 / 5000 节点在 19 路有效读取仅 2–3 手，很可能弱于现有启发式；② evaluatePosition 每叶算全盘影响场，未缓存时 5000 节点远超 620ms，须按 Go.encode 缓存并按落子增量更新；③ 置换表键漏 koPoint / 劫史，劫争会算错，需劫争禁用 TT 或纳入键；④ 为省时只做静态清死子，而评估质量恰恰取决于死活——中盘未定形块会被系统性误判，「同一口径」退化为「同一盲点」；⑤ 五档 ID 重命名波及 app-flow / save-flow / classic-flow / review-note-flow / coach-flow 全部夹具，落地量被低估。

**有效性**：目数差对初学者抽象且简化评估不可信，改为「定性档 + 实战 / 正手并排变化图」为主、目数只标「约亏」；phaseTrend 早期粗评估会乱跳，限中盘后并标「粗略」；异步分批从第 1 手算会导致翻到后段仍「分析中」，改按需抢占优先当前查看手；整盘价值大头是重复坏习惯，规则库比通用目数更能命中初学者问题。

**可实操与冲突**：两批依赖正确；缺基准集则无法验收；coach-flow 可能有精确文案断言，加坐标须同步改测试并保留旧语义断言；异步诊断测试用轮询不用 sleep（效率整改方案红线）；复盘 rsBlock 需扩展新块但不动画谱模型；经典对弈复用 GoAI 会变强，classic-flow 覆盖 chooseMove 强制停手仍有效但需回归；解树课讲稿随之带坐标，教学语境合适；存档映射不迁移不回写；本文只追加、不涂改旧条。

**更优办法**：① 放弃推倒重写，改为分层增强——保留现有启发式战术强项，补 2 层对抗搜（仅前 8 候选）+ 全局大场 / 拆边规则 + 终局用 estimateScore 精确数子，风险低且提升更确定；② 评价双轨——规则库识别典型错误（高可信、带坐标与图）+ 引擎粗略目数区间，「正手」改标「电脑推荐」；③ 最小基准集作为所有改动的验收闸，让「质变」可证伪；④ 顺序反转为先评价后棋力（用户感知最强、风险最低）；⑤ 若追求真强 AI，唯一正解是外部引擎 / WASM，但违反无依赖约束，须先向用户说明边界。

**结论**：建议将方案修订为 v2（分层增强 + 双轨评价 + 基准集 + 顺序反转 + hard→高级），待用户拍板后再动代码。

---

## §11 v2 定稿修订（2026-12-08，用户已确认）

用户确认：①按深度评审建议修订为 v2；②**先改评价、后改棋力**（顺序反转）；③旧档 hard → 高级，「挑战」为新增最高档。以下条款**取代**前文冲突表述（§3.1/§3.2/§3.4/§3.5/§4 的对应部分），前文其余条款继续有效。

### §11.1 方案总纲（v2）

不再推倒重写 AI，改为**分层增强**；评价走**双轨**；补**最小基准集**作为验收闸；发版顺序**先评价后棋力**。

```
批次 A（先发）· 评价与坐标质变
  js/coach.js   coordName / diagnoseMove(双轨) / diagnoseTimeline / reviewGame 扩展 / 讲稿坐标
  js/app.js     复盘 summary 新区块渲染 / 换一手档位提升
  复用现有 GoAI（easy 档）做「电脑推荐」参照 —— 不依赖新 AI

批次 B（后发）· AI 棋力分层增强
  js/ai.js      保留现有启发式战术强项 + 2 层对抗搜（仅前 8 候选）+ 全局大场/拆边规则
  js/engine.js  evaluatePosition（影响力度量中立区，AI 与评价共用）
  js/app.js     五档难度 UI（入门/初级/中级/高级/挑战）+ 旧档映射
```

### §11.2 AI 棋力：分层增强（不推倒重写）

- **保留**：现有 `evaluate()` 的战术启发式（吃子×150、救棋×115、打吃×22、气/连接、贴边、星位）——这是当前 AI 的强项，不重写。
- **补 1 · 全局大场点**：`candidates()` 在现有「棋子附近 2–3 格」之外，追加**空区中心、星位、拆边点**（己方棋子 2 格外的向外拆点），修掉「不会占大场」。此条单独即可显著提升中盘观感。
- **补 2 · 2 层对抗搜**：只对启发式排序后的**前 8 候选**做「我方下 → 对方最佳应（启发式 top3）→ 我方再下」的浅层对抗（≤ 2 层、节点 ≤ 300），叶子用现有启发式 + `evaluatePosition`（批次 B 后接入）；超时/超节点自动跳过，不阻塞落子。
- **补 3 · 终局精确数子**：进入终局（双方 pass 或子数饱和）时用 `Go.estimateScore` + `findDeadStones` 精确结算，替代启发式目数。
- **五档**（批次 B 落地）：入门（不搜索，高 noise）/ 初级 / 中级 / 高级 / 挑战（2 层对抗搜全开 + 大场点全开）。**旧档映射：easy→入门、normal→初级、hard→高级**（读取时归一，不迁移不回写）；「挑战」为新增最高档。
- **预期校准（写进 README/讲稿措辞）**：9/13 路不犯一眼可见的低级错误；19 路复杂对杀仍有局限。不承诺「强围棋 AI」。

### §11.3 评价双轨（批次 A 核心，质变）

**轨道一 · 规则库（主，高可信）**：`coach.js` 新增 `detectPattern(board, move, color)`，识别初学者典型错误并给带坐标的正解与图：
- 送吃（落子后己方块气=1 且对方能提≥2 子）
- 漏打吃（对方块气=2 时未打吃，且打吃点在候选内）
- 撞气/自杀点（落子后己方气≤1 且无救）
- 拆边/一线（dist=0 且非吃子必需）
- 漏提（对方块气=1 却不提）
每条输出 `{ pattern, severity, fix:[x,y], fixPV, text }`，severity ∈ {good, slow, mistake}。

**轨道二 · 引擎参照（辅，粗略）**：`diagnoseMove` 内部调 `GoAI.chooseMove(board, color, { difficulty: 'easy' })`（批次 A 用现有 easy 档，不依赖批次 B），比较「实际手 vs 电脑推荐」：
- 实际手即推荐 → good（好手）
- 推荐手可达且实际手差 ≤ 2 档启发式分 → solid（正着）
- 差 3–6 档 → slow（缓手）
- 差 >6 档或规则库命中 mistake → mistake（失误）
- 送死/被提≥3 子 → blunder（败着）
**「正手」一律改称「电脑推荐」**，避免与「正解」混淆；目数只标「约亏 X 目」且注明估算。

**diagnoseMove 输出**：`{ verdict, pattern|null, fix:{x,y}|null, fixPV:[...], reason }`，规则库优先命中，引擎参照兜底；两者都失败返回 null（走旧事实描述）。

**整盘 reviewGame 扩展**：
- `phaseTrend`：仅中盘后（手数 > 15% 总手数）每 10 手一段领先变化，标「粗略」；找 lead 变号的手为转折点。
- `topLosses`：按 severity 排序 Top3，每条带手数 + 实际坐标 + 电脑推荐坐标 + 一句人话。
- `themes`：pattern 聚类（如「送吃 ×3」），advice 落到具体坐标与推荐手。
- 诊断异步：`diagnoseTimeline(rev, { index, onBatch })` **按需抢占**——优先算当前查看手 ±2，之后每批 2 手、`Coach.later` 分帧；未算完的手显示「分析中…」，不阻塞复盘进入。
- 换一手（review-alt）档位 easy → normal（批次 A）/ challenge（批次 B 后），`js/app.js:5062`。

### §11.4 最小基准集（验收闸，所有改动共用）

`tests/benchmark.js`（不入 CI 主链，手动跑）：固定局面（9 路 3 局 + 13 路 3 局），每局标注正手与 1–2 个典型错手，断言：
- 批次 A 后：诊断 verdict 与人工标注一致率 ≥ 80%；topLosses 含人工标注错手。
- 批次 B 后：五档 AI 在错手局面不重复犯同一错；入门档允许漏招（趣味）。
基准集只增不改，作为「质变」的唯一可证伪判据。

### §11.5 批次 A 落地细则（先评价）

改动文件：`js/coach.js`、`js/app.js`、`tests/coach-flow.js`（文案断言同步加坐标、保留旧语义）、新增 `tests/diagnose-flow.js`（规则库 5 模式 × verdict/fix 坐标、diagnoseTimeline 抢占与「分析中…」兜底、reviewGame summary 新字段）。

样式：`styles.css` 复盘 summary 新增 `.rs-block.pattern`（推荐手并排变化）、`.rs-trend`（走势）、`.rs-analyzing`（分析中占位）。

发版：版本四处 + 缓存号 + README，`npm run release` 全过后推 main。

### §11.6 批次 B 落地细则（后棋力）

改动文件：`js/ai.js`（分层增强）、`js/engine.js`（evaluatePosition）、`js/app.js`（五档 UI + 映射）、`tests/run.js`（evaluatePosition 基本盘/中立区分配/五档合法手/旧档映射）、`tests/app-flow.js`（五档渲染切换）、`tests/classic-flow.js` 回归（GoAI 变强后仍走强制停手路径）。

性能红线：AI 单步决策 ≤ 620ms（现有延迟内）；evaluatePosition 按 `Go.encode` 缓存；2 层对抗搜节点 ≤ 300、超时跳过。19 路挑战档先实测再定稿参数。

### §11.7 v2 待办顺序

1. 批次 A：coordName → 规则库 detectPattern → diagnoseMove 双轨 → diagnoseTimeline 抢占 → reviewGame 扩展 → app.js 渲染 → 测试 → 基准集 → 发版。
2. 批次 B：evaluatePosition → candidates 大场点 → 2 层对抗搜 → 终局精确数子 → 五档 UI/映射 → 测试 → 基准集 → 发版。
