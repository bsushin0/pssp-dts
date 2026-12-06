/* The Refresher: radio codes, SOP and campus map in one sitting, then one combined review and one saved record.
   The three tests open in this order with ?r=1 on their address. In that mode each test skips its cover, uses the smaller size
   below, and when it ends hands its answers to this helper instead of showing its own report. The progress lives in this tab only. */
(function(){
  var KEY='pssp-dts-refresher';
  var SIZE={codes:14, signals:4, sop:8, map:16};        /* items per part, the same as the old paper refresher */
  var MAX_WRONG=2;                                      /* no more than this many wrong across all three parts together */
  var ORDER=['rct','sop','cmt'];
  var PATH={rct:'codes/',sop:'sop/',cmt:'map/'};
  var NAME={rct:'RCT',sop:'SOP',cmt:'CMT'};
  var FULL={rct:'Radio Codes Test',sop:'Standard Operating Procedures Test',cmt:'Campus Map Test'};

  function get(){ try{ return JSON.parse(sessionStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  function put(s){ try{ sessionStorage.setItem(KEY,JSON.stringify(s)); }catch(e){} }
  function nextPart(s){ s=s||get(); if(!s) return null; for(var i=0;i<ORDER.length;i++) if(!s.done[ORDER[i]]) return ORDER[i]; return null; }
  function start(name,sp){
    var s={id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:name,sp:sp,start:Date.now(),done:{}};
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
    var sig=shuffle(items.filter(function(i){ return i.k==='signal'; })), tc=shuffle(items.filter(function(i){ return i.k!=='signal'; }));
    var ns=Math.min(SIZE.signals,sig.length), nt=Math.min(SIZE.codes-ns,tc.length), out=sig.slice(0,ns).concat(tc.slice(0,nt));
    if(out.length<SIZE.codes){ var rest=sig.slice(ns).concat(tc.slice(nt)); out=out.concat(rest.slice(0,SIZE.codes-out.length)); }
    return out;
  }
  window.REF={SIZE:SIZE,MAX_WRONG:MAX_WRONG,ORDER:ORDER,NAME:NAME,FULL:FULL,get:get,start:start,clear:clear,record:record,nextPart:nextPart,url:url,nextUrl:nextUrl,inChain:inChain,pickCodes:pickCodes,shuffle:shuffle};
})();
