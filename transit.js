/* Still Clock: transit connection and update checks.
   Keep this file and its script tag when changing the design.
   The API keys live on the existing server, never in this repository. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const API='https://still-clock-transit-seoah.seoah2222.chatgpt.site';
const KEY='stillTransitCode';
let transitCode='', busBusy=false, trainBusy=false;
try{
 transitCode=localStorage.getItem(KEY)||'';
 // A private setup link can supply the access code without placing it in the request URL.
 const params=new URLSearchParams(location.hash.slice(1));
 const incoming=params.get('transit');
 if(incoming&&/^[a-f0-9]{36}$/i.test(incoming)){
  transitCode=incoming.toLowerCase();
  localStorage.setItem(KEY,transitCode);
  params.delete('transit');
  history.replaceState(null,'',location.pathname+location.search+(params.toString()?'#'+params.toString():''));
 }
}catch{}
try{
 const u=new URL(location.href);
 if(u.searchParams.has('_stillRefresh')){u.searchParams.delete('_stillRefresh');history.replaceState(null,'',u.pathname+u.search+u.hash)}
}catch{}
function chooseCode(){
 const k=prompt('교통 접속코드를 입력하세요. 이 기기에만 저장됩니다.',transitCode);
 if(k===null)return;
 const v=k.trim().toLowerCase();
 if(v&&!/^[a-f0-9]{36}$/.test(v)){alert('접속코드 36자리를 확인해 주세요.');return}
 transitCode=v;
 try{if(v){localStorage.setItem(KEY,v);if(localStorage.getItem(KEY)!==v)throw Error('storage')}else localStorage.removeItem(KEY)}
 catch{alert('이 브라우저에서 설정 저장을 허용하지 않아 재실행 시 다시 입력할 수 있습니다.')}
 loadBus();loadTrain();
}
$('busKey').onclick=chooseCode;
$('busRefresh').onclick=loadBus;
$('trainRefresh').onclick=loadTrain;
async function request(kind,signal){
 const r=await fetch(API+'/api/transit/'+kind,{method:'POST',headers:{'Content-Type':'application/json','X-Still-Clock-Code':transitCode},body:'{}',signal,cache:'no-store',credentials:'omit'});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(j.message||'서버 응답 '+r.status);
 return j
}
function updated(j){return '갱신 '+new Date(j.updatedAt||Date.now()).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
const busCountdown={};
function busSeconds(msg){const m=String(msg||'').match(/^(?:(\d+)분\s*)?(?:(\d+)초)?/);return m&&(m[1]!==undefined||m[2]!==undefined)?Number(m[1]||0)*60+Number(m[2]||0):null}
function busLabel(msg,elapsed){const sec=busSeconds(msg);if(sec===null)return msg||'—';const n=Math.max(0,sec-elapsed);return n===0?'도착 예정':Math.floor(n/60)+'분 '+String(n%60).padStart(2,'0')+'초'}
function busStops(msg, fallback){const m=String(msg||'').match(/(\d+)\s*(?:번째|정류장)\s*전/);const n=m?m[1]:fallback;return n!==undefined&&n!==null&&/^\d+$/.test(String(n))?String(n)+'번째 전':''}
function busWithStops(msg,elapsed,stops){const label=busLabel(msg,elapsed), pos=busStops(msg,stops);return pos&&busSeconds(msg)!==null?label+' · '+pos:label}
function renderBusCountdown(){for(const n of ['5524','643']){const a=busCountdown[n];if(!a)continue;const elapsed=Math.max(0,Math.floor((Date.now()-a.at)/1000));const el=$('bus'+n);el.textContent=busWithStops(a.first,elapsed,a.firstStops);$('next'+n).textContent='('+busWithStops(a.next,elapsed,a.nextStops)+')';const sec=busSeconds(a.first);el.classList.toggle('soon',sec!==null?sec-elapsed<=180:/곧 도착|잠시 후/.test(a.first||''))}}
setInterval(renderBusCountdown,1000);

async function loadBus(){
 if(busBusy)return;
 if(!transitCode){$('busStatus').textContent='설정에서 교통 접속코드 입력';return}
 busBusy=true;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
 try{
  const j=await request('bus',abort.signal);
  if(String(j.msgHeader?.headerCd)!=='0')throw Error('공식 API 응답 오류');
  let rows=j.msgBody?.itemList||[];if(!Array.isArray(rows))rows=[rows];
  for(const n of ['5524','643']){
   const a=rows.find(v=>String(v.rtNm)===n);
   busCountdown[n]={first:a?.arrmsg1||'정보 없음',next:a?.arrmsg2||'—',firstStops:a?.sectOrd1,nextStops:a?.sectOrd2,at:Number(j.updatedAt)||Date.now()};
  }
  renderBusCountdown();$('busStatus').textContent=updated(j);
 }catch(e){for(const n of ['5524','643']){delete busCountdown[n];$('bus'+n).textContent='—';$('bus'+n).classList.remove('soon');$('next'+n).textContent='(—)'}$('busStatus').textContent='연결 실패 · '+(e.name==='AbortError'?'응답 지연':e.message||'서버 연결 확인')}
 finally{clearTimeout(timer);busBusy=false}
}
async function loadTrain(){
 if(trainBusy)return;
 if(!transitCode){$('trainStatus').textContent='설정에서 교통 접속코드 입력';return}
 trainBusy=true;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
 try{
  const j=await request('train',abort.signal);
  const rows=(j.realtimeArrivalList||[]).filter(a=>String(a.subwayId)==='1007'&&String(a.trainLineNm||'').includes('내방')).sort((a,b)=>Number(a.barvlDt)-Number(b.barvlDt));
  const label=a=>a?(a.arvlMsg2||'정보 없음'):'—';
  $('trainArrival').textContent=label(rows[0]);$('trainNext').textContent='다음 '+label(rows[1]);
  $('trainStatus').textContent=rows.length?updated(j):'해당 방향 열차 정보 없음';
 }catch(e){$('trainArrival').textContent='—';$('trainNext').textContent='다음 —';$('trainStatus').textContent='연결 실패 · '+(e.name==='AbortError'?'응답 지연':e.message||'서버 연결 확인')}
 finally{clearTimeout(timer);trainBusy=false}
}
function refresh(){loadBus();loadTrain()}
function editing(){return $('designEditor')?.classList.contains('open')||$('settings')?.classList.contains('open')}
function reloadLatest(){
 const u=new URL(location.href);u.searchParams.set('_stillRefresh',String(Date.now()));location.replace(u.href);
}
$('updateClock').onclick=reloadLatest;
let lastCheck=0,checking=false,cssText=null;
async function checkUpdate(){
 if(document.hidden||editing()||checking||Date.now()-lastCheck<30000)return;
 if(location.protocol!=='https:'&&location.protocol!=='http:')return;
 checking=true;lastCheck=Date.now();
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),10000);
 try{
  const u=new URL('./index.html',location.href);u.searchParams.set('_stillCheck',String(Date.now()));
  const r=await fetch(u.href,{cache:'no-store',signal:abort.signal});
  if(r.ok){
   const next=new DOMParser().parseFromString(await r.text(),'text/html').querySelector('meta[name="still-clock-version"]')?.content;
   const current=document.querySelector('meta[name="still-clock-version"]')?.content;
   if(next&&current&&next!==current&&!editing()){reloadLatest();return}
  }
  // Design-only edits can be applied without reloading or losing saved settings.
  const style=new URL('./style.css',location.href);style.searchParams.set('_stillCheck',String(Date.now()));
  const c=await fetch(style.href,{cache:'no-store',signal:abort.signal});
  if(c.ok){
   const content=await c.text();
   if(content!==cssText&&!editing()){
    let live=$('clockLiveStyles');
    if(!live){live=document.createElement('style');live.id='clockLiveStyles';document.head.append(live)}
    live.textContent=content;cssText=content;
    $('clockStyles').disabled=true;
    window.dispatchEvent(new Event('resize'));
   }
  }
 }catch{}finally{clearTimeout(timer);checking=false}
}
refresh();
setInterval(()=>{if(!document.hidden&&document.querySelector('.weather.active'))refresh()},90000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();checkUpdate()}});
window.addEventListener('pageshow',checkUpdate);
setInterval(checkUpdate,180000);
checkUpdate();
})();
