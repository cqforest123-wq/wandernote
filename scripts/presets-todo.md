# 预设待办清单（2026-12-14 洛杉矶奥兰多批次后）

已生成 47 城。2026-12-13 欧洲批次新增布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；由 `scripts/build-europe-feb-cities.py` 生成并验证。随后新增赫尔辛基与瓦加，由 `scripts/build-may-faroe-cities.py` 生成并验证；2026-12-14 新增奥克兰与汉密尔顿，由 `scripts/build-nz-cities.py` 生成并验证。随后新增休斯顿、奥斯汀与布朗斯维尔，由 `scripts/build-texas-cities.py` 生成并验证。随后新增洛杉矶与奥兰多，由 `scripts/build-la-orlando-cities.py` 生成并验证。Geofabrik 包保留在 `/Volumes/1T/geofabrik-europe/`。以下为剩余待办城市。
| 城市 | 中心 (lat, lng) | Geofabrik 包 | 包大小 |
|---|---|---|---|
| 迈阿密 Miami | 25.7617, -80.1918 | 同佛罗里达包 | 同上 |
| 可可海滩 Cocoa Beach | 28.3200, -80.6076 | 同佛罗里达包 | 同上 |

等高线：Copernicus DEM 瓦片按城市所在 1° 格下载
（`https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_<tile>_DEM/`），
窗口/等高线/合并流程见 lib/mapPhoto/README.md 欧洲扩充批次记录；
平原城间隔 10m、丘陵 20m、山地 50m，密集平原城（如米兰）用
20m + rdp 0.0003 + min-len 200 控体积。
