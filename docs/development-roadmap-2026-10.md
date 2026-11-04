# WanderNote 开发盘点与后续计划

盘点日期：2026-10-29
代码仓库：`/Users/litao/Developer/wandernote-watch`  
分支：`feature/watch-companion-v1-integration`  
本地版本：`1.1.2 (12)`，Bundle ID `com.litao0729.wandernote`

## 结论

建议继续做，但下一步不是堆更多功能，而是先修掉发布阻断、跑通当前版本的构建和真机验证，再发布本地优先版本。之后先补用户最在意的数据可迁移能力，再根据 App Store 数据和真实反馈决定是否扩展。

WanderNote 不应试图做成另一个全能行程平台。更有辨识度、也更符合当前实现的是：**轻量旅行日记与回忆整理，资料默认保存在本机，Apple Watch 提供旅程速览**。明确说明天气、搜索、地理编码、地图等仍依赖网络；不要把“本机保存”宣传成所有功能都离线。

### 已确认的产品边界（2026-10-29）

- WanderNote 负责旅行记录与回看：旅程、每日笔记/照片、地图、打包清单、费用和 Watch 旅程速览。
- 不做机票、酒店、预订/确认邮件导入、订房、旅行交易或酒店管理；这些由用户的另一个 App 负责。
- 不做骑行、云端同步、实时位置共享、广告、订阅或在线 AI。
- 近期开发按优先级做核心记录体验和可靠性，不以一次增加固定数量功能为目标。

## 当前状态

### 已有产品能力

- iPhone：旅程创建与管理、按天记录、笔记和照片、本机旅程/笔记搜索、打包清单与模板、地图、天气、旅行草稿、语言设置和本地数据清除。
- 数据：旅程和备忘录保存在本机；媒体会复制到 App Documents。个人资料页现提供用户主动的本机归档导出/导入，包含旅程、清单、资料和媒体；无账号、无云同步。照片与视频总量上限为 48 MiB，需在设备上验证文件分享与导入体验。
- 草稿：旅行日记、摘要、社交文案和基础行程轮廓由本地模板生成，不调用在线 AI。界面文案仍需全面核对，避免称为 AI 生成或目的地推荐。
- Watch：iPhone 通过 WatchConnectivity 发送旅程快照；Watch 有 Daily/Travel/Stale 状态、位置/海拔、步数、日照和停车信息。部分行依赖权限、服务或可用数据。
- 发布准备：本地配置为 `1.1.2 (12)`；用户最近提供的 App Store Connect 截图仍显示 `1.1.1 可分发`。发行资料记录 `1.1.2 (12)` 尚缺最终构建、截图、隐私核对和提交确认，上传前仍需在 ASC 核对版本记录与已用 build number。

### 已验证与未验证

