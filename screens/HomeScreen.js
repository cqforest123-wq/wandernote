import React, { useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { removeLocalPackingListsForTrip } from '../lib/localData';
import { createTrip } from '../lib/models';
import { searchLocalTravelData } from '../lib/localSearch';
import { useTranslation } from 'react-i18next';
import { getCityCoords } from '../lib/cityCoords';
import { getDestinationEnglishName } from '../lib/destinationEnMap';
import { fetchWeatherForecast, getWeatherInfo, formatTemp } from '../lib/weather';
import { getFallbackCityCoords } from '../lib/cityFallbacks';
import { geocodeCity } from '../lib/geocoding';
import { searchPlaces } from '../lib/placeSearch';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, Modal, KeyboardAvoidingView, Platform, Alert, useWindowDimensions } from 'react-native';
import { getContentWidth, getResponsiveLayout } from '../lib/responsiveLayout';
import { findOnThisDayMemory } from '../lib/onThisDay';
import { formatTripDate, isTripDateRangeValid, parseTripDate } from '../lib/tripDates';

const CONTINENTS = [
  { name:'🌏 亚洲', countries:[
    {name:'阿富汗',cities:['喀布尔','班达米尔湖','巴米扬']},
    {name:'阿联酋',cities:['迪拜','阿布扎比','沙迦']},
    {name:'阿曼',cities:['马斯喀特','尼兹瓦','瓦希巴沙漠','沙拉拉']},
    {name:'阿塞拜疆',cities:['巴库','舍基','加巴拉']},
    {name:'澳门',cities:['澳门半岛','氹仔','路环']},
    {name:'巴基斯坦',cities:['拉合尔','卡拉奇','伊斯兰堡','洪扎谷地']},
    {name:'巴林',cities:['麦纳麦']},
    {name:'不丹',cities:['廷布','帕罗','普纳卡','虎穴寺']},
    {name:'朝鲜',cities:['平壤']},
    {name:'东帝汶',cities:['帝力']},
    {name:'菲律宾',cities:['巴拉望岛','宿务','博霍尔','长滩岛','马尼拉']},
    {name:'格鲁吉亚',cities:['第比利斯','卡兹别吉','库塔伊西','巴统']},
    {name:'哈萨克斯坦',cities:['阿拉木图','阿斯塔纳','奇姆肯特']},
    {name:'韩国',cities:['首尔','釜山','济州岛','庆州','全州','仁川']},
    {name:'吉尔吉斯斯坦',cities:['比什凯克','伊塞克湖','奥什']},
    {name:'柬埔寨',cities:['吴哥窟/暹粒','金边','西哈努克']},
    {name:'卡塔尔',cities:['多哈']},
    {name:'科威特',cities:['科威特城']},
    {name:'老挝',cities:['琅勃拉邦','万象','万荣','4000岛']},
    {name:'黎巴嫩',cities:['贝鲁特','拜布洛斯','巴勒贝克']},
    {name:'马尔代夫',cities:['马累','北马累环礁','南马累环礁','阿里环礁']},
    {name:'马来西亚',cities:['吉隆坡','槟城','马六甲','沙巴','兰卡威']},
    {name:'孟加拉国',cities:['达卡','吉大港','孙德尔本斯']},
    {name:'缅甸',cities:['蒲甘','仰光','曼德勒','茵莱湖']},
    {name:'蒙古',cities:['乌兰巴托','戈壁沙漠','库苏古尔湖']},
    {name:'尼泊尔',cities:['加德满都','博卡拉','奇特旺','珠峰大本营']},
    {name:'日本',cities:['东京','京都','大阪','奈良','镰仓','箱根','北海道','冲绳','广岛','神户','长崎','福冈','金泽','高山','白川乡']},
    {name:'沙特阿拉伯',cities:['利雅得','吉达','阿尔乌拉']},
    {name:'斯里兰卡',cities:['科伦坡','锡吉里亚','康提','加勒']},
    {name:'台湾',cities:['台北','台南','台中','花莲','垦丁','九份','日月潭','阿里山']},
    {name:'塔吉克斯坦',cities:['杜尚别','帕米尔高原']},
    {name:'泰国',cities:['清迈','曼谷','普吉岛','苏梅岛','清莱','大城','华欣','喀比']},
    {name:'土库曼斯坦',cities:['阿什哈巴德','地狱之门/达瓦扎']},
    {name:'土耳其',cities:['伊斯坦布尔','卡帕多奇亚','棉花堡','以弗所','博德鲁姆','安塔利亚']},
    {name:'文莱',cities:['斯里巴加湾市']},
    {name:'乌兹别克斯坦',cities:['撒马尔罕','布哈拉','希瓦','塔什干']},
    {name:'香港',cities:['香港岛','九龙','大屿山','离岛','麦理浩径','西贡']},
    {name:'新加坡',cities:['新加坡']},
    {name:'叙利亚',cities:['大马士革','阿勒颇','帕尔米拉']},
    {name:'亚美尼亚',cities:['埃里温','格加尔德','迪利然','塞凡湖']},
    {name:'也门',cities:['索科特拉岛','萨那']},
    {name:'伊朗',cities:['设拉子','伊斯法罕','德黑兰','亚兹德']},
    {name:'以色列',cities:['耶路撒冷','特拉维夫','死海','海法']},
    {name:'印度',cities:['泰姬陵/阿格拉','斋浦尔','瓦拉纳西','果阿','喀拉拉邦','拉达克','德里','孟买','清奈']},
    {name:'印度尼西亚',cities:['巴厘岛','日惹','科莫多岛','龙目岛','雅加达']},
    {name:'约旦',cities:['佩特拉','瓦迪拉姆','亚喀巴','死海','安曼']},
    {name:'越南',cities:['河内','胡志明市','会安','下龙湾','芽庄','富国岛','大叻','顺化','岘港']},
    {name:'中国',cities:['北京','上海','成都','西安','丽江','黄山','桂林','拉萨','敦煌','厦门','重庆','杭州','苏州','青岛','张家界','三亚','大理']},
  ]},
  { name:'🌍 欧洲', countries:[
    {name:'阿尔巴尼亚',cities:['地拉那','培拉特','吉诺卡斯特','萨兰达']},
    {name:'安道尔',cities:['安道尔城']},
    {name:'奥地利',cities:['维也纳','萨尔茨堡','哈尔施塔特','因斯布鲁克']},
    {name:'白俄罗斯',cities:['明斯克','布列斯特']},
    {name:'保加利亚',cities:['索非亚','普罗夫迪夫','大特尔诺沃','里拉修道院']},
    {name:'比利时',cities:['布鲁日','布鲁塞尔','根特','安特卫普']},
    {name:'波黑',cities:['萨拉热窝','莫斯塔尔']},
    {name:'波兰',cities:['克拉科夫','华沙','弗罗茨瓦夫','格但斯克','扎科帕内']},
    {name:'丹麦',cities:['哥本哈根','奥胡斯','法罗群岛','博恩霍尔姆岛']},
    {name:'德国',cities:['慕尼黑','柏林','海德堡','新天鹅堡','科隆','汉堡','罗腾堡','德累斯顿']},
    {name:'俄罗斯',cities:['莫斯科','圣彼得堡','贝加尔湖','堪察加','索契']},
    {name:'法国',cities:['巴黎','尼斯','里昂','波尔多','马赛','斯特拉斯堡','普罗旺斯','科西嘉岛']},
    {name:'芬兰',cities:['赫尔辛基','罗瓦涅米/圣诞老人村','图尔库','坦佩雷']},
    {name:'荷兰',cities:['阿姆斯特丹','鹿特丹','海牙','代尔夫特','羊角村']},
    {name:'黑山',cities:['科托尔','波德戈里察','布德瓦']},
    {name:'捷克',cities:['布拉格','克鲁姆洛夫','卡罗维发利','布尔诺']},
    {name:'克罗地亚',cities:['杜布罗夫尼克','斯普利特','普利特维采','赫瓦尔岛','扎达尔']},
    {name:'科索沃',cities:['普里什蒂纳','普里兹伦']},
    {name:'拉脱维亚',cities:['里加','尤尔马拉','锡古尔达']},
    {name:'列支敦士登',cities:['瓦杜兹']},
    {name:'立陶宛',cities:['维尔纽斯','考纳斯','克莱佩达']},
    {name:'卢森堡',cities:['卢森堡城','维安登']},
    {name:'罗马尼亚',cities:['布拉索夫','布加勒斯特','锡比乌','多瑙河三角洲']},
    {name:'马耳他',cities:['瓦莱塔','戈佐岛']},
    {name:'摩尔多瓦',cities:['基希讷乌']},
    {name:'摩纳哥',cities:['摩纳哥城']},
    {name:'挪威',cities:['奥斯陆','卑尔根','盖朗厄尔峡湾','罗弗敦群岛','特罗姆瑟','弗洛姆']},
    {name:'葡萄牙',cities:['里斯本','波尔图','辛特拉','阿尔加维','马德拉岛','亚速尔群岛']},
    {name:'瑞典',cities:['斯德哥尔摩','哥德堡','马尔默','阿比斯库','尤卡斯耶尔维/冰旅馆']},
    {name:'瑞士',cities:['因特拉肯','琉森','苏黎世','少女峰','采尔马特','日内瓦']},
    {name:'塞尔维亚',cities:['贝尔格莱德','诺维萨德','尼什']},
    {name:'塞浦路斯',cities:['帕福斯','利马索尔','尼科西亚']},
    {name:'圣马力诺',cities:['圣马力诺城']},
    {name:'斯洛伐克',cities:['布拉迪斯拉发','高塔特拉山']},
    {name:'斯洛文尼亚',cities:['卢布尔雅那','布莱德湖','波斯托伊纳洞穴']},
    {name:'乌克兰',cities:['基辅','利沃夫','敖德萨']},
    {name:'西班牙',cities:['巴塞罗那','马德里','塞维利亚','格拉纳达','圣塞巴斯蒂安','瓦伦西亚','毕尔巴鄂','马略卡岛']},
    {name:'希腊',cities:['圣托里尼','雅典','米科诺斯','罗德岛','科孚岛','克里特岛']},
    {name:'匈牙利',cities:['布达佩斯','埃格尔','蒂豪尼']},
    {name:'冰岛',cities:['雷克雅未克','黄金圈','南岸','蓝湖','阿克雷里','斯奈山半岛','西峡湾']},
    {name:'英国',cities:['伦敦','爱丁堡','牛津','巴斯','科茨沃尔德','约克','剑桥','湖区','苏格兰高地']},
    {name:'意大利',cities:['罗马','威尼斯','佛罗伦萨','米兰','那不勒斯','阿马尔菲','西西里','五渔村','都灵']},
    {name:'爱尔兰',cities:['都柏林','戈尔韦','科克','莫赫悬崖','基拉尼']},
    {name:'爱沙尼亚',cities:['塔林','塔尔图','萨列马岛']},
    {name:'北马其顿',cities:['斯科普里','奥赫里德']},
    {name:'梵蒂冈',cities:['梵蒂冈城']},
  ]},
  { name:'🌍 非洲', countries:[
    {name:'埃及',cities:['开罗/吉萨金字塔','卢克索','阿斯旺','亚历山大','红海/赫尔格达','西奈半岛']},
    {name:'埃塞俄比亚',cities:['亚的斯亚贝巴','拉利贝拉','贡德尔','达纳基尔']},
    {name:'博茨瓦纳',cities:['奥卡万戈三角洲','乔贝','中卡拉哈里']},
    {name:'津巴布韦',cities:['维多利亚瀑布','万基国家公园']},
    {name:'肯尼亚',cities:['马赛马拉','内罗毕','安博塞利','拉穆岛','蒙巴萨']},
    {name:'卢旺达',cities:['基加利','火山国家公园','基伍湖']},
    {name:'马达加斯加',cities:['塔那那利佛','贝伦蒂','穆龙达瓦','诺西贝']},
    {name:'毛里求斯',cities:['路易港','黑河峡谷','罗德里格斯岛']},
    {name:'摩洛哥',cities:['马拉喀什','菲斯','舍夫沙万','卡萨布兰卡','梅尔祖卡沙漠','索维拉']},
    {name:'纳米比亚',cities:['纳米布沙漠','埃托沙','鱼河峡谷','温得和克']},
    {name:'南非',cities:['开普敦','约翰内斯堡','克鲁格公园','花园大道','德拉肯斯堡']},
    {name:'塞内加尔',cities:['达喀尔','戈雷岛','圣路易']},
    {name:'塞舌尔',cities:['马埃岛','普拉斯林岛','拉迪格岛']},
    {name:'坦桑尼亚',cities:['塞伦盖蒂','乞力马扎罗','桑给巴尔','恩戈罗恩戈罗']},
    {name:'突尼斯',cities:['突尼斯城','迦太基','西迪布萨义德','撒哈拉/杜兹']},
    {name:'乌干达',cities:['坎帕拉','布温迪','穆尔奇森瀑布']},
    {name:'赞比亚',cities:['维多利亚瀑布/利文斯通','南卢安瓜']},
    {name:'留尼汪',cities:['圣但尼','皮通德拉富尔内斯火山']},
    {name:'加纳',cities:['阿克拉','开普科斯特','库马西']},
  ]},
  { name:'🌎 美洲', countries:[
    {name:'阿根廷',cities:['布宜诺斯艾利斯','巴塔哥尼亚','伊瓜苏瀑布','门多萨','乌斯怀亚/世界尽头']},
    {name:'巴拉圭',cities:['亚松森']},
    {name:'巴拿马',cities:['巴拿马城','博卡斯德尔托罗','圣布拉斯群岛']},
    {name:'巴西',cities:['里约热内卢','伊瓜苏瀑布','萨尔瓦多','亚马逊/马瑙斯','圣保罗']},
    {name:'秘鲁',cities:['马丘比丘','库斯科','利马','的的喀喀湖','彩虹山','亚马逊雨林']},
    {name:'玻利维亚',cities:['乌尤尼盐湖','拉巴斯','波托西','天空之镜']},
    {name:'伯利兹',cities:['伯利兹城','安伯格里斯岛','蓝洞']},
    {name:'厄瓜多尔',cities:['加拉帕戈斯群岛','基多','库延卡','奥塔瓦洛']},
    {name:'哥伦比亚',cities:['卡塔赫纳','麦德林','波哥大','咖啡产区']},
    {name:'哥斯达黎加',cities:['阿雷纳尔火山','蒙特沃德','托尔图格罗','圣何塞']},
    {name:'古巴',cities:['哈瓦那','特立尼达','巴拉德罗','比尼亚莱斯']},
    {name:'圭亚那',cities:['乔治敦','卡伊图尔瀑布']},
    {name:'洪都拉斯',cities:['科潘遗址','罗阿坦岛']},
    {name:'加拿大',cities:['温哥华','班夫','魁北克城','多伦多','维多利亚','蒙特利尔','育空','贾斯珀']},
    {name:'牙买加',cities:['金斯敦','蒙特哥贝','尼格里尔']},
    {name:'墨西哥',cities:['墨西哥城','坎昆','图卢姆','瓦哈卡','圣克里斯托瓦尔','科苏梅尔岛','铜峡谷']},
    {name:'尼加拉瓜',cities:['马那瓜','格拉纳达']},
    {name:'苏里南',cities:['帕拉马里博']},
    {name:'危地马拉',cities:['安提瓜','阿蒂特兰湖','蒂卡尔']},
    {name:'委内瑞拉',cities:['安赫尔瀑布','卡奈马','洛斯罗克斯群岛']},
    {name:'乌拉圭',cities:['蒙得维的亚','埃斯特角城','科洛尼亚']},
    {name:'美国',cities:['纽约','洛杉矶','旧金山','夏威夷','拉斯维加斯','迈阿密','新奥尔良','大峡谷','黄石公园','波士顿','芝加哥','阿拉斯加','西雅图','纳什维尔']},
    {name:'多米尼加',cities:['蓬塔卡纳','圣多明各','萨曼纳']},
    {name:'智利',cities:['圣地亚哥','阿塔卡马沙漠','托雷斯德尔潘恩','复活节岛','瓦尔帕莱索']},
  ]},
  { name:'🦘 大洋洲', countries:[
    {name:'澳大利亚',cities:['悉尼','墨尔本','乌鲁鲁/艾尔斯岩','大堡礁','塔斯马尼亚','黄金海岸','珀斯','布里斯班','阿德莱德','达尔文','蓝山','凯恩斯']},
    {name:'斐济',cities:['维提岛','南迪','玛玛努卡群岛']},
    {name:'基里巴斯',cities:['南塔拉瓦']},
    {name:'马绍尔群岛',cities:['马朱罗']},
    {name:'密克罗尼西亚',cities:['楚克泻湖','雅浦岛']},
    {name:'瑙鲁',cities:['亚伦']},
    {name:'帕劳',cities:['科罗尔','石头岛','鸭嘴鱼湖']},
    {name:'萨摩亚',cities:['阿皮亚','萨瓦伊岛']},
    {name:'所罗门群岛',cities:['霍尼亚拉']},
    {name:'汤加',cities:['努库阿洛法','瓦瓦乌群岛']},
    {name:'图瓦卢',cities:['富纳富提']},
    {name:'瓦努阿图',cities:['维拉港','坦纳岛火山']},
    {name:'新西兰',cities:['皇后镇','奥克兰','基督城','峡湾国家公园','罗托鲁阿','霍比特屯','威灵顿']},
    {name:'法属波利尼西亚/塔希提',cities:['帕皮提','波拉波拉岛','莫雷阿岛']},
    {name:'巴布亚新几内亚',cities:['莫尔斯比港','戈罗卡']},
  ]},
  { name:'❄️ 极地', countries:[
    {name:'南极洲',cities:['南极点','麦克默多站','半岛地区','南乔治亚岛']},
    {name:'格陵兰(丹麦)',cities:['努克','伊卢利萨特冰湾','迪斯科湾','东格陵兰']},
    {name:'斯瓦尔巴群岛(挪威)',cities:['朗伊尔城','新奥尔松','北极熊观测地']},
    {name:'北极地区',cities:['北极点','弗朗茨约瑟夫地群岛']},
    {name:'阿拉斯加(美国)',cities:['费尔班克斯/北极光','迪纳利国家公园','冰川湾']},
  ]},
];

