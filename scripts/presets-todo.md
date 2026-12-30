# 预设待办清单（2026-12-14 迈阿密可可海滩批次后，待办清零）

已生成 71 城。2026-12-13 欧洲批次新增布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；由 `scripts/build-europe-feb-cities.py` 生成并验证。随后新增赫尔辛基与瓦加，由 `scripts/build-may-faroe-cities.py` 生成并验证；2026-12-14 新增奥克兰与汉密尔顿，由 `scripts/build-nz-cities.py` 生成并验证。随后新增休斯顿、奥斯汀与布朗斯维尔，由 `scripts/build-texas-cities.py` 生成并验证。随后新增洛杉矶与奥兰多，由 `scripts/build-la-orlando-cities.py` 生成并验证。随后新增迈阿密与可可海滩，由 `scripts/build-miami-cocoa-cities.py` 生成并验证。Geofabrik 包保留在 `/Volumes/1T/geofabrik-europe/`。待办清零，无剩余待办城市。

等高线：Copernicus DEM 瓦片按城市所在 1° 格下载
（`https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_<tile>_DEM/`），
窗口/等高线/合并流程见 lib/mapPhoto/README.md 欧洲扩充批次记录；
平原城间隔 10m、丘陵 20m、山地 50m，密集平原城（如米兰）用
20m + rdp 0.0003 + min-len 200 控体积。

2026-12-19 第85轮第5批：新增维罗纳（Verona），由 `scripts/build-verona-city.py` 从本地东北意大利 PBF 与 Copernicus DEM 生成并验证。

2026-12-19 第86轮第5批：新增博洛尼亚（Bologna），由 `scripts/build-bologna-city.py` 从本地东北意大利 PBF 与 Copernicus DEM 生成并验证。

2026-12-19 第87轮第5批：新增帕多瓦（Padova），由 `scripts/build-padova-city.py` 生成。

2026-12-19 第88轮第5批：新增特伦托（Trento），由 `scripts/build-trento-city.py` 生成。

2026-12-20 第89轮第5批：新增维琴察（Vicenza），由 `scripts/build-vicenza-city.py` 生成。
2026-12-20 第90轮第5批：新增博尔扎诺（Bolzano），由 `scripts/build-bolzano-city.py` 生成。

2026-12-20 第91轮第5批：新增的里雅斯特（Trieste），由 `scripts/build-trieste-city.py` 生成。

2026-12-20 第92轮第5批：新增乌迪内（Udine），由 `scripts/build-udine-city.py` 生成。
2026-12-20 第93轮第5批：新增特雷维索（Treviso），由 `scripts/build-treviso-city.py` 生成。

2026-12-20 第94轮第5批：新增费拉拉（Ferrara），由 `scripts/build-ferrara-city.py` 生成。

2026-12-20 第95轮第5批：新增拉韦纳（Ravenna），由 `scripts/build-ravenna-city.py` 生成。

