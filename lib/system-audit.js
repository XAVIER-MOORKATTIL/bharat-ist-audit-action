'use strict';
const {execFile}=require('node:child_process');
const {classifyPeers,measureOffsetAgainstNpl,remediationCommands}=require('./ntp');
function defaultExecutor(cmd,args=[],opts={}){return new Promise((resolve)=>{execFile(cmd,args,{encoding:'utf8',timeout:opts.timeout||8000,windowsHide:true},(err,stdout,stderr)=>{resolve({stdout:String(stdout||''),stderr:String(stderr||''),error:err?err.message:null,code:err?err.code:null});});});}
function parseW32tmStatus(out){
 const r={raw:out,status:{},peers:[]};if(!out)return r;
 const lines=out.split(/\r?\n/);
 for(const l of lines){const m=l.match(/^\s*([^:]+):\s*(.+)$/);if(m)r.status[m[1].trim()]=m[2].trim();}
 const peerMatch=out.match(/Source:\s*(\S+)/i);if(peerMatch)r.status.source=peerMatch[1];
 return r;
}
function parseW32tmPeers(out){
 if(!out)return[];
 const peers=[];const lines=out.split(/\r?\n/);
 for(const l of lines){
  const m=l.match(/Peer:\s*(\S+)/i);if(m){peers.push({host:m[1],peer:m[1]});continue;}
  const ip=l.match(/^(\d+\.\d+\.\d+\.\d+)(?::\d+)?\s/);if(ip)peers.push({host:ip[1],peer:ip[1]});
 }
 return peers;
}
function parseChronycSources(out){
 if(!out)return[];const rows=[];
 for(const line of out.split(/\r?\n/)){
  if(!line.trim()||/^\s*[m s#+\-x*]\s/.test(line)&&/MS/.test(line))continue;
  const parts=line.trim().split(/\s+/);if(parts.length<2)continue;
  const first=parts[0];const host=parts[1];
  if(['MS','Name/IP','---','^'].includes(first)||first==='Name')continue;
  if(/^\^?[a-z]/.test(first)||/^\*/.test(line.trim())||host){
   // chronyc: MS Name/IP ...
   const cand=(parts[0].length<=2&&parts[1])?parts[1]:parts[0];
   if(cand&&cand!=='Name/IP'&&!/^-+$/.test(cand))rows.push({host:cand,peer:cand,marker:parts[0],raw:line.trim()});
  }
 }
 return rows;
}
function parseNtpqPeers(out){
 if(!out)return[];const peers=[];
 for(const line of out.split(/\r?\n/)){
  const t=line.trim();if(!t||/^\s*(remote|---)/i.test(t))continue;
  const parts=t.split(/\s+/);const host=parts[0].replace(/^[*+ #-]+/, '');
  if(host&&host!=='remote'&&!/^-+$/.test(host))peers.push({host,peer:host,raw:t});
 }
 return peers;
}
function parseTimedatectl(out){
 const r={raw:out,fields:{}};if(!out)return r;
 for(const l of out.split(/\r?\n/)){const m=l.match(/^\s*([^:]+):\s*(.+)$/);if(m)r.fields[m[1].trim()]=m[2].trim();}
 const s=r.fields['NTPSynchronized']||r.fields['NTP synchronized'];if(s)r.ntpSynchronized=/yes|true/i.test(s);
 const svc=r.fields['NTPSynchronized'];return r;
}
async function runSystemAudit({executor=defaultExecutor,platform=process.platform,measure=true,timeoutMs=3000,now=new Date()}={}){
 const commands=[];let peers=[];let status=null;let serviceError=null;const raw={};
 if(platform==='win32'){
  const s=await executor('w32tm',['/query','/status']);commands.push({cmd:'w32tm /query /status',...s});raw.status=s.stdout||s.stderr||'';
  if(s.error&&/0x80070426|service has not been started/i.test(raw.status+s.error))serviceError='Windows Time service (w32time) is not running (0x80070426). Start it with: net start w32time';
  status=parseW32tmStatus(raw.status);
  const p=await executor('w32tm',['/query','/peers']);commands.push({cmd:'w32tm /query /peers',...p});raw.peers=p.stdout||p.stderr||'';
  peers=parseW32tmPeers(raw.peers);
  if(!peers.length&&status&&status.status&&status.status.Source)peers=[{host:status.status.Source,peer:status.status.Source}];
 }else if(platform==='linux'||platform==='darwin'){
  const c=await executor('chronyc',['sources']);commands.push({cmd:'chronyc sources',...c});raw.chronyc=c.stdout||c.stderr||'';
  if(c.stdout)peers=parseChronycSources(c.stdout);
  if(!peers.length){const n=await executor('ntpq',['-p']);commands.push({cmd:'ntpq -p',...n});raw.ntpq=n.stdout||n.stderr||'';if(n.stdout)peers=parseNtpqPeers(n.stdout);}
  if(platform==='linux'){const t=await executor('timedatectl',[]);commands.push({cmd:'timedatectl',...t});raw.timedatectl=t.stdout||t.stderr||'';status=parseTimedatectl(raw.timedatectl);}
 }else{
  const t=await executor('timedatectl',[]);raw.timedatectl=t.stdout||'';status=parseTimedatectl(raw.timedatectl);
 }
 const classification=classifyPeers(peers);
 let networkOffset=null;
 if(measure){try{networkOffset=await measureOffsetAgainstNpl({timeoutMs});}catch(e){networkOffset={success:false,error:e.message,offsetMs:null,method:'none'};}}
 return{platform,hostname:require('node:os').hostname(),checkedAt:now.toISOString(),peers:classification.peers,classification,verdict:classification.verdict,summary:classification.summary,foreignSyncDetected:classification.hasForeign,indianSyncDetected:classification.hasIndian,networkOffset,offsetMs:networkOffset?networkOffset.offsetMs:null,status,serviceError,commands,remediation:remediationCommands(platform),raw};
}
module.exports={defaultExecutor,parseW32tmStatus,parseW32tmPeers,parseChronycSources,parseNtpqPeers,parseTimedatectl,runSystemAudit};

