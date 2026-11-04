import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, Modal, KeyboardAvoidingView, Platform, Image, Alert, Share, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { createPhoto, createVideo } from '../lib/models';
import { storeLocalMedia } from '../lib/localMedia';
import { filterDayMemos, normalizeDayMemoTag, sortDayMemos } from '../lib/dayMemoFilters';
import { buildDayShareText } from '../lib/dayShareText';
import { getDayNavigation } from '../lib/dayNavigation';

const TAGS = ['food','scenery','encounter','adventure','stay','transport','shopping','feeling'];
const TAG_LABEL_KEYS = {
  food: 'day_tag_food',
  scenery: 'day_tag_scenery',
  encounter: 'day_tag_encounter',
  adventure: 'day_tag_adventure',
  stay: 'day_tag_stay',
  transport: 'day_tag_transport',
  shopping: 'day_tag_shopping',
  feeling: 'day_tag_feeling',
};
const TAG_COLORS = {
  food: '#FF8C69',
  scenery: '#6BCB77',
  encounter: '#9B8EC4',
  adventure: '#5BC0BE',
  stay: '#FFB347',
  transport: '#64B5F6',
  shopping: '#F06292',
  feeling: '#A8D8EA',
};

export default function DayDetailScreen({ route, navigation, trips, setTrips }) {
  const { tripId, dayDate } = route.params;
  const trip = trips.find(t=>t.id===tripId);
  const day = trip?.days.find(d=>d.date===dayDate);

  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const photoColumns = width >= 900 ? 5 : width >= 600 ? 4 : 3;
  const photoSize = Math.max(64, Math.floor((Math.min(width, 1168) - 48 - (photoColumns - 1) * 8) / photoColumns));
  const [showMemoModal, setShowMemoModal] = useState(false);
  const [editingMemo, setEditingMemo] = useState(null); // null=new, object=edit
  const [memoText, setMemoText] = useState('');
  const [selectedTag, setSelectedTag] = useState('feeling');
  const [selectedMemoFilter, setSelectedMemoFilter] = useState('all');
  const [memoOrder, setMemoOrder] = useState('newest');
  const [previewPhoto, setPreviewPhoto] = useState(null);

  useEffect(() => {
    setSelectedMemoFilter('all');
    setPreviewPhoto(null);
  }, [dayDate]);

  if (!trip||!day) return null;

  const dayNavigation = getDayNavigation(trip.days, dayDate);
  const dayIndex = dayNavigation.index + 1;
  const availableMemoTags = TAGS.filter(tag => day.memos.some(memo => normalizeDayMemoTag(memo.tag) === tag));
  const filteredMemos = sortDayMemos(filterDayMemos(day.memos, selectedMemoFilter), memoOrder);

  const updateDay = (updater) => setTrips(prev=>prev.map(t=>t.id===tripId?{...t,days:t.days.map(d=>d.date===dayDate?updater(d):d)}:t));

  const openNewMemo = () => {
    setEditingMemo(null);
    setMemoText('');
    setSelectedTag('feeling');
    setShowMemoModal(true);
  };

  const openEditMemo = (memo) => {
    setEditingMemo(memo);
    setMemoText(memo.text);
    setSelectedTag(normalizeDayMemoTag(memo.tag));
    setShowMemoModal(true);
  };

  const saveMemo = () => {
    if (!memoText.trim()) return;
    const now = new Date();
    const pad = n=>String(n).padStart(2,'0');
    if (editingMemo) {
      // 编辑模式
      updateDay(d=>({...d,memos:d.memos.map(m=>m.id===editingMemo.id?{...m,text:memoText.trim(),tag:selectedTag}:m)}));
    } else {
      // 新增模式
      updateDay(d=>({...d,memos:[...d.memos,{id:Date.now(),text:memoText.trim(),tag:selectedTag,time:`${pad(now.getHours())}:${pad(now.getMinutes())}`}]}));
    }
    setSelectedMemoFilter('all');
    setShowMemoModal(false);
  };

  const deleteMemo = (memoId) => {
    Alert.alert(t('day_delete_memo'), t('alert_delete_memo_confirm'),[
      {text:t('cancel'),style:'cancel'},
      {text:t('delete'),style:'destructive',onPress:()=>{
        updateDay(d=>({...d,memos:d.memos.filter(m=>m.id!==memoId)}));
        setSelectedMemoFilter('all');
        setShowMemoModal(false);
      }},
    ]);
  };

  const copyMemo = async text => {
    try {
      await Clipboard.setStringAsync(text);
      Alert.alert(t('day_copy_note'), t('day_copy_done'));
    } catch {
      Alert.alert(t('day_copy_note'), t('day_copy_failed'));
    }
  };

  const copyAllDayMemos = async () => {
    await copyMemo(day.memos.map(memo => memo.text).filter(Boolean).join('\n\n'));
  };

  const toggleMemoFavorite = memoId => updateDay(current => ({
    ...current,
    memos: current.memos.map(memo => memo.id === memoId ? { ...memo, isFavorite: !memo.isFavorite } : memo),
  }));

  const duplicateMemo = memo => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    updateDay(current => ({
      ...current,
      memos: [...current.memos, { ...memo, id: Date.now() + Math.random(), time, isFavorite: false }],
    }));
  };


  const pickPhotos = async () => {
    const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status!=='granted') { Alert.alert(t('alert_need_permission'), t('alert_permission_album')); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: 20,
    });
    if (!result.canceled) {
      try {
        const newPhotos = [];
        for (const asset of result.assets) {
          newPhotos.push(createPhoto({ uri: await storeLocalMedia(asset.uri) }));
        }
        updateDay(d=>({...d,photos:[...(d.photos||[]),...newPhotos]}));
      } catch {
        Alert.alert(t('local_save_failed'), t('local_media_failed'));
      }
    }
  };

  const takePhoto = async () => {
    const {status} = await ImagePicker.requestCameraPermissionsAsync();
    if (status!=='granted') { Alert.alert(t('alert_need_permission'), t('alert_permission_camera')); return; }
    const result = await ImagePicker.launchCameraAsync({quality:0.8});
    if (!result.canceled) {
      try {
        const uri = await storeLocalMedia(result.assets[0].uri);
        updateDay(d=>({...d,photos:[...(d.photos||[]),createPhoto({ uri })]}));
      } catch {
        Alert.alert(t('local_save_failed'), t('local_media_failed'));
      }
    }
  };

  const deletePhoto = (photoId) => {
    Alert.alert(t('alert_delete_photo'), t('alert_delete_photo_confirm'),[
      {text:t('cancel'),style:'cancel'},
      {text:t('delete'),style:'destructive',onPress:()=>{
        updateDay(d=>({...d,photos:d.photos.filter(p=>p.id!==photoId)}));
        setPreviewPhoto(null);
      }},
    ]);
  };

  const pickVideos = async () => {
    const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status!=='granted') { Alert.alert(t('alert_need_permission'), t('alert_permission_album')); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsMultipleSelection: true,
      quality: 1,
      selectionLimit: 5,
    });
    if (!result.canceled) {
      try {
        const newVideos = [];
        for (const asset of result.assets) {
          newVideos.push(createVideo({ uri: await storeLocalMedia(asset.uri), duration: asset.duration }));
        }
        updateDay(d=>({...d, videos:[...(d.videos||[]),...newVideos]}));
      } catch {
        Alert.alert(t('local_save_failed'), t('local_media_failed'));
      }
    }
  };

  const deleteVideo = (videoId) => {
    Alert.alert(t('alert_delete_video'), t('alert_delete_video_confirm'),[
      {text:t('cancel'),style:'cancel'},
      {text:t('delete'),style:'destructive',onPress:()=>{
        updateDay(d=>({...d,videos:(d.videos||[]).filter(v=>v.id!==videoId)}));
      }},
    ]);
  };

  const showPhotoOptions = () => Alert.alert(t('day_photo_source'), t('day_photo_source_subtitle'),[
    {text:t('day_photo_album'),onPress:pickPhotos},
    {text:t('day_photo_camera'),onPress:takePhoto},
    {text:t('cancel'),style:'cancel'},
  ]);

  const photos = day.photos||[];
  const hasContent = day.memos.length>0||photos.length>0;
  const shareDay = async () => {
    const message = buildDayShareText({
      trip,
      day,
      dayNumber: dayIndex,
      labels: {
        dayHeading: (number, date) => t('day_share_heading', { day: number, date }),
        photoCount: number => t('day_share_photo_count', { number }),
        source: t('day_share_source'),
        note: t('day_share_note'),
        tags: Object.fromEntries(TAGS.map(tag => [tag, t(TAG_LABEL_KEYS[tag])])),
      },
    });
    try {
      await Share.share({ title: t('day_share_title'), message });
    } catch {
      Alert.alert(t('day_share_title'), t('day_share_failed'));
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D0D" />
      <ScrollView contentContainerStyle={[s.scroll, width >= 600 && s.expandedScroll]}>
        <TouchableOpacity onPress={()=>navigation.goBack()} style={s.backRow}>
          <Text style={s.backText}>← {trip.city}</Text>
        </TouchableOpacity>

        <View style={s.dayHeader}>
          <View>
            <Text style={s.dayNum}>DAY {dayIndex}</Text>
            <Text style={s.dayDate}>{dayDate}</Text>
            <Text style={s.dayWeek}>{day.weekDay}</Text>
          </View>
          <View style={s.dayActions}>
            <TouchableOpacity style={s.actionBtn} onPress={openNewMemo}>
              <Text style={s.actionBtnText}>{`📝 ${t('day_memo')}`}</Text>
            </TouchableOpacity>
            {hasContent && (
              <TouchableOpacity style={s.actionBtn} onPress={shareDay}>
                <Text style={s.actionBtnText}>{`↗ ${t('day_share')}`}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[s.actionBtn,{borderColor:'#4ECDC450',backgroundColor:'#4ECDC415'}]} onPress={showPhotoOptions}>
              <Text style={[s.actionBtnText,{color:'#4ECDC4'}]}>{`📸 ${t('stat_photos')}`}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {dayNavigation.total > 1 && (
          <View style={s.dayNavigation}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('day_previous')}
              disabled={!dayNavigation.previous}
              onPress={() => navigation.setParams({ dayDate: dayNavigation.previous.date })}
              style={[s.dayNavigationButton, !dayNavigation.previous && s.dayNavigationDisabled]}
            >
              <Text style={s.dayNavigationArrow}>‹</Text>
              <Text style={s.dayNavigationLabel}>{t('day_previous')}</Text>
            </TouchableOpacity>
            <Text style={s.dayNavigationPosition}>{t('day_navigation_position', { current: dayIndex, total: dayNavigation.total })}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('day_next')}
              disabled={!dayNavigation.next}
              onPress={() => navigation.setParams({ dayDate: dayNavigation.next.date })}
              style={[s.dayNavigationButton, s.dayNavigationNext, !dayNavigation.next && s.dayNavigationDisabled]}
            >
              <Text style={s.dayNavigationLabel}>{t('day_next')}</Text>
              <Text style={s.dayNavigationArrow}>›</Text>
            </TouchableOpacity>
          </View>
        )}

        {!hasContent ? (
          <View style={s.emptyBox}>
            <View style={s.emptyCard}>
            <Text style={s.emptyEmoji}>✏️</Text>
            <Text style={s.emptyTitle}>{t('day_empty_title')}</Text>
            <Text style={s.emptyText}>{t('day_empty_text')}</Text>
            </View>
            <View style={s.emptyBtns}>
              <TouchableOpacity style={s.emptyBtn} onPress={openNewMemo}><Text style={s.emptyBtnText}>{`📝 ${t('day_write_memo')}`}</Text></TouchableOpacity>
              <TouchableOpacity style={[s.emptyBtn,{borderColor:'#4ECDC450',backgroundColor:'#4ECDC415'}]} onPress={showPhotoOptions}><Text style={[s.emptyBtnText,{color:'#4ECDC4'}]}>{`📸 ${t('day_upload_photo')}`}</Text></TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            {photos.length>0 && (
              <>
                <Text style={s.sectionTitle}>{t('stat_photos')} ({photos.length})</Text>
                <View style={s.photoGrid}>
                  {photos.map((photo,index)=>(
                    <TouchableOpacity key={`photo_${photo.id}_${index}`} onPress={()=>setPreviewPhoto(photo)} onLongPress={()=>deletePhoto(photo.id)}>
                      <Image source={{uri:photo.uri}} style={[s.photoThumb, {width:photoSize,height:photoSize}]} resizeMode="cover"/>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={[s.addPhotoBtn, {width:photoSize,height:photoSize}]} onPress={showPhotoOptions}>
                    <Text style={s.addPhotoBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* 视频功能 v2.0 上线，代码保留暂时隐藏 */}

            {day.memos.length>0 && (
              <>
                <View style={s.memoSectionHeading}>
                  <Text style={[s.sectionTitle,{marginBottom:0}]}>{t('day_travel_memos')} ({selectedMemoFilter === 'all' ? day.memos.length : `${filteredMemos.length}/${day.memos.length}`})</Text>
                  <TouchableOpacity accessibilityRole="button" onPress={copyAllDayMemos} style={s.memoUtilityButton}>
                    <Text style={s.memoUtilityText}>{t('day_copy_all')}</Text>
                  </TouchableOpacity>
                </View>
                <View style={s.memoToolbar}>
                  {(availableMemoTags.length > 1 || day.memos.some(memo => memo.isFavorite)) && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.memoFilterScroll}>
                    <View style={s.memoFilterRow}>
                      {['all', ...(day.memos.some(memo => memo.isFavorite) ? ['favorites'] : []), ...availableMemoTags].map(tag => {
                        const active = selectedMemoFilter === tag;
                        const color = tag === 'all' ? '#4ECDC4' : TAG_COLORS[tag];
                        return (
                          <TouchableOpacity
                            key={tag}
                            accessibilityRole="button"
                            accessibilityState={{selected: active}}
                            onPress={() => setSelectedMemoFilter(tag)}
                            style={[s.memoFilterChip, active && {borderColor: `${color}90`, backgroundColor: `${color}18`}]}
                          >
                            <Text style={[s.memoFilterText, active && {color}]}>
                            {tag === 'all' ? t('day_filter_all') : tag === 'favorites' ? t('day_filter_favorites') : t(TAG_LABEL_KEYS[tag])}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                  )}
                  <TouchableOpacity accessibilityRole="button" onPress={() => setMemoOrder(order => order === 'newest' ? 'oldest' : 'newest')} style={s.memoSortButton}>
                    <Text style={s.memoSortText}>{memoOrder === 'newest' ? '↓' : '↑'} {t(`day_sort_${memoOrder}`)}</Text>
                  </TouchableOpacity>
                </View>
                {filteredMemos.length === 0 ? (
                  <Text style={s.memoFilterEmpty}>{t('day_filter_no_results')}</Text>
                ) : filteredMemos.map(memo=>(
                  <View key={String(memo.id)} style={s.memoCard}>
                    <View style={s.memoTop}>
                      <View style={[s.tagBadge,{backgroundColor:`${TAG_COLORS[normalizeDayMemoTag(memo.tag)]||'#888'}20`,borderColor:`${TAG_COLORS[normalizeDayMemoTag(memo.tag)]||'#888'}50`}]}>
                        <Text style={[s.tagText,{color:TAG_COLORS[normalizeDayMemoTag(memo.tag)]||'#888'}]}>{t(TAG_LABEL_KEYS[normalizeDayMemoTag(memo.tag)] || 'day_tag_feeling')}</Text>
                      </View>
                      <View style={s.memoActions}>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('day_toggle_favorite')} onPress={()=>toggleMemoFavorite(memo.id)}>
                          <Text style={[s.memoActionText, memo.isFavorite && s.memoFavoriteActive]}>{memo.isFavorite ? '★' : '☆'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('day_copy_note')} onPress={()=>copyMemo(memo.text)}>
                          <Text style={s.memoActionText}>⧉</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('day_duplicate_note')} onPress={()=>duplicateMemo(memo)}>
                          <Text style={s.memoActionText}>＋</Text>
                        </TouchableOpacity>
                        <Text style={s.memoTime}>{memo.time}</Text>
                        <Text style={s.editHint}>{t('tap_to_edit')}</Text>
                      </View>
                    </View>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('day_edit_memo')} onPress={()=>openEditMemo(memo)} activeOpacity={0.8}>
                      <Text style={s.memoText}>{memo.text}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* 照片全屏预览 */}
      <Modal visible={!!previewPhoto} transparent animationType="fade">
        <View style={s.photoOverlay}>
          <TouchableOpacity style={s.photoClose} onPress={()=>setPreviewPhoto(null)}>
            <Text style={s.photoCloseText}>✕</Text>
          </TouchableOpacity>
          {previewPhoto && <Image source={{uri:previewPhoto.uri}} style={s.photoFull} resizeMode="contain"/>}
          <TouchableOpacity style={s.photoDeleteBtn} onPress={()=>deletePhoto(previewPhoto?.id)}>
            <Text style={s.photoDeleteText}>{`🗑 ${t('day_delete_photo')}`}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* 新增/编辑感言弹窗 */}
      <Modal visible={showMemoModal} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={[s.overlay, width >= 600 && s.expandedOverlay]}>
          <View style={[s.sheet, width >= 600 && s.expandedSheet]}>
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{editingMemo?t('day_edit_memo'):t('day_add_memo')}</Text>
              <View style={{flexDirection:'row',gap:16}}>
                {editingMemo && (
                  <TouchableOpacity onPress={()=>deleteMemo(editingMemo.id)}>
                    <Text style={{color:'#FF6B6B',fontSize:14}}>{t('delete')}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={()=>setShowMemoModal(false)}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
              </View>
            </View>
            <Text style={s.inputLabel}>{t('day_label_tag')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:16}}>
              <View style={{flexDirection:'row',gap:8}}>
                {TAGS.map(tag=>(
                  <TouchableOpacity key={tag} onPress={()=>setSelectedTag(tag)} style={[s.tagChip,selectedTag===tag&&{backgroundColor:`${TAG_COLORS[tag]}20`,borderColor:`${TAG_COLORS[tag]}60`}]}>
                    <Text style={[s.tagChipText,selectedTag===tag&&{color:TAG_COLORS[tag]}]}>{t(TAG_LABEL_KEYS[tag])}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <Text style={s.inputLabel}>{t('day_label_content')}</Text>
            <TextInput style={[s.input,{height:140,textAlignVertical:'top'}]} placeholder={t("day_memo_placeholder")} placeholderTextColor="#444" multiline value={memoText} onChangeText={setMemoText} autoFocus/>
            <View style={{flexDirection:'row',gap:12}}>
              <TouchableOpacity style={s.cancelBtn} onPress={()=>setShowMemoModal(false)}><Text style={s.cancelText}>{t('cancel')}</Text></TouchableOpacity>
              <TouchableOpacity style={s.confirmBtn} onPress={saveMemo}><Text style={s.confirmText}>{editingMemo?t('save'):t('save')}</Text></TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container:{flex:1,backgroundColor:'#0D0D0D'},
  scroll:{padding:24,paddingBottom:100},
  expandedScroll:{width:'100%',maxWidth:1168,alignSelf:'center'},
  backRow:{marginBottom:20},
  backText:{color:'#D4AF37',fontSize:15},
  dayHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',marginBottom:24},
  dayNavigation:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:-10,marginBottom:20,paddingVertical:10,borderTopWidth:1,borderBottomWidth:1,borderColor:'#262626'},
  dayNavigationButton:{minWidth:94,flexDirection:'row',alignItems:'center',gap:6,paddingVertical:8},
  dayNavigationNext:{justifyContent:'flex-end'},
  dayNavigationDisabled:{opacity:0.3},
  dayNavigationArrow:{fontSize:24,color:'#4ECDC4',lineHeight:26},
  dayNavigationLabel:{fontSize:12,color:'#B8B8B8'},
  dayNavigationPosition:{fontSize:12,color:'#D4AF37'},
  dayNum:{fontSize:11,color:'#D4AF37',letterSpacing:3},
  dayDate:{fontSize:24,color:'#F0EDE8',fontWeight:'300',marginTop:4},
  dayWeek:{fontSize:14,color:'#555',marginTop:4},
  dayActions:{gap:8,alignItems:'flex-end'},
  actionBtn:{borderWidth:1,borderColor:'#D4AF3750',backgroundColor:'#D4AF3715',borderRadius:20,paddingHorizontal:14,paddingVertical:7},
  actionBtnText:{color:'#D4AF37',fontSize:13},
  emptyBox:{alignItems:'center',paddingVertical:24,paddingHorizontal:8},
  emptyCard:{borderWidth:1,borderColor:'#2A2A2A',borderStyle:'dashed',borderRadius:20,padding:32,alignItems:'center',width:'100%',marginBottom:20},
  emptyEmoji:{fontSize:52,marginBottom:16},
  emptyTitle:{fontSize:18,color:'#F0EDE8',fontWeight:'300',marginBottom:8},
  emptyText:{fontSize:14,color:'#444',textAlign:'center',lineHeight:20,marginBottom:20},
  emptyBtns:{flexDirection:'row',gap:10},
  emptyBtn:{borderWidth:1,borderColor:'#D4AF3750',backgroundColor:'#D4AF3715',borderRadius:20,paddingHorizontal:16,paddingVertical:10},
  emptyBtnText:{color:'#D4AF37',fontSize:14},
  sectionTitle:{fontSize:11,color:'#555',letterSpacing:3,textTransform:'uppercase',marginBottom:12},
  memoSectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},
  memoUtilityButton:{borderWidth:1,borderColor:'#4ECDC455',borderRadius:12,paddingHorizontal:10,paddingVertical:6},
  memoUtilityText:{fontSize:11,color:'#4ECDC4'},
  memoToolbar:{flexDirection:'row',alignItems:'center',marginBottom:12},
  photoGrid:{flexDirection:'row',flexWrap:'wrap',gap:4,marginBottom:24},
  photoThumb:{borderRadius:8,backgroundColor:'#1A1A1A'},
  addPhotoBtn:{borderRadius:8,backgroundColor:'#1A1A1A',borderWidth:1,borderColor:'#2A2A2A',alignItems:'center',justifyContent:'center'},
  addPhotoBtnText:{fontSize:28,color:'#444'},
  memoCard:{backgroundColor:'#161616',borderRadius:14,padding:16,marginBottom:10,borderWidth:1,borderColor:'#2A2A2A'},
  memoFilterScroll:{marginBottom:12},
  memoFilterRow:{flexDirection:'row',gap:8},
  memoFilterChip:{paddingHorizontal:12,paddingVertical:7,borderRadius:18,backgroundColor:'#161616',borderWidth:1,borderColor:'#2A2A2A'},
  memoFilterText:{fontSize:12,color:'#777'},
  memoFilterEmpty:{fontSize:13,color:'#777',paddingVertical:10},
  memoSortButton:{paddingVertical:8,paddingLeft:8},
  memoSortText:{fontSize:11,color:'#D4AF37'},
  memoActions:{flexDirection:'row',gap:9,alignItems:'center'},
  memoActionText:{fontSize:17,color:'#777',paddingHorizontal:1},
  memoFavoriteActive:{color:'#D4AF37'},
  memoTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:10},
  tagBadge:{paddingHorizontal:10,paddingVertical:4,borderRadius:8,borderWidth:1},
  tagText:{fontSize:11,letterSpacing:0.5},
  memoTime:{fontSize:11,color:'#444'},
  editHint:{fontSize:10,color:'#444'},
  memoText:{fontSize:15,color:'#C8C4BC',lineHeight:22},
  photoOverlay:{flex:1,backgroundColor:'#000000EE',justifyContent:'center',alignItems:'center'},
  photoClose:{position:'absolute',top:60,right:24,zIndex:10,padding:8},
  photoCloseText:{color:'#FFF',fontSize:24},
  photoFull:{width:'100%',height:'80%'},
  photoDeleteBtn:{position:'absolute',bottom:60,backgroundColor:'#FF4444',paddingHorizontal:24,paddingVertical:12,borderRadius:24},
  photoDeleteText:{color:'#FFF',fontSize:15},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#000000BB'},
  expandedOverlay:{justifyContent:'center',alignItems:'center',padding:24},
  sheet:{backgroundColor:'#111',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:48,borderTopWidth:1,borderColor:'#2A2A2A'},
  expandedSheet:{width:'100%',maxWidth:620,alignSelf:'center',borderRadius:20,borderWidth:1,borderColor:'#2A2A2A'},
  sheetHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:20},
  sheetTitle:{fontSize:20,color:'#F0EDE8',fontWeight:'300'},
  closeBtn:{fontSize:18,color:'#555'},
  inputLabel:{fontSize:11,color:'#555',letterSpacing:2,textTransform:'uppercase',marginBottom:10},
  tagChip:{paddingHorizontal:14,paddingVertical:8,borderRadius:20,backgroundColor:'#1A1A1A',borderWidth:1,borderColor:'#2A2A2A'},
  tagChipText:{fontSize:14,color:'#666'},
  input:{backgroundColor:'#1A1A1A',borderRadius:12,padding:14,color:'#F0EDE8',fontSize:15,marginBottom:20,borderWidth:1,borderColor:'#2A2A2A'},
  videoCard:{backgroundColor:'#161616',borderRadius:12,padding:12,flexDirection:'row',alignItems:'center',gap:12,borderWidth:1,borderColor:'#2A2A2A'},
  videoThumb:{width:56,height:56,borderRadius:10,backgroundColor:'#1A1A1A',alignItems:'center',justifyContent:'center'},
  videoName:{fontSize:14,color:'#F0EDE8'},
  videoDuration:{fontSize:12,color:'#555',marginTop:4},
  cancelBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#1A1A1A',alignItems:'center'},
  cancelText:{color:'#555',fontSize:15},
  confirmBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#D4AF37',alignItems:'center'},
  confirmText:{color:'#0D0D0D',fontSize:15,fontWeight:'700'},
});
