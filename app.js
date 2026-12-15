const APP_VERSION="1.10.2";
const $=id=>document.getElementById(id);
const KEY="liftlog:v1",BAK="liftlog:v1:bak",TKEY="liftlog:timer",UKEY="liftlog:unit",EKEY="liftlog:ended",BKEY="liftlog:lastbackup",DAMAGED="liftlog:damaged:";
let storageOK=true,notice="";
function load(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){storageOK=false;return false}}
// Reads saved history. Damaged data is never overwritten: it is set aside, and the previous copy is used instead.
function readEntries(){
  const tryKey=k=>{
    let s;try{s=localStorage.getItem(k)}catch(e){return {blocked:true}}
    if(s===null)return {empty:true};
    try{const v=JSON.parse(s);return Array.isArray(v)?{val:v}:{bad:s}}catch(e){return {bad:s}}
  };
  const a=tryKey(KEY);
  if(a.blocked){storageOK=false;notice="This browser is blocking storage, so nothing will be kept on this device. Export a backup often.";return []}
  if(a.val)return a.val;
  if(a.bad){
    try{localStorage.setItem(DAMAGED+Date.now(),a.bad)}catch(e){}
    const b=tryKey(BAK);
    if(b.val){notice="Your saved history was damaged. Restored the previous copy ("+b.val.length+" sets).";return b.val}
    notice="Your saved history was damaged and couldn’t be restored here. A copy was set aside. Restore from your sheet or a backup file in Settings → Data and backup.";
    return [];
  }
  const b=tryKey(BAK);
  if(b.val&&b.val.length){notice="Your history was missing. Restored the backup copy ("+b.val.length+" sets).";return b.val}
  return [];
}
// Writes history, checks it was really stored, and keeps the previous version as a backup copy.
// mirror=true (after deletes) makes the backup copy match, so deleted data isn't kept around.
function saveEntries(mirror){
  let ok=true;
  try{
    const prev=localStorage.getItem(KEY),next=JSON.stringify(entries);
    localStorage.setItem(KEY,next);
    if(localStorage.getItem(KEY)!==next)ok=false;
    try{if(mirror)localStorage.setItem(BAK,next);else if(prev&&prev!==next)localStorage.setItem(BAK,prev)}catch(e){}
  }catch(e){ok=false}
  storageOK=ok;
  if(!ok)showBanner("Couldn’t save to this device (storage is full or blocked). Your latest changes could be lost if you close the app. Export a backup, or end the workout to save to your sheet.",true);
  else if($("banner").classList.contains("err"))$("banner").hidden=true;
  return ok;
}
function showBanner(text,isErr){const b=$("banner");$("bannertext").textContent=text;b.classList.toggle("err",!!isErr);b.hidden=false}
let raw=readEntries();
// each entry is one set; older entries logged as "N sets" are split into single sets
let entries=raw.filter(e=>e&&typeof e==="object").flatMap(e=>{
  const n=e.sets>1?e.sets:1;
  return Array.from({length:n},(_,i)=>({id:n>1?e.id+"-"+i:e.id,date:e.date,name:e.name,reps:e.reps,weight:e.weight,unit:e.unit||"lb",ts:(e.ts||0)+i,...(e.bw===true?{bw:true}:{}),...(typeof e.ss==="string"&&/^[A-Za-z0-9]{1,12}$/.test(e.ss)?{ss:e.ss}:{})}));
});
saveEntries();
let unit=load(UKEY,"lb"),timer=load(TKEY,{acc:0,start:null}),ended=load(EKEY,null);
if(unit!=="lb"&&unit!=="kg")unit="lb";
const pad=n=>String(n).padStart(2,"0");
const todayKey=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())};
const isEnded=()=>!!ended&&ended.date===todayKey();
const fmt=n=>Math.round(n).toLocaleString();
const wfmt=n=>String(+Number(n).toFixed(1));
const conv=(e,u)=>e.unit===u?e.weight:(u==="kg"?e.weight*0.45359237:e.weight/0.45359237);
const vol=(e,u)=>e.reps*conv(e,u);
const sum=(l,u)=>l.reduce((a,e)=>a+vol(e,u),0);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function groups(list){const g={};list.forEach(e=>{const k=e.name.toLowerCase();(g[k]=g[k]||{name:e.name,items:[]}).items.push(e)});return Object.values(g)}
// Bodyweight sets show "BW"; any weight entered is extra weight added on top (vest, belt, dumbbell).
const wTxt=e=>e.bw?(e.weight>0?"BW + "+wfmt(e.weight)+" "+e.unit:"BW"):wfmt(e.weight||0)+" "+e.unit;
const setTxt=e=>(e.reps||0)+" × "+wTxt(e);
// Volume label: bodyweight work with no added weight has no volume, so show total reps instead.
const volLabel=items=>{const v=sum(items,unit);return v===0&&items.some(e=>e.bw)?items.reduce((a,e)=>a+(e.reps||0),0)+" reps":fmt(v)+" "+unit};

/* Timer and workout mode: the workout takes the whole screen until it is paused or finished */
const dur=ms=>{const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+":"+pad(m):pad(m))+":"+pad(s%60)};
if(!timer||typeof timer!=="object")timer={acc:0,start:null};
const elapsed=()=>(timer.acc||0)+(timer.start?Date.now()-timer.start:0);
const wstatus=()=>isEnded()?"done":timer.start?"running":(timer.acc>0?"paused":"idle");
let woOpen=wstatus()==="running";
function drawTimer(){
  const t=dur(elapsed());
  $("clock").textContent=t;$("clock").classList.toggle("idle",!timer.start);$("rtime").textContent=t;
}
function startWorkout(){timer={acc:0,start:Date.now(),day:nextIdx()};ended=null;save(EKEY,null);save(TKEY,timer);woOpen=true;render();askPersist()}
function logMore(){timer={acc:ended?ended.ms:0,start:Date.now(),day:ended&&Number.isInteger(ended.day)?ended.day:nextIdx()};ended=null;save(EKEY,null);save(TKEY,timer);woOpen=true;render()}
function pauseW(){if(timer.start){timer.acc+=Date.now()-timer.start;timer.start=null}save(TKEY,timer);woOpen=false;render()}
function resumeW(){timer.start=Date.now();save(TKEY,timer);woOpen=true;render()}
function finishW(){
  if(timer.start){timer.acc+=Date.now()-timer.start;timer.start=null}
  const day=curDay();
  ended={date:todayKey(),ms:timer.acc,day};
  sessions=sessions.filter(x=>x.date!==ended.date);sessions.push({date:ended.date,ms:ended.ms,day});
  dayPick=null;save(PICKKEY,null);
  save(TKEY,timer);save(EKEY,ended);save(SESKEY,sessions);
  render();$("wo").scrollTop=0;syncSheet();
}
function doneW(){timer={acc:0,start:null};save(TKEY,timer);woOpen=false;show("home")}
$("pause").onclick=pauseW;
$("resume").onclick=resumeW;
$("done").onclick=doneW;
{const b=$("finish");let t=null;b.onclick=()=>{if(t){clearTimeout(t);t=null;b.textContent="Finish";finishW();return}b.textContent="Tap again to finish";t=setTimeout(()=>{t=null;b.textContent="Finish"},3500)}}
setInterval(drawTimer,250);

/* Unit + tabs */
function drawUnit(){$("u-lb").setAttribute("aria-pressed",unit==="lb");$("u-kg").setAttribute("aria-pressed",unit==="kg")}
function setUnit(u){unit=u;save(UKEY,u);drawUnit();render()}
$("u-lb").onclick=()=>setUnit("lb");
$("u-kg").onclick=()=>setUnit("kg");


/* Form */
let lastTs=0;const nextTs=()=>{lastTs=Math.max(Date.now(),lastTs+1);return lastTs};
function addSet(name,src,quiet){
  const last=src||entries.filter(e=>e.name.toLowerCase()===name.toLowerCase()).sort((a,b)=>b.ts-a.ts)[0];
  entries.push({id:Date.now()+Math.random().toString(36).slice(2,6),date:todayKey(),name,
    reps:last?last.reps:null,weight:last?last.weight:null,unit:last?last.unit:unit,ts:nextTs(),...(last&&last.bw?{bw:true}:{}),
    ...(last&&last.ss&&last.date===todayKey()?{ss:last.ss}:{})}); // a superset only lasts for the day it was made
  if(isEnded()){ended=null;save(EKEY,null)}
  if(!quiet){saveEntries();render();askPersist()}
}
$("f").addEventListener("submit",ev=>{
  ev.preventDefault();
  const n=$("name").value.trim();if(!n)return;
  addSet(n);$("name").value="";
});
function remove(id){entries=entries.filter(e=>e.id!==id);saveEntries(true);render()}
function numInput(e,field,mode,label){
  const i=document.createElement("input");
  i.type="number";i.inputMode=mode;i.min="0";i.step=field==="reps"?"1":"any";
  i.value=e[field]==null?"":e[field];i.placeholder="0";i.setAttribute("aria-label",label);
  i.oninput=()=>{const v=parseFloat(i.value);e[field]=isNaN(v)?null:(field==="reps"?Math.round(v):v);saveEntries()};
  return i;
}

/* Exercise cards */
let pairing=null; // lower-case name of the exercise that is choosing a superset partner
function bwButton(g,label){
  const isBW=g.items.every(e=>e.bw);
  const bt=el("button","bwt","Bodyweight");bt.type="button";bt.setAttribute("aria-pressed",isBW);
  bt.setAttribute("aria-label",label);
  bt.onclick=()=>{g.items.forEach(e=>{if(isBW)delete e.bw;else e.bw=true});saveEntries();render()};
  return bt;
}
function linkSuperset(a,b){
  const id=b.items[0].ss||a.items[0].ss||(Date.now().toString(36)+Math.random().toString(36).slice(2,5));
  a.items.forEach(e=>{e.ss=id});b.items.forEach(e=>{e.ss=id});
  pairing=null;saveEntries();render();
}
function plainCard(g,gs){
  const key=g.name.toLowerCase(),isBW=g.items.every(e=>e.bw);
  const w=el("div","grp");
  const gh=el("div","ghd");gh.appendChild(el("h3","",g.name));
  const chips=el("div","chips");chips.appendChild(bwButton(g,"Bodyweight exercise: "+g.name));
  const st=el("button","bwt","Superset");st.type="button";st.setAttribute("aria-pressed",pairing===key);
  st.setAttribute("aria-label","Superset "+g.name+" with another exercise");
  st.onclick=()=>{pairing=pairing===key?null:key;render()};chips.appendChild(st);
  gh.appendChild(chips);w.appendChild(gh);
  if(pairing===key){
    const pb=el("div","pairbox"),others=gs.filter(o=>o.name.toLowerCase()!==key);
    if(!others.length)pb.appendChild(el("p","sub","Add another exercise first, then link them here."));
    else{
      pb.appendChild(el("p","sub","Superset "+g.name+" with:"));
      const row=el("div","pairs");
      others.forEach(o=>{const b=el("button","btn",o.name);b.type="button";b.onclick=()=>linkSuperset(g,o);row.appendChild(b)});
      pb.appendChild(row);
    }
    w.appendChild(pb);
  }
  const lt=lastTime(g.name);if(lt)w.appendChild(el("p","last","Last time ("+shortDate(lt.date)+"): "+setsLine(lt.sets,8)));
  const hd=el("div","cols");["Set","Reps",isBW?"Added":"Weight",""].forEach(t=>hd.appendChild(el("span","",t)));w.appendChild(hd);
  g.items.forEach((e,i)=>{
    const r=el("div","srow");r.appendChild(el("span","n",String(i+1)));
    r.appendChild(numInput(e,"reps","numeric","Reps, set "+(i+1)));
    const wc=el("div","wcell");wc.appendChild(numInput(e,"weight","decimal",(isBW?"Added weight, set ":"Weight, set ")+(i+1)));wc.appendChild(el("span","u",e.unit));r.appendChild(wc);
    const b=el("button","del","×");b.type="button";b.setAttribute("aria-label","Delete "+g.name+" set "+(i+1));b.onclick=()=>remove(e.id);
    r.appendChild(b);w.appendChild(r);
  });
  const p=el("button","plus","+");p.type="button";p.setAttribute("aria-label","Add set to "+g.name);
  p.onclick=()=>addSet(g.name,g.items[g.items.length-1]);
  w.appendChild(p);return w;
}
// A superset: the exercises are done back to back, so sets are shown in rounds (round 1 of each, then round 2 of each).
function supersetCard(members){
  const w=el("div","grp ss");
  const gh=el("div","ghd");gh.appendChild(el("h3","","Superset: "+members.map(m=>m.name).join(" + ")));
  const ub=el("button","bwt","Unlink");ub.type="button";ub.setAttribute("aria-label","Unlink this superset");
  ub.onclick=()=>{members.forEach(m=>m.items.forEach(e=>{delete e.ss}));saveEntries();render()};
  gh.appendChild(ub);w.appendChild(gh);
  members.forEach(m=>{
    const mh=el("div","ssm");mh.appendChild(el("span","ssn",m.name));mh.appendChild(bwButton(m,"Bodyweight exercise: "+m.name));w.appendChild(mh);
    const lt=lastTime(m.name);if(lt)w.appendChild(el("p","last","Last time ("+shortDate(lt.date)+"): "+setsLine(lt.sets,8)));
  });
  const n=Math.max(...members.map(m=>m.items.length));
  for(let i=0;i<n;i++){
    const rh=el("div","ssr");rh.appendChild(el("span","","Round "+(i+1)));
    const db=el("button","del","×");db.type="button";db.setAttribute("aria-label","Delete round "+(i+1));
    db.onclick=()=>{const ids=new Set(members.map(m=>m.items[i]&&m.items[i].id).filter(Boolean));entries=entries.filter(e=>!ids.has(e.id));saveEntries(true);render()};
    rh.appendChild(db);w.appendChild(rh);
    members.forEach(m=>{
      const e=m.items[i],r=el("div","ssrow");r.appendChild(el("span","ssn",m.name));
      if(e){
        const isBW=m.items.every(x=>x.bw);
        r.appendChild(numInput(e,"reps","numeric","Reps, "+m.name+", round "+(i+1)));
        const wc=el("div","wcell");wc.appendChild(numInput(e,"weight","decimal",(isBW?"Added weight, ":"Weight, ")+m.name+", round "+(i+1)));wc.appendChild(el("span","u",e.unit));r.appendChild(wc);
      }else{
        const add=el("button","btn","Add set");add.type="button";add.setAttribute("aria-label","Add a set to "+m.name);
        add.onclick=()=>addSet(m.name,m.items[m.items.length-1]);r.appendChild(add);
      }
      w.appendChild(r);
    });
  }
  const p=el("button","plus","+");p.type="button";p.setAttribute("aria-label","Add a round to this superset");
  p.onclick=()=>{members.forEach(m=>addSet(m.name,m.items[m.items.length-1],true));saveEntries();render();askPersist()};
  w.appendChild(p);return w;
}

