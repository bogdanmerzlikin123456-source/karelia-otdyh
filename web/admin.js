/* ===========================================================
   ИНЛАЙН-РЕДАКТОР «Лахта & Ярви» — правка ПРЯМО НА САЙТЕ
   Вход: 5 кликов по логотипу (или ?admin=1), затем логин+пароль.
   После входа сайт становится редактируемым: клик по любому
   тексту / фото / обложке — правка на месте. Бар сверху: Сохранить.
   Сохранение: POST /api/data (Bearer-токен) + фото в KV.
   ============================================================ */
(function(){
'use strict';
if(!window.SITE || !window.applyData) return;

var SITE = window.SITE, PHOTOS = window.PHOTOS, PEND = window.PENDING,
    PHOTO_KEYS = window.PHOTO_KEYS, applyData = window.applyData, ph = window.ph;

var TOK='karelia_ed_tok';

/* ---------- helpers ---------- */
function gp(o,p){ return p.split('.').reduce(function(a,k){return a&&a[k]!==undefined?a[k]:undefined;},o); }
function sp(o,p,v){ var ks=p.split('.'),c=o; for(var i=0;i<ks.length-1;i++){ if(!c[ks[i]]||typeof c[ks[i]]!=='object') c[ks[i]]={}; c=c[ks[i]]; } c[ks[ks.length-1]]=v; }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function el(html){ var d=document.createElement('div'); d.innerHTML=html; return d.firstElementChild; }
function $(s){ return document.querySelector(s); }

/* ---------- токен ---------- */
function getTok(){ try{ var j=JSON.parse(localStorage.getItem(TOK)||'null'); if(j&&j.t&&j.e>Date.now()) return j.t; }catch(e){} return null; }
function setTok(t,e){ try{ localStorage.setItem(TOK,JSON.stringify({t:t,e:e})); }catch(e){} }
function clearTok(){ try{ localStorage.removeItem(TOK); }catch(e){} }

/* ============================================================
   КАРТА ЭЛЕМЕНТОВ: путь в SITE + режим + что именно хранить
   mode: text | html | href | ph (фото по ключу)
   ============================================================ */
var MAP = [
  /* ---------- HEADER ---------- */
  {s:'#header .logo img', p:'brand.logo128', m:'ph', k:'logo128', l:'Логотип (шапка)'},
  {s:'#header .logo small', p:'brand.sub', m:'text', l:'Подпись под названием (шапка)'},
  {s:'#header .header-cta', p:'cta', m:'text', l:'Кнопка «Забронировать» (шапка)'},

  /* ---------- HERO ---------- */
  {s:'.hero .bg', p:'hero.bg', m:'bg', k:'heroBg', l:'Обложка — фон героя'},
  {s:'#heroT1', p:'hero.title1', m:'text', l:'Заголовок героя (1-я часть)'},
  {s:'#heroT2', p:'hero.title2', m:'text', l:'Заголовок героя (2-я часть)'},
  {s:'#heroTag', p:'hero.tagline', m:'text', l:'Текст под заголовком'},
  {s:'.hero .btn-solid', p:'hero.btn1', m:'text', l:'Кнопка героя 1'},
  {s:'.hero .btn-ghost', p:'hero.btn2', m:'text', l:'Кнопка героя 2'},

  /* ---------- PHILOSOPHY ---------- */
  {s:'#philosophy .eyebrow', p:'philo.eyebrow', m:'text', l:'Философия — надзаголовок'},
  {s:'#philosophy .section-title', p:'philo.title', m:'html', l:'Философия — заголовок'},
  {s:'#philosophy .dropcap', p:'philo.p1', m:'text', l:'Философия — абзац 1'},
  {s:'#philosophy .text-col p:nth-of-type(2)', p:'philo.p2', m:'text', l:'Философия — абзац 2'},
  {s:'#philosophy .stat:nth-child(1) b', p:'philo.stats.0.v', m:'text', l:'Статистика 1 — число'},
  {s:'#philosophy .stat:nth-child(1) span', p:'philo.stats.0.k', m:'text', l:'Статистика 1 — подпись'},
  {s:'#philosophy .stat:nth-child(2) b', p:'philo.stats.1.v', m:'text', l:'Статистика 2 — число'},
  {s:'#philosophy .stat:nth-child(2) span', p:'philo.stats.1.k', m:'text', l:'Статистика 1 — подпись'},
  {s:'#philosophy .stat:nth-child(3) b', p:'philo.stats.2.v', m:'text', l:'Статистика 3 — число'},
  {s:'#philosophy .stat:nth-child(3) span', p:'philo.stats.2.k', m:'text', l:'Статистика 3 — подпись'},
  {s:'#philosophy .media-col img', p:'philo.photo', m:'ph', k:'philo', l:'Фото философии'},

  /* ---------- HOUSES: заголовок секции ---------- */
  {s:'#houses > .container .eyebrow', p:'housesTitle.eyebrow', m:'text', l:'Секция дома — надзаголовок'},
  {s:'#houses > .container .section-title', p:'housesTitle.title', m:'html', l:'Секция дома — заголовок'},
  {s:'#houses > .container .section-sub', p:'housesTitle.sub', m:'text', l:'Секция дома — подзаголовок'}
];

/* карточки домов строятся динамически частью в HTML, частью в JS */
var HOUSES = [
  {id:'lahata', key:'srub', sel:'#house-lahata'},
  {id:'rauni',  key:'rauni', sel:'#house-rauni'},
  {id:'ukko',   key:'ukko',  sel:'#house-ukko'},
  {id:'yarvi',  key:'yarvi', sel:'#house-yarvi'}
];

var TOUR_SETS = {ukko:'ukko', rauni:'rauni', srub:'srub'};

/* карта для динамически отрендеренных кусков */
function dynMap(){
  var m = [];
  /* --- ДОМА --- */
  HOUSES.forEach(function(h){
    var b='houses.'+h.key, S=h.sel;
    m.push({s:S+' .house-num', p:b+'.num', m:'text', l:h.key+' — номер'});
    m.push({s:S+' .house-info .eyebrow', p:b+'.type', m:'text', l:h.key+' — тип/площадь'});
    m.push({s:S+' .house-info h3', p:b+'.name', m:'text', l:h.key+' — название'});
    m.push({s:S+' .house-info .sub', p:b+'.sub', m:'text', l:h.key+' — подзаголовок'});
    m.push({s:S+' .house-desc', p:b+'.desc', m:'html', l:h.key+' — описание'});
    m.push({s:S+' .house-spec div:nth-child(1) span', p:b+'.spec.0.k', m:'text', l:h.key+' — хар-ка 1 (наз.)'});
    m.push({s:S+' .house-spec div:nth-child(1) b', p:b+'.spec.0.v', m:'text', l:h.key+' — хар-ка 1 (знач.)'});
    m.push({s:S+' .house-spec div:nth-child(2) span', p:b+'.spec.1.k', m:'text', l:h.key+' — хар-ка 2 (наз.)'});
    m.push({s:S+' .house-spec div:nth-child(2) b', p:b+'.spec.1.v', m:'text', l:h.key+' — хар-ка 2 (знач.)'});
    m.push({s:S+' .house-spec div:nth-child(3) span', p:b+'.spec.2.k', m:'text', l:h.key+' — хар-ка 3 (наз.)'});
    m.push({s:S+' .house-spec div:nth-child(3) b', p:b+'.spec.2.v', m:'text', l:h.key+' — хар-ка 3 (знач.)'});
    m.push({s:S+' .house-spec div:nth-child(4) span', p:b+'.spec.3.k', m:'text', l:h.key+' — хар-ка 4 (наз.)'});
    m.push({s:S+' .house-spec div:nth-child(4) b', p:b+'.spec.3.v', m:'text', l:h.key+' — хар-ка 4 (знач.)'});
    m.push({s:S+' .house-actions .btn-solid', p:b+'.btnBook', m:'text', l:h.key+' — кнопка брони'});
    m.push({s:S+' .house-cap', p:b+'.cap', m:'html', l:h.key+' — «вмещает» строка'});
  });
  /* --- 3D-ТУР --- */
  m.push({s:'#tour .eyebrow', p:'tour.eyebrow', m:'text', l:'Тур — надзаголовок'});
  m.push({s:'#tour .section-title', p:'tour.title', m:'html', l:'Тур — заголовок'});
  m.push({s:'#tour .section-sub', p:'tour.sub', m:'text', l:'Тур — подзаголовок'});
  m.push({s:'#tour .lead', p:'tour.lead', m:'text', l:'Тур — текст'});
  m.push({s:'#tour .house-actions .btn-ghost', p:'tour.btn', m:'text', l:'Тур — кнопка'});
  m.push({s:'#tourStage', p:'panos.ukko', m:'bg', k:'pano-ukko', l:'3D-тур — панорама Ukko'});

  /* --- ВИДЕО --- */
  m.push({s:'#video .eyebrow', p:'video.eyebrow', m:'text', l:'Видео — надзаголовок'});
  m.push({s:'#video .section-title', p:'video.title', m:'html', l:'Видео — заголовок'});
  m.push({s:'#video .section-sub', p:'video.sub', m:'text', l:'Видео — подзаголовок'});
  m.push({s:'#video .video-more', p:'video.more', m:'html', l:'Видео — подпись снизу'});

  /* --- ОКРУЖЕНИЕ (services) --- */
  m.push({s:'#nature .eyebrow', p:'nature.eyebrow', m:'text', l:'Окружение — надзаголовок'});
  m.push({s:'#nature .section-title', p:'nature.title', m:'html', l:'Окружение — заголовок'});
  m.push({s:'#nature .section-sub', p:'nature.sub', m:'text', l:'Окружение — подзаголовок'});

  /* --- ГАЛЕРЕЯ --- */
  m.push({s:'#gallery .eyebrow', p:'galleryTitle.eyebrow', m:'text', l:'Галерея — надзаголовок'});
  m.push({s:'#gallery .section-title', p:'galleryTitle.title', m:'html', l:'Галерея — заголовок'});

  /* --- ДОСТОПРИМЕЧАТЕЛЬНОСТИ --- */
  m.push({s:'#sights .eyebrow', p:'sights.eyebrow', m:'text', l:'Достопримечательности — надзаголовок'});
  m.push({s:'#sights .section-title', p:'sights.title', m:'html', l:'Галерея — заголовок'});
  m.push({s:'#sights .section-sub', p:'sights.sub', m:'text', l:'Достопримечательности — подзаголовок'});

  /* --- ОТЗЫВЫ --- */
  m.push({s:'#reviews .eyebrow', p:'reviews.eyebrow', m:'text', l:'Отзывы — надзаголовок'});
  m.push({s:'#reviews .section-title', p:'reviews.title', m:'html', l:'Отзывы — заголовок'});
  m.push({s:'#reviews .section-sub', p:'reviews.sub', m:'text', l:'Отзывы — подзаголовок'});
  m.push({s:'#reviews .superhost', p:'reviews.superhost', m:'html', l:'Отзывы — плашка суперхозяина'});

  /* --- РАЗВЛЕЧЕНИЯ --- */
  m.push({s:'#extras .eyebrow', p:'extras.eyebrow', m:'text', l:'Развлечения — надзаголовок'});
  m.push({s:'#extras .section-title', p:'extras.title', m:'html', l:'Развлечения — заголовок'});
  m.push({s:'#extras .extra-note', p:'extras.note', m:'text', l:'Развлечения — примечание'});

  /* --- ТРОФЕИ --- */
  m.push({s:'#trophy .eyebrow', p:'trophy.eyebrow', m:'text', l:'Трофеи — надзаголовок'});
  m.push({s:'#trophy .section-title', p:'trophy.title', m:'html', l:'Трофеи — заголовок'});
  m.push({s:'#trophy .trophy-sub', p:'trophy.sub', m:'text', l:'Трофеи — подзаголовок'});
  m.push({s:'#trophy .trophy-hint', p:'trophy.hint', m:'text', l:'Трофеи — подсказка'});

  /* --- АКТИВНЫЙ ОТДЫХ --- */
  m.push({s:'#active .eyebrow', p:'activeTitle.eyebrow', m:'text', l:'Активный отдых — надзаголовок'});
  m.push({s:'#active .section-title', p:'activeTitle.title', m:'html', l:'Активный отдых — заголовок'});
  m.push({s:'#active .section-sub', p:'activeTitle.sub', m:'text', l:'Активный отдых — подзаголовок'});

  /* --- КАРТА / КАК ДОБРАТЬСЯ --- */
  m.push({s:'#location .eyebrow', p:'loc.eyebrow', m:'text', l:'Как добраться — надзаголовок'});
  m.push({s:'#location .section-title', p:'loc.title', m:'html', l:'Как добраться — заголовок'});
  m.push({s:'#location .loc-card .eyebrow', p:'loc.addressLabel', m:'text', l:'Адрес — надзаголовок'});
  m.push({s:'#location .loc-card h3', p:'loc.address', m:'text', l:'Адрес'});
  m.push({s:'#location .loc-card .sub', p:'loc.addressSub', m:'text', l:'Адрес — подпись'});
  m.push({s:'.k-title', p:'kmap.title', m:'text', l:'Карта Карелии — заголовок'});
  m.push({s:'.k-hint', p:'kmap.hint', m:'html', l:'Карта Карелии — подсказка'});

  /* --- СОЦСЕТИ --- */
  m.push({s:'#socials .eyebrow', p:'socials.eyebrow', m:'text', l:'Соцсети — надзаголовок'});
  m.push({s:'#socials .section-title', p:'socials.title', m:'html', l:'Соцсети — заголовок'});
  m.push({s:'#socials .section-sub', p:'socials.sub', m:'text', l:'Соцсети — подзаголовок'});

  /* --- БРОНИРОВАНИЕ --- */
  m.push({s:'#booking .rc-title', p:'rc.title', m:'text', l:'Календарь — заголовок'});
  m.push({s:'#booking .rc-sub', p:'rc.sub', m:'text', l:'Календарь — подзаголовок'});
  m.push({s:'#booking .eyebrow', p:'form.eyebrow', m:'text', l:'Бронирование — надзаголовок'});
  m.push({s:'#booking .section-title', p:'form.title', m:'html', l:'Бронирование — заголовок'});
  m.push({s:'#booking .section-sub', p:'form.sub', m:'text', l:'Бронирование — подзаголовок'});
  m.push({s:'#booking .form-note', p:'form.note', m:'text', l:'Форма — примечание'});
  m.push({s:'#bookBtn', p:'form.btn', m:'text', l:'Форма — кнопка'});

  /* --- ФУТЕР --- */
  m.push({s:'footer .logo img', p:'brand.logo128', m:'ph', k:'logo128', l:'Логотип (футер)'});
  m.push({s:'footer .foot-grid > div:first-child > p', p:'footer.desc', m:'text', l:'Футер — описание'});
  m.push({s:'footer .foot-grid > div:nth-child(2) h5', p:'footer.navTitle', m:'text', l:'Футер — «Навигация»'});
  m.push({s:'footer .foot-grid > div:nth-child(3) h5', p:'footer.contactsTitle', m:'text', l:'Футер — «Контакты»'});
  m.push({s:'footer .foot-grid > div:nth-child(4) h5', p:'footer.socTitle', m:'text', l:'Футер — «Мы в соцсетях»'});
  m.push({s:'footer .foot-bottom span:first-child', p:'footer.copyright', m:'text', l:'Футер — копирайт'});
  m.push({s:'footer .foot-bottom span:last-child', p:'footer.photoNote', m:'text', l:'Футер — примечание о фото'});
  m.push({s:'footer .foot-grid > div:nth-child(3) a:nth-of-type(1)', p:'contacts.owner', m:'text', l:'Контакты — владелец'});
  m.push({s:'footer .foot-grid > div:nth-child(3) a:nth-of-type(2)', p:'contacts.answerNote', m:'text', l:'Контакты — примечание'});
  m.push({s:'footer .foot-grid > div:nth-child(3) a:nth-of-type(3)', p:'contacts.address', m:'text', l:'Контакты — адрес'});
  m.push({s:'#location .loc-card .btn-line', p:'contacts.mapsBtn', m:'text', l:'Кнопка «Яндекс.Карты»'});

  return m;
}

/* ---------- состояние режима редактирования ---------- */
var EDIT = false, CUR = null, dirty = 0;

/* ---------- стили режима редактирования ---------- */
var CSS = [
'#ed-root{position:fixed;left:0;right:0;top:0;z-index:99990;font-family:Inter,system-ui,-apple-system,sans-serif}',
'#ed-bar{background:linear-gradient(180deg,#15181c,#0e1114);border-bottom:1px solid rgba(217,160,91,.45);color:#e8e4da;padding:11px 18px;display:flex;align-items:center;gap:14px;box-shadow:0 8px 30px rgba(0,0,0,.5);flex-wrap:wrap}',
'#ed-bar .ed-t{font-size:13.5px;letter-spacing:.02em;font-weight:600;display:flex;align-items:center;gap:8px}',
'#ed-bar .ed-dot{width:8px;height:8px;border-radius:50%;background:#d9a05b;box-shadow:0 0 0 4px rgba(217,160,91,.18);flex:none;animation:edPulse 2s infinite}',
'@keyframes edPulse{0%,100%{opacity:1}50%{opacity:.45}}',
'#ed-bar .ed-st{font-size:12px;color:#9aa29e;margin-left:2px}',
'#ed-bar .ed-st.ok{color:#8fbf8a}#ed-bar .ed-st.err{color:#e09a9a}',
'#ed-bar .ed-b{margin-left:auto;display:flex;gap:9px;align-items:center;flex-wrap:wrap}',
'#ed-bar button{font-family:inherit;font-size:12.5px;letter-spacing:.04em;padding:9px 17px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:none;color:#e8e4da;cursor:pointer;transition:all .2s}',
'#ed-bar button:hover{border-color:rgba(217,160,91,.65);background:rgba(217,160,91,.09)}',
'#ed-bar .ed-save{background:#d9a05b;border-color:#d9a05b;color:#14100a;font-weight:700}',
'#ed-bar .ed-save:hover{background:#eec084;border-color:#eec084}',
'#ed-bar .ed-save:disabled{opacity:.5;cursor:default}',
'#ed-bar .ed-sel{background:#0a0c0e;border:1px solid rgba(255,255,255,.14);border-radius:9px;color:#e8e4da;padding:8px 11px;font-family:inherit;font-size:12.5px;max-width:290px}',
'body.ed-mode [data-ed]{cursor:text;position:relative;outline:1px dashed rgba(217,160,91,.34);outline-offset:3px;transition:outline .15s,background .15s}',
'body.ed-mode [data-ed]:hover{outline:1.5px solid rgba(217,160,91,.85);background:rgba(217,160,91,.07);border-radius:3px}',
'body.ed-mode img[data-ed],body.ed-mode .bg[data-ed]{cursor:cell}',
'body.ed-mode img[data-ed]:hover,body.ed-mode .bg[data-ed]:hover{outline:2px solid #d9a05b;box-shadow:0 0 0 4px rgba(217,160,91,.2)}',
'body.ed-mode [data-ed].ed-on{outline:2.5px solid #d9a05b;background:rgba(217,160,91,.13)}',
'body.ed-shift{padding-top:52px!important}',
'#ed-panel{position:fixed;right:16px;bottom:16px;z-index:99991;width:330px;max-height:82vh;background:#0e1114;border:1px solid rgba(217,160,91,.4);border-radius:15px;box-shadow:0 26px 70px rgba(0,0,0,.65);display:none;flex-direction:column;overflow:hidden}',
'#ed-panel.open{display:flex}',
'#ed-panel .ed-ph{display:flex;align-items:center;justify-content:space-between;padding:13px 15px;border-bottom:1px solid rgba(255,255,255,.08);background:#12161a}',
'#ed-panel .ed-pt{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#d9a05b}',
'#ed-panel .ed-pb{padding:14px 15px;overflow-y:auto}',
'#ed-panel .ed-l{display:block;font-size:11px;letter-spacing:.13em;text-transform:uppercase;color:#9aa29e;margin-bottom:6px}',
'#ed-panel .ed-in{width:100%;padding:10px 12px;background:#0a0c0e;border:1px solid rgba(255,255,255,.14);border-radius:9px;color:#e8e4da;font-size:13.5px;font-family:inherit;line-height:1.5;outline:none;box-sizing:border-box;resize:vertical}',
'#ed-panel .ed-in:focus{border-color:#d9a05b;box-shadow:0 0 0 3px rgba(217,160,91,.15)}',
'#ed-panel textarea.ed-in{min-height:104px}',
'#ed-panel .ed-row{display:flex;gap:8px;margin-top:9px}',
'#ed-panel .ed-row input{flex:1}',
'#ed-panel .ed-note{font-size:11px;color:#6f7672;margin-top:8px;line-height:1.5}',
'#ed-panel .ed-btns{display:flex;gap:8px;margin-top:12px}',
'#ed-panel .ed-btns button{flex:1;font-family:inherit;font-size:12.5px;padding:10px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:none;color:#e8e4da;cursor:pointer}',
'#ed-panel .ed-btns .ed-ok{background:#d9a05b;border-color:#d9a05b;color:#14100a;font-weight:700}',
'#ed-panel .ed-img{width:100%;height:118px;object-fit:cover;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#000;display:block}',
'#ed-panel .ed-acts{display:flex;gap:8px;margin-top:10px}',
'#ed-panel .ed-acts label,#ed-panel .ed-acts button{flex:1;font-family:inherit;font-size:12px;padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:none;color:#e8e4da;cursor:pointer;text-align:center}',
'#ed-panel .ed-acts label:hover,#ed-panel .ed-acts button:hover{border-color:#d9a05b;background:rgba(217,160,91,.1)}',
'#ed-login{position:fixed;inset:0;z-index:99999;background:rgba(6,8,10,.86);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:20px}',
'#ed-login.open{display:flex}',
'#ed-login .ed-card{width:min(390px,95%);background:#0e1114;border:1px solid rgba(217,160,91,.4);border-radius:17px;padding:34px 30px;box-shadow:0 40px 110px rgba(0,0,0,.7)}',
'#ed-login .ed-ct{font-family:"Playfair Display",Georgia,serif;font-size:23px;color:#e8e4da;text-align:center;margin-bottom:6px}',
'#ed-login .ed-cs{font-size:12px;color:#9aa29e;text-align:center;margin-bottom:22px;line-height:1.5}',
'#ed-login label{display:block;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#9aa29e;margin-bottom:14px}',
'#ed-login input{width:100%;margin-top:6px;padding:11px 12px;background:#0a0c0e;border:1px solid rgba(255,255,255,.14);border-radius:9px;color:#e8e4da;font-size:14px;outline:none;box-sizing:border-box}',
'#ed-login input:focus{border-color:#d9a05b}',
'#ed-login .ed-err{min-height:18px;color:#e09a9a;font-size:12.5px;margin:6px 0 8px}',
'#ed-login .ed-go{width:100%;font-family:inherit;font-size:13.5px;letter-spacing:.06em;padding:12px;border-radius:10px;background:#d9a05b;border:1px solid #d9a05b;color:#14100a;font-weight:700;cursor:pointer}',
'#ed-hint{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:99990;font-family:Inter,system-ui,sans-serif;font-size:12.5px;color:#e8e4da;background:rgba(14,17,20,.95);border:1px solid rgba(217,160,91,.42);border-radius:11px;padding:11px 19px;box-shadow:0 14px 40px rgba(0,0,0,.55);display:none;align-items:center;gap:11px;max-width:92vw}',
'#ed-hint.open{display:flex}',
'#ed-hint .ed-hb{background:#d9a05b;color:#14100a;border:none;padding:7px 14px;border-radius:8px;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}',
'@media(max-width:760px){#ed-bar{padding:9px 12px;gap:9px}#ed-bar .ed-t{font-size:12px}#ed-panel{right:8px;left:8px;width:auto}#ed-hint{font-size:11.5px;padding:9px 13px}}'
].join('\n');

var st = document.createElement('style'); st.id='ed-style'; st.textContent = CSS; document.head.appendChild(st);

/* ============================================================
   ПАНЕЛЬ ПРАВКИ ЭЛЕМЕНТА
   ============================================================ */
var panel, panelPt, panelBody;
function buildPanel(){
  panel = el('<div id="ed-panel"><div class="ed-ph"><div class="ed-pt">Правка</div>'
    +'<button class="ed-x" title="Закрыть" style="font-size:16px;padding:2px 9px">✕</button></div>'
    +'<div class="ed-pb"></div></div>');
  document.body.appendChild(panel);
  panelPt = panel.querySelector('.ed-pt');
  panelBody = panel.querySelector('.ed-pb');
  panel.querySelector('.ed-x').addEventListener('click', function(){ closePanel(); });
}
function closePanel(){ if(panel) panel.classList.remove('open'); if(CUR) CUR.el.classList.remove('ed-on'); CUR = null; }

/* инлайн-правка текста: contenteditable прямо на элементе */
function inlineEdit(item){
  var elx = item.el, path = item.p;
  var cur = gp(SITE, path);
  var isHtml = item.m === 'html';
  var origHtml = elx.innerHTML, origText = elx.textContent;

  elx.setAttribute('contenteditable','true');
  elx.spellcheck = false;
  elx.classList.add('ed-on');
  try{ elx.focus();
    var r=document.createRange(); r.selectNodeContents(elx);
    var s=window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }catch(e){}

  function done(commit){
    elx.removeAttribute('contenteditable');
    elx.classList.remove('ed-on');
    if(commit){
      var val = isHtml ? elx.innerHTML : elx.textContent;
      if(String(val).trim()!==String(isHtml?origHtml:origText).trim()){ sp(SITE, path, val); dirty++; }
    }else{
      if(isHtml) elx.innerHTML = origHtml; else elx.textContent = origText;
    }
  }
  function onKey(e){
    if(e.key==='Escape'){ e.preventDefault(); done(false); closePanel(); }
    else if(e.key==='Enter' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); done(true); closePanel(); status('Изменено — не забудь сохранить',true); }
  }
  function onBlur(){ done(true); }
  elx.addEventListener('keydown', onKey);
  elx.addEventListener('blur', onBlur, {once:true});
  elx.__edDone = function(){ elx.removeEventListener('keydown',onKey); done(true); };
}

/* фото: правая панель с выбором файла */
function photoEdit(item){
  panelPt.textContent = item.l || 'Фото';
  var key = item.k;
  var fallback = PHOTO_KEYS[key] || '';
  var box = el('<div>'
    +'<img class="ed-img" alt="">'
    +'<div class="ed-acts"><label>Заменить фото<input type="file" accept="image/*" style="display:none"></label>'
    +'<button class="ed-rst">Сбросить</button></div>'
    +'<div class="ed-note">Фото сохранятся на сервере после нажатия «Сохранить всё». Размер до 8 МБ, сжимаем автоматически.</div>'
    +'</div>');
  panelBody.innerHTML=''; panelBody.appendChild(box);
  var img = box.querySelector('.ed-img'), inp = box.querySelector('input[type=file]'),
      rst = box.querySelector('.ed-rst');
  img.src = ph(key, fallback) || fallback;

  inp.addEventListener('change', function(){
    var f = inp.files[0]; if(!f) return;
    if(f.size > 8*1024*1024){ alert('Файл больше 8 МБ'); return; }
    var rd = new FileReader();
    rd.onload = function(){
      var im = new Image();
      im.onload = function(){
        var max = 1400, w = im.width, h = im.height, sc = Math.min(1, max/Math.max(w,h));
        var cv = document.createElement('canvas');
        cv.width = Math.round(w*sc); cv.height = Math.round(h*sc);
        var cx = cv.getContext('2d');
        cx.fillStyle = '#000'; cx.fillRect(0,0,cv.width,cv.height);
        cx.drawImage(im,0,0,cv.width,cv.height);
        var data = cv.toDataURL('image/jpeg',0.85);
        PEND[key] = data; PHOTOS[key] = data; dirty++;
        img.src = data;
        applyData();
        status('Фото заменено — нажмите «Сохранить всё»', true);
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  rst.addEventListener('click', function(){
    PEND[key] = null; delete PHOTOS[key]; dirty++;
    img.src = fallback;
    applyData();
    status('Фото вернётся к исходному после сохранения', true);
  });
  panel.classList.add('open');
}

/* элемент, не найденный в MAP — показываем что не редактируется */
function noEdit(item, reason){
  panelPt.textContent = item.l || 'Элемент';
  panelBody.innerHTML = '<div class="ed-note">'+esc(reason||'Этот элемент не привязан к данным — правится в коде сайта.')+'</div>';
  panel.classList.add('open');
}

/* ============================================================
   ПРИВЯЗКА АТРИБУТОВ
   ============================================================ */
var BOUND = [];
function allMap(){ return MAP.concat(dynMap()); }
function bind(){
  unbind();
  allMap().forEach(function(item){
    var nodes;
    try{ nodes = document.querySelectorAll(item.s); }catch(e){ return; }
    Array.prototype.forEach.call(nodes, function(n){
      if(n.__edBound) return;
      n.__edBound = true;
      n.setAttribute('data-ed', item.l || '');
      // ВАЖНО: копия, а не общий item — иначе item.el указывал бы на чужой узел
      var mine = {s:item.s, p:item.p, m:item.m, k:item.k, l:item.l, el:n};
      n.__edItem = mine;
    });
  });
  listMap().forEach(function(item){
    var n = item.el; if(!n || n.__edBound) return;
    n.__edBound = true;
    n.setAttribute('data-ed', item.l || '');
    n.__edItem = item;
  });
}
/* seed: перенести ТЕКУЩИЙ текст из DOM в SITE, чтобы сохранялось то, что реально на экране.
   Вызывается перед сохранением/сбросом, а НЕ при входе — иначе устаревшие данные затрут вёрстку. */
function seedFromDom(){
  allMap().forEach(function(item){
    if(item.m === 'ph' || item.m === 'bg') return;
    Array.prototype.forEach.call(document.querySelectorAll(item.s), function(n){
      var v = item.m === 'html' ? n.innerHTML : n.textContent;
      if(v===undefined || v===null) return;
      if(String(v).trim()==='') return;
      var cur = gp(SITE, item.p);
      if(cur === undefined) sp(SITE, item.p, v);   // нового поля нет — создаём
    });
  });
}
function unbind(){
  Array.prototype.forEach.call(document.querySelectorAll('[data-ed]'), function(n){
    n.removeAttribute('data-ed'); n.__edBound = false; n.__edItem = null;
    if(n.hasAttribute('contenteditable')) n.removeAttribute('contenteditable');
  });
  BOUND = [];
}

/* ============================================================
   РЕНДЕР СПИСКОВ ИЗ ДАННЫХ
   Без этого сохранённые правки (услуги, цены, отзывы) остались бы
   только в KV, а посетители видели бы старый HTML.
   ============================================================ */
var FEAT_ICONS = null;   // берём из index.html при загрузке
function renderLists(){
  /* --- ОКРУЖЕНИЕ: услуги --- */
  var sg = document.querySelector('#nature .serv-grid');
  if(sg && SITE.services){
    var icons = [].slice.call(sg.querySelectorAll('.serv svg'));
    var keep = [].slice.call(sg.querySelectorAll('.serv svg')).map(function(s){return s.outerHTML;});
    sg.innerHTML = SITE.services.map(function(sv,i){
      return '<div class="serv">'+(keep[i]||'')+'<h4>'+esc(sv.t)+'</h4><p>'+esc(sv.d)+'</p></div>';
    }).join('');
  }
  /* --- РАЗВЛЕЧЕНИЯ: цены --- */
  var eg = document.querySelector('#extras .extra-grid');
  if(eg && SITE.extras && SITE.extras.items){
    var ek = [].slice.call(eg.querySelectorAll('.extra svg')).map(function(s){return s.outerHTML;});
    eg.innerHTML = SITE.extras.items.map(function(x,i){
      return '<div class="extra">'+(ek[i]||'')+'<span class="name">'+esc(x.name)+'</span><span class="price">'+esc(x.price)+'</span></div>';
    }).join('');
  }
  /* --- АКТИВНЫЙ ОТДЫХ --- */
  var ag = document.querySelector('#active .act-grid');
  if(ag && SITE.active){
    ag.innerHTML = SITE.active.map(function(a,i){
      return '<div class="act-card">'
        +'<div class="act-media"><img src="'+esc(ph('act-'+i, a.img))+'" alt="'+esc(a.t)+'"></div>'
        +'<div class="act-body"><h4>'+esc(a.t)+'</h4><p>'+esc(a.d)+'</p>'
        +'<div class="act-price">'+esc(a.price)+'<small>'+esc(a.small||'')+'</small></div></div></div>';
    }).join('');
  }
  /* --- ГАЛЕРЕЯ: подписи --- */
  var gg = document.getElementById('galleryGrid');
  if(gg && SITE.gallery){
    gg.innerHTML = SITE.gallery.map(function(g,i){
      return '<figure><img src="'+esc(ph('gal-'+i, g.src))+'" alt="'+esc(g.cap)+'" loading="lazy"><figcaption>'+esc(g.cap)+'</figcaption></figure>';
    }).join('');
  }
  /* --- ОТЗЫВЫ: index.html уже рендерит .rev-grid, трогаем только если пусто --- */
  var rg = document.querySelector('#reviews .rev-grid');
  if(rg && !rg.children.length && SITE.reviews && SITE.reviews.items){
    var star = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 8.7l5.4-.8L12 3z"/></svg>';
    rg.innerHTML = SITE.reviews.items.map(function(rv){
      return '<div class="rev-card"><div class="rev-stars">'+star+star+star+star+star+'</div>'
        +'<p class="rev-text">'+esc(rv.text)+'</p>'
        +'<div class="rev-who"><b>'+esc(rv.who)+'</b><span>'+esc(rv.when)+'</span></div></div>';
    }).join('');
  }
}
window.__edRenderLists = renderLists;

/* карта для списков, которые рисует renderLists() */
function listMap(){
  var m = [];
  Array.prototype.forEach.call(document.querySelectorAll('#nature .serv'), function(n,i){
    var sv = (SITE.services||[])[i]; if(!sv) return;
    var h = n.querySelector('h4'), p = n.querySelector('p');
    if(h) m.push({el:h, p:'services.'+i+'.t', m:'text', l:'Услуга '+(i+1)+' — название'});
    if(p) m.push({el:p, p:'services.'+i+'.d', m:'text', l:'Услуга '+(i+1)+' — описание'});
  });
  Array.prototype.forEach.call(document.querySelectorAll('#extras .extra'), function(n,i){
    var x = (SITE.extras&&SITE.extras.items||[])[i]; if(!x) return;
    var nm = n.querySelector('.name'), pr = n.querySelector('.price');
    if(nm) m.push({el:nm, p:'extras.items.'+i+'.name', m:'text', l:'Развлечение '+(i+1)+' — название'});
    if(pr) m.push({el:pr, p:'extras.items.'+i+'.price', m:'text', l:'Развлечение '+(i+1)+' — цена'});
  });
  Array.prototype.forEach.call(document.querySelectorAll('#reviews .rev-card'), function(n,i){
    var rv = (SITE.reviews&&SITE.reviews.items||[])[i]; if(!rv) return;
    var t = n.querySelector('.rev-text'), b = n.querySelector('.rev-who b'), s = n.querySelector('.rev-who span');
    if(t) m.push({el:t, p:'reviews.items.'+i+'.text', m:'text', l:'Отзыв '+(i+1)+' — текст'});
    if(b) m.push({el:b, p:'reviews.items.'+i+'.who', m:'text', l:'Отзыв '+(i+1)+' — имя'});
    if(s) m.push({el:s, p:'reviews.items.'+i+'.when', m:'text', l:'Отзыв '+(i+1)+' — дом и дата'});
  });
  Array.prototype.forEach.call(document.querySelectorAll('#active .act-card'), function(n,i){
    var a = (SITE.active||[])[i]; if(!a) return;
    var h = n.querySelector('h4'), p = n.querySelector('p'), pr = n.querySelector('.act-price'), sm = n.querySelector('.act-price small');
    if(h) m.push({el:h, p:'active.'+i+'.t', m:'text', l:'Активный отдых '+(i+1)+' — название'});
    if(p) m.push({el:p, p:'active.'+i+'.d', m:'text', l:'Активный отдых '+(i+1)+' — описание'});
    // цена — текстовый узел внутри .act-price, оборачиваем в span
    if(pr && !sm){
      var span = document.createElement('span');
      span.textContent = pr.textContent;
      pr.innerHTML = '';
      pr.appendChild(span);
      pr = span;
    }
    if(pr) m.push({el:pr, p:'active.'+i+'.price', m:'text', l:'Активный отдых '+(i+1)+' — цена'});
    if(sm) m.push({el:sm, p:'active.'+i+'.small', m:'text', l:'Активный отдых '+(i+1)+' — примечание'});
  });
  Array.prototype.forEach.call(document.querySelectorAll('#galleryGrid figure'), function(n,i){
    var g = (SITE.gallery||[])[i]; if(!g) return;
    var c = n.querySelector('figcaption'), im = n.querySelector('img');
    if(c) m.push({el:c, p:'gallery.'+i+'.cap', m:'text', l:'Галерея '+(i+1)+' — подпись'});
    if(im) m.push({el:im, p:'gallery.'+i+'.src', m:'ph', k:'gal-'+i, l:'Галерея '+(i+1)+' — фото'});
  });
  /* фото домов (главное + превью) */
  HOUSES.forEach(function(h){
    var root = document.querySelector(h.sel); if(!root) return;
    var b = 'houses.'+h.key, pics = (SITE.houses[h.key]||{}).photos||[];
    var main = root.querySelector('.main-img');
    if(main && pics[0]) m.push({el:main, p:b+'.photos.0.src', m:'ph', k:'h-'+h.key+'-0', l:h.key+' — фото 1 (главное)'});
    Array.prototype.forEach.call(root.querySelectorAll('.house-thumbs button img'), function(im,i){
      if(pics[i]) m.push({el:im, p:b+'.photos.'+i+'.src', m:'ph', k:'h-'+h.key+'-'+i, l:h.key+' — фото '+(i+1)});
    });
  });
  return m;
}

/* клик по элементу в режиме редактирования */
document.addEventListener('click', function(e){
  if(!EDIT) return;
  var t = e.target.closest('[data-ed]');
  if(!t) return;
  // не перехватываем клики по самой панели/бару
  if(t.closest('#ed-panel') || t.closest('#ed-bar') || t.closest('#ed-login')) return;
  e.preventDefault(); e.stopPropagation();

  var item = t.__edItem;
  if(!item) return;

  // фото / фон
  if(item.m === 'ph' || item.m === 'bg'){ photoEdit(item); return; }
  // текст
  if(item.m === 'text' || item.m === 'html'){ inlineEdit(item); return; }
  noEdit(item);
}, true);

/* ============================================================
   БАР УПРАВЛЕНИЯ
   ============================================================ */
var bar, stEl, saveBtn, statusT;
function status(msg, ok){
  if(!stEl) return;
  stEl.textContent = msg;
  stEl.className = 'ed-st' + (ok===true ? ' ok' : ok===false ? ' err' : '');
}
/* ============================================================
   ЗАЯВКИ: обращения с формы сайта
   ============================================================ */
function leadCard(l){
  var phone = String(l.phone || '');
  var tel = phone.replace(/[^\d+]/g, '');
  var head = [l.t || '', l.house || ''].filter(Boolean).join(' · ');
  var dates = [l.checkin || '', l.checkout || ''].filter(Boolean).join(' → ');
  var guests = l.guests ? ('гостей: ' + esc(l.guests)) : '';
  return el('<div style="border:1px solid rgba(255,255,255,.10);border-radius:11px;padding:13px 14px;margin-bottom:10px;background:rgba(255,255,255,.03)">'
    + '<div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#9aa29e;margin-bottom:8px">' + esc(head) + '</div>'
    + '<div style="font-size:15px;margin-bottom:5px"><a href="tel:' + esc(tel) + '" style="color:#d9a05b;text-decoration:none">' + esc(l.name || '') + '</a></div>'
    + '<div style="font-size:14px;margin-bottom:6px"><a href="tel:' + esc(tel) + '" style="color:#e8e4da;text-decoration:none">' + esc(phone) + '</a></div>'
    + '<div style="font-size:13px;color:#9aa29e">' + esc([dates, guests].filter(Boolean).join(' · ')) + '</div>'
    + (l.comment ? '<div style="font-size:13px;color:#c8c2b6;margin-top:8px;line-height:1.5">' + esc(l.comment) + '</div>' : '')
    + '</div>');
}

function showLeads(){
  if(!panel) buildPanel();
  panelPt.textContent = 'Заявки';
  panelBody.innerHTML = '<div class="ed-note">Загружаем…</div>';
  panel.classList.add('open');
  fetch('/api/data').then(function(r){ return r.json(); }).then(function(j){
    var list = (j && j.leads) || [];
    panelPt.textContent = 'Заявки' + (list.length ? ' — ' + list.length : '');
    if(!list.length){
      panelBody.innerHTML = '<div class="ed-note">Пока заявок нет. Как только кто-то отправит форму на сайте — появится здесь: имя, телефон, даты и дом.</div>';
      return;
    }
    panelBody.innerHTML = '';
    list.forEach(function(l){ panelBody.appendChild(leadCard(l)); });
  }).catch(function(){
    panelBody.innerHTML = '<div class="ed-note">Нет связи с сервером.</div>';
  });
}

function refreshLeadsBadge(){
  fetch('/api/data').then(function(r){ return r.json(); }).then(function(j){
    var n = ((j && j.leads) || []).length;
    var b = document.getElementById('edLeads');
    if(b) b.textContent = n ? ('Заявки (' + n + ')') : 'Заявки';
  }).catch(function(){});
}

function buildBar(){
  bar = el('<div id="ed-bar" style="display:none">'
    +'<div class="ed-t"><span class="ed-dot"></span>Режим редактирования — <span style="color:#d9a05b">кликайте по тексту и фото</span></div>'
    +'<span class="ed-st" id="edStatus"></span>'
    +'<div class="ed-b">'
    +'<select class="ed-sel" id="edJump" title="Быстрый переход по секциям"><option value="">Перейти к секции…</option></select>'
    +'<button id="edLeads" style="border-color:rgba(217,160,91,.55)">Заявки</button>'
    +'<button class="ed-save" id="edSave">Сохранить всё</button>'
    +'<button id="edReset">Сбросить всё</button>'
    +'<button id="edOut">Выйти</button>'
    +'</div></div>');
  document.body.appendChild(bar);
  stEl = bar.querySelector('#edStatus');
  saveBtn = bar.querySelector('#edSave');
  statusT = null;

  var sel = bar.querySelector('#edJump');
  var secs = ['top','philosophy','houses','tour','video','nature','gallery','sights','reviews','extras','trophy','active','location','socials','booking'];
  secs.forEach(function(s){
    var o = document.createElement('option');
    o.value = '#'+s; o.textContent = (document.getElementById(s) ? '↳ ' : '') + ({top:'Герой',philosophy:'Философия',houses:'Дома',tour:'3D-тур',video:'Видео',nature:'Окружение',gallery:'Галерея',sights:'Что посмотреть',reviews:'Отзывы',extras:'Развлечения',trophy:'Трофеи',active:'Активный отдых',location:'Как добраться',socials:'Соцсети',booking:'Бронирование'})[s] || s;
    sel.appendChild(o);
  });
  sel.addEventListener('change', function(){
    if(sel.value){ var t = document.querySelector(sel.value); if(t) t.scrollIntoView({behavior:'smooth'}); }
  });

  saveBtn.addEventListener('click', save);
  bar.querySelector('#edLeads').addEventListener('click', showLeads);
  bar.querySelector('#edReset').addEventListener('click', function(){
    if(!confirm('Сбросить ВСЕ тексты и фото к исходным? Это действие нельзя отменить.')) return;
    var tok = getTok(); if(!tok){ showLogin(); return; }
    saveBtn.disabled = true; status('Сбрасываем…');
    fetch('/api/data',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok},
      body:JSON.stringify({data:window.DEFAULT_DATA,photos:{}})})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if(j.ok){
        Object.keys(PHOTOS).forEach(function(k){ delete PHOTOS[k]; });
        Object.keys(PEND).forEach(function(k){ delete PEND[k]; });
        window.resetSite();
        bind();
        status('Сайт сброшен к исходному', true);
      } else status('Ошибка: '+(j.error||'сервер'), false);
    })
    .catch(function(){ status('Нет соединения', false); })
    .finally(function(){ saveBtn.disabled=false; });
  });
  bar.querySelector('#edOut').addEventListener('click', function(){
    if(dirty>0 && !confirm('Есть несохранённые изменения. Выйти без сохранения?')) return;
    closePanel();
    EDIT = false;
    document.body.classList.remove('ed-mode','ed-shift');
    unbind();
    document.getElementById('ed-hint') && document.getElementById('ed-hint').classList.remove('open');
    bar.style.display = 'none';
    status('Вы вышли из режима редактирования');
  });
}

/* ---------- сохранение ---------- */
function save(){
  var tok = getTok();
  if(!tok){ showLogin(); return; }
  // проверим, что contenteditable не «завис» в открытом состоянии
  if(CUR && CUR.el && CUR.el.__edDone) CUR.el.__edDone();
  closePanel();
  seedFromDom();   // сохраняем то, что реально видим на экране
  saveBtn.disabled = true;
  status('Сохраняем…');
  fetch('/api/data',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok},
    body:JSON.stringify({data:SITE,photos:PEND})})
  .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); })
  .then(function(res){
    if(res.s===200 && res.j.ok){
      Object.keys(PEND).forEach(function(k){ delete PEND[k]; });
      dirty = 0;
      status('Сохранено! Сайт обновлён для всех.', true);
      applyData(); bind();
    } else if(res.s===401){ clearTok(); showLogin(); status('Сессия истекла — войдите снова', false); }
    else if(res.s===503){ status('Хранилище не подключено — правки не сохраняются', false); }
    else status('Ошибка: '+(res.j.error||res.s), false);
  })
  .catch(function(){ status('Нет соединения с сервером', false); })
  .finally(function(){ saveBtn.disabled=false; });
}

