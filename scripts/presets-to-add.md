# P5 新预设准备（只做准备，不下载、不切块）

状态：准备文件，2026-12-03 写。执行（下载 Geofabrik 包 → osmium 切块 →
写 `lib/mapPhoto/data/<id>.js` → 注册进 `presets.js`）等 Mac mini M4
回来后在构建机上做，不要在酒店 Wi-Fi 下大包，不要在 Air 上切块。

来源：风格素材（豆包 AI 生成图）里的地点。总表共 10 个预设、9 个地区
（开普敦出现 2 个预设：城市 + 桌山，共用一份数据），即 **10 个预设、9 份数据文件**。

执行完后预设总数：12 → 22。

> 注（2026-12-05 纠正）：原标题写“11 张图、11 个预设、10 份数据文件、总数 12 → 23”，与总表（10 个预设、9 个地区、9 份数据文件）不符；未找到第 11 个地点（第 11 张素材图）的依据，可能是标题笔误，待用户确认是否有遗漏的素材图地点。总表未动。

## 决定 1：取数窗口口径——0.16° × 0.12°，不是 0.08° × 0.06°

任务简报里写的是 0.08° × 0.06°，但那是手机端按需下载窗口
（`lib/mapPhoto/osm.js` 的 `DEFAULT_SPAN_LNG/LAT`）。实测 12 个已有
预设的数据文件实际跨度是 0.16° × 0.12°：

- `queenstown.js`：lng 跨度 0.1599，lat 跨度 0.1189
- `paris.js`：lng 跨度 0.16，lat 跨度 0.12

`scripts/build_region.py` / `scripts/extract_region.py` 的示例也都用
`--span 0.16,0.12`。下面所有 bbox 都按 **中心 ±0.08 lng、±0.06 lat**
算。如果按 0.08 × 0.06 切，新预设的地图范围只有老预设的一半，
屏上看起来会明显比老预设“ zoom 得更近”。执行时如主 Muse 另有决定，
以他的为准，但不要混用两种口径。

relX / relY 的算法：`relX = (lng - minLng) / 0.16`，
`relY = (maxLat - lat) / 0.12`（北在上）。peak / waters 的 rel 值是按
地理坐标算的初值，执行时按切出来的实际数据核对一遍再定。

## 决定 2：开普敦和桌山——两个预设，共用一份数据

- 两地相距约 4.3 km（市中心 -33.9249, 18.4241；桌山顶 -33.9628, 18.4098），
  一个 0.16° × 0.12° 窗口（约 14.8 km × 13.3 km）能同时框住，
  共用中心点 -33.944, 18.417。
- 只下一份南非包、只切一次，产出 `data/cape-town.js` 一份文件；
  `presets.js` 里写两个条目（不同 pin、不同标题、不同 peak/waters 指向），
  import 一次、两个条目共用同一个 data 对象。
- 合并成一个预设会丢掉其中一张素材图的红点，所以不合并。

## 预设规格总表

| # | id | 城市 / 副标题 | 红点 pin (lat, lng) | 中心 (lat, lng) | bbox (minLng, minLat, maxLng, maxLat) | Geofabrik 包 |
|---|----|---------------|---------------------|-----------------|----------------------------------------|--------------|
| 1 | cape-town | CAPE TOWN / WESTERN CAPE · SOUTH AFRICA | -33.9249, 18.4241（市中心） | -33.944, 18.417 | 18.3370, -34.0040, 18.4970, -33.8840 | south-africa |
| 2 | table-mountain | CAPE TOWN / WESTERN CAPE · SOUTH AFRICA | -33.9628, 18.4098（桌山顶） | -33.944, 18.417 | 同上（共用 cape-town.js） | south-africa（不另下） |
| 3 | giza-pyramids | GIZA / GIZA · EGYPT | 29.9792, 31.1342（大金字塔） | 29.9792, 31.1342 | 31.0542, 29.9192, 31.2142, 30.0392 | egypt |
| 4 | bagan | BAGAN / MANDALAY · MYANMAR | 21.1717, 94.8585（阿难陀寺） | 21.1717, 94.8585 | 94.7785, 21.1117, 94.9385, 21.2317 | myanmar |
| 5 | angkor-wat | SIEM REAP / SIEM REAP · CAMBODIA | 13.4125, 103.8670（吴哥窟） | 13.4125, 103.8670 | 103.7870, 13.3525, 103.9470, 13.4725 | cambodia |
| 6 | masai-mara | MASAI MARA / NAROK · KENYA | -1.4931, 35.1439（保护区中心） | -1.4931, 35.1439 | 35.0639, -1.5531, 35.2239, -1.4331 | kenya |
| 7 | serengeti | SERENGETI / ARUSHA · TANZANIA | -2.3333, 34.8333（塞罗内拉） | -2.3333, 34.8333 | 34.7533, -2.3933, 34.9133, -2.2733 | tanzania |
| 8 | victoria-falls | VICTORIA FALLS / MATABELELAND NORTH · ZIMBABWE | -17.9243, 25.8572（瀑布城） | -17.9243, 25.8572 | 25.7772, -17.9843, 25.9372, -17.8643 | zimbabwe + zambia（见注） |
| 9 | kilimanjaro | KILIMANJARO / KILIMANJARO · TANZANIA | -3.0758, 37.3533（乌呼鲁峰） | -3.0758, 37.3533 | 37.2733, -3.1358, 37.4333, -3.0158 | tanzania |
| 10 | palolem-beach | PALOLEM / GOA · INDIA | 15.0100, 74.0233（海滩） | 15.0100, 74.0233 | 73.9433, 14.9500, 74.1033, 15.0700 | india western-zone |

