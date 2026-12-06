/* Reads the text of a .docx in the browser (no libraries). window.PSSPDocx.read(file) -> {paras:[{text,heading}]}; sentences(paras) -> [{section,sentence}] */
(function(){
  function u16(b,o){ return b[o]|(b[o+1]<<8); }
  function u32(b,o){ return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0; }
  async function inflate(data){
    var s=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function entry(buf, name){
    var b=new Uint8Array(buf), i=b.length-22;
    while(i>=0&&u32(b,i)!==0x06054b50) i--;
    if(i<0) throw new Error('This does not look like a Word (.docx) file.');
    var n=u16(b,i+10), p=u32(b,i+16);
    for(var k=0;k<n;k++){
      if(u32(b,p)!==0x02014b50) break;
      var method=u16(b,p+10), csize=u32(b,p+20), nl=u16(b,p+28), el=u16(b,p+30), cl=u16(b,p+32), lo=u32(b,p+42);
      var nm=new TextDecoder().decode(b.subarray(p+46,p+46+nl));
      if(nm===name){
        var lnl=u16(b,lo+26), lel=u16(b,lo+28), ds=lo+30+lnl+lel, raw=b.subarray(ds,ds+csize);
        if(method===0) return raw; if(method===8) return inflate(raw);
        throw new Error('Unsupported compression in the .docx.');
      }
      p+=46+nl+el+cl;
    }
    return null;
  }
  /* Decodes the five XML entities and numeric character references. */
  function unent(t){
    return t.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi,function(m,e){
      var l=e.toLowerCase();
      if(l==='amp') return '&'; if(l==='lt') return '<'; if(l==='gt') return '>'; if(l==='quot') return '"'; if(l==='apos') return "'";
      var n=l.charAt(1)==='x'?parseInt(l.slice(2),16):parseInt(l.slice(1),10);
      return (n>0&&n<=0x10FFFF&&!(n>=0xD800&&n<=0xDFFF))?String.fromCodePoint(n):'';
    });
  }
  /* Reads the paragraphs straight from the XML text. Nothing is parsed into a DOM, so the file's text is never handed to an HTML or XML parser. */
  async function read(file){
    var buf=await file.arrayBuffer(), xml=await entry(buf,'word/document.xml');
    if(!xml) throw new Error('word/document.xml was not found. Is this a Word (.docx) file?');
    var src=new TextDecoder().decode(xml);
    if(src.indexOf('<w:')<0) throw new Error('The document could not be read.');
    var out=[], open=[], re=/<(\/?)(w:[A-Za-z]+)((?:\s[^<>]*?)?)(\/?)>/g, m, last=0;
    while((m=re.exec(src))){
      var close=m[1]==='/', tag=m[2], attrs=m[3], selfc=m[4]==='/', k;
      if(tag==='w:p'){
        if(close){ var d=open.pop(); if(d){ d.txt=d.txt.replace(/\s+/g,' ').trim(); } }
        else if(!selfc){ var para={txt:'',heading:false,styled:false}; open.push(para); out.push(para); }
      } else if(!close&&open.length){
        if(tag==='w:pStyle'){
          var sv=/\sw:val="([^"]*)"/.exec(attrs);
          open.forEach(function(o){ if(!o.styled){ o.styled=true; o.heading=/^(heading|title)/i.test(sv?unent(sv[1]):''); } });
        } else if(tag==='w:tab'||tag==='w:br'){
          open.forEach(function(o){ o.txt+=' '; });
        } else if(tag==='w:t'&&!selfc){
          var e=src.indexOf('</w:t>',re.lastIndex); if(e<0) e=src.length;
          var t=unent(src.slice(re.lastIndex,e));
          open.forEach(function(o){ o.txt+=t; });
          re.lastIndex=e;
        }
      }
    }
    return {paras:out.map(function(o){ return {text:o.txt.replace(/\s+/g,' ').trim(),heading:o.heading}; }).filter(function(o){ return o.text; })};
  }
  /* Splits paragraphs into sentences, remembering the nearest heading above each. */
  function sentences(paras){
    var res=[], sec='';
    paras.forEach(function(p){
      if(p.heading||(p.text.length<60&&!/[.!?]$/.test(p.text)&&/^[A-Z0-9]/.test(p.text)&&p.text.split(' ').length<=8&&!/\d/.test(p.text.slice(-1)))){ sec=p.text; return; }
      p.text.replace(/\s+/g,' ').split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/).forEach(function(s){ s=s.trim(); if(s.length>=20) res.push({section:sec,sentence:s}); });
    });
    return res;
  }
  window.PSSPDocx={read:read,sentences:sentences};
})();
