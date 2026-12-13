/* PSSP Digital Testing Site: shared unlock, session and helper code.
   Loaded by the home page and by every test page. No PINs, keys or answers live in this file. */
(function(){
  'use strict';
  var ROOT = new URL('..', document.currentScript.src).href;      /* site root, e.g. https://bsushin0.github.io/pssp-dts/ */
  var KEY = 'pssp-dts';
  var TIMEOUT_MIN = 60;                                            /* the unlock ends after this many minutes with no activity */
  var LIVE_HOST = 'bsushin0.github.io';
  var isDev = location.hostname !== LIVE_HOST;                     /* any other address is a preview copy */
  /* All saves go to main. To let a future editor work on a separate branch: create a `dev` branch on GitHub
     and set DEV_BRANCH to true. Preview copies (any address other than the live site) then read and write `dev`
     while the live site keeps using main. A setup can also pin one branch with gh.branch in its settings. */
  var DEV_BRANCH = false;
  function branchFor(gh){ return (DEV_BRANCH&&isDev)?'dev':((gh&&gh.branch)||'main'); }
  var enc = new TextEncoder();

  function unb64(s){ var b=atob(s), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
  /* ----- login model -----
     Every admin has an SP number and a PIN (6 to 8 digits). data/accounts.json holds one small encrypted entry per admin: the
     settings key, locked with a key made from that admin's SP number and PIN (PBKDF2, slow). A correct SP + PIN opens the entry
     and then the settings (data/private.enc.json). The names and roles come from the roster inside those settings, so the name
     on every evaluation and save is the one root entered. Nobody types a name.
     Root (SP 0) is the exception: its entry is also locked with the site key, a long passphrase that is typed once on root's own
     computer and kept in that browser. That is what stops root's short PIN from being the weak link.
     The PINs are short and the files are public, so a determined person could guess an admin PIN offline. Keep admin PINs to
     people you trust and rotate the autosave token each term (see SECURITY.md). */
  function bytesB64(u8){ var s='',i; for(i=0;i<u8.length;i+=8192) s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192)); return btoa(s); }
  var ACC_ITER=600000, ROOTKEY='pssp-dts-root';
  /* The site key is kept on root's computer, but never as readable text. It is encrypted with an AES key that the browser holds in
     IndexedDB as non-extractable, so copying the stored data (a backup, a profile copy, a storage dump) does not reveal it. */
  function idbOpen(){ return new Promise(function(res,rej){ var r=indexedDB.open('pssp-dts-keys',1); r.onupgradeneeded=function(){ r.result.createObjectStore('k'); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
  async function idbGet(k){ var db=await idbOpen(); return new Promise(function(res,rej){ var q=db.transaction('k','readonly').objectStore('k').get(k); q.onsuccess=function(){ res(q.result); db.close(); }; q.onerror=function(){ rej(q.error); db.close(); }; }); }
  async function idbPut(k,v){ var db=await idbOpen(); return new Promise(function(res,rej){ var t=db.transaction('k','readwrite'); t.objectStore('k').put(v,k); t.oncomplete=function(){ res(); db.close(); }; t.onerror=function(){ rej(t.error); db.close(); }; }); }
  async function idbDel(k){ var db=await idbOpen(); return new Promise(function(res,rej){ var t=db.transaction('k','readwrite'); t.objectStore('k').delete(k); t.oncomplete=function(){ res(); db.close(); }; t.onerror=function(){ rej(t.error); db.close(); }; }); }
  async function rootWrapKey(create){
    var k=await idbGet('wrap'); if(k||!create) return k||null;
    k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']); await idbPut('wrap',k); return k;
  }
  async function rootSecret(){
    try{
      var old=''; try{ old=localStorage.getItem(ROOTKEY)||''; }catch(e){}
      if(old){ /* an earlier version kept the key as plain text in localStorage: move it */
        try{ await setRootSecret(old); localStorage.removeItem(ROOTKEY); }catch(e){} return old;
      }
      var rec=await idbGet('root'), k=rec&&await rootWrapKey(false); if(!rec||!k) return '';
      return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},k,rec.c));
    }catch(e){ return ''; }
  }
  async function setRootSecret(v){
    try{
      v=String(v||'').trim(); if(!v){ await forgetRoot(); return; }
      var k=await rootWrapKey(true), iv=crypto.getRandomValues(new Uint8Array(12));
      await idbPut('root',{iv:iv,c:await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k,enc.encode(v))});
    }catch(e){}
  }
  async function forgetRoot(){ try{ localStorage.removeItem(ROOTKEY); }catch(e){} try{ await idbDel('root'); await idbDel('wrap'); }catch(e){} }
  /* the settings key held by whoever is signed in on this page (testing sign-in first, otherwise the admin sign-in) */
  function sessionKey(adminFirst){
    var a=adminSession(), t=session(), s=adminFirst?(a||t):(t||a);
    if(!s||!s.dk) return null; try{ return unb64(s.dk); }catch(e){ return null; }
  }
  async function fetchPrivate(){
    if(!(window.crypto&&crypto.subtle)) throw new Error('Use Edge or Chrome over https.');
    var r=await fetch(ROOT+'data/private.enc.json',{cache:'no-store'}); if(!r.ok) throw new Error('data/private.enc.json was not found.');
    return r.json();
  }
  async function fetchAccounts(){
    var r=await fetch(ROOT+'data/accounts.json',{cache:'no-store'});
    if(!r.ok) throw new Error('The admin accounts have not been set up. Root runs the one-time migration (admin/migrate.html).');
    var j=await r.json(); if(!j||!Array.isArray(j.accounts)) throw new Error('data/accounts.json is not in the expected format.'); return j;
  }
  async function kekUse(pw,salt,iter,use){
    var base=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:iter},base,{name:'AES-GCM',length:256},false,use);
  }
  async function openBody(j,dk){
    var pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},await crypto.subtle.importKey('raw',dk,'AES-GCM',false,['decrypt']),unb64(j.c));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function sealBody(dk,p){
    var iv=crypto.getRandomValues(new Uint8Array(12)), ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await crypto.subtle.importKey('raw',dk,'AES-GCM',false,['encrypt']),enc.encode(JSON.stringify(p)));
    return JSON.stringify({v:6,iv:bytesB64(iv),c:bytesB64(new Uint8Array(ct))})+'\n';
  }
  /* Opens the settings with the key from the current sign-in. The first argument is kept only so older callers still work; it is ignored. */
  async function openBoth(_ignored, adminOnly){
    var dk=sessionKey(!!adminOnly); if(!dk) throw new Error('Sign in with your SP number and PIN first.');
    var j=await fetchPrivate();
    if(j.v!==6) throw new Error('Login has not been moved to SP number + PIN yet. Root runs the one-time migration (admin/migrate.html).');
    try{ return {p:await openBody(j,dk),dk:dk}; }catch(e){ throw new Error('Your sign-in no longer matches the site. Sign in again.'); }
  }
  async function openPrivate(pw, adminOnly){ return (await openBoth(pw,adminOnly)).p; }

  /* ----- accounts ----- */
  async function acctId(sp){
    var h=await crypto.subtle.digest('SHA-256',enc.encode('pssp-acct:'+String(parseInt(sp,10))));
    return Array.prototype.slice.call(new Uint8Array(h),0,8).map(function(x){ return x.toString(16).padStart(2,'0'); }).join('');
  }
  function acctSecret(sp,pin,siteKey){ sp=String(parseInt(sp,10)); return sp==='0'?('r|'+String(siteKey||'').trim()+'|'+pin):('a|'+sp+'|'+pin); }
  /* one encrypted entry: the settings key, locked by SP number + PIN (root: + site key) */
  async function wrapAccount(sp,pin,dk,siteKey){
    var salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
    var c=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await kekUse(acctSecret(sp,String(pin).trim(),siteKey),salt,ACC_ITER,['encrypt']),dk);
    return {id:await acctId(sp),salt:bytesB64(salt),iter:ACC_ITER,iv:bytesB64(iv),c:bytesB64(new Uint8Array(c))};
  }
  function pinProblem(pin, sp){
    var root=sp!==undefined&&String(parseInt(sp,10))==='0';
    return (root?/^[0-9]{4,8}$/:/^[0-9]{6,8}$/).test(String(pin||'').trim())?'':(root?'The root PIN is 4 to 8 digits.':'A PIN is 6 to 8 digits.');
  }
  /* A few wrong tries in a row make the form wait. This only slows down someone at the keyboard. */
  var FKEY='pssp-dts-fails';
  function failState(){ try{ return JSON.parse(localStorage.getItem(FKEY)||'{}'); }catch(e){ return {}; } }
  function throttleCheck(){ var f=failState(), w=(f.until||0)-Date.now(); if(w>0) throw new Error('Too many wrong tries. Wait '+Math.ceil(w/1000)+' seconds and try again.'); }
  function throttleFail(){ var f=failState(); f.n=(f.n||0)+1; if(f.n>=5){ f.until=Date.now()+30000; f.n=0; } try{ localStorage.setItem(FKEY,JSON.stringify(f)); }catch(e){} }
  function throttleClear(){ try{ localStorage.removeItem(FKEY); }catch(e){} }
  /* Checks an SP number and PIN (root: and the site key). Returns {sp, name, role, dk, p}. The message never says which part was wrong. */
  async function verifyLogin(sp,pin,siteKey){
    sp=cleanSp(sp); pin=String(pin||'').trim();
    if(!/^[0-9]+$/.test(sp)) throw new Error('Enter your SP number (digits only).');
    sp=String(parseInt(sp,10));
    var pp=pinProblem(pin,sp); if(pp) throw new Error(pp);
    var secret=''; if(sp==='0'){ secret=String(siteKey||'').trim()||await rootSecret(); if(!secret){ var ne=new Error('Root needs the site key on this computer. Enter it below.'); ne.needSiteKey=true; throw ne; } }
    throttleCheck();
    var acc=await fetchAccounts(), id=await acctId(sp), ent=acc.accounts.filter(function(x){ return x.id===id; })[0], dk=null, p=null, row=null;
    if(ent){
      try{ dk=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(ent.iv)},await kekUse(acctSecret(sp,pin,secret),unb64(ent.salt),ent.iter,['decrypt']),unb64(ent.c))); }catch(e){ dk=null; }
    } else { try{ await kekUse('x',new Uint8Array(16),ACC_ITER,['decrypt']); }catch(e){} }
    if(dk){
      var j=await fetchPrivate();
      if(j.v!==6) throw new Error('Login has not been moved to SP number + PIN yet. Root runs the one-time migration (admin/migrate.html).');
      try{ p=await openBody(j,dk); }catch(e){ p=null; }
      row=p&&(p.roster||[]).filter(function(x){ return String(x.sp)===sp&&!x.pending&&x.name; })[0];
    }
    if(!dk||!row){ throttleFail(); throw new Error(sp==='0'?'SP number, PIN or site key is not correct.':'SP number or PIN is not correct.'); }
    throttleClear(); if(sp==='0') await setRootSecret(secret);
    return {sp:sp,name:row.name,role:row.role||'admin',dk:dk,p:p};
  }

  /* ----- one-time move from passcodes (private.enc.json v4) to SP number + PIN accounts (v6) ----- */
  async function migrateToV6(adminPw, siteKey, rootPin){
    adminPw=String(adminPw||'').trim(); siteKey=String(siteKey||'').trim();
    if(siteKey.length<16) throw new Error('The site key must be at least 16 characters. Use a long passphrase.');
    var pp=pinProblem(rootPin,0); if(pp) throw new Error(pp);
    var j=await fetchPrivate();
    if(j.v===6) throw new Error('Login was already moved to SP number + PIN.');
    if(j.v!==4) throw new Error('private.enc.json is in an unexpected format (v'+j.v+').');
    var dk, w=j.wk&&j.wk.a;
    try{ dk=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(w.iv)},await kekUse(adminPw,unb64(w.salt),w.iter,['decrypt']),unb64(w.c))); }catch(e){ throw new Error('Wrong admin passcode.'); }
    var p=await openBody(j,dk), old=(Array.isArray(p.admins)?p.admins:[]).map(Number).filter(function(n){ return n>0; });
    /* the map overrides file is locked with p.ovk, or with the passcode when there is none: keep it readable */
    if(!p.ovk){
      var ro=await fetch(ROOT+'data/overrides.enc.json',{cache:'no-store'});
      if(ro.ok){
        var oj=await ro.json(), good=false;
        try{ await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(oj.iv)},await kekUse(adminPw,unb64(oj.salt),oj.iter,['decrypt']),unb64(oj.c)); good=true; }catch(e){}
        if(!good) throw new Error('The saved map edits (data/overrides.enc.json) cannot be opened with the admin passcode, and the settings have no separate key for them. Stopping so nothing is lost. Ask for help before migrating.');
        p.ovk=adminPw;
      } else { p.ovk=bytesB64(crypto.getRandomValues(new Uint8Array(24))); }
    }
    delete p.ap; delete p.admins;
    p.roster=[{sp:'0',name:'Root',role:'root'}].concat(old.map(function(n){ return {sp:String(n),name:'',role:'admin',pending:true}; }));
    var accts={v:1,accounts:[await wrapAccount(0,rootPin,dk,siteKey)]};
    return {p:p,dk:dk,files:[{path:'data/private.enc.json',text:await sealBody(dk,p)},{path:'data/accounts.json',text:JSON.stringify(accts,null,1)+'\n'}],pending:old};
  }

  /* ----- encrypted data files (data/*.enc.json), locked with the settings key that sits inside private.enc.json ----- */
  async function readData(path, dk){
    var r=await fetch(ROOT+path,{cache:'no-store'}); if(r.status===404) return null; if(!r.ok) throw new Error(path+' could not be loaded ('+r.status+').');
    var j=await r.json(); if(j.v!==1) throw new Error(path+' is in an unknown format.');
    var key=await crypto.subtle.importKey('raw',dk,'AES-GCM',false,['decrypt']), pt;
    try{ pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},key,unb64(j.c)); }catch(e){ throw new Error(path+' could not be opened with this passcode.'); }
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function sealData(dk, obj){
    var key=await crypto.subtle.importKey('raw',dk,'AES-GCM',false,['encrypt']), iv=crypto.getRandomValues(new Uint8Array(12));
    var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,enc.encode(JSON.stringify(obj)));
    return JSON.stringify({v:1,iv:bytesB64(iv),c:bytesB64(new Uint8Array(ct))})+'\n';
  }

  /* ----- session: kept for this browser tab only ----- */
  /* The testing login lasts for the whole sitting: it survives moving between the Testing home and the four tests, and ends when the page is refreshed, the tab is closed, it times out, or the evaluator signs out. */
  var NKEY='pssp-dts-note';
  try{
    var nav=(performance.getEntriesByType&&performance.getEntriesByType('navigation')||[])[0];
    if(nav&&nav.type==='reload'){ sessionStorage.removeItem(KEY); sessionStorage.setItem(NKEY,'This page was refreshed, so testing was locked. Sign in again with your SP number and PIN.'); }
    else{
      var r0=JSON.parse(sessionStorage.getItem(KEY)||'null');
      /* a test was started and never finished (the evaluator left it with Back or a typed address): lock, so it cannot be redone or edited */
      if(r0&&r0.inTest){ sessionStorage.removeItem(KEY); sessionStorage.setItem(NKEY,'A test was started and not finished, so testing was locked. Sign in again with your SP number and PIN.'); }
    }
  }catch(e){}
  /* coming back to a test page from the browser's back/forward cache counts as leaving it */
  window.addEventListener('pageshow',function(e){ try{ if(e.persisted){ var r=JSON.parse(sessionStorage.getItem(KEY)||'null'); if(r&&r.inTest){ sessionStorage.removeItem(KEY); sessionStorage.setItem(NKEY,'A test was started and not finished, so testing was locked. Sign in again with your SP number and PIN.'); location.replace(location.href); } } }catch(x){} });
  function takeNote(){ try{ var m=sessionStorage.getItem(NKEY); sessionStorage.removeItem(NKEY); return m||''; }catch(e){ return ''; } }
  function raw(){ try{ return JSON.parse(sessionStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  function save(s){ s.at=Date.now(); try{ sessionStorage.setItem(KEY,JSON.stringify(s)); }catch(e){} }
  function lock(){ try{ sessionStorage.removeItem(KEY); sessionStorage.removeItem('pssp-dts-admin'); }catch(e){} }
  function session(){
    var s=raw(); if(!s) return null;
    if(Date.now()-(s.at||0) > TIMEOUT_MIN*60000){ lock(); return null; }
    return s;
  }
  /* ----- log out all users -----
     data/signout.json holds one number that root raises. Each sign-in remembers the number it started under, and a sign-in
     with an older number is ended. Only numbers from that file are compared, so a device with a wrong clock is not affected. */
  var SOUT='data/signout.json';
  async function signoutNo(){ try{ var r=await fetch(ROOT+SOUT+'?t='+Date.now(),{cache:'no-store'}); if(r.ok){ var j=await r.json(); return +j.n||0; } }catch(e){} return 0; }
  async function checkSignout(){
    if(!raw()&&!araw()) return;
    var n=await signoutNo(), t=raw(), a=araw(), oldT=!!t&&n>(t.so||0), oldA=!!a&&n>(a.so||0);
    if((!oldT&&!oldA)||(t&&t.inTest)) return;      /* a running test is never cut off: it is signed out at the next page */
    if(oldT) try{ sessionStorage.removeItem(KEY); }catch(e){}
    if(oldA) adminLock();
    try{ sessionStorage.setItem(NKEY,'Root logged out all users. Sign in again with your SP number and PIN.'); }catch(e){}
    location.replace(location.href.split('#')[0]);
  }
  async function logoutAll(ctx){
    var n=Math.max((await signoutNo())+1, Math.floor(Date.now()/1000));
    var m=await saveFile(ctx,SOUT,JSON.stringify({v:1,n:n})+'\n','Log out all users');
    var a=araw(); if(a){ a.so=n; asave(a); }      /* root stays signed in */
    return m;
  }
  /* Checked on every page load. Pages other than the tests also check while left open (a test page may hold an unsaved result). */
  setTimeout(checkSignout,0);
  if(!/\/(map|codes|sop|situations|refresher)\/(index(\.html)?)?$/.test(location.pathname)){
    setInterval(checkSignout,60000);
    document.addEventListener('visibilitychange',function(){ if(!document.hidden) checkSignout(); });
  }
  /* Testing sign-in: SP number + PIN. The name comes from the admin roster, so it cannot be mistyped or borrowed. */
  async function unlock(evSp, pin){
    var a=await verifyLogin(evSp,pin);
    if(a.role==='root') throw new Error('Root manages accounts and cannot run tests. Sign in with your own admin SP number.');
    save({evName:a.name, evSp:a.sp, dk:bytesB64(a.dk), taker:null, so:await signoutNo()});
  }
  function setTaker(name, sp){
    var s=session(); if(!s) return false;
    name=String(name||'').trim().replace(/\s+/g,' '); sp=String(sp||'').trim().replace(/^sp[\s#.\-]*/i,'');
    s.taker=(name||sp)?{name:name,sp:sp}:null; save(s); return true;
  }
  /* Called the moment a test is started. The login and the SP's details stay, so the evaluator can go straight to the next test, but this test is marked as running: leaving it before it is finished locks testing, so it cannot be redone or edited. */
  function begin(name, sp){
    var s=session(); if(!s) return;
    if(name||sp){ name=String(name||'').trim().replace(/\s+/g,' '); sp=String(sp||'').trim().replace(/^sp[\s#.\-]*/i,''); s.taker={name:name,sp:sp}; }
    s.inTest=true; save(s);
  }
  /* Called when a test is finished and its result is saved: the evaluator may go back to the Testing home. */
  function finish(){ var s=session(); if(s&&s.inTest){ s.inTest=false; save(s); } }
  /* any click or key press on a page that loads this file counts as activity */
  var lastTouch=0;
  function touch(){ var now=Date.now(); if(now-lastTouch<30000) return; lastTouch=now; var s=session(); if(s) save(s); var a=araw(); if(a&&Date.now()-(a.at||0)<=TIMEOUT_MIN*60000) asave(a); }
  ['click','keydown'].forEach(function(ev){ document.addEventListener(ev,touch,true); });

  /* One signed commit through GitHub's GraphQL createCommitOnBranch (GitHub signs these, so they pass "require signed commits").
     changes: {additions:[{path,contents(base64)}], deletions:[{path}]}. Throws an Error with .stale=true if the branch moved. */
  async function ghGql(gh, br, msg, changes){
    var base='https://api.github.com/repos/'+gh.repo, H={Authorization:'Bearer '+gh.token,Accept:'application/vnd.github+json'}, repo=gh.repo;
    try{ var rr=await fetch(base,{headers:H,cache:'no-store'}); if(rr.ok){ var rj=await rr.json(); if(rj&&rj.full_name) repo=rj.full_name; } }catch(e){}
    var rf=await fetch(base+'/git/ref/heads/'+br+'?t='+Date.now(),{headers:H,cache:'no-store'});
    if(!rf.ok) throw new Error('Could not read branch '+br+' (GitHub answered '+rf.status+')');
    var oid=(await rf.json()).object.sha;
    var q={query:'mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){commit{oid}}}',
      variables:{i:{branch:{repositoryNameWithOwner:repo,branchName:br},message:{headline:msg},expectedHeadOid:oid,fileChanges:changes}}};
    var r=await fetch('https://api.github.com/graphql',{method:'POST',headers:Object.assign({'Content-Type':'application/json'},H),body:JSON.stringify(q)});
    var j=null; try{ j=await r.json(); }catch(e){}
    if(r.ok&&j&&!j.errors&&j.data&&j.data.createCommitOnBranch) return true;
    var m=(j&&j.errors&&j.errors[0]&&j.errors[0].message)||(j&&j.message)||('GitHub answered '+r.status), e=new Error('GitHub refused the save: '+m);
    e.stale=/expected|head|stale|changed|conflict/i.test(m); throw e;
  }
  function b64(text){ return btoa(unescape(encodeURIComponent(text))); }

  /* Several files in ONE signed commit (all or nothing). files: [{path, text}] */
  async function ghCommit(gh, msg, files){
    var br=branchFor(gh), last=null;
    for(var g=0;g<4;g++){
      try{ await ghGql(gh,br,msg,{additions:files.map(function(f){ return {path:f.path,contents:b64(f.text)}; })}); return; }
      catch(e){ last=e; if(!e.stale) break; await new Promise(function(res){ setTimeout(res,700*(g+1)); }); }
    }
    throw last||new Error('Could not save.');
  }
  /* Saves a file to the repository with the autosave token from the settings (admin pages only). */
  async function ghPut(gh, path, text, msg){
    var br=branchFor(gh), url='https://api.github.com/repos/'+gh.repo+'/contents/'+path;
    var H={Authorization:'Bearer '+gh.token,Accept:'application/vnd.github+json'}, gerr=null;
    /* first choice: a signed GraphQL commit (works when the repository requires signed commits) */
    for(var g=0;g<4;g++){
      try{ await ghGql(gh,br,msg,{additions:[{path:path,contents:b64(text)}]}); return; }
      catch(e){ gerr=e; if(!e.stale) break; await new Promise(function(res){ setTimeout(res,700*(g+1)); }); }
    }
    /* fallback: the plain file-save call */
    for(var k=0;k<3;k++){
      var sha, r0=await fetch(url+'?ref='+br+'&t='+Date.now(),{headers:H,cache:'no-store'});
      if(r0.ok) sha=(await r0.json()).sha; else if(r0.status!==404) throw new Error('GitHub answered '+r0.status);
      var body={message:msg,content:b64(text),branch:br}; if(sha) body.sha=sha;
      var r=await fetch(url,{method:'PUT',headers:Object.assign({'Content-Type':'application/json'},H),body:JSON.stringify(body)});
      if(r.ok) return;
      if(r.status!==409&&r.status!==422) throw new Error('GitHub answered '+r.status+(r.status===401||r.status===403?' (the saved token may have expired)':''));
    }
    throw new Error('Could not save'+(gerr?' ('+gerr.message+')':' after 3 tries')+'.');
  }

  /* Deletes a file from the repository with the autosave token. Returns false if the file was already gone.
     Uses GitHub's GraphQL createCommitOnBranch: unlike the REST file-delete call, its commits are signed by GitHub
     (Verified), so it works when the repository requires signed commits. */
  async function ghDelete(gh, path, msg){
    var br=branchFor(gh), base='https://api.github.com/repos/'+gh.repo;
    var H={Authorization:'Bearer '+gh.token,Accept:'application/vnd.github+json'};
    var last='', repo=gh.repo;
    /* a renamed repository still answers REST calls under its old name, but GraphQL does not: ask for the current name */
    try{ var rr=await fetch(base,{headers:H,cache:'no-store'}); if(rr.ok){ var rj=await rr.json(); if(rj&&rj.full_name) repo=rj.full_name; } }catch(e){}
    for(var k=0;k<4;k++){
      var r0=await fetch(base+'/contents/'+path+'?ref='+br+'&t='+Date.now(),{headers:H,cache:'no-store'});
      if(r0.status===404) return false; if(!r0.ok) throw new Error('GitHub answered '+r0.status);
      var rf=await fetch(base+'/git/ref/heads/'+br+'?t='+Date.now(),{headers:H,cache:'no-store'});
      if(!rf.ok) throw new Error('Could not read branch '+br+' (GitHub answered '+rf.status+')');
      var oid=(await rf.json()).object.sha;
      var q={query:'mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){commit{oid}}}',
        variables:{i:{branch:{repositoryNameWithOwner:repo,branchName:br},message:{headline:msg},expectedHeadOid:oid,fileChanges:{deletions:[{path:path}]}}}};
      var r=await fetch('https://api.github.com/graphql',{method:'POST',headers:Object.assign({'Content-Type':'application/json'},H),body:JSON.stringify(q)});
      var j=null; try{ j=await r.json(); }catch(e){}
      if(r.ok&&j&&!j.errors&&j.data&&j.data.createCommitOnBranch) return true;
      last=(j&&j.errors&&j.errors[0]&&j.errors[0].message)||(j&&j.message)||('GitHub answered '+r.status);
      if(!/expected|head|stale|changed|conflict/i.test(last)) break;   /* only a moved branch is worth retrying */
      await new Promise(function(res){ setTimeout(res,700*(k+1)); });
    }
    throw new Error('GitHub refused the delete: '+last);
  }
  /* Adds one line to the end of a plain text file in the repository (creates it the first time). */
  async function ghAppend(gh, path, line, msg){
    var br=branchFor(gh), url='https://api.github.com/repos/'+gh.repo+'/contents/'+path;
    var H={Authorization:'Bearer '+gh.token,Accept:'application/vnd.github+json'}, last;
    for(var k=0;k<4;k++){
      var old='', r0=await fetch(url+'?ref='+br+'&t='+Date.now(),{headers:H,cache:'no-store'});
      if(r0.ok){ var j=await r0.json(); old=decodeURIComponent(escape(atob(String(j.content||'').replace(/\n/g,'')))); } else if(r0.status!==404) throw new Error('GitHub answered '+r0.status);
      var text=old+(old&&old.slice(-1)!=='\n'?'\n':'')+line+'\n';
      try{ await ghGql(gh,br,msg,{additions:[{path:path,contents:b64(text)}]}); return; }
      catch(e){ last=e; if(!e.stale) throw e; await new Promise(function(res){ setTimeout(res,700*(k+1)); }); }
    }
    throw last||new Error('Could not save after 4 tries.');
  }

  /* ----- admin session: one sign-in for every setup page, kept for this browser tab only ----- */
  var AKEY='pssp-dts-admin';
  function araw(){ try{ return JSON.parse(sessionStorage.getItem(AKEY)||'null'); }catch(e){ return null; } }
  function asave(s){ s.at=Date.now(); try{ sessionStorage.setItem(AKEY,JSON.stringify(s)); }catch(e){} }
  function adminLock(){ try{ sessionStorage.removeItem(AKEY); }catch(e){} }
  function adminSession(){ var s=araw(); if(!s) return null; if(Date.now()-(s.at||0)>TIMEOUT_MIN*60000){ adminLock(); return null; } return s; }
  function cleanName(n){ return String(n||'').trim().replace(/\s+/g,' '); }
  function cleanSp(n){ return String(n||'').trim().replace(/^sp[\s#.\-]*/i,''); }
  async function adminSignIn(sp,pin,siteKey){
    var a=await verifyLogin(sp,pin,siteKey);
    asave({name:a.name,sp:a.sp,role:a.role,dk:bytesB64(a.dk),so:await signoutNo()});
    var o=await openBoth(null,true); o.name=a.name; o.sp=a.sp; o.role=a.role; o.who=a.name+', SP '+a.sp; return o;
  }
  /* Re-checks the roster every time, so removing an admin ends their open sessions at the next page. */
  async function adminOpen(){
    var s=adminSession(); if(!s) return null;
    try{
      var o=await openBoth(null,true), r=(o.p.roster||[]).filter(function(x){ return String(x.sp)===String(s.sp)&&!x.pending&&x.name; })[0];
      if(!r) throw new Error('gone');
      o.name=r.name; o.sp=String(r.sp); o.role=r.role||'admin'; o.who=r.name+', SP '+r.sp; asave({name:o.name,sp:o.sp,role:o.role,dk:s.dk,so:s.so}); return o;
    }catch(e){ adminLock(); return null; }
  }
  /* Puts the admin sign-in form into a <section> and calls ready(ctx) once an admin is in. Already signed in: no form. */
  /* The sign-in form lives only on the admin hub (opts.login). Every other admin page sends you there and brings you back after. */
  function nextPath(){ var q=(location.search.match(/[?&]next=([^&]*)/)||[])[1]; if(!q) return ''; try{ q=decodeURIComponent(q); }catch(e){ return ''; } return /^[A-Za-z0-9_\-\/.]+\.html$|^[A-Za-z0-9_\-\/]+\/$/.test(q)&&q.indexOf('..')<0&&q.charAt(0)!=='/'?q:''; }
  function adminGate(sec, ready, opts){
    opts=opts||{};
    function go(ctx){ sec.hidden=true; ready(ctx); }
    adminOpen().then(function(o){ if(o) return go(o);
      if(!opts.login){ var rel=location.href.slice(ROOT.length).split(/[?#]/)[0]; if(rel&&rel.slice(-1)!=='/'&&!/\.html$/.test(rel)) rel+='.html'; location.replace(ROOT+'admin/'+(rel?'?next='+encodeURIComponent(rel):'')); return; }
      sec.hidden=false;
      var SEC='-webkit-text-security:disc;text-security:disc';
      sec.innerHTML='<h2>Admin sign-in</h2><p>Enter your SP number and PIN. Your name and SP number are recorded with every save. You sign in once for all setup pages.</p>'
        +'<form autocomplete="off" style="display:flex;flex-direction:column;gap:14px"><div class="row"><div class="grow"><label for="agS">SP number</label><input type="text" id="agS" name="sp-no" autocomplete="off" inputmode="numeric" placeholder="Your SP number"></div>'
        +'<div class="grow"><label for="agP">PIN</label><input type="text" class="secret" id="agP" name="pin-code" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore inputmode="numeric" maxlength="8" style="'+SEC+'"></div></div>'
        +'<div id="agKw" hidden><label for="agK">Site key (root only, first time on this computer)</label><input type="text" class="secret" id="agK" name="site-key" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore style="'+SEC+'"></div>'
        +'<p class="err" role="alert"></p><div class="row"><button type="submit">Sign in</button><a class="btn alt" href="'+ROOT+'">Home</a></div></form>';
      var f=sec.querySelector('form'), er=sec.querySelector('form .err'), b=sec.querySelector('button[type=submit]'), sp=sec.querySelector('#agS');
      er.textContent=takeNote();
      function kw(){ var root=String(parseInt(cleanSp(sp.value),10))==='0'; if(!root){ sec.querySelector('#agKw').hidden=true; return; } rootSecret().then(function(k){ sec.querySelector('#agKw').hidden=!!k; }); }
      sp.addEventListener('input',kw); kw();
      f.addEventListener('submit',function(e){ e.preventDefault(); er.textContent='Signing in…'; b.disabled=true;
        adminSignIn(sp.value,sec.querySelector('#agP').value,sec.querySelector('#agK').value).then(function(o){ sec.querySelector('#agP').value=''; sec.querySelector('#agK').value=''; go(o); }).catch(function(x){ if(x&&x.needSiteKey) sec.querySelector('#agKw').hidden=false; er.textContent=(x&&x.message)||String(x); b.disabled=false; });
      });
    });
  }
  /* Saves a text file to the repo with the autosave token; with no token, downloads it for the admin to upload. Returns a sentence to show. */
  async function saveFile(ctx, path, text, msg){
    var gh=ctx&&ctx.p&&ctx.p.gh;
    if(gh&&gh.token){ await ghPut(gh,path,text,msg+' ('+ctx.who+')'); return 'Saved'+(DEV_BRANCH&&isDev?' to the dev branch':'')+'. Pages pick it up within a minute or two.'; }
    var u=URL.createObjectURL(new Blob([text],{type:'application/json'})), a=document.createElement('a'); a.href=u; a.download=path.split('/').pop(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(u);},4000);
    return 'Autosave is off, so the file was downloaded. Upload '+a.download+' to the '+path.split('/').slice(0,-1).join('/')+' folder in the repository.';
  }

  /* a finished test saves its result through PSSPVault.save: that call also marks the test as finished (kept here so it holds even if vault-save.js is an older copy) */
  (function(){
    var v=window.PSSPVault;
    function wrap(o){ if(o&&typeof o.save==='function'&&!o.__dts){ var f=o.save; o.save=function(){ try{ finish(); }catch(e){} return f.apply(this,arguments); }; o.__dts=1; } return o; }
    try{ Object.defineProperty(window,'PSSPVault',{configurable:true,get:function(){ return v; },set:function(x){ v=wrap(x); }}); if(v) wrap(v); }catch(e){}
  })();

  window.DTS={nextPath:nextPath,ROOT:ROOT,isDev:isDev,DEV_BRANCH:DEV_BRANCH,branchFor:branchFor,TIMEOUT_MIN:TIMEOUT_MIN,openPrivate:openPrivate,openBoth:openBoth,readData:readData,sealData:sealData,adminSession:adminSession,adminSignIn:adminSignIn,adminOpen:adminOpen,adminLock:adminLock,adminGate:adminGate,saveFile:saveFile,ghDelete:ghDelete,ghAppend:ghAppend,session:session,begin:begin,finish:finish,takeNote:takeNote,unlock:unlock,lock:lock,sessionKey:sessionKey,rootSecret:rootSecret,setRootSecret:setRootSecret,forgetRoot:forgetRoot,verifyLogin:verifyLogin,fetchAccounts:fetchAccounts,wrapAccount:wrapAccount,acctId:acctId,sealBody:sealBody,pinProblem:pinProblem,migrateToV6:migrateToV6,ghCommit:ghCommit,cleanName:cleanName,cleanSp:cleanSp,logoutAll:logoutAll,setTaker:setTaker,ghPut:ghPut};

  /* a small banner so nobody mistakes a preview copy for the live site */
  if(isDev){ document.addEventListener('DOMContentLoaded',function(){ var b=document.createElement('div'); b.textContent='Preview copy (dev). Not the live testing site.'; b.style.cssText='position:fixed;left:0;bottom:0;z-index:99999;background:#8A6410;color:#fff;font:600 11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;text-transform:uppercase;padding:3px 10px'; b.className='noprint'; document.body.appendChild(b); }); }
})();