2026-12-20 第96轮第5批：新增摩德纳（Modena），由 `scripts/build-modena-city.py` 生成。
2026-12-20 第97轮第5批：新增帕尔马（Parma），由 `scripts/build-parma-city.py` 生成。
2026-12-21 第98轮第5批：新增雷根斯堡（Regensburg），由 `scripts/build-regensburg-city.py` 生成。
2026-12-21 第99轮第5批：新增纽伦堡（Nuremberg），由 `scripts/build-nuremberg-city.py` 生成。
2026-12-21 第100轮第5批：新增奥格斯堡（Augsburg），由 `scripts/build-augsburg-city.py` 生成。
2026-12-21 第101轮第5批：新增维尔茨堡（Würzburg），由 `scripts/build-wuerzburg-city.py` 生成。
2026-12-21 第102轮第5批：新增班贝格（Bamberg），由 `scripts/build-bamberg-city.py` 生成。
2026-12-21 第103轮第5批：新增拜罗伊特（Bayreuth），由 `scripts/build-bayreuth-city.py` 生成。
2026-12-21 第104轮第5批：新增罗滕堡（Rothenburg），由 `scripts/build-rothenburg-city.py` 生成。
2026-12-21 第105轮第5批：新增埃尔朗根（Erlangen），由 `scripts/build-erlangen-city.py` 生成。
2026-12-22 第106轮第5批：新增英戈尔施塔特（Ingolstadt），由 `scripts/build-ingolstadt-city.py` 生成。
2026-12-22 第107轮第5批：新增弗赖辛（Freising），由 `scripts/build-freising-city.py` 生成。
2026-12-22 第108轮第5批：新增安斯巴赫（Ansbach），由 `scripts/build-ansbach-city.py` 生成。
2026-12-22 第109轮第5批：新增安贝格（Amberg），由 `scripts/build-amberg-city.py` 生成。
2026-12-22 第110轮第5批：新增帕绍（Passau），由 `scripts/build-passau-city.py` 生成。
2026-12-22 第111轮第5批：新增兰茨胡特（Landshut），由 `scripts/build-landshut-city.py` 生成。
2026-12-22 第112轮第5批：新增罗森海姆（Rosenheim），由 `scripts/build-rosenheim-city.py` 生成。
2026-12-22 第113轮第5批：新增肯普滕（Kempten），由 `scripts/build-kempten-city.py` 生成。
2026-12-22 第114轮第5批：新增菲森（Fuessen），由 `scripts/build-fuessen-city.py` 生成。
2026-12-22 第115轮第5批：新增加尔米施（Garmisch），由 `scripts/build-garmisch-city.py` 生成。
2026-12-22 第116轮第5批：新增贝希特斯加登（Berchtesgaden），由 `scripts/build-berchtesgaden-city.py` 生成。
2026-12-22 第117轮第5批：新增奥伯斯多夫（Oberstdorf），由 `scripts/build-oberstdorf-city.py` 生成。
2026-12-22 第118轮第5批：新增米滕瓦尔德（Mittenwald），由 `scripts/build-mittenwald-city.py` 生成。
2026-12-22 第119轮第5批：新增巴特特尔茨（Bad Toelz），由 `scripts/build-badtoelz-city.py` 生成。
2026-12-22 第120轮第5批：新增泰根湖（Tegernsee），由 `scripts/build-tegernsee-city.py` 生成。
2026-12-22 第121轮第5批：新增施利尔湖（Schliersee），由 `scripts/build-schliersee-city.py` 生成。
2026-12-22 第122轮第5批：新增基姆湖（Chiemsee），由 `scripts/build-chiemsee-city.py` 生成。
2026-12-22 第123轮第5批：新增国王湖（Koenigssee），由 `scripts/build-koenigssee-city.py` 生成。
2026-12-23 第124轮第5批：新增巴特赖兴哈尔（Bad Reichenhall），由 `scripts/build-badreichenhall-city.py` 生成。
2026-12-23 第125轮第5批：新增特劳恩施泰因（Traunstein），由 `scripts/build-traunstein-city.py` 生成。
2026-12-23 第126轮第5批：新增瓦瑟堡（Wasserburg am Inn），由 `scripts/build-wasserburg-city.py` 生成。
2026-12-23 第127轮第5批：新增布格豪森（Burghausen），由 `scripts/build-burghausen-city.py` 生成。
2026-12-23 第128轮第5批：新增米尔多夫（Mühldorf am Inn），由 `scripts/build-muehldorf-city.py` 生成。
2026-12-23 第129轮第5批：新增阿尔特廷（Altötting），由 `scripts/build-altoetting-city.py` 生成。
2026-12-23 第130轮第5批：新增辛巴赫（Simbach am Inn），由 `scripts/build-simbach-city.py` 生成。
2026-12-23 第131轮第5批：新增法尔基兴（Pfarrkirchen），由 `scripts/build-pfarrkirchen-city.py` 生成。
2026-12-23 第132轮第5批：新增代根多夫（Deggendorf），由 `scripts/build-deggendorf-city.py` 生成。
2026-12-23 第133轮第5批：新增施特劳宾（Straubing），由 `scripts/build-straubing-city.py` 生成。
2026-12-23 第134轮第5批：新增卡姆（Cham），由 `scripts/build-cham-city.py` 生成。
2026-12-23 第135轮第5批：新增魏登（Weiden），由 `scripts/build-weiden-city.py` 生成。
2026-12-23 第136轮第5批：新增施万多夫（Schwandorf），由 `scripts/build-schwandorf-city.py` 生成。
2026-12-23 第137轮第5批：新增纽马克特（Neumarkt），由 `scripts/build-neumarkt-city.py` 生成。
2026-12-23 第138轮第5批：新增艾希施泰特（Eichstätt），由 `scripts/build-eichstaett-city.py` 生成。
2026-12-23 第139轮第5批：新增多瑙沃特（Donauwörth），由 `scripts/build-donauwoerth-city.py` 生成。
2026-12-23 第140轮第5批：新增讷德林根（Nördlingen），由 `scripts/build-noerdlingen-city.py` 生成。
2026-12-23 第141轮第5批：新增丁克尔斯比尔（Dinkelsbühl），由 `scripts/build-dinkelsbuehl-city.py` 生成。
2026-12-23 第142轮第5批：新增福伊希特万根（Feuchtwangen），由 `scripts/build-feuchtwangen-city.py` 生成。
2026-12-23 第143轮第5批：新增希林斯菲斯特（Schillingsfürst），由 `scripts/build-schillingsfuerst-city.py` 生成。
2026-12-23 第144轮第5批：新增奥克森富特（Ochsenfurt），由 `scripts/build-ochsenfurt-city.py` 生成。
2026-12-23 第145轮第5批：新增基青根（Kitzingen），由 `scripts/build-kitzingen-city.py` 生成。
2026-12-23 第146轮第5批：新增弗希海姆（Forchheim），由 `scripts/build-forchheim-city.py` 生成。
2026-12-23 第147轮第5批：新增波滕施泰因（Pottenstein），由 `scripts/build-pottenstein-city.py` 生成。
2026-12-23 第148轮第5批：新增佩格尼茨（Pegnitz），由 `scripts/build-pegnitz-city.py` 生成。
2026-12-23 第149轮第5批：新增奥尔巴赫（Auerbach），由 `scripts/build-auerbach-city.py` 生成。
2026-12-23 第150轮第5批：新增埃申巴赫（Eschenbach），由 `scripts/build-eschenbach-city.py` 生成。
2026-12-23 第151轮第5批：新增凯姆纳特（Kemnath），由 `scripts/build-kemnath-city.py` 生成。
2026-12-23 第152轮第5批：新增蒂尔申罗伊特（Tirschenreuth），由 `scripts/build-tirschenreuth-city.py` 生成。
2026-12-23 第153轮第5批：新增埃尔本多夫（Erbendorf），由 `scripts/build-erbendorf-city.py` 生成。
2026-12-23 第154轮第5批：新增文迪施埃申巴赫（Windischeschenbach），由 `scripts/build-windischeschenbach-city.py` 生成。
2026-12-23 第155轮第5批：新增诺伊施塔特（Neustadt an der Waldnaab），由 `scripts/build-neustadt-city.py` 生成。
2026-12-23 第156轮第5批：新增福恩施特劳斯（Vohenstrauß），由 `scripts/build-vohenstrauss-city.py` 生成。
2026-12-23 第157轮第5批：新增纳布堡（Nabburg），由 `scripts/build-nabburg-city.py` 生成。
2026-12-23 第158轮第5批：新增施瓦岑费尔德（Schwarzenfeld），由 `scripts/build-schwarzenfeld-city.py` 生成。
2026-12-23 第159轮第5批：新增布格伦根费尔德（Burglengenfeld），由 `scripts/build-burglengenfeld-city.py` 生成。
2026-12-23 第160轮第5批：新增卡尔明茨（Kallmünz），由 `scripts/build-kallmuenz-city.py` 生成。
2026-12-23 第161轮第5批：新增雷根施陶夫（Regenstauf），由 `scripts/build-regenstauf-city.py` 生成。
2026-12-23 第162轮第5批：新增拉珀斯多夫（Lappersdorf），由 `scripts/build-lappersdorf-city.py` 生成。
2026-12-23 第163轮第5批：新增多瑙施陶夫（Donaustauf），由 `scripts/build-donaustauf-city.py` 生成。
2026-12-23 第164轮第5批：新增沃尔特（Wörth an der Donau），由 `scripts/build-woerth-city.py` 生成。
2026-12-23 第165轮第5批：新增博根（Bogen），由 `scripts/build-bogen-city.py` 生成。
2026-12-23 第166轮第5批：新增普拉特灵（Plattling），由 `scripts/build-plattling-city.py` 生成。
2026-12-23 第167轮第5批：新增奥斯特霍芬（Osterhofen），由 `scripts/build-osterhofen-city.py` 生成。
2026-12-23 第168轮第5批：新增菲尔斯霍芬（Vilshofen），由 `scripts/build-vilshofen-city.py` 生成。
2026-12-23 第169轮第5批：新增豪岑贝格（Hauzenberg），由 `scripts/build-hauzenberg-city.py` 生成。
2026-12-23 第170轮第5批：新增瓦尔德基兴（Waldkirchen），由 `scripts/build-waldkirchen-city.py` 生成。
2026-12-23 第171轮第5批：新增弗赖永（Freyung），由 `scripts/build-freyung-city.py` 生成。
2026-12-23 第172轮第5批：新增格拉费瑙（Grafenau），由 `scripts/build-grafenau-city.py` 生成。
2026-12-23 第173轮第5批：新增舍恩贝格（Schönberg），由 `scripts/build-schoenberg-city.py` 生成。
2026-12-23 第174轮第5批：新增蒂特林（Tittling），由 `scripts/build-tittling-city.py` 生成。
2026-12-23 第175轮第5批：新增埃京（Eging），由 `scripts/build-eging-city.py` 生成。
2026-12-23 第176轮第5批：新增胡特图姆（Hutthurm），由 `scripts/build-hutthurm-city.py` 生成。
2026-12-23 第177轮第5批：新增萨尔茨韦格（Salzweg），由 `scripts/build-salzweg-city.py` 生成。
2026-12-23 第178轮第5批：新增菲尔斯滕采尔（Fürstenzell），由 `scripts/build-fuerstenzell-city.py` 生成。
2026-12-23 第179轮第5批：新增奥滕堡（Ortenburg），由 `scripts/build-ortenburg-city.py` 生成。
2026-12-23 第180轮第5批：新增艾登巴赫（Aidenbach），由 `scripts/build-aidenbach-city.py` 生成。
2026-12-23 第181轮第5批：新增阿恩斯托夫（Arnstorf），由 `scripts/build-arnstorf-city.py` 生成。
2026-12-23 第182轮第5批：新增伊萨尔河畔兰道（Landau an der Isar），由 `scripts/build-landauisar-city.py` 生成。
2026-12-23 第183轮第5批：新增皮尔斯廷（Pilsting），由 `scripts/build-pilsting-city.py` 生成。
2026-12-23 第184轮第5批：新增丁戈尔芬（Dingolfing），由 `scripts/build-dingolfing-city.py` 生成。
2026-12-23 第185轮第5批：新增洛伊兴（Loiching），由 `scripts/build-loiching-city.py` 生成。
2026-12-23 第186轮第5批：新增尼德艾希巴赫（Niederaichbach），由 `scripts/build-niederaichbach-city.py` 生成。
2026-12-23 第187轮第5批：新增埃森巴赫（Essenbach），由 `scripts/build-essenbach-city.py` 生成。
2026-12-23 第188轮第5批：新增埃尔戈尔丁（Ergolding），由 `scripts/build-ergolding-city.py` 生成。
2026-12-23 第189轮第5批：新增阿尔特多夫（Altdorf），由 `scripts/build-altdorf-city.py` 生成。
2026-12-23 第190轮第5批：新增弗尔特（Furth），由 `scripts/build-furth-city.py` 生成。
2026-12-24 第191轮第5批：新增魏米希尔（Weihmichl），由 `scripts/build-weihmichl-city.py` 生成。
2026-12-24 第192轮第5批：新增普费芬豪森（Pfeffenhausen），由 `scripts/build-pfeffenhausen-city.py` 生成。
2026-12-24 第193轮第5批：新增迈因堡（Mainburg），由 `scripts/build-mainburg-city.py` 生成。
2026-12-24 第194轮第5批：新增沃尔恩扎赫（Wolnzach），由 `scripts/build-wolnzach-city.py` 生成。
2026-12-24 第195轮第5批：新增盖森费尔德（Geisenfeld），由 `scripts/build-geisenfeld-city.py` 生成。
2026-12-24 第196轮第5批：新增赖歇茨霍芬（Reichertshofen），由 `scripts/build-reichertshofen-city.py` 生成。
2026-12-24 第197轮第5批：新增曼兴（Manching），由 `scripts/build-manching-city.py` 生成。
2026-12-24 第198轮第5批：新增格罗斯梅林（Großmehring），由 `scripts/build-grossmehring-city.py` 生成。
2026-12-24 第199轮第5批：新增沃尔堡（Vohburg an der Donau），由 `scripts/build-vohburg-city.py` 生成。
2026-12-24 第200轮第5批：新增明希斯明斯特（Münchsmünster），由 `scripts/build-muenchsmuenster-city.py` 生成。
2026-12-24 第201轮第5批：新增多瑙河畔诺伊施塔特（Neustadt an der Donau），由 `scripts/build-neustadtdonau-city.py` 生成。
2026-12-24 第202轮第5批：新增凯尔海姆（Kelheim），由 `scripts/build-kelheim-city.py` 生成。
2026-12-24 第203轮第5批：新增多瑙河畔萨尔（Saal an der Donau），由 `scripts/build-saaldonau-city.py` 生成。
2026-12-24 第204轮第5批：新增巴特阿巴赫（Bad Abbach），由 `scripts/build-badabbach-city.py` 生成。
2026-12-24 第205轮第5批：新增特格恩海姆（Tegernheim），由 `scripts/build-tegernheim-city.py` 生成。
2026-12-24 第206轮第5批：新增多瑙河畔巴赫（Bach an der Donau），由 `scripts/build-bachdonau-city.py` 生成。
2026-12-24 第207轮第5批：新增基尔希罗特（Kirchroth），由 `scripts/build-kirchroth-city.py` 生成。
2026-12-24 第208轮第5批：新增帕克斯泰滕（Parkstetten），由 `scripts/build-parkstetten-city.py` 生成。
2026-12-24 第209轮第5批：新增施瓦察赫（Schwarzach），由 `scripts/build-schwarzach-city.py` 生成。
2026-12-24 第210轮第5批：新增梅滕（Metten），由 `scripts/build-metten-city.py` 生成。
2026-12-24 第211轮第5批：新增尼德拉尔泰希（Niederalteich），由 `scripts/build-niederalteich-city.py` 生成。
2026-12-24 第212轮第5批：新增亨格斯贝格（Hengersberg），由 `scripts/build-hengersberg-city.py` 生成。
2026-12-24 第213轮第5批：新增温策尔（Winzer），由 `scripts/build-winzer-city.py` 生成。
2026-12-24 第214轮第5批：新增霍夫基尔兴（Hofkirchen），由 `scripts/build-hofkirchen-city.py` 生成。
2026-12-24 第215轮第5批：新增温多夫（Windorf），由 `scripts/build-windorf-city.py` 生成。
2026-12-24 第216轮第5批：新增奥特斯基尔兴（Otterskirchen），由 `scripts/build-otterskirchen-city.py` 生成。
2026-12-24 第217轮第5批：新增蒂芬巴赫（Tiefenbach），由 `scripts/build-tiefenbach-city.py` 生成。
2026-12-24 第218轮第5批：新增奥伯恩策尔（Obernzell），由 `scripts/build-obernzell-city.py` 生成。
2026-12-24 第219轮第5批：新增昂特格里斯巴赫（Untergriesbach），由 `scripts/build-untergriesbach-city.py` 生成。
2026-12-24 第220轮第5批：新增戈特斯多夫（Gottsdorf），由 `scripts/build-gottsdorf-city.py` 生成。
2026-12-24 第221轮第5批：新增恩格尔哈茨策尔（Engelhartszell an der Donau），由 `scripts/build-engelhartszell-city.py` 生成。
2026-12-24 第222轮第5批：新增尼德兰纳（Niederranna），由 `scripts/build-niederranna-city.py` 生成。
2026-12-24 第223轮第5批：新增韦塞努费尔（Wesenufer），由 `scripts/build-wesenufer-city.py` 生成。
2026-12-24 第224轮第5批：新增海巴赫（Haibach ob der Donau），由 `scripts/build-haibach-city.py` 生成。
2026-12-24 第225轮第5批：新增阿沙赫（Aschach an der Donau），由 `scripts/build-aschach-city.py` 生成。
2026-12-24 第226轮第5批：新增费尔德基兴（Feldkirchen an der Donau），由 `scripts/build-feldkirchen-city.py` 生成。
2026-12-24 第227轮第5批：新增戈尔德沃特（Goldwörth），由 `scripts/build-goldwoerth-city.py` 生成。
2026-12-24 第228轮第5批：新增瓦尔丁（Walding），由 `scripts/build-walding-city.py` 生成。
2026-12-24 第229轮第5批：新增奥滕斯海姆（Ottensheim），由 `scripts/build-ottensheim-city.py` 生成。
2026-12-24 第230轮第5批：新增普赫瑙（Puchenau），由 `scripts/build-puchenau-city.py` 生成。
2026-12-24 第231轮第5批：新增林茨（Linz），由 `scripts/build-linz-city.py` 生成。
2026-12-24 第232轮第5批：新增施泰雷格（Steyregg），由 `scripts/build-steyregg-city.py` 生成。
2026-12-24 第233轮第5批：新增卢夫滕贝格（Luftenberg），由 `scripts/build-luftenberg-city.py` 生成。
2026-12-25 第234轮第5批：新增圣格奥尔根（St. Georgen an der Gusen），由 `scripts/build-st-georgen-an-der-gusen-city.py` 生成。
2026-12-25 第235轮第5批：新增兰根施泰因（Langenstein），由 `scripts/build-langenstein-city.py` 生成。
2026-12-25 第236轮第5批：新增毛特豪森（Mauthausen），由 `scripts/build-mauthausen-city.py` 生成。
2026-12-25 第237轮第5批：新增里德（Ried in der Riedmark），由 `scripts/build-ried-in-der-riedmark-city.py` 生成。
2026-12-25 第238轮第5批：新增施韦特贝格（Schwertberg），由 `scripts/build-schwertberg-city.py` 生成。
2026-12-25 第239轮第5批：新增佩尔格（Perg），由 `scripts/build-perg-city.py` 生成。
2026-12-25 第240轮第5批：新增阿尔宾（Arbing），由 `scripts/build-arbing-city.py` 生成。
2026-12-25 第241轮第5批：新增鲍姆加滕贝格（Baumgartenberg），由 `scripts/build-baumgartenberg-city.py` 生成。
2026-12-25 第242轮第5批：新增萨克森（Saxen），由 `scripts/build-saxen-city.py` 生成。
2026-12-25 第243轮第5批：新增格赖因（Grein），由 `scripts/build-grein-city.py` 生成。
2026-12-25 第244轮第5批：新增圣尼古拉（St. Nikola an der Donau），由 `scripts/build-st-nikola-an-der-donau-city.py` 生成。
2026-12-25 第245轮第5批：新增瓦尔德豪森（Waldhausen im Strudengau），由 `scripts/build-waldhausen-im-strudengau-city.py` 生成。
2026-12-25 第246轮第5批：新增内希灵（Nöchling），由 `scripts/build-noechling-city.py` 生成。
2026-12-25 第247轮第5批：新增韦恩斯（Weins），由 `scripts/build-weins-city.py` 生成。
2026-12-25 第248轮第5批：新增霍夫阿姆特普里尔（Hofamt Priel），由 `scripts/build-hofamt-priel-city.py` 生成。
2026-12-25 第249轮第5批：新增佩尔森博伊格（Persenbeug），由 `scripts/build-persenbeug-city.py` 生成。
2026-12-25 第250轮第5批：新增泽森施泰因（Säusenstein），由 `scripts/build-saeusenstein-city.py` 生成。
2026-12-25 第251轮第5批：新增多瑙河畔马尔巴赫（Marbach an der Donau），由 `scripts/build-marbach-an-der-donau-city.py` 生成。
2026-12-25 第252轮第5批：新增小珀赫拉恩（Klein-Pöchlarn），由 `scripts/build-klein-poechlarn-city.py` 生成。
2026-12-25 第253轮第5批：新增珀赫拉恩（Pöchlarn），由 `scripts/build-poechlarn-city.py` 生成。
2026-12-25 第253轮第5批：新增克鲁姆努斯鲍姆（Krummnußbaum），由 `scripts/build-krummnussbaum-city.py` 生成。
2026-12-25 第253轮第5批：新增莱本（Leiben），由 `scripts/build-leiben-city.py` 生成。
2026-12-25 第254轮第5批：新增梅尔克（Melk），由 `scripts/build-melk-city.py` 生成。
2026-12-25 第254轮第5批：新增多瑙河畔舍恩比赫尔（Schönbühel an der Donau），由 `scripts/build-schoenbuehel-an-der-donau-city.py` 生成。
2026-12-25 第254轮第5批：新增阿格斯巴赫集市镇（Aggsbach Markt），由 `scripts/build-aggsbach-markt-city.py` 生成。
2026-12-25 第255轮第5批：新增施皮茨（Spitz），由 `scripts/build-spitz-city.py` 生成。
2026-12-25 第255轮第5批：新增瓦豪地区魏森基兴（Weißenkirchen in der Wachau），由 `scripts/build-weissenkirchen-in-der-wachau-city.py` 生成。
2026-12-25 第255轮第5批：新增迪恩施泰因（Dürnstein），由 `scripts/build-duernstein-city.py` 生成。
2026-12-25 第256轮第5批：新增克雷姆斯（Krems an der Donau），由 `scripts/build-kremsAnDerDonau-city.py` 生成。
2026-12-25 第256轮第5批：新增毛特恩（Mautern an der Donau），由 `scripts/build-mauternAnDerDonau-city.py` 生成。
2026-12-25 第256轮第5批：新增特赖斯毛尔（Traismauer），由 `scripts/build-traismauer-city.py` 生成。
2026-12-25 第257轮第5批：新增茨文滕多夫（Zwentendorf an der Donau），由 `scripts/build-zwentendorf-an-der-donau-city.py` 生成。
2026-12-25 第257轮第5批：新增图尔恩（Tulln an der Donau），由 `scripts/build-tulln-an-der-donau-city.py` 生成。
2026-12-25 第257轮第5批：新增克洛斯特新堡（Klosterneuburg），由 `scripts/build-klosterneuburg-city.py` 生成。
2026-12-25 第258轮第5批：新增维也纳（Vienna），由 `scripts/build-vienna-city.py` 生成。
2026-12-25 第258轮第5批：新增施韦夏特（Schwechat），由 `scripts/build-schwechat-city.py` 生成。
2026-12-25 第258轮第5批：新增菲沙门德（Fischamend），由 `scripts/build-fischamend-city.py` 生成。
2026-12-25 第259轮第5批：新增佩特罗内尔-卡尔农通（Petronell-Carnuntum），由 `scripts/build-petronell-carnuntum-city.py` 生成。
2026-12-25 第259轮第5批：新增巴特多伊奇-阿尔滕堡（Bad Deutsch-Altenburg），由 `scripts/build-bad-deutsch-altenburg-city.py` 生成。
2026-12-25 第259轮第5批：新增海恩堡（Hainburg an der Donau），由 `scripts/build-hainburg-an-der-donau-city.py` 生成。
2026-12-25 第260轮第5批：新增布拉迪斯拉发（Bratislava），由 `scripts/build-bratislava-city.py` 生成。
2026-12-25 第260轮第5批：新增沙莫林（Šamorín），由 `scripts/build-samorin-city.py` 生成。
2026-12-25 第260轮第5批：新增杜纳伊斯卡斯特雷达（Dunajská Streda），由 `scripts/build-dunajska-streda-city.py` 生成。
2026-12-25 第261轮第5批：新增大梅杰尔（Veľký Meder），由 `scripts/build-velky-meder-city.py` 生成。
2026-12-25 第261轮第5批：新增科马尔诺（Komárno），由 `scripts/build-komarno-city.py` 生成。
2026-12-25 第261轮第5批：新增施图罗沃（Štúrovo），由 `scripts/build-sturovo-city.py` 生成。
2026-12-26 第262轮第5批：新增埃斯泰尔戈姆（Esztergom），由 `scripts/build-esztergom-city.py` 生成。
2026-12-26 第262轮第5批：新增维谢格拉德（Visegrád），由 `scripts/build-visegrad-city.py` 生成。
2026-12-26 第262轮第5批：新增瓦茨（Vác），由 `scripts/build-vac-city.py` 生成。
2026-12-26 第263轮第5批：新增圣安德烈（Szentendre），由 `scripts/build-szentendre-city.py` 生成。
2026-12-26 第263轮第5批：新增布达佩斯（Budapest），由 `scripts/build-budapest-city.py` 生成。
2026-12-26 第263轮第5批：新增埃尔德（Érd），由 `scripts/build-erd-city.py` 生成。
2026-12-26 第264轮第5批：新增绍兹豪隆包陶（Százhalombatta），由 `scripts/build-szazhalombatta-city.py` 生成。
2026-12-26 第264轮第5批：新增埃尔奇（Ercsi），由 `scripts/build-ercsi-city.py` 生成。
2026-12-26 第264轮第5批：新增阿多尼（Adony），由 `scripts/build-adony-city.py` 生成。
2026-12-26 第265轮第5批：新增拉察尔马什（Rácalmás），由 `scripts/build-racalmas-city.py` 生成。
2026-12-26 第265轮第5批：新增多瑙新城（Dunaújváros），由 `scripts/build-dunaujvaros-city.py` 生成。
2026-12-26 第265轮第5批：新增多瑙费尔德瓦尔（Dunaföldvár），由 `scripts/build-dunafoldvar-city.py` 生成。
2026-12-26 第266轮第5批：新增帕克什（Paks），由 `scripts/build-paks-city.py` 生成。
2026-12-26 第266轮第5批：新增卡洛乔（Kalocsa），由 `scripts/build-kalocsa-city.py` 生成。
2026-12-26 第266轮第5批：新增包姚（Baja），由 `scripts/build-baja-city.py` 生成。
2026-12-26 第267轮第5批：新增莫哈奇（Mohács），由 `scripts/build-mohacs-city.py` 生成。
2026-12-26 第267轮第5批：新增巴蒂纳（Batina），由 `scripts/build-batina-city.py` 生成。
2026-12-26 第267轮第5批：新增兹马耶瓦茨（Zmajevac），由 `scripts/build-zmajevac-city.py` 生成。
2026-12-26 第268轮第5批：新增苏扎（Suza），由 `scripts/build-suza-city.py` 生成。
2026-12-26 第268轮第5批：新增克涅热维维诺格拉迪（Kneževi Vinogradi），由 `scripts/build-knezevi-vinogradi-city.py` 生成。
2026-12-26 第268轮第5批：新增武科瓦尔（Vukovar），由 `scripts/build-vukovar-city.py` 生成。
2026-12-26 第269轮第5批：新增伊洛克（Ilok），由 `scripts/build-ilok-city.py` 生成。
2026-12-26 第269轮第5批：新增巴奇卡帕兰卡（Bačka Palanka），由 `scripts/build-backa-palanka-city.py` 生成。
2026-12-26 第269轮第5批：新增诺维萨德（Novi Sad），由 `scripts/build-novi-sad-city.py` 生成。
2026-12-26 第270轮第5批：新增斯雷姆斯基卡尔洛夫齐（Sremski Karlovci），由 `scripts/build-sremski-karlovci-city.py` 生成。
2026-12-26 第270轮第5批：新增贝什卡（Beška），由 `scripts/build-beska-city.py` 生成。
2026-12-26 第270轮第5批：新增旧斯兰卡门（Stari Slankamen），由 `scripts/build-stari-slankamen-city.py` 生成。
2026-12-26 第271轮第5批：新增苏尔杜克（Surduk），由 `scripts/build-surduk-city.py` 生成。
2026-12-26 第271轮第5批：新增贝莱吉什（Belegiš），由 `scripts/build-belegis-city.py` 生成。
2026-12-26 第271轮第5批：新增旧巴诺夫齐（Stari Banovci），由 `scripts/build-stari-banovci-city.py` 生成。
2026-12-26 第272轮第5批：新增新巴诺夫齐（Novi Banovci），由 `scripts/build-novi-banovci-city.py` 生成。
2026-12-26 第272轮第5批：新增巴塔伊尼察（Batajnica），由 `scripts/build-batajnica-city.py` 生成。
2026-12-26 第272轮第5批：新增泽蒙（Zemun），由 `scripts/build-zemun-city.py` 生成。
2026-12-26 第273轮第5批：新增贝尔格莱德（Belgrade），由 `scripts/build-belgrade-city.py` 生成。
2026-12-26 第273轮第5批：新增潘切沃（Pančevo），由 `scripts/build-pancevo-city.py` 生成。
2026-12-26 第273轮第5批：新增格罗茨卡（Grocka），由 `scripts/build-grocka-city.py` 生成。
2026-12-26 第274轮第5批：新增斯梅代雷沃（Smederevo），由 `scripts/build-smederevo-city.py` 生成。
2026-12-26 第274轮第5批：新增科斯托拉茨（Kostolac），由 `scripts/build-kostolac-city.py` 生成。
2026-12-26 第274轮第5批：新增大格拉迪什泰（Veliko Gradište），由 `scripts/build-veliko-gradiste-city.py` 生成。
2026-12-26 第275轮第5批：新增戈卢巴茨（Golubac），由 `scripts/build-golubac-city.py` 生成。
2026-12-26 第275轮第5批：新增多尼米拉诺瓦茨（Donji Milanovac），由 `scripts/build-donji-milanovac-city.py` 生成。
2026-12-26 第275轮第5批：新增克拉多沃（Kladovo），由 `scripts/build-kladovo-city.py` 生成。
2026-12-27 第276轮第5批：新增德罗贝塔-塞维林（Drobeta-Turnu Severin），由 `scripts/build-drobeta-turnu-severin-city.py` 生成。
2026-12-27 第276轮第5批：新增格鲁亚（Gruia），由 `scripts/build-gruia-city.py` 生成。
2026-12-27 第276轮第5批：新增切塔泰（Cetate），由 `scripts/build-cetate-city.py` 生成。
2026-12-27 第276轮第5批：新增卡拉法特（Calafat），由 `scripts/build-calafat-city.py` 生成。
2026-12-27 第276轮第5批：新增维丁（Vidin），由 `scripts/build-vidin-city.py` 生成。
2026-12-27 第277轮第5批：新增洛姆（Lom），由 `scripts/build-lom-city.py` 生成。
2026-12-27 第277轮第5批：新增科兹洛杜伊（Kozloduy），由 `scripts/build-kozloduy-city.py` 生成。
2026-12-27 第277轮第5批：新增奥里亚霍沃（Oryahovo），由 `scripts/build-oryahovo-city.py` 生成。
2026-12-27 第277轮第5批：新增贝切特（Bechet），由 `scripts/build-bechet-city.py` 生成。
2026-12-27 第277轮第5批：新增尼科波尔（Nikopol），由 `scripts/build-nikopol-city.py` 生成。
2026-12-28 第278轮第5批：新增图尔努默古雷莱（Turnu Măgurele），由 `scripts/build-turnu-magurele-city.py` 生成。
2026-12-28 第278轮第5批：新增斯维什托夫（Svishtov），由 `scripts/build-svishtov-city.py` 生成。
2026-12-28 第278轮第5批：新增济姆尼恰（Zimnicea），由 `scripts/build-zimnicea-city.py` 生成。
2026-12-28 第278轮第5批：新增鲁塞（Ruse），由 `scripts/build-ruse-city.py` 生成。
2026-12-28 第278轮第5批：新增久尔久（Giurgiu），由 `scripts/build-giurgiu-city.py` 生成。
2026-12-28 第279轮第5批：新增奥尔泰尼察（Oltenita），由 `scripts/build-oltenita-city.py` 生成。
2026-12-28 第279轮第5批：新增图特拉坎（Tutrakan），由 `scripts/build-tutrakan-city.py` 生成。
2026-12-28 第279轮第5批：新增卡拉拉希（Calarasi），由 `scripts/build-calarasi-city.py` 生成。
2026-12-28 第279轮第5批：新增锡利斯特拉（Silistra），由 `scripts/build-silistra-city.py` 生成。
2026-12-28 第279轮第5批：新增布勒伊拉（Braila），由 `scripts/build-braila-city.py` 生成。
2026-12-28 第280轮第5批：新增加拉茨（Galati），由 `scripts/build-galati-city.py` 生成。
2026-12-28 第280轮第5批：新增图尔恰（Tulcea），由 `scripts/build-tulcea-city.py` 生成。
2026-12-28 第280轮第5批：新增苏利纳（Sulina），由 `scripts/build-sulina-city.py` 生成。
2026-12-28 第280轮第5批：新增雷尼（Reni），由 `scripts/build-reni-city.py` 生成。
2026-12-28 第280轮第5批：新增伊兹梅尔（Izmail），由 `scripts/build-izmail-city.py` 生成。
2026-12-28 第281轮批次5：新增基利亚（Kiliia），由 `scripts/build-kiliia-city.py` 生成。
2026-12-28 第281轮批次5：新增维尔科沃（Vylkove），由 `scripts/build-vylkove-city.py` 生成。
2026-12-28 第281轮批次5：新增敖德萨（Odesa），由 `scripts/build-odesa-city.py` 生成。
2026-12-28 第281轮批次5：新增康斯坦察（Constanța），由 `scripts/build-constanta-city.py` 生成。
2026-12-28 第281轮批次5：新增曼加利亚（Mangalia），由 `scripts/build-mangalia-city.py` 生成。
2026-12-28 第282轮批次5：新增沙布拉（Shabla），由 `scripts/build-shabla-city.py` 生成。
2026-12-28 第282轮批次5：新增卡瓦尔纳（Kavarna），由 `scripts/build-kavarna-city.py` 生成。
2026-12-28 第282轮批次5：新增巴尔奇克（Balchik），由 `scripts/build-balchik-city.py` 生成。
2026-12-28 第282轮批次5：新增瓦尔纳（Varna），由 `scripts/build-varna-city.py` 生成。
2026-12-28 第282轮批次5：新增奥布佐尔（Obzor），由 `scripts/build-obzor-city.py` 生成。
2026-12-29 第283轮批次5：新增内塞伯尔（Nesebar），由 `scripts/build-nesebar-city.py` 生成。
2026-12-29 第283轮批次5：新增索佐波尔（Sozopol），由 `scripts/build-sozopol-city.py` 生成。
2026-12-29 第283轮批次5：新增布尔加斯（Burgas），由 `scripts/build-burgas-city.py` 生成。
2026-12-29 第283轮批次5：新增波莫里埃（Pomorie），由 `scripts/build-pomorie-city.py` 生成。
2026-12-29 第283轮批次5：新增察雷沃（Tsarevo），由 `scripts/build-tsarevo-city.py` 生成。
2026-12-29 第284轮批次5：新增普里莫尔斯科（Primorsko），由 `scripts/build-primorsko-city.py` 生成。
2026-12-29 第284轮批次5：新增基滕（Kiten），由 `scripts/build-kiten-city.py` 生成。
2026-12-29 第284轮批次5：新增阿赫托波尔（Ahtopol），由 `scripts/build-ahtopol-city.py` 生成。
2026-12-29 第284轮批次5：新增锡内莫雷茨（Sinemorets），由 `scripts/build-sinemorets-city.py` 生成。
2026-12-29 第284轮批次5：新增雷佐沃（Rezovo），由 `scripts/build-rezovo-city.py` 生成。
2026-12-29 第285轮批次5：新增伊内阿达（Igneada），由 `scripts/build-igneada-city.py` 生成。
2026-12-29 第285轮批次5：新增克伊柯伊（Kiyikoy），由 `scripts/build-kiyikoy-city.py` 生成。
2026-12-29 第285轮批次5：新增希莱（Sile），由 `scripts/build-sile-city.py` 生成。
2026-12-29 第285轮批次5：新增阿瓦（Agva），由 `scripts/build-agva-city.py` 生成。
2026-12-29 第285轮批次5：新增凯夫肯（Kefken），由 `scripts/build-kefken-city.py` 生成。
2026-12-29 第286轮批次5：新增阿克恰科贾（Akcakoca），由 `scripts/build-akcakoca-city.py` 生成。
2026-12-29 第286轮批次5：新增卡拉代尼兹埃雷利（Eregli），由 `scripts/build-eregli-city.py` 生成。
2026-12-29 第286轮批次5：新增宗古尔达克（Zonguldak），由 `scripts/build-zonguldak-city.py` 生成。
2026-12-29 第286轮批次5：新增巴尔滕（Bartin），由 `scripts/build-bartin-city.py` 生成。
2026-12-29 第286轮批次5：新增阿马斯拉（Amasra），由 `scripts/build-amasra-city.py` 生成。
2026-12-30 第287轮批次5：新增库鲁贾西莱（Kurucasile），由 `scripts/build-kurucasile-city.py` 生成。
2026-12-30 第287轮批次5：新增吉代（Cide），由 `scripts/build-cide-city.py` 生成。
2026-12-30 第287轮批次5：新增伊内博卢（Inebolu），由 `scripts/build-inebolu-city.py` 生成。
2026-12-30 第287轮批次5：新增阿扬哲克（Ayancik），由 `scripts/build-ayancik-city.py` 生成。
2026-12-30 第287轮批次5：新增锡诺普（Sinop），由 `scripts/build-sinop-city.py` 生成。
2026-12-30 第288轮批次5：新增格尔泽（Gerze），由 `scripts/build-gerze-city.py` 生成。
2026-12-30 第288轮批次5：新增巴夫拉（Bafra），由 `scripts/build-bafra-city.py` 生成。
2026-12-30 第288轮批次5：新增萨姆松（Samsun），由 `scripts/build-samsun-city.py` 生成。
2026-12-30 第288轮批次5：新增恰尔尚巴（Carsamba），由 `scripts/build-carsamba-city.py` 生成。
2026-12-30 第288轮批次5：新增于尼耶（Unye），由 `scripts/build-unye-city.py` 生成。