/* Render */
function renderCore(){
  drawHealth();
  const dl=$("names");dl.textContent="";
  [...new Set(entries.map(e=>e.name))].sort().forEach(n=>{const o=document.createElement("option");o.value=n;dl.appendChild(o)});

  const td=entries.filter(e=>e.date===todayKey()).sort((a,b)=>a.ts-b.ts);
  const gs=groups(td);

  // summary (only once the workout is ended)
  const sm=$("summary");sm.hidden=!isEnded();
  if(isEnded()){
    $("sv").textContent=fmt(sum(td,unit))+" "+unit;
    const st=$("sstats");st.textContent="";
    [[dur(ended.ms),"Time"],[td.length,"Sets"],[gs.length,"Exercises"]].forEach(([v,l])=>{
      const d=el("div","stat");d.appendChild(el("b","",v));d.appendChild(el("span","",l));st.appendChild(d);
    });
    const sx=$("sex");sx.textContent="";
    gs.forEach(g=>{const r=el("div","line");r.appendChild(el("span","",g.name+" ("+g.items.length+(g.items.length===1?" set)":" sets)")));r.appendChild(el("span","vol",volLabel(g.items)));sx.appendChild(r)});
  }

  drawSync();
  // today: one block per exercise, one row per set (Set / Reps / Weight)
  $("thead").textContent="Today’s sets"+(td.length?" ("+td.length+")":"");
  const box=$("today");box.textContent="";
  if(!td.length)box.appendChild(el("p","empty","No exercises yet. Add one above."));
  // normal exercise cards, plus one block per superset (2+ exercises sharing a superset id)
  const bySS={};
  gs.forEach(g=>{const k=g.items[0].ss;if(k&&g.items.every(e=>e.ss===k))(bySS[k]=bySS[k]||[]).push(g)});
  const shownSS=new Set();
  gs.forEach(g=>{
    const k=g.items[0].ss;
    if(k&&bySS[k]&&bySS[k].length>1&&g.items.every(e=>e.ss===k)){
      if(!shownSS.has(k)){shownSS.add(k);box.appendChild(supersetCard(bySS[k]))}
      return;
    }
    box.appendChild(plainCard(g,gs));
  });

  // history
  const h=$("hist");h.textContent="";
  const days={};entries.forEach(e=>(days[e.date]=days[e.date]||[]).push(e));
  const keys=Object.keys(days).sort().reverse();
  if(!keys.length){h.appendChild(el("p","empty","No history yet. Days you log show up here."));return}
  keys.forEach(k=>{
    const list=days[k].sort((a,b)=>a.ts-b.ts),[y,mo,d]=k.split("-").map(Number);
    const showVol=k!==todayKey()||isEnded();
    const label=new Date(y,mo-1,d).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"});
    const g2=groups(list),ssN={};g2.forEach(g=>{const k=g.items[0].ss;if(k)ssN[k]=(ssN[k]||0)+1});
    const det=document.createElement("details"),sm2=document.createElement("summary"),m=el("div","main");
    const si=sessInfo(k);
    m.appendChild(el("strong","",si.pre+label));
    m.appendChild(el("small","",g2.length+(g2.length===1?" exercise, ":" exercises, ")+list.length+(list.length===1?" set":" sets")+si.post));
    sm2.appendChild(m);
    if(showVol)sm2.appendChild(el("span","vol",fmt(sum(list,unit))+" "+unit));
    det.appendChild(sm2);
    const ex=el("div","ex");
    g2.forEach(g=>{
      const hd=el("div","hd");hd.appendChild(el("span","",g.name+(g.items[0].ss&&ssN[g.items[0].ss]>1?" · superset":"")));
      if(showVol)hd.appendChild(el("span","vol",volLabel(g.items)));
      ex.appendChild(hd);
      g.items.forEach((e,i)=>{const s=el("div","s");s.appendChild(el("span","","Set "+(i+1)));s.appendChild(el("b","",setTxt(e)));ex.appendChild(s)});
    });
    const nSets=list.length,unsynced=list.filter(e=>!synced.has(e.id)&&e.reps>0).length;
    ex.appendChild(confirmBtn("Delete this day","Tap again to delete "+nSets+(nSets===1?" set":" sets")+(unsynced?" ("+unsynced+" not in your sheet yet)":""),()=>deleteEntries(e=>e.date===k,label)));
    det.appendChild(ex);h.appendChild(det);
  });
  const total=entries.length,unsyncedAll=entries.filter(e=>!synced.has(e.id)&&e.reps>0).length;
  const ca=el("div","clearall");
  ca.appendChild(confirmBtn("Delete all history on this device","Tap again to delete all "+total+" sets"+(unsyncedAll?" ("+unsyncedAll+" not in your sheet yet)":""),()=>deleteEntries(()=>true,"all history")));
  h.appendChild(ca);
}

/* Delete history (this device only; the Google Sheet is not touched) */
function confirmBtn(label,armedLabel,onConfirm){
  const b=el("button","btn danger",label);b.type="button";let t=null;
  b.onclick=()=>{
    if(t){clearTimeout(t);t=null;onConfirm();return}
    b.textContent=armedLabel;t=setTimeout(()=>{t=null;b.textContent=label},4000);
  };
  return b;
}
function deleteEntries(match,what){
  const before=entries.length;
  const todayGone=entries.some(e=>e.date===todayKey()&&match(e));
  entries=entries.filter(e=>!match(e));
  saveEntries(true);
  if(what==="all history"){try{Object.keys(localStorage).filter(k=>k.startsWith(DAMAGED)).forEach(k=>localStorage.removeItem(k))}catch(e){}}
  if(todayGone&&!entries.some(e=>e.date===todayKey())){ended=null;save(EKEY,null)}
  const n=before-entries.length;
  $("histmsg").textContent="Deleted "+n+(n===1?" set":" sets")+" ("+what+") from this device. Your Google Sheet wasn’t changed.";
  drawTimer();render();
}

/* Google Sheets sync: posts new sets to your Apps Script web app when a workout ends */
const SKEY="liftlog:synced",CKEY="liftlog:cfg";
let synced=new Set(load(SKEY,[])),cfg=load(CKEY,{url:"",token:"",sheetUrl:""}),syncing=false,syncMsg="",syncRetry=false,rerun=false;
if(!cfg||typeof cfg!=="object")cfg={url:"",token:"",sheetUrl:""};
function drawSync(){
  $("syncmsg").textContent=syncMsg;
  $("retry").hidden=!syncRetry||syncing;
  const a=$("sheetlink");a.hidden=!(cfg.sheetUrl&&isEnded());if(cfg.sheetUrl)a.href=cfg.sheetUrl;
}
function drawCfg(){
  $("cfgstat").textContent=cfg.url&&cfg.token?"Connected to your sheet":"Not set up yet";
  $("cfgurl").value=cfg.url||"";$("cfgtok").value=cfg.token||"";
}
async function post(rows){return call({rows})}
async function call(payload){
  const res=await fetch(cfg.url,{method:"POST",redirect:"follow",body:JSON.stringify(Object.assign({token:cfg.token},payload))});
  let j;try{j=await res.json()}catch(e){throw {code:"bad_response"}}
  if(!j||!j.ok)throw {code:j&&j.error==="bad_token"?"bad_token":"script_error",msg:j&&j.error};
  if(j.sheetUrl&&j.sheetUrl!==cfg.sheetUrl){cfg.sheetUrl=j.sheetUrl;save(CKEY,cfg)}
  return j;
}
function describe(err){
  const c=err&&err.code;
  if(c==="bad_token")return "The secret token doesn’t match the script. Check it in Settings → Google Sheets sync.";
  if(c==="bad_response")return "The web app URL didn’t answer like your script. Check the URL and that access is set to Anyone.";
  if(err&&err.msg==="token_not_set")return "Your script still has the placeholder token. Set your own secret in the script and redeploy.";
  if(err&&err.msg==="server_error")return "The script hit an error. Open Apps Script → Executions to see why.";
  if(c==="script_error")return "The script reported an error"+(err.msg?": "+err.msg:".");
  return "Couldn’t reach Google Sheets. Check your connection, then tap Retry.";
}
async function syncSheet(opts){
  const o=opts||{}; // pastOnly + quiet: silent retry of earlier days' unsaved sets
  if(syncing){if(!o.quiet)rerun=true;return}
  if(!o.quiet)syncRetry=false;
  if(!cfg.url||!cfg.token){if(!o.quiet){syncMsg="Sheet sync isn’t set up. Add your script URL in Settings → Google Sheets sync.";drawSync()}return}
  const all=entries.slice().sort((a,b)=>a.date===b.date?a.ts-b.ts:(a.date<b.date?-1:1));
  const no={},cnt={};
  all.forEach(e=>{const k=e.date+"|"+e.name.toLowerCase();cnt[k]=(cnt[k]||0)+1;no[e.id]=cnt[k]});
  const todo=all.filter(e=>!synced.has(e.id)&&e.reps>0&&(!o.pastOnly||e.date<todayKey()));
  if(!todo.length){if(!o.quiet){syncMsg=entries.length?"Everything is already saved to your sheet.":"";drawSync()}return}
  const mins=ended?Math.round(ended.ms/60000):"";
  const rows=todo.map(e=>[e.date,e.name,no[e.id],e.reps,e.weight==null?"":e.weight,e.unit,+(e.reps*(e.weight||0)).toFixed(2),e.date===todayKey()?mins:"",e.id]);
  syncing=true;if(!o.quiet){syncMsg="Saving "+todo.length+(todo.length===1?" set":" sets")+" to Google Sheets…";drawSync()}
  let skipped=0,saved=0;
  try{
    for(let i=0;i<rows.length;i+=200){ // small batches keep each request well under the script's limits
      const j=await post(rows.slice(i,i+200));
      todo.slice(i,i+200).forEach(e=>synced.add(e.id));save(SKEY,[...synced]);
      skipped+=j.rejected||0;saved+=Math.min(200,rows.length-i);
    }
    saved-=skipped;
    if(!o.quiet)syncMsg="Saved "+saved+(saved===1?" set":" sets")+" to your Lift log sheet."+(skipped?" "+skipped+(skipped===1?" set was":" sets were")+" skipped because of invalid values (check reps and weight).":"");
  }catch(err){if(!o.quiet){syncRetry=true;syncMsg=describe(err)+" Retrying is safe: sets already in the sheet are skipped."}}
  syncing=false;drawSync();drawHealth();
  if(rerun){rerun=false;syncSheet()}
}
$("retry").onclick=()=>syncSheet();
$("cfgsave").onclick=async()=>{
  cfg.url=$("cfgurl").value.trim();cfg.token=$("cfgtok").value.trim();
  if(!/^https:\/\/script\.google\.com\/.+\/exec/.test(cfg.url)){$("cfgmsg").textContent="That doesn’t look like a web app URL. It should start with https://script.google.com and end with /exec.";return}
  if(!cfg.token){$("cfgmsg").textContent="Enter the secret token from your script.";return}
  $("cfgmsg").textContent="Testing…";
  try{await post([]);save(CKEY,cfg);$("cfgmsg").textContent="Connected. Sets will save when you tap Finish, and runs when you save them.";drawCfg();drawSync();syncRuns({quiet:true})}
  catch(err){$("cfgmsg").textContent=describe(err)}
};

