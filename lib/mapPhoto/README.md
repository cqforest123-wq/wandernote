# 地图照片 · 试用版（WanderNote 内）

本地优先，无账号、无瓦片、无网络数据库。

## 怎么做

- 照片：本机相册选图，`expo-image-picker` + `lib/localMedia.js` 存到 `wandernote-media/`。
- 地图线稿：本机画。`lib/mapPhoto/data/*.js` 是打包进 App 的 293 城离线预设；
  其他地方按需下载（见下），运行时用 `lib/mapPhoto/render.js`（墨卡托投影）
  转成 `react-native-svg` 的 Polyline，底色透出照片天空。预览和导出用同一套
  投影 / 线宽 / 风格配置。
- 定位：系统地理编码（`expo-location` 的 `geocodeAsync`，经 `lib/geocoding.js` /
  `placeSearch.js`），国内系统编码返回 GCJ-02 坐标时用
  `lib/mapPhoto/projection.js` 的 `gcj02ToWgs84` 纠偏到 WGS-84 再落点。
  系统地图（`react-native-maps` 默认 Apple MapKit）只用来确认红点位置，
  不做成图底图。
- 比例尺：按纬度 + 地图跨度实时换算，取 1 / 2 / 5 / 10 km 中最接近的整数。

城市预设包含 Parma（帕尔马，意大利）、Regensburg（雷根斯堡，德国）、Nuremberg（纽伦堡，德国）和 Augsburg（奥格斯堡，德国）、Würzburg（维尔茨堡，德国）、Bamberg（班贝格，德国）和 Bayreuth（拜罗伊特，德国）；登记项与离线数据见 `lib/mapPhoto/presets.js` 和 `lib/mapPhoto/data/`。

## 全球覆盖（v3，用户 2026-12-01 晚改方向：用完就删）

**不要预装全球，不要长期缓存。** 每次进编辑器，只按当前中心点 +
缩放取一个 0.08×0.06 度窗口的矢量数据，渲染完、导出完就删。
缓存只留当前一张：离开编辑器或导出完成后自动清掉。手机和 Air 都
不会被全球数据塞满，也不用再算 planet 60-80GB 怎么放。
离线预设（原 6 城 + 六大洲 6 城示例）只是示例，每份 100-300KB，
不是全球预装；清缓存永远不删预设。

### 三条取数路线实测结论（2026-12-01，VM + Air 都测过）

| 路线 | 结果 | 单次取数 | 要不要 Key/注册 | 版权 |
| --- | --- | --- | --- | --- |
| ① Overpass 带过滤的精确查询 | overpass-api.de 一律 406；kumi.systems 通，但太慢 | 巴黎 0.01° 框 140 秒 / 1.7MB 原始，解析后 27KB；巴黎主干道 0.16° 框 250 秒后断连 | 不用 | OSM ODbL，留署名 |
| ② 公共免费矢量瓦片端点 | 全灭：MapLibre demo 瓦片 maxzoom 6，只有国家轮廓、无道路；Protomaps 要 Key（403）；Stadia 要 Key（401） | — | 要 Key，不符合“不注册” | — |
| ③ Geofabrik 分省包 + osmium 本地切 | **选定：唯一能稳定出密集市区数据的路**，但只在电脑端构建示例预设时用，手机上不用 | 每城切块 1-2 秒；包本身 179MB-865MB，下到 VM（aria2c 8 线程约 1.3MB/s，单线约 0.7MB/s），用完即删 | 不用 | OSM ODbL，留署名 |

选定组合：**手机上：OSM API 单窗取数（低密度）+ Overpass kumi 兜底
（只取主干道、半窗、90 秒超时）+ 取不到就明确提示并可“申请采集
此地”（只记本地待办，不发服务器）；电脑端：Geofabrik 分省包 +
osmium 切示例预设。** 密集市区不要在手机上硬取——实测会失败，
失败信息会直接告诉用户原因，而不是转圈或变空白。

### 单次取数实测（2026-12-01，OSM API，0.04°×0.03° 单片）

- 皇后镇郊区：374KB 原始，2.3 秒，1804 个节点；整窗 0.08×0.06（4 片）
  约 1.5MB 原始 / 约 10 秒，解析后约 100-300KB。
- 大鹏海岸：1269KB 原始，4.6 秒，5432 个节点；整窗约 5MB 原始 /
  约 20 秒，解析后约 100-300KB。
- 巴黎市中心：0.01°×0.01° 单片就约 14MB，0.04°×0.03° 直接 400，
  连串请求还触发 429——手机上取不到是已知结论，提示里会写明。
- Overpass kumi 小框（巴黎 0.01°）：140 秒 / 1.7MB 原始，解析后 27KB——
  能出，但慢，只作兜底。

### 删完后磁盘占用（实测口径）

- 手机：编辑器打开时本地临时地图 1 张，约 100-400KB；离开或导出后
  清掉，占用回到 0。离线预设 293 城随 App 安装包走；现有 292 个独立数据文件合计 194,084,848 字节（逐个 `lib/mapPhoto/data/*.js` 文件的文件字节数求和），
  不占缓存。
- Air：构建时分省包一次下一个、用完即删，不长期存；/tmp 里只留
  新西兰包 388MB、法罗包 8MB（历史遗留，可删）。欧洲等大包不要
  直接往 Air 上下——Air 只剩约 11GB，构建放在 VM（128GB 空闲）
  上做，只把每城 100-400KB 的 .js 传回 Air。
- Planet PBF 60-80GB、矢量瓦片 planet 级 100GB+：手机和 Air 都装
  不下，也不需要装——全球覆盖靠“单次取数 + 示例预设”，不是靠
  预装全球。

### 手机端按需（lib/mapPhoto/downloader.js + cache.js）

- 搜地名或把红点拖出当前地图范围时，先读本地缓存，缓存没有再下载。
- 下载走公共免费接口 `api.openstreetmap.org/api/0.6/map?bbox=…`（ODbL，
  (c) OpenStreetMap contributors），不用注册、不用 Key。Overpass 在 VM 与
  Air 上均不通（overpass-api.de 一律 406，连 /api/status 都 406；镜像
  超时），所以只能用 OSM API，与预设构建脚本同源。
- 窗口：中心 ±0.04° 经度 × ±0.03° 纬度（约 7 × 6.5 km），再切成
  ≤0.04° × 0.03° 的分片逐片拉；OSM API 返回 400（节点太多）时自动四分
  再试，最多 2 层；太密的分片跳过不致命，整窗仍能出图并提示“部分缺口”；
  429 限流按 Retry-After 退避重试最多 3 次；Retry-After 超过 60 秒时
  直接快速失败（v10），不再睡 60 秒重试，文案写限速。
- 缓存（v3，只留当前一张）：`wandernote-map-photo-cache/`（`expo-file-system`
  文档目录），按 bbox 命名，上限 1 个地区 / 2MB。存新地区时旧的当场删掉；
  离开编辑器（unmount）或导出完成后也自动清掉。下载失败会明确提示并
  保留原来的地图，不会变空白；失败时可点“申请采集此地”，只记本地待办，
  不发到任何服务器。
- 实现：`lib/mapPhoto/osm.js`（纯函数：切分、RDP、OSM XML 解析、建 GeoJSON，
  可在纯 Node 里测）、`lib/mapPhoto/downloader.js`（fetch + 400 分片重试 +
  429 退避 + 快速失败（v10））、`lib/mapPhoto/cache.js`（读 / 存 / LRU）。

### 实测：手机端按需的边界（2026-12-01，诚实记录）

- OSM API 的 map 接口返回框内**所有**节点（建筑、POI、地址，不只是道路）：
  基督城市区 0.02° × 0.015° 的分片就有 ~15 MB 原始 XML，0.04° × 0.03°
  直接 400；巴黎市中心 0.01° × 0.01° 的分片 ~14 MB。一次按需下载要
  几十个请求、几百 MB 原始数据，还会触发 429——皇后镇（小镇）按需下载
  10 分钟没跑完，已中止。**结论：手机端按需只适合乡镇 / 郊区 / 乡村 /
  海岸等低密度地区；市区不要走这条路。**
- 所以 App 里保留了按需下载（低密度地区能用），但“全球”真正靠的是下面
  的本地采集。

### 本地采集二次加工（v2 新增，全球真正靠它）

Geofabrik 国家提取包一次下载到 Air，任意城市本地切块，秒级，不调任何 API：

```sh
# 1. 下提取包（一次，Air 上；新西兰约 388 MB，法罗约 7.4 MB）
curl -L -o /tmp/nz-latest.osm.pbf \
  https://download.geofabrik.de/australia-oceania/new-zealand/new-zealand-latest.osm.pbf
# 2. 装 osmium（一次）
brew install osmium-tool
# 3. 切任意城市（秒级），脚本在 VM 的 workspace/map-photo-v2/extract_region.py
python3 extract_region.py --pbf /tmp/nz-latest.osm.pbf \
    --id queenstown --label "Queenstown" --center=-45.03,168.66 \
    --span 0.16,0.12 --outdir lib/mapPhoto/data
# 4. 在 lib/mapPhoto/presets.js 里加一行预设即可
```

实测 2026-12-01：托尔斯港 1.2 秒（1102 条线，201 KB）、皇后镇 2.2 秒
（694 条线，130 KB）；基督城用老办法（OSM API 逐片拉）花了 ~55 分钟、
拉了 ~470 MB 原始数据才建成 974 KB——两者差距就是本地采集的意义。
 dense 城市一律走本地采集，不要走手机端按需。

## 多风格（v2 新增）

`lib/mapPhoto/styles.js`，同一份矢量数据秒切，预览与导出用同一套：

| 风格 | 底 | 线 |
| --- | --- | --- |
| 网格线稿（默认） | 透明，天空透出 | 细白线 0.5–1px |
| 蓝图 | 深蓝 #0F4C81 | 白线稍粗 |
| 极简黑白 | 白底 | 黑线，只留主干道 |
| 夜光 | 黑底 #050510 | 荧光蓝 / 紫线 |
| 复古纸质 | 米色 #F3E9D2 | 棕色细线 |

风格只是线色 / 线宽 / 过滤规则的配置，不重新下载数据。

## 数据来源与大小

- 道路 + 海岸线：OpenStreetMap 数据，(c) OpenStreetMap contributors，ODbL，
  构建时从 `api.openstreetmap.org` 分片拉取，只保留 `highway=motorway/trunk/primary/secondary/tertiary/
  unclassified/residential/living_street` 与 `natural=coastline`，
  Douglas-Peucker 简化，次干道按长度取前 1200 条。构建脚本：`build_geojson.py`（不在 App 内）。
- 海岸线另与 Natural Earth 10m coastline（公共领域）核对。
- 离线预设（构建时本地采集，只当示例，不是全球预装）：原 6 城——
  深圳大鹏 635KB（1177 条，含真等高线 661 条）、深圳湾 740KB（2661 条，含真等高线
  1145 条）、重庆 852KB（2760 条，含真等高线 1260 条）、基督城 1.2MB（5934 条，含真等高线
  652 条）、托尔斯港 314KB（1230 条，含真等高线 128 条）、皇后镇 382KB（922 条，含真等高线
  228 条），合计约 2.0 MB；v3 新增
  六大洲 6 城示例——巴黎 2.2MB（11556 条线，含真等高线 737 条）、东京 1.5MB（7633 条，含真等高线
  967 条）、纽约 1.4MB（7817 条，含真等高线 451 条）、里约 1.3MB（5751 条，含真等高线
  569 条）、开罗 900KB（4235 条，含真等高线 630 条）、悉尼 2.0MB（9818 条，含真等高线
  684 条），合计约 8.0MB；P5 新增 9 份数据（2026-12-05，
  mini 实测）——开普敦 1.1MB（4800 条，含真等高线 347 条，桌山共用）、吉萨金字塔 776KB
  （3262 条，含真等高线 985 条）、蒲甘 445KB（1684 条，含真等高线 388 条）、吴哥窟 419KB
  （2056 条，含真等高线 463 条）、马赛马拉 69KB（104 条，含真等高线 78 条）、塞伦盖蒂 164KB
  （266 条，含真等高线 242 条）、维多利亚瀑布 378KB（1157 条，含真等高线 435 条）、
  帕洛莱姆海滩 236KB（663 条，含真等高线 299 条）、乞力马扎罗 140KB（83 条，含真等高线
  71 条），合计约 2.0MB；
  P4-1 真等高线（2026-12-06，见下）另增约 0.55MB（开普敦 +319KB、巴黎 +243KB）；
  P4-2 真等高线（2026-12-06，见下）另增约 1.5MB（吉萨金字塔 +336KB、蒲甘 +221KB、吴哥窟
  +137KB、马赛马拉 +63KB、塞伦盖蒂 +159KB、维多利亚瀑布 +250KB、帕洛莱姆海滩 +168KB、
  乞力马扎罗 +137KB）；
  P4-3 真等高线（2026-12-06，见下）另增约 3.5MB（东京 +328KB、纽约 +147KB、开罗 +194KB、
  悉尼 +357KB、基督城 +258KB、重庆 +577KB、深圳湾 +466KB、深圳大鹏 +537KB、里约 +325KB、
  皇后镇 +252KB、托尔斯港 +114KB）。
  22 城合计约 17.0MB，随 App 安装包走。注意：密集市区的预设比原来三城大得多（巴黎 2.2MB），因为 OSM
  的路在每个路口都断成一段，主干道就有 9619 段；想要再瘦，可以把
  主干道也按长度取前 4000 条（改 build_global.py 一行），但网格会
  变稀。单次按需取数的地区一般 100–400 KB 一份，导出后删除。
  署名只留一行 `(c) OpenStreetMap contributors`，成图角落可见。
- 线稿仅作照片装饰，不作导航；简化后道路位置为示意级。

## 导出（试用版实测结论）

- 已实现（本地，不上传）：PDF（`expo-print` 渲染同款 HTML）、
  SVG（地图区矢量）、HTML（整图版式，可在浏览器打开/截图）。5 套风格下
  导出与预览用同一套风格配置。
- **PNG 高清导出已实现（v4，4K 见 v7 下）**：用 `react-native-view-shot`
  4.0.3 抓预览区，v7 起按比例 4K 导出。之前“未实现”是因为现有依赖里没有能把
  照片 + 线稿 + 文字合成 PNG 的工具（`expo-image-manipulator` 只能单图
  变换，`react-native-svg` 不能转栅格图）。

## 入口与开关

- `lib/featureFlags.js`：`ENABLE_MAP_PHOTO_TRIAL = true`（试用分支默认开）。
- 入口：Profile 设置页，年报卡片下方一行，flag 关时整行不渲染。
- 导航：`App.js` 的 Stack 里加 `MapPhoto` 一行（flag 包住），其余全是新文件。
- 不碰 P0 文件，不改版本号，不提交 App Store。

## Typecheck 与统计条注册表审计

- TypeScript 检查：`npm run check`，实际调用
  `node --max-old-space-size=8192 ./node_modules/typescript/bin/tsc --noEmit`。
  默认 Node 堆运行全量 `tsc` 会因内存不足而 OOM；显式给 Node 8GB 堆上限后可完成检查。
- 统计条注册表审计：`node --test scripts/mapPhotoStripRegistryTests.mjs`。
  测试动态枚举 `lib/mapPhoto/*Strip.js`，真实导入模块并核对默认关闭、开关选项、
  id 归一化、屏幕开关与导出器接线，以及单开可达性、动态顺序、步进、不重叠和未显示数对账。
- 固定纵坐标导致后排条带单开不可见的问题已修复。预览与 SVG/PDF/HTML 共用
  `stripStack.js`，仅排列已开启且能绘制的条带。按设置顺序从 8u 起排，步进 22u
  （高 18u、间距 4u，u 为地图宽度除以 360）。图幅范围条独立贴底，默认全关不绘制。
  360×182 有效样本下 52 条均可单开。不开贴底条时最多同时显示 8 条，超出时
  末行显示「+N 条未显示」，包括让位、数据不足或标签过宽而未画出的条带。
  复查示例见 `docs/map-photo-visual-review.md`。

## 高清 PNG 导出（v4，2026-12-02）

- 装了 `react-native-view-shot@4.0.3`（`npx expo install`，SDK 54 兼容版），
  只装了这一个，没装 Skia。
- 实现：`screens/MapPhoto/MapPhotoScreen.js` 的 `doExportPng`，用
  `captureRef(previewRef, { format: 'png', quality: 1, result: 'tmpfile', pixelRatio: 3 })`
  直接抓预览区（照片 + SVG 线稿 + 文字，所见即所得），约 3 倍分辨率
  （360 宽预览约 1080×1440）。存两份：系统相册（`expo-media-library`，
  没给权限时只存 App 本地目录，不报错）+ App 本地 `wandernote-map-photo/*.png`。
  导出成功后按“只留当前一张”规矩清缓存。
- 预览 View 加了 `ref={previewRef} collapsable={false}`，captureRef 才能找到它。
- 注意：view-shot 是原生依赖，改完要 `pod install` + 重编 Development Build，
  Expo Go 跑不了。这是预期的，不是故障。

## 验证路径（2026-12-02，Air）

- `npm run check`（tsc --noEmit）：零报错。
- `npx expo export --platform ios`：通过。
- 模拟器构建命令（不要加 `-sdk iphonesimulator`，会强制所有 target 用 iOS SDK，
  Watch App 会报 `no such module 'WatchKit'`；也不要用 `-project`，Pods 的
  module map 找不到；正确的是 workspace + scheme + destination，让 Xcode
  按 target 自己选 SDK）：
  `xcodebuild -workspace ios/WanderNote.xcworkspace -scheme WanderNote -destination "platform=iOS Simulator,name=iPhone 17,OS=26.5" build`
- Watch 图标修复：`ios/TravelWatchCompanion Watch App/Assets.xcassets/AppIcon.appiconset/`
  原来只有一张 1024 图，模拟器构建报 `AppIcon did not have any applicable content`。
  已用 `sips` 从 1024 图生成 13 张（48/55/58/87/80/120/88/132/100/150/172/196/216），
  Contents.json 改成 14 项（watch idiom）。只动了图标资源，没动 Watch 功能。
- 模拟器构建曾在链接期失败（`VTT for facebook::react::Props` 等符号找不到，
  `WanderNote.debug.dylib` 链接失败），疑似 DerivedData 陈旧与 pod 变更混用；
  处理：删 `~/Library/Developer/Xcode/DerivedData/WanderNote-*` 与 `ios/build`
  后重新全量构建。结果见下次汇报——如果清理后仍失败，改走 Release 构建
  （`xcodebuild -configuration Release`）或 EAS 云构建验证，不再原地死磕 Debug。
- PNG 导出与 5 套风格在 App 里的实际效果，最终以真机 / Development Build
  实测为准；模拟器上能看到预览即算通过第一步。

## 原生构建调查记录（2026-12-02，结论：模拟器 Debug 构建暂时走不通，不是地图照片代码的问题）

按时间顺序，全部在 Air 上实测：

1. **Watch AppIcon**：原来只有一张 1024 图，报 `AppIcon did not have any applicable content`。
   已修：`sips` 从 1024 图生成 13 张（48/55/58/87/80/120/88/132/100/150/172/196/216），
   Contents.json 补到 14 项。只动图标资源，没动 Watch 功能。修完这条报错消失。
2. **不要加 `-sdk iphonesimulator`**：会强制所有 target 用 iOS SDK，Watch App 报
   `no such module 'WatchKit'`；也不要用 `-project`（Pods 的 module map 找不到）。
   正确命令见上节（workspace + scheme + destination）。
3. **链接期失败（预编译 React）**：`VTT for facebook::react::Props / BaseViewProps /
   YogaStylableProps` 找不到。根因已查实：`ios/Pods/React-Core-prebuilt/`
   的预编译框架里这些 VTT 符号是本地符号（`nm` 显示 `s`，不是全局导出），
   从源码编译的 ExpoModulesCore / RNSVG 链接时解析不到。清理 DerivedData
   后重建，错误一模一样——不是缓存问题。
4. **改源码编译 React 也走不通**：临时把 `ios.buildReactNativeFromSource`
   设成 `true` 后，`fmt` 库在 Xcode 27 的 Clang 下报 consteval 错误
   （`fmt/format-inl.h` 多处 `call to consteval function ... is not a constant
   expression`），源码编译此路不通。已把该开关撤掉、恢复预编译，
   `ios/Podfile.properties.json` 现在与原来一字不差，`pod install` 已重跑。
   教训：不要删 `ios/build/`——里面是 codegen 生成文件，删了要重跑
   `pod install` 才能补回（已补回）。

**现状与建议的验证路径**：
- JS 层全部通过：`tsc --noEmit` 零报错、`npx expo export --platform ios` 通过、
  view-shot 已进 Podfile.lock（100→95 个 pod 来回一次后恢复）。
- 模拟器 Debug 构建在 Air + Xcode 27.2 上暂时走不通，是工具链问题，
  与地图照片的 JS 代码无关（链接失败的符号全在 React/Expo 的 C++ 层）。
- 下一步验证建议（按顺序）：① 用户回家后用真机 Development Build
  （`npx expo run:ios --device`，连 iPhone）实测 PNG 导出与 5 套风格；
  ② 或走 EAS 云构建（Development Build），云端工具链版本可能不同；
  ③ 不要为修模拟器构建去降 Xcode 或改 fmt——超出本次试用范围。
- PNG 导出本身只在 JS 层改动（captureRef 3x），等真机跑通一次即算验证完成。

## 本轮进展（v5，2026-12-02）

### 仓库与备份

- 远程仓库已存在：`github.com/cqforest123-wq/wandernote`（origin，HTTPS），
  不要另建新库——该仓库有完整历史和几十个分支，另建一个
  `wandernote-map-photo` 会分裂历史。备份目标就是这个仓库的
  `feature/map-photo-trial` 分支。
- 本地提交 `1c5a77d`（44 文件，2338 行）：试用版全部代码 + Watch 图标修复
  + `.gitignore` 加项（`supabase/.temp/`、`.env` 不进仓库）。审计过：
  无密钥、无 `.env`、无证书、无 `node_modules`、`ios/build`、`Pods`。
- 推送被 GitHub 认证挡住：Air 上 gh token 已失效（`gh auth status` 报
  token invalid，`git push --dry-run` 报 `could not read Username`）。
  用户在 Air 终端跑 `gh auth login -h github.com` 重新授权后，一条命令
  即可推：`git push origin feature/map-photo-trial`。SSH 推也走不通
  （`git@github.com` 报 Permission denied，没配 SSH key）。
- 未提交的仍只有 `.vscode/settings.json`、`project.pbxproj`（经核对只是
  Xcode 重新排序 Watch 分组，无功能改动）、8 个 `supabase/.temp` 删除——
  故意没动、没提交。

### 验证堵点（重大进展：Release 构建走通了）

- Release 模拟器构建 **BUILD SUCCEEDED**（`xcodebuild -configuration Release`，
  iPhone 17，iOS 26.5）。Debug 的 VTT 链接失败在 Release 下不出现——
  绕过去了，以后验证走 Release，不再死磕 Debug。
- Release 包已装到模拟器 iPhone 17 上启动，进程正常，35 秒控制台无崩溃、
  无 JS 报错，启动后仍在运行。Info.plist 两条 background-mode 警告是原有
  的，与地图照片无关。
- 仍未在 App 内点开验证：没有 Simulator.app，`simctl` 无法点按导航到
  地图照片页；PNG 导出与 5 套风格的屏内效果，等真机 Development Build
  或用户回家点开确认。
- `tsc --noEmit` 零报错，`npx expo export --platform ios` 通过。

### 编辑器打磨（v5）

- 导出默认高清 PNG：PNG 按钮排第一并标成主按钮（蓝色），标题改为
  “导出（默认高清 PNG，本地，不上传）”。
- 照片按比例裁剪：新增“按 3:4 / 4:3 / 1:1 裁剪照片（居中）”，用
  ImageManipulator 真裁，不只是预览 cover 遮罩。
- 红点微调：↑↓←→ 四个按钮，每次约 50 米，拖动太粗时用。
- 取数失败自动切预设：OSM + Overpass 都失败时，若有内置预设覆盖该点，
  自动换地图（红点和文字不动），并告诉用户换到了哪个预设；没有覆盖的
  预设时才保留旧地图 + 提示。
- 采集待办一键同步：编辑器里能看到待办列表（只在手机本地），“导出待办
  JSON”写到 App 本地 `wandernote-map-photo/map-requests-export.json`；
  电脑端 `scripts/build-requested-regions.py` 读这个文件，按坐标找
  Geofabrik 分包（先 HEAD 校验 URL 存在）、下包、osmium 切块、写
  `lib/mapPhoto/data/<id>.js`，并把要粘进 `presets.js` 的条目写到
  `scripts/presets-to-add.md`。`--dry-run` 可先看不下。
  `extract_region.py` / `build_region.py` 已拷进仓库 `scripts/`，仓库自包含。
- 脚本 dry-run 实测：巴黎测试请求正确映射到
  `europe/france/ile-de-france-latest.osm.pbf`。

## 本轮进展（v6，2026-12-02 中午，用户确认恢复 Air 仓库操作后）

### 复核（2026-12-02，Air 实测）

- `npx tsc --noEmit`：零报错（exit 0，无输出）。
- `npx expo export --platform ios`：通过（exit 0），bundle 14.3 MB
  （`index-30dc292d92b0c4ac9f105ae261fae482.hbc`），与凌晨的 14.2 MB 一致。
- `git status` 与凌晨一致：未提交项仍只有 `.vscode/settings.json`、
  `project.pbxproj`、8 个 `supabase/.temp` 删除——没碰、没提交。

### GitHub 推送（仍未推，实测确认）

- 2026-12-02 12:28 再查：`gh auth status` 仍报 token invalid
  （`Failed to log in to github.com account cqforest123-wq`），
  `git ls-remote origin feature/map-photo-trial` 为空，
  `git push --dry-run` 仍报 `could not read Username`。
- 用户还没在 Air 终端跑过 `gh auth login`——**白天遇到需要他解决的
  问题要及时提醒，不用等到中午**（用户 2026-12-02 12:28 补充的规则），
  这件事就是其中一件：推上去只差他跑一次 `gh auth login`。
- 没编造已推送：远程仍无该分支，clone 核对做不了，等授权后做。

### Expo Simulators / Expo Explore 评估（2026-12-02，查的公开资料，未实装）

结论：**现在用不上，不追了；真机手动验证清单是验证路径。**

- Expo Simulators（云端 iOS 模拟器 / Android 模拟器，2026-11-12 GA，
  付费计划可用）：$0.10/模拟器分钟，Starter / Production / Enterprise
  每月含 60 分钟（到 2027 年）。要用的话先要：① Expo 付费计划
  （Starter 起 $19/月）+ EAS CLI 登录（Air 上没装 eas CLI、也没有
  Expo 登录状态，`~/.expo` 里无会话）；② 用 `eas simulator:start`
  开会话，agent-device / Appium 点按，截图和录像回传。
- Expo Explore（`@expo/explore`，自动遍历并截图每个页面、PR 前后
  对比）：想“review a change”要 Expo SDK 57+（WanderNote 是 SDK 54，
  升 SDK 不在本试用分支做）；“explore a build”要一个 simulator 构建
  + Claude Code / Codex 登录；本地模拟器路径要 Xcode（Air 有 Xcode 27，
  但没装 Simulator.app，点不进去）。
- 最关键的一点：云端模拟器**没有真相机**，模拟相机画面官方说还没
  开给 agent 用；地图照片页第一步就是从相册选照片，云端验证要先
  解决往模拟器相册里塞测试照片，官方资料里没给出现成的办法。
  定位、截图、风格切换理论上能跑，但照片入口这一环没法闭环。
- 所以不承诺能用，不装 eas CLI、不让用户为此开付费计划。
  以后如果用户已在用 Expo 付费计划，再回头试。

### 密集市区取数 429 收尾（只做文档层，不扩大取数范围）

- 已知结论不变：巴黎市中心、基督城市区这种密集市区，手机端按需
  取数走不通（巴黎 0.01° 单片约 14 MB、0.04° 直接 400、连串请求
  触发 429；基督城市区 0.02° 分片约 15 MB、大片直接 400）。
  数字见上文“实测：手机端按需的边界”一节，不再复测、不扩大取数。
- App 里的兜底已是完整闭环（v10 又改了一处文案，见 v10）：
  ① 限速时 `downloader.js` 直接报“OSM 限速，约 1 小时后再试”并立即停；
  两路都失败（非限速原因）时文案为“请用离线预设，或点‘申请采集此地’
  让电脑端稍后补上”，不再写“该地区太密”（“太密”只剩一处真正跟密度
  有关的报错：叶子片超 64 时的“该地区数据过密”）；② `MapPhotoScreen.js`
  取数失败时自动切到覆盖该点的最近离线预设（红点和文字不动），
  并提示换到了哪个预设；③ 屏上说明也写了“市区太密取不到时，
  点‘申请采集此地’”。巴黎、基督城都有内置预设覆盖市区，
  用户在那两地拍照直接走预设即可。
- 勘误：上文“验证路径”一节里“模拟器构建曾在链接期失败……结果见
  下次汇报”已过期——Release 构建已走通（见 v5），以后验证走 Release，
  不再死磕 Debug；源码编译 React（Xcode 27 fmt 不兼容）那条路也不用再试。

## 本轮进展（v7，2026-12-02 晚，4K 导出）

### 4K PNG 导出（已实现，待真机验证）

- 实现：`doExportPng` 改成先按比例 4K 抓：3:4 约 2880×3840、4:3 约
  3840×2880、1:1 约 3840×3840；`pixelRatio = 目标宽 / 预览宽`（真机预览宽
  约 390，约 7.4–9.8 倍）。4K 抓取失败时自动降到 2K 再试一次，再失败降
  到 3 倍；界面如实告诉实际导出的尺寸和用时。
- 原照片分辨率：导出前用 `Image.getSize` 读原照片尺寸；原照片宽低于
  目标宽时，界面会写“原照片约 W×H，低于 4K，本次为插值放大（线稿和文字
  仍锐利）”。线稿和文字是矢量重绘，放大后依然锐利；照片清晰度上限是
  原照片本身的分辨率，不能说成真 4K。
- 用户口径（2026-12-02 晚）：App 可以大一点没关系，不是一定要 500MB，
  不用为了省体积过度砍数据，优先保证清晰。
- 验证（Air 实测）：`npm run check` 零报错；`npx expo export
  --platform ios` 通过，bundle 14.3MB（与之前一致）；Release 构建见下。
- 未验证：4K PNG 实际导出的文件大小、耗时、内存占用——没有可点按的
  模拟器/真机，无法实测；等用户回家用真机 Development Build 按清单
  第 8 条跑。

### Release 构建与模拟器（2026-12-02 晚新情况）

- 模拟器目的地不可用：`xcrun simctl list devices` 里 iOS 26.5 / 27.2
  运行时全部 unavailable，`runtimes` 为空——之前能用的 iPhone 17
  （iOS 26.5）模拟器已不在，很可能是用户清理磁盘时删掉了运行时。
  以后模拟器验证要先重装运行时，或直接走真机。
- 通用设备 Release 构建因签名失败：provisioning profile 不含本机开发
  证书“Apple Development: TAO LI (97Y56P9KYX)”（App 与 Watch App 两个
  target 都报），与代码无关；加 `CODE_SIGNING_ALLOWED=NO` 后
  BUILD SUCCEEDED，编译链接没问题。真机安装前可能要在 Xcode 里刷新
  证书/描述文件，等用户回家再看。

### 地图取数速度重测（2026-12-02 晚，Air，全部失败——不是地区太密，是接口不通）

- 方法：Node 直接跑仓库里的 `fetchMapDataForCenter`（0.08°×0.06° 整窗），
  三处：皇后镇、深圳大鹏、托尔斯港。
- 结果：三处全部失败，各约 73 秒后放弃，报错都是“OSM 接口 fetch
  failed；Overpass 兜底 429”。随后 curl 核实：Air 上
  api.openstreetmap.org（连 /api/capabilities）30 秒超时（000），
  overpass.kumi.systems 也 30 秒超时；VM 上 OSM API 是通的（200，
  2.3 秒），Overpass 同样超时。结论：Air 当前网络（成都）到 OSM API
  不通，Overpass 目前两边都不通；不是这三个地方太密。
- 2026-12-01 的成功数字仍为最后一次成功实测（皇后镇郊区整窗约
  1.5MB / 约 10 秒；大鹏海岸约 5MB / 约 20 秒），本次不改写，只记下
  本次失败。手机端按需取数本来就依赖用户当时网络，预设备用 + 自动切
  预设的兜底更重要；全球真正靠 Geofabrik 本地切的路线不变。

### 真机手动验证清单（等用户回家，Development Build）

前置：Air 上 `npx expo run:ios --device` 装 Development Build 到真机；
真机相册里先放一张风景照；首次打开时允许相册、定位权限。
在 App 里：Profile（底部第 5 个 tab）→ 设置页年报卡片下“地图照片”
入口（试用开关开着才显示）。

1. 选照片：点“选照片”，从相册选一张——应进预览区，下半部是照片、
   上半部是地图，中间渐变融进天空。
2. 预设：按洲分组切 22 个预设（深圳大鹏/深圳湾/重庆/基督城/托尔斯港/
   皇后镇/巴黎/东京/纽约/里约/开罗/悉尼/开普敦/桌山/吉萨金字塔/蒲甘/
   吴哥窟/马赛马拉/塞伦盖蒂/维多利亚瀑布/帕洛莱姆海滩/乞力马扎罗），每个都应显示
   网格线稿地图、红点落在框内、城市名和地点名对得上。
3. 风格：同一张照片切 5 套风格（网格线稿/蓝图/极简黑白/夜光/复古纸质），
   线条和底色应跟着变，红点和文字不动。
4. 红点：拖动红点应移动；↑↓←→ 微调每次约 50 米。
5. 裁剪：按 3:4 / 4:3 / 1:1 裁剪照片（居中真裁），预览比例应跟着变。
6. 比例尺：换预设/换缩放后，比例尺数值应跟着变（不是写死的 5 km）。
7. 按需取数（低密度地区才试）：搜一个乡镇/郊区地名，点“下载此地地图”，
   应提示取数大小和耗时；市区（巴黎/基督城市区）应走兜底——自动切到
   最近离线预设并提示，不卡死。
8. 导出 PNG（默认 4K）：点“导出 PNG（4K）”，相册里应多一张 4K 图
   （3:4 约 2880×3840、4:3 约 3840×2880、1:1 约 3840×3840），界面会写
   实际尺寸和用时；若原照片低于 4K，界面应写明是插值放大；App 本地
   `wandernote-map-photo/*.png` 里也应有一份；导出后界面应提示
   “本地临时地图已删除”。记下实际文件大小和用时。
9. 缓存：离开地图照片页再回来，之前下载的临时地图应已清空（删完占用为 0），
   内置预设不受影响。
10. iPhone Duo（如果用 Duo 测）：留意铰链附近的安全区，地图和文字
    不应被遮住；折叠/展开后预览应正常重排。
11. 兜底导出：PNG 失败时可改用 PDF / SVG 导出，仍是本地生成、不上传。

通过标准：以上 11 条全过，即算 PNG 导出与 5 套风格在 App 内验证完成；
任何一条不过，记下是哪一条、什么现象，不要只记“不行”。


## v8 — 地形等高线风格 + 杂志标题版式（2026-12-03）

### 新风格“地形等高线”（第 6 套，与原有 5 套并列秒切）
- 渲染：小路画得更细更密（0.45px），主干道白色 0.8px，海岸线画成蓝色（在参考图里读作河流/水体），透明底（天空透出），另叠加一层示意等高线环。
- **到底是真等高线还是示意线：示意线。** 依据：OSM 的 highway + natural=coastline 数据里根本没有等高线；真实等高线需要 SRTM 高程 DEM（每地区约 100MB 级）+ gdal_contour 在构建机上生成，而且高程数据本身也要找免费来源——短时间内做不完，也没在手机端做。OpenTopoMap 是栅格瓦片，用户定的“跳过瓦片”硬约束把它排除了；Natural Earth 没有城市尺度的等高线。所以这次做的是 `render.js` 里的 `contourRings()`：由预设 id 种子决定的、确定性的波浪闭合环，预览和导出永远一致，纯装饰。
- 诚实标注：选了该风格时编辑器里会显示“图中等高线为示意线（装饰用，非实测高程数据）”，本 README 同样写明。绝不能把示意线说成真实高程。
- 以后想做真等高线：构建机上按地区下 SRTM DEM → gdal_contour 生成等高线 GeoJSON → 当作新 kind（contour）随预设打包，渲染时按真实高程分层着色；手机端不下 DEM。这是待办，不是本次内容。

