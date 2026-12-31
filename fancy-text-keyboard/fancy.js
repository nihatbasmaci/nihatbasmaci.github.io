/* Turns typed text into Unicode text styles. Runs in the browser only; nothing is sent. */
(function(){
  var A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function run(up,low,dig,fix){
    var m={};
    for(var i=0;i<26;i++){m[A[i]]=String.fromCodePoint(up+i);m[A[26+i]]=String.fromCodePoint(low+i);}
    if(dig)for(var d=0;d<10;d++)m[A[52+d]]=String.fromCodePoint(dig+d);
    for(var k in fix||{})m[k]=fix[k];
    return m;
  }
  var circled=run(0x24B6,0x24D0,0x245F);circled['0']='\u24EA';
  var small={},sc='ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
  Array.from(sc).forEach(function(c,i){small[A[i]]=c;small[A[26+i]]=c;});
  var M={
    boldSerif:run(0x1D400,0x1D41A,0x1D7CE),
    script:run(0x1D49C,0x1D4B6,0,{B:'ℬ',E:'ℰ',F:'ℱ',H:'ℋ',I:'ℐ',L:'ℒ',M:'ℳ',R:'ℛ',e:'ℯ',g:'ℊ',o:'ℴ'}),
    boldScript:run(0x1D4D0,0x1D4EA),
    sansBold:run(0x1D5D4,0x1D5EE,0x1D7EC),
    doubleStruck:run(0x1D538,0x1D552,0x1D7D8,{C:'ℂ',H:'ℍ',N:'ℕ',P:'ℙ',Q:'ℚ',R:'ℝ',Z:'ℤ'}),
    fraktur:run(0x1D504,0x1D51E,0,{C:'ℭ',H:'ℌ',I:'ℑ',R:'ℜ',Z:'ℨ'}),
    boldFraktur:run(0x1D56C,0x1D586),
    italicSerif:run(0x1D434,0x1D44E,0,{h:'ℎ','ı':'\u{1D6A4}'}),
    monospace:run(0x1D670,0x1D68A,0x1D7F6),
    circled:circled,
    fullwidth:run(0xFF21,0xFF41,0xFF10),
    smallCaps:small,
    negSquared:run(0x1F170,0x1F170)
  };
  var plainTurkish={circled:1,fullwidth:1,smallCaps:1,negSquared:1};
  function style(id,text){
    var m=M[id];
    if(!plainTurkish[id])text=text.normalize('NFD');
    return Array.from(text).map(function(c){return m[c]||c;}).join('');
  }
  window.fancyStyle=style;
  document.querySelectorAll('[data-copy]').forEach(function(b){
    if(!navigator.clipboard)return;
    b.classList.add('on');
    b.addEventListener('click',function(){navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function(){
      b.textContent=b.getAttribute('data-done');setTimeout(function(){b.textContent=b.getAttribute('data-label');},1600);});});
  });
  var root=document.querySelector('.type');if(!root)return;
  var field=root.querySelector('input'),rows=root.querySelectorAll('[data-s]');
  root.classList.add('on');
  function draw(){
    var t=field.value||field.getAttribute('data-empty');
    rows.forEach(function(r){r.querySelector('.s').textContent=style(r.getAttribute('data-s'),t);});
  }
  field.addEventListener('input',draw);
  root.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    var text=b.parentNode.querySelector('.s').textContent,done=b.getAttribute('data-done'),label=b.getAttribute('data-label');
    function ok(){b.textContent=done;b.classList.add('ok');setTimeout(function(){b.textContent=label;b.classList.remove('ok');},1600);}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(ok,function(){select(b);});else select(b);
  });
  function select(b){var r=document.createRange();r.selectNodeContents(b.parentNode.querySelector('.s'));var s=getSelection();s.removeAllRanges();s.addRange(r);}
  draw();
})();
