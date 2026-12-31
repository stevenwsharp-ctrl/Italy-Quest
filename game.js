'use strict';
const $=s=>document.querySelector(s), app=$('#app'), ABC='ABCD', esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
const codegen=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('');
const params=new URLSearchParams(location.search), requested=(params.get('room')||'').toUpperCase();
const defaults=[
 {question:'Which Italian city is famous for its canals and gondolas?',options:['Rome','Venice','Florence','Naples'],correct:1,kind:'choice',seconds:25,photo:'',reveal:'Venice',fact:'Venice is built across islands in a lagoon.',aliases:''},
 {question:'Which city is home to the Colosseum?',options:['Milan','Pisa','Rome','Verona'],correct:2,kind:'choice',seconds:20,photo:'',reveal:'Rome',fact:'The Colosseum was inaugurated in 80 CE.',aliases:''},
 {question:'Name the region that includes Florence and Siena.',options:['','','',''],correct:0,kind:'text',seconds:30,photo:'',reveal:'Tuscany',fact:'Tuscany is known for hill towns, landscapes and Renaissance art.',aliases:'Tuscany|Toscana'},
 {question:'Which Italian city is closely associated with the modern pizza?',options:['Naples','Turin','Bologna','Genoa'],correct:0,kind:'choice',seconds:25,photo:'',reveal:'Naples',fact:'Neapolitan pizza making is recognized as intangible cultural heritage.',aliases:''}
];
let deck=structuredClone(defaults), mode='internet', serverBase='', role='', room='', secret='', state, players={}, answers={}, round=-1, phase='lobby', deadline=0, rev=0, peer, connections=new Map(), playerConn, playerId=localStorage.getItem('italy-player')||random(), playerName='', locked=false, lastRound=-1, lastRev=-1, pollTimer, busy=false, localHost=false, startedAt=0, relay=null, onlineEpoch=0, heartbeat=null, joinAccepted=null, pendingAnswer=null, peerReady=false, peerScriptPromise=null;
localStorage.setItem('italy-player',playerId);
const toast=t=>{const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',3400)};
const brand=()=>'<div class="brand"><span class="flag" aria-label="Italian flag"></span><span>ITALY <b>QUEST</b></span></div>';
const head=(extra='')=>'<header>'+brand()+'<div class="row">'+extra+'</div></header>';
function copyText(t){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(t).then(()=>toast('Copied!')).catch(()=>prompt('Copy this link:',t));else prompt('Copy this link:',t)}
function full(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>toast('Use your browser’s full-screen option.'))}
function db(){return new Promise((resolve,reject)=>{let r=indexedDB.open('ItalyQuest',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function saveDeck(){try{let d=await db();let tx=d.transaction('data','readwrite');tx.objectStore('data').put(deck,'deck');await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=j});d.close();return true}catch(e){toast('Could not save in this browser. Export your quiz to keep it.');return false}}
async function loadDeck(){try{let d=await db();let r=d.transaction('data').objectStore('data').get('deck');let v=await new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=b});d.close();if(Array.isArray(v)){deck=upgradeDeck(v);if(deck!==v)await saveDeck()}}catch{}}
function safePhoto(p){return typeof p==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)?p:''}
function normalized(q){return {enabled:q.enabled!==false,selectionMode:q.selectionMode===true,photoName:String(q.photoName||'').slice(0,200),question:String(q.question||'').slice(0,240),kind:q.kind==='text'?'text':'choice',options:Array.from({length:4},(_,i)=>String(q.options?.[i]||'').slice(0,120)),correct:Math.min(3,Math.max(0,Number(q.correct)||0))|0,seconds:Math.min(180,Math.max(10,Number(q.seconds)||30))|0,photo:safePhoto(q.photo),reveal:String(q.reveal||'').slice(0,160),fact:String(q.fact||'').slice(0,500),aliases:String(q.aliases||'').slice(0,400)}}
function valid(q){return q.question.trim()&&(q.kind==='choice'?q.options.every(x=>x.trim())&&new Set(q.options.map(x=>x.trim().toLowerCase())).size===4:!!(q.aliases.trim()||q.reveal.trim()))}
function upgradeDeck(rounds){
 if(!rounds.some(q=>q.photo&&q.selectionMode!==true))return rounds;
 // The old gallery used separate transient selection, which was never saved.
 // Retain every photo/question, but start legacy photo games with an empty lineup.
 return rounds.map(q=>q.selectionMode===true?q:{...q,selectionMode:true,enabled:false});
}
function preparePhotoLibrary(except=null){
 if(deck.some(q=>q.photo))return;
 for(const q of deck){if(q!==except){q.enabled=false;q.selectionMode=true}}
}
function activeDeck(){return deck.filter(q=>q.enabled!==false)}
function blank(){return normalized({question:'',seconds:30,options:['','','',''],correct:0,enabled:true,selectionMode:true})}
function home(){role='';stopOnline();app.dataset.view='home';app.innerHTML=head()+'<section class="panel hero"><div><div class="eyebrow">IL GRANDE VIAGGIO</div><h1>Italy<br><em>Quest.</em></h1><p>One big screen. Everyone’s phone. How well do you know the places, people and stories behind the pictures?</p><div class="row"><button class="accent" id="host">Host a game →</button><button id="join">Join a game</button><button class="ghost" id="edit">Build your quiz</button></div><div class="home-drop-hint"><span class="drop-mini-icon">＋</span> Drag photos anywhere on this page to build your quiz.</div></div><div class="map-poster"><div class="map-title"><span>ITALIA</span><small>47° N — 36° N</small></div>'+italyMap()+'<div class="map-caption"><strong>La dolce vita.</strong><span>From the Alps to Sicily</span></div></div></section><footer>'+ (mode==='lan'?'Local Wi-Fi mode • no internet needed':'Online mode • direct connection + encrypted relay')+'</footer>';$('#host').onclick=setup;$('#join').onclick=joinForm;$('#edit').onclick=editor}
function setup(){app.dataset.view='setup';app.innerHTML=head('<button id="back" class="ghost">Home</button>')+'<section class="panel stack"><div><div class="eyebrow">Host desk</div><h2>Ready for game night?</h2></div><div class="grid2"><div class="panel stack"><h3>Your quiz</h3><div class="stat">'+activeDeck().length+' rounds</div><p class="muted">'+activeDeck().filter(q=>q.photo).length+' photo rounds • '+activeDeck().filter(q=>q.kind==='text').length+' write-in rounds</p><button id="edit">Edit questions & photos</button></div><div class="panel stack"><h3>Connect your players</h3><p>Open this screen on your TV. Each player joins the room on a phone and enters a nickname.</p><p class="muted">'+(mode==='lan'?'Everyone must be connected to the same Wi-Fi.':'Online mode tries a direct connection and a public, encrypted relay. Use nicknames, not sensitive information. Photos stay on this device. For private or offline play, use the Mac launcher.')+'</p><button class="primary" id="start">Create room</button></div></div></section>';$('#back').onclick=home;$('#edit').onclick=editor;$('#start').onclick=async()=>{if(!activeDeck().length||!activeDeck().every(valid)){toast('Include at least one round and complete the answers for every included round.');editor();return}$('#start').disabled=true;$('#start').textContent='Creating room…';try{await startHost()}catch(e){role='';stopOnline();toast(e.message);setup()}}}
function editor(){role='editor';app.dataset.view='editor';app.innerHTML=head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><div class="row between"><div><div class="eyebrow">Quiz workshop</div><h2>Make it personal.</h2></div><div class="row"><button id="import">Import quiz</button><button id="export">Export quiz</button><input type="file" id="importFile" accept=".json,application/json" class="hidden"></div></div><p class="muted">Upload travel photos, then click the ones you want to turn into rounds. Only your selected photos appear in the question editor. Photos stay on this device.</p><section id="gallery" class="photo-library"></section><div id="editList"></div><div class="toolbar row"><button class="primary" id="add">+ Add text question</button><button id="save">Save quiz</button><button class="accent" id="play">Play this quiz</button><button class="danger" id="reset">Restore sample</button></div></section>';$('#back').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}saveDeck();home()};$('#add').onclick=()=>{deck.push(blank());renderEdits();saveDeck();$('#editList').lastElementChild.scrollIntoView({behavior:'smooth',block:'start'})};$('#save').onclick=async()=>{if(await saveDeck())toast('Quiz saved on this device.')};$('#play').onclick=async()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}await saveDeck();setup()};$('#reset').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}if(confirm('Replace your current quiz with the sample? Export a copy first if needed.')){deck=structuredClone(defaults);renderEdits();saveDeck()}};$('#export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:3,title:'Italy Quest',rounds:deck})],{type:'application/json'}));a.download='italy-quest-quiz.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$('#import').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}$('#importFile').click()};$('#importFile').onchange=async e=>{try{let file=e.target.files[0];if(!file)return;if(file.size>250e6)throw Error('Quiz file is too large.');let obj=JSON.parse(await file.text());let rounds=Array.isArray(obj)?obj:obj.rounds;if(!Array.isArray(rounds)||rounds.length>150)throw Error('Invalid quiz file.');deck=upgradeDeck(rounds.map(normalized));renderEdits();await saveDeck();toast('Quiz imported!')}catch(e){toast(e.message)}};renderEdits()}
function renderEdits(){const list=$('#editList'),lineup=deck.map((q,i)=>({q,i})).filter(({q})=>q.enabled!==false);list.innerHTML='<div class="lineup-heading"><h2>Question settings</h2><p class="muted">'+lineup.length+' round(s) selected. Choose photos above to add more.</p></div>'+(lineup.length?lineup.map(({q,i},j)=>'<article class="editrow '+(q.enabled===false?'is-skipped':'')+'" data-i="'+i+'"><div class="row between"><div class="row"><h3>Round '+(j+1)+'</h3><span class="round-state '+(q.enabled===false?'is-off':valid(q)?'is-ready':'is-draft')+'">'+(q.enabled===false?'Skipped':valid(q)?'Ready':'Needs answer')+'</span></div><div class="row"><button data-action="toggle" class="'+(q.enabled===false?'ghost':'primary')+'">'+(q.enabled===false?'Include round':'Remove from lineup')+'</button><button data-action="up" '+(j===0?'disabled':'')+'>↑</button><button data-action="down" '+(j===lineup.length-1?'disabled':'')+'>↓</button><button class="danger" data-action="remove">Remove</button></div></div><div class="editor-grid"><div><label>Photo (optional)</label>'+(q.photo?'<img class="thumb" src="'+q.photo+'" alt="Round photo"><button data-action="clear">Remove photo</button>':'<div class="thumb center" style="display:grid;place-items:center">No photo yet</div>')+'<input type="file" data-field="photo" accept="image/*,.heic,.heif,.img"><label>Time limit (seconds)</label><input type="number" min="10" max="180" data-field="seconds" value="'+q.seconds+'"></div><div><label>Question</label><input data-field="question" maxlength="240" value="'+esc(q.question)+'"><label>Answer type</label><select data-field="kind"><option value="choice" '+(q.kind==='choice'?'selected':'')+'>Multiple choice</option><option value="text" '+(q.kind==='text'?'selected':'')+'>Type the answer</option></select>'+(q.kind==='choice'?q.options.map((x,j)=>'<label>Option '+ABC[j]+'</label><div class="row" style="flex-wrap:nowrap"><input type="radio" name="correct-'+i+'" data-field="correct" value="'+j+'" '+(q.correct===j?'checked':'')+' style="width:auto" aria-label="Option '+ABC[j]+' is correct"><input data-option="'+j+'" value="'+esc(x)+'" maxlength="120"></div>').join('')+'<small>Mark the correct option using its radio button.</small>':'<label>Accepted answers (separate variants with |)</label><input data-field="aliases" placeholder="Florence | Firenze" value="'+esc(q.aliases)+'">')+'<label>Reveal title (optional for choice)</label><input data-field="reveal" placeholder="e.g. Florence, Tuscany" value="'+esc(q.reveal)+'"><label>Fun fact or explanation (optional)</label><textarea data-field="fact" rows="2">'+esc(q.fact)+'</textarea></div></div></article>').join(''):'<div class="empty-lineup"><h3>No rounds selected yet</h3><p>Click a photo in your gallery to create Round 1. Your other photos stay in the gallery.</p></div>');for(const el of list.querySelectorAll('[data-i]')){let i=+el.dataset.i;el.oninput=e=>{let f=e.target.dataset.field,o=e.target.dataset.option;if(o!==undefined)deck[i].options[+o]=e.target.value;else if(f&&!['photo','kind','correct'].includes(f))deck[i][f]=f==='seconds'?+e.target.value:e.target.value};el.onchange=async e=>{let f=e.target.dataset.field;if(f==='kind'){deck[i].kind=e.target.value;renderEdits()}else if(f==='correct')deck[i].correct=+e.target.value;else if(f==='seconds'){deck[i].seconds=normalized(deck[i]).seconds;e.target.value=deck[i].seconds}else if(f==='photo'&&e.target.files[0]){try{const photo=await photoData(e.target.files[0]);preparePhotoLibrary(deck[i]);deck[i].photo=photo;deck[i].selectionMode=true;deck[i].enabled=true;deck[i].photoName=e.target.files[0].name;renderEdits();toast('Photo added.')}catch(err){toast(err.message)}}refreshRoundStatus(el,i);renderGallery();await saveDeck()};el.onclick=e=>{const a=e.target.dataset.action;if(!a)return;if(a==='remove'){if(!confirm('Delete this round and its photo from your quiz?'))return;deck.splice(i,1)}if(a==='toggle')deck[i].enabled=false;if(a==='up')moveRound(i,-1);if(a==='down')moveRound(i,1);if(a==='clear'){deck[i].photo='';deck[i].photoName=''}renderEdits();saveDeck()}}renderGallery()}

function italyMap(){return '<svg class="italy-map" viewBox="0 0 360 480" role="img" aria-label="Stylized map of Italy with the mainland, Sicily and Sardinia"><defs><pattern id="map-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#a8bbaa" stroke-opacity=".35" stroke-width=".8"/></pattern><linearGradient id="map-fill" x1="0" x2="1"><stop offset="0" stop-color="#a5c6a0"/><stop offset=".5" stop-color="#dce7bf"/><stop offset="1" stop-color="#a7c49b"/></linearGradient></defs><rect width="360" height="480" fill="url(#map-grid)"/><path d="M76 103L61 87 71 65 91 62 99 40 121 51 142 43 154 32 173 41 194 30 219 42 243 31 257 48 247 70 228 80 217 111 228 126 249 132 257 151 246 171 260 197 281 215 298 228 326 236 338 257 328 265 302 248 279 246 279 263 259 274 277 298 275 320 260 339 246 355 237 350 240 330 251 314 244 292 228 276 208 264 198 245 179 225 172 206 152 193 147 175 132 158 115 140 104 122 89 115 74 122 59 119Z" fill="url(#map-fill)" stroke="#426a55" stroke-width="2.4" stroke-linejoin="round"/><path d="M184 371L209 375 226 358 237 367 231 391 214 408 194 402 166 386 151 379 157 367Z M87 255L99 248 111 256 117 275 109 299 111 323 94 329 82 316 83 292 77 272Z" fill="url(#map-fill)" stroke="#426a55" stroke-width="2.3" stroke-linejoin="round"/><path d="M110 51L125 62 157 55 174 64 193 49 214 58 239 48 M152 123L171 144 181 172 191 199 210 224 232 248 252 267" fill="none" stroke="#719776" stroke-opacity=".6" stroke-width="2" stroke-dasharray="5 6"/><g fill="#b34b3d" stroke="#fff8ec" stroke-width="2"><circle cx="134" cy="93" r="5"/><circle cx="218" cy="91" r="5"/><circle cx="175" cy="155" r="5"/><circle cx="197" cy="214" r="5"/><circle cx="225" cy="252" r="5"/></g><g font-family="system-ui,sans-serif" font-size="12" font-weight="750" fill="#214437"><text x="102" y="85">Milano</text><text x="227" y="87">Venezia</text><text x="124" y="150">Firenze</text><text x="158" y="215">Roma</text><text x="235" y="247">Napoli</text><text x="69" y="347">Sardegna</text><text x="160" y="425">Sicilia</text></g><g fill="#64887b" font-size="12" font-style="italic" font-family="Georgia,serif"><text x="40" y="197" transform="rotate(-25 40 197)">Mar Tirreno</text><text x="272" y="160" transform="rotate(48 272 160)">Adriatico</text></g><g transform="translate(312 38)" fill="#224e41"><path d="M0 -17L5 2 0 -1 -5 2Z"/><text x="-4" y="-22" font-size="11">N</text></g></svg>'}
let batchUploading=false;const uploadQueue=[];let textLibraryOpen=false;
function refreshRoundStatus(el,i){const q=deck[i],badge=el.querySelector('.round-state');if(!q||!badge)return;badge.textContent=q.enabled===false?'Skipped':valid(q)?'Ready':'Needs answer';badge.className='round-state '+(q.enabled===false?'is-off':valid(q)?'is-ready':'is-draft')}
function photoEntries(){return deck.map((q,i)=>({q,i})).filter(({q})=>!!q.photo)}
function selectedPhotos(){return photoEntries().filter(({q})=>q.enabled!==false).map(({q})=>q)}
function selectPhoto(q){if(!q?.photo)return;q.selectionMode=true;q.enabled=q.enabled===false}
function moveRound(i,delta){const indices=deck.map((q,j)=>q.enabled!==false?j:-1).filter(j=>j>=0),at=indices.indexOf(i),other=indices[at+delta];if(at<0||other===undefined)return;[deck[i],deck[other]]=[deck[other],deck[i]]}
function removePhotoRounds(targets){
 const removing=new Set(targets.filter(q=>q?.photo)),count=deck.filter(q=>removing.has(q)).length;
 deck=deck.filter(q=>!removing.has(q));return count
}
function renderGallery(){
 const gallery=$('#gallery');if(!gallery)return;
 const entries=photoEntries(),selected=selectedPhotos().length,active=activeDeck(),textEntries=deck.map((q,i)=>({q,i})).filter(({q})=>!q.photo);
 gallery.innerHTML='<div class="row between library-heading"><div><div class="eyebrow">La collezione</div><h3>Photo gallery</h3><p class="muted">'+entries.length+' photos · '+selected+' selected for the game</p></div><span class="round-state is-ready">'+active.length+' rounds</span></div><div class="upload-zone" id="dropPhotos"><div class="upload-icon">＋</div><div><strong>'+ (batchUploading?'Adding your photos…':'Drop photos here') +'</strong><p class="muted">Drop files anywhere on the page · JPG, PNG, WebP, HEIC, IMG</p></div><button class="primary" id="bulkButton" '+(batchUploading?'disabled':'')+'>Upload photos</button><input id="bulkPhotos" type="file" accept="image/*,.heic,.heif,.img" multiple class="hidden"></div><div id="uploadStatus" class="muted" role="status"></div>'+(entries.length?
 '<div class="selection-toolbar"><div class="row between"><div><h3>'+selected+' of '+entries.length+' photos selected</h3><p class="muted">Only selected photos become rounds. Click a thumbnail to add or remove it.</p></div><div class="row"><button id="selectAll" '+(selected===entries.length?'disabled':'')+'>Select all</button><button id="clearSelection" '+(!selected?'disabled':'')+'>Deselect all</button><button class="danger" id="deleteSelected" '+(!selected||batchUploading?'disabled':'')+'>Delete selected ('+selected+')</button><button class="danger" id="deleteAllPhotos" '+(batchUploading?'disabled':'')+'>Delete all photos</button></div></div></div><div class="contact-sheet">'+entries.map(({q,i})=>{
 const marked=q.enabled!==false,number=marked?active.indexOf(q)+1:0;
 return '<article class="contact-card '+(marked?'selected-photo':'')+'"><button class="contact-image" data-gallery="select" data-index="'+i+'" aria-label="'+(marked?'Remove from game':'Add to game')+' photo '+(i+1)+'" aria-pressed="'+marked+'"><img src="'+q.photo+'" alt="'+esc(q.photoName||'Photo for round '+(i+1))+'" loading="lazy"><span class="selection-check">'+(marked?'✓':'')+'</span>'+(marked?'<span class="photo-round-number">'+number+'</span>':'')+'</button><div class="contact-meta"><div class="photo-name" title="'+esc(q.photoName||'Photo '+(i+1))+'">'+esc(q.photoName||'Photo '+(i+1))+'</div><div class="row gallery-card-state"><span class="round-state '+(marked?(valid(q)?'is-ready':'is-draft'):'is-off')+'">'+(marked?(valid(q)?'Ready':'Needs answer'):'Not selected')+'</span></div><div class="row contact-actions"><button data-gallery="edit" data-index="'+i+'">'+(marked?'Edit round '+number:'Use photo')+'</button><button class="danger" data-gallery="delete" data-index="'+i+'" '+(batchUploading?'disabled':'')+' aria-label="Delete photo '+(i+1)+'">Delete</button></div></div></article>'
 }).join('')+'</div>':'<p class="muted empty-gallery">Your uploaded photographs appear here. Select any photo to create a round.</p>')+
 (textEntries.length?'<details id="textLibrary" class="text-library" '+(textLibraryOpen?'open':'')+'><summary>Optional text-only questions ('+textEntries.filter(({q})=>q.enabled!==false).length+' included)</summary><div class="stack">'+textEntries.map(({q,i})=>'<div class="row between"><span>'+esc(q.question||'New text question')+'</span><button data-text-round="'+i+'" aria-pressed="'+(q.enabled!==false)+'" class="'+(q.enabled!==false?'primary':'ghost')+'">'+(q.enabled!==false?'✓ Included':'Include')+'</button></div>').join('')+'</div></details>':'');
 $('#bulkButton').onclick=()=>$('#bulkPhotos').click();$('#bulkPhotos').onchange=e=>{bulkUpload([...e.target.files]);e.target.value=''};
 function update(){renderEdits();saveDeck()}
 function remove(targets){if(batchUploading||!targets.length)return;if(!confirm('Delete '+targets.length+' photo(s) and any associated questions? Your original files and text-only questions stay safe.'))return;const n=removePhotoRounds(targets);renderEdits();saveDeck().then(saved=>{if(saved)toast(n+' photo(s) deleted.')})}
 if(entries.length){
  $('#selectAll').onclick=()=>{entries.forEach(({q})=>{q.enabled=true;q.selectionMode=true});update()};
  $('#clearSelection').onclick=()=>{entries.forEach(({q})=>{q.enabled=false;q.selectionMode=true});update()};
  $('#deleteSelected').onclick=()=>remove(selectedPhotos());
  $('#deleteAllPhotos').onclick=()=>remove(entries.map(({q})=>q));
  gallery.querySelectorAll('[data-gallery]').forEach(button=>button.onclick=()=>{let i=+button.dataset.index,q=deck[i];if(!q)return;switch(button.dataset.gallery){case'select':selectPhoto(q);update();break;case'edit':if(q.enabled===false){q.enabled=true;q.selectionMode=true;update()}document.querySelector('[data-i="'+i+'"]')?.scrollIntoView({behavior:'smooth',block:'start'});break;case'delete':remove([q]);break}})
 }
 if($('#textLibrary')){$('#textLibrary').ontoggle=e=>{textLibraryOpen=e.target.open};gallery.querySelectorAll('[data-text-round]').forEach(button=>button.onclick=()=>{const q=deck[+button.dataset.textRound];if(q){q.enabled=q.enabled===false;q.selectionMode=true;textLibraryOpen=true;update()}})}
}
function isPhotoFile(file){
 return !!file && !/image\/svg\+xml/i.test(file.type||'') && (/^image\//i.test(file.type||'')||/\.(jpe?g|jfif|png|webp|heic|heif|avif|bmp|gif|tiff?|img)$/i.test(file.name||''));
}
function fileDrag(event){
 return Array.from(event.dataTransfer?.types||[]).includes('Files') || Array.from(event.dataTransfer?.items||[]).some(item=>item.kind==='file');
}
function dropAllowed(view,hostStarting=false){return ['home','editor','setup'].includes(view)&&!hostStarting}
function installGlobalDrop(){
 const overlay=$('#dropOverlay');
 let timer;
 const canImport=()=>dropAllowed(app.dataset.view,app.dataset.view==='setup'&&!!$('#start')?.disabled);
 function hide(){clearTimeout(timer);overlay.classList.remove('visible');$('#dropPhotos')?.classList.remove('dragging')}
 function show(){
  if(!canImport())return;
  overlay.classList.add('visible');
  $('#dropPhotos')?.classList.add('dragging');
  clearTimeout(timer);timer=setTimeout(hide,650);
 }
 window.addEventListener('dragover',e=>{
  if(!fileDrag(e))return;
  e.preventDefault();e.dataTransfer.dropEffect=canImport()?'copy':'none';show();
 },true);
 window.addEventListener('dragenter',e=>{if(fileDrag(e)){e.preventDefault();show()}},true);
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget&&(e.clientX<=0||e.clientY<=0||e.clientX>=window.innerWidth||e.clientY>=window.innerHeight))hide()},true);
 window.addEventListener('dragend',hide,true);
 window.addEventListener('drop',e=>{
  const files=Array.from(e.dataTransfer?.files||[]);
  if(!files.length&&!fileDrag(e))return;
  e.preventDefault();e.stopPropagation();hide();
  if(!canImport()){toast('Finish the current game before adding photos.');return}
  if(!files.length){toast('Drop individual photo files rather than a folder.');return}
  if(!files.some(isPhotoFile)){toast('Drop photo files such as JPEG, PNG, HEIC or IMG.');return}
  if(app.dataset.view!=='editor')editor();
  $('#gallery')?.scrollIntoView({behavior:'smooth',block:'start'});
  bulkUpload(files);
 },true);
}
async function bulkUpload(files){
 if(!files.length)return;
 const photos=files.filter(isPhotoFile);
 const notPhotos=files.length-photos.length;
 if(!photos.length){toast('No supported photo files were selected.');return}
 uploadQueue.push(...photos);
 if(batchUploading){toast(photos.length+' more photo(s) queued.');return}
 batchUploading=true;renderGallery();
 const failed=[];let added=0,overLimit=0,processed=0,saved=true;
 while(uploadQueue.length){
  if(deck.length>=150){overLimit+=uploadQueue.length;uploadQueue.length=0;break}
  const file=uploadQueue.shift();
  if($('#uploadStatus'))$('#uploadStatus').textContent='Importing photo '+(processed+1)+' of '+(processed+1+uploadQueue.length)+' • '+file.name;
  try{
   const photo=await photoData(file);
   preparePhotoLibrary();deck.push(normalized({question:'Where in Italy was this photo taken?',kind:'text',seconds:30,photo,photoName:file.name,enabled:false,selectionMode:true}));added++;
  }catch(e){failed.push(file.name)}
  processed++;
  // Save in chunks; queued photos are imported automatically without clicks.
  if(processed%10===0){saved=(await saveDeck())&&saved}
 }
 saved=(await saveDeck())&&saved;
 // A second drop can arrive while the last IndexedDB transaction is finishing.
 batchUploading=false;if(role==='editor')renderEdits();
 toast((saved?'':'Not saved — export your quiz. ')+added+' photos added — select the ones to use'+(failed.length?' • '+failed.length+' could not be opened':'')+(overLimit?' • '+overLimit+' over round limit':'')+(notPhotos?' • '+notPhotos+' non-photo files skipped':''));
 if(failed.length&&$('#uploadStatus'))$('#uploadStatus').textContent='Could not open: '+failed.join(', ')+'. Check that these are valid photos; HEIC conversion may require internet. JPEG or PNG also works.';
 if(uploadQueue.length)bulkUpload(uploadQueue.splice(0));
}
// Read the actual image signature, including HEIF photos with an unrecognized extension.
async function detectPhotoType(file){
 const b=new Uint8Array(await file.slice(0,512).arrayBuffer());
 const ascii=(start,n)=>String.fromCharCode(...b.slice(start,start+n));
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b[0]===137&&ascii(1,3)==='PNG'&&b[4]===13&&b[5]===10)return 'image/png';
 if(ascii(0,3)==='GIF')return 'image/gif';
 if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP')return 'image/webp';
 if(ascii(0,2)==='BM')return 'image/bmp';
 if((ascii(0,2)==='II'&&b[2]===42&&b[3]===0)||(ascii(0,2)==='MM'&&b[2]===0&&b[3]===42))return 'image/tiff';
 if(ascii(4,4)==='ftyp'){
  const brands=[ascii(8,4)];
  const size=new DataView(b.buffer).getUint32(0);
  for(let i=16;i+4<=Math.min(b.length,size||b.length);i+=4)brands.push(ascii(i,4));
  if(brands.some(x=>['avif','avis'].includes(x)))return 'image/avif';
  if(brands.some(x=>['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1'].includes(x)))return 'image/heic';
 }
 if(/\.(heic|heif)$/i.test(file.name||'')||/^image\/(heic|heif)(-sequence)?$/i.test(file.type||''))return 'image/heic';
 return '';
}
let heicDecoderPromise;
function loadHeicDecoder(){
 if(typeof window.heic2any==='function')return Promise.resolve(window.heic2any);
 if(!heicDecoderPromise){
  heicDecoderPromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
   script.async=true;
   const fail=()=>{clearTimeout(timer);script.remove();reject(Error('Could not load the HEIC converter. Connect to the internet or export the photo as JPEG.'))};
   const timer=setTimeout(fail,20000);
   script.onerror=fail;
   script.onload=()=>{clearTimeout(timer);if(typeof window.heic2any==='function')resolve(window.heic2any);else fail()};
   document.head.appendChild(script);
  }).catch(err=>{heicDecoderPromise=null;throw err});
 }
 return heicDecoderPromise;
}
async function photoData(file){
 if(!isPhotoFile(file))throw Error('Select a supported photo file.');
 const type=await detectPhotoType(file);
 if(/\.img$/i.test(file.name||'')&&!type)throw Error('This IMG file does not contain a recognized photo. Disk images are not supported.');
 const source=type&&file.type!==type?file.slice(0,file.size,type):file;
 try{return await rasterizePhoto(source)}catch(err){
  if(type!=='image/heic')throw err;
  const convert=await loadHeicDecoder();
  let result;
  try{result=await convert({blob:source,toType:'image/jpeg',quality:0.9});}
  catch(e){throw Error('Could not decode this HEIC photo. Try exporting it as JPEG or PNG.');}
  return rasterizePhoto(Array.isArray(result)?result[0]:result);
 }
}
function rasterizePhoto(file){return new Promise((resolve,reject)=>{let u=URL.createObjectURL(file),im=new Image();im.onload=()=>{try{let scale=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.85))}catch(e){reject(e)}finally{URL.revokeObjectURL(u)}};im.onerror=()=>{URL.revokeObjectURL(u);reject(Error('This browser cannot open that image. Try exporting it as JPEG or PNG.'))};im.src=u})}
async function api(path,body){let r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Connection failed');return r.json()}
async function detect(){try{let r=await fetch('/api/info',{cache:'no-store',signal:AbortSignal.timeout(1800)});let d=await r.json();if(d.lan){mode='lan';serverBase=d.base;localHost=d.local;return}}catch{}mode='internet';serverBase=location.origin+location.pathname}
function loadPeer(){
 if(window.Peer)return Promise.resolve();
 if(!peerScriptPromise)peerScriptPromise=new Promise((resolve,reject)=>{
  const sources=['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js','https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'];let i=0;
  function next(){if(window.Peer){resolve();return}if(i>=sources.length){reject(Error('Direct online service unavailable.'));return}
   let script=document.createElement('script'),done=false;
   let fail=()=>{if(done)return;done=true;clearTimeout(timer);script.remove();next()};
   let timer=setTimeout(fail,6000);script.src=sources[i++];script.onerror=fail;script.onload=()=>{if(done)return;if(!window.Peer){fail();return}done=true;clearTimeout(timer);resolve()};document.head.append(script)
  }next()
 }).catch(e=>{peerScriptPromise=null;throw e});
 return peerScriptPromise;
}
function openPeer(id){
 return new Promise((resolve,reject)=>{
  let p=id?new Peer(id):new Peer(),settled=false;
  let fail=err=>{if(settled)return;settled=true;clearTimeout(timer);p.destroy();reject(err)};
  let timer=setTimeout(()=>fail(Error('Direct online service unavailable.')),12000);
  p.on('error',e=>{if(!settled)fail(Error(e.type==='unavailable-id'?'Room code was taken. Create a new room.':'Direct online service unavailable.'));else console.warn('Italy Quest direct connection:',e.type)});
  p.once('open',()=>{if(settled)return;settled=true;clearTimeout(timer);resolve(p)})
 })
}
function stopOnline(){
 onlineEpoch++;clearInterval(heartbeat);heartbeat=null;joinAccepted?.();joinAccepted=null;pendingAnswer=null;peerReady=false;
 relay?.close();relay=null;let old=peer;peer=null;playerConn=null;connections.clear();old?.destroy()
}
function hostPeer(epoch){
 const id='italyquest-v1-'+room;return loadPeer().then(()=>openPeer(id)).then(p=>{
  if(epoch!==onlineEpoch){p.destroy();throw Error('Room closed')}
  peer=p;peerReady=true;
  p.on('disconnected',()=>{if(epoch===onlineEpoch&&!p.destroyed){peerReady=false;try{p.reconnect()}catch{}}});
  p.on('open',()=>{if(epoch===onlineEpoch)peerReady=true});
  p.on('connection',c=>{
   c.on('error',()=>{});
   c.on('data',m=>{if(epoch!==onlineEpoch||role!=='host'||!m||typeof m.id!=='string'||!/^[a-f0-9]{24}$/.test(m.id))return;
    if(m.type==='join')connections.set(m.id,c);
    if(connections.get(m.id)===c){handle(m);if(c.open)c.send({type:'state',state:publicState()})}
   });
   c.on('close',()=>{for(const [id,x] of connections)if(x===c)connections.delete(id)})
  });return p
 })
}
function startRelay(epoch,asHost){
 let current=new PartyRelay(room,asHost?'host':'player',playerId,m=>{
  if(epoch!==onlineEpoch)return;
  if(asHost){
   if(role!=='host'||!m||typeof m.id!=='string'||!/^[a-f0-9]{24}$/.test(m.id)||!['join','answer'].includes(m.type))return;
   handle(m);if(players[m.id])void current.send({type:'state',state:publicState()},m.id)
  }else if(role==='player'&&m?.type==='state')receive(m.state)
 },()=>{if(!asHost&&epoch===onlineEpoch&&role==='player')void sendOnlineJoin()});
 relay=current;return current.start()
}
function playerPeer(epoch){
 return loadPeer().then(()=>openPeer()).then(p=>{
  if(epoch!==onlineEpoch||role!=='player'){p.destroy();return}
  peer=p;
  let c=p.connect('italyquest-v1-'+room,{reliable:true});playerConn=c;
  c.on('data',m=>{if(epoch===onlineEpoch&&role==='player'&&m?.type==='state')receive(m.state)});
  c.on('open',()=>{if(epoch===onlineEpoch&&role==='player')void sendOnlineJoin()});
  c.on('error',()=>{});c.on('close',()=>{if(playerConn===c)playerConn=null});
  p.on('disconnected',()=>{if(epoch===onlineEpoch&&!p.destroyed){try{p.reconnect()}catch{}}})
 }).catch(()=>{})
}
async function sendOnline(m){
 let sent=false;
 if(playerConn?.open){try{playerConn.send(m);sent=true}catch{}}
 if(relay?.ready){let ok=await relay.send(m);sent=sent||ok}
 return sent
}
function sendOnlineJoin(){return sendOnline({type:'join',id:playerId,name:playerName})}

function joinURL(){return mode==='lan'?serverBase+'/?room='+room:location.origin+location.pathname+'?room='+room}
function qrCanvas(url){let canvas=document.createElement('canvas');try{let q=new LocalQRCode(-1,1);q.addData(url);q.make();let n=q.getModuleCount(),scale=8;canvas.width=canvas.height=(n+8)*scale;let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#162d27';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);canvas.className='qr';canvas.setAttribute('aria-label','Join game QR code');return canvas}catch{return document.createTextNode('Use the join address below.')}}
async function startHost(){
 stopOnline();const epoch=onlineEpoch;
 room=codegen();secret=random();players={};answers={};round=-1;phase='lobby';rev=0;deadline=0;
 if(mode==='lan'){await api('create',{room,secret});role='host'}
 else{
  role='host';
  try{await Promise.any([hostPeer(epoch),startRelay(epoch,true)])}
  catch{throw Error('Online room could not connect. Try again or use the Mac Wi-Fi launcher.')}
  if(epoch!==onlineEpoch)throw Error('Room closed');
 }
 hostRender();await publish();if(mode==='lan')pollHost()
}
function publicState(){const q=activeDeck()[round];return {room,rev,phase,round,total:activeDeck().length,deadline,seconds:q?.seconds||0,question:phase==='question'||phase==='reveal'?q.question:'',kind:q?.kind||'choice',options:q?.kind==='choice'?q.options:[],players:Object.values(players).map(p=>({id:p.id,name:p.name,score:p.score,answered:!!answers[p.id],last:phase==='reveal'?(answers[p.id]?.points??0):undefined,correct:phase==='reveal'?!!answers[p.id]?.correct:undefined})),answer:phase==='reveal'?(q.reveal||(q.kind==='choice'?q.options[q.correct]:q.aliases.split('|')[0])):'',correct:phase==='reveal'&&q.kind==='choice'?q.correct:null,explanation:phase==='reveal'?q.fact:''}}
let publishChain=Promise.resolve();function publish(){rev++;const s=publicState();if(mode==='lan'){publishChain=publishChain.catch(()=>{}).then(()=>api('state',{room,secret,state:s})).catch(()=>toast('Host connection interrupted; retrying on next update.'));return publishChain}else{for(const c of connections.values())if(c.open){try{c.send({type:'state',state:s})}catch{}}return relay?.ready?relay.send({type:'state',state:s}):Promise.resolve()}}
function cleanAnswer(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
function handle(m){if(!m||typeof m.id!=='string'||!/^[a-f0-9]{24}$/.test(m.id))return;if(m.type==='join'){if(!players[m.id]&&Object.keys(players).length<60){let name=String(m.name||'').trim().slice(0,24);if(!name)return;players[m.id]={id:m.id,name,score:0};hostRender();publish()}return}if(m.type==='answer'&&phase==='question'&&m.round===round&&players[m.id]&&!answers[m.id]&&Date.now()<=deadline){const q=activeDeck()[round];let correct=false;if(q.kind==='choice'){if(!Number.isInteger(m.value)||m.value<0||m.value>3)return;correct=m.value===q.correct}else{if(typeof m.value!=='string'||!m.value.trim()||m.value.length>160)return;let accepted=[...q.aliases.split('|'),q.reveal].map(cleanAnswer).filter(Boolean);correct=accepted.includes(cleanAnswer(m.value))}let points=correct?500+Math.round(500*Math.max(0,deadline-Date.now())/(q.seconds*1000)):0;answers[m.id]={correct,points};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length&&Object.keys(players).length>0)reveal()}}
async function pollHost(){if(role!=='host'||mode!=='lan')return;try{let d=await api('host?room='+room+'&secret='+secret);for(const m of d.messages)handle(m)}catch{}finally{if(role==='host')pollTimer=setTimeout(pollHost,350)}}
function advance(){if(phase==='lobby'&&Object.keys(players).length===0){toast('At least one player needs to join.');return}round++;if(round>=activeDeck().length){phase='finished';deadline=0;hostRender();publish();return}answers={};phase='question';deadline=Date.now()+activeDeck()[round].seconds*1000;hostRender();publish()}
function reveal(){if(phase!=='question')return;phase='reveal';deadline=0;for(const [id,a] of Object.entries(answers))players[id].score+=a.points;hostRender();publish()}
function leaderboard(){return Object.values(players).sort((a,b)=>b.score-a.score).map((p,i)=>'<div class="score"><span>'+(i===0?'🏆':i+1+'.')+' '+esc(p.name)+'</span><span>'+p.score.toLocaleString()+'</span></div>').join('')}
function hostRender(){if(role!=='host')return;app.dataset.view='host';app.dataset.phase=phase;const q=activeDeck()[round],list=Object.values(players),done=Object.keys(answers).length;let top=head('<span class="pill">ROOM '+room+'</span><button class="ghost" id="fs">⛶ Full screen</button><button class="ghost" id="end">End game</button>');
if(phase==='lobby'){app.innerHTML=top+'<div class="grid2"><section class="panel stack"><div class="eyebrow">Scan to join</div><h2>Grab your phone!</h2><div class="row"><div id="qr"></div><div><div class="muted">ROOM CODE</div><div class="joincode">'+room+'</div></div></div><div class="joinurl">'+esc(joinURL())+'</div><button id="copy">Copy join link</button></section><section class="panel stack"><div class="row between"><h2>Players</h2><span class="status">'+list.length+' joined</span></div><div class="players">'+(list.map(p=>'<div class="player">● '+esc(p.name)+'</div>').join('')||'<p class="muted">Waiting for players…</p>')+'</div><button class="primary" id="next" '+(!list.length?'disabled':'')+'>Start '+activeDeck().length+'-round game →</button></section></div>';$('#qr').append(qrCanvas(joinURL()));$('#copy').onclick=()=>copyText(joinURL());$('#next').onclick=advance}
else if(phase==='finished'){app.innerHTML=top+'<section class="panel center"><div class="trophy">🏆</div><div class="eyebrow">La vittoria!</div><h1>'+esc(list.sort((a,b)=>b.score-a.score)[0]?.name||'Everyone')+'</h1><p class="muted">Italy Quest final rankings</p><div class="podium">'+leaderboard()+'</div><button class="primary" id="restart">Return to home</button></section>';$('#restart').onclick=endHost}
else{let shown=phase==='reveal',title=q.reveal||(q.kind==='choice'?q.options[q.correct]:q.aliases.split('|')[0]);app.innerHTML=top+'<div class="row between" style="margin-bottom:12px"><div class="progress">ROUND '+(round+1)+' / '+activeDeck().length+'</div><div class="answercount">'+done+' / '+list.length+' answered</div><div class="row"><span id="clock" class="stat">'+(shown?'✓':Math.max(0,Math.ceil((deadline-Date.now())/1000)))+'</span><span>'+(!shown?'sec':'revealed')+'</span></div></div><div class="timerbar" style="margin-bottom:18px"><i id="timebar" style="width:100%"></i></div><div class="round"><div class="photo '+(!q.photo?'nophoto':'')+'">'+(q.photo?'<img src="'+q.photo+'" alt="Mystery location photograph">':'<div class="symbol">'+(shown?'✦':'?')+'</div><div class="eyebrow">'+(shown?'The answer':'Mystery round')+'</div><h2>'+esc(shown?title:'Think Italian.')+'</h2>')+'</div><section class="panel stack"><h2>'+esc(q.question)+'</h2>'+(q.kind==='choice'?'<div class="options">'+q.options.map((o,i)=>'<div class="choice '+(shown?(i===q.correct?'correct':'wrong'):'')+'"><span class="letter">'+ABC[i]+'</span>'+esc(o)+'</div>').join('')+'</div>':'<p class="muted">'+(shown?'':'Type your answer on your phone.')+'</p>')+(shown?'<div class="result"><div class="eyebrow">The answer</div><div class="bigtext">'+esc(title)+'</div><p>'+esc(q.fact)+'</p></div><button class="primary" id="next">'+(round===activeDeck().length-1?'Final rankings':'Next round')+' →</button>':'<button class="ghost" id="reveal">Reveal now</button>')+'</section></div><section class="panel" style="margin-top:18px"><div class="row between"><h3>Leaderboard</h3><span class="muted">500 points + up to 500 speed bonus</span></div><div class="players" style="margin-top:12px">'+leaderboard()+'</div></section>';if(shown)$('#next').onclick=advance;else $('#reveal').onclick=reveal;tick()}
$('#fs').onclick=full;$('#end').onclick=()=>{if(confirm('End this game and return to the home screen?'))endHost()}}
async function endHost(){if(mode==='lan')await api('end',{room,secret}).catch(()=>{});clearTimeout(pollTimer);role='';stopOnline();home()}
function joinForm(){role='join';app.dataset.view='controller';app.innerHTML='<div class="controller">'+head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><h1>Join the quest.</h1><form id="joinform"><label for="code">Room code</label><input id="code" placeholder="ABC123" maxlength="6" required autocomplete="off" autocapitalize="characters" value="'+esc(room||requested)+'"><label for="name">Your nickname</label><input id="name" placeholder="e.g. The Roman" maxlength="24" required autocomplete="nickname" value="'+esc(localStorage.getItem('italy-name')||'')+'"><button class="primary full" style="margin-top:17px" id="joinbtn">Join game →</button></form><p class="muted">Look at the TV for the room code. No account needed. Use the same join link as the host.</p></section></div>';$('#back').onclick=home;$('#joinform').onsubmit=async e=>{e.preventDefault();room=$('#code').value.trim().toUpperCase();playerName=$('#name').value.trim();if(!/^[A-Z2-9]{6}$/.test(room)||!playerName){toast('Enter the six-character room code and a nickname.');return}localStorage.setItem('italy-name',playerName);$('#joinbtn').disabled=true;$('#joinbtn').textContent='Joining…';try{await startPlayer()}catch(e){role='join';stopOnline();toast(e.message);joinForm()}}}
async function startPlayer(){
 stopOnline();const epoch=onlineEpoch;
 locked=false;lastRound=-1;lastRev=-1;role='player';state=null;
 if(mode==='lan'){await api('message',{room,message:{type:'join',id:playerId,name:playerName}});await pollPlayer();if(!state)showConnecting(false);return}
 showConnecting(true);
 const confirmed=new Promise((resolve,reject)=>{
  let timer=setTimeout(()=>{if(epoch!==onlineEpoch)return;joinAccepted=null;reject(Error('Could not reach the host. Confirm the TV is in its lobby, check the code, and try again.'))},27000);
  joinAccepted=()=>{clearTimeout(timer);joinAccepted=null;resolve()};
 });
 void playerPeer(epoch);void startRelay(epoch,false).catch(()=>{});
 let beats=0;
 heartbeat=setInterval(()=>{
  if(epoch!==onlineEpoch||role!=='player')return;
  if(joinAccepted||++beats%8===0)void sendOnlineJoin();
  if(pendingAnswer&&state?.phase==='question'&&Date.now()<state.deadline)void sendOnline(pendingAnswer);
 },1000);
 await confirmed;
}
function showConnecting(canCancel){
 app.innerHTML='<div class="controller">'+head(canCancel?'<button class="ghost" id="cancelJoin">Cancel</button>':'')+'<section class="panel center stack"><h2>Connecting to '+esc(room)+'…</h2><p>Keep the host lobby open on the TV. This may take a few seconds.</p></section></div>';
 if(canCancel)$('#cancelJoin').onclick=()=>{role='join';stopOnline();joinForm()}
}
async function pollPlayer(){if(role!=='player'||mode!=='lan')return;try{let d=await api('view?room='+room);if(d.state)receive(d.state);else if(!state)toast('Waiting for host…')}catch(e){if(e.message==='Room ended or not found'){toast(e.message);joinForm();return}}finally{if(role==='player')pollTimer=setTimeout(pollPlayer,450)}}
function receive(s){if(role!=='player'||!s||s.room!==room||!Array.isArray(s.players)||!Number.isFinite(s.rev)||s.rev<=lastRev)return;let oldPhase=state?.phase,oldRound=lastRound,lastPlayer=state?.players?.find(p=>p.id===playerId);state=s;lastRev=s.rev;if(s.round!==lastRound){lastRound=s.round;locked=false;pendingAnswer=null}let p=s.players.find(x=>x.id===playerId);if(p)joinAccepted?.();if(p?.answered){locked=true;pendingAnswer=null}if(s.phase!=='question')pendingAnswer=null;if(oldPhase===s.phase&&oldRound===s.round&&lastPlayer?.answered===p?.answered&&s.phase==='question'&&$('#answerForm')&&!locked)return;playerRender()}
function playerRender(){app.dataset.view='controller';let s=state,p=s.players.find(x=>x.id===playerId),html=head('<span class="pill">'+room+'</span>');if(!p){html+='<section class="panel center stack"><h2>Joining…</h2><p>Waiting for your host.</p></section>'}else if(s.phase==='lobby'){html+='<section class="panel center stack"><div class="trophy">🇮🇹</div><h2>Benvenuto, '+esc(p.name)+'!</h2><p>You’re in. Look at the TV and wait for the game to start.</p><div class="status">'+s.players.length+' players connected</div></section>'}else if(s.phase==='question'){html+='<section class="panel stack"><div class="row between"><span class="eyebrow">ROUND '+(s.round+1)+'/'+s.total+'</span><span id="clock" class="stat">'+Math.max(0,Math.ceil((s.deadline-Date.now())/1000))+'</span></div><div class="timerbar"><i id="timebar"></i></div><h2>'+esc(s.question)+'</h2>'+(locked?'<div class="result center stack"><div class="trophy">✓</div><h3>Answer locked!</h3><p>Look at the TV for the reveal.</p></div>':s.kind==='choice'?'<div class="options">'+s.options.map((o,i)=>'<button class="choice" data-answer="'+i+'"><span class="letter">'+ABC[i]+'</span>'+esc(o)+'</button>').join('')+'</div>':'<form id="answerForm"><label for="answer">Your guess</label><input id="answer" maxlength="160" required autocomplete="off" placeholder="Type here…"><button class="primary full" style="margin-top:14px">Lock in answer</button></form>')+'</section>'}else if(s.phase==='reveal'){html+='<section class="panel center stack"><div class="trophy">'+(p.correct?'🎉':'🇮🇹')+'</div><div class="eyebrow">'+(p.correct?'Correct!':'The reveal')+'</div><h2>'+esc(s.answer)+'</h2><div class="stat">+'+(p.last||0)+' points</div><p>'+esc(s.explanation)+'</p><div class="result">Total score: <strong>'+p.score+'</strong></div><p class="muted">Look at the TV for the next round.</p></section>'}else{let sorted=[...s.players].sort((a,b)=>b.score-a.score),rank=sorted.findIndex(x=>x.id===playerId)+1;html+='<section class="panel center stack"><div class="trophy">🏆</div><h2>Bravo, '+esc(p.name)+'!</h2><div class="stat">#'+rank+'</div><p>'+p.score.toLocaleString()+' points</p><button id="leave">Play again</button></section>'}app.innerHTML='<div class="controller">'+html+'</div>';for(let b of app.querySelectorAll('[data-answer]'))b.onclick=()=>sendAnswer(+b.dataset.answer);if($('#answerForm'))$('#answerForm').onsubmit=e=>{e.preventDefault();let v=$('#answer').value.trim();if(v)sendAnswer(v)};if($('#leave'))$('#leave').onclick=()=>{clearTimeout(pollTimer);role='join';stopOnline();joinForm()};tick()}
async function sendAnswer(value){if(locked||state.phase!=='question'||Date.now()>=state.deadline)return;locked=true;let m={type:'answer',id:playerId,round:state.round,value};playerRender();try{if(mode==='lan')await api('message',{room,message:m});else{pendingAnswer=m;if(!await sendOnline(m)){pendingAnswer=null;throw Error('Disconnected')}}}catch(e){locked=false;playerRender();toast('Answer did not send. Try again.')} }
function tick(){let active=role==='host'?phase==='question':role==='player'&&state?.phase==='question';if(!active)return;let end=role==='host'?deadline:state.deadline,secs=role==='host'?activeDeck()[round].seconds:state.seconds,left=Math.max(0,end-Date.now());if($('#clock'))$('#clock').textContent=Math.ceil(left/1000);if($('#timebar'))$('#timebar').style.width=(100*left/(secs*1000))+'%';if(left<=0){if(role==='host')reveal();else if(!locked){locked=true;playerRender()}}}
setInterval(tick,200);
(async()=>{await detect();await loadDeck();if(requested)joinForm();else if(mode==='lan'&&!localHost)joinForm();else home();installGlobalDrop()})();