const ALL_COUNTRIES = CONTINENTS.flatMap(c => c.countries);

const EMOJIS = [
  '🗼','🏯','🏛','🕌','⛩','🗽','🏰','🕍','🛕','🏟',
  '🌋','🏔','🌊','🏝','🏜','🌅','🌄','🌃','🌉','🌌',
  '🌿','🌺','🌸','🍁','🌵','🎋','🌾','🌲','🏕','🗺',
  '✈️','🚂','🚢','⛵','🚁','🛳','🚗','🚌','🏍','🛵',
  '🚴','🚶','🛺','🚠','🚞','🛶','🚤','🛥','🚀','🛸',
  '🧗','🏄','🤿','🎿','⛷','🏂','🪂','🧘','🏇','🚵',
  '🤸','🏊','🎣','🧭','🏋','⛺','🎯','🎽','🥾','🧳',
  '🍜','🍣','🍕','🌮','🥘','🫕','🍱','🥗','🍛','🫔',
  '🍷','🍺','☕','🧋','🍵','🥂','🍸','🍹','🧃','🫖',
  '🦁','🐘','🦒','🦓','🐊','🦅','🦜','🐋','🦩','🦘',
  '🦬','🐪','🦏','🦛','🐆','🦋','🐬','🦈','🐧','🦭',
  '🫎','🦌','♨️','❄️','🌨','🏞','🌠','🗻','🛷','🧊',
];


