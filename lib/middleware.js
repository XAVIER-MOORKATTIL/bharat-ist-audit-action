'use strict';
function setHeader(res,name,value){
 if(!res)return;
 if(typeof res.setHeader==='function')res.setHeader(name,value);
 else if(typeof res.set==='function')res.set(name,value);
 else if(res.headers&&typeof res.headers.set==='function')res.headers.set(name,value);
 else if(typeof res.setHeaders==='function')res.setHeaders({[name]:value});
}
function istAuditMiddleware(optionsOrReq,res,next){
 // Support both app.use(istAuditMiddleware) and app.use(istAuditMiddleware({source}))
 const isFactoryCall=optionsOrReq&&typeof optionsOrReq==='object'&&!res&&!next&&!('headers' in optionsOrReq)&&!('method' in optionsOrReq);
 if(isFactoryCall){
  const opts=optionsOrReq;let deps2={};try{const idx=require('../index');deps2={formatIST:idx.formatIST,auditRecord:idx.auditRecord};}catch{} const{formatIST,auditRecord,source='UTC(NPLI)'}=({...deps2,...(opts._deps||{}),source:opts.source||'UTC(NPLI)'});
  return function middleware(req,res2,next2){
   attach(req,res2,{formatIST,auditRecord,source});
   if(typeof next2==='function')next2();
  };
 }
 // Direct use: need deps lazily to avoid circular require at load when index not ready
 let deps={};
 try{const idx=require('../index');deps={formatIST:idx.formatIST,auditRecord:idx.auditRecord};}catch{}
 attach(optionsOrReq,res,deps);
 if(typeof next==='function')next();
}
function attach(req,res,deps){
 const{formatIST,auditRecord,source='UTC(NPLI)'}=deps||{};
 if(typeof formatIST!=='function')return;
 const ist=formatIST(new Date());
 const ts=ist.dateTime;
 let receipt='';
 if(typeof auditRecord==='function'){try{const r=auditRecord({timestamp:ts,source});receipt=r.coherenceReceiptSha256||'';}catch{}}
 setHeader(res,'X-IST-Timestamp',ts);
 if(receipt)setHeader(res,'X-IST-Compliance-Receipt',receipt);
 if(req&&typeof req==='object'){try{req.istTimestamp=ts;req.istReceipt=receipt;}catch{}}
}
module.exports={istAuditMiddleware,setHeader};
