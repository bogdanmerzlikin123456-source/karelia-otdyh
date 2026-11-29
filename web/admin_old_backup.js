/* ============================================================
   АДМИН-ПАНЕЛЬ «Лахта & Ярви»
   Вход: 5 кликов по логотипу (или ?admin=1), затем логин+пароль.
   Редактирует ВСЁ: тексты, цены, контакты, фото, отзывы, меню.
   Сохранение: POST /api/data (тексты) + фото в KV.
   ============================================================ */
(function(){
'use strict';
var SITE=window.SITE, PHOTOS=window.PHOTOS, PEND=window.PENDING,
    PHOTO_KEYS=window.PHOTO_KEYS, applyData=window.applyData, ph=window.ph;
if(!SITE||!applyData) return;

var TOK='karelia_adm_tok', EXP=24*3600*1000;

/* ---------- helpers ---------- */
function gp(o,p){ return p.split('.').reduce(function(a,k){return a&&a[k]!==undefined?a[k]:undefined;},o); }
function sp(o,p,v){ var ks=p.split('.'),c=o; for(var i=0;i<ks.length-1;i++){ if(!c[ks[i]]||typeof c[ks[i]]!=='object') c[ks[i]]={}; c=c[ks[i]]; } c[ks[ks.length-1]]=v; }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function el(html){ var d=document.createElement('div'); d.innerHTML=html; return d.firstElementChild; }

/* ---------- токен ---------- */
function getTok(){ try{ var j=JSON.parse(localStorage.getItem(TOK)||'null'); if(j&&j.t&&j.e>Date.now()) return j.t; }catch(e){} return null; }
function setTok(t,e){ localStorage.setItem(TOK,JSON.stringify({t:t,e:e})); }
function clearTok(){ localStorage.removeItem(TOK); }

/* ---------- DOM панели ---------- */
var root=el('<div id="admRoot" style="display:none">'
 +'<div class="adm-overlay">'
 +'  <div class="adm-panel">'
 +'    <div class="adm-head"><div class="adm-title">Панель управления — Лахта &amp; Ярви</div>'
 +'      <div class="adm-head-r"><span id="admStatus" class="adm-status"></span>'
 +'      <button id="admClose" class="adm-btn adm-btn-ghost" title="Закрыть">✕</button></div></div>'
 +'    <div id="admLogin" class="adm-login">'
 +'      <div class="adm-login-card">'
 +'        <div class="adm-login-title">Вход для владельца</div>'
 +'        <label>Логин<input id="admL" type="text" autocomplete="username"></label>'
 +'        <label>Пароль<input id="admP" type="password" autocomplete="current-password"></label>'
 +'        <div id="admErr" class="adm-err"></div>'
 +'        <button id="admGo" class="adm-btn adm-btn-solid">Войти</button>'
 +'      </div></div>'
 +'    <div id="admBody" class="adm-body" style="display:none">'
 +'      <div id="admTabs" class="adm-tabs"></div>'
 +'      <div id="admContent" class="adm-content"></div>'
 +'    </div>'
 +'    <div id="admFoot" class="adm-foot" style="display:none">'
 +'      <button id="admSave" class="adm-btn adm-btn-solid">💾 Сохранить всё</button>'
 +'      <button id="admReset" class="adm-btn adm-btn-ghost">Сбросить сайт к исходному</button>'
 +'      <span class="adm-hint">Изменения вступят в силу сразу после сохранения</span>'
 +'    </div>'
 +'  </div></div></div>');
document.body.appendChild(root);

var $=function(s){ return root.querySelector(s); };
var overlay=root.querySelector('.adm-overlay'), loginV=$('#admLogin'), bodyV=$('#admBody'),
    footV=$('#admFoot'), tabsBox=$('#admTabs'), contentBox=$('#admContent'),
    statusEl=$('#admStatus'), errEl=$('#admErr'), saveBtn=$('#admSave');

function status(msg,ok){ statusEl.textContent=msg; statusEl.className='adm-status'+(ok?' ok':' err'); }
function err(msg){ errEl.textContent=msg; }

/* ---------- вкладки и поля ---------- */
var TABS=[
 {id:'common',name:'Общее',fields:[
   ['brand.name','Название (логотип)','text'],
   ['brand.sub','Подпись под логотипом','text'],
   ['cta','Кнопка «Забронировать» в шапке','text'],
   ['footer.desc','Описание в подвале','textarea'],
   ['footer.copyright','Копирайт внизу','text'],
   ['footer.photoNote','Приписка про фотографии','text'],
   ['reviews.superhost','Бейдж суперхозяина','text'],
 ]},
 {id:'nav',name:'Меню',list:['nav','Меню в шапке (8 пунктов)']},
 {id:'footnav',name:'Меню подвала',list:['footnav','Меню в подвале (7 пунктов)']},
 {id:'contacts',name:'Контакты',fields:[
   ['contacts.owner','Имя владельца и телефон (текст)','text'],
   ['contacts.tel','Телефон — ссылка tel:','text'],
   ['contacts.answerNote','Подпись «Заявка через форму»','text'],
   ['contacts.address','Адрес в подвале','text'],
   ['contacts.mapsUrl','Ссылка на Яндекс.Карты','text'],
   ['contacts.mapsBtn','Кнопка «Открыть в Яндекс.Картах»','text'],
   ['contacts.mapEmbed','Карта — адрес в виджете','text'],
 ]},
 {id:'hero',name:'Главный экран',fields:[
   ['hero.eyebrow','Надзаголовок','text'],
   ['hero.title','Заголовок (можно <br> и <em>)','html'],
   ['hero.tagline','Подзаголовок','textarea'],
   ['hero.btn1','Кнопка 1','text'],
   ['hero.btn2','Кнопка 2','text'],
   '@photo:heroBg:Фоновое фото героя',
 ],meta:['hero.meta','Три цифры/факта']},
 {id:'philo',name:'О нас',fields:[
   ['philo.eyebrow','Надзаголовок','text'],
   ['philo.title','Заголовок (можно <br>)','html'],
   ['philo.p1','Первый абзац','textarea'],
   ['philo.p2','Второй абзац','textarea'],
   '@photo:philo:Фото рядом с текстом',
 ],stats:['philo.stats','Цифры (3 штуки)']},
 {id:'h-ukko',name:'Дом Ukko',house:'ukko'},
 {id:'h-rauni',name:'Дом Rauni',house:'rauni'},
 {id:'h-srub',name:'Дом Лахта',house:'srub'},
 {id:'tour',name:'3D-тур и видео',fields:[
   ['tour.eyebrow','Надзаголовок','text'],
   ['tour.title','Заголовок (можно <br>)','html'],
   ['tour.sub','Описание','textarea'],
   ['tour.lead','Подсказка под описанием','textarea'],
   ['tour.hint','Надпись «Потяните, чтобы вращать»','text'],
   ['tour.btn','Кнопка «Забронировать»','text'],
   ['video.eyebrow','Видео — надзаголовок','text'],
   ['video.title','Видео — заголовок','text'],
   ['video.sub','Видео — описание','text'],
   ['video.embed','Ссылка на видео (rutube embed)','text'],
   '@photo:pano-ukko:Панорама Ukko',
   '@photo:pano-rauni:Панорама Rauni',
   '@photo:pano-srub:Панорама Лахты',
 ]},
 {id:'nature',name:'Окружение',fields:[
   ['nature.eyebrow','Надзаголовок','text'],
   ['nature.title','Заголовок','text'],
   ['nature.sub','Описание','textarea'],
 ],list2:['services','Услуги (9 карточек: название и текст)']},
 {id:'gallery',name:'Галерея',gallery:true},
 {id:'sights',name:'Достопримечательности',sights:true},
 {id:'reviews',name:'Отзывы',reviews:true},
 {id:'extras',name:'Развлечения и цены',fields:[
   ['extras.eyebrow','Надзаголовок','text'],
   ['extras.title','Заголовок','text'],
   ['extras.note','Примечание под ценами','textarea'],
 ],list2:['extras.items','Позиции (название и цена)']},
 {id:'active',name:'Активный отдых',active:true},
 {id:'loc',name:'Как добраться',fields:[
   ['loc.eyebrow','Надзаголовок','text'],
   ['loc.title','Заголовок (можно <br>)','html'],
   ['loc.address','Адрес крупно','text'],
   ['loc.addressSub','Подпись под адресом','text'],
   '@photo:philo:—',
 ],items:['loc.items','Пункты списка (4 шт.)'],kmap:true},
 {id:'form',name:'Форма брони',form:true},
];

function fieldRow(f){
  if(typeof f==='string'&&f.indexOf('@photo:')===0){
    var p=f.split(':');
    return photoRow(p[1],p[2]);
  }
  var path=f[0],label=f[1],type=f[2]||'text';
  var box=el('<div class="adm-field"><label>'+esc(label)+'</label></div>');
  var inp;
  if(type==='textarea'||type==='html'){
    inp=document.createElement('textarea');
    if(type==='html'){ inp.rows=4; box.appendChild(el('<div class="adm-sub">Можно использовать <b> и <br></div>')); }
    else inp.rows=3;
  }else{ inp=document.createElement('input'); inp.type='text'; }
  inp.value=gp(SITE,path)||'';
  inp.addEventListener('input',function(){ sp(SITE,path,inp.value); });
  box.appendChild(inp);
  return box;
}
function listRowEditor(cfg){
  var path=cfg[0],label=cfg[1],arr=gp(SITE,path)||[];
  var box=el('<div class="adm-group"><div class="adm-group-t">'+esc(label)+'</div></div>');
  arr.forEach(function(it,i){
    var r=el('<div class="adm-row"></div>');
    var inp=document.createElement('input'); inp.type='text'; inp.value=it||'';
    inp.addEventListener('input',function(){ arr[i]=inp.value; });
    r.appendChild(inp); box.appendChild(r);
  });
  return box;
}
function list2Editor(cfg){
  var path=cfg[0],arr=gp(SITE,path)||[];
  var box=el('<div class="adm-group"></div>');
  arr.forEach(function(it,i){
    var r=el('<div class="adm-row2"><span>'+esc(it.t||'')+'</span></div>');
    var t=document.createElement('input'); t.type='text'; t.value=it.t||''; t.placeholder='Название';
    var d=document.createElement('input'); d.type='text'; d.value=it.d||''; d.placeholder='Текст';
    t.addEventListener('input',function(){ it.t=t.value; });
    d.addEventListener('input',function(){ it.d=d.value; });
    r.appendChild(t); r.appendChild(d); box.appendChild(r);
  });
  return box;
}
function kvEditor(cfg){
  var path=cfg[0],arr=gp(SITE,path)||[];
  var box=el('<div class="adm-group"><div class="adm-group-t">'+esc(cfg[1]||'')+'</div></div>');
  arr.forEach(function(it,i){
    var r=el('<div class="adm-row2"></div>');
    var k=document.createElement('input'); k.type='text'; k.value=it.k||''; k.placeholder='Название';
    var v=document.createElement('input'); v.type='text'; v.value=it.v||''; v.placeholder='Значение';
    k.addEventListener('input',function(){ it.k=k.value; });
    v.addEventListener('input',function(){ it.v=v.value; });
    r.appendChild(k); r.appendChild(v); box.appendChild(r);
  });
  return box;
}
function photoRow(key,label){
  var fallback=PHOTO_KEYS[key]||'';
  var box=el('<div class="adm-photo"><div class="adm-photo-info">'
    +'<div class="adm-photo-lbl">'+esc(label||key)+'</div>'
    +'<img class="adm-photo-prev" alt="">'
    +'<div class="adm-photo-acts"><label class="adm-btn adm-btn-small">Загрузить фото<input type="file" accept="image/*" style="display:none"></label>'
    +'<button class="adm-btn adm-btn-small adm-btn-ghost">Вернуть исходное</button></div>'
    +'<div class="adm-photo-note"></div></div></div>');
  var img=box.querySelector('.adm-photo-prev'), inp=box.querySelector('input[type=file]'),
      rst=box.querySelector('.adm-btn-ghost'), note=box.querySelector('.adm-photo-note');
  function show(){ img.src=ph(key,fallback)||fallback; }
  show();
  inp.addEventListener('change',function(){
    var f=inp.files[0]; if(!f) return;
    if(f.size>8*1024*1024){ note.textContent='Файл слишком большой (макс 8 МБ)'; return; }
    var rd=new FileReader();
    rd.onload=function(){
      var im=new Image();
      im.onload=function(){
        var max=1400, w=im.width, h=im.height, sc=Math.min(1,max/Math.max(w,h));
        var cv=document.createElement('canvas'); cv.width=Math.round(w*sc); cv.height=Math.round(h*sc);
        cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
        var data=cv.toDataURL('image/jpeg',0.85);
        PEND[key]=data; PHOTOS[key]=data; show(); note.textContent='Новое фото готово к сохранению';
      };
      im.src=rd.result;
    };
    rd.readAsDataURL(f);
  });
  rst.addEventListener('click',function(){
    PEND[key]=null; delete PHOTOS[key]; show(); note.textContent='Вернётся исходное фото';
  });
  return box;
}
function houseEditor(hk){
  var box=el('<div class="adm-tab"></div>');
  var base='houses.'+hk;
  [['type','Тип (напр. «Лодж · 75 м²»)','text'],
   ['name','Название','text'],
   ['num','Номер (01/02/03)','text'],
   ['sub','Подзаголовок','text'],
   ['btnBook','Кнопка брони','text']].forEach(function(f){
    box.appendChild(fieldRow([base+'.'+f[0],f[1],f[2]]));
  });
  box.appendChild(fieldRow([base+'.desc','Описание дома','html']));
  box.appendChild(el('<div class="adm-group"><div class="adm-group-t">Особенности — по одной на строку (иконка: «Текст || путь иконки»)</div>'
    +'<textarea id="admFeats" rows="9"></textarea></div>'));
  var featsTa=box.querySelector('#admFeats');
  function fillFeats(){ featsTa.value=(gp(SITE,base+'.feats')||[]).join('\n'); }
  fillFeats();
  featsTa.addEventListener('input',function(){
    sp(SITE,base+'.feats',featsTa.value.split('\n').map(function(s){return s.trim();}).filter(Boolean));
  });
  box.appendChild(kvEditor([base+'.spec','Характеристики (4 строки: название и значение)']));
  var ph=el('<div class="adm-group"><div class="adm-group-t">Фотографии дома</div></div>');
  (gp(SITE,base+'.photos')||[]).forEach(function(p,i){
    var r=el('<div class="adm-row2"></div>');
    var cap=document.createElement('input'); cap.type='text'; cap.value=p.cap||''; cap.placeholder='Подпись к фото';
    cap.addEventListener('input',function(){ p.cap=cap.value; });
    r.appendChild(cap);
    ph.appendChild(r);
    ph.appendChild(photoRow('h-'+hk+'-'+i,'Фото '+(i+1)));
  });
  box.appendChild(ph);
  return box;
}
function galleryEditor(){
  var box=el('<div class="adm-tab"><div class="adm-group"><div class="adm-group-t">Фотогалерея «Карелия в кадре» (12 фото)</div></div></div>');
  SITE.gallery.forEach(function(g,i){
    var r=el('<div class="adm-row2"></div>');
    var cap=document.createElement('input'); cap.type='text'; cap.value=g.cap||''; cap.placeholder='Подпись';
    cap.addEventListener('input',function(){ g.cap=cap.value; });
    r.appendChild(cap); box.appendChild(r);
    box.appendChild(photoRow('gal-'+i,'Фото '+(i+1)));
  });
  return box;
}
function sightsEditor(){
  var box=el('<div class="adm-tab"><div class="adm-group"><div class="adm-group-t">Достопримечательности (5 мест)</div></div></div>');
  SITE.sights.forEach(function(s,i){
    box.appendChild(el('<div class="adm-sep">Место '+(i+1)+'</div>'));
    box.appendChild(fieldRow(['sights.'+i+'.name','Название','text']));
    box.appendChild(fieldRow(['sights.'+i+'.sub','Подзаголовок','text']));
    box.appendChild(fieldRow(['sights.'+i+'.desc','Описание','textarea']));
    box.appendChild(fieldRow(['sights.'+i+'.dist','Расстояние','text']));
    box.appendChild(photoRow('s-'+i,'Фото места'));
  });
  return box;
}
function reviewsEditor(){
  var box=el('<div class="adm-tab"><div class="adm-group"><div class="adm-group-t">Отзывы гостей (9 шт.)</div></div></div>');
  SITE.reviews.forEach(function(rv,i){
    box.appendChild(el('<div class="adm-sep">Отзыв '+(i+1)+'</div>'));
    box.appendChild(fieldRow(['reviews.'+i+'.text','Текст отзыва','textarea']));
    box.appendChild(fieldRow(['reviews.'+i+'.who','Имя','text']));
    box.appendChild(fieldRow(['reviews.'+i+'.when','Дом и дата','text']));
  });
  return box;
}
function extrasEditor(){
  var box=el('<div class="adm-tab"><div class="adm-group"><div class="adm-group-t">Развлечения — название и цена</div></div></div>');
  SITE.extras.items.forEach(function(x,i){
    var r=el('<div class="adm-row2"></div>');
    var n=document.createElement('input'); n.type='text'; n.value=x.name||''; n.placeholder='Название';
    var p=document.createElement('input'); p.type='text'; p.value=x.price||''; p.placeholder='Цена';
    n.addEventListener('input',function(){ x.name=n.value; });
    p.addEventListener('input',function(){ x.price=p.value; });
    r.appendChild(n); r.appendChild(p); box.appendChild(r);
  });
  return box;
}
function activeEditor(){
  var box=el('<div class="adm-tab"><div class="adm-group"><div class="adm-group-t">Активный отдых (3 карточки)</div></div></div>');
  SITE.active.forEach(function(a,i){
    box.appendChild(el('<div class="adm-sep">Карточка '+(i+1)+'</div>'));
    box.appendChild(fieldRow(['active.'+i+'.t','Название','text']));
    box.appendChild(fieldRow(['active.'+i+'.d','Описание','textarea']));
    box.appendChild(fieldRow(['active.'+i+'.price','Цена','text']));
    box.appendChild(fieldRow(['active.'+i+'.small','Подпись под ценой','text']));
    box.appendChild(photoRow('act-'+i,'Фото карточки'));
  });
  return box;
}
function locItemsEditor(){
  var box=el('<div class="adm-group"><div class="adm-group-t">Пункты списка «Как добраться» (4 шт.)</div></div>');
  (gp(SITE,'loc.items')||[]).forEach(function(it,i){
    var r=el('<div class="adm-row"></div>');
    var t=document.createElement('textarea'); t.rows=2; t.value=it||'';
    t.addEventListener('input',function(){ gp(SITE,'loc.items')[i]=t.value; });
    r.appendChild(t); box.appendChild(r);
  });
  return box;
}
function kmapEditor(){
  var box=el('<div class="adm-group"><div class="adm-group-t">Карта Карелии — точки (фото, название, описание, расстояние)</div></div>');
  var keys=Object.keys(SITE.kmap);
  keys.forEach(function(key,i){
    box.appendChild(el('<div class="adm-sep">'+(key==='home'?'Наш дом':'Точка: '+key)+'</div>'));
    box.appendChild(fieldRow(['kmap.'+key+'.name','Название','text']));
    box.appendChild(fieldRow(['kmap.'+key+'.desc','Описание','textarea']));
    box.appendChild(fieldRow(['kmap.'+key+'.dist','Расстояние','text']));
    box.appendChild(photoRow('km-'+key,'Фото точки'));
  });
  return box;
}
function formEditor(){
  var box=el('<div class="adm-tab"></div>');
  box.appendChild(fieldRow(['form.eyebrow','Надзаголовок','text']));
  box.appendChild(fieldRow(['form.title','Заголовок','text']));
  box.appendChild(fieldRow(['form.sub','Описание','textarea']));
  box.appendChild(el('<div class="adm-sep">Названия полей</div>'));
  ['house','guests','in','out','name','phone','comment'].forEach(function(k){
    box.appendChild(fieldRow(['form.lab.'+k,'Поле «'+k+'»','text']));
  });
  box.appendChild(el('<div class="adm-sep">Варианты домов в форме</div>'));
  SITE.form.house.forEach(function(h,i){
    box.appendChild(fieldRow(['form.house.'+i,'Вариант '+(i+1),'text']));
  });
  box.appendChild(el('<div class="adm-sep">Подсказки в полях</div>'));
  box.appendChild(fieldRow(['form.ph.name','Имя','text']));
  box.appendChild(fieldRow(['form.ph.phone','Телефон','text']));
  box.appendChild(fieldRow(['form.ph.comment','Комментарий','text']));
  box.appendChild(fieldRow(['form.btn','Кнопка отправки','text']));
  box.appendChild(fieldRow(['form.note','Примечание под кнопкой','text']));
  return box;
}

/* ---------- сборка вкладки ---------- */
function buildTab(t){
  var box=el('<div class="adm-tab"></div>');
  if(t.fields){ t.fields.forEach(function(f){ box.appendChild(fieldRow(f)); }); }
  if(t.meta) box.appendChild(kvEditor(t.meta));
  if(t.stats) box.appendChild(kvEditor(t.stats));
  if(t.list) box.appendChild(listRowEditor(t.list));
  if(t.list2) box.appendChild(list2Editor(t.list2));
  if(t.items) box.appendChild(locItemsEditor());
  if(t.kmap) box.appendChild(kmapEditor());
  if(t.house) box.appendChild(houseEditor(t.house));
  if(t.gallery) box.appendChild(galleryEditor());
  if(t.sights) box.appendChild(sightsEditor());
  if(t.reviews) box.appendChild(reviewsEditor());
  if(t.extras!==undefined) box.appendChild(extrasEditor());
  if(t.active) box.appendChild(activeEditor());
  if(t.form) box.appendChild(formEditor());
  return box;
}

var curTab=null;
function showTab(id){
  curTab=id;
  tabsBox.querySelectorAll('button').forEach(function(b){ b.classList.toggle('active',b.dataset.id===id); });
  contentBox.innerHTML='';
  TABS.forEach(function(t){ if(t.id===id) contentBox.appendChild(buildTab(t)); });
  contentBox.scrollTop=0;
}

/* ---------- открытие/закрытие ---------- */
function openPanel(){
  root.style.display='';
  if(getTok()){ showEditor(); }
  else { showLogin(); }
}
function closePanel(){ root.style.display='none'; }
function showLogin(){ loginV.style.display=''; bodyV.style.display='none'; footV.style.display='none'; err(''); }
function showEditor(){
  loginV.style.display='none'; bodyV.style.display=''; footV.style.display='';
  tabsBox.innerHTML='';
  TABS.forEach(function(t){
    var b=el('<button data-id="'+t.id+'">'+esc(t.name)+'</button>');
    b.addEventListener('click',function(){ showTab(t.id); });
    tabsBox.appendChild(b);
  });
  showTab('common');
}

$('#admClose').addEventListener('click',closePanel);
overlay.addEventListener('mousedown',function(e){ if(e.target===overlay) closePanel(); });

/* ---------- вход ---------- */
$('#admGo').addEventListener('click',doLogin);
$('#admP').addEventListener('keydown',function(e){ if(e.key==='Enter') doLogin(); });
function doLogin(){
  var login=$('#admL').value.trim(), pass=$('#admP').value;
  if(!login||!pass){ err('Введите логин и пароль'); return; }
  err(''); $('#admGo').disabled=true; $('#admGo').textContent='Проверяем…';
  fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({login:login,password:pass})})
  .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); })
  .then(function(res){
    if(res.s===200&&res.j.ok){ setTok(res.j.token,res.j.exp); showEditor(); status('Вход выполнен',true); }
    else err(res.j.error==='bad credentials'?'Неверный логин или пароль':'Ошибка входа ('+(res.j.error||res.s)+')');
  })
  .catch(function(){ err('Нет соединения с сервером'); })
  .finally(function(){ $('#admGo').disabled=false; $('#admGo').textContent='Войти'; });
}