## Geofabrik 包清单（2026-12-03 在 VM 上 `curl -I` 核实的大小，快照值）

| 包 | URL | 大小 |
|----|-----|------|
| south-africa | https://download.geofabrik.de/africa/south-africa-latest.osm.pbf | 425,442,782 B ≈ 406 MiB |
| egypt | https://download.geofabrik.de/africa/egypt-latest.osm.pbf | 179,364,014 B ≈ 171 MiB |
| myanmar | https://download.geofabrik.de/asia/myanmar-latest.osm.pbf | 289,845,317 B ≈ 276 MiB |
| cambodia | https://download.geofabrik.de/asia/cambodia-latest.osm.pbf | 41,424,528 B ≈ 40 MiB |
| kenya | https://download.geofabrik.de/africa/kenya-latest.osm.pbf | 352,889,526 B ≈ 337 MiB |
| tanzania | https://download.geofabrik.de/africa/tanzania-latest.osm.pbf | 706,945,303 B ≈ 674 MiB |
| zimbabwe | https://download.geofabrik.de/africa/zimbabwe-latest.osm.pbf | 182,425,906 B ≈ 174 MiB |
| zambia | https://download.geofabrik.de/africa/zambia-latest.osm.pbf | 252,645,725 B ≈ 241 MiB |
| india western-zone | https://download.geofabrik.de/asia/india/western-zone/western-zone-latest.osm.pbf | 223,171,521 B ≈ 213 MiB |

合计约 2,532 MiB（≈ 2.47 GiB）。注意两点：

- 帕洛莱姆不要下印度全国包（`asia/india-latest.osm.pbf`，1,719,039,466 B
  ≈ 1.64 GiB），果阿在 western-zone 分包里，213 MiB 就够。
- 坦桑尼亚包最大（674 MiB），塞伦盖蒂和乞力马扎罗共用一份，只下一次。
- Geofabrik 的 `latest` 每天更新，执行时大小会有出入，以当时为准。

## 各预设条目（按 `presets.js` 现有格式，执行时照抄注册）

continent / country 按总表里的地区写；`night: false`；`skyColor` 默认
`'#6FA8DC'`（白天蓝），吉萨用 `'#E8D5A3'`（沙色，执行时可调）。

1. **cape-town** — cityEn `CAPE TOWN`，cityCn `开普敦`，short `开普敦`，
   subtitle `WESTERN CAPE · SOUTH AFRICA`，locationName
   `Cape Town City Centre`，locationCn `开普敦市中心`，
   center `{ lat: -33.944, lng: 18.417 }`，pin `{ lat: -33.9249, lng: 18.4241 }`，
   peak `{ label: 'Table Mountain (1,085 m)', relX: 0.46, relY: 0.66 }`，
   waters `[{ label: 'Table Bay', relX: 0.52, relY: 0.13 }]`，data: cape-town。
2. **table-mountain** — cityEn `CAPE TOWN`，cityCn `开普敦`，short `桌山`，
   subtitle 同上，locationName `Table Mountain`，locationCn `桌山`，
   center / bbox / data 与 cape-town 完全相同，
   pin `{ lat: -33.9628, lng: 18.4098 }`，peak / waters 与 cape-town 相同。