### 新版式“杂志标题”（编辑器第 4 节，可开关）
- 开关“杂志标题”后，标题块变成杂志风：衬线大写英文地名（Georgia 衬线体）+ 斜体副标题（城市，国家）+ 经纬度坐标 + 一条细横线，地图外围一圈细白框；位置可选右上（默认，按开普敦那张）或居中。
- 坐标从红点自动算（`projection.js` 的 `formatCoord`，如 33.9249°S 18.4241°E），红点一动坐标就跟着变；地名和副标题仍用第 5 节的输入框改。
- 导出：标题块在预览 View 里，PNG（4K）导出是直接抓预览，所以杂志标题一起进图。PDF / SVG / HTML 导出也已接进杂志标题（v11，P3）：独立 SVG 里画标题块 + 细框，PDF/HTML 里标题块 + 细框为浮层，位置、坐标、地名副标题与预览一致；选经典标题时行为不变。

### 仍需真机验证
- 地形等高线在真机上的观感（示意环会不会太抢、太密）、杂志标题在 3:4 / 4:3 / 1:1 下会不会和红点/地点名重叠、Georgia 衬线体在真机上的实际效果——都没有在真机/模拟器里点开验证过，只算“代码写好 + tsc 通过”。
- Air 关机后：以上验证、expo export、Release 构建都要等 Air 或 Mac mini M4 回来再做。


## 本轮进展（v11，2026-12-03 晚，P3 PDF/SVG/HTML 杂志标题导出）

### 做法（exporter.js）

- 新增 `magazineTitleSvg(state)`：`titleStyle === 'magazine'` 时返回标题块 + 地图细框的 SVG 片段，否则返回空串；`buildMapSvg` 默认把它画进独立 SVG 文件（画在线条/水域/山峰/红点之后、署名之后，标题在最上层）。几何与预览一致：标题块 top 14px，城市名 Georgia 24px / letterSpacing 4 / 600，副标题 11px 斜体，坐标 10px / letterSpacing 2，细横线 120x1（基线 38 / 52 / 65，横线 y=72）；右上为 `text-anchor="end"`、x = 宽-16，居中为 `text-anchor="middle"`、x = 宽/2、横线居中；坐标无值时（旧调用）不画坐标行。
- `buildExportHtml`（PDF 走这条）：杂志标题时 SVG 不再自带标题块，改由 HTML 浮层画标题 + 细框（`.magFrame` / `.magTitleRight` / `.magTitleCenter`），细框罩住整个地图 div（含渐隐条，`mapHeightPx+40`，与预览 mapArea 一致）；经典标题保持原样（HTML 浮层 `.title` / `.sub`，SVG 里无标题），行为不变。
- 细框颜色：v11 时导出细框改用当套风格的 `textColor`（0.7 透明），预览仍是固定白色，在浅色风格（极简黑白、复古纸质）下几乎看不见；v12 已把预览也改成 `textColor`（0.7 透明），两者一致，PNG（抓预览）与 PDF/SVG/HTML 的细框不再有差别，见 v12。
- `MapPhotoScreen.js` 屏上说明同步改成“导出 PNG / PDF / SVG 时一起进图”。

### 验证（2026-12-03 晚，Air）

- `npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过（提交前在 Air 上复核）。
- 导出文件本地检查（Node 测试脚本，未进仓库）：用深圳大鹏预设的真实数据跑 `buildMapSvg` / `buildExportHtml`，杂志标题（右上/居中）与经典标题各一套，核对：城市名/副标题/坐标字符串在输出里、右上为 `text-anchor="end"`、居中为 `middle`、细框 rect 在、横线在、坐标行只在杂志标题时出现、经典标题输出里无杂志标题块、无重复标题；HTML 里杂志标题只出现一次（SVG 内不重复画）。
- 限定（诚实写明）：以上只是生成文件的文本级核对，不是真机/模拟器点开验证——PDF 在 expo-print 里的实际排版、Georgia 在 PDF/SVG 里的实际渲染、标题与红点/地点名是否重叠，仍待 P2 真机清单第 13 条。

## 本轮进展（v12，2026-12-03 晚，预览细框一致性修复 + P5 新预设准备）

### 预览细框一致性修复（P3 遗留）

- 问题：预览细框是固定白色 `rgba(255,255,255,0.7)`，导出细框（SVG rect / HTML `.magFrame`）用当套风格的 `textColor`（0.7 透明）；浅色风格下预览里细框几乎看不见，而且 PNG 导出是抓预览，PNG 的框与 PDF/SVG/HTML 的框颜色不一样。
- 改法：`MapPhotoScreen.js` 里杂志标题时的细框 View 改成 `style={[s.mapFrame, { borderColor: style.textColor, opacity: 0.7 }]}`；`mapFrame` 基础样式去掉固定白色边框色，只留位置与 1px 边框宽；`exporter.js` 头注释里“预览与导出有意不同”那段改成两者一致的说明。6 套风格的 `textColor`：网格线稿 / 蓝图 / 地形等高线 `#FFFFFF`，极简黑白 `#111111`，夜光 `#E8F6FF`，复古纸质 `#5A3E1B`。
- 验证：`npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过（提交前在 Air 上复核，等 Air 空闲后跑，不与视频剪辑的模拟器验证并行抢机器）。
- 限定（诚实写明）：以上只是代码与构建核对，不是真机验证——细框在 6 套风格下真机上是否都清晰、与红点/地点名/标题是否协调，仍待 P2 真机清单第 13 条。

### P5 新预设准备（只做准备，不下载、不切块）

- 准备文件：`scripts/presets-to-add.md`（新建；README 之前引用过这个文件名，但文件实际不存在，这次才补上）。10 个预设、9 份数据文件、9 个地区：开普敦、桌山、吉萨金字塔、蒲甘、吴哥窟、马赛马拉、塞伦盖蒂、维多利亚瀑布、乞力马扎罗、帕洛莱姆海滩。
- 开普敦与桌山定为两个预设、共用一份数据：两地相距约 4.3 km，一个 0.16° × 0.12° 窗口能同时框住，只下一份南非包、只切一次，产出 `data/cape-town.js`，`presets.js` 里写两个条目（不同 pin 与标题），import 一次。
- 取数窗口口径的核实：简报里写的 0.08° × 0.06° 是手机端按需下载窗口（`osm.js` 的 `DEFAULT_SPAN`），12 个已有预设的数据文件实测跨度是 0.16° × 0.12°（皇后镇 0.1599 × 0.1189，巴黎 0.16 × 0.12），构建脚本示例也是 `--span 0.16,0.12`；准备文件里的 bbox 全部按 0.16° × 0.12° 算，执行时如主 Muse 另有决定以他的为准，不要混用两种口径。
- Geofabrik 包清单已在准备文件里逐个核实（2026-12-03 在 VM 上 `curl -I` 查的 Content-Length，快照值）：南非 406 MiB、埃及 171 MiB、缅甸 276 MiB、柬埔寨 40 MiB、肯尼亚 337 MiB、坦桑尼亚 674 MiB（塞伦盖蒂与乞力马扎罗共用）、津巴布韦 174 MiB、赞比亚 241 MiB（维多利亚瀑布北岸用）、印度 western-zone 213 MiB（不要下 1.64 GiB 的印度全国包），合计约 2.5 GiB。
- 两个执行时注意点已写进准备文件：维多利亚瀑布 bbox 横跨赞比西河国界，津巴布韦包与赞比亚包要各切一次再 `osmium merge`；马赛马拉 / 塞伦盖蒂 / 乞力马扎罗路网稀疏，切出来先看条数再定接受与否。
- 执行（等 mini 回来后在构建机上做）：下包 → `scripts/extract_region.py --span 0.16,0.12` 切块 → 写 `lib/mapPhoto/data/<id>.js` → 注册进 `presets.js` → `tsc` + `expo export` → 真机视觉记进 P2。不在酒店 Wi-Fi 下包，不在 Air 上切块。

## 本轮进展（v14，2026-12-07，P0-2 高光海报一键生成）

借鉴：爱可途“到最高点触发动画并生成登顶海报”——价值在“自动触发 + 一键生成”，不在海报本身。WanderNote 不做登顶判定，改成在选定地点或照片时一键套用杂志标题模板：地名大标题、副标题、坐标、细框一次成图，用户只换照片与标题。依据：`workspace/goals/wandernote-development-management/files/wandernote-akiitu-backlog-2026-12-07/wandernote-akiitu-backlog-2026-12-07.pdf`（P0 第二项）。

1. **两套海报模板**（第 4 节“高光海报（一键成图）”，`titleStyle` 三选一：经典 / 杂志 / 数据）：
   - 杂志标题版（已有）：衬线大写地名 + 斜体副标题 + 经纬度坐标 + 细横线 + 地图细框，右上/居中。
   - 极简数据版（新增）：小标题（20px Georgia，letterSpacing 3）+ 斜体副标题（11px，带晕影）+ 数据行（11px，letterSpacing 2）+ 同款地图细框，左上。数据行是用户填的三项——里程（公里）、爬升（米）、日期，`render.js` 新增 `posterDataLine` 拼成 `12.5 KM · 爬升 850 M · 2026-12-07`；空项不显示（全空时数据行不画）；用户多 typed 单位（`12.5 KM` / `850M`）会归一化，不会拼出 `KM KM`。预设里没有里程/爬升/日期，全由用户填。
2. **一键套用**：第 4 节首行两个主按钮——“✦ 一键生成高光海报”与“换照片”。一键套用只改标题与排版：杂志版把位置定到右上，数据版在日期空着时填今天，并出确认文案；不动照片、地点、风格与叠加层。经典标题没有细框与坐标行，一键套用时只提示换模板。
3. **换照片不丢标题与排版**：第 4 节内的“换照片”调 `pickPhoto()`（无参，不碰 `bgMode` / `overlay` / `titleStyle` / `titlePos`）；全幅背景模式下换图也一样，叠加层位置不动。
4. **导出一致**：PNG 直接抓预览（所见即所得）；PDF / SVG / HTML 走 `exporter.js` 新增的 `dataTitleSvg`，与预览同几何（top 14、城市 20px、副标题 11px、数据行 11px，基线 34 / 50 / 66），HTML 用浮层画（与杂志版同一套路，`includeMagazine: false` 时 SVG 不重画，数据行在 HTML 里只出现一次）。`titleZoneFor` 新增 `data` 分支（左上，y1 76），标注（peak / waters）撞标题区时同样下移，预览与 SVG 共用。

验证（VM，真实预设数据，29 项断言全过，测试脚本未进仓库）：数据行全填/只填里程/全空/单位归一化/去空格；数据标题区左上 y1 76 且盖住数据行；杂志/经典标题区不变；长红点名两行回归；数据 SVG 有细框 + 20px 城市 + 数据行、无坐标行，杂志/经典互不串；`buildMapSvg` 三模板各行其是；`buildExportHtml` 数据版浮层只画一次、几何与预览一致，杂志/经典回归。
限定：以上是节点测试 + 代码核对，模拟器截图复查见 `hidden_files/` 报告；真机 4K 仍待 P2。

**P0-2 补修（2026-12-07 晚，模拟器复查发现的真 bug，杂志标题压红点名）**：杂志标题版（右上）配深圳预设时，红点在地图右上区，杂志标题区正好盖住它——红点名两行与副标题/坐标行三层叠在一起，红点圆圈贴着坐标行，截图放大确认。这是杂志标题从未在模拟器里验证过的旧问题（经典标题区在左上所以从未暴露）。修法：`pinLabelLayout`（`render.js`，预览与 `buildMapSvg` 共用）加两道兜底——① 单行/双行候选现在同时避开标题区**和**其他已落位的地图标注（peak / waters 下移后的框，`avoidBoxes`，预览与 SVG 各按自己的字号算）；② 所有红点上方/下方候选都撞标题区时，红点名落到标题区下方一行（基线 `zone.y1 + 44 / +59`——标题区下 14px 那行是被下移的标注占着，再往下一行才空，基线按地图高度钳制），左右选放得下的一侧。深圳杂志版实测落点：右上区外，右起 11px 两行（基线 130 / 145），与梧桐山/大鹏湾（基线 100）与大鹏半岛（基线 147，左侧）均不撞；经典版回归不变（仍红点上方右侧两行 11px，基线 47 / 62）。节点测试补 7 项断言（共 36 项全过）。

**P0-2 模拟器复查（2026-12-07 晚，iPhone 18 Pro 模拟器，深圳·大鹏，3:4，网格线稿）**：杂志标题版 × 3 张照片通过（瀑布 / 竖版山景 / 横版山景）——红点名落标题区下方两行（基线 130 / 145），不撞标题、不撞梧桐山/大鹏湾/大鹏半岛、不出界，换图后模板、标题、排版、细框不丢。极简数据版 × 3 张照片通过（横版山景 / 竖版山景 / 瀑布）——数据行完整 `12.5 KM · 爬升 850 M · 2026-12-07`，副标题 `GUANGDONG · CHINA`，换图后模板、标题、排版、细框不丢。PNG 导出一次：实际 1206×1608（模拟器 3 倍），界面如实上报“目标 4K 约 2880×3840 未达成”，不宣称 4K；存相册失败（模拟器权限），只存 App 本地目录，文件 `map-photo-2026-12-07T11-56-35-332Z.png`（4.2MB）已核实。残留（非阻塞）：红点圆圈本身压在数据行/坐标行上，遮住 `2026-12-07` 开头两三个字符（红点真实位置使然，不移红点）；竖版/横版山景里红点名第二行 `Observatory` 叠在白色山峰上，白底白字靠阴影勉强可读。截图与操作教训见 `hidden_files/p0-2-poster-verify-2026-12-07.md`。真机 4K 仍等 P2。

## 本轮进展（v13，2026-12-07，修 4 个版式问题）

问题来源：2026-12-07 P4 模拟器验证（mini，iPhone 18 Pro 模拟器），经典标题、3:4 下复现，见 `hidden_files/p4-simulator-verify-result-2026-12-07.md`。都是排版层，不动数据。

1. **比例尺压住署名**：预览里比例尺条在 `bottom: 10`，与署名 `© OpenStreetMap contributors`（SvgText y = mapHeightPx + 34，渐隐条里）同一行重叠，4 张截图全复现。改法：`MapPhotoScreen.js` 里 `scaleBar` 改成 `bottom: 30`，比例尺条坐到地图底边上，署名留在渐隐条里，两行错开。SVG 导出没有比例尺条，不用改。
2. **红点地点名出右边界**：深圳 `Shenzhen Astronomical Observatory`、开普敦 `Cape Town City Centre`、东京 `Shibuya Crossing` 末尾被切。改法：`render.js` 新增 `pinLabelLayout`（预览与 `buildMapSvg` 共用）——名字按约 0.54em/字估宽，右放不下且左放得下时翻到红点左侧（`textAnchor="end"`）；左右单行都放不下时（深圳 33 字，左右都超）拆成两行、放红点上方，优先选不撞标题区的一侧，字号 13→11→10px（SVG 14→12→11px）递减直到放下。实测：东京翻左、巴黎保持右侧、开普敦单行完整；深圳两行（`Shenzhen Astronomical` / `Observatory`，11px，红点上方右侧）。
3. **大标题压住地图标注**：深圳 `Wutong Mountain (943 m)` 被 `SHENZHEN` 盖住一半、开普敦 `Table Bay` 被 `CAPE TOWN` 盖住。改法：`render.js` 新增 `titleZoneFor` + `nudgeLabelBelowTitle`，预览与 `buildMapSvg` 共用——标注（peak / waters）的框与标题区相交时，基线下移到标题区底边之下 14px（经典标题区底 y=66 → 基线 y=80；杂志标题区底 y=86 → 基线 y=100）。实测：深圳梧桐山 33→80、开普敦 Table Bay 27→80，大鹏湾、塞纳河等区外标注不动。HTML 导出经典标题原来比预览大得多（34px / top 28），标注按预览区错开后仍可能被它盖住，所以一并把 `.title` / `.sub` 改成与预览同几何（26px / top 14、11px / top 50）。
4. **副标题在密路网上可读性差**：巴黎 `ILE-DE-FRANCE · FRANCE`、东京 `KANTO · JAPAN` 白字叠在密集白路网上，路网线穿字。改法：`render.js` 新增 `textShadowColorFor`（按 `textColor` 亮度定：亮字配深色晕、暗字配亮色晕），预览经典/杂志副标题加 `textShadow`（offset 0,1、radius 3），SVG 杂志副标题加 `paint-order="stroke"` 描边（stroke-width 3），HTML 导出 `.sub` / `.magSub` 加 `text-shadow`。数据版三行（cityEnData / dataLine / convLine）起初漏了同一处 halo，深圳 SHENZHEN 大字与数据行末尾数字仍被路网线穿过；后补齐，预览 / SVG / HTML 三处与副标题一致。经典大标题（cityEn 26px）起初仍无 halo，默认视图的 SHENZHEN 大字仍被路网线穿过；后补齐，预览 textShadow + HTML text-shadow 与副标题一致（SVG 不画经典标题，无对应项）.

验证（VM，真实预设数据，19 项断言全过，见 `hidden_files/` 报告）：深圳梧桐山挪到 y=80、大鹏湾不动；开普敦 Table Bay 挪到 y=80、Table Mountain 不动；东京红点名翻到左侧、巴黎红点名保持右侧；深圳红点名两行 11px（预览与 SVG 一致）、开普敦红点名单行完整；杂志副标题带描边；HTML 经典标题 26px/top 14、副标题带阴影。
限定：以上是生成文件的文本级核对 + 预览代码核对，不是模拟器点开验证——4 个问题在模拟器里是否修好、副标题阴影实际观感，仍待本批模拟器复查（有条件就做）与 P2 真机清单。

## 本轮进展（v10，2026-12-03 晚，downloader 快速失败）

### 快速失败规则（downloader.js）

- 收到 429 且 `Retry-After`（秒）> 60 时立即失败：不睡 60 秒、不重试、不跑 Overpass 兜底。错误带 `.rateLimited = true`，`fetchMapDataForCenter` 见到该标记直接把错误抛给界面。
- `Retry-After` ≤ 60 秒时行为不变：按该值（或 5 秒 × 次数）睡一会儿再重试，最多 3 次；3 次重试后仍 429 也按限速报错，不再只报一个 HTTP 状态码。
- 新文案（原文）：`OSM 限速，约 1 小时后再试`（`Retry-After` 3600 秒时）；`Retry-After` 为分钟级时按分钟算（约 X 分钟后再试），无该头时写“OSM 限速，请约 1 小时后再试”。两路都失败（非限速原因）时文案改为“请用离线预设，或点‘申请采集此地’让电脑端稍后补上”；Overpass 超时文案也删掉了“该地区太密”。“太密”只剩一处真正跟密度有关的报错（叶子片超 64 时的“该地区数据过密”）；`MapPhotoScreen.js` 里“部分小块没取到，线稿可能有缺口”那句是真的分片跳过，保留未动。

### Overpass 兜底决定：不恢复半窗，全窗保留，限速时跳过

- 核对代码确认：`fetchViaOverpass` 用的就是全窗 `bboxForCenter(center, 0.08, 0.06)`，“半窗”只存在于一条旧注释里（v9 审计已把注释改成与代码一致），代码里从来没有半窗实现，无所谓“恢复”。
- 不改半窗的理由：2026-12-03 15:20 实测里 Overpass（kumi）在同一出口也被 429 封死——限速是按出口 IP 限请求次数，不是按查询大小，窗口减半挡不住 429；且 Overpass kumi 本来就慢（2026-12-01 巴黎 1 km 小框 140 秒），半窗兜底在限速窗口内同样拿不到数据。
- 改成的做法：限速失败时直接跳过 Overpass（省约 90 秒）；非限速失败（网络抖动、500 等）仍走一次全窗兜底（只取主干道），因为那种情况下兜底还可能成功。

### 验证（2026-12-03 晚）

- `npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过（提交前在 Air 上复核）。
- 快速失败逻辑在 VM 上用 mock fetch 的 Node 测试验证过（测试脚本未进仓库）：场景 A——每次 429 + Retry-After 3600，1 次请求、1 毫秒即抛“OSM 限速，约 1 小时后再试”，`rateLimited: true`，没调 Overpass（旧逻辑每地区烧约 193 秒）；场景 B——短 Retry-After（1 秒）两次后 200，仍正常重试、不触发快速失败，非限速失败时仍会试 Overpass。
- 限定（诚实写明）：重试耗尽分支（无 Retry-After 头、连 429 三次）只走了代码逻辑，未在真实请求上验证。真实 429 快速失败路径在 P0 复测（见下节）已用真实 OSM 请求在脚本级验证通过，但尚未在真机 App 界面上触发过（仍待 P2 真机清单第 7 条）。

### P0 复测（2026-12-03 22:49–22:58，三地区整窗 + 换出口对照）

- 测试脚本：`/tmp/downloader-test-2026-12-03-v10.mjs`，按 40130bc 快速失败逻辑重写（旧脚本是 456050b 老逻辑：429 睡 60 秒重试 3 次；新脚本 Retry-After > 60 秒立即停、不重试、不走 Overpass），`node --check` 通过；osm.js 逐字复制核对无差异。
- Air 出口（Stash TUN，137.184.6.106 旧金山 VPS）：三地区第 1 片即 429，Retry-After 均为 3600 秒，快速失败立即停——皇后镇 7.6 秒、深圳大鹏 3.1 秒、托尔斯港 3.1 秒，各 429×1、0 KB、0 叶子片、Overpass 未调；失败文案均为“OSM 限速，约 1 小时后再试”。旧逻辑每地区烧约 193 秒，现三地区请求时间合计约 14 秒（另有地区间 30 秒等待）。结论：快速失败真实 429 路径已在真实请求上验证通过（脚本级，非真机 App 内）；Air 出口在 22:49 仍处 1 小时限速块中——距 15:20 那次已 7.5 小时，说明该出口的限速块会被后续请求续上（或该共享出口持续被限），不是“等一小时就自动好”。
- 换出口对照（VM 出口 IPv6 2606:54c1:1:516::57f:91，同一份脚本并行跑）：三地区全部完整、429 共 0 次——皇后镇 87.4 秒 / raw 27.03 MB / 373 特征 / 7 叶子片；深圳大鹏 40.5 秒 / 3.10 MB / 111 特征 / 4 叶；托尔斯港 142.0 秒 / 46.58 MB / 1008 特征 / 10 叶；托尔斯港两片 raw 超 6 MB 正常四分，未跳过。结论：10 秒片间间隔够用——30 片请求 0 次 429，限速是出口 IP 问题，不是间隔问题。
- 成都 1347 出口单片探针（178.128.82.131 新加坡 VPS，只发 1 个请求）：皇后镇第 1 片 HTTP 200、9.4 秒、5.9 MB，通。
- 限定：快速失败文案只在测试脚本日志里验证为“OSM 限速，约 1 小时后再试”，尚未在真机 App 界面上触发过（仍待 P2 真机清单第 7 条）；10 秒间隔在 Air 出口上仍未验证——Air 出口被限速块挡住，第 1 片就 429，间隔逻辑没机会跑。复测报告：Air `/tmp/downloader-test-2026-12-03-v10.md`；VM 对照报告在 VM `/tmp/vm-test/downloader-test-vm-v10.md`（未进仓库）。

## 本轮进展（v9，2026-12-03 下午，项目经理接手：现状审计 + downloader 实测）

### 现状审计（2026-12-03，Air 实测复核）

已完成：
- 22 个离线预设（深圳大鹏/深圳湾/重庆/基督城/托尔斯港/皇后镇/巴黎/东京/纽约/里约/开罗/悉尼/开普敦/桌山/吉萨金字塔/蒲甘/吴哥窟/马赛马拉/塞伦盖蒂/维多利亚瀑布/帕洛莱姆海滩/乞力马扎罗，合计约 12MB）
- 6 套风格：网格线稿（默认）、蓝图、极简黑白、夜光、复古纸质、地形等高线（第 6 套；22 个预设全部已有真等高线（P4-1 试点 2 份、P4-2 批量 A 8 份、P4-3 批量 B 11 份，见下），无示意线预设，见 v8）
- 杂志标题版式（可开关，右上/居中，坐标随红点自动算，PNG 导出一起进图；PDF/SVG/HTML 导出也已接进，见 v11）
- 4K PNG 导出（3:4 约 2880x3840、4:3 约 3840x2880、1:1 约 3840x3840，失败降 2K 再降 3 倍，原照片低于 4K 时写明插值放大）
- downloader：片间 10 秒、429 重试最多 3 次、Retry-After 睡眠封顶 60 秒、单片 60 秒超时、单片 raw 超 6MB 分裂、叶子片上限 64
- 缓存只留当前一张、用完即删；取数失败自动切预设；采集待办本地 JSON + 电脑端脚本

