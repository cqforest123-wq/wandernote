import React, { useState, useEffect } from 'react';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Print from 'expo-print';
import { getCityCoords, haversineDistanceKm, formatDistance } from '../lib/cityCoords';
import { fetchCurrentWeather, fetchWeatherForecast, formatTemp, getClothingAdvice } from '../lib/weather';
import { FlatList, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, Modal, KeyboardAvoidingView, Platform, Alert, Image, Share, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { removeLocalPackingListsForTrip } from '../lib/localData';
import { createDay, createPhoto } from '../lib/models';
import { buildTripHighlightsText, buildTripShareText } from '../lib/tripShareText';
import { filterTripDays } from '../lib/tripTimeline';
import { buildTripPhotoGalleryItems } from '../lib/tripPhotoGallery';
import { groupPhotoAssetsByDate } from '../lib/photoImportGrouping';
import { deleteLocalMedia, storeLocalMedia } from '../lib/localMedia';
import { buildTripBookHtml } from '../lib/tripBookHtml';
import { formatTripDate, getTripDayNumber, getTripDurationDays, isTripDateRangeValid, parseTripDate } from '../lib/tripDates';
import DateTimePicker from '@react-native-community/datetimepicker';

const WEEKDAY_KEYS = ['weekday_sun','weekday_mon','weekday_tue','weekday_wed','weekday_thu','weekday_fri','weekday_sat'];

export default function TripDetailScreen({ route, navigation, trips, setTrips }) {
  const { t, i18n } = useTranslation();
  const { width: screenWidth } = useWindowDimensions();
  const { tripId } = route.params;
  const trip = trips.find(t => t.id === tripId);

  const [showAddDay, setShowAddDay] = useState(false);
  const [dayNote, setDayNote] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [timelineQuery, setTimelineQuery] = useState('');
  const [timelineFilter, setTimelineFilter] = useState('all');
  const [timelineOrder, setTimelineOrder] = useState('newest');

  // 编辑旅程名
  const [showEditTrip, setShowEditTrip] = useState(false);
  const [editCity, setEditCity] = useState('');
  const [editEmoji, setEditEmoji] = useState('');
  const [showEditDate, setShowEditDate] = useState(false);
  const [editDateObj, setEditDateObj] = useState(new Date(Date.now() + 7*24*60*60*1000));
  const [editEndDateObj, setEditEndDateObj] = useState(new Date(Date.now() + 10*24*60*60*1000));
  const [enableEditEndDate, setEnableEditEndDate] = useState(false);
  const [editingDatePart, setEditingDatePart] = useState('start');
  const [distance, setDistance] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [weather, setWeather] = useState(null);
  const [useFahrenheit, setUseFahrenheit] = useState(false);
  const [forecast, setForecast] = useState(null);
  const [showPhotoAlbum, setShowPhotoAlbum] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(null);
  const [photoImportGroups, setPhotoImportGroups] = useState(null);
  const [photoImportDate, setPhotoImportDate] = useState(new Date());
  const [showPhotoImportDatePicker, setShowPhotoImportDatePicker] = useState(false);
  const [isImportingPhotos, setIsImportingPhotos] = useState(false);
  const [isExportingBook, setIsExportingBook] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
        const userCoords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        const dest = trip?.coords || getCityCoords(trip?.city);
        if (!dest) return;
        const km = haversineDistanceKm(userCoords, dest);
        setDistance(formatDistance(km));
      } catch (e) {}
    })();
  }, [trip?.coords, trip?.city, i18n.language]);

  useEffect(() => {
    const dest = trip?.coords || getCityCoords(trip?.city);
    if (!dest) return;
    fetchCurrentWeather(dest.lat, dest.lng, 'auto', i18n.language).then(w => {
      if (w) setWeather(w);
    });
    fetchWeatherForecast(dest.lat, dest.lng, 'auto', i18n.language).then(f => {
      if (f) setForecast(f);
    });
  }, [trip?.coords, trip?.city, i18n.language]);

  if (!trip) return null;

  const today = new Date();
  today.setHours(23,59,59,999);
  const plannedEndDate = isTripDateRangeValid(trip.plannedDate, trip.plannedEndDate) ? trip.plannedEndDate : null;
  const plannedTripDuration = getTripDurationDays(trip.plannedDate, trip.plannedEndDate);

  const dateStr = `${selectedDate.getFullYear()}.${String(selectedDate.getMonth()+1).padStart(2,'0')}.${String(selectedDate.getDate()).padStart(2,'0')}`;
  const weekDay = t(WEEKDAY_KEYS[selectedDate.getDay()]);
  const existsAlready = trip.days.find(d => d.date === dateStr);
  const timelineDays = filterTripDays(trip.days, { query: timelineQuery, content: timelineFilter, order: timelineOrder });
  const galleryPhotos = buildTripPhotoGalleryItems(trip);
  const galleryColumns = screenWidth >= 900 ? 5 : screenWidth >= 600 ? 4 : 3;
  const galleryTileSize = Math.max(64, Math.floor((Math.min(screenWidth, 1168) - 48 - (galleryColumns - 1) * 6) / galleryColumns));

  const chooseTripPhotos = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('alert_need_permission'), t('alert_permission_album'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: 100,
      quality: 0.8,
      exif: true,
    });
    if (!result.canceled && result.assets?.length) {
      setPhotoImportDate(new Date());
      setShowPhotoImportDatePicker(false);
      setPhotoImportGroups(groupPhotoAssetsByDate(result.assets));
    }
  };

  const importTripPhotos = async () => {
    if (!photoImportGroups || isImportingPhotos) return;
    setIsImportingPhotos(true);
    const copiedUris = [];
    try {
      const undatedDate = `${photoImportDate.getFullYear()}.${String(photoImportDate.getMonth() + 1).padStart(2, '0')}.${String(photoImportDate.getDate()).padStart(2, '0')}`;
      const photosByDate = new Map();
      for (const group of photoImportGroups) {
        const date = group.date || undatedDate;
        const photos = [];
        for (const asset of group.photos) {
          const uri = await storeLocalMedia(asset.uri);
          copiedUris.push(uri);
          photos.push(createPhoto({ uri }));
        }
        photosByDate.set(date, [...(photosByDate.get(date) || []), ...photos]);
      }
      const additions = [...photosByDate.entries()].map(([date, photos]) => {
        const [year, month, day] = date.split('.').map(Number);
        const weekday = t(WEEKDAY_KEYS[new Date(year, month - 1, day).getDay()]);
        return { date, weekday, photos };
      });
      setTrips(previous => previous.map(currentTrip => {
        if (currentTrip.id !== tripId) return currentTrip;
        const days = [...(currentTrip.days || [])];
        for (const addition of additions) {
          const existingIndex = days.findIndex(item => item.date === addition.date);
          if (existingIndex >= 0) {
            days[existingIndex] = { ...days[existingIndex], photos: [...(days[existingIndex].photos || []), ...addition.photos] };
          } else {
            days.push({ ...createDay({ date: addition.date, weekDay: addition.weekday }), photos: addition.photos });
          }
        }
        return { ...currentTrip, days: days.sort((left, right) => left.date.localeCompare(right.date)) };
      }));
      const photoCount = photoImportGroups.reduce((sum, group) => sum + group.photos.length, 0);
      setPhotoImportGroups(null);
      Alert.alert(t('trip_photo_import_done'), t('trip_photo_import_count', { count: photoCount }));
    } catch {
      await deleteLocalMedia(copiedUris);
      Alert.alert(t('trip_photo_import_failed'), t('local_media_failed'));
    } finally {
      setIsImportingPhotos(false);
    }
  };

  const exportTripBook = async () => {
    if (isExportingBook) return;
    const hasContent = (trip.days || []).some(day =>
      (Array.isArray(day.memos) ? day.memos : []).some(memo => memo?.text?.trim()) || (day.photos || []).length > 0 || (day.videos || []).length > 0
    );
    if (!hasContent) {
      Alert.alert(t('trip_book_export_title'), t('trip_book_no_content'));
      return;
    }
    setIsExportingBook(true);
    try {
      const days = [];
      for (const day of [...trip.days].sort((left, right) => left.date.localeCompare(right.date))) {
        const bookPhotos = [];
        for (const photo of day.photos || []) {
          const uri = typeof photo === 'string' ? photo : photo?.uri;
          if (!uri) continue;
          const image = await ImageManipulator.manipulateAsync(
            uri,
            [{ resize: { width: 1100, height: 1100 } }],
            { compress: 0.68, format: ImageManipulator.SaveFormat.JPEG, base64: true },
          );
          if (image.base64) bookPhotos.push({ base64: image.base64 });
        }
        days.push({ ...day, bookPhotos });
      }
      const html = buildTripBookHtml({
        trip,
        days,
        labels: {
          language: i18n.language,
          title: city => t('trip_book_title', { city }),
          untitled: t('trip_destination_name'),
          day: number => t('trip_book_day', { number }),
          notes: t('trip_book_notes'),
          photos: t('trip_book_photos'),
          videoCount: count => t('trip_book_videos', { count }),
          photoAlt: (city, date) => `${city} ${date}`,
          footer: t('trip_book_footer'),
        },
      });
      const { uri } = await Print.printToFileAsync({ html, margins: { left: 36, top: 36, right: 36, bottom: 36 } });
      await Share.share({ title: t('trip_book_title', { city: trip.city }), url: uri });
    } catch {
      Alert.alert(t('trip_book_export_title'), t('trip_book_export_failed'));
    } finally {
      setIsExportingBook(false);
    }
  };

  const openAddDay = () => {
    setSelectedDate(new Date());
    setDayNote('');
    setShowAddDay(true);
  };

  const openToday = () => {
    const now = new Date();
    const todayDate = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    if (trip.days.some(day => day.date === todayDate)) {
      navigation.navigate('DayDetail', { tripId, dayDate: todayDate });
      return;
    }
    setSelectedDate(now);
    setDayNote('');
    setShowAddDay(true);
  };

  const addDay = () => {
    if (selectedDate > today) { Alert.alert(t('confirm'), t('alert_future_date')); return; }
    if (existsAlready) { setShowAddDay(false); navigation.navigate('DayDetail',{tripId,dayDate:dateStr}); return; }
    const newDay = createDay({
      date: dateStr,
      weekDay,
      memoText: dayNote,
    });
    setTrips(prev=>prev.map(t=>t.id===tripId?{...t,days:[...t.days,newDay].sort((a,b)=>a.date.localeCompare(b.date))}:t));
    setDayNote(''); setShowAddDay(false);
    navigation.navigate('DayDetail',{tripId,dayDate:dateStr});
  };

  const saveEditTrip = () => {
    if (!editCity.trim()) return;
    setTrips(prev=>prev.map(t=>t.id===tripId?{...t,city:editCity.trim(),emoji:editEmoji||t.emoji}:t));
    setShowEditTrip(false);
  };

  const shareTrip = async () => {
    const message = buildTripShareText({
      trip: { ...trip, date: trip.plannedDate || trip.date, plannedEndDate },
      labels: {
        tripDate: (date, endDate) => endDate
          ? t('trip_date_range', { start: date, end: endDate })
          : t('trip_share_date', { date }),
        summary: counts => t('trip_share_summary', counts),
        dayHeading: (number, date) => t('day_share_heading', { day: number, date }),
        photoCount: count => t('day_share_photo_count', { number: count }),
        source: t('trip_share_from'),
        note: t('day_share_note'),
        tags: {
          food: t('day_tag_food'), scenery: t('day_tag_scenery'), encounter: t('day_tag_encounter'),
          adventure: t('day_tag_adventure'), stay: t('day_tag_stay'), transport: t('day_tag_transport'),
          shopping: t('day_tag_shopping'), feeling: t('day_tag_feeling'),
        },
      },
    });
    try {
      await Share.share({ title: t('trip_share_title'), message });
    } catch {
      Alert.alert(t('trip_share_title'), t('day_share_failed'));
    }
  };

  const shareTripHighlights = async () => {
    const message = buildTripHighlightsText({
      trip: { ...trip, date: trip.plannedDate || trip.date, plannedEndDate },
      labels: {
        tripDate: (date, endDate) => endDate
          ? t('trip_date_range', { start: date, end: endDate })
          : t('trip_share_date', { date }),
        dayHeading: (number, date) => t('day_share_heading', { day: number, date }),
        highlightsHeading: t('trip_share_highlights'),
        noHighlights: t('trip_share_no_favorites'),
        source: t('trip_share_from'),
        note: t('day_share_note'),
        tags: {
          food: t('day_tag_food'), scenery: t('day_tag_scenery'), encounter: t('day_tag_encounter'),
          adventure: t('day_tag_adventure'), stay: t('day_tag_stay'), transport: t('day_tag_transport'),
          shopping: t('day_tag_shopping'), feeling: t('day_tag_feeling'),
        },
      },
    });
    try {
      await Share.share({ title: t('trip_share_title'), message });
    } catch {
      Alert.alert(t('trip_share_title'), t('day_share_failed'));
    }
  };

  const deleteTrip = () => {
    if (isDeleting) return; // ignore repeated taps while deleting
    Alert.alert(t('trip_delete'), `${t('trip_delete_confirm').replace('%s', trip.city)}`, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          setIsDeleting(true);
          try {
            await removeLocalPackingListsForTrip(trip.id);
            setTrips(prev => prev.filter(t => t.id !== trip.id));
            navigation.goBack();
          } catch (e) {
            console.error('deleteTrip error:', e.message);
            Alert.alert(t('alert_delete_failed'), e.message || t('alert_network_retry'));
          } finally {
            setIsDeleting(false);
          }
        },
      },
    ]);
  };

  const deleteDay = (dayDate) => {
    Alert.alert(t('alert_delete_day'), t('alert_delete_day_confirm').replace('%s', dayDate),[
      {text:t('cancel'),style:'cancel'},
      {text:t('delete'),style:'destructive',onPress:()=>setTrips(prev=>prev.map(t=>t.id===tripId?{...t,days:t.days.filter(d=>d.date!==dayDate)}:t))},
    ]);
  };

  const openTripDateEditor = () => {
    const start = parseTripDate(trip.plannedDate) || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const end = parseTripDate(trip.plannedEndDate) || new Date(start.getFullYear(), start.getMonth(), start.getDate() + 3);
    setEditDateObj(start);
    setEditEndDateObj(end);
    setEnableEditEndDate(Boolean(trip.plannedEndDate));
    setEditingDatePart('start');
    setShowEditDate(true);
  };

  const saveTripDates = () => {
    const plannedDate = formatTripDate(editDateObj);
    const plannedEndDate = enableEditEndDate ? formatTripDate(editEndDateObj) : null;
    if (!isTripDateRangeValid(plannedDate, plannedEndDate)) {
      Alert.alert(t('trip_dates_title'), t('trip_return_must_follow_departure'));
      return;
    }
    setTrips(previous => previous.map(current => current.id === tripId
      ? { ...current, plannedDate, plannedEndDate }
      : current));
    setShowEditDate(false);
  };

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D0D" />
      <ScrollView contentContainerStyle={[s.scroll, screenWidth >= 600 && s.expandedScroll]}>
        <View style={s.topRow}>
          <TouchableOpacity onPress={()=>navigation.goBack()}><Text style={s.backText}>← {t('back')}</Text></TouchableOpacity>
          <View style={{flexDirection:'row',gap:12}}>
            <TouchableOpacity onPress={shareTrip}><Text style={{color:'#4ECDC4',fontSize:13}}>{t('share')} ↗</Text></TouchableOpacity>
            <TouchableOpacity onPress={deleteTrip}><Text style={s.deleteText}>{t('trip_delete')}</Text></TouchableOpacity>
          </View>
        </View>

        {/* 旅程标题 — 点击可编辑 */}
        <TouchableOpacity style={s.tripHeader} onPress={()=>{setEditCity(trip.city);setShowEditTrip(true);}}>
          <Text style={s.tripEmoji}>{trip.emoji}</Text>
          <View style={{flex:1}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
              <Text style={s.tripCity} numberOfLines={1} ellipsizeMode='tail'>{trip.city}</Text>
              <Text style={s.editHint}>✏️</Text>
            </View>
            <Text style={s.tripMeta}>{trip.country}</Text>
          </View>
        </TouchableOpacity>

        {trip.plannedDate ? (
          <TouchableOpacity onPress={openTripDateEditor} style={{marginBottom:16,flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            <Text style={{fontSize:14,color:'#F0EDE8',fontWeight:'500'}}>✈️ {t('trip_dates_title')}: {plannedEndDate
              ? t('trip_date_range', { start: trip.plannedDate, end: plannedEndDate })
              : trip.plannedDate}{plannedTripDuration ? ` · ${t('trip_duration_label', { days: plannedTripDuration })}` : ''}</Text>
            <Text style={{fontSize:12,color:'#4ECDC4'}}>{t('tap_to_edit')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={openTripDateEditor} style={{marginBottom:16}}>
            <Text style={{fontSize:14,color:'#F0EDE8',fontWeight:'500'}}>✈️ {t('new_trip_departure_countdown')}</Text>
          </TouchableOpacity>
        )}
        {distance && (
          <View style={s.distanceCard}>
            <Text style={s.distanceIcon}>📍</Text>
            <View>
              <Text style={s.distanceLabel}>{t('trip_distance_to_destination')}</Text>
              <Text style={s.distanceValue}>{distance}</Text>
            </View>
          </View>
        )}
        {weather && (
          <TouchableOpacity style={s.weatherCard} onPress={() => setUseFahrenheit(f => !f)}>
            <View style={s.weatherMain}>
              <Text style={s.weatherEmoji}>{weather.emoji}</Text>
              <View style={{flex:1}}>
                <Text style={s.weatherTemp}>{formatTemp(weather.temp, useFahrenheit)}</Text>
                <Text style={s.weatherDesc}>{weather.desc}</Text>
              </View>
              <Text style={s.weatherToggle}>{useFahrenheit ? '°F' : '°C'}</Text>
            </View>
            {getClothingAdvice(weather.temp, weather.temp - 5, weather.code, i18n.language).map((item, i) => (
              <View key={i} style={s.clothingRow}>
                <Text style={s.clothingIcon}>{item.icon}</Text>
                <Text style={s.clothingText}>{item.text}</Text>
              </View>
            ))}
            {forecast && (
              <View style={{marginTop:10,paddingTop:10,borderTopWidth:1,borderTopColor:'#4ECDC420'}}>
                <Text style={{color:'#4ECDC490',fontSize:11,marginBottom:8,letterSpacing:1}}>{t('new_trip_7day_weather')}</Text>
                <View style={{flexDirection:'row',gap:4}}>
                  {forecast.slice(0,7).map((day,i)=>(
                    <View key={i} style={{flex:1,alignItems:'center',gap:2}}>
                      <Text style={{fontSize:10,color:'#555'}}>{i===0?t('today_short'):day.date.slice(5).replace('-','/')}</Text>
                      <Text style={{fontSize:14}}>{day.emoji}</Text>
                      <Text style={{fontSize:10,color:'#4ECDC4'}}>{formatTemp(day.maxTemp, useFahrenheit)}</Text>
                      <Text style={{fontSize:10,color:'#555'}}>{formatTemp(day.minTemp, useFahrenheit)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </TouchableOpacity>
        )}
        <View style={s.statsRow}>
          {[
            [String(trip.days.length),t('stat_days')],
            [String(trip.days.reduce((a,d)=>a+d.memos.length,0)),t('stat_memos')],
            [String(trip.days.reduce((a,d)=>a+(d.photos||[]).length,0)),t('stat_photos')],
            // [String(trip.days.reduce((a,d)=>a+(d.videos||[]).length,0)),'视频'], // v2.0
          ].map(([n,l])=>(
            <View key={l} style={s.statBox}>
              <Text style={s.statNum}>{n}</Text>
              <Text style={s.statLabel}>{l}</Text>
            </View>
          ))}
        </View>

        {galleryPhotos.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${t('trip_photo_album')} ${galleryPhotos.length}`}
            style={s.albumButton}
            onPress={() => { setSelectedPhotoIndex(null); setShowPhotoAlbum(true); }}
          >
            <View style={s.albumIcon}><Text style={s.albumIconText}>▦</Text></View>
            <View style={s.albumCopy}>
              <Text style={s.albumTitle}>{t('trip_photo_album')}</Text>
              <Text style={s.albumSubtitle}>{t('trip_album_count', { count: galleryPhotos.length })}</Text>
            </View>
            <Text style={s.albumArrow}>→</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trip_photo_import')} disabled={isImportingPhotos} style={s.albumButton} onPress={chooseTripPhotos}>
          <View style={s.albumIcon}><Text style={s.albumIconText}>＋</Text></View>
          <View style={s.albumCopy}>
            <Text style={s.albumTitle}>{t('trip_photo_import')}</Text>
            <Text style={s.albumSubtitle}>{t('trip_photo_import_desc')}</Text>
          </View>
          <Text style={s.albumArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trip_book_export')} disabled={isExportingBook} style={s.albumButton} onPress={exportTripBook}>
          <View style={s.albumIcon}><Text style={s.albumIconText}>▤</Text></View>
          <View style={s.albumCopy}>
            <Text style={s.albumTitle}>{t(isExportingBook ? 'trip_book_exporting' : 'trip_book_export')}</Text>
            <Text style={s.albumSubtitle}>{t('trip_book_export_desc')}</Text>
          </View>
          <Text style={s.albumArrow}>↗</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trip_share_highlights')} style={s.albumButton} onPress={shareTripHighlights}>
          <View style={s.albumIcon}><Text style={s.albumIconText}>★</Text></View>
          <View style={s.albumCopy}>
            <Text style={s.albumTitle}>{t('trip_share_highlights')}</Text>
            <Text style={s.albumSubtitle}>{t('trip_share_highlights_desc')}</Text>
          </View>
          <Text style={s.albumArrow}>↗</Text>
        </TouchableOpacity>

        {/* 打包清单入口 */}
        <TouchableOpacity style={s.packingBtn}
          onPress={()=>navigation.navigate('TripMemo',{tripId:trip.id, tripName:trip.city})}>
          <View style={{flex:1}}>
            <Text style={s.packingBtnTitle}>🧳 {t('trip_packing_list')}</Text>
            <Text style={s.packingBtnSub}>{t('trip_packing_subtitle')}</Text>
          </View>
          <Text style={{color:'#4ECDC4',fontSize:18}}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.packingBtn}
          onPress={()=>navigation.navigate('TripBudget',{tripId:trip.id})}>
          <View style={{flex:1}}>
            <Text style={s.packingBtnTitle}>💰 {t('trip_expenses')}</Text>
            <Text style={s.packingBtnSub}>{t('expense_manage_desc')}</Text>
          </View>
          <Text style={{color:'#4ECDC4',fontSize:18}}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.addDayBtn} onPress={openAddDay}>
          <Text style={s.addDayIcon}>+</Text>
          <View>
            <Text style={s.addDayText}>{t('trip_record_today')}</Text>
            <Text style={s.addDayHint}>{`${today.getFullYear()}.${String(today.getMonth()+1).padStart(2,'0')}.${String(today.getDate()).padStart(2,'0')}`} · {t(WEEKDAY_KEYS[today.getDay()])}</Text>
          </View>
        </TouchableOpacity>

        {trip.days.length===0 ? (
          <View style={s.emptyBox}>
            <View style={s.emptyCard}>
              <Text style={s.emptyEmoji}>📖</Text>
              <Text style={s.emptyTitle}>{t('trip_empty_title')}</Text>
              <Text style={s.emptyText}>{t('trip_empty_text')}</Text>
            </View>
          </View>
        ) : (
          <>
            <View style={s.timelineHeading}>
              <Text style={[s.sectionTitle,{marginBottom:0}]}>{t('trip_log')} · {trip.days.length} {t('unit_days', { count: trip.days.length })}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={openToday} style={s.todayJumpButton}>
                <Text style={s.todayJumpText}>{t('trip_jump_today')}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              accessibilityLabel={t('trip_timeline_search')}
              style={s.timelineSearch}
              value={timelineQuery}
              onChangeText={setTimelineQuery}
              placeholder={t('trip_timeline_search')}
              placeholderTextColor="#666"
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            <View style={s.timelineControls}>
              {['all','notes','photos','videos','favorites'].map(filter => {
                const active = timelineFilter === filter;
                return (
                  <TouchableOpacity key={filter} accessibilityRole="button" accessibilityState={{selected:active}}
                    onPress={() => setTimelineFilter(filter)} style={[s.timelineChip, active && s.timelineChipActive]}>
                    <Text style={[s.timelineChipText, active && s.timelineChipTextActive]}>{t(`trip_timeline_${filter}`)}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity accessibilityRole="button" onPress={() => setTimelineOrder(order => order === 'newest' ? 'oldest' : 'newest')} style={s.timelineSort}>
                <Text style={s.timelineSortText}>{timelineOrder === 'newest' ? '↓' : '↑'} {t(`trip_timeline_${timelineOrder}`)}</Text>
              </TouchableOpacity>
            </View>
            {timelineDays.length === 0
              ? <Text style={s.timelineEmpty}>{t('trip_timeline_empty')}</Text>
              : timelineDays.map(day=>{
              const chronologicalIndex = [...trip.days].sort((a,b)=>a.date.localeCompare(b.date)).findIndex(item=>item.date===day.date);
              const tripDayNumber = getTripDayNumber(trip.plannedDate, plannedEndDate, day.date);
              const displayDayNumber = tripDayNumber || chronologicalIndex + 1;
              const photos = day.photos||[];
              const videos = Array.isArray(day.videos) ? day.videos : [];
              const memos = Array.isArray(day.memos) ? day.memos : [];
              return (
                <TouchableOpacity key={day.date} style={s.dayCard}
                  onPress={()=>navigation.navigate('DayDetail',{tripId,dayDate:day.date})}
                  onLongPress={()=>deleteDay(day.date)}>
                  <View style={s.dayLeft}>
                    <Text style={s.dayNumLabel}>DAY</Text>
                    <Text style={s.dayNumBig}>{displayDayNumber}</Text>
                    <Text style={s.dayWeekText}>{tripDayNumber && plannedTripDuration
                      ? `${day.weekDay} · ${t('trip_day_of_total', { total: plannedTripDuration })}`
                      : day.weekDay}</Text>
                  </View>
                  <View style={s.dayRight}>
                    <Text style={s.dayDateText}>{day.date}</Text>
                    {memos.length>0 && <Text style={s.dayPreview} numberOfLines={2}>{memos[0].text}</Text>}
                    {photos.length>0 && (
                      <View style={s.thumbRow}>
                        {photos.slice(0,4).map(p=>(
                          <Image key={String(p.id)} source={{uri:p.uri}} style={s.thumbImg}/>
                        ))}
                        {photos.length>4 && <View style={s.thumbMore}><Text style={s.thumbMoreText}>+{photos.length-4}</Text></View>}
                      </View>
                    )}
                    <View style={s.dayStats}>
                      {memos.length>0 && <Text style={s.dayStat}>📝 {memos.length}</Text>}
                      {photos.length>0 && <Text style={s.dayStat}>📸 {photos.length}</Text>}
                      {videos.length>0 && <Text style={s.dayStat}>🎥 {videos.length}</Text>}
                    </View>
                  </View>
                  <Text style={s.dayArrow}>→</Text>
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>

      <Modal
        visible={showPhotoAlbum}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (selectedPhotoIndex !== null) setSelectedPhotoIndex(null);
          else setShowPhotoAlbum(false);
        }}
      >
        <SafeAreaView style={s.albumScreen}>
          <View style={s.albumHeader}>
            {selectedPhotoIndex === null ? (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('close')} onPress={() => setShowPhotoAlbum(false)} style={s.albumHeaderButton}>
                <Text style={s.albumHeaderButtonText}>✕</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('back')} onPress={() => setSelectedPhotoIndex(null)} style={s.albumHeaderButton}>
                <Text style={s.albumHeaderButtonText}>‹</Text>
              </TouchableOpacity>
            )}
            <View style={s.albumHeaderCopy}>
              <Text style={s.albumHeaderTitle}>{selectedPhotoIndex === null ? t('trip_photo_album') : t('trip_album_photo_count', { current: selectedPhotoIndex + 1, total: galleryPhotos.length })}</Text>
              <Text style={s.albumHeaderSubtitle}>
                {selectedPhotoIndex === null
                  ? t('trip_album_count', { count: galleryPhotos.length })
                  : t('trip_album_day_caption', { day: galleryPhotos[selectedPhotoIndex]?.dayNumber, date: galleryPhotos[selectedPhotoIndex]?.date })}
              </Text>
            </View>
            <View style={s.albumHeaderButton} />
          </View>
          {selectedPhotoIndex === null ? (
            <FlatList
              key={`album-grid-${galleryColumns}`}
              data={galleryPhotos}
              numColumns={galleryColumns}
              keyExtractor={photo => photo.key}
              contentContainerStyle={s.albumGrid}
              columnWrapperStyle={s.albumGridRow}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('trip_album_day_caption', { day: item.dayNumber, date: item.date })}
                  onPress={() => setSelectedPhotoIndex(index)}
                >
                  <Image source={{ uri: item.uri }} style={{ width: galleryTileSize, height: galleryTileSize, ...s.albumThumb }} resizeMode="cover" />
                </TouchableOpacity>
              )}
            />
          ) : (
            <FlatList
              horizontal
              pagingEnabled
              initialScrollIndex={selectedPhotoIndex}
              getItemLayout={(_, index) => ({ length: screenWidth, offset: screenWidth * index, index })}
              data={galleryPhotos}
              keyExtractor={photo => photo.key}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={event => {
                const index = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
                if (index !== selectedPhotoIndex) setSelectedPhotoIndex(index);
              }}
              renderItem={({ item }) => (
                <View style={{ width: screenWidth, flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Image source={{ uri: item.uri }} style={{ width: screenWidth, height: '100%' }} resizeMode="contain" />
                </View>
              )}
            />
          )}
        </SafeAreaView>
      </Modal>

      {/* 记录今天弹窗 — 使用iOS原生日期选择器 */}
      <Modal visible={showAddDay} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={[s.overlay, screenWidth >= 600 && s.expandedOverlay]}>
          <View style={[s.sheet, screenWidth >= 600 && s.expandedSheet]}>
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{t('trip_record_this_day')}</Text>
              <TouchableOpacity onPress={()=>setShowAddDay(false)}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
            </View>

            {/* iOS原生日期滚轮 */}
            <View style={s.pickerContainer}>
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="spinner"
                maximumDate={new Date()}
                minimumDate={new Date(1990,0,1)}
                onChange={(_,date)=>{ if(date) setSelectedDate(date); }}
                locale="zh-CN"
                style={{height:160}}
                textColor="#F0EDE8"
              />
            </View>

            {/* 日期预览 */}
            <View style={s.datePreview}>
              <Text style={s.datePreviewText}>{dateStr}</Text>
              <Text style={s.datePreviewWeek}>{existsAlready?t('trip_already_recorded'):weekDay}</Text>
            </View>

            <Text style={s.inputLabel}>{t('trip_write_optional')}</Text>
            <TextInput
              style={[s.input,{height:72,textAlignVertical:'top'}]}
              placeholder={t("trip_day_note_placeholder")}
              placeholderTextColor="#444"
              multiline
              value={dayNote}
              onChangeText={setDayNote}
            />

            <TouchableOpacity style={s.confirmBtn} onPress={addDay}>
              <Text style={s.confirmText}>{existsAlready?`${t('trip_enter_day')} →`:`${t('new_trip_start_record')} →`}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={photoImportGroups !== null} animationType="slide" transparent onRequestClose={() => { if (!isImportingPhotos) setPhotoImportGroups(null); }}>
        <View style={[s.overlay, screenWidth >= 600 && s.expandedOverlay]}>
          <View style={[s.sheet, screenWidth >= 600 && s.expandedSheet, s.photoImportSheet]}>
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{t('trip_photo_import_review')}</Text>
              <TouchableOpacity disabled={isImportingPhotos} accessibilityLabel={t('cancel')} onPress={() => setPhotoImportGroups(null)}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={s.photoImportList}>
              {(photoImportGroups || []).map((group, index) => (
                <View key={`${group.date || 'undated'}-${index}`} style={s.photoImportRow}>
                  <Text style={s.photoImportDate}>{group.date || t('trip_photo_import_undated')}</Text>
                  <Text style={s.photoImportCount}>{group.photos.length}</Text>
                </View>
              ))}
            </ScrollView>
            {(photoImportGroups || []).some(group => !group.date) && (
              <>
                <Text style={s.inputLabel}>{t('trip_photo_import_undated_date')}</Text>
                <TouchableOpacity style={s.importDateButton} onPress={() => setShowPhotoImportDatePicker(value => !value)}>
                  <Text style={s.importDateText}>{`${photoImportDate.getFullYear()}.${String(photoImportDate.getMonth() + 1).padStart(2, '0')}.${String(photoImportDate.getDate()).padStart(2, '0')}　⌄`}</Text>
                </TouchableOpacity>
                {showPhotoImportDatePicker && <DateTimePicker value={photoImportDate} mode="date" display="spinner" maximumDate={new Date()} locale={i18n.language} onChange={(_, value) => { if (value) setPhotoImportDate(value); }} />}
              </>
            )}
            <Text style={s.photoImportNote}>{t('trip_photo_import_note')}</Text>
            <View style={s.photoImportActions}>
              <TouchableOpacity disabled={isImportingPhotos} style={s.cancelBtn} onPress={() => setPhotoImportGroups(null)}><Text style={s.cancelText}>{t('cancel')}</Text></TouchableOpacity>
              <TouchableOpacity disabled={isImportingPhotos} style={s.confirmBtn} onPress={importTripPhotos}><Text style={s.confirmText}>{t(isImportingPhotos ? 'trip_photo_importing' : 'trip_photo_import_confirm')}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 编辑旅程名弹窗 */}
      <Modal visible={showEditTrip} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={[s.overlay, screenWidth >= 600 && s.expandedOverlay]}>
          <View style={[s.sheet, screenWidth >= 600 && s.expandedSheet]}>
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{t('trip_edit_name')}</Text>
              <TouchableOpacity onPress={()=>setShowEditTrip(false)}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
            </View>
            <Text style={s.inputLabel}>{t('trip_destination_name')}</Text>
            <TextInput
              style={s.input}
              placeholder={t("trip_destination_placeholder")}
              placeholderTextColor="#444"
              value={editCity}
              onChangeText={setEditCity}
              autoFocus
            />
            <Text style={s.inputLabel}>{t('trip_icon')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:16}}>
              <View style={{flexDirection:'row',gap:8}}>
                {['🌍','🗼','🏯','🌋','🏔','🌊','🏝','✈️','🌺','🐢','🦁','🐘','🌅','🎭','🍜','🍣','🏕','🎿','🧗','🗺'].map((e,i)=>(
                  <TouchableOpacity key={i}
                    style={{width:44,height:44,borderRadius:10,backgroundColor:editEmoji===e?'#D4AF3720':'#1A1A1A',borderWidth:1,borderColor:editEmoji===e?'#D4AF37':'#2A2A2A',alignItems:'center',justifyContent:'center'}}
                    onPress={()=>setEditEmoji(e)}>
                    <Text style={{fontSize:22}}>{e}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <View style={{flexDirection:'row',gap:12}}>
              <TouchableOpacity style={s.cancelBtn} onPress={()=>setShowEditTrip(false)}><Text style={s.cancelText}>{t('cancel')}</Text></TouchableOpacity>
              <TouchableOpacity style={s.confirmBtn} onPress={saveEditTrip}><Text style={s.confirmText}>{t('save')}</Text></TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={showEditDate} animationType="slide" transparent>
        <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#000000BB'}}>
          <View style={{backgroundColor:'#111',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:48,borderTopWidth:1,borderColor:'#2A2A2A'}}>
            <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <Text style={{fontSize:20,color:'#F0EDE8',fontWeight:'300'}}>{t('trip_dates_title')}</Text>
              <TouchableOpacity onPress={()=>setShowEditDate(false)}><Text style={{fontSize:18,color:'#555'}}>✕</Text></TouchableOpacity>
            </View>
            <View style={{flexDirection:'row',gap:8,marginBottom:14}}>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: editingDatePart === 'start' }}
                style={{flex:1,padding:11,borderRadius:10,backgroundColor:editingDatePart === 'start' ? '#4ECDC4' : '#1A1A1A',alignItems:'center'}}
                onPress={()=>setEditingDatePart('start')}
              ><Text style={{color:editingDatePart === 'start' ? '#0D0D0D' : '#CCC'}}>{t('trip_departure')}</Text></TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: editingDatePart === 'end' }}
                style={{flex:1,padding:11,borderRadius:10,backgroundColor:editingDatePart === 'end' ? '#4ECDC4' : '#1A1A1A',alignItems:'center'}}
                onPress={()=>{setEnableEditEndDate(true);setEditingDatePart('end');}}
              ><Text style={{color:editingDatePart === 'end' ? '#0D0D0D' : '#CCC'}}>{t('trip_return_date')}</Text></TouchableOpacity>
            </View>
            {enableEditEndDate && (
              <TouchableOpacity style={{alignSelf:'flex-end',marginBottom:8}} onPress={()=>{setEnableEditEndDate(false);setEditingDatePart('start');}}>
                <Text style={{color:'#D4AF37',fontSize:12}}>{t('trip_remove_return_date')}</Text>
              </TouchableOpacity>
            )}
            <View style={{backgroundColor:'#1A1A1A',borderRadius:14,overflow:'hidden',marginBottom:20}}>
              <DateTimePicker
                value={editingDatePart === 'end' ? editEndDateObj : editDateObj}
                mode="date"
                display="spinner"
                minimumDate={editingDatePart === 'end' ? editDateObj : undefined}
                maximumDate={new Date(2035,11,31)}
                onChange={(_,date)=>{ if(date) {
                  if (editingDatePart === 'end') setEditEndDateObj(date);
                  else { setEditDateObj(date); if (editEndDateObj < date) setEditEndDateObj(date); }
                } }}
                locale={i18n.language?.startsWith('zh') ? 'zh-CN' : i18n.language}
                style={{height:160}}
                textColor="#F0EDE8"
              />
            </View>
            <View style={{flexDirection:'row',gap:12}}>
              <TouchableOpacity style={{flex:1,padding:16,borderRadius:14,backgroundColor:'#1A1A1A',alignItems:'center'}} onPress={()=>setShowEditDate(false)}>
                <Text style={{color:'#555',fontSize:15}}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{flex:1,padding:16,borderRadius:14,backgroundColor:'#4ECDC4',alignItems:'center'}} onPress={saveTripDates}>
                <Text style={{color:'#0D0D0D',fontSize:15,fontWeight:'700'}}>{t('save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container:{flex:1,backgroundColor:'#0D0D0D'},
  scroll:{padding:24,paddingBottom:100},
  expandedScroll:{width:'100%',maxWidth:1168,alignSelf:'center'},
  topRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:20},
  backText:{color:'#D4AF37',fontSize:15},
  deleteText:{color:'#FF6B6B',fontSize:13},
  tripHeader:{flexDirection:'row',alignItems:'center',gap:16,marginBottom:24},
  tripEmoji:{fontSize:48},
  tripCity:{fontSize:28,color:'#F0EDE8',fontWeight:'300'},
  editHint:{fontSize:16,color:'#444'},
  tripMeta:{fontSize:14,color:'#555',marginTop:4},
  statsRow:{flexDirection:'row',gap:12,marginBottom:24},
  statBox:{flex:1,backgroundColor:'#161616',borderRadius:12,padding:14,alignItems:'center',borderWidth:1,borderColor:'#242424'},
  statNum:{fontSize:22,color:'#D4AF37',fontWeight:'300'},
  statLabel:{fontSize:10,color:'#555',marginTop:4},
  albumButton:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:'#161616',borderWidth:1,borderColor:'#292929',borderRadius:12,padding:12,marginTop:-8,marginBottom:24},
  albumIcon:{width:38,height:38,borderRadius:9,backgroundColor:'#4ECDC418',alignItems:'center',justifyContent:'center'},
  albumIconText:{color:'#4ECDC4',fontSize:22},
  albumCopy:{flex:1},
  albumTitle:{fontSize:14,color:'#F0EDE8'},
  albumSubtitle:{fontSize:12,color:'#777',marginTop:3},
  albumArrow:{fontSize:18,color:'#4ECDC4'},
  photoImportSheet:{maxHeight:'88%'},photoImportList:{maxHeight:300,marginBottom:12},photoImportRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#242424'},photoImportDate:{flex:1,color:'#DDD',fontSize:13},photoImportCount:{color:'#4ECDC4',fontSize:12},photoImportNote:{fontSize:12,color:'#777',lineHeight:18,marginVertical:12},importDateButton:{padding:11,backgroundColor:'#1A1A1A',borderRadius:9,marginBottom:8},importDateText:{fontSize:13,color:'#CCC'},photoImportActions:{flexDirection:'row',gap:10,marginTop:8},
  albumScreen:{flex:1,backgroundColor:'#0D0D0D'},
  albumHeader:{minHeight:64,paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#242424'},
  albumHeaderButton:{width:40,height:44,alignItems:'center',justifyContent:'center'},
  albumHeaderButtonText:{fontSize:24,color:'#F0EDE8'},
  albumHeaderCopy:{flex:1,alignItems:'center'},
  albumHeaderTitle:{fontSize:16,color:'#F0EDE8',fontWeight:'500'},
  albumHeaderSubtitle:{fontSize:12,color:'#777',marginTop:3},
  albumGrid:{paddingHorizontal:18,paddingTop:14,paddingBottom:24},
  albumGridRow:{gap:6,marginBottom:6},
  albumThumb:{backgroundColor:'#1A1A1A',borderRadius:4},
  emptyCard: { borderWidth:1, borderColor:'#2A2A2A', borderStyle:'dashed', borderRadius:20, padding:32, alignItems:'center', width:'100%' },
  emptyTitle: { fontSize:18, color:'#F0EDE8', fontWeight:'300', marginBottom:8 },
  emptyText: { fontSize:14, color:'#444', textAlign:'center', lineHeight:20 },
  emptyHint: { fontSize:13, color:"#333", marginTop:6 },
  sectionTitle: { fontSize:13, color:"#555", letterSpacing:2, marginBottom:12, marginTop:8 },
  timelineHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8,marginBottom:12},
  todayJumpButton:{borderWidth:1,borderColor:'#4ECDC455',borderRadius:14,paddingHorizontal:12,paddingVertical:7},
  todayJumpText:{fontSize:12,color:'#4ECDC4'},
  timelineSearch:{backgroundColor:'#161616',borderRadius:10,paddingHorizontal:12,paddingVertical:10,color:'#F0EDE8',fontSize:14,borderWidth:1,borderColor:'#2A2A2A',marginBottom:10},
  timelineControls:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7,marginBottom:14},
  timelineChip:{borderWidth:1,borderColor:'#2A2A2A',borderRadius:14,paddingHorizontal:10,paddingVertical:6},
  timelineChipActive:{borderColor:'#4ECDC477',backgroundColor:'#4ECDC418'},
  timelineChipText:{fontSize:11,color:'#888'},
  timelineChipTextActive:{color:'#4ECDC4'},
  timelineSort:{marginLeft:'auto',paddingVertical:6,paddingHorizontal:3},
  timelineSortText:{fontSize:11,color:'#D4AF37'},
  timelineEmpty:{fontSize:13,color:'#777',textAlign:'center',paddingVertical:18},
  packingBtn: { flexDirection:'row', alignItems:'center', backgroundColor:'#4ECDC410', borderWidth:1, borderColor:'#4ECDC430', borderRadius:16, padding:16, marginBottom:12 },
  packingBtnTitle: { fontSize:15, color:'#4ECDC4', fontWeight:'400', marginBottom:3 },
  packingBtnSub: { fontSize:12, color:'#4ECDC460' },
  addDayBtn:{backgroundColor:'#D4AF3715',borderWidth:1,borderColor:'#D4AF3740',borderRadius:14,padding:18,flexDirection:'row',alignItems:'center',gap:14,marginBottom:28},
  addDayIcon:{fontSize:28,color:'#D4AF37'},
  addDayText:{fontSize:16,color:'#D4AF37'},
  addDayHint:{fontSize:12,color:'#666',marginTop:3},
  distanceCard: { flexDirection:'row', alignItems:'center', gap:14, backgroundColor:'#4ECDC415', borderWidth:1, borderColor:'#4ECDC430', borderRadius:14, padding:14, marginBottom:16 },
  weatherCard: { backgroundColor:'#0D2B28', borderWidth:1, borderColor:'#4ECDC430', borderRadius:14, padding:14, marginBottom:16 },
  weatherMain: { flexDirection:'row', alignItems:'center', gap:12, marginBottom:8 },
  weatherEmoji: { fontSize:36 },
  weatherTemp: { fontSize:28, color:'#4ECDC4', fontWeight:'300' },
  weatherDesc: { fontSize:13, color:'#4ECDC490', marginTop:2 },
  weatherToggle: { color:'#4ECDC450', fontSize:12, alignSelf:'flex-start' },
  clothingRow: { flexDirection:'row', alignItems:'center', gap:8, paddingVertical:4 },
  clothingIcon: { fontSize:16, width:24 },
  clothingText: { fontSize:13, color:'#888' },
  distanceIcon: { fontSize:28 },
  distanceLabel: { fontSize:11, color:'#4ECDC490', marginBottom:2 },
  distanceValue: { fontSize:22, color:'#4ECDC4', fontWeight:'300' },
  emptyBox:{alignItems:'center',paddingVertical:48},
  emptyEmoji:{fontSize:48,marginBottom:12},
  dayCard:{backgroundColor:'#161616',borderRadius:14,padding:16,marginBottom:10,flexDirection:'row',alignItems:'flex-start',gap:14,borderWidth:1,borderColor:'#242424'},
  dayLeft:{width:48,alignItems:'center',paddingTop:2},
  dayNumLabel:{fontSize:9,color:'#D4AF37',letterSpacing:2},
  dayNumBig:{fontSize:22,color:'#D4AF37',fontWeight:'300'},
  dayWeekText:{fontSize:10,color:'#444',marginTop:2},
  dayRight:{flex:1},
  dayDateText:{fontSize:12,color:'#555',marginBottom:4},
  dayPreview:{fontSize:13,color:'#888',lineHeight:18,marginBottom:8},
  thumbRow:{flexDirection:'row',gap:4,marginBottom:8},
  thumbImg:{width:44,height:44,borderRadius:6,backgroundColor:'#2A2A2A'},
  thumbMore:{width:44,height:44,borderRadius:6,backgroundColor:'#2A2A2A',alignItems:'center',justifyContent:'center'},
  thumbMoreText:{color:'#888',fontSize:11},
  dayStats:{flexDirection:'row',gap:10},
  dayStat:{fontSize:12,color:'#555'},
  dayArrow:{color:'#333',fontSize:16,paddingTop:2},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#000000BB'},
  expandedOverlay:{justifyContent:'center',alignItems:'center',padding:24},
  sheet:{backgroundColor:'#111',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:48,borderTopWidth:1,borderColor:'#2A2A2A'},
  expandedSheet:{width:'100%',maxWidth:620,alignSelf:'center',borderRadius:20,borderWidth:1,borderColor:'#2A2A2A'},
  sheetHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:16},
  sheetTitle:{fontSize:20,color:'#F0EDE8',fontWeight:'300'},
  closeBtn:{fontSize:18,color:'#555'},
  pickerContainer:{backgroundColor:'#1A1A1A',borderRadius:14,marginBottom:16,overflow:'hidden'},
  datePreview:{flexDirection:'row',justifyContent:'center',gap:12,alignItems:'center',marginBottom:16,backgroundColor:'#D4AF3715',borderRadius:12,padding:12,borderWidth:1,borderColor:'#D4AF3740'},
  datePreviewText:{fontSize:18,color:'#D4AF37',fontWeight:'300'},
  datePreviewWeek:{fontSize:13,color:'#888'},
  inputLabel:{fontSize:11,color:'#555',letterSpacing:2,textTransform:'uppercase',marginBottom:10},
  input:{backgroundColor:'#1A1A1A',borderRadius:12,padding:14,color:'#F0EDE8',fontSize:15,marginBottom:20,borderWidth:1,borderColor:'#2A2A2A'},
  confirmBtn:{backgroundColor:'#D4AF37',borderRadius:14,padding:16,alignItems:'center'},
  confirmText:{color:'#0D0D0D',fontSize:15,fontWeight:'700'},
  cancelBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#1A1A1A',alignItems:'center'},
  cancelText:{color:'#555',fontSize:15},
});
