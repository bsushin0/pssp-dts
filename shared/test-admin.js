/* "Admin" link for a test that is running (the RCT and SOP pages, alone or inside the Refresher).
   An admin signs in with SP number and PIN, then can cancel the test. Cancelling throws the test away, ends the Refresher if one is running,
   keeps the evaluator's testing unlock, and goes back to the Testing home. TestAdmin.attach(sectionElement) adds the link inside that section. */
(function(){
  function el(tag,props,kids){ var e=document.createElement(tag); Object.keys(props||{}).forEach(function(k){ if(k==='style') e.style.cssText=props[k]; else if(k==='text') e.textContent=props[k]; else e.setAttribute(k,props[k]); }); (kids||[]).forEach(function(c){ e.appendChild(c); }); return e; }
  function leave(){
    window.onbeforeunload=null;
    try{ DTS.finish(); }catch(e){}
    try{ if(window.REF) REF.clear(); }catch(e){}
    location.href=DTS.ROOT+'#testing';
  }
  function open(){
    var box=el('div',{style:'background:#fff;color:#111;max-width:380px;width:92%;padding:20px;border-radius:8px;display:flex;flex-direction:column;gap:12px;font:500 .95rem system-ui,sans-serif'});
    var ov=el('div',{role:'dialog','aria-modal':'true','aria-label':'Admin',style:'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:9999'},[box]);
    var err=el('p',{role:'alert',style:'margin:0;color:#a00;min-height:1.2em'});
    function close(){ ov.remove(); }
    function signIn(){
      box.textContent='';
      var sp=el('input',{type:'text',inputmode:'numeric',autocomplete:'off',placeholder:'Your SP number',style:'width:100%;padding:8px;box-sizing:border-box'});
      var pin=el('input',{type:'text',autocomplete:'off',autocapitalize:'off',spellcheck:'false',inputmode:'numeric',maxlength:'8',placeholder:'PIN','data-lpignore':'true','data-1p-ignore':'',style:'width:100%;padding:8px;box-sizing:border-box;-webkit-text-security:disc;text-security:disc'});
      var key=el('input',{type:'text',autocomplete:'off',spellcheck:'false',placeholder:'Site key (root, first time on this computer)',style:'width:100%;padding:8px;box-sizing:border-box;display:none;-webkit-text-security:disc;text-security:disc'});
      var go=el('button',{type:'submit',text:'Sign in',style:'padding:8px 14px'}), no=el('button',{type:'button',text:'Close',style:'padding:8px 14px'});
      var form=el('form',{autocomplete:'off',style:'display:flex;flex-direction:column;gap:10px'},[el('h2',{text:'Admin sign-in',style:'margin:0;font-size:1.2rem'}),el('p',{text:'Sign in to cancel this test.',style:'margin:0'}),sp,pin,key,err,el('div',{style:'display:flex;gap:8px'},[go,no])]);
      form.addEventListener('submit',function(e){
        e.preventDefault(); err.textContent=''; go.disabled=true;
        DTS.verifyLogin(sp.value,pin.value,key.value).then(function(a){ pin.value=''; confirmStep(a); }).catch(function(x){ if(x&&x.needSiteKey) key.style.display=''; err.textContent=(x&&x.message)||String(x); go.disabled=false; });
      });
      no.onclick=close; box.appendChild(form); sp.focus();
    }
    function confirmStep(a){
      box.textContent='';
      var armed=false, t=null;
      var c=el('button',{type:'button',text:'Cancel this test',style:'padding:8px 14px'}), back=el('button',{type:'button',text:'Keep testing',style:'padding:8px 14px'});
      c.onclick=function(){
        if(!armed){ armed=true; c.textContent='Click again to discard this test'; clearTimeout(t); t=setTimeout(function(){ armed=false; c.textContent='Cancel this test'; },6000); return; }
        clearTimeout(t); leave();
      };
      back.onclick=close;
      box.appendChild(el('h2',{text:'Admin',style:'margin:0;font-size:1.2rem'})); box.appendChild(el('p',{text:'Signed in as '+a.name+' (SP '+a.sp+'). Cancelling throws this test away and returns to the Testing home.',style:'margin:0'}));
      box.appendChild(el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'},[c,back]));
    }
    signIn(); document.body.appendChild(ov);
  }
  function attach(section){
    if(!section||section.querySelector('.ta-link')) return;
    var b=el('button',{type:'button',class:'ta-link',text:'Admin',style:'background:none;border:0;padding:6px 2px;margin-top:8px;color:inherit;font:600 .78rem ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;text-decoration:underline;align-self:flex-start'});
    b.onclick=open; section.appendChild(b);
  }
  window.TestAdmin={attach:attach};
})();
