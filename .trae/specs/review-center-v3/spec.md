# 复盘中心 v3.0 - 实施规格

## 概述
- 目标：将普通对局记录与经典尝试统一迁入底部「复盘」，提供混合排序、组合筛选、逐手回放和笔记能力。
- 唯一产品依据：`docs/复盘中心方案-v3.0.md`（用户已确认，直接实施，无需再次审批）。
- 基线：v2.21.17 / 缓存 v89；目标 v3.0.0 / 缓存 v90。

## 目标
- 五项底部导航：首页、经典、复盘、对局、我的。
- 原对局大厅与经典列表移除旧记录区；「我的」保留并改名「复盘记录」入口。
- 保留真实原数组下标、复盘来源与返回路径、笔记/换一手/实战恢复能力。
- 清理无棋谱普通记录且保留笔记；导入与云端采纳自动过滤；云同步守卫不削弱。
- 完成测试、只增不改文档、版本与缓存同步；不 commit/push。

## 非目标
- 不实现方案 §9 的多选、搜索、分组、批量删除、孤儿笔记管理、AI 胜率等扩展。
- 不新增依赖、测试套件、存档字段或云同步仓库配置。

## 功能需求
- FR-1：review 路由、复盘中心空态/计数/类型快捷筛选、筛选弹层草稿与已启用条件标签。
- FR-2：跨 records/routes 映射，保存 kind/index/gid/at/size/outcome/moves/noteCount/category/classicId。
- FR-3：类型、局名、路数、胜负、分类、笔记、时间筛选及四种排序；筛选仅影响展示。
- FR-4：review/classic/game 显式复盘来源，关闭返回正确页面；切 tab 清理来源。
- FR-5：无 line、非数组、空数组判定无效；null 元素为合法停手占位；首次进入询问，取消本次会话不重复。
- FR-6：导入/云端采纳使用 dropUnreviewable；有效路线、笔记、棋谱及当前对局不被误删。
- FR-7：CloudSync 支持 hasGameData 回调和一次性 armEmptyPushOnce；armed 不绕过云端有效数据守卫。
- FR-8：更新既有五个测试套件与 README/迭代方案/云同步方案；版本元数据一致。

## 约束
- 原生 HTML/CSS/JS，IIFE；不改 Store 存档主结构、CloudSync CONFIG、AI/教练算法和无关教学内容。
- 文档旧章节只增不改；版本号由人工先加 changelog 新条目后运行 bump 脚本。
- 不自行 commit、push、部署。

## 验收标准

### AC-1：导航与入口迁移
- 类型：rule
- 条件：tab 顺序正确；game/classic 无旧记录区；me-records 进入 review 且文案/数量正确。
- 证据：app-flow/classic-flow/save-flow 断言与最终 diff。

### AC-2：记录视图模型与真实下标
- 类型：rule
- 条件：全部 records/routes 展示；排序和筛选后 data-index 均为原数组下标，data-kind/gid 正确。
- 证据：app-flow/classic-flow 第 9 条以后、非零 routes 下标用例。

### AC-3：筛选排序与页面状态
- 类型：rule
- 条件：各维度和 AND 组合有效；四种排序、标签移除、重置、空态、切 tab 保留与刷新默认有效；经典联动和 game 清理有效。
- 证据：app-flow 新增/更新断言。

### AC-4：复盘来源与笔记回归
- 类型：rule
- 条件：review 关闭回 review 且保留筛选；classic 结算入口回 classic；game 实战恢复；笔记增改删/回收站/换一手不回归。
- 证据：app-flow/classic-flow/review-note-flow。

### AC-5：清理、导入与云端过滤
- 类型：rule
- 条件：首次询问、确认删除保留笔记、取消本次不重复；导入/云端只过滤无效 line，null 占位保留，其它字段不受影响。
- 证据：app-flow/review-note-flow/save-flow/cloudsync-flow。

### AC-6：云同步安全边界
- 类型：rule
- 条件：自定义 hasGameData 生效；未注入时默认行为不变；未 arm 空本地不推；arm 仅一次且成功后解除；云端有效数据仍拒绝空覆盖。
- 证据：cloudsync-flow 边界用例及全量测试。

### AC-7：质量、版本与文档
- 类型：rule
- 条件：node --check 两脚本通过；受影响套件与 npm test 全绿；版本四处和 README 一致、changelog 连续；文档只追加；无越界 diff。
- 证据：命令输出、tests/consistency.js、git diff。

### AC-8：移动端可用性与实现一致性
- 类型：rubric
- 维度：信息层级、窄屏五项 tab、筛选弹层可用性、现有视觉一致性。
- 量表：1 明显溢出/不可用；3 基本可用但拥挤或层级不清；5 窄屏不溢出、操作清晰、复用现有风格。
- 通过阈值：>=4。
- 证据：styles.css 规则与 DOM 结构审查；如环境允许则浏览器窄屏检查。
