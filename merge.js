import {validate} from './backup.js'
export const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function merge(base,host,guest){
 if(!base||base.id!==host.id||host.id!==guest.id)throw Error('다른 여행입니다.')
 validate(base);validate(guest)
 let conflict=false
 function choose(b,h,g){
   if(equal(b,g)||equal(h,g))return h
   if(equal(b,h))return g
   conflict=true
   return h
 }
 const out={...host}
 for(const key of ['name','city','notes','people','brief'])out[key]=choose(base[key],host[key],guest[key])
 ;[out.start,out.end]=choose([base.start,base.end],[host.start,host.end],[guest.start,guest.end])
 for(const key of ['items','records','candidates']){
   const [b,h,g]=[base,host,guest].map(t=>new Map(t[key].map(x=>[x.id,x])))
   out[key]=[]
   for(const id of new Set([...h.keys(),...g.keys()])){
     const was=h.get(id),next=choose(b.get(id),was,g.get(id))
     if(key==='items'&&was?.locked&&!equal(was,next)&&!equal({...was,locked:false},next)){
       conflict=true;out[key].push(was)
     }else if(next)out[key].push(next)
   }
 }
 try{return {value:validate(out),conflict}}catch{return {value:host,conflict:true}}
}
