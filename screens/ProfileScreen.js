import React, { useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View, Alert, Modal, Image, TextInput, Linking, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { preserveExistingMedia, storeLocalMedia, listLocalMedia, deleteLocalMedia } from '../lib/localMedia';
import { ENABLE_MAP_PHOTO_TRIAL } from '../lib/featureFlags';
import { loadLocalMemos } from '../lib/localData';
import { deleteStagedArchiveMedia, pickLocalArchive, resolveArchiveMediaReferences, shareLocalArchive, stageArchiveMedia } from '../lib/localArchiveFiles';
import { localArchiveErrorKey } from '../lib/localArchiveErrors';
import appConfig from '../app.json';

export default function ProfileScreen({ trips, clearLocalRecords, restoreLocalRecords, navigation }) {
  const { t, i18n } = useTranslation();
  const [currentLang, setCurrentLang] = useState(i18n.language);

  const LANGS = [
    { code: 'zh', label: '中文' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'fr', label: 'Français' },
    { code: 'es', label: 'Español' },
    { code: 'th', label: 'ภาษาไทย' },
  ];

  const [showLangModal, setShowLangModal] = useState(false);
  const currentLangLabel = LANGS.find(l => currentLang.startsWith(l.code))?.label || 'English';
  const selectLanguage = async (code) => {
    try {
      await i18n.changeLanguage(code);
      await AsyncStorage.setItem('@wandernote_language', code);
      setCurrentLang(code);
      setShowLangModal(false);
    } catch (e) {
      Alert.alert(t('profile_language_switch_failed'), e.message || t('profile_try_later'));
    }
  };
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [nickname, setNickname] = useState('');
  const [avatarUri, setAvatarUri] = useState(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [archivePreview, setArchivePreview] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);

  React.useEffect(() => {
    const loadProfile = async () => {
      try {
        const localNick = await AsyncStorage.getItem('@wn_nickname');
        if (localNick) setNickname(localNick);

        const localAvatar = await AsyncStorage.getItem('@wn_avatar');
        if (localAvatar) {
          const preserved = await preserveExistingMedia(localAvatar);
          setAvatarUri(preserved);
          if (preserved !== localAvatar) await AsyncStorage.setItem('@wn_avatar', preserved);
        }
      } catch (e) {
      } finally {
        setProfileLoaded(true);
      }
    };

    loadProfile();
  }, []);

  const saveProfile = async (newNick, newAvatar) => {
    try {
      if (newNick !== undefined) {
        const cleanNick = String(newNick || '').trim();
        await AsyncStorage.setItem('@wn_nickname', cleanNick);
        setNickname(cleanNick);
      }
      if (newAvatar !== undefined) {
        await AsyncStorage.setItem('@wn_avatar', newAvatar);
        setAvatarUri(newAvatar);
      }
      return true;
    } catch {
      Alert.alert(t('local_save_failed'), t('local_save_failed_desc'));
      return false;
    }
  };

  const pickAvatar = async () => {
    const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if(status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({quality:0.8,allowsEditing:true,aspect:[1,1]});
    if (!result.canceled) {
      try {
        await saveProfile(undefined, await storeLocalMedia(result.assets[0].uri));
      } catch {
        Alert.alert(t('local_save_failed'), t('local_media_failed'));
      }
    }
  };

  const showArchiveError = error => {
    const message = String(error?.message || error || '');
    if (/cancel/i.test(message)) return;
    Alert.alert(t('profile_archive_title'), t(localArchiveErrorKey(error)));
  };

  const exportArchive = async () => {
    if (archiveBusy || !profileLoaded) return;
    setArchiveBusy(true);
    try {
      const memos = await loadLocalMemos();
      await shareLocalArchive({ trips, memos, nickname, avatarUri, title: t('profile_archive_title') });
    } catch (error) {
      showArchiveError(error);
    } finally {
      setArchiveBusy(false);
    }
  };

  const selectArchive = async () => {
    if (archiveBusy) return;
    setArchiveBusy(true);
    try {
      const archive = await pickLocalArchive();
      setArchivePreview(archive);
    } catch (error) {
      showArchiveError(error);
    } finally {
      setArchiveBusy(false);
    }
  };

  const confirmArchiveImport = async () => {
    if (!archivePreview || archiveBusy) return;
    setArchiveBusy(true);
    let staged = [];
    try {
      const mediaStage = await stageArchiveMedia(archivePreview.media);
      staged = mediaStage.created;
      const restored = {
        trips: resolveArchiveMediaReferences(archivePreview.trips, mediaStage.idToUri),
        memos: archivePreview.memos,
        nickname: archivePreview.nickname,
        avatarUri: archivePreview.avatarUri
          ? resolveArchiveMediaReferences(archivePreview.avatarUri, mediaStage.idToUri)
          : null,
      };
      const saved = await restoreLocalRecords(restored);
      if (!saved) throw new Error('Archive restore did not complete');
      setNickname(restored.nickname);
      setAvatarUri(restored.avatarUri);
      setArchivePreview(null);
      setShowArchiveModal(false);
      Alert.alert(t('profile_archive_done_title'), t('profile_archive_done_message'));
    } catch (error) {
      await deleteStagedArchiveMedia(staged);
      showArchiveError(error);
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleClearLocalData = () => {
    if (isClearing) return;
    Alert.alert(t('profile_clear_local_data_title'), t('profile_clear_local_data_message'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('profile_clear_local_data_confirm'),
        style: 'destructive',
        onPress: async () => {
          setIsClearing(true);
          try {
            const mediaToDelete = await listLocalMedia();
            await clearLocalRecords();
            setNickname('');
            setAvatarUri(null);
            const finishMediaCleanup = async () => {
              try {
                // Retry only this reset's files, never media created after it.
                await deleteLocalMedia(mediaToDelete);
                Alert.alert(t('profile_clear_local_data_done_title'), t('profile_clear_local_data_done_message'));
              } catch {
                Alert.alert(t('profile_clear_local_data_done_title'), t('local_media_cleanup_failed'), [
                  { text: t('local_retry'), onPress: finishMediaCleanup },
                  { text: t('cancel'), style: 'cancel' },
                ]);
              }
            };
            await finishMediaCleanup();
          } catch {
            Alert.alert(t('local_save_failed'), t('local_save_failed_desc'));
          } finally {
            setIsClearing(false);
          }
        },
      },
    ]);
  };

  const totalDays = trips.reduce((a,t)=>a+t.days.length,0);
  const totalMemos = trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+d.memos.length,0),0);
  const totalPhotos = trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+(d.photos||[]).length,0),0);
  const totalVideos = trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+(d.videos||[]).length,0),0);

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D0D" />
      <ScrollView contentContainerStyle={s.scroll}>

        <View style={s.header}>
          <TouchableOpacity onPress={pickAvatar} style={s.avatarWrap}>
            {avatarUri ? (
              <Image source={{uri:avatarUri}} style={s.avatarImg}/>
            ) : (
              <View style={s.avatar}>
                <Text style={s.avatarText}>{nickname?nickname[0].toUpperCase():'W'}</Text>
              </View>
            )}
            <View style={s.avatarEditBadge}><Text style={{fontSize:10}}>✏️</Text></View>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>setShowEditProfile(true)}>
            <Text style={s.nicknameText}>{nickname || t('profile_set_nickname')}</Text>
          </TouchableOpacity>
          <View style={s.planBadge}>
            <Text style={s.planText}>{t('profile_free')}</Text>
          </View>
        </View>

        <View style={s.statsGrid}>
          {[
            [String(trips.length),t('profile_stat_trips'),''],
            [String(totalDays),t('profile_stat_days'),''],
            [String(totalMemos),t('profile_stat_memos'),''],
            [String(totalPhotos),t('profile_stat_photos'),''],
            [String(totalVideos),t('profile_stat_videos'),''],
          ].map(([n,l,limit])=>(
            <View key={l} style={s.statBox}>
              <Text style={s.statNum}>{n}{limit?<Text style={s.statLimit}>/{limit}</Text>:null}</Text>
              <Text style={s.statLabel}>{l}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity style={s.reportCard} onPress={()=>navigation.navigate('YearReport')}>
          <View>
            <Text style={s.reportTitle}>📊 {t('profile_year_report')}</Text>
            <Text style={s.reportDesc}>{t('profile_year_report_desc')}</Text>
          </View>
          <Text style={s.reportArrow}>→</Text>
        </TouchableOpacity>
        {ENABLE_MAP_PHOTO_TRIAL && (
          <TouchableOpacity style={s.reportCard} onPress={()=>navigation.navigate('MapPhoto')}>
            <View>
              <Text style={s.reportTitle}>🗺 地图照片 · 试用</Text>
              <Text style={s.reportDesc}>照片 + 本地线稿地图，不联网、不拼瓦片</Text>
            </View>
            <Text style={s.reportArrow}>→</Text>
          </TouchableOpacity>
        )}


        <Text style={s.sectionTitle}>{t('local_storage_title')}</Text>
        <Text style={s.localNotice}>{t('local_storage_notice')}</Text>
        {Platform.OS === 'ios' && (
          <>
            <Text style={s.sectionTitle}>{t('profile_local_archive')}</Text>
            <View style={s.settingList}>
              <TouchableOpacity accessibilityRole="button" style={s.settingRow} onPress={() => { setArchivePreview(null); setShowArchiveModal(true); }}>
                <Text style={s.settingIcon}>⇄</Text>
                <Text style={s.settingLabel}>{t('profile_archive_title')}</Text>
                <Text style={s.settingArrow}>→</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
        <Text style={s.sectionTitle}>{t('profile_account_settings')}</Text>
        <View style={s.settingList}>
          <TouchableOpacity style={s.settingRow} onPress={()=>setShowLangModal(true)}>
            <Text style={s.settingIcon}>🌐</Text>
            <Text style={s.settingLabel}>{currentLangLabel}</Text>
            <Text style={s.settingArrow}>→</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.settingRow} onPress={()=>Linking.openURL('mailto:predestina@msn.com')}>
            <Text style={s.settingIcon}>📧</Text>
            <Text style={s.settingLabel}>{t('profile_contact')}</Text>
            <Text style={s.settingArrow}>→</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.settingRow} onPress={()=>Linking.openURL('https://cqforest123-wq.github.io/wandernote/privacy-policy.html')}>
            <Text style={s.settingIcon}>🔐</Text>
            <Text style={s.settingLabel}>{t('profile_privacy_policy')}</Text>
            <Text style={s.settingArrow}>→</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.settingRow} onPress={()=>Linking.openURL('https://apps.apple.com/app/id6769281736?action=write-review')}>
            <Text style={s.settingIcon}>⭐</Text>
            <Text style={s.settingLabel}>{t('profile_rate_app')}</Text>
            <Text style={s.settingArrow}>→</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.settingRow} disabled={isClearing} onPress={handleClearLocalData}>
            <Text style={s.settingIcon}>🗑️</Text>
            <Text style={[s.settingLabel, { color: '#D07A7A' }]}>{t('profile_clear_local_data')}</Text>
            <Text style={s.settingArrow}>→</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.version}>WanderNote v{appConfig.expo.version} · {t('profile_version_slogan')}</Text>
      </ScrollView>

      <Modal visible={showEditProfile} animationType="slide" transparent>
        <View style={s.overlay}>
          <TouchableOpacity style={{flex:1}} onPress={()=>setShowEditProfile(false)}/>
          <View style={s.editSheet}>
            <Text style={s.editTitle}>{t('profile_edit_nickname')}</Text>
            <TextInput
              style={s.editInput}
              placeholder={t("profile_nickname_placeholder")}
              placeholderTextColor="#444"
              value={nickname}
              onChangeText={text=>setNickname(text)}
              autoFocus
              maxLength={20}
              returnKeyType="done"
            />
            <View style={{flexDirection:'row',gap:12,marginTop:8}}>
              <TouchableOpacity style={s.editCancelBtn} onPress={()=>setShowEditProfile(false)}>
                <Text style={{color:'#555',fontSize:15}}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.editSaveBtn} onPress={async ()=>{if (await saveProfile(nickname)) setShowEditProfile(false);}}>
                <Text style={{color:'#0D0D0D',fontSize:15,fontWeight:'700'}}>{t('save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 语言选择弹窗 */}
      <Modal visible={showLangModal} animationType="slide" transparent>
        <View style={s.overlay}>
          <TouchableOpacity style={{flex:1}} onPress={()=>setShowLangModal(false)}/>
          <View style={s.editSheet}>
            <Text style={s.editTitle}>{t('profile_select_language')}</Text>
            {LANGS.map(lang=>(
              <TouchableOpacity key={lang.code}
                style={{paddingVertical:14,borderBottomWidth:1,borderBottomColor:'#222',flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}
                onPress={()=>selectLanguage(lang.code)}>
                <Text style={{color:'#F0EDE8',fontSize:16}}>{lang.label}</Text>
                {currentLang.startsWith(lang.code) && <Text style={{color:'#D4AF37',fontSize:16}}>✓</Text>}
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={s.editCancelBtn} onPress={()=>setShowLangModal(false)}>
              <Text style={{color:'#555',fontSize:15,textAlign:'center'}}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showArchiveModal} animationType="slide" transparent onRequestClose={() => { if (!archiveBusy) { setShowArchiveModal(false); setArchivePreview(null); } }}>
        <View style={s.overlay}>
          <TouchableOpacity disabled={archiveBusy} style={{flex:1}} onPress={() => { setShowArchiveModal(false); setArchivePreview(null); }}/>
          <View style={s.archiveSheet}>
            <View style={s.archiveHeader}>
              <Text style={s.archiveTitle}>{t(archivePreview ? 'profile_archive_import' : 'profile_archive_title')}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('close')} disabled={archiveBusy} onPress={() => { setShowArchiveModal(false); setArchivePreview(null); }}><Text style={s.close}>×</Text></TouchableOpacity>
            </View>
            <Text style={s.archiveDescription}>{t(archivePreview ? 'profile_archive_replace_warning' : 'profile_archive_description')}</Text>
            {archivePreview ? (
              <>
                <Text style={s.archivePreview}>{t('profile_archive_preview', {
                  trips: archivePreview.trips.length,
                  days: archivePreview.trips.reduce((sum, trip) => sum + (trip.days || []).length, 0),
                  memos: archivePreview.memos.length,
                  photos: archivePreview.trips.reduce((sum, trip) => sum + (trip.days || []).reduce((daySum, day) => daySum + (day.photos || []).length, 0), 0),
                  videos: archivePreview.trips.reduce((sum, trip) => sum + (trip.days || []).reduce((daySum, day) => daySum + (day.videos || []).length, 0), 0),
                })}</Text>
                <TouchableOpacity accessibilityRole="button" disabled={archiveBusy} onPress={confirmArchiveImport} style={s.archivePrimary}>
                  {archiveBusy ? <ActivityIndicator color="#0D0D0D"/> : <Text style={s.archivePrimaryText}>{t('profile_archive_confirm')}</Text>}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity accessibilityRole="button" disabled={archiveBusy || !profileLoaded} onPress={exportArchive} style={s.archivePrimary}>
                  {archiveBusy || !profileLoaded ? <ActivityIndicator color="#0D0D0D"/> : <Text style={s.archivePrimaryText}>{t('profile_archive_export')}</Text>}
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={archiveBusy} onPress={selectArchive} style={s.archiveSecondary}>
                  {archiveBusy ? <ActivityIndicator color="#AAA"/> : <Text style={s.archiveSecondaryText}>{t('profile_archive_import')}</Text>}
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container:{flex:1,backgroundColor:'#0D0D0D'},
  scroll:{padding:24,paddingBottom:60},
  header:{alignItems:'center',paddingVertical:28},
  avatar:{width:72,height:72,borderRadius:36,backgroundColor:'#D4AF3720',borderWidth:2,borderColor:'#D4AF3750',alignItems:'center',justifyContent:'center'},
  avatarWrap:{marginBottom:10,position:'relative'},
  avatarImg:{width:72,height:72,borderRadius:36,borderWidth:2,borderColor:'#D4AF3750'},
  avatarEditBadge:{position:'absolute',bottom:0,right:0,backgroundColor:'#D4AF37',borderRadius:10,width:20,height:20,alignItems:'center',justifyContent:'center'},
  nicknameText:{fontSize:18,color:'#F0EDE8',marginBottom:4,textAlign:'center'},
  editSheet:{backgroundColor:'#111',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:48,borderTopWidth:1,borderColor:'#2A2A2A'},
  editTitle:{fontSize:20,color:'#F0EDE8',fontWeight:'300',marginBottom:20,textAlign:'center'},
  editInput:{backgroundColor:'#1A1A1A',borderRadius:12,padding:14,color:'#F0EDE8',fontSize:16,marginBottom:8,borderWidth:1,borderColor:'#2A2A2A',textAlign:'center'},
  editCancelBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#1A1A1A',alignItems:'center'},
  editSaveBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#D4AF37',alignItems:'center'},
  avatarText:{fontSize:28,color:'#D4AF37'},
  localNotice:{fontSize:14,color:'#AAA',lineHeight:21,marginBottom:24},
  planBadge:{backgroundColor:'#1A1A1A',borderWidth:1,borderColor:'#2A2A2A',borderRadius:20,paddingHorizontal:14,paddingVertical:6},
  planText:{fontSize:13,color:'#555'},
  statsGrid:{flexDirection:'row',gap:10,marginBottom:20},
  statBox:{flex:1,backgroundColor:'#161616',borderRadius:12,padding:14,alignItems:'center',borderWidth:1,borderColor:'#242424'},
  statNum:{fontSize:20,color:'#D4AF37',fontWeight:'300'},
  statLimit:{fontSize:11,color:'#555'},
  statLabel:{fontSize:10,color:'#555',marginTop:4},
  reportCard:{backgroundColor:'#0D1A2E',borderWidth:1,borderColor:'#4ECDC440',borderRadius:14,padding:18,flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12},
  reportTitle:{fontSize:16,color:'#4ECDC4',marginBottom:4},
  reportDesc:{fontSize:12,color:'#888'},
  reportArrow:{color:'#4ECDC4',fontSize:18},
  sectionTitle:{fontSize:11,color:'#555',letterSpacing:3,textTransform:'uppercase',marginBottom:12},
  settingList:{backgroundColor:'#161616',borderRadius:14,borderWidth:1,borderColor:'#242424',marginBottom:20,overflow:'hidden'},
  settingRow:{flexDirection:'row',alignItems:'center',padding:16,borderBottomWidth:1,borderBottomColor:'#1E1E1E',gap:12},
  settingIcon:{fontSize:18,width:28},
  settingLabel:{flex:1,fontSize:15,color:'#C8C4BC'},
  settingArrow:{color:'#444',fontSize:14},
  version:{textAlign:'center',color:'#333',fontSize:11},
  overlay:{flex:1,backgroundColor:'#000000BB',justifyContent:'flex-end'},
  archiveSheet:{backgroundColor:'#111',borderTopLeftRadius:16,borderTopRightRadius:16,padding:22,paddingBottom:36,borderTopWidth:1,borderColor:'#2A2A2A'},
  archiveHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  archiveTitle:{fontSize:18,color:'#F0EDE8',flex:1},
  archiveDescription:{fontSize:13,color:'#AAA',lineHeight:20,marginTop:8,marginBottom:16},
  archivePreview:{fontSize:13,color:'#4ECDC4',lineHeight:20,marginBottom:18},
  archivePrimary:{minHeight:48,borderRadius:8,backgroundColor:'#D4AF37',alignItems:'center',justifyContent:'center',paddingHorizontal:16,marginTop:8},
  archivePrimaryText:{fontSize:14,color:'#111',fontWeight:'600'},
  archiveSecondary:{minHeight:48,borderRadius:8,borderWidth:1,borderColor:'#3A3A3A',alignItems:'center',justifyContent:'center',paddingHorizontal:16,marginTop:10},
  archiveSecondaryText:{fontSize:14,color:'#DDD'},
});
