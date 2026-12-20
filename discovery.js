// The index contains TF-IDF document profiles derived from dated guide snapshots.
import {modelReady} from './ai.js'
const themes=['미식','밤문화','자연·산책','해변','역사','예술','쇼핑','가족','휴양','골프','액티비티','전망','건축','공연']
const words=[/음식|먹거리|미식|맛집|현지식|요리|시장/,/밤문화|술|야시장|저녁|맥주|와인/,/자연|숲|산책|산행|트레킹/,/바다|해변|수영|스노클/,/역사|궁궐|유적|사찰/,/예술|미술|전시/,/쇼핑|시장|상점/,/가족|아이|어린이/,/휴양|온천|휴식|스파/,/골프/,/활동|자전거|스키|등산/,/야경|전망|일몰/,/건축|성당/,/공연|음악|축제/]
let catalog
const load=()=>catalog||=(Promise.all(['world.json','levels.json'].map(async path=>{
 const response=await fetch(new URL(path,import.meta.url));if(!response.ok)throw Error('세계 여행 자료를 불러오지 못했어요.');return response.json()
})).then(([world,levels])=>({...world,levels})).catch(e=>{catalog=null;throw e}))
const regions=new Intl.DisplayNames(['ko'],{type:'region'})
const country=c=>regions.of(c)||c
const norm=s=>String(s).trim().toLowerCase().replace(/(특별자치시|특별시|광역시|특별자치도|시)$/,'').replace(/\s+/g,'')
const fmt=n=>Math.round(n).toLocaleString('ko-KR')
const rad=n=>n*Math.PI/180
function km(a,b){
 const h=Math.sin(rad(b.x-a.x)/2)**2+Math.cos(rad(a.x))*Math.cos(rad(b.x))*Math.sin(rad(b.y-a.y)/2)**2
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}
function lookup(rows,input){
 const q=norm(input)
 if(["무주","무주읍","무주군","muju"].includes(q))return {n:"무주",e:"Muju",c:"KR",x:36.00722,y:127.66139}
 return rows.filter(r=>[r.n,r.e,r.n+' · '+country(r.c)].some(n=>norm(n)===q)).sort((a,b)=>b.p-a.p)[0]
}
export function results(world,options){
 const {origin,back,budget,people,days,tags,scope,daily}=options
 const picks=[]
 for(const r of world.cities){
  if(!r.v||r===origin||scope==='국내'&&r.c!==origin.c||scope==='해외'&&r.c===origin.c)continue
  const outbound=km(origin,r),inbound=km(r,back)
  function leg(k,domestic){if(k<2)return [0,0];return domestic?[10000+95*k,0.5+k/115]:[110000+52*k,3+k/760]}
  const [fareA,hoursA]=leg(outbound,origin.c===r.c),[fareB,hoursB]=leg(inbound,r.c===back.c)
  const available=options.travelHours??days*9
  const hours=hoursA+hoursB,level=world.levels[r.c],base=daily*(level?.[1]??1)
  const estimated=(fareA+fareB+days*base)*people
  if(estimated>budget||hours>available)continue
  const weights=r.v.map((v,i)=>Math.log1p(v)*world.idf[i])
  const denominator=Math.hypot(...weights)||1
  const fit=tags.reduce((n,i)=>n+weights[i]/denominator,0)/Math.sqrt(tags.length||1)
  if(tags.length&&!fit)continue
  const evidence=tags.reduce((n,i)=>n+r.v[i],0)
  const score=fit*(0.35+0.65*evidence/(evidence+16))+0.11*Math.log1p(r.p)/18-0.16*hours/available-0.10*estimated/budget
  picks.push({r,score,hours,estimated,move:(fareA+fareB)*people,stay:days*base*people,level,match:tags.filter(i=>r.v[i])})
 }
 return picks.sort((a,b)=>b.score-a.score)
}
export const chooserHTML=`<section hidden data-chooser class="stack"><h3>어떤 여행을 원하세요?</h3>
 <p class="muted">위의 날짜와 인원을 기준으로, 두 이동 구간과 현지 체류비를 함께 비교해요.</p>
 <label>출발 도시<input data-origin maxlength="80" placeholder="예) 서울" value="서울" list="origin-options"></label>
 <label>돌아갈 도시<input data-back maxlength="80" placeholder="비우면 출발지로 복귀" list="origin-options"></label><datalist id="origin-options"></datalist>
 <div class="row"><label>첫날 출발 가능 시각<input type="time" data-leave value="09:00"></label><label>마지막 날 복귀 시각<input type="time" data-return-time value="21:00"></label></div>
 <label>일행 전체 예산 (원)<input data-budget type="number" min="1" max="100000000000" inputmode="numeric" placeholder="예) 1500000"></label>
 <label>검색 범위<select data-scope><option>전 세계</option><option>국내</option><option>해외</option></select></label>
 <fieldset><legend>하고 싶은 것 · 여러 개 선택</legend><div class="row">${themes.map((s,i)=>`<label class="chip"><input type="checkbox" style="width:auto" data-interest="${i}">${s}</label>`).join('')}</div></fieldset>
 <label>추가 취향과 일정 조건<textarea maxlength="600" data-wishes placeholder="예) 현지 음식과 밤에 갈 곳, 마지막 날 서울로 복귀"></textarea></label>
 <details><summary>예산 계산 가정</summary><label>한국 물가 기준 1인 1일 숙식·현지 활동비 (원)<input type="number" data-daily value="100000" min="1"></label><small>국가별 세계은행 GDP 구매력평가·환율로 보정합니다. 자료가 없으면 한국 기준값을 사용합니다. 편도 이동비는 국내 1만원＋직선거리 km당 95원, 국제 11만원＋km당 52원을 가정합니다. 예약 가격과 실제 노선은 별도 확인이 필요해요. <a href="./DATA-SOURCES.txt" target="_blank" rel="noreferrer">자료와 이용 조건</a></small></details>
 <button type="button" class="primary" data-search-city>조건으로 여행지 찾기</button><p role="status" data-status></p><div class="stack" data-results></div></section>`
