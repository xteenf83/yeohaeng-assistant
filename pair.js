import {merge,equal} from './merge.js'
import {validate} from './backup.js'
const clone=structuredClone
const delay=ms=>new Promise(r=>setTimeout(r,ms))
const limit=40*1024*1024
const pack=d=>btoa(JSON.stringify({type:d.type,sdp:d.sdp}))
function read(text,type){
 if(text.length>32000)throw Error('코드가 너무 깁니다.')
 let s
 try{s=JSON.parse(atob(text.trim()))}catch{}
 if(s?.type!==type||typeof s.sdp!=='string'||!s.sdp.startsWith('v=0')||/m=(audio|video)/.test(s.sdp))throw Error(type==='offer'?'초대 코드를 확인하세요.':'답장 코드를 확인하세요.')
 return {type,sdp:s.sdp}
}
export function sharing(env){
 const {modal,toast,close,button}=env
 let session
 function label(){
   button.textContent=session?.ready?'● 연결됨':session?'연결 중':'함께 쓰기'
   button.classList.toggle('primary',!!session?.ready)
 }
 function stop(msg){
   const s=session;session=null
   if(s){clearTimeout(s.timer);s.pc.close()}
   label();if(msg)toast(msg)
 }
 function show(){
   if(session?.ready){
     const box=modal('함께 쓰는 중','<p>이 여행의 일정, 원문, 사진과 기록을 두 기기에 저장합니다. 앱을 닫으면 연결이 끝납니다.</p><p id="pairState"></p><button id="endPair" class="danger">연결 종료</button>')
     box.querySelector('#pairState').textContent=session.sent>session.ack||session.sending?'변경 사항 전송 중':'연결됨 · 두 기기에서 같은 여행을 열어 두세요.'
     box.querySelector('button').onclick=()=>{stop();close()}
     return
   }
   if(session)return panel(session)
   const t=env.current()
   const box=modal('둘이 함께 쓰기',`<p>두 기기에서 앱을 열고 초대 코드와 답장 코드를 서로 한 번씩 복사해 보내세요. 같은 Wi-Fi에서 가장 잘 연결됩니다.</p>
   <div class="card stack"><b>1 · 여행을 가진 사람</b><p>${t?env.esc(t.name):'목록에서 여행을 먼저 여세요.'}</p><button id="invite" class="primary" ${t?'':'disabled'}>초대 코드 만들기</button></div>
   <div class="card stack"><b>2 · 초대를 받은 사람</b><label>초대 코드<textarea id="offer" maxlength="32000"></textarea></label><button id="join">답장 코드 만들기</button></div>
   <small>연결하면 선택한 여행 전체와 사진, 메모를 서로 편집할 수 있습니다. 코드는 두 사람만 볼 수 있게 보내세요. 연결을 위해 Google STUN 서버와 상대 기기에 IP 주소가 전달될 수 있습니다. 여행 내용은 기기 간 암호화해 전송합니다.</small>`)
   box.querySelector('#invite').onclick=()=>start(t)
   box.querySelector('#join').onclick=()=>start(null,box.querySelector('#offer').value)
 }
 function panel(s){
   const box=modal(s.host?'초대 보내기':'답장 보내기',`<p>${s.host?'상대가 함께 쓰기에서 초대 코드를 입력하면 답장 코드를 받아 아래에 넣으세요.':'초대한 사람에게 답장 코드를 보내고 이 화면을 열어 두세요.'}</p>
   <label>${s.host?'초대':'답장'} 코드<textarea readonly id="code" rows="2"></textarea></label><button id="copyPair" disabled>코드 복사</button>
   ${s.host?'<label>답장 코드<textarea id="answer" maxlength="32000"></textarea></label><button id="connect" class="primary">여행 공유 시작</button>':''}
   <small id="progress" role="status"></small><button id="cancelPair">취소</button>`)
   const field=box.querySelector('#code'),copy=box.querySelector('#copyPair')
   field.value=s.code||'';copy.disabled=!s.code
   box.querySelector('#progress').textContent=s.progress||'연결 정보를 만드는 중…'
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent='복사 완료'}catch{field.select();copy.textContent='선택한 코드를 복사하세요'}}
   box.querySelector('#cancelPair').onclick=()=>{stop();close()}
   if(s.host){
     const btn=box.querySelector('#connect')
     btn.disabled=!s.code||!!s.pc.remoteDescription
     btn.onclick=async()=>{
       try{
         if(env.current()?.id!==s.id)throw Error('초대한 여행을 다시 여세요.')
         btn.disabled=true
         await s.pc.setRemoteDescription(read(box.querySelector('#answer').value,'answer'))
         s.progress='연결 중…';box.querySelector('#progress').textContent=s.progress
       }catch(e){btn.disabled=false;toast(e.message)}
     }
   }
 }
 async function start(t,code){
   let s
   try{
     const offer=t?null:read(code,'offer')
     const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
     s=session={pc,id:t?.id,host:!!t,sent:0,ack:0,tx:Promise.resolve(),rx:Promise.resolve(),sending:0}
     label();panel(s)
     s.timer=setTimeout(()=>{if(session===s&&!s.ready)fail(s,'연결 시간이 지났습니다. 새 코드로 다시 시도하세요.')},300000)
     pc.onconnectionstatechange=()=>{
       if(pc.connectionState==='failed')fail(s,'연결 실패 · 같은 Wi-Fi에서 새 코드로 다시 시도하세요.')
       if(pc.connectionState==='disconnected')setTimeout(()=>{if(pc.connectionState==='disconnected')fail(s,'연결이 끊겼어요. 다시 초대해 주세요.')},12000)
     }
     if(t){bind(s,pc.createDataChannel('travel'));await pc.setLocalDescription(await pc.createOffer())}
     else{
       pc.ondatachannel=e=>bind(s,e.channel)
       await pc.setRemoteDescription(offer)
       await pc.setLocalDescription(await pc.createAnswer())
     }
     for(let i=0;i<60&&pc.iceGatheringState!=='complete'&&session===s;i++)await delay(100)
     if(session!==s)return
     s.code=pack(pc.localDescription);s.progress='5분 안에 연결하세요. 새로고침하면 코드가 만료됩니다.'
     if(document.querySelector('dialog[open] #code'))panel(s)
   }catch(e){if(s)fail(s,'코드를 만들 수 없어요. 브라우저와 연결을 확인하세요.');else toast(e.message)}
 }
 function fail(s,msg){
   if(session!==s)return
   if(document.querySelector('dialog[open] #cancelPair'))close()
   stop(msg)
 }
 function send(s,msg){
   const bytes=new TextEncoder().encode(JSON.stringify(msg))
   if(bytes.length>limit||s.sending>=12)return fail(s,'전송량이 너무 많습니다. 저장된 여행을 백업해 주세요.')
   s.sending++
   s.tx=s.tx.then(async()=>{
     for(let i=0;i<bytes.length;i+=12000){
       while(s.dc.bufferedAmount>256000&&session===s)await delay(30)
       if(session!==s)return
       s.dc.send(bytes.subarray(i,i+12000))
     }
     s.dc.send('end');s.sending--
   }).catch(()=>fail(s,'전송이 중단됐어요. 다시 연결해 주세요.'))
 }
 function bind(s,dc){
   if(session!==s||s.dc){dc.close();return}
   s.dc=dc;dc.binaryType='arraybuffer'
   dc.onclose=dc.onerror=()=>fail(s,'공유 연결이 끝났습니다. 이 기기의 내용은 유지됩니다.')
   dc.onopen=()=>{
     if(session!==s)return
     if(document.querySelector('dialog[open] #cancelPair'))close()
     if(s.host){
       if(env.current()?.id!==s.id)return fail(s,'여행이 바뀌어 연결을 종료했어요.')
       s.ready=true;label();send(s,{value:env.current(),ack:0});toast('여행 공유를 시작했어요.')
     }
   }
   let parts=[],size=0,pending=0
   dc.onmessage=({data})=>{
     if(session!==s)return
     if(data instanceof ArrayBuffer&&(size+=data.byteLength)<=limit&&parts.length<5000){parts.push(data);return}
     if(data!=='end'||++pending>12)return fail(s,'잘못된 전송을 차단했어요.')
     const blob=new Blob(parts);parts=[];size=0
     s.rx=s.rx.then(async()=>{
       const msg=JSON.parse(await blob.text())
       while(session===s&&env.blocked())await delay(150)
       if(session!==s)return
       await receive(s,msg);pending--
     }).catch(()=>fail(s,'동기화에 실패했습니다. 저장 공간과 여행 데이터를 확인하세요.'))
   }
 }
 async function receive(s,msg){
   const value=validate(msg.value)
   if(s.id&&s.id!==value.id)throw Error()
   const current=env.find(value.id)
   if(s.host){
     if(!current||msg.seq!==s.ack+1)throw Error()
     const result=merge(msg.base,current,value)
     if(!equal(current,result.value))await env.apply(result.value,false)
     s.ack=msg.seq
     send(s,{value:result.value,ack:s.ack,conflict:result.conflict})
     if(result.conflict)toast('동시 편집이 겹쳐 초대한 기기의 내용을 유지했어요.')
   }else{
     if(!Number.isSafeInteger(msg.ack)||msg.ack<s.ack||msg.ack>s.sent)throw Error()
     s.ack=msg.ack
     s.conflict ||= msg.conflict
     if(s.ack<s.sent)return
     const copy=current&&!equal(current,value)&&(!s.ready||s.conflict)
     s.id=value.id
     await env.apply(value,copy)
     s.base=clone(value)
     if(copy)toast('이전 내용은 내 여행에 사본으로 보관했어요.')
     else if(!s.ready)toast('공유 여행을 받았어요.')
     s.ready=true;s.conflict=false;label()
   }
 }
 function changed(){
   const s=session
   if(!s?.ready)return
   const value=env.find(s.id)
   if(!value)return stop('이 기기에서만 삭제하고 연결을 종료했습니다.')
   if(s.host)send(s,{value,ack:s.ack})
   else if(!equal(value,s.base)){
     send(s,{base:s.base,value,seq:++s.sent});s.base=clone(value)
   }
 }
 button.onclick=show;label()
 return {changed,stop,active:()=>!!session}
}
