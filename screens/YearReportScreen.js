import React, { useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View, TouchableOpacity, Share, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { buildYearReportShareText, summarizeYearTrips } from '../lib/yearReportSummary';
import { getContentWidth, getResponsiveLayout } from '../lib/responsiveLayout';

export default function YearReportScreen({ trips, navigation }) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const responsive = getResponsiveLayout(width);
  const statsContentWidth = getContentWidth(width, responsive.contentMaxWidth + 48, 96);
  const statCardWidth = (statsContentWidth - (responsive.reportColumns - 1) * 10) / responsive.reportColumns;
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const safeTrips = Array.isArray(trips) ? trips.filter(trip => trip && typeof trip === 'object') : [];

  const years = [...new Set(safeTrips.map(trip => trip.date?.split('.')[0]).filter(year => /^\d{4}$/.test(year || '')))].sort((a,b)=>b-a);
  if (!years.includes(String(now.getFullYear()))) years.unshift(String(now.getFullYear()));

  const yearTrips = safeTrips.filter(trip => trip.date?.startsWith(selectedYear));
  const allDays = yearTrips.flatMap(trip => Array.isArray(trip.days) ? trip.days.filter(day => day && typeof day === 'object') : []);
  const allMemos = allDays.flatMap(day => Array.isArray(day.memos) ? day.memos.filter(Boolean) : []);
  const allPhotos = allDays.flatMap(day => Array.isArray(day.photos) ? day.photos : []);
  const allVideos = allDays.flatMap(day => Array.isArray(day.videos) ? day.videos : []);

  // 国家统计
  const reportStats = summarizeYearTrips(yearTrips);
  const countries = reportStats.countries.map(([country]) => country);

  // 标签统计
  const tagCount = {};
  allMemos.forEach(m => { if (m && typeof m.tag === 'string' && m.tag) tagCount[m.tag] = (tagCount[m.tag]||0)+1; });
  const topTags = Object.entries(tagCount).sort((a,b)=>b[1]-a[1]).slice(0,5);

  // 月份分布
  const monthCount = {};
  yearTrips.forEach(trip => {
    const month = Number(trip.date?.split('.')[1]);
    if (Number.isInteger(month) && month >= 1 && month <= 12) monthCount[month] = (monthCount[month]||0)+1;
  });

  // 最活跃月份
  const busyMonth = Object.entries(monthCount).sort((a,b)=>b[1]-a[1])[0];

  const TAG_COLORS = {'美食':'#FF8C69','风景':'#6BCB77','邂逅':'#9B8EC4','探险':'#5BC0BE','住宿':'#FFB347','交通':'#64B5F6','购物':'#F06292','感言':'#A8D8EA'};

  const monthName = month => new Intl.DateTimeFormat(i18n.language, { month: 'narrow' }).format(new Date(2020, month - 1, 1));

  const shareReport = async () => {
    const message = buildYearReportShareText(selectedYear, reportStats, {
      title: year => t('report_share_title', { year }),
      tripCount: count => t('report_share_trips', { count }),
      countryCount: count => t('report_share_countries', { count }),
      dayCount: count => t('report_share_days', { count }),
      memoCount: count => t('report_share_notes', { count }),
      photoCount: count => t('report_share_photos', { count }),
      countriesHeading: t('report_share_destinations'),
      source: 'WanderNote',
    });
    try { await Share.share({ title: t('report_share_title', { year: selectedYear }), message }); } catch {}
  };

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D0D"/>
      <ScrollView contentContainerStyle={[s.scroll, responsive.isExpanded && { width: '100%', maxWidth: responsive.contentMaxWidth + 48, alignSelf: 'center' }]}>

        {/* 顶部 */}
        <View style={s.header}>
          <TouchableOpacity onPress={()=>navigation.goBack()}>
            <Text style={s.back}>← {t('back')}</Text>
          </TouchableOpacity>
            <Text style={s.headerTitle}>{t('report_screen_title')}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('report_share')} onPress={shareReport} style={s.shareButton}>
            <Text style={s.shareButtonText}>{t('report_share')}</Text>
          </TouchableOpacity>
        </View>

        {/* 年份切换 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:24}}>
          <View style={{flexDirection:'row',gap:10,paddingHorizontal:24}}>
            {years.map(y=>(
              <TouchableOpacity key={y}
                style={[s.yearBtn, selectedYear===y && s.yearBtnActive]}
                onPress={()=>setSelectedYear(y)}>
                <Text style={[s.yearBtnText, selectedYear===y && s.yearBtnTextActive]}>{y}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* 主标题卡片 */}
        <View style={s.heroCard}>
          <Text style={s.heroYear}>{selectedYear}</Text>
          <Text style={s.heroTitle}>{t('report_hero_title')}</Text>
          <View style={s.heroDivider}/>
          <Text style={s.heroDesc}>
            {yearTrips.length > 0
              ? t('report_hero_summary', { countries: countries.length, trips: yearTrips.length, notes: allMemos.length })
              : t('report_empty')}
          </Text>
        </View>

        {/* 核心数据 */}
        <View style={s.statsGrid}>
          {[
            {num: yearTrips.length, label: t('report_stat_trips'), emoji: '✈️'},
            {num: countries.length, label: t('report_stat_countries'), emoji: '🌍'},
            {num: allDays.length, label: t('report_stat_days'), emoji: '📅'},
            {num: allMemos.length, label: t('report_stat_notes'), emoji: '📝'},
            {num: allPhotos.length, label: t('report_stat_photos'), emoji: '📸'},
            {num: allVideos.length, label: t('report_stat_videos'), emoji: '🎬'},
          ].map(item=>(
            <View key={item.label} style={[s.statCard, { width: statCardWidth }]}>
              <Text style={s.statEmoji}>{item.emoji}</Text>
              <Text style={s.statNum}>{item.num}</Text>
              <Text style={s.statLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* 去过的国家 */}
        {countries.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>🌍 {t('report_destinations')}</Text>
            <View style={s.tagWrap}>
              {reportStats.countries.map(([c,count])=>(
                <View key={c} style={s.countryTag}>
                  <Text style={s.countryTagText}>{c} · {count}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* 旅程列表 */}
        {yearTrips.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>✈️ {t('report_trips')}</Text>
            {yearTrips.map(trip=>(
              <TouchableOpacity key={trip.id} style={s.tripRow} onPress={()=>navigation.navigate('TripDetail',{tripId:trip.id})} accessibilityRole="button">
                <Text style={s.tripRowEmoji}>{trip.emoji}</Text>
                <View style={{flex:1}}>
                  <Text style={s.tripRowCity}>{trip.city}</Text>
                  <Text style={s.tripRowMeta}>{trip.country || '—'} · {Array.isArray(trip.days) ? trip.days.length : 0} · {t('report_trip_meta_days')} · {(Array.isArray(trip.days) ? trip.days : []).reduce((a,d)=>a+(Array.isArray(d?.memos)?d.memos.length:0),0)} · {t('report_trip_meta_notes')}</Text>
                </View>
                <Text style={s.tripRowDate}>{trip.date}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* 月份热力图 */}
        {Object.keys(monthCount).length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>📅 {t('report_months')}</Text>
            <View style={s.monthGrid}>
              {Array.from({length:12},(_,i)=>i+1).map(m=>{
                const count = monthCount[m] || 0;
                const maxCount = Math.max(...Object.values(monthCount), 1);
                const opacity = count > 0 ? 0.3 + (count/maxCount)*0.7 : 0.08;
                return (
                  <View key={m} style={s.monthCell}>
                    <View style={[s.monthBar, {backgroundColor:`rgba(212,175,55,${opacity})`, height: Math.max(8, count/maxCount*60)}]}/>
                    <Text style={s.monthLabel}>{monthName(m)}</Text>
                    {count > 0 && <Text style={s.monthCount}>{count}</Text>}
                  </View>
                );
              })}
            </View>
            {busyMonth && (
              <Text style={s.busyMonthText}>
                🏆 {t('report_busiest_month', { month: monthName(Number(busyMonth[0])) })}
              </Text>
            )}
          </View>
        )}

        {/* 感言标签分析 */}
        {topTags.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>🏷 {t('report_tag_analysis')}</Text>
            {topTags.map(([tag, count], i)=>{
              const maxCount = topTags[0][1];
              const color = TAG_COLORS[tag] || '#D4AF37';
              return (
                <View key={tag} style={s.tagRow}>
                  <Text style={s.tagRank}>#{i+1}</Text>
                  <View style={[s.tagDot,{backgroundColor:color}]}/>
                  <Text style={[s.tagName,{color}]}>{tag}</Text>
                  <View style={s.tagBarBg}>
                    <View style={[s.tagBar,{width:`${count/maxCount*100}%`,backgroundColor:color}]}/>
                  </View>
                  <Text style={s.tagCount}>{t('report_tag_count', { count })}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* 年度寄语 */}
        <View style={s.quoteCard}>
          <Text style={s.quoteText}>
            {t(yearTrips.length === 0 ? 'report_quote_empty' : yearTrips.length <= 2 ? 'report_quote_few' : yearTrips.length <= 5 ? 'report_quote_some' : 'report_quote_many')}
          </Text>
          <Text style={s.quoteYear}>— {t('report_year_footer', { year: selectedYear })}</Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container:{flex:1,backgroundColor:'#0D0D0D'},
  scroll:{paddingBottom:60},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:24,paddingBottom:16},
  back:{color:'#D4AF37',fontSize:15},
  headerTitle:{fontSize:17,color:'#F0EDE8',fontWeight:'300'},
  shareButton:{borderWidth:1,borderColor:'#4ECDC455',borderRadius:12,paddingHorizontal:12,paddingVertical:7},
  shareButtonText:{color:'#4ECDC4',fontSize:12},
  yearBtn:{paddingHorizontal:20,paddingVertical:10,borderRadius:20,backgroundColor:'#161616',borderWidth:1,borderColor:'#242424'},
  yearBtnActive:{backgroundColor:'#D4AF3720',borderColor:'#D4AF37'},
  yearBtnText:{fontSize:15,color:'#555'},
  yearBtnTextActive:{color:'#D4AF37'},
  heroCard:{margin:24,marginTop:0,backgroundColor:'#161616',borderRadius:20,padding:24,borderWidth:1,borderColor:'#242424',alignItems:'center'},
  heroYear:{fontSize:56,color:'#D4AF37',fontWeight:'200',lineHeight:60},
  heroTitle:{fontSize:18,color:'#F0EDE8',fontWeight:'300',marginTop:8},
  heroDivider:{width:40,height:1,backgroundColor:'#D4AF3760',marginVertical:16},
  heroDesc:{fontSize:14,color:'#888',textAlign:'center',lineHeight:22},
  statsGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginHorizontal:24,marginBottom:8},
  statCard:{backgroundColor:'#161616',borderRadius:14,padding:14,alignItems:'center',borderWidth:1,borderColor:'#242424'},
  statEmoji:{fontSize:22,marginBottom:6},
  statNum:{fontSize:24,color:'#D4AF37',fontWeight:'300'},
  statLabel:{fontSize:11,color:'#555',marginTop:4,textAlign:'center'},
  section:{margin:24,marginTop:16},
  sectionTitle:{fontSize:11,color:'#555',letterSpacing:3,textTransform:'uppercase',marginBottom:14},
  tagWrap:{flexDirection:'row',flexWrap:'wrap',gap:8},
  countryTag:{backgroundColor:'#D4AF3715',borderWidth:1,borderColor:'#D4AF3740',borderRadius:20,paddingHorizontal:14,paddingVertical:7},
  countryTagText:{color:'#D4AF37',fontSize:13},
  tripRow:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:'#161616',borderRadius:12,padding:14,marginBottom:8,borderWidth:1,borderColor:'#242424'},
  tripRowEmoji:{fontSize:28},
  tripRowCity:{fontSize:15,color:'#F0EDE8'},
  tripRowMeta:{fontSize:12,color:'#555',marginTop:3},
  tripRowDate:{fontSize:11,color:'#444'},
  monthGrid:{flexDirection:'row',alignItems:'flex-end',gap:4,height:90,marginBottom:12},
  monthCell:{flex:1,alignItems:'center',justifyContent:'flex-end'},
  monthBar:{width:'100%',borderRadius:3,minHeight:8},
  monthLabel:{fontSize:9,color:'#444',marginTop:4},
  monthCount:{fontSize:9,color:'#D4AF37',marginTop:2},
  busyMonthText:{color:'#D4AF37',fontSize:13,textAlign:'center',marginTop:8},
  tagRow:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:12},
  tagRank:{fontSize:12,color:'#444',width:24},
  tagDot:{width:8,height:8,borderRadius:4},
  tagName:{fontSize:13,width:40},
  tagBarBg:{flex:1,height:6,backgroundColor:'#1A1A1A',borderRadius:3,overflow:'hidden'},
  tagBar:{height:6,borderRadius:3},
  tagCount:{fontSize:12,color:'#555',width:32,textAlign:'right'},
  quoteCard:{margin:24,marginTop:8,backgroundColor:'#0D1A0D',borderWidth:1,borderColor:'#2D6A4F40',borderRadius:20,padding:24,alignItems:'center'},
  quoteText:{fontSize:16,color:'#F0EDE8',textAlign:'center',lineHeight:26,fontStyle:'italic'},
  quoteYear:{fontSize:12,color:'#555',marginTop:12},
});
