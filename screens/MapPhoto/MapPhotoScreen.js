// Map Photo editor (trial, feature-flagged).
// Local-first: photo from the device library, map lines from bundled
// GeoJSON (lib/mapPhoto/data/*) or from on-demand downloads cached locally
// (lib/mapPhoto/cache.js, wandernote-map-photo-cache/). Position from the
// system geocoder. No tiles, no account, no network database.
// See lib/mapPhoto/README.md.
// P0-1 (2026-12-07) 照片导入生成：除经典上下拼贴外，新增全幅背景模式
// （bgMode === 'full'）：导入的照片铺满整幅预览，地图线稿作叠加层，
// 可拖动、缩放、调透明度；线稿风格（透明底）默认，填色底图只作可选项。
// 导出仍走现有 PNG / 4K 管线（抓预览，所见即所得）；PDF / SVG / HTML
// 按经典版式生成，全幅模式下不提供，避免导出与预览不一致。
// P0-2 (2026-12-07) 高光海报一键生成：杂志标题版之外新增极简数据版
// （小标题 + 里程/爬升/日期 + 细框，左上）；第 4 节有“一键生成高光
// 海报”按钮（一次套用当前模板：大标题/数据行 + 细框）与“换照片”
// 按钮（只换底图，模板、标题、坐标、细框、叠加层位置都不动）。
// PNG 导出直接抓预览（所见即所得）；PDF / SVG / HTML 走 exporter.js
// 的同几何 dataTitleSvg，预览与导出一致。
// 高光海报拼贴（2026-12-13 串行第八轮第 6 批）：照片区可拼 2/3/4 张
// （collage.js 几何），地图与标题不变；PNG 抓预览含拼贴，PDF/SVG
// 仍单张主照片并明说；照片没选齐时 PNG 导出拦下提示，不出空格子；
// 批量导出按单图逐张，拼贴暂时收起、批量后恢复。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Image, PanResponder, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import MapView, { Marker } from 'react-native-maps';
import { captureRef } from 'react-native-view-shot';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MediaLibrary from 'expo-media-library';
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient, Polygon, Polyline, Rect, Text as SvgText, Stop } from 'react-native-svg';
import { storeLocalMedia } from '../../lib/localMedia';
import { searchPlaces } from '../../lib/placeSearch';
import { MAP_PHOTO_ATTRIBUTION, MAP_PHOTO_PRESETS, getPreset } from '../../lib/mapPhoto/presets';
import { CLASSIC_VARIANTS, DATA_VARIANTS, MAGAZINE_VARIANTS, contourRings, dataCells, dataGridMetrics, dataHero, posterDataLines, wrapTextLines, filterPolylines, lineColorFor, lineOpacityFor, lineWidthFor, linesToPolylines, mapOffsetYForPin, nudgeLabelBelowTitle, pinLabelLayout, posterDataLine, textShadowColorFor, titleGlyphBoxes, titleLabelZones, titleZoneFor, translatePoints, stampCityFontSize, verticalTitleMetrics } from '../../lib/mapPhoto/render';
import { availableConversions, conversionKindLabel, conversionLine } from '../../lib/mapPhoto/convert';
import { formatKm, gradeRoads, gradeSegmentsToPolylines, slopeLegendItems, slopeLegendLine, slopeLegendWidths } from '../../lib/mapPhoto/grade';
import { formatCoord, gcj02ToWgs84, project, unproject } from '../../lib/mapPhoto/projection';
import { buildExportHtml, buildMapSvg, exportPdf, exportSvgAndHtml } from '../../lib/mapPhoto/exporter';
import { DEFAULT_MAP_PHOTO_STYLE_ID, MAP_PHOTO_STYLES, getStyle } from '../../lib/mapPhoto/styles';
import { fetchMapDataForCenter, listPendingRequests, requestRegion } from '../../lib/mapPhoto/downloader';
import { cacheStats, clearCache, clearPendingRequests, getCachedMapData, removePendingRequest, saveMapData } from '../../lib/mapPhoto/cache';
import { pointInBbox } from '../../lib/mapPhoto/osm';
import { buildRequestsExport, findPendingDuplicate, formatRequestedAt, pendingPresetCoverage } from '../../lib/mapPhoto/pendingRequests';
import { captureWithFallback, diskCheck, diskShortMessage, estimatePngBytes, formatBytes, photosPermissionDecision, requiredFreeBytes, verifySavedFile } from '../../lib/mapPhoto/exportGuard';
import { MAX_BATCH_PHOTOS, batchFileName, batchRequiredFreeBytes, formatBatchSummary, planBatch, runBatch, summarizeBatch } from '../../lib/mapPhoto/batchExport';
import { FAVORITES_KEY, buildPresetSections, parseFavorites, toggleFavorite } from '../../lib/mapPhoto/presetSearch';
import { COLLAGE_LAYOUTS, collageBatchNote, collageCells, collageCount, collageStatus, normalizeCollageLayout, planCollage } from '../../lib/mapPhoto/collage';
import { PORTFOLIO_DISPLAY_LIMIT, PORTFOLIO_KIND_LABEL, buildPortfolio, formatPortfolioTime, portfolioSummaryText } from '../../lib/mapPhoto/portfolio';
import { TITLE_FONTS, TITLE_WEIGHTS, normalizeTitleFont, normalizeTitleWeight, resolveTitleFont, titleFontSummary } from '../../lib/mapPhoto/titleFont';
import { MAP_COLOR_THEMES, applyColorTheme, colorThemeSummary, normalizeColorTheme } from '../../lib/mapPhoto/colorTheme';
import { ANNOTATION_DOT_COLOR, MAX_ANNOTATIONS, MAX_ANNOTATION_TITLE, addAnnotation, annotationLayout, annotationSummaryText, removeAnnotation, renameAnnotation } from '../../lib/mapPhoto/annotations';
import { MAX_ROUTE_POINTS, ROUTE_COLORS, addHandPoint, parseRouteImport, routeLayout, routeSummaryText, undoRoutePoint } from '../../lib/mapPhoto/route';
import { FRAME_OPTIONS, frameGeometry, frameSummary, normalizeFrame } from '../../lib/mapPhoto/frame';
import { MAX_WATERMARK_CHARS, WATERMARK_POSITIONS, WATERMARK_TONES, normalizeWatermarkPos, normalizeWatermarkTone, watermarkLayout, watermarkSummary } from '../../lib/mapPhoto/watermark';
import { SCALE_BAR_OPTIONS, normalizeScaleBar, scaleBarLayout, scaleBarSummary } from '../../lib/mapPhoto/scaleBar';
import { GRATICULE_OPTIONS, graticuleLayout, graticuleSummary, normalizeGraticule } from '../../lib/mapPhoto/graticule';
import { RANGE_RINGS_OPTIONS, normalizeRangeRings, rangeRingsLayout, rangeRingsSummary } from '../../lib/mapPhoto/rangeRings';
import { COMPASS_OPTIONS, compassLayout, compassSummary, normalizeCompass } from '../../lib/mapPhoto/compass';
import { CROSSHAIR_OPTIONS, crosshairLayout, crosshairSummary, normalizeCrosshair } from '../../lib/mapPhoto/crosshair';
import { CORNER_COORDS_OPTIONS, cornerCoordsLayout, cornerCoordsSummary, normalizeCornerCoords } from '../../lib/mapPhoto/cornerCoords';
import { EXTENT_STRIP_OPTIONS, extentPillBg, extentStripLayout, extentStripSummary, normalizeExtentStrip } from '../../lib/mapPhoto/extentStrip';
import { PIN_STRIP_OPTIONS, pinPillBg, pinStripLayout, pinStripSummary, normalizePinStrip } from '../../lib/mapPhoto/pinStrip';
import { DEFAULT_LEGEND_STRIP, LEGEND_STRIP_OPTIONS, legendPillBg, legendStripLayout, legendStripSummary, normalizeLegendStrip } from '../../lib/mapPhoto/legendStrip';
import { DEFAULT_LENGTH_STRIP, LENGTH_STRIP_OPTIONS, lengthPillBg, lengthStripLayout, lengthStripSummary, normalizeLengthStrip } from '../../lib/mapPhoto/lengthStrip';
import { DEFAULT_LONGEST_STRIP, LONGEST_STRIP_OPTIONS, longestStripLayout, longestStripSummary, normalizeLongestStrip } from '../../lib/mapPhoto/longestStrip';
import { DEFAULT_DENSITY_STRIP, DENSITY_STRIP_OPTIONS, densityStripLayout, densityStripSummary, normalizeDensityStrip } from '../../lib/mapPhoto/densityStrip';
import { DEFAULT_AVERAGE_STRIP, AVERAGE_STRIP_OPTIONS, averageStripLayout, averageStripSummary, normalizeAverageStrip } from '../../lib/mapPhoto/averageStrip';
import { DEFAULT_MEDIAN_STRIP, MEDIAN_STRIP_OPTIONS, medianStripLayout, medianStripSummary, normalizeMedianStrip } from '../../lib/mapPhoto/medianStrip';
import { DEFAULT_QUARTILE_STRIP, QUARTILE_STRIP_OPTIONS, quartileStripLayout, quartileStripSummary, normalizeQuartileStrip } from '../../lib/mapPhoto/quartileStrip';
import { DEFAULT_STDDEV_STRIP, STDDEV_STRIP_OPTIONS, stddevStripLayout, stddevStripSummary, normalizeStddevStrip } from '../../lib/mapPhoto/stddevStrip';
import { DEFAULT_RANGE_STRIP, RANGE_STRIP_OPTIONS, rangeStripLayout, rangeStripSummary, normalizeRangeStrip } from '../../lib/mapPhoto/rangeStrip';
import { DEFAULT_P90_STRIP, P90_STRIP_OPTIONS, p90StripLayout, p90StripSummary, normalizeP90Strip } from '../../lib/mapPhoto/p90Strip';
import { DEFAULT_P10_STRIP, P10_STRIP_OPTIONS, p10StripLayout, p10StripSummary, normalizeP10Strip } from '../../lib/mapPhoto/p10Strip';
import { DEFAULT_IQR_STRIP, IQR_STRIP_OPTIONS, iqrStripLayout, iqrStripSummary, normalizeIqrStrip } from '../../lib/mapPhoto/iqrStrip';
import { DEFAULT_MAD_STRIP, MAD_STRIP_OPTIONS, madStripLayout, madStripSummary, normalizeMadStrip } from '../../lib/mapPhoto/madStrip';
import { DEFAULT_TRIMMED_MEAN_STRIP, TRIMMED_MEAN_STRIP_OPTIONS, trimmedMeanStripLayout, trimmedMeanStripSummary, normalizeTrimmedMeanStrip } from '../../lib/mapPhoto/trimmedMeanStrip';
import { DEFAULT_SHORTEST_STRIP, SHORTEST_STRIP_OPTIONS, shortestStripLayout, shortestStripSummary, normalizeShortestStrip } from '../../lib/mapPhoto/shortestStrip';
import { DEFAULT_GEOMETRIC_MEAN_STRIP, GEOMETRIC_MEAN_STRIP_OPTIONS, geometricMeanStripLayout, geometricMeanStripSummary, normalizeGeometricMeanStrip } from '../../lib/mapPhoto/geometricMeanStrip';
import { DEFAULT_HARMONIC_MEAN_STRIP, HARMONIC_MEAN_STRIP_OPTIONS, harmonicMeanStripLayout, harmonicMeanStripSummary, normalizeHarmonicMeanStrip } from '../../lib/mapPhoto/harmonicMeanStrip';
import { DEFAULT_RMS_STRIP, RMS_STRIP_OPTIONS, rmsStripLayout, rmsStripSummary, normalizeRmsStrip } from '../../lib/mapPhoto/rmsStrip';
import { DEFAULT_GINI_STRIP, GINI_STRIP_OPTIONS, giniStripLayout, giniStripSummary, normalizeGiniStrip } from '../../lib/mapPhoto/giniStrip';
import { DEFAULT_THEIL_STRIP, THEIL_STRIP_OPTIONS, theilStripLayout, normalizeTheilStrip } from '../../lib/mapPhoto/theilStrip';
import { DEFAULT_ATKINSON_STRIP, ATKINSON_STRIP_OPTIONS, atkinsonStripLayout, normalizeAtkinsonStrip } from '../../lib/mapPhoto/atkinsonStrip';
import { DEFAULT_HODGES_LEHMANN_STRIP, HODGES_LEHMANN_STRIP_OPTIONS, hodgesLehmannStripLayout, normalizeHodgesLehmannStrip } from '../../lib/mapPhoto/hodgesLehmannStrip';
import { DEFAULT_CV_STRIP, CV_STRIP_OPTIONS, cvStripLayout, cvStripSummary, normalizeCvStrip } from '../../lib/mapPhoto/cvStrip';
import { DEFAULT_SKEWNESS_STRIP, SKEWNESS_STRIP_OPTIONS, skewnessStripLayout, skewnessStripSummary, normalizeSkewnessStrip } from '../../lib/mapPhoto/skewnessStrip';
import { DEFAULT_KURTOSIS_STRIP, KURTOSIS_STRIP_OPTIONS, kurtosisStripLayout, kurtosisStripSummary, normalizeKurtosisStrip } from '../../lib/mapPhoto/kurtosisStrip';
import { DEFAULT_TRIMEAN_STRIP, TRIMEAN_STRIP_OPTIONS, trimeanStripLayout, trimeanStripSummary, normalizeTrimeanStrip } from '../../lib/mapPhoto/trimeanStrip';
import { DEFAULT_WINSORIZED_MEAN_STRIP, WINSORIZED_MEAN_STRIP_OPTIONS, winsorizedMeanStripLayout, winsorizedMeanStripSummary, normalizeWinsorizedMeanStrip } from '../../lib/mapPhoto/winsorizedMeanStrip';
import { DEFAULT_CONTRAHARMONIC_MEAN_STRIP, CONTRAHARMONIC_MEAN_STRIP_OPTIONS, contraharmonicMeanStripLayout, contraharmonicMeanStripSummary, normalizeContraharmonicMeanStrip } from '../../lib/mapPhoto/contraharmonicMeanStrip';
import { DEFAULT_MIDHINGE_STRIP, MIDHINGE_STRIP_OPTIONS, midhingeStripLayout, midhingeStripSummary, normalizeMidhingeStrip } from '../../lib/mapPhoto/midhingeStrip';
import { DEFAULT_QUARTILE_DISPERSION_STRIP, QUARTILE_DISPERSION_STRIP_OPTIONS, quartileDispersionStripLayout, quartileDispersionStripSummary, normalizeQuartileDispersionStrip } from '../../lib/mapPhoto/quartileDispersionStrip';
import { DEFAULT_BOWLEY_SKEWNESS_STRIP, BOWLEY_SKEWNESS_STRIP_OPTIONS, bowleySkewnessStripLayout, bowleySkewnessStripSummary, normalizeBowleySkewnessStrip } from '../../lib/mapPhoto/bowleySkewnessStrip';
import { DEFAULT_MIDRANGE_STRIP, MIDRANGE_STRIP_OPTIONS, midrangeStripLayout, midrangeStripSummary, normalizeMidrangeStrip } from '../../lib/mapPhoto/midrangeStrip';
import { DEFAULT_MEAN_ABSOLUTE_DEVIATION_STRIP, MEAN_ABSOLUTE_DEVIATION_STRIP_OPTIONS, meanAbsoluteDeviationStripLayout, meanAbsoluteDeviationStripSummary, normalizeMeanAbsoluteDeviationStrip } from '../../lib/mapPhoto/meanAbsoluteDeviationStrip';
import { DEFAULT_PEARSON_SKEWNESS_STRIP, PEARSON_SKEWNESS_STRIP_OPTIONS, pearsonSkewnessStripLayout, pearsonSkewnessStripSummary, normalizePearsonSkewnessStrip } from '../../lib/mapPhoto/pearsonSkewnessStrip';
import { DEFAULT_INTERQUARTILE_MEAN_STRIP, INTERQUARTILE_MEAN_STRIP_OPTIONS, interquartileMeanStripLayout, interquartileMeanStripSummary, normalizeInterquartileMeanStrip } from '../../lib/mapPhoto/interquartileMeanStrip';
import { DEFAULT_CUBIC_MEAN_STRIP, CUBIC_MEAN_STRIP_OPTIONS, cubicMeanStripLayout, cubicMeanStripSummary, normalizeCubicMeanStrip } from '../../lib/mapPhoto/cubicMeanStrip';
import { DEFAULT_KELLY_SKEWNESS_STRIP, KELLY_SKEWNESS_STRIP_OPTIONS, kellySkewnessStripLayout, kellySkewnessStripSummary, normalizeKellySkewnessStrip } from '../../lib/mapPhoto/kellySkewnessStrip';
import { DEFAULT_HERONIAN_MEAN_STRIP, HERONIAN_MEAN_STRIP_OPTIONS, heronianMeanStripLayout, heronianMeanStripSummary, normalizeHeronianMeanStrip } from '../../lib/mapPhoto/heronianMeanStrip';
import { DEFAULT_DECILE_RATIO_STRIP, DECILE_RATIO_STRIP_OPTIONS, decileRatioStripLayout, decileRatioStripSummary, normalizeDecileRatioStrip } from '../../lib/mapPhoto/decileRatioStrip';
import { DEFAULT_HERFINDAHL_STRIP, HERFINDAHL_STRIP_OPTIONS, herfindahlStripLayout, herfindahlStripSummary, normalizeHerfindahlStrip } from '../../lib/mapPhoto/herfindahlStrip';
import { DEFAULT_WEIGHTED_MEDIAN_STRIP, WEIGHTED_MEDIAN_STRIP_OPTIONS, weightedMedianStripLayout, weightedMedianStripSummary, normalizeWeightedMedianStrip } from '../../lib/mapPhoto/weightedMedianStrip';
import { DEFAULT_ENTROPY_STRIP, ENTROPY_STRIP_OPTIONS, entropyStripLayout, entropyStripSummary, normalizeEntropyStrip } from '../../lib/mapPhoto/entropyStrip';
import { DEFAULT_HOOVER_STRIP, HOOVER_STRIP_OPTIONS, hooverStripLayout, hooverStripSummary, normalizeHooverStrip } from '../../lib/mapPhoto/hooverStrip';
import { DEFAULT_PALMA_STRIP, PALMA_STRIP_OPTIONS, palmaStripLayout, palmaStripSummary, normalizePalmaStrip } from '../../lib/mapPhoto/palmaStrip';
import { DEFAULT_BONFERRONI_STRIP, BONFERRONI_STRIP_OPTIONS, bonferroniStripLayout, bonferroniStripSummary, normalizeBonferroniStrip } from '../../lib/mapPhoto/bonferroniStrip';
import { DEFAULT_MEAN_LOG_DEVIATION_STRIP, MEAN_LOG_DEVIATION_STRIP_OPTIONS, meanLogDeviationStripLayout, meanLogDeviationStripSummary, normalizeMeanLogDeviationStrip } from '../../lib/mapPhoto/meanLogDeviationStrip';
import { DEFAULT_L_SKEWNESS_STRIP, L_SKEWNESS_STRIP_OPTIONS, lSkewnessStripLayout, lSkewnessStripSummary, normalizeLSkewnessStrip } from '../../lib/mapPhoto/lSkewnessStrip';
import { DEFAULT_L_KURTOSIS_STRIP, L_KURTOSIS_STRIP_OPTIONS, lKurtosisStripLayout, lKurtosisStripSummary, normalizeLKurtosisStrip } from '../../lib/mapPhoto/lKurtosisStrip';
import { DEFAULT_L_CV_STRIP, L_CV_STRIP_OPTIONS, lCvStripLayout, lCvStripSummary, normalizeLCvStrip } from '../../lib/mapPhoto/lCvStrip';
import { DEFAULT_MC_LOONE_STRIP, MC_LOONE_STRIP_OPTIONS, mcLooneStripLayout, mcLooneStripSummary, normalizeMcLooneStrip } from '../../lib/mapPhoto/mcLooneStrip';

// mapPct: default map height share per ratio (P2, 2026-12-12). At a
// flat 38% the 4:3 map is only ~115px tall and the 86px title block
// covers most of it, so default pins/labels landed on title text.
// Shorter ratios get a taller map by default; user can still adjust
// with 地图 −/+ afterwards.
const RATIOS = [
  { id: '3:4', label: '3:4 竖版', w: 3, h: 4, mapPct: 38 },
  { id: '4:3', label: '4:3 横版', w: 4, h: 3, mapPct: 55 },
  { id: '1:1', label: '1:1 方版', w: 1, h: 1, mapPct: 45 },
];

// 4K export targets (v7, 2026-12-02; user: App 可以大一点没关系，优先保证清晰，
// 不一定非要 500MB，不用为了省体积过度砍数据）。view-shot captures the
// on-screen preview, so the output size is preview size x pixelRatio.
// Target long edge 3840: 3:4 -> 2880x3840, 4:3 -> 3840x2880,
// 1:1 -> 3840x3840. pixelRatio = target width / preview width
// (preview ~360-390 on a phone, so ~7.4-9.8x). A 3840x3840 frame is
// ~14.7M pixels, ~59MB RGBA buffer plus the decoded photo, so a real
// phone can run out of memory: if the 4K capture fails, retry once at
// 2K (half the long edge), then at 3x, and tell the user the size that
// was actually exported. Honest note: lines and text are vector redraws
// and stay sharp at any size; the photo is sampled from the original,
// so if the original photo is below 4K the output is an upscale,
// not true 4K. captureRef does not throw when the OS silently clamps
// the pixelRatio (simulator: a 4K request came back at 3x, 1206x1608),
// so the status text measures the saved file (Image.getSize) instead
// of trusting the target size.
const EXPORT_4K = {
  '3:4': { w: 2880, h: 3840 },
  '4:3': { w: 3840, h: 2880 },
  '1:1': { w: 3840, h: 3840 },
};
const EXPORT_2K = {
  '3:4': { w: 1440, h: 1920 },
  '4:3': { w: 1920, h: 1440 },
  '1:1': { w: 1920, h: 1920 },
};

// Continent order/labels live in lib/mapPhoto/presetSearch.js
// (search + favorites + grouping, 2026-12-14 batch).

