/* Still Clock — original transit server connection adapted to the latest UI.
   No API key or access code is stored in this file.
   Existing device-specific setup is preserved with stillTransitCode. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const previewMode=new URLSearchParams(location.search).has('preview');
const API='https://still-clock-transit-seoah.seoah2222.chatgpt.site';
const KEY='stillTransitCode';
let transitCode='', busBusy=false, lastRequestAt=null;
const seoulHour = new Intl.DateTimeFormat('en-GB', {
 timeZone: 'Asia/Seoul', hour: '2-digit', hourCycle: 'h23'
});
function busRefreshInterval(now=Date.now()){
 const hour=Number(seoulHour.format(new Date(now)));
 return hour>=7&&hour<9?30000:7200000;
}
function refreshBusIfDue(){
 if(previewMode||document.hidden||document.querySelector('main')?.dataset.hideBus==='true')return;
 if(!transitCode||busBusy)return;
 const now=Date.now();
 if(lastRequestAt===null||now-lastRequestAt>=busRefreshInterval(now))loadBus();
}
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
 if(previewMode){const u=new URL(location.href);u.searchParams.delete('preview');location.href=u.href;return}
 loadBus();
}

$('busKey').onclick=chooseCode;
$('busRefresh').onclick=loadBus;
$('busRefreshMain').onclick=loadBus;
function setRefreshBusy(busy){
 for(const id of ['busRefreshMain','busRefresh']){
  const button=$(id);
  if(!button)continue;
  button.disabled=busy;
  button.setAttribute('aria-busy',String(busy));
 }
}
async function request(kind,signal){
 const r=await fetch(API+'/api/transit/'+kind,{method:'POST',headers:{'Content-Type':'application/json','X-Still-Clock-Code':transitCode},body:'{}',signal,cache:'no-store',credentials:'omit'});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(j.message||'서버 응답 '+r.status);
 return j
}
const busCountdown={};
function busSeconds(msg){const m=String(msg||'').match(/^(?:(\d+)분\s*)?(?:(\d+)초)?/);return m&&(m[1]!==undefined||m[2]!==undefined)?Number(m[1]||0)*60+Number(m[2]||0):null}
function busLabel(msg,elapsed){const sec=busSeconds(msg);if(sec===null)return msg||'—';const n=Math.max(0,sec-elapsed);return n===0?'도착 예정':Math.floor(n/60)+'분 '+String(n%60).padStart(2,'0')+'초'}
function busStops(msg, fallback){const m=String(msg||'').match(/(\d+)\s*(?:번째|정류장)\s*전/);const n=m?m[1]:fallback;return n!==undefined&&n!==null&&/^\d+$/.test(String(n))?String(n)+'번째 전':''}
function busWithStops(msg,elapsed,stops){const label=busLabel(msg,elapsed), pos=busStops(msg,stops);return pos&&busSeconds(msg)!==null?label+' · '+pos:label}
function setArrival(el,msg,elapsed,stops){
 const label=busLabel(msg,elapsed),pos=busStops(msg,stops);
 el.replaceChildren();const time=document.createElement('span');time.textContent=label;el.append(time);
 if(pos&&busSeconds(msg)!==null){const detail=document.createElement('span');detail.className='stop-count';detail.textContent='∙ '+pos.replace('번째','개');el.append(detail)}
}
function renderBusCountdown(){
 if(Object.values(busCountdown).some(a=>Date.now()-a.at>=300000)){
  clearBusData();
  if($('busStatus').dataset.state==='ok')setBusStatus('stale','도착정보 만료 · 새로고침');
  return;
 }
 for(const n of ['5524','643']){const a=busCountdown[n];if(!a)continue;const elapsed=Math.max(0,Math.floor((Date.now()-a.at)/1000));const el=$('bus'+n);setArrival(el,a.first,elapsed,a.firstStops);setArrival($('next'+n),a.next,elapsed,a.nextStops);const sec=busSeconds(a.first);el.classList.toggle('soon',sec!==null?sec-elapsed<=180:/곧 도착|잠시 후/.test(a.first||''))}}
setInterval(renderBusCountdown,1000);
function setBusStatus(state,message){const el=$('busStatus');el.dataset.state=state;el.textContent=message}
function clearBusData(){for(const n of ['5524','643']){delete busCountdown[n];$('bus'+n).textContent='—';$('bus'+n).classList.remove('soon');$('next'+n).textContent='—'}}
async function loadBus(){
 if(previewMode){for(const n of ['5524','643']){setArrival($('bus'+n),'3분 24초',0,3);setArrival($('next'+n),'14분',0,10);$('next'+n).firstChild.textContent='14분'}setBusStatus('preview','시안용 예시');return}
 if(busBusy)return;
 if(!transitCode){clearBusData();setBusStatus('missing','설정에서 교통 접속코드 입력');return}
 busBusy=true;lastRequestAt=Date.now();setRefreshBusy(true);
 if(!Object.keys(busCountdown).length)setBusStatus('loading','버스 도착 정보 불러오는 중');
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
 try{
  const j=await request('bus',abort.signal);
  if(String(j.msgHeader?.headerCd)!=='0')throw Error(j.msgHeader?.headerMsg||'공식 API 응답 오류');
  let rows=j.msgBody?.itemList||[];
  if(!Array.isArray(rows))rows=[rows];
  const now=Date.now();
  const rawTime=Number(j.updatedAt)||Date.parse(j.updatedAt);
  const at=Number.isFinite(rawTime)&&rawTime>0?Math.min(now,rawTime):now;
  if(now-at>300000)throw Error('서버 도착정보 갱신 지연');
  for(const n of ['5524','643']){
   const a=rows.find(v=>String(v.rtNm||'').trim()===n);
   busCountdown[n]={first:a?.arrmsg1||'정보 없음',next:a?.arrmsg2||'—',at:at};
  }
  renderBusCountdown();
  setBusStatus('ok','갱신 '+new Date(at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));
 }catch(e){
  clearBusData();
  let reason=e?.name==='AbortError'?'응답 시간 초과':e instanceof TypeError?'네트워크 또는 CORS 연결 실패':String(e?.message||'API 응답 오류').replace(/[<>]/g,'').slice(0,90);
  setBusStatus('error','버스 연결 실패 · '+reason);
 }finally{clearTimeout(timer);busBusy=false;setRefreshBusy(false)}
}
// Re-evaluate the local Seoul time every second so the 07:00/09:00
// transition changes the interval without restarting the page.
setInterval(refreshBusIfDue,1000);
window.loadBus=loadBus;
window.refreshBusIfDue=refreshBusIfDue;
window.initializeBus=()=>{
 if(previewMode||!transitCode)loadBus();
 else refreshBusIfDue();
};
})();
