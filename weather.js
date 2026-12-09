function toSimp(str){
  if(!str)return str;
  var m={'體':'体','溫':'温','氣':'气','時':'时','間':'间','見':'见','說':'说','請':'请','對':'对','後':'后','來':'来','過':'过','這':'这','還':'还','開':'开','關':'关','門':'门','問':'问','東':'东','車':'车','長':'长','島':'岛','縣':'县','區':'区','國':'国','會':'会','業':'业','發':'发','現':'现','點':'点','達':'达','實':'实','際':'际','電':'电','報':'报','藥':'药','醫':'医','護':'护','親':'亲','嗎':'吗','麼':'么','裡':'里','為':'为','於':'于','從':'从','當':'当','無':'无','經':'经','總':'总','萬':'万','臺':'台','灣':'湾','靈':'灵','餘':'余','號':'号','週':'周','們':'们','該':'该','應':'应','廣':'广','寧':'宁','雲':'云','貴':'贵','慶':'庆','遼':'辽','濟':'济','濱':'滨','陽':'阳','陝':'陕','蘇':'苏','錫':'锡','滬':'沪','粵':'粤','閩':'闽','贛':'赣','鎮':'镇','鄉':'乡','莊':'庄','頭':'头','橋':'桥','場':'场','廠':'厂','學':'学','園':'园','館':'馆','樓':'楼','層':'层','處':'处','裏':'里','個':'个','亞':'亚','歐':'欧','華':'华','漢':'汉','語':'语','書':'书','讀':'读','寫':'写','聽':'听','覺':'觉','視':'视','頻':'频','網':'网','頁':'页','進':'进','運':'运','動':'动','靜':'静','熱':'热','涼':'凉','凍':'冻','風':'风','霧':'雾','濕':'湿','乾':'干','預':'预','測':'测','準':'准','確':'确','認':'认','連':'连','選':'选','擇':'择','標':'标','題':'题','內':'内','樣':'样','設':'设','計':'计','閉':'闭','啟':'启','終':'终','結':'结','銀':'银','齡':'龄','歲':'岁','聲':'声','響':'响','導':'导','師':'师','兒':'儿','孫':'孙','爺':'爷','統':'统','軟':'软','麗':'丽','鳳':'凤','龍':'龙','馬':'马','魚':'鱼','鐘':'钟','係':'系','並':'并','與':'与'};
  return String(str).replace(/[\u4e00-\u9fff]/g,function(ch){return m[ch]||ch});
}
function weatherIcon(code){if(code===0)return'☀️';if(code<=3)return'⛅';if(code<=48)return'🌫️';if(code<=67)return'🌧️';if(code<=77)return'🌨️';if(code<=82)return'🌦️';return'☁️'}
function weatherText(code){if(code===0)return'晴朗';if(code<=3)return'多云';if(code<=48)return'有雾';if(code<=67)return'有雨';if(code<=77)return'有雪';if(code<=82)return'阵雨';return'阴天'}
function heroClass(code){if(code===0)return'sun';if(code<=3)return'cloudy';if(code<=82)return'rain';return'cloudy'}
function getSavedCities(){try{return JSON.parse(store('wCities')||'[]')}catch(e){return[]}}
function setSavedCities(list){store('wCities',JSON.stringify(list))}
function getActiveCity(){try{return JSON.parse(store('wActive')||'null')}catch(e){return null}}
function setActiveCity(city){store('wActive',JSON.stringify(city))}
function renderCityChips(){
  var box=$('wCities');if(!box)return;
  var list=getSavedCities();var active=getActiveCity();
  var html='<button type="button" class="w-chip'+(!active||active.id==='gps'?' on':'')+'" onclick="selectGps()">我的位置</button>';
  list.forEach(function(city){
    var on=active&&active.id===city.id?' on':'';
    html+='<button type="button" class="w-chip'+on+'" onclick="selectSavedCity(\''+city.id+'\')">'+(city.home?'老家 ':'')+toSimp(city.name)+'</button>';
  });
  box.innerHTML=html;
}
function selectGps(){setActiveCity({id:'gps',name:'我的位置'});renderCityChips();loadWeather()}
function selectSavedCity(id){
  var city=getSavedCities().filter(function(x){return x.id===id})[0];
  if(!city)return;
  setActiveCity(city);renderCityChips();loadWeatherFor(city.lat,city.lon,city.name);
}
function removeActiveCity(){
  var active=getActiveCity();
  if(!active||active.id==='gps'){toast('当前是我的位置，无需删除');return}
  var list=getSavedCities().filter(function(x){return x.id!==active.id});
  setSavedCities(list);setActiveCity({id:'gps',name:'我的位置'});
  renderCityChips();loadWeather();toast('已删除');
}
function addCity(name,lat,lon,isHome){
  name=toSimp(name);
  var list=getSavedCities();
  var id='c_'+Math.round(lat*100)+'_'+Math.round(lon*100);
  if(list.some(function(x){return x.id===id})){toast('已经添加过了');setActiveCity(list.filter(function(x){return x.id===id})[0]);renderCityChips();loadWeatherFor(lat,lon,name);return}
  var item={id:id,name:name,lat:lat,lon:lon,home:!!isHome};
  if(isHome){list=list.map(function(x){x.home=false;return x});list.unshift(item)}else list.push(item);
  setSavedCities(list);setActiveCity(item);
  var s=$('wSearch'),g=$('wSuggest');if(s)s.value='';if(g)g.innerHTML='';
  renderCityChips();loadWeatherFor(lat,lon,name);toast('已添加 '+name);
}
var _searchTimer=null;
var _geoResults=[];
function searchCity(q){
  q=(q||'').trim();clearTimeout(_searchTimer);
  var box=$('wSuggest');if(!box)return;
  if(q.length<1){box.innerHTML='';_geoResults=[];return}
  _searchTimer=setTimeout(function(){
    fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(q)+'&count=6&language=zh&format=json')
      .then(function(r){return r.json()})
      .then(function(d){
        _geoResults=d.results||[];
        if(!_geoResults.length){box.innerHTML='<li style="color:var(--muted)">没有找到，请换个词</li>';return}
        var html='';
        for(var i=0;i<_geoResults.length;i++){
          var r=_geoResults[i];
          var name=toSimp(r.name||'');
          var sub=toSimp([r.admin1,r.country].filter(Boolean).join(' · '));
          html+='<li onclick="pickGeo('+i+',false)"><b>'+name+'</b><span>'+sub+'</span></li>';
        }
        html+='<li onclick="pickGeo(0,true)" style="color:#E86B1F">把「'+toSimp(_geoResults[0].name)+'」设为老家</li>';
        box.innerHTML=html;
      }).catch(function(){box.innerHTML='<li style="color:var(--muted)">搜索失败</li>'});
  },350);
}
function pickGeo(i,isHome){
  var r=_geoResults[i];if(!r)return;
  addCity(toSimp(r.name),r.latitude,r.longitude,!!isHome);
}
function reversePlace(lat,lon,cb){
  var done=false;function finish(name){if(done)return;done=true;cb(toSimp(name||'当前位置'))}
  fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+lat+'&longitude='+lon+'&localityLanguage=zh-CN')
    .then(function(r){return r.json()}).then(function(j){
      var name=j.city||j.locality||j.principalSubdivision||'';
      if(name)finish(name);else throw new Error('empty');
    }).catch(function(){
      fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat='+lat+'&lon='+lon+'&accept-language=zh-CN')
        .then(function(r){return r.json()}).then(function(j){
          var a=j.address||{};finish(a.city||a.town||a.county||a.state||a.suburb||'当前位置');
        }).catch(function(){finish('当前位置')});
    });
  setTimeout(function(){finish('当前位置')},8000);
}
function loadWeatherFor(lat,lon,placeName){
  var cityEl=$('wCity'),tempEl=$('wTemp'),descEl=$('wDesc');
  if(placeName&&cityEl)cityEl.textContent=toSimp(placeName);
  if(tempEl)tempEl.textContent='--°';if(descEl)descEl.textContent='加载中…';
  if($('wHourly'))$('wHourly').innerHTML='<div class="muted" style="padding:8px">加载中…</div>';
  var url='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,weather_code,apparent_temperature&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7';
  fetch(url).then(function(r){return r.json()}).then(function(d){
    var t=Math.round(d.current.temperature_2m),code=d.current.weather_code,feel=Math.round(d.current.apparent_temperature);
    var max=d.daily?Math.round(d.daily.temperature_2m_max[0]):t,min=d.daily?Math.round(d.daily.temperature_2m_min[0]):t;
    if(tempEl)tempEl.textContent=t+'°';if(descEl)descEl.textContent=weatherText(code);
    if($('wHL'))$('wHL').textContent='最高 '+max+'°　最低 '+min+'°';
    if($('wFeel'))$('wFeel').textContent='体感温度 '+feel+'°';
    if($('wHero'))$('wHero').className='w-hero '+heroClass(code);
    var place=toSimp(placeName||'');
    if($('wPill'))$('wPill').textContent=weatherIcon(code)+' '+t+'° '+weatherText(code)+' · '+place;
    var hhtml='',now=Date.now(),shown=0;
    if(d.hourly&&d.hourly.time){
      for(var i=0;i<d.hourly.time.length&&shown<12;i++){
        var ht=new Date(d.hourly.time[i]).getTime();if(ht<now-30*60*1000)continue;
        var label=shown===0?'现在':(new Date(d.hourly.time[i]).getHours()+'时');
        hhtml+='<div class="w-hitem"><div class="ht">'+label+'</div><div class="hi">'+weatherIcon(d.hourly.weather_code[i])+'</div><div class="hv">'+Math.round(d.hourly.temperature_2m[i])+'°</div></div>';shown++;
      }
    }
    if($('wHourly'))$('wHourly').innerHTML=hhtml||'<div class="muted">暂无数据</div>';
    var days=['日','一','二','三','四','五','六'],dhtml='';
    if(d.daily&&d.daily.time){
      for(var j=0;j<d.daily.time.length;j++){
        var dd=new Date(d.daily.time[j]+'T12:00:00');
        var dn=j===0?'今天':('周'+days[dd.getDay()]);
        var pr=d.daily.precipitation_probability_max?d.daily.precipitation_probability_max[j]:0;
        var icon=weatherIcon(d.daily.weather_code[j]);if(pr>=40)icon='🌧️';
        dhtml+='<div class="w-day"><div class="dn">'+dn+'</div><div class="di">'+icon+'</div>'+(pr>=30?'<span style="font-size:.78rem;color:#2F6FED;font-weight:700;width:36px">'+pr+'%</span>':'<span style="width:36px"></span>')+'<div class="dmin">'+Math.round(d.daily.temperature_2m_min[j])+'°</div><div class="dbar"></div><div class="dmax">'+Math.round(d.daily.temperature_2m_max[j])+'°</div></div>';
      }
    }
    if($('wDaily'))$('wDaily').innerHTML=dhtml;
    if($('wAdvice'))$('wAdvice').textContent=place+' · '+(t<=10?'今天较冷，注意保暖。':(t>=30?'今天较热，注意防暑。':'气温适宜。'));
  }).catch(function(){if($('wAdvice'))$('wAdvice').textContent='天气获取失败，请检查网络'});
}
function loadWeather(){
  renderCityChips();
  var active=getActiveCity();
  if(active&&active.id!=='gps'&&active.lat!=null){loadWeatherFor(active.lat,active.lon,active.name);return}
  var cityEl=$('wCity');
  if(cityEl)cityEl.textContent='正在定位…';
  if($('wTemp'))$('wTemp').textContent='--°';
  if(!navigator.geolocation){if(cityEl)cityEl.textContent='无法定位';return}
  navigator.geolocation.getCurrentPosition(function(pos){
    var lat=pos.coords.latitude,lon=pos.coords.longitude;
    reversePlace(lat,lon,function(place){if(cityEl)cityEl.textContent=place;loadWeatherFor(lat,lon,place)});
  },function(){if(cityEl)cityEl.textContent='定位失败';if($('wAdvice'))$('wAdvice').textContent='请允许定位，或手动添加城市。'},{enableHighAccuracy:true,timeout:15000,maximumAge:120000});
}
