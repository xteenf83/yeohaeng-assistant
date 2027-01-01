/* platform.js — 호스트(claude.ai) 기능을 부르는 유일한 파일.
   다른 곳(일반 웹앱·로컬 서버 등)으로 옮길 때는 이 파일만 바꾸면 돼요. (README 「어댑터 교체」)
   PLATFORM.cap(name) → 기능 객체 또는 null.  이름: sample(AI), db, user, assets, tts, dictation, downloads
   PLATFORM.available() → 호스트 기능을 쓸 수 있는지(true/false)
   - 실패(null·오류)는 기억하지 않음: 다음에 부르면 다시 물어봄 (인수본 수정: 기능 조회 실패가 캐시에 남던 것)
   - 호스트가 없으면 downloads(브라우저 다운로드)만 있고 나머지는 null → 앱은 이 기기 저장(localStorage)만으로 열리고, AI·서버 기능은 '쓸 수 없음' 안내 */
(function(){
  const ok={};
  const has=()=>typeof window!=='undefined'&&!!window.claude&&typeof window.claude.use==='function';
  /* 호스트가 없을 때 파일 저장만은 브라우저 기본 다운로드로 대신함 */
  const webDl={async save({filename,data}){const u=URL.createObjectURL(data);const a=document.createElement('a');a.href=u;a.download=filename||'download';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return {status:'saved'}}};
  function cap(n){
    if(ok[n])return ok[n];
    if(!has())return Promise.resolve(n==='downloads'?webDl:null);
    const p=Promise.resolve().then(()=>window.claude.use(n)).then(v=>{if(v)ok[n]=Promise.resolve(v);return v||null},()=>null);
    return p;
  }
  window.PLATFORM={name:has()?'claude.ai':'standalone',available:has,cap};
})();