/* Personalization and first-run setup guide */
const SCRIPT_TEMPLATE="// Lift log: receives workouts from the app and adds them to the \"Log\" tab of this spreadsheet.\n// Runs go to a separate \"Runs\" tab, one row per run.\n// Each workout gets its own banner row (date, workout number, exercises, sets, total volume, minutes)\n// with a blank row between workouts. Set rows stay one per set, so you can still filter and sort.\n//\n// Setup: the secret token below was made for you by the app. Deploy this as a web app (the app's guide shows how).\n// Keep the token private: anyone who has it and your web app URL can add rows to this sheet.\n// Tidy up existing rows: run reformatLog() once from the Apps Script editor.\n\nconst TOKEN = \"CHANGE-THIS-TO-A-LONG-RANDOM-STRING\";\nconst TAB = \"Log\";\n// Columns A-H are the readable ones. I (Set ID) is used to skip duplicates and is hidden. J labels the workout.\nconst HEADER = [\"Date\", \"Exercise\", \"Set\", \"Reps\", \"Weight\", \"Unit\", \"Volume\", \"Workout minutes\", \"Set ID\", \"Workout\"];\nconst COLS = HEADER.length;\nconst BANNER_BG = \"#2B4BD8\";\nconst BANNER_FG = \"#FFFFFF\";\nconst MAX_BODY = 100000; // bytes of request body\nconst MAX_ROWS = 500;    // sets (or runs) per request\nconst RUN_TAB = \"Runs\";\n// Seconds (G) and Run ID (H) are used by the app to restore runs and skip duplicates, and are hidden.\nconst RUN_HEADER = [\"Date\", \"Type\", \"Distance (mi)\", \"Time\", \"Pace (/mi)\", \"Avg HR\", \"Seconds\", \"Run ID\"];\nconst RUN_TYPES = [\"Easy\", \"Long\", \"Intervals\", \"Tempo\", \"Ruck\", \"2-mile test\", \"Other\"];\n\nfunction doGet() {\n  return reply({ ok: false, error: \"post_only\" });\n}\n\nfunction doPost(e) {\n  const lock = LockService.getScriptLock();\n  try {\n    if (TOKEN === \"CHANGE-THIS-TO-A-LONG-RANDOM-STRING\" || String(TOKEN).length < 24) {\n      return reply({ ok: false, error: \"token_not_set\" });\n    }\n    const raw = e && e.postData && e.postData.contents;\n    if (typeof raw !== \"string\" || raw.length > MAX_BODY) return reply({ ok: false, error: \"bad_request\" });\n    let data;\n    try { data = JSON.parse(raw); } catch (_) { return reply({ ok: false, error: \"bad_request\" }); }\n    if (!data || typeof data !== \"object\" || !safeEqual(data.token, TOKEN)) {\n      return reply({ ok: false, error: \"bad_token\" });\n    }\n    // Read-only: lets the app restore its history from this sheet (same token required).\n    if (data.action === \"export\") return reply(exportRows(data.offset, data.limit));\n    if (data.action === \"exportRuns\") {\n      lock.waitLock(20000); // it may write IDs into rows you typed by hand\n      return reply(exportRuns(data.offset, data.limit));\n    }\n    if (data.runs !== undefined && !Array.isArray(data.runs)) return reply({ ok: false, error: \"bad_request\" });\n    const runInput = data.runs || [];\n    if (runInput.length > MAX_ROWS) return reply({ ok: false, error: \"too_many_rows\" });\n    if (data.rows !== undefined && !Array.isArray(data.rows)) return reply({ ok: false, error: \"bad_request\" });\n    const input = data.rows || [];\n    if (input.length > MAX_ROWS) return reply({ ok: false, error: \"too_many_rows\" });\n\n    // Keep only well-formed sets; count the rest so the app can tell you.\n    const rows = [];\n    let rejected = 0;\n    input.forEach(r => {\n      const clean = cleanRow(r);\n      if (clean) rows.push(clean); else rejected++;\n    });\n\n    lock.waitLock(20000);\n    const ss = SpreadsheetApp.getActiveSpreadsheet();\n    const runResult = runInput.length ? addRuns(ss, runInput) : { added: 0, rejected: 0 };\n    const sheet = ss.getSheetByName(TAB) || ss.insertSheet(TAB);\n    ensureHeader(sheet);\n    if (!rows.length) return reply({ ok: true, added: 0, rejected, runsAdded: runResult.added, runsRejected: runResult.rejected, sheetUrl: ss.getUrl() });\n\n    // Skip sets that are already in the sheet, so retrying never creates duplicates.\n    const last = sheet.getLastRow();\n    const have = new Set(last > 1 ? sheet.getRange(2, 9, last - 1, 1).getValues().map(r => String(r[0])) : []);\n    const fresh = rows.filter(r => !have.has(String(r[8])));\n\n    if (fresh.length) {\n      const tz = ss.getSpreadsheetTimeZone();\n      const counts = workoutsPerDate(sheet, tz);\n      const byDate = {};\n      const dates = [];\n      fresh.forEach(r => {\n        const d = r[0];\n        if (!byDate[d]) { byDate[d] = []; dates.push(d); }\n        byDate[d].push(r);\n      });\n      const hasRows = last > 1;\n      const blocks = dates.map((d, i) => {\n        counts[d] = (counts[d] || 0) + 1;\n        return makeBlock(d, counts[d], byDate[d], hasRows || i > 0, tz);\n      });\n      writeBlocks(sheet, blocks);\n    }\n    return reply({ ok: true, added: fresh.length, rejected, runsAdded: runResult.added, runsRejected: runResult.rejected, sheetUrl: ss.getUrl() });\n  } catch (err) {\n    console.error(err); // details stay in the script's execution log, not in the response\n    return reply({ ok: false, error: \"server_error\" });\n  } finally {\n    try { lock.releaseLock(); } catch (_) {}\n  }\n}\n\n// Returns saved sets (rows that have a Set ID) in pages, for the app's \"Restore from sheet\" button.\nfunction exportRows(offset, limit) {\n  const ss = SpreadsheetApp.getActiveSpreadsheet();\n  const sheet = ss.getSheetByName(TAB);\n  const start = intIn(offset, 0, 10000000) || 0;\n  const size = intIn(limit, 1, 2000) || 2000;\n  if (!sheet || sheet.getLastRow() < 2) return { ok: true, total: 0, rows: [] };\n  const tz = ss.getSpreadsheetTimeZone();\n  const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();\n  const data = vals\n    .filter(r => String(r[1]).trim() !== \"\" && String(r[8]).trim() !== \"\")\n    .map(r => [dateText(r[0], tz), String(r[1]), r[2], r[3], r[4], String(r[5]), r[6], r[7], String(r[8])]);\n  return { ok: true, total: data.length, rows: data.slice(start, start + size) };\n}\n\n// ---- runs ----\n\n// Adds runs to the Runs tab, skipping any Run ID that is already there.\nfunction addRuns(ss, input) {\n  const sheet = ss.getSheetByName(RUN_TAB) || ss.insertSheet(RUN_TAB);\n  ensureRunHeader(sheet);\n  const rows = [];\n  let rejected = 0;\n  input.forEach(r => {\n    const clean = cleanRun(r);\n    if (clean) rows.push(clean); else rejected++;\n  });\n  const last = sheet.getLastRow();\n  const have = new Set(last > 1 ? sheet.getRange(2, 8, last - 1, 1).getValues().map(r => String(r[0])) : []);\n  const fresh = [];\n  rows.forEach(r => { if (!have.has(r[7])) { have.add(r[7]); fresh.push(r); } });\n  if (fresh.length) {\n    const start = Math.max(last, 1) + 1;\n    // Plain text, so times like 32:30 stay as typed and nothing can run as a formula.\n    [1, 2, 4, 5, 8].forEach(c => sheet.getRange(start, c, fresh.length, 1).setNumberFormat(\"@\"));\n    sheet.getRange(start, 1, fresh.length, RUN_HEADER.length).setValues(fresh);\n  }\n  return { added: fresh.length, rejected };\n}\n\n// Expects [date, type, distance, time, pace, avgHr, seconds, id]. Time and pace are worked out here from the seconds.\nfunction cleanRun(r) {\n  if (!Array.isArray(r) || r.length !== 8) return null;\n  const date = String(r[0]);\n  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || isNaN(Date.parse(date))) return null;\n  const type = RUN_TYPES.indexOf(String(r[1])) >= 0 ? String(r[1]) : null;\n  const dist = numIn(r[2], 0.01, 999);\n  const hr = r[5] === \"\" || r[5] === null || r[5] === undefined ? \"\" : intIn(r[5], 30, 259);\n  const sec = intIn(r[6], 1, 863999);\n  const id = String(r[7]);\n  if (!type || dist === null || hr === null || sec === null || !/^[A-Za-z0-9._-]{1,64}$/.test(id)) return null;\n  return [date, type, dist, clock(sec), clock(sec / dist), hr, sec, id];\n}\n\n// Returns saved runs in pages, for the app: [date, type, distance, seconds, avgHr, id].\n// Rows typed into the sheet by hand are completed first (time, pace, seconds and a Run ID), so the app can pick them up.\nfunction exportRuns(offset, limit) {\n  const ss = SpreadsheetApp.getActiveSpreadsheet();\n  const sheet = ss.getSheetByName(RUN_TAB);\n  const start = intIn(offset, 0, 10000000) || 0;\n  const size = intIn(limit, 1, 2000) || 2000;\n  if (!sheet || sheet.getLastRow() < 2) return { ok: true, total: 0, runs: [], unreadable: 0 };\n  const tz = ss.getSpreadsheetTimeZone();\n  const unreadable = start === 0 ? fillTypedRuns(sheet, tz) : 0;\n  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, RUN_HEADER.length).getValues()\n    .filter(r => String(r[7]).trim() !== \"\" && Number(r[6]) > 0)\n    .map(r => [dateText(r[0], tz), String(r[1]), Number(r[2]), Number(r[6]), r[5] === \"\" ? \"\" : Number(r[5]), String(r[7])]);\n  return { ok: true, total: data.length, runs: data.slice(start, start + size), unreadable };\n}\n\n// Finds rows with no Run ID, works out their seconds and pace, and writes them back in the app's format.\n// Needs Date, Distance (mi) and Time. Type and Avg HR are optional. Returns how many rows couldn't be read.\nfunction fillTypedRuns(sheet, tz) {\n  ensureRunHeader(sheet);\n  const n = sheet.getLastRow() - 1;\n  if (n < 1) return 0;\n  const range = sheet.getRange(2, 1, n, RUN_HEADER.length);\n  const vals = range.getValues();\n  const shown = range.getDisplayValues();\n  let unreadable = 0;\n  vals.forEach((r, i) => {\n    if (String(r[7]).trim() !== \"\") return; // already has a Run ID\n    if (r.slice(0, 6).every(v => String(v).trim() === \"\")) return; // blank row\n    const date = typedDate(r[0], tz);\n    const dist = numIn(String(r[2]).replace(/[^0-9.]/g, \"\"), 0.01, 999);\n    let sec = typedSeconds(shown[i][3]);\n    if (date && dist !== null && sec && sec / dist > 1800 && sec % 60 === 0) sec = sec / 60; // 32:30 read as hours:minutes\n    const hrText = String(r[5]).trim();\n    const hr = hrText === \"\" ? \"\" : intIn(Number(hrText), 30, 259);\n    if (!date || dist === null || !sec || sec > 863999 || hr === null) { unreadable++; return; }\n    const typed = String(r[1]).trim().toLowerCase();\n    const type = RUN_TYPES.filter(t => t.toLowerCase() === typed)[0] || (typed === \"2 mile test\" || typed === \"2-mile\" ? \"2-mile test\" : \"Other\");\n    const row = sheet.getRange(i + 2, 1, 1, RUN_HEADER.length);\n    [1, 2, 4, 5, 8].forEach(c => sheet.getRange(i + 2, c).setNumberFormat(\"@\"));\n    row.setValues([[date, type, dist, clock(sec), clock(sec / dist), hr, sec, \"s\" + Utilities.getUuid().replace(/-/g, \"\").slice(0, 20)]]);\n  });\n  return unreadable;\n}\n\nfunction typedDate(v, tz) {\n  if (Object.prototype.toString.call(v) === \"[object Date]\") return isNaN(v) ? null : Utilities.formatDate(v, tz, \"yyyy-MM-dd\");\n  const t = String(v).trim();\n  let m = t.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);\n  if (m) return m[1] + \"-\" + (\"0\" + m[2]).slice(-2) + \"-\" + (\"0\" + m[3]).slice(-2);\n  m = t.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{2}|\\d{4})$/);\n  if (m) return (m[3].length === 2 ? \"20\" + m[3] : m[3]) + \"-\" + (\"0\" + m[1]).slice(-2) + \"-\" + (\"0\" + m[2]).slice(-2);\n  return null;\n}\n\n// Reads a time as shown in the sheet: 32:30, 1:05:00, 32:30:00, or 3:25:00 PM if Sheets turned it into a clock time.\nfunction typedSeconds(text) {\n  let t = String(text).trim().toUpperCase();\n  const pm = /PM$/.test(t), am = /AM$/.test(t);\n  t = t.replace(/\\s*[AP]M$/, \"\");\n  if (!/^\\d{1,3}(:\\d{1,2}){1,2}$/.test(t)) return null;\n  const p = t.split(\":\").map(Number);\n  if (pm && p[0] < 12) p[0] += 12;\n  if (am && p[0] === 12) p[0] = 0;\n  const s = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];\n  return s > 0 ? s : null;\n}\n\nfunction ensureRunHeader(sheet) {\n  const cols = RUN_HEADER.length;\n  const current = sheet.getRange(1, 1, 1, cols).getValues()[0];\n  if (current.join(\"|\") !== RUN_HEADER.join(\"|\")) {\n    sheet.getRange(1, 1, 1, cols).setValues([RUN_HEADER]).setFontWeight(\"bold\");\n    sheet.setFrozenRows(1);\n  }\n  if (!sheet.isColumnHiddenByUser(7)) sheet.hideColumns(7, 2);\n  sheet.getRange(2, 4, Math.max(sheet.getMaxRows() - 1, 1), 2).setNumberFormat(\"@\");\n}\n\nfunction clock(s) {\n  s = Math.round(s);\n  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;\n  const p = n => (n < 10 ? \"0\" : \"\") + n;\n  return h ? h + \":\" + p(m) + \":\" + p(x) : m + \":\" + p(x);\n}\n\n// Run this once from the editor to give existing rows the banner layout.\n// It keeps a copy of the old tab (\"Log backup ...\") that you can delete when you're happy.\nfunction reformatLog() {\n  const ss = SpreadsheetApp.getActiveSpreadsheet();\n  const sheet = ss.getSheetByName(TAB);\n  if (!sheet) throw new Error('No \"' + TAB + '\" tab found.');\n  const tz = ss.getSpreadsheetTimeZone();\n  ensureHeader(sheet);\n  const last = sheet.getLastRow();\n  if (last < 2) return;\n\n  const values = sheet.getRange(2, 1, last - 1, COLS).getValues();\n  const data = [];\n  values.forEach((r, i) => {\n    if (String(r[1]).trim() === \"\") return; // banner and blank rows have no exercise name\n    const row = r.slice();\n    row[0] = dateText(row[0], tz);\n    data.push({ row, i });\n  });\n  data.sort((a, b) => (a.row[0] < b.row[0] ? -1 : a.row[0] > b.row[0] ? 1 : a.i - b.i));\n\n  const groups = [];\n  const perDate = {};\n  let cur = null;\n  data.forEach(({ row }) => {\n    const key = row[9] ? String(row[9]) : row[0];\n    if (!cur || cur.key !== key) {\n      perDate[row[0]] = (perDate[row[0]] || 0) + 1;\n      cur = { key, d: row[0], n: perDate[row[0]], rows: [] };\n      groups.push(cur);\n    }\n    cur.rows.push(row);\n  });\n  const blocks = groups.map((g, i) => makeBlock(g.d, g.n, g.rows, i > 0, tz));\n\n  sheet.copyTo(ss).setName(\"Log backup \" + Utilities.formatDate(new Date(), tz, \"yyyy-MM-dd HH-mm\"));\n  sheet.getRange(2, 1, Math.max(sheet.getMaxRows() - 1, 1), COLS).clear();\n  writeBlocks(sheet, blocks);\n}\n\n// ---- validation and safety ----\n\n// Compares two strings without stopping at the first difference.\nfunction safeEqual(a, b) {\n  const x = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(a));\n  const y = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(b));\n  let diff = x.length ^ y.length;\n  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];\n  return diff === 0;\n}\n\n// Returns a cleaned 9-value row, or null if anything is off.\nfunction cleanRow(r) {\n  if (!Array.isArray(r) || r.length < 9 || r.length > 12) return null;\n  const date = String(r[0]);\n  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || isNaN(Date.parse(date))) return null;\n  const name = cleanText(r[1], 60);\n  const set = intIn(r[2], 1, 100);\n  const reps = intIn(r[3], 1, 1000);\n  const weight = r[4] === \"\" || r[4] === null ? \"\" : numIn(r[4], 0, 5000);\n  const unit = String(r[5]);\n  const volume = numIn(r[6], 0, 5000000);\n  const mins = r[7] === \"\" || r[7] === null || r[7] === undefined ? \"\" : numIn(r[7], 0, 1440);\n  const id = String(r[8]);\n  if (!name || set === null || reps === null || weight === null || volume === null || mins === null) return null;\n  if (unit !== \"lb\" && unit !== \"kg\") return null;\n  if (!/^[A-Za-z0-9._-]{1,64}$/.test(id)) return null;\n  return [date, name, set, reps, weight, unit, volume, mins, id];\n}\n\nfunction cleanText(v, max) {\n  const t = String(v).replace(/[\\u0000-\\u001f\\u007f]/g, \"\").trim();\n  return t && t.length <= max ? t : null;\n}\n\nfunction numIn(v, lo, hi) {\n  const n = typeof v === \"number\" ? v : (typeof v === \"string\" && v.trim() !== \"\" ? Number(v) : NaN);\n  return isFinite(n) && n >= lo && n <= hi ? n : null;\n}\n\nfunction intIn(v, lo, hi) {\n  const n = numIn(v, lo, hi);\n  return n !== null && Math.floor(n) === n ? n : null;\n}\n\n// ---- helpers ----\n\nfunction makeBlock(d, n, setRows, withSpacer, tz) {\n  const label = d + \" #\" + n;\n  const rows = [];\n  if (withSpacer) rows.push(new Array(COLS).fill(\"\"));\n  const bannerIdx = rows.length;\n  const banner = new Array(COLS).fill(\"\");\n  banner[0] = bannerText(d, n, setRows, tz);\n  rows.push(banner);\n  setRows.forEach(r => {\n    const out = [];\n    for (let i = 0; i < 9; i++) out.push(r[i] === undefined || r[i] === null ? \"\" : r[i]);\n    out[0] = d;\n    out.push(label);\n    rows.push(out);\n  });\n  return { rows, bannerIdx };\n}\n\nfunction writeBlocks(sheet, blocks) {\n  const start = Math.max(sheet.getLastRow(), 1) + 1;\n  const values = [];\n  const bannerRows = [];\n  blocks.forEach(b => {\n    bannerRows.push(start + values.length + b.bannerIdx);\n    b.rows.forEach(r => values.push(r));\n  });\n  const area = sheet.getRange(start, 1, values.length, COLS);\n  area.setBackground(null).setFontColor(null).setFontWeight(\"normal\");\n  // Plain-text format on the text columns, so a value like \"=1+1\" is stored as text and never runs as a formula.\n  [1, 2, 6, 9, 10].forEach(c => sheet.getRange(start, c, values.length, 1).setNumberFormat(\"@\"));\n  area.setValues(values);\n  bannerRows.forEach(r => {\n    sheet.getRange(r, 1, 1, COLS).setBackground(BANNER_BG).setFontColor(BANNER_FG).setFontWeight(\"bold\");\n  });\n}\n\nfunction bannerText(d, n, setRows, tz) {\n  const [y, m, day] = d.split(\"-\").map(Number);\n  const pretty = Utilities.formatDate(new Date(y, m - 1, day, 12), tz, \"EEE, MMM d, yyyy\");\n  const names = {};\n  const totals = {};\n  let mins = \"\";\n  setRows.forEach(r => {\n    names[String(r[1]).toLowerCase()] = true;\n    const unit = r[5] || \"\";\n    totals[unit] = (totals[unit] || 0) + (Number(r[6]) || 0);\n    if (mins === \"\" && r[7] !== \"\" && r[7] !== undefined && r[7] !== null) mins = Number(r[7]);\n  });\n  const ex = Object.keys(names).length;\n  const vol = Object.keys(totals).map(u => commas(Math.round(totals[u])) + \" \" + u).join(\" + \");\n  const parts = [pretty, \"Workout \" + n, ex + (ex === 1 ? \" exercise\" : \" exercises\"), setRows.length + (setRows.length === 1 ? \" set\" : \" sets\"), vol];\n  if (mins !== \"\" && !isNaN(mins)) parts.push(mins + \" min\");\n  return parts.join(\"  ·  \");\n}\n\nfunction workoutsPerDate(sheet, tz) {\n  const last = sheet.getLastRow();\n  const counts = {};\n  if (last < 2) return counts;\n  const vals = sheet.getRange(2, 1, last - 1, COLS).getValues();\n  const seen = {};\n  vals.forEach(r => {\n    if (String(r[1]).trim() === \"\") return;\n    const d = dateText(r[0], tz);\n    const key = d + \"|\" + (r[9] ? String(r[9]) : \"older\");\n    if (!seen[key]) { seen[key] = true; counts[d] = (counts[d] || 0) + 1; }\n  });\n  return counts;\n}\n\nfunction dateText(v, tz) {\n  if (Object.prototype.toString.call(v) === \"[object Date]\") return Utilities.formatDate(v, tz, \"yyyy-MM-dd\");\n  return String(v);\n}\n\nfunction commas(n) {\n  return String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g, \",\");\n}\n\nfunction ensureHeader(sheet) {\n  const current = sheet.getRange(1, 1, 1, COLS).getValues()[0];\n  if (current.join(\"|\") !== HEADER.join(\"|\")) {\n    sheet.getRange(1, 1, 1, COLS).setValues([HEADER]).setFontWeight(\"bold\");\n    sheet.setFrozenRows(1);\n  }\n  if (!sheet.isColumnHiddenByUser(9)) sheet.hideColumns(9);\n}\n\nfunction reply(obj) {\n  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);\n}\n";
const SETKEY="liftlog:setup";
const ACCENTS={blue:["#2B4BD8","Blue"],green:["#1B7F4B","Green"],orange:["#B85400","Orange"],purple:["#7B3FD1","Purple"],red:["#C2263A","Red"]};
let setup=load(SETKEY,null);if(!setup||typeof setup!=="object")setup={};
const HEX6=/^#[0-9A-Fa-f]{6}$/;
setup={status:setup.status==="skipped"||setup.status==="done"?setup.status:"",
  name:typeof setup.name==="string"?setup.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,30):"",
  custom:HEX6.test(setup.custom||"")?setup.custom.toUpperCase():"#2B4BD8",
  accent:Object.prototype.hasOwnProperty.call(ACCENTS,setup.accent)||(setup.accent==="custom"&&HEX6.test(setup.custom||""))?setup.accent:"blue",
  token:/^[A-Za-z0-9]{24,64}$/.test(setup.token||"")?setup.token:""};