export default function MapPhotoScreen({ navigation }) {
  const [presetId, setPresetId] = useState('shenzhen-dapeng');
  // Preset search + favorites (2026-12-14): 49 chips grouped by
  // continent, favorites pinned on top, stored locally only.
  const [presetQuery, setPresetQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState([]);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(FAVORITES_KEY)
      .then((raw) => { if (alive) setFavoriteIds(parseFavorites(raw, MAP_PHOTO_PRESETS)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const togglePresetFavorite = (id) => {
    setFavoriteIds((prev) => {
      const next = toggleFavorite(prev, id);
      AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };
  // Portfolio (2026-12-14): exported works already in the app-local
  // wandernote-map-photo/ folder, listed for re-share / delete.
  // Pure classification/totals in lib/mapPhoto/portfolio.js; this
  // screen only does file IO. Deleting removes the local file only -
  // a copy saved to Photos at export time is untouched, and the
  // confirm dialog says so.
  const [portfolio, setPortfolio] = useState(() => buildPortfolio([]));
  const [portfolioStatus, setPortfolioStatus] = useState('');
  const refreshPortfolio = async () => {
    try {
      const dir = `${FileSystem.documentDirectory}wandernote-map-photo/`;
      const info = await FileSystem.getInfoAsync(dir);
      if (!info.exists) { setPortfolio(buildPortfolio([])); return; }
      const names = await FileSystem.readDirectoryAsync(dir);
      const entries = await Promise.all(names.map(async (name) => {
        try {
          const fi = await FileSystem.getInfoAsync(`${dir}${name}`);
          return { name, size: fi.exists && !fi.isDirectory ? fi.size : undefined, modificationTime: fi.modificationTime };
        } catch (e) { return { name }; }
      }));
      setPortfolio(buildPortfolio(entries));
    } catch (e) {
      setPortfolioStatus(`作品集读取失败：${e?.message || e}`);
    }
  };
  useEffect(() => { refreshPortfolio(); }, []);
  const shareWork = async (work) => {
    try {
      const uri = `${FileSystem.documentDirectory}wandernote-map-photo/${work.name}`;
      await Share.share({ title: `地图照片 ${PORTFOLIO_KIND_LABEL[work.kind]}`, url: uri });
    } catch (e) {
      setPortfolioStatus(`分享失败：${e?.message || e}`);
    }
  };
  const deleteWork = (work) => {
    Alert.alert(
      '删除这件作品？',
      `${work.name}\n只删 App 本地这份，导出时存进系统相册的那份不受影响。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除', style: 'destructive',
          onPress: async () => {
            try {
              await FileSystem.deleteAsync(
                `${FileSystem.documentDirectory}wandernote-map-photo/${work.name}`,
                { idempotent: true },
              );
              setPortfolioStatus(`已删除 ${work.name}（相册里的副本还在）。`);
            } catch (e) {
              setPortfolioStatus(`删除失败：${e?.message || e}`);
            }
            refreshPortfolio();
          },
        },
      ],
    );
  };
  const preset = getPreset(presetId);
  const [photoUri, setPhotoUri] = useState(null);
  const [cityEn, setCityEn] = useState(preset.cityEn);
  const [subtitle, setSubtitle] = useState(preset.subtitle);
  const [locationName, setLocationName] = useState(preset.locationName);
  const [pin, setPin] = useState(preset.pin);
  const [ratioId, setRatioId] = useState('3:4');
  const [mapHeightPct, setMapHeightPct] = useState(38);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [showSystemMap, setShowSystemMap] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  // Any export (single/batch/PDF/SVG) ending refreshes the portfolio.
  useEffect(() => { if (!exporting) refreshPortfolio(); }, [exporting]);
  // Batch export (2026-12-13): multi-pick photos, apply the current
  // layout to each in turn. photoLoadedRef tracks which uri the preview
  // Image has actually decoded so a capture never grabs the previous
  // photo (or a blank frame) mid-swap; batchCancelRef is polled
  // between photos by runBatch.
  const [batchRunning, setBatchRunning] = useState(false);
  const photoLoadedRef = useRef({ uri: null, ok: false });
  const batchCancelRef = useRef(false);
  const [layoutW, setLayoutW] = useState(360);
  const previewRef = useRef(null);
  // Global on-demand + multi-style (v2): mapData starts as the preset's
  // bundled GeoJSON; after a download it becomes the cached/downloaded one.
  const [mapData, setMapData] = useState(preset.data);
  const [mapSource, setMapSource] = useState('preset');
  const [styleId, setStyleId] = useState(DEFAULT_MAP_PHOTO_STYLE_ID);
  // Colour theme (2026-12-14): palette only (background / text / line
  // colours), separate from map style (widths/kinds/contours) and from
  // title style/font. Default original = style's own colours.
  const [colorTheme, setColorTheme] = useState('original');
  // Frame / margin overlay (frame.js): bands/lines over the whole
  // composition, same geometry in preview and every export.
  const [frameStyle, setFrameStyle] = useState('none');
  // Signature watermark (watermark.js): one user-typed line in a corner,
  // same layout in preview and every export. Empty = draws nothing.
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkPos, setWatermarkPos] = useState('bottom-right');
  const [watermarkTone, setWatermarkTone] = useState('light');
  // Scale bar + north arrow (scaleBar.js): on by default, same layout
  // in preview / PNG / SVG / HTML-PDF; off hides it everywhere.
  const [scaleBar, setScaleBar] = useState('on');
  // Graticule (graticule.js): lat/lng grid, off by default so existing
  // posters keep their look; same layout in preview / PNG / SVG / HTML.
  const [graticule, setGraticule] = useState('off');
  // Range rings (rangeRings.js): distance ellipses around the pin,
  // off by default so existing posters keep their exact look.
  const [rangeRings, setRangeRings] = useState('off');
  // Compass rose (compass.js): eight-point bearing rose, off by
  // default; the scale bar N arrow stays the plain north cue.
  const [compass, setCompass] = useState('off');
  // Centre crosshair (crosshair.js): dashed cross + centre
  // coordinate, off by default.
  const [crosshair, setCrosshair] = useState('off');
  // Corner coordinates (cornerCoords.js): bbox corner labels +
  // ticks, off by default.
  const [cornerCoords, setCornerCoords] = useState('off');
  // Extent strip (extentStrip.js): covered width x height km +
  // approx area pill, off by default.
  const [extentStrip, setExtentStrip] = useState('off');
  // Pin strip (pinStrip.js): red-pin coordinates + distance and
  // direction from the map centre pill, off by default.
  const [pinStrip, setPinStrip] = useState('off');
  // 线条图例统计实际绘制的折线段数，不代表道路数或道路长度。
  const [legendStrip, setLegendStrip] = useState(DEFAULT_LEGEND_STRIP);
  // 线条总长按当前实际绘制的简化折线反投影估算，默认隐藏。
  const [lengthStrip, setLengthStrip] = useState(DEFAULT_LENGTH_STRIP);
  // 最长线条按 lengthStrip 的同一实际绘制测量口径，默认隐藏。
  const [longestStrip, setLongestStrip] = useState(DEFAULT_LONGEST_STRIP);
  // 线条密度按同一实测总长除 bbox 近似面积，默认隐藏。
  const [densityStrip, setDensityStrip] = useState(DEFAULT_DENSITY_STRIP);
  // 平均线长复用同一简化折线测量口径，默认隐藏。
  const [averageStrip, setAverageStrip] = useState(DEFAULT_AVERAGE_STRIP);
  // 中位线长逐条复用同一简化折线测量口径，默认隐藏。
  const [medianStrip, setMedianStrip] = useState(DEFAULT_MEDIAN_STRIP);
  // 线长四分位复用同一简化折线测量口径，默认隐藏。
  const [quartileStrip, setQuartileStrip] = useState(DEFAULT_QUARTILE_STRIP);
  // 线长总体标准差使用同一简化折线测量口径，默认隐藏。
  const [stddevStrip, setStddevStrip] = useState(DEFAULT_STDDEV_STRIP);
  // 线长极差复用同一简化折线测量口径，默认隐藏。
  const [rangeStrip, setRangeStrip] = useState(DEFAULT_RANGE_STRIP);
  // P90 使用逐条简化折线反投影测量，默认隐藏。
  const [p90Strip, setP90Strip] = useState(DEFAULT_P90_STRIP);
  // P10 使用同一逐条测量口径，默认隐藏。
  const [p10Strip, setP10Strip] = useState(DEFAULT_P10_STRIP);
  // IQR 使用相同逐条测量口径，默认隐藏。
  const [iqrStrip, setIqrStrip] = useState(DEFAULT_IQR_STRIP);
  // 线长 MAD 使用同一逐条测量口径，默认隐藏。
  const [madStrip, setMadStrip] = useState(DEFAULT_MAD_STRIP);
  const [trimmedMeanStrip, setTrimmedMeanStrip] = useState(DEFAULT_TRIMMED_MEAN_STRIP);
  const [shortestStrip, setShortestStrip] = useState(DEFAULT_SHORTEST_STRIP);
  const [geometricMeanStrip, setGeometricMeanStrip] = useState(DEFAULT_GEOMETRIC_MEAN_STRIP);
  const [harmonicMeanStrip, setHarmonicMeanStrip] = useState(DEFAULT_HARMONIC_MEAN_STRIP);
  const [rmsStrip, setRmsStrip] = useState(DEFAULT_RMS_STRIP);
  const [giniStrip, setGiniStrip] = useState(DEFAULT_GINI_STRIP);
  const [theilStrip, setTheilStrip] = useState(DEFAULT_THEIL_STRIP);
  const [atkinsonStrip, setAtkinsonStrip] = useState(DEFAULT_ATKINSON_STRIP);
  const [hodgesLehmannStrip, setHodgesLehmannStrip] = useState(DEFAULT_HODGES_LEHMANN_STRIP);
  const [cvStrip, setCvStrip] = useState(DEFAULT_CV_STRIP);
  const [skewnessStrip, setSkewnessStrip] = useState(DEFAULT_SKEWNESS_STRIP);
  const [kurtosisStrip, setKurtosisStrip] = useState(DEFAULT_KURTOSIS_STRIP);
  const [trimeanStrip, setTrimeanStrip] = useState(DEFAULT_TRIMEAN_STRIP);
  const [winsorizedMeanStrip, setWinsorizedMeanStrip] = useState(DEFAULT_WINSORIZED_MEAN_STRIP);
  const [contraharmonicMeanStrip, setContraharmonicMeanStrip] = useState(DEFAULT_CONTRAHARMONIC_MEAN_STRIP);
  const [midhingeStrip, setMidhingeStrip] = useState(DEFAULT_MIDHINGE_STRIP);
  const [quartileDispersionStrip, setQuartileDispersionStrip] = useState(DEFAULT_QUARTILE_DISPERSION_STRIP);
  const [bowleySkewnessStrip, setBowleySkewnessStrip] = useState(DEFAULT_BOWLEY_SKEWNESS_STRIP);
  const [midrangeStrip, setMidrangeStrip] = useState(DEFAULT_MIDRANGE_STRIP);
  const [meanAbsoluteDeviationStrip, setMeanAbsoluteDeviationStrip] = useState(DEFAULT_MEAN_ABSOLUTE_DEVIATION_STRIP);
  const [pearsonSkewnessStrip, setPearsonSkewnessStrip] = useState(DEFAULT_PEARSON_SKEWNESS_STRIP);
  const [interquartileMeanStrip, setInterquartileMeanStrip] = useState(DEFAULT_INTERQUARTILE_MEAN_STRIP);
  const [cubicMeanStrip, setCubicMeanStrip] = useState(DEFAULT_CUBIC_MEAN_STRIP);
  const [kellySkewnessStrip, setKellySkewnessStrip] = useState(DEFAULT_KELLY_SKEWNESS_STRIP);
  const [heronianMeanStrip, setHeronianMeanStrip] = useState(DEFAULT_HERONIAN_MEAN_STRIP);
  const [decileRatioStrip, setDecileRatioStrip] = useState(DEFAULT_DECILE_RATIO_STRIP);
  const [herfindahlStrip, setHerfindahlStrip] = useState(DEFAULT_HERFINDAHL_STRIP);
  const [weightedMedianStrip, setWeightedMedianStrip] = useState(DEFAULT_WEIGHTED_MEDIAN_STRIP);
  const [entropyStrip, setEntropyStrip] = useState(DEFAULT_ENTROPY_STRIP);
  const [hooverStrip, setHooverStrip] = useState(DEFAULT_HOOVER_STRIP);
  const [palmaStrip, setPalmaStrip] = useState(DEFAULT_PALMA_STRIP);
  const [bonferroniStrip, setBonferroniStrip] = useState(DEFAULT_BONFERRONI_STRIP);
  const [meanLogDeviationStrip, setMeanLogDeviationStrip] = useState(DEFAULT_MEAN_LOG_DEVIATION_STRIP);
  const [lSkewnessStrip, setLSkewnessStrip] = useState(DEFAULT_L_SKEWNESS_STRIP);
  const [lKurtosisStrip, setLKurtosisStrip] = useState(DEFAULT_L_KURTOSIS_STRIP);
  const [lCvStrip, setLCvStrip] = useState(DEFAULT_L_CV_STRIP);
  const [mcLooneStrip, setMcLooneStrip] = useState(DEFAULT_MC_LOONE_STRIP);
  const [titleStyle, setTitleStyle] = useState('classic');
  const [titlePos, setTitlePos] = useState('right');
  // Magazine variants (2026-12-13): classic 标准 / minimal 极简小字 /
  // vertical 竖排 / stamp 日期印章. Geometry shared with export via
  // render.js (titleZoneFor / titleGlyphBoxes / verticalTitleMetrics).
  const [magVariant, setMagVariant] = useState('classic');
  // Data variants (2026-12-13): classic 标准 / grid 数据格 / big 大数字 /
  // right 右上. Geometry shared with export via render.js.
  const [dataVariant, setDataVariant] = useState('classic');
  // Classic variants (2026-12-13): classic 标准 / right 右上 / center
  // 居中 / coord 坐标横线. Geometry shared with export via render.js.
  const [classicVariant, setClassicVariant] = useState('classic');
  // Title font / weight (2026-12-14): shared definition in
  // lib/mapPhoto/titleFont.js; preview, SVG and HTML/PDF read the same
  // resolved face, PNG is a view-shot of the preview. Default Georgia
  // semibold = the original rendering.
  const [titleFont, setTitleFont] = useState('georgia');
  const [titleWeight, setTitleWeight] = useState('semibold');
  const tf = resolveTitleFont({ titleFont, titleWeight });
  const titleFontStyle = { fontFamily: tf.rnFamily, fontWeight: tf.weightValue };
  const titleSubFontStyle = { fontFamily: tf.rnFamily };
  // P0-2 高光海报：极简数据版的数据（预设里没有里程/爬升/日期/消耗，
  // 全由用户填；空项不显示）。P1-2 加消耗一项，供“米饭碗数”换算用。posterStatus 是“一键套用”后的确认文案。
  const [posterData, setPosterData] = useState({ distance: '', climb: '', altitude: '', date: '', weather: '', calories: '' });
  const [posterStatus, setPosterStatus] = useState('');
  // Highlight collage: layout + picked photos for the photo area.
  // 'single' keeps the original one-photo behaviour untouched.
  const [collageLayout, setCollageLayout] = useState('single');
  const [collagePhotos, setCollagePhotos] = useState([]);
  const collageInfo = collageStatus(collageLayout, collagePhotos);
  // P1-2 生活化换算：'auto' 跟第一项有数据的换算，三个 chip 可指定一项；每张图最多一句。
  const [conversionChoice, setConversionChoice] = useState('auto');
  // Custom annotations (2026-12-14): user-labelled points at relative
  // map positions (annotations.js). placingAnnotation arms the next
  // map tap to drop the typed title instead of moving the red pin.
  const [annotations, setAnnotations] = useState([]);
  const [annotationTitle, setAnnotationTitle] = useState('');
  const [annotationStatus, setAnnotationStatus] = useState('');
  const [placingAnnotation, setPlacingAnnotation] = useState(false);
  // Route track (2026-12-14): hand-drawn relative points or imported
  // WGS-84 geo points (route.js). drawingRoute arms map taps/drags to
  // append route points instead of moving the red pin.
  const [route, setRoute] = useState(null);
  const [drawingRoute, setDrawingRoute] = useState(false);
  const [routeImportText, setRouteImportText] = useState('');
  const [routeStatus, setRouteStatus] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [cacheInfo, setCacheInfo] = useState(null);
  const [photoSize, setPhotoSize] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [requestsStatus, setRequestsStatus] = useState('');
  const style = applyColorTheme(getStyle(styleId), colorTheme);
  const presetSections = useMemo(
    () => buildPresetSections(MAP_PHOTO_PRESETS, { query: presetQuery, favoriteIds }),
    [presetQuery, favoriteIds],
  );

  const ratio = RATIOS.find((r) => r.id === ratioId) || RATIOS[0];
  const totalHeight = Math.round((layoutW * ratio.h) / ratio.w);
  const mapHeightPx = Math.round((totalHeight * mapHeightPct) / 100);
  // P0-1 全幅背景模式：bgMode 'split' 为原有上下拼贴，'full' 为导入照片
  // 铺满整幅、地图作叠加层。overlay.cx/cy 为叠加层中心（预览 px 坐标），
  // scale 为相对原尺寸的倍数，opacity 为整层透明度。默认叠加层在上方、
  // 0.85 倍、0.9 不透明——主体一般在照片中下部，默认不遮主体。
  const [bgMode, setBgMode] = useState('split');
  const defaultOverlay = () => {
    const scale = 0.85;
    const visH = (mapHeightPx + 48) * scale;
    return { cx: layoutW / 2, cy: visH / 2 + 16, scale, opacity: 0.9 };
  };
  const [overlay, setOverlay] = useState(defaultOverlay);
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const layoutRef = useRef({ w: layoutW, h: totalHeight, mapH: mapHeightPx });
  layoutRef.current = { w: layoutW, h: totalHeight, mapH: mapHeightPx };
  // Clamp the overlay centre so at least 60px of it stays on screen.
  const clampOverlayCenter = (cx, cy, scale) => {
    const { w, h, mapH } = layoutRef.current;
    const visW = w * scale;
    const visH = (mapH + 48) * scale;
    return {
      cx: Math.max(-visW / 2 + 60, Math.min(w + visW / 2 - 60, cx)),
      cy: Math.max(-visH / 2 + 60, Math.min(h + visH / 2 - 60, cy)),
    };
  };
  // Drag the overlay (full mode only). The PanResponder is created once,
  // so every mutable value it touches comes from refs, never stale state.
  const overlayStart = useRef({ cx: 0, cy: 0 });
  const overlayPanResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      overlayStart.current = { cx: overlayRef.current.cx, cy: overlayRef.current.cy };
    },
    onPanResponderMove: (e, gs) => {
      const o = overlayRef.current;
      const p = clampOverlayCenter(overlayStart.current.cx + gs.dx, overlayStart.current.cy + gs.dy, o.scale);
      setOverlay({ ...o, cx: p.cx, cy: p.cy });
    },
  })).current;
  const ovPos = clampOverlayCenter(overlay.cx, overlay.cy, overlay.scale);
  const overlayH = mapHeightPx + 48;
  const bbox = mapData?.properties?.bbox;
  // P1-2 生活化换算：数据行下面最多一句（里程→内环圈数 / 爬升→缙云山 /
  // 消耗→米饭碗数），预览与导出共用同一句；titleZone 的高度要算上它。
  const conversions = useMemo(() => availableConversions(posterData), [posterData]);
  const convLine = useMemo(() => conversionLine(posterData, conversionChoice), [posterData, conversionChoice]);
  const pinCoords = formatCoord(pin.lat, pin.lng);
  const pinPxRaw = useMemo(
    () => (bbox ? project(pin.lng, pin.lat, bbox, layoutW, mapHeightPx) : { x: layoutW / 2, y: mapHeightPx / 2 }),
    [pin, bbox, layoutW, mapHeightPx],
  );
  // Camera shift (P2, 2026-12-12): shift the whole map layer down just
  // enough that the red pin clears the title glyphs (default pins sit
  // in the upper bbox half; on 4:3/1:1 they covered the magazine coord
  // line and the data date tail). Pin geography is unchanged; drag
  // math subtracts the shift back out (movePinToPx).
  const glyphBoxes = useMemo(
    () => titleGlyphBoxes({ titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, conversion: convLine, mapWidth: layoutW, titleFont }),
    [titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, convLine, layoutW, titleFont],
  );
  const mapOffsetY = useMemo(
    () => mapOffsetYForPin(pinPxRaw, glyphBoxes, mapHeightPx),
    [pinPxRaw, glyphBoxes, mapHeightPx],
  );
  const pinPx = useMemo(
    () => ({ x: pinPxRaw.x, y: pinPxRaw.y + mapOffsetY }),
    [pinPxRaw, mapOffsetY],
  );
  const rawPolylines = useMemo(
    () => (bbox ? linesToPolylines(mapData, layoutW, mapHeightPx, mapOffsetY) : []),
    [mapData, layoutW, mapHeightPx, mapOffsetY],
  );
  const polylines = useMemo(() => filterPolylines(rawPolylines, style), [rawPolylines, styleId]);
  // True when this preset carries real P4 contour data; then the schematic
  // rings are hidden and the caption switches from "schematic" to real data.
  const hasRealContours = useMemo(
    () => (mapData?.features || []).some((f) => f?.properties?.kind === 'contour'),
    [mapData],
  );
  const contours = useMemo(
    () => (style.contour && bbox && !hasRealContours
      ? contourRings(layoutW, mapHeightPx, presetId).map((pts) => translatePoints(pts, mapOffsetY))
      : []),
    [style, bbox, layoutW, mapHeightPx, presetId, hasRealContours, mapOffsetY],
  );
  // P1 轨迹坡度着色（2026-12-08）：道路按等高线估算的坡度着色，图层
  // 可开关，默认关。gradedSlope 是地理坐标系下的分段（memo 在 mapData
  // 上，一次算好）；slopePolylines 是屏幕坐标系下的彩色折线。没有
  // 轨迹对象时不编造：着色对象就是 major/minor 道路本身，见 grade.js。
  const [slopeOn, setSlopeOn] = useState(false);
  const gradedSlope = useMemo(() => gradeRoads(mapData), [mapData]);
  const slopePolylines = useMemo(
    () => (bbox && gradedSlope ? gradeSegmentsToPolylines(gradedSlope, bbox, layoutW, mapHeightPx, mapOffsetY) : []),
    [gradedSlope, bbox, layoutW, mapHeightPx, mapOffsetY],
  );
  const slopeLegend = useMemo(() => slopeLegendItems(gradedSlope), [gradedSlope]);
  const slopeLegendRow = useMemo(() => slopeLegendWidths(gradedSlope, 9), [gradedSlope]);
  // Scale bar layout (scaleBar.js): null when hidden or bbox unknown -
  // no made-up fallback bar. overlayH is the map layer height.
  const scaleLayout = scaleBarLayout({ scaleBar }, bbox, preset.center.lat, layoutW, mapHeightPx + 48);
  // Graticule layout (graticule.js): null when hidden or no round line
  // falls inside the bbox. mapOffsetY keeps latitude lines registered
  // with the shifted linework.
  const graticuleGrid = graticuleLayout({ graticule }, bbox, layoutW, mapHeightPx, mapOffsetY);
  // Range rings layout (rangeRings.js): null when hidden or bbox/pin
  // cannot support honest radii. Centred on the same shifted pinPx
  // the preview draws, so rings and pin stay registered.
  const rangeRingsGrid = rangeRingsLayout({ rangeRings }, bbox, preset.center.lat, pinPx, layoutW, mapHeightPx);
  // Compass rose layout (compass.js): null when hidden or canvas
  // too small; top-right corner, same geometry as the SVG export.
  const compassGrid = compassLayout({ compass }, layoutW, mapHeightPx);
  // Centre crosshair layout (crosshair.js): null when hidden,
  // bbox invalid, or canvas too small; same geometry as export.
  const crosshairGrid = crosshairLayout({ crosshair }, bbox, layoutW, mapHeightPx);
  // Corner coordinates layout (cornerCoords.js): null when hidden,
  // bbox invalid, or canvas too small; same geometry as export.
  const cornerCoordsGrid = cornerCoordsLayout({ cornerCoords }, bbox, layoutW, mapHeightPx);
  // Extent strip layout (extentStrip.js): null when hidden, bbox
  // invalid, or canvas too narrow; same geometry as export.
  const extentStripGrid = extentStripLayout({ extentStrip }, bbox, layoutW, mapHeightPx);
  // Pin strip layout (pinStrip.js): null when hidden, pin outside
  // the bbox, or canvas too narrow; same geometry as export.
  const pinStripGrid = pinStripLayout({ pinStrip }, pin, bbox, layoutW, mapHeightPx);
  // 线条数按当前实际绘制的 polylines 计；路口断段与简化会影响条数。
  const legendStripGrid = legendStripLayout({ legendStrip }, polylines, layoutW, mapHeightPx);
  const lengthStripGrid = lengthStripLayout({ lengthStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const longestStripGrid = longestStripLayout({ longestStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const densityStripGrid = densityStripLayout({ densityStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const averageStripGrid = averageStripLayout({ averageStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const medianStripGrid = medianStripLayout({ medianStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const quartileStripGrid = quartileStripLayout({ quartileStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const stddevStripGrid = stddevStripLayout({ stddevStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const rangeStripGrid = rangeStripLayout({ rangeStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const p90StripGrid = p90StripLayout({ p90Strip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const p10StripGrid = p10StripLayout({ p10Strip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const iqrStripGrid = iqrStripLayout({ iqrStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const madStripGrid = madStripLayout({ madStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const trimmedMeanStripGrid = trimmedMeanStripLayout({ trimmedMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const shortestStripGrid = shortestStripLayout({ shortestStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const geometricMeanStripGrid = geometricMeanStripLayout({ geometricMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const harmonicMeanStripGrid = harmonicMeanStripLayout({ harmonicMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const rmsStripGrid = rmsStripLayout({ rmsStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const giniStripGrid = giniStripLayout({ giniStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const theilStripGrid = theilStripLayout({ theilStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const atkinsonStripGrid = atkinsonStripLayout({ atkinsonStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const hodgesLehmannStripGrid = hodgesLehmannStripLayout({ hodgesLehmannStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const cvStripGrid = cvStripLayout({ cvStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const skewnessStripGrid = skewnessStripLayout({ skewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const kurtosisStripGrid = kurtosisStripLayout({ kurtosisStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const trimeanStripGrid = trimeanStripLayout({ trimeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const winsorizedMeanStripGrid = winsorizedMeanStripLayout({ winsorizedMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const contraharmonicMeanStripGrid = contraharmonicMeanStripLayout({ contraharmonicMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const midhingeStripGrid = midhingeStripLayout({ midhingeStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const quartileDispersionStripGrid = quartileDispersionStripLayout({ quartileDispersionStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const bowleySkewnessStripGrid = bowleySkewnessStripLayout({ bowleySkewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const midrangeStripGrid = midrangeStripLayout({ midrangeStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const meanAbsoluteDeviationStripGrid = meanAbsoluteDeviationStripLayout({ meanAbsoluteDeviationStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const pearsonSkewnessStripGrid = pearsonSkewnessStripLayout({ pearsonSkewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const interquartileMeanStripGrid = interquartileMeanStripLayout({ interquartileMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const cubicMeanStripGrid = cubicMeanStripLayout({ cubicMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const kellySkewnessStripGrid = kellySkewnessStripLayout({ kellySkewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const heronianMeanStripGrid = heronianMeanStripLayout({ heronianMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const decileRatioStripGrid = decileRatioStripLayout({ decileRatioStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const herfindahlStripGrid = herfindahlStripLayout({ herfindahlStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const weightedMedianStripGrid = weightedMedianStripLayout({ weightedMedianStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const entropyStripGrid = entropyStripLayout({ entropyStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const hooverStripGrid = hooverStripLayout({ hooverStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const palmaStripGrid = palmaStripLayout({ palmaStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const bonferroniStripGrid = bonferroniStripLayout({ bonferroniStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const meanLogDeviationStripGrid = meanLogDeviationStripLayout({ meanLogDeviationStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const lSkewnessStripGrid = lSkewnessStripLayout({ lSkewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const lKurtosisStripGrid = lKurtosisStripLayout({ lKurtosisStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const lCvStripGrid = lCvStripLayout({ lCvStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const mcLooneStripGrid = mcLooneStripLayout({ mcLooneStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY);
  const pinInsideMap = bbox ? pointInBbox(pin.lng, pin.lat, bbox) : false;
  // v13 layout fixes: title zone (for nudging map labels below the title),
  // pin-label flip (keep the location name inside the right edge), and
  // subtitle shadow colour (dark shadow for light text, light for dark).
  const titleZone = useMemo(
    () => titleZoneFor({ titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, conversion: convLine, mapWidth: layoutW, titleFont }),
    [titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, convLine, layoutW, titleFont],
  );
  const labelZones = useMemo(
    () => titleLabelZones({ titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, conversion: convLine, mapWidth: layoutW, titleFont }),
    [titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, convLine, layoutW, titleFont],
  );
  const subShadowColor = textShadowColorFor(style);
  // Boxes of the other map labels (peak + waters, after their own nudge
  // below the title zone), in map px — pinLabelLayout must not put the
  // pin label on top of them either (P0-2). Same geometry as the labels
  // rendered below (12px, halfCharWidth 3.5).
  const labelBoxes = useMemo(() => {
    const boxes = [];
    for (const w of preset.waters || []) {
      const pos = nudgeLabelBelowTitle(w.relX * layoutW, w.relY * mapHeightPx + mapOffsetY, w.label, labelZones);
      const hw = w.label.length * 3.5;
      boxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 12, y1: pos.y + 3 });
    }
    if (preset.peak) {
      const pos = nudgeLabelBelowTitle(preset.peak.relX * layoutW, preset.peak.relY * mapHeightPx + mapOffsetY, preset.peak.label, labelZones);
      const hw = preset.peak.label.length * 3.5;
      boxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 12, y1: pos.y + 3 });
    }
    return boxes;
  }, [preset, layoutW, mapHeightPx, labelZones, mapOffsetY]);
  // Pin location label: single line left/right when it fits, two lines above
  // the pin when it does not (v13 pinLabelLayout in render.js, extended P0-2).
  const pinLabel = useMemo(
    // Glyph boxes join the avoid list (2026-12-13): the vertical variant's
    // subtitle/coords sit top-left, outside its right-edge nudge zone, and
    // a long pin label could land on them (Shenzhen Dapeng 3:4).
    () => pinLabelLayout(pinPx, locationName, layoutW, titleZone, 13, mapHeightPx, [...labelBoxes, ...glyphBoxes]),
    [pinPx, locationName, layoutW, titleZone, mapHeightPx, labelBoxes, glyphBoxes],
  );
  // P0-2 data poster line, shared with the SVG / HTML export so preview
  // and export print the same text.
  const dataLine = useMemo(() => posterDataLine(posterData), [posterData]);

  const refreshPendingRequests = async () => {
    try {
      setPendingRequests(await listPendingRequests());
    } catch (e) {
      // Pending list is informational only.
    }
  };

  // Pending-todo hints (2026-12-13): duplicate / preset-coverage are
  // computed from the same pure rules the export uses, so what the
  // editor warns about is exactly what would dedupe or be stale.
  const presetCoverageList = useMemo(
    () => MAP_PHOTO_PRESETS.map((p) => ({ id: p.id, label: `${p.cityCn}·${p.short}`, bbox: p.data?.properties?.bbox })),
    [],
  );
  const pinPendingDuplicate = findPendingDuplicate(pendingRequests, pin);
  const pinPresetCoverage = pendingPresetCoverage(pin, presetCoverageList);

  useEffect(() => {
    let alive = true;
    cacheStats()
      .then((st) => {
        if (alive) setCacheInfo(st);
      })
      .catch(() => {});
    refreshPendingRequests();
    return () => {
      alive = false;
    };
  }, []);

  // Single-current rule (user decision 2026-12-01): the downloaded
  // region lives only while the editor is open. Leaving the screen
  // deletes it - bundled presets are untouched, they ship with the app.
  useEffect(() => () => {
    clearCache().catch(() => {});
  }, []);

  const applyPreset = (id) => {
    const p = getPreset(id);
    setPresetId(id);
    setCityEn(p.cityEn);
    setSubtitle(p.subtitle);
    setLocationName(p.locationName);
    setPin(p.pin);
    setMapData(p.data);
    setMapSource('preset');
    setDownloadStatus('');
    setExportStatus('');
  };

  const doRequestRegion = async (coords = pin, label = locationName) => {
    try {
      const r = await requestRegion(coords, label);
      setDownloadStatus(r.added ? `已记录采集申请：${label}（${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}），下次在电脑上同步时补上。待办共 ${r.total} 个。` : '这个地方已经在采集待办里了（约 1 公里内算同一个，不用重复申请）。');
      refreshPendingRequests();
    } catch (e) {
      setDownloadStatus(`记录申请失败：${e?.message || e}`);
    }
  };

  const doClearCache = async () => {
    try {
      const r = await clearCache();
      setDownloadStatus(`已清空本地缓存（删了 ${r.deleted} 个地区），离线预设不受影响。`);
      await refreshCacheInfo();
    } catch (e) {
      setDownloadStatus(`清空缓存失败：${e?.message || e}`);
    }
  };

  const refreshCacheInfo = async () => {
    try {
      setCacheInfo(await cacheStats());
    } catch (e) {
      // Cache stats are informational only.
    }
  };

  // Ensure the current map covers `coords`: keep the bundled/cached map
  // when the pin is inside it; otherwise try the local cache first, then
  // download once from the public OSM API and cache it. A failure keeps
  // the old map on screen and shows a clear message - never a blank map.
  const ensureMapForPin = async (coords, label, force) => {
    if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return false;
    if (!force && bbox && pointInBbox(coords.lng, coords.lat, bbox) && mapData) return true;
    if (downloading) return false;
    setDownloading(true);
    setDownloadStatus('正在找本地缓存…');
    try {
      const cached = await getCachedMapData(coords);
      if (cached && !force) {
        setMapData(cached.data);
        setMapSource('cache');
        setDownloadStatus(`已用本地缓存：${cached.entry.label || '该地区'}（离线可用）`);
        await refreshCacheInfo();
        return true;
      }
      setDownloadStatus('本地没有，正在按需下载该地区线稿…（公共免费接口，不用注册）');
      const res = await fetchMapDataForCenter(coords, label || locationName);
      await saveMapData(res.data, label || locationName);
      setMapData(res.data);
      setMapSource('download');
      setDownloadStatus(
        `已下载当前地图：${res.total} 条线，${Math.round(res.bytes / 1024)} KB，本次取数 ${(res.fetchMs / 1000).toFixed(1)} 秒（只留这一张，离开或导出后删除）${
          res.partial ? '；注意：该地区中心太密，有部分小块没取到，线稿可能有缺口，可点下方「申请采集此地」记到待办，电脑上采集补全' : ''
        }`,
      );
      await refreshCacheInfo();
      return true;
    } catch (e) {
      const msg = e?.message || String(e);
      // Auto-fallback: if a bundled preset covers this spot, switch the
      // map (not the pin or the text) to it instead of leaving the user
      // with a stale map. Dense downtowns are exactly where the phone
      // download fails and the presets exist.
      const fallback = MAP_PHOTO_PRESETS.find(
        (p) => p.data?.properties?.bbox && pointInBbox(coords.lng, coords.lat, p.data.properties.bbox),
      );
      if (fallback && fallback.id !== presetId) {
        setPresetId(fallback.id);
        setMapData(fallback.data);
        setMapSource('preset');
        setDownloadStatus(`下载失败：${msg}。已自动切换到最近的离线预设（${fallback.cityCn}·${fallback.short}），红点和文字没动，不用等下载。想要这个位置自己的线稿，可点下方「申请采集此地」记到待办。`);
        return false;
      }
      setDownloadStatus(`下载失败：${msg}（仍显示原来的地图）。手机上取不到的地方可点下方「申请采集此地」，记到本地待办，下次在电脑上同步采集。`);
      Alert.alert('地图下载失败', `${msg}\n\n已保留原来的地图。可以换个位置或检查网络后重试；也可以把这个位置记到采集待办，下次在电脑上同步时从 Geofabrik 采集补上（只存手机本地，不发服务器）。`, [
        { text: '知道了', style: 'cancel' },
        { text: '申请采集此地', onPress: () => doRequestRegion(coords, label || locationName) },
      ]);
      return false;
    } finally {
      setDownloading(false);
    }
  };

  // opts.fullBg (P0-1): from the "导入照片生成" entry - after picking,
  // switch to the full-photo background mode and reset the overlay to its
  // default position instead of staying in the classic split layout.
  const pickPhoto = async (opts) => {
    // Picking a single main photo exits collage mode, so the preview
    // never shows a stale collage over a freshly picked photo.
    setCollageLayout('single');
    setCollagePhotos([]);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('需要相册权限', '请在系统设置里允许 WanderNote 访问照片。');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setPhotoSize({ w: res.assets[0].width || 0, h: res.assets[0].height || 0 });
    try {
      const stored = await storeLocalMedia(res.assets[0].uri);
      setPhotoUri(stored);
    } catch (e) {
      setPhotoUri(res.assets[0].uri);
    }
    if (opts?.fullBg) {
      setOverlay(defaultOverlay());
      setBgMode('full');
    }
  };

  // Crop the picked photo to the current ratio (centred). The preview
  // already shows it with resizeMode="cover", so this makes the stored
  // photo match what the user sees instead of only faking it on screen.
  const cropPhotoToRatio = async () => {
    if (!photoUri || !photoSize?.w || !photoSize?.h) {
      Alert.alert('先选照片', '选一张照片后才能按比例裁剪。');
      return;
    }
    const target = ratio.w / ratio.h;
    const src = photoSize.w / photoSize.h;
    let crop;
    if (src > target) {
      const w = Math.round(photoSize.h * target);
      crop = { originX: Math.round((photoSize.w - w) / 2), originY: 0, width: w, height: photoSize.h };
    } else {
      const h = Math.round(photoSize.w / target);
      crop = { originX: 0, originY: Math.round((photoSize.h - h) / 2), width: photoSize.w, height: h };
    }
    try {
      const r = await ImageManipulator.manipulateAsync(photoUri, [{ crop }], { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
      setPhotoUri(await storeLocalMedia(r.uri));
      setPhotoSize({ w: crop.width, h: crop.height });
      setExportStatus(`照片已按 ${ratioId} 居中裁剪。`);
    } catch (e) {
      Alert.alert('裁剪失败', `${e?.message || e}`);
    }
  };

  // Pick the collage frames for the current layout (multi-pick capped
  // at the layout count; duplicates/overflow are reported, not hidden).
  const pickCollagePhotos = async () => {
    const need = collageCount(collageLayout);
    if (need <= 1) {
      setPosterStatus('先选双图 / 三图 / 四图版式，再选拼贴照片。');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('需要相册权限', '请在系统设置里允许 WanderNote 访问照片。');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsMultipleSelection: true,
      selectionLimit: need,
    });
    if (res.canceled || !res.assets?.length) return;
    const { items, dropped } = planCollage(res.assets, collageLayout);
    const stored = [];
    for (const it of items) {
      try {
        stored.push({ ...it, uri: await storeLocalMedia(it.uri) });
      } catch (e) {
        stored.push(it);
      }
    }
    setCollagePhotos(stored);
    const info = collageStatus(collageLayout, stored);
    setPosterStatus(`${info.text}${dropped ? `（另有 ${dropped} 张未纳入：重复或超过版式张数）` : ''}`);
  };

  const clearCollage = () => {
    setCollageLayout('single');
    setCollagePhotos([]);
    setPosterStatus('已回到单图版式，拼贴照片已清空（主照片不变）。');
  };

  // P0-2 一键套用高光海报：把当前选中的海报模板一次成图。杂志版：
  // 大标题 + 副标题 + 坐标 + 细框，右上；数据版：小标题 + 数据行 +
  // 细框，左上（日期空着时填今天）。只改标题与排版，不动照片、
  // 地点、风格与叠加层。经典标题四种版式（标准无框，右上/居中带细框，坐标横线带坐标+细框）。
  const applyPosterTemplate = () => {
    if (titleStyle === 'magazine') {
      if (magVariant === 'classic' || magVariant === 'minimal') setTitlePos('right');
      const vLabel = (MAGAZINE_VARIANTS.find((v) => v.id === magVariant) || {}).label || '标准';
      setPosterStatus(`已套用杂志标题版（${vLabel}）高光海报：标题 + 副标题 + 坐标 + 细框一次成图。换照片与标题即可导出 PNG（4K）。`);
    } else if (titleStyle === 'data') {
      setPosterData((d) => (d.date ? d : { ...d, date: new Date().toISOString().slice(0, 10) }));
      setPosterStatus('已套用极简数据版高光海报：小标题 + 里程 / 爬升 / 日期 + 细框一次成图。换照片与标题即可导出 PNG（4K）。');
    } else {
      const vLabel = (CLASSIC_VARIANTS.find((v) => v.id === classicVariant) || {}).label || '标准';
      setPosterStatus(classicVariant === 'coord'
        ? `已套用经典标题（${vLabel}）高光海报：大标题 + 副标题 + 坐标 + 细横线 + 细框一次成图。换照片与标题即可导出 PNG（4K）。`
        : `已套用经典标题（${vLabel}）高光海报：大标题 + 副标题${classicVariant === 'classic' ? '' : ' + 细框'}一次成图。换照片与标题即可导出 PNG（4K）。`);
    }
    if (collageLayout !== 'single') {
      // Template applied, but an incomplete collage still blocks PNG
      // export - say so now instead of at export time.
      setPosterStatus((prev) => `${prev}\n${collageInfo.text}`);
    }
  };

  // Fine pin nudges: ~50 m per tap, for when dragging is too coarse.
  const movePinBy = (dLat, dLng) => {
    setPin((p) => ({ lat: p.lat + dLat, lng: p.lng + dLng }));
  };

  // Export the pending region requests as one JSON file in the app's
  // export folder, so the build machine can pick it up with
  // scripts/build-requested-regions.py. Nothing is uploaded.
  const doExportRequests = async () => {
    try {
      const list = await listPendingRequests();
      if (!list.length) {
        setRequestsStatus('采集待办是空的，没有可导出的。');
        return;
      }
      // Validate + dedupe before shipping: invalid coordinates and
      // near-duplicates are reported here, not discovered on the
      // build machine.
      const { doc, dropped, duplicates } = buildRequestsExport(list);
      const dir = `${FileSystem.documentDirectory}wandernote-map-photo/`;
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      const uri = `${dir}map-requests-export.json`;
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(doc, null, 2));
      const skipped = dropped.length + duplicates;
      setRequestsStatus(`待办已导出到 App 本地：${uri}（共 ${doc.requests.length} 个${skipped ? `，跳过 ${skipped} 个无效/重复` : ''}）。在电脑上跑 scripts/build-requested-regions.py 一键采集。`);
    } catch (e) {
      setRequestsStatus(`导出待办失败：${e?.message || e}`);
    }
  };

  const doRemoveRequest = async (r) => {
    try {
      const res = await removePendingRequest(r.id);
      await refreshPendingRequests();
      setRequestsStatus(res.removed ? `已删除待办：${r.label || '未命名'}（还剩 ${res.total} 个）。` : '这条待办已经不在列表里了。');
    } catch (e) {
      setRequestsStatus(`删除待办失败：${e?.message || e}`);
    }
  };

  const doClearRequests = () => {
    if (!pendingRequests.length) {
      setRequestsStatus('采集待办已经是空的。');
      return;
    }
    Alert.alert('清空采集待办？', `共 ${pendingRequests.length} 个，清空后不能恢复（已导出的 JSON 不受影响）。只想删某一条，点那条右边的「删除」。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '清空',
        style: 'destructive',
        onPress: async () => {
          try {
            await clearPendingRequests();
            setPendingRequests([]);
            setRequestsStatus('采集待办已清空。');
          } catch (e) {
            setRequestsStatus(`清空待办失败：${e?.message || e}`);
          }
        },
      },
    ]);
  };

  const movePinToPx = (x, y) => {
    if (!bbox) return;
    const cx = Math.max(0, Math.min(layoutW, x));
    // Undo the camera shift: the finger lands on the shifted map, the
    // geographic conversion runs in unshifted map px.
    const cy = Math.max(0, Math.min(mapHeightPx, y - mapOffsetY));
    setPin(unproject(cx, cy, bbox, layoutW, mapHeightPx));
  };

  // mapResponder is created once (useRef), so it must not close over
  // movePinToPx directly: that would freeze the first render's bbox (first
  // preset) and dragging the pin after a preset switch would still
  // unproject with the OLD bbox. Same pattern as overlayPanResponder above:
  // the once-created responder reads the latest handler from a ref.
  const movePinRef = useRef(null);
  movePinRef.current = movePinToPx;

  const finishAddAnnotation = (result) => {
    if (!result.added) {
      setAnnotationStatus(result.reason === 'full'
        ? `标注已满（最多 ${MAX_ANNOTATIONS} 个），删掉一个再加。`
        : result.reason === 'empty-title'
          ? '先输入标注标题，再点地图放置。'
          : '这个位置放不了标注，换个位置再点。');
      return false;
    }
    setAnnotations(result.list);
    setAnnotationTitle('');
    setPlacingAnnotation(false);
    setAnnotationStatus(`已添加标注（共 ${result.list.length} 个）${result.truncated ? `，标题超过 ${MAX_ANNOTATION_TITLE} 字已截断` : ''}。预览与导出 PNG / PDF / SVG 都会带上。`);
    return true;
  };

  const placeAnnotationAtPx = (x, y) => {
    // Same camera-shift undo as movePinToPx: store unshifted fractions.
    const relX = layoutW > 0 ? x / layoutW : NaN;
    const relY = mapHeightPx > 0 ? (y - mapOffsetY) / mapHeightPx : NaN;
    finishAddAnnotation(addAnnotation(annotations, { title: annotationTitle, relX, relY }));
  };
  const placeAnnotationRef = useRef(null);
  placeAnnotationRef.current = placingAnnotation ? placeAnnotationAtPx : null;

  const addAnnotationAtPin = () => {
    const relX = layoutW > 0 ? pinPxRaw.x / layoutW : NaN;
    const relY = mapHeightPx > 0 ? pinPxRaw.y / mapHeightPx : NaN;
    finishAddAnnotation(addAnnotation(annotations, { title: annotationTitle, relX, relY }));
  };

  const drawRouteAtPx = (x, y) => {
    // Same camera-shift undo as annotations: store unshifted fractions.
    const relX = layoutW > 0 ? x / layoutW : NaN;
    const relY = mapHeightPx > 0 ? (y - mapOffsetY) / mapHeightPx : NaN;
    const r = addHandPoint(route, relX, relY);
    if (r.added) {
      setRoute(r.route);
      if (r.replaced) setRouteStatus('已用手绘路线替换导入路线（两种坐标不能混在一条线里）。');
      else if (r.route.points.length === 2) setRouteStatus('路线已连成线，可继续点按 / 拖动加点，点「结束手绘」完成。');
    } else if (r.reason === 'full') {
      setRouteStatus(`路线点已满（最多 ${MAX_ROUTE_POINTS} 个），撤销一点或清空再画。`);
    }
  };
  const drawRouteRef = useRef(null);
  drawRouteRef.current = drawingRoute ? drawRouteAtPx : null;

  const mapResponder = useRef({
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderMove: (e) => {
      if (drawRouteRef.current) {
        drawRouteRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
        return;
      }
      if (placeAnnotationRef.current) return;
      movePinRef.current?.(e.nativeEvent.locationX, e.nativeEvent.locationY);
    },
    onResponderRelease: (e) => {
      if (drawRouteRef.current) {
        drawRouteRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
        return;
      }
      if (placeAnnotationRef.current) {
        placeAnnotationRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
        return;
      }
      movePinRef.current?.(e.nativeEvent.locationX, e.nativeEvent.locationY);
    },
  }).current;

  const searchPlace = async () => {
    const q = query.trim();
    if (q.length < 2) {
      Alert.alert('请输入地名', '例如：深圳天文台、深圳湾、解放碑');
      return;
    }
    setSearching(true);
    try {
      const results = await searchPlaces(q);
      if (!results?.[0]?.coords) {
        Alert.alert('没找到', '系统地理编码没找到这个地方，试试只输城市名，或直接在地图上点红点位置。');
        return;
      }
      // System geocoding in mainland China returns GCJ-02; convert to WGS-84
      // so the pin lines up with the OSM (WGS-84) linework.
      const fixed = gcj02ToWgs84(results[0].coords.lng, results[0].coords.lat);
      setPin(fixed);
      setLocationName(q);
      setExportStatus('');
      await ensureMapForPin(fixed, q, false);
    } finally {
      setSearching(false);
    }
  };

  const exportState = async () => {
    let photoDataUri = null;
    let resizedUri = photoUri;
    try {
      if (photoUri) {
        const r = await ImageManipulator.manipulateAsync(photoUri, [{ resize: { width: 1200 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
        resizedUri = r.uri;
        const b64 = await FileSystem.readAsStringAsync(resizedUri, { encoding: FileSystem.EncodingType.Base64 });
        photoDataUri = `data:image/jpeg;base64,${b64}`;
      }
    } catch (e) {
      photoDataUri = null;
    }
    return {
      preset, style, polylines, mapWidth: layoutW, mapHeight: mapHeightPx,
      pinPx, mapOffsetY, cityEn, subtitle, locationName, scaleBar, graticule, rangeRings, compass, crosshair, cornerCoords, extentStrip, pinStrip, legendStrip, lengthStrip, longestStrip, densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin,
      titleStyle, titlePos, magVariant, dataVariant, classicVariant, titleFont, titleWeight, colorTheme, frameStyle, annotations, route, bbox, pinCoords, posterData, conversionChoice,
      watermarkText, watermarkPos, watermarkTone,
      // Stamp variant date fallback: today, so preview (same expression)
      // and PDF/SVG/HTML print the same date; posterData.date wins.
      stampDate: new Date().toISOString().slice(0, 10),
      // P1 坡度着色：PDF / SVG / HTML 走同一份屏幕坐标彩色折线 + 图例，
      // 与预览一致；开关关着时为 null，导出与原来完全一样。
      slope: slopeOn && gradedSlope?.hasContours
        ? { lines: slopePolylines, legend: slopeLegend, muted: gradedSlope.muted, line: slopeLegendLine(gradedSlope) }
        : null,
      photoDataUri, totalWidth: layoutW, totalHeight, mapHeightPx,
    };
  };

  const doExportPdf = async () => {
    if (exporting) return;
    setExporting(true);
    setExportStatus('正在本地生成…');
    try {
      let uri = await exportPdf(await exportState());
      try {
        const dir = `${FileSystem.documentDirectory}wandernote-map-photo/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const dest = `${dir}map-photo-${stamp}.pdf`;
        await FileSystem.copyAsync({ from: uri, to: dest });
        uri = dest;
      } catch (e) { /* temp uri still reported honestly below */ }
      await clearCache().catch(() => {});
      await refreshCacheInfo();
      setExportStatus(`PDF 已保存到本地：${uri}
本地临时地图已删除（只留当前一张）。${collageLayout !== 'single' ? '\n注意：PDF 只含单张主照片，拼贴只进 PNG 导出。' : ''}`);
    } catch (e) {
      setExportStatus(`PDF 导出失败：${e?.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  const doExportFiles = async () => {
    if (exporting) return;
    setExporting(true);
    setExportStatus('正在本地生成…');
    try {
      const { svgUri, htmlUri } = await exportSvgAndHtml(await exportState());
      await clearCache().catch(() => {});
      await refreshCacheInfo();
      setExportStatus(`已保存到本地：\n${svgUri}\n${htmlUri}\n本地临时地图已删除（只留当前一张）。${collageLayout !== 'single' ? '\n注意：SVG / HTML 只含单张主照片，拼贴只进 PNG 导出。' : ''}`);
    } catch (e) {
      setExportStatus(`保存失败：${e?.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  // 4K PNG: capture the on-screen preview (photo + SVG lines + text,
  // exactly as previewed) with react-native-view-shot at 4K pixelRatio,
  // falling back to 2K then 3x if the capture fails (memory on a real
  // phone). No server, no tiles: the capture is the same local composite
  // the user sees. Saved to Photos and to the local export dir.
  // exportPngOnce is the one pipeline behind both the single-export
  // button and batch export (2026-12-13): every guard (disk pre-check,
  // capture timeout/fallback, saved-file verify, Photos permission)
  // runs per photo either way. It throws with an honest message on
  // failure and returns the measured facts on success; status text and
  // cache clearing stay with the caller (batch clears once at the end).
  // opts: { fileName, sourcePhotoUri, photosDecision } - photosDecision
  // lets a batch request Photos permission once instead of per photo.
  const exportPngOnce = async (opts = {}) => {
    if (!previewRef.current) {
      throw new Error('预览还没准备好，稍等一下再点');
    }
    const startedAt = Date.now();
    // Source photo resolution, for the honest upscaling note. getSize
    // failure must never block the export.
    const srcUri = opts.sourcePhotoUri !== undefined ? opts.sourcePhotoUri : photoUri;
    let srcSize = null;
    if (srcUri) {
      try {
        srcSize = await new Promise((resolve) => {
          Image.getSize(srcUri, (w, h) => resolve({ w, h }), () => resolve(null));
        });
      } catch (e) {
        srcSize = null;
      }
    }
    const target4k = EXPORT_4K[ratioId] || EXPORT_4K['3:4'];
    const target2k = EXPORT_2K[ratioId] || EXPORT_2K['3:4'];
    const levels = [
      { label: '4K', target: target4k, pixelRatio: target4k.w / layoutW },
      { label: '2K', target: target2k, pixelRatio: target2k.w / layoutW },
      { label: '3 倍', target: { w: layoutW * 3, h: totalHeight * 3 }, pixelRatio: 3 },
    ];
    // Pre-check free disk space (exportGuard): a 4K PNG plus its copies
    // needs tens of MB; failing mid-write on a full phone used to surface
    // as a cryptic capture error. A failed check never blocks export.
    // In a batch this re-runs per photo, so a disk that fills mid-batch
    // fails the remaining photos honestly instead of writing zeros.
    try {
      const free = await FileSystem.getFreeDiskStorageAsync();
      const check = diskCheck(free, requiredFreeBytes(target4k.w, target4k.h));
      if (!check.ok) throw new Error(diskShortMessage(check));
    } catch (e) {
      if (e?.message && e.message.includes('空间不够')) throw e;
      /* check unavailable: proceed */
    }
    // Each level gets a 30s timeout: a capture hung under memory pressure
    // falls back to 2K / 3x instead of leaving the button disabled.
    const captured = await captureWithFallback(levels, (lv) => captureRef(previewRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      pixelRatio: lv.pixelRatio,
    }), 30000);
    const uri = captured.uri;
    const level = captured.level;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = opts.fileName || `map-photo-${stamp}.png`;
    let savedUri = uri;
    try {
      const dir = `${FileSystem.documentDirectory}wandernote-map-photo/`;
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      savedUri = `${dir}${fileName}`;
      await FileSystem.copyAsync({ from: uri, to: savedUri });
    } catch (e) {
      savedUri = uri;
    }
    // Honest size: captureRef resolves even when the OS silently clamps
    // the pixelRatio (simulator: 4K request came back at 3x, 1206x1608),
    // so measure the file actually written instead of trusting the target.
    let actualSize = null;
    try {
      actualSize = await new Promise((resolve) => {
        Image.getSize(savedUri, (w, h) => resolve({ w, h }), () => resolve(null));
      });
    } catch (e) {
      actualSize = null;
    }
    // Verify the copy actually landed before claiming success; a
    // zero-byte file (disk full mid-copy) must not read as saved.
    let fileSize = null;
    try {
      const info = await FileSystem.getInfoAsync(savedUri);
      const verified = verifySavedFile(info);
      if (!verified.ok) {
        throw new Error(`保存的文件${verified.reason}，多半是空间不够。清一点空间再试，或改用下面的 PDF / SVG 导出。`);
      }
      fileSize = verified.size;
    } catch (e) {
      if (e?.message && e.message.startsWith('保存的文件')) throw e;
      /* cannot verify: keep the honest size text below */
    }
    let photosNote = '';
    try {
      // Write-only is enough to save and asks for less than full access.
      const decision = opts.photosDecision
        || photosPermissionDecision(await MediaLibrary.requestPermissionsAsync(true));
      if (decision.canSave) {
        await MediaLibrary.saveToLibraryAsync(savedUri);
      }
      photosNote = decision.note;
    } catch (e) {
      photosNote = '（存相册失败，只存到 App 本地目录）';
    }
    return {
      savedUri,
      level,
      levelLabel: level.label,
      actualSize,
      fileSize,
      photosNote,
      srcSize,
      secs: ((Date.now() - startedAt) / 1000).toFixed(1),
    };
  };

  const doExportPng = async () => {
    if (exporting) return;
    if (!collageInfo.ready) {
      setExportStatus(`PNG 导出未开始：${collageInfo.text}`);
      return;
    }
    setExporting(true);
    setExportStatus('正在本地生成 4K PNG…');
    try {
      const r = await exportPngOnce();
      await clearCache().catch(() => {});
      await refreshCacheInfo();
      const fellBack = r.level.label !== '4K' ? `4K 抓取失败，已自动降到 ${r.level.label} 导出；` : '';
      const sizeText = r.actualSize
        ? `实际 ${r.actualSize.w}×${r.actualSize.h} 像素`
        : `${r.level.label}，约 ${r.level.target.w}×${r.level.target.h} 像素`;
      const clampedNote = r.actualSize && r.actualSize.w < r.level.target.w
        ? `（目标 ${r.level.label} 约 ${r.level.target.w}×${r.level.target.h} 未达成）；`
        : '';
      const compareW = r.actualSize ? r.actualSize.w : r.level.target.w;
      const compareLabel = r.actualSize ? '实际输出' : r.level.label;
      const upscaled = r.srcSize && r.srcSize.w < compareW
        ? `原照片约 ${r.srcSize.w}×${r.srcSize.h}，低于${compareLabel}，本次为插值放大（线稿和文字仍锐利）；`
        : '';
      const fileSizeNote = r.fileSize ? `，文件 ${formatBytes(r.fileSize)}` : '';
      setExportStatus(
        `高清 PNG 已保存${r.photosNote}：\n${r.savedUri}\n${sizeText}${fileSizeNote}，用时 ${r.secs} 秒\n${fellBack}${clampedNote}${upscaled}本地临时地图已删除（只留当前一张）。`,
      );
    } catch (e) {
      setExportStatus(`PNG 导出失败：${e?.message || e}（可改用下面的 PDF / SVG 导出）`);
    } finally {
      setExporting(false);
    }
  };

  // Wait until the preview Image has decoded `uri` (batch photo swap).
  // Capturing before onLoad would grab the previous photo or a blank
  // frame - the one failure mode batch adds over single export. A load
  // error fails this photo only; a timeout proceeds anyway after a
  // settle delay rather than wedging the whole batch.
  const waitForPhotoRender = async (uri) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const loaded = photoLoadedRef.current;
      if (loaded.uri === uri) {
        if (!loaded.ok) throw new Error('这张照片加载失败（文件可能已损坏或不在本机）');
        break;
      }
      await new Promise((resolve) => { setTimeout(resolve, 60); });
    }
    // One settle beat for the decoded frame to reach the layer tree.
    await new Promise((resolve) => { setTimeout(resolve, 250); });
  };

  // Batch export (2026-12-13): pick up to MAX_BATCH_PHOTOS photos and
  // apply the current layout (preset/style/title/ratio/pin - everything
  // except the photo) to each, sequentially through exportPngOnce so
  // every guard runs per photo. Progress in the status line, cancel
  // between photos, one failure never stops the rest, summary at the
  // end, original photo restored afterwards.
  const doBatchExport = async () => {
    if (exporting) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('需要相册权限', '请在系统设置里允许 WanderNote 访问照片。');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsMultipleSelection: true,
      selectionLimit: MAX_BATCH_PHOTOS,
    });
    if (res.canceled || !res.assets?.length) return;
    const { items, dropped } = planBatch(res.assets);
    if (!items.length) {
      setExportStatus('批量导出：没选到可用照片。');
      return;
    }
    // Up-front disk check for the whole batch: saved PNGs accumulate,
    // so passing the single-photo check is not enough. A failed check
    // never blocks; per-photo checks still run inside exportPngOnce.
    const target4k = EXPORT_4K[ratioId] || EXPORT_4K['3:4'];
    try {
      const free = await FileSystem.getFreeDiskStorageAsync();
      const needed = batchRequiredFreeBytes(
        estimatePngBytes(target4k.w, target4k.h),
        requiredFreeBytes(target4k.w, target4k.h),
        items.length,
      );
      const check = diskCheck(free, needed);
      if (!check.ok) {
        setExportStatus(`批量导出未开始：${items.length} 张预计需要约 ${formatBytes(needed)}，手机剩余约 ${formatBytes(check.freeBytes)}，空间不够。清一点空间，或少选几张再试。`);
        return;
      }
    } catch (e) { /* check unavailable: proceed */ }
    // Photos permission once for the whole batch.
    let photosDecision = null;
    try {
      photosDecision = photosPermissionDecision(await MediaLibrary.requestPermissionsAsync(true));
    } catch (e) {
      photosDecision = { canSave: false, note: '（存相册失败，只存到 App 本地目录）' };
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const prevPhotoUri = photoUri;
    const prevPhotoSize = photoSize;
    // Batch is one photo per frame: pause the collage layout for the
    // run (photos kept) and restore it in finally.
    const prevCollageLayout = collageLayout;
    const batchCollageNote = collageBatchNote(collageLayout);
    if (prevCollageLayout !== 'single') setCollageLayout('single');
    batchCancelRef.current = false;
    setExporting(true);
    setBatchRunning(true);
    setExportStatus(`批量导出开始：共 ${items.length} 张，套用当前版式逐张生成…`);
    try {
      const results = await runBatch(items, async (item) => {
        let uri = item.uri;
        try {
          uri = await storeLocalMedia(item.uri);
        } catch (e) { /* keep picker uri */ }
        photoLoadedRef.current = { uri: null, ok: false };
        setPhotoSize({ w: item.width || 0, h: item.height || 0 });
        setPhotoUri(uri);
        await waitForPhotoRender(uri);
        return exportPngOnce({
          fileName: batchFileName(stamp, item.index, items.length),
          sourcePhotoUri: uri,
          photosDecision,
        });
      }, {
        shouldStop: () => batchCancelRef.current,
        onProgress: (p) => {
          setExportStatus(
            `批量导出中：第 ${Math.min(p.done + 1, p.total)} / ${p.total} 张…已完成 ${p.done} 张（成功 ${p.ok}，失败 ${p.failed}）。点“取消批量”可在当前张完成后停下。`,
          );
        },
      });
      await clearCache().catch(() => {});
      await refreshCacheInfo();
      const summary = formatBatchSummary(summarizeBatch(results), formatBytes);
      const droppedNote = dropped ? `\n另有 ${dropped} 张未纳入（重复或超过 ${MAX_BATCH_PHOTOS} 张上限）。` : '';
      setExportStatus(
        `${summary}${photosDecision.canSave ? '，已存到系统相册' : photosDecision.note}。${droppedNote}${batchCollageNote ? `\n${batchCollageNote}` : ''}\n本地临时地图已删除（只留当前一张），预览已恢复批量前的照片。`,
      );
    } catch (e) {
      setExportStatus(`批量导出中断：${e?.message || e}`);
    } finally {
      setPhotoUri(prevPhotoUri);
      setPhotoSize(prevPhotoSize);
      setCollageLayout(prevCollageLayout);
      setBatchRunning(false);
      setExporting(false);
    }
  };

  // The map layer (lines + labels + pin + title + scale bar), shared by the
  // classic split layout and the P0-1 full-photo overlay. The overlay wraps
  // it in a scaled View; the split layout renders it at natural size.
  const mapLayer = (
    <>
      <Svg width={layoutW} height={mapHeightPx + 48}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={preset.skyColor} stopOpacity="0.94" />
            <Stop offset="0.75" stopColor={preset.skyColor} stopOpacity="0.55" />
            <Stop offset="1" stopColor={preset.skyColor} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        {/* P0-1: in full-photo mode the linework styles (background null)
            draw no rect at all, so the photo shows through and only
            lines / labels / pin float over it. Filled styles keep
            their solid background - that is the "填色底图" option.
            Split mode keeps the old fade / solid behaviour. */}
        {bgMode === 'full' && !style.background ? null : style.background ? (
          <Rect x="0" y="0" width={layoutW} height={mapHeightPx + 48} fill={style.background} />
        ) : (
          <Rect x="0" y="0" width={layoutW} height={mapHeightPx + 48} fill="url(#fade)" />
        )}
        {contours.map((pts, i) => (
          <Polyline key={`c${i}`} points={pts} fill="none" stroke="#FFFFFF"
            strokeWidth="0.5" strokeOpacity="0.35" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {polylines.map((l, i) => (
          <Polyline key={i} points={l.points} fill="none" stroke={lineColorFor(style, l.kind)}
            strokeWidth={lineWidthFor(style, l.kind, l.index)} strokeOpacity={lineOpacityFor(style, l.kind, l.index)}
            strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {/* 经纬网格 (graticule.js): same layout as the SVG export;
            PNG captures this preview. Faint lines over the linework,
            under labels and pin. */}
        {graticuleGrid ? (
          <>
            {graticuleGrid.lngLines.map((l) => (
              <React.Fragment key={`glng${l.value}`}>
                <Polyline points={`${l.x},0 ${l.x},${mapHeightPx}`} fill="none" stroke={style.textColor}
                  strokeWidth={graticuleGrid.strokeWidth} strokeOpacity={graticuleGrid.opacity} />
                <SvgText x={l.labelX} y={l.labelY} fill={style.textColor} fillOpacity={graticuleGrid.labelOpacity}
                  fontSize={graticuleGrid.fontSize} textAnchor="middle">{l.label}</SvgText>
              </React.Fragment>
            ))}
            {graticuleGrid.latLines.map((l) => (
              <React.Fragment key={`glat${l.value}`}>
                <Polyline points={`0,${l.y} ${layoutW},${l.y}`} fill="none" stroke={style.textColor}
                  strokeWidth={graticuleGrid.strokeWidth} strokeOpacity={graticuleGrid.opacity} />
                <SvgText x={l.labelX} y={l.labelY} fill={style.textColor} fillOpacity={graticuleGrid.labelOpacity}
                  fontSize={graticuleGrid.fontSize}>{l.label}</SvgText>
              </React.Fragment>
            ))}
          </>
        ) : null}
        {/* 距离圈 (rangeRings.js): same layout as the SVG export;
            dashed ellipses around the pin, under labels and pin. */}
        {rangeRingsGrid ? (
          <>
            {rangeRingsGrid.rings.map((r) => (
              <React.Fragment key={`rr${r.km}`}>
                <Ellipse cx={rangeRingsGrid.cx} cy={rangeRingsGrid.cy} rx={r.rx} ry={r.ry} fill="none"
                  stroke={style.textColor} strokeWidth={rangeRingsGrid.strokeWidth}
                  strokeOpacity={rangeRingsGrid.opacity} strokeDasharray="4 3" />
                {r.labelVisible ? (
                  <SvgText x={r.labelX} y={r.labelY} fill={style.textColor} fillOpacity={rangeRingsGrid.labelOpacity}
                    fontSize={rangeRingsGrid.fontSize} textAnchor="middle">{r.label}</SvgText>
                ) : null}
              </React.Fragment>
            ))}
          </>
        ) : null}
        {/* 中心十字 (crosshair.js): dashed cross through the map
            centre + ring + centre coordinate label. */}
        {crosshairGrid ? (
          <>
            <Line x1={0} y1={crosshairGrid.cy} x2={crosshairGrid.cx - crosshairGrid.gap} y2={crosshairGrid.cy}
              stroke={style.textColor} strokeWidth={crosshairGrid.strokeWidth}
              strokeOpacity={crosshairGrid.lineOpacity} strokeDasharray={crosshairGrid.dash} />
            <Line x1={crosshairGrid.cx + crosshairGrid.gap} y1={crosshairGrid.cy} x2={layoutW} y2={crosshairGrid.cy}
              stroke={style.textColor} strokeWidth={crosshairGrid.strokeWidth}
              strokeOpacity={crosshairGrid.lineOpacity} strokeDasharray={crosshairGrid.dash} />
            <Line x1={crosshairGrid.cx} y1={0} x2={crosshairGrid.cx} y2={crosshairGrid.cy - crosshairGrid.gap}
              stroke={style.textColor} strokeWidth={crosshairGrid.strokeWidth}
              strokeOpacity={crosshairGrid.lineOpacity} strokeDasharray={crosshairGrid.dash} />
            <Line x1={crosshairGrid.cx} y1={crosshairGrid.cy + crosshairGrid.gap} x2={crosshairGrid.cx} y2={mapHeightPx}
              stroke={style.textColor} strokeWidth={crosshairGrid.strokeWidth}
              strokeOpacity={crosshairGrid.lineOpacity} strokeDasharray={crosshairGrid.dash} />
            <Circle cx={crosshairGrid.cx} cy={crosshairGrid.cy} r={crosshairGrid.ringR} fill="none"
              stroke={style.textColor} strokeWidth={crosshairGrid.strokeWidth} strokeOpacity="0.85" />
            <SvgText x={crosshairGrid.labelX} y={crosshairGrid.labelY} fill={style.textColor}
              fillOpacity={crosshairGrid.labelOpacity} fontSize={crosshairGrid.fontSize}
              textAnchor={crosshairGrid.labelAnchor}>{crosshairGrid.label}</SvgText>
          </>
        ) : null}
        {/* 四角坐标 (cornerCoords.js): bbox corner labels + ticks. */}
        {cornerCoordsGrid ? (
          <>
            {cornerCoordsGrid.corners.map((c) => (
              <React.Fragment key={`cc${c.id}`}>
                <Line x1={c.tickH.x1} y1={c.tickH.y1} x2={c.tickH.x2} y2={c.tickH.y2}
                  stroke={style.textColor} strokeWidth={cornerCoordsGrid.strokeWidth}
                  strokeOpacity={cornerCoordsGrid.tickOpacity} />
                <Line x1={c.tickV.x1} y1={c.tickV.y1} x2={c.tickV.x2} y2={c.tickV.y2}
                  stroke={style.textColor} strokeWidth={cornerCoordsGrid.strokeWidth}
                  strokeOpacity={cornerCoordsGrid.tickOpacity} />
                <SvgText x={c.labelX} y={c.labelY} fill={style.textColor}
                  fillOpacity={cornerCoordsGrid.labelOpacity} fontSize={cornerCoordsGrid.fontSize}
                  textAnchor={c.anchor}>{c.label}</SvgText>
              </React.Fragment>
            ))}
          </>
        ) : null}

        {/* 图幅范围条 (extentStrip.js): bottom-centre pill with
            covered width x height km + approx area. */}
        {extentStripGrid ? (
          <>
            <Rect x={extentStripGrid.pillX} y={extentStripGrid.pillY} width={extentStripGrid.pillW} height={extentStripGrid.pillH} rx={extentStripGrid.pillRx}
              fill={extentPillBg(style.textColor)} fillOpacity={extentStripGrid.bgOpacity} />
            <SvgText x={extentStripGrid.textX} y={extentStripGrid.textY} fill={style.textColor}
              fillOpacity={extentStripGrid.labelOpacity} fontSize={extentStripGrid.fontSize}
              textAnchor="middle">{extentStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 红点坐标条 (pinStrip.js): top-centre pill with pin
            coordinates + distance/direction from map centre. */}
        {pinStripGrid ? (
          <>
            <Rect x={pinStripGrid.pillX} y={pinStripGrid.pillY} width={pinStripGrid.pillW} height={pinStripGrid.pillH} rx={pinStripGrid.pillRx}
              fill={pinPillBg(style.textColor)} fillOpacity={pinStripGrid.bgOpacity} />
            <SvgText x={pinStripGrid.textX} y={pinStripGrid.textY} fill={style.textColor}
              fillOpacity={pinStripGrid.labelOpacity} fontSize={pinStripGrid.fontSize}
              textAnchor="middle">{pinStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线条图例条（legendStrip.js）：地图顶部居中第二行。 */}
        {legendStripGrid ? (
          <>
            <Rect x={legendStripGrid.pillX} y={legendStripGrid.pillY} width={legendStripGrid.pillW} height={legendStripGrid.pillH} rx={legendStripGrid.pillRx}
              fill={legendPillBg(style.textColor)} fillOpacity={legendStripGrid.bgOpacity} />
            <SvgText x={legendStripGrid.textX} y={legendStripGrid.textY} fill={style.textColor}
              fillOpacity={legendStripGrid.labelOpacity} fontSize={legendStripGrid.fontSize}
              textAnchor="middle">{legendStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线条总长条（lengthStrip.js）：地图顶部居中第三行。 */}
        {lengthStripGrid ? (
          <>
            <Rect x={lengthStripGrid.pillX} y={lengthStripGrid.pillY} width={lengthStripGrid.pillW} height={lengthStripGrid.pillH} rx={lengthStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={lengthStripGrid.bgOpacity} />
            <SvgText x={lengthStripGrid.textX} y={lengthStripGrid.textY} fill={style.textColor}
              fillOpacity={lengthStripGrid.labelOpacity} fontSize={lengthStripGrid.fontSize}
              textAnchor="middle">{lengthStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 最长线条条：接在线条总长下方；预览与导出共享布局。 */}
        {longestStripGrid ? (
          <>
            <Rect x={longestStripGrid.pillX} y={longestStripGrid.pillY} width={longestStripGrid.pillW} height={longestStripGrid.pillH} rx={longestStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={longestStripGrid.bgOpacity} />
            <SvgText x={longestStripGrid.textX} y={longestStripGrid.textY} fill={style.textColor}
              fillOpacity={longestStripGrid.labelOpacity} fontSize={longestStripGrid.fontSize}
              textAnchor="middle">{longestStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线条密度条：接在最长线条下方；预览与导出共享布局。 */}
        {densityStripGrid ? (
          <>
            <Rect x={densityStripGrid.pillX} y={densityStripGrid.pillY} width={densityStripGrid.pillW} height={densityStripGrid.pillH} rx={densityStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={densityStripGrid.bgOpacity} />
            <SvgText x={densityStripGrid.textX} y={densityStripGrid.textY} fill={style.textColor}
              fillOpacity={densityStripGrid.labelOpacity} fontSize={densityStripGrid.fontSize}
              textAnchor="middle">{densityStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 平均线长条：接在线条密度下方；预览与导出共享布局。 */}
        {averageStripGrid ? (
          <>
            <Rect x={averageStripGrid.pillX} y={averageStripGrid.pillY} width={averageStripGrid.pillW} height={averageStripGrid.pillH} rx={averageStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={averageStripGrid.bgOpacity} />
            <SvgText x={averageStripGrid.textX} y={averageStripGrid.textY} fill={style.textColor}
              fillOpacity={averageStripGrid.labelOpacity} fontSize={averageStripGrid.fontSize}
              textAnchor="middle">{averageStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 中位线长条：接在平均线长下方；预览与导出共享布局。 */}
        {medianStripGrid ? (
          <>
            <Rect x={medianStripGrid.pillX} y={medianStripGrid.pillY} width={medianStripGrid.pillW} height={medianStripGrid.pillH} rx={medianStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={medianStripGrid.bgOpacity} />
            <SvgText x={medianStripGrid.textX} y={medianStripGrid.textY} fill={style.textColor}
              fillOpacity={medianStripGrid.labelOpacity} fontSize={medianStripGrid.fontSize}
              textAnchor="middle">{medianStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长四分位条：接在中位线长条下方；预览与导出共享布局。 */}
        {quartileStripGrid ? (
          <>
            <Rect x={quartileStripGrid.pillX} y={quartileStripGrid.pillY} width={quartileStripGrid.pillW} height={quartileStripGrid.pillH} rx={quartileStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={quartileStripGrid.bgOpacity} />
            <SvgText x={quartileStripGrid.textX} y={quartileStripGrid.textY} fill={style.textColor}
              fillOpacity={quartileStripGrid.labelOpacity} fontSize={quartileStripGrid.fontSize}
              textAnchor="middle">{quartileStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长标准差条：接在四分位条下方；预览与导出共享布局。 */}
        {stddevStripGrid ? (
          <>
            <Rect x={stddevStripGrid.pillX} y={stddevStripGrid.pillY} width={stddevStripGrid.pillW} height={stddevStripGrid.pillH} rx={stddevStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={stddevStripGrid.bgOpacity} />
            <SvgText x={stddevStripGrid.textX} y={stddevStripGrid.textY} fill={style.textColor}
              fillOpacity={stddevStripGrid.labelOpacity} fontSize={stddevStripGrid.fontSize}
              textAnchor="middle">{stddevStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长极差条：接在标准差条下方；预览与导出共享布局。 */}
        {rangeStripGrid ? (
          <>
            <Rect x={rangeStripGrid.pillX} y={rangeStripGrid.pillY} width={rangeStripGrid.pillW} height={rangeStripGrid.pillH} rx={rangeStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={rangeStripGrid.bgOpacity} />
            <SvgText x={rangeStripGrid.textX} y={rangeStripGrid.textY} fill={style.textColor}
              fillOpacity={rangeStripGrid.labelOpacity} fontSize={rangeStripGrid.fontSize}
              textAnchor="middle">{rangeStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长 P90 条：接在极差条下方；预览与导出共享布局。 */}
        {p90StripGrid ? (
          <>
            <Rect x={p90StripGrid.pillX} y={p90StripGrid.pillY} width={p90StripGrid.pillW} height={p90StripGrid.pillH} rx={p90StripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={p90StripGrid.bgOpacity} />
            <SvgText x={p90StripGrid.textX} y={p90StripGrid.textY} fill={style.textColor}
              fillOpacity={p90StripGrid.labelOpacity} fontSize={p90StripGrid.fontSize}
              textAnchor="middle">{p90StripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长 P10 条：接在 P90 条下方；预览与导出共享布局。 */}
        {p10StripGrid ? (
          <>
            <Rect x={p10StripGrid.pillX} y={p10StripGrid.pillY} width={p10StripGrid.pillW} height={p10StripGrid.pillH} rx={p10StripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={p10StripGrid.bgOpacity} />
            <SvgText x={p10StripGrid.textX} y={p10StripGrid.textY} fill={style.textColor}
              fillOpacity={p10StripGrid.labelOpacity} fontSize={p10StripGrid.fontSize}
              textAnchor="middle">{p10StripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长 IQR 条：接在 P10 条下方；预览与导出共享布局。 */}
        {iqrStripGrid ? (
          <>
            <Rect x={iqrStripGrid.pillX} y={iqrStripGrid.pillY} width={iqrStripGrid.pillW} height={iqrStripGrid.pillH} rx={iqrStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={iqrStripGrid.bgOpacity} />
            <SvgText x={iqrStripGrid.textX} y={iqrStripGrid.textY} fill={style.textColor}
              fillOpacity={iqrStripGrid.labelOpacity} fontSize={iqrStripGrid.fontSize}
              textAnchor="middle">{iqrStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长 MAD 条：接在 IQR 条下方；预览与导出共享布局。 */}
        {madStripGrid ? (
          <>
            <Rect x={madStripGrid.pillX} y={madStripGrid.pillY} width={madStripGrid.pillW} height={madStripGrid.pillH} rx={madStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={madStripGrid.bgOpacity} />
            <SvgText x={madStripGrid.textX} y={madStripGrid.textY} fill={style.textColor}
              fillOpacity={madStripGrid.labelOpacity} fontSize={madStripGrid.fontSize}
              textAnchor="middle">{madStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长 10% 截尾平均条：接在 MAD 条下方；预览与导出共享布局。 */}
        {trimmedMeanStripGrid ? (
          <>
            <Rect x={trimmedMeanStripGrid.pillX} y={trimmedMeanStripGrid.pillY} width={trimmedMeanStripGrid.pillW} height={trimmedMeanStripGrid.pillH} rx={trimmedMeanStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={trimmedMeanStripGrid.bgOpacity} />
            <SvgText x={trimmedMeanStripGrid.textX} y={trimmedMeanStripGrid.textY} fill={style.textColor}
              fillOpacity={trimmedMeanStripGrid.labelOpacity} fontSize={trimmedMeanStripGrid.fontSize}
              textAnchor="middle">{trimmedMeanStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 最短线条条：接在截尾平均条下方；预览与导出共享布局。 */}
        {shortestStripGrid ? (
          <>
            <Rect x={shortestStripGrid.pillX} y={shortestStripGrid.pillY} width={shortestStripGrid.pillW} height={shortestStripGrid.pillH} rx={shortestStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={shortestStripGrid.bgOpacity} />
            <SvgText x={shortestStripGrid.textX} y={shortestStripGrid.textY} fill={style.textColor}
              fillOpacity={shortestStripGrid.labelOpacity} fontSize={shortestStripGrid.fontSize}
              textAnchor="middle">{shortestStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长几何平均条：接在最短线条下方；预览与导出共享布局。 */}
        {geometricMeanStripGrid ? (
          <>
            <Rect x={geometricMeanStripGrid.pillX} y={geometricMeanStripGrid.pillY} width={geometricMeanStripGrid.pillW} height={geometricMeanStripGrid.pillH} rx={geometricMeanStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={geometricMeanStripGrid.bgOpacity} />
            <SvgText x={geometricMeanStripGrid.textX} y={geometricMeanStripGrid.textY} fill={style.textColor}
              fillOpacity={geometricMeanStripGrid.labelOpacity} fontSize={geometricMeanStripGrid.fontSize}
              textAnchor="middle">{geometricMeanStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长调和平均条：接在几何平均条下方；预览与导出共享布局。 */}
        {harmonicMeanStripGrid ? (
          <>
            <Rect x={harmonicMeanStripGrid.pillX} y={harmonicMeanStripGrid.pillY} width={harmonicMeanStripGrid.pillW} height={harmonicMeanStripGrid.pillH} rx={harmonicMeanStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={harmonicMeanStripGrid.bgOpacity} />
            <SvgText x={harmonicMeanStripGrid.textX} y={harmonicMeanStripGrid.textY} fill={style.textColor}
              fillOpacity={harmonicMeanStripGrid.labelOpacity} fontSize={harmonicMeanStripGrid.fontSize}
              textAnchor="middle">{harmonicMeanStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长均方根条：接在调和平均条下方；预览与导出共享布局。 */}
        {rmsStripGrid ? (
          <>
            <Rect x={rmsStripGrid.pillX} y={rmsStripGrid.pillY} width={rmsStripGrid.pillW} height={rmsStripGrid.pillH} rx={rmsStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={rmsStripGrid.bgOpacity} />
            <SvgText x={rmsStripGrid.textX} y={rmsStripGrid.textY} fill={style.textColor}
              fillOpacity={rmsStripGrid.labelOpacity} fontSize={rmsStripGrid.fontSize}
              textAnchor="middle">{rmsStripGrid.label}</SvgText>
          </>
        ) : null}
        {/* 线长基尼系数条：接在均方根条下方；预览与导出共享布局。 */}
        {giniStripGrid ? (
          <>
            <Rect x={giniStripGrid.pillX} y={giniStripGrid.pillY} width={giniStripGrid.pillW} height={giniStripGrid.pillH} rx={giniStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={giniStripGrid.bgOpacity} />
            <SvgText x={giniStripGrid.textX} y={giniStripGrid.textY} fill={style.textColor}
              fillOpacity={giniStripGrid.labelOpacity} fontSize={giniStripGrid.fontSize}
              textAnchor="middle">{giniStripGrid.label}</SvgText>
          </>
        ) : null}
        {theilStripGrid ? (<><Rect x={theilStripGrid.pillX} y={theilStripGrid.pillY} width={theilStripGrid.pillW} height={theilStripGrid.pillH} rx={theilStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={theilStripGrid.bgOpacity} /><SvgText x={theilStripGrid.textX} y={theilStripGrid.textY} fill={style.textColor} fillOpacity={theilStripGrid.labelOpacity} fontSize={theilStripGrid.fontSize} textAnchor="middle">{theilStripGrid.label}</SvgText></>) : null}
        {atkinsonStripGrid ? (<><Rect x={atkinsonStripGrid.pillX} y={atkinsonStripGrid.pillY} width={atkinsonStripGrid.pillW} height={atkinsonStripGrid.pillH} rx={atkinsonStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={atkinsonStripGrid.bgOpacity} /><SvgText x={atkinsonStripGrid.textX} y={atkinsonStripGrid.textY} fill={style.textColor} fillOpacity={atkinsonStripGrid.labelOpacity} fontSize={atkinsonStripGrid.fontSize} textAnchor="middle">{atkinsonStripGrid.label}</SvgText></>) : null}
        {hodgesLehmannStripGrid ? (<><Rect x={hodgesLehmannStripGrid.pillX} y={hodgesLehmannStripGrid.pillY} width={hodgesLehmannStripGrid.pillW} height={hodgesLehmannStripGrid.pillH} rx={hodgesLehmannStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={hodgesLehmannStripGrid.bgOpacity} /><SvgText x={hodgesLehmannStripGrid.textX} y={hodgesLehmannStripGrid.textY} fill={style.textColor} fillOpacity={hodgesLehmannStripGrid.labelOpacity} fontSize={hodgesLehmannStripGrid.fontSize} textAnchor="middle">{hodgesLehmannStripGrid.label}</SvgText></>) : null}
        {/* 线长变异系数条：接在基尼系数条下方；预览与导出共享布局。 */}
        {cvStripGrid ? (
          <>
            <Rect x={cvStripGrid.pillX} y={cvStripGrid.pillY} width={cvStripGrid.pillW} height={cvStripGrid.pillH} rx={cvStripGrid.pillRx}
              fill={lengthPillBg(style.textColor)} fillOpacity={cvStripGrid.bgOpacity} />
            <SvgText x={cvStripGrid.textX} y={cvStripGrid.textY} fill={style.textColor}
              fillOpacity={cvStripGrid.labelOpacity} fontSize={cvStripGrid.fontSize}
              textAnchor="middle">{cvStripGrid.label}</SvgText>
          </>
        ) : null}
        {skewnessStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={skewnessStripGrid.pillX} y={skewnessStripGrid.pillY} width={skewnessStripGrid.pillW} height={skewnessStripGrid.pillH} rx={skewnessStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={skewnessStripGrid.bgOpacity} />
              <SvgText x={skewnessStripGrid.textX} y={skewnessStripGrid.textY} fill={style.textColor} fillOpacity={skewnessStripGrid.labelOpacity} fontSize={skewnessStripGrid.fontSize} textAnchor="middle">{skewnessStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {kurtosisStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={kurtosisStripGrid.pillX} y={kurtosisStripGrid.pillY} width={kurtosisStripGrid.pillW} height={kurtosisStripGrid.pillH} rx={kurtosisStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={kurtosisStripGrid.bgOpacity} />
              <SvgText x={kurtosisStripGrid.textX} y={kurtosisStripGrid.textY} fill={style.textColor} fillOpacity={kurtosisStripGrid.labelOpacity} fontSize={kurtosisStripGrid.fontSize} textAnchor="middle">{kurtosisStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {trimeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={trimeanStripGrid.pillX} y={trimeanStripGrid.pillY} width={trimeanStripGrid.pillW} height={trimeanStripGrid.pillH} rx={trimeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={trimeanStripGrid.bgOpacity} />
              <SvgText x={trimeanStripGrid.textX} y={trimeanStripGrid.textY} fill={style.textColor} fillOpacity={trimeanStripGrid.labelOpacity} fontSize={trimeanStripGrid.fontSize} textAnchor="middle">{trimeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {winsorizedMeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={winsorizedMeanStripGrid.pillX} y={winsorizedMeanStripGrid.pillY} width={winsorizedMeanStripGrid.pillW} height={winsorizedMeanStripGrid.pillH} rx={winsorizedMeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={winsorizedMeanStripGrid.bgOpacity} />
              <SvgText x={winsorizedMeanStripGrid.textX} y={winsorizedMeanStripGrid.textY} fill={style.textColor} fillOpacity={winsorizedMeanStripGrid.labelOpacity} fontSize={winsorizedMeanStripGrid.fontSize} textAnchor="middle">{winsorizedMeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {contraharmonicMeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={contraharmonicMeanStripGrid.pillX} y={contraharmonicMeanStripGrid.pillY} width={contraharmonicMeanStripGrid.pillW} height={contraharmonicMeanStripGrid.pillH} rx={contraharmonicMeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={contraharmonicMeanStripGrid.bgOpacity} />
              <SvgText x={contraharmonicMeanStripGrid.textX} y={contraharmonicMeanStripGrid.textY} fill={style.textColor} fillOpacity={contraharmonicMeanStripGrid.labelOpacity} fontSize={contraharmonicMeanStripGrid.fontSize} textAnchor="middle">{contraharmonicMeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {midhingeStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={midhingeStripGrid.pillX} y={midhingeStripGrid.pillY} width={midhingeStripGrid.pillW} height={midhingeStripGrid.pillH} rx={midhingeStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={midhingeStripGrid.bgOpacity} />
              <SvgText x={midhingeStripGrid.textX} y={midhingeStripGrid.textY} fill={style.textColor} fillOpacity={midhingeStripGrid.labelOpacity} fontSize={midhingeStripGrid.fontSize} textAnchor="middle">{midhingeStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {quartileDispersionStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={quartileDispersionStripGrid.pillX} y={quartileDispersionStripGrid.pillY} width={quartileDispersionStripGrid.pillW} height={quartileDispersionStripGrid.pillH} rx={quartileDispersionStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={quartileDispersionStripGrid.bgOpacity} />
              <SvgText x={quartileDispersionStripGrid.textX} y={quartileDispersionStripGrid.textY} fill={style.textColor} fillOpacity={quartileDispersionStripGrid.labelOpacity} fontSize={quartileDispersionStripGrid.fontSize} textAnchor="middle">{quartileDispersionStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {bowleySkewnessStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={bowleySkewnessStripGrid.pillX} y={bowleySkewnessStripGrid.pillY} width={bowleySkewnessStripGrid.pillW} height={bowleySkewnessStripGrid.pillH} rx={bowleySkewnessStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={bowleySkewnessStripGrid.bgOpacity} />
              <SvgText x={bowleySkewnessStripGrid.textX} y={bowleySkewnessStripGrid.textY} fill={style.textColor} fillOpacity={bowleySkewnessStripGrid.labelOpacity} fontSize={bowleySkewnessStripGrid.fontSize} textAnchor="middle">{bowleySkewnessStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {midrangeStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={midrangeStripGrid.pillX} y={midrangeStripGrid.pillY} width={midrangeStripGrid.pillW} height={midrangeStripGrid.pillH} rx={midrangeStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={midrangeStripGrid.bgOpacity} />
              <SvgText x={midrangeStripGrid.textX} y={midrangeStripGrid.textY} fill={style.textColor} fillOpacity={midrangeStripGrid.labelOpacity} fontSize={midrangeStripGrid.fontSize} textAnchor="middle">{midrangeStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {meanAbsoluteDeviationStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={meanAbsoluteDeviationStripGrid.pillX} y={meanAbsoluteDeviationStripGrid.pillY} width={meanAbsoluteDeviationStripGrid.pillW} height={meanAbsoluteDeviationStripGrid.pillH} rx={meanAbsoluteDeviationStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={meanAbsoluteDeviationStripGrid.bgOpacity} />
              <SvgText x={meanAbsoluteDeviationStripGrid.textX} y={meanAbsoluteDeviationStripGrid.textY} fill={style.textColor} fillOpacity={meanAbsoluteDeviationStripGrid.labelOpacity} fontSize={meanAbsoluteDeviationStripGrid.fontSize} textAnchor="middle">{meanAbsoluteDeviationStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {pearsonSkewnessStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={pearsonSkewnessStripGrid.pillX} y={pearsonSkewnessStripGrid.pillY} width={pearsonSkewnessStripGrid.pillW} height={pearsonSkewnessStripGrid.pillH} rx={pearsonSkewnessStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={pearsonSkewnessStripGrid.bgOpacity} />
              <SvgText x={pearsonSkewnessStripGrid.textX} y={pearsonSkewnessStripGrid.textY} fill={style.textColor} fillOpacity={pearsonSkewnessStripGrid.labelOpacity} fontSize={pearsonSkewnessStripGrid.fontSize} textAnchor="middle">{pearsonSkewnessStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {interquartileMeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={interquartileMeanStripGrid.pillX} y={interquartileMeanStripGrid.pillY} width={interquartileMeanStripGrid.pillW} height={interquartileMeanStripGrid.pillH} rx={interquartileMeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={interquartileMeanStripGrid.bgOpacity} />
              <SvgText x={interquartileMeanStripGrid.textX} y={interquartileMeanStripGrid.textY} fill={style.textColor} fillOpacity={interquartileMeanStripGrid.labelOpacity} fontSize={interquartileMeanStripGrid.fontSize} textAnchor="middle">{interquartileMeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {cubicMeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={cubicMeanStripGrid.pillX} y={cubicMeanStripGrid.pillY} width={cubicMeanStripGrid.pillW} height={cubicMeanStripGrid.pillH} rx={cubicMeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={cubicMeanStripGrid.bgOpacity} />
              <SvgText x={cubicMeanStripGrid.textX} y={cubicMeanStripGrid.textY} fill={style.textColor} fillOpacity={cubicMeanStripGrid.labelOpacity} fontSize={cubicMeanStripGrid.fontSize} textAnchor="middle">{cubicMeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {kellySkewnessStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={kellySkewnessStripGrid.pillX} y={kellySkewnessStripGrid.pillY} width={kellySkewnessStripGrid.pillW} height={kellySkewnessStripGrid.pillH} rx={kellySkewnessStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={kellySkewnessStripGrid.bgOpacity} />
              <SvgText x={kellySkewnessStripGrid.textX} y={kellySkewnessStripGrid.textY} fill={style.textColor} fillOpacity={kellySkewnessStripGrid.labelOpacity} fontSize={kellySkewnessStripGrid.fontSize} textAnchor="middle">{kellySkewnessStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {heronianMeanStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={heronianMeanStripGrid.pillX} y={heronianMeanStripGrid.pillY} width={heronianMeanStripGrid.pillW} height={heronianMeanStripGrid.pillH} rx={heronianMeanStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={heronianMeanStripGrid.bgOpacity} />
              <SvgText x={heronianMeanStripGrid.textX} y={heronianMeanStripGrid.textY} fill={style.textColor} fillOpacity={heronianMeanStripGrid.labelOpacity} fontSize={heronianMeanStripGrid.fontSize} textAnchor="middle">{heronianMeanStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {decileRatioStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={decileRatioStripGrid.pillX} y={decileRatioStripGrid.pillY} width={decileRatioStripGrid.pillW} height={decileRatioStripGrid.pillH} rx={decileRatioStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={decileRatioStripGrid.bgOpacity} />
              <SvgText x={decileRatioStripGrid.textX} y={decileRatioStripGrid.textY} fill={style.textColor} fillOpacity={decileRatioStripGrid.labelOpacity} fontSize={decileRatioStripGrid.fontSize} textAnchor="middle">{decileRatioStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {herfindahlStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={herfindahlStripGrid.pillX} y={herfindahlStripGrid.pillY} width={herfindahlStripGrid.pillW} height={herfindahlStripGrid.pillH} rx={herfindahlStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={herfindahlStripGrid.bgOpacity} />
              <SvgText x={herfindahlStripGrid.textX} y={herfindahlStripGrid.textY} fill={style.textColor} fillOpacity={herfindahlStripGrid.labelOpacity} fontSize={herfindahlStripGrid.fontSize} textAnchor="middle">{herfindahlStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {weightedMedianStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={weightedMedianStripGrid.pillX} y={weightedMedianStripGrid.pillY} width={weightedMedianStripGrid.pillW} height={weightedMedianStripGrid.pillH} rx={weightedMedianStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={weightedMedianStripGrid.bgOpacity} />
              <SvgText x={weightedMedianStripGrid.textX} y={weightedMedianStripGrid.textY} fill={style.textColor} fillOpacity={weightedMedianStripGrid.labelOpacity} fontSize={weightedMedianStripGrid.fontSize} textAnchor="middle">{weightedMedianStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {entropyStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={entropyStripGrid.pillX} y={entropyStripGrid.pillY} width={entropyStripGrid.pillW} height={entropyStripGrid.pillH} rx={entropyStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={entropyStripGrid.bgOpacity} />
              <SvgText x={entropyStripGrid.textX} y={entropyStripGrid.textY} fill={style.textColor} fillOpacity={entropyStripGrid.labelOpacity} fontSize={entropyStripGrid.fontSize} textAnchor="middle">{entropyStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {hooverStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={hooverStripGrid.pillX} y={hooverStripGrid.pillY} width={hooverStripGrid.pillW} height={hooverStripGrid.pillH} rx={hooverStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={hooverStripGrid.bgOpacity} />
              <SvgText x={hooverStripGrid.textX} y={hooverStripGrid.textY} fill={style.textColor} fillOpacity={hooverStripGrid.labelOpacity} fontSize={hooverStripGrid.fontSize} textAnchor="middle">{hooverStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {palmaStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={palmaStripGrid.pillX} y={palmaStripGrid.pillY} width={palmaStripGrid.pillW} height={palmaStripGrid.pillH} rx={palmaStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={palmaStripGrid.bgOpacity} />
              <SvgText x={palmaStripGrid.textX} y={palmaStripGrid.textY} fill={style.textColor} fillOpacity={palmaStripGrid.labelOpacity} fontSize={palmaStripGrid.fontSize} textAnchor="middle">{palmaStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {bonferroniStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={bonferroniStripGrid.pillX} y={bonferroniStripGrid.pillY} width={bonferroniStripGrid.pillW} height={bonferroniStripGrid.pillH} rx={bonferroniStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={bonferroniStripGrid.bgOpacity} />
              <SvgText x={bonferroniStripGrid.textX} y={bonferroniStripGrid.textY} fill={style.textColor} fillOpacity={bonferroniStripGrid.labelOpacity} fontSize={bonferroniStripGrid.fontSize} textAnchor="middle">{bonferroniStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {meanLogDeviationStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={meanLogDeviationStripGrid.pillX} y={meanLogDeviationStripGrid.pillY} width={meanLogDeviationStripGrid.pillW} height={meanLogDeviationStripGrid.pillH} rx={meanLogDeviationStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={meanLogDeviationStripGrid.bgOpacity} />
              <SvgText x={meanLogDeviationStripGrid.textX} y={meanLogDeviationStripGrid.textY} fill={style.textColor} fillOpacity={meanLogDeviationStripGrid.labelOpacity} fontSize={meanLogDeviationStripGrid.fontSize} textAnchor="middle">{meanLogDeviationStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {lSkewnessStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={lSkewnessStripGrid.pillX} y={lSkewnessStripGrid.pillY} width={lSkewnessStripGrid.pillW} height={lSkewnessStripGrid.pillH} rx={lSkewnessStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={lSkewnessStripGrid.bgOpacity} />
              <SvgText x={lSkewnessStripGrid.textX} y={lSkewnessStripGrid.textY} fill={style.textColor} fillOpacity={lSkewnessStripGrid.labelOpacity} fontSize={lSkewnessStripGrid.fontSize} textAnchor="middle">{lSkewnessStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {lKurtosisStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={lKurtosisStripGrid.pillX} y={lKurtosisStripGrid.pillY} width={lKurtosisStripGrid.pillW} height={lKurtosisStripGrid.pillH} rx={lKurtosisStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={lKurtosisStripGrid.bgOpacity} />
              <SvgText x={lKurtosisStripGrid.textX} y={lKurtosisStripGrid.textY} fill={style.textColor} fillOpacity={lKurtosisStripGrid.labelOpacity} fontSize={lKurtosisStripGrid.fontSize} textAnchor="middle">{lKurtosisStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {lCvStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={lCvStripGrid.pillX} y={lCvStripGrid.pillY} width={lCvStripGrid.pillW} height={lCvStripGrid.pillH} rx={lCvStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={lCvStripGrid.bgOpacity} />
              <SvgText x={lCvStripGrid.textX} y={lCvStripGrid.textY} fill={style.textColor} fillOpacity={lCvStripGrid.labelOpacity} fontSize={lCvStripGrid.fontSize} textAnchor="middle">{lCvStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {mcLooneStripGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={layoutW} height={mapHeightPx}>
              <Rect x={mcLooneStripGrid.pillX} y={mcLooneStripGrid.pillY} width={mcLooneStripGrid.pillW} height={mcLooneStripGrid.pillH} rx={mcLooneStripGrid.pillRx} fill={lengthPillBg(style.textColor)} fillOpacity={mcLooneStripGrid.bgOpacity} />
              <SvgText x={mcLooneStripGrid.textX} y={mcLooneStripGrid.textY} fill={style.textColor} fillOpacity={mcLooneStripGrid.labelOpacity} fontSize={mcLooneStripGrid.fontSize} textAnchor="middle">{mcLooneStripGrid.label}</SvgText>
            </Svg>
          </View>
        ) : null}
        {/* 方位罗盘 (compass.js): same layout as the SVG export;
            ring + eight ticks + labels + filled north arrow. */}
        {compassGrid ? (
          <>
            <Circle cx={compassGrid.cx} cy={compassGrid.cy} r={compassGrid.radius} fill="none"
              stroke={style.textColor} strokeWidth={compassGrid.strokeWidth}
              strokeOpacity={compassGrid.ringOpacity} />
            {compassGrid.points.map((p) => (
              <React.Fragment key={`cp${p.id}`}>
                <Line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2}
                  stroke={style.textColor} strokeWidth={compassGrid.strokeWidth}
                  strokeOpacity={compassGrid.tickOpacity} />
                <SvgText x={p.labelX} y={p.labelY} fill={style.textColor} fillOpacity={compassGrid.labelOpacity}
                  fontSize={p.labelFontSize} textAnchor="middle">{p.label}</SvgText>
              </React.Fragment>
            ))}
            <Polygon points={compassGrid.northArrow.pointsStr} fill={style.textColor} fillOpacity="0.95" />
          </>
        ) : null}
        {/* P1 坡度着色层：只在开关打开时画，盖在原线稿之上（略粗 0.6px，
            保证彩色盖住底线），minor / coast / 等高线本身不动，所以与
            6 套风格不冲突；关掉即恢复原线稿。PNG 导出直接抓预览，自动带上。 */}
        {slopeOn && slopePolylines.map((l, i) => (
          <Polyline key={`s${i}`} points={l.points} fill="none" stroke={l.color}
            strokeWidth={lineWidthFor(style, l.kind, false) + 0.6}
            strokeOpacity={gradedSlope?.muted ? 0.5 : 0.95}
            strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {/* P1 坡度图例：画在底部渐隐条上沿（y = mapHeightPx + 18），右对齐；
            署名在 +34 左侧，不重叠。平原弱化时只写一行字，不画色块。 */}
        {slopeOn && gradedSlope?.hasContours && slopeLegendRow.items.length ? (
          gradedSlope.muted ? (
            <SvgText x={layoutW - 10} y={mapHeightPx + 18} fill={style.textColor} fillOpacity="0.85" fontSize="9" textAnchor="end">
              {slopeLegendLine(gradedSlope)}
            </SvgText>
          ) : (
            (() => {
              let x = layoutW - 10 - slopeLegendRow.total;
              return slopeLegendRow.items.map((it, i) => {
                const el = (
                  <React.Fragment key={`sl${i}`}>
                    <Rect x={x} y={mapHeightPx + 10} width="8" height="8" fill={it.color} />
                    <SvgText x={x + 11} y={mapHeightPx + 18} fill={style.textColor} fillOpacity="0.85" fontSize="9">{it.label}</SvgText>
                  </React.Fragment>
                );
                x += slopeLegendRow.widths[i] + 10;
                return el;
              });
            })()
          )
        ) : null}
        {(preset.waters || []).map((w, i) => {
          const pos = nudgeLabelBelowTitle(w.relX * layoutW, w.relY * mapHeightPx + mapOffsetY, w.label, labelZones);
          return (
            <SvgText key={`w${i}`} x={pos.x} y={pos.y} fill={style.textColor} fillOpacity="0.8"
              fontSize="12" fontStyle="italic" textAnchor="middle">{w.label}</SvgText>
          );
        })}
        {preset.peak ? (
          (() => {
            const pos = nudgeLabelBelowTitle(preset.peak.relX * layoutW, preset.peak.relY * mapHeightPx + mapOffsetY, preset.peak.label, labelZones);
            return (
              <SvgText x={pos.x} y={pos.y} fill={style.textColor}
                fontSize="12" textAnchor="middle">{preset.peak.label}</SvgText>
            );
          })()
        ) : null}
        {/* Route track: same routeLayout + camera shift as the
            SVG/HTML/PDF export; PNG captures this preview. A single
            hand point shows as a dot until the second point lands. */}
        {(() => {
          const rl = routeLayout(route, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY, bbox });
          if (rl) {
            return (
              <>
                <Polyline points={rl.pointsStr} fill="none" stroke={rl.color}
                  strokeWidth={rl.width} strokeOpacity="0.95" strokeLinejoin="round" strokeLinecap="round" />
                <Circle cx={rl.start.x} cy={rl.start.y} r="4" fill="#00C853" stroke="#FFFFFF" strokeWidth="1.5" />
                <Circle cx={rl.end.x} cy={rl.end.y} r="4" fill={rl.color} stroke="#FFFFFF" strokeWidth="1.5" />
              </>
            );
          }
          if (route?.source === 'hand' && route.points?.length === 1) {
            const p = route.points[0];
            return <Circle cx={p.relX * layoutW} cy={p.relY * mapHeightPx + mapOffsetY} r="4" fill="#00C853" stroke="#FFFFFF" strokeWidth="1.5" />;
          }
          return null;
        })()}
        <Circle cx={pinPx.x} cy={pinPx.y} r="7" fill="#FF2D2D" stroke="#FFFFFF" strokeWidth="2" />
        {pinLabel.lines.map((l, i) => (
          <SvgText key={i} x={l.x} y={l.y} fill={style.textColor} fontSize={l.fontSize} fontWeight="bold" textAnchor={l.anchor}>
            {l.text}
          </SvgText>
        ))}
        {/* Custom annotations: same annotationLayout + camera shift as
            the SVG/HTML/PDF export; PNG captures this preview. */}
        {annotationLayout(annotations, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY }).map((a) => (
          <React.Fragment key={a.id}>
            <Circle cx={a.x} cy={a.y} r="5" fill={ANNOTATION_DOT_COLOR} stroke="#FFFFFF" strokeWidth="1.5" />
            <SvgText x={a.labelX} y={a.labelY} fill={style.textColor} fontSize="12" fontWeight="bold" fontFamily="Georgia" textAnchor={a.anchor}>
              {a.title}
            </SvgText>
          </React.Fragment>
        ))}
        <SvgText x="10" y={mapHeightPx + 34} fill={style.textColor} fillOpacity="0.7" fontSize="9">
          {MAP_PHOTO_ATTRIBUTION}
        </SvgText>
      </Svg>
      {titleStyle === 'magazine' && magVariant === 'vertical' ? (
        <>
          <View style={s.titleBlockMagVert} pointerEvents="none">
            <Text style={[s.cityEnMagVert, { color: style.textColor, textShadowColor: subShadowColor, fontSize: verticalTitleMetrics(cityEn).fontSize, lineHeight: verticalTitleMetrics(cityEn).lineHeight }, titleFontStyle]}>
              {verticalTitleMetrics(cityEn).letters.join('\n')}
            </Text>
          </View>
          <View style={s.titleBlockMagVertSub} pointerEvents="none">
            <Text style={[s.citySubMagMin, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
            <Text style={[s.cityCoordMagMin, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{pinCoords}</Text>
          </View>
        </>
      ) : titleStyle === 'magazine' && magVariant === 'stamp' ? (
        <View style={[s.magStamp, { borderColor: style.textColor }]} pointerEvents="none">
          <View style={[s.magStampInner, { borderColor: style.textColor }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.magStampCity, { color: style.textColor, fontSize: stampCityFontSize(cityEn) }, titleFontStyle]}>{cityEn}</Text>
            <View style={[s.magStampRule, { backgroundColor: style.textColor }]} />
            <Text style={[s.magStampDate, { color: style.textColor }, titleSubFontStyle]}>{posterData.date || new Date().toISOString().slice(0, 10)}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.magStampCoord, { color: style.textColor }, titleSubFontStyle]}>{pinCoords}</Text>
          </View>
        </View>
      ) : titleStyle === 'magazine' ? (
        <View style={titlePos === 'center' ? s.titleBlockMagCenter : s.titleBlockMagRight} pointerEvents="none">
          <Text style={[magVariant === 'minimal' ? s.cityEnMagMin : s.cityEnMag, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[magVariant === 'minimal' ? s.citySubMagMin : s.citySubMag, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
          <Text style={[magVariant === 'minimal' ? s.cityCoordMagMin : s.cityCoordMag, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{pinCoords}</Text>
          <View style={[magVariant === 'minimal' ? s.ruleMagMin : s.ruleMag, { backgroundColor: style.textColor }]} />
        </View>
      ) : titleStyle === 'data' && dataVariant === 'grid' ? (
        <View style={s.titleBlockData} pointerEvents="none">
          <Text style={[s.cityEnData, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[s.citySubData, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
          <View style={[s.dataGrid, { width: dataGridMetrics(dataCells(posterData), layoutW).width }]}>
            {dataCells(posterData).map((c) => (
              <View key={c.key} style={[s.dataCell, { width: dataGridMetrics(dataCells(posterData), layoutW).cellW }]}>
                <Text style={[s.dataCellLabel, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{c.label}</Text>
                <Text style={[s.dataCellValue, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{c.value}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : titleStyle === 'data' && dataVariant === 'big' ? (
        <View style={s.titleBlockData} pointerEvents="none">
          <Text style={[s.cityEnData, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[s.citySubData, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
          {dataHero(posterData).hero ? (
            <>
              <Text style={[s.dataHeroLabel, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{dataHero(posterData).hero.label}</Text>
              <Text style={[s.dataHero, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{dataHero(posterData).hero.value}</Text>
            </>
          ) : null}
          {wrapTextLines(dataHero(posterData).restLine, 40).map((rl, i) => <Text key={i} style={[s.dataLine, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{rl}</Text>)}
          {convLine && dataHero(posterData).hero ? <Text style={[s.convLine, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{convLine}</Text> : null}
        </View>
      ) : titleStyle === 'data' ? (
        <View style={dataVariant === 'right' ? s.titleBlockDataRight : s.titleBlockData} pointerEvents="none">
          <Text style={[s.cityEnData, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[s.citySubData, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
          {posterDataLines(posterData).map((dl, i) => <Text key={i} style={[s.dataLine, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{dl}</Text>)}
          {convLine ? <Text style={[s.convLine, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{convLine}</Text> : null}
        </View>
      ) : classicVariant === 'coord' ? (
        <View style={s.titleBlock} pointerEvents="none">
          <Text style={[s.cityEn, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[s.citySub, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
          <Text style={[s.cityCoordClassic, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{pinCoords}</Text>
          <View style={[s.ruleClassic, { backgroundColor: style.textColor }]} />
        </View>
      ) : (
        <View style={classicVariant === 'right' ? s.titleBlockClassicRight : classicVariant === 'center' ? s.titleBlockClassicCenter : s.titleBlock} pointerEvents="none">
          <Text style={[s.cityEn, { color: style.textColor, textShadowColor: subShadowColor }, titleFontStyle]}>{cityEn}</Text>
          <Text style={[s.citySub, { color: style.textColor, textShadowColor: subShadowColor }, titleSubFontStyle]}>{subtitle}</Text>
        </View>
      )}
      {titleStyle === 'magazine' || titleStyle === 'data' || classicVariant !== 'classic' ? <View style={[s.mapFrame, { borderColor: style.textColor, opacity: 0.7 }]} pointerEvents="none" /> : null}
      {scaleLayout ? (
        <View style={s.scaleBar} pointerEvents="none">
          <View style={{ position: 'absolute', left: scaleLayout.x, top: scaleLayout.barY - scaleLayout.barH / 2, width: scaleLayout.halfPx, height: scaleLayout.barH, backgroundColor: style.textColor }} />
          <View style={{ position: 'absolute', left: scaleLayout.x + scaleLayout.halfPx, top: scaleLayout.barY - scaleLayout.barH / 2, width: scaleLayout.half2Px, height: scaleLayout.barH, backgroundColor: style.textColor, opacity: 0.35 }} />
          <Text style={{ position: 'absolute', left: scaleLayout.x, top: scaleLayout.labelY - scaleLayout.fontSize, fontSize: scaleLayout.fontSize, color: style.textColor }}>{scaleLayout.label}</Text>
          <Text style={{ position: 'absolute', left: scaleLayout.north.x - 8, top: scaleLayout.north.tipY - 2, width: 16, textAlign: 'center', fontSize: scaleLayout.fontSize + 2, color: style.textColor }}>↑</Text>
          <Text style={{ position: 'absolute', left: scaleLayout.north.x - 8, top: scaleLayout.north.labelY - scaleLayout.fontSize, width: 16, textAlign: 'center', fontSize: scaleLayout.fontSize, color: style.textColor }}>N</Text>
        </View>
      ) : null}
    </>
  );

  const mapSourceLabel = mapSource === 'preset' ? '离线预设包' : mapSource === 'cache' ? '本地缓存（离线）' : '刚下载已缓存';

  return (
    <SafeAreaView style={s.container}>
      <ScrollView>
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={s.back}>‹ 返回</Text>
          </TouchableOpacity>
          <Text style={s.title}>地图照片 · 试用</Text>
          <Text style={s.subtitle}>本地线稿，不联网、不拼瓦片、不注册</Text>
        </View>

        {/* Preview */}
        <View
          ref={previewRef}
          collapsable={false}
          style={[s.preview, { height: totalHeight }]}
          onLayout={(e) => setLayoutW(Math.round(e.nativeEvent.layout.width))}
        >
          {collageLayout !== 'single' && collagePhotos.length ? (
            <View style={[s.photo, { height: bgMode === 'full' ? totalHeight : totalHeight - mapHeightPx + 48, backgroundColor: '#fff' }]}>
              {collageCells(collageLayout, layoutW, bgMode === 'full' ? totalHeight : totalHeight - mapHeightPx + 48).map((cell, i) => (
                collagePhotos[i] ? (
                  <Image
                    key={`${collagePhotos[i].uri}-${i}`}
                    source={{ uri: collagePhotos[i].uri }}
                    style={{ position: 'absolute', left: cell.x, top: cell.y, width: cell.w, height: cell.h }}
                    resizeMode="cover"
                  />
                ) : (
                  <View key={`empty-${i}`} style={{ position: 'absolute', left: cell.x, top: cell.y, width: cell.w, height: cell.h, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={s.photoPlaceholderText}>还差照片</Text>
                  </View>
                )
              ))}
            </View>
          ) : photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={[s.photo, { height: bgMode === 'full' ? totalHeight : totalHeight - mapHeightPx + 48 }]}
              resizeMode="cover"
              onLoad={() => { photoLoadedRef.current = { uri: photoUri, ok: true }; }}
              onError={() => { photoLoadedRef.current = { uri: photoUri, ok: false }; }}
            />
          ) : (
            <View style={[s.photoPlaceholder, { height: bgMode === 'full' ? totalHeight : totalHeight - mapHeightPx + 48 }]}>
              <Text style={s.photoPlaceholderText}>{bgMode === 'full' ? '先点“导入照片生成”选一张照片' : '先选一张照片（下面点“选照片”）'}</Text>
            </View>
          )}
          {bgMode === 'full' ? (
            <View
              style={[s.overlayWrap, { left: ovPos.cx - layoutW / 2, top: ovPos.cy - overlayH / 2, width: layoutW, height: overlayH, opacity: overlay.opacity }]}
              {...overlayPanResponder.panHandlers}
            >
              <View style={{ width: layoutW, height: overlayH, transform: [{ scale: overlay.scale }] }}>
                {mapLayer}
              </View>
            </View>
          ) : (
            <View style={[s.mapArea, { height: overlayH }]} {...mapResponder}>
              {mapLayer}
            </View>
          )}
          {/* Frame / margin overlay (frame.js): same frameGeometry the
              SVG/HTML/PDF export draws; PNG captures this preview. */}
          {(() => {
            const fg = frameGeometry(frameStyle, layoutW, totalHeight);
            return (
              <>
                {fg.bands.map((b, i) => (
                  <View key={`fb${i}`} pointerEvents="none" style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, backgroundColor: b.color, opacity: b.opacity }} />
                ))}
                {fg.lines.map((l, i) => (
                  <View key={`fl${i}`} pointerEvents="none" style={{ position: 'absolute', left: l.x, top: l.y, width: l.w, height: l.h, borderWidth: l.strokeWidth, borderColor: l.color, opacity: l.opacity }} />
                ))}
              </>
            );
          })()}
          {/* Signature watermark (watermark.js): same watermarkLayout the
              SVG/HTML/PDF export draws; PNG captures this preview. */}
          {(() => {
            const wm = watermarkLayout({ watermarkText, watermarkPos, watermarkTone }, layoutW, totalHeight);
            if (!wm) return null;
            return (
              <Text pointerEvents="none" style={{ position: 'absolute', ...(wm.anchor === 'start' ? { left: wm.pad } : { right: wm.pad }), ...(wm.pos.startsWith('top') ? { top: wm.pad } : { bottom: wm.pad }), color: wm.color, opacity: wm.opacity, fontSize: wm.fontSize, letterSpacing: wm.letterSpacing, fontFamily: 'Georgia', textShadowColor: wm.halo, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }}>{wm.text}</Text>
            );
          })()}
        </View>
        <Text style={s.belowHint}>{bgMode === 'full'
          ? `拖动地图叠加层可移动位置 · 大小与透明度在下面调 · 红点用微调按钮或系统地图移动 · 地图：${mapSourceLabel}`
          : drawingRoute
            ? '正在手绘路线：点按或拖动地图加点（不会移动红点），点下面「结束手绘」完成'
            : placingAnnotation
              ? `正在放置标注「${annotationTitle.trim() || '未命名'}」：点一下地图放下（这一下不会移动红点）`
              : `点按 / 拖动地图可移动红点 · 地图：${mapSourceLabel}${pinInsideMap ? '' : ' · 红点已超出当前地图范围，点下面“下载此地地图”'}`}</Text>

        {/* Controls */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>0 · 导入照片生成（照片作全幅背景，地图叠在上面）</Text>
          <View style={s.row}>
            <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={() => pickPhoto({ fullBg: true })}><Text style={s.btnText}>导入照片生成</Text></TouchableOpacity>
            <TouchableOpacity style={[s.chip, bgMode === 'split' && s.chipOn]} onPress={() => setBgMode('split')}>
              <Text style={[s.chipText, bgMode === 'split' && s.chipTextOn]}>经典上下拼贴</Text>
            </TouchableOpacity>
            {bgMode === 'full' ? (
              <TouchableOpacity style={[s.chip, s.chipOn]} onPress={() => setBgMode('full')}>
                <Text style={[s.chipText, s.chipTextOn]}>全幅背景 ✓</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={s.miniText}>点“导入照片生成”选一张照片：照片铺满整幅作背景，地图线稿叠在上面，可拖动、缩放、调透明度。全程本地处理，不上传、不挂网络数据库；导入的照片只存 App 本地，地图缓存仍只留当前一张，离开页面或导出后清。</Text>
          {bgMode === 'full' ? (
            <>
              <Text style={s.sectionTitle}>叠加层（也可直接拖动预览里的地图）</Text>
              <View style={s.row}>
                <TouchableOpacity style={s.chip} onPress={() => setOverlay((o) => ({ ...o, scale: Math.max(0.4, Math.round((o.scale - 0.1) * 10) / 10) }))}>
                  <Text style={s.chipText}>叠加层 −</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.chip} onPress={() => setOverlay((o) => ({ ...o, scale: Math.min(1.5, Math.round((o.scale + 0.1) * 10) / 10) }))}>
                  <Text style={s.chipText}>叠加层 ＋</Text>
                </TouchableOpacity>
                <Text style={s.miniText}>{Math.round(overlay.scale * 100)}%</Text>
                <TouchableOpacity style={s.chip} onPress={() => setOverlay((o) => ({ ...o, opacity: Math.max(0.3, Math.round((o.opacity - 0.1) * 10) / 10) }))}>
                  <Text style={s.chipText}>透明度 −</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.chip} onPress={() => setOverlay((o) => ({ ...o, opacity: Math.min(1, Math.round((o.opacity + 0.1) * 10) / 10) }))}>
                  <Text style={s.chipText}>透明度 ＋</Text>
                </TouchableOpacity>
                <Text style={s.miniText}>{Math.round(overlay.opacity * 100)}%</Text>
                <TouchableOpacity style={s.chip} onPress={() => setOverlay(defaultOverlay())}>
                  <Text style={s.chipText}>复位叠加层</Text>
                </TouchableOpacity>
              </View>
              <Text style={s.miniText}>线稿风格（网格线稿 / 地形等高线）默认透明底，照片直接透出；填色底图（蓝图 / 极简黑白 / 夜光 / 复古纸质）在下面“风格”里选，选了就是一块实底地图卡片叠在照片上。全幅模式下红点用下面微调按钮或系统地图移动（拖动改的是叠加层位置，不是红点）。</Text>
            </>
          ) : null}
          <Text style={s.sectionTitle}>1 · 照片与预设</Text>
          <View style={s.row}>
            <TouchableOpacity style={s.btn} onPress={pickPhoto}><Text style={s.btnText}>选照片</Text></TouchableOpacity>
            <Text style={s.miniText}>离线预设 {presetSections.total} 城{presetQuery ? ` · 找到 ${presetSections.shown} 城` : ''}{presetSections.favoriteCount ? ` · 收藏 ${presetSections.favoriteCount} 城置顶` : ''}，点 ☆ 收藏</Text>
          </View>
          <View style={s.row}>
            <TextInput
              style={[s.input, s.flex, s.searchInput]}
              value={presetQuery}
              onChangeText={setPresetQuery}
              placeholder="搜预设：中文 / English / 国家 / 洲，如 巴黎、新西兰、europe"
              placeholderTextColor="#777"
              autoCorrect={false}
              returnKeyType="search"
            />
            {presetQuery ? (
              <TouchableOpacity style={s.chip} onPress={() => setPresetQuery('')}>
                <Text style={s.chipText}>清空</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={s.row}>
            {presetSections.sections.map((g) => (
              <View key={g.key} style={s.groupRow}>
                <Text style={s.groupLabel}>{g.label} {g.count}</Text>
                {g.items.map((p) => (
                  <View key={p.id} style={s.presetChipWrap}>
                    <TouchableOpacity style={[s.chip, presetId === p.id && s.chipOn]} onPress={() => applyPreset(p.id)}>
                      <Text style={[s.chipText, presetId === p.id && s.chipTextOn]}>{p.cityCn}·{p.short || ''}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={s.starBtn}
                      onPress={() => togglePresetFavorite(p.id)}
                      accessibilityLabel={favoriteIds.includes(p.id) ? `取消收藏${p.cityCn}` : `收藏${p.cityCn}`}
                    >
                      <Text style={[s.starText, favoriteIds.includes(p.id) && s.starTextOn]}>{favoriteIds.includes(p.id) ? '★' : '☆'}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ))}
            {presetSections.shown === 0 ? (
              <Text style={s.miniText}>没有匹配「{presetQuery}」的离线预设（共 {presetSections.total} 城）。换个关键词，或在下方地图上选点下载当地地图。</Text>
            ) : null}
          </View>
          <Text style={s.sectionTitle}>2 · 比例与地图高度</Text>
          <View style={s.row}>
            {RATIOS.map((r) => (
              <TouchableOpacity key={r.id} style={[s.chip, ratioId === r.id && s.chipOn]} onPress={() => { setRatioId(r.id); setMapHeightPct(r.mapPct); }}>
                <Text style={[s.chipText, ratioId === r.id && s.chipTextOn]}>{r.label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={s.chip} onPress={() => setMapHeightPct(Math.max(25, mapHeightPct - 5))}>
              <Text style={s.chipText}>地图 −</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={() => setMapHeightPct(Math.min(55, mapHeightPct + 5))}>
              <Text style={s.chipText}>地图 ＋</Text>
            </TouchableOpacity>
            <Text style={s.miniText}>{mapHeightPct}%</Text>
          </View>
          <View style={s.row}>
            <TouchableOpacity style={s.chip} onPress={cropPhotoToRatio}>
              <Text style={s.chipText}>按 {ratioId} 裁剪照片（居中）</Text>
            </TouchableOpacity>
            <Text style={s.miniText}>只裁照片，不动地图</Text>
          </View>
          <Text style={s.sectionTitle}>3 · 风格（同一份线稿，秒切）</Text>
          <View style={s.row}>
            {MAP_PHOTO_STYLES.map((st) => (
              <TouchableOpacity key={st.id} style={[s.chip, styleId === st.id && s.chipOn]} onPress={() => setStyleId(st.id)}>
                <Text style={[s.chipText, styleId === st.id && s.chipTextOn]}>{st.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row}>
            <Text style={s.groupLabel}>配色主题</Text>
            {MAP_COLOR_THEMES.map((t) => (
              <TouchableOpacity key={t.id} style={[s.chip, colorTheme === t.id && s.chipOn]} onPress={() => setColorTheme(normalizeColorTheme(t.id))}>
                <Text style={[s.chipText, colorTheme === t.id && s.chipTextOn]}>{t.swatch.map((c, i) => (<Text key={i} style={{ color: c }}>■</Text>))} {t.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>配色主题（当前：{colorThemeSummary({ colorTheme })}）只换地图底色、线条与文字颜色，不改变线宽疏密、等高线，也不改变标题版式与字体；网格线稿 / 地形等高线保持透明底、照片天空透出，只换线条颜色。预览即效果，导出 PNG / PDF / SVG 与预览一致。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>边框留白</Text>
            {FRAME_OPTIONS.map((f) => (
              <TouchableOpacity key={f.id} style={[s.chip, frameStyle === f.id && s.chipOn]} onPress={() => setFrameStyle(normalizeFrame(f.id))}>
                <Text style={[s.chipText, frameStyle === f.id && s.chipTextOn]}>{f.swatch.map((c, i) => (<Text key={i} style={{ color: c }}>■</Text>))} {f.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>边框留白（当前：{frameSummary({ frameStyle })}）在整幅画面边缘加细线或留白带：细白线 / 细黑线 / 双白线是内缩描边，白色 / 黑色留白是四边实色带，拍立得底边留白更宽。留白带是盖在画面上的，会盖住画面最外一圈（不缩小重排照片与地图），选之前先看预览边缘有没有重要内容。预览即效果，导出 PNG / PDF 一起进图；独立 SVG 只有地图画布，边框围在地图区，几何同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>署名水印</Text>
            <TextInput style={[s.input, s.flex]} value={watermarkText} onChangeText={setWatermarkText} placeholder="署名，如 Tao Li · 2026（留空不显示）" maxLength={MAX_WATERMARK_CHARS} />
          </View>
          <View style={s.row}>
            {WATERMARK_POSITIONS.map((p) => (
              <TouchableOpacity key={p.id} style={[s.chip, watermarkPos === p.id && s.chipOn]} onPress={() => setWatermarkPos(normalizeWatermarkPos(p.id))}>
                <Text style={[s.chipText, watermarkPos === p.id && s.chipTextOn]}>{p.labelCn}</Text>
              </TouchableOpacity>
            ))}
            {WATERMARK_TONES.map((t) => (
              <TouchableOpacity key={t.id} style={[s.chip, watermarkTone === t.id && s.chipOn]} onPress={() => setWatermarkTone(normalizeWatermarkTone(t.id))}>
                <Text style={[s.chipText, watermarkTone === t.id && s.chipTextOn]}>{t.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>署名水印（当前：{watermarkSummary({ watermarkText, watermarkPos, watermarkTone })}）在画面一角加一行自己打的署名，分享出去能看出是谁做的。说清楚：这是明着印在图上的文字，不是隐藏防伪水印，别人裁掉边角就没了；文字盖在画面上、不缩小重排照片与地图，太长会自动缩小成一行（最多 {MAX_WATERMARK_CHARS} 字）。留空就完全不显示。预览即效果，导出 PNG / PDF 一起进图；独立 SVG 只有地图画布，署名落在地图区同一角，几何同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>比例尺</Text>
            {SCALE_BAR_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, scaleBar === o.id && s.chipOn]} onPress={() => setScaleBar(normalizeScaleBar(o.id))}>
                <Text style={[s.chipText, scaleBar === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>比例尺与指北针（当前：{scaleBarSummary({ scaleBar })}）在地图左下角标出距离（按地图跨度与纬度换算、取 1 / 2 / 5 / 10 / 20 km 整数档），旁边 N 箭头指北（本图北向朝上）。说清楚：这是海报上的距离提示、不是测绘量测，离中心纬度越远比例越有偏差；地图范围还没定下来时不显示，不编造。预览、PNG、PDF、独立 SVG 同一份几何，隐藏就四处都不画。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>经纬网格</Text>
            {GRATICULE_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, graticule === o.id && s.chipOn]} onPress={() => setGraticule(normalizeGraticule(o.id))}>
                <Text style={[s.chipText, graticule === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>经纬网格（当前：{graticuleSummary({ graticule })}）在地图上叠一层坐标网格：竖线是整数经度、横线是整数纬度，边缘标 106.5°E / 29.5°N 这样的坐标，间隔按地图跨度自动取 0.01°–5° 的整数档。默认隐藏，不改变现有画面。说清楚：这是海报上的坐标提示、不是测绘网格，坐标只跟地图范围一样准；范围里没有整数经纬线时不显示，不编造。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>距离圈</Text>
            {RANGE_RINGS_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, rangeRings === o.id && s.chipOn]} onPress={() => setRangeRings(normalizeRangeRings(o.id))}>
                <Text style={[s.chipText, rangeRings === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>距离圈（当前：{rangeRingsSummary({ rangeRings })}）以红点为圆心画三圈等距虚线，间隔按地图跨度自动取 0.5–50 km 整数档、圈顶标距离，一眼看出离红点多远。默认隐藏，不改变现有画面。说清楚：这是海报上的距离提示、不是测绘量距，横竖比例被画幅拉伸时圈会是椭圆（那是这张画布上的真实形状），离中心纬度越远越有偏差；圈顶标签落到画外时只藏标签不挪位置。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>方位罗盘</Text>
            {COMPASS_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, compass === o.id && s.chipOn]} onPress={() => setCompass(normalizeCompass(o.id))}>
                <Text style={[s.chipText, compass === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>方位罗盘（当前：{compassSummary({ compass })}）在地图右上角画一个八方位罗盘：N / E / S / W 主方位加 NE / SE / SW / NW，北向是实心箭头。默认隐藏，不改变现有画面。说清楚：这张地图本来就是北向朝上，罗盘只是读图时认方向的参照，不是实测朝向，也不含磁偏角；它在右上角，可能和右侧标题重叠，介意就关掉。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>中心十字</Text>
            {CROSSHAIR_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, crosshair === o.id && s.chipOn]} onPress={() => setCrosshair(normalizeCrosshair(o.id))}>
                <Text style={[s.chipText, crosshair === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>中心十字（当前：{crosshairSummary({ crosshair })}）在地图正中心画虚线十字加小圆环，旁边标中心坐标。默认隐藏，不改变现有画面。说清楚：标的是这张地图范围正中心的坐标、不是拍照位置（拍照位置看红点），只跟地图范围一样准、不是测绘点位。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>四角坐标</Text>
            {CORNER_COORDS_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, cornerCoords === o.id && s.chipOn]} onPress={() => setCornerCoords(normalizeCornerCoords(o.id))}>
                <Text style={[s.chipText, cornerCoords === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>四角坐标（当前：{cornerCoordsSummary({ cornerCoords })}）在地图四个角标出这张图覆盖范围的经纬度，带小角标，一眼知道海报画的是哪一片。默认隐藏，不改变现有画面。说清楚：标的是地图范围四角的坐标、不是拍照位置（拍照位置看红点），只跟地图范围一样准、不是测绘点位；画布太小时整组不画，不截断文字。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>图幅范围</Text>
            {EXTENT_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, extentStrip === o.id && s.chipOn]} onPress={() => setExtentStrip(normalizeExtentStrip(o.id))}>
                <Text style={[s.chipText, extentStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>图幅范围（当前：{extentStripSummary({ extentStrip })}）在地图底部居中标出这张图覆盖的地面大小：宽 × 高公里数和约面积。默认隐藏，不改变现有画面。说清楚：按经纬度跨度估算的近似值（经度按中心纬度修正），真实地面不是矩形、墨卡托投影随纬度拉伸，只作读图参照、不是测绘量测；画布太窄时整条不画，不截断文字。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>红点坐标</Text>
            {PIN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, pinStrip === o.id && s.chipOn]} onPress={() => setPinStrip(normalizePinStrip(o.id))}>
                <Text style={[s.chipText, pinStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>红点坐标（当前：{pinStripSummary({ pinStrip })}）在地图顶部居中标出红点（拍照位置）的经纬度、距图幅中心的距离和方位，如「红点 29.6500°N 106.6500°E · 距中心 13.5 km · 东北」。默认隐藏，不改变现有画面。说清楚：距离是球面近似（红点到图幅正中心），方位按八方位取整，只作读图参照、不是测绘量测；红点落在地图范围外或画布太窄时整条不画，不截断文字。预览、PNG、PDF、独立 SVG 同一份几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线条图例</Text>
            {LEGEND_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, legendStrip === o.id && s.chipOn]} onPress={() => setLegendStrip(normalizeLegendStrip(o.id))}>
                <Text style={[s.chipText, legendStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线条图例（当前：{legendStripSummary({ legendStrip })}）按当前实际绘制的折线段数统计主干道、次干道、海岸线、等高线和其他；数的是线段条数，不是道路条数或长度。OSM 路在路口会断段，简化后条数只作图面构成参照。默认隐藏，不改变现有画面；画布太窄或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 使用同一份折线和几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线条总长</Text>
            {LENGTH_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, lengthStrip === o.id && s.chipOn]} onPress={() => setLengthStrip(normalizeLengthStrip(o.id))}>
                <Text style={[s.chipText, lengthStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线条总长（当前：{lengthStripSummary({ lengthStrip })}）按当前实际绘制的简化折线反投影估算总长，并分列主干道、次干道、海岸线、等高线和其他；分项分别四舍五入后与总长可能相差 1。不是道路里程实测：几何简化会低估弯曲，图幅外或被裁剪部分不计，样式隐藏的线（如次干道关闭、非 topo 的等高线）不进统计，只作图面构成参照。默认隐藏，不改变现有画面；画布太小、bbox 无效、无有效长度或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>最长线条</Text>
            {LONGEST_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, longestStrip === o.id && s.chipOn]} onPress={() => setLongestStrip(normalizeLongestStrip(o.id))}>
                <Text style={[s.chipText, longestStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>最长线条（当前：{longestStripSummary({ longestStrip })}）从当前实际绘制的简化折线中选长度最长的一条，并标出近似长度与种类；并列取先出现的一条。不是道路里程实测：几何简化会低估弯曲，图幅外或被裁剪部分不计，样式隐藏的线不进统计，只作图面构成参照。默认隐藏，不改变现有画面；无可测长度、画布太小或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线条密度</Text>
            {DENSITY_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, densityStrip === o.id && s.chipOn]} onPress={() => setDensityStrip(normalizeDensityStrip(o.id))}>
                <Text style={[s.chipText, densityStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线条密度（当前：{densityStripSummary({ densityStrip })}）显示当前实际绘制的简化折线近似总长除以 bbox 球面近似面积，单位 km/km²。不是道路里程或真实路网密度：几何简化会低估弯曲，图幅外或被裁剪部分不计，样式隐藏的线不进统计；分母按 bbox 估算，真实地面不是矩形且墨卡托投影随纬度拉伸，因此只作图面疏密参照。默认隐藏，不改变现有画面；bbox/面积无效、无可测总长、画布太小或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>平均线长</Text>
            {AVERAGE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, averageStrip === o.id && s.chipOn]} onPress={() => setAverageStrip(normalizeAverageStrip(o.id))}>
                <Text style={[s.chipText, averageStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>平均线长（当前：{averageStripSummary({ averageStrip })}）为当前实际绘制的简化折线反投影近似总长除以可测折线条数。不是道路真实平均长度：几何简化会低估弯曲，图幅外或裁剪部分不计，样式隐藏的线不进统计；平均值受碎线条数影响，只作图面构成参照。默认隐藏；无有效长度、有效线条、有效 bbox、画布太小或标签放不下时整条不画、不截断。预览、PNG、PDF、独立 SVG 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>中位线长</Text>
            {MEDIAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, medianStrip === o.id && s.chipOn]} onPress={() => setMedianStrip(normalizeMedianStrip(o.id))}>
                <Text style={[s.chipText, medianStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>中位线长（当前：{medianStripSummary({ medianStrip })}）按每条可测折线的近似长度排序，奇数取中间值、偶数取中间两值平均。它只作图面构成参照，不是真实道路中位长度；几何简化会低估弯曲，图幅外或裁剪部分不计，样式隐藏线不进统计；相较平均值较少受碎线条拉偏。默认隐藏；无有效长度、有效 bbox、画布太小或标签放不下时整条不画、不截断。预览与导出共用同一份折线、bbox 与几何。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长四分位</Text>
            {QUARTILE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, quartileStrip === o.id && s.chipOn]} onPress={() => setQuartileStrip(normalizeQuartileStrip(o.id))}>
                <Text style={[s.chipText, quartileStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长四分位（当前：{quartileStripSummary({ quartileStrip })}）按可测折线长度排序并用线性插值计算 Q1、中位和 Q3。基于简化折线反投影近似，几何简化会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照，不是真实道路四分位。默认隐藏；无可测线、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长标准差</Text>
            {STDDEV_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, stddevStrip === o.id && s.chipOn]} onPress={() => setStddevStrip(normalizeStddevStrip(o.id))}>
                <Text style={[s.chipText, stddevStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长标准差（当前：{stddevStripSummary({ stddevStrip })}）按可测折线逐条求长度，以总体方差（各长度与均值差平方的平均数，除以 N）开平方得到 σ；CV 为标准差除以均值，表示相对离散程度。几何简化会低估弯曲，图幅外不计，隐藏线不进统计；这些是当前画面折线的近似值，只作图面构成参照，不是真实道路标准差。默认隐藏；无可测线、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览与导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长极差</Text>
            {RANGE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, rangeStrip === o.id && s.chipOn]} onPress={() => setRangeStrip(normalizeRangeStrip(o.id))}>
                <Text style={[s.chipText, rangeStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长极差（当前：{rangeStripSummary({ rangeStrip })}）按当前可测折线计算最长减最短，并披露跳过点、不可测线与有效条数；未知或不可测长度不计为零。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照，不是真实道路极差。默认隐藏；无可测线、bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览与导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 P90</Text>
            {P90_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, p90Strip === o.id && s.chipOn]} onPress={() => setP90Strip(normalizeP90Strip(o.id))}>
                <Text style={[s.chipText, p90Strip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 P90（当前：{p90StripSummary({ p90Strip })}）按可测折线长度排序，以 type-7 线性插值计算第 90 百分位，并披露最小值、中位数、最大值供对账。未知或不可测长度不计为零。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；P90 只作图面构成参照，不是真实道路 P90。默认隐藏；无可测线、bbox 无效、画布小于 300×140、标签放不下或药丸超出画布时整条不画、不截断。预览与导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 P10</Text>
            {P10_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, p10Strip === o.id && s.chipOn]} onPress={() => setP10Strip(normalizeP10Strip(o.id))}>
                <Text style={[s.chipText, p10Strip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 P10（当前：{p10StripSummary({ p10Strip })}）按可测折线长度排序，以 type-7 线性插值计算第 10 百分位，并披露最短值、中位数、最长值及不可测条数供核对；无可测线时显示“无数据”。未知或不可测长度不计为零。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；P10 只作图面构成参照，不是真实道路 P10。默认隐藏；bbox 无效、画布小于 300×140、标签放不下或药丸超出画布时不绘制、不截断。预览与导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 IQR</Text>
            {IQR_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, iqrStrip === o.id && s.chipOn]} onPress={() => setIqrStrip(normalizeIqrStrip(o.id))}>
                <Text style={[s.chipText, iqrStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 IQR（当前：{iqrStripSummary({ iqrStrip })}）按 type-7 线性插值计算 Q1、Q3 与 Q3-Q1；未知或不可测长度不计为零，无可测线时显示“无数据”。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；IQR 只作图面构成参照，不是真实道路 IQR。默认隐藏；bbox 无效、画布小于 300×140、标签放不下或药丸超出画布时整条不画、不截断。预览导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 MAD</Text>
            {MAD_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, madStrip === o.id && s.chipOn]} onPress={() => setMadStrip(normalizeMadStrip(o.id))}>
                <Text style={[s.chipText, madStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 MAD（当前：{madStripSummary({ madStrip })}）按 type-7 0.5 分位计算中位数，再对各线长与中位数的绝对差取 type-7 中位数；未知或不可测长度不计为零，无可测线时显示“无数据”。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；MAD 只作图面构成参照，不是真实道路 MAD。默认隐藏；bbox 无效、画布小于 300×140 或整条标签放不下时不画、不截断。预览导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 10% 截尾平均</Text>
            {TRIMMED_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, trimmedMeanStrip === o.id && s.chipOn]} onPress={() => setTrimmedMeanStrip(normalizeTrimmedMeanStrip(o.id))}>
                <Text style={[s.chipText, trimmedMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 10% 截尾平均（当前：{trimmedMeanStripSummary({ trimmedMeanStrip })}）将可测线长排序后，每端各截去 floor(0.1×可测条数) 条，对保留线长取算术平均；可测条数少于 10 时截尾数为 0，结果等于普通平均。未知或不可测长度不计为零，单独披露不可测条数与跳过点数；无可测线时显示“无数据”，数值字段为 null。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照。默认隐藏；bbox 无效、画布小于 300×140 或整条标签放不下时不画、不截断。预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>最短线条</Text>
            {SHORTEST_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, shortestStrip === o.id && s.chipOn]} onPress={() => setShortestStrip(normalizeShortestStrip(o.id))}>
                <Text style={[s.chipText, shortestStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>最短线条（当前：{shortestStripSummary({ shortestStrip })}）逐条测量可见折线长度，只取正长度可测线；并列时保留先出现的一条。零长、未知或不可测线不参与最短值，并披露不可测条数；无可测线时显示“无数据”。极小正值会用足够精度或科学计数法显示，不舍入为零。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照。默认隐藏；bbox 无效、画布小于 300×140、整条标签放不下或药丸超画布时不画、不截断。预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长几何平均</Text>
            {GEOMETRIC_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, geometricMeanStrip === o.id && s.chipOn]} onPress={() => setGeometricMeanStrip(normalizeGeometricMeanStrip(o.id))}>
                <Text style={[s.chipText, geometricMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长几何平均（当前：{geometricMeanStripSummary({ geometricMeanStrip })}）逐条复用反投影测量，只计正长度可测折线，按 exp(平均 ln 长度) 计算；未知或不可测线不计为零并披露条数。无可测线显示“无数据”，数值为 null；极小正值不舍入成零。逐项复算公式、最小值≤几何平均≤最大值、标签数值与可测条数，并校验药丸居中且位于画布内。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长调和平均</Text>
            {HARMONIC_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, harmonicMeanStrip === o.id && s.chipOn]} onPress={() => setHarmonicMeanStrip(normalizeHarmonicMeanStrip(o.id))}>
                <Text style={[s.chipText, harmonicMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长调和平均（当前：{harmonicMeanStripSummary({ harmonicMeanStrip })}）逐条复用反投影测量，只计正长度可测折线，按 n/Σ(1/长度) 计算；未知或不可测线不计为零并披露条数。无可测线显示“无数据”，数值为 null；极小正值不会舍入成零。逐项复算公式、调和≤几何≤算术并核对有效长度范围、标签数值与条数、药丸居中和画布边界；有不一致时不绘制。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长均方根</Text>
            {RMS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, rmsStrip === o.id && s.chipOn]} onPress={() => setRmsStrip(normalizeRmsStrip(o.id))}>
                <Text style={[s.chipText, rmsStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长均方根（当前：{rmsStripSummary({ rmsStrip })}）逐条复用 lengthStrip 反投影测量，只计正长度可测折线，RMS=√(平均(长度²))；按最大长度缩放后平方以避免溢出。未知或不可测线不计为零，并披露不可测线、跳过点与可测线数。无可测线显示“无数据”，rmsKm/minKm/maxKm 为 null；极小正值用足够精度或科学计数法显示。逐项复算公式、算术平均≤RMS≤最大值、标签数值与条数、药丸居中及画布边界；不一致不绘制。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；只作图面构成参照。默认隐藏；bbox 无效、画布小于 300×140 或标签放不下时整条不画、不截断。预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长基尼系数</Text>
            {GINI_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, giniStrip === o.id && s.chipOn]} onPress={() => setGiniStrip(normalizeGiniStrip(o.id))}>
                <Text style={[s.chipText, giniStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长基尼系数（当前：{giniStripSummary({ giniStrip })}）逐条复用 lengthStrip 反投影测量，只计正长度可测折线；升序后按 G=(2·Σ(i·xᵢ))/(n·Σx)−(n+1)/n 计算，i 从 1 起。全等长及单条线 G=0；未知或不可测线不计为零，并披露可测/不可测线数与跳点数。无可测线显示“无数据”，统计值为 null；极小正值不归零。逐项复算公式及 0≤G≤(n−1)/n、标签与药丸几何，不一致不绘制。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Theil T 不均等指数</Text>
            {THEIL_STRIP_OPTIONS.map((o) => (<TouchableOpacity key={o.id} style={[s.chip, theilStrip === o.id && s.chipOn]} onPress={() => setTheilStrip(normalizeTheilStrip(o.id))}><Text style={[s.chipText, theilStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text></TouchableOpacity>))}
          </View>
          <Text style={s.miniText}>线长 Theil T=Σ pᵢ ln(xᵢ/均值)，pᵢ 为线长占比；相较基尼系数直接衡量排序后的累计差距，Theil T 基于信息熵偏离，可分解。只计正长度可测线，未知、无效（其中非正线单独披露）分别计数，且有效+未知+无效等于总条数；少于 2 条有效样本或均值为零时数值为 null 并说明原因。基于当前简化折线反投影估算，弯曲可能低估，图幅外/隐藏线不计，只作图面构成参照。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Atkinson 不均等指数（ε=1）</Text>
            {ATKINSON_STRIP_OPTIONS.map((o) => (<TouchableOpacity key={o.id} style={[s.chip, atkinsonStrip === o.id && s.chipOn]} onPress={() => setAtkinsonStrip(normalizeAtkinsonStrip(o.id))}><Text style={[s.chipText, atkinsonStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text></TouchableOpacity>))}
          </View>
          <Text style={s.miniText}>Atkinson A=1−几何平均/算术平均，ε=1，值域 [0,1)，0 表示完全均等；ε 是不均等厌恶参数，这里固定为 1。相较 Gini 的累计差距与 Theil T 的熵偏离，Atkinson 以福利等价均值比较，对短线更敏感。只计正长度；未知、无效（非正另计）披露且有效+未知+无效与总线数对账。有效线少于两条时为 null 并说明原因，不把缺失线当作 0 或均等。当前简化折线反投影估算，弯曲可能低估，图幅外/隐藏线不计。默认关闭；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Hodges–Lehmann 伪中位数</Text>
            {HODGES_LEHMANN_STRIP_OPTIONS.map((o) => (<TouchableOpacity key={o.id} style={[s.chip, hodgesLehmannStrip === o.id && s.chipOn]} onPress={() => setHodgesLehmannStrip(normalizeHodgesLehmannStrip(o.id))}><Text style={[s.chipText, hodgesLehmannStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text></TouchableOpacity>))}
          </View>
          <Text style={s.miniText}>对所有 i≤j 的线长配对平均值取中位数（n 条产生 n(n+1)/2 个含自身配对），是稳健位置估计。与直接取样本中位数、以及按 Q1/中位数/Q3 加权的三均值定义不同；对称样本时可与中位数相同。有效样本为零时显示无数据；未知、无效（非正另计）分别披露并与总线数对账。配对数最多计算 250000 个，超限按输入顺序截断并明确标记，结果仅代表截断配对。当前简化折线反投影估算，弯曲可能低估，图幅外/隐藏线不计，只作图面构成参照。默认关闭；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长变异系数</Text>
            {CV_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, cvStrip === o.id && s.chipOn]} onPress={() => setCvStrip(normalizeCvStrip(o.id))}>
                <Text style={[s.chipText, cvStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长变异系数（当前：{cvStripSummary({ cvStrip })}）逐条复用 lengthStrip 的反投影测量，只计正长度可测折线；CV=总体标准差/算术平均（无量纲），总体标准差按 N 计算。为防溢出，计算前按最大长度归一化。未知或不可测线不计为零，并披露可测/不可测线数与跳点数；无可测线显示“无数据”，cv/meanKm/stddevKm 为 null；单条线或全等长时 CV=0，极小正值以科学计数法显示。逐项复算公式、CV≥0、标签数值与条数、药丸几何和画布边界；不一致不绘制。测量基于当前简化折线反投影，弯曲可能被低估、图幅外和隐藏线不计，只作图面构成参照。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长偏度</Text>
            {SKEWNESS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, skewnessStrip === o.id && s.chipOn]} onPress={() => setSkewnessStrip(normalizeSkewnessStrip(o.id))}>
                <Text style={[s.chipText, skewnessStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长偏度（当前：{skewnessStripSummary({ skewnessStrip })}）逐条复用 lengthStrip 反投影测量，只计正长度可测折线；总体矩偏度 g=m3/m2^(3/2)，中心矩除以 n，按最大长度缩放后计算以避免溢出且偏度不随尺度改变。未知或不可测线不计为零，并披露可测/不可测线数与跳点数。无可测线、单条线或全部等长时偏度为 null，显示无数据/不可定义；正值为右偏、负值为左偏，|g|&lt;0.1 为近对称。极小或极大数值使用科学计数法。逐项复算公式、缩放不变性、标签与药丸几何，不一致不绘制。简化折线反投影会低估弯曲，图幅外和隐藏线不计；仅作图面构成参照。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长超额峰度</Text>
            {KURTOSIS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, kurtosisStrip === o.id && s.chipOn]} onPress={() => setKurtosisStrip(normalizeKurtosisStrip(o.id))}>
                <Text style={[s.chipText, kurtosisStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长超额峰度（当前：{kurtosisStripSummary({ kurtosisStrip })}）逐条复用 lengthStrip 反投影测量，只计正长度可测折线；总体矩超额峰度 κ=m4/m2²−3，中心矩除以 n，按最大线长归一化防溢出且尺度不变。未知或不可测线不计为零，披露可测/不可测/跳点数。少于两条或 m2≤1e-24（含等长浮点噪声）时 κ=null，显示无数据/不可定义；κ&gt;0.5 为尖峰，κ&lt;−0.5 为平坦，其间近正态；极小/极大值带符号科学计数显示。逐项复算公式、m2/m4、半尺度不变性、标签与药丸几何，不一致不绘制；360u 标签超宽时精简，仍放不下则不画。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长三均值</Text>
            {TRIMEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, trimeanStrip === o.id && s.chipOn]} onPress={() => setTrimeanStrip(normalizeTrimeanStrip(o.id))}>
                <Text style={[s.chipText, trimeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长三均值（当前：{trimeanStripSummary({ trimeanStrip })}）是稳健中心估计，中位数的权重为两倍，可补充呈现线长分布的典型水平。标签同时列出 Q1、中位数、Q3，以及可测线、不可测线和跳点数；未知或不可测线不作为零长度计入。测量基于当前简化折线的反投影，弯曲可能被低估，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 10% Winsorized 平均条</Text>
            {WINSORIZED_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, winsorizedMeanStrip === o.id && s.chipOn]} onPress={() => setWinsorizedMeanStrip(normalizeWinsorizedMeanStrip(o.id))}>
                <Text style={[s.chipText, winsorizedMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 10% Winsorized 平均（当前：{winsorizedMeanStripSummary({ winsorizedMeanStrip })}）将可测线长升序排序，每端 k=floor(0.1×可测条数) 条钳制到第 k+1 小与第 n−k 大的边界值，保留全部条数后取算术平均；k=0 时等于算术平均。标签披露可测、不可测、跳点和钳制条数；未知或不可测长度不计为零，无可测线时显示“无数据”且统计值为 null。计算按最大线长缩放以防溢出，极小正值使用科学计数法。简化折线反投影近似会低估弯曲，图幅外不计，隐藏线不进统计；仅作图面构成参照。默认隐藏；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长反调和平均条</Text>
            {CONTRAHARMONIC_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, contraharmonicMeanStrip === o.id && s.chipOn]} onPress={() => setContraharmonicMeanStrip(normalizeContraharmonicMeanStrip(o.id))}>
                <Text style={[s.chipText, contraharmonicMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长反调和平均（当前：{contraharmonicMeanStripSummary({ contraharmonicMeanStrip })}）按 Σ(长度²)/Σ长度计算，长度越长权重越高，补充呈现长线影响。逐条复用 lengthStrip 反投影测量，只计正长度可测折线；未知或不可测长度不计为零，标签披露可测/不可测/跳点数。无可测线显示“无数据”，统计值为 null。先按最大长度归一化再计算，避免平方溢出；极小正值使用科学计数法。布局复算公式、算术平均≤反调和平均≤最大值及标签/药丸几何，不一致不绘制。简化折线反投影近似会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=540u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长中列数条</Text>
            {MIDHINGE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, midhingeStrip === o.id && s.chipOn]} onPress={() => setMidhingeStrip(normalizeMidhingeStrip(o.id))}>
                <Text style={[s.chipText, midhingeStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长中列数（当前：{midhingeStripSummary({ midhingeStrip })}）定义为（Q1+Q3）/2，Q1/Q3 采用 type-7 线性插值，与四分位、IQR、三均值同口径，可补充概括分布中心。逐条复用 lengthStrip 反投影测量，只计正长度可测折线；未知或不可测不计为零，标签披露可测/不可测/跳点数。无可测线时 Q1、Q3 和中列数均为 null 并显示“无数据”；单条线两端四分位等于该长度。极小正值以科学计数法显示。布局复算分位数公式、中列数及 Q1≤中列数≤Q3、标签和药丸几何，不一致不绘制。简化折线反投影近似会低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=562u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长四分位离散系数</Text>
            {QUARTILE_DISPERSION_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, quartileDispersionStrip === o.id && s.chipOn]} onPress={() => setQuartileDispersionStrip(normalizeQuartileDispersionStrip(o.id))}>
                <Text style={[s.chipText, quartileDispersionStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长四分位离散系数（当前：{quartileDispersionStripSummary({ quartileDispersionStrip })}）QCD=(Q3−Q1)/(Q3+Q1)，Q1/Q3 采用 type-7 线性插值，是稳健的相对离散度，与 CV、基尼系数和 IQR 互补。逐条复用 lengthStrip 反投影测量，只计正长度可测折线；未知或不可测不计为零，标签披露可测/不可测/跳点数。无可测线时 q1/q3/qcd 为 null 并显示“无数据”；单条或全等长时 QCD=0，极小正值不归零并以百分比显示。布局逐项复算分位数、QCD、0≤QCD&lt;1、Q1≤Q3、标签与药丸几何，不一致不绘制。简化折线反投影可能低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=584u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长四分位偏度条</Text>
            {BOWLEY_SKEWNESS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, bowleySkewnessStrip === o.id && s.chipOn]} onPress={() => setBowleySkewnessStrip(normalizeBowleySkewnessStrip(o.id))}>
                <Text style={[s.chipText, bowleySkewnessStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长四分位偏度（当前：{bowleySkewnessStripSummary({ bowleySkewnessStrip })}）Bowley B=(Q3+Q1−2×median)/(Q3−Q1)，使用 type-7 的 Q1、中位数和 Q3，稳健且有界于 −1 至 +1，与矩偏度互补。只计正长度可测折线，未知/不可测不计为零，并披露可测/不可测/跳点数。无可测线或 IQR=0 时分位数按可用数据如实报告，B 为 null 且标签显示“无数据”。数值带符号，小于 0.001 的非零值以科学计数法显示。逐项复算分位数、范围、公式、标签和药丸几何；不一致不绘制。简化折线反投影可能低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=606u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长中程条</Text>
            {MIDRANGE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, midrangeStrip === o.id && s.chipOn]} onPress={() => setMidrangeStrip(normalizeMidrangeStrip(o.id))}>
                <Text style={[s.chipText, midrangeStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长中程（当前：{midrangeStripSummary({ midrangeStrip })}）定义为（最短线长+最长线长）/2，与中列数、三均值和极差互补。逐条复用 lengthStrip 反投影测量，只计正长度可测折线；未知或不可测不计为零，标签披露可测/不可测/跳点数。无可测线时 min/max/midrange 均为 null 并显示“无数据”；单条线或全等长时三者等于该长度。极小正值以科学计数法显示，公式用 min+(max−min)/2 降低溢出风险。布局逐项复算 min/max/中程公式、min≤中程≤max、标签与药丸几何，不一致不绘制。简化折线反投影可能低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=628u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长平均绝对偏差条</Text>
            {MEAN_ABSOLUTE_DEVIATION_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, meanAbsoluteDeviationStrip === o.id && s.chipOn]} onPress={() => setMeanAbsoluteDeviationStrip(normalizeMeanAbsoluteDeviationStrip(o.id))}>
                <Text style={[s.chipText, meanAbsoluteDeviationStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长平均绝对偏差（当前：{meanAbsoluteDeviationStripSummary({ meanAbsoluteDeviationStrip })}）AAD=Σ|长度−算术平均|/n，描述长度到算术平均的平均距离，与标准差和中位绝对偏差互补。逐条复用 lengthStrip 反投影测量，只计正长度可测折线；未知/不可测不计为零，标签披露可测/不可测/跳点数。无可测线时均值、AAD、极值均为 null 并显示“无数据”；单条线或全等长时 AAD=0。先按最大长度归一化再还原以避免求和溢出，极小正值以科学计数法显示。布局逐项复算平均、AAD 公式、0≤AAD≤极差/2、标签和药丸几何，不一致不绘制。简化折线反投影可能低估弯曲，图幅外和隐藏线不计，仅作图面构成参照。默认隐藏；pillY=650u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Pearson 第二偏度条</Text>
            {PEARSON_SKEWNESS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, pearsonSkewnessStrip === o.id && s.chipOn]} onPress={() => setPearsonSkewnessStrip(normalizePearsonSkewnessStrip(o.id))}>
                <Text style={[s.chipText, pearsonSkewnessStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Pearson 第二偏度（当前：{pearsonSkewnessStripSummary({ pearsonSkewnessStrip })}）S=3×(均值−中位数)/总体标准差σ；中位数按 medianStrip 定义，奇数取中项、偶数取中间两项平均。它以均值和中位数相对总体标准差衡量偏斜；与三阶中心矩偏度 g=m3/σ³、以及使用 Q1/Q3 的 Bowley 四分位偏度不同。只计正长度；未知与无效长度分开披露并排除，计数与总线数核对。有效线不足两条或σ=0时S为 null 并说明原因，不以0代替；理论范围 |S|≤3。默认隐藏；pillY=672u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长四分位均值（IQM）条</Text>
            {INTERQUARTILE_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, interquartileMeanStrip === o.id && s.chipOn]} onPress={() => setInterquartileMeanStrip(normalizeInterquartileMeanStrip(o.id))}>
                <Text style={[s.chipText, interquartileMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长四分位均值 IQM（当前：{interquartileMeanStripSummary({ interquartileMeanStrip })}）排序后去掉最低 floor(n/4) 条与最高 floor(n/4) 条，对剩余线长取算术平均；n&lt;4 时修剪数为0但不发布普通平均，显示样本不足，避免把未修剪均值冒称 IQM。不同于10%截尾平均（每端 floor(0.1n)）、三均值（Q1+2中位+Q3 的加权平均）、中列数（Q1与Q3均值）、中位数（中间位置）和 Winsorized 平均（尾部值替换为边界值而不删除）。未知/无效长度分开披露，不计作0并与总条数对账；先缩放再增量求均值防溢出。简化折线反投影会低估弯曲，图幅外及隐藏线不计，只作图面构成参照。默认隐藏；pillY=738u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长三次均值条（广义均值 p=3）</Text>
            {CUBIC_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, cubicMeanStrip === o.id && s.chipOn]} onPress={() => setCubicMeanStrip(normalizeCubicMeanStrip(o.id))}>
                <Text style={[s.chipText, cubicMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长三次均值（当前：{cubicMeanStripSummary({ cubicMeanStrip })}）M₃=(Σx³/n)^(1/3)，是广义均值 p=3；它不同于均方根 RMS（p=2），也不同于算术均值（p=1），对长线更敏感，满足算术均值≤M₃≤最大值。只统计有限正线长；未知与无效分开披露并对账。无有效线长时结果为 null，显示无数据与原因，不用0代替；先除以最大长度再立方计算以防溢出。默认关闭；pillY=760u，接在四分位均值条之后；预览与 SVG/PDF/HTML 导出同源。此统计只描述当前图面线长分布，不表示真实距离的重要性；反投影简化、图幅裁切和隐藏线都会影响样本。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Kelly 偏度条</Text>
            {KELLY_SKEWNESS_STRIP_OPTIONS.map((o) => (
            <TouchableOpacity key={o.id} style={[s.chip, kellySkewnessStrip === o.id && s.chipOn]} onPress={() => setKellySkewnessStrip(normalizeKellySkewnessStrip(o.id))}>
              <Text style={[s.chipText, kellySkewnessStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
            </TouchableOpacity>
          ))}
          </View>
          <Text style={s.miniText}>线长 Kelly 偏度 K=(P90+P10−2×P50)/(P90−P10)，P10/P50/P90 均按 type-7 线性插值。与使用 Q1/Q2/Q3 的 Bowley 四分位偏度不同，也不同于用均值、中位数和总体标准差的 Pearson 第二偏度；理论范围为 −1 至 +1。未知与无效线长分开披露，零/负长度单列并计入无效数，且与总条数对账；有效样本不足两条或 P90=P10 时结果为 null 并说明原因，不以 0 代替。默认关闭；pillY=782u，接在三次均值条之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Heronian 平均条</Text>
            {HERONIAN_MEAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, heronianMeanStrip === o.id && s.chipOn]} onPress={() => setHeronianMeanStrip(normalizeHeronianMeanStrip(o.id))}>
                <Text style={[s.chipText, heronianMeanStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Heronian 平均（当前：{heronianMeanStripSummary({ heronianMeanStrip })}）H=(算术平均+几何平均+√(算术平均×几何平均))/3，位于几何与算术平均之间。注意：反调和平均 Σx²/Σx 与 p=2 Lehmer 平均是同一公式，已由反调和平均条呈现，故此处采用不同的 Heronian 平均。未知、无效及其中非正线长分开披露并核对总条数；无有效样本时 H 为 null 并说明原因，不以0代替。按最大线长缩放，并用对数计算几何平均以防溢出。默认关闭；pillY=804u，接在 Kelly 偏度条之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长十分位比条</Text>
            {DECILE_RATIO_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, decileRatioStrip === o.id && s.chipOn]} onPress={() => setDecileRatioStrip(normalizeDecileRatioStrip(o.id))}>
                <Text style={[s.chipText, decileRatioStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长十分位比（当前：{decileRatioStripSummary({ decileRatioStrip })}）R=P90/P10，P10 与 P90 使用 quartileStrip 同一 type-7 线性插值；R≥1，体现低端到高端的相对跨度。它分别报告 P10/P90 单条所给的绝对位置，不同于四分位离散系数 QCD=(Q3−Q1)/(Q3+Q1) 的中间半数相对离散，也不同于 range=max−min 的绝对极差。未知、无效及非正线长分开披露并核对总条数；有效样本不足两条或 P10≤0 时 R 为 null 并说明原因，不伪造 0 或 1。默认关闭；pillY=826u，接在 Heronian 平均条之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Herfindahl 集中度条</Text>
            {HERFINDAHL_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, herfindahlStrip === o.id && s.chipOn]} onPress={() => setHerfindahlStrip(normalizeHerfindahlStrip(o.id))}>
                <Text style={[s.chipText, herfindahlStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Herfindahl 集中度（当前：{herfindahlStripSummary({ herfindahlStrip })}）H=Σ(li/L)²，li 为每条有效折线长度、L 为有效总长；Neff=1/H。H∈(0,1]，等长 n 条时 H=1/n、Neff=n，一条独占时 H 趋近 1、Neff 趋近 1。它是份额平方集中度，gini、theil、atkinson 则是不平等指数，衡量方式不同。未知、无效及非正长度分别披露并对账；无有效正长度时 H/Neff 为 null 并说明原因，不伪造 0。默认关闭；pillY=848u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长加权中位数条</Text>
            {WEIGHTED_MEDIAN_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, weightedMedianStrip === o.id && s.chipOn]} onPress={() => setWeightedMedianStrip(normalizeWeightedMedianStrip(o.id))}>
                <Text style={[s.chipText, weightedMedianStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长加权中位数（当前：{weightedMedianStripSummary({ weightedMedianStrip })}）将有效线长升序排列，累计线长首次达到或超过总长一半时取对应线长；较长线权重更大，因此与每条线权重相同的普通中位数不同（偶数样本取中间两条均值）。同时显示加权中位数/普通中位数比值。未知、无效及非正长度分开计数并对账；无有效线长时各值为 null 并说明原因，不伪造 0。累计前除以最大线长防溢出。默认关闭；pillY=870u，接在 Herfindahl 条之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长香农熵条</Text>
            {ENTROPY_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, entropyStrip === o.id && s.chipOn]} onPress={() => setEntropyStrip(normalizeEntropyStrip(o.id))}>
                <Text style={[s.chipText, entropyStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长香农熵（当前：{entropyStripSummary({ entropyStrip })}）H=−Σ(pi·ln pi)，自然对数，单位 nat；归一化熵为 H/ln(n)，n&lt;2 时为 null；exp(H) 表示等长线的等效条数。H 越大分布越均匀，单条独占时 H=0。显示 H、归一化熵、exp(H)、有效条数与有效总长；未知、无效、非正分别计数并对账，空集指标为 null。默认关闭；pillY=892u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Hoover 指数条</Text>
            {HOOVER_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, hooverStrip === o.id && s.chipOn]} onPress={() => setHooverStrip(normalizeHooverStrip(o.id))}>
                <Text style={[s.chipText, hooverStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Hoover（当前：{hooverStripSummary({ hooverStrip })}；Robin Hood）指数 H=½Σ|pi−1/n|，表示为使有效线等长需转移的总长份额；同时显示转移长度 H×L、等长基准 L/n。范围 [0,1−1/n]，等长为 0；单条线 n&lt;2 时 H=null，单条无分布意义。未知、无效、非正分别计数并对账，空集指标为 null。与 Gini 的累计差距、Theil 的熵偏离、香农熵的信息量不同，Hoover 直接量化均等化转移份额。默认关闭；pillY=914u，接在熵条之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Palma 比条</Text>
            {PALMA_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, palmaStrip === o.id && s.chipOn]} onPress={() => setPalmaStrip(normalizePalmaStrip(o.id))}>
                <Text style={[s.chipText, palmaStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Palma 比（当前：{palmaStripSummary({ palmaStrip })}）：按有效正线长升序排列，最长 ceil(0.1n) 条与最短 floor(0.4n) 条分组，两组不重叠；Palma=最长组份额/最短组份额。n&lt;10 或最短组份额为零时指标为 null，并注明原因。未知点数据与测得非正/非有限长度分别计数，份额和、组数与总数独立对账；空集指标为 null。统计当前图面可测线长。默认关闭；pillY=936u，接在 Hoover 之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 Bonferroni 不均等指数条</Text>
            {BONFERRONI_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, bonferroniStrip === o.id && s.chipOn]} onPress={() => setBonferroniStrip(normalizeBonferroniStrip(o.id))}>
                <Text style={[s.chipText, bonferroniStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>线长 Bonferroni 不均等指数（当前：{bonferroniStripSummary({ bonferroniStrip })}）：有效正线长升序为 x(i)，B=1−[Σ(Sᵢ/i)]/(nμ)，B*=B·n/(n−1)，n≥2 时 B∈[0,1−1/n]、B*∈[0,1]；等长为 0，单条独占时 B=1−1/n、B*=1。它对短线端更敏感；Gini 衡量累计差距，Palma 比较两端份额，Hoover 衡量均等化转移份额，Theil/Atkinson 采用熵/福利口径。n&lt;2 时两项为 null（单条无分布意义）；空集各指标为 null。未知、无效与非正计数并对账。统计当前图面可测折线，简化、裁切和隐藏线会影响样本。默认关闭；pillY=958u，接在 Palma 之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长平均对数偏差 MLD（GE(0)）</Text>
            {MEAN_LOG_DEVIATION_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, meanLogDeviationStrip === o.id && s.chipOn]} onPress={() => setMeanLogDeviationStrip(normalizeMeanLogDeviationStrip(o.id))}>
                <Text style={[s.chipText, meanLogDeviationStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>MLD=ln(μ)−(1/n)Σln(xᵢ)，以 ln(xᵢ/max) 等价缩放计算；等长为 0、尺度不变，对短线端敏感。n&lt;2 或空集为 null 并注明原因；未知、无效、非正分别计数并与总数对账。浮点微负仅在 1e−12 内吸收，明显异常不绘制。仅描述当前图面可测折线，简化、裁切、隐藏线会影响样本。默认关闭；pillY=982u，接在 Bonferroni 之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 L-偏度条（L-moment skewness τ₃）</Text>
            {L_SKEWNESS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, lSkewnessStrip === o.id && s.chipOn]} onPress={() => setLSkewnessStrip(normalizeLSkewnessStrip(o.id))}>
                <Text style={[s.chipText, lSkewnessStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>τ₃=λ₃/λ₂，基于升序线长的 L-矩；有效线长少于 3 条时为 null 并注明原因，等长（λ₂=0）时为 0。取值 (−1,1)，正值表示长线端拖尾；先按最大值缩放计算，尺度不变。未知、无效、非正分别计数并与总数对账；浮点越界仅在 1e−12 内吸收，明显异常不绘制。只反映当前图面可测折线分布形状，不反映绝对长度；简化、裁切、隐藏线会影响样本。默认关闭；pillY=1006u，接在平均对数偏差之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 L-峰度条（L-moment kurtosis τ₄）</Text>
            {L_KURTOSIS_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, lKurtosisStrip === o.id && s.chipOn]} onPress={() => setLKurtosisStrip(normalizeLKurtosisStrip(o.id))}>
                <Text style={[s.chipText, lKurtosisStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>τ₄=λ₄/λ₂；升序线长的无偏概率加权矩 bᵣ=(1/n)Σx(i)·C(i−1,r)/C(n−1,r)，λ₂=2b₁−b₀，λ₄=20b₃−30b₂+12b₁−b₀。有效线长 n&lt;4 时为 null 并注明原因；等长（λ₂=0）时为 0。理论范围 (−1/4,1)，正值表示尾部更重、极端线长更突出；先按最大值缩放计算，尺度不变。未知、无效、非正分别计数并与总数对账；浮点越界仅在 1e−12 内吸收，明显越界不绘制。只反映当前图面可测折线分布形状，不反映绝对长度；简化、裁切、隐藏线会影响样本。默认关闭；pillY=1030u，接在 L-偏度之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长 L-变异系数条（L-moment coefficient of variation τ₂）</Text>
            {L_CV_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, lCvStrip === o.id && s.chipOn]} onPress={() => setLCvStrip(normalizeLCvStrip(o.id))}>
                <Text style={[s.chipText, lCvStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>τ₂=λ₂/λ₁；b₀、b₁ 为升序线长的无偏概率加权矩，λ₁=b₀、λ₂=2b₁−b₀。有效线长 n&lt;2 时为 null 并注明原因；等长时为 0，正值样本范围 [0,1)。先按最大值缩放计算，尺度不变。未知、无效、非正分别计数并与总数对账；浮点越界仅在 1e−12 内吸收，明显异常不绘制。只反映当前图面可测折线长度的相对离散程度，不反映绝对长度；简化、裁切、隐藏线会影响样本。默认关闭；pillY=1054u，接在 L-峰度之后；预览与 SVG/PDF/HTML 导出同源。</Text>
          <View style={s.row}>
            <Text style={s.groupLabel}>线长McLoone指数条</Text>
            {MC_LOONE_STRIP_OPTIONS.map((o) => (
              <TouchableOpacity key={o.id} style={[s.chip, mcLooneStrip === o.id && s.chipOn]} onPress={() => setMcLooneStrip(normalizeMcLooneStrip(o.id))}>
                <Text style={[s.chipText, mcLooneStrip === o.id && s.chipTextOn]}>{o.labelCn}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.miniText}>中位数以下线长均值除以线长中位数，取值 [0,1]；接近 1 表示下半部分更均等，接近 0 表示短线端更悬殊。有效线长 n&lt;2 时为 null 并注明原因；全部等于中位数时定义为 1。计算前按最大值缩放，尺度不变；未知、无效、非正线长分别计数并对账，浮点越界仅在 1e−12 内吸收，明显越界不绘制。只反映当前图面可测折线中位数以下分布；简化、裁切、隐藏线影响样本，只看下半部分不反映长线端。默认关闭；pillY=1078u；预览与 SVG/PDF/HTML 导出同源。</Text>
          <Text style={s.sectionTitle}>4 · 高光海报（一键成图）</Text>
          <View style={s.row}>
            <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={applyPosterTemplate}>
              <Text style={s.btnText}>✦ 一键生成高光海报</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.btn} onPress={() => pickPhoto()}>
              <Text style={s.btnText}>换照片</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.miniText}>点“一键生成高光海报”：按下边选中的模板一次成图（大标题 / 数据行 + 细框），用户只换照片与标题。点“换照片”只换底图，模板、标题、坐标、细框、叠加层位置都不动。</Text>
          {posterStatus ? <Text style={s.status}>{posterStatus}</Text> : null}
          <View style={s.row}>
            {COLLAGE_LAYOUTS.map((l) => (
              <TouchableOpacity key={l.id} style={[s.chip, collageLayout === l.id && s.chipOn]} onPress={() => setCollageLayout(normalizeCollageLayout(l.id))}>
                <Text style={[s.chipText, collageLayout === l.id && s.chipTextOn]}>{l.label}拼贴</Text>
              </TouchableOpacity>
            ))}
            {collageLayout !== 'single' ? (
              <>
                <TouchableOpacity style={s.btn} onPress={pickCollagePhotos}>
                  <Text style={s.btnText}>选拼贴照片（{collageInfo.have}/{collageInfo.need}）</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.chip} onPress={clearCollage}>
                  <Text style={s.chipText}>清空拼贴</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
          {collageLayout !== 'single' ? (
            <Text style={s.miniText}>{collageInfo.text}拼贴只占照片区，地图、标题、细框不变；批量导出按单图逐张生成，拼贴会暂时收起、批量后恢复。</Text>
          ) : (
            <Text style={s.miniText}>高光海报可拼图：选双图 / 三图 / 四图版式，再选照片拼进照片区，地图与标题不变，一键套模板后导出 PNG 成图。</Text>
          )}
          <View style={s.row}>
            <TouchableOpacity style={[s.chip, titleStyle === 'classic' && s.chipOn]} onPress={() => setTitleStyle('classic')}>
              <Text style={[s.chipText, titleStyle === 'classic' && s.chipTextOn]}>经典标题</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.chip, titleStyle === 'magazine' && s.chipOn]} onPress={() => setTitleStyle('magazine')}>
              <Text style={[s.chipText, titleStyle === 'magazine' && s.chipTextOn]}>杂志标题版</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.chip, titleStyle === 'data' && s.chipOn]} onPress={() => setTitleStyle('data')}>
              <Text style={[s.chipText, titleStyle === 'data' && s.chipTextOn]}>极简数据版</Text>
            </TouchableOpacity>
            {titleStyle === 'magazine' ? (
              <>
                {MAGAZINE_VARIANTS.map((v) => (
                  <TouchableOpacity key={v.id} style={[s.chip, magVariant === v.id && s.chipOn]} onPress={() => setMagVariant(v.id)}>
                    <Text style={[s.chipText, magVariant === v.id && s.chipTextOn]}>{v.label}</Text>
                  </TouchableOpacity>
                ))}
                {magVariant === 'classic' || magVariant === 'minimal' ? (
                  <>
                    <TouchableOpacity style={[s.chip, titlePos === 'right' && s.chipOn]} onPress={() => setTitlePos('right')}>
                      <Text style={[s.chipText, titlePos === 'right' && s.chipTextOn]}>右上</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.chip, titlePos === 'center' && s.chipOn]} onPress={() => setTitlePos('center')}>
                      <Text style={[s.chipText, titlePos === 'center' && s.chipTextOn]}>居中</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
              </>
            ) : null}
          </View>
          {titleStyle === 'classic' ? (
            <>
              <View style={s.row}>
                {CLASSIC_VARIANTS.map((v) => (
                  <TouchableOpacity key={v.id} style={[s.chip, classicVariant === v.id && s.chipOn]} onPress={() => setClassicVariant(v.id)}>
                    <Text style={[s.chipText, classicVariant === v.id && s.chipTextOn]}>{v.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={s.miniText}>经典标题四种版式：标准（大标题 + 副标题，左上，无框）、右上（镜像到右上，带细框）、居中（顶部居中，带细框）、坐标横线（左上大标题 + 副标题 + 经纬度 + 细横线，带细框）。坐标随红点自动更新：{pinCoords}。四种导出 PNG / PDF / SVG 时一起进图，预览与导出一致。</Text>
            </>
          ) : null}
          {titleStyle === 'magazine' ? (
            <Text style={s.miniText}>杂志标题四种版式：标准（衬线大写地名 + 斜体副标题 + 经纬度 + 细横线，右上/居中）、极简小字（同版式小一号）、竖排（地名逐字竖排在右缘，副标题与坐标在左上）、日期印章（左上双圈印章，地名 + 日期 + 坐标，日期取极简数据版里填的日期、没填用今天）。坐标随红点自动更新：{pinCoords}。四种都带地图细框，导出 PNG / PDF / SVG 时一起进图，预览与导出一致。</Text>
          ) : null}
          {titleStyle === 'data' ? (
            <>
              <View style={s.row}>
                {DATA_VARIANTS.map((v) => (
                  <TouchableOpacity key={v.id} style={[s.chip, dataVariant === v.id && s.chipOn]} onPress={() => setDataVariant(v.id)}>
                    <Text style={[s.chipText, dataVariant === v.id && s.chipTextOn]}>{v.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={s.row}>
                <TextInput style={[s.input, s.flex]} value={posterData.distance} onChangeText={(v) => setPosterData((d) => ({ ...d, distance: v }))} placeholder="里程（公里），如 12.5" keyboardType="decimal-pad" />
                <TextInput style={[s.input, s.flex]} value={posterData.climb} onChangeText={(v) => setPosterData((d) => ({ ...d, climb: v }))} placeholder="爬升（米），如 850" keyboardType="decimal-pad" />
                <TextInput style={[s.input, s.flex]} value={posterData.altitude} onChangeText={(v) => setPosterData((d) => ({ ...d, altitude: v }))} placeholder="海拔（米），如 3200" keyboardType="decimal-pad" />
              </View>
              <View style={s.row}>
                <TextInput style={[s.input, s.flex]} value={posterData.date} onChangeText={(v) => setPosterData((d) => ({ ...d, date: v }))} placeholder="日期，如 2026-12-07" />
                <TextInput style={[s.input, s.flex]} value={posterData.weather} onChangeText={(v) => setPosterData((d) => ({ ...d, weather: v }))} placeholder="天气（手填），如 晴 -2°C" />
                <TextInput style={[s.input, s.flex]} value={posterData.calories} onChangeText={(v) => setPosterData((d) => ({ ...d, calories: v }))} placeholder="消耗（大卡，可填），如 940" keyboardType="decimal-pad" />
              </View>
              {conversions.length ? (
                <View style={s.row}>
                  <TouchableOpacity style={[s.chip, conversionChoice === 'auto' && s.chipOn]} onPress={() => setConversionChoice('auto')}>
                    <Text style={[s.chipText, conversionChoice === 'auto' && s.chipTextOn]}>自动换算</Text>
                  </TouchableOpacity>
                  {conversions.map((cv) => (
                    <TouchableOpacity key={cv.kind} style={[s.chip, conversionChoice === cv.kind && s.chipOn]} onPress={() => setConversionChoice(cv.kind)}>
                      <Text style={[s.chipText, conversionChoice === cv.kind && s.chipTextOn]}>{conversionKindLabel(cv.kind)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
              <Text style={s.miniText}>极简数据版四种版式：标准（小标题 + 数据行，左上）、数据格（填了的字段成格，每行最多三格）、大数字（第一项数据放大，其余小字一行）、右上（标准版镜像到右上）。字段里程 / 爬升 / 海拔 / 消耗 / 日期 / 天气全由你手填，空着不填的项不显示、不编造；数据行现在：{dataLine || '（六项都空着，数据行不显示）'}。生活化换算（最多一句，跟数据行并列、不替代）：{convLine || '（没填里程 / 爬升 / 消耗，不显示）'}</Text>
            </>
          ) : null}
          <View style={s.row}>
            <Text style={s.groupLabel}>标题字体</Text>
            {TITLE_FONTS.map((f) => (
              <TouchableOpacity key={f.id} style={[s.chip, titleFont === f.id && s.chipOn]} onPress={() => setTitleFont(normalizeTitleFont(f.id))}>
                <Text style={[s.chipText, titleFont === f.id && s.chipTextOn, { fontFamily: f.rnFamily }]}>{f.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row}>
            <Text style={s.groupLabel}>标题字重</Text>
            {TITLE_WEIGHTS.map((w) => (
              <TouchableOpacity key={w.id} style={[s.chip, titleWeight === w.id && s.chipOn]} onPress={() => setTitleWeight(normalizeTitleWeight(w.id))}>
                <Text style={[s.chipText, titleWeight === w.id && s.chipTextOn, { fontFamily: tf.rnFamily, fontWeight: w.value }]}>{w.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[s.titleFontSample, titleFontStyle]}>{cityEn} · Aa 123</Text>
          <Text style={s.miniText}>标题字体与字重对经典 / 杂志 / 极简数据三套版式都生效（当前：{titleFontSummary({ titleFont, titleWeight })}），副标题、坐标与数据行同字体；地图上的山峰 / 水域 / 红点标注保持原字体。预览即样张，导出 PNG / PDF / SVG 一起进图、与预览一致；系统字体、无需下载，打字机等宽字体标题更宽，标注避让已按字体放宽。</Text>
          {style.contour ? (
            <Text style={s.miniText}>{hasRealContours
              ? '地形等高线风格：图中等高线为实测高程数据（Copernicus WorldDEM-30），每 5 条加粗一条为计曲线；海岸线画成蓝色，作水体示意；小路画得更细更密。'
              : '地形等高线风格：图中等高线为示意线（装饰用，非实测高程数据）；海岸线画成蓝色，作水体示意；小路画得更细更密。'}</Text>
          ) : null}
          <Text style={s.sectionTitle}>坡度着色（等高线估算）</Text>
          <View style={s.row}>
            <TouchableOpacity
              style={[s.chip, slopeOn && s.chipOn]}
              disabled={!gradedSlope?.hasContours}
              onPress={() => setSlopeOn((v) => !v)}
            >
              <Text style={[s.chipText, slopeOn && s.chipTextOn]}>{slopeOn ? '坡度着色 ✓' : '坡度着色'}</Text>
            </TouchableOpacity>
            {gradedSlope?.hasContours ? (
              <Text style={s.miniText}>道路按坡度着色：红爬升 · 绿平缓 · 蓝下降，颜色越深坡越陡；方向沿道路原始走向。</Text>
            ) : (
              <Text style={s.miniText}>该地区暂无等高线数据，坡度着色不可用（离线预设 22 城都有，刚下载的地区没有）。</Text>
            )}
          </View>
          {slopeOn && gradedSlope?.hasContours && slopeLegend.items.length ? (
            <Text style={s.miniText}>
              {slopeLegend.items.map((it, i) => (
                <Text key={i} style={{ color: it.color }}>● {it.label}  </Text>
              ))}
              <Text style={{ color: '#aaa' }}>
                （按道路里程，共 {formatKm(gradedSlope.stats.gradedM)} 已着色
                {gradedSlope.stats.unknownM > 0 ? `，另 ${formatKm(gradedSlope.stats.unknownM)} 无高程数据未着色` : ''}）
              </Text>
            </Text>
          ) : null}
          {slopeOn && slopeLegend.note ? <Text style={s.miniText}>{slopeLegend.note}</Text> : null}
          {slopeOn && gradedSlope?.hasContours ? (
            <Text style={s.miniText}>坡度由等高线估算，仅供参考，不作导航；与 6 套风格叠加使用，关掉即恢复原线稿。PNG 导出直接带上，PDF / SVG 也一样。</Text>
          ) : null}
          <Text style={s.sectionTitle}>5 · 文字</Text>
          <TextInput style={s.input} value={cityEn} onChangeText={setCityEn} placeholder="城市英文名，如 SHENZHEN" autoCapitalize="characters" />
          <TextInput style={s.input} value={subtitle} onChangeText={setSubtitle} placeholder="副标题，如 GUANGDONG · CHINA" autoCapitalize="characters" />
          <TextInput style={s.input} value={locationName} onChangeText={setLocationName} placeholder="地点名，如 Shenzhen Talent Park" />
          <Text style={s.sectionTitle}>自定义标注（地图上的黄点 + 标题）</Text>
          <View style={s.row}>
            <TextInput style={[s.input, s.flex]} value={annotationTitle} onChangeText={setAnnotationTitle} placeholder={`标注标题，如 观景台（最多 ${MAX_ANNOTATION_TITLE} 字）`} maxLength={MAX_ANNOTATION_TITLE} />
          </View>
          <View style={s.row}>
            <TouchableOpacity
              style={[s.chip, placingAnnotation && s.chipOn]}
              onPress={() => {
                if (!annotationTitle.trim()) {
                  setAnnotationStatus('先输入标注标题，再点地图放置。');
                  return;
                }
                setPlacingAnnotation((v) => !v);
                setAnnotationStatus(placingAnnotation ? '已取消放置。' : '回到上方预览，点一下地图放下这个标注（这一下不会移动红点）。');
              }}
            >
              <Text style={[s.chipText, placingAnnotation && s.chipTextOn]}>{placingAnnotation ? '取消放置' : '点地图添加'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={addAnnotationAtPin}>
              <Text style={s.chipText}>添加到红点处</Text>
            </TouchableOpacity>
            {annotations.length ? (
              <TouchableOpacity
                style={s.chip}
                onPress={() => { setAnnotations([]); setPlacingAnnotation(false); setAnnotationStatus('自定义标注已全部删除。'); }}
              >
                <Text style={s.chipText}>清空标注</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {annotations.map((a) => (
            <View key={a.id} style={s.row}>
              <Text style={[s.miniText, s.flex]}>● {a.title}</Text>
              <TouchableOpacity
                style={s.chip}
                onPress={() => {
                  const r = renameAnnotation(annotations, a.id, annotationTitle);
                  if (r.renamed) {
                    setAnnotations(r.list);
                    setAnnotationTitle('');
                    setAnnotationStatus(`已改名为「${annotationTitle.trim()}」。`);
                  } else {
                    setAnnotationStatus('先在上面输入新标题，再点「改名」。');
                  }
                }}
              >
                <Text style={s.chipText}>改名</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.chip}
                onPress={() => {
                  const r = removeAnnotation(annotations, a.id);
                  setAnnotations(r.list);
                  setAnnotationStatus(r.removed ? `已删除标注「${a.title}」（还剩 ${r.list.length} 个）。` : '这条标注已经不在列表里了。');
                }}
              >
                <Text style={s.chipText}>删除</Text>
              </TouchableOpacity>
            </View>
          ))}
          {annotationStatus ? <Text style={s.status}>{annotationStatus}</Text> : null}
          <Text style={s.miniText}>{annotationSummaryText(annotations)}最多 {MAX_ANNOTATIONS} 个，黄点与标题进预览和全部导出（PNG / PDF / SVG）。标注按地图相对位置放，不是经纬度：换城市或下载别的地区后，它还停在地图的同一相对位置，不会跟随真实地点，换图后请核对位置。</Text>
          <Text style={s.sectionTitle}>路线轨迹（手绘或导入，叠在地图上）</Text>
          <View style={s.row}>
            <TouchableOpacity
              style={[s.chip, drawingRoute && s.chipOn]}
              onPress={() => {
                setDrawingRoute((v) => !v);
                setPlacingAnnotation(false);
                setRouteStatus(drawingRoute
                  ? `手绘结束。${routeSummaryText(route, routeLayout(route, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY, bbox }))}`
                  : bgMode === 'full'
                    ? '全幅背景模式下地图是叠加层、不能手绘，请先切回经典上下拼贴再画。'
                    : '回到上方预览，点按或拖动地图画路线（不会移动红点）；绿点是起点。');
                if (!drawingRoute && bgMode === 'full') setDrawingRoute(false);
              }}
            >
              <Text style={[s.chipText, drawingRoute && s.chipTextOn]}>{drawingRoute ? '结束手绘' : '手绘路线'}</Text>
            </TouchableOpacity>
            {route?.points?.length ? (
              <TouchableOpacity
                style={s.chip}
                onPress={() => {
                  const r = undoRoutePoint(route);
                  setRoute(r.route);
                  setRouteStatus(r.removed ? `已撤销一个点（还剩 ${r.route?.points?.length || 0} 个）。` : '没有可撤销的点。');
                }}
              >
                <Text style={s.chipText}>撤销一点</Text>
              </TouchableOpacity>
            ) : null}
            {route?.points?.length ? (
              <TouchableOpacity
                style={s.chip}
                onPress={() => { setRoute(null); setDrawingRoute(false); setRouteStatus('路线轨迹已清空。'); }}
              >
                <Text style={s.chipText}>清空路线</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={s.row}>
            <Text style={s.miniText}>路线颜色：</Text>
            {ROUTE_COLORS.map((c) => {
              const on = (route?.colorId || 'orange') === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[s.chip, on && s.chipOn]}
                  onPress={() => setRoute((prev) => (prev ? { ...prev, colorId: c.id } : { source: 'hand', colorId: c.id, points: [] }))}
                >
                  <Text style={[s.chipText, on && s.chipTextOn]}><Text style={{ color: c.value }}>●</Text> {c.label}{on ? ' ✓' : ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={[s.input, { minHeight: 64 }]}
            value={routeImportText}
            onChangeText={setRouteImportText}
            placeholder={'粘贴导入：GPX 文本、GeoJSON，或每行一个「纬度,经度」'}
            multiline
          />
          <View style={s.row}>
            <TouchableOpacity
              style={s.chip}
              onPress={() => {
                const r = parseRouteImport(routeImportText, route?.colorId);
                if (!r.route) {
                  setRouteStatus(r.reason === 'empty'
                    ? '先把 GPX / GeoJSON / 经纬度文本粘贴到上面框里。'
                    : r.reason === 'too-few'
                      ? '只读到 1 个有效点，路线至少要 2 个点。'
                      : '没读出有效坐标：支持 GPX 的 trkpt、GeoJSON LineString、每行「纬度,经度」。');
                  return;
                }
                setRoute(r.route);
                setDrawingRoute(false);
                const rl = routeLayout(r.route, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY, bbox });
                const fmt = r.format === 'gpx' ? 'GPX' : r.format === 'geojson' ? 'GeoJSON' : '经纬度行';
                setRouteStatus(`已导入 ${fmt} 路线。${routeSummaryText(r.route, rl)}${r.skipped ? `跳过 ${r.skipped} 条无效记录。` : ''}${r.sampledFrom ? `原轨迹 ${r.sampledFrom} 个点，已均匀抽稀到 ${MAX_ROUTE_POINTS} 个保留形状。` : ''}`);
              }}
            >
              <Text style={s.chipText}>导入路线</Text>
            </TouchableOpacity>
            {routeImportText ? (
              <TouchableOpacity style={s.chip} onPress={() => setRouteImportText('')}>
                <Text style={s.chipText}>清空输入</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {routeStatus ? <Text style={s.status}>{routeStatus}</Text> : null}
          <Text style={s.miniText}>{routeSummaryText(route, routeLayout(route, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY, bbox }))}绿点为起点，路线进预览和全部导出（PNG / PDF / SVG）。坐标口径：手绘按地图相对位置放、不是经纬度，换城市或下载别的地区后停在同一相对位置、不跟随真实地点；导入按 WGS-84 经纬度投影、跟随真实地点，国内高德/腾讯导出的 GCJ-02 坐标不会自动纠偏、会偏几百米，请先转成 WGS-84 再导入。最多 {MAX_ROUTE_POINTS} 个点。</Text>
          <Text style={s.sectionTitle}>6 · 搜地名 / 拖红点（系统地理编码，不联网查库）</Text>
          <View style={s.row}>
            <TextInput style={[s.input, s.flex]} value={query} onChangeText={setQuery} placeholder="输入地名，如 巴黎铁塔、东京塔" returnKeyType="search" onSubmitEditing={searchPlace} />
            <TouchableOpacity style={s.btn} onPress={searchPlace} disabled={searching || downloading}>
              <Text style={s.btnText}>{searching ? '搜索中…' : '定位'}</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.miniText}>红点现在：{pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}（国内系统编码已做 GCJ-02 → WGS-84 纠偏）</Text>
          <View style={s.row}>
            <Text style={s.miniText}>微调红点：</Text>
            <TouchableOpacity style={s.chip} onPress={() => movePinBy(0.0005, 0)}><Text style={s.chipText}>↑</Text></TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={() => movePinBy(-0.0005, 0)}><Text style={s.chipText}>↓</Text></TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={() => movePinBy(0, -0.0005)}><Text style={s.chipText}>←</Text></TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={() => movePinBy(0, 0.0005)}><Text style={s.chipText}>→</Text></TouchableOpacity>
            <Text style={s.miniText}>每次约 50 米</Text>
          </View>
          <View style={s.row}>
            <TouchableOpacity style={s.btn} onPress={() => ensureMapForPin(pin, locationName, true)} disabled={downloading}>
              <Text style={s.btnText}>{downloading ? '下载中…' : '下载此地地图'}</Text>
            </TouchableOpacity>
          </View>
          {downloadStatus ? <Text style={s.status}>{downloadStatus}</Text> : null}
          {cacheInfo ? (
            <Text style={s.miniText}>本地临时地图：{cacheInfo.entries} 张，共 {Math.round(cacheInfo.totalBytes / 1024)} KB（只留当前一张，离开或导出后删除；离线预设不受影响）</Text>
          ) : null}
          {cacheInfo?.byCountry?.length ? (
            <Text style={s.miniText}>按国家：{cacheInfo.byCountry.map((g) => `${g.country} ${g.entries.length} 个`).join(' · ')}</Text>
          ) : null}
          <View style={s.row}>
            <TouchableOpacity style={s.chip} onPress={() => doRequestRegion()}>
              <Text style={s.chipText}>{pinPendingDuplicate ? '红点已在采集待办' : '申请采集此地'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={doClearCache}>
              <Text style={s.chipText}>清空缓存</Text>
            </TouchableOpacity>
          </View>
          {pinPendingDuplicate ? (
            <Text style={s.miniText}>红点位置已在采集待办里：{pinPendingDuplicate.label || '未命名'}（约 1 公里内算同一个，不用重复申请；待办在下方可删）。</Text>
          ) : pinPresetCoverage && pinPresetCoverage.id !== presetId ? (
            <Text style={s.miniText}>红点已被离线预设「{pinPresetCoverage.label}」覆盖，申请采集会和预设重复，一般不用申请。</Text>
          ) : null}
          {pendingRequests.length ? (
            <View>
              <Text style={s.miniText}>采集待办（{pendingRequests.length} 个，只在手机本地，没发到服务器）：</Text>
              {pendingRequests.map((r) => {
                const covered = pendingPresetCoverage(r.center, presetCoverageList);
                return (
                  <View key={r.id} style={s.row}>
                    <Text style={[s.miniText, s.flex]}>· {r.label || '未命名'}（{r.center.lat.toFixed(4)}, {r.center.lng.toFixed(4)}）· {formatRequestedAt(r.requestedAt)}{covered ? ` · 已被预设「${covered.label}」覆盖，可删` : ''}</Text>
                    <TouchableOpacity style={s.chip} onPress={() => doRemoveRequest(r)}>
                      <Text style={s.chipText}>删除</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ) : null}
          <View style={s.row}>
            <TouchableOpacity style={s.chip} onPress={doExportRequests}>
              <Text style={s.chipText}>导出待办 JSON</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.chip} onPress={doClearRequests}>
              <Text style={s.chipText}>清空待办</Text>
            </TouchableOpacity>
          </View>
          {requestsStatus ? <Text style={s.status}>{requestsStatus}</Text> : null}
          <Text style={s.miniText}>申请采集：这地方手机上取不到时，记到本地待办里，下次在电脑上同步时从 Geofabrik 采集补上，不发到任何服务器。导出的 JSON 在 App 本地 wandernote-map-photo/map-requests-export.json，电脑上跑 scripts/build-requested-regions.py 一键采集。</Text>
          <TouchableOpacity style={s.linkBtn} onPress={() => setShowSystemMap(!showSystemMap)}>
            <Text style={s.linkText}>{showSystemMap ? '收起系统地图' : '在系统地图（Apple MapKit）上确认位置 ›'}</Text>
          </TouchableOpacity>
          {showSystemMap ? (
            <MapView
              style={s.systemMap}
              initialRegion={{ latitude: pin.lat, longitude: pin.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
              onPress={(e) => {
                const c = { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude };
                setPin(c);
                ensureMapForPin(c, locationName, false);
              }}
            >
              <Marker coordinate={{ latitude: pin.lat, longitude: pin.lng }} draggable
                onDragEnd={(e) => {
                  const c = { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude };
                  setPin(c);
                  ensureMapForPin(c, locationName, false);
                }} />
            </MapView>
          ) : null}
          <Text style={s.sectionTitle}>7 · 导出（默认高清 PNG，本地，不上传）</Text>
          <View style={s.row}>
            <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={doExportPng} disabled={exporting}>
              <Text style={s.btnText}>导出 PNG（4K）</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.btn} onPress={doBatchExport} disabled={exporting}>
              <Text style={s.btnText}>批量导出（多选照片）</Text>
            </TouchableOpacity>
            {batchRunning ? (
              <TouchableOpacity style={s.chip} onPress={() => { batchCancelRef.current = true; }}>
                <Text style={s.chipText}>取消批量</Text>
              </TouchableOpacity>
            ) : null}
            {bgMode === 'full' ? null : (
              <>
                <TouchableOpacity style={s.btn} onPress={doExportPdf} disabled={exporting}>
                  <Text style={s.btnText}>导出 PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.btn} onPress={doExportFiles} disabled={exporting}>
                  <Text style={s.btnText}>保存 SVG / HTML</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
          {bgMode === 'full' ? (
            <Text style={s.miniText}>全幅背景模式下导出走 PNG（4K），直接抓当前预览，与所见一致；PDF / SVG 按经典上下版式生成，如需用请先切回“经典上下拼贴”。</Text>
          ) : null}
          <Text style={s.miniText}>批量导出：多选最多 {MAX_BATCH_PHOTOS} 张照片，把当前版式（地图 / 风格 / 标题 / 比例 / 红点都不动）逐张套上去生成 PNG，进度看下面状态行，可中途取消；单张失败不中断其余，空间与保存校验每张都跑。批量期间预览会逐张换照片，完成后恢复。</Text>
          {exportStatus ? <Text style={s.status}>{exportStatus}</Text> : null}
          <Text style={s.note}>
            用完就删：每次只取当前一个 0.08×0.06 度的窗口，渲染、导出完就删，不长期存。离线预设按洲分组，只当示例。搜到新地方时先看本地有没有当前这张，没有再去公共免费 OSM 接口取一次；市区太密取不到时，点“申请采集此地”，电脑端会从 Geofabrik 分省包里切出来补上。
          </Text>
          <Text style={s.note}>
            高清 PNG 导出：点“导出 PNG（4K）”，直接抓当前预览（照片 + 线稿 + 文字，
            按比例 4K：3:4 约 2880×3840、4:3 约 3840×2880、1:1 约 3840×3840），
            存到系统相册和 App 本地目录，全程本地、不上传。4K 抓取失败时自动
            降到 2K 再试一次，界面会如实告诉你实际导出的尺寸。PDF / SVG / HTML
            导出仍可用，是同一套版式。
            线稿和文字是矢量重绘，放大后依然锐利；照片的清晰度上限是原照片
            本身的分辨率——原照片低于 4K 时，输出是插值放大，不能说成真 4K。
          </Text>
          <Text style={s.note}>数据：海岸线与道路为 OpenStreetMap 简化矢量（{MAP_PHOTO_ATTRIBUTION}，ODbL），
            海岸线另与 Natural Earth 10m（公共领域）核对；线稿仅作照片装饰，不作导航。</Text>

          <Text style={s.sectionTitle}>8 · 作品集（已导出的地图照片，本地）</Text>
          <Text style={s.miniText}>{portfolioSummaryText(portfolio, formatBytes)}</Text>
          <View style={s.row}>
            <TouchableOpacity style={s.chip} onPress={refreshPortfolio}>
              <Text style={s.chipText}>刷新作品集</Text>
            </TouchableOpacity>
          </View>
          {portfolio.works.slice(0, PORTFOLIO_DISPLAY_LIMIT).map((work) => (
            <View key={work.name} style={s.portfolioRow}>
              {work.kind === 'png' ? (
                <Image
                  source={{ uri: `${FileSystem.documentDirectory}wandernote-map-photo/${work.name}` }}
                  style={s.portfolioThumb}
                  resizeMode="cover"
                />
              ) : (
                <View style={[s.portfolioThumb, s.portfolioThumbText]}>
                  <Text style={s.portfolioKind}>{work.kind.toUpperCase()}</Text>
                </View>
              )}
              <View style={s.flex}>
                <Text style={s.portfolioName} numberOfLines={1}>{PORTFOLIO_KIND_LABEL[work.kind]} · {formatPortfolioTime(work.time)}</Text>
                <Text style={s.miniText} numberOfLines={1}>
                  {work.size != null ? formatBytes(work.size) : '大小未知'} · {work.name}
                </Text>
              </View>
              <TouchableOpacity style={s.chip} onPress={() => shareWork(work)}>
                <Text style={s.chipText}>分享</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.chip} onPress={() => deleteWork(work)}>
                <Text style={s.chipText}>删除</Text>
              </TouchableOpacity>
            </View>
          ))}
          {portfolio.total > PORTFOLIO_DISPLAY_LIMIT ? (
            <Text style={s.miniText}>只显示最新 {PORTFOLIO_DISPLAY_LIMIT} 件，共 {portfolio.total} 件；删掉一些旧的后点“刷新作品集”能看到更早的。</Text>
          ) : null}
          {portfolioStatus ? <Text style={s.status}>{portfolioStatus}</Text> : null}
          <Text style={s.note}>作品集只列 App 本地 wandernote-map-photo/ 里已导出的文件；删除只删本地这份，导出时存进系统相册的副本不受影响。分享走系统分享表，不上传到任何服务器。</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  header: { padding: 16, paddingBottom: 8 },
  back: { color: '#8AB4F8', fontSize: 15, marginBottom: 8 },
  title: { color: '#fff', fontSize: 20, fontWeight: '700' },
  subtitle: { color: '#aaa', fontSize: 13, marginTop: 4 },
  preview: { width: '100%', backgroundColor: '#222', overflow: 'hidden', position: 'relative' },
  photo: { position: 'absolute', left: 0, bottom: 0, width: '100%' },
  photoPlaceholder: { position: 'absolute', left: 0, bottom: 0, width: '100%', backgroundColor: '#2A4A66', alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderText: { color: '#fff', fontSize: 14 },
  mapArea: { position: 'absolute', left: 0, top: 0, width: '100%' },
  // P0-1 full-photo overlay: the wrapper is positioned by left/top (centre
  // minus half the natural size) and holds the map layer at natural size
  // inside a scaled inner View, so the whole layer - lines, labels, pin,
  // title, scale bar - moves and scales as one piece. Opacity is set inline
  // from overlay.opacity; left/top/width/height are set inline too.
  overlayWrap: { position: 'absolute' },
  titleBlock: { position: 'absolute', left: 16, top: 14 },
  titleBlockClassicRight: { position: 'absolute', right: 16, top: 14, alignItems: 'flex-end' },
  titleBlockClassicCenter: { position: 'absolute', left: 0, right: 0, top: 14, alignItems: 'center' },
  cityCoordClassic: { color: '#fff', fontSize: 10, letterSpacing: 2, marginTop: 4, opacity: 0.9, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  ruleClassic: { width: 120, height: 1, marginTop: 8, opacity: 0.8 },
  titleBlockMagRight: { position: 'absolute', right: 16, top: 14, alignItems: 'flex-end' },
  titleBlockMagCenter: { position: 'absolute', left: 0, right: 0, top: 12, alignItems: 'center' },
  // P0-2 data poster (preview geometry mirrors dataTitleSvg in
  // exporter.js: city 20px, sub 11px +4, data 11px +4; frame is the same
  // s.mapFrame as the magazine template).
  titleBlockData: { position: 'absolute', left: 16, top: 14 },
  titleBlockDataRight: { position: 'absolute', right: 16, top: 14, alignItems: 'flex-end' },
  dataGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  dataCell: { height: 28 },
  dataCellLabel: { color: '#fff', fontSize: 8, letterSpacing: 2, opacity: 0.75, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  dataCellValue: { color: '#fff', fontSize: 14, letterSpacing: 1, fontWeight: '600', marginTop: 2, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  dataHeroLabel: { color: '#fff', fontSize: 8, letterSpacing: 2, opacity: 0.75, marginTop: 4, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  dataHero: { color: '#fff', fontSize: 30, letterSpacing: 1, fontWeight: '600', lineHeight: 34, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  cityEnData: { color: '#fff', fontSize: 20, letterSpacing: 3, fontWeight: '600', fontFamily: 'Georgia', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  citySubData: { color: '#fff', fontSize: 11, fontStyle: 'italic', marginTop: 4, opacity: 0.95, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  dataLine: { color: '#fff', fontSize: 11, letterSpacing: 2, marginTop: 4, opacity: 0.9, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  convLine: { color: '#fff', fontSize: 11, letterSpacing: 1, marginTop: 4, opacity: 0.85, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  cityEnMag: { color: '#fff', fontSize: 24, letterSpacing: 4, fontWeight: '600', fontFamily: 'Georgia', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  // Subtitle shadow (v13): white subtitles on dense white road networks
  // were unreadable (road lines cut through the letters, Paris / Tokyo).
  // textShadowColor comes from textShadowColorFor(style) at the render
  // site (dark shadow for light text, light shadow for dark text).
  citySubMag: { color: '#fff', fontSize: 11, fontStyle: 'italic', marginTop: 3, opacity: 0.95, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  cityCoordMag: { color: '#fff', fontSize: 10, letterSpacing: 2, marginTop: 3, opacity: 0.9, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  ruleMag: { height: 1, width: 120, marginTop: 6, opacity: 0.8 },
  // Magazine variants (2026-12-13), geometry mirrors exporter.js:
  // minimal city 15px / sub 10 / coord 9 / rule 72; vertical column
  // right 14 top 14 width 24 (font/lineHeight from verticalTitleMetrics);
  // stamp 88px double ring at left 14 top 14, rotated -8deg.
  cityEnMagMin: { color: '#fff', fontSize: 15, letterSpacing: 3, fontWeight: '600', fontFamily: 'Georgia', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  citySubMagMin: { color: '#fff', fontSize: 10, fontStyle: 'italic', marginTop: 3, opacity: 0.95, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  cityCoordMagMin: { color: '#fff', fontSize: 9, letterSpacing: 1.5, marginTop: 2, opacity: 0.9, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  ruleMagMin: { height: 1, width: 72, marginTop: 5, opacity: 0.8 },
  titleBlockMagVert: { position: 'absolute', right: 14, top: 14, width: 24, alignItems: 'center' },
  cityEnMagVert: { color: '#fff', fontWeight: '600', fontFamily: 'Georgia', textAlign: 'center', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  titleBlockMagVertSub: { position: 'absolute', left: 16, top: 14 },
  magStamp: { position: 'absolute', left: 14, top: 14, width: 88, height: 88, borderWidth: 1.5, borderRadius: 44, opacity: 0.9, transform: [{ rotate: '-8deg' }] },
  magStampInner: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderWidth: 0.75, borderRadius: 39, alignItems: 'center', paddingTop: 16 },
  magStampCity: { color: '#fff', fontSize: 11, letterSpacing: 1, fontWeight: '600', fontFamily: 'Georgia', maxWidth: 76 },
  magStampRule: { height: 0.75, width: 48, marginVertical: 5, opacity: 0.9 },
  magStampDate: { color: '#fff', fontSize: 10, letterSpacing: 1, fontFamily: 'Georgia' },
  magStampCoord: { color: '#fff', fontSize: 6, letterSpacing: 0, opacity: 0.9, marginTop: 2, fontFamily: 'Georgia', maxWidth: 76 },
  // mapFrame colour comes from the style textColor (inline override at the
  // render site), so the preview frame matches the export frame (textColor
  // at 0.7 opacity) on all six styles - previously fixed white, invisible
  // on the light styles and different from PDF/SVG/HTML export.
  mapFrame: { position: 'absolute', left: 8, top: 8, right: 8, bottom: 8, borderWidth: 1 },
  cityEn: { color: '#fff', fontSize: 26, letterSpacing: 6, fontWeight: '600', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  citySub: { color: '#fff', fontSize: 11, letterSpacing: 4, marginTop: 4, opacity: 0.9, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  // Scale bar moved up (v13): it used to sit at bottom: 10, in the same
  // fade-strip row as the OSM attribution (SvgText y = mapHeightPx + 34),
  // so the two overlapped on every screenshot. At bottom: 30 the bar sits
  // on the map's bottom edge and the attribution keeps the strip below it.
  scaleBar: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  scaleLine: { height: 2, backgroundColor: '#fff', marginBottom: 3 },
  scaleText: { color: '#fff', fontSize: 10 },
  hint: { color: '#999', fontSize: 11, textAlign: 'center' },
  belowHint: { color: '#999', fontSize: 11, textAlign: 'center', paddingVertical: 6 },
  section: { padding: 16 },
  sectionTitle: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  groupRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, width: '100%', marginBottom: 6 },
  groupLabel: { color: '#888', fontSize: 12, width: 64 },
  searchInput: { marginBottom: 0, minWidth: 220 },
  presetChipWrap: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  starBtn: { paddingHorizontal: 4, paddingVertical: 8 },
  starText: { color: '#777', fontSize: 16 },
  starTextOn: { color: '#FFC107' },
  btn: { backgroundColor: '#2E7D32', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  btnPrimary: { backgroundColor: '#1565C0' },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  chip: { borderWidth: 1, borderColor: '#555', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: '#ddd', fontSize: 13 },
  chipTextOn: { color: '#000' },
  miniText: { color: '#aaa', fontSize: 12 },
  titleFontSample: { color: '#fff', fontSize: 22, letterSpacing: 3, marginTop: 8, marginBottom: 4 },
  input: { backgroundColor: '#1E1E1E', color: '#fff', borderWidth: 1, borderColor: '#444', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8, fontSize: 14 },
  flex: { flex: 1 },
  linkBtn: { paddingVertical: 8 },
  linkText: { color: '#8AB4F8', fontSize: 14 },
  systemMap: { width: '100%', height: 180, borderRadius: 8, marginTop: 8 },
  status: { color: '#A5D6A7', fontSize: 12, marginTop: 8, lineHeight: 18 },
  note: { color: '#999', fontSize: 12, lineHeight: 18, marginTop: 10 },
  portfolioRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  portfolioThumb: { width: 44, height: 44, borderRadius: 6, backgroundColor: '#222' },
  portfolioThumbText: { alignItems: 'center', justifyContent: 'center' },
  portfolioKind: { color: '#aaa', fontSize: 11, fontWeight: '700' },
  portfolioName: { color: '#eee', fontSize: 13, fontWeight: '600' },
});