3. **giza-pyramids** — cityEn `GIZA`，cityCn `吉萨`，short `吉萨金字塔`，
   subtitle `GIZA · EGYPT`，locationName `Great Pyramid of Giza`，
   locationCn `吉萨大金字塔`，center = pin `{ lat: 29.9792, lng: 31.1342 }`，
   peak 无，waters 无（尼罗河在 bbox 以东约 8 km，框不进来，不要硬标）。
4. **bagan** — cityEn `BAGAN`，cityCn `蒲甘`，short `蒲甘`，
   subtitle `MANDALAY · MYANMAR`，locationName `Ananda Temple`，
   locationCn `阿难陀寺`，center = pin `{ lat: 21.1717, lng: 94.8585 }`，
   peak 无，waters `[{ label: 'Irrawaddy River', relX: 0.20, relY: 0.51 }]`。
5. **angkor-wat** — cityEn `SIEM REAP`，cityCn `暹粒`，short `吴哥窟`，
   subtitle `SIEM REAP · CAMBODIA`，locationName `Angkor Wat`，
   locationCn `吴哥窟`，center = pin `{ lat: 13.4125, lng: 103.8670 }`，
   peak `{ label: 'Phnom Bakheng', relX: 0.49, relY: 0.41 }`（执行时核对），
   waters `[{ label: 'West Baray', relX: 0.08, relY: 0.35 }]`。
6. **masai-mara** — cityEn `MASAI MARA`，cityCn `马赛马拉`，short `马赛马拉`，
   subtitle `NAROK · KENYA`，locationName `Masai Mara National Reserve`，
   locationCn `马赛马拉国家保护区`，center = pin `{ lat: -1.4931, lng: 35.1439 }`，
   peak 无，waters `[{ label: 'Mara River', relX: 0.10, relY: 0.47 }]`。
   注意：保护区内铺装路极少，切出来可能只有一两条主干道，先看数据再定
   要不要接受“稀疏”效果，不要为了填满而放宽口径。
7. **serengeti** — cityEn `SERENGETI`，cityCn `塞伦盖蒂`，short `塞伦盖蒂`，
   subtitle `ARUSHA · TANZANIA`，locationName `Seronera`，locationCn `塞罗内拉`，
   center = pin `{ lat: -2.3333, lng: 34.8333 }`，peak 无，waters 无。
   注意：同马赛马拉，草原区路网稀疏，执行时先看切出来的条数。
8. **victoria-falls** — cityEn `VICTORIA FALLS`，cityCn `维多利亚瀑布`，
   short `维多利亚瀑布`，subtitle `MATABELELAND NORTH · ZIMBABWE`，
   locationName `Victoria Falls`，locationCn `维多利亚瀑布`，
   center = pin `{ lat: -17.9243, lng: 25.8572 }`，peak 无，
   waters `[{ label: 'Zambezi River', relX: 0.14, relY: 0.47 }]`。
   注意：bbox 横跨赞比西河（津巴布韦 / 赞比亚边境），Geofabrik 国家包是
   按国界裁的，只切津巴布韦包会丢掉北岸（利文斯顿一侧）的路。
   执行时两个包用同一 bbox 各切一次，再 `osmium merge` 合并后走
   thin 流程；如果北岸确实没路，合并后以实际数据为准。
9. **kilimanjaro** — cityEn `KILIMANJARO`，cityCn `乞力马扎罗`，
   short `乞力马扎罗`，subtitle `KILIMANJARO · TANZANIA`，
   locationName `Uhuru Peak (5,895 m)`，locationCn `乌呼鲁峰`，
   center = pin `{ lat: -3.0758, lng: 37.3533 }`，peak 故意不另写——
   红点本身就是峰顶，另写 peak 会在同一点叠两个标注。
   waters 无。注意：山区公路稀疏，同 6、7，先看数据。
   （2026-12-05 执行结果：按方案 (a)，extract_region.py --extra-minor track
   只收 12 条 highway=track 为 minor，138 条 highway=path 不收，产出
   kilimanjaro.js 2.5KB / 12 条，已注册。）
10. **palolem-beach** — cityEn `PALOLEM`，cityCn `帕洛莱姆`，
    short `帕洛莱姆海滩`，subtitle `GOA · INDIA`，locationName `Palolem Beach`，
    locationCn `帕洛莱姆海滩`，center = pin `{ lat: 15.01, lng: 74.0233 }`，
    peak 无，waters `[{ label: 'Arabian Sea', relX: 0.10, relY: 0.50 }]`。

