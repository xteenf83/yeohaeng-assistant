/* platform.standalone.js — 호스트 없이(일반 웹 서버·파일) 여는 어댑터 예시.
   index.html에서 <script src="platform.js"> 대신 이 파일을 읽으면, AI·서버 저장·음성 없이 이 기기 저장만으로 동작해요.
   다른 백엔드(자체 서버·다른 AI)를 붙이려면 cap(name)이 아래 모양의 객체를 돌려주게 바꾸면 돼요.
   - sample: async (prompt|messages, opts) => ({text})  (+ .limits() => {webSearch, images})
   - db: {doc(path) => {get() => {exists, data()}, set(obj)}}
   - user: {id() => '사용자 id'}
   - assets: {upload(blob) => {url}}   - downloads: {save(blob,name)}   - tts / dictation: 없으면 null */
(function(){
  /* 파일 저장만은 브라우저 기본 기능(a download)으로 대신함 */
  const downloads={async save({filename,data}){const u=URL.createObjectURL(data);const a=document.createElement('a');a.href=u;a.download=filename||'download';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return {status:'saved'}}};
  window.PLATFORM={name:'standalone',available:()=>false,cap:n=>Promise.resolve(n==='downloads'?downloads:null)};
})();