/* ---------- сохранение ---------- */
saveBtn.addEventListener('click',save);
$('#admReset').addEventListener('click',function(){
  if(!confirm('Сбросить ВСЕ тексты и фото к исходным? Это действие нельзя отменить.')) return;
  var tok=getTok(); if(!tok) return;
  saveBtn.disabled=true; status('Сбрасываем…',false);
  fetch('/api/data',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok},
    body:JSON.stringify({data:window.DEFAULT_DATA,photos:{}})})
  .then(function(r){ return r.json(); })
  .then(function(j){
    if(j.ok){
      Object.keys(PHOTOS).forEach(function(k){ delete PHOTOS[k]; });
      Object.keys(PEND).forEach(function(k){ delete PEND[k]; });
      window.resetSite();
      status('Сайт сброшен к исходному',true);
    } else status('Ошибка: '+(j.error||'сервер'),false);
  })
  .catch(function(){ status('Нет соединения',false); })
  .finally(function(){ saveBtn.disabled=false; });
});
function save(){
  var tok=getTok(); if(!tok){ showLogin(); return; }
  saveBtn.disabled=true; status('Сохраняем…',false);
  fetch('/api/data',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok},
    body:JSON.stringify({data:SITE,photos:PEND})})
  .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); })
  .then(function(res){
    if(res.s===200&&res.j.ok){
      status('Сохранено! Сайт обновлён для всех.',true);
      applyData();
    }else if(res.s===401){ clearTok(); showLogin(); }
    else if(res.s===503){ status('Хранилище не подключено — см. настройку KV в Vercel',false); }
    else status('Ошибка: '+(res.j.error||res.s),false);
  })
  .catch(function(){ status('Нет соединения',false); })
  .finally(function(){ saveBtn.disabled=false; });
}