## mini 回来后在构建机上执行的步骤

前置：构建机（mini M4，家里宽带，不要在酒店 Wi-Fi 下包）装好
`osmium-tool`（`brew install osmium-tool`）；确认磁盘够用——9 个包
约 2.5 GiB，下完切完可删包，只留切出来的 `data/*.js`。

1. 下包（一个个下，不要并行；示例）：
   `curl -L -o /tmp/south-africa-latest.osm.pbf https://download.geofabrik.de/africa/south-africa-latest.osm.pbf`
   其余 8 个包按上表 URL 同理，存 `/tmp/`。
2. 逐个切块（在仓库目录下跑；`--span 0.16,0.12`，不要用 0.08,0.06）：
   `python3 scripts/extract_region.py --pbf /tmp/south-africa-latest.osm.pbf --id cape-town --label "Cape Town" --center -33.944,18.417 --span 0.16,0.12 --outdir lib/mapPhoto/data`
   其余 id / center 按总表替换；开普敦只切一次（table-mountain 不另切）。
   维多利亚瀑布：zimbabwe 和 zambia 各切一次（同一 `--center` /
   `--span`），`osmium merge` 后再进 thin 流程，产出 `victoria-falls.js`。
3. 核对每个产出：红点在 bbox 内、文件非空、条数合理（稀疏地区先看
   条数再定接受与否）；`presets.js` 里加 import + 条目（table-mountain
   共用 cape-town 的 import，不另写 import）；`README.md` 里预设数
   12 → 22、体积约 10 MB → 实测值。
4. 验证：`npx tsc --noEmit` 零报错；`npx expo export --platform ios` 通过；
   真机视觉（新预设在 6 套风格下的效果、peak/waters 标注位置）记进
   真机清单 P2，不在这批编造。
5. 提交一笔，本地提交、不推（等用户在图形界面终端推，或配好 GitHub
   SSH key 后再推）；不要动 1.1.2 主线、P0 硬化、版本号。

## 体积估算（执行时以实测为准）

12 个已有预设合计约 10 MB。新 9 份数据里开普敦、吉萨、吴哥窟、
帕洛莱姆是城镇/景区路网，估计各 0.5–2 MB；马赛马拉、塞伦盖蒂、
乞力马扎罗是稀疏区，估计各 <0.5 MB；合计估计新增 5–9 MB，
执行完预设数据总量约 15–19 MB。App 可以大一点没关系（用户 2026-12-02
定），不用为省体积砍数据。


