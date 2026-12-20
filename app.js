import {sharing} from './pair.js'
import {rank,loadRatings} from './ai.js'
import {places} from './places.js'
import {plan,edit} from './plan.js'
import {records,journal,record} from './journal.js'
import {validate} from './backup.js'
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav'),dialog=$('dialog')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const uid=()=>crypto.randomUUID(), day=86400000
const local=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const dates=t=>Array.from({length:1+(Date.parse(t.end)-Date.parse(t.start))/day},(_,i)=>new Date(Date.parse(t.start)+day*i).toISOString().slice(0,10))
let timer,db,trips=[],trip,tab=0,revision=0,busy=false
function toast(s){
 const el=$('#toast');(dialog.open?dialog:document.body).append(el)
 el.textContent=s;clearTimeout(timer);timer=setTimeout(()=>el.textContent='',3500)
}
function close(){dialog.close();$('#body').replaceChildren()}
$('#close').onclick=close
function modal(title,html){
 $('#title').textContent=title
 const body=$('#body');body.innerHTML=html
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 return body
}
function load(id){
 return new Promise((resolve,reject)=>{
 const q=db.transaction('data').objectStore('data').get('state')
 q.onerror=()=>reject(q.error)
 q.onsuccess=()=>{
 trips=q.result?.trips||[];revision=q.result?.revision||0
 trip=trips.find(t=>t.id===id)
 render();resolve()
 }
 })
}
async function save(remote=false){
 if(busy)throw Error('저장 중입니다.')
 busy=true;document.body.inert=true
 try{
 await new Promise((resolve,reject)=>{
 const tx=db.transaction('data','readwrite'),store=tx.objectStore('data'),q=store.get('state')
 tx.oncomplete=resolve
 tx.onabort=()=>reject(Error(tx.error?'저장 공간과 브라우저 권한을 확인해 주세요.':'다른 창에서 변경했어요. 최신 내용을 확인한 뒤 다시 시도해 주세요.'))
 q.onsuccess=()=>{
 if((q.result?.revision||0)!==revision)return tx.abort()
 store.put({revision:revision+1,trips},'state')
 }
 })
 revision++;close();render();if(!remote)pair.changed()
 }catch(e){close();await load(trip?.id);throw e}
 finally{busy=false;document.body.inert=false}
}
const commit=()=>save().catch(e=>toast(e.message))
const map=x=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.address||trip.city+' '+x.title)
function api(){return {modal,close,toast,save,esc,uid,map,dates:dates(trip),today:local(),place,record:x=>record(trip,api(),x)}}
function place(x){
 const body=modal('장소 상세',`<h2>${esc(x.title)}</h2><p>${x.date} · ${x.time} · ${x.locked?'🔒 확정':'제안'}</p>
 <p>${esc(x.address||trip.city)}</p><p>${esc(x.move)}</p><p style="white-space:pre-wrap">${esc(x.memo)}</p>
 <div class="row"><a class="link" target="_blank" rel="noreferrer" href="${esc(map(x))}">구글 지도 열기</a>${x.address?'<button id="copy">주소 복사</button>':''}</div>
 <button class="primary" id="visit">기록 남기기</button><button id="edit">${x.locked?'잠금 해제':'일정 수정'}</button>
 <div class="scroll"></div>`)
 if($('#copy'))$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(x.address);toast('주소를 복사했어요.')}catch{prompt('주소 복사',x.address)}}
 $('#visit').onclick=()=>record(trip,api(),x)
 $('#edit').onclick=()=>edit(trip,api(),x)
 for(const y of trip.items.filter(y=>y.date===x.date&&y!==x&&!y.skipped)){
 const b=document.createElement('button');b.textContent=y.time+' '+y.title;b.onclick=()=>place(y);body.querySelector('.scroll').append(b)
 }
}
function cover(kicker,title,sub){
 return `<section class="hero"><svg viewBox="0 0 220 180" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><circle cx="163" cy="61" r="29" fill="#ffca88"/><path fill="#69afa1" d="M0 180L126 84L170 119L220 75V180Z"/><path fill="#368e82" d="M0 180L85 122L130 151L220 99V180Z"/><path fill="#195d58" d="M0 180Q160 123 220 149V180Z"/></svg><small>${esc(kicker)}</small><h1>${esc(title)}</h1><p>${esc(sub)}</p></section>`
}
function destination(formNode){
 const section=formNode.querySelector('[data-chooser]')
 section.hidden=false
 function draw(){
   const region=section.querySelector('[data-region]').value
   const theme=section.querySelector('[data-theme]').value
   const ranked=rank(places.filter(p=>region==='전체'||p.region===region),loadRatings(),theme)
   const box=section.querySelector('[data-results]')
   box.innerHTML=ranked.slice(0,3).map((p,i)=>`<article class="card stack"><h3>${p.city}</h3><small>${p.tags.join(' · ')} · ${p.title}</small><p>${p.memo}</p><div class="row"><a href="${esc(p.source)}" target="_blank" rel="noreferrer">관광 정보</a><button type="button" data-pick="${i}">이 도시 선택</button></div></article>`).join('')
   box.querySelectorAll('button').forEach(b=>b.onclick=()=>{formNode.elements.city.value=ranked[Number(b.dataset.pick)].city;section.hidden=true;formNode.elements.city.focus()})
 }
 section.onchange=draw;draw()
}
function list(){
 main.innerHTML=cover('TRAVEL JOURNAL','내 여행','계획부터 여행기까지 한곳에')+`<button class="primary" id="new">＋ 새 여행 만들기</button><button id="discover">어디로 갈까? 여행지 추천</button>`+
 trips.map((t,i)=>`<button class="card trip" data-trip="${i}"><h2>${esc(t.name)}</h2>${esc(t.city)} · ${t.people}명<br><small>${t.start} — ${t.end}　 일정 ${t.items.length} · 기록 ${t.records.length}</small></button>`).join('')+
 `<p class="muted">이 브라우저에만 저장됩니다. 기기를 옮기거나 사이트 데이터를 지우기 전에 여행별로 백업해 주세요.</p><label>백업에서 여행 추가<input type="file" accept=".json" id="import"></label>`
 $('#new').onclick=()=>form();$('#discover').onclick=()=>form(null,true)
 main.querySelectorAll('[data-trip]').forEach(b=>b.onclick=()=>{trip=trips[b.dataset.trip];go(0)})
 $('#import').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
 if(file.size>100000000&&!confirm('큰 백업 파일입니다. 기기 메모리가 부족하면 복원에 실패할 수 있어요. 계속할까요?'))return
 const t=validate(JSON.parse(await file.text()))
 if(!confirm(t.name+' 여행을 새 사본으로 추가할까요?'))return
 t.id=uid();trips.unshift(t);trip=t;tab=1;await save()
 }catch(err){toast(err instanceof SyntaxError?'JSON 파일을 확인해 주세요.':err.message)}
 finally{e.target.value=''}
 }
}
function form(t,discover=false){
 const body=modal(t?'여행 정보 수정':'새 여행 만들기',`<form>
 <button type="button" data-find>목적지 미정 · 도시 추천받기</button><section hidden data-chooser class="stack"><h3>어떤 여행을 하고 싶으세요?</h3><label>여행 지역<select data-region><option>전체</option><option>국내</option><option>일본</option></select></label><label>관심사<select data-theme><option>전체</option><option>역사</option><option>자연</option><option>전망</option></select></label><div class="stack" data-results></div></section>
 <label>도시<input name="city" required maxlength="80" placeholder="예) 가고시마" value="${esc(t?.city)}"></label>
 <label>여행명<input name="name" maxlength="80" placeholder="비우면 도시명으로 만들어요" value="${esc(t?.name)}"></label>
 <label>시작일<input type="date" name="start" required value="${t?.start||local()}"></label>
 <label>종료일<input type="date" name="end" required value="${t?.end||local()}"></label>
 <label>인원<input type="number" name="people" min="1" max="99" required value="${t?.people||2}"></label>
 <button class="primary">${t?'수정 완료':'여행 만들기'}</button></form>`)
 const f=body.querySelector('form')
 f.querySelector('[data-find]').onclick=()=>destination(f);if(discover)destination(f)
 f.elements.start.onchange=()=>{if(f.elements.end.value<f.elements.start.value)f.elements.end.value=f.elements.start.value}
 f.onsubmit=e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(f));data.people=Number(data.people);data.city=data.city.trim()
 if(!data.city)return toast('도시를 입력해 주세요.')
 data.name=data.name.trim()||(data.city+' 여행').slice(0,80)
 const diff=Date.parse(data.end)-Date.parse(data.start)
 if(!(diff>=0&&diff<=365*day)||data.start.length!==10||data.end.length!==10)return toast('여행 기간을 1~366일로 지정해 주세요.')
 if(t){
 if([...t.items,...t.records].some(x=>x.date<data.start||x.date>data.end))return toast('기간 밖에 일정 또는 기록이 남아 있어요.')
 Object.assign(t,data)
 }else{
 trip={...data,id:uid(),items:[],records:[],candidates:[],notes:''}
 trips.unshift(trip);tab=1
 }
 commit()
 }
}
function today(root,t,a){
 const before=a.today<t.start,after=a.today>t.end,d=before?t.start:after?t.end:a.today
 const now=new Date().toTimeString().slice(0,5)
 const rows=t.items.filter(x=>x.date===d&&!x.skipped).sort((x,y)=>x.time.localeCompare(y.time))
 const visited=x=>t.records.some(r=>r.itemId===x.id)
 const next=rows.find(x=>!after&&!visited(x)&&(before||x.time>=now))
 const delta=x=>Number(x.slice(0,2))*60+Number(x.slice(3))
 const wait=next?delta(next.time)-delta(now):0
 root.innerHTML=cover(before?'D−'+((Date.parse(d)-Date.parse(a.today))/day):after?'여행 완료':(a.dates.indexOf(d)+1)+'일차',t.name,t.city+' · '+t.start+' — '+t.end)+
 `<div class="row spread"><h2>${before?'첫날 미리보기':after?'마지막 날': '오늘의 일정'}</h2><button id="quick">＋ 기록</button></div>`+
 (rows.length?[...new Set([next,...rows])].filter(Boolean).map(x=>`<article class="card stack ${x===next?'focus':visited(x)||after||(!before&&x.time<now)?'past':''}">
 <div class="row spread"><strong>${x===next?'다음 일정 · ':''}${x.time}${x===next&&!before?' · '+(wait?wait+'분 후':'지금'):''}</strong><span class="chip">${visited(x)?'방문 완료':x.locked?'🔒 확정':'제안'}</span></div>
 <h3>${esc(x.title)}</h3>${x.move?'<p>'+esc(x.move)+'</p>':''}
 <div class="row"><button data-place="${x.id}">상세</button><a class="link" href="${esc(map(x))}" target="_blank" rel="noreferrer">지도 열기</a><button class="primary" data-record="${x.id}">기록 남기기</button></div></article>`).join(''):'<div class="card stack">이날은 아직 일정이 없어요.<button id="toPlan">계획 열기</button></div>')
 $('#quick').onclick=()=>a.record()
 if($('#toPlan'))$('#toPlan').onclick=()=>go(1)
 root.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>place(rows.find(x=>x.id===b.dataset.place)))
 root.querySelectorAll('[data-record]').forEach(b=>b.onclick=()=>a.record(rows.find(x=>x.id===b.dataset.record)))
}
function go(i){tab=i;close();render();window.scrollTo(0,0)}
function render(){
 nav.hidden=!trip
 $('#settings').textContent=trip?'여행 관리':'백업 안내'
 if(!trip)return list()
 nav.innerHTML=['오늘','계획','기록','여행기'].map((s,i)=>`<button class="${tab===i?'active':''}" aria-current="${tab===i?'page':'false'}"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${['M3 11L12 3L21 11V21H15V14H9V21H3Z','M3 6H21V21H3ZM7 3V8M17 3V8M3 11H21M8 16H12','M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21'][i]}"/></svg>${s}</button>`).join('')
 Array.from(nav.children).forEach((b,i)=>b.onclick=()=>go(i))
 main.innerHTML='<div class="stack"></div>'
 if(tab)main.insertAdjacentHTML('afterbegin','<div class="muted">'+esc(trip.name)+' · '+trip.start+' — '+trip.end+'</div>')
 ;[today,plan,records,journal][tab](main.lastChild,trip,api())
}
$('#home').onclick=()=>{trip=null;go(0)}
$('#settings').onclick=()=>{
 if(!trip)return modal('백업 안내','<p>여행을 연 뒤 여행 관리에서 백업 파일을 저장하세요. 사진과 메모가 포함된 파일이므로 안전하게 보관하세요. 가져오면 독립된 사본이 생기며 서로 동기화되지 않습니다.</p>')
 modal('여행 관리','<button id="all">내 여행 목록</button><button id="change">여행 정보 수정</button><p class="muted">사진과 메모가 포함된 개인 파일입니다. 안전한 곳에 보관하세요.</p><button id="export">백업 파일 저장</button><button class="danger" id="delete">여행 삭제</button>')
 $('#all').onclick=$('#home').onclick
 $('#change').onclick=()=>form(trip)
 $('#export').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(trip)],{type:'application/json'}));a.download=trip.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 $('#delete').onclick=()=>{if(confirm(trip.name+'의 잠긴 일정과 모든 기록까지 영구 삭제할까요?')){trips=trips.filter(x=>x!==trip);trip=null;commit()}}
}
const pair=sharing({button:$('#pair'),modal,close,toast,esc,current:()=>trip,find:id=>trips.find(t=>t.id===id),blocked:()=>busy||dialog.open&&!$('#cancelPair'),apply:async(value,copy)=>{
 const i=trips.findIndex(t=>t.id===value.id)
 if(copy&&i>=0){const old=structuredClone(trips[i]);old.id=uid();old.name=old.name.slice(0,68)+' (연결 전 사본)';trips.push(old)}
 if(i<0)trips.unshift(value);else trips[i]=value
 if(!trip||trip.id===value.id||i<0)trip=value
 await save(true)
}})
const open=indexedDB.open('travel-assistant-v1:'+new URL('./',location.href).pathname,1)
open.onupgradeneeded=()=>open.result.createObjectStore('data')
open.onsuccess=()=>{db=open.result;load().catch(()=>open.onerror())}
open.onerror=()=>main.textContent='기기 저장소를 열 수 없어요. 브라우저의 사이트 데이터 권한을 확인해 주세요.'
setInterval(()=>{if(trip&&!tab&&!dialog.open&&!busy)render()},60000)
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('오프라인 설치에 실패했어요.'))