const saveSetup=()=>save(SETKEY,setup);
/* Colour maths for the custom colour wheel */
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const rgbHex=(r,g,b)=>"#"+[r,g,b].map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0")).join("").toUpperCase();
const lumOf=h=>{const [r,g,b]=hexRGB(h).map(c=>{c/=255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
const contrastOf=(a,b)=>{const x=lumOf(a),y=lumOf(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const mixHex=(a,b,t)=>{const A=hexRGB(a),B=hexRGB(b);return rgbHex(A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t)};
function hsvToHex(h,sat,v){
  h=((h%360)+360)%360;const c=v*sat,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return rgbHex((r+m)*255,(g+m)*255,(b+m)*255);
}
function hexToHsv(hex){
  const [r,g,b]=hexRGB(hex).map(x=>x/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  let h=0;if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}
  return [h,mx?d/mx:0,mx];
}
// Any colour must stay readable: darken it for the light theme and lighten it for the dark theme until text on it has enough contrast.
function accentPair(hex){
  let l=hex;for(let t=0;t<=1.0001;t+=.04){l=mixHex(hex,"#000000",t);if(contrastOf(l,"#FFFFFF")>=4.5)break}
  let d=hex;for(let t=0;t<=1.0001;t+=.04){d=mixHex(hex,"#FFFFFF",t);if(contrastOf(d,"#1B212A")>=4.5)break}
  return [l,d];
}
const onColor=h=>contrastOf(h,"#FFFFFF")>=contrastOf(h,"#0E1320")?"#FFFFFF":"#0E1320";
const accentCard=()=>setup.accent==="custom"?accentPair(setup.custom)[0]:(ACCENTS[setup.accent]||ACCENTS.blue)[0];

function makeToken(){ // 40 random letters and digits from the browser's secure random source
  const a="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",buf=new Uint8Array(64);let t="";
  while(t.length<40){crypto.getRandomValues(buf);for(const b of buf){if(b<248&&t.length<40)t+=a[b%62]}}
  return t;
}
function scriptText(){
  if(!setup.token){setup.token=makeToken();saveSetup()} // kept until connected, so re-copying always matches
  return SCRIPT_TEMPLATE.replace('const TOKEN = "CHANGE-THIS-TO-A-LONG-RANDOM-STRING";',()=>'const TOKEN = "'+setup.token+'";');
}
function drawPersonal(){
  const root=document.documentElement;root.dataset.accent=setup.accent;
  if(setup.accent==="custom"){
    const [l,d]=accentPair(setup.custom);
    root.style.setProperty("--cl",l);root.style.setProperty("--ocl",onColor(l));root.style.setProperty("--cd",d);root.style.setProperty("--ocd",onColor(d));
  }
  const hr=new Date().getHours(),g=hr<12?"Good morning":hr<18?"Good afternoon":"Good evening",hi=$("hello");
  hi.hidden=!setup.name;hi.textContent=setup.name?g+", "+setup.name:"";
  $("persstat").textContent=(setup.name||"No name set")+" · "+(setup.accent==="custom"?"Custom":ACCENTS[setup.accent][1]);
  if($("pname").value!==setup.name&&document.activeElement!==$("pname"))$("pname").value=setup.name;
}
function setName(v){setup.name=v.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,30);saveSetup();drawPersonal()}
function colorPicker(box){
  box.textContent="";
  const row=el("div","sw");row.setAttribute("role","group");row.setAttribute("aria-label","Accent color");
  const press=()=>row.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.k===setup.accent));
  Object.keys(ACCENTS).forEach(k=>{
    const b=el("button","");b.type="button";b.dataset.k=k;b.style.background=ACCENTS[k][0];
    b.setAttribute("aria-label",ACCENTS[k][1]);
    b.onclick=()=>{setup.accent=k;saveSetup();drawPersonal();press()};
    row.appendChild(b);
  });
  const cb=el("button","swc");cb.type="button";cb.dataset.k="custom";cb.setAttribute("aria-label","Custom color, open the color wheel");
  row.appendChild(cb);box.appendChild(row);
  const wrap=el("div","wheelbox");wrap.hidden=true;box.appendChild(wrap);
  let [H,S,V]=hexToHsv(setup.custom);
  const ww=el("div","wheelwrap"),wheel=el("div","wheel"),dot=el("div","wdot");
  ww.tabIndex=0;ww.setAttribute("role","group");ww.setAttribute("aria-label","Color wheel. Use the arrow keys to change the color.");
  ww.appendChild(wheel);ww.appendChild(dot);wrap.appendChild(ww);
  const ctl=el("div","wctl"),rng=document.createElement("input");rng.type="range";rng.min="30";rng.max="100";rng.setAttribute("aria-label","Brightness");
  const hexIn=el("input","");hexIn.type="text";hexIn.maxLength=7;hexIn.setAttribute("aria-label","Hex color");hexIn.autocapitalize="off";hexIn.spellcheck=false;
  ctl.appendChild(rng);ctl.appendChild(hexIn);wrap.appendChild(ctl);
  const place=()=>{
    const a=H*Math.PI/180;dot.style.left=(50+S*50*Math.sin(a))+"%";dot.style.top=(50-S*50*Math.cos(a))+"%";
    const hex=hsvToHex(H,S,V);dot.style.background=hex;wheel.style.filter="brightness("+V+")";rng.value=String(Math.round(V*100));
    if(document.activeElement!==hexIn)hexIn.value=hex;
  };
  const apply=()=>{setup.custom=hsvToHex(H,S,V);setup.accent="custom";saveSetup();drawPersonal();press();place()};
  const pick=ev=>{const r=ww.getBoundingClientRect(),dx=ev.clientX-(r.left+r.width/2),dy=ev.clientY-(r.top+r.height/2);
    S=Math.min(1,Math.hypot(dx,dy)/(r.width/2));H=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;apply()};
  ww.addEventListener("pointerdown",ev=>{try{ww.setPointerCapture(ev.pointerId)}catch(e){}pick(ev)});
  ww.addEventListener("pointermove",ev=>{if(ev.buttons&&ww.hasPointerCapture&&ww.hasPointerCapture(ev.pointerId))pick(ev)});
  ww.addEventListener("keydown",ev=>{
    const k=ev.key;if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(k))return;ev.preventDefault();
    if(k==="ArrowLeft")H=(H+355)%360;else if(k==="ArrowRight")H=(H+5)%360;else if(k==="ArrowUp")S=Math.min(1,S+.05);else S=Math.max(0,S-.05);apply();
  });
  rng.addEventListener("input",()=>{V=Number(rng.value)/100;apply()});
  hexIn.addEventListener("input",()=>{const v=hexIn.value.trim().replace(/^#?/,"#");if(HEX6.test(v)){[H,S,V]=hexToHsv(v);apply()}});
  hexIn.addEventListener("blur",place);
  cb.onclick=()=>{
    if(wrap.hidden){wrap.hidden=false;if(setup.accent!=="custom")apply();else place()}
    else wrap.hidden=true;
  };
  press();place();if(setup.accent==="custom")wrap.hidden=false;
}
$("pname").addEventListener("input",()=>{setup.name=$("pname").value.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,30);saveSetup();
  const hi=$("hello");hi.hidden=!setup.name.trim();hi.textContent=setup.name.trim()?"Hello, "+setup.name.trim():""});
$("pname").addEventListener("change",()=>setName($("pname").value));
colorPicker($("psw"));

const wiz=$("wiz"),wbody=$("wbody");let wstep=0;
// Google's script editor isn't in the phone apps, so on a touch device the guide hands the Google part to a computer.
let phoneMode=false;try{phoneMode=matchMedia("(pointer:coarse)").matches}catch(e){}
async function sendScript(msg,ta){
  const txt=scriptText();
  if(navigator.share){
    try{await navigator.share({title:"Lift log script",text:txt});msg.textContent="Sent. Open it on your computer.";return}
    catch(e){if(e&&e.name==="AbortError"){msg.textContent="";return}}
  }
  try{await navigator.clipboard.writeText(txt);ta.hidden=true;msg.textContent="Copied. Paste it into an email or note to yourself, then open that on your computer."}
  catch(e){msg.textContent="Couldn’t copy automatically. Press and hold in the box below, choose Select all, then Copy, and send it to yourself.";ta.hidden=false;ta.value=txt;ta.focus();ta.select()}
}
function openWizard(n){if(phoneMode&&n>=1&&n<=4)n=1;wstep=n;wiz.hidden=false;document.body.style.overflow="hidden";drawWizard()}
function closeWizard(status){
  if(status){setup.status=status;saveSetup()}
  wiz.hidden=true;document.body.style.overflow="";drawPersonal();colorPicker($("psw"));drawCfg();drawSync();render();window.scrollTo(0,0);
}
function wbtn(text,cls,fn){const b=el("button","btn"+(cls?" "+cls:""),text);b.type="button";b.onclick=fn;return b}
function wlist(tag,items){const l=el(tag,"");items.forEach(t=>{const li=el("li","");if(Array.isArray(t)){t.forEach((p,i)=>{if(i%2)li.appendChild(el("b","",p));else if(p)li.appendChild(document.createTextNode(p))})}else li.textContent=t;l.appendChild(li)});return l}
function drawWizard(){
  wbody.textContent="";
  const head=(title,no)=>{if(no)wbody.appendChild(el("p","stepno","Step "+(phoneMode&&no===5?2:no)+" of "+(phoneMode?2:5)));const h2=el("h2","",title);h2.id="wh";h2.tabIndex=-1;wbody.appendChild(h2);return h2};
  const acts=el("div","acts");
  const back=n=>acts.appendChild(wbtn("Back","",()=>{wstep=phoneMode&&n>=1&&n<=4?1:n;drawWizard()}));
  const skip=()=>{const b=wbtn("Skip for now","link",()=>closeWizard("skipped"));acts.appendChild(b)};
  let first;
  if(wstep===0){
    first=head("Welcome to Lift log");
    wbody.appendChild(el("p","","Log your sets, time your workout and see your total volume. Everything stays on your phone."));
    const lab=el("label","","What should we call you? (optional)");lab.htmlFor="wname";wbody.appendChild(lab);
    const inp=el("input","");inp.type="text";inp.id="wname";inp.maxLength=30;inp.autocomplete="given-name";inp.value=setup.name;
    inp.oninput=()=>{setup.name=inp.value.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,30);saveSetup()};
    wbody.appendChild(inp);
    wbody.appendChild(el("p","sub","Pick a color"));const sw=el("div","");wbody.appendChild(sw);colorPicker(sw);
    const sec=el("div","warn");sec.appendChild(el("b","","Private by design. "));sec.appendChild(document.createTextNode("No account, no tracking, no server of ours. Your workouts live on this device, and optionally in a Google Sheet in your own Google account."));wbody.appendChild(sec);
    acts.appendChild(wbtn("Next: save to Google Sheets (optional)","primary",()=>{setName(inp.value);wstep=1;drawWizard()}));
    acts.appendChild(wbtn("Skip, just start lifting","",()=>{setName(inp.value);closeWizard("skipped")}));
  }else if(phoneMode&&wstep>=1&&wstep<=4){
    first=head("Do this part on a computer",1);
    wbody.appendChild(el("p","","Google doesn’t offer its script editor in the phone apps, so this part is done on a computer. It takes about five minutes."));
    const msg=el("p","ok","");msg.setAttribute("aria-live","polite");
    const ta=el("textarea","");ta.readOnly=true;ta.hidden=true;ta.setAttribute("aria-label","Script text");
    wbody.appendChild(wbtn("Send the script to my computer","primary",()=>sendScript(msg,ta)));wbody.appendChild(msg);wbody.appendChild(ta);
    wbody.appendChild(el("p","sub","The script contains your secret token, so send it only to yourself (email, notes, or a message to yourself)."));
    wbody.appendChild(el("p","","Then, on the computer:"));
    wbody.appendChild(wlist("ol",[
      ["Go to ","sheets.new"," to make a new Google Sheet."],
      ["Open ","Extensions → Apps Script",", delete what’s there, paste the script you sent yourself, and press Save."],
      ["Click ","Deploy → New deployment",", click the gear and choose ","Web app",". Set “Execute as” to ","Me"," and “Who has access” to ","Anyone",", then Deploy."],
      ["Click ","Authorize access"," and pick your account. If Google says it “hasn’t verified this app”, that’s normal: click Advanced, then “Go to (your project)”, then Allow."],
      ["Copy the ","Web app URL"," and send it to yourself."]]));
    acts.appendChild(wbtn("I have the URL","primary",()=>{wstep=5;drawWizard()}));
    back(0);skip();
    acts.appendChild(wbtn("I’m on a computer right now","link",()=>{phoneMode=false;wstep=1;drawWizard()}));
  }else if(wstep===1){
    first=head("Make a Google Sheet",1);
    wbody.appendChild(el("p","","Your workouts will be saved into a sheet you own. It takes about five minutes, once."));
    const a=el("a","btn primary","Open a new Google Sheet");a.href="https://sheets.new";a.target="_blank";a.rel="noopener";
    wbody.appendChild(a);
    wbody.appendChild(el("p","","Name it anything you like, for example “Lift log”. Leave it empty, the app fills it in."));
    acts.appendChild(wbtn("Next","primary",()=>{wstep=2;drawWizard()}));back(0);skip();
  }else if(wstep===2){
    first=head("Open the script editor",2);
    wbody.appendChild(wlist("ol",[["In your new sheet, open the ","Extensions"," menu, then tap ","Apps Script"],"A code editor opens. Select everything in it and delete it so it’s empty."]));
    acts.appendChild(wbtn("Next","primary",()=>{wstep=3;drawWizard()}));back(1);skip();
  }else if(wstep===3){
    first=head("Copy and paste the script",3);
    wbody.appendChild(el("p","","Tap the button, then paste into the empty editor and press Save (the disk icon). Your own secret token is already inside the script."));
    const msg=el("p","ok","");msg.setAttribute("aria-live","polite");
    const copy=wbtn("Copy script","primary",async()=>{
      const txt=scriptText();
      try{await navigator.clipboard.writeText(txt);msg.textContent="Copied. Paste it into the editor.";ta.hidden=true}
      catch(e){msg.textContent="Couldn’t copy automatically. Press and hold in the box below, choose Select all, then Copy.";ta.hidden=false;ta.value=txt;ta.focus();ta.select()}
    });
    wbody.appendChild(copy);wbody.appendChild(msg);
    const ta=el("textarea","");ta.readOnly=true;ta.hidden=true;ta.setAttribute("aria-label","Script text");wbody.appendChild(ta);
    acts.appendChild(wbtn("Next","primary",()=>{wstep=4;drawWizard()}));back(2);skip();
  }else if(wstep===4){
    first=head("Deploy it",4);
    wbody.appendChild(wlist("ol",[
      ["Tap ","Deploy"," (top right), then ","New deployment","."],
      ["Tap the gear next to “Select type” and choose ","Web app","."],
      ["Set “Execute as” to ","Me"," and “Who has access” to ","Anyone","."],
      ["Tap ","Deploy",", then ","Authorize access"," and pick your Google account."],
      ["Copy the ","Web app URL","."]]));
    const w=el("div","warn");w.appendChild(el("b","","Google will say “hasn’t verified this app”. "));
    w.appendChild(document.createTextNode("That’s normal: the script is your own, running in your own account. Tap Advanced, then “Go to (your project name)”, then Allow."));wbody.appendChild(w);
    wbody.appendChild(el("p","sub","“Anyone” only means the address works from your phone. Nothing is saved unless the request has your secret token."));
    acts.appendChild(wbtn("I have the URL","primary",()=>{wstep=5;drawWizard()}));back(3);skip();
  }else{
    first=head("Connect",5);
    wbody.appendChild(el("p","",phoneMode?"Paste the Web app URL you sent yourself from the computer. It ends in /exec.":"Paste the Web app URL you copied. It ends in /exec."));
    const inp=el("input","");inp.type="text";inp.setAttribute("inputmode","url");inp.autocapitalize="off";inp.autocomplete="off";inp.spellcheck=false;inp.placeholder="https://script.google.com/macros/s/…/exec";inp.setAttribute("aria-label","Web app URL");
    wbody.appendChild(inp);
    const msg=el("p","","");msg.setAttribute("aria-live","polite");wbody.appendChild(msg);
    const go=wbtn("Test and connect","primary",async()=>{
      const url=inp.value.trim();
      if(!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)){msg.textContent="That doesn’t look like the Web app URL. It starts with https://script.google.com and ends with /exec.";return}
      if(!setup.token){msg.textContent="Go back to “Copy and paste the script” first, so the script and the app share a secret.";return}
      const prev={...cfg};cfg.url=url;cfg.token=setup.token;go.disabled=true;msg.className="";msg.textContent="Testing…";
      try{
        await post([]);save(CKEY,cfg);setup.token="";setup.status="done";saveSetup();drawCfg();drawSync();drawHealth();
        msg.className="ok";msg.textContent="Connected. Your sets will save to your sheet when you tap Finish.";
        if(!phoneMode)wbody.insertBefore((()=>{const w=el("p","warn","This connects the device you’re using right now. To use your phone too, run this guide on your phone and use this computer only for the script steps.");return w})(),acts);
        acts.textContent="";acts.appendChild(wbtn("Start lifting","primary",()=>closeWizard("done")));
      }catch(err){
        cfg=prev;go.disabled=false;msg.className="";
        const c=err&&err.code;
        msg.textContent=c==="bad_token"?"The script is reachable, but its secret doesn’t match this app. Go back one step, copy the script again, replace everything in the editor, save, then Deploy → Manage deployments → pencil → Version: New version → Deploy."
          :c==="bad_response"?"That address didn’t answer like your script. Check that you copied the Web app URL (ends in /exec) and that “Who has access” is Anyone."
          :c==="script_error"?describe(err)
          :"Couldn’t reach it. Check your connection, and that “Who has access” is set to Anyone.";
      }
    });
    acts.appendChild(go);back(4);skip();
  }
  wbody.appendChild(acts);
  if(first)first.focus({preventScroll:true});wiz.scrollTop=0;
}
$("cfgwiz").onclick=()=>openWizard(1);
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!wiz.hidden)closeWizard("skipped")});
function maybeWizard(){if(!setup.status&&!(cfg.url&&cfg.token)&&!entries.length)openWizard(0)}