# Preset entries built from phone requests 2026-12-13T14:11:42

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// vaduz - Vaduz (47.141,9.5209), from liechtenstein-latest.osm.pbf
import vaduz from './data/vaduz.js';
  {
    id: 'vaduz',
    continent: '',
    country: '',
    cityEn: 'VADUZ',
    cityCn: 'Vaduz',
    short: 'Vaduz',
    subtitle: '',
    locationName: 'Vaduz',
    locationCn: 'Vaduz',
    center: { lat: 47.141, lng: 9.5209 },
    pin: { lat: 47.141, lng: 9.5209 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: vaduz,
  },


# Preset entries built from phone requests 2026-12-13T14:11:43

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// luxembourg - Luxembourg (49.6116,6.1319), from luxembourg-latest.osm.pbf
import luxembourg from './data/luxembourg.js';
  {
    id: 'luxembourg',
    continent: '',
    country: '',
    cityEn: 'LUXEMBOURG',
    cityCn: 'Luxembourg',
    short: 'Luxembourg',
    subtitle: '',
    locationName: 'Luxembourg',
    locationCn: 'Luxembourg',
    center: { lat: 49.6116, lng: 6.1319 },
    pin: { lat: 49.6116, lng: 6.1319 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: luxembourg,
  },


# Preset entries built from phone requests 2026-12-13T14:24:29

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// rome - Rome (41.9028,12.4964), from centro-latest.osm.pbf
import rome from './data/rome.js';
  {
    id: 'rome',
    continent: '',
    country: '',
    cityEn: 'ROME',
    cityCn: 'Rome',
    short: 'Rome',
    subtitle: '',
    locationName: 'Rome',
    locationCn: 'Rome',
    center: { lat: 41.9028, lng: 12.4964 },
    pin: { lat: 41.9028, lng: 12.4964 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: rome,
  },

// florence - Florence (43.7696,11.2558), from centro-latest.osm.pbf
import florence from './data/florence.js';
  {
    id: 'florence',
    continent: '',
    country: '',
    cityEn: 'FLORENCE',
    cityCn: 'Florence',
    short: 'Florence',
    subtitle: '',
    locationName: 'Florence',
    locationCn: 'Florence',
    center: { lat: 43.7696, lng: 11.2558 },
    pin: { lat: 43.7696, lng: 11.2558 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: florence,
  },

// pisa - Pisa (43.7228,10.4017), from centro-latest.osm.pbf
import pisa from './data/pisa.js';
  {
    id: 'pisa',
    continent: '',
    country: '',
    cityEn: 'PISA',
    cityCn: 'Pisa',
    short: 'Pisa',
    subtitle: '',
    locationName: 'Pisa',
    locationCn: 'Pisa',
    center: { lat: 43.7228, lng: 10.4017 },
    pin: { lat: 43.7228, lng: 10.4017 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: pisa,
  },


# Preset entries built from phone requests 2026-12-13T14:28:28

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// copenhagen - Copenhagen (55.6761,12.5683), from denmark-latest.osm.pbf
import copenhagen from './data/copenhagen.js';
  {
    id: 'copenhagen',
    continent: '',
    country: '',
    cityEn: 'COPENHAGEN',
    cityCn: 'Copenhagen',
    short: 'Copenhagen',
    subtitle: '',
    locationName: 'Copenhagen',
    locationCn: 'Copenhagen',
    center: { lat: 55.6761, lng: 12.5683 },
    pin: { lat: 55.6761, lng: 12.5683 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: copenhagen,
  },


# Preset entries built from phone requests 2026-12-13T14:36:25

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// venice - Venice (45.4408,12.3155), from nord-est-latest.osm.pbf
import venice from './data/venice.js';
  {
    id: 'venice',
    continent: '',
    country: '',
    cityEn: 'VENICE',
    cityCn: 'Venice',
    short: 'Venice',
    subtitle: '',
    locationName: 'Venice',
    locationCn: 'Venice',
    center: { lat: 45.4408, lng: 12.3155 },
    pin: { lat: 45.4408, lng: 12.3155 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: venice,
  },


# Preset entries built from phone requests 2026-12-13T14:38:30

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// zurich - Zurich (47.3769,8.5417), from switzerland-latest.osm.pbf
import zurich from './data/zurich.js';
  {
    id: 'zurich',
    continent: '',
    country: '',
    cityEn: 'ZURICH',
    cityCn: 'Zurich',
    short: 'Zurich',
    subtitle: '',
    locationName: 'Zurich',
    locationCn: 'Zurich',
    center: { lat: 47.3769, lng: 8.5417 },
    pin: { lat: 47.3769, lng: 8.5417 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: zurich,
  },

// geneva - Geneva (46.2044,6.1432), from switzerland-latest.osm.pbf
import geneva from './data/geneva.js';
  {
    id: 'geneva',
    continent: '',
    country: '',
    cityEn: 'GENEVA',
    cityCn: 'Geneva',
    short: 'Geneva',
    subtitle: '',
    locationName: 'Geneva',
    locationCn: 'Geneva',
    center: { lat: 46.2044, lng: 6.1432 },
    pin: { lat: 46.2044, lng: 6.1432 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: geneva,
  },


# Preset entries built from phone requests 2026-12-13T14:43:48

Already registered into `lib/mapPhoto/presets.js`; kept here as a record.

// milan - Milan (45.4642,9.19), from nord-ovest-latest.osm.pbf
import milan from './data/milan.js';
  {
    id: 'milan',
    continent: '',
    country: '',
    cityEn: 'MILAN',
    cityCn: 'Milan',
    short: 'Milan',
    subtitle: '',
    locationName: 'Milan',
    locationCn: 'Milan',
    center: { lat: 45.4642, lng: 9.19 },
    pin: { lat: 45.4642, lng: 9.19 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: milan,
  },

// como - Como (45.8081,9.0852), from nord-ovest-latest.osm.pbf
import como from './data/como.js';
  {
    id: 'como',
    continent: '',
    country: '',
    cityEn: 'COMO',
    cityCn: 'Como',
    short: 'Como',
    subtitle: '',
    locationName: 'Como',
    locationCn: 'Como',
    center: { lat: 45.8081, lng: 9.0852 },
    pin: { lat: 45.8081, lng: 9.0852 },
    skyColor: '#5B8DBF',
    night: false,
    peak: null,
    waters: [],
    data: como,
  },