function CountdownCard({ trips, daysLabel, t }) {
  const today = new Date();
  today.setHours(0,0,0,0);

  // 找最近的未来旅程
  const upcoming = trips
    .filter(t => t.plannedDate)
    .map(t => {
      const d = parseTripDate(t.plannedDate);
      return { ...t, dateObj: d };
    })
    .filter(t => t.dateObj && t.dateObj >= today)
    .sort((a,b) => a.dateObj - b.dateObj)[0];

  if (!upcoming) return null;

  const diff = Math.ceil((upcoming.dateObj - today) / (1000*60*60*24));

  return (
    <View style={cd.card}>
      <View style={cd.left}>
        <Text style={cd.days}>{diff}</Text>
        <Text style={cd.daysLabel}>{daysLabel}</Text>
      </View>
      <View style={cd.right}>
        <Text style={cd.emoji}>{upcoming.emoji}</Text>
        <Text style={cd.city}>{upcoming.city}</Text>
        <Text style={cd.date} numberOfLines={1}>{upcoming.plannedEndDate && isTripDateRangeValid(upcoming.plannedDate, upcoming.plannedEndDate)
          ? t('trip_date_range', { start: upcoming.plannedDate, end: upcoming.plannedEndDate })
          : upcoming.plannedDate}</Text>
      </View>
      <View style={cd.glow}/>
    </View>
  );
}