/* Welcome splash: shown every time the app opens */
const SPLASH_COLORS={blue:["#2B4BD8","#6C3BE0","#12B5CB","#3B82F6"],green:["#1B7F4B","#0EA5A4","#65A30D","#059669"],orange:["#B85400","#D97706","#DC2626","#E11D48"],purple:["#7B3FD1","#DB2777","#4F46E5","#0891B2"],red:["#C2263A","#EA580C","#C026D3","#6D28D9"]};
const splash=$("splash"),mainEl=document.querySelector("main");
function drawSplash(){
  let cols=SPLASH_COLORS[setup.accent]||SPLASH_COLORS.blue;
  if(setup.accent==="custom"){const [hh,ss,vv]=hexToHsv(setup.custom),sat=Math.max(ss,.55),val=Math.min(Math.max(vv,.45),.8);cols=[0,40,-40,80].map(o=>hsvToHex(hh+o,sat,val))}
  cols.forEach((c,i)=>splash.style.setProperty("--g"+(i+1),c));
  const hr=new Date().getHours(),g=hr<12?"Good morning":hr<18?"Good afternoon":"Good evening";
  $("sphello").textContent=setup.name?g+", "+setup.name:"Welcome";
  const logged=entries.filter(e=>e.reps>0),days=new Set(logged.map(e=>e.date));
  const live=!!timer.start||(timer.acc>0&&!isEnded());
  $("sptag").textContent=live?"Workout in progress":(days.size?"Ready when you are.":"Track every set. Own every session.");
  const st=$("spstats");st.textContent="";
  if(live)st.appendChild(el("span","",dur(elapsed())+" on the clock"));
  if(days.size){
    const last=[...days].sort().pop(),items=logged.filter(e=>e.date===last);
    st.appendChild(el("span","",days.size+(days.size===1?" workout":" workouts")+" logged"));
    st.appendChild(el("span","","Last: "+shortDate(last)+" · "+volLabel(items)));
  }
  $("splashgo").textContent=live?"Back to workout":(days.size?"Start lifting":"Get started");
  mainEl.inert=true;mainEl.setAttribute("aria-hidden","true");document.body.style.overflow="hidden";
  $("splashgo").focus({preventScroll:true});
}
function dismissSplash(){
  if(splash.dataset.done)return;splash.dataset.done="1";
  mainEl.inert=false;mainEl.removeAttribute("aria-hidden");
  splash.classList.add("out");document.body.style.overflow=wiz.hidden?"":"hidden";
  setTimeout(()=>{splash.hidden=true},500);
  const next=wiz.hidden?(woOpen?$("pause"):$("hero").querySelector("button")):document.getElementById("wh");if(next)next.focus({preventScroll:true});
}
splash.addEventListener("click",dismissSplash);
document.addEventListener("keydown",ev=>{if(!splash.dataset.done&&!splash.hidden&&(ev.key==="Enter"||ev.key===" "||ev.key==="Escape")){ev.preventDefault();ev.stopImmediatePropagation();dismissSplash()}},true);

/* Data health, backup, import and restore */
let persisted=null,lastBackup=load(BKEY,0);
async function askPersist(){
  try{
    if(navigator.storage&&navigator.storage.persisted){
      persisted=await navigator.storage.persisted();
      if(!persisted&&navigator.storage.persist)persisted=await navigator.storage.persist();
    }
  }catch(e){}
  drawHealth();
}
function drawHealth(){
  const total=entries.length,pending=entries.filter(e=>e.reps>0&&!synced.has(e.id)).length,linked=!!(cfg.url&&cfg.token);
  const rp=runs.filter(r=>!runSynced.has(r.id)).length;
  $("hstat").textContent=total+(total===1?" set":" sets")+", "+runs.length+(runs.length===1?" run":" runs")+(linked?(pending||rp?" · "+(pending+rp)+" not in sheet yet":" · all in sheet"):" · sheet not connected");
  $("hdetail").textContent="Persistent storage: "+(persisted===true?"on":persisted===false?"off (the browser may clear this data if space runs low or the app goes unused for a long time)":"unknown")+". App version: "+APP_VERSION+". Last backup file: "+(lastBackup?new Date(lastBackup).toLocaleDateString():"never")+". Backups contain your workouts only, never your token.";
  $("brest").hidden=!linked;
}
function backupJSON(){
  return JSON.stringify({app:"liftlog",version:2,exported:new Date().toISOString(),runs,weights,sessions,training:tcfg,entries:entries.map(e=>({id:e.id,date:e.date,name:e.name,reps:e.reps,weight:e.weight,unit:e.unit,ts:e.ts,...(e.bw?{bw:true}:{}),...(e.ss?{ss:e.ss}:{})}))},null,1);
}
async function deliver(file,sharedMsg){
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"Lift log backup"});return sharedMsg||"Shared. Keep it somewhere safe, like Files, Drive or an email to yourself."}
  }catch(e){if(e&&e.name==="AbortError")return ""}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  return "Saved to your downloads.";
}
async function sendBackup(sharedMsg){
  if(!entries.length&&!runs.length&&!weights.length){$("hmsg").textContent="Nothing to back up yet.";return}
  const file=new File([backupJSON()],"lift-log-backup-"+todayKey()+".json",{type:"application/json"});
  const m=await deliver(file,sharedMsg);
  if(m){lastBackup=Date.now();save(BKEY,lastBackup);drawHealth()}
  $("hmsg").textContent=m;
}
$("bexp").onclick=()=>sendBackup();
// The viewer page lives next to the app. The file goes from your phone to your computer by whatever route you choose; nothing is uploaded by the app.
const viewerURL=(()=>{try{return new URL("view.html",location.href).href}catch(e){return "view.html"}})();
$("vurl").textContent=viewerURL;
$("bsend").onclick=()=>sendBackup("Sent. On your computer, open the viewer page and drop this file on it.");
$("bcopyv").onclick=async()=>{
  try{await navigator.clipboard.writeText(viewerURL);$("hmsg").textContent="Viewer link copied. Open it on your computer."}
  catch(e){$("hmsg").textContent="Couldn’t copy automatically. The link is shown above."}
};
// Only known fields are accepted, with strict types and ranges, so a bad file can't put anything odd in your history.
function cleanEntry(o){
  if(!o||typeof o!=="object")return null;
  const id=String(o.id==null?"":o.id),date=String(o.date==null?"":o.date);
  if(!/^[A-Za-z0-9._-]{1,64}$/.test(id)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date)))return null;
  const name=String(o.name==null?"":o.name).replace(/[\u0000-\u001f\u007f]/g,"").trim();
  if(!name||name.length>60)return null;
  const num=(v,lo,hi)=>{if(v===null||v===undefined||v==="")return null;const n=typeof v==="number"?v:Number(v);return isFinite(n)&&n>=lo&&n<=hi?n:undefined};
  const reps=num(o.reps,0,1000),weight=num(o.weight,0,5000);
  if(reps===undefined||weight===undefined)return null;
  const unit=o.unit==="kg"?"kg":o.unit==="lb"?"lb":null;if(!unit)return null;
  return {id,date,name,reps:reps===null?null:Math.round(reps),weight,unit,ts:isFinite(o.ts)?Number(o.ts):0,...(o.bw===true?{bw:true}:{}),...(typeof o.ss==="string"&&/^[A-Za-z0-9]{1,12}$/.test(o.ss)?{ss:o.ss}:{})};
}
function mergeEntries(list){
  const have=new Set(entries.map(e=>e.id));let added=0,dupes=0,bad=0;
  list.forEach(o=>{const e=cleanEntry(o);if(!e){bad++;return}if(have.has(e.id)){dupes++;return}have.add(e.id);entries.push(e);added++});
  return {added,dupes,bad};
}
$("bimp").onclick=()=>$("impfile").click();
$("impfile").onchange=async ev=>{
  const f=ev.target.files&&ev.target.files[0];ev.target.value="";if(!f)return;
  const msg=$("hmsg");
  if(f.size>5e6){msg.textContent="That file is too large to be a Lift log backup.";return}
  let data;try{data=JSON.parse(await f.text())}catch(e){msg.textContent="That file isn’t a Lift log backup.";return}
  if(!data||data.app!=="liftlog"||!Array.isArray(data.entries)||data.entries.length>100000){msg.textContent="That file isn’t a Lift log backup.";return}
  const r=mergeEntries(data.entries),x=mergeExtra(data);saveEntries();render();
  msg.textContent="Imported "+r.added+(r.added===1?" set":" sets")+", "+x.runs+(x.runs===1?" run":" runs")+" and "+x.weights+(x.weights===1?" weigh-in":" weigh-ins")+". "+r.dupes+" sets already on this device"+(r.bad?", "+r.bad+" skipped as invalid":"")+".";
};
$("brest").onclick=async()=>{
  const msg=$("hmsg");msg.textContent="Reading your sheet…";
  try{
    let offset=0,total=Infinity;const r={added:0,dupes:0,bad:0};
    while(offset<total){
      const j=await call({action:"export",offset,limit:2000});
      const rows=Array.isArray(j.rows)?j.rows:[];total=Number(j.total)||0;
      const list=rows.map((x,i)=>{
        const d=String(x[0]),p=d.split("-").map(Number);
        return {id:x[8],date:d,name:x[1],reps:x[3],weight:x[4],bw:x[4]===""||x[4]===null,unit:x[5],ts:new Date(p[0],(p[1]||1)-1,p[2]||1,12).getTime()+offset+i};
      });
      const m=mergeEntries(list);r.added+=m.added;r.dupes+=m.dupes;r.bad+=m.bad;
      list.forEach(o=>{if(/^[A-Za-z0-9._-]{1,64}$/.test(String(o.id)))synced.add(String(o.id))}); // these are in the sheet by definition
      if(!rows.length)break;offset+=2000;
    }
    save(SKEY,[...synced]);saveEntries();
    const rx=await restoreRuns(true),rr=rx&&rx.added;render();
    msg.textContent="Restored "+r.added+(r.added===1?" set":" sets")+(rx===null?"":" and "+rr+(rr===1?" run":" runs"))+" from your sheet. "+r.dupes+" sets were already on this device"+(r.bad?", "+r.bad+" skipped":"")+"."+(rx===null?" "+OLD_SCRIPT:"");
  }catch(err){msg.textContent=describe(err)}
};
$("bannerx").onclick=()=>{$("banner").hidden=true};
$("cfgsave").parentNode.appendChild(confirmBtn("Forget this connection","Tap again to remove the URL and token from this device",()=>{
  cfg={url:"",token:"",sheetUrl:""};save(CKEY,cfg);drawCfg();drawSync();drawHealth();
  $("cfgmsg").textContent="Removed from this device. Your sheet and script are untouched.";
}));

