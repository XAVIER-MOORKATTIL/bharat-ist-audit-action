'use strict';
const dgram=require('node:dgram');const https=require('node:https');const http=require('node:http');
const NPL_HOST='time.nplindia.org';
const OFFSET_1900_1970=2208988800;
const FOREIGN_PATTERNS=['time.windows.com','pool.ntp.org','time.google.com','ntp.org','time.apple.com','time.cloudflare.com','uk.pool','de.pool','us.pool','time.nist.gov','microsoft.com','amazonaws.com'];
const INDIAN_PATTERNS=['time.nplindia.org','time.nplindia.in','nplindia','csir-npl','nic.in','gov.in','navic','irnss','samay','india.gov'];
function classifyNtpPeer(host){
 if(!host||typeof host!=='string')return{host:host||null,classification:'unknown'};
 const h=host.trim().toLowerCase();
 if(INDIAN_PATTERNS.some(p=>h.includes(p)))return{host,classification:'indian',label:'Official Indian (CSIR-NPL/NIC/NavIC)'};
 if(FOREIGN_PATTERNS.some(p=>h.includes(p)))return{host,classification:'foreign',label:'Foreign NTP server'};
 return{host,classification:'unknown',label:'Unknown / unclassified'};
}
function classifyPeers(peers){
 const classified=(peers||[]).map(p=>typeof p==='string'?classifyNtpPeer(p):{...p,...classifyNtpPeer(p.host||p.peer||p.server||'')});
 const hasForeign=classified.some(p=>p.classification==='foreign');
 const hasIndian=classified.some(p=>p.classification==='indian');
 let verdict='unknown',summary='No NTP peers identified.';
 if(hasForeign&&hasIndian){verdict='mixed';summary='System syncs to both Indian and foreign NTP servers.';}
 else if(hasForeign){verdict='foreign';summary='System is syncing to foreign NTP servers — not traceable to UTC(NPLI).';}
 else if(hasIndian){verdict='indian';summary='System is syncing to official Indian CSIR-NPL/NIC/NavIC servers.';}
 return{peers:classified,hasForeign,hasIndian,verdict,summary};
}
function buildNtpPacket(){
 const b=Buffer.alloc(48);b[0]=0x23;return b; // LI=0,VN=4,Mode=3 client
}
function ntpTimestampToDate(buf,off){
 const sec=buf.readUInt32BE(off);const frac=buf.readUInt32BE(off+4);
 if(sec===0&&frac===0)return null;
 return new Date((sec-OFFSET_1900_1970)*1000+Math.floor(frac/4294967296*1000));
}
function parseNtpPacket(buf){
 if(!buf||buf.length<48)throw new Error('Invalid NTP packet');
 return{transmit:ntpTimestampToDate(buf,40),originate:ntpTimestampToDate(buf,24),receive:ntpTimestampToDate(buf,32),stratum:buf[1],mode:buf[0]&7};
}
function computeOffsetMs({t1,t2,t3,t4}){
 // NTP offset theta = ((t2-t1)+(t3-t4))/2 ; t1 client send,t2 server recv,t3 server send,t4 client recv
 return Math.round(((t2-t1)+(t3-t4))/2);
}
function probeNtpUdp(host=NPL_HOST,timeoutMs=3000){
 return new Promise((resolve)=>{
  const socket=dgram.createSocket({type:'udp4',ipv4Only:true});let done=false;const t1=Date.now();
  const finish=(r)=>{if(done)return;done=true;try{socket.close();}catch{}resolve(r);};
  const timer=setTimeout(()=>finish({host,protocol:'udp-ntp',port:123,success:false,error:`Timeout after ${timeoutMs}ms`}),timeoutMs);timer.unref&&timer.unref();
  socket.on('error',(e)=>{clearTimeout(timer);finish({host,protocol:'udp-ntp',port:123,success:false,error:e.message});});
  socket.once('message',(msg)=>{clearTimeout(timer);const t4=Date.now();
   try{const p=parseNtpPacket(msg);const offsetMs=(p.receive&&p.transmit)?computeOffsetMs({t1,t2:p.receive.getTime(),t3:p.transmit.getTime(),t4}):null;
    finish({host,protocol:'udp-ntp',port:123,success:true,serverTime:p.transmit?p.transmit.toISOString():null,stratum:p.stratum,offsetMs,roundTripMs:t4-t1});}
   catch(e){finish({host,protocol:'udp-ntp',port:123,success:false,error:e.message});}});
  const packet=buildNtpPacket();
  socket.send(packet,0,packet.length,123,host,(e)=>{if(e){clearTimeout(timer);finish({host,protocol:'udp-ntp',port:123,success:false,error:e.message});}});
 });
}
function probeHttpDate(host=NPL_HOST,timeoutMs=4000,useHttps=true){
 return new Promise((resolve)=>{
  const lib=useHttps?https:http;const t1=Date.now();const protocol=useHttps?'https-date':'http-date';
  const req=lib.get({hostname:host,path:'/',timeout:timeoutMs},(res)=>{const t4=Date.now();const h=res.headers&&res.headers.date;res.resume();
   if(!h){resolve({host,protocol,success:false,error:'No Date header',statusCode:res.statusCode});return;}
   const ms=Date.parse(h);if(Number.isNaN(ms)){resolve({host,protocol,success:false,error:'Unparseable Date header'});return;}
   resolve({host,protocol,success:true,serverTime:new Date(ms).toISOString(),offsetMs:Math.round(ms-(t1+t4)/2),roundTripMs:t4-t1,statusCode:res.statusCode});});
  req.on('timeout',()=>req.destroy(new Error('Request timeout')));
  req.on('error',(e)=>resolve({host,protocol,success:false,error:e.message}));
 });
}
async function measureOffsetAgainstNpl({host=NPL_HOST,timeoutMs=3000}={}){
 const udp=await probeNtpUdp(host,timeoutMs);
 if(udp.success)return{...udp,method:'UDP NTP (port 123)',target:host};
 const hs=await probeHttpDate(host,Math.max(timeoutMs,4000),true);
 if(hs.success)return{...hs,method:'HTTPS Date header fallback',target:host,udpError:udp.error};
 const ht=await probeHttpDate(host,4000,false);
 if(ht.success)return{...ht,method:'HTTP Date header fallback',target:host,udpError:udp.error};
 return{host,target:host,success:false,offsetMs:null,method:'none',error:`UDP NTP failed (${udp.error}); HTTP fallback failed (${ht.error||hs.error})`};
}
function remediationCommands(platform=process.platform){
 if(platform==='win32')return['w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" /syncfromflags:manual /reliable:YES /update','net stop w32time & net start w32time','w32tm /resync /force','w32tm /query /peers'];
 if(platform==='darwin')return['sudo sntp -s time.nplindia.org','# Or set Network Time Server to time.nplindia.org in System Settings > Date & Time'];
 return['sudo timedatectl set-ntp true','echo "server time.nplindia.org iburst" | sudo tee /etc/chrony/chrony.conf','sudo systemctl restart chronyd || sudo systemctl restart chrony','chronyc sources -v'];
}
module.exports={NPL_HOST,FOREIGN_PATTERNS,INDIAN_PATTERNS,classifyNtpPeer,classifyPeers,buildNtpPacket,parseNtpPacket,computeOffsetMs,probeNtpUdp,probeHttpDate,measureOffsetAgainstNpl,remediationCommands,ntpTimestampToDate};