/* ============================================================
   ВХОД
   ============================================================ */
var login;
function buildLogin(){
  login = el('<div id="ed-login"><div class="ed-card">'
    +'<div class="ed-ct">Панель владельца</div>'
    +'<div class="ed-cs">Вход — правьте сайт прямо здесь, как в Word. Гостям панель не видна.</div>'
    +'<label>Логин<input id="edL" type="text" autocomplete="username"></label>'
    +'<label>Пароль<input id="edP" type="password" autocomplete="current-password"></label>'
    +'<div class="ed-err" id="edErr"></div>'
    +'<button class="ed-go" id="edGo">Войти</button>'
    +'</div></div>');
  document.body.appendChild(login);
  var err = login.querySelector('#edErr'), go = login.querySelector('#edGo');
  go.addEventListener('click', doLogin);
  login.querySelector('#edP').addEventListener('keydown', function(e){ if(e.key==='Enter') doLogin(); });
  function doLogin(){
    var l = login.querySelector('#edL').value.trim(), p = login.querySelector('#edP').value;
    if(!l || !p){ err.textContent = 'Введите логин и пароль'; return; }
    err.textContent = ''; go.disabled = true; go.textContent = 'Входим…';
    fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({login:l,password:p})})
    .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); })
    .then(function(res){
      if(res.s===200 && res.j.ok){ setTok(res.j.token,res.j.exp); login.classList.remove('open'); enter(); }
      else err.textContent = (res.j.error==='bad credentials') ? 'Неверный логин или пароль' : 'Ошибка входа ('+(res.j.error||res.s)+')';
    })
    .catch(function(){ err.textContent = 'Нет соединения с сервером'; })
    .finally(function(){ go.disabled=false; go.textContent='Войти'; });
  }
}
function showLogin(){
  if(!login) buildLogin();
  login.classList.add('open');
  setTimeout(function(){ var l=login.querySelector('#edL'); l && l.focus(); }, 60);
}