已验证（2026-12-03 下午 Air 复核）：
- `npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过，bundle 14.3MB
- Release 构建通过（CODE_SIGNING_ALLOWED=NO；模拟器运行时已不在，通用设备构建因 provisioning profile 不含本机开发证书而报签名失败，与代码无关）
- GitHub 远端 feature/map-photo-trial HEAD 456050b，与 Air 本地一致（用户 2026-12-03 15:13 在图形界面终端重跑 gh auth login 后亲自推上）

未验证：
- 真机 PNG 导出与 6 套风格、杂志标题重叠、4K 文件大小/耗时/内存（无真机/模拟器点开）
- downloader 完整取数实测（见下，本次未通过）
- ~~PDF/SVG 杂志标题导出（exporter 未接）~~ 已完成（v11，P3）
- 真等高线数据：P4-1 试点（开普敦/巴黎）、P4-2 批量 A（8 份）与 P4-3 批量 B（11 份，2026-12-06，见下）完成，22 个预设全部已有真等高线

### downloader 完整取数实测（2026-12-03 15:20，Air，结论：未通过——出口 IP 已被 OSM 限速 1 小时，间隔逻辑没机会跑起来）

方法：测试脚本 /tmp/downloader-test-2026-12-03.mjs，osm.js 逐字复制（diff 一致），downloader.js 的 fetch 逻辑抄进脚本（常量与控制流与原文一致：片间 10 秒、429 按 Retry-After 退避封顶 60 秒最多 3 次、400 或 raw>6MB 四分最多 2 层、叶子片上限 64、单片超时 60 秒），只加日志。三个中心依次跑，地区间 30 秒；出口 137.184.6.106（旧金山 VPS，Stash TUN 开着，与 00:30 同一出口）。

| 地区 | 总耗时 | 总 raw | 解析后 | 叶子片 | 429 次数 | 来源 | 是否完整 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 皇后镇 Queenstown (-45.03, 168.66) | 193.6 秒 | 0 KB | — | 0 | 4 次 429 响应（3 次重试） | 失败 | 否 |
| 深圳大鹏 Dapeng (22.55, 114.44) | 193.0 秒 | 0 KB | — | 0 | 4 次 429 响应（3 次重试） | 失败 | 否 |
| 托尔斯港 Torshavn (62.01, -6.77) | 191.1 秒 | 0 KB | — | 0 | 4 次 429 响应（3 次重试） | 失败 | 否 |

逐片：三地区模式完全相同，第 1 片即 429x4（每次 2.0–3.9 秒），Retry-After 均为 3600 秒，每次按封顶睡 60 秒后仍 429，后 3 片未执行；Overpass 兜底也 429。最终错误为 OSM 429 + Overpass 429，屏上文案会写“该地区太密”——本次是误导，真实原因是限速。

对照：本次测试前 curl 探皇后镇第 1 片同一 bbox，200，12.2 秒，通的；约 3 分钟后脚本发同一请求立即 429。限速块是在这两三分钟之间（或由该出口的其他流量）触发的 1 小时封禁。00:30 curl 单片隔 10 秒全通（皇后镇 8.2s/5.9MB、18.9s/7.2MB、5.3s/2.4MB；大鹏 3.1s/400KB；托尔斯港 8.5s/10.4MB）仍是唯一有效通过记录。

结论：
- 10 秒间隔 + 60 秒封顶是否够用：本次无法下结论，没有任何一片成功取回数据，400 分裂、>6MB 分裂、叶子片数、解析后大小等逻辑一概未被触及。
- 60 秒封顶对 3600 秒 Retry-After 无效：每次重试白睡 60 秒（每地区烧 193 秒）然后照样失败。下一步应改成快速失败：Retry-After 远大于封顶（如 >60 秒）时直接停，并给用户一句实话——“OSM 限速，约 1 小时后再试”，而不是“该地区太密”。
- Overpass 兜底在同一出口也被 429 封死，同一时段内兜底等于没有。
- 复测：等限速窗口过去（约 15:20 起封 1 小时，即 16:20 后）再跑；最好换个出口对照（Stash 关掉走直连，或走新加坡出口），区分“这个 IP 热”还是“间隔逻辑本身有问题”。复测前不要再对该出口发 OSM 请求，避免把封禁窗口续上。
- 审计发现（已修注释，未改行为）：downloader.js 注释说 Overpass 兜底用“半窗”，但 fetchViaOverpass 代码实际用全窗 bboxForCenter(center, 0.08, 0.06)。本次已把注释改成与代码一致（全窗）；恢复半窗（更轻的兜底查询）列为下一步可选。

### 真机手动验证清单（v9，取代 v7 的 11 条：原 11 条 + 新增 3 条）

前置与入口同 v7（Development Build、相册先放风景照、Profile → 地图照片入口）。

1. 选照片：点“选照片”，从相册选一张——应进预览区，下半部是照片、上半部是地图，中间渐变融进天空。
2. 预设：按洲分组切 12 个预设（深圳大鹏/深圳湾/重庆/基督城/托尔斯港/皇后镇/巴黎/东京/纽约/里约/开罗/悉尼），每个都应显示网格线稿地图、红点落在框内、城市名和地点名对得上。
3. 风格：同一张照片切 6 套风格（网格线稿/蓝图/极简黑白/夜光/复古纸质/地形等高线），线条和底色应跟着变，红点和文字不动；切到地形等高线时屏上应显示示意线说明。
4. 红点：拖动红点应移动；上下左右微调每次约 50 米。
5. 裁剪：按 3:4 / 4:3 / 1:1 裁剪照片（居中真裁），预览比例应跟着变。
6. 比例尺：换预设/换缩放后，比例尺数值应跟着变（不是写死的 5 km）。
7. 按需取数（低密度地区才试）：搜一个乡镇/郊区地名，点“下载此地地图”，应提示取数大小和耗时；市区（巴黎/基督城市区）应走兜底——自动切到最近离线预设并提示，不卡死。OSM 限速时（v10 已改完，待真机验证）：应立即提示“OSM 限速，约 1 小时后再试”，几秒内就停，不再转圈重试 3 分钟；且不应出现“该地区太密”。
8. 导出 PNG（默认 4K）：点“导出 PNG（4K）”，相册里应多一张 4K 图（3:4 约 2880x3840、4:3 约 3840x2880、1:1 约 3840x3840），界面会写实际尺寸和用时；若原照片低于 4K，界面应写明是插值放大；App 本地 `wandernote-map-photo/*.png` 里也应有一份；导出后界面应提示“本地临时地图已删除”。记下各比例实际文件大小和用时。
9. 缓存：离开地图照片页再回来，之前下载的临时地图应已清空（删完占用为 0），内置预设不受影响。
10. iPhone Duo（如果用 Duo 测）：留意铰链附近的安全区，地图和文字不应被遮住；折叠/展开后预览应正常重排。
11. 兜底导出：PNG 失败时可改用 PDF / SVG 导出，仍是本地生成、不上传。
12. 地形等高线观感：示意环不抢、不密、不盖住红点和地点名；换回其他风格后示意环消失；屏上“示意线（装饰用，非实测高程数据）”说明可见。
13. 杂志标题：右上与居中两种位置，分别在 3:4 / 4:3 / 1:1 下检查标题不与红点、地点名、比例尺重叠；拖动红点后坐标跟着变；Georgia 衬线体显示正常；地图外细框完整；PNG（4K）导出里标题一起进图；PDF/SVG 导出里标题也一起进图（v11 已接，待真机验证排版与字体）。
14. 4K 内存与降级：1:1 的 3840x3840 导出不闪退、不 OOM；若 4K 抓取失败应自动降到 2K 再到 3 倍，界面写明实际尺寸；记下各比例实际文件大小、耗时。

通过标准：以上 14 条全过，即算 PNG 导出与 6 套风格 + 杂志标题在 App 内验证完成；任何一条不过，记下是哪一条、什么现象。

### 下一步优先级

1. ~~P0 复测 downloader~~ 已完成（2026-12-03 22:49–22:58，见 v10 复测节）：Air 出口仍限速、快速失败已在真实请求上触发；换出口（VM）三地区全通，10 秒间隔够用。真机界面文案验证仍待 P2。
2. ~~P1 快速失败~~ 已完成（v10，见上）。
3. P2 真机验证：等用户回家用真机 Development Build 按上面 14 条跑（证书/描述文件可能要在 Xcode 里刷新，见 v7）。
4. ~~P3 PDF/SVG 杂志标题导出~~ 已完成（v11，见上）。PDF/SVG 在真机上的实际排版与字体仍待 P2 清单第 13 条。
5. P4 真等高线：P4-1 试点（开普敦/巴黎）、P4-2 批量 A（8 份）与 P4-3 批量 B（老预设 10 份 + 托尔斯港）全部完成（2026-12-06，mini，见下）；P4-4 渲染 + 同步 + 验证待定。
6. P5 新预设：执行完成（2026-12-05，mini）：9 个 Geofabrik 包已下（约 2.5 GiB，存 /Volumes/1T/geofabrik-p5/）、9 份数据全部切出并注册 10 个预设（开普敦/桌山共用一份数据），tsc + expo export 通过；乞力马扎罗按方案 (a) 产出——bbox 内只有 highway=path/track，extract_region.py --extra-minor track 只收 12 条 track 为 minor，138 条 path 不收（见 presets.js 注释与本轮报告）。另：准备文件标题数已按总表纠正为 10 预设/9 数据（原写 11/10），待用户确认是否有遗漏的素材图地点。真机视觉记进 P2。

### P4-1 真等高线试点（2026-12-06，mini 构建机）

数据源：Copernicus DEM GLO-30（WorldDEM-30，DSM，30m），AWS 公开桶免注册下载；GDAL 3.13.3（`brew install gdal`）。管线：`gdalbuildvrt` → `gdalwarp -te`（bbox 外扩 0.02°）→ `gdal_contour -a elev` → `scripts/build_contours.py`（RDP 简化、滤 <50m 碎线、滤 0 米线、按精确 bbox 裁、计曲线每 5 条加粗）→ 合并进数据文件（只追加 `kind:"contour"` 要素，原有路网/海岸要素、bbox、注册均未动）。DEM 只存构建机（`/Volumes/1T/mapphoto-dem-p4/`），手机端不下 DEM。

- 开普敦（桌山共用）：25m 等高距，347 条、43 层（25–1075m，桌山 1085m），+319KB；渲染：topo 风格画真等高线，计曲线（125m 倍数）加粗。
- 巴黎：20m 等高距（10m 初值实测 1.6MB，DSM 建筑噪声太多，校准后改 20m），737 条、7 层（20–140m），+243KB；RDP 0.0003°、碎线 <200m。平坦城市分档（10–80KB）按实测修正：DSM 城市即使 20m 也要约 200–400KB，批量时按此口径，不硬套旧分档。
- 渲染：只有 topo 风格画真等高线（其余 5 套不画）；有真数据的预设隐藏示意环、界面文案改称实测高程数据；无数据的预设仍画示意环并标注示意线。`tsc` 零报错、`expo export` 通过。
- 署名：数据文件 `properties.source` 追加 `produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved`；分发附带免责：`The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30`。成图角落署名仍只留 OSM 一行，DEM 来源写在数据文件与本 README，不进角落。
- 真机视觉（topo 下真等高线是否遮挡路网/红点）仍待 P2。

### P4-2 批量 A（2026-12-06，mini 构建机，P5 的其余 8 份）

- 吉萨金字塔：10m 等高距（20m 真间距对照：627 条、9 层、211KB），985 条、18 层（10–180m），+336KB；RDP 0.0003°、碎线 <200m（10m 初值 RDP 0.0001°/<50m 为 3010 条/1013KB，超平坦分档 2.5 倍，按规则停下校准）。
- 蒲甘：10m 等高距（20m 真间距对照：195 条、14 层、111KB），388 条、28 层（50–320m），+221KB；RDP 0.0003°、碎线 <200m（10m 初值 1032 条/556KB，超分档，校准后 226KB）。
- 吴哥窟：20m 等高距（巴黎档），463 条、4 层（20–80m），+137KB。
- 马赛马拉：20m 等高距（开普敦档），78 条、7 层（1500–1620m），+63KB。
- 塞伦盖蒂：20m 等高距（开普敦档），242 条、23 层（1360–1800m），+159KB。
- 维多利亚瀑布：20m 等高距（开普敦档），435 条、17 层（700–1020m），+250KB。
- 帕洛莱姆海滩：20m 等高距（巴黎档），299 条、31 层（20–620m），+168KB；N14E073 瓦片在 Copernicus 公开桶 404（未公开片，规划 §5 风险 5 已预警），该片覆盖的 bbox 西南角（73.94–74.00°E、14.95–15.00°N）为近海海域，以其余 3 片建窗、缺角按 0 值处理，0 米线已过滤，窗口 VALID_PERCENT=100。
- 乞力马扎罗：100m 等高距（开普敦档），71 条、36 层（2300–5800m，窗口 max 5886.8m ≈ 5895m 峰顶），+137KB；窗口 VALID_PERCENT=100，无空洞，无需填洞。
- 8 份窗口统计全部 VALID_PERCENT=100，无空洞，均未用 gdal_fillnodata.py。吉萨/蒲甘校准档为“10m 间距 + RDP 0.0003° + 碎线 <200m”（平坦遗址类：10m 线经强过滤后多为真实地形线，非巴黎式建筑噪声，故保留 10m 间距；见本批报告）。`tsc` 零报错、`expo export` 通过；模拟器/真机视觉仍待 P2。
- 本批合计 +1.5MB，22 城合计约 14.0MB。

### P4-3 批量 B（2026-12-06，mini 构建机，老预设 10 份 + 托尔斯港）

- 东京：10m 等高距（20m 初值：475 条、3 层、167KB，层数 <5 太稀，按规划 §2.3 校准；10m 真间距对照见本批报告），967 条、7 层（10–70m），+328KB；RDP 0.0003°、碎线 <200m（巴黎档过滤，10m 线经强过滤后为真实地形线，与吉萨/蒲甘同理）。
- 纽约：20m 等高距（巴黎档），451 条、8 层（20–160m），+147KB。
- 开罗：20m 等高距（巴黎档），630 条、10 层（20–200m），+194KB。
- 悉尼：20m 等高距（开普敦档），684 条、5 层（20–100m），+357KB；窗口 max 121m，地形本身最多 6 层，未再校准。
- 基督城：20m 等高距（开普敦档），652 条、21 层（20–420m），+258KB。
- 重庆：20m 等高距（开普敦档），1260 条、21 层（180–580m），+577KB；窗口 164.5–683.2m。
- 深圳湾：25m 等高距（开普敦档），1145 条、23 层（25–575m），+466KB。
- 深圳大鹏：25m 等高距（开普敦档），661 条、34 层（25–850m），+537KB；窗口 max 863.8m。
- 里约：25m 等高距（开普敦档），569 条、31 层（25–775m），+325KB；窗口 max 780.4m。
- 皇后镇：50m 等高距（开普敦档），228 条、28 层（350–1700m），+252KB；窗口 308–1944.2m、VALID_PERCENT=100，无空洞，50m 间距直接采用。
- 托尔斯港：20m 等高距（开普敦档），128 条、17 层（20–340m），+114KB；N61W007/N62W007 执行前 HEAD 复核均为 200，两片实测 1800×3600（62°N 高纬片为 2″ 经度分辨率），覆盖 bbox 完整，窗口 VALID_PERCENT=100，无空洞，无需填洞。
- 11 份窗口统计全部 VALID_PERCENT=100，无空洞，均未用 gdal_fillnodata.py；无负高程等高线、无 elev==0、无出 bbox。`tsc` 零报错、`expo export` 通过；模拟器/真机视觉仍待 P2。
- 本批合计 +3.5MB，22 城合计约 17.0MB。

### P0-1 照片导入生成（2026-12-07，mini，分支 feature/map-photo-trial）

依据：akiitu backlog 2026-12-07 的 P0 第一项。入口明确写“导入照片生成”（第 0 节，蓝色主按钮 + “经典上下拼贴”/“全幅背景 ✓”切换），不是只给一个换背景按钮。

- 模式：`bgMode` 分 `split`（原有上图下照片，默认）与 `full`（导入照片全幅铺满预览作背景，地图线稿作叠加层）。`screens/MapPhoto/MapPhotoScreen.js` 唯一改动文件（+ 本 README）。
- 叠加层：地图层（SVG 线稿 + 标题 + 红点 + 比例尺 + 署名）抽为共享 `mapLayer`；全幅模式下包在 `overlayWrap` 里，默认缩放 0.85、透明度 0.9、居中偏上（主体一般在照片中下部，不遮主体）。可直接拖动（PanResponder，中心钳制在屏内 ≥60px），“叠加层 ＋/−”缩放 0.4–1.5（步进 0.1）、“透明度 ＋/−”调 0.3–1.0（步进 0.1）、“复位叠加层”一键回默认。
- 风格：线稿风格（网格/地形）全幅模式下不画底色 Rect，照片透出；填色底图（蓝图/极简黑白/夜光/复古）仍画实底色，只作可选项。
- 导出：全幅模式下 PNG（4K）按钮不变（captureRef 抓预览，所见即所得）；PDF / SVG / HTML 按钮隐藏（它们按经典上下版式生成），界面注明切回经典拼贴再用。
- 本地：导入照片经现有 `storeLocalMedia` 只存 App 本地 `wandernote-media/`；不上传、不挂网络数据库；缓存规则不变（只留当前一张，离开页面或导出后清）。
- 已知限制：全幅模式下拖动移动的是叠加层，不是红点；红点仍用微调按钮 / 系统地图 / 搜索移动（界面有提示）。
- 导出尺寸诚实上报（同批修复，共享 `doExportPng`）：`captureRef` 不抛错时也可能被系统静默钳制像素比（模拟器实测：4K 请求回来只有 1206×1608 = 3 倍），旧代码直接报目标尺寸（谎称 2880×3840）。现改为导出后用 `Image.getSize` 量实际文件并如实报（“实际 1206×1608 像素（目标 4K 约 2880×3840 未达成）”），插值放大判断也按实际宽度比。经典模式同路径，同样受影响（同批验证：经典导出也是 1206×1608）。

验证（mini，iPhone 18 Pro 模拟器，UDID 76C9AC7A-94B8-4C8C-B8AE-91448881D815）：
- `npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过；Release 构建成功（xcodebuild -workspace）。
- 竖图（1080×1440）与横图（1440×1080）各导入一张：全幅背景 + 叠加层在上、标题/红点/标签/比例尺齐全，主体（帐篷 + 人物）不被遮。拖动实测叠加层下移约 120pt；缩放 85%→95%、透明度 90%→70% 均生效。
- 导出 PNG 与预览构图一致（横图与竖图各导一份，文件均 1206×1608，模拟器 3 倍上限；界面已如实报实际尺寸）。存相册在模拟器上失败（只存 App 本地 `wandernote-map-photo/`），属模拟器环境问题，真机待 P2 验证。
- 说明：首张截图曾见标题被裁，系 ScrollView 滚动偏移遮住预览顶部，不是叠加层位置错误；滚回顶部后标题完整，默认位置正确。

### P1 轨迹坡度着色（2026-12-08，mini，分支 feature/map-photo-trial）

依据：akiitu backlog 2026-12-07 的 P1 第一项（“轨迹坡度着色，与真等高线叠用”）。验收原文：按坡度给轨迹分段着色（爬升、平缓、下降三档），并给出各段里程占比；图层可开关，与 6 套风格不冲突；平原地区自动弱化，不硬凑颜色；山地预设着色与等高线疏密对得上，平原预设不出现误导性陡坡色。

- 结构对不上的地方，先说清楚：WanderNote 里没有“轨迹”这个对象——没有 GPX、没有路线、没有行程轨迹层，预设里只有 OSM 道路线稿（major/minor）与 P4 真等高线（contour，带实测 `elev`）。清单的前提（“轨迹已有，只缺信息层”）不成立。所以最小可行的落地是：着色对象就是 major/minor 道路本身（徒步径在数据里同样是 minor，如乞力马扎罗的 12 条 track），坡度全部来自真实等高线，不编造任何一条路线、任何一个高程。这一点写在 `grade.js` 头部注释与界面文案里，不藏着。
- 方法（`lib/mapPhoto/grade.js`，纯本地数学，不联网、不下 DEM）：等高线顶点建成均匀网格索引；逐点高程用反距离加权（最近 16 个等高线顶点，权重 1/(d+25m)²，半径 300m→600m→1.2km→2.4km 扩展找够 4 个点）；道路沿原始顶点顺序切成 ≥200m 的段（尾段 ≥80m 单算，不足的留原色），段坡度 = 两端高程差 / 段长；分档：|坡度| < 4% 平缓（绿 #43A047）、≥+4% 爬升（红 #EF5350）、≤−4% 下降（蓝 #1E88E5），|坡度| ≥ 10% 为同色深版（#C62828 / #1565C0）。无高程数据的段（海岸、框边，2.4km 内无等高线）保持风格原色、不计入占比，绝不猜。
- 爬升/下降的方向：沿道路原始顶点顺序，OSM 里这是任意的数字化方向，不是路线方向。陡缓信号（|坡度|、颜色深浅）是实的；正负号只是“沿线画向的上坡/下坡”。图例因此报的是里程占比，不是路线剖面；界面写明“方向沿道路原始走向”“坡度由等高线估算，仅供参考”。
- 平原自动弱化：陡坡段（≥10%）合计不足已着色里程 1% 时，整层只画单色平缓绿（半透明），图例只写“本地形平坦 · 平缓 100%”+ 弱化说明，不硬凑红蓝。实测（`scripts/mapPhotoGradeTests.mjs`，真实预设数据）：巴黎平缓 91%、陡坡 0.5% → 弱化；东京平缓 98%、陡坡 0% → 弱化；马赛马拉 100% 平缓 → 弱化；开普敦爬升 11% / 平缓 74% / 下降 15%、陡坡 6.7% → 着色；乞力马扎罗爬升 16% / 平缓 27% / 下降 57%、陡坡 57% → 着色；皇后镇陡坡 18% → 着色；重庆陡坡 3.0% → 着色。
- 开关与风格：默认关，开关在第 3 节风格区下方（“坡度着色” chip）；打开时彩色段盖在原线稿上（同风格线宽 +0.6px，保证盖住底线），minor/coast/等高线本身不动，所以与 6 套风格叠加不冲突；关掉即恢复原线稿。无等高线的地区（刚下载的地区）开关禁用并明说原因。
- 图例与里程占比：开关下方一行彩色图例（● 爬升 11% ● 平缓 74% ● 下降 15%，按道路里程，附已着色总里程与未着色里程）；预览图内底部渐隐条上沿另有一行同义小图例（色块 + 文字，平原弱化时只写一行字），所以 PNG 导出（抓预览）自带图例；PDF / SVG 走 `exporter.js` 同一份屏幕坐标彩色折线 + 右下角图例，与预览一致。
- 改动文件：新增 `lib/mapPhoto/grade.js`、`scripts/mapPhotoGradeTests.mjs`；改 `screens/MapPhoto/MapPhotoScreen.js`（开关、图例、图层、exportState）、`lib/mapPhoto/exporter.js`（SVG 彩色段 + 图例）、本 README。

验证（mini，2026-12-08）：
- `node scripts/mapPhotoGradeTests.mjs` 5/5 通过（阈值、合成等高线、无线稿、无等高线不伪造、7 城真实数据：巴黎平缓 91%/陡坡 0.5%→弱化、东京 98%/0%→弱化、马赛马拉 100%→弱化、开普敦爬升 11%/平缓 74%/下降 15%/陡坡 6.7%、乞力马扎罗陡坡 57%、皇后镇 18%、重庆 3.0%）。
- `npx tsc --noEmit` 零报错（注：mini 上 Homebrew 的 node 25.9.0 已坏，缺 libsimdjson.33.dylib，须用 /usr/local/bin/node v24.13.0）；`npx expo export --platform ios` 通过；Release 构建成功（xcodebuild -workspace，iPhone 18 Pro 模拟器 76C9AC7A）。
- 模拟器实测（iPhone 18 Pro）：开普敦 + 地形等高线风格 + 坡度着色开——红色爬升/蓝色下降段集中在桌山密集等高线区，东部平原全绿，图内图例“爬升 11% · 平缓 74% · 下降 15%”与控制区图例一致；红点回位正常。
- 对照（iPhone 17 Pro）：巴黎 + 网格风格 + 坡度着色开——全图单色平缓绿（半透明），无一处红/蓝，图内图例“本地形平坦 · 平缓 100%”；SVG 导出核实：4523 条绿线、红/蓝描边 0 条、图例文字在文件内。
- 模拟器操作教训：`idb ui scroll` 须带 `--api ax` 且最好带标记目标；`describe-all` 的帧含屏外元素（负 y），点按前须核对帧在视口内；切忌在地图预览上滑动——地图有拖红点的 responder，滑动会拖走红点（且因 `mapResponder` 是 useRef 一次性闭包，拖动用的是首屏旧 bbox，属既有 bug：换预设后拖红点会按旧城市的框换算，本批未修，记在这里）；同期另一位开发者的视频剪辑 App 也在用 iPhone 18 Pro 模拟器，会抢前台、弹权限框，巴黎对照改到 iPhone 17 Pro 上做完。

### mapResponder 旧 bbox 修复（2026-12-08，mini，分支 feature/map-photo-trial）

P1-1 验证里记下的既有 bug：`mapResponder` 是 `useRef({...}).current`，只保留首渲染的闭包，`movePinToPx` 里用的 `bbox/layoutW/mapHeightPx` 永远是第一个预设（深圳大鹏）的；换预设后拖红点仍按旧城市的框换算，红点会落在错的城市坐标上。复现（`scripts/mapPhotoBboxStaleTest.mjs`，真实预设数据）：同一屏点在深圳框下是 114.4400°E、22.5335°N，在巴黎框下是 48.8566°N、2.3522°E，相差 112°。

- 修法（`screens/MapPhoto/MapPhotoScreen.js`，+8 行）：不改 responder 的一次性结构，沿用同一文件里 `overlayPanResponder` 的既有写法——responder 改调 `movePinRef.current`，每渲染刷新一次，拖动换算永远读当前预设的 bbox。最小范围，不动其他逻辑。
- 回归测试：新增 `scripts/mapPhotoBboxStaleTest.mjs`，4/4 通过（新旧框坐标差、旧闭包模型复现 bug、新 ref 委派模型返回新框坐标、源码守卫：mapResponder 不再直调 `movePinToPx`）。修前是 3/4，源码守卫一项失败，正好指住 bug。

验证（mini，iPhone 18 Pro 模拟器，UDID 76C9AC7A-94B8-4C8C-B8AE-91448881D815）：
- `npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过（bundle 26.7 MB）；Release 构建成功（xcodebuild -workspace，generic/platform=iOS，CODE_SIGNING_ALLOWED=NO）。
- 模拟器实测：切到巴黎预设后点地图中心（201, 319），红点精确落在点按处（实测圆心 200.8, 318.8），杂志标题坐标读数 48.8194°N 2.3522°E，与 `unproject` 按新框算出的值逐位一致；旧框会算出 22.5335°N 114.4400°E。截图见 `hidden_files/p4-simulator-shots/bbox-tap4.png`（红点落点）与 `bbox-mag.png`（坐标读数）。
- 模拟器操作教训：`idb` 在 `/opt/homebrew/bin/idb`（fb-idb 1.7.7，companion 1.7.8），须把该目录放进 PATH；hid 点按依赖 idb_companion 的 dtuhidd 通道，旧 companion 进程的通道会失效（报 `dtuhidd connection has been invalidated`），须杀掉旧进程再以 `--udid/--grpc-domain-sock/--only simulator` 重新拉起；预设芯片的 AXLabel 是“巴黎·巴黎”（无空格），须用精确标记点按，`idb ui tap` 坐标点按走 hid。

### P1 数据生活化换算（2026-12-08，mini，分支 feature/map-photo-trial）

依据：akiitu backlog 2026-12-07 的 P1 第二项（“数据生活化换算”）。验收原文：里程可换算成“绕重庆内环几圈”，爬升可换算成“几座缙云山”，消耗沿用米饭这类日常单位；换算规则写死在本地，不联网、不采集；每张分享图最多一句换算，避免堆砌；数字与原始数据并列，不替代；抽查三组数据，换算结果与手算一致，文案不夸大。

- 换算基准（`lib/mapPhoto/convert.js`，三个常数，来源写在文件头注释里）：重庆内环快速路全长约 75 公里（维基与重庆高速规划表口径；市城市管理局整治文件口径为主线 78.58 公里，取最常被引用的 75 公里，差约 4.5%，换算语义不受影响）；缙云山主峰玉尖峰海拔 1050 米（维基口径；旧辞典有 1030 米一说，取 1050 米），“爬一座缙云山”按主峰海拔算，不是登山步道实际爬升（步道起点海拔约 350 米，实际爬升约 700 米），文案只说“相当于”，不宣称等同一次登山；一碗白米饭（约 150 克熟饭）约 200 大卡（常见口径约 195–280 大卡，随碗大小浮动，取 200 大卡）。
- 一句换算的规则：只在极简数据版里出现，贴在数据行下面，与原始数据并列、不替代；每张图最多一句。自动按里程→爬升→消耗的顺序取第一项有数据的换算（里程→“相当于绕重庆内环 X 圈”，爬升→“相当于爬了 X 座缙云山”，消耗→“约 X 碗白米饭”）；“自动换算”chip 之外，三个 chip（内环 / 缙云山 / 米饭）可指定一项，没填对应数据时那项不出现。消耗是第 4 个输入框（大卡，可填），不填就没有米饭换算——不估算热量，不编数字。计数保留 1 位小数去尾零；太小（四舍五入到 0.0）写“不到 0.1”，不写 0；文案一律带“相当于 / 约”，不夸大。
- 位置与导出：预览里换算句在数据行下一行（11px，letterSpacing 1，透明度 0.85）；SVG 导出（`dataTitleSvg`）基线 81，与预览同几何；PDF/HTML 导出（`buildExportHtml`）同一句进 `.convLine`；标题区高度（`titleZoneFor` data 分支）有换算句时 y1 从 76 提到 91，地图标注（山峰/水体）不会压到换算句。杂志版与经典版没有数据行，也不显示换算句。
- 改动文件：新增 `lib/mapPhoto/convert.js`、`scripts/mapPhotoConvertTests.mjs`；改 `screens/MapPhoto/MapPhotoScreen.js`（消耗输入框、换算 chip、预览换算句、exportState 传 conversionChoice）、`lib/mapPhoto/render.js`（titleZoneFor 接 conversion）、`lib/mapPhoto/exporter.js`（SVG 81 基线 + HTML .convLine + titleZone 传 conversion）、本 README。

验证（mini，2026-12-08）：见 `hidden_files/p1-2-life-conversion-verify-2026-12-08.md`。

**P2 模拟器验证（2026-12-12，iPhone 18 Pro 模拟器 Release 包，用户指令以模拟器为通过门槛）**：新增 `scripts/mapPhotoP2Tests.mjs` 程序化核查 9/9 通过（22 预设 pin/center 在 bbox 内且真等高线齐、6 风格切换与过滤、比例尺随预设变化、红点 50 米微调与投影往返、标题/红点重叠矩阵、导出 SVG/HTML 含标题细框坐标、缓存只留当前一张与清空归零、downloader 429 快速失败与 Overpass 兜底）；既有测试 21/21、tsc 零报错、expo export 通过。发现并修复：默认红点在 4:3/1:1 短地图上压杂志标题坐标行/数据版日期尾（即大鹏「07」问题）——比例默认地图高度改为 3:4→38%、1:1→45%、4:3→55%，且地图层整体下移至红点避开全部标题行（`mapOffsetYForPin`，地理位置不变，拖动换算已扣回），红点标签下沉行多行多锚点试探，杂志标题城市名/坐标行补 halo。模拟器实测：杂志标题 4:3 红点不再压字、地形等高线观感正常、PNG 导出实际 1206×906 用时 1.8 秒且界面如实报尺寸与插值说明、SVG/HTML/PDF 本地保存成功、缓存统计 0 张 0 KB。真机-only 遗留：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区。

**导出前检查与失败兜底（2026-12-12 串行第 6 批）**：新增纯逻辑 `lib/mapPhoto/exportGuard.js` + `scripts/mapPhotoExportGuardTests.mjs`（9/9），`doExportPng` 接入四道兜底：①导出前查剩余磁盘空间（`getFreeDiskStorageAsync`，按 4K 目标估算所需约两倍文件量，不够直接说清剩余/所需并建议 PDF/SVG，查不到不拦）；②每档抓取 30 秒超时，4K 挂住自动降 2K/3 倍，不再把导出按钮卡死；③存相册改只写权限（`requestPermissionsAsync(true)`，索取更少），永久拒绝时文案引导去系统设置开启添加照片，有限访问也算可存；④落盘后校验文件存在且非 0 字节才报成功，状态文案带实际文件大小。P2 测试 9/9、既有 21/21、tsc 零报错。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区（本批兜底正是为这四项翻车时给实话和退路）。

**预设采集半自动补强（2026-12-13 串行第二轮第 6 批）**：采集待办全链路校验/去重/自动注册/生成后校验。手机侧新增纯逻辑 `lib/mapPhoto/pendingRequests.js`（坐标与 0.16×0.12 窗口合法性、0.01 度去重、坏条目容错、导出整形），`cache.js` 写入先校验、读出先归一（坏条目不再拖崩编辑器渲染），编辑器导出 JSON 前校验去重并在状态文案报跳过数。电脑侧 `scripts/build-requested-regions.py` 升级：待办逐条校验（坏坐标跳过不崩）、0.01 度 + slug 双去重、已是现有预设/数据文件已存在自动跳过（`--force` 可重切）、切块后自动注册进 `presets.js`（import + 条目，`--no-register` 只留片段）、生成后自动校验（红点/中心在 bbox 内、bbox 与窗口逐位一致、线稿可渲染、等高线缺失警告走 DEM 流程补）并出 `preset-build-report.json/.md`；`--validate-only` 一键校验全部现有预设；片段改为追加进 `presets-to-add.md` 不再覆盖 P5 准备笔记。验证：`--validate-only` 22/22 全过（等高线全齐；大鹏/重庆为历史非标窗口，警告不报错）；新增 `scripts/mapPhotoPendingTests.mjs` 5/5、`scripts/test_build_requested_regions.py` 8/8（含合成小 pbf 一键跑通待办→切块→注册→校验→报告，零下载）；P2 测试扩到 10/10（新增待办 add/去重/校验/导出往返）、既有 21/21、exportGuard 9/9、tsc 零报错。

**杂志标题变体（2026-12-13 串行第三轮第 6 批）**：杂志标题版新增三种可切换版式（编辑器 chips：标准 / 极简小字 / 竖排 / 日期印章，`magVariant` 状态，缺省与未知值回落标准版、旧状态渲染不变）。极简小字：同右上/居中版式小一号（地名 15px、副标题 10px、坐标 9px、细横线 72px）。竖排：地名去空格逐字竖排在地图右缘（行高按字数自适应 9–16px、列高 ≤117px，最长预设名也塞得进 4:3 短地图），副标题与坐标小字在左上。日期印章：左上双圈印章（直径 88px、逆时针倾斜 8°），圈内地名（字号按长度自适应、单行）+ 日期（取极简数据版填的日期、没填用今天）+ 坐标。四种版式共用同一几何来源（`render.js` 的 `MAGAZINE_VARIANTS` / `titleZoneFor` / `titleGlyphBoxes` / `verticalTitleMetrics` / `stampCityFontSize`），预览、SVG、HTML/PDF 同步绘制，PNG 为预览截图天然一致；细框四种都在。红点避让：标题 glyph 盒加入红点标签避让清单（竖排左上副标题/坐标不在右缘 nudge zone 内，曾被长标签压住），竖排左上块另作地图标签（山峰/水域）第二 nudge zone。验证：P2 测试扩到 11/11（新增 P2-14 变体几何与 SVG/HTML 一致性；重叠矩阵扩到 8 种标题配置 × 22 预设 × 3 比例，零重叠）、既有 21/21、exportGuard 9/9、pending 5/5、tsc 零报错；模拟器 Release 包四种版式逐一切换截图核对（极简小字右上、竖排右缘逐字、印章单行不溢出）。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区。

**数据标题变体（2026-12-13 串行第四轮第 6 批）**：极简数据版新增三种可切换版式（编辑器 chips：标准 / 数据格 / 大数字 / 右上，`dataVariant` 状态，缺省与未知值回落标准版、旧状态渲染不变），并新增海拔、天气两个手填字段（字段全集：里程 / 爬升 / 海拔 / 消耗 / 日期 / 天气，全部用户手填，空项不显示、不编造——预设不带海拔、天气不联网取）。数据格：填了的字段成带标签的数据格（每行最多三格、行高 28px 紧凑排布，两行格加红点标签仍塞得进 4:3 短地图；数据格版不显示生活化换算句，避免堆砌）。大数字：第一项有数据字段（里程 > 爬升 > 海拔 > 消耗 > 日期 > 天气）34px 放大，其余字段小字一行，换算句仍在。右上：标准版镜像到地图右上。标准版数据行补齐海拔 / 天气 / 消耗呈现。四种版式共用同一几何来源（`render.js` 的 `DATA_VARIANTS` / `dataCells` / `dataGridMetrics` / `dataHero` / `titleZoneFor` / `titleGlyphBoxes`），预览、SVG、HTML/PDF 同步绘制，PNG 为预览截图天然一致；细框四种都在。验证：P2 测试扩到 12/12（新增 P2-15 数据变体诚实空项与 SVG/HTML 一致性；重叠矩阵扩到 11 种标题配置 × 22 预设 × 3 比例、六字段全填，零重叠——数据格初版两行加换算句曾在 4:3 压红点标签，紧凑化并去掉数据格换算句后归零）、既有 21/21、exportGuard 9/9、pending 5/5、tsc 零报错；模拟器截图核对标准版六字段折行与数据格（大数字/右上由程序化几何与导出测试覆盖，模拟器点按导航两次未截到，不冒充）。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区。

**经典标题变体（2026-12-13 串行第五轮第 6 批）**：经典标题是三套版式里最后补齐的——此前无变体、无细框、无坐标行，且独立 SVG 导出里根本没有经典标题（预览/PNG/HTML 有、SVG 没有）。本批新增三种可切换版式（编辑器 chips：标准 / 右上 / 居中 / 坐标横线，`classicVariant` 状态，缺省与未知值回落标准版、旧状态渲染不变），字型保持经典（地名 26px letterSpacing 6、副标题 11px letterSpacing 4、左上 16/14）。标准：原版式原样、无框。右上：标准版镜像到地图右上，带细框。居中：顶部居中，带细框。坐标横线：左上大标题 + 副标题 + 红点经纬度 + 120px 细横线，带细框（坐标随红点自动更新，不编造）。独立 SVG 新增 `classicTitleSvg`，四种版式标题都进 SVG（标准版仍无框），HTML/PDF overlay 同步且标题不重复绘制；一键高光海报对经典版不再只提示、按所选版式成图。四种版式共用同一几何来源（`render.js` 的 `CLASSIC_VARIANTS` / `titleZoneFor` / `titleGlyphBoxes`），预览、SVG、HTML/PDF 同步绘制，PNG 为预览截图天然一致。验证：P2 测试扩到 13/13（新增 P2-16 经典变体几何与 SVG/HTML 一致性，含标准版 SVG 补标题且无框、HTML 标题不重复；P2-11 经典 SVG 断言随补齐翻转；重叠矩阵扩到 14 种标题配置 × 22 预设 × 3 比例，零重叠）、既有 21/21（经典 halo 测试随 SVG 补标题改为断言 halo stroke 存在）、exportGuard 9/9、pending 5/5、tsc 零报错；模拟器 Release 包四种版式逐一切换截图核对（标准左上无框、坐标横线细框+坐标+横线且山峰标签避让、右上镜像、居中）。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区。

**采集待办体验补强（2026-12-13 串行第六轮第 6 批）**：待办列表从只读文本升级为可管理——每条显示申请日期（旧条目无日期如实写「日期未记录」）、已被离线预设覆盖的标「已被预设「X」覆盖，可删」（预设补上后旧待办变 stale，一眼可清）、每条可单独删除（`cache.removePendingRequest` 落盘）；清空待办加确认弹窗（报个数、说明已导出 JSON 不受影响）。去重提示前置：红点已在待办（0.01 度内）时按钮变「红点已在采集待办」并说明约 1 公里内算同一个，红点被其它预设覆盖时提示申请会与预设重复。取数失败引导：下载失败状态文案与弹窗都指向「申请采集此地」，弹窗带该按钮直接记待办（用失败坐标）；自动切预设与部分缺口文案同样引导。导出格式对齐：JS 导出形状 `{version:1, exportedAt, requests:[{id, center, label, requestedAt}]}` 在 pending 测试里钉死键集，电脑脚本 `build-requested-regions.py` 新增版本守卫（version 不是 1 直接报错，不再静默误读；裸列表旧形式仍接受），python 测试喂 JS 形状文档验证。纯逻辑新增 `findPendingDuplicate` / `removePendingById` / `pendingPresetCoverage` / `formatRequestedAt`。验证：pending 5→8/8、python 8→9/9、P2 13/13、既有 21/21、exportGuard 9/9、tsc 零报错；模拟器种子三条待办（红点重复/预设覆盖/未覆盖无日期）截图核对列表与去重提示，单删实测落盘（3→2），清空确认弹窗实测。真机-only 遗留不变。

**批量导出（2026-12-13 串行第七轮第 6 批）**：导出区新增「批量导出（多选照片）」——多选最多 20 张照片，当前版式（预设/风格/标题/比例/红点/叠加层全不动）逐张套用生成 PNG。单张管线抽为 `exportPngOnce`，单张按钮与批量共用同一条：磁盘预检、4K→2K→3 倍抓取超时降级、落盘非 0 字节校验、只写相册权限，每张都跑，不另开弱管线。批量特有：开工前按张数估算总空间（已存文件累积 + 一张工作集，不够直接说清剩余/所需、不开工）；相册权限整批只问一次；逐张换预览照片并等图片解码完成（onLoad 标记）再抓，避免抓到上一张或空白帧，加载失败只失败该张；状态行逐张报进度（第 i/N 张、成功/失败数），可点「取消批量」在当前张完成后停下（剩余记跳过不记失败）；单张失败不中断其余，结束汇总成功/共几张、实际档位分布、文件合计、失败张号与原因、重复或超上限未纳入数；文件同批同时间戳加序号（map-photo-<stamp>-01.png 起）便于排序；完成后恢复批量前的预览照片，临时地图缓存整批只清一次。纯逻辑 `lib/mapPhoto/batchExport.js`（planBatch 去重/上限、batchFileName、batchRequiredFreeBytes、runBatch 顺序执行/失败隔离/取消、summarizeBatch/formatBatchSummary）。验证：新增 `scripts/mapPhotoBatchTests.mjs` 10/10、P2 13/13、既有 21/21、exportGuard 9/9、pending 8/8、tsc 零报错；模拟器实测全流程：导出区批量入口、多选上限文案（最多 20 张）、选 3 张纯色测试图逐张生成，状态汇总「成功 3 / 共 3 张」，导出目录落盘 map-photo-<stamp>-01/02/03.png 三张且大小各异（确为逐张换图），实际 1206×1608 为模拟器已知钳制，汇总已加钳制张数标注不冒充 4K。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区；批量真机多选与逐张抓取待真机点验。

**高光海报多图拼贴（2026-12-13 串行第八轮第 6 批）**：核现状缺口——一键高光海报此前只对单张主照片套标题模板，没有拼图。本批第 4 节新增拼贴版式 chips（单图 / 双图 / 三图 / 四图拼贴）：双图竖版上下、横版左右，三图左大右二，四图 2×2，格间 4px 白缝，拼贴只占照片区，地图、标题、细框不变，PNG 导出即拼贴成图；PDF/SVG 如实标注仍是单张主照片，不冒充拼贴。选照片按版式张数限选（选择器上限即版式张数），超选截断并在状态文案报未纳入数，重复照片去重；单张选照片（选照片/换照片）自动退出拼贴回单图。失败提示：拼贴未补齐时预览空着的格子标「还差照片」，状态文案报还差几张，点导出 PNG 直接拦截并说明「PNG 导出未开始」，空着的格子不会冒充照片导出；一键高光海报在拼贴未补齐时同样附带提醒。与批量导出衔接：批量按单图逐张生成，批量期间拼贴版式暂时收起（照片保留）、批量后恢复，汇总文案注明。纯逻辑新增 `lib/mapPhoto/collage.js`（版式归一、格子几何、planCollage 去重/上限、collageStatus 就绪判定、批量衔接文案）。验证：新增 `scripts/mapPhotoCollageTests.mjs` 6/6、P2 13/13、既有 21/21、exportGuard 9/9、pending 8/8、batch 10/10、tsc 零报错；模拟器 Release 包实测：三图 chips 与还差 3 张提示、选择器上限 3 张、选绿/蓝/红三张纯色测试图预览左大右二白缝正确（首版拼贴容器未用照片区 bottom 定位、整块上移被地图盖住，截图发现后修复并复验）、切四图（3/4）点导出 PNG 被拦截并报还差 1 张。真机-only 遗留不变：真 4K 尺寸、存相册、4K 内存峰值、Duo 折叠屏安全区；拼贴真机多选与导出待真机点验。

**欧洲预设扩充（2026-12-13 串行第九轮第 6 批）**：对照用户 2027 年 2 月欧洲自驾 + 5 月法罗行程核缺口，原 22 城只有巴黎与托尔斯港沾边。本批本地管线生成 11 城：罗马、佛罗伦萨、比萨、米兰、科莫、威尼斯、苏黎世、日内瓦、瓦杜兹、卢森堡、哥本哈根，预设 22→33，数据合计约 35MB。取数走 Geofabrik 分区包（意大利 centro/nord-ovest/nord-est、瑞士、列支敦士登、卢森堡、丹麦）本地 osmium 切块，不探 OSM API；mini 出网走 FlClash 代理单流约 350KB/s，8 包并行下载约 2.7GB。等高线走 Copernicus DEM 10 张瓦片本地生成合并（平原城 10m、丘陵 20m、阿尔卑斯 50m 间隔，米兰按东京口径 20m 粗抽稀），11 城等高线齐。顺带修管线区域判定：原矩形框顺序匹配会把米兰/苏黎世/布鲁塞尔等切到法国包、科隆切到荷兰包、慕尼黑切到奥地利包，改为粗多边形判定 + 最小面积兜底，补比利时/卢森堡/列支敦士登/芬兰区域行与城市映射测试。未生成（下载量过大列待办，见 `scripts/presets-todo.md`）：布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑、赫尔辛基、奥克兰、汉密尔顿及德州/佛罗里达城市；新西兰包已下约 40% 留断点在 `/Volumes/1T/geofabrik-europe/`。验证：`--validate-only` 33/33 零错误、P2 13/13（预设数断言 22→33，重叠矩阵随 33 城）、exportGuard 9/9、pending 8/8、batch 10/10、collage 6/6、python 管线测试 10/10、tsc 零报错。

**欧洲 5 城完成批次（2026-12-13）**：`scripts/build-europe-feb-cities.py` 已使用五个完整 Geofabrik 包生成布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；PBF 包保留在 `/Volumes/1T/geofabrik-europe/`，五份预设合计约 8.48 MB。实测：布鲁塞尔 1,825,947 bytes / 8,273 条路网 / 398 条等高线；阿姆斯特丹 1,536,813 / 8,467 / 13；科隆 1,454,754 / 7,395 / 355；法兰克福 1,390,714 / 6,490 / 605；慕尼黑 2,156,222 / 7,993 / 2,254。阿姆斯特丹预设窗口内 Copernicus DEM 高程范围实测为 −20.632 至 36.915 m（有效像元 100%）；现有等高线几何高程均为 20 m。仅 13 条是低地平原窗口在 20 m 等高距下只有少数高程带形成可保留线段的真实地形表现，并非 DEM 缺数据。`build-requested-regions.py --validate-only` 验证 38/38，errors=0。

**赫尔辛基 + 瓦加批次（2026-12-13）**：由 `scripts/build-may-faroe-cities.py` 生成并通过校验；赫尔辛基使用平原档（20 m 等高距），瓦加使用山地档（50 m 等高距）。新增两城后共 40 城，`build-requested-regions.py --validate-only` 校验 40/40，errors=0。

**奥克兰 + 汉密尔顿批次（2026-12-14）**：由 `scripts/build-nz-cities.py` 生成并通过校验；两城共用新西兰 Geofabrik 包（407,538,144 字节，断点续传补齐），均使用平原档（20 m 等高距、RDP 0.0003、最短 200 m）。实测：奥克兰 1,356,001 bytes / 6,605 条路网 / 178 条等高线；汉密尔顿 789,748 / 3,529 / 292。南半球 DEM 瓦片为 S37_00_E174_00（奥克兰）与 S38_00_E175_00（汉密尔顿）。新增两城后共 42 城，`build-requested-regions.py --validate-only` 校验 42/42，errors=0。

**德州三城批次（2026-12-14）**：`scripts/build-texas-cities.py` 使用本地完整 Texas Geofabrik 包及 5 张已缓存 Copernicus DEM 瓦片生成休斯顿、奥斯汀、布朗斯维尔；统一用平原档（20 m 等高距、RDP 0.0003、最短 200 m），以较宽等高距和最短线长过滤压低低地窗口的碎线密度。实测：休斯顿 1,992,712 bytes / 9,132 条路网 / 981 条等高线；奥斯汀 1,421,840 / 6,664 / 335；布朗斯维尔 457,570 / 2,377 / 4。裁剪 DEM 高程与有效像元核查：休斯顿 −0.34–65.11 m、100%（形成 20/40/60 m 三层）；奥斯汀 118–320.54 m、100%；布朗斯维尔 −2.29–29.02 m、93.92%。布朗斯维尔低平，在 20 m 等高距下仅局部达到最短线长要求；休斯顿高程仅到 65.11 m，981 条是三层等高线经最短线长筛选后留下的线段数，并非缺失或伪造高程。新增后 45 城，数据文件合计 48,781,080 字节；全量校验 45/45，errors=0。

**洛杉矶 + 奥兰多批次（2026-12-14）**：由 `scripts/build-la-orlando-cities.py` 生成并通过校验；加州包 1,340,442,891 字节、佛州包 663,729,040 字节，均与服务器 Content-Length 精确一致（加州分段并行下载后拼接，osmium fileinfo 校验通过）。洛杉矶用丘陵档（50 m 等高距、RDP 0.0003、最短 200 m），奥兰多用平原档（20 m）。实测：洛杉矶 2,194,416 bytes / 11,038 条路网 / 203 条等高线，裁剪 DEM 高程 28.85–492.63 m、有效像元 100%；奥兰多 1,275,528 / 6,461 / 257，DEM 高程 14.03–54.03 m、100%。新增后 47 城，数据文件合计 52,251,024 字节；全量校验 47/47，errors=0。待办剩迈阿密与可可海滩（同佛州包）。

**迈阿密 + 可可海滩批次（2026-12-14，待办清零）**：由 `scripts/build-miami-cocoa-cities.py` 生成并通过校验；复用佛州 Geofabrik 包（663,729,040 字节），DEM 瓦片 N25_00_W081_00（迈阿密）与 N28_00_W081_00（可可海滩）。两城极平，裁剪 DEM 高程迈阿密 −11.67–33.83 m、可可海滩 −6.33–20.80 m，有效像元均 100%；20 m 等高距下可可海滩等高线为 0、迈阿密仅 11 条，故改用海岸平原档（10 m 等高距、RDP 0.0003、最短 200 m）。实测：迈阿密 1,516,388 bytes / 7,583 条路网 / 305 条等高线（10/20 m 两层）；可可海滩 211,166 / 1,086 / 16（仅 10 m 一层，低平海岸真实地形表现，非缺数据）。新增后 49 城，数据文件合计 53,978,578 字节；全量校验 49/49，errors=0。预设待办清单清零。

**预设搜索与收藏（2026-12-14 串行第十六轮第 6 批）**：49 城预设选择区新增搜索框与收藏置顶。纯逻辑 `lib/mapPhoto/presetSearch.js`：搜索匹配中文城名/英文名/中文国名（`COUNTRY_CN` 补齐 24 国，如「新西兰」4 城、「意大利」6 城、「美国」8 城）/洲（中英文）/地标，多词 AND（如「欧洲 巴黎」），大小写与变音符号不敏感（vagar 找 Vágar）；收藏存 AsyncStorage 本地（`wandernote-map-photo-favorite-presets-v1`，最新收藏在前，坏数据/未知 id 容错丢弃），收藏区置顶且从原洲分组移走不重复出现；洲分组带计数（亚洲 7 / 欧洲 20 / 北美洲 8 / 南美洲 1 / 非洲 8 / 大洋洲 5），`buildPresetSections` 带 `reconciles` 不变量（显示数 = 命中数、每城恰出现一次，空搜显示 0/49 并明说无匹配）。验证：新增 `scripts/mapPhotoPresetSearchTests.mjs` 7/7（对真实 49 城注册表字段断言计数与搜索结果）、既有 mapPhoto 测试全套 67/67、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，搜索/收藏交互由纯逻辑测试覆盖，真机点验待近完成版）。

**地图照片作品集（2026-12-14 串行第十七轮第 6 批）**：导出区之后新增第 8 节「作品集」——列 App 本地 `wandernote-map-photo/` 里已导出的作品（PNG/PDF/SVG/HTML，含批量 PNG 的 -NN 后缀），最新在前，PNG 带缩略图，每件可走系统分享表再次分享、或删除（确认框明说只删本地这份、相册副本不受影响）；汇总行报总件数、各类型件数与合计大小，大小未知件数单列不冒充；显示上限 60 件、汇总始终按全部计数并明说截断。导出结束（单张/批量/PDF/SVG）自动刷新，也可手动刷新；PDF 导出顺带复制一份进作品集目录（Print 临时文件不再是唯一副本，复制失败仍报临时路径）。纯逻辑 `lib/mapPhoto/portfolio.js`（classifyExportName 只认 map-photo-* 作品、同目录的 map-requests-export.json 不算作品、parseExportStamp、buildPortfolio 排序/分类合计/reconciles 不变量、未知大小披露）。验证：新增 `scripts/mapPhotoPortfolioTests.mjs` 8/8、mapPhoto 测试全套 82/82、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，列表/分享/删除交互由纯逻辑测试覆盖，真机点验待近完成版）。

**标题字体与字重选项（2026-12-14 串行第十八轮第 6 批）**：标题区新增字体 chips（经典衬线 Georgia / 时尚 Didot / 书卷 Baskerville / 现代无衬 Avenir Next / 打字机 Courier New，全为系统字体、不打包字体文件、不联网）与字重 chips（细 300 / 常规 400 / 半粗 600 / 粗 800），带即时样张行（当前城市名 + Aa 123，所选字体字重渲染）。三套版式（经典 / 杂志 / 极简数据，含全部变体）都生效：城市名、大数字、数据格值用所选字重，副标题、坐标、数据行同字体；地图上的山峰 / 水域 / 红点标注保持原字体。纯逻辑 `lib/mapPhoto/titleFont.js` 一处定义（RN fontFamily + CSS font-family 栈 + 字重值 + 宽度系数），预览、独立 SVG、HTML/PDF 同读一份，PNG 为预览截图天然一致；缺省与未知 id 回落 Georgia 半粗，旧状态渲染与原来逐字一致。宽字体（打字机等宽 1.25 倍、现代无衬 1.08 倍）标题避让区与 glyph 盒按宽度系数放宽，标注与红点不压标题；窄字体不缩区（安全侧）。验证：新增 `scripts/mapPhotoTitleFontTests.mjs` 8/8（选项/缺省/未知回落/宽度系数 + 预览与导出同源守卫）、mapPhoto 测试全套 90/90（P2 与 halo 测试拷贝清单补 titleFont 模块）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，字体切换交互由纯逻辑与源码守卫覆盖，真机点验待近完成版；Didot/Baskerville 在真机与 PDF 里的实际字形待真机看）。

**地图配色主题（2026-12-14 串行第十九轮第 6 批）**：风格 chips 下新增「配色主题」一行（原配色 / 暖阳 / 海蓝 / 森绿 / 玫瑰 / 黑白，chips 带三色色块）。配色主题只是调色板（底色 / 文字色 / 线条色），与地图风格（线宽疏密、显示种类、等高线开关）和标题风格（版式与字体字重）是三个独立维度，互不影响；标题文字颜色随主题走（此前随风格走），版式与字体不变。纯逻辑 `lib/mapPhoto/colorTheme.js` 一处定义，预览与导出同走 `resolveThemedStyle`（exporter 五处统一解析），PNG 为预览截图天然一致；缺省与未知 id 回落原配色、返回风格原对象，旧状态渲染与原来逐字一致。透明底风格（网格线稿 / 地形等高线）在任何主题下保持透明、照片天空透出，只换线条与文字颜色；实色风格换主题底色。验证：新增 `scripts/mapPhotoColorThemeTests.mjs` 7/7（选项/回落/透明底规则/风格维度不动/幂等解析 + 预览与导出同源守卫）、mapPhoto 测试全套 97/97（P2 与 halo 测试拷贝清单补 colorTheme 模块、标题字体守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，主题切换交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**自定义地点标注（2026-12-14 串行第二十轮第 6 批）**：文字节下新增「自定义标注」——输入标题后点「点地图添加」再点一下预览地图放下（放置那一下不移动红点，顶部提示行明说正在放置），或「添加到红点处」直接落在红点位置；列表里每条可改名（先输入新标题再点改名）、删除，也可一键清空。最多 12 个，标题最多 24 字（超长截断并明说），空标题/已满/坏位置都有明确提示不静默失败。标注画成黄点 + 粗体标题，靠右缘时标题自动翻到点左侧不溢出。纯逻辑 `lib/mapPhoto/annotations.js`（相对位置 relX/relY 0..1 存储、归一容错、增删改名、共享像素布局 `annotationLayout` 带相机下移量），预览、独立 SVG、HTML/PDF 同读一份布局，PNG 为预览截图天然一致，导出标题做 XML 转义。诚实边界（界面与代码注释一致）：标注按地图相对位置放、不是经纬度，换城市或下载别的地区后停在同一相对位置、不跟随真实地点，换图后需核对。验证：新增 `scripts/mapPhotoAnnotationTests.mjs` 8/8、mapPhoto 测试全套 105/105（P2 与 halo 测试拷贝清单补 annotations 模块、标题字体守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，放置/增删交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**路线轨迹叠加（2026-12-14 串行第二十一轮第 5 批）**：标注区下新增「路线轨迹」——手绘：点「手绘路线」后在预览地图上点按/拖动加点连成线（绿点为起点、路线色点为终点，拖动自动按最小步长抽稀，放置时不移动红点，全幅背景模式下明说先切回经典拼贴），可撤销一点、清空、换 5 种路线颜色；导入：粘贴 GPX 文本（trkpt/rtept/wpt）、GeoJSON LineString/MultiLineString（Feature/FeatureCollection 亦可）或每行「纬度,经度」文本（无文件选择器依赖，粘贴即导入），无效记录计数跳过、超 500 点均匀抽稀保留首尾与形状并明说。纯逻辑 `lib/mapPhoto/route.js`（归一容错、手绘加点/撤销、三格式解析、haversine 轨迹长、共享像素布局 `routeLayout` 带相机下移量），预览、独立 SVG、HTML/PDF 同读一份布局，PNG 为预览截图天然一致。坐标口径诚实标注（界面与代码注释一致）：手绘按地图相对位置放、不是经纬度，换城市或下载别的地区后停在同一相对位置、不跟随真实地点；导入按 WGS-84 经纬度经当前地图 bbox 投影、跟随真实地点并报轨迹公里数，国内高德/腾讯 GCJ-02 不自动纠偏、会偏几百米须先转换；导入点超出当前地图范围的个数单独披露（线画到边缘外被裁）；手绘与导入不能混在一条线里，手绘会替换导入并明说。验证：新增 `scripts/mapPhotoRouteTests.mjs` 8/8、mapPhoto 测试全套 113/113（P2 与 halo 测试拷贝清单补 route 模块、标注与标题字体守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，手绘/导入交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**边框/留白选项（2026-12-14 串行第二十二轮第 5 批）**：风格节配色主题下新增「边框留白」一行 chips（无边框 / 细白线 / 细黑线 / 双白线 / 白色留白 / 黑色留白 / 拍立得，chips 带色块）。细线是内缩描边（双白线外细内粗两道），白色/黑色留白是四边 20px 实色带加内缘细线，拍立得三边 16px、底边 54px 宽白带；几何按 360px 参考宽定义、随画布宽缩放，4K PNG 抓取比例不变。纯逻辑 `lib/mapPhoto/frame.js` 一处定义（`frameGeometry` bands+lines、`frameSvg`、`frameHtml`），预览以绝对定位 View 叠在整幅画面最上层，PNG 为预览截图天然一致，HTML/PDF 同几何围整幅，独立 SVG 只有地图画布、边框围地图区；缺省与未知 id 回落无边框，旧状态渲染与原来逐字一致。与地图风格、配色主题、标题版式/字体互不影响。诚实边界（界面与代码注释一致）：留白带是盖在画面上的覆盖层，会盖住画面最外一圈，不缩小重排照片与地图，选之前先看预览边缘。验证：新增 `scripts/mapPhotoFrameTests.mjs` 9/9（选项/回落/细线与双线几何/留白带面积对账/拍立得不对称/退化尺寸/SVG 与 HTML 同几何 + 预览与导出同源守卫）、mapPhoto 测试全套 122/122（P2 与 halo 测试拷贝清单补 frame 模块、标注与标题字体守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，边框切换交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**署名水印（2026-12-14 串行第二十三轮第 5 批）**：风格节边框留白下新增「署名水印」：一行自己打的署名（最多 40 字，留空不显示）+ 四角位置（右下/左下/右上/左上）+ 浅色/深色字。纯逻辑 `lib/mapPhoto/watermark.js` 一处定义（`normalizeWatermarkText` 去控制字符/合并空白/按码点截断、`watermarkLayout` 360px 参考宽缩放、长署名按估算字宽缩字号成一行并报 `fits`、`watermarkSvg`/`watermarkHtml` 同布局且用户文字一律转义），预览以绝对定位 Text 叠在整幅画面最上层，PNG 为预览截图天然一致，HTML/PDF 同布局落整幅一角（内嵌地图 SVG 关掉署名防双画），独立 SVG 只有地图画布、署名落地图区同一角；空文字与旧状态渲染与原来逐字一致。诚实边界（界面与代码注释一致）：这是明着印在图上的文字、不是隐藏防伪水印，裁掉边角就没了；文字盖在画面上不缩小重排，字宽是估算值、不同渲染器差几 px 由边角留白吸收。验证：新增 `scripts/mapPhotoWatermarkTests.mjs` 11/11（选项/回落/文字规范化与截断/四角几何/缩放/字宽对账/长署名缩字/退化尺寸/SVG 与 HTML 同布局转义 + 预览导出同源守卫）、mapPhoto 测试全套 133/133（P2 与 halo 测试拷贝清单补 watermark 模块、标注守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常（idb 点按已知损坏进不了地图照片页，署名输入与切换交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**比例尺与指北针全导出（2026-12-14 串行第二十四轮第 5 批）**：此前比例尺只有预览有，独立 SVG 与 HTML/PDF 导出收到 scaleKm/scalePx 却没画，分享出去的图丢了唯一的距离参照。本批纯逻辑 `lib/mapPhoto/scaleBar.js` 一处定义（`scaleBarLayout` 按 bbox 经度跨度与中心纬度换算、取 1/2/5/10/20 km 整数档、两段半格对账 `reconciles`、无效 bbox/纬度/画布直接不画不编造，旧预览无 bbox 时写死的 5km/100px 假比例尺已删），风格节署名水印下新增「比例尺」显示/隐藏开关（默认显示），预览、PNG、独立 SVG、HTML/PDF 同一份几何（内嵌 SVG 关掉比例尺防双画，HTML 叠加层画），指北针 N 箭头随比例尺一起（本图北向朝上）。诚实边界（界面与代码注释一致）：这是海报距离提示、不是测绘量测，离中心纬度越远 Mercator 比例偏差越大，地图范围未定时不显示。验证：新增 `scripts/mapPhotoScaleBarTests.mjs` 7/7（选项/回落、与 projection 对账、几何落位、隐藏与无效输入不画、纬度修正、SVG 与 HTML 同布局、预览导出同源守卫）、mapPhoto 测试全套 140/140（P2 与 halo 拷贝清单及 import 改写补 scaleBar、标注守卫字符串更新）、tsc 零报错；模拟器 Release 构建成功、安装启动正常、用完已关（idb 点按已知损坏进不了地图照片页，开关切换交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**经纬网格（2026-12-15 串行第二十五轮第 5 批）**：风格节比例尺下新增「经纬网格」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后地图上叠一层经典图集式坐标网格，竖线整数经度、横线整数纬度，边缘标 106.5°E / 29.5°N，间隔按地图跨度自动取 0.01°–5° 整数档（约四格一跨）。纯逻辑 `lib/mapPhoto/graticule.js` 一处定义（`graticuleLayout` 用与线稿同一 Web-Mercator 投影 `project` 算线位、含预览相机下移 `mapOffsetY` 使纬线与道路对齐，`reconciles` 对账：线值皆为间隔整数倍、经线像素等距、线位与投影复算一致；无效 bbox/画布或范围内无整数经纬线时直接不画不编造），预览在 SVG 线稿之上、标签与红点之下绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：这是海报坐标提示、不是测绘网格，坐标只跟地图范围一样准。验证：新增 `scripts/mapPhotoGraticuleTests.mjs` 9/9（选项/默认关、间隔档位、标签半球与小数位、与投影对账、相机下移对齐与移出画布丢弃、无效输入不画、南/西半球、SVG 线与标签齐全、预览导出同源守卫）、mapPhoto 测试全套 149/149（P2 与 halo 拷贝清单补 graticule）、tsc 零报错；模拟器 Release 构建与启动见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**距离圈（2026-12-15 串行第二十六轮第 5 批）**：风格节经纬网格下新增「距离圈」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后以红点为圆心画三圈等距虚线椭圆，间隔按地图跨度自动取 0.5–50 km 整数档（首圈约画幅宽 1/6），圈顶标 5 km / 10 km / 15 km 这样的距离。纯逻辑 `lib/mapPhoto/rangeRings.js` 一处定义（横竖 km/px 分别按经度跨度与 Mercator 纬度跨度在中心纬度换算，画幅拉伸时圈为椭圆是真实形状；`reconciles` 对账：半径×对应轴 km/px 回到标注 km、圈距为间隔整数倍；圈顶标签落画外只藏标签不挪位；无效 bbox/纬度/红点/画布直接不画不编造），预览在 SVG 线稿之上、标签与红点之下绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：这是海报距离提示、不是测绘量距，离中心纬度越远比例越有偏差。验证：新增 `scripts/mapPhotoRangeRingsTests.mjs` 8/8（选项/默认关、间隔档位、双轴半径对账、标签落画外丢弃、无效输入不画、南半球与放大窗口、SVG 椭圆与可见标签齐全、预览导出同源守卫）、mapPhoto 测试全套 157/157（P2 与 halo 拷贝清单补 rangeRings）、tsc 零报错；模拟器 Release 构建与启动见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**方位罗盘（2026-12-15 串行第二十七轮第 5 批）**：风格节距离圈下新增「方位罗盘」显示/隐藏开关（默认隐藏，不改变现有画面，比例尺旁的 N 箭头仍是平常的指北提示）：打开后地图右上角画一个图集式八方位罗盘，N / E / S / W 主方位刻度较长、标签较大，NE / SE / SW / NW 间方位刻度较短，北向为实心箭头。纯逻辑 `lib/mapPhoto/compass.js` 一处定义（八方位自北顺时针每 45° 一点，`reconciles` 对账：角度为 45° 整数倍、对侧刻度与标签关于圆心对称、标签皆在同一标签圆上、北箭头尖触外圈；画布小于 180×140 直接不画不编造），预览在地图 SVG 内绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：地图本来北向朝上，罗盘只是读图认方向的参照、不是实测朝向、不含磁偏角；它在右上角可能与右侧标题重叠，不静默挪位，介意就关。验证：新增 `scripts/mapPhotoCompassTests.mjs` 8/8（选项/默认关、八方位顺序与向量、对账、右上角落位、等比缩放、小画布不画、SVG 刻度标签齐全、预览导出同源守卫）、mapPhoto 测试全套 165/165（P2 与 halo 拷贝清单补 compass）、tsc 零报错、模拟器 Release 构建成功并启动正常、用完已关（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**中心十字（2026-12-15 串行第二十八轮第 5 批）**：风格节方位罗盘下新增「中心十字」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后地图正中心画虚线十字加小圆环，旁边标中心坐标（如 29.5650°N 106.5500°E）。纯逻辑 `lib/mapPhoto/crosshair.js` 一处定义（坐标为同一 Web-Mercator 投影下中心像素的 `unproject` 反算、经度即 bbox 中点，`reconciles` 对账：十字过画布正中心、线段在圆环外留空、坐标反投影回中心像素；无效 bbox/画布小于 160×120 直接不画不编造；标签靠右边缘时翻到左侧），预览在地图 SVG 内绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：标的是地图范围正中心的坐标、不是拍照位置（拍照位置看红点），只跟地图范围一样准、不是测绘点位。验证：新增 `scripts/mapPhotoCrosshairTests.mjs` 7/7（选项/默认关、中心几何与反投影对账、半球格式、等比缩放、无效输入不画、SVG 线段圆环标签齐全、预览导出同源守卫）、mapPhoto 测试全套 172/172（P2 与 halo 拷贝清单补 crosshair）、tsc 零报错；模拟器构建与启动见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**四角坐标（2026-12-15 串行第二十九轮第 5 批）**：风格节中心十字下新增「四角坐标」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后地图四角各标该角经纬度（如左上 29.6800°N 106.4000°E）并带 L 形小角标，一眼知道海报覆盖哪一片。纯逻辑 `lib/mapPhoto/cornerCoords.js` 一处定义（四标签即 bbox 四角本身，`reconciles` 对账：四角与 bbox 逐一相等、角标长度一致、标签估算框全在画布内；无效 bbox/画布小于 220×160 直接不画不编造、不截断文字），预览在地图 SVG 内绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：标的是地图范围四角、不是拍照位置（拍照位置看红点），只跟地图范围一样准、不是测绘点位。验证：新增 `scripts/mapPhotoCornerCoordsTests.mjs` 7/7（选项/默认关、四角对账、半球格式、等比缩放、无效输入不画、SVG 角标标签齐全、预览导出同源守卫）、mapPhoto 测试全套 179/179（P2 与 halo 拷贝清单补 cornerCoords）、tsc 与模拟器构建见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**图幅范围条（2026-12-15 串行第三十轮第 5 批）**：风格节四角坐标下新增「图幅范围」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后地图底部居中出现一条小药丸，标出这张图覆盖的地面大小，如「图幅 ≈ 29.0 × 25.4 km · 约 739 km²」。纯逻辑 `lib/mapPhoto/extentStrip.js` 一处定义（宽 = 经度跨度 × 111.32 × cos(中心纬度)，高 = 纬度跨度 × 110.574，面积 = 宽 × 高，`reconciles` 对账：面积与宽高乘积一致、药丸居中且全在画布内、标签含宽高数值；无效 bbox/画布小于 260×140 或标签放不下直接不画不编造、不截断文字；药丸底色按文字色明暗反选，预览与导出共用 `extentPillBg`），预览在地图 SVG 内绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：按经纬度跨度估算的近似值，真实地面不是矩形、墨卡托投影随纬度拉伸，只作读图参照、不是测绘量测。验证：新增 `scripts/mapPhotoExtentStripTests.mjs` 8/8（选项/默认关、重庆 bbox 手算对账、纬度修正、公里格式、无效输入不画、等比缩放、SVG 对比底色、预览导出同源守卫）、mapPhoto 测试全套 187/187（P2 与 halo 拷贝清单补 extentStrip）、tsc 与模拟器构建见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**红点坐标条（2026-12-15 串行第三十一轮第 5 批）**：风格节图幅范围下新增「红点坐标」显示/隐藏开关（默认隐藏，不改变现有画面）：打开后地图顶部居中出现一条小药丸，标出红点（拍照位置）的经纬度、距图幅中心的距离和方位，如「红点 29.6500°N 106.6500°E · 距中心 13.5 km · 东北」；红点在图幅中心约 50 米内时写「图幅中心附近」、不编造方位。纯逻辑 `lib/mapPhoto/pinStrip.js` 一处定义（距离为 haversine 球面近似 R=6371km、方位为初始方位角按八方位取整，`reconciles` 对账：药丸居中且全在画布内、标签含红点坐标与距离方位；红点落在 bbox 外、无效输入、画布小于 300×140 或标签放不下直接不画不编造、不截断文字；药丸底色按文字色明暗反选，预览与导出共用 `pinPillBg`；导出状态新增数值型 `pinLatLng`，旧状态无此字段时不画），预览在地图 SVG 内绘制（PNG 为预览截图），独立 SVG 内嵌同一片段，HTML/PDF 内嵌该 SVG 只出现一次、无单独叠加层防双画。诚实边界（界面与代码注释一致）：距离方位是球面近似与八方位取整，只作读图参照、不是测绘量测。验证：新增 `scripts/mapPhotoPinStripTests.mjs` 9/9（选项/默认关、重庆 bbox 东北红点手算对账、中心附近措辞、正北与方位边界、半球与公里格式、红点出界/无效不画、等比缩放、SVG 对比底色、预览导出同源守卫）、mapPhoto 测试全套 196/196（P2 与 halo 拷贝清单补 pinStrip）、tsc 零报错；模拟器构建见批次报告（idb 点按已知损坏进不了地图照片页，开关交互由纯逻辑与源码守卫覆盖，真机点验待近完成版）。

**线条图例条**：风格节红点坐标开关之后新增显示/隐藏 chips，默认隐藏，不改变现有画面。纯逻辑 `lib/mapPhoto/legendStrip.js` 按当前实际绘制的 `polylines` 统计主干道、次干道、海岸线、等高线和其他，并在地图顶部按设置顺序显示非零类别与总条数；计数对象对五类和、总数及输入数组长度做 `reconciles` 对账。口径是折线段条数，不是道路条数或长度：OSM 路在路口会断段，几何简化后的条数只作图面构成参照。画布小于 300×140、无折线或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线与几何，HTML/PDF 只内嵌该 SVG 一次。

**线条总长条**：风格节线条图例之后新增显示/隐藏 chips，默认隐藏，不改变现有画面。纯逻辑 `lib/mapPhoto/lengthStrip.js` 将当前实际绘制的折线像素点先扣相机平移 mapOffsetY，再按 bbox 和画布尺寸逆 Web Mercator 投影回经纬度，以 R=6371 km 的 haversine 累加相邻有效点长度；地图顶部按设置顺序显示总长及非零类别分项。五类长度与总长做浮点容差 `reconciles` 对账，标签数值逐项核对；分项独立四舍五入后与总长可能相差 1，这是显示口径。无效坐标点跳过并在布局返回值披露 `skippedPoints`，有效点不足两点的线不计长。诚实边界（界面、代码注释一致）：这是按当前实际绘制的简化折线反投影估算的近似总长，不是道路里程实测；几何简化会低估弯曲，图幅外/被裁剪部分不计，样式隐藏的线（如次干道关、非 topo 的等高线）不进统计；只作图面构成参照。画布小于 300×140、bbox 无效、无有效长度或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。


**最长线条条**：风格节线条总长开关之后新增显示/隐藏 chips，默认隐藏，不改变现有画面。纯逻辑 `lib/mapPhoto/longestStrip.js` 复用 `lengthStrip.js` 同一测量函数，逐条比较当前实际绘制的简化折线长度，标出最长一条的近似长度与种类；并列时取先出现的一条。诚实边界（三处一致）：按当前实际绘制的简化折线反投影估算，不是道路里程实测；几何简化会低估弯曲，图幅外/被裁剪部分不计，样式隐藏的线不进统计；只作图面构成参照。无可测折线或长度为零、画布小于 300×140、bbox 无效或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。

**线条密度条**：风格节最长线条开关之后新增显示/隐藏 chips，默认隐藏，不改变现有画面。纯逻辑 `lib/mapPhoto/densityStrip.js` 复用线条总长测量与 bbox 球面近似面积，显示「线条密度 ≈ 数值 km/km²」，几何位于最长线条条下方一档。格式按密度分档：100 及以上取整数，10–100 取 1 位，1–10 取 2 位，0.01–1 取 3 位，小于 0.01 保留至少 4 位并按约 2 位有效数字动态增加小数（极小值用科学计数法），避免正值显示为零。诚实边界：分子是当前实际绘制的简化折线反投影近似总长，几何简化会低估弯曲，图幅外/裁剪部分不计，样式隐藏的线不进统计；分母是 bbox 球面近似面积，真实地面不是矩形且墨卡托投影随纬度拉伸。密度只作图面疏密参照，不是真实路网密度。bbox/面积无效、无可测总长、画布小于 300×140 或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。测试：`scripts/mapPhotoDensityStripTests.mjs`，并纳入 P2 exporter 汇总烟测。


**平均线长条**：风格节线条密度开关之后新增显示/隐藏 chips，默认隐藏，不改变现有画面。纯逻辑 `lib/mapPhoto/averageStrip.js` 复用 `lengthStrip.js` 的当前实际绘制折线反投影测量，以近似总长除以至少含两个有效点的可测折线条数，显示「平均线长 ≈ 数值 km/条 · 条数」；平均值乘条数与总长做浮点容差对账，标签数值与条数逐项核对。数值按量级分档，极小正值增加小数或使用科学计数法，避免显示成零。坏点数在布局 `skippedPoints` 中披露。诚实边界：几何简化会低估弯曲，图幅外/裁剪部分不计，样式隐藏线不进统计，平均值受碎线条数影响，只作图面构成参照，不是真实道路平均长度。有效折线/总长无效、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。测试：`scripts/mapPhotoAverageStripTests.mjs`，并纳入 P2 exporter 汇总烟测。

**中位线长条**：风格节平均线长开关之后新增显示/隐藏 chips，默认隐藏，不挤首屏。纯逻辑 `lib/mapPhoto/medianStrip.js` 对每条折线单独复用 `lengthStrip.js` 的反投影测量，忽略无正长度的不可测折线，将有效长度排序后取中位数（奇数取中间值，偶数取中间两值平均），显示「中位线长 ≈ 数值 km/条 · 条数」；数值按平均线长相同量级分档，极小正值不会显示成零。布局披露坏点数 `skippedPoints` 和不可测折线数 `unmeasurableLines`；中位数与排序后中间位置、有效长度最小/最大值、标签数值和条数，以及药丸居中且位于画布内逐项对账。诚实边界：基于当前实际绘制的简化折线反投影近似，几何简化会低估弯曲，图幅外不计，样式隐藏线不进统计；中位数只作图面构成参照，不是真实道路中位长度，与平均值互补、较少受碎线条拉偏。bbox 无效、无可测线、画布小于 300×140 或标签放不下时整条不画、不截断。按设置顺序堆叠；预览、PNG、PDF、独立 SVG 共用同一折线与几何。测试：`scripts/mapPhotoMedianStripTests.mjs`，并纳入 P2 exporter 汇总烟测。

**线长四分位条**：风格节中位线长 chips 之后新增显示/隐藏选项，默认隐藏，设置节采用 List 懒滚动。纯逻辑 `lib/mapPhoto/quartileStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量，忽略无正长度的不可测折线；排序后按 type-7 线性插值（位置 `p*(n-1)`）计算 Q1、中位、Q3 与 IQR，标签显示「线长四分位 Q1≈X Q3≈Y km · N 条」，数值分档与中位条相同，极小正值不显示成零。布局披露 `skippedPoints`、`unmeasurableLines`、`validLines`、Q1/中位/Q3/IQR 和有效长度范围；四分位顺序、IQR、范围、标签数值与条数，以及药丸居中且在画布内逐项对账，任何不一致都不绘制。诚实边界：简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照，不是真实道路四分位。无可测线、bbox 无效、画布小于 300×140 或整条标签放不下时不画、不截断；按设置顺序堆叠。预览导出同源。测试：`scripts/mapPhotoQuartileStripTests.mjs`，并纳入 P2 exporter 汇总烟测。

**线长标准差条**：风格节线长四分位开关之后新增显示/隐藏 chips，默认隐藏；设置节沿用 List 懒滚动。纯逻辑 `lib/mapPhoto/stddevStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量，只计正长度可测折线，披露 `skippedPoints`、`unmeasurableLines`、`validLines`，未知或不可测长度不计为零。计算均值、总体方差（各长度与均值差平方的平均数，除以 N）、总体标准差 σ 和 CV（标准差 ÷ 均值，无量纲）；单条或全等长时 σ=0、CV=0。标签按量级分档，极小正 σ/CV 不显示为零。均值与总长、方差定义、σ²、CV×均值、有效长度范围、标签数值/条数以及药丸居中且在画布内逐项对账，不一致时不绘制。诚实边界：简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照，不是真实道路标准差。无可测线、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断；按设置顺序堆叠。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoStddevStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长极差条**：风格节在线长标准差开关之后新增显示/隐藏 chips，默认隐藏；设置节沿用 List 懒滚动。纯逻辑 `lib/mapPhoto/rangeStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量，只计正长度可测折线，披露 `skippedPoints`、`unmeasurableLines`、`validLines`，未知或不可测长度不计为零。统计 `minKm`、`maxKm` 与 `rangeKm=maxKm-minKm`；单条或全等长时极差为 0 并正常显示。标签按量级分档，极小正值不显示为零；极差公式、最短/最长与有效折线、标签数值/条数以及药丸居中且在画布内逐项对账，不一致时不绘制。诚实边界：简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照，不是真实道路极差。无可测线、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断；按设置顺序堆叠。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoRangeStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长 P90 条**：风格节线长极差 chips 之后新增显示/隐藏选项，默认隐藏，设置节沿用 List 懒滚动。纯逻辑 `lib/mapPhoto/p90Strip.js` 逐条复用 `lengthStrip.js` 的反投影测量，只计正长度可测折线；未知或不可测长度不计为零，并披露跳过点、不可测线和有效线数。排序后用 type-7 位置 `0.9*(n-1)` 线性插值计算 P90，同时披露 `minKm`、type-7 `medianKm`、`maxKm` 对账；单条或全等长时均为该长度。标签为「线长P90 ≈X km · N 条」，极小正值不会显示成零。P90 公式、`min≤median≤P90≤max`、标签与条数以及药丸居中且全在画布内逐项对账，不一致不绘制。诚实边界：简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；P90 只作图面构成参照，不是真实道路 P90。默认隐藏；无可测线、bbox 无效、画布小于 300×140、标签放不下或药丸超出画布时整条不画、不截断。按设置顺序堆叠；预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoP90StripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长 P10 条（P10）**：接在 P90 条下方，设置节在 P90 开关之后，沿用 List 懒滚动与隐藏默认。`lib/mapPhoto/p10Strip.js` 与预览、SVG/PDF/HTML 导出共用 `p10StripLayout`/`p10StripSvg`，逐条复用 `lengthStrip.js` 测量。只对正长度可测折线排序，以 type-7 位置 `0.1*(n-1)` 线性插值；标签显示 P10、可测条数及不可测条数，未知线不作为 0 参与；零条可测时保留条带并明确显示“无数据”，`p10Km/minKm/medianKm/maxKm` 为 `null`。汇总对象包含 `minKm`、`medianKm`、`p10Km`、`maxKm` 与 `reconciles`，逐项核验 `minKm ≤ p10Km ≤ medianKm ≤ maxKm`。P10 默认关闭，按设置顺序堆叠；反投影近似、可见范围与隐藏线限制和 P90 相同。测试：`scripts/mapPhotoP10StripTests.mjs`，P2 exporter 烟测也覆盖 P10。

**线长 IQR 条**：设置节在 P10 chips 与说明之后新增显示/隐藏选项，沿用 List 懒滚动，默认隐藏；预览条按设置顺序堆叠。`lib/mapPhoto/iqrStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量，只计正长度可测折线，并披露跳过点、不可测折线和有效条数；未知/不可测长度不计为零。排序后按 type-7 位置 `p*(n-1)` 计算 Q1、中位数、Q3，`iqrKm=q3Km-q1Km`，标签显示 IQR 数值、可测条数及不可测数。单条与全等长时 IQR=0 正常显示，极小正值不会显示为零；无可测线时仍显示“无数据”，四个统计值均为 `null`。公式、四分位顺序、最小/最大范围、标签数值/条数/不可测数、药丸居中与画布边界逐项核验，不一致不绘制。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；IQR 只作图面构成参照，不是真实道路 IQR。bbox 无效、画布小于 300×140、标签放不下或药丸超画布时整条不画、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoIqrStripTests.mjs`，并纳入 P2 exporter 烟测。

**线长 MAD 条**：设置节在 IQR chips 与说明之后新增显示/隐藏 chips，默认隐藏并沿用 List 懒滚动；预览条按设置顺序堆叠。`lib/mapPhoto/madStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量，只计正长度可测折线；未知/不可测不计为零，并披露 `skippedPoints`、`unmeasurableLines`、`validLines`。按 type-7 0.5 分位计算线长中位数，再对各线长与该中位数的绝对差取 type-7 中位数得到 MAD，同时披露 `minKm`/`maxKm`。单条或全等长 MAD=0 正常显示，极小正值不显示为零；无可测线显示“无数据”，`medianKm`/`madKm`/`minKm`/`maxKm` 均为 `null`。逐项核验 MAD 公式、最小值≤中位数≤最大值、MAD 非负、标签数值与可测/不可测数、药丸居中且完全处于画布内，不一致不绘制。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；MAD 只作图面构成参照，不是真实道路 MAD。未知长度不计为零，无数据可见；bbox 无效、画布小于 300×140、标签整条放不下或超画布时不画、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoMadStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长 10% 截尾平均条**：设置节在 MAD chips 与说明之后新增显示/隐藏 chips，默认隐藏并沿用 List 懒滚动；预览条按设置顺序堆叠。`lib/mapPhoto/trimmedMeanStrip.js` 逐条复用 `lengthStrip.js` 测量，只计正长度可测折线；排序后每端各截去 `floor(0.1*n)` 条，对保留长度取算术平均。`n<10` 时两端截尾均为 0，结果等于普通平均，并在标签披露截尾与保留条数。未知/不可测长度不计为零，分别披露不可测线数和跳过点数；无可测线仍显示“无数据”，数值字段为 `null`。布局自检重算截尾平均、保留条数、均值范围、标签数值及可测/不可测/截尾数，并校验药丸居中且全在画布内；任一不一致不绘制。极小正值不会显示成零。简化折线反投影会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照。bbox 无效、画布小于 300×140、标签放不下或药丸越界时整条不画、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoTrimmedMeanStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**最短线条条**：设置节接在截尾平均之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/shortestStrip.js` 逐条复用 `lengthStrip.js` 测量，只比较正长度可测线；零长、未知或不可测线不当作 0，且披露不可测条数；并列保留输入中先出现的一条。无可测线显示“无数据”，数值字段为 `null`；极小正值使用更高精度或科学计数法，避免显示成零。布局校验最短值为正且不大于总长、标签数值和种类、药丸居中及画布边界；bbox 无效、画布小于 300×140 或标签放不下时不绘制、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoShortestStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长几何平均条**：设置节接在最短线条之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/geometricMeanStrip.js` 逐条复用 `lengthStrip.js` 反投影测量，只纳入正长度可测折线，按 `exp(平均 ln 长度)` 计算；零长度、未知或不可测长度不计为零，并披露不可测条数与可测条数。无可测线显示“无数据”，几何平均、最小值和最大值均为 `null`；极小正值使用更高精度或科学计数法，避免显示成零。布局逐项重算几何平均公式、检查最小值≤几何平均≤最大值、标签数值和条数，并校验药丸居中且完全位于画布内；不一致时不绘制。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoGeometricMeanStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` exporter 烟测。

**线长调和平均条**：设置节接在线长几何平均之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/harmonicMeanStrip.js` 对每条折线单独复用 `lengthStrip.js` 反投影测量，只计正长度可测折线，按 `n/Σ(1/长度)` 计算，并披露不可测折线条数；未知或不可测长度不作为零参与。无可测线时显示“无数据”，统计值为 `null`；极小正值使用足够精度或科学计数法，避免显示成零。布局逐项复算调和平均公式，按浮点容差检查调和≤几何≤算术及有效长度范围、标签数值/条数、药丸居中和画布边界；任一不一致不绘制。bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoHarmonicMeanStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` 与 ClassicHalo exporter 注册测试。

**线长均方根条（RMS）**：设置节接在调和平均之后，默认隐藏；按设置顺序堆叠，使用 List 懒滚动，不挤占首屏。`lib/mapPhoto/rmsStrip.js` 逐条复用 `lengthStrip.js` 反投影测量，只计正长度可测折线，按 `RMS=√(平均(长度²))` 计算，并先除以最大长度再平方以避免溢出；未知/不可测长度不计为零，同时披露 `unmeasurableLines`、`skippedPoints`、`validLines`。无可测线显示“无数据”，`rmsKm`/`minKm`/`maxKm` 为 `null`；极小正值以足够精度或科学计数法显示，避免归零。布局逐项复算公式并以浮点容差核对算术平均≤RMS≤最大值、标签数值与条数、药丸居中且全在画布内；不一致不绘制。诚实边界：简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计，只作图面构成参照。bbox 无效、画布小于 300×140 或标签放不下整条时不画、不截断。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoRmsStripTests.mjs`，并纳入 `scripts/mapPhotoP2Tests.mjs` 与 ClassicHalo exporter 注册测试。

**线长反调和平均条**：设置节接在 10% Winsorized 平均条之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/contraharmonicMeanStrip.js` 逐条复用 `lengthStrip.js` 反投影测量，只计正长度可测折线，按 `Σ(长度²)/Σ长度` 计算，长线权重更高；先按最大长度归一化再平方和求和，避免溢出。与调和/几何/算术平均及均方根互补。未知/不可测长度不计为零，标签披露可测/不可测/跳点数；无可测线显示“无数据”且统计值为 `null`，极小正值以科学计数法显示。布局逐项复算公式、算术平均≤反调和平均≤最大值、标签及药丸几何，不一致不绘制。简化折线反投影会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。预览与 SVG/PDF/HTML 导出同源；已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoContraharmonicMeanStripTests.mjs`。

**线长基尼系数条（Gini coefficient）**：设置节接在线长均方根之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/giniStrip.js` 逐条复用 `lengthStrip.js` 反投影测量，只计正长度可测折线；长度升序为 `x₁…xₙ` 后按 `G=(2·Σ(i·xᵢ))/(n·Σx)−(n+1)/n` 计算，`i` 从 1 起。单条和全等长线为 0，理论域为 `[0,(n−1)/n]`；未知/不可测不计为零，标签披露可测线、不可测线与跳点数。无可测线显示“无数据”，`gini` 为 `null`；极小正值使用科学计数法，避免归零。布局逐项复算公式及取值域、标签计数和药丸几何，任一不一致不绘制。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoGiniStripTests.mjs`，并纳入 P2 与 ClassicHalo exporter 测试。


**线长变异系数条（CV）**：设置节接在线长基尼系数之后新增显示/隐藏选项，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/cvStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，只纳入正长度可测折线；CV=总体标准差/算术平均（无量纲），总体方差以 N 为分母。先除以最大线长再算均值与总体方差，避免中间平方或求和溢出，CV 对尺度不敏感。未知/不可测线不计为零，披露可测/不可测线数与跳点数；无可测线时显示无数据且 `cv`/`meanKm`/`stddevKm` 为 `null`，单条或全等长 CV=0，极小正值使用科学计数法。布局逐项复算公式、CV≥0、标签数值和条数，并核验药丸几何与画布边界；任一不一致不绘制。简化折线反投影会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoCvStripTests.mjs`，并纳入 P2 与 ClassicHalo exporter 注册测试。

**线长偏度条（skewness）**：设置节接在 CV 条之后新增显示/隐藏选项，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/skewnessStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，只计正长度可测折线；总体矩偏度 `g=m3/m2^(3/2)`，中心矩按 n 归一。先按最大线长缩放再计算，避免溢出且偏度对尺度不变。未知/不可测线不计为零，并披露可测线、不可测线及跳点数。无可测线、仅一条或全部等长（`m2=0`）时偏度为 `null`，标签明确写无数据/不可定义，绝不把未定义显示为 0；正值为右偏、负值为左偏，`|g|<0.1` 为近对称，极小/极大数值使用科学计数法。布局逐项重算公式、核对缩放结果、标签和药丸几何；不一致不绘制。简化折线反投影会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoSkewnessStripTests.mjs`，并纳入 P2 与 ClassicHalo exporter 注册测试。

**线长超额峰度条（kurtosis）**：设置节紧接偏度条，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/kurtosisStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，只计正长度可测折线；总体矩超额峰度 `κ=m4/m2²−3`，中心矩按 n 归一。先按最大长度归一化防溢出，峰度不随尺度改变。未知/不可测线不计为零，标签披露可测/不可测/跳点数。`n<2` 或 `m2≤1e-24`（含等长浮点噪声）时 `κ=null`，显示无数据/不可定义，绝不显示为 0；`κ>0.5` 为尖峰，`κ<−0.5` 为平坦，其间近正态；极小/极大值带符号科学计数显示。逐项复算公式、m2/m4、半尺度不变性、标签和药丸几何，不一致不绘制；标签过长时精简，仍超出 360u 则不绘制。预览与 SVG/PDF/HTML 同源，已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoKurtosisStripTests.mjs`。


**线长中列数条（midhinge）**：设置节接在线长反调和平均条之后，默认隐藏，按设置顺序堆叠。`lib/mapPhoto/midhingeStrip.js` 逐条复用 `lengthStrip.js` 反投影测量，只计正长度可测折线；Q1/Q3 使用 type-7 线性插值，中列数为 `(Q1+Q3)/2`，与四分位、IQR、三均值同口径。未知或不可测长度不计为零，标签披露可测/不可测/跳点数；无可测线时 Q1、Q3 和中列数均为 `null` 并显示无数据，单条线 Q1=Q3=中列数=该长度。极小正值使用科学计数法。布局逐项复算分位数、中列数、`Q1≤midhinge≤Q3`、标签和药丸几何，不一致不绘制。简化折线反投影近似会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。预览与 SVG/PDF/HTML 导出同源；已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoMidhingeStripTests.mjs`。

**线长四分位离散系数条（QCD）**：设置节接在线长中列数条之后，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/quartileDispersionStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，只计正长度可测折线；Q1/Q3 使用 `quartileStrip` 的 type-7 线性插值，QCD=`(Q3−Q1)/(Q3+Q1)`，是稳健的无量纲相对离散度，与 CV、基尼系数和 IQR 互补，范围 `0≤QCD<1`。未知/不可测长度不计为零，标签披露可测/不可测/跳点数；无可测线时 q1/q3/qcd 均为 `null` 并显示无数据，单条及全等长 QCD=0，极小正值以百分比精度显示。布局逐项复算分位数、QCD 公式和范围、`Q1≤Q3`、标签与药丸几何，不一致不绘制；紧凑标签仍无法容纳时整条不绘制。简化折线反投影可能低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。预览与 SVG/PDF/HTML 导出同源；已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoQuartileDispersionStripTests.mjs`。

**线长四分位偏度条（Bowley skewness）**：设置节紧接 QCD 条，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/bowleySkewnessStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，Q1/中位数/Q3 使用 `quartileStrip` 的 type-7 线性插值，B=`(Q3+Q1−2×median)/(Q3−Q1)`，作为稳健有界偏度与矩偏度互补，范围 `[-1,1]`。只计正长度可测折线，未知/不可测长度不计为零，标签披露可测/不可测/跳点数。无可测线时 Q1/中位数/Q3/B 全为 `null`；IQR=0 时分位数照常报告、B 为 `null`，两种情况均显示无数据。正负值带符号，极小非零值以科学计数法呈现，零显示 `B=0`。布局逐项复算分位数、范围、Bowley 方程、标签与药丸几何，不一致不绘制。预览与 SVG/PDF/HTML 导出同源；已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoBowleySkewnessStripTests.mjs`。


**线长中程条（midrange）**：设置节紧接四分位偏度条，默认隐藏；按设置顺序堆叠。`lib/mapPhoto/midrangeStrip.js` 逐条复用 `lengthStrip.measureLineLengths`，只计正长度可测折线；中程定义为 `min+(max-min)/2`，与中列数、三均值和极差互补。未知/不可测长度不计为零，标签披露可测/不可测/跳点数。无可测线时 min/max/midrange 全为 `null` 并显示无数据；单条或全等长时三者均等于该长度。极小正值以科学计数法显示，不归零。布局逐项复算 min/max/公式、min≤midrange≤max、标签与药丸几何，不一致不绘制。预览与 SVG/PDF/HTML 导出同源；已注册 exporter、P2 与 ClassicHalo。测试：`scripts/mapPhotoMidrangeStripTests.mjs`。


## 线长平均绝对偏差条

`meanAbsoluteDeviationStrip.js` 逐条复用 `lengthStrip` 的反投影测量，计算正长度可测折线到算术平均的平均绝对距离 AAD。默认隐藏；无可测线统计值为 null，标签披露可测、不可测和跳点数。预览与 SVG、PDF、HTML 导出共用同一布局，按设置顺序堆叠。

**线长 Pearson 第二偏度条（Pearson median skewness）**：`pearsonSkewnessStrip.js` 对线长数组聚合，按 `S=3×(均值−中位数)/总体标准差σ` 计算，偶数条线的中位数取中间两值平均，与 `medianStrip` 一致。只计有限正长度；未知值和无效值分别计数，且可测、未知、无效之和必须等于总条数。有效样本不足两条或 `σ=0` 时结果为 `null` 并披露原因，不用 0 代替；有效系数满足 `|S|≤3`。它不同于三阶中心矩偏度 `g=m3/σ³`，也不同于使用四分位数的 Bowley 偏度 `B=(Q3+Q1−2×median)/(Q3−Q1)`。默认关闭，设置节接在平均绝对偏差条后；预览与 SVG/PDF/HTML 导出共用同一布局，按设置顺序堆叠。测试：`scripts/mapPhotoPearsonSkewnessStripTests.mjs`。

**线长四分位均值（Interquartile Mean, IQM）条**：`interquartileMeanStrip.js` 逐条复用 `lengthStrip.js` 的反投影测量；缺失点数据记未知，点数据存在但无效或所得长度非正记无效，有效+未知+无效必须等于输入总条数。有效正长度升序后，两端各去掉 `floor(n/4)` 条，对保留线长取算术平均；取整是对每一端独立向下取整，因此 `n=4…7` 每端去1条。`n<4` 时不修剪也不返回普通平均：IQM 为 `null`，标签披露有效样本不足，避免把未修剪平均伪装成四分位均值。先以保留最大值缩放，再用增量平均并还原，降低求和溢出风险；任何非有限结果均显示无数据，不显示伪造的0。它不同于 `trimmedMeanStrip` 的每端 `floor(0.1n)`（10%）截尾平均；不同于 `trimeanStrip` 的 `(Q1+2×中位数+Q3)/4` 分位加权均值；不同于 `midhingeStrip` 的 `(Q1+Q3)/2`；不同于 `medianStrip` 的排序中间值；也不同于 `winsorizedMeanStrip`，后者用边界值替换尾部观测而不删除。默认关闭，设置接在 Pearson 第二偏度后，按设置顺序堆叠；预览布局与 SVG/PDF/HTML 导出调用同一聚合函数。诚实边界：统计只覆盖当前绘制的简化折线反投影长度，弯曲可能低估，图幅外和隐藏线不计，不等于真实道路里程 IQM；无效 bbox、过小画布或标签放不下时不绘制。测试：`scripts/mapPhotoInterquartileMeanStripTests.mjs`，并纳入 P2 exporter 测试。

## 线长三次均值条

**线长三次均值（广义均值 p=3）**：`cubicMeanStrip.js` 对每条有效线长 `x` 按 `M₃=(Σx³/n)^(1/3)` 计算。它属于广义均值 p=3；RMS 是 p=2（平方后求均方根），算术均值是 p=1，因此正样本满足算术均值≤RMS≤M₃≤最大值，长线对 M₃ 的影响更大。先按最大线长缩放再立方，降低溢出风险；未知长度、无效/非正长度分开计数，且有效+未知+无效必须与总条数相等。无有效样本时值为 `null` 并说明原因，不以 0 代替。默认关闭，设置接在四分位均值条之后，按设置顺序堆叠；预览与 SVG/PDF/HTML 导出共用同一 summary/layout。诚实边界：只描述当前图面线长分布，不代表真实距离的重要性；简化反投影、图幅裁切和隐藏线会影响样本。测试：`scripts/mapPhotoCubicMeanStripTests.mjs`。

## 线长 Kelly 偏度条

**线长 Kelly 偏度**：`kellySkewnessStrip.js` 按 `K=(P90+P10−2×P50)/(P90−P10)` 计算，P10、P50、P90 都使用 `quartileStrip` 的 type-7 线性插值定义（排序后位置为 `p×(n−1)`，相邻值间线性插值）。理论范围为 `[-1,1]`，正值表示右偏、负值表示左偏。它用 P10/P50/P90 描述中间 80% 的位置不对称；Bowley 偏度使用 Q1/Q2/Q3（四分位范围），Pearson 第二偏度则使用算术均值、中位数和总体标准差，三者输入统计量与敏感性不同。

缺失线长记为未知；非数值、非有限值记为无效，零或负长度单独披露为非正，同时计入无效条数。有效、未知、无效条数必须与总条数对账。少于两条有效线长时不能定义两端分位数，或 `P90=P10` 时，K 为 `null` 并在标签说明原因，不以 0 代替。理论边界检查只吸收浮点舍入产生的微小越界。默认关闭；设置接在三次均值条之后，按设置顺序堆叠。预览与 SVG/PDF/HTML 导出共用同一布局和 SVG。测试：`scripts/mapPhotoKellySkewnessStripTests.mjs`。

## 线长 Heronian 平均条

`heronianMeanStrip.js` 计算 `H=(算术平均+几何平均+√(算术平均×几何平均))/3`。核对发现，`contraharmonicMeanStrip.js` 已按 `Σx²/Σx` 计算反调和平均；该公式也正是 p=2 Lehmer 平均，因此不重复添加同式指标，改用 Heronian 平均。对正线长，几何平均≤H≤算术平均；先按最大长度缩放，并在缩放值上以对数计算几何平均，降低求和与乘积溢出风险。

`decileRatioStrip.js` 定义线长十分位比 `R=P90/P10`，P10 与 P90 直接复用 `quartileStrip.js` 的 type-7 线性插值。R≥1，表达分布高端相对低端的倍数跨度。它与 P10、P90 单条提供的绝对分位位置不同；与四分位离散系数 `QCD=(Q3−Q1)/(Q3+Q1)` 不同，QCD 以中间一半分布衡量相对离散；也与 `range=max−min` 不同，极差是受两端极值影响的绝对差。未知、无效及非正线长分开计数并对账；有效样本少于两条或 P10≤0 时 R 为 null 并说明原因。布局复算分位数、比值、标签和几何，不一致不绘制。只描述当前图面实际绘制折线的近似长度分布；简化、裁切和隐藏线会影响样本。

`herfindahlStrip.js` 定义线长集中度 `H=Σ(li/L)²` 与有效线数 `Neff=1/H`，其中 `li` 是每条有效折线长度、`L` 是有效总长。`H∈(0,1]`；n 条等长线时 `H=1/n、Neff=n`，单条占据全部长度时二者趋近 1。它是份额平方集中度；Gini、Theil、Atkinson 是从差异/熵/福利角度定义的不平等指数，指标解释与数值尺度不同。未知、非数值/非有限、非正长度分别分类并核对总条数；无有效正长度时 H 与 Neff 为 null 并说明原因。份额先缩放再平方以避免平方溢出，布局复算指标、标签与几何，不一致不绘制；默认关闭，按设置顺序堆叠。预览、SVG/PDF/HTML 导出同源。只描述当前图面实际绘制折线的近似长度分布；简化、裁切和隐藏线会影响样本。

缺失点数据记未知；存在但不能测量、非数值/非有限或非正长度记无效，非正线另行计数；有效、未知、无效数量必须与总条数对账。无有效样本时 H 为 `null` 并披露原因，不伪造 0。默认关闭，设置接在 Kelly 偏度条后；按设置顺序堆叠。屏幕预览与 SVG/PDF/HTML 导出调用同一 layout/SVG。测试：`scripts/mapPhotoHeronianMeanStripTests.mjs`。

**线长 Theil T 不均等条**：在线长基尼系数之后新增设置项，默认关闭，不影响首屏；按设置顺序堆叠。`theilStrip.js` 对当前可见简化折线逐条反投影测长，Theil T 按 `Σ pᵢ ln(xᵢ/均值)` 计算，`pᵢ=xᵢ/Σx`。与基尼系数通过排序后的累计差距衡量不均等不同，Theil T 来自信息熵偏离，具有可分解性。有效线要求至少两个有效坐标点且长度为正；缺少点数据记未知，坐标无效/不足两点记无效，零长线单列非正。有效、未知、无效之和必须等于输入线条总数；无效数包含非正线，标签同时单独披露其中非正线数；样本少于 2 条或均值为零时 Theil T 为 `null` 并在标签披露原因，不把未知或无效值伪装为 0。基于简化折线的图面估算，弯曲可能被低估，图幅外与隐藏线不计。预览、SVG/PDF/HTML 导出调用同一布局与 SVG。测试：`scripts/mapPhotoTheilStripTests.mjs`。

**线长 Atkinson 不均等条（ε=1）**：设置项默认关闭，按设置顺序堆叠。按 `A=1−几何平均/算术平均` 计算，值域 `[0,1)`，0 表示完全均等；ε 是不均等厌恶参数，本条固定为 1。它以福利等价均值衡量分布，对短线更敏感；Gini 衡量排序后的累计差距，Theil T 衡量信息熵偏离且可分解，三者口径不同。逐条复用 `lengthStrip.js` 反投影测量，只计正长度；未知点数据、无效点（其中非正长度单列）独立披露，且有效+未知+无效必须等于总线数。有效样本少于 2 条时值为 `null` 并披露原因；未知/无效线不作为 0 或均等参与计算。先按最大长度缩放，几何平均使用对数和指数计算；浮点舍入只在 `1e-12` 范围吸收，越界不绘制。估算基于当前简化折线，弯曲可能低估，图幅外和隐藏线不计。预览与 SVG/PDF/HTML 导出共用布局和 SVG。测试：`scripts/mapPhotoAtkinsonStripTests.mjs`。


**线长 Hodges–Lehmann 伪中位数条**：设置节接在线长 Atkinson 之后，默认隐藏；按设置顺序堆叠。对 n 条正长度可测线，计算所有 i≤j（含自身）的配对平均值，共 n(n+1)/2 个，再按 `medianStrip` 定义取中位数（奇数取中项，偶数将中间两值各除以二后相加）。这是稳健位置估计：与直接对原始线长取中位数不同，也不同于使用 Q1/中位数/Q3 加权的三均值；对称样本中三者可重合，但定义不等价。先除以最大线长再生成配对平均，避免求和溢出；最多处理 250000 个配对，超过时按输入顺序截断并在标签披露，所得值只代表已处理配对。未知、无效、非正线单独披露，且有效+未知+无效与总线数对账；有效样本为零时数值为 null 并说明原因，不造零值。测量基于当前简化折线的反投影近似，弯曲可能低估，图幅外和隐藏线不计，只作图面构成参照。默认关闭；预览与 SVG/PDF/HTML 导出共用同一逻辑。测试：`scripts/mapPhotoHodgesLehmannStripTests.mjs`，并纳入 P2 exporter 与 ClassicHalo exporter 登记测试。


**线长加权中位数条**：`weightedMedianStrip.js` 将有效正线长升序排列，累计线长首次达到或超过总长一半时，取对应线长为加权中位数；长线拥有更大权重。普通中位数则让每条线权重相同，偶数样本取中间两值的均值。标签同时列出加权中位数、普通中位数及两者比值。未知（null/undefined）、非数/非有限和非正值分开统计，非正同时计入无效；有效+未知+无效与总条数对账。无有效线长时数值为 null 并说明原因，不伪造 0；累计先除以最大线长以防溢出。默认关闭；预览与 SVG/PDF/HTML 导出共用同一逻辑，按设置顺序堆叠，接在 Herfindahl 条之后。该统计只描述当前图面可测线长，简化、裁切和隐藏线会影响样本。测试：`scripts/mapPhotoWeightedMedianStripTests.mjs`。


**线长香农熵条**：`entropyStrip.js` 按有效线长份额 `pi=li/L` 计算 `H=−Σ(pi·ln(pi))`，使用自然对数、单位 nat；归一化熵为 `H/ln(n)`，有效条数 `n<2` 时为 null；`exp(H)` 是具有相同熵的等长线等效条数。H 越大表示线长分布越均匀，单条独占时 H=0。条带显示 H、归一化熵、`exp(H)`、有效条数与有效总长；未知、无效、非正线长分别计数，非正同时计入无效，并核对有效+未知+无效=总数、有效份额和为 1。空集各指标为 null，不伪造 0。份额先按最大线长缩放，减小求和溢出风险；默认关闭，设置项位于懒加载设置列表，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。只描述当前图面可测折线，简化、裁切与隐藏线会影响样本。测试：`scripts/mapPhotoEntropyStripTests.mjs`。


**线长 Hoover（Robin Hood）指数条**：`hooverStrip.js` 按有效正线长份额 `pi=li/L` 计算 `H=½Σ|pi−1/n|`，值域为 `[0,1−1/n]`。H 表示为了让 n 条有效线等长所需重新分配的总长份额，同时显示转移长度 `H×L` 和等长基准 `L/n`；等长时 H=0。有效线少于两条时 H 为 `null`，因为单条没有分布意义；空集指标也为 null。未知点数据、无效长度、其中非正长度分别披露并核对有效+未知+无效=总数；有效份额和须约等于 1。Hoover 直接量化均等化转移份额，Gini 衡量累计差距、Theil 衡量熵偏离、香农熵衡量信息量，定义与解释不同。使用最大长度缩放降低求和溢出风险；默认关闭，设置接在香农熵之后，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。仅描述当前图面可测折线，简化、裁切和隐藏线会影响样本。测试：`scripts/mapPhotoHooverStripTests.mjs`。


**线长 Palma 比条**：`palmaStrip.js` 将有效正线长升序排列，取最长 `ceil(0.1n)` 条和最短 `floor(0.4n)` 条，两组不重叠；指标为最长组总长份额除以最短组总长份额。有效线少于 10 条时 Palma 为 null 并标记样本不足；最短组份额为零时也为 null。未知点数据、测得无效长度（含非正）分别计数，独立核对有效/未知/无效计数、组数、全体份额和及两组份额；空集指标为 null。默认关闭，设置接在 Hoover 之后，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。统计只涵盖当前图面可测折线，简化、裁切与隐藏线会影响样本。测试：`scripts/mapPhotoPalmaStripTests.mjs`。

**线长 Bonferroni 不均等指数条**：`bonferroniStrip.js` 将有效正线长升序排列为 `x(1)≤…≤x(n)`，令 `Sᵢ=Σⱼ≤ᵢx(j)`、总长 `L=nμ`，计算 `B=1−[Σᵢ(Sᵢ/i)]/(nμ)`；归一化指数 `B*=B·n/(n−1)`（`n≥2`）。B 的范围为 `[0,1−1/n]`，B* 为 `[0,1]`；等长时均为 0，一条独占总长时 B=`1−1/n`、B*=1。Bonferroni 对短线端更敏感；Gini 衡量排序后的累计差距，Palma 比较分布两端份额，Hoover 衡量均等化转移份额，Theil 与 Atkinson 分别采用熵偏离和福利等价口径，定义与解释不同。有效线少于两条时 B 与 B* 均为 null 并说明单条无分布意义；空集各指标为 null。未知、非数值/非有限、非正分别计数，非正同时计入无效，且有效+未知+无效与总数对账。先按最大线长缩放以减小溢出风险；布局独立复算值、标签和几何，浮点越界仅在 `1e-12` 内吸收，明显越界不绘制。默认关闭；设置接在 Palma 之后，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。只描述当前图面可测折线，简化、裁切和隐藏线会影响样本。测试：`scripts/mapPhotoBonferroniStripTests.mjs`。

**线长平均对数偏差条（MLD，GE(0)）**：`meanLogDeviationStrip.js` 计算 `MLD=ln(μ)−(1/n)Σln(xᵢ)`，实现用 `ln(xᵢ/max)` 与缩放均值等价计算以避免溢出。等长为 0、尺度不变，对短线端敏感。有效正线长少于两条或空集时 MLD 为 null 并注明原因；未知、无效和非正线长分别计数（非正也归入无效），有效+未知+无效与总数对账。浮点微负仅在 `1e-12` 内吸收，明显异常不绘制。默认关闭，设置接在 Bonferroni 之后，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。只描述当前图面可测折线；简化、裁切和隐藏线会改变样本，不能代表未显示或不可测的原始网络。测试：`scripts/mapPhotoMeanLogDeviationStripTests.mjs`。


**线长 L-偏度条（L-moment skewness τ₃）**：`lSkewnessStrip.js` 对有效正线长升序计算概率加权矩 b₀、b₁、b₂，再由 λ₂=2b₁−b₀、λ₃=6b₂−6b₁+b₀ 得 τ₃=λ₃/λ₂。先按最大值缩放，避免绝对量级影响计算；τ₃ 取值 (−1,1)，正值表示长线端拖尾。等长（λ₂=0）时 τ₃=0；少于三条有效线长时为 null 并注明原因。未知、无效及非正长度分别计数并与总数对账，边界浮点误差仅在 1e−12 内吸收。只描述当前图面可测折线的分布形状，不反映绝对长度；简化、裁切和隐藏线会影响样本。默认关闭，设置接在平均对数偏差之后，按设置顺序堆叠，预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoLSkewnessStripTests.mjs`。

**线长 L-峰度条（L-moment kurtosis τ₄）**：`lKurtosisStrip.js` 对有效正线长升序计算无偏概率加权矩 `bᵣ=(1/n)Σx(i)·C(i−1,r)/C(n−1,r)`，并由 `λ₂=2b₁−b₀`、`λ₄=20b₃−30b₂+12b₁−b₀` 得 `τ₄=λ₄/λ₂`；计算前先按最大线长缩放。有效线长 `n<4` 时为 null 并说明原因，等长（`λ₂=0`）时为 0；理论范围 `(-1/4,1)`，正值表示尾部更重、极端线长更突出，标签带符号显示三位小数。未知、无效、非正线长分别计数，且与总数对账；浮点越界仅在 `1e−12` 内吸收，明显越界不绘制。统计只反映当前图面可测折线的分布形状，不反映绝对长度；简化、裁切和隐藏线会改变样本。默认关闭，设置接在 L-偏度之后，按设置顺序堆叠；预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoLKurtosisStripTests.mjs`。

**线长 L-变异系数条（L-moment coefficient of variation τ₂）**：`lCvStrip.js` 对有效正线长升序计算无偏概率加权矩 `bᵣ=(1/n)Σx(i)·C(i−1,r)/C(n−1,r)`，并由 `λ₁=b₀`、`λ₂=2b₁−b₀` 得 `τ₂=λ₂/λ₁`；计算前按最大线长缩放，避免溢出并保证尺度不变。有效线长 `n<2` 时为 null 并说明原因，等长时为 0；正值样本的理论范围为 `[0,1)`。未知、无效、非正线长分别计数并与总数对账；浮点越界仅在 `1e−12` 内吸收，明显越界不绘制。它只反映当前图面可测折线长度的相对离散程度，不反映绝对长度；简化、裁切、隐藏线会改变样本。默认关闭，设置接在 L-峰度之后，按设置顺序堆叠；预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoLCvStripTests.mjs`。

**线长 McLoone 指数条**：`mcLooneStrip.js` 将有效正线长升序排列，取线长中位数 `m`（偶数样本取中间两数均值），计算 `mean(xᵢ | xᵢ<m)/m`。值域为 `[0,1]`，越接近 1 表示中位数以下更均等，越接近 0 表示短线端更悬殊；全部线长等于中位数、没有低于中位数的值时定义为 1。有效线长 `n<2` 时为 null 并说明原因；先除以最大值缩放以避免溢出，指数尺度不变。未知、无效、非正线长分别计数并对账；浮点越界仅在 `1e−12` 内吸收，明显越界不绘制。仅反映当前图面可测折线中位数以下分布，简化、裁切、隐藏线会影响样本；它只看下半部分，不反映长线端。默认关闭，设置接在 L-变异系数之后，按设置顺序堆叠；预览与 SVG/PDF/HTML 导出同源。测试：`scripts/mapPhotoMcLooneStripTests.mjs`。

**纽伦堡批次（2026-12-21，第99轮第5批）**：由 `scripts/build-nuremberg-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00 生成，丘陵地形使用 20m 等高距，RDP 0.0003、最短线长 200m（超 3MB 时改为 RDP 0.0005、最短线长 300m）。新增后 64 城。

**奥格斯堡批次（2026-12-21，第100轮第5批）**：由 `scripts/build-augsburg-city.py` 使用本地巴伐利亚 PBF 与已缓存 DEM 瓦片 N48_00_E010_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m。Augsburg 数据 1,062,888 字节，含 4,790 条路网和 500 条等高线；新增后 65 城、64 个独立数据文件合计 67,787,698 字节，全量校验 `validated=65 errors=0`。

**班贝格批次（2026-12-21，第102轮第5批）**：由 `scripts/build-bamberg-city.py` 使用本地巴伐利亚 PBF 与预下载 DEM 瓦片 N49_00_E010_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m。Bamberg 数据 928,018 字节，含 3,962 条路网和 470 条等高线；新增后 67 城、66 个独立数据文件合计 69,553,124 字节，全量校验 `validated=67 errors=0`。

**拜罗伊特批次（2026-12-21，第103轮第5批）**：由 `scripts/build-bayreuth-city.py` 使用本地巴伐利亚 PBF 与预下载 DEM 瓦片 N49_00_E011_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m。Bayreuth 数据 696,174 字节，含 2,690 条路网和 422 条等高线；新增后 68 城、67 个独立数据文件合计 70,249,298 字节。

**维尔茨堡批次（2026-12-21，第101轮第5批）**：由 `scripts/build-wuerzburg-city.py` 使用本地巴伐利亚 PBF 与已缓存 DEM 瓦片 N49_00_E009_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m（超 3MB 时按同一口径加大抽稀）。Würzburg 数据 837,408 字节，含 3,833 条路网和 257 条等高线；新增后 66 城、65 个独立数据文件合计 68,625,106 字节，全量校验 `validated=66 errors=0`。

**罗滕堡批次（2026-12-21，第104轮第5批）**：由 `scripts/build-rothenburg-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m。Rothenburg 数据 464,841 字节，含 1,700 条路网和 280 条等高线；新增后 69 城。陶伯河未登记为水系标注（waters 为空数组）。

**埃尔朗根批次（2026-12-21，第105轮第5批）**：由 `scripts/build-erlangen-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00 生成，中心/红点为 49.5897, 11.0119，采用 20m 等高距、RDP 0.0003、最短线长 200m。Erlangen 数据 768,779 字节，含 3,523 条道路要素和 297 条等高线；新增后 70 城，欧洲 41 城。

**英戈尔施塔特批次（2026-12-22，第106轮第5批）**：由 `scripts/build-ingolstadt-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.7665, 11.4258，采用 20m 等高距、RDP 0.0003、最短线长 200m。Ingolstadt 数据 811,076 字节，含 3,765 条道路要素和 363 条等高线；新增后 71 城、欧洲 42 城。全部 70 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 72,293,994 字节。

**弗赖辛批次（2026-12-22，第107轮第5批）**：由 `scripts/build-freising-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.4021, 11.7489，采用 20m 等高距、RDP 0.0003、最短线长 200m。Freising 数据 632,071 字节，含 2,623 条道路要素和 378 条等高线；新增后 72 城、欧洲 43 城。全部 71 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 72,926,065 字节。

**安斯巴赫批次（2026-12-22，第108轮第5批）**：由 `scripts/build-ansbach-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif 生成，中心/红点为 49.3003, 10.5719，采用 20m 等高距、RDP 0.0003、最短线长 200m。Ansbach 数据 562,658 字节，含 2,094 条道路要素和 391 条等高线；新增后 73 城、欧洲 44 城。全部 72 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 73,488,723 字节。

**安贝格批次（2026-12-22，第109轮第5批）**：由 `scripts/build-amberg-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.4447, 11.8639，采用 20m 等高距、RDP 0.0003、最短线长 200m。Amberg 数据 667,658 字节，含 2,429 条道路要素和 480 条等高线；新增后 74 城、欧洲 45 城。全部 73 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 74,156,381 字节。

**帕绍批次（2026-12-22，第110轮第5批）**：由 `scripts/build-passau-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5748, 13.4608，采用 20m 等高距、RDP 0.0003、最短线长 200m。Passau 数据 683,405 字节，含 2,143 条道路要素和 520 条等高线；新增后 75 城、欧洲 46 城。全部 74 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 74,839,786 字节。

**兰茨胡特批次（2026-12-22，第111轮第5批）**：由 `scripts/build-landshut-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.5442, 12.1468，采用 20m 等高距、RDP 0.0003、最短线长 200m。Landshut 数据 677,165 字节，含 2,594 条道路要素和 436 条等高线；新增后 76 城、欧洲 47 城。全部 75 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 75,516,951 字节。

**罗森海姆批次（2026-12-22，第112轮第5批）**：由 `scripts/build-rosenheim-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E012_00.tif 生成，中心/红点为 47.8564, 12.1225，采用 20m 等高距、RDP 0.0003、最短线长 200m。Rosenheim 数据 671,088 字节，含 2,494 条道路要素和 630 条等高线；新增后 77 城、欧洲 48 城。全部 76 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 76,188,039 字节。

**肯普滕批次（2026-12-22，第113轮第5批）**：由 `scripts/build-kempten-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E010_00.tif 生成，中心/红点为 47.7267, 10.3167，采用 20m 等高距、RDP 0.0003、最短线长 200m。Kempten 数据 693,458 字节，含 2,531 条道路要素和 543 条等高线；新增后 78 城、欧洲 49 城。全部 77 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 76,881,497 字节。

**菲森批次（2026-12-22，第114轮第5批）**：由 `scripts/build-fuessen-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E010_00.tif 生成，中心/红点为 47.5668, 10.7004，采用 20m 等高距、RDP 0.0003、最短线长 200m。Fuessen 数据 702,600 字节，含 1,561 条道路要素和 805 条等高线；新增后 79 城、欧洲 50 城。全部 78 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 77,584,097 字节。

**加尔米施批次（2026-12-22，第115轮第5批）**：由 `scripts/build-garmisch-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E011_00.tif 生成，中心/红点为 47.4917, 11.0955，采用 50m 等高距（阿尔卑斯山地口径）、RDP 0.0003、最短线长 200m。Garmisch 数据 499,013 字节，含 1,469 条道路要素和 313 条等高线；新增后 80 城、欧洲 51 城。全部 79 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 78,083,110 字节。

**贝希特斯加登批次（2026-12-22，第116轮第5批）**：由 `scripts/build-berchtesgaden-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E013_00.tif 生成，中心/红点为 47.6300, 13.0030，采用 50m 等高距（阿尔卑斯山地口径）、RDP 0.0003、最短线长 200m。Berchtesgaden 数据 438,128 字节，含 1,609 条道路要素和 222 条等高线；新增后 81 城、欧洲 52 城。全部 80 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 78,521,238 字节。

**奥伯斯多夫批次（2026-12-22，第117轮第5批）**：由 `scripts/build-oberstdorf-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E010_00.tif 生成，中心/红点为 47.4097, 10.2792，采用 50m 等高距（阿尔卑斯山地口径）、RDP 0.0003、最短线长 200m。Oberstdorf 数据 473,962 字节，含 1,363 条道路要素和 322 条等高线；新增后 82 城、欧洲 53 城。全部 81 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 78,995,200 字节。

**米滕瓦尔德批次（2026-12-22，第118轮第5批）**：由 `scripts/build-mittenwald-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E011_00.tif 生成，中心/红点为 47.4422, 11.2639，采用 50m 等高距（阿尔卑斯山地口径）、RDP 0.0003、最短线长 200m。Mittenwald 数据 346,835 字节，含 614 条道路要素和 324 条等高线；新增后 83 城、欧洲 54 城。全部 82 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 79,342,035 字节。

**巴特特尔茨批次（2026-12-22，第119轮第5批）**：由 `scripts/build-badtoelz-city.py` 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E011_00.tif 生成，中心/红点为 47.7611, 11.5611，采用 20m 等高距（阿尔卑斯山前丘陵口径）、RDP 0.0003、最短线长 200m。Bad Tölz 数据 626,661 字节，含 1,638 条道路要素和 694 条等高线；新增后 84 城、欧洲 55 城。全部 83 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 79,968,696 字节。

**泰根湖批次（2026-12-22，第120轮第5批）**：由 scripts/build-tegernsee-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E011_00.tif 生成，中心/红点为 47.7083, 11.7564，采用 50m 等高距（阿尔卑斯湖区山地口径）、RDP 0.0003、最短线长 200m。Tegernsee 数据 496,643 字节，含 1,730 条道路要素和 262 条等高线；新增后 85 城、欧洲 56 城。全部 84 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 80,465,339 字节。

**施利尔湖批次（2026-12-22，第121轮第5批）**：由 scripts/build-schliersee-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E011_00.tif 生成，中心/红点为 47.7344, 11.8672，采用 50m 等高距（阿尔卑斯湖区山地口径）、RDP 0.0003、最短线长 200m。Schliersee 数据 477,540 字节，含 1,685 条道路要素和 252 条等高线；新增后 86 城、欧洲 57 城。全部 85 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 80,942,879 字节。

**基姆湖批次（2026-12-22，第122轮第5批）**：由 scripts/build-chiemsee-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E012_00.tif 生成，中心/红点为 47.8560, 12.3590，采用 50m 等高距（阿尔卑斯湖区山地口径）、RDP 0.0003、最短线长 200m。Chiemsee 数据 458,503 字节，含 1,945 条道路要素和 276 条等高线；新增后 87 城、欧洲 58 城。全部 86 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 81,401,382 字节。

**国王湖批次（2026-12-22，第123轮第5批）**：由 scripts/build-koenigssee-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E012_00.tif 生成，中心/红点为 47.5936, 12.9880，采用 50m 等高距（阿尔卑斯湖区山地口径）、RDP 0.0003、最短线长 200m。Koenigssee 数据 382,780 字节，含 1,323 条道路要素和 207 条等高线；新增后 88 城、欧洲 59 城。全部 87 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 81,784,162 字节。

**巴特赖兴哈尔批次（2026-12-23，第124轮第5批）**：由 scripts/build-badreichenhall-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E012_00.tif 生成，中心/红点为 47.7249, 12.8753，采用 50m 等高距（阿尔卑斯山前山地口径）、RDP 0.0003、最短线长 200m。Bad Reichenhall 数据 545,312 字节，含 1,843 条道路要素和 300 条等高线；新增后 89 城、欧洲 60 城。全部 88 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 82,329,474 字节。

**特劳恩施泰因批次（2026-12-23，第125轮第5批）**：由 scripts/build-traunstein-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N47_00_E012_00.tif 生成，中心/红点为 47.8714, 12.6485，采用 50m 等高距（阿尔卑斯山前山地口径）、RDP 0.0003、最短线长 200m。Traunstein 数据 500,453 字节，含 2,060 条道路要素和 319 条等高线；新增后 90 城、欧洲 61 城。全部 89 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 82,829,927 字节。

**瓦瑟堡批次（2026-12-23，第126轮第5批）**：由 scripts/build-wasserburg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.0617, 12.2333，采用 20m 等高距（茵河谷丘陵口径）、RDP 0.0003、最短线长 200m。Wasserburg am Inn 数据 598,752 字节，含 1,858 条道路要素和 710 条等高线；新增后 91 城、欧洲 62 城。全部 90 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 83,428,679 字节。

**布格豪森批次（2026-12-23，第127轮第5批）**：由 scripts/build-burghausen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.1630, 12.8350，采用 20m 等高距（萨尔察赫河谷丘陵口径）、RDP 0.0003、最短线长 200m。Burghausen 数据 534,028 字节，含 1,425 条道路要素和 761 条等高线；新增后 92 城、欧洲 63 城。全部 91 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 83,962,707 字节。

**米尔多夫批次（2026-12-23，第128轮第5批）**：由 scripts/build-muehldorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.2450, 12.5250，采用 20m 等高距（茵河谷丘陵口径）、RDP 0.0003、最短线长 200m。Mühldorf am Inn 数据 557,816 字节，含 1,957 条道路要素和 515 条等高线；新增后 93 城、欧洲 64 城。全部 92 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 84,520,523 字节。

**阿尔特廷批次（2026-12-23，第129轮第5批）**：由 scripts/build-altoetting-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.2272, 12.6783，采用 20m 等高距（茵河谷丘陵口径）、RDP 0.0003、最短线长 200m。Altötting 数据 607,498 字节，含 1,962 条道路要素和 682 条等高线；新增后 94 城、欧洲 65 城。全部 93 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 85,128,021 字节。

**辛巴赫批次（2026-12-23，第130轮第5批）**：由 scripts/build-simbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.2667, 13.0333，采用 20m 等高距（茵河谷丘陵口径）、RDP 0.0003、最短线长 200m。Simbach am Inn 数据 386,507 字节，含 1,232 条道路要素和 358 条等高线；新增后 95 城、欧洲 66 城。全部 94 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 85,514,528 字节。

**法尔基兴批次（2026-12-23，第131轮第5批）**：由 scripts/build-pfarrkirchen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.4319, 12.9378，采用 20m 等高距（茵河谷丘陵口径）、RDP 0.0003、最短线长 200m。Pfarrkirchen 数据 480,613 字节，含 1,535 条道路要素和 440 条等高线；新增后 96 城、欧洲 67 城。全部 95 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 85,995,141 字节。

**代根多夫批次（2026-12-23，第132轮第5批）**：由 scripts/build-deggendorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.8353, 12.9649，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Deggendorf 数据 602,041 字节，含 2,305 条道路要素和 428 条等高线；新增后 97 城、欧洲 68 城。全部 96 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 86,597,182 字节。

**施特劳宾批次（2026-12-23，第133轮第5批）**：由 scripts/build-straubing-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.8819, 12.5733，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Straubing 数据 553,113 字节，含 2,208 条道路要素和 451 条等高线；新增后 98 城、欧洲 69 城。全部 97 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 87,150,295 字节。

**卡姆批次（2026-12-23，第134轮第5批）**：由 scripts/build-cham-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.2189, 12.6661，采用 20m 等高距（巴伐利亚森林山前丘陵口径）、RDP 0.0003、最短线长 200m。Cham 数据 569,831 字节，含 2,020 条道路要素和 384 条等高线；新增后 99 城、欧洲 70 城。全部 98 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 87,720,126 字节。

**魏登批次（2026-12-23，第135轮第5批）**：由 scripts/build-weiden-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.6767, 12.1583，采用 20m 等高距（上普法尔茨丘陵口径）、RDP 0.0003、最短线长 200m。Weiden 数据 646,976 字节，含 2,234 条道路要素和 537 条等高线；新增后 100 城、欧洲 71 城。全部 99 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 88,367,102 字节。

**施万多夫批次（2026-12-23，第136轮第5批）**：由 scripts/build-schwandorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.3269, 12.1119，采用 20m 等高距（上普法尔茨丘陵口径）、RDP 0.0003、最短线长 200m。Schwandorf 数据 582,644 字节，含 2,039 条道路要素和 534 条等高线；新增后 101 城、欧洲 72 城。全部 100 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 88,949,746 字节。

**纽马克特批次（2026-12-23，第137轮第5批）**：由 scripts/build-neumarkt-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.2839, 11.4669，采用 20m 等高距（上普法尔茨丘陵口径）、RDP 0.0003、最短线长 200m。Neumarkt 数据 676,514 字节，含 2,525 条道路要素和 416 条等高线；新增后 102 城、欧洲 73 城。全部 101 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 89,626,260 字节。

**艾希施泰特批次（2026-12-23，第138轮第5批）**：由 scripts/build-eichstaett-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.8915, 11.1857，采用 20m 等高距（阿尔特米尔河谷丘陵口径）、RDP 0.0003、最短线长 200m。Eichstätt 数据 513,291 字节，含 1,607 条道路要素和 486 条等高线；新增后 103 城、欧洲 74 城。全部 102 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 90,139,551 字节。

**多瑙沃特批次（2026-12-23，第139轮第5批）**：由 scripts/build-donauwoerth-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E010_00.tif 生成，中心/红点为 48.7189, 10.7769，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Donauwörth 数据 559,292 字节，含 2,082 条道路要素和 421 条等高线；新增后 104 城、欧洲 75 城。全部 103 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 90,698,843 字节。

**讷德林根批次（2026-12-23，第140轮第5批）**：由 scripts/build-noerdlingen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E010_00.tif 生成，中心/红点为 48.8510, 10.4870，采用 20m 等高距（里斯陨石坑边缘丘陵口径）、RDP 0.0003、最短线长 200m。Nördlingen 数据 414,091 字节，含 1,724 条道路要素和 196 条等高线；新增后 105 城、欧洲 76 城。全部 104 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 91,112,934 字节。

**丁克尔斯比尔批次（2026-12-23，第141轮第5批）**：由 scripts/build-dinkelsbuehl-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E010_00.tif、N49_00_E010_00.tif（跨 49 度纬线双瓦片拼 VRT）生成，中心/红点为 49.0704, 10.3193，采用 20m 等高距（沃尔尼茨河谷丘陵口径）、RDP 0.0003、最短线长 200m。Dinkelsbühl 数据 492,917 字节，含 1,609 条道路要素和 451 条等高线；新增后 106 城、欧洲 77 城。全部 105 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 91,605,851 字节。

**福伊希特万根批次（2026-12-23，第142轮第5批）**：由 scripts/build-feuchtwangen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif 生成，中心/红点为 49.1667, 10.3333，采用 20m 等高距（苏尔查赫河谷丘陵口径）、RDP 0.0003、最短线长 200m。Feuchtwangen 数据 460,109 字节，含 1,488 条道路要素和 409 条等高线；新增后 107 城、欧洲 78 城。全部 106 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 92,065,960 字节。

**希林斯菲斯特批次（2026-12-23，第143轮第5批）**：由 scripts/build-schillingsfuerst-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif 生成，中心/红点为 49.2833, 10.2667，采用 20m 等高距（弗兰肯高地丘陵口径）、RDP 0.0003、最短线长 200m。Schillingsfürst 数据 414,319 字节，含 1,294 条道路要素和 342 条等高线；新增后 108 城、欧洲 79 城。全部 107 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 92,480,279 字节。

**奥克森富特批次（2026-12-23，第144轮第5批）**：由 scripts/build-ochsenfurt-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif 生成，中心/红点为 49.6667, 10.0667，采用 20m 等高距（美因河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ochsenfurt 数据 468,151 字节，含 1,948 条道路要素和 197 条等高线；新增后 109 城、欧洲 80 城。全部 108 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 92,948,430 字节。

**基青根批次（2026-12-23，第145轮第5批）**：由 scripts/build-kitzingen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif 生成，中心/红点为 49.7356, 10.1617，采用 20m 等高距（美因河谷丘陵口径）、RDP 0.0003、最短线长 200m。Kitzingen 数据 532,057 字节，含 2,271 条道路要素和 228 条等高线；新增后 110 城、欧洲 81 城。全部 109 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 93,480,487 字节。

**弗希海姆批次（2026-12-23，第146轮第5批）**：由 scripts/build-forchheim-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E010_00.tif、N49_00_E011_00.tif 生成，中心/红点为 49.7194, 11.0583，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Forchheim 数据 686,086 字节，含 2,680 条道路要素和 389 条等高线；新增后 111 城、欧洲 82 城。全部 110 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 94,166,573 字节。

**波滕施泰因批次（2026-12-23，第147轮第5批）**：由 scripts/build-pottenstein-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.7717, 11.4189，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Pottenstein 数据 666,780 字节，含 1,714 条道路要素和 799 条等高线；新增后 112 城、欧洲 83 城。全部 111 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 94,833,353 字节。

**佩格尼茨批次（2026-12-23，第148轮第5批）**：由 scripts/build-pegnitz-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.7567, 11.5453，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Pegnitz 数据 607,658 字节，含 1,832 条道路要素和 565 条等高线；新增后 113 城、欧洲 84 城。全部 112 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 95,441,011 字节。

**奥尔巴赫批次（2026-12-23，第149轮第5批）**：由 scripts/build-auerbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.6926, 11.6303，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Auerbach 数据 519,626 字节，含 1,350 条道路要素和 615 条等高线；新增后 114 城、欧洲 85 城。全部 113 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 95,960,637 字节。

**埃申巴赫批次（2026-12-23，第150轮第5批）**：由 scripts/build-eschenbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.7531, 11.8295，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Eschenbach 数据 457,879 字节，含 1,351 条道路要素和 508 条等高线；新增后 115 城、欧洲 86 城。全部 114 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 96,418,516 字节。

**凯姆纳特批次（2026-12-23，第151轮第5批）**：由 scripts/build-kemnath-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif 生成，中心/红点为 49.8707, 11.8889，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Kemnath 数据 527,857 字节，含 1,704 条道路要素和 465 条等高线；新增后 116 城、欧洲 87 城。全部 115 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 96,946,373 字节。

**蒂尔申罗伊特批次（2026-12-23，第152轮第5批）**：由 scripts/build-tirschenreuth-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.8826, 12.3311，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Tirschenreuth 数据 472,069 字节，含 1,240 条道路要素和 594 条等高线；新增后 117 城、欧洲 88 城。全部 116 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 97,418,442 字节。

**埃尔本多夫批次（2026-12-23，第153轮第5批）**：由 scripts/build-erbendorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.8383, 12.0484，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Erbendorf 数据 508,942 字节，含 1,373 条道路要素和 488 条等高线；新增后 118 城、欧洲 89 城。全部 117 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 97,927,384 字节。

**文迪施埃申巴赫批次（2026-12-23，第154轮第5批）**：由 scripts/build-windischeschenbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.8008, 12.1566，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Windischeschenbach 数据 591,444 字节，含 1,812 条道路要素和 630 条等高线；新增后 119 城、欧洲 90 城。全部 118 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 98,518,828 字节。

**诺伊施塔特批次（2026-12-23，第155轮第5批）**：由 scripts/build-neustadt-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.7310, 12.1725，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Neustadt an der Waldnaab 数据 647,187 字节，含 2,095 条道路要素和 616 条等高线；新增后 120 城、欧洲 91 城。全部 119 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 99,166,015 字节。

**福恩施特劳斯批次（2026-12-23，第156轮第5批）**：由 scripts/build-vohenstrauss-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.6238, 12.3414，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Vohenstrauß 数据 562,007 字节，含 1,718 条道路要素和 473 条等高线；新增后 121 城、欧洲 92 城。全部 120 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 99,728,022 字节。

**纳布堡批次（2026-12-23，第157轮第5批）**：由 scripts/build-nabburg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.4544, 12.1807，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Nabburg 数据 566,909 字节，含 1,796 条道路要素和 463 条等高线；新增后 122 城、欧洲 93 城。全部 121 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 100,294,931 字节。

**施瓦岑费尔德批次（2026-12-23，第158轮第5批）**：由 scripts/build-schwarzenfeld-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.3890, 12.1390，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Schwarzenfeld 数据 570,940 字节，含 1,932 条道路要素和 532 条等高线；新增后 123 城、欧洲 94 城。全部 122 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 100,865,871 字节。

**布格伦根费尔德批次（2026-12-23，第159轮第5批）**：由 scripts/build-burglengenfeld-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.2071, 12.0400，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Burglengenfeld 数据 500,519 字节，含 1,874 条道路要素和 388 条等高线；新增后 124 城、欧洲 95 城。全部 123 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 101,366,390 字节。

**卡尔明茨批次（2026-12-23，第160轮第5批）**：由 scripts/build-kallmuenz-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E011_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.1609, 11.9566，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Kallmünz 数据 522,312 字节，含 1,389 条道路要素和 565 条等高线；新增后 125 城、欧洲 96 城。全部 124 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 101,888,702 字节。

**雷根施陶夫批次（2026-12-23，第161轮第5批）**：由 scripts/build-regenstauf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N49_00_E012_00.tif 生成，中心/红点为 49.1240, 12.1278，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Regenstauf 数据 644,161 字节，含 2,027 条道路要素和 558 条等高线；新增后 126 城、欧洲 97 城。全部 125 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 102,532,863 字节。

**拉珀斯多夫批次（2026-12-23，第162轮第5批）**：由 scripts/build-lappersdorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.0515, 12.0877，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Lappersdorf 数据 901,825 字节，含 3,745 条道路要素和 473 条等高线；新增后 127 城、欧洲 98 城。全部 126 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 103,434,688 字节。

**多瑙施陶夫批次（2026-12-23，第163轮第5批）**：由 scripts/build-donaustauf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.0298, 12.2076，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Donaustauf 数据 687,037 字节，含 2,629 条道路要素和 435 条等高线；新增后 128 城、欧洲 99 城。全部 127 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 104,121,725 字节。

**沃尔特批次（2026-12-23，第164轮第5批）**：由 scripts/build-woerth-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.0012, 12.4042，采用 20m 等高距（弗兰肯瑞士丘陵口径）、RDP 0.0003、最短线长 200m。Woerth 数据 461,628 字节，含 1,319 条道路要素和 447 条等高线；新增后 129 城、欧洲 100 城。全部 128 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 104,583,353 字节。

**博根批次（2026-12-23，第165轮第5批）**：由 scripts/build-bogen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.9054, 12.6921，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Bogen 数据 554,980 字节，含 1,942 条道路要素和 489 条等高线；新增后 130 城、欧洲 101 城。全部 129 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 105,138,333 字节。

**普拉特灵批次（2026-12-23，第166轮第5批）**：由 scripts/build-plattling-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.7767, 12.8734，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Plattling 数据 500,357 字节，含 2,100 条道路要素和 367 条等高线；新增后 131 城、欧洲 102 城。全部 130 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 105,638,690 字节。

**奥斯特霍芬批次（2026-12-23，第167轮第5批）**：由 scripts/build-osterhofen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N48_00_E013_00.tif 生成，中心/红点为 48.7020, 13.0201，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Osterhofen 数据 417,960 字节，含 1,790 条道路要素和 230 条等高线；新增后 132 城、欧洲 103 城。全部 131 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 106,056,650 字节。

**菲尔斯霍芬批次（2026-12-23，第168轮第5批）**：由 scripts/build-vilshofen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6338, 13.1868，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Vilshofen 数据 590,705 字节，含 1,738 条道路要素和 562 条等高线；新增后 133 城、欧洲 104 城。全部 132 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 106,647,355 字节。

**豪岑贝格批次（2026-12-23，第169轮第5批）**：由 scripts/build-hauzenberg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6516, 13.6237，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Hauzenberg 数据 586,828 字节，含 1,454 条道路要素和 573 条等高线；新增后 134 城、欧洲 105 城。全部 133 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 107,234,183 字节。

**瓦尔德基兴批次（2026-12-23，第170轮第5批）**：由 scripts/build-waldkirchen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.7300, 13.6016，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Waldkirchen 数据 619,346 字节，含 1,634 条道路要素和 578 条等高线；新增后 135 城、欧洲 106 城。全部 134 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 107,853,529 字节。

**弗赖永批次（2026-12-23，第171轮第5批）**：由 scripts/build-freyung-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.8082, 13.5474，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Freyung 数据 598,460 字节，含 1,586 条道路要素和 545 条等高线；新增后 136 城、欧洲 107 城。全部 135 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 108,451,989 字节。

**格拉费瑙批次（2026-12-23，第172轮第5批）**：由 scripts/build-grafenau-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.8562, 13.3969，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Grafenau 数据 651,615 字节，含 1,717 条道路要素和 586 条等高线；新增后 137 城、欧洲 108 城。全部 136 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 109,103,604 字节。

**舍恩贝格批次（2026-12-23，第173轮第5批）**：由 scripts/build-schoenberg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.8397, 13.3377，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Schoenberg 数据 660,338 字节，含 1,657 条道路要素和 657 条等高线；新增后 138 城、欧洲 109 城。全部 137 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 109,763,942 字节。

**蒂特林批次（2026-12-23，第174轮第5批）**：由 scripts/build-tittling-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.7278, 13.3806，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Tittling 数据 678,406 字节，含 1,752 条道路要素和 705 条等高线；新增后 139 城、欧洲 110 城。全部 138 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 110,442,348 字节。

**埃京批次（2026-12-23，第175轮第5批）**：由 scripts/build-eging-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.7124, 13.2724，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Eging 数据 683,262 字节，含 1,756 条道路要素和 801 条等高线；新增后 140 城、欧洲 111 城。全部 139 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 111,125,610 字节。

**胡特图姆批次（2026-12-23，第176轮第5批）**：由 scripts/build-hutthurm-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6728, 13.4715，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Hutthurm 数据 647,161 字节，含 1,858 条道路要素和 626 条等高线；新增后 141 城、欧洲 112 城。全部 140 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 111,772,771 字节。

**萨尔茨韦格批次（2026-12-23，第177轮第5批）**：由 scripts/build-salzweg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6155, 13.4824，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Salzweg 数据 691,499 字节，含 2,141 条道路要素和 559 条等高线；新增后 142 城、欧洲 113 城。全部 141 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 112,464,270 字节。

**菲尔斯滕采尔批次（2026-12-23，第178轮第5批）**：由 scripts/build-fuerstenzell-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5216, 13.3175，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Fuerstenzell 数据 526,891 字节，含 1,740 条道路要素和 380 条等高线；新增后 143 城、欧洲 114 城。全部 142 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 112,991,161 字节。

**奥滕堡批次（2026-12-23，第179轮第5批）**：由 scripts/build-ortenburg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5550, 13.2233，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Ortenburg 数据 482,869 字节，含 1,372 条道路要素和 434 条等高线；新增后 144 城、欧洲 115 城。全部 143 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 113,474,030 字节。

**艾登巴赫批次（2026-12-23，第180轮第5批）**：由 scripts/build-aidenbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5833, 13.0833，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Aidenbach 数据 430,640 字节，含 1,273 条道路要素和 386 条等高线；新增后 145 城、欧洲 116 城。全部 144 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 113,904,670 字节。

**阿恩斯托夫批次（2026-12-23，第181轮第5批）**：由 scripts/build-arnstorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.5667, 12.8167，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Arnstorf 数据 504,307 字节，含 1,511 条道路要素和 514 条等高线；新增后 146 城、欧洲 117 城。全部 145 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 114,408,977 字节。

**伊萨尔河畔兰道批次（2026-12-23，第182轮第5批）**：由 scripts/build-landauisar-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6667, 12.7000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Landau an der Isar 数据 494,953 字节，含 1,767 条道路要素和 394 条等高线；新增后 147 城、欧洲 118 城。全部 146 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 114,903,930 字节。

**皮尔斯廷批次（2026-12-23，第183轮第5批）**：由 scripts/build-pilsting-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6500, 12.5667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Pilsting 数据 512,531 字节，含 1,793 条道路要素和 381 条等高线；新增后 148 城、欧洲 119 城。全部 147 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 115,416,461 字节。

**丁戈尔芬批次（2026-12-23，第184轮第5批）**：由 scripts/build-dingolfing-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6333, 12.5000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Dingolfing 数据 560,578 字节，含 1,909 条道路要素和 450 条等高线；新增后 149 城、欧洲 120 城。全部 148 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 115,977,039 字节。

**洛伊兴批次（2026-12-23，第185轮第5批）**：由 scripts/build-loiching-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6167, 12.4000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Loiching 数据 536,009 字节，含 1,782 条道路要素和 455 条等高线；新增后 150 城、欧洲 121 城。全部 149 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 116,513,048 字节。

**尼德艾希巴赫批次（2026-12-23，第186轮第5批）**：由 scripts/build-niederaichbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6000, 12.3167，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Niederaichbach 数据 510,667 字节，含 1,640 条道路要素和 454 条等高线；新增后 151 城、欧洲 122 城。全部 150 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 117,023,715 字节。

**埃森巴赫批次（2026-12-23，第187轮第5批）**：由 scripts/build-essenbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6167, 12.2167，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Essenbach 数据 558,827 字节，含 1,968 条道路要素和 424 条等高线；新增后 152 城、欧洲 123 城。全部 151 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 117,582,542 字节。

**埃尔戈尔丁批次（2026-12-23，第188轮第5批）**：由 scripts/build-ergolding-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.6333, 12.1500，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Ergolding 数据 540,242 字节，含 1,821 条道路要素和 425 条等高线；新增后 153 城、欧洲 124 城。全部 152 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 118,122,784 字节。

**阿尔特多夫批次（2026-12-23，第189轮第5批）**：由 scripts/build-altdorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.5833, 12.1000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Altdorf 数据 648,722 字节，含 2,383 条道路要素和 457 条等高线；新增后 154 城、欧洲 125 城。全部 153 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 118,771,506 字节。

**弗尔特批次（2026-12-23，第190轮第5批）**：由 scripts/build-furth-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif、N48_00_E012_00.tif 生成，中心/红点为 48.6167, 12.0333，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Furth 数据 529,539 字节，含 1,624 条道路要素和 478 条等高线；新增后 155 城、欧洲 126 城。全部 154 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 119,301,045 字节。

**魏米希尔批次（2026-12-24，第191轮第5批）**：由 scripts/build-weihmichl-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif、N48_00_E012_00.tif 生成，中心/红点为 48.6500, 11.9667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Weihmichl 数据 496,474 字节，含 1,416 条道路要素和 500 条等高线；新增后 156 城、欧洲 127 城。全部 155 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 119,797,519 字节。

**普费芬豪森批次（2026-12-24，第192轮第5批）**：由 scripts/build-pfeffenhausen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif、N48_00_E012_00.tif 生成，中心/红点为 48.6667, 11.9667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Pfeffenhausen 数据 481,840 字节，含 1,324 条道路要素和 492 条等高线；新增后 157 城、欧洲 128 城。全部 156 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 120,279,359 字节。

**迈因堡批次（2026-12-24，第193轮第5批）**：由 scripts/build-mainburg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.6500, 11.7833，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Mainburg 数据 573,171 字节，含 1,697 条道路要素和 535 条等高线；新增后 158 城、欧洲 129 城。全部 157 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 120,852,530 字节。

**沃尔恩扎赫批次（2026-12-24，第194轮第5批）**：由 scripts/build-wolnzach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.6000, 11.6333，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Wolnzach 数据 571,337 字节，含 1,801 条道路要素和 464 条等高线；新增后 159 城、欧洲 130 城。全部 158 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 121,423,867 字节。

**盖森费尔德批次（2026-12-24，第195轮第5批）**：由 scripts/build-geisenfeld-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.6833, 11.5833，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Geisenfeld 数据 514,381 字节，含 1,839 条道路要素和 431 条等高线；新增后 160 城、欧洲 131 城。全部 159 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 121,938,248 字节。

**赖歇茨霍芬批次（2026-12-24，第196轮第5批）**：由 scripts/build-reichertshofen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.6500, 11.4833，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Reichertshofen 数据 512,478 字节，含 2,001 条道路要素和 357 条等高线；新增后 161 城、欧洲 132 城。全部 160 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 122,450,726 字节。

**曼兴批次（2026-12-24，第197轮第5批）**：由 scripts/build-manching-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.7167, 11.5000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Manching 数据 669,909 字节，含 2,952 条道路要素和 394 条等高线；新增后 162 城、欧洲 133 城。全部 161 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 123,120,635 字节。

**格罗斯梅林批次（2026-12-24，第198轮第5批）**：由 scripts/build-grossmehring-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.7667, 11.5167，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Großmehring 数据 676,723 字节，含 3,016 条道路要素和 367 条等高线；新增后 163 城、欧洲 134 城。全部 162 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 123,797,358 字节。

**沃尔堡批次（2026-12-24，第199轮第5批）**：由 scripts/build-vohburg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.7667, 11.6167，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Vohburg an der Donau 数据 496,694 字节，含 1,802 条道路要素和 476 条等高线；新增后 164 城、欧洲 135 城。全部 163 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 124,294,052 字节。另修正曼兴 presets center/pin 为 48.7167, 11.5000（原误写赖歇茨霍芬坐标）。

**明希斯明斯特批次（2026-12-24，第200轮第5批）**：由 scripts/build-muenchsmuenster-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.7667, 11.7000，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Münchsmünster 数据 519,008 字节，含 1,755 条道路要素和 551 条等高线；新增后 165 城、欧洲 136 城。全部 164 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 124,813,060 字节。

**多瑙河畔诺伊施塔特批次（2026-12-24，第201轮第5批）**：由 scripts/build-neustadtdonau-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.8167, 11.7667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Neustadt an der Donau 数据 523,450 字节，含 1,920 条道路要素和 454 条等高线；新增后 166 城、欧洲 137 城。全部 165 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 125,336,510 字节。

**凯尔海姆批次（2026-12-24，第202轮第5批）**：由 scripts/build-kelheim-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.9167, 11.8667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Kelheim 数据 565,762 字节，含 1,700 条道路要素和 535 条等高线；新增后 167 城、欧洲 138 城。全部 166 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 125,902,272 字节。

**多瑙河畔萨尔批次（2026-12-24，第203轮第5批）**：由 scripts/build-saaldonau-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif 生成，中心/红点为 48.9167, 11.9500，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Saal an der Donau 数据 522,829 字节，含 1,806 条道路要素和 416 条等高线；新增后 168 城、欧洲 139 城。全部 167 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 126,425,101 字节。

**巴特阿巴赫批次（2026-12-24，第204轮第5批）**：由 scripts/build-badabbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E011_00.tif、N48_00_E012_00.tif 生成，中心/红点为 48.9333, 12.0500，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Bad Abbach 数据 647,586 字节，含 2,266 条道路要素和 476 条等高线；新增后 169 城、欧洲 140 城。全部 168 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 127,072,687 字节。

**特格恩海姆批次（2026-12-24，第205轮第5批）**：由 scripts/build-tegernheim-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 48.9667, 12.1667，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Tegernheim 数据 787,112 字节，含 3,431 条道路要素和 403 条等高线；新增后 170 城、欧洲 141 城。全部 169 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 127,859,799 字节。

**多瑙河畔巴赫批次（2026-12-24，第206轮第5批）**：由 scripts/build-bachdonau-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 49.0210, 12.3032，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Bach an der Donau 数据 500,231 字节，含 1,611 条道路要素和 403 条等高线；新增后 171 城、欧洲 142 城。全部 170 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 128,360,030 字节。

**基尔希罗特批次（2026-12-24，第207轮第5批）**：由 scripts/build-kirchroth-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 48.9513, 12.5448，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Kirchroth 数据 609,815 字节，含 1,972 条道路要素和 600 条等高线；新增后 172 城、欧洲 143 城。全部 171 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 128,969,845 字节。

**帕克斯泰滕批次（2026-12-24，第208轮第5批）**：由 scripts/build-parkstetten-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 48.9178, 12.5957，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Parkstetten 数据 603,689 字节，含 2,169 条道路要素和 590 条等高线；新增后 173 城、欧洲 144 城。全部 172 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 129,573,534 字节。

**施瓦察赫批次（2026-12-24，第209轮第5批）**：由 scripts/build-schwarzach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N49_00_E012_00.tif 生成，中心/红点为 48.9152, 12.8133，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Schwarzach 数据 536,861 字节，含 1,428 条道路要素和 529 条等高线；新增后 174 城、欧洲 145 城。全部 173 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 130,110,395 字节。

**梅滕批次（2026-12-24，第210轮第5批）**：由 scripts/build-metten-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif 生成，中心/红点为 48.8549, 12.9155，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Metten 数据 642,576 字节，含 2,244 条道路要素和 486 条等高线；新增后 175 城、欧洲 146 城。全部 174 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 130,752,971 字节。

**尼德拉尔泰希批次（2026-12-24，第211轮第5批）**：由 scripts/build-niederalteich-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N48_00_E013_00.tif 生成，中心/红点为 48.7656, 13.0254，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Niederalteich 数据 540,963 字节，含 2,123 条道路要素和 331 条等高线；新增后 176 城、欧洲 147 城。全部 175 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 131,293,934 字节。

**亨格斯贝格批次（2026-12-24，第212轮第5批）**：由 scripts/build-hengersberg-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N48_00_E013_00.tif 生成，中心/红点为 48.7737, 13.0515，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Hengersberg 数据 571,086 字节，含 2,020 条道路要素和 424 条等高线；新增后 177 城、欧洲 148 城。全部 176 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 131,865,020 字节。

**温策尔批次（2026-12-24，第213轮第5批）**：由 scripts/build-winzer-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E012_00.tif、N48_00_E013_00.tif 生成，中心/红点为 48.7239, 13.0760，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Winzer 数据 502,071 字节，含 1,921 条道路要素和 346 条等高线；新增后 178 城、欧洲 149 城。全部 177 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 132,367,091 字节。

**霍夫基尔兴批次（2026-12-24，第214轮第5批）**：由 scripts/build-hofkirchen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6780, 13.1182，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Hofkirchen 数据 525,544 字节，含 1,809 条道路要素和 393 条等高线；新增后 179 城、欧洲 150 城。全部 178 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 132,892,635 字节。

**温多夫批次（2026-12-24，第215轮第5批）**：由 scripts/build-windorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6238, 13.2253，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Windorf 数据 614,132 字节，含 1,751 条道路要素和 613 条等高线；新增后 180 城、欧洲 151 城。全部 179 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 133,506,767 字节。

**奥特斯基尔兴批次（2026-12-24，第216轮第5批）**：由 scripts/build-otterskirchen-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6233, 13.2919，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Otterskirchen 数据 599,856 字节，含 1,580 条道路要素和 658 条等高线；新增后 181 城、欧洲 152 城。全部 180 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 134,106,623 字节。

**蒂芬巴赫批次（2026-12-24，第217轮第5批）**：由 scripts/build-tiefenbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.6238, 13.3995，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Tiefenbach 数据 709,598 字节，含 2,269 条道路要素和 551 条等高线；新增后 182 城、欧洲 153 城。全部 181 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 134,816,221 字节。

**奥伯恩策尔批次（2026-12-24，第218轮第5批）**：由 scripts/build-obernzell-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5550, 13.6361，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Obernzell 数据 473,482 字节，含 848 条道路要素和 558 条等高线；新增后 183 城、欧洲 154 城。全部 182 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 135,289,703 字节。

**昂特格里斯巴赫批次（2026-12-24，第219轮第5批）**：由 scripts/build-untergriesbach-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5735, 13.6679，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Untergriesbach 数据 509,613 字节，含 1,060 条道路要素和 535 条等高线；新增后 184 城、欧洲 155 城。全部 183 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 135,799,316 字节。

**戈特斯多夫批次（2026-12-24，第220轮第5批）**：由 scripts/build-gottsdorf-city.py 使用本地巴伐利亚 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5330, 13.7308，采用 20m 等高距（巴伐利亚森林丘陵口径）、RDP 0.0003、最短线长 200m。Gottsdorf 数据 456,409 字节，含 745 条道路要素和 522 条等高线；新增后 185 城、欧洲 156 城。全部 184 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 136,255,725 字节。

**恩格尔哈茨策尔批次（2026-12-24，第221轮第5批）**：由 scripts/build-engelhartszell-city.py 使用本地奥地利 PBF（austria-latest.osm.pbf，818,745,482 字节，2026-12-24 自 Geofabrik 下载入本地包库，此后奥地利城市全程本地切块）与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.5052, 13.7326，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Engelhartszell 数据 612,953 字节，含 1,623 条道路要素和 532 条等高线；新增后 186 城、欧洲 157 城，为首个奥地利预设（presetSearch COUNTRY_CN 同步补 Austria→奥地利）。全部 185 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 136,868,678 字节。

**尼德兰纳批次（2026-12-24，第222轮第5批）**：由 scripts/build-niederranna-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.4688, 13.7888，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Niederranna 数据 637,269 字节，含 1,867 条道路要素和 533 条等高线；新增后 187 城、欧洲 158 城。全部 186 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 137,505,947 字节。

**韦塞努费尔批次（2026-12-24，第223轮第5批）**：由 scripts/build-wesenufer-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.4593, 13.8087，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Wesenufer 数据 639,977 字节，含 1,903 条道路要素和 524 条等高线；新增后 188 城、欧洲 159 城。全部 187 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 138,145,924 字节。

**海巴赫批次（2026-12-24，第224轮第5批）**：由 scripts/build-haibach-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif 生成，中心/红点为 48.4098, 13.9166，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Haibach ob der Donau 数据 603,668 字节，含 1,711 条道路要素和 443 条等高线；新增后 189 城、欧洲 160 城。全部 188 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 138,749,592 字节。

**阿沙赫批次（2026-12-24，第225轮第5批）**：由 scripts/build-aschach-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3620, 14.0191，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Aschach an der Donau 数据 583,848 字节，含 1,807 条道路要素和 454 条等高线；新增后 190 城、欧洲 161 城。全部 189 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 139,333,440 字节。

**费尔德基兴批次（2026-12-24，第226轮第5批）**：由 scripts/build-feldkirchen-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3449, 14.0534，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Feldkirchen an der Donau 数据 574,353 字节，含 1,907 条道路要素和 461 条等高线；新增后 191 城、欧洲 162 城。全部 190 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 139,907,793 字节。

**戈尔德沃特批次（2026-12-24，第227轮第5批）**：由 scripts/build-goldwoerth-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3312, 14.0994，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Goldwörth 数据 576,257 字节，含 1,929 条道路要素和 453 条等高线；新增后 192 城、欧洲 163 城。全部 191 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 140,484,050 字节。

**瓦尔丁批次（2026-12-24，第228轮第5批）**：由 scripts/build-walding-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3513, 14.1614，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Walding 数据 626,928 字节，含 1,733 条道路要素和 551 条等高线；新增后 193 城、欧洲 164 城。全部 192 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 141,110,978 字节。

**奥滕斯海姆批次（2026-12-24，第229轮第5批）**：由 scripts/build-ottensheim-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3319, 14.1757，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ottensheim 数据 642,830 字节，含 1,941 条道路要素和 480 条等高线；新增后 194 城、欧洲 165 城。全部 193 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 141,753,808 字节。

**普赫瑙批次（2026-12-24，第230轮第5批）**：由 scripts/build-puchenau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E013_00.tif、N48_00_E014_00.tif 生成，中心/红点为 48.3116, 14.2406，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Puchenau 数据 995,184 字节，含 3,861 条道路要素和 514 条等高线；新增后 195 城、欧洲 166 城。全部 194 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 142,748,992 字节。

**林茨批次（2026-12-24，第231轮第5批）**：由 scripts/build-linz-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.3059, 14.2862，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Linz 数据 1,014,093 字节，含 3,900 条道路要素和 574 条等高线；新增后 196 城、欧洲 167 城。全部 195 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 143,763,085 字节。

**施泰雷格批次（2026-12-24，第232轮第5批）**：由 scripts/build-steyregg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2858, 14.3722，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Steyregg 数据 947,206 字节，含 3,669 条道路要素和 641 条等高线；新增后 197 城、欧洲 168 城。全部 196 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 144,710,291 字节。

**卢夫滕贝格批次（2026-12-24，第233轮第5批）**：由 scripts/build-luftenberg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2730, 14.4144，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Luftenberg 数据 678,158 字节，含 2,401 条道路要素和 525 条等高线；新增后 198 城、欧洲 169 城。全部 197 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 145,388,449 字节。

**圣格奥尔根批次（2026-12-25，第234轮第5批）**：由 scripts/build-st-georgen-an-der-gusen-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2718, 14.4485，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。St. Georgen an der Gusen 数据 622,640 字节，含 2,214 条道路要素和 487 条等高线；新增后 199 城、欧洲 170 城。全部 198 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 146,011,089 字节。

**兰根施泰因批次（2026-12-25，第235轮第5批）**：由 scripts/build-langenstein-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2513, 14.4821，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Langenstein 数据 608,801 字节，含 2,295 条道路要素和 437 条等高线；新增后 200 城、欧洲 171 城。全部 199 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 146,619,890 字节。

**毛特豪森批次（2026-12-25，第236轮第5批）**：由 scripts/build-mauthausen-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2404, 14.5163，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Mauthausen 数据 611,800 字节，含 2,354 条道路要素和 427 条等高线；新增后 201 城、欧洲 172 城。全部 200 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 147,231,690 字节。

**里德批次（2026-12-25，第237轮第5批）**：由 scripts/build-ried-in-der-riedmark-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2702, 14.5292，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ried in der Riedmark 数据 597,919 字节，含 2,127 条道路要素和 450 条等高线；新增后 202 城、欧洲 173 城。全部 201 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 147,829,609 字节。

**施韦特贝格批次（2026-12-25，第238轮第5批）**：由 scripts/build-schwertberg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2741, 14.5818，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Schwertberg 数据 600,481 字节，含 1,940 条道路要素和 487 条等高线；新增后 203 城、欧洲 174 城。全部 202 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 148,430,090 字节。

**佩尔格批次（2026-12-25，第239轮第5批）**：由 scripts/build-perg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2501, 14.6338，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Perg 数据 617,572 字节，含 1,832 条道路要素和 615 条等高线；新增后 204 城、欧洲 175 城。全部 203 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 149,047,662 字节。同批修正里德（Ried in der Riedmark）预设 center/pin：由误填的毛特豪森坐标 48.2404, 14.5163 改为 48.2702, 14.5292。

**阿尔宾批次（2026-12-25，第240轮第5批）**：由 scripts/build-arbing-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2285, 14.7036，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Arbing 数据 602,653 字节，含 1,729 条道路要素和 646 条等高线；新增后 205 城、欧洲 176 城。全部 204 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 149,650,315 字节。

**鲍姆加滕贝格批次（2026-12-25，第241轮第5批）**：由 scripts/build-baumgartenberg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2092, 14.7452，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Baumgartenberg 数据 582,256 字节，含 1,711 条道路要素和 615 条等高线；新增后 206 城、欧洲 177 城。全部 205 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 150,232,571 字节。

**萨克森批次（2026-12-25，第242轮第5批）**：由 scripts/build-saxen-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2080, 14.7895，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Saxen 数据 628,318 字节，含 1,784 条道路要素和 640 条等高线；新增后 207 城、欧洲 178 城。全部 206 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 150,860,889 字节。

**格赖因批次（2026-12-25，第243轮第5批）**：由 scripts/build-grein-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2272, 14.8552，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Grein 数据 676,716 字节，含 1,481 条道路要素和 771 条等高线；新增后 208 城、欧洲 179 城。全部 207 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 151,537,605 字节。

**圣尼古拉批次（2026-12-25，第244轮第5批）**：由 scripts/build-st-nikola-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2332, 14.9057，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。St. Nikola an der Donau 数据 703,016 字节，含 1,346 条道路要素和 829 条等高线；新增后 209 城、欧洲 180 城。全部 208 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 152,240,621 字节。

**瓦尔德豪森批次（2026-12-25，第245轮第5批）**：由 scripts/build-waldhausen-im-strudengau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif 生成，中心/红点为 48.2731, 14.9480，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Waldhausen im Strudengau 数据 592,665 字节，含 1,008 条道路要素和 727 条等高线；新增后 210 城、欧洲 181 城。全部 209 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 152,833,286 字节。

**内希灵批次（2026-12-25，第246轮第5批）**：由 scripts/build-noechling-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif、N48_00_E015_00.tif 生成，中心/红点为 48.2242, 14.9830，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Nöchling 数据 645,703 字节，含 1,328 条道路要素和 653 条等高线；新增后 211 城、欧洲 182 城。全部 210 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 153,478,989 字节。

**韦恩斯批次（2026-12-25，第247轮第5批）**：由 scripts/build-weins-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif、N48_00_E015_00.tif 生成，中心/红点为 48.1998, 15.0299，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Weins 数据 681,607 字节，含 1,942 条道路要素和 527 条等高线；新增后 212 城、欧洲 183 城。全部 211 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 154,160,596 字节。

**霍夫阿姆特普里尔批次（2026-12-25，第248轮第5批）**：由 scripts/build-hofamt-priel-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif、N48_00_E015_00.tif 生成，中心/红点为 48.1967, 15.0774，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Hofamt Priel 数据 705,137 字节，含 2,275 条道路要素和 489 条等高线；新增后 213 城、欧洲 184 城。全部 212 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 154,865,733 字节。

**佩尔森博伊格批次（2026-12-25，第249轮第5批）**：由 scripts/build-persenbeug-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif、N48_00_E015_00.tif 生成，中心/红点为 48.1864, 15.0859，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Persenbeug 数据 701,279 字节，含 2,306 条道路要素和 494 条等高线；新增后 214 城、欧洲 185 城。全部 213 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 155,567,012 字节。

**泽森施泰因批次（2026-12-25，第250轮第5批）**：由 scripts/build-saeusenstein-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E014_00.tif、N48_00_E015_00.tif 生成，中心/红点为 48.1915, 15.1170，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Säusenstein 数据 669,217 字节，含 2,275 条道路要素和 453 条等高线；新增后 215 城、欧洲 186 城。全部 214 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 156,236,229 字节。

**多瑙河畔马尔巴赫批次（2026-12-25，第251轮第5批）**：由 scripts/build-marbach-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2143, 15.1508，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Marbach an der Donau 数据 661,578 字节，含 2,178 条道路要素和 476 条等高线；新增后 216 城、欧洲 187 城。全部 215 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 156,897,807 字节。

**小珀赫拉恩批次（2026-12-25，第252轮第5批）**：由 scripts/build-klein-poechlarn-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2186, 15.2161，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Klein-Pöchlarn 数据 589,771 字节，含 1,704 条道路要素和 547 条等高线；新增后 217 城、欧洲 188 城。全部 216 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 157,487,578 字节。

**珀赫拉恩批次（2026-12-25，第253轮第5批）**：由 scripts/build-poechlarn-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2092, 15.2269，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Pöchlarn 数据 601,114 字节，含 1,841 条道路要素和 505 条等高线；新增后 218 城、欧洲 189 城。全部 217 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 158,088,692 字节。

**克鲁姆努斯鲍姆批次（2026-12-25，第253轮第5批）**：由 scripts/build-krummnussbaum-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.1936, 15.2986，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Krummnußbaum 数据 632,286 字节，含 2,118 条道路要素和 475 条等高线；新增后 219 城、欧洲 190 城。全部 218 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 158,720,978 字节。

**莱本批次（2026-12-25，第253轮第5批）**：由 scripts/build-leiben-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2183, 15.3258，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Leiben 数据 648,625 字节，含 1,988 条道路要素和 498 条等高线；新增后 220 城、欧洲 191 城。全部 219 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 159,369,603 字节。

**梅尔克批次（2026-12-25，第254轮第5批）**：由 scripts/build-melk-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2272, 15.337，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Melk 数据 683,727 字节，含 2,113 条道路要素和 515 条等高线；新增后 221 城、欧洲 192 城。全部 220 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 160,053,330 字节。

**舍恩比赫尔批次（2026-12-25，第254轮第5批）**：由 scripts/build-schoenbuehel-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2553, 15.373，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Schönbühel an der Donau 数据 702,666 字节，含 2,041 条道路要素和 535 条等高线；新增后 222 城、欧洲 193 城。全部 221 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 160,755,996 字节。

**阿格斯巴赫批次（2026-12-25，第254轮第5批）**：由 scripts/build-aggsbach-markt-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.2937, 15.4012，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Aggsbach Markt 数据 656,348 字节，含 1,526 条道路要素和 507 条等高线；新增后 223 城、欧洲 194 城。全部 222 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 161,412,344 字节。

**施皮茨批次（2026-12-25，第255轮第5批）**：由 scripts/build-spitz-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3608, 15.4134，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Spitz 数据 615,957 字节，含 1,203 条道路要素和 516 条等高线；新增后 224 城、欧洲 195 城。全部 223 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 162,028,301 字节。

**魏森基兴批次（2026-12-25，第255轮第5批）**：由 scripts/build-weissenkirchen-in-der-wachau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3973, 15.4696，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Weißenkirchen in der Wachau 数据 569,566 字节，含 961 条道路要素和 562 条等高线；新增后 225 城、欧洲 196 城。全部 224 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 162,597,867 字节。

**迪恩施泰因批次（2026-12-25，第255轮第5批）**：由 scripts/build-duernstein-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3954, 15.5203，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Dürnstein 数据 679,721 字节，含 1,809 条道路要素和 480 条等高线；新增后 226 城、欧洲 197 城。全部 225 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 163,277,588 字节。

**克雷姆斯批次（2026-12-25，第256轮第5批）**：由 scripts/build-krems-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.4108, 15.6004，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Krems an der Donau 数据 706,003 字节，含 2,498 条道路要素和 438 条等高线；新增后 227 城、欧洲 198 城。全部 226 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 163,983,591 字节。

**毛特恩批次（2026-12-25，第256轮第5批）**：由 scripts/build-mautern-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3938, 15.5789，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Mautern an der Donau 数据 704,463 字节，含 2,327 条道路要素和 436 条等高线；新增后 228 城、欧洲 199 城。全部 227 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 164,688,054 字节。

**特赖斯毛尔批次（2026-12-25，第256轮第5批）**：由 scripts/build-traismauer-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3499, 15.7442，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Traismauer 数据 580,435 字节，含 2,283 条道路要素和 413 条等高线；新增后 229 城、欧洲 200 城。全部 228 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 165,268,489 字节。

**茨文滕多夫批次（2026-12-25，第257轮第5批）**：由 scripts/build-zwentendorf-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif 生成，中心/红点为 48.3451, 15.9090，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Zwentendorf an der Donau 数据 456,715 字节，含 1,884 条道路要素和 360 条等高线；新增后 230 城、欧洲 201 城。全部 229 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 165,725,204 字节。

**图尔恩批次（2026-12-25，第257轮第5批）**：由 scripts/build-tulln-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E015_00.tif、N48_00_E016_00.tif 生成，中心/红点为 48.3312, 16.0518，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Tulln an der Donau 数据 619,238 字节，含 2,399 条道路要素和 484 条等高线；新增后 231 城、欧洲 202 城。全部 230 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 166,344,442 字节。

**克洛斯特新堡批次（2026-12-25，第257轮第5批）**：由 scripts/build-klosterneuburg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.3050, 16.3238，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Klosterneuburg 数据 921,660 字节，含 3,790 条道路要素和 357 条等高线；新增后 232 城、欧洲 203 城。全部 231 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 167,266,102 字节。

**维也纳批次（2026-12-25，第258轮第5批）**：由 scripts/build-vienna-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.2084, 16.3725，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Vienna 数据 1,957,681 字节，含 9,261 条道路要素和 630 条等高线；新增后 233 城、欧洲 204 城。全部 232 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 169,223,783 字节。

**施韦夏特批次（2026-12-25，第258轮第5批）**：由 scripts/build-schwechat-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.1397, 16.4780，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Schwechat 数据 871,597 字节，含 3,772 条道路要素和 501 条等高线；新增后 234 城、欧洲 205 城。全部 233 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 170,095,380 字节。

**菲沙门德批次（2026-12-25，第258轮第5批）**：由 scripts/build-fischamend-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.1186, 16.6113，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Fischamend 数据 445,528 字节，含 1,662 条道路要素和 397 条等高线；新增后 235 城、欧洲 206 城。全部 234 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 170,540,908 字节。

**佩特罗内尔-卡尔农通批次（2026-12-25，第259轮第5批）**：由 scripts/build-petronell-carnuntum-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.1141, 16.8658，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Petronell-Carnuntum 数据 407,634 字节，含 1,562 条道路要素和 316 条等高线；新增后 236 城、欧洲 207 城。全部 235 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 170,948,542 字节。

**巴特多伊奇-阿尔滕堡批次（2026-12-25，第259轮第5批）**：由 scripts/build-bad-deutsch-altenburg-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif 生成，中心/红点为 48.1342, 16.9059，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Bad Deutsch-Altenburg 数据 400,943 字节，含 1,316 条道路要素和 399 条等高线；新增后 237 城、欧洲 208 城。全部 236 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 171,349,485 字节。

**海恩堡批次（2026-12-25，第259轮第5批）**：由 scripts/build-hainburg-an-der-donau-city.py 使用本地奥地利 PBF 与 DEM 瓦片 N48_00_E016_00.tif+N48_00_E017_00.tif（bbox 跨 17°E，E017 经代理补下入包库）生成，中心/红点为 48.1466, 16.9422，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Hainburg an der Donau 数据 434,506 字节，含 1,301 条道路要素和 443 条等高线；新增后 238 城、欧洲 209 城。全部 237 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 171,783,991 字节。

**布拉迪斯拉发批次（2026-12-25，第260轮第5批）**：由 scripts/build-bratislava-city.py 使用本地斯洛伐克 PBF（经 VM 下载入包库，mini 7890 代理暂不可用）与 DEM 瓦片 N48_00_E017_00.tif 生成，中心/红点为 48.1435, 17.1083，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Bratislava 数据 1,147,278 字节，含 4,794 条道路要素和 767 条等高线；新增后 239 城、欧洲 210 城。全部 238 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 172,931,269 字节。

**沙莫林批次（2026-12-25，第260轮第5批）**：由 scripts/build-samorin-city.py 使用本地斯洛伐克 PBF（经 VM 下载入包库，mini 7890 代理暂不可用）与 DEM 瓦片 N48_00_E017_00.tif 生成，中心/红点为 48.0276, 17.3116，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Šamorín 数据 308,918 字节，含 1,636 条道路要素和 62 条等高线；新增后 240 城、欧洲 211 城。全部 239 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 173,240,187 字节。

**杜纳伊斯卡斯特雷达批次（2026-12-25，第260轮第5批）**：由 scripts/build-dunajska-streda-city.py 使用本地斯洛伐克 PBF（经 VM 下载入包库，mini 7890 代理暂不可用）与 DEM 瓦片 N48_00_E017_00.tif 生成，中心/红点为 47.9956, 17.6163，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Dunajská Streda 数据 309,851 字节，含 1,636 条道路要素和 72 条等高线；新增后 241 城、欧洲 212 城。全部 240 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 173,550,038 字节。

**大梅杰尔批次（2026-12-25，第261轮第5批）**：由 scripts/build-velky-meder-city.py 使用本地斯洛伐克 PBF 与 DEM 瓦片 N47_00_E017_00.tif（VM 裁剪窗口入包库，mini 7890 代理暂不可用）生成，中心/红点为 47.8558, 17.7694，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Veľký Meder 数据 122,352 字节，含 643 条道路要素和 25 条等高线；新增后 242 城、欧洲 213 城。全部 241 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 173,672,390 字节。

**科马尔诺批次（2026-12-25，第261轮第5批）**：由 scripts/build-komarno-city.py 使用本地斯洛伐克 PBF 与 DEM 瓦片 N47_00_E018_00.tif（VM 裁剪窗口入包库，mini 7890 代理暂不可用）生成，中心/红点为 47.7574, 18.1298，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Komárno 数据 228,409 字节，含 979 条道路要素和 176 条等高线；新增后 243 城、欧洲 214 城。全部 242 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 173,900,799 字节。

**施图罗沃批次（2026-12-25，第261轮第5批）**：由 scripts/build-sturovo-city.py 使用本地斯洛伐克 PBF 与 DEM 瓦片 N47_00_E018_00.tif（VM 裁剪窗口入包库，mini 7890 代理暂不可用）生成，中心/红点为 47.7978, 18.7159，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Štúrovo 数据 235,039 字节，含 575 条道路要素和 251 条等高线；新增后 244 城、欧洲 215 城。全部 243 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 174,135,838 字节。

**埃斯泰尔戈姆批次（2026-12-26，第262轮第5批）**：由 scripts/build-esztergom-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.7851, 18.7403，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Esztergom 数据 490,124 字节，含 1,769 条道路要素和 294 条等高线；新增后 245 城、欧洲 216 城。全部 244 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 174,625,962 字节。

**维谢格拉德批次（2026-12-26，第262轮第5批）**：由 scripts/build-visegrad-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif、N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.7846, 18.9703，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Visegrád 数据 556,270 字节，含 1,542 条道路要素和 396 条等高线；新增后 246 城、欧洲 217 城。全部 245 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 175,182,232 字节。

**瓦茨批次（2026-12-26，第262轮第5批）**：由 scripts/build-vac-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.7783, 19.1278，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Vác 数据 481,872 字节，含 1,806 条道路要素和 305 条等高线；新增后 247 城、欧洲 218 城。全部 246 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 175,664,104 字节。

**圣安德烈批次（2026-12-26，第263轮第5批）**：由 scripts/build-szentendre-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.6678, 19.076，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Szentendre 数据 578,378 字节，含 2,362 条道路要素和 306 条等高线；新增后 248 城、欧洲 219 城。全部 247 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 176,242,482 字节。

**布达佩斯批次（2026-12-26，第263轮第5批）**：由 scripts/build-budapest-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.4979, 19.0402，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Budapest 数据 1,830,717 字节，含 8,784 条道路要素和 529 条等高线；新增后 249 城、欧洲 220 城。全部 248 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 178,073,199 字节。

**埃尔德批次（2026-12-26，第263轮第5批）**：由 scripts/build-erd-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif、N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.3772, 18.9214，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Érd 数据 684,822 字节，含 3,031 条道路要素和 319 条等高线；新增后 250 城、欧洲 221 城。全部 249 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 178,758,021 字节。

**绍兹豪隆包陶批次（2026-12-26，第264轮第5批）**：由 scripts/build-szazhalombatta-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif、N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.3172, 18.9121，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Százhalombatta 数据 537,632 字节，含 2,103 条道路要素和 439 条等高线；新增后 251 城、欧洲 222 城。全部 250 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 179,295,653 字节。

**埃尔奇批次（2026-12-26，第264轮第5批）**：由 scripts/build-ercsi-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif、N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.2520, 18.8984，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ercsi 数据 420,726 字节，含 1,359 条道路要素和 490 条等高线；新增后 252 城、欧洲 223 城。全部 251 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 179,716,379 字节。

**阿多尼批次（2026-12-26，第264轮第5批）**：由 scripts/build-adony-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N47_00_E018_00.tif、N47_00_E019_00.tif（VM 裁剪窗口入包库）生成，中心/红点为 47.1209, 18.8631，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Adony 数据 328,701 字节，含 1,114 条道路要素和 369 条等高线；新增后 253 城、欧洲 224 城。全部 252 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 180,045,080 字节。

**拉察尔马什批次（2026-12-26，第265轮第5批）**：由 scripts/build-racalmas-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N47_00_E018_00.tif、N46_00_E019_00.tif、N47_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 47.0259, 18.9393，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Rácalmás 数据 453,913 字节，含 1,766 条道路要素和 402 条等高线；新增后 254 城、欧洲 225 城。全部 253 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 180,498,993 字节。

**多瑙新城批次（2026-12-26，第265轮第5批）**：由 scripts/build-dunaujvaros-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N47_00_E018_00.tif、N46_00_E019_00.tif、N47_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 46.9649, 18.9405，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Dunaújváros 数据 446,202 字节，含 1,857 条道路要素和 312 条等高线；新增后 255 城、欧洲 226 城。全部 254 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 180,945,195 字节。

**多瑙费尔德瓦尔批次（2026-12-26，第265轮第5批）**：由 scripts/build-dunafoldvar-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N47_00_E018_00.tif、N46_00_E019_00.tif、N47_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 46.8104, 18.9223，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Dunaföldvár 数据 284,155 字节，含 1,043 条道路要素和 248 条等高线；新增后 256 城、欧洲 227 城。全部 255 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 181,229,350 字节。

**帕克什批次（2026-12-26，第266轮第5批）**：由 scripts/build-paks-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N46_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 46.6229, 18.8589，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Paks 数据 278,049 字节，含 923 条道路要素和 292 条等高线；新增后 257 城、欧洲 228 城。全部 256 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 181,507,399 字节。

**卡洛乔批次（2026-12-26，第266轮第5批）**：由 scripts/build-kalocsa-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N46_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 46.523, 18.9825，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Kalocsa 数据 179,377 字节，含 836 条道路要素和 96 条等高线；新增后 258 城、欧洲 229 城。全部 257 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 181,686,776 字节。

**包姚批次（2026-12-26，第266轮第5批）**：由 scripts/build-baja-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N46_00_E018_00.tif、N46_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 46.1785, 18.9517，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Baja 数据 337,596 字节，含 1,080 条道路要素和 421 条等高线；新增后 259 城、欧洲 230 城。全部 258 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,024,372 字节。

**莫哈奇批次（2026-12-26，第267轮第5批）**：由 scripts/build-mohacs-city.py 使用本地匈牙利 PBF（成都代理经 movisda 镜像下载入包库，302,428,091 字节）与 DEM 瓦片 N45_00_E018_00.tif、N46_00_E018_00.tif（裁剪窗口入包库）生成，中心/红点为 45.9934, 18.6821，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Mohács 数据 213,951 字节，含 719 条道路要素和 229 条等高线；新增后 260 城、欧洲 231 城。全部 259 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,238,323 字节。

**巴蒂纳批次（2026-12-26，第267轮第5批）**：由 scripts/build-batina-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E018_00.tif（裁剪窗口入包库）生成，中心/红点为 45.8500, 18.8513，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Batina 数据 159,619 字节，含 277 条道路要素和 307 条等高线；新增后 261 城、欧洲 232 城。全部 260 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,397,942 字节。

**兹马耶瓦茨批次（2026-12-26，第267轮第5批）**：由 scripts/build-zmajevac-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E018_00.tif（裁剪窗口入包库）生成，中心/红点为 45.7999, 18.8062，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Zmajevac 数据 166,949 字节，含 349 条道路要素和 267 条等高线；新增后 262 城、欧洲 233 城。全部 261 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,564,891 字节。

**苏扎批次（2026-12-26，第268轮第5批）**：由 scripts/build-suza-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E018_00.tif（裁剪窗口入包库）生成，中心/红点为 45.7822, 18.7761，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Suza 数据 149,418 字节，含 368 条道路要素和 172 条等高线；新增后 263 城、欧洲 234 城。全部 262 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,714,309 字节。

**克涅热维维诺格拉迪批次（2026-12-26，第268轮第5批）**：由 scripts/build-knezevi-vinogradi-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E018_00.tif（裁剪窗口入包库）生成，中心/红点为 45.7502, 18.7336，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Kneževi Vinogradi 数据 136,317 字节，含 370 条道路要素和 118 条等高线；新增后 264 城、欧洲 235 城。全部 263 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 182,850,626 字节。

**武科瓦尔批次（2026-12-26，第268轮第5批）**：由 scripts/build-vukovar-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E018_00.tif、N45_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 45.3444, 19.0024，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Vukovar 数据 235,313 字节，含 715 条道路要素和 317 条等高线；新增后 265 城、欧洲 236 城。全部 264 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 183,085,939 字节。

**伊洛克批次（2026-12-26，第269轮第5批）**：由 scripts/build-ilok-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 45.2239, 19.3751，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ilok 数据 211,722 字节，含 308 条道路要素和 318 条等高线；新增后 266 城、欧洲 237 城。全部 265 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 183,297,661 字节。

**巴奇卡帕兰卡批次（2026-12-26，第269轮第5批）**：由 scripts/build-backa-palanka-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 45.2501, 19.3829，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Bačka Palanka 数据 252,672 字节，含 694 条道路要素和 283 条等高线；新增后 267 城、欧洲 238 城。全部 266 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 183,550,333 字节。

**伊洛克批次（2026-12-26，第269轮第5批）**：由 scripts/build-ilok-city.py 使用本地克罗地亚 PBF（成都代理经 Geofabrik 下载入包库，203,191,795 字节）与 DEM 瓦片 N45_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 45.2239, 19.3751，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Ilok 数据 211,722 字节，含 308 条道路要素和 318 条等高线；新增后 266 城、欧洲 237 城。全部 266 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 183,550,333 字节。

**诺维萨德批次（2026-12-26，第269轮第5批）**：由 scripts/build-novi-sad-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E019_00.tif（裁剪窗口入包库）生成，中心/红点为 45.2551, 19.8452，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Novi Sad 数据 959,769 字节，含 3577 条道路要素和 699 条等高线；新增后 268 城、欧洲 239 城。全部 267 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 184,510,102 字节。

**斯雷姆斯基卡尔洛夫齐批次（2026-12-26，第270轮第5批）**：由 scripts/build-sremski-karlovci-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E019_00.tif、N45_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 45.2030, 19.9338，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Sremski Karlovci 数据 584,466 字节，含 2006 条道路要素和 333 条等高线；新增后 269 城、欧洲 240 城。全部 268 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 185,094,568 字节。

**贝什卡批次（2026-12-26，第270轮第5批）**：由 scripts/build-beska-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 45.1300, 20.0674，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Beška 数据 230,308 字节，含 823 条道路要素和 169 条等高线；新增后 270 城、欧洲 241 城。全部 269 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 185,324,876 字节。

**旧斯兰卡门批次（2026-12-26，第270轮第5批）**：由 scripts/build-stari-slankamen-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 45.1415, 20.2586，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Stari Slankamen 数据 159,040 字节，含 557 条道路要素和 121 条等高线；新增后 271 城、欧洲 242 城。全部 270 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 185,483,916 字节。

**苏尔杜克批次（2026-12-26，第271轮第5批）**：由 scripts/build-surduk-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 45.0724, 20.3254，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Surduk 数据 128,226 字节，含 493 条道路要素和 90 条等高线；新增后 272 城、欧洲 243 城。全部 271 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 185,612,142 字节。

**贝莱吉什批次（2026-12-26，第271轮第5批）**：由 scripts/build-belegis-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E020_00.tif、N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 45.0189, 20.3328，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Belegiš 数据 164,434 字节，含 717 条道路要素和 76 条等高线；新增后 273 城、欧洲 244 城。全部 272 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 185,776,576 字节。

**旧巴诺夫齐批次（2026-12-26，第271轮第5批）**：由 scripts/build-stari-banovci-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N45_00_E020_00.tif、N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.9822, 20.2813，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Stari Banovci 数据 279,067 字节，含 1183 条道路要素和 157 条等高线；新增后 274 城、欧洲 245 城。全部 273 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 186,055,643 字节。

**新巴诺夫齐批次（2026-12-26，第272轮第5批）**：由 scripts/build-novi-banovci-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.9532, 20.2824，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Novi Banovci 数据 408,531 字节，含 1820 条道路要素和 170 条等高线；新增后 275 城、欧洲 246 城。全部 274 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 186,464,174 字节。

**巴塔伊尼察批次（2026-12-26，第272轮第5批）**：由 scripts/build-batajnica-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.9061, 20.2749，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Batajnica 数据 445,192 字节，含 1946 条道路要素和 189 条等高线；新增后 276 城、欧洲 247 城。全部 275 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 186,909,366 字节。

**泽蒙批次（2026-12-26，第272轮第5批）**：由 scripts/build-zemun-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.8444, 20.4124，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Zemun 数据 1,359,307 字节，含 6223 条道路要素和 399 条等高线；新增后 277 城、欧洲 248 城。全部 276 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 188,268,673 字节。

**贝尔格莱德批次（2026-12-26，第273轮第5批）**：由 scripts/build-belgrade-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.8178, 20.4569，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Belgrade 数据 1,577,391 字节，含 7150 条道路要素和 409 条等高线；新增后 278 城、欧洲 249 城。全部 277 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 189,846,064 字节。

**潘切沃批次（2026-12-26，第273轮第5批）**：由 scripts/build-pancevo-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.8706, 20.6400，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Pančevo 数据 376,209 字节，含 1636 条道路要素和 190 条等高线；新增后 279 城、欧洲 250 城。全部 278 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 190,222,273 字节。

**格罗茨卡批次（2026-12-26，第273轮第5批）**：由 scripts/build-grocka-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif（裁剪窗口入包库）生成，中心/红点为 44.6709, 20.7170，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Grocka 数据 357,592 字节，含 1162 条道路要素和 166 条等高线；新增后 280 城、欧洲 251 城。全部 279 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 190,579,865 字节。

**斯梅代雷沃批次（2026-12-26，第274轮第5批）**：由 scripts/build-smederevo-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E020_00.tif 与 N44_00_E021_00.tif（裁剪窗口入包库）生成，中心/红点为 44.6651, 20.9271，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Smederevo 数据 392,575 字节，含 1681 条道路要素和 152 条等高线；新增后 281 城、欧洲 252 城。全部 280 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 190,972,440 字节。

**科斯托拉茨批次（2026-12-26，第274轮第5批）**：由 scripts/build-kostolac-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E021_00.tif（裁剪窗口入包库）生成，中心/红点为 44.7149, 21.1711，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Kostolac 数据 242,387 字节，含 846 条道路要素和 238 条等高线；新增后 282 城、欧洲 253 城。全部 281 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 191,214,827 字节。

**大格拉迪什泰批次（2026-12-26，第274轮第5批）**：由 scripts/build-veliko-gradiste-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E021_00.tif（裁剪窗口入包库）生成，中心/红点为 44.7629, 21.5162，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Veliko Gradište 数据 395,185 字节，含 876 条道路要素和 302 条等高线；新增后 283 城、欧洲 254 城。全部 282 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 191,610,012 字节。

**戈卢巴茨批次（2026-12-26，第275轮第5批）**：由 scripts/build-golubac-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E021_00.tif（裁剪窗口入包库）生成，中心/红点为 44.6500, 21.6333，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Golubac 数据 388,012 字节，含 735 条道路要素和 373 条等高线；新增后 284 城、欧洲 255 城。全部 283 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 191,998,024 字节。

**多尼米拉诺瓦茨批次（2026-12-26，第275轮第5批）**：由 scripts/build-donji-milanovac-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E022_00.tif（裁剪窗口入包库）生成，中心/红点为 44.4667, 22.1500，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Donji Milanovac 数据 488,162 字节，含 382 条道路要素和 451 条等高线；新增后 285 城、欧洲 256 城。全部 284 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 192,486,186 字节。

**克拉多沃批次（2026-12-26，第275轮第5批）**：由 scripts/build-kladovo-city.py 使用本地塞尔维亚 PBF（成都代理经 Geofabrik 下载入包库，245,216,044 字节）与 DEM 瓦片 N44_00_E022_00.tif（裁剪窗口入包库）生成，中心/红点为 44.6083, 22.6083，采用 20m 等高距（多瑙河谷丘陵口径）、RDP 0.0003、最短线长 200m。Kladovo 数据 244,933 字节，含 695 条道路要素和 184 条等高线；新增后 286 城、欧洲 257 城。全部 285 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 192,731,119 字节。

**德罗贝塔-塞维林批次（2026-12-27，第276轮第5批）**：由 scripts/build-drobeta-turnu-severin-city.py 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E022_00.tif 生成，中心/红点为 44.6258, 22.6532，采用 20m 等高距、RDP 0.0003、最短线长 200m。Drobeta-Turnu Severin 数据 402,882 字节，含 1536 条道路要素和 178 条等高线；新增后 287 城、欧洲 258 城。全部 286 个 lib/mapPhoto/data/*.js 文件按文件字节数求和为 193,134,001 字节。

**格鲁亚批次（2026-12-27，第276轮第5批）**：由 `scripts/build-gruia-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E022_00.tif 生成，中心/红点为 44.2666, 22.7047，采用 20m 等高距、RDP 0.0003、最短线长 200m。Gruia 数据 141,019 字节，含 362 条道路要素（major + minor）和 193 条等高线（contour）；新增后 288 城、欧洲 259 城。全部 287 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 193,275,020 字节。

**切塔泰批次（2026-12-27，第276轮第5批）**：由 `scripts/build-cetate-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E022_00.tif、N44_00_E023_00.tif 生成，中心/红点为 44.1114, 23.0476，采用 20m 等高距、RDP 0.0003、最短线长 200m。Cetate 数据 101,873 字节，含 368 条道路要素（major + minor）和 80 条等高线（contour）；新增后 289 城、欧洲 260 城。全部 288 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 193,376,893 字节。

**卡拉法特批次（2026-12-27，第276轮第5批）**：由 `scripts/build-calafat-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E022_00.tif、N43_00_E023_00.tif、N44_00_E022_00.tif、N44_00_E023_00.tif 生成，中心/红点为 43.9943, 22.9337，采用 20m 等高距、RDP 0.0003、最短线长 200m。Calafat 数据 152,372 字节，含 516 条道路要素（major + minor）和 187 条等高线（contour）；新增后 290 城、欧洲 261 城。全部 289 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 193,529,265 字节。


**维丁批次（2026-12-27，第276轮第5批）**：由 `scripts/build-vidin-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E022_00.tif、N44_00_E022_00.tif 生成，中心/红点为 43.9857, 22.8772，采用 20m 等高距、RDP 0.0003、最短线长 200m。Vidin 数据 306,148 字节，含 1,402 条道路要素（major + minor）和 169 条等高线（contour）；新增后 291 城、欧洲 262 城。全部 290 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 193,835,413 字节。

**洛姆批次（2026-12-27，第277轮第5批）**：由 `scripts/build-lom-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E023_00.tif、N44_00_E023_00.tif 生成，中心/红点为 43.8202, 23.2387（本地 PBF place=town 节点 `Лом` / `Lom`），采用 20m 等高距、RDP 0.0003、最短线长 200m。Lom 数据 169,373 字节，含 632 条道路要素（major + minor）和 127 条等高线（contour）；新增后 292 城、欧洲 263 城。全部 291 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,004,786 字节。

**科兹洛杜伊批次（2026-12-27，第277轮第5批）**：由 `scripts/build-kozloduy-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E023_00.tif 生成，中心/红点为 43.7751, 23.7293（本地 PBF place=town 节点 `Козлодуй` / `Kozloduy`），采用 20m 等高距、RDP 0.0003、最短线长 200m。Kozloduy 数据 80,062 字节，含 209 条道路要素（major + minor）和 107 条等高线（contour）；新增后 293 城、欧洲 264 城。全部 292 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,084,848 字节。

**奥里亚霍沃批次（2026-12-27，第277轮第5批）**：由 `scripts/build-oryahovo-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E023_00.tif 生成，中心/红点为 43.7346, 23.9591（本地 PBF place=town 节点 `Оряхово` / `Oryahovo`），采用 20m 等高距、RDP 0.0003、最短线长 200m。Oryahovo 数据 105,112 字节，含 291 条道路要素（major + minor）和 94 条等高线（contour）；新增后 294 城、欧洲 265 城。全部 293 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,189,960 字节。

**贝切特批次（2026-12-27，第277轮第5批）**：由 `scripts/build-bechet-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E023_00.tif、N43_00_E024_00.tif 生成，中心/红点为 43.7843, 23.9574（本地 PBF place=town 节点 `Bechet`），采用 20m 等高距、RDP 0.0003、最短线长 200m。Bechet 数据 136,416 字节，含 330 条道路要素（major 68 + minor 262）和 202 条等高线（contour）；新增后 295 城、欧洲 266 城。全部 294 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,326,376 字节。

**尼科波尔批次（2026-12-27，第277轮第5批）**：由 `scripts/build-nikopol-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E024_00.tif 生成，中心/红点为 43.7071, 24.8997（本地 PBF place=town 节点 `Никопол` / `Nikopol`），采用 20m 等高距、RDP 0.0003、最短线长 200m。Nikopol 数据 144,535 字节，含 329 条道路要素（major 57 + minor 272）和 93 条等高线（contour）；新增后 296 城、欧洲 267 城。全部 295 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,470,911 字节。

**图尔努默古雷莱批次（2026-12-28，第278轮第5批）**：由 `scripts/build-turnu-magurele-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E024_00.tif 生成，中心/红点为 43.7518, 24.8692（本地 PBF place=city 节点 `Turnu Măgurele`，无 `name:en` 标签；节点原始坐标 43.7518306, 24.8691717），采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Turnu Măgurele 数据 158,728 字节，含 606 条道路要素（major 136 + minor 470）和 75 条等高线（contour）；新增后 297 城、欧洲 268 城。全部 296 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,629,639 字节。

**斯维什托夫批次（2026-12-28，第278轮第5批）**：由 `scripts/build-svishtov-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E024_00.tif、N43_00_E025_00.tif 生成，中心/红点为 43.6159, 25.3510（本地 PBF place=town 节点 `Свищов` / `Svishtov`，节点原始坐标 43.6158817, 25.3509536），采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Svishtov 数据 213,720 字节，含 469 条道路要素（major + minor）和 246 条等高线（contour）；新增后 298 城、欧洲 269 城。全部 297 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 194,843,359 字节。

**济姆尼恰批次（2026-12-28，第278轮第5批）**：由 `scripts/build-zimnicea-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E025_00.tif 生成，中心/红点为 43.6542, 25.3655（本地 PBF `place=town` 节点 `Zimnicea` / `name:en=Zimnicea`，节点原始坐标 43.6542037, 25.3655464），采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Zimnicea 数据 159,008 字节，含 260 条道路要素（major 50 + minor 210）和 248 条等高线（contour）；新增后 299 城、欧洲 270 城。全部 298 个 `lib/mapPhoto/data/*.js` 文件按文件字节数求和为 195,002,367 字节。

**鲁塞批次（2026-12-28，第278轮第5批）**：由 `scripts/build-ruse-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E025_00.tif、N43_00_E026_00.tif 生成；本地 PBF `place=city` 节点 `name=Русе`、`name:en=Ruse`，节点原始坐标为 43.8480413, 25.9542057，中心/红点按四位小数取 43.8480, 25.9542。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Ruse 数据 456,216 字节，含 1,756 条道路要素（major 556 + minor 1,200）和 317 条等高线（contour）；新增后 300 城、欧洲 271 城。全部 299 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 195,458,583 字节。

**久尔久批次（2026-12-28，第278轮第5批）**：由 `scripts/build-giurgiu-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E024_00.tif、N43_00_E025_00.tif 生成；本地 PBF `place=city` 节点 `name=Giurgiu`、`name:en=Giurgiu`，节点原始坐标为 43.8961275, 25.9656448，中心/红点按四位小数取 43.8961, 25.9656。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Giurgiu 数据 343,439 字节，含 1,423 条道路要素（major 545 + minor 878）和 234 条等高线（contour）；新增后 301 城、欧洲 272 城。全部 300 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 195,802,022 字节。

**奥尔泰尼察批次（2026-12-28，第279轮第5批）**：由 `scripts/build-oltenita-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E026_00.tif 生成；本地 PBF `place=city` 节点 `name=Oltenița`，节点原始坐标为 44.0905153, 26.6406794，中心/红点按四位小数取 44.0905, 26.6407。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Oltenita 数据 214,501 字节，含 530 条道路要素（major 70 + minor 460）和 299 条等高线（contour）；新增后 302 城、欧洲 273 城。全部 301 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 196,016,523 字节。

**图特拉坎批次（2026-12-28，第279轮第5批）**：由 `scripts/build-tutrakan-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E026_00.tif、N44_00_E026_00.tif 生成；本地 PBF `place=town` 节点 `name=Тутракан`、`name:en=Tutrakan`，节点原始坐标为 44.04596, 26.6162765，中心/红点按四位小数取 44.0460, 26.6163。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Tutrakan 数据 178,746 字节，含 255 条道路要素（major 33 + minor 222）和 300 条等高线（contour）；新增后 303 城、欧洲 274 城。全部 302 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 196,195,269 字节。

**卡拉拉希批次（2026-12-28，第279轮第5批）**：由 `scripts/build-calarasi-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E027_00.tif 生成；本地 PBF `place=city` 节点 `name=Călărași`、`name:en=Călărași`，节点原始坐标为 44.1961646, 27.3313233，中心/红点按四位小数取 44.1962, 27.3313。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Calarasi 数据 192,750 字节，含 736 条道路要素（major 162 + minor 574）和 185 条等高线（contour）；新增后 304 城、欧洲 275 城。全部 303 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 196,388,019 字节。

**锡利斯特拉批次（2026-12-28，第279轮第5批）**：由 `scripts/build-silistra-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N44_00_E027_00.tif 生成；本地 PBF `place=city` 节点 `name=Силистра`、`name:en=Silistra`，节点原始坐标为 44.118308, 27.2600031，中心/红点按四位小数取 44.1183, 27.2600。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Silistra 数据 217,383 字节，含 882 条道路要素（major 211 + minor 671）和 102 条等高线（contour）；新增后 305 城、欧洲 276 城。全部 304 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 196,605,402 字节。

**布勒伊拉批次（2026-12-28，第279轮第5批）**：由 `scripts/build-braila-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N45_00_E027_00.tif 生成；本地 PBF `place=city` 节点 `name=Brăila`、`name:en=Brăila`，节点原始坐标为 45.2716092, 27.9742932，中心/红点按四位小数取 45.2716, 27.9743。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Braila 数据 328,031 字节，含 1,548 条道路要素（major 557 + minor 991）和 115 条等高线（contour）；新增后 306 城、欧洲 277 城。全部 305 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 196,933,433 字节。

**加拉茨批次（2026-12-28，第280轮第5批）**：由 `scripts/build-galati-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N45_00_E027_00.tif、N45_00_E028_00.tif 生成；本地 PBF place 节点 `name=Galați`，原始坐标 45.4338215, 28.0549395，中心/红点按四位小数取 45.4338, 28.0549。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Galati 数据 423,076 字节，含 1,991 条道路要素（major 983 + minor 1,008）和 145 条等高线（contour）；新增后 307 城、欧洲 278 城。全部 306 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 197,356,509 字节。

**图尔恰批次（2026-12-28，第280轮第5批）**：由 `scripts/build-tulcea-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N45_00_E028_00.tif 生成；本地 PBF place 节点 `name=Tulcea`，原始坐标 45.177518, 28.8016348，中心/红点按四位小数取 45.1775, 28.8016。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Tulcea 数据 300,764 字节，含 1,292 条道路要素（major 250 + minor 1,042）和 73 条等高线（contour）；新增后 308 城、欧洲 279 城。全部 307 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 197,657,273 字节。

**苏利纳批次（2026-12-28，第280轮第5批）**：由 `scripts/build-sulina-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N45_00_E029_00.tif 生成；本地 PBF place 节点 `name=Sulina`，原始坐标 45.155824, 29.655027，中心/红点按四位小数取 45.1558, 29.6550。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Sulina 数据 22,769 字节，含 89 条道路要素（major 16 + minor 73）和 0 条等高线（contour）；新增后 309 城、欧洲 280 城。全部 308 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 197,680,042 字节。

**雷尼批次（2026-12-28，第280轮第5批）**：由 `scripts/build-reni-city.py` 使用本地乌克兰 PBF（889,246,385 字节）与 DEM 瓦片 N45_00_E028_00.tif 生成；本地 PBF place 节点 `name=Рені`、`name:en=Reni`，原始坐标 45.455413, 28.2790948，中心/红点按四位小数取 45.4554, 28.2791。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Reni 数据 119,065 字节，含 443 条道路要素（major 99 + minor 344）和 56 条等高线（contour）；新增后 310 城、欧洲 281 城。全部 309 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 197,799,107 字节。

**伊兹梅尔批次（2026-12-28，第280轮第5批）**：由 `scripts/build-izmail-city.py` 使用本地乌克兰 PBF（889,246,385 字节）与 DEM 瓦片 N45_00_E028_00.tif 生成；本地 PBF place 节点 `name=Ізмаїл`、`name:en=Izmail`，原始坐标 45.3511307, 28.8361514，中心/红点按四位小数取 45.3511, 28.8362。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Izmail 数据 437,930 字节，含 1,990 条道路要素（major 790 + minor 1,200）和 79 条等高线（contour）；新增后 311 城、欧洲 282 城。全部 310 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 198,237,037 字节。

**基利亚批次（2026-12-28，第281轮批次5）**：由 `scripts/build-kiliia-city.py` 使用本地乌克兰 PBF（889,246,385 字节）与 DEM 瓦片 N45_00_E029_00.tif 生成；本地 PBF place 节点 `name=Кілія`、`name:en=Kiliia`，原始坐标 45.4409767, 29.2652788，中心/红点按四位小数取 45.4410, 29.2653。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kiliia 数据 50,799 字节，含 245 条道路要素（major 43 + minor 202）和 8 条等高线（contour）；新增后 312 城、欧洲 283 城。全部 311 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 198,287,836 字节。

**维尔科沃批次（2026-12-28，第281轮批次5）**：由 `scripts/build-vylkove-city.py` 使用本地乌克兰 PBF（889,246,385 字节）与 DEM 瓦片 N45_00_E029_00.tif 生成；本地 PBF place 节点 `name=Вилкове`、`name:en=Vylkove`，原始坐标 45.40306, 29.58309，中心/红点按四位小数取 45.4031, 29.5831。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Vylkove 数据 36,278 字节，含 139 条道路要素（major 28 + minor 111）和 18 条等高线（contour）；新增后 313 城、欧洲 284 城。全部 312 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 198,324,114 字节。

**敖德萨批次（2026-12-28，第281轮批次5）**：由 `scripts/build-odesa-city.py` 使用本地乌克兰 PBF（889,246,385 字节）与 DEM 瓦片 N46_00_E030_00.tif 生成；本地 PBF `place=city` 节点 `name=Одеса`、`name:en=Odesa`，原始坐标 46.4843023, 30.7322878，中心/红点按四位小数取 46.4843, 30.7323。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Odesa 数据 674,894 字节，含 2,774 条道路要素（major 1,574 + minor 1,200）和 316 条等高线（contour）；新增后 314 城、欧洲 285 城。全部 313 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 198,999,008 字节。

**康斯坦察批次（2026-12-28，第281轮批次5）**：由 `scripts/build-constanta-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N44_00_E028_00.tif 生成；本地 PBF `place=city` 节点 `name=Constanța`、`name:en=Constanța`，原始坐标 44.1767161, 28.6507598，中心/红点按四位小数取 44.1767, 28.6508。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Constanta 数据 555,199 字节，含 2,741 条道路要素（major 1,533 + minor 1,200）和 78 条等高线（contour）；新增后 315 城、欧洲 286 城。全部 314 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 199,554,207 字节。

**曼加利亚批次（2026-12-28，第281轮批次5）**：由 `scripts/build-mangalia-city.py` 使用本地罗马尼亚 PBF（336,641,325 字节）与 DEM 瓦片 N43_00_E028_00.tif 生成；本地 PBF `place=city` 节点 `name=Mangalia`（无 `name:en`），原始坐标 43.8150793, 28.5830306，中心/红点按四位小数取 43.8151, 28.5830。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Mangalia 数据 190,765 字节，含 878 条道路要素（major 278 + minor 600，不含海岸线与等高线）和 37 条等高线（contour）；新增后 316 城、欧洲 287 城。全部 315 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 199,744,972 字节。

**沙布拉批次（2026-12-28，第282轮批次5）**：由 `scripts/build-shabla-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E028_00.tif 生成；本地 PBF place 节点 `n273488967`，`name=Шабла`、`name:en=Shabla`，原始坐标 43.5406619, 28.5339137，中心/红点按四位小数取 43.5407, 28.5339。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Shabla 数据 100,087 字节，含 359 条道路要素（major 55 + minor 304，不含等高线）和 55 条等高线（contour）；新增后 317 城、欧洲 288 城。全部 316 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 199,845,059 字节。

**卡瓦尔纳批次（2026-12-28，第282轮批次5）**：由 `scripts/build-kavarna-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E028_00.tif 生成；本地 PBF place=town 节点 `n273488849`，`name=Каварна`、`name:en=Kavarna`，原始坐标 43.4332836, 28.3390066，中心/红点按四位小数取 43.4333, 28.3390。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kavarna 数据 129,754 字节，含 473 条道路要素（major 93 + minor 380，不含等高线；另含 7 条海岸线）和 82 条等高线（contour）；新增后 318 城、欧洲 289 城。全部 317 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 199,974,813 字节。

**巴尔奇克批次（2026-12-28，第282轮批次5）**：由 `scripts/build-balchik-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E028_00.tif 生成；本地 PBF place 节点 `n273488705`，`name=Балчик`、`name:en=Balchik`，原始坐标 43.4049361, 28.1681094，中心/红点按四位小数取 43.4049, 28.1681。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Balchik 数据 139,129 字节，含 540 条道路要素（major + minor，不含等高线）和 48 条等高线（contour）；新增后 319 城、欧洲 290 城。全部 318 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 200,113,942 字节。

**瓦尔纳批次（2026-12-28，第282轮批次5）**：由 `scripts/build-varna-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N43_00_E027_00.tif、N43_00_E028_00.tif 生成；本地 PBF place=city 节点 `n31058194`，`name=Варна`、`name:en=Varna`，原始坐标 43.2073873, 27.9166653，中心/红点按四位小数取 43.2074, 27.9167。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Varna 数据 620,733 字节，含 2,656 条道路要素（major 1,456 + minor 1,200，不含等高线）和 143 条等高线（contour）；新增后 320 城、欧洲 291 城。全部 319 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 200,734,675 字节。

**奥布佐尔批次（2026-12-28，第282轮批次5）**：由 `scripts/build-obzor-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n291465866`，`name=Обзор`、`name:en=Obzor`，原始坐标 42.8205748, 27.8794434，中心/红点按四位小数取 42.8206, 27.8794。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Obzor 数据 169,026 字节，含 347 条道路要素（major + minor，不含等高线）和 108 条等高线（contour）；新增后 321 城、欧洲 292 城。全部 320 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 200,903,701 字节。

**内塞伯尔批次（2026-12-29，第283轮批次5）**：由 `scripts/build-nesebar-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273488836`，`name=Несебър`、`name:en=Nesebar`，原始坐标 42.6607865, 27.7167464，中心/红点按四位小数取 42.6608, 27.7167。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Nesebar 数据 246,653 字节，含 1,111 条道路要素（major + minor，不含等高线）和 77 条等高线（contour）；新增后 322 城、欧洲 293 城。全部 321 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 201,150,354 字节。

**索佐波尔批次（2026-12-29，第283轮批次5）**：由 `scripts/build-sozopol-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273488867`，`name=Созопол`、`name:en=Sozopol`，原始坐标 42.4181556, 27.6943124，中心/红点按四位小数取 42.4182, 27.6943。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Sozopol 数据 160,525 字节，含 539 条道路要素（major + minor，不含等高线）和 79 条等高线（contour）；新增后 323 城、欧洲 294 城。全部 322 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 201,310,879 字节。

**布尔加斯批次（2026-12-29，第283轮批次5）**：由 `scripts/build-burgas-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=city 节点 `n31058172`，`name=Бургас`、`name:en=Burgas`，原始坐标 42.4936616, 27.4721276，中心/红点按四位小数取 42.4937, 27.4721。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Burgas 数据 405,358 字节，含 1,926 条道路要素（major + minor，不含等高线）和 75 条等高线（contour）；新增后 324 城、欧洲 295 城。全部 323 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 201,716,237 字节。

**波莫里埃批次（2026-12-29，第283轮批次5）**：由 `scripts/build-pomorie-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273488686`，`name=Поморие`、`name:en=Pomorie`，原始坐标 42.5684133, 27.6167754，中心/红点按四位小数取 42.5684, 27.6168。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Pomorie 数据 139,546 字节，含 687 条道路要素（major + minor，不含等高线）和 21 条等高线（contour）；新增后 325 城、欧洲 296 城。全部 324 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 201,855,783 字节。

**察雷沃批次（2026-12-29，第283轮批次5）**：由 `scripts/build-tsarevo-city.py` 使用本地保加利亚 PBF（181,124,223 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273488674`，`name=Царево`、`name:en=Tsarevo`，原始坐标 42.1702827, 27.8482856，中心/红点按四位小数取 42.1703, 27.8483。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Tsarevo 数据 236,448 字节，含 554 条道路要素（major + minor，不含等高线）和 175 条等高线（contour）；新增后 326 城、欧洲 297 城。全部 325 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,092,231 字节。

**普里莫尔斯科批次（2026-12-29，第284轮批次5）**：由 `scripts/build-primorsko-city.py` 使用本地保加利亚 PBF（181,255,282 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273488895`，`name=Приморско`、`name:en=Primorsko`，原始坐标 42.2698672, 27.7506179，中心/红点按四位小数取 42.2699, 27.7506。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Primorsko 数据 213,255 字节，含 495 条道路要素（major + minor，不含等高线）和 167 条等高线（contour）；新增后 327 城、欧洲 298 城。全部 326 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,305,486 字节。

**基滕批次（2026-12-29，第284轮批次5）**：由 `scripts/build-kiten-city.py` 使用本地保加利亚 PBF（181,255,282 字节）与 DEM 瓦片 N42_00_E027_00.tif 生成；本地 PBF place=town 节点 `n273873916`，`name=Китен`、`name:en=Kiten`，原始坐标 42.23584, 27.77419，中心/红点按四位小数取 42.2358, 27.7742。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kiten 数据 232,796 字节，含 625 条道路要素（major + minor，不含等高线）和 160 条等高线（contour）；新增后 328 城、欧洲 299 城。全部 327 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,538,282 字节。

**阿赫托波尔批次（2026-12-29，第284轮批次5）**：由 `scripts/build-ahtopol-city.py` 使用本地保加利亚 PBF（181,255,282 字节）与 DEM 瓦片 N42_00_E027_00.tif、N42_00_E028_00.tif 生成；本地 PBF place=town 节点 `n455943256`，`name=Ахтопол`、`name:en=Ahtopol`，原始坐标 42.0995866, 27.9434142，中心/红点按四位小数取 42.0996, 27.9434。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Ahtopol 数据 182,092 字节，含 308 条道路要素（major + minor，不含等高线）和 152 条等高线（contour）；新增后 329 城、欧洲 300 城。全部 328 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,720,374 字节。

**锡内莫雷茨批次（2026-12-29，第284轮批次5）**：由 `scripts/build-sinemorets-city.py` 使用本地保加利亚 PBF（181,255,282 字节）与 DEM 瓦片 N42_00_E027_00.tif、N42_00_E028_00.tif 生成；本地 PBF place=village 节点 `n273880326`，`name=Синеморец`、`name:en=Sinemorets`，原始坐标 42.06105, 27.97615，中心/红点按四位小数取 42.0611, 27.9762。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Sinemorets 数据 146,995 字节，含 196 条道路要素（major + minor，不含等高线）和 144 条等高线（contour）；新增后 330 城、欧洲 301 城。全部 329 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,867,369 字节。

**雷佐沃批次（2026-12-29，第284轮批次5）**：由 `scripts/build-rezovo-city.py` 使用本地保加利亚 PBF（181,255,282 字节）与 DEM 瓦片 N41_00_E027_00.tif、N41_00_E028_00.tif、N42_00_E027_00.tif、N42_00_E028_00.tif 生成；本地 PBF place=village 节点 `n273877176`，`name=Резово`、`name:en=Rezovo`，原始坐标 41.98556, 28.02962，中心/红点按四位小数取 41.9856, 28.0296。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Rezovo 数据 106,206 字节，含 24 条道路要素（major + minor，不含等高线）和 106 条等高线（contour）；新增后 331 城、欧洲 302 城。全部 330 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 202,973,575 字节。

**伊内阿达批次（2026-12-29，第285轮批次5）**：由 `scripts/build-igneada-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E027_00.tif、N41_00_E028_00.tif 生成；本地 PBF place=suburb 节点 `n1830075616`，`name=İğneada`（该 PBF 节点无 name:en），原始坐标 41.8773668, 27.9872803，中心/红点按四位小数取 41.8774, 27.9873。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Igneada 数据 163,222 字节，含 163 条道路要素（major + minor，不含等高线）和 200 条等高线（contour）；新增后 332 城、欧洲 303 城、亚洲 7 城。全部 331 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 203,136,797 字节。

**克伊柯伊批次（2026-12-29，第285轮批次5）**：由 `scripts/build-kiyikoy-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E028_00.tif 生成；本地 PBF place=village 节点 `n643662271`，`name=Kıyıköy`（该 PBF 节点无 name:en），原始坐标 41.6347531, 28.0957289，中心/红点按四位小数取 41.6348, 28.0957。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kiyikoy 数据 212,757 字节，含 196 条道路要素（major + minor，不含等高线）和 256 条等高线（contour）；新增后 333 城、欧洲 304 城、亚洲 7 城。全部 332 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 203,349,554 字节。

**希莱批次（2026-12-29，第285轮批次5）**：由 `scripts/build-sile-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E029_00.tif 生成；本地 PBF place=town 节点 `n247999748`，`name=Şile`（该 PBF 节点无 name:en），原始坐标 41.1744067, 29.6125216，中心/红点按四位小数取 41.1744, 29.6125。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Sile 数据 428,805 字节，含 1,347 条道路要素（major + minor，不含等高线）和 212 条等高线（contour）；新增后 334 城、欧洲 304 城、亚洲 8 城。全部 333 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 203,778,359 字节。

**阿瓦批次（2026-12-29，第285轮批次5）**：由 `scripts/build-agva-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E029_00.tif 生成；本地 PBF place=village 节点 `n251389788`，`name=Ağva`（该 PBF 节点无 name:en），原始坐标 41.1380556, 29.8566667，中心/红点按四位小数取 41.1381, 29.8567。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Agva 数据 280,872 字节，含 535 条道路要素（major + minor，不含等高线）和 237 条等高线（contour）；新增后 335 城、欧洲 304 城、亚洲 9 城。全部 334 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 204,059,231 字节。

**凯夫肯批次（2026-12-29，第285轮批次5）**：由 `scripts/build-kefken-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E030_00.tif 生成；本地 PBF place=village 节点 `n912300804`，`name=Kefken`（该 PBF 节点无 name:en），原始坐标 41.1695412, 30.2278862，中心/红点按四位小数取 41.1695, 30.2279。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kefken 数据 297,353 字节，含 1,000 条道路要素（major + minor，不含等高线）和 164 条等高线（contour）；新增后 336 城、欧洲 304 城、亚洲 10 城。全部 335 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 204,356,584 字节。

**阿克恰科贾批次（2026-12-29，第286轮批次5）**：由 `scripts/build-akcakoca-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E031_00.tif 生成；本地 PBF place=town 节点 `n168751771`，`name=Akçakoca`（该 PBF 节点无 name:en），原始坐标 41.0882278, 31.1239833，中心/红点按四位小数取 41.0882, 31.1240。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Akcakoca 数据 388,681 字节，含 989 条道路要素（major + minor，不含等高线）和 232 条等高线（contour）；新增后 337 城、欧洲 304 城、亚洲 11 城。全部 336 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 204,745,265 字节。

**卡拉代尼兹埃雷利批次（2026-12-29，第286轮批次5）**：由 `scripts/build-eregli-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E031_00.tif 生成；本地 PBF place=town 节点 `n168766439`，`name=Ereğli`（该 PBF 节点无 name:en），原始坐标 41.2795516, 31.4229672，中心/红点按四位小数取 41.2796, 31.4230。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Eregli 数据 545,347 字节，含 1,621 条道路要素（major + minor，不含等高线）和 287 条等高线（contour）；新增后 338 城、欧洲 304 城、亚洲 12 城。全部 337 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 205,290,612 字节。

**宗古尔达克批次（2026-12-29，第286轮批次5）**：由 `scripts/build-zonguldak-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E031_00.tif 生成；本地 PBF place=city 节点 `n26486267`，`name=Zonguldak`（该 PBF 节点无 name:en），原始坐标 41.4526765, 31.787598，中心/红点按四位小数取 41.4527, 31.7876。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Zonguldak 数据 646,667 字节，含 1,542 条道路要素（major + minor，不含等高线）和 434 条等高线（contour）；新增后 339 城、欧洲 304 城、亚洲 13 城。全部 338 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 205,937,279 字节。

**巴尔滕批次（2026-12-29，第286轮批次5）**：由 `scripts/build-bartin-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E032_00.tif 生成；本地 PBF place=city 节点 `n26483113`，`name=Bartın`（该 PBF 节点无 name:en），原始坐标 41.6350461, 32.3366205，中心/红点按四位小数取 41.6350, 32.3366。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Bartin 数据 605,374 字节，含 1,669 条道路要素（major + minor，不含等高线）和 416 条等高线（contour）；新增后 340 城、欧洲 304 城、亚洲 14 城。全部 339 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 206,542,653 字节。

**阿马斯拉批次（2026-12-29，第286轮批次5）**：由 `scripts/build-amasra-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E032_00.tif 生成；本地 PBF place=town 节点 `n27004846`，`name=Amasra`（该 PBF 节点无 name:en），原始坐标 41.7489175, 32.3866959，中心/红点按四位小数取 41.7489, 32.3867。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Amasra 数据 294,620 字节，含 345 条道路要素（major + minor，不含等高线）和 321 条等高线（contour）；新增后 341 城、欧洲 304 城、亚洲 15 城。全部 340 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 206,837,273 字节。

**库鲁贾西莱批次（2026-12-30，第287轮批次5）**：由 `scripts/build-kurucasile-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E032_00.tif 生成；本地 PBF place=town 节点 `n27005103`，`name=Kurucaşile`（该 PBF 节点无 name:en），原始坐标 41.8438903, 32.7207891，中心/红点按四位小数取 41.8439, 32.7208。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Kurucasile 数据 311,434 字节，含 153 条道路要素（major + minor，不含等高线）和 380 条等高线（contour）；新增后 342 城、欧洲 304 城、亚洲 16 城。全部 341 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 207,148,707 字节。

**吉代批次（2026-12-30，第287轮批次5）**：由 `scripts/build-cide-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E032_00.tif、N41_00_E033_00.tif 生成；本地 PBF place=town 节点 `n8662325083`，`name=Cide`（该 PBF 节点无 name:en），原始坐标 41.8915711, 33.003712，中心/红点按四位小数取 41.8916, 33.0037。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Cide 数据 389,726 字节，含 444 条道路要素（major + minor，不含等高线）和 392 条等高线（contour）；新增后 343 城、欧洲 304 城、亚洲 17 城。全部 342 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 207,538,433 字节。

**伊内博卢批次（2026-12-30，第287轮批次5）**：由 `scripts/build-inebolu-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E033_00.tif、N42_00_E033_00.tif 生成；本地 PBF place=town 节点 `n27010652`，`name=İnebolu`（该 PBF 节点无 name:en），原始坐标 41.9785763, 33.7599031，中心/红点按四位小数取 41.9786, 33.7599。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Inebolu 数据 364,352 字节，含 503 条道路要素（major + minor，不含等高线）和 263 条等高线（contour）；新增后 344 城、欧洲 304 城、亚洲 18 城。全部 343 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 207,902,785 字节。

**阿扬哲克批次（2026-12-30，第287轮批次5）**：由 `scripts/build-ayancik-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E034_00.tif、N42_00_E034_00.tif 生成；本地 PBF place=town 节点 `n7913119650`，`name=Ayancık`（该 PBF 节点无 name:en），原始坐标 41.9460725, 34.588309，中心/红点按四位小数取 41.9461, 34.5883。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Ayancik 数据 331,591 字节，含 462 条道路要素（major + minor，不含等高线）和 241 条等高线（contour）；新增后 345 城、欧洲 304 城、亚洲 19 城。全部 344 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 208,234,376 字节。

**锡诺普批次（2026-12-30，第287轮批次5）**：由 `scripts/build-sinop-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E035_00.tif、N42_00_E035_00.tif 生成；本地 PBF place=city 节点 `n26486164`，`name=Sinop`（该 PBF 节点无 name:en），原始坐标 42.0265798, 35.1511512，中心/红点按四位小数取 42.0266, 35.1512。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Sinop 数据 276,998 字节，含 1,295 条道路要素（major + minor，不含等高线）和 50 条等高线（contour）；新增后 346 城、欧洲 304 城、亚洲 20 城。全部 345 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 208,511,374 字节。

**格尔泽批次（2026-12-30，第288轮批次5）**：由 `scripts/build-gerze-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E035_00.tif 生成；本地 PBF place=town 节点 `n27010658`，`name=Gerze`（该 PBF 节点无 name:en），原始坐标 41.8032697, 35.1996164，中心/红点按四位小数取 41.8033, 35.1996。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Gerze 数据 276,902 字节，含 736 条道路要素（major + minor，不含等高线）和 143 条等高线（contour）；新增后 347 城、欧洲 304 城、亚洲 21 城。全部 346 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 208,788,276 字节。

**巴夫拉批次（2026-12-30，第288轮批次5）**：由 `scripts/build-bafra-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E035_00.tif 生成；本地 PBF place=town 节点 `n27010661`，`name=Bafra`（该 PBF 节点无 name:en），原始坐标 41.5665954, 35.9024777，中心/红点按四位小数取 41.5666, 35.9025。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Bafra 数据 372,640 字节，含 1,433 条道路要素（major + minor，不含等高线）和 217 条等高线（contour）；新增后 348 城、欧洲 304 城、亚洲 22 城。全部 347 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 209,160,916 字节。

**萨姆松批次（2026-12-30，第288轮批次5）**：由 `scripts/build-samsun-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E036_00.tif 生成；本地 PBF place=city 节点 `n26486105`，`name=Samsun`（该 PBF 节点无 name:en），原始坐标 41.2946149, 36.3320596，中心/红点按四位小数取 41.2946, 36.3321。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Samsun 数据 590,775 字节，含 2,489 条道路要素（major + minor，不含等高线）和 154 条等高线（contour）；新增后 349 城、欧洲 304 城、亚洲 23 城。全部 348 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 209,751,691 字节。

**恰尔尚巴批次（2026-12-30，第288轮批次5）**：由 `scripts/build-carsamba-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E036_00.tif 生成；本地 PBF place=town 节点 `n208466506`，`name=Çarşamba`（该 PBF 节点无 name:en），原始坐标 41.1982911, 36.7270196，中心/红点按四位小数取 41.1983, 36.7270。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Carsamba 数据 413,231 字节，含 1,565 条道路要素（major + minor，不含等高线）和 386 条等高线（contour）；新增后 350 城、欧洲 304 城、亚洲 24 城。全部 349 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 210,164,922 字节。

**于尼耶批次（2026-12-30，第288轮批次5）**：由 `scripts/build-unye-city.py` 使用本地土耳其 PBF（658,424,484 字节）与 DEM 瓦片 N41_00_E037_00.tif 生成；本地 PBF place=town 节点 `n27013443`，`name=Ünye`（该 PBF 节点无 name:en），原始坐标 41.1262405, 37.2853616，中心/红点按四位小数取 41.1262, 37.2854。采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Unye 数据 498,931 字节，含 1,473 条道路要素（major + minor，不含等高线）和 315 条等高线（contour）；新增后 351 城、欧洲 304 城、亚洲 25 城。全部 350 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 210,663,853 字节。