/* Spreadsheet export (CSV opens in Google Sheets, Excel, Numbers) */
/* Last time + share */
function shortDate(d){const [y,m,day]=d.split("-").map(Number);return new Date(y,m-1,day).toLocaleDateString(undefined,{month:"short",day:"numeric"})}
function setsLine(items,max){
  const units=[...new Set(items.map(e=>e.unit))],cap=max||8;
  const anyBW=items.some(e=>e.bw);
  const parts=items.slice(0,cap).map(e=>anyBW?e.reps+" × "+wTxt(e):e.reps+" × "+wfmt(e.weight||0)+(units.length>1?" "+e.unit:""));
  let t=parts.join(", ")+(units.length===1&&!anyBW?" "+units[0]:"");
  if(items.length>cap)t+=" +"+(items.length-cap)+" more";
  return t;
}
function lastTime(name){
  const n=name.toLowerCase(),t=todayKey();
  const prior=entries.filter(e=>e.date<t&&e.name.toLowerCase()===n&&e.reps>0);
  if(!prior.length)return null;
  const d=prior.reduce((m,e)=>e.date>m?e.date:m,"");
  return {date:d,sets:prior.filter(e=>e.date===d).sort((a,b)=>a.ts-b.ts)};
}
function todaySets(){return entries.filter(e=>e.date===todayKey()&&e.reps>0).sort((a,b)=>a.ts-b.ts)}
function workoutText(){
  const td=todaySets(),gs=groups(td),[y,m,d]=todayKey().split("-").map(Number);
  const lines=[dayName(ended&&ended.day)+" · "+new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}),
    dur(ended?ended.ms:0)+" · "+td.length+" sets · "+fmt(sum(td,unit))+" "+unit,""];
  gs.forEach(g=>lines.push(g.name+": "+setsLine(g.items,99)));
  return lines.join("\n");
}
function drawCard(){
  const td=todaySets(),gs=groups(td),[y,m,d]=todayKey().split("-").map(Number);
  const W=1080,P=72,INK="#151A22",MUTED="#5F6B7A",ACC=accentCard();
  const cond=(w,s)=>w+" "+s+"px 'Barlow Condensed','Arial Narrow',sans-serif";
  const body=(w,s)=>w+" "+s+"px Barlow,system-ui,-apple-system,'Segoe UI',sans-serif";
  const c=document.createElement("canvas"),x=c.getContext("2d");
  const wrap=(text,f,maxW)=>{x.font=f;const out=[];let line="";text.split(" ").forEach(w=>{const t=line?line+" "+w:w;if(x.measureText(t).width>maxW&&line){out.push(line);line=w}else line=t});if(line)out.push(line);return out};
  const blocks=gs.map(g=>({name:g.name,vol:fmt(sum(g.items,unit))+" "+unit,lines:wrap(setsLine(g.items,99),body("500",34),W-2*P-20)}));
  let H=700;blocks.forEach(b=>{H+=70+b.lines.length*46+34});H+=110;
  c.width=W;c.height=H;
  x.fillStyle="#fff";x.fillRect(0,0,W,H);x.fillStyle=ACC;x.fillRect(0,0,20,H);
  x.textBaseline="alphabetic";x.textAlign="left";
  x.fillStyle=INK;x.font=cond("700",64);x.fillText(dayName(ended&&ended.day)+" done",P,130);
  x.fillStyle=MUTED;x.font=body("500",34);
  x.fillText(new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"}),P,186);
  x.fillStyle=INK;x.font=cond("700",190);x.fillText(fmt(sum(td,unit))+" "+unit,P,380);
  x.fillStyle=MUTED;x.font=body("500",34);x.fillText("Total volume lifted",P,450);
  [[dur(ended?ended.ms:0),"Time"],[td.length,"Sets"],[gs.length,"Exercises"]].forEach(([v,l],i)=>{
    const cx=P+i*320;x.fillStyle=INK;x.font=cond("700",84);x.fillText(String(v),cx,550);
    x.fillStyle=MUTED;x.font=body("500",30);x.fillText(l,cx,594);
  });
  x.fillStyle="#D3D8DF";x.fillRect(P,640,W-2*P,3);
  let yy=700;
  blocks.forEach(b=>{
    x.fillStyle=INK;x.font=cond("700",48);x.textAlign="left";x.fillText(b.name,P,yy+40);
    x.textAlign="right";x.font=cond("600",42);x.fillText(b.vol,W-P,yy+40);x.textAlign="left";
    x.fillStyle=MUTED;x.font=body("500",34);
    b.lines.forEach((ln,i)=>x.fillText(ln,P,yy+92+i*46));
    yy+=70+b.lines.length*46+34;
  });
  x.fillStyle=MUTED;x.font=body("500",28);x.fillText("Lift log",P,H-44);
  return c;
}
async function shareWorkout(){
  const msg=$("sharemsg");msg.textContent="";
  const text=workoutText();let file=null;
  try{
    const blob=await new Promise(r=>drawCard().toBlob(r,"image/png"));
    if(blob)file=new File([blob],"workout-"+todayKey()+".png",{type:"image/png"});
  }catch(e){}
  try{
    if(file&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text});msg.textContent="Shared.";return}
    if(navigator.share){await navigator.share({text});msg.textContent="Shared the text summary.";return}
  }catch(e){if(e&&e.name==="AbortError")return}
  try{await navigator.clipboard.writeText(text);msg.textContent="Copied the summary. Paste it anywhere."}
  catch(e){
    if(file){const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();msg.textContent="Saved the image."}
    else msg.textContent="Sharing isn’t available here."
  }
}
$("sharebtn").onclick=shareWorkout;

function csv(){
  const q=v=>{v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const rows=[["Date","Exercise","Set","Reps","Weight","Unit","Volume"]],cnt={};
  entries.slice().sort((a,b)=>a.date===b.date?a.ts-b.ts:(a.date<b.date?-1:1)).forEach(e=>{
    const k=e.date+"|"+e.name.toLowerCase();cnt[k]=(cnt[k]||0)+1;
    rows.push([e.date,e.name,cnt[k],e.reps??"",e.weight??"",e.unit,+((e.reps||0)*(e.weight||0)).toFixed(2)]);
  });
  return rows.map(r=>r.map(q).join(",")).join("\n");
}
$("exp").onclick=async()=>{
  if(!entries.length){$("expmsg").textContent="Log a set first, then export.";return}
  const name="lift-log-"+todayKey()+".csv",file=new File([csv()],name,{type:"text/csv"});
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"Lift log"});$("expmsg").textContent="Shared.";return}
    const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();
    $("expmsg").textContent="Saved to your downloads.";
  }catch(e){if(e&&e.name!=="AbortError")$("expmsg").textContent="Export didn’t work here."}
};

/* ===== 1.9: Home, workout mode, Lifts, Runs, Weight, Summary ===== */
const RUNKEY="liftlog:runs",WTKEY="liftlog:weights",SESKEY="liftlog:sessions",TRKEY="liftlog:train",PICKKEY="liftlog:pick";
const DEF_DAYS=["Chest","Back","Shoulders","Legs"],RTYPES=["Easy","Long","Intervals","Tempo","Ruck","2-mile test","Other"];
const LB=0.45359237;
const arrOf=v=>Array.isArray(v)?v:[];
const DATE_RE=/^\d{4}-\d{2}-\d{2}$/,ID_RE=/^[A-Za-z0-9._-]{1,64}$/;
function cleanRun(o){
  if(!o||typeof o!=="object")return null;
  const id=String(o.id==null?"":o.id),date=String(o.date==null?"":o.date),dist=Number(o.dist),sec=Number(o.sec),hr=o.hr==null?null:Number(o.hr);
  if(!ID_RE.test(id)||!DATE_RE.test(date)||!(dist>0&&dist<1000)||!(sec>0&&sec<864000))return null;
  return {id,date,type:RTYPES.includes(o.type)?o.type:"Other",dist,sec:Math.round(sec),hr:hr>0&&hr<260?Math.round(hr):null};
}
function cleanWeight(o){
  if(!o||typeof o!=="object")return null;
  const id=String(o.id==null?"":o.id),date=String(o.date==null?"":o.date),lb=Number(o.lb),bf=o.bf==null?null:Number(o.bf);
  if(!ID_RE.test(id)||!DATE_RE.test(date)||!(lb>=20&&lb<=1500))return null;
  return {id,date,lb,bf:bf>=1&&bf<=70?bf:null};
}
function cleanSession(o){
  if(!o||typeof o!=="object")return null;
  const date=String(o.date==null?"":o.date),ms=Number(o.ms)||0;
  if(!DATE_RE.test(date)||ms<0||ms>864e5)return null;
  return Number.isInteger(o.day)&&o.day>=0&&o.day<4?{date,ms,day:o.day}:{date,ms};
}
let runs=arrOf(load(RUNKEY,[])).map(cleanRun).filter(Boolean);
let weights=arrOf(load(WTKEY,[])).map(cleanWeight).filter(Boolean);
let sessions=arrOf(load(SESKEY,[])).map(cleanSession).filter(Boolean);
let tcfg=load(TRKEY,{});if(!tcfg||typeof tcfg!=="object")tcfg={};
tcfg={maxHr:tcfg.maxHr>=100&&tcfg.maxHr<=240?Math.round(tcfg.maxHr):208,goal:tcfg.goal>=20&&tcfg.goal<=1500?Number(tcfg.goal):null,
  target:typeof tcfg.target==="string"&&/^\d{1,2}:\d{2}$/.test(tcfg.target)?tcfg.target:"14:00",
  days:Array.isArray(tcfg.days)&&tcfg.days.length===4&&tcfg.days.every(d=>typeof d==="string"&&d.trim())?tcfg.days.map(d=>d.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,24)):DEF_DAYS.slice()};
let dayPick=load(PICKKEY,null),tab="home",wkOff=0;

const dkey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const kdate=k=>{const[y,m,d]=k.split("-").map(Number);return new Date(y,m-1,d)};
const addDays=(k,n)=>{const d=kdate(k);d.setDate(d.getDate()+n);return dkey(d)};
const weekStart=k=>{const d=kdate(k);d.setDate(d.getDate()-(d.getDay()+6)%7);return dkey(d)};
const dnum=k=>Math.round(kdate(k).getTime()/864e5);
const nkey=n=>{const d=new Date(n*864e5+432e5);return d.getUTCFullYear()+"-"+pad(d.getUTCMonth()+1)+"-"+pad(d.getUTCDate())};
const longDate=k=>kdate(k).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"});
const bw=lb=>unit==="kg"?lb*LB:lb;
const bwIn=v=>unit==="kg"?v/LB:v;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtT=sec=>{sec=Math.round(sec);const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h?h+":"+pad(m)+":"+pad(s):m+":"+pad(s)};
const parseT=s=>{s=String(s||"").trim();if(!s)return null;const p=s.split(":").map(Number);if(p.some(x=>isNaN(x)||x<0))return null;if(p.length===1)return p[0]*60;let t=0;p.forEach(x=>t=t*60+x);return t};
const zone=hr=>{const p=hr/tcfg.maxHr;return p<.6?"Z1":p<.7?"Z2":p<.8?"Z3":p<.9?"Z4":"Z5"};
const dayName=i=>Number.isInteger(i)&&tcfg.days[i]?tcfg.days[i]:"Workout";
const byDate=(a,b)=>a.date<b.date?-1:a.date>b.date?1:0;
function stat(box,items){box.textContent="";items.forEach(([v,l])=>{const d=el("div","stat");d.appendChild(el("b","",String(v)));d.appendChild(el("span","",l));box.appendChild(d)})}
function armDel(b,fn){b.textContent="Delete";let t=null;b.onclick=()=>{if(t){clearTimeout(t);t=null;fn();return}b.textContent="Sure?";b.classList.add("armed");t=setTimeout(()=>{t=null;b.textContent="Delete";b.classList.remove("armed")},3500)}}