- 2026-10-28：`npm run test:local` 17/17 通过；`npm run check` 通过；`npm run check:watch` 的 snapshot、glance、parking、sun 测试通过，静态审计 0 blocker、1 条关闭的 YearReport flag warning。iPhone 17 Pro / iOS 26.5 模拟器构建、安装和启动通过。
- Watch target 可单独编译；最新的 Watch 改动仍未装到实机。2026-10-21 最终安装尝试因 CoreDevice Watch 网络隧道超时失败；需要重新安装后完成定位、HealthKit、实时同步、离线/过期、停车和权限流程验证。
- 已恢复锁定版本 React Native 0.81.5 的 CocoaPods 预编译产物；`WanderNote` iOS Simulator scheme 在 iPhone 17 Pro / iOS 26.5 上完整构建通过，并已安装、启动成功。此次没有升级依赖或保留 Xcode 项目生成噪声。
- 已修复 `AIScreen` 旅程选择行遮蔽翻译函数 `t` 的崩溃，并增加静态回归检查；当前本地测试 15/15 通过。该测试覆盖源码作用域回归，不等价于完整 UI 自动化或所有语言的人工验收。
- 首页现在支持在本机搜索旅程、地点、日期和每日笔记；命中笔记可直接打开对应日期记录。覆盖大小写、目的地和空查询的本地测试已通过。
- 日详情页的笔记支持按标签筛选，并兼容旧中文标签值；照片区域保持原样。分类过滤与旧数据映射测试已通过。
- 日详情页可将当天日期、标签化笔记和照片数量整理为分享摘要，并通过系统分享面板由用户选择去向；不附本地媒体路径。摘要内容有本地回归测试。
- 日详情页新增前后日导航、按标签筛选、复制当天内容、分享当天摘要和整趟旅程摘要；分享内容不包含媒体文件路径。
- 本批十项交互：旅程时间线搜索、筛选有笔记的日期、筛选有照片的日期、切换新旧日期顺序、跳转今天、复制单条笔记、复制当天全部笔记、收藏/取消收藏笔记、仅看收藏、按笔记时间排序。收藏是可选字段，旧记录默认未收藏。
- 地图增加国家筛选、重置并显示所有有坐标的旅程、无坐标旅程列表和地图直达旅程详情；年度报告增加系统分享、目的地旅程次数和旅程详情入口。
- 2026-10-29 后续验证：`npm run test:local` 38/38、`npm run check`、`npm run check:watch`、`git diff --check`、Expo iOS bundle export 均通过；WanderNote iOS Simulator Debug workspace 构建成功，且包含 Watch target。该构建未完成旅程相册、费用 CSV 分享或归档文件选择器的界面交互验收，也未做真机 UI 验收；隐私政策源文件已同步手动归档做法，但公开页面仍需部署并核验。
- 2026-10-30：本地测试 39/39、`npm run check`、Expo iOS bundle export、Watch 检查和 iOS Simulator Debug 构建通过。最新 Debug 包已在 iPhone 17 Pro 模拟器安装并启动，首屏截图确认进入引导页；引导页和资料页已改用项目现有 SafeArea context。归档错误分类补回归测试。Simulator 图形界面/点按自动化不可用，因此相册、CSV 分享、归档 Files 导入/导出的页面交互仍未验证；没有进行真机验收。
- 2026-10-30 后续：移除未被运行时引用的 Supabase 登录/同步/AI 代理、付费接口和云函数源码及客户端依赖；本地归档和清除数据功能保持不变。年度报告现已七种语言开放，兼容不完整旧记录并适配窄屏；远端 Supabase 项目未被操作或关闭。
- 2026-10-31：`WanderNote.xcworkspace` iPhone 17 Pro / iOS Simulator Debug 构建成功，含 Watch app；模拟器覆盖安装并通过 Metro 启动，截图 `/tmp/wandernote-qa-final.png` 显示最新引导页。Simulator.app 图形界面未安装，无法做点按自动化，因此相册、CSV 系统分享、Files 导入/导出和年度报告的真实界面交互仍未验收。安装后模拟器 app data container UUID 改变，旧模拟器容器目录已不存在；这仅涉及模拟器数据，实体设备未触碰。Expo 版本兼容性提示了 3 个既有依赖版本建议，本轮没有升级依赖。
- 图片源已统一：Expo `assets/icon.png` 与 iOS/Watch AppIcon 使用同一张 1024×1024、无透明通道图；iOS 与 watchOS asset catalog 已由 `actool` 编译验证。线上 1.1.1 不会因源码变化自动更新图标，需随新版本构建提交。
- 2026-11-03：旅程时间线新增视频日与收藏笔记日筛选；搜索范围扩展到笔记标签；日期卡片显示视频数量。筛选组合、标签命中及旧记录缺少 `videos`/收藏字段的兼容性测试通过。`npm run test:local` 39/39、`npm run check`、`npm run check:watch`（含静态审计 0 blocker/0 warning）和 `git diff --check` 通过。未执行真机验证、版本变更、商店构建或提交。
- 2026-11-03：新增折叠/展开屏响应式布局，支持窗口尺寸改变后重新定位引导页；展开屏采用首页旅程卡片网格、受限内容宽度、居中表单和更密集的年度/照片网格；iOS 方向声明解除竖屏锁定。响应式边界测试加入后 `npm run test:local` 40/40、`npm run check`、Expo iOS bundle export 和 `git diff --check` 通过。后续使用现有 Release 预编译 React 成功构建 iPhone Duo Simulator（iOS 27.2），安装并启动应用；验证外屏首页、内屏宽屏首页、旋转后竖屏布局均可见且主要内容完整。Debug 配置仍受 Pods 缺少 `React.framework/React` 二进制影响；没有触碰实体设备。
- 2026-11-03 实机补测：实体 iPhone Duo（iOS 27.2）通过自动开发签名登记后，使用 Release 配置构建并安装 WanderNote 1.1.2 (12)，未归档、未上传。内屏显示引导页，折叠后外屏继续显示首页；旅程统计、搜索、空状态和五项底部导航完整可见。由于缺少 React Debug 预编译 framework，真机 Debug 构建未完成；普通 iPhone 17 / 17 Pro Max 的模拟器首屏也已安装启动验证。真机外屏截图保存在 `/tmp/wandernote-duo-physical-outer-folded.png`，内屏截图保存在 `/tmp/wandernote-duo-physical-inner.png`。
- 2026-11-03：打包清单新增原生分享，可输出清单标题、所属旅程、分类、完成状态及稍后准备标记；不包含本地媒体路径。新增纯逻辑回归测试并把文案覆盖到七种语言。`npm run test:local` 41/41、`npm run check` 和相关文件 `git diff --check` 通过；未改版本、未提交。
- 2026-11-03：旅程费用页新增每日支出分组，按币种分别求和、不做汇率换算；分组响应现有文本/类别/币种筛选，点选日期可筛当天记录。补充多币种与无效旧数据测试及七种语言文案；`npm run test:local` 42/42、`npm run check`、`git diff --check` 通过。尚未完成原生页面点按验收；未改版本、未提交。
- 2026-11-04：旅程详情支持批量导入照片，按可用 EXIF 拍摄日期预览分组并加入对应日记录；没有日期的照片由用户选定归属日期，导入失败清理本轮媒体副本。使用现有 Expo ImagePicker，无新增依赖。纯逻辑测试、七语言完整性、`npm run test:local` 43/43、`npm run check`、`git diff --check` 与 iOS bundle export 通过；尚未人工操作照片权限和系统选择器。
- 2026-11-04：首页新增本机“那年今日”回忆卡片，选取最近往年同月同日且有实际内容的日记，点按直达对应记录；不发通知、不联网。增加日期边界回归测试与七语言文案，累计 `npm run test:local` 44/44、`npm run check`、`git diff --check` 通过。
- 2026-11-04：旅程详情新增旅行照片书 PDF 导出，按日期排版日记与照片，压缩照片后通过系统分享面板交付；`expo-print` 已按 Expo SDK 54 安装并集成。批量照片导入、“那年今日”与 PDF 书合并回归后 `npm run test:local` 45/45、`npm run check`、`git diff --check` 和 iOS Expo bundle export 通过。iPhone 17 Pro Release Simulator 构建成功；Debug workspace 构建因 React Native Yoga 链接符号缺失失败。尚未完成人工操作照片选择器、PDF 分享面板和真机交互验收。已提交并推送 `c940831`（`feat: expand local-first travel journal toolkit`）；版本号未变。
- 2026-11-04：新增可选返程日期，创建/编辑旅程时校验返程不早于出发；首页旅程卡、出发倒计时、旅程分享稿和 PDF 封面显示日期范围，详情显示含首尾日的行程时长。旧旅程缺少返程字段时维持单日期行为。日期边界测试、七语言完整性、`npm run test:local` 47/47、`npm run check`、`git diff --check` 和 iOS Expo bundle export 通过；未进行模拟器/真机点按验收。提交并推送 `d43db08`（`feat: add optional trip date ranges`）。
- 2026-11-04：旅程时间线编号现在按出发日期计算实际旅行日序；跳过未记录的日期时保留真实天数，已计划范围外的旧记录继续采用时间线序号。增加跨月/边界/无结束日期测试和七语言“共 N 天”提示；`npm run test:local` 47/47、`npm run check`、`git diff --check`、iOS Expo bundle export 通过。功能提交 `9aa3701`；尚未进行模拟器或真机页面交互验收。
- 2026-11-04：旅程分享稿新增顶部本机摘要，汇总有记录的日期、文字笔记、照片和视频数量，后续仍按日期分享完整笔记；对空/缺失媒体数组做容错，不导出本地路径。七种语言文案和回归测试已加入；`npm run test:local` 45/45、`npm run check`、`git diff --check` 通过。提交并推送 `0c9debb`（`feat: add trip recap to shared travel story`）。
- 2026-11-04：旅程详情新增“分享收藏片段”，按日期仅整理用户明确收藏的笔记；没有收藏时显示本地化提示，不会把完整日记作为替代内容分享。补充异常旧数据容错、七语言文案和回归测试；`npm run test:local` 46/46、`npm run check`、iOS Expo bundle export、`git diff --check` 通过。提交并推送 `28e9f7b`（`feat: share favorited trip highlights`）。