const cd = StyleSheet.create({
  card:{backgroundColor:'#0D2B28',borderWidth:1.5,borderColor:'#4ECDC4',borderRadius:16,padding:20,flexDirection:'row',alignItems:'center',marginBottom:20,overflow:'hidden'},
  left:{alignItems:'center',marginRight:24,minWidth:70},
  days:{fontSize:52,color:'#4ECDC4',fontWeight:'300',lineHeight:56},
  daysLabel:{fontSize:12,color:'#F0EDE8',letterSpacing:1,marginTop:2},
  right:{flex:1},
  emoji:{fontSize:32,marginBottom:6},
  city:{fontSize:20,color:'#FFFFFF',fontWeight:'500'},
  date:{fontSize:13,color:'#4ECDC4',marginTop:4},
  glow:{position:'absolute',right:-20,top:-20,width:80,height:80,borderRadius:40,backgroundColor:'#4ECDC4',opacity:0.08},
});

export default function HomeScreen({ navigation, trips, setTrips }) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const responsive = getResponsiveLayout(width);
  const availableContentWidth = getContentWidth(width, responsive.contentMaxWidth);
  const tripCardWidth = responsive.tripColumns === 1
    ? '100%'
    : (availableContentWidth - (responsive.tripColumns - 1) * 10) / responsive.tripColumns;
  const [showAdd, setShowAdd] = useState(false);
  const [step, setStep] = useState(1);
  const [selectedContinent, setSelectedContinent] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedCities, setSelectedCities] = useState([]);
  const [customCity, setCustomCity] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState(null);
  const [search, setSearch] = useState('');
  const [placeResults, setPlaceResults] = useState([]);
  const [placeSearchLoading, setPlaceSearchLoading] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const placeSearchRequest = React.useRef(0);
  const [placeSearchFinished, setPlaceSearchFinished] = useState(false);
  const [plannedDate, setPlannedDate] = useState('');
  const [plannedDateObj, setPlannedDateObj] = useState(new Date(Date.now() + 7*24*60*60*1000));
  const [plannedEndDateObj, setPlannedEndDateObj] = useState(new Date(Date.now() + 10*24*60*60*1000));
  const [enableReturnDate, setEnableReturnDate] = useState(false);
  const [enableCountdown, setEnableCountdown] = useState(false);
  const [forecast, setForecast] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);

  const isZh = i18n.language?.startsWith('zh');
  const destinationSource = React.useMemo(() => {
    if (isZh) return CONTINENTS;

    return CONTINENTS.map(continent => ({
      ...continent,
      name: getDestinationEnglishName(continent.name) || continent.name,
      countries: continent.countries
        .map(country => ({
          ...country,
          name: getDestinationEnglishName(country.name) || country.name,
          cities: country.cities
            .map(city => getDestinationEnglishName(city) || city)
            .sort((a, b) => a.localeCompare(b, 'en')),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en')),
    }));
  }, [isZh]);

  const allCountries = React.useMemo(
    () => destinationSource.flatMap(continent => continent.countries),
    [destinationSource]
  );

  React.useEffect(() => {
    placeSearchRequest.current += 1;
    setPlaceResults([]);
    setPlaceSearchLoading(false);
    setPlaceSearchFinished(false);
    return () => { placeSearchRequest.current += 1; };
  }, [search, showAdd, step, i18n.language]);

  const findDestination = async () => {
    const query = search.trim();
    if (query.length < 2 || placeSearchLoading) return;
    const request = ++placeSearchRequest.current;
    setPlaceSearchLoading(true);
    setPlaceSearchFinished(false);
    try {
      const results = await searchPlaces(query);
      if (request === placeSearchRequest.current) setPlaceResults(results);
    } catch {
      if (request === placeSearchRequest.current) setPlaceResults([]);
    } finally {
      if (request === placeSearchRequest.current) {
        setPlaceSearchLoading(false);
        setPlaceSearchFinished(true);
      }
    }
  };

  // 监听城市名变化自动获取天气，不依赖步骤
  React.useEffect(() => {
    const cityName = customCity.trim() || selectedCities[0];
    if (!cityName) { setForecast(null); return; }
    const coords = getCityCoords(cityName);
    if (!coords) { setForecast(null); return; }
    setForecastLoading(true);
    fetchWeatherForecast(coords.lat, coords.lng, 'auto', i18n.language)
      .then(f => setForecast(f))
      .catch(() => setForecast(null))
      .finally(() => setForecastLoading(false));
  }, [customCity, selectedCities, i18n.language]);

  const useOnlinePlaceDestination = (place) => {
    if (!place) return;

    setSelectedCountry(place.country ? { name: place.country, cities: [] } : null);
    setSelectedCities([]);
    setSelectedPlace(place);
    setCustomCity(place.name || search.trim());
    setStep(3);
  };

  const useSearchAsCustomDestination = () => {
    const destinationName = search.trim();
    if (!destinationName) return;

    const firstMatchedCountry = searchResults?.[0]?.country || selectedCountry || null;

    setSelectedCountry(firstMatchedCountry);
    setSelectedCities([]);
    setSelectedPlace(null);
    setCustomCity(destinationName);
    setStep(3);
  };

  const resetForm = () => {
    setStep(1); setSelectedContinent(null); setSelectedCountry(null);
    setSelectedCities([]); setCustomCity(''); setSelectedEmoji(null); setSelectedPlace(null);
    setSearch('');
    setPlannedDate('');
    setPlannedDateObj(new Date(Date.now() + 7*24*60*60*1000));
    setPlannedEndDateObj(new Date(Date.now() + 10*24*60*60*1000));
    setEnableReturnDate(false);
    setEnableCountdown(false);
    setForecast(null);
  };

  const addTrip = () => {
    const emoji = selectedEmoji || '🌍';
    const cityName = customCity.trim() || selectedCities.join(' · ');
    if (!cityName) return;
    const plannedDateValue = enableCountdown ? formatTripDate(plannedDateObj) : null;
    const plannedEndDateValue = enableCountdown && enableReturnDate ? formatTripDate(plannedEndDateObj) : null;
    if (!isTripDateRangeValid(plannedDateValue, plannedEndDateValue)) {
      Alert.alert(t('trip_dates_title'), t('trip_return_must_follow_departure'));
      return;
    }
    const initialCoords = selectedPlace?.coords || getFallbackCityCoords(cityName, selectedCountry?.name || '');
    const countryName = selectedPlace?.country || selectedCountry?.name || '';

    const newTrip = createTrip({
      city: cityName,
      country: countryName,
      emoji,
      plannedDate: plannedDateValue,
      plannedEndDate: plannedEndDateValue,
      coords: initialCoords,
    });
    setTrips(prev => [newTrip, ...prev]);
    resetForm(); setShowAdd(false);
    navigation.navigate('TripDetail', { tripId: newTrip.id });
    // 异步获取坐标，不阻塞UI。在线候选地点或 fallback 已有坐标时不再覆盖。
    if (!initialCoords) {
      Alert.alert('', t('trip_location_pending_notice'));
      geocodeCity(cityName, countryName).then(coords => {
        if (coords) {
          setTrips(prev => prev.map(t => t.id === newTrip.id ? { ...t, coords, geocodeStatus: 'resolved' } : t));
        } else {
          setTrips(prev => prev.map(t => t.id === newTrip.id ? { ...t, geocodeStatus: 'failed' } : t));
        }
      }).catch(() => {
        setTrips(prev => prev.map(t => t.id === newTrip.id ? { ...t, geocodeStatus: 'failed' } : t));
      });
    }
  };

  const deleteTrip = (tripId, cityName) => {
    if (deletingId) return; // ignore repeated taps while deleting
    Alert.alert(t('home_delete_trip_title'), t('home_delete_trip_confirm').replace('%s', cityName), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          setDeletingId(tripId);
          try {
            await removeLocalPackingListsForTrip(tripId);
            setTrips(prev => prev.filter(t => t.id !== tripId));
          } catch (e) {
            console.error('deleteTrip error:', e.message);
            Alert.alert(t('alert_delete_failed'), e.message || t('alert_network_retry'));
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  const handleNewTrip = () => {
    resetForm(); setShowAdd(true);
  };

  const [tripSearch, setTripSearch] = useState('');
  const [sortBy, setSortBy] = useState('date'); // date | name
  const [deletingId, setDeletingId] = useState(null);

  // 搜索同时匹配国家名和城市名；非中文界面不回退中文目的地
  const searchQuery = search.trim().toLowerCase();
  const searchResults = searchQuery ? allCountries.flatMap(c => {
    const countryName = String(c.name || '');
    if (countryName.toLowerCase().includes(searchQuery)) {
      return [{ type: 'country', country: c }];
    }
    const matchedCities = c.cities.filter(city =>
      String(city || '').toLowerCase().includes(searchQuery)
    );
    return matchedCities.map(city => ({ type: 'city', country: c, city }));
  }) : null;

  const localSearchResults = searchLocalTravelData(trips, tripSearch);
  const filteredTrips = localSearchResults.trips
    .sort((a,b) => sortBy === 'name' ? a.city.localeCompare(b.city) : b.date.localeCompare(a.date));
  const onThisDayMemory = findOnThisDayMemory(trips);
  const hasSelection = selectedCities.length > 0 || customCity.trim().length > 0;

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D0D" />
      <ScrollView contentContainerStyle={[s.scroll, responsive.isExpanded && { width: '100%', maxWidth: responsive.contentMaxWidth, alignSelf: 'center' }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={s.header}>
          <View>
            <Text style={s.title}>WanderNote</Text>
            <Text style={s.subtitle}>{t('home_subtitle')}</Text>
          </View>
          <TouchableOpacity style={s.addBtn} onPress={handleNewTrip}>
            <Text style={s.addBtnText}>+ {t('home_new_trip')}</Text>
          </TouchableOpacity>
        </View>

        <CountdownCard trips={trips} daysLabel={t('countdown_days')} t={t} />
        {onThisDayMemory && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home_on_this_day_open', { city: onThisDayMemory.city, date: onThisDayMemory.date })} onPress={() => navigation.navigate('DayDetail', { tripId: onThisDayMemory.tripId, dayDate: onThisDayMemory.date })} style={s.memoryCard}>
              <View style={s.memoryTop}>
                <Text style={s.memoryEyebrow}>{t('home_on_this_day')}</Text>
                <Text style={s.memoryAge}>{t('home_on_this_day_years', { year: onThisDayMemory.year })}</Text>
              </View>
              <View style={s.memoryTripRow}>
                <Text style={s.memoryEmoji}>{onThisDayMemory.emoji}</Text>
                <View style={{flex:1}}>
                  <Text style={s.memoryCity} numberOfLines={1}>{onThisDayMemory.city}</Text>
                  <Text style={s.memoryDate}>{onThisDayMemory.date}</Text>
                </View>
                <Text style={s.memoryArrow}>›</Text>
              </View>
              {!!onThisDayMemory.note && <Text style={s.memoryNote} numberOfLines={2}>{onThisDayMemory.note}</Text>}
              {onThisDayMemory.photoCount > 0 && <Text style={s.memoryMedia}>{t('home_on_this_day_photos', { count: onThisDayMemory.photoCount })}</Text>}
            </TouchableOpacity>
        )}
        <View style={s.statsRow}>
          {[
            [String(trips.length),t('stat_trips')],
            [String(trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+d.memos.length,0),0)),t('stat_memos')],
            [String(trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+(d.photos||[]).length,0),0)),t('stat_photos')],
            // [String(trips.reduce((a,t)=>a+t.days.reduce((b,d)=>b+(d.videos||[]).length,0),0)),t('stat_videos')], // v2.0
            [String(trips.reduce((a,t)=>a+t.days.length,0)),t('stat_days')],
          ].map(([n,l]) => (
            <View key={l} style={s.statBox}>
              <Text style={s.statNum}>{n}</Text>
              <Text style={s.statLabel}>{l}</Text>
            </View>
          ))}
        </View>

        <Text style={s.sectionTitle}>{t('home_recent_trips')}</Text>
        <View style={{flexDirection:'row',gap:10,marginBottom:14}}>
          <TextInput
            style={{flex:1,backgroundColor:'#161616',borderRadius:12,padding:10,color:'#F0EDE8',fontSize:14,borderWidth:1,borderColor:'#242424'}}
            placeholder={t("home_search_trip")}
            placeholderTextColor="#929292"
            value={tripSearch}
            onChangeText={setTripSearch}
          />
          <TouchableOpacity
            onPress={()=>setSortBy(sortBy==='date'?'name':'date')}
            style={{backgroundColor:'#161616',borderRadius:12,padding:10,borderWidth:1,borderColor:'#242424',justifyContent:'center'}}>
            <Text style={{color:'#D4AF37',fontSize:12}}>{sortBy==='date'?t('home_sort_date'):t('home_sort_name')}</Text>
          </TouchableOpacity>
        </View>
        {tripSearch.trim().length > 0 && localSearchResults.notes.length > 0 && (
          <View style={{marginBottom:14}}>
            <Text style={s.sectionTitle}>{t('home_search_notes_title')}</Text>
            {localSearchResults.notes.map(({trip, day, memo}, index) => (
              <TouchableOpacity
                key={`${trip.id}-${day.date}-${memo.id ?? index}`}
                style={s.searchResultRow}
                onPress={() => navigation.navigate('DayDetail', {tripId: trip.id, dayDate: day.date})}
              >
                <View style={{flex:1}}>
                  <Text style={s.searchResultTitle} numberOfLines={1}>{trip.city} · {day.date}</Text>
                  <Text style={s.searchResultText} numberOfLines={2}>{memo.text}</Text>
                </View>
                <Text style={s.searchResultArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {tripSearch.trim().length > 0 && localSearchResults.trips.length === 0 && (
          <Text style={s.searchEmpty}>{t('home_search_no_results')}</Text>
        )}
        {trips.length === 0 && (
          <View style={s.emptyBox}>
            <View style={s.emptyCard}>
              <Text style={s.emptyEmoji}>🌍</Text>
              <Text style={s.emptyTitle}>{t('home_empty_title')}</Text>
              <Text style={s.emptyText}>{t('home_empty_text')}</Text>
              <TouchableOpacity style={s.emptyBtn} onPress={handleNewTrip}>
                <Text style={s.emptyBtnText}>+ {t('home_create_trip')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        <View style={s.tripGrid}>
        {filteredTrips.map(trip => {
          const tripMemoCount = trip.days.reduce((count, day) => count + day.memos.length, 0);
          return (
          <TouchableOpacity key={trip.id} style={[s.card, { width: tripCardWidth }, responsive.isExpanded && s.expandedTripCard]}
            onPress={() => navigation.navigate('TripDetail', { tripId: trip.id })}
            onLongPress={() => deleteTrip(trip.id, trip.city)}
            disabled={deletingId === trip.id}>
            <View style={s.cardEmoji}><Text style={{fontSize:22}}>{trip.emoji}</Text></View>
            <View style={responsive.isExpanded ? {width:'100%'} : {flex:1}}>
              <Text style={s.cityName} numberOfLines={1} ellipsizeMode='tail'>{trip.city}</Text>
              <Text style={s.countryName} numberOfLines={responsive.isExpanded ? 2 : 1}>{trip.country} · {trip.days.length} {t('unit_days', { count: trip.days.length })} · {tripMemoCount} {t('unit_memos', { count: tripMemoCount })}</Text>
            </View>
            <Text style={s.cardDate} numberOfLines={1}>{trip.plannedDate && trip.plannedEndDate && isTripDateRangeValid(trip.plannedDate, trip.plannedEndDate)
              ? t('trip_date_range', { start: trip.plannedDate, end: trip.plannedEndDate })
              : trip.plannedDate || trip.date}</Text>
          </TouchableOpacity>
          );
        })}
        </View>
        {trips.length > 0 && <Text style={s.longPressHint}>{t('home_long_press_delete')}</Text>}
      </ScrollView>

      <Modal visible={showAdd} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={[s.overlay, responsive.isExpanded && s.expandedOverlay]}>
          <View style={[s.sheet, responsive.isExpanded && s.expandedSheet]}>

            {/* Step 1: 选国家 */}
            {step===1 && <>
              <View style={s.sheetHeader}>
                <Text style={s.sheetTitle}>{t('new_trip_select_destination')}</Text>
                <TouchableOpacity onPress={()=>{resetForm();setShowAdd(false);}}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
              </View>
              <TextInput style={s.searchBox} placeholder={t("new_trip_search_destination")} placeholderTextColor="#444" value={search} onChangeText={value=>{setSearch(value);setSelectedContinent(null);}} returnKeyType="search" onSubmitEditing={findDestination} />
              {search.trim().length >= 2 && (
                <TouchableOpacity accessibilityRole="button" disabled={placeSearchLoading} onPress={findDestination} style={s.listItem}>
                  <Text style={s.customDestinationTitle}>{t(placeSearchLoading ? 'destination_searching' : 'destination_search_action')}</Text>
                </TouchableOpacity>
              )}
              <ScrollView style={{maxHeight:420}} nestedScrollEnabled>
                {searchResults && searchResults.map((item, idx)=>(
                  <TouchableOpacity key={idx} style={s.listItem} onPress={()=>{
                    setSelectedPlace(null);
                    setSelectedCountry(item.country);
                    if (item.type === 'city') {
                      setSelectedCities([item.city]);
                      setStep(3);
                    } else {
                      setStep(2);
                    }
                  }}>
                    <Text style={s.listItemText}>
                      {item.type === 'city' ? `${item.city}（${item.country.name}）` : item.country.name}
                    </Text>
                  </TouchableOpacity>
                ))}
                {placeSearchFinished && placeResults.length === 0 && (
                  <View style={s.placeSearchLoading}>
                    <Text style={s.placeSearchLoadingText}>
                      {t('destination_search_empty')}
                    </Text>
                  </View>
                )}
                {placeResults.map(place => (
                  <TouchableOpacity
                    key={place.id}
                    style={s.placeCandidateItem}
                    onPress={() => useOnlinePlaceDestination(place)}>
                    <Text style={s.placeCandidateTitle} numberOfLines={1}>
                      {place.name}
                    </Text>
                    <Text style={s.placeCandidateMeta} numberOfLines={2}>
                      {place.displayName || place.country || place.type}
                    </Text>
                  </TouchableOpacity>
                ))}
                {!!search.trim() && (
                  <TouchableOpacity style={s.customDestinationItem} onPress={useSearchAsCustomDestination}>
                    <Text style={s.customDestinationTitle}>
                      {i18n.language?.startsWith('zh') ? `使用“${search.trim()}”创建目的地` : `Use “${search.trim()}” as destination`}
                    </Text>
                    <Text style={s.customDestinationHint}>
                      {i18n.language?.startsWith('zh')
                        ? '适合城市、小镇、小岛、景区或自定义地点'
                        : 'For cities, towns, islands, attractions, or custom places'}
                    </Text>
                  </TouchableOpacity>
                )}
                {!search && !selectedContinent && destinationSource.map(cont=>(
                  <TouchableOpacity key={cont.name} style={s.continentItem} onPress={()=>setSelectedContinent(cont)}>
                    <Text style={s.continentText}>{cont.name}</Text>
                    <Text style={s.continentArrow}>→</Text>
                  </TouchableOpacity>
                ))}
                {!search && selectedContinent && <>
                  <TouchableOpacity style={{paddingVertical:12,marginBottom:4}} onPress={()=>setSelectedContinent(null)}>
                    <Text style={s.backBtn}>← {selectedContinent.name}</Text>
                  </TouchableOpacity>
                  {selectedContinent.countries.map(c=>(
                    <TouchableOpacity key={c.name} style={s.listItem} onPress={()=>{setSelectedCountry(c);setStep(2);}}>
                      <Text style={s.listItemText}>{c.name}</Text>
                    </TouchableOpacity>
                  ))}
                </>}
              </ScrollView>
            </>}

            {/* Step 2: 多选城市 */}
            {step===2 && <>
              <View style={s.sheetHeader}>
                <TouchableOpacity onPress={()=>setStep(1)}><Text style={s.backBtn}>← {selectedCountry?.name}</Text></TouchableOpacity>
                <TouchableOpacity onPress={()=>{resetForm();setShowAdd(false);}}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
              </View>
              <Text style={s.inputLabel}>{t("new_trip_recommended")} <Text style={{color:'#444',fontSize:10}}>{t("new_trip_multi_select")}</Text></Text>
              <ScrollView style={{maxHeight:200}} nestedScrollEnabled>
                <View style={s.cityGrid}>
                  {selectedCountry?.cities.map(c=>(
                    <TouchableOpacity
                      key={c}
                      style={[s.cityChip, selectedCities.includes(c) && s.cityChipActive]}
                      onPress={()=>{
                        setSelectedPlace(null);
                        setCustomCity('');
                        setSelectedCities(prev =>
                          prev.includes(c) ? prev.filter(x=>x!==c) : [...prev, c]
                        );
                      }}>
                      <Text style={[s.cityChipText, selectedCities.includes(c) && s.cityChipTextActive]}>
                        {selectedCities.includes(c) ? '✓ ' : ''}{c}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={[s.inputLabel,{marginTop:16}]}>{t("new_trip_manual_input")}</Text>
              <TextInput
                style={s.input}
                placeholder={t("new_trip_city_placeholder")}
                placeholderTextColor="#444"
                value={customCity}
                onChangeText={t=>{setSelectedPlace(null); setCustomCity(t); if(t) setSelectedCities([]);}}
              />

              {hasSelection && (
                <View>
                  {selectedCities.length > 0 && (
                    <Text style={s.selectedHint}>
                      {t('new_trip_selected')} {selectedCities.length}: {selectedCities.join(' · ')}
                    </Text>
                  )}
                  <TouchableOpacity style={s.nextBtn} onPress={()=>setStep(3)}>
                    <Text style={s.nextBtnText}>{t('next')} →</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>}

            {/* Step 3: 选 emoji */}
            {step===3 && <>
              <View style={s.sheetHeader}>
                <TouchableOpacity onPress={()=>setStep(2)}>
                  <Text style={s.backBtn}>← {customCity || selectedCities.join('、')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={()=>{resetForm();setShowAdd(false);}}><Text style={s.closeBtn}>✕</Text></TouchableOpacity>
              </View>

              {/* 目的地天气预报 */}
              {forecastLoading && (
                <View style={{backgroundColor:'#0D2B28',borderRadius:12,padding:12,marginBottom:12,alignItems:'center'}}>
                  <Text style={{color:'#4ECDC490',fontSize:13}}>{t("new_trip_loading_weather")}</Text>
                </View>
              )}
              {forecast && !forecastLoading && (
                <View style={{backgroundColor:'#0D2B28',borderRadius:12,padding:12,marginBottom:12,borderWidth:1,borderColor:'#4ECDC430'}}>
                  <Text style={{color:'#4ECDC4',fontSize:12,marginBottom:8,letterSpacing:1}}>📍 {t("new_trip_7day_weather")}</Text>
                  <View style={{flexDirection:'row',gap:6}}>
                    {forecast.slice(0,7).map((day,i)=>(
                      <View key={i} style={{flex:1,alignItems:'center',gap:2}}>
                        <Text style={{fontSize:10,color:'#555'}}>{i===0?t('today_short'):day.date.slice(5).replace('-','/')}</Text>
                        <Text style={{fontSize:16}}>{day.emoji}</Text>
                        <Text style={{fontSize:10,color:'#4ECDC4'}}>{Math.round(day.maxTemp)}°</Text>
                        <Text style={{fontSize:10,color:'#555'}}>{Math.round(day.minTemp)}°</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
              <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
                <Text style={{fontSize:16,color:'#F0EDE8',fontWeight:'500'}}>✈️ {t("new_trip_departure_countdown")}</Text>
                <TouchableOpacity
                  onPress={()=>setEnableCountdown(!enableCountdown)}
                  style={{backgroundColor:enableCountdown?'#4ECDC4':'#D4AF3730',borderRadius:14,paddingHorizontal:16,paddingVertical:6,borderWidth:1,borderColor:enableCountdown?'#4ECDC4':'#D4AF37'}}>
                  <Text style={{color:enableCountdown?'#0D0D0D':'#D4AF37',fontSize:13,fontWeight:'600'}}>
                    {enableCountdown?t('new_trip_enabled'):t('new_trip_enable')}
                  </Text>
                </TouchableOpacity>
              </View>
              {enableCountdown && <View style={{backgroundColor:'#1A1A1A',borderRadius:14,marginBottom:16,overflow:'hidden',borderWidth:1,borderColor:'#2A2A2A'}}>
                <DateTimePicker
                  value={plannedDateObj}
                  mode="date"
                  display="spinner"
                  maximumDate={new Date(2035,11,31)}
                  onChange={(_,date)=>{ if(date) { setPlannedDateObj(date); if (plannedEndDateObj < date) setPlannedEndDateObj(date); } }}
                  locale={isZh ? 'zh-CN' : 'en-US'}
                  style={{height:130}}
                  textColor="#F0EDE8"
                />
              </View>}
              {enableCountdown && (
                <>
                  <TouchableOpacity
                    accessibilityRole="switch"
                    accessibilityState={{ checked: enableReturnDate }}
                    onPress={() => setEnableReturnDate(value => !value)}
                    style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingVertical:10, marginBottom:8 }}
                  >
                    <Text style={{fontSize:14,color:'#F0EDE8'}}>{t('trip_return_date')}</Text>
                    <Text style={{fontSize:13,color:enableReturnDate?'#4ECDC4':'#D4AF37'}}>{enableReturnDate?t('new_trip_enabled'):t('new_trip_enable')}</Text>
                  </TouchableOpacity>
                  {enableReturnDate && (
                    <View style={{backgroundColor:'#1A1A1A',borderRadius:14,marginBottom:16,overflow:'hidden',borderWidth:1,borderColor:'#2A2A2A'}}>
                      <DateTimePicker
                        value={plannedEndDateObj < plannedDateObj ? plannedDateObj : plannedEndDateObj}
                        mode="date"
                        display="spinner"
                        minimumDate={plannedDateObj}
                        maximumDate={new Date(2035,11,31)}
                        onChange={(_,date)=>{ if(date) setPlannedEndDateObj(date); }}
                        locale={isZh ? 'zh-CN' : 'en-US'}
                        style={{height:130}}
                        textColor="#F0EDE8"
                      />
                    </View>
                  )}
                </>
              )}
              <Text style={s.inputLabel}>
                {t('new_trip_select_icon')} <Text style={{color:'#444',fontSize:10}}>{t('new_trip_icon_optional')}</Text>
              </Text>
              <ScrollView style={{maxHeight:260}} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                <View style={s.emojiRow}>
                  {EMOJIS.map((e,i)=>(
                    <TouchableOpacity key={`${e}_${i}`} style={[s.emojiBtn,selectedEmoji===e&&s.emojiBtnActive]} onPress={()=>setSelectedEmoji(selectedEmoji===e?null:e)}>
                      <Text style={{fontSize:22}}>{e}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <View style={{flexDirection:'row',gap:12,marginTop:16}}>
                <TouchableOpacity style={s.cancelBtn} onPress={()=>{resetForm();setShowAdd(false);}}>
                  <Text style={s.cancelText}>{t('cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.confirmBtn} onPress={addTrip}>
                  <Text style={s.confirmText}>{t('new_trip_start_record')} →</Text>
                </TouchableOpacity>
              </View>
            </>}

          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container:{flex:1,backgroundColor:'#0D0D0D'},
  scroll:{padding:24,paddingBottom:100},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',marginBottom:24,marginTop:12},
  title:{fontSize:32,color:'#F0EDE8',fontWeight:'300',letterSpacing:-1},
  subtitle:{fontSize:14,color:'#A0A0A0',marginTop:4},
  addBtn:{backgroundColor:'#D4AF3720',borderWidth:1,borderColor:'#D4AF3750',borderRadius:20,paddingHorizontal:16,paddingVertical:8},
  addBtnText:{color:'#D4AF37',fontSize:13},
  statsRow:{flexDirection:'row',gap:12,marginBottom:28},
  statBox:{flex:1,backgroundColor:'#161616',borderRadius:12,padding:14,alignItems:'center',borderWidth:1,borderColor:'#242424'},
  statNum:{fontSize:22,color:'#D4AF37',fontWeight:'300'},
  statLabel:{fontSize:11,color:'#A0A0A0',marginTop:4},
  sectionTitle:{fontSize:11,color:'#A0A0A0',letterSpacing:3,textTransform:'uppercase',marginBottom:14},
  emptyBox:{alignItems:'center',paddingVertical:24,paddingHorizontal:8},
  emptyCard:{borderWidth:1,borderColor:'#2A2A2A',borderStyle:'dashed',borderRadius:20,padding:32,alignItems:'center',width:'100%'},
  emptyEmoji:{fontSize:52,marginBottom:16},
  emptyTitle:{fontSize:18,color:'#F0EDE8',fontWeight:'300',marginBottom:8},
  emptyText:{fontSize:14,color:'#A0A0A0',textAlign:'center',lineHeight:20,marginBottom:20},
  emptyHint:{fontSize:13,color:'#929292',marginTop:6},
  emptyBtn:{backgroundColor:'#D4AF3720',borderWidth:1,borderColor:'#D4AF3750',borderRadius:20,paddingHorizontal:20,paddingVertical:10},
  emptyBtnText:{color:'#D4AF37',fontSize:14},
  card:{backgroundColor:'#161616',borderRadius:14,padding:16,marginBottom:10,flexDirection:'row',alignItems:'center',gap:14,borderWidth:1,borderColor:'#242424'},
  tripGrid:{flexDirection:'row',flexWrap:'wrap',gap:10},
  expandedTripCard:{minHeight:104,flexDirection:'column',alignItems:'flex-start',gap:8},
  cardEmoji:{width:44,height:44,borderRadius:12,backgroundColor:'#D4AF3720',alignItems:'center',justifyContent:'center'},
  cityName:{fontSize:16,color:'#F0EDE8'},
  countryName:{fontSize:12,color:'#A0A0A0',marginTop:3},
  cardDate:{fontSize:12,color:'#929292'},
  searchResultRow:{backgroundColor:'#161616',borderRadius:8,padding:12,marginBottom:8,flexDirection:'row',alignItems:'center',gap:12,borderWidth:1,borderColor:'#242424'},
  searchResultTitle:{fontSize:13,color:'#F0EDE8',marginBottom:4},
  searchResultText:{fontSize:13,color:'#A0A0A0',lineHeight:18},
  searchResultArrow:{fontSize:22,color:'#4ECDC4'},
  memoryCard:{backgroundColor:'#1B1914',borderWidth:1,borderColor:'#6F5A2B',borderRadius:12,padding:15,marginBottom:18},
  memoryTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  memoryEyebrow:{fontSize:11,color:'#D4AF37',fontWeight:'600'},memoryAge:{fontSize:10,color:'#8E805E'},
  memoryTripRow:{flexDirection:'row',alignItems:'center',gap:10,marginTop:10},memoryEmoji:{fontSize:26},
  memoryCity:{fontSize:15,color:'#F0EDE8'},memoryDate:{fontSize:11,color:'#8E805E',marginTop:3},memoryArrow:{fontSize:25,color:'#D4AF37'},
  memoryNote:{fontSize:12,color:'#C8C1B2',lineHeight:18,marginTop:10},memoryMedia:{fontSize:10,color:'#8E805E',marginTop:7},
  searchEmpty:{fontSize:13,color:'#929292',paddingVertical:8,marginBottom:8},
  longPressHint:{textAlign:'center',color:'#929292',fontSize:12,marginTop:8},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#000000BB'},
  expandedOverlay:{justifyContent:'center',alignItems:'center',padding:24},
  sheet:{backgroundColor:'#111',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:48,borderTopWidth:1,borderColor:'#2A2A2A',maxHeight:'92%'},
  expandedSheet:{width:'100%',maxWidth:620,alignSelf:'center',borderRadius:20,borderWidth:1,borderColor:'#2A2A2A'},
  sheetHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:20},
  sheetTitle:{fontSize:20,color:'#F0EDE8',fontWeight:'300'},
  closeBtn:{fontSize:18,color:'#555',padding:4},
  backBtn:{fontSize:15,color:'#D4AF37'},
  searchBox:{backgroundColor:'#1A1A1A',borderRadius:12,padding:12,color:'#F0EDE8',fontSize:14,marginBottom:12,borderWidth:1,borderColor:'#2A2A2A'},
  continentItem:{padding:18,borderBottomWidth:1,borderBottomColor:'#1A1A1A',flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  continentText:{fontSize:17,color:'#CCC'},
  continentArrow:{color:'#444',fontSize:16},
  placeSearchLoading:{
    paddingVertical:10,
    paddingHorizontal:12,
  },
  placeSearchLoadingText:{
    color:'#777',
    fontSize:12,
  },
  placeCandidateItem:{
    backgroundColor:'#0F1715',
    borderWidth:1,
    borderColor:'#4ECDC440',
    borderRadius:14,
    padding:14,
    marginBottom:10,
  },
  placeCandidateTitle:{
    color:'#4ECDC4',
    fontSize:15,
    fontWeight:'700',
    marginBottom:4,
  },
  placeCandidateMeta:{
    color:'#888',
    fontSize:12,
    lineHeight:18,
  },
  customDestinationItem:{
    backgroundColor:'#111',
    borderWidth:1,
    borderColor:'#D4AF3740',
    borderRadius:14,
    padding:14,
    marginBottom:10,
  },
  customDestinationTitle:{
    color:'#D4AF37',
    fontSize:15,
    fontWeight:'700',
    marginBottom:4,
  },
  customDestinationHint:{
    color:'#777',
    fontSize:12,
    lineHeight:18,
  },
  listItem:{padding:16,borderBottomWidth:1,borderBottomColor:'#1A1A1A'},
  listItemText:{fontSize:16,color:'#888'},
  inputLabel:{fontSize:11,color:'#555',letterSpacing:2,textTransform:'uppercase',marginBottom:10},
  cityGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:8},
  cityChip:{paddingHorizontal:14,paddingVertical:8,borderRadius:20,backgroundColor:'#1A1A1A',borderWidth:1,borderColor:'#2A2A2A'},
  cityChipActive:{backgroundColor:'#D4AF3720',borderColor:'#D4AF37'},
  cityChipText:{fontSize:14,color:'#666'},
  cityChipTextActive:{color:'#D4AF37'},
  input:{backgroundColor:'#1A1A1A',borderRadius:12,padding:14,color:'#F0EDE8',fontSize:15,marginBottom:16,borderWidth:1,borderColor:'#2A2A2A'},
  selectedHint:{color:'#D4AF37',fontSize:12,marginBottom:10,textAlign:'center'},
  nextBtn:{backgroundColor:'#D4AF37',borderRadius:14,padding:16,alignItems:'center'},
  nextBtnText:{color:'#0D0D0D',fontSize:15,fontWeight:'700'},
  emojiRow:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingBottom:8},
  emojiBtn:{width:44,height:44,borderRadius:10,backgroundColor:'#1A1A1A',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#2A2A2A'},
  emojiBtnActive:{borderColor:'#D4AF37',backgroundColor:'#D4AF3720'},
  cancelBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#1A1A1A',alignItems:'center'},
  cancelText:{color:'#555',fontSize:15},
  confirmBtn:{flex:1,padding:16,borderRadius:14,backgroundColor:'#D4AF37',alignItems:'center'},
  confirmText:{color:'#0D0D0D',fontSize:15,fontWeight:'700'},
});