/* Lift cycle */
function nextIdx(){
  if(dayPick&&dayPick.date===todayKey()&&Number.isInteger(dayPick.idx)&&dayPick.idx>=0&&dayPick.idx<4)return dayPick.idx;
  const s=sessions.filter(x=>Number.isInteger(x.day)).sort(byDate);
  return s.length?(s[s.length-1].day+1)%4:0;
}
const curDay=()=>Number.isInteger(timer.day)?timer.day:nextIdx();
function sessInfo(k){const s=sessions.find(x=>x.date===k);return {pre:s&&Number.isInteger(s.day)?dayName(s.day)+" · ":"",post:s&&s.ms?" · "+dur(s.ms):""}}

/* Shared stats */
function avg7(k){const a=addDays(k,-6),l=weights.filter(w=>w.date>=a&&w.date<=k);return l.length?l.reduce((s,w)=>s+w.lb,0)/l.length:null}
function streaks(){
  const s=new Set();entries.forEach(e=>{if(e.reps>0)s.add(e.date)});runs.forEach(r=>s.add(r.date));
  const t=todayKey();let k=s.has(t)?t:addDays(t,-1),cur=0;while(s.has(k)){cur++;k=addDays(k,-1)}
  let best=0,run=0,prev=null;[...s].sort().forEach(d=>{run=prev&&addDays(prev,1)===d?run+1:1;best=Math.max(best,run);prev=d});
  return {cur,best};
}
const miles=l=>l.reduce((a,r)=>a+r.dist,0);

/* Charts (inline SVG, no libraries) */
function lineChart(svg,series,o){
  const W=svg.clientWidth||520,H=180,P={l:46,r:10,t:10,b:22};
  svg.setAttribute("viewBox","0 0 "+W+" "+H);
  const all=series.flatMap(s=>s.pts);if(!all.length){svg.innerHTML="";return}
  let y0=Math.min(...all.map(p=>p[1])),y1=Math.max(...all.map(p=>p[1]));
  if(y0===y1){y0-=1;y1+=1}const pd=(y1-y0)*.15;y0-=pd;y1+=pd;
  const x0=o.x0,x1=o.x1===o.x0?o.x0+1:o.x1;
  const sx=x=>P.l+(x-x0)/(x1-x0)*(W-P.l-P.r),sy=y=>P.t+(1-(y-y0)/(y1-y0))*(H-P.t-P.b);
  let h="";
  for(let i=0;i<=2;i++){const v=y0+(y1-y0)*(i+.5)/3;h+=`<line class="g" x1="${P.l}" x2="${W-P.r}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${P.l-6}" y="${sy(v)+4}" text-anchor="end">${esc(o.fy(v))}</text>`}
  h+=`<text x="${P.l}" y="${H-4}">${esc(o.fx(o.x0))}</text><text x="${W-P.r}" y="${H-4}" text-anchor="end">${esc(o.fx(o.x1))}</text>`;
  series.forEach(s=>{
    if(s.line&&s.pts.length>1)h+=`<polyline class="${s.cls}" points="${s.pts.map(q=>sx(q[0]).toFixed(1)+","+sy(q[1]).toFixed(1)).join(" ")}"/>`;
    if(s.dots)s.pts.forEach(q=>h+=`<circle class="${s.cls}" cx="${sx(q[0]).toFixed(1)}" cy="${sy(q[1]).toFixed(1)}" r="4"/>`);
  });
  svg.innerHTML=h;
}
function bars(box,rows,cls,f){
  box.textContent="";const mx=Math.max(1,...rows.map(r=>r[1]));
  rows.forEach(([l,v])=>{const r=el("div","br");r.appendChild(el("span","",l));const t=el("div","track"),fl=el("div","fill"+(cls?" "+cls:""));fl.style.width=(v/mx*100)+"%";t.appendChild(fl);r.appendChild(t);r.appendChild(el("span","",f(v)));box.appendChild(r)});
}

/* Home */
function renderHome(){
  const h=$("hero");h.textContent="";const st=wstatus();
  if(st==="done"){
    const td=entries.filter(e=>e.date===todayKey());
    h.appendChild(el("p","sub","Done today ✓"));
    h.appendChild(el("p","day",dayName(ended.day)));
    h.appendChild(el("p","sub",volLabel(td)+" · "+dur(ended.ms)+" · "+td.length+(td.length===1?" set":" sets")));
    const r=el("div","row");r.style.marginTop="12px";
    const a=el("button","btn grow","View summary");a.type="button";a.onclick=()=>{woOpen=true;render()};
    const b=el("button","btn grow","Log more");b.type="button";b.onclick=logMore;
    r.appendChild(a);r.appendChild(b);h.appendChild(r);
  }else if(st==="paused"){
    h.appendChild(el("p","sub","Workout paused at "+dur(elapsed())));
    h.appendChild(el("p","day",dayName(curDay())));
    const b=el("button","btn primary big","Resume workout");b.type="button";b.onclick=resumeW;h.appendChild(b);
  }else{
    const ni=nextIdx();
    h.appendChild(el("p","sub","Next up · Day "+(ni+1)+" of 4"));
    h.appendChild(el("p","day",dayName(ni)));
    const c=el("div","daychips");c.setAttribute("role","group");c.setAttribute("aria-label","Pick a different day");
    tcfg.days.forEach((d,i)=>{const b=el("button","chip",d);b.type="button";b.setAttribute("aria-pressed",i===ni);b.onclick=()=>{dayPick={date:todayKey(),idx:i};save(PICKKEY,dayPick);renderHome()};c.appendChild(b)});
    h.appendChild(c);
    const b=el("button","btn primary big","Start workout");b.type="button";b.onclick=startWorkout;h.appendChild(b);
  }
  const ws=weekStart(todayKey()),wr=runs.filter(r=>r.date>=ws),we=entries.filter(e=>e.date>=ws&&e.reps>0),a=avg7(todayKey());
  stat($("glance"),[[streaks().cur+"d","Streak"],[new Set(we.map(e=>e.date)).size,"Lift days"],[wfmt(miles(wr)),"Run miles"],
    [a?wfmt(bw(a)):"–","Weight avg ("+unit+")"],[wr.length,"Runs"],[fmt(sum(we,unit)),"Volume ("+unit+")"]]);
}

/* Lifts tab extras (the session list is drawn by renderCore into #hist) */
function renderLifts(){
  const t=todayKey(),cw=weekStart(t),rows=[];
  for(let i=7;i>=0;i--){const ws=addDays(cw,-7*i),we=addDays(ws,6);rows.push([shortDate(ws),sum(entries.filter(e=>e.date>=ws&&e.date<=we),unit)])}
  bars($("lvol"),rows,"",v=>v>=1000?wfmt(v/1000)+"k":fmt(v));
  // Personal records for the big 3 only. Variations (incline bench, front squat, Romanian deadlift...) are left out.
  const BIG3=[["Bench","bench",/incline|decline|dumbbell|\bdb\b|close|floor|machine|smith/],
    ["Squat","squat",/front|goblet|split|bulgarian|hack|smith|box|overhead|pistol|jump|sissy|leg press/],
    ["Deadlift","deadlift",/romanian|\brdl\b|stiff|single|trap|hex|deficit|block|rack/]];
  const best=BIG3.map(([lift])=>({lift,e1:0,e1d:"",from:"",top:0,topd:""}));
  entries.forEach(e=>{
    if(e.bw||!(e.reps>0&&e.weight>0))return;
    const n=e.name.toLowerCase(),i=BIG3.findIndex(([,word,skip])=>n.includes(word)&&!skip.test(n));
    if(i<0)return;
    const b=best[i],w=conv(e,unit),e1=e.reps===1?w:w*(1+e.reps/30);
    if(e1>b.e1){b.e1=e1;b.e1d=e.date;b.from=e.reps+" × "+wfmt(w)}
    if(w>b.top){b.top=w;b.topd=e.date}
  });
  const pr=$("prs");pr.textContent="";const recent=addDays(t,-7);
  best.forEach(b=>{
    const r=el("div","item"),m=el("div","main"),s=el("strong","",b.lift);
    if(b.e1&&(b.e1d>=recent||b.topd>=recent))s.appendChild(el("span","tag","New"));
    m.appendChild(s);
    m.appendChild(el("small","",b.e1?"From "+b.from+" "+unit+" on "+shortDate(b.e1d)+" · heaviest "+wfmt(b.top)+" "+unit:"No sets logged yet"));
    r.appendChild(m);r.appendChild(el("span","vol",b.e1?fmt(b.e1)+" "+unit:"–"));pr.appendChild(r);
  });
  const tot=best.reduce((a,b)=>a+b.e1,0);
  if(best.every(b=>b.e1)){const r=el("div","item"),m=el("div","main");m.appendChild(el("strong","","Total"));m.appendChild(el("small","","Bench + squat + deadlift"));r.appendChild(m);r.appendChild(el("span","vol",fmt(tot)+" "+unit));pr.appendChild(r)}
}

/* Runs tab */
RTYPES.forEach(t=>{const o=document.createElement("option");o.value=o.textContent=t;$("rtype").appendChild(o)});
function runPrev(){
  const d=parseFloat($("rdist").value),s=parseT($("rtime").value),hr=parseFloat($("rhr").value),bits=[];
  if(d>0&&s>0)bits.push("Pace "+fmtT(s/d)+"/mi");if(hr>0)bits.push("HR zone "+zone(hr)+" ("+Math.round(hr/tcfg.maxHr*100)+"% of max)");
  $("rprev").textContent=bits.join(" · ");
}
// Formats the run time while typing: 3230 → 32:30, 13230 → 1:32:30
$("rtime").addEventListener("input",()=>{
  const i=$("rtime"),d=i.value.replace(/\D/g,"").slice(0,6);
  i.value=d.length>4?d.slice(0,-4)+":"+d.slice(-4,-2)+":"+d.slice(-2)
         :d.length>2?d.slice(0,-2)+":"+d.slice(-2):d;
});
["rdist","rtime","rhr"].forEach(id=>$(id).addEventListener("input",runPrev));
$("rtype").addEventListener("change",()=>{if($("rtype").value==="2-mile test"&&!$("rdist").value)$("rdist").value="2"});
$("rf").addEventListener("submit",ev=>{
  ev.preventDefault();
  const d=parseFloat($("rdist").value),s=parseT($("rtime").value),hr=parseFloat($("rhr").value),date=$("rdate").value||todayKey();
  if(!(d>0&&d<1000)){$("rprev").textContent="Enter a distance in miles.";$("rdist").focus();return}
  if(!(s>0)){$("rprev").textContent="Enter a time like 32:30 or 1:05:00.";$("rtime").focus();return}
  runs.push({id:uid(),date,type:$("rtype").value,dist:d,sec:Math.round(s),hr:hr>0&&hr<260?Math.round(hr):null});save(RUNKEY,runs);
  $("rdist").value="";$("rtime").value="";$("rhr").value="";
  renderRuns();$("rprev").textContent="Saved: "+wfmt(d)+" mi in "+fmtT(s)+" ("+fmtT(s/d)+"/mi).";askPersist();syncRuns();
});
function renderRuns(){
  if(!$("rdate").value)$("rdate").value=todayKey();
  const tgt=parseT(tcfg.target),tests=runs.filter(r=>r.type==="2-mile test").sort(byDate);
  const latest=tests[tests.length-1],bestT=tests.length?Math.min(...tests.map(r=>r.sec)):null;
  stat($("two"),[[latest?fmtT(latest.sec):"–","Latest"],[bestT?fmtT(bestT):"–","Best"],[tgt?fmtT(tgt):"–","Target"]]);
  const svg=$("twochart");
  if(tests.length>=2){
    svg.hidden=false;const x0=dnum(tests[0].date),x1=Math.max(dnum(latest.date),x0+1);
    const ser=[{pts:tests.map(r=>[dnum(r.date),r.sec]),cls:"tm",line:true,dots:true}];
    if(tgt)ser.unshift({pts:[[x0,tgt],[x1,tgt]],cls:"goal",line:true});
    lineChart(svg,ser,{x0,x1,fx:n=>shortDate(nkey(n)),fy:fmtT});
  }else svg.hidden=true;
  $("twonote").textContent=!tests.length?"Log a run as “2-mile test” to track your time here.":(tgt?(latest.sec<=tgt?"Your latest test beats your target.":fmtT(latest.sec-tgt)+" to cut to hit your target."):"");
  const cw=weekStart(todayKey()),rows=[];
  for(let i=9;i>=0;i--){const ws=addDays(cw,-7*i),we=addDays(ws,6);rows.push([shortDate(ws),miles(runs.filter(r=>r.date>=ws&&r.date<=we))])}
  bars($("rmiles"),rows,"run",v=>wfmt(v)+" mi");
  const box=$("rlist");box.textContent="";
  const list=runs.slice().sort(byDate).reverse();
  if(!list.length)box.appendChild(el("p","empty","No runs yet. Log one above."));
  list.forEach(r=>{
    const it=el("div","item"),m=el("div","main");
    m.appendChild(el("strong","",r.type+" · "+wfmt(r.dist)+" mi"));
    m.appendChild(el("small","",shortDate(r.date)+" · "+fmtT(r.sec)+" · "+fmtT(r.sec/r.dist)+"/mi"+(r.hr?" · HR "+r.hr+" ("+zone(r.hr)+")":"")));
    it.appendChild(m);const b=el("button","rdel");b.type="button";b.setAttribute("aria-label","Delete run on "+shortDate(r.date));
    armDel(b,()=>{forgetRuns([r.id]);runs=runs.filter(x=>x.id!==r.id);save(RUNKEY,runs);renderRuns();$("rsync").textContent=runSynced.has(r.id)?"Deleted from this phone. It’s still in your sheet’s Runs tab, so delete the row there too if you want it gone.":""});it.appendChild(b);box.appendChild(it);
  });
}

