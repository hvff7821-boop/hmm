/* 找附近药店/医院 - 适老化一键定位版
 * 用法：在 index.html 中用本文件的 findNearby + openNearbyMap 替换旧实现
 */
function findNearby(){
  var box=document.getElementById('nearbyResult');
  var sosBtn=document.querySelector('.sos'); if(sosBtn) sosBtn.style.display='none';
  var family=getFamilyPhone();
  box.innerHTML='<div class="nearby-card">'
    +'<h3 style="font-size:1.35rem;font-weight:900">需要找药店或医院？</h3>'
    +'<p style="font-size:1.08rem;line-height:1.6;margin:10px 0 16px">最稳妥是打电话给家人。如果要自己去，点「找附近药店」，会用您现在的位置打开地图，不会跑到外地。</p>'
    +'<div class="nearby-actions">'
    +(family
      ? '<a class="btn big btn-blue" href="tel:'+esc(family)+'" style="font-size:1.28rem;padding:20px;min-height:64px">打电话给家人</a>'
      : '<button class="btn big btn-blue" onclick="setFamilyPhone()" style="font-size:1.2rem;padding:20px;width:100%;min-height:64px">先设置家人电话</button>')
    +'<button class="btn big" onclick="openNearbyMap(\'药店\')" style="font-size:1.2rem;padding:18px;min-height:60px;width:100%;background:linear-gradient(145deg,#2f9e65,#24804f)">找附近药店</button>'
    +'<button class="btn big" onclick="openNearbyMap(\'医院\')" style="font-size:1.15rem;padding:18px;min-height:58px;width:100%;background:linear-gradient(145deg,#6c8cff,#5070e8)">找附近医院</button>'
    +'<a class="btn big" href="tel:120" style="font-size:1.15rem;padding:16px;min-height:56px;background:linear-gradient(145deg,#ff5b5b,#d92e2e)">紧急情况打 120</a>'
    +'</div>'
    +'<div id="nearbyMapTip" class="tip" style="font-size:1rem;margin-top:14px">点「找附近药店」后请允许定位，才会显示您身边的店。</div></div>';
  if(typeof speak==='function') speak('需要找地方，优先打电话给家人。也可以点找附近药店，用您现在的位置打开地图。');
}

function openNearbyMap(keyword){
  keyword = keyword || '药店';
  var tip = document.getElementById('nearbyMapTip');
  if(tip) tip.textContent = '正在获取您的位置…请稍等几秒';
  if(typeof speak==='function') speak('正在定位，请稍等');

  function openWith(lat, lng){
    var url = 'https://uri.amap.com/search?keyword=' + encodeURIComponent(keyword)
      + '&coordinate=' + lng + ',' + lat
      + '&callnative=1&src=yinlingzhiban';
    if(tip) tip.textContent = '已按您当前定位打开「' + keyword + '」。';
    window.location.href = url;
  }
  function fail(msg){
    if(tip) tip.textContent = msg || '定位失败。请打开手机定位权限后重试，或直接打电话给家人。';
    if(typeof speak==='function') speak('定位失败，请打开定位权限，或打电话给家人');
    if(typeof toast==='function') toast(msg || '定位失败，请开启定位权限');
  }
  if(!navigator.geolocation){
    fail('当前手机不支持定位，请打电话给家人帮忙');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    function(pos){ openWith(pos.coords.latitude, pos.coords.longitude); },
    function(err){
      var m = '定位失败';
      if(err && err.code === 1) m = '您拒绝了定位权限。请在系统设置里允许使用位置，或打电话给家人';
      else if(err && err.code === 2) m = '暂时拿不到位置，请到信号好的地方再试，或打电话给家人';
      else if(err && err.code === 3) m = '定位超时，请再点一次，或打电话给家人';
      fail(m);
    },
    { enableHighAccuracy:true, timeout:12000, maximumAge:60000 }
  );
}
