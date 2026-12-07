# 地图照片 · 试用版（WanderNote 内）

本地优先，无账号、无瓦片、无网络数据库。

## 怎么做

- 照片：本机相册选图，`expo-image-picker` + `lib/localMedia.js` 存到 `wandernote-media/`。
- 地图线稿：本机画。`lib/mapPhoto/data/*.js` 是打包进 App 的三城离线预设；
  其他地方按需下载（见下），运行时用 `lib/mapPhoto/render.js`（墨卡托投影）
  转成 `react-native-svg` 的 Polyline，底色透出照片天空。预览和导出用同一套
  投影 / 线宽 / 风格配置。
- 定位：系统地理编码（`expo-location` 的 `geocodeAsync`，经 `lib/geocoding.js` /
  `placeSearch.js`），国内系统编码返回 GCJ-02 坐标时用
  `lib/mapPhoto/projection.js` 的 `gcj02ToWgs84` 纠偏到 WGS-84 再落点。
  系统地图（`react-native-maps` 默认 Apple MapKit）只用来确认红点位置，
  不做成图底图。
- 比例尺：按纬度 + 地图跨度实时换算，取 1 / 2 / 5 / 10 km 中最接近的整数。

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
  清掉，占用回到 0。离线预设 22 城合计约 17.0MB，随 App 安装包走，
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
4. **副标题在密路网上可读性差**：巴黎 `ILE-DE-FRANCE · FRANCE`、东京 `KANTO · JAPAN` 白字叠在密集白路网上，路网线穿字。改法：`render.js` 新增 `textShadowColorFor`（按 `textColor` 亮度定：亮字配深色晕、暗字配亮色晕），预览经典/杂志副标题加 `textShadow`（offset 0,1、radius 3），SVG 杂志副标题加 `paint-order="stroke"` 描边（stroke-width 3），HTML 导出 `.sub` / `.magSub` 加 `text-shadow`。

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