/* ============================================================
   ВКЛЮЧЕНИЕ / ВЫКЛЮЧЕНИЕ
   ============================================================ */
function enter(){
  EDIT = true;
  document.body.classList.add('ed-mode');
  document.body.classList.add('ed-shift');
  if(!bar) buildBar();
  bar.style.display = 'flex';
  if(!panel) buildPanel();
  renderLists();   // списки (услуги/цены/отзывы/галерея) рисуем из данных
  bind();
  refreshLeadsBadge();
  // подсказка
  var h = document.getElementById('ed-hint');
  if(!h){
    h = el('<div id="ed-hint"><span>Кликните по любому тексту или фото, чтобы изменить. <b>Ctrl+Enter</b> — применить, <b>Esc</b> — отмена.</span><button class="ed-hb">Понятно</button></div>');
    document.body.appendChild(h);
    h.querySelector('.ed-hb').addEventListener('click', function(){ h.classList.remove('open'); });
  }
  h.classList.add('open');
  status('Изменений пока нет. Кликайте по тексту и фото.', true);
  setTimeout(function(){ h.classList.remove('open'); }, 9000);
}
function exit(){ if(bar) bar.querySelector('#edOut').click(); }

/* ---------- 5 кликов по логотипу / ?admin ---------- */
var clicks = 0, timer = null;
function onLogoClick(){
  clicks++; clearTimeout(timer);
  timer = setTimeout(function(){ clicks = 0; }, 1200);
  if(clicks >= 5){ clicks = 0; (EDIT ? exit() : (getTok() ? enter() : showLogin())); }
}
document.addEventListener('click', function(e){
  if(e.target.closest('.logo')) onLogoClick();
});
if(new URLSearchParams(location.search).has('admin')){
  if(getTok()) enter(); else showLogin();
}

window.__edOpen = enter;
window.__edClose = exit;
window.__edOpenPanel = showLogin;
})();