/* Weight tab */
$("wf").addEventListener("submit",ev=>{
  ev.preventDefault();
  const v=parseFloat($("wval").value),bf=parseFloat($("wbf").value),date=$("wdate").value||todayKey();
  const lb=+bwIn(v).toFixed(2);
  if(!(lb>=20&&lb<=1500)){$("wmsg").textContent="Enter your weight.";$("wval").focus();return}
  const ex=weights.find(w=>w.date===date),pct=bf>=1&&bf<=70?bf:null;
  if(ex){ex.lb=lb;if(pct)ex.bf=pct}else weights.push({id:uid(),date,lb,bf:pct});
  save(WTKEY,weights);$("wval").value="";$("wbf").value="";
  $("wmsg").textContent=(ex?"Updated ":"Saved ")+wfmt(v)+" "+unit+" for "+shortDate(date)+".";renderWeight();askPersist();
});
function renderWeight(){
  if(!$("wdate").value)$("wdate").value=todayKey();
  $("wlab").textContent="Weight ("+unit+")";
  const ws=weights.slice().sort(byDate),t=todayKey();
  const latest=ws[ws.length-1],a=avg7(t),p=avg7(addDays(t,-7)),rate=a!=null&&p!=null?a-p:null;
  const sgn=v=>(v>0?"+":v<0?"−":"")+wfmt(Math.abs(bw(v)));
  const last=tcfg.goal&&a?[wfmt(Math.abs(bw(a-tcfg.goal))),"To goal ("+unit+")"]:[ws.length?sgn(latest.lb-ws[0].lb):"–","Since "+(ws.length?shortDate(ws[0].date):"start")];
  stat($("wstats"),[[latest?wfmt(bw(latest.lb)):"–","Latest ("+unit+")"],[a?wfmt(bw(a)):"–","7-day avg"],[rate!=null?sgn(rate):"–","Per week"],last]);
  const fl=$("wflag");
  if(rate!=null&&rate<0&&-rate>a*0.01){fl.hidden=false;fl.textContent="Dropping over 1% of body weight a week. That pace makes it harder to keep strength on a cut."}
  else if(rate!=null&&rate>0){fl.hidden=false;fl.textContent="Your 7-day average is up from last week."}
  else fl.hidden=true;
  const x1=dnum(t),x0=x1-59,inr=ws.filter(w=>dnum(w.date)>=x0&&w.date<=t),svg=$("wchart");
  if(inr.length){
    svg.hidden=false;
    const ser=[{pts:inr.map(w=>[dnum(w.date),bw(w.lb)]),cls:"raw",dots:true},{pts:inr.map(w=>[dnum(w.date),bw(avg7(w.date))]),cls:"avg",line:true}];
    if(tcfg.goal)ser.push({pts:[[x0,bw(tcfg.goal)],[x1,bw(tcfg.goal)]],cls:"goal",line:true});
    lineChart(svg,ser,{x0,x1,fx:n=>shortDate(nkey(n)),fy:v=>wfmt(v)});
  }else svg.hidden=true;
  $("goalkey").hidden=!tcfg.goal;
  const bc=$("bc");bc.textContent="";const comp=ws.filter(w=>w.bf>0);
  if(!comp.length)bc.appendChild(el("p","empty","Add a body fat % to a weigh-in to track fat and lean mass."));
  comp.slice().reverse().forEach(w=>{
    const it=el("div","item"),m=el("div","main"),lean=w.lb*(1-w.bf/100);
    m.appendChild(el("strong","",shortDate(w.date)+" · "+wfmt(w.bf)+"% body fat"));
    m.appendChild(el("small","",wfmt(bw(w.lb))+" "+unit+" total · "+wfmt(bw(lean))+" "+unit+" lean · "+wfmt(bw(w.lb-lean))+" "+unit+" fat"));
    it.appendChild(m);bc.appendChild(it);
  });
  if(comp.length>1){const f=comp[0],l=comp[comp.length-1],f0=f.lb*f.bf/100,f1=l.lb*l.bf/100;
    bc.appendChild(el("p","sub","Since "+shortDate(f.date)+": fat "+sgn(f1-f0)+" "+unit+", lean "+sgn((l.lb-f1)-(f.lb-f0))+" "+unit+"."))}
  const box=$("wlist");box.textContent="";
  if(!ws.length)box.appendChild(el("p","empty","No weigh-ins yet."));
  ws.slice().reverse().forEach(w=>{
    const it=el("div","item"),m=el("div","main");
    m.appendChild(el("strong","",wfmt(bw(w.lb))+" "+unit+(w.bf?" · "+wfmt(w.bf)+"% BF":"")));
    m.appendChild(el("small","",longDate(w.date)));it.appendChild(m);
    const b=el("button","rdel");b.type="button";b.setAttribute("aria-label","Delete weigh-in on "+shortDate(w.date));
    armDel(b,()=>{weights=weights.filter(x=>x.id!==w.id);save(WTKEY,weights);renderWeight()});it.appendChild(b);box.appendChild(it);
  });
}

/* Summary tab */
$("wkprev").onclick=()=>{wkOff++;renderSum()};
$("wknext").onclick=()=>{if(wkOff>0)wkOff--;renderSum()};
function renderSum(){
  const ws=addDays(weekStart(todayKey()),-7*wkOff),we=addDays(ws,6);
  $("wklab").textContent=wkOff===0?"This week":shortDate(ws)+" – "+shortDate(we);
  $("wknext").disabled=wkOff===0;
  const le=entries.filter(e=>e.date>=ws&&e.date<=we&&e.reps>0),rr=runs.filter(r=>r.date>=ws&&r.date<=we);
  const a1=avg7(we),a0=avg7(addDays(ws,-1)),wc=a1!=null&&a0!=null?a1-a0:null;
  stat($("wk"),[[new Set(le.map(e=>e.date)).size,"Lift days"],[fmt(sum(le,unit)),"Volume ("+unit+")"],[le.length,"Sets"],
    [wfmt(miles(rr)),"Run miles"],[rr.length,"Runs"],[wc!=null?(wc>0?"+":wc<0?"−":"")+wfmt(Math.abs(bw(wc))):"–","Weight ("+unit+")"]]);
  const s=streaks(),L=new Set(entries.filter(e=>e.reps>0).map(e=>e.date)),R=new Set(runs.map(r=>r.date));
  stat($("stk"),[[s.cur+"d","Current streak"],[s.best+"d","Longest"],[sessions.filter(x=>x.day===3).length,"Cycles done"],[L.size,"Lift days"],[runs.length,"Runs"],[wfmt(miles(runs)),"Total miles"]]);
  const t=todayKey(),start=addDays(weekStart(t),-7*17);let h="";
  for(let i=0;i<126;i++){const k=addDays(start,i),l=L.has(k),r=R.has(k),c=k>t?"f":l&&r?"b":l?"l":r?"r":"";h+=`<i class="${c}${k===t?" t":""}" title="${esc(shortDate(k))}"></i>`}
  $("heat").innerHTML=h;
}

/* Settings: units and training */
function fillTraining(){
  $("s-hr").value=tcfg.maxHr;$("s-goal").value=tcfg.goal?wfmt(bw(tcfg.goal)):"";$("s-goal-l").textContent="Goal weight ("+unit+")";$("s-tgt").value=tcfg.target;
  $("trstat").textContent=unit+" · max HR "+tcfg.maxHr+" · "+tcfg.days.join(", ");
  const d=$("s-days");d.textContent="";
  tcfg.days.forEach((n,i)=>{const w=el("div",""),l=el("label","","Day "+(i+1)),inp=document.createElement("input");inp.type="text";inp.id="s-d"+i;inp.maxLength=24;inp.value=n;l.htmlFor=inp.id;w.appendChild(l);w.appendChild(inp);d.appendChild(w)});
  const dz=$("trdel");dz.textContent="";
  dz.appendChild(confirmBtn("Delete all runs","Tap again to delete "+runs.length+(runs.length===1?" run":" runs"),()=>{forgetRuns(runs.map(r=>r.id));runs=[];save(RUNKEY,runs);$("s-msg").textContent="Runs deleted from this device. Your sheet wasn’t changed.";fillTraining()}));
  dz.appendChild(confirmBtn("Delete all weigh-ins","Tap again to delete "+weights.length+(weights.length===1?" weigh-in":" weigh-ins"),()=>{weights=[];save(WTKEY,weights);$("s-msg").textContent="Weigh-ins deleted from this device.";fillTraining()}));
}
$("s-save").onclick=()=>{
  const hr=parseInt($("s-hr").value,10),g=parseFloat($("s-goal").value),tg=$("s-tgt").value.trim(),gl=g>0?+bwIn(g).toFixed(2):null;
  if(!(hr>=100&&hr<=240)){$("s-msg").textContent="Max heart rate should be between 100 and 240.";return}
  if(tg&&!/^\d{1,2}:\d{2}$/.test(tg)){$("s-msg").textContent="Write the 2-mile target like 14:00.";return}
  tcfg.maxHr=hr;tcfg.goal=gl>=20&&gl<=1500?gl:null;tcfg.target=tg||"14:00";
  tcfg.days=tcfg.days.map((n,i)=>($("s-d"+i).value.replace(/[\u0000-\u001f\u007f]/g,"").trim()||n).slice(0,24));
  save(TRKEY,tcfg);fillTraining();$("s-msg").textContent="Saved.";
};

/* Backup of runs, weigh-ins and sessions (merged in, never overwriting) */
function mergeExtra(data){
  const out={runs:0,weights:0};
  const rid=new Set(runs.map(r=>r.id));arrOf(data.runs).slice(0,100000).forEach(o=>{const r=cleanRun(o);if(r&&!rid.has(r.id)){rid.add(r.id);runs.push(r);out.runs++}});
  const wd=new Set(weights.map(w=>w.date));arrOf(data.weights).slice(0,100000).forEach(o=>{const w=cleanWeight(o);if(w&&!wd.has(w.date)){wd.add(w.date);weights.push(w);out.weights++}});
  const sd=new Set(sessions.map(s=>s.date));arrOf(data.sessions).slice(0,100000).forEach(o=>{const s=cleanSession(o);if(s&&!sd.has(s.date)){sd.add(s.date);sessions.push(s)}});
  save(RUNKEY,runs);save(WTKEY,weights);save(SESKEY,sessions);
  return out;
}

/* Runs to Google Sheets: each run goes to the sheet's Runs tab when it's saved */
const RSYNCKEY="liftlog:runsynced",RGONEKEY="liftlog:rundeleted";
let runSynced=new Set(arrOf(load(RSYNCKEY,[]))),runGone=new Set(arrOf(load(RGONEKEY,[]))),runSyncing=false,runPulling=false,lastPull=0;
function forgetRuns(ids){ids.forEach(id=>{if(runSynced.has(id))runGone.add(id)});save(RGONEKEY,[...runGone])}
const OLD_SCRIPT="Your Google script is an older version, so runs stay on this phone for now. Re-paste the new script and deploy a new version (SETUP.md, “Updating the script later”) to save runs too.";
async function syncRuns(opts){
  const o=opts||{},msg=t=>{if(!o.quiet)$("rsync").textContent=t};
  if(runSyncing||!cfg.url||!cfg.token)return;
  const todo=runs.filter(r=>!runSynced.has(r.id));if(!todo.length)return;
  runSyncing=true;msg("Saving to your sheet…");
  let rej=0,old=false;
  try{
    for(let i=0;i<todo.length;i+=200){
      const part=todo.slice(i,i+200);
      const j=await call({runs:part.map(r=>[r.date,r.type,r.dist,"","",r.hr||"",r.sec,r.id])});
      if(typeof j.runsAdded!=="number"){old=true;break}
      part.forEach(r=>runSynced.add(r.id));save(RSYNCKEY,[...runSynced]);rej+=j.runsRejected||0;
    }
    msg(old?OLD_SCRIPT:"Saved to your sheet’s Runs tab."+(rej?" "+rej+(rej===1?" run was":" runs were")+" skipped as invalid.":""));
  }catch(err){msg(describe(err))}
  runSyncing=false;drawHealth();
}
// Reads the Runs tab back, including rows typed into the sheet. Returns {added, unreadable}, or null if the script is too old.
// all=true ("Restore from sheet") also brings back runs that were deleted on this phone.
async function restoreRuns(all){
  let offset=0,total=Infinity,added=0,unreadable=0;
  if(all){runGone.clear();save(RGONEKEY,[])}
  const have=new Set(runs.map(r=>r.id));
  while(offset<total){
    const j=await call({action:"exportRuns",offset,limit:2000});
    if(!Array.isArray(j.runs))return null;
    total=Number(j.total)||0;if(offset===0)unreadable=Number(j.unreadable)||0;
    j.runs.forEach(x=>{
      const r=cleanRun({date:x[0],type:x[1],dist:x[2],sec:x[3],hr:x[4]===""?null:x[4],id:x[5]});
      if(!r)return;runSynced.add(r.id);
      if(!have.has(r.id)&&!runGone.has(r.id)){have.add(r.id);runs.push(r);added++}
    });
    if(!j.runs.length)break;offset+=2000;
  }
  save(RUNKEY,runs);save(RSYNCKEY,[...runSynced]);
  return {added,unreadable};
}
// Picks up runs added in the sheet: when the app opens, comes back online, or the Runs tab is opened (at most once a minute).
async function pullRuns(opts){
  const o=opts||{};
  if(runPulling||!cfg.url||!cfg.token||(!o.force&&Date.now()-lastPull<60000))return;
  runPulling=true;lastPull=Date.now();
  try{
    await syncRuns({quiet:true}); // send this phone's runs first
    const r=await restoreRuns(false);
    if(r&&(r.added||r.unreadable)){
      render();
      $("rsync").textContent=(r.added?"Added "+r.added+(r.added===1?" run":" runs")+" from your sheet. ":"")+(r.unreadable?r.unreadable+(r.unreadable===1?" row":" rows")+" in the sheet’s Runs tab couldn’t be read. Each needs a date, a distance and a time like 32:30.":"");
    }
  }catch(e){}
  runPulling=false;
}

/* Tabs, overlay and render */
const TABS=["home","lifts","runs","weight","sum","set"];
function show(t){
  if(!TABS.includes(t))t="home";tab=t;
  TABS.forEach(x=>{$("v-"+x).hidden=x!==t});
  document.querySelectorAll(".tabbar button").forEach(b=>b.setAttribute("aria-selected",b.dataset.t===t));
  try{if(location.hash.slice(1)!==t)history.replaceState(null,"","#"+t)}catch(e){}
  if(t==="set")fillTraining();
  if(t==="runs")pullRuns();
  window.scrollTo(0,0);render();
}
document.querySelectorAll(".tabbar button").forEach(b=>{b.onclick=()=>show(b.dataset.t)});
window.addEventListener("hashchange",()=>{const h=location.hash.slice(1);if(h!==tab&&TABS.includes(h))show(h)});
$("q-run").onclick=()=>{show("runs");$("rdist").focus()};
$("q-wt").onclick=()=>{show("weight");$("wval").focus()};
function renderNew(){
  const paused=wstatus()==="paused"&&!woOpen;
  $("resume").hidden=!paused;document.body.classList.toggle("paused",paused);
  $("wo").hidden=!woOpen;document.body.classList.toggle("lock",woOpen);
  $("wlog").hidden=isEnded();
  if(isEnded())$("sday").textContent=dayName(ended.day)+" done";
  else if(woOpen){
    const cd=curDay();$("wday").textContent="Day "+(cd+1)+" · "+dayName(cd);
    const wc=$("wchips");wc.textContent="";
    tcfg.days.forEach((d,i)=>{const b=el("button","chip",d);b.type="button";b.setAttribute("aria-pressed",i===cd);b.onclick=()=>{timer.day=i;save(TKEY,timer);renderNew()};wc.appendChild(b)});
  }
  if(tab==="home")renderHome();else if(tab==="lifts")renderLifts();else if(tab==="runs")renderRuns();else if(tab==="weight")renderWeight();else if(tab==="sum")renderSum();
  drawTimer();
}
function render(){renderCore();renderNew()}
let rz=null;window.addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{if(tab==="runs")renderRuns();if(tab==="weight")renderWeight()},150)});

/* Offline support */
if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
  const hadSW=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(hadSW)showBanner("App updated. Close and reopen it to use the new version.")});
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}

drawPersonal();drawUnit();drawTimer();drawCfg();show(TABS.includes(location.hash.slice(1))?location.hash.slice(1):"home");maybeWizard();drawSplash();
if(notice)showBanner(notice,false);
askPersist();
if(cfg.url&&cfg.token){syncSheet({pastOnly:true,quiet:true});pullRuns({force:true})}
window.addEventListener("online",()=>{syncSheet({pastOnly:true,quiet:true});pullRuns({force:true})});