export function destination(form,esc){
 const section=form.querySelector('[data-chooser]'),get=s=>section.querySelector(s)
 section.hidden=false
 if(section.dataset.initialized)return
 section.dataset.initialized="1"
 const status=get('[data-status]'),box=get('[data-results]'),button=get('[data-search-city]')
 let revision=0
 function reset(){revision++;box.replaceChildren();status.textContent='';button.disabled=false;form.dataset.brief=''}
 form.addEventListener('input',e=>{if(section.contains(e.target)||['start','end','people','city'].includes(e.target.name))reset()})
 for(const field of [get('[data-origin]'),get('[data-back]')]){
  field.oninput=async()=>{
   const q=norm(field.value);if(!q)return
   try{const world=await load();get('datalist').innerHTML=world.cities.filter(r=>norm(r.n).startsWith(q)||norm(r.e).startsWith(q)).sort((a,b)=>b.p-a.p).slice(0,12).map(r=>`<option value="${esc(r.n+' · '+country(r.c))}"></option>`).join('')}catch{}
  }
 }
 button.onclick=async()=>{
  reset();const current=revision;button.disabled=true;status.textContent='세계 도시와 여행 가이드를 비교하고 있어요…'
  try{
   const world=await load(),origin=lookup(world.cities,get('[data-origin]').value),back=get('[data-back]').value.trim()?lookup(world.cities,get('[data-back]').value):origin
   if(!origin||!back)throw Error('출발·귀환 도시를 목록에서 선택하세요. 작은 마을은 가까운 도시를 선택할 수 있어요.')
   const days=1+(Date.parse(form.elements.end.value)-Date.parse(form.elements.start.value))/86400000
   const people=Number(form.elements.people.value),budget=Number(get('[data-budget]').value),daily=Number(get('[data-daily]').value)
   if(!Number.isInteger(days)||days<1||days>366||!Number.isInteger(people)||people<1||people>99)throw Error('날짜와 인원을 확인해 주세요.')
   if(!(budget>=1&&budget<=1e11&&daily>=1&&daily<=1e9))throw Error('총예산과 하루 체류비 기준을 입력해 주세요.')
   const wishes=get('[data-wishes]').value.trim()
   const tags=themes.map((_,i)=>i).filter(i=>get('[data-interest="'+i+'"]').checked||words[i].test(wishes))
   if(!tags.length&&!wishes)throw Error('관심사를 선택하거나 취향을 입력해 주세요.')
   const scope=get('[data-scope]').value
   const leave=get('[data-leave]').value,arrive=get('[data-return-time]').value
   const hour=s=>Number(s.slice(0,2))+Number(s.slice(3))/60
   const travelHours=Math.min(days*9,(days-1)*24+hour(arrive)-hour(leave))
   if(!leave||!arrive||travelHours<=0)throw Error('출발 가능 시각과 복귀 시각을 확인하세요.')
   let ranked=results(world,{origin,back,budget,people,days,tags,scope,daily,travelHours})
   let used=false
   if(!tags.length&&!await modelReady())throw Error("자유 입력에서 관심사를 찾지 못했어요. 관심사를 하나 이상 선택해 주세요.")
   if(ranked.length>1&&await modelReady()){
    let session
    try{
     const signal=AbortSignal.timeout(12000)
     session=await globalThis.LanguageModel.create({signal})
     const shortlist=ranked.slice(0,40)
     const answer=await session.prompt('Rank up to 5 destination indexes for this traveler. Honor the dates, total KRW budget, travelers, origin, return city and wishes. Return a JSON array of integer indexes only. '+JSON.stringify({start:form.elements.start.value,end:form.elements.end.value,budget,people,origin:origin.e,returnCity:back.e,wishes,interests:tags.map(i=>themes[i]),choices:shortlist.map(({r,estimated,hours},i)=>[i,r.e,r.c,Math.round(estimated),Math.round(hours)])}),{signal})
     const indexes=JSON.parse(answer);if(Array.isArray(indexes)){const top=[...new Set(indexes.filter(i=>Number.isInteger(i)&&shortlist[i]))].map(i=>shortlist[i]);if(top.length){ranked=[...top,...ranked.filter(x=>!top.includes(x))];used=true}}
    }catch{}finally{session?.destroy()}
   }
   if(current!==revision||!section.isConnected)return
   const brief=`${origin.n} ${leave} 출발 → ${back.n} ${arrive} 복귀 · ${days}일 · ${people}명 총 ${fmt(budget)}원 · ${tags.map(i=>themes[i]).join(', ')} ${wishes}`.trim()
   status.textContent=ranked.length?`${ranked.length}개 도시가 비교 기준을 충족했어요. ${used?'기기 생성형 AI가 상위 후보를 비교했어요.':'여행 가이드에서 학습한 취향별 가중치와 이동·예산 가정을 적용했어요.'}${wishes&&!used?' 자유 입력에서는 인식된 관심사만 순위에 반영해요.':''}`:'이 조건과 계산 가정에 맞는 후보가 없어요. 기간·예산·체류비 기준을 조정해 보세요.'
   let count=0
   function more(){
    const chunk=ranked.slice(count,count+5);count+=chunk.length
    for(const p of chunk){
     const r=p.r,article=document.createElement('article');article.className='card stack'
     const links=[r.g&&['여행 가이드','https://en.wikivoyage.org/wiki/'+encodeURIComponent(r.g)],r.h&&['UNESCO 명소','https://whc.unesco.org/en/list/'+r.h[1]+'/']].filter(Boolean)
     article.innerHTML=`<h3>${esc(r.n)} · ${esc(country(r.c))}</h3><p>${esc(p.match.map(i=>themes[i]).join(' · ')||'이동·예산 조건')}${r.h?' · '+esc(r.h[0])+' ('+r.h[2]+'km)':''}</p><strong>일행 예상 ${fmt(p.estimated)}원</strong><small>이동 ${fmt(p.move)}원 + 체류 ${fmt(p.stay)}원 · 이동 약 ${p.hours.toFixed(1)}시간 · ${p.level?p.level[0]+'년 국가 물가 기준':'물가 자료 없음 · 한국 기준 가정'}</small><div class="row">${links.map(([n,url])=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${n}</a>`).join(' ')}</div><button type="button" data-pick>이 도시로 계획하기</button>`
     article.querySelector('button').onclick=()=>{form.elements.city.value=r.n;form.dataset.brief=brief;section.hidden=true;form.elements.city.focus()}
     box.append(article)
    }
    if(count<ranked.length){const next=document.createElement('button');next.type='button';next.textContent='다른 여행지 더 보기';next.onclick=()=>{next.remove();more()};box.append(next)}
   }
   more()
  }catch(e){if(current===revision)status.textContent=e.message}
  finally{if(current===revision)button.disabled=false}
 }
}