## 同类产品观察

以下比较依据各产品当前 App Store 自述，仅用于定位，不代表对体验或功能质量的独立测评；具体功能可能因版本、地区或付费方案变化。

| 产品 | 主定位与强项 | 对 WanderNote 的启示 |
| --- | --- | --- |
| [Polarsteps](https://apps.apple.com/us/app/polarsteps-travel-tracker/id947925763) | 自动路线追踪、照片故事、旅行分享、路线回顾和照片书，直接覆盖旅途记录与回忆。 | 直接对标。WanderNote 不复制公开社交/持续定位，先把手动记录、日期照片整理和本地数据可信度做好。 |
| [FindPenguins](https://apps.apple.com/us/app/findpenguins-travel-tracker/id721334305) | 旅行日记、地图轨迹、自动跟踪、旅行故事与印刷书。 | 直接对标旅行记录；用户价值来自旅程结束后仍愿意回看和分享，而不只是创建行程。 |
| [Journi Blog](https://apps.apple.com/us/app/journi-blog-travel-tracker/id884030844) | 照片、文字、地图时间线，支持离线创作、协作同步和照片书。 | 直接对标视觉日记；照片浏览和按旅行日期组织值得借鉴，但不做滤镜编辑。 |
| [Tripsy](https://apps.apple.com/us/app/tripsy-travel-planner/id1429967544) | 苹果生态内的行程管理，支持费用、分享和 Apple Watch。 | 仅作为 Watch 交互参考，不追逐机票酒店整合、预订邮件或云协作。 |

Wanderlog 和 TripIt 是相邻的行程/预订管理产品，不是 WanderNote 的目标竞品；其机票、酒店和邮件导入能力明确不纳入本项目。
| [AnalogTrip](https://apps.apple.com/us/app/analogtrip/id6761549290) | 明确主打无账号、完全离线、本机数据，并提供文件导出/导入，包含日程、地图和费用。 | 本机优先并非无人竞争；数据导出/导入是隐私型产品建立信任的重要配套。 |

### 定位提炼

建议把对外信息收敛为：**按旅程整理每日笔记与照片，轻松回看自己的旅行故事；资料优先保存在本机。** Watch 是补充场景，不是主要卖点，直到完整实机测试通过。短期不做公开动态、订房/机票平台、在线 AI、广告或云端好友定位。

## 后续开发路线

### P0：发布前硬化

1. **已修复** `AIScreen` 旅程列表回调遮蔽翻译函数的问题，并添加回归检查。仍需补“0 个旅程 / 有旅程 / 生成草稿 / 切换语言”的 UI 级验证；年度报告现已七种语言开放，界面交互仍待验收。
2. **已恢复预编译产物并通过 iPhone 17 Pro 模拟器构建与启动。** 后续仍需从同一提交构建 Release/Archive，确认正式分发产物及图标、Watch 嵌入内容。
3. 对现有安装执行升级验证，不卸载 App：确认既有旅程、笔记和照片不丢；飞行模式下验证本地增删改、重启和保存失败提示。记录网络依赖功能的降级行为。
4. 重新安装最新 Watch build，完成 checklist 中关键链路：iPhone 快照到达、Watch 冷启动缓存、fresh/stale、Location/Altitude、HealthKit Steps、停车保存与导航、断连重连。没有验证通过的传感器能力不要放进商店截图/宣传文案。
5. 以同一代码提交重新生成 archive 和商店素材：iPhone 当前目标截图、Watch 实机截图、图标、审核备注、隐私政策 URL 与 App Privacy 答案。核对 ASC 当前 live version、待审记录和下一个未使用 build number；不复用旧 archive。

**P0 退出条件：** AI 页有旅程时可正常打开；iPhone 宿主与 Watch 都能从同一提交构建；升级不丢本机资料；本机主流程可离线使用；Watch 关键路径完成真实设备验证；App Store 产品页和隐私声明与实际功能一致。

### P1：首发后优先补韧性

1. **已实现：旅程相册。** 从每日记录集中浏览本地照片，按日期顺序呈现，支持网格查看、全屏左右翻阅和日期/天数说明；兼容旧照片 URI 与现有本地媒体格式，不编辑原图、不增加滤镜。已覆盖排序、旧格式及无效媒体测试；仍需在模拟器或真机上完成视觉与手势验收。
2. **已实现：费用 CSV 导出。** 用户可从旅程费用页通过系统分享面板导出记录，在 Numbers/Excel 等工具中整理；CSV 做 UTF-8 BOM、字段转义和表格公式注入防护。仅导出费用，不宣称为完整备份。
3. **已实现：本机归档 v1。** 归档包含旅程、每日记录、清单、昵称、头像和引用到的本地照片/视频；通过系统分享面板导出、系统文件选择器导入。导入前检查格式、版本、媒体引用、文件大小和媒体 MD5，先暂存媒体再展示旅程/天数/记录/媒体数量，确认后替换现有数据；写入失败时尝试回滚并清理暂存文件。媒体总量上限 48 MiB、文件上限 80 MiB；需真机验证系统分享、Files 选取、媒体往返、空间不足和保存失败。
4. **已更新：本机数据说明。** 首次引导、个人资料和隐私政策源码已说明手动归档、无云同步、文件未加密及大小限制。公开隐私页面仍需部署并核验；继续维持稳定的数据清除确认。
5. **已实现：时间线视频与收藏检索。** 可筛选含视频的日期或包含收藏笔记的日期，搜索也匹配笔记标签；日期摘要显示视频数。仍待模拟器/真机点按验收。后续仍根据首批用户实际使用决定体验改进，不做大而全路线引擎或机票酒店模块。
6. **已实现并完成 Duo 模拟器首轮验收：iPhone Duo 响应式基础。** 外屏折叠态、内屏展开态及设备旋转后的竖屏均已启动运行；首页卡片、搜索、空状态和底部导航均可见，展开态采用宽屏布局。Debug 配置构建仍有缺少 React 预编译 framework 的环境问题；本轮使用 Release Simulator 配置，未签名、未归档、未制作商店包。日记编辑、相册、年度报告和表单在两种屏幕状态下的逐页交互仍需后续回归，实机验收未做。

**P1 退出条件：** 导出包可在无账号情况下保存到用户选择的位置；损坏/不兼容归档不会覆盖当前资料；媒体可完整往返；错误状态和用户数据量测试通过。

### P2：有信号后再增长

1. 发布后连续观察 App Store Connect 的曝光、产品页浏览、首次下载和转化；按漏斗判断问题在搜索发现、产品页说服还是首用体验。当前没有这些数据，不能仅凭“下载少”断言应该增加功能。
2. 先做一轮小规模目标用户访谈/可用性测试（独自旅行者、轻量行程记录者），确认他们是否愿意为本机保存、照片日记、清单或 Watch 速览持续使用。
3. 再调整关键词、首屏截图顺序和一句话价值主张；每次只改一组内容，保留对照周期。不要先加第三方行为跟踪。
4. 只有用户明确需要后，才重新评估“队友共享”。一次性分享行程文件/只读摘要可以保持无云端；远程实时位置共享需要网络服务、权限和持续隐私责任，与当前本机优先边界不同，应另立产品决策。

## 暂不做

- 云账号、跨设备云同步、后台位置共享。
- 弹窗/插屏广告或广告 SDK；这会损害旅行场景信任，也与当前隐私定位冲突。
- 在线 AI、目的地推荐、预订邮件接入、公开社交 feed。
- 骑行、骑行追踪、运动记录等与旅行日记定位无关的功能。
- 在没有实测需求前扩展复杂路线优化、费用分摊或平台集成。

## 判断是否继续投入

先完成 P0 并发布，再看真实漏斗。若曝光低，做商店发现度；若有浏览但少下载，优化图标、截图和价值说明；若下载后留存/口碑差，回到首用体验和真实访谈。每个阶段只选一到两个可验证改进，不以功能数量作为进展指标。

## 资料来源

- [Wanderlog App Store listing](https://apps.apple.com/us/app/wanderlog-travel-planner/id1476732439)
- [TripIt App Store listing](https://apps.apple.com/us/app/tripit-travel-planner/id311035142)
- [Tripsy App Store listing](https://apps.apple.com/us/app/tripsy-travel-planner/id1429967544)
- [Polarsteps App Store listing](https://apps.apple.com/us/app/polarsteps-travel-tracker/id947925763)
- [Journi Blog App Store listing](https://apps.apple.com/us/app/journi-blog-travel-tracker/id884030844)
- [AnalogTrip App Store listing](https://apps.apple.com/us/app/analogtrip/id6761549290)
