# 预设待办清单（2026-12-13 欧洲扩充批次后）

已生成 38 城。2026-12-13 欧洲批次新增布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；由 `scripts/build-europe-feb-cities.py` 生成并验证。五个完整 Geofabrik 包保留在 `/Volumes/1T/geofabrik-europe/`。以下为剩余待办城市。
| 城市 | 中心 (lat, lng) | Geofabrik 包 | 包大小 |
|---|---|---|---|
| 赫尔辛基 Helsinki | 60.1699, 24.9384 | europe/finland-latest | 780MB |
| 奥克兰 Auckland | -36.8485, 174.7633 | australia-oceania/new-zealand/new-zealand-latest | 408MB（已下约 168MB 断点在 /Volumes/1T/geofabrik-europe/，curl -C - 续） |
| 汉密尔顿 Hamilton | -37.7870, 175.2793 | 同新西兰包 | 同上 |
| 休斯顿 Houston | 29.7604, -95.3698 | north-america/us/texas-latest | 731MB |
| 奥斯汀 Austin | 30.2672, -97.7431 | 同德州包 | 同上 |
| 布朗斯维尔 Brownsville | 25.9300, -97.4842 | 同德州包 | 同上 |
| 洛杉矶 Los Angeles | 34.0522, -118.2437 | north-america/us/california-latest | 1.34GB |
| 奥兰多 Orlando | 28.5383, -81.3792 | north-america/us/florida-latest | 664MB |
| 迈阿密 Miami | 25.7617, -80.1918 | 同佛罗里达包 | 同上 |
| 可可海滩 Cocoa Beach | 28.3200, -80.6076 | 同佛罗里达包 | 同上 |
| 瓦加 Vágar（法罗） | 62.0636, -7.2772 | europe/faroe-islands-latest | 约 8MB（小包，可优先） |

等高线：Copernicus DEM 瓦片按城市所在 1° 格下载
（`https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_<tile>_DEM/`），
窗口/等高线/合并流程见 lib/mapPhoto/README.md 欧洲扩充批次记录；
平原城间隔 10m、丘陵 20m、山地 50m，密集平原城（如米兰）用
20m + rdp 0.0003 + min-len 200 控体积。
