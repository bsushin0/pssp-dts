/* The Refresher: radio codes, SOP and campus map in one sitting, then one combined review and one saved record.
   The three tests open in this order with ?r=1 on their address. In that mode each test skips its cover, uses the smaller size
   below, and when it ends hands its answers to this helper instead of showing its own report. The progress lives in this tab only. */
(function(){
  var KEY='pssp-dts-refresher';
  /* items per part (the same as the old paper refresher) and the wrong answers allowed across all three parts together.
     An admin changes these on refresher/setup.html, which saves data/refresher.json; the numbers are read once when a Refresher starts and kept for that sitting. */
  var DEFAULTS={codes:14, signals:4, sop:8, map:16, maxWrong:2};
  var ORDER=['rct','sop','cmt'];
  var PATH={rct:'codes/',sop:'sop/',cmt:'map/'};
  var NAME={rct:'RCT',sop:'SOP',cmt:'CMT'};
  var FULL={rct:'Radio Codes Test',sop:'Standard Operating Procedures Test',cmt:'Campus Map Test'};

  function get(){ try{ return JSON.parse(sessionStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  function put(s){ try{ sessionStorage.setItem(KEY,JSON.stringify(s)); }catch(e){} }
  function nextPart(s){ s=s||get(); if(!s) return null; for(var i=0;i<ORDER.length;i++) if(!s.done[ORDER[i]]) return ORDER[i]; return null; }
  function int(v,lo,hi,d){ v=parseInt(v,10); return (v>=lo&&v<=hi)?v:d; }
  function clean(j){
    j=j||{}; var o={codes:int(j.codes,1,60,DEFAULTS.codes)}; o.signals=int(j.signals,0,o.codes,Math.min(DEFAULTS.signals,o.codes));
    o.sop=int(j.sop,1,40,DEFAULTS.sop); o.map=int(j.map,1,200,DEFAULTS.map); o.maxWrong=int(j.maxWrong,0,20,DEFAULTS.maxWrong); return o;
  }
  /* the settings for the sitting in progress, or the saved ones, or the defaults */
  function cfg(){ var s=get(); return (s&&s.cfg)?clean(s.cfg):clean(null); }
  function size(){ var c=cfg(); return {codes:c.codes,signals:c.signals,sop:c.sop,map:c.map}; }
  function maxWrong(){ return cfg().maxWrong; }
  function load(){
    return fetch(DTS.ROOT+'data/refresher.json',{cache:'no-store'}).then(function(r){ return r.ok?r.json():null; }).then(clean).catch(function(){ return clean(null); });
  }
  function start(name,sp,c){
    var s={id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:name,sp:sp,start:Date.now(),done:{},cfg:clean(c)};
    put(s); return s;
  }
  function clear(){ try{ sessionStorage.removeItem(KEY); }catch(e){} }
  function record(part,rows){ var s=get(); if(!s) return; s.done[part]=rows; put(s); }
  function url(part){ return DTS.ROOT+PATH[part]+'?r=1'+(part==='cmt'?'&v=refresher':''); }
  function nextUrl(){ var p=nextPart(); return p?url(p):DTS.ROOT+'refresher/?done=1'; }
  function wants(){ return /[?&]r=1\b/.test(location.search); }
  /* true when this page is the part the Refresher is waiting for; if the address asks for the Refresher but this is the wrong part, go back to its page */
  function inChain(part){
    if(!wants()) return false;
    var s=get();
    if(s&&nextPart(s)===part) return true;
    try{ location.replace(DTS.ROOT+'refresher/'); }catch(e){}
    return false;
  }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  /* 14 radio codes: 4 signals and the rest 10-codes. If the list has fewer of one kind, the other kind fills the gap. */
  function pickCodes(items){
    var Z=size(), sig=shuffle(items.filter(function(i){ return i.k==='signal'; })), tc=shuffle(items.filter(function(i){ return i.k!=='signal'; }));
    var ns=Math.min(Z.signals,sig.length), nt=Math.min(Z.codes-ns,tc.length), out=sig.slice(0,ns).concat(tc.slice(0,nt));
    if(out.length<Z.codes){ var rest=sig.slice(ns).concat(tc.slice(nt)); out=out.concat(rest.slice(0,Z.codes-out.length)); }
    return out;
  }
  window.REF={DEFAULTS:DEFAULTS,size:size,maxWrong:maxWrong,cfg:cfg,clean:clean,load:load,ORDER:ORDER,NAME:NAME,FULL:FULL,get:get,start:start,clear:clear,record:record,nextPart:nextPart,url:url,nextUrl:nextUrl,inChain:inChain,pickCodes:pickCodes,shuffle:shuffle};
})();
