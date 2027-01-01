/* ai.js — 앱의 AI 호출은 모두 여기로. (travel-2.0/ai-adapter-design.md 3~6절)
   AI.call: 공통 호출(재시도 1번, 시간 제한, 호출 기록)
   AI.ask / AI.readImage / AI.search: 쓰임새별 이름
   AI.json: JSON 답을 받아 모양 검사, 틀리면 "JSON만 다시" 1번
   AI.logRule: 규칙으로 처리해 AI를 안 부른 경우 기록 */
(function(){
  const LOGKEY='kgs-trip-v5-ailog';
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  function log(e){try{const a=JSON.parse(localStorage.getItem(LOGKEY)||'[]');a.push(e);localStorage.setItem(LOGKEY,JSON.stringify(a.slice(-200)))}catch(_){}}
  const chars=p=>{try{return typeof p==='string'?p.length:JSON.stringify(p).length}catch(_){return 0}};
  function timeout(p,ms){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej({code:'timeout'}),ms))])}
  async function call(prompt,opts){
    opts=opts||{};const task=opts.task||'ask';
    const s=await PLATFORM.cap('sample');if(!s)throw {code:'none'};
    const o={modelTier:'default',...opts};delete o.task;
    let web=false;if(o.wantWeb){try{const l=await s.limits();web=!!(l&&l.webSearch)}catch(e){}if(web)o.webSearch=true}
    delete o.wantWeb;
    const t0=Date.now();let tries=0;
    for(;;){
      try{
        const r=await timeout(s(prompt,o),o.images?90000:45000);
        log({at:new Date().toISOString(),fn:'call',task,tier:o.modelTier,web,images:(o.images||[]).length,inChars:chars(prompt),outChars:chars(r&&r.text),ms:Date.now()-t0,ok:true,code:null,retries:tries,rule:false});
        return r;
      }catch(e){
        const code=(e&&e.code)||'error';
        if(tries<1&&(code==='rate_limited'||code==='timeout')){tries++;await sleep(3000);continue}
        log({at:new Date().toISOString(),fn:'call',task,tier:o.modelTier,web,images:(o.images||[]).length,inChars:chars(prompt),outChars:0,ms:Date.now()-t0,ok:false,code,retries:tries,rule:false});
        throw e;
      }
    }
  }
  function pick(t){const m=String(t||'').match(/\{[\s\S]*\}/);return JSON.parse(m?m[0]:'{}')}
  async function json(prompt,opts,check){
    /* 대화에 사진이 붙어 오면: 지난 대화를 한 글로 펴서 사진과 함께 보냄 */
    /* 사진은 그 사진을 보낸 요청(같은 문장)에만 붙임 — 다른 요청이 가져가지 못함 (4-eyes M8) */
    const RQ=window.__chatImgReq;
    if(RQ&&opts&&opts.task==='chat_edit'&&opts.rid&&opts.rid===RQ.rid){ /* 2R M8: 문장 비교가 아니라 요청 ID로만 */const im=RQ.imgs;window.__chatImgReq=null;
      const flat=Array.isArray(prompt)?prompt.map(m=>(m.role==='user'?'사용자: ':'비서: ')+m.content).join('\n\n'):String(prompt);
      return json(flat,{...opts,images:im,modelTier:'complex',task:'chat_photo'},check)}
    const r=await call(prompt,opts);let j,err=null;
    try{j=pick(r.text);err=check?check(j):null}catch(e){err='JSON이 아니에요'}
    if(!err)return {r,j};
    const msgs=(Array.isArray(prompt)?prompt:[{role:'user',content:String(prompt)}]).concat([{role:'assistant',content:String(r.text||'').slice(0,4000)},{role:'user',content:'방금 답을 정해진 JSON 하나로만 다시 보내 주세요. 다른 글은 쓰지 마세요. 고칠 점: '+err}]);
    try{const r2=await call(msgs,{...opts,task:(opts&&opts.task||'ask')+'_repair'});const j2=pick(r2.text);if(!(check&&check(j2)))return {r:r2,j:j2}}catch(e){}
    return {r,j:{},bad:err};
  }
  const SCHEMA={
    chat:j=>{if(!j||typeof j!=='object')return '객체가 아니에요';if(typeof j.reply!=='string')return 'reply 글이 없어요';if(j.ops!=null&&!Array.isArray(j.ops))return 'ops는 목록이어야 해요';
      for(const o of (j.ops||[]))if(!o||typeof o.op!=='string')return 'ops 항목에 op가 없어요';return null}
  };
  window.AI={
    call,json,SCHEMA,
    ask:(messages,opts)=>call(messages,{...(opts||{}),task:(opts&&opts.task)||'ask'}),
    readImage:(prompt,images,opts)=>call(prompt,{...(opts||{}),images,modelTier:'complex',task:(opts&&opts.task)||'image'}),
    search:(prompt,opts)=>call(prompt,{...(opts||{}),wantWeb:true,task:(opts&&opts.task)||'search'}),
    logRule:(task,ok)=>log({at:new Date().toISOString(),fn:'rule',task,ok:!!ok,rule:true}),
    log:()=>{try{return JSON.parse(localStorage.getItem(LOGKEY)||'[]')}catch(_){return []}}
  };
})();