/* ---------- вход: 5 кликов по логотипу / ?admin ---------- */
var clicks=0,timer=null;
document.querySelectorAll('.logo').forEach(function(l){
  l.addEventListener('click',function(){
    clicks++; clearTimeout(timer);
    timer=setTimeout(function(){ clicks=0; },1200);
    if(clicks>=5){ clicks=0; openPanel(); }
  });
});
if(new URLSearchParams(location.search).has('admin')) openPanel();

/* ---------- стили ---------- */
var css='#admRoot{position:fixed;inset:0;z-index:99999;font-family:Inter,system-ui,sans-serif}'
+'#admRoot .adm-overlay{position:absolute;inset:0;background:rgba(6,8,10,.82);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:18px}'
+'#admRoot .adm-panel{width:min(1060px,96vw);height:min(92vh,860px);background:#0e1114;border:1px solid rgba(217,160,91,.35);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 40px 120px rgba(0,0,0,.6)}'
+'#admRoot .adm-head{display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid rgba(255,255,255,.08);background:#12161a}'
+'#admRoot .adm-title{font-family:Playfair Display,Georgia,serif;font-size:17px;color:#e8e4da;letter-spacing:.02em}'
+'#admRoot .adm-head-r{display:flex;align-items:center;gap:12px}'
+'#admRoot .adm-status{font-size:12px;color:#9aa29e}'
+'#admRoot .adm-status.ok{color:#8ba888}.adm-status.err{color:#d98a8a}'
+'#admRoot .adm-btn{font-family:Inter,system-ui,sans-serif;font-size:12.5px;letter-spacing:.06em;padding:10px 18px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:none;color:#e8e4da;cursor:pointer;transition:all .25s}'
+'#admRoot .adm-btn:hover{border-color:rgba(217,160,91,.6)}'
+'#admRoot .adm-btn-solid{background:var(--amber,#d9a05b);border-color:var(--amber,#d9a05b);color:#14100a;font-weight:600}'
+'#admRoot .adm-btn-solid:hover{background:var(--amber2,#e8c07e)}'
+'#admRoot .adm-btn-ghost{background:none}'
+'#admRoot .adm-btn-small{padding:6px 12px;font-size:11.5px}'
+'#admRoot .adm-login{flex:1;display:flex;align-items:center;justify-content:center;padding:30px}'
+'#admRoot .adm-login-card{width:min(380px,94%);background:#13181c;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:34px 30px}'
+'#admRoot .adm-login-title{font-family:Playfair Display,Georgia,serif;font-size:22px;color:#e8e4da;margin-bottom:22px;text-align:center}'
+'#admRoot .adm-login-card label{display:block;margin-bottom:14px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#9aa29e}'
+'#admRoot .adm-login-card input{width:100%;margin-top:6px;padding:11px 12px;background:#0a0c0e;border:1px solid rgba(255,255,255,.14);border-radius:8px;color:#e8e4da;font-size:14px;outline:none}'
+'#admRoot .adm-login-card input:focus{border-color:rgba(217,160,91,.6)}'
+'#admRoot .adm-err{min-height:20px;color:#d98a8a;font-size:12.5px;margin-bottom:10px}'
+'#admRoot .adm-login-card .adm-btn{width:100%;margin-top:8px}'
+'#admRoot .adm-body{flex:1;display:flex;min-height:0}'
+'#admRoot .adm-tabs{width:190px;flex:none;background:#0a0c0e;border-right:1px solid rgba(255,255,255,.08);overflow-y:auto;padding:10px 8px}'
+'#admRoot .adm-tabs button{display:block;width:100%;text-align:left;padding:9px 12px;margin-bottom:2px;background:none;border:none;border-radius:8px;color:#9aa29e;font-size:12.5px;cursor:pointer;letter-spacing:.02em}'
+'#admRoot .adm-tabs button:hover{color:#e8e4da;background:rgba(255,255,255,.05)}'
+'#admRoot .adm-tabs button.active{background:rgba(217,160,91,.14);color:#d9a05b}'
+'#admRoot .adm-content{flex:1;overflow-y:auto;padding:20px 24px 40px}'
+'#admRoot .adm-field{margin-bottom:14px}'
+'#admRoot .adm-field label{display:block;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#9aa29e;margin-bottom:6px}'
+'#admRoot .adm-field input,#admRoot .adm-field textarea{width:100%;padding:10px 12px;background:#0a0c0e;border:1px solid rgba(255,255,255,.14);border-radius:8px;color:#e8e4da;font-size:13.5px;font-family:inherit;line-height:1.5;outline:none;box-sizing:border-box}'
+'#admRoot .adm-field input:focus,#admRoot .adm-field textarea:focus{border-color:rgba(217,160,91,.6)}'
+'#admRoot .adm-sub{font-size:11px;color:#6b726e;margin-top:4px}'
+'#admRoot .adm-group{margin:18px 0;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px;background:#12161a}'
+'#admRoot .adm-group-t{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#d9a05b;margin-bottom:12px}'
+'#admRoot .adm-row{margin-bottom:8px}'
+'#admRoot .adm-row input,#admRoot .adm-row textarea{width:100%;padding:9px 11px;background:#0a0c0e;border:1px solid rgba(255,255,255,.12);border-radius:8px;color:#e8e4da;font-size:13px;font-family:inherit;box-sizing:border-box;outline:none}'
+'#admRoot .adm-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}'
+'#admRoot .adm-row2 input{width:100%;padding:9px 11px;background:#0a0c0e;border:1px solid rgba(255,255,255,.12);border-radius:8px;color:#e8e4da;font-size:13px;font-family:inherit;box-sizing:border-box;outline:none}'
+'#admRoot .adm-sep{margin:18px 0 8px;padding-top:14px;border-top:1px dashed rgba(255,255,255,.1);font-size:12.5px;color:#8ba888;letter-spacing:.08em}'
+'#admRoot .adm-photo{margin-bottom:10px}'
+'#admRoot .adm-photo-info{display:flex;align-items:center;gap:14px;background:#0a0c0e;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px}'
+'#admRoot .adm-photo-lbl{font-size:12px;color:#9aa29e;min-width:150px}'
+'#admRoot .adm-photo-prev{width:86px;height:56px;object-fit:cover;border-radius:8px;background:#000;flex:none}'
+'#admRoot .adm-photo-acts{display:flex;gap:8px;align-items:center}'
+'#admRoot .adm-photo-note{font-size:11px;color:#8ba888;margin-left:auto;max-width:220px}'
+'#admRoot .adm-foot{display:flex;align-items:center;gap:14px;padding:14px 20px;border-top:1px solid rgba(255,255,255,.08);background:#12161a}'
+'#admRoot .adm-hint{font-size:11.5px;color:#6b726e;margin-left:auto}'
+'#admRoot .adm-tab{max-width:780px}'
+'@media(max-width:720px){#admRoot .adm-tabs{width:130px}#admRoot .adm-row2{grid-template-columns:1fr}#admRoot .adm-photo-info{flex-wrap:wrap}}';
var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);

window.__admOpen=openPanel;
})();