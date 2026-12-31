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
let deck=structuredClone(defaults), mode='internet', serverBase='', role='', room='', secret='', state, players={}, answers={}, round=-1, phase='lobby', deadline=0, rev=0, playerId=localStorage.getItem('italy-player')||random(), playerName='', locked=false, lastRound=-1, lastRev=-1, pollTimer, busy=false, localHost=false, startedAt=0, onlineEpoch=0, joinAccepted=null, pendingAnswer=null, hostCursor=0, lastSyncedRev=-1, pollFailures=0;
localStorage.setItem('italy-player',playerId);
// Original animated food mascots. The existing 24-character nickname field
// carries one private-use character as the avatar code; older rooms still work.
const AVATARS=[
 {id:'pizza',name:'Pietro Pizza',quip:'Extra cheese, extra confidence.',good:'That’s amore!',bad:'I’ve been sliced!',mark:'✦'},
 {id:'espresso',name:'Enzo Espresso',quip:'Tiny cup. Big energy.',good:'Espressissimo!',bad:'Out of steam!',mark:'☕'},
 {id:'gelato',name:'Gina Gelato',quip:'Cool under pressure.',good:'Sweet victory!',bad:'I’m melting!',mark:'✦'},
 {id:'lemon',name:'Luigi Limone',quip:'The zest of the Amalfi Coast.',good:'Simply the zest!',bad:'That was sour!',mark:'✿'},
 {id:'tomato',name:'Tina Pomodoro',quip:'Saucy and unstoppable.',good:'Perfetto!',bad:'I’m tomato paste!',mark:'✦'},
 {id:'olive',name:'Olivia Oliva',quip:'Small but mighty.',good:'Olive this game!',bad:'In a pickle!',mark:'✧'},
 {id:'ravioli',name:'Rocco Ravioli',quip:'Stuffed with knowledge.',good:'Pasta la vista!',bad:'That’s im-pasta-ble!',mark:'✦'},
 {id:'cannoli',name:'Nico Cannoli',quip:'A very filling personality.',good:'Holy cannoli!',bad:'Crumbs!',mark:'✧'}
];
const avatarInfo=id=>AVATARS.find(a=>a.id===id)||AVATARS[0];
let rankScreen=false;
let playerAvatar=avatarInfo(localStorage.getItem('italy-avatar')||AVATARS[parseInt(playerId.slice(-2),16)%AVATARS.length]?.id).id;
function cleanNickname(name){return String(name||'').replace(/[\uE000-\uE007]/g,'').trim().slice(0,23)}
function packName(name,avatar){return cleanNickname(name)+String.fromCharCode(0xE000+AVATARS.indexOf(avatarInfo(avatar)))}
function unpackName(raw){raw=String(raw||'');const code=raw.charCodeAt(raw.length-1)-0xE000;return {name:AVATARS[code]?cleanNickname(raw):raw.replace(/[\uE000-\uE007]/g,'').trim().slice(0,24),avatar:AVATARS[code]?.id||'pizza'}}
function mascot(id,mood='idle',size='medium'){
 const a=avatarInfo(id),motion=['happy','sad','champion','proud','nervous'].includes(mood)?mood:'idle',scale=['small','medium','large','picker'].includes(size)?size:'medium';
 return '<span class="mascot mascot-'+a.id+' mascot-'+motion+' mascot-'+scale+'" role="img" aria-label="'+a.name+(motion==='idle'?'':', '+(motion==='sad'?'disappointed':motion==='nervous'?'nervous':'celebrating'))+'"><span class="mascot-ground"></span><span class="mascot-puppet"><span class="mascot-arm left"></span><span class="mascot-arm right"></span><span class="mascot-foot left"></span><span class="mascot-foot right"></span><span class="mascot-body"><span class="mascot-detail"></span></span><span class="mascot-face"><i class="eye left"></i><i class="eye right"></i><i class="cheek left"></i><i class="cheek right"></i><i class="mouth"></i></span><span class="mascot-accent"></span></span>'+(motion==='happy'||motion==='champion'?'<span class="mascot-spark one">✦</span><span class="mascot-spark two">✧</span>':motion==='sad'?'<span class="mascot-tear">💧</span>':'')+'</span>';
}
function rankOf(list,p,before=false){
 const points=x=>x.score-(before?(x.last||0):0);
 return 1+list.filter(x=>points(x)>points(p)).length;
}
function rankShift(list,p){return rankOf(list,p,true)-rankOf(list,p)}
function rankMovement(list,p){
 const diff=rankShift(list,p);return diff>0?'<span class="rank-move up">↑ '+diff+'</span>':diff<0?'<span class="rank-move down">↓ '+(-diff)+'</span>':'<span class="rank-move steady">—</span>';
}
function rankMood(list,p,final=false){const rank=rankOf(list,p);if(final)return rank===1?'champion':rank<=3?'proud':'sad';return p.correct?(rankShift(list,p)<0?'nervous':'happy'):'sad'}
function rankDisplay(list,p,showMove=false){const rank=rankOf(list,p),tied=list.filter(x=>x.score===p.score).length>1;return '<span class="rank-number">'+(tied?'T':'')+'#'+rank+'</span>'+(showMove?rankMovement(list,p):'')}
function mascotCard(p,mood='idle',sub=''){return '<div class="player mascot-member">'+mascot(p.avatar,mood,'small')+'<div><strong>'+esc(p.name)+'</strong><small>'+esc(sub||avatarInfo(p.avatar).name)+'</small></div></div>'}
function reactionPhrase(p){return avatarInfo(p.avatar)[p.correct?'good':'bad']}
function personalRank(list,p,showMove=false){return '<div class="rank-personal">'+rankDisplay(list,p,showMove)+'<span>of '+list.length+'<small>'+p.score.toLocaleString()+' total pts</small></span></div>'}
function podiumView(list){
 const sorted=[...list].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)),top=sorted.slice(0,3);
 return '<div class="character-podium">'+top.map(p=>{let rank=rankOf(list,p);return '<div class="podium-person place-'+Math.min(rank,3)+'">'+mascot(p.avatar,rank===1?'champion':'proud','large')+'<div class="podium-plinth"><span class="podium-medal">'+(rank===1?'🥇':rank===2?'🥈':'🥉')+'</span><strong>'+esc(p.name)+'</strong><span>'+p.score.toLocaleString()+' pts</span></div></div>'}).join('')+'</div>'
}

const toast=t=>{const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',3400)};
const brand=()=>'<div class="brand"><span class="flag" aria-label="Italian flag"></span><span>ITALY <b>QUEST</b></span></div>';
const head=(extra='')=>'<header>'+brand()+'<div class="row">'+extra+'</div></header>';
function copyText(t){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(t).then(()=>toast('Copied!')).catch(()=>prompt('Copy this link:',t));else prompt('Copy this link:',t)}
function full(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>toast('Use your browser’s full-screen option.'))}
function db(){return new Promise((resolve,reject)=>{let r=indexedDB.open('ItalyQuest',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function saveDeck(){try{let d=await db();let tx=d.transaction('data','readwrite');tx.objectStore('data').put(deck.map(q=>({...q,lineupVersion:4})),'deck');await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=j});d.close();return true}catch(e){toast('Could not save in this browser. Export your quiz to keep it.');return false}}
async function loadDeck(){try{let d=await db();let r=d.transaction('data').objectStore('data').get('deck');let v=await new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=b});d.close();if(Array.isArray(v)){deck=migrateLineup(v);if(deck!==v)await saveDeck()}else deck=sampleLineup()}catch{deck=sampleLineup()}}
function safePhoto(p){return typeof p==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)?p:''}
// Older saved quizzes use one numeric correct index. New quizzes keep a list.
function correctChoices(q){return Array.isArray(q.correctChoices)?[...new Set(q.correctChoices.filter(i=>Number.isInteger(i)&&i>=0&&i<4))].sort((a,b)=>a-b):[Math.min(3,Math.max(0,Number(q.correct)||0))|0]}
function allRequired(q){return correctChoices(q).length>1&&q.choiceMode!=='any'}
function toggleCorrect(q,i,checked){const choices=new Set(correctChoices(q));if(checked)choices.add(i);else choices.delete(i);q.correctChoices=[...choices].sort((a,b)=>a-b);q.correct=q.correctChoices[0]??0}
function choiceLetters(q){return correctChoices(q).map(i=>ABC[i]).join('')}
function correctTitle(q){const indices=correctChoices(q);return indices.length>1?indices.map(i=>q.options[i]).join(' · '):(q.reveal||q.options[indices[0]]||'')}
function choiceGuide(q){return correctChoices(q).length>1?(allRequired(q)?'Select all correct answers':'Any correct answer counts'):''}
const ALL_PREFIX='Select all that apply · ', ANY_PREFIX='Any correct answer counts · ';
function allState(s){return s?.kind==='choice'&&String(s.question||'').startsWith(ALL_PREFIX)}
function choiceQuestion(q){let prefix=(allRequired(q)?ALL_PREFIX:correctChoices(q).length>1?ANY_PREFIX:'')+(q.photoMode==='appearing'?'Appearing Photo · ':'');return (prefix+q.question).slice(0,240)}
function choiceReveal(q){return correctChoices(q).length>1?'[Correct:'+choiceLetters(q)+']':correctTitle(q)}
function shownAnswer(s){const match=s.kind==='choice'?/^\[Correct:([A-D]{2,4})\]$/.exec(s.answer):null;return match?[...match[1]].map(c=>s.options[ABC.indexOf(c)]).join(' · '):s.answer}
function scoreChoice(q,value){if(allRequired(q))return typeof value==='string'&&/^M:[A-D]{1,4}$/.test(value)?value==='M:'+choiceLetters(q):null;return Number.isInteger(value)&&value>=0&&value<=3?correctChoices(q).includes(value):null}
function normalized(q){return {lineupVersion:q.lineupVersion===4?4:undefined,drawType:Object.hasOwn(DRAW_TYPES,q.drawType)?q.drawType:'',photoMode:q.photoMode==='appearing'?'appearing':'instant',enabled:q.enabled!==false,selectionMode:q.selectionMode===true,photoName:String(q.photoName||'').slice(0,200),question:String(q.question||'').slice(0,240),kind:q.kind==='text'?'text':'choice',options:Array.from({length:4},(_,i)=>String(q.options?.[i]||'').slice(0,120)),correct:correctChoices(q)[0]??0,correctChoices:correctChoices(q),choiceMode:q.choiceMode==='any'?'any':'all',seconds:q.photoMode==='appearing'?20:Math.min(180,Math.max(10,Number(q.seconds)||30))|0,photo:safePhoto(q.photo),reveal:String(q.reveal||'').slice(0,160),fact:String(q.fact||'').slice(0,500),aliases:String(q.aliases||'').slice(0,400)}}
function valid(q){if(drawingType(q))return true;if(q.photoMode==='appearing'&&!q.photo)return false;return q.question.trim()&&(q.kind==='choice'?correctChoices(q).length>0&&q.options.every(x=>x.trim())&&new Set(q.options.map(x=>x.trim().toLowerCase())).size===4:!!(q.aliases.trim()||q.reveal.trim()))}
function upgradeDeck(rounds){
 if(!rounds.some(q=>q.photo&&q.selectionMode!==true))return rounds;
 // The old gallery used separate transient selection, which was never saved.
 // Retain every photo/question, but start legacy photo games with an empty lineup.
 return rounds.map(q=>q.selectionMode===true?q:{...q,selectionMode:true,enabled:false});
}
function preparePhotoLibrary(except=null){
 if(deck.some(q=>q.photo))return;
 for(const q of deck){if(q!==except&&!drawingType(q)&&defaults.some(d=>d.question===q.question)){q.enabled=false;q.selectionMode=true}}
}
function activeDeck(){return deck.filter(q=>q.enabled!==false)}
function blank(){return normalized({question:'',seconds:30,options:['','','',''],correct:0,enabled:true,selectionMode:true})}
function home(){role='';stopOnline();app.dataset.view='home';app.innerHTML=head()+'<section class="panel hero"><div><div class="eyebrow">IL GRANDE VIAGGIO</div><h1>Italy<br><em>Quest.</em></h1><p>One big screen. Everyone’s phone. How well do you know the places, people and stories behind the pictures?</p><div class="row"><button class="accent" id="host">Host a game →</button><button id="join">Join a game</button><button class="ghost" id="edit">Build your quiz</button></div><div class="home-drop-hint"><span class="drop-mini-icon">＋</span> Drag photos anywhere on this page to build your quiz.</div></div><div class="map-poster"><div class="map-title"><span>ITALIA</span><small>47° N — 36° N</small></div>'+italyMap()+'<div class="map-caption"><strong>La dolce vita.</strong><span>From the Alps to Sicily</span></div></div></section><footer>'+ (mode==='lan'?'Local Wi-Fi mode • no internet needed':'Online mode • dedicated room server')+'</footer>';$('#host').onclick=setup;$('#join').onclick=joinForm;$('#edit').onclick=editor}
function setup(){app.dataset.view='setup';app.innerHTML=head('<button id="back" class="ghost">Home</button>')+'<section class="panel stack"><h2>Ready for game night?</h2><div class="grid2"><div class="panel stack"><h3>Your lineup</h3><div class="stat">'+activeDeck().length+' / 20 rounds</div><p class="muted">'+activeDeck().filter(q=>q.photoMode==='appearing').length+' appearing photos · '+activeDeck().filter(drawingType).length+' drawing challenges</p><button id="edit">Edit & arrange rounds</button></div><div class="panel stack"><h3>Connect your players</h3><p>Players join with their phones. Wi-Fi or cellular internet works in online mode.</p><button class="primary" id="start">Create room</button></div></div></section>';$('#back').onclick=home;$('#edit').onclick=editor;$('#start').onclick=async()=>{if(!activeDeck().length||!activeDeck().every(valid)){toast('Include at least one round and complete the answers for every included round.');editor();return}if(gameTotal()>ROUND_TARGET){toast('Reduce the lineup to 20 rounds.');editor();return}$('#start').disabled=true;$('#start').textContent='Creating room…';try{await startHost()}catch(e){role='';stopOnline();toast(e.message);setup()}}}
function editor(){role='editor';app.dataset.view='editor';app.innerHTML=head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><div class="row between"><div><div class="eyebrow">Quiz workshop</div><h2>Make it personal.</h2></div><div class="row"><button id="jumpOrder" class="primary">Arrange rounds ↓</button><button id="import">Import quiz</button><button id="export">Export quiz</button><input type="file" id="importFile" accept=".json,application/json" class="hidden"></div></div><p class="muted">Select the photos to play, choose their reveal mode, then arrange all 20 rounds below. Your photos stay on this device.</p><section id="gallery" class="photo-library"></section><section id="roundOrder" class="round-order"></section><div id="editList"></div><div class="toolbar row"><button class="primary" id="add">+ Add text question</button><button id="save">Save quiz</button><button class="accent" id="play">Play this quiz</button><button class="danger" id="reset">Restore sample</button></div></section>';$('#jumpOrder').onclick=()=>$('#roundOrder').scrollIntoView({behavior:'smooth',block:'start'});$('#back').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}saveDeck();home()};$('#add').onclick=()=>{if(addRound('choice'))$('#editList').lastElementChild.scrollIntoView({behavior:'smooth',block:'start'})};$('#save').onclick=async()=>{if(await saveDeck())toast('Quiz saved on this device.')};$('#play').onclick=async()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}await saveDeck();setup()};$('#reset').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}if(confirm('Replace your current quiz with the sample? Export a copy first if needed.')){deck=sampleLineup();renderEdits();saveDeck()}};$('#export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:4,title:'Italy Quest',rounds:deck})],{type:'application/json'}));a.download='italy-quest-quiz.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$('#import').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}$('#importFile').click()};$('#importFile').onchange=async e=>{try{let file=e.target.files[0];if(!file)return;if(file.size>250e6)throw Error('Quiz file is too large.');let obj=JSON.parse(await file.text());let rounds=Array.isArray(obj)?obj:obj.rounds;if(!Array.isArray(rounds)||rounds.length>150)throw Error('Invalid quiz file.');deck=obj.version===4?rounds.map(normalized):migrateLineup(rounds.map(normalized));renderEdits();await saveDeck();toast('Quiz imported!')}catch(e){toast(e.message)}};renderEdits()}
const ROUND_TARGET=20;
const DRAW_TYPES={italy:{title:'Draw Italy',prompt:'Draw Italy from memory!',hint:'Sketch the boot, Sicily and Sardinia. North at the top.'},flag:{title:'Draw the Italian Flag',prompt:'Draw the Italian flag from memory!',hint:'Draw the flag from memory using the color palette. Get the proportions and color order right.'},david:{title:'Draw the Statue of David',prompt:'Draw the Statue of David from memory!',hint:'Sketch Michelangelo’s David: pose, silhouette and proportions. No need for fine detail.'}};
const drawingType=q=>Object.hasOwn(DRAW_TYPES,q?.drawType)?q.drawType:'';
const roundLabel=q=>drawingType(q)?DRAW_TYPES[q.drawType].title:q.photoMode==='appearing'?'Appearing Photo':q.photo?'Photo question':q.kind==='text'?'Write-in question':'Multiple choice';
const roundTitle=q=>drawingType(q)?DRAW_TYPES[q.drawType].title:q.question||q.photoName||'Untitled question';
function newRound(type='choice'){
 if(type.startsWith('draw-')){const t=type.slice(5);if(Object.hasOwn(DRAW_TYPES,t))return normalized({drawType:t,kind:'text',question:DRAW_TYPES[t].prompt,seconds:60,enabled:true,selectionMode:true,lineupVersion:4})}
 return normalized({kind:type==='text'?'text':'choice',question:type==='appearing'?'What is this a photo of?':'',photoMode:type==='appearing'?'appearing':'instant',seconds:type==='appearing'?20:30,enabled:true,selectionMode:true,lineupVersion:4})
}
function migrateLineup(rounds){
 let base=upgradeDeck(rounds);if(base.some(q=>q.lineupVersion===4))return base;
 return [...base.map(q=>({...q,lineupVersion:4})),...Object.keys(DRAW_TYPES).map(t=>newRound('draw-'+t))]
}
function sampleLineup(){return migrateLineup(structuredClone(defaults))}
function addRound(type,after){
 if(deck.length>=150){toast('The library is full. Delete an unused entry first.');return false}
 if(activeDeck().length>=ROUND_TARGET){toast('Your 20 rounds are full. Remove a round first.');return false}
 const q=newRound(type),index=after===undefined?deck.length:after+1;deck.splice(index,0,q);renderEdits();saveDeck();return true
}
function moveTo(i,position){
 const indices=deck.map((q,j)=>q.enabled!==false?j:-1).filter(j=>j>=0),at=indices.indexOf(i);if(at<0||!Number.isInteger(position)||position<0||position>=indices.length||position===at)return;
 const ordered=indices.map(j=>deck[j]);ordered.splice(position,0,ordered.splice(at,1)[0]);indices.forEach((j,k)=>deck[j]=ordered[k]);
}
function insertControl(after){return '<select class="insert-round" data-after="'+after+'" aria-label="Insert round"><option value="">＋ Insert round here</option><option value="choice">Multiple choice</option><option value="text">Write-in question</option><option value="appearing">Appearing Photo (upload photo)</option><option value="draw-italy">Draw Italy</option><option value="draw-flag">Draw Italian Flag</option><option value="draw-david">Draw Statue of David</option></select>'}
function photoModeSelect(q,attr='data-field="photoMode"'){return '<select '+attr+' aria-label="Photo reveal mode"><option value="instant" '+(q.photoMode!=='appearing'?'selected':'')+'>Instant photo</option><option value="appearing" '+(q.photoMode==='appearing'?'selected':'')+'>Appearing Photo</option></select>'}
function setPhotoMode(q,mode){q.photoMode=mode==='appearing'?'appearing':'instant';if(q.photoMode==='appearing'){q.seconds=20;if(!q.question.trim())q.question='What is this a photo of?'}}
function renderEdits(){
 const list=$('#editList'),lineup=deck.map((q,i)=>({q,i})).filter(({q})=>q.enabled!==false);
 const order=$('#roundOrder');if(order){
 order.innerHTML='<div class="lineup-heading row between"><div><h2>Game lineup</h2><p class="muted">Drag the handle or use the position menu. Insert any type between rounds.</p></div><span class="round-count '+(lineup.length===ROUND_TARGET?'complete':'')+'">'+lineup.length+' / '+ROUND_TARGET+' rounds</span></div><div class="lineup-meter"><i style="width:'+Math.min(100,lineup.length/ROUND_TARGET*100)+'%"></i></div>'+(lineup.length>ROUND_TARGET?'<p class="connection">Remove '+(lineup.length-ROUND_TARGET)+' rounds before hosting. Your photos are safe.</p>':'')+insertControl(-1)+lineup.map(({q,i},j)=>'<div class="lineup-row" data-order="'+i+'"><button class="drag-handle" draggable="true" aria-label="Drag round '+(j+1)+'">⠿</button><span class="lineup-number">'+String(j+1).padStart(2,'0')+'</span>'+(q.photo?'<img src="'+q.photo+'" alt="" loading="lazy">':'<span class="lineup-icon">'+(drawingType(q)?'✎':'?')+'</span>')+'<div class="lineup-title"><small>'+roundLabel(q)+' · '+q.seconds+'s</small><strong>'+esc(roundTitle(q))+'</strong></div><select class="move-position" data-move="'+i+'" aria-label="Move round '+(j+1)+' to position">'+lineup.map((_,k)=>'<option value="'+k+'" '+(k===j?'selected':'')+'>#'+(k+1)+'</option>').join('')+'</select><button class="ghost" data-edit="'+i+'">Edit</button><button class="ghost" data-skip="'+i+'" aria-label="Remove round '+(j+1)+' from lineup">×</button></div>'+insertControl(i)).join('');
 let dragged=null;for(const row of order.querySelectorAll('[data-order]')){
  const handle=row.querySelector('.drag-handle');handle.ondragstart=e=>{dragged=+row.dataset.order;e.dataTransfer.setData('text/plain',String(dragged));e.dataTransfer.effectAllowed='move';row.classList.add('dragging-round')};handle.ondragend=()=>{dragged=null;row.classList.remove('dragging-round');order.querySelectorAll('.drop-target').forEach(x=>x.classList.remove('drop-target'))};
  row.ondragover=e=>{if(dragged===null)return;e.preventDefault();row.classList.add('drop-target');e.dataTransfer.dropEffect='move'};row.ondragleave=()=>row.classList.remove('drop-target');
  row.ondrop=e=>{if(dragged===null)return;e.preventDefault();e.stopPropagation();const target=lineup.findIndex(x=>x.i===+row.dataset.order);moveTo(dragged,target);dragged=null;renderEdits();saveDeck()};
 }
 for(const el of order.querySelectorAll('.insert-round'))el.onchange=()=>{if(el.value)addRound(el.value,+el.dataset.after)};
 for(const el of order.querySelectorAll('[data-move]'))el.onchange=()=>{moveTo(+el.dataset.move,+el.value);renderEdits();saveDeck()};
 for(const b of order.querySelectorAll('[data-edit]'))b.onclick=()=>document.querySelector('[data-i="'+b.dataset.edit+'"]')?.scrollIntoView({behavior:'smooth',block:'start'});
 for(const b of order.querySelectorAll('[data-skip]'))b.onclick=()=>{deck[+b.dataset.skip].enabled=false;renderEdits();saveDeck()};
 }
 list.innerHTML='<div class="lineup-heading"><h2>Round settings</h2><p class="muted">Set the question, answers and timing for each selected round.</p></div>'+(lineup.length?lineup.map(({q,i},j)=>{
 const draw=drawingType(q),appear=q.photoMode==='appearing';
 return '<article class="editrow" data-i="'+i+'"><div class="row between"><div class="row"><h3>Round '+(j+1)+' · '+roundLabel(q)+'</h3><span class="round-state '+(valid(q)?'is-ready':'is-draft')+'">'+(valid(q)?'Ready':'Needs answer')+'</span></div><div class="row"><button data-action="up" '+(j===0?'disabled':'')+'>↑</button><button data-action="down" '+(j===lineup.length-1?'disabled':'')+'>↓</button><button data-action="toggle" class="ghost">Remove from lineup</button><button class="danger" data-action="remove">Delete</button></div></div>'+(draw?'<div class="editor-grid"><div class="draw-config"><span class="lineup-icon">✎</span><h3>'+esc(DRAW_TYPES[draw].title)+'</h3><p>'+esc(DRAW_TYPES[draw].hint)+'</p></div><div><label>Drawing challenge</label><select data-field="drawType">'+Object.keys(DRAW_TYPES).map(t=>'<option value="'+t+'" '+(t===draw?'selected':'')+'>'+DRAW_TYPES[t].title+'</option>').join('')+'</select><label>Time limit (seconds)</label><input type="number" min="10" max="180" data-field="seconds" value="'+q.seconds+'"><p class="muted">Everyone draws on their phones, then the TV presents each entry and judges accuracy.</p></div></div>':'<div class="editor-grid"><div><label>Photo (optional)</label>'+(q.photo?'<img class="thumb" src="'+q.photo+'" alt="Round photo"><button data-action="clear">Remove photo</button>':'<div class="thumb center" style="display:grid;place-items:center">No photo yet</div>')+'<input type="file" data-field="photo" accept="image/*,.heic,.heif,.img">'+(q.photo||appear?'<label>Photo reveal mode</label>'+photoModeSelect(q):'')+'<label>Time limit (seconds)</label><input type="number" min="10" max="180" data-field="seconds" value="'+(appear?20:q.seconds)+'" '+(appear?'disabled':'')+'>'+(appear?'<p class="muted">The picture gradually sharpens over 20 seconds. Fast correct guesses earn more points.</p>':'')+'</div><div><label>Question</label><input data-field="question" maxlength="240" value="'+esc(q.question)+'"><label>Answer type</label><select data-field="kind" aria-label="Answer type"><option value="choice" '+(q.kind==='choice'?'selected':'')+'>Multiple choice</option><option value="text" '+(q.kind==='text'?'selected':'')+'>Type the answer</option></select>'+(q.kind==='choice'?q.options.map((x,j)=>'<label>Option '+ABC[j]+'</label><div class="row correct-option"><label class="answer-check"><input type="checkbox" data-field="correct" value="'+j+'" '+(correctChoices(q).includes(j)?'checked':'')+' aria-label="Option '+ABC[j]+' is correct"><span>Correct</span></label><input data-option="'+j+'" aria-label="Option '+ABC[j]+' text" value="'+esc(x)+'" maxlength="120"></div>').join('')+'<small>Check one or more correct answers.</small><label>When multiple answers are correct</label><select data-field="choiceMode" aria-label="Multiple correct answer rule"><option value="all" '+(q.choiceMode!=='any'?'selected':'')+'>Players must select all correct answers</option><option value="any" '+(q.choiceMode==='any'?'selected':'')+'>Any one correct answer earns points</option></select>' :'<label>Accepted answers (separate variants with |)</label><input data-field="aliases" placeholder="Florence | Firenze" value="'+esc(q.aliases)+'">')+'<label>Reveal title (optional)</label><input data-field="reveal" value="'+esc(q.reveal)+'"><label>Fun fact or explanation (optional)</label><textarea data-field="fact" rows="2">'+esc(q.fact)+'</textarea></div></div>')+'</article>'
 }).join(''):'<div class="empty-lineup"><h3>No rounds selected yet</h3><p>Choose photos or insert a new round above.</p></div>');
 for(const el of list.querySelectorAll('[data-i]')){
  let i=+el.dataset.i,q=deck[i];el.oninput=e=>{let f=e.target.dataset.field,o=e.target.dataset.option;if(o!==undefined)q.options[+o]=e.target.value;else if(f&&!['photo','kind','correct','photoMode','drawType','choiceMode'].includes(f))q[f]=f==='seconds'?+e.target.value:e.target.value};
  el.onchange=async e=>{let f=e.target.dataset.field;if(f==='kind'){q.kind=e.target.value;renderEdits()}else if(f==='photoMode'){setPhotoMode(q,e.target.value);renderEdits()}else if(f==='drawType'){q.drawType=e.target.value;q.question=DRAW_TYPES[q.drawType].prompt;renderEdits()}else if(f==='correct')toggleCorrect(q,+e.target.value,e.target.checked);else if(f==='choiceMode')q.choiceMode=e.target.value;else if(f==='seconds'){q.seconds=normalized(q).seconds;e.target.value=q.seconds}else if(f==='photo'&&e.target.files[0]){try{q.photo=await photoData(e.target.files[0]);q.selectionMode=true;q.photoName=e.target.files[0].name;renderEdits();toast('Photo added.')}catch(err){toast(err.message)}}refreshRoundStatus(el,i);const row=order?.querySelector('[data-order="'+i+'"]');if(row){row.querySelector('.lineup-title strong').textContent=roundTitle(q);row.querySelector('.lineup-title small').textContent=roundLabel(q)+' · '+q.seconds+'s'}renderGallery();await saveDeck()};
  el.onclick=e=>{const a=e.target.dataset.action;if(!a)return;if(a==='remove'){if(!confirm('Delete this round and its photo from your quiz?'))return;deck.splice(i,1)}if(a==='toggle')q.enabled=false;if(a==='up')moveRound(i,-1);if(a==='down')moveRound(i,1);if(a==='clear'){q.photo='';q.photoName='';q.photoMode='instant'}renderEdits();saveDeck()}
 }
 renderGallery();
}

function italyMap(){return '<svg class="italy-map" viewBox="0 0 360 480" role="img" aria-label="Stylized map of Italy with the mainland, Sicily and Sardinia"><defs><pattern id="map-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#a8bbaa" stroke-opacity=".35" stroke-width=".8"/></pattern><linearGradient id="map-fill" x1="0" x2="1"><stop offset="0" stop-color="#a5c6a0"/><stop offset=".5" stop-color="#dce7bf"/><stop offset="1" stop-color="#a7c49b"/></linearGradient></defs><rect width="360" height="480" fill="url(#map-grid)"/><path d="M76 103L61 87 71 65 91 62 99 40 121 51 142 43 154 32 173 41 194 30 219 42 243 31 257 48 247 70 228 80 217 111 228 126 249 132 257 151 246 171 260 197 281 215 298 228 326 236 338 257 328 265 302 248 279 246 279 263 259 274 277 298 275 320 260 339 246 355 237 350 240 330 251 314 244 292 228 276 208 264 198 245 179 225 172 206 152 193 147 175 132 158 115 140 104 122 89 115 74 122 59 119Z" fill="url(#map-fill)" stroke="#426a55" stroke-width="2.4" stroke-linejoin="round"/><path d="M184 371L209 375 226 358 237 367 231 391 214 408 194 402 166 386 151 379 157 367Z M87 255L99 248 111 256 117 275 109 299 111 323 94 329 82 316 83 292 77 272Z" fill="url(#map-fill)" stroke="#426a55" stroke-width="2.3" stroke-linejoin="round"/><path d="M110 51L125 62 157 55 174 64 193 49 214 58 239 48 M152 123L171 144 181 172 191 199 210 224 232 248 252 267" fill="none" stroke="#719776" stroke-opacity=".6" stroke-width="2" stroke-dasharray="5 6"/><g fill="#b34b3d" stroke="#fff8ec" stroke-width="2"><circle cx="134" cy="93" r="5"/><circle cx="218" cy="91" r="5"/><circle cx="175" cy="155" r="5"/><circle cx="197" cy="214" r="5"/><circle cx="225" cy="252" r="5"/></g><g font-family="system-ui,sans-serif" font-size="12" font-weight="750" fill="#214437"><text x="102" y="85">Milano</text><text x="227" y="87">Venezia</text><text x="124" y="150">Firenze</text><text x="158" y="215">Roma</text><text x="235" y="247">Napoli</text><text x="69" y="347">Sardegna</text><text x="160" y="425">Sicilia</text></g><g fill="#64887b" font-size="12" font-style="italic" font-family="Georgia,serif"><text x="40" y="197" transform="rotate(-25 40 197)">Mar Tirreno</text><text x="272" y="160" transform="rotate(48 272 160)">Adriatico</text></g><g transform="translate(312 38)" fill="#224e41"><path d="M0 -17L5 2 0 -1 -5 2Z"/><text x="-4" y="-22" font-size="11">N</text></g></svg>'}
let batchUploading=false;const uploadQueue=[];let textLibraryOpen=false;
function refreshRoundStatus(el,i){const q=deck[i],badge=el.querySelector('.round-state');if(!q||!badge)return;badge.textContent=q.enabled===false?'Skipped':valid(q)?'Ready':'Needs answer';badge.className='round-state '+(q.enabled===false?'is-off':valid(q)?'is-ready':'is-draft')}
function photoEntries(){return deck.map((q,i)=>({q,i})).filter(({q})=>!!q.photo)}
function selectedPhotos(){return photoEntries().filter(({q})=>q.enabled!==false).map(({q})=>q)}
function selectPhoto(q){if(!q?.photo)return;if(q.enabled===false&&activeDeck().length>=ROUND_TARGET){toast('Your 20 rounds are full. Remove a round first.');return}q.selectionMode=true;q.enabled=q.enabled===false}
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
 return '<article class="contact-card '+(marked?'selected-photo':'')+'"><button class="contact-image" data-gallery="select" data-index="'+i+'" aria-label="'+(marked?'Remove from game':'Add to game')+' photo '+(i+1)+'" aria-pressed="'+marked+'"><img src="'+q.photo+'" alt="'+esc(q.photoName||'Photo for round '+(i+1))+'" loading="lazy"><span class="selection-check">'+(marked?'✓':'')+'</span>'+(marked?'<span class="photo-round-number">'+number+'</span>':'')+'</button><div class="contact-meta"><div class="photo-name" title="'+esc(q.photoName||'Photo '+(i+1))+'">'+esc(q.photoName||'Photo '+(i+1))+'</div><div class="row gallery-card-state"><span class="round-state '+(marked?(valid(q)?'is-ready':'is-draft'):'is-off')+'">'+(marked?(valid(q)?'Ready':'Needs answer'):'Not selected')+'</span></div>'+(marked?photoModeSelect(q,'data-gallery-mode="'+i+'"'):'')+'<div class="row contact-actions"><button data-gallery="edit" data-index="'+i+'">'+(marked?'Edit round '+number:'Use photo')+'</button><button class="danger" data-gallery="delete" data-index="'+i+'" '+(batchUploading?'disabled':'')+' aria-label="Delete photo '+(i+1)+'">Delete</button></div></div></article>'
 }).join('')+'</div>':'<p class="muted empty-gallery">Your uploaded photographs appear here. Select any photo to create a round.</p>')+
 (textEntries.length?'<details id="textLibrary" class="text-library" '+(textLibraryOpen?'open':'')+'><summary>Optional non-photo rounds ('+textEntries.filter(({q})=>q.enabled!==false).length+' included)</summary><div class="stack">'+textEntries.map(({q,i})=>'<div class="row between"><span>'+esc(roundTitle(q))+'</span><button data-text-round="'+i+'" aria-pressed="'+(q.enabled!==false)+'" class="'+(q.enabled!==false?'primary':'ghost')+'">'+(q.enabled!==false?'✓ Included':'Include')+'</button></div>').join('')+'</div></details>':'');
 $('#bulkButton').onclick=()=>$('#bulkPhotos').click();$('#bulkPhotos').onchange=e=>{bulkUpload([...e.target.files]);e.target.value=''};
 function update(){renderEdits();saveDeck()}
 function remove(targets){if(batchUploading||!targets.length)return;if(!confirm('Delete '+targets.length+' photo(s) and any associated questions? Your original files and text-only questions stay safe.'))return;const n=removePhotoRounds(targets);renderEdits();saveDeck().then(saved=>{if(saved)toast(n+' photo(s) deleted.')})}
 if(entries.length){
  $('#selectAll').onclick=()=>{entries.forEach(({q})=>{if(activeDeck().length<ROUND_TARGET||q.enabled!==false){q.enabled=true;q.selectionMode=true}});update()};
  $('#clearSelection').onclick=()=>{entries.forEach(({q})=>{q.enabled=false;q.selectionMode=true});update()};
  $('#deleteSelected').onclick=()=>remove(selectedPhotos());
  $('#deleteAllPhotos').onclick=()=>remove(entries.map(({q})=>q));
  gallery.querySelectorAll('[data-gallery]').forEach(button=>button.onclick=()=>{let i=+button.dataset.index,q=deck[i];if(!q)return;switch(button.dataset.gallery){case'select':selectPhoto(q);update();break;case'edit':if(q.enabled===false){selectPhoto(q);update()}document.querySelector('[data-i="'+i+'"]')?.scrollIntoView({behavior:'smooth',block:'start'});break;case'delete':remove([q]);break}})
 }
 for(const el of gallery.querySelectorAll('[data-gallery-mode]'))el.onchange=()=>{setPhotoMode(deck[+el.dataset.galleryMode],el.value);update()};
 if($('#textLibrary')){$('#textLibrary').ontoggle=e=>{textLibraryOpen=e.target.open};gallery.querySelectorAll('[data-text-round]').forEach(button=>button.onclick=()=>{const q=deck[+button.dataset.textRound];if(q){if(q.enabled===false&&activeDeck().length>=ROUND_TARGET){toast('Your 20 rounds are full. Remove a round first.');return}q.enabled=q.enabled===false;q.selectionMode=true;textLibraryOpen=true;update()}})}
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
// Drawing rounds: compact vector sketches fit the existing HTTPS answer transport.
const DRAW_PROMPT='Draw Italy from memory!';
const DRAW_ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
let drawingEnabled=localStorage.getItem('italy-draw-enabled')!=='false', drawingSeconds=60;
let drawStage='', drawGallery=[], drawIndex=0, drawDraft=[], drawDraftRound=-1, drawingScored=false, drawColor=1;
const isDrawing=()=>!!drawingType(activeDeck()[round]);
const gameTotal=()=>activeDeck().length;
const currentQuestion=()=>activeDeck()[round];
const drawStateType=s=>s?.kind==='text'?(Object.keys(DRAW_TYPES).find(t=>DRAW_TYPES[t].prompt===s.question)||''):'';
const isDrawState=s=>!!drawStateType(s);
// Approximate geographic outline, expressed as longitude/latitude, north up.
const ITALY_GEO=[
[[7.52,43.79],[7.1,44.12],[6.84,44.55],[6.63,45.12],[7.12,45.3],[6.8,45.75],[7.45,45.93],[8.0,46.05],[8.45,46.45],[8.8,46.0],[9.3,46.5],[10.1,46.3],[10.45,46.85],[11.1,46.86],[11.75,47.05],[12.15,46.65],[12.7,46.65],[13.35,46.55],[13.65,45.72],[13.0,45.72],[12.3,45.45],[12.32,44.95],[12.5,44.4],[13.0,43.8],[13.65,43.55],[14.1,42.7],[15.0,41.94],[15.95,41.92],[16.2,41.76],[15.65,41.39],[16.55,41.05],[17.4,40.86],[18.0,40.4],[18.5,40.0],[18.33,39.8],[17.9,40.27],[17.13,40.53],[16.85,40.42],[16.58,39.85],[17.15,39.4],[17.1,38.95],[16.55,38.8],[16.0,38.0],[15.65,37.93],[15.68,38.3],[16.05,38.76],[15.85,39.15],[15.62,39.45],[15.62,39.95],[15.15,40.17],[14.8,40.62],[14.3,40.65],[13.8,41.22],[12.65,41.44],[11.8,42.0],[11.12,42.6],[10.47,42.93],[10.25,43.77],[9.8,44.05],[9.2,44.3],[8.85,44.42],[8.15,43.95],[7.52,43.79]],
[[12.43,37.8],[12.8,38.1],[13.35,38.2],[14.3,38.02],[15.3,38.27],[15.58,38.18],[15.08,37.52],[15.27,36.71],[14.65,36.71],[14.25,37.1],[13.45,37.45],[12.43,37.8]],
[[8.15,40.9],[8.45,40.99],[9.2,41.3],[9.62,41.13],[9.78,40.55],[9.65,39.73],[9.57,39.12],[8.9,38.87],[8.45,39.15],[8.45,39.56],[8.15,40.17],[8.15,40.9]]
];
const ITALY_OUTLINE=ITALY_GEO.map(s=>s.map(([x,y])=>[x*.74,-y]));
function normalizeSketch(strokes){
 const pts=strokes.flat();if(!pts.length)return [];
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...ys),w=Math.max(...xs)-a,h=Math.max(...ys)-b,k=Math.max(w,h);
 if(k<.00001)return [];
 return strokes.map(s=>s.map(([x,y])=>[(x-a-w/2)/k+.5,(y-b-h/2)/k+.5]));
}
function sampleSketch(strokes){
 const out=[];for(const s of strokes){if(s.length)out.push(s[0]);for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.012));for(let j=1;j<=n;j++)out.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])}}return out
}
const REFERENCE=normalizeSketch(ITALY_OUTLINE), REFERENCE_POINTS=sampleSketch(REFERENCE);
const DRAW_COLORS=['#164b37','#009246','#ffffff','#ce2b37','#204dbe','#e0ab21','#252525'];
const COLOR_NAMES=['Ink','Green','White','Red','Blue','Yellow','Black'];
const DAVID_REFERENCE=normalizeSketch([
 [[.47,.05],[.42,.06],[.39,.1],[.39,.15],[.42,.18],[.43,.22],[.38,.23],[.32,.26],[.27,.31],[.26,.39],[.3,.45],[.33,.43],[.33,.34],[.37,.31],[.38,.45],[.36,.51],[.39,.56],[.4,.65],[.38,.74],[.35,.86],[.33,.96],[.41,.96],[.45,.89],[.48,.78],[.52,.67],[.55,.59],[.58,.69],[.57,.81],[.58,.93],[.55,.98],[.66,.98],[.67,.91],[.65,.78],[.66,.64],[.64,.52],[.6,.43],[.62,.33],[.68,.29],[.7,.24],[.66,.2],[.61,.19],[.59,.24],[.56,.25],[.51,.22],[.52,.18],[.55,.15],[.55,.1],[.51,.06],[.47,.05]],
 [[.4,.12],[.44,.11],[.49,.12],[.53,.11]],[[.46,.12],[.45,.15],[.48,.16]],[[.4,.32],[.48,.35],[.57,.32]],[[.49,.36],[.48,.46],[.51,.5]],[[.42,.49],[.48,.53],[.56,.49]],[[.61,.2],[.63,.27],[.58,.33]]
]);
function normalizeColored(strokes){const n=normalizeSketch(strokes);return n.map((s,i)=>Object.assign(s,{color:strokes[i].color||0}))}
function flagAccuracy(strokes){
 const norm=normalizeColored(strokes);if(!norm.length)return 0;const pts=norm.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);if(w<.1||h<.1)return 0;
 const xmin=Math.min(...xs),ymin=Math.min(...ys),marks=[];
 for(const line of norm)for(const p of sampleSketch([line]))marks.push({x:(p[0]-xmin)/w,y:(p[1]-ymin)/h,color:line.color});
 const correct=marks.filter(m=>m.color===([1,2,3][Math.min(2,Math.floor(m.x*3))])).length/Math.max(1,marks.length);
 let coverage=0;for(let k=0;k<3;k++){const zone=marks.filter(m=>m.color===k+1&&m.x>=k/3&&m.x<=(k+1)/3);if(zone.length){const zx=zone.map(m=>m.x),zy=zone.map(m=>m.y);coverage+=(Math.min(1,3*(Math.max(...zx)-Math.min(...zx)))*.5+Math.min(1,Math.max(...zy)-Math.min(...zy))*.5)/3}}
 const ratio=Math.exp(-Math.abs(Math.log((w/h)/1.5))*.8);return Math.round(1000*(.15*ratio+.6*correct+.25*coverage)*(correct>0?1:.2))/10;
}
function targetReference(type){return type==='david'?DAVID_REFERENCE:REFERENCE}
function referenceArt(type){return type==='flag'?'<div class="reference-flag" role="img" aria-label="Italian flag: green white red vertical stripes"></div>':sketchSVG(targetReference(type),true,type)}

function drawingAccuracy(strokes,type='italy'){
 if(type==='flag')return flagAccuracy(strokes);
 const norm=normalizeSketch(strokes),pts=sampleSketch(norm);if(pts.length<5)return 0;
 // Symmetric coverage: missing coast/islands and excess/random marks both cost points.
 const similarity=(a,b)=>a.reduce((sum,p)=>{let d=Infinity;for(const q of b)d=Math.min(d,(p[0]-q[0])**2+(p[1]-q[1])**2);return sum+Math.exp(-d/(2*.058**2))},0)/a.length;
 const reference=type==='david'?sampleSketch(DAVID_REFERENCE):REFERENCE_POINTS,coverage=similarity(reference,pts),precision=similarity(pts,reference);
 const score=2*coverage*precision/Math.max(.001,coverage+precision);
 return Math.round(score*1000)/10;
}
function encodeDrawing(strokes){
 const colored=strokes.some(s=>Number.isInteger(s.color));
 let colors=strokes.filter(s=>s.length).slice(0,25).map(s=>s.color||0);
 let lines=strokes.filter(s=>s.length).slice(0,25).map(s=>s.filter((_,i)=>i===s.length-1||i%Math.max(1,Math.ceil(s.length/160))===0).map(p=>p.map(v=>Math.max(0,Math.min(63,Math.round(v*63))))).filter((p,i,a)=>!i||p[0]!==a[i-1][0]||p[1]!==a[i-1][1]));
 // Remove the least visually significant interior points first, retaining stroke ends.
 const size=()=>2+lines.length-1+(colored?lines.length:0)+2*lines.reduce((n,s)=>n+s.length,0);
 while(size()>160){let best=null,cost=Infinity;for(let j=0;j<lines.length;j++){const s=lines[j];for(let i=1;i<s.length-1;i++){const a=s[i-1],p=s[i],b=s[i+1],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);if(d<cost){cost=d;best=[j,i]}}}if(!best){lines.pop();colors.pop();continue}lines[best[0]].splice(best[1],1)}
 return (colored?'C:':'D:')+lines.map((s,i)=>(colored?String(colors[i]):'')+s.map(([x,y])=>DRAW_ALPHABET[x]+DRAW_ALPHABET[y]).join('')).join('.');
}
function decodeDrawing(value){
 if(typeof value!=='string'||value.length>160||!(/^[DC]:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(value)))return null;
 const colored=value.startsWith('C:'),chunks=value.slice(2).split('.');if(chunks.length>25||chunks.some(s=>colored?(!/^[0-6]/.test(s)||s.length<3||s.length%2!==1):s.length%2))return null;
 return chunks.map(chunk=>{const s=colored?chunk.slice(1):chunk,line=Array.from({length:s.length/2},(_,i)=>[DRAW_ALPHABET.indexOf(s[2*i])/63,DRAW_ALPHABET.indexOf(s[2*i+1])/63]);if(colored)line.color=+chunk[0];return line});
}
function sketchSVG(strokes,reference=false,type='italy'){
 const paths=strokes.map(s=>{const color=DRAW_COLORS[s.color]||'currentColor',weight=Number.isInteger(s.color)?12:3;return s.length===1?'<circle cx="'+(s[0][0]*280+10)+'" cy="'+(s[0][1]*280+10)+'" r="'+weight/2+'" fill="'+color+'"/>':'<polyline points="'+s.map(p=>(p[0]*280+10).toFixed(2)+','+(p[1]*280+10).toFixed(2)).join(' ')+'" fill="'+(reference&&type==='italy'?'#d2e7cf':'none')+'" stroke="'+color+'" stroke-width="'+weight+'" stroke-linecap="round" stroke-linejoin="round"/>'}).join('');
 return '<svg viewBox="0 0 300 300" class="sketch-art '+(strokes.some(s=>s.color===2)?'colored-sketch':'')+'" role="img" aria-label="'+(reference?'Reference outline':'Player drawing')+'">'+paths+'</svg>';
}
function closeDrawing(){
 if(drawStage!=='draw')return;
 phase='reveal';deadline=0;drawStage='gallery';drawIndex=0;
 drawGallery=Object.values(players).filter(p=>answers[p.id]?.sketch).map(p=>({id:p.id,name:p.name,sketch:answers[p.id].sketch,accuracy:drawingAccuracy(answers[p.id].sketch,currentQuestion().drawType)}));
 hostRender();publish();
}
function judgeDrawing(){
 if(drawStage!=='gallery'||drawIndex<drawGallery.length-1)return;
 drawStage='judged';drawGallery.sort((a,b)=>b.accuracy-a.accuracy);
 if(!drawingScored){for(const entry of drawGallery){let a=answers[entry.id];a.points=Math.round(entry.accuracy*10);a.correct=entry.accuracy===drawGallery[0]?.accuracy;players[entry.id].score+=a.points}drawingScored=true}
 hostRender();publish();
}
function drawingHost(top,list){
 const done=Object.values(answers).filter(a=>a.sketch).length;
 if(drawStage==='draw'){
  app.innerHTML=top+'<section class="panel draw-intro center stack"><div class="eyebrow">Round '+(round+1)+' / '+gameTotal()+' · Drawing</div><div class="draw-pencil" aria-hidden="true">✎</div><h1>'+esc(DRAW_TYPES[currentQuestion().drawType].title)+'<br><em>from memory.</em></h1><p>'+esc(DRAW_TYPES[currentQuestion().drawType].hint)+' No peeking!</p><div class="draw-live"><div><span id="clock" class="stat">'+Math.max(0,Math.ceil((deadline-Date.now())/1000))+'</span><span> seconds</span></div><div><span class="stat">'+done+'/'+list.length+'</span><span> submitted</span></div></div><div class="timerbar"><i id="timebar"></i></div><div class="players">'+list.map(p=>mascotCard(p,answers[p.id]?'happy':'idle',answers[p.id]?'✓ Submitted':'Still drawing…')).join('')+'</div><button class="accent" id="closeDrawing">Finish drawing & reveal →</button></section>';
  $('#closeDrawing').onclick=()=>{if(done===list.length||confirm('End the drawing time now? Unsubmitted sketches will not be included.'))closeDrawing()};tick();return;
 }
 if(drawStage==='gallery'){
  const item=drawGallery[drawIndex],last=drawIndex>=drawGallery.length-1;
  app.innerHTML=top+'<section class="panel draw-gallery stack"><div class="row between"><div class="eyebrow">Round '+(round+1)+' / '+gameTotal()+' · La galleria</div><span class="status">'+(item?(drawIndex+1)+' / '+drawGallery.length:'0 drawings')+'</span></div>'+(item?'<div class="row">'+mascot(players[item.id]?.avatar,'nervous','small')+'<h2>'+esc(item.name)+'’s sketch</h2></div><div class="draw-frame">'+sketchSVG(item.sketch)+'</div>':'<h2>No drawings submitted</h2><p>The gallery is empty.</p>')+'<div class="row between"><button class="ghost" id="prevSketch" '+(drawIndex===0?'disabled':'')+'>← Previous</button><button class="primary" id="nextSketch">'+(last?'Judge the drawings →':'Next masterpiece →')+'</button></div><p class="muted center">Accuracy scores are hidden until every drawing has been shown.</p></section>';
  $('#prevSketch').onclick=()=>{if(drawIndex>0){drawIndex--;hostRender()}};
  $('#nextSketch').onclick=()=>{if(last)judgeDrawing();else{drawIndex++;hostRender()}};return;
 }
 const winner=drawGallery[0],winners=drawGallery.filter(e=>e.accuracy===winner?.accuracy);
 app.innerHTML=top+'<section class="panel draw-gallery stack"><div class="eyebrow">Round '+(round+1)+' / '+gameTotal()+' · Il verdetto</div><h2>'+(winner?(winners.length>1?'Tie! '+winners.map(e=>esc(e.name)).join(' & '):'🏆 '+esc(winner.name)+' wins!'):'No winner this time')+'</h2>'+(winner?'<div class="draw-compare"><div><h3>Winning sketch · '+winner.accuracy.toFixed(1)+'%</h3><div class="draw-frame">'+sketchSVG(winner.sketch)+'</div></div><div><h3>Reference outline</h3><div class="draw-frame">'+referenceArt(currentQuestion().drawType)+'</div></div></div>':'')+'<div class="draw-rankings">'+drawGallery.map(e=>'<div class="rank-card">'+mascot(players[e.id]?.avatar,e.accuracy===winner?.accuracy?'champion':'proud','small')+'<div class="rank-main"><strong>'+ (1+drawGallery.filter(x=>x.accuracy>e.accuracy).length)+'. '+esc(e.name)+'</strong></div><div class="rank-points"><strong>'+e.accuracy.toFixed(1)+'%</strong><small>+'+answers[e.id].points+' pts</small></div></div>').join('')+'</div><p class="muted">'+(currentQuestion().drawType==='flag'?'Scores reward the correct color order, flag proportions and stripe coverage.':'Scores compare the sketch to a simplified outline, rewarding overall shape and proportions.')+'</p><button class="primary" id="finishGame">'+(round===gameTotal()-1?'Overall final rankings':'Next round')+' →</button></section>';
 $('#finishGame').onclick=advance;
}
function drawingPlayer(s,p,html){
 if(drawDraftRound!==s.round){drawDraft=[];drawDraftRound=s.round;drawColor=1}const flag=drawStateType(s)==='flag';
 const seconds=Math.max(0,Math.ceil((s.deadline-Date.now())/1000));
 app.innerHTML='<div class="controller">'+html+'<section class="panel draw-phone stack"><div class="row between"><span class="eyebrow">Round '+(s.round+1)+' / '+s.total+' · Drawing</span><span class="stat" id="clock">'+seconds+'</span></div><div class="timerbar"><i id="timebar"></i></div>'+(s.phase==='reveal'?'<div class="center stack">'+mascot(p.avatar,Number.isFinite(p.last)?(p.correct?'champion':'proud'):'nervous','large')+'<h2>'+esc(s.answer)+'</h2><p>'+esc(s.explanation)+'</p>'+(Number.isFinite(p.last)?'<div class="stat">+'+p.last+' points</div>':'')+'<p>Look at the TV.</p></div>':locked?'<div class="result center stack"><h2>'+(drawDraft.length?'Sketch locked!':'Time’s up!')+'</h2><p>Watch the TV for the gallery.</p>'+(drawDraft.length?'<div class="draw-frame">'+sketchSVG(decodeDrawing(encodeDrawing(drawDraft))||[])+'</div>':'')+'</div>':'<p>'+esc(DRAW_TYPES[drawStateType(s)].hint)+'</p>'+(flag?'<div class="draw-palette" aria-label="Choose marker color">'+DRAW_COLORS.slice(1).map((c,i)=>'<button type="button" data-color="'+(i+1)+'" aria-label="'+COLOR_NAMES[i+1]+'" aria-pressed="'+(drawColor===i+1)+'" style="--swatch:'+c+'"><span></span>'+COLOR_NAMES[i+1]+'</button>').join('')+'</div>':'')+'<canvas id="drawPad" class="'+(flag?'flag-pad':'')+'" width="600" height="600" aria-label="Blank sketch pad"></canvas><div class="draw-tools"><button class="ghost" id="undoSketch">↶ Undo</button><button class="ghost" id="clearSketch">Clear</button><button class="primary" id="submitSketch">Submit sketch →</button></div><small>Your sketch is automatically submitted near the end of the timer.</small>')+'</section></div>';
 if(s.phase!=='question'||locked)return;
 const c=$('#drawPad'),ctx=c.getContext('2d');let pointer=null;
 const paint=()=>{ctx.clearRect(0,0,600,600);ctx.strokeStyle='#164b37';ctx.fillStyle='#164b37';ctx.lineWidth=7;ctx.lineCap='round';ctx.lineJoin='round';for(const line of drawDraft){if(!line.length)continue;ctx.strokeStyle=ctx.fillStyle=DRAW_COLORS[line.color]||DRAW_COLORS[0];ctx.lineWidth=flag?24:7;ctx.beginPath();ctx.moveTo(line[0][0]*600,line[0][1]*600);if(line.length===1){ctx.arc(line[0][0]*600,line[0][1]*600,flag?12:3.5,0,Math.PI*2);ctx.fill()}else{for(const p of line.slice(1))ctx.lineTo(p[0]*600,p[1]*600);ctx.stroke()}}$('#submitSketch').disabled=!drawDraft.length};
 const point=e=>{const r=c.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))]};
 c.onpointerdown=e=>{if(pointer!==null||locked||drawDraft.length>=25)return;e.preventDefault();pointer=e.pointerId;c.setPointerCapture(pointer);const line=[point(e)];if(flag)line.color=drawColor;drawDraft.push(line);paint()};
 c.onpointermove=e=>{if(pointer!==e.pointerId||locked)return;e.preventDefault();const line=drawDraft.at(-1),p=point(e),last=line.at(-1);if(line.length<350&&Math.hypot(p[0]-last[0],p[1]-last[1])>.004){line.push(p);paint()}};
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null};
 if(flag)for(const b of app.querySelectorAll('[data-color]'))b.onclick=()=>{drawColor=+b.dataset.color;for(const el of app.querySelectorAll('[data-color]'))el.setAttribute('aria-pressed',String(+el.dataset.color===drawColor))};
 $('#undoSketch').onclick=()=>{pointer=null;drawDraft.pop();paint()};
 $('#clearSketch').onclick=()=>{pointer=null;drawDraft=[];paint()};
 $('#submitSketch').onclick=()=>{if(drawDraft.length)sendAnswer(encodeDrawing(drawDraft))};paint();
}

const CLOUD_BASE='https://italy-quest-room-server.steven-w-sharp.chatgpt.site';
async function api(path,body,hostKey){
 const base=mode==='lan'?'':CLOUD_BASE;
 const headers={};if(body)headers['Content-Type']='application/json';if(hostKey)headers['X-Host-Secret']=hostKey;
 let r;
 try{r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(7000)})}
 catch{throw Object.assign(Error('Cannot reach the room server. Check your internet connection.'),{status:0})}
 let d=await r.json().catch(()=>null);
 if(!r.ok||!d)throw Object.assign(Error(d?.error||'Room server returned an unexpected response.'),{status:r.status});
 return d
}
async function detect(){try{let r=await fetch('/api/info',{cache:'no-store',signal:AbortSignal.timeout(1800)});let d=await r.json();if(d.lan){mode='lan';serverBase=d.base;localHost=d.local;return}}catch{}mode='internet';serverBase=location.origin+location.pathname}
function stopOnline(){onlineEpoch++;clearTimeout(pollTimer);pollTimer=null;joinAccepted?.();joinAccepted=null;pendingAnswer=null;pollFailures=0}

function joinURL(){return mode==='lan'?serverBase+'/?room='+room:location.origin+location.pathname+'?v=14&room='+room}
function qrCanvas(url){let canvas=document.createElement('canvas');try{let q=new LocalQRCode(-1,1);q.addData(url);q.make();let n=q.getModuleCount(),scale=8;canvas.width=canvas.height=(n+8)*scale;let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#162d27';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);canvas.className='qr';canvas.setAttribute('aria-label','Join game QR code');return canvas}catch{return document.createTextNode('Use the join address below.')}}
async function startHost(){
 stopOnline();const epoch=onlineEpoch;
 secret=random();players={};answers={};round=-1;phase='lobby';rev=0;deadline=0;hostCursor=0;lastSyncedRev=-1;publishChain=Promise.resolve();rankScreen=false;drawStage='';drawGallery=[];drawIndex=0;drawingScored=false;
 for(let attempt=0;attempt<3;attempt++){
  room=codegen();
  try{await api('create',{room,secret});break}catch(e){if(e.status!==409||attempt===2)throw e}
 }
 if(epoch!==onlineEpoch)return;
 role='host';
 try{await publish(true)}catch(e){await api('end',{room,secret}).catch(()=>{});throw e}
 hostRender();void pollHost(epoch)
}
function publicState(){const q=currentQuestion();if(isDrawing()&&phase!=='finished'){const judged=drawStage==='judged',win=drawGallery[0],winners=drawGallery.filter(e=>e.accuracy===win?.accuracy);return {room,rev,phase,round,total:gameTotal(),deadline,seconds:q.seconds,question:DRAW_TYPES[q.drawType].prompt,kind:'text',options:[],players:Object.values(players).map(p=>({id:p.id,name:packName(p.name,p.avatar),score:p.score,answered:!!answers[p.id],last:judged?(answers[p.id]?.points||0):undefined,correct:judged?!!answers[p.id]?.correct:undefined})),answer:phase==='reveal'?(judged?(win?'Winner: '+winners.map(e=>e.name).join(' & ').slice(0,350):'No submissions'):'Gallery time!'):'',correct:null,explanation:phase==='reveal'?(judged?(win?'Best accuracy: '+win.accuracy.toFixed(1)+'%. See the TV for the rankings.' : 'No sketches were submitted.'):'Watch every drawing on the TV. Scores will be revealed at the end.') : ''}}return {room,rev,phase,round,total:gameTotal(),deadline,seconds:q?.seconds||0,question:phase==='question'||phase==='reveal'?(q.kind==='choice'?choiceQuestion(q):((q.photoMode==='appearing'?'Appearing Photo · ':'')+q.question).slice(0,240)):'',kind:q?.kind||'choice',options:q?.kind==='choice'?q.options:[],players:Object.values(players).map(p=>({id:p.id,name:packName(p.name,p.avatar),score:p.score,answered:!!answers[p.id],last:phase==='reveal'?(answers[p.id]?.points??0):undefined,correct:phase==='reveal'?!!answers[p.id]?.correct:undefined})),answer:phase==='reveal'?(q.kind==='choice'?choiceReveal(q):(q.reveal||q.aliases.split('|')[0])):'',correct:phase==='reveal'&&q.kind==='choice'?(correctChoices(q)[0]??null):null,explanation:phase==='reveal'?q.fact:''}}
let publishChain=Promise.resolve();
function publish(required=false){
 rev++;return syncState(required)
}
function syncState(required=false){
 const current=publicState(),code=room,key=secret,epoch=onlineEpoch;
 const task=publishChain.catch(()=>{}).then(async()=>{
  if(epoch!==onlineEpoch||role!=='host'||current.rev<=lastSyncedRev)return;
  await api('state',{room:code,secret:key,state:current});
  if(epoch===onlineEpoch)lastSyncedRev=Math.max(lastSyncedRev,current.rev)
 });
 publishChain=task.catch(()=>{});
 return required?task:task.catch(()=>{})
}

function cleanAnswer(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
// Correct answers receive a small accuracy floor and a large decaying speed bonus.
function speedPoints(correct,remainingMs,durationMs){return correct?100+Math.round(900*Math.min(1,Math.max(0,remainingMs)/Math.max(1,durationMs))):0}
function fastestCorrect(){return Object.entries(answers).filter(([,a])=>a.correct&&Number.isFinite(a.elapsedMs)).map(([id,a])=>({name:players[id].name,...a})).sort((a,b)=>a.elapsedMs-b.elapsedMs)[0]}
function handle(m){if(!m||typeof m.id!=='string'||!/^[a-f0-9]{24}$/.test(m.id))return;if(m.type==='join'){if(!players[m.id]&&Object.keys(players).length<60){let {name,avatar}=unpackName(m.name);if(!name)return;players[m.id]={id:m.id,name,avatar,score:0};hostRender();publish()}return}const receivedAt=mode==='lan'?Date.now():Number(m.receivedAt)||Date.now();if(m.type==='answer'&&phase==='question'&&m.round===round&&players[m.id]&&!answers[m.id]&&receivedAt<=deadline+250){if(isDrawing()){const sketch=decodeDrawing(m.value);if(!sketch)return;answers[m.id]={sketch,points:0,correct:false};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length)closeDrawing();return}const q=activeDeck()[round];let correct=false;if(q.kind==='choice'){correct=scoreChoice(q,m.value);if(correct===null)return}else{if(typeof m.value!=='string'||!m.value.trim()||m.value.length>160)return;let accepted=[...q.aliases.split('|'),q.reveal].map(cleanAnswer).filter(Boolean);correct=accepted.includes(cleanAnswer(m.value))}let points=speedPoints(correct,deadline-receivedAt,q.seconds*1000);const elapsedMs=Math.max(0,Math.min(q.seconds*1000,receivedAt-(deadline-q.seconds*1000)));answers[m.id]={correct,points,elapsedMs};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length&&Object.keys(players).length>0)reveal()}}
async function pollHost(epoch=onlineEpoch){
 if(role!=='host'||epoch!==onlineEpoch)return;
 try{
  if(lastSyncedRev<rev)await syncState(true);
  const d=mode==='lan'?await api('host?room='+room+'&secret='+secret):await api('host?room='+room+'&after='+hostCursor,undefined,secret);
  if(epoch!==onlineEpoch||role!=='host')return;
  for(const m of d.messages||[])handle(m);
  if(Number.isFinite(d.cursor))hostCursor=d.cursor;
  if(lastSyncedRev<rev)await syncState(true);
  pollFailures=0
 }catch(e){if(epoch===onlineEpoch&&++pollFailures===3)toast('Connection interrupted. Reconnecting…')}
 finally{if(role==='host'&&epoch===onlineEpoch)pollTimer=setTimeout(()=>pollHost(epoch),mode==='lan'?350:650)}
}

function advance(){rankScreen=false;if(phase==='lobby'&&Object.keys(players).length===0){toast('At least one player needs to join.');return}round++;if(isDrawing()){answers={};phase='question';drawStage='draw';drawGallery=[];drawIndex=0;drawingScored=false;deadline=Date.now()+currentQuestion().seconds*1000;hostRender();publish();return}if(round>=gameTotal()){phase='finished';deadline=0;hostRender();publish();return}answers={};phase='question';deadline=Date.now()+activeDeck()[round].seconds*1000;hostRender();publish()}
function reveal(){if(phase!=='question')return;if(isDrawing()){closeDrawing();return}phase='reveal';deadline=0;for(const [id,a] of Object.entries(answers))players[id].score+=a.points;hostRender();publish()}
function leaderboard(){
 const showReveal=phase==='reveal'&&(!isDrawing()||drawStage==='judged'),final=phase==='finished',list=Object.values(players).map(p=>({...p,last:showReveal?(answers[p.id]?.points||0):0,correct:showReveal?!!answers[p.id]?.correct:false}));
 return list.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)).map(p=>{
  const mood=final||showReveal?rankMood(list,p,final):answers[p.id]?'nervous':'idle';
  return '<div class="rank-card '+(final&&rankOf(list,p)===1?'rank-winner':'')+'">'+mascot(p.avatar,mood,'small')+'<div class="rank-main"><div class="rank-top">'+rankDisplay(list,p,showReveal)+'<strong>'+esc(p.name)+'</strong></div><small>'+esc(showReveal?(isDrawing()?(p.correct?'Top artist!':'Drawing bonus'):reactionPhrase(p)):avatarInfo(p.avatar).name)+'</small></div><div class="rank-points"><strong>'+p.score.toLocaleString()+'</strong>'+(showReveal?'<small class="'+(p.correct?'earned':'')+'">+'+(p.last||0)+' pts</small>':'<small>pts</small>')+'</div></div>'
 }).join('')
}
function hostRender(){if(role!=='host')return;app.dataset.view='host';app.dataset.phase=phase;const q=activeDeck()[round],list=Object.values(players),done=Object.keys(answers).length;let top=head('<span class="pill">ROOM '+room+'</span><button class="ghost" id="fs">⛶ Full screen</button><button class="ghost" id="end">End game</button>');
if(isDrawing()&&phase!=='finished'){drawingHost(top,list)}else if(phase==='reveal'&&rankScreen){app.innerHTML=top+'<section class="panel stack"><div class="row between"><div><div class="eyebrow">La classifica · Rankings</div><h2>Live rankings</h2></div><span class="status">Round '+(round+1)+' / '+gameTotal()+'</span></div><div class="rank-grid rank-stage">'+leaderboard()+'</div><div class="row between"><button class="ghost" id="backReveal">← Answer reveal</button><button class="primary" id="next">'+(round===gameTotal()-1?'Final rankings':'Next round')+' →</button></div></section>';$('#backReveal').onclick=()=>{rankScreen=false;hostRender()};$('#next').onclick=advance}else if(phase==='lobby'){app.innerHTML=top+'<div class="grid2"><section class="panel stack"><div class="eyebrow">Scan to join</div><h2>Grab your phone!</h2><div class="row"><div id="qr"></div><div><div class="muted">ROOM CODE</div><div class="joincode">'+room+'</div></div></div><div class="joinurl">'+esc(joinURL())+'</div><button id="copy">Copy join link</button></section><section class="panel stack"><div class="row between"><h2>Players</h2><span class="status">'+list.length+' joined</span></div><div class="players">'+(list.map(p=>mascotCard(p)).join('')||'<p class="muted">Waiting for players…</p>')+'</div><button class="primary" id="next" '+(!list.length?'disabled':'')+'>Start '+gameTotal()+'-round game →</button></section></div>';$('#qr').append(qrCanvas(joinURL()));$('#copy').onclick=()=>copyText(joinURL());$('#next').onclick=advance}
else if(phase==='finished'){app.innerHTML=top+'<section class="panel center"><div class="eyebrow">La vittoria!</div><h1>'+esc(list.filter(p=>rankOf(list,p)===1).map(p=>p.name).join(' & ')||'Everyone')+'</h1><p class="muted">Italy Quest final rankings</p>'+podiumView(list)+'<div class="podium">'+leaderboard()+'</div><button class="primary" id="restart">Return to home</button></section>';$('#restart').onclick=endHost}
else{let shown=phase==='reveal',fastest=shown?fastestCorrect():null,title=q.kind==='choice'?correctTitle(q):(q.reveal||q.aliases.split('|')[0]);app.innerHTML=top+'<div class="row between" style="margin-bottom:12px"><div class="progress">ROUND '+(round+1)+' / '+gameTotal()+'</div><div class="answercount">'+done+' / '+list.length+' answered</div><div class="row"><span id="clock" class="stat">'+(shown?'✓':Math.max(0,Math.ceil((deadline-Date.now())/1000)))+'</span><span>'+(!shown?'sec':'revealed')+'</span></div></div><div class="timerbar" style="margin-bottom:18px"><i id="timebar" style="width:100%"></i></div><div class="round"><div class="photo '+(!q.photo?'nophoto':'')+'">'+(q.photo?'<img id="roundPhoto" class="'+(q.photoMode==='appearing'?'appearing-photo':'')+'" style="'+(q.photoMode==='appearing'&&!shown?'filter:blur('+photoBlur(deadline-Date.now())+'px);transform:scale(1.025);':'')+'" src="'+q.photo+'" alt="Mystery location photograph">':'<div class="symbol">'+(shown?'✦':'?')+'</div><div class="eyebrow">'+(shown?'The answer':'Mystery round')+'</div><h2>'+esc(shown?title:'Think Italian.')+'</h2>')+'</div><section class="panel stack"><h2>'+esc(q.question)+'</h2>'+(q.photoMode==='appearing'?'<div class="status">Appearing Photo · 20-second reveal</div>':'')+(q.kind==='choice'&&choiceGuide(q)?'<div class="status">'+choiceGuide(q)+'</div>':'')+(q.kind==='choice'?'<div class="options">'+q.options.map((o,i)=>'<div class="choice '+(shown?(correctChoices(q).includes(i)?'correct':'wrong'):'')+'"><span class="letter">'+ABC[i]+'</span>'+esc(o)+'</div>').join('')+'</div>':'<p class="muted">'+(shown?'':'Type your answer on your phone.')+'</p>')+(shown?'<div class="result"><div class="eyebrow">The answer</div><div class="bigtext">'+esc(title)+'</div>'+(q.kind==='choice'&&correctChoices(q).length>1&&q.reveal?'<p>'+esc(q.reveal)+'</p>':'')+'<p>'+esc(q.fact)+'</p></div>'+(fastest?'<div class="status">⚡ Fastest correct: '+esc(fastest.name)+' · '+(fastest.elapsedMs/1000).toFixed(1)+'s · +'+fastest.points+' pts</div>':'')+'<button class="primary" id="showRanks">Show rankings →</button><button class="ghost" id="next">'+(round===gameTotal()-1?'Final rankings':'Next round')+' →</button>':'<button class="ghost" id="reveal">Reveal now</button>')+'</section></div><section class="panel" style="margin-top:18px"><div class="row between"><h3>Leaderboard</h3><span class="muted">Correct answers: 100 points + up to 900 speed bonus</span></div><div class="rank-grid" style="margin-top:12px">'+leaderboard()+'</div></section>';if(shown){$('#next').onclick=advance;$('#showRanks').onclick=()=>{rankScreen=true;hostRender()}}else $('#reveal').onclick=reveal;tick()}
$('#fs').onclick=full;$('#end').onclick=()=>{if(confirm('End this game and return to the home screen?'))endHost()}}
async function endHost(){const code=room,key=secret;role='';stopOnline();home();await api('end',{room:code,secret:key}).catch(()=>{})}
function joinForm(){role='join';app.dataset.view='controller';app.innerHTML='<div class="controller">'+head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><h1>Join the quest.</h1><form id="joinform"><label for="code">Room code</label><input id="code" placeholder="ABC123" maxlength="6" required autocomplete="off" autocapitalize="characters" value="'+esc(room||requested)+'"><label for="name">Your nickname</label><input id="name" placeholder="e.g. The Roman" maxlength="23" required autocomplete="nickname" value="'+esc(localStorage.getItem('italy-name')||'')+'"><fieldset class="avatar-fieldset"><legend>Choose your character</legend><div class="avatar-picker">'+AVATARS.map(a=>'<button type="button" class="avatar-choice" data-avatar="'+a.id+'" aria-pressed="'+(a.id===playerAvatar)+'">'+mascot(a.id,'idle','picker')+'<strong>'+a.name+'</strong><small>'+a.quip+'</small></button>').join('')+'</div></fieldset><button class="primary full" style="margin-top:17px" id="joinbtn">Join game →</button></form><p class="muted">Look at the TV for the room code. No account needed. Use the same join link as the host.</p></section></div>';for(const b of app.querySelectorAll('[data-avatar]'))b.onclick=()=>{playerAvatar=avatarInfo(b.dataset.avatar).id;localStorage.setItem('italy-avatar',playerAvatar);for(const c of app.querySelectorAll('[data-avatar]'))c.setAttribute('aria-pressed',String(c.dataset.avatar===playerAvatar))};$('#back').onclick=home;$('#joinform').onsubmit=async e=>{e.preventDefault();room=$('#code').value.trim().toUpperCase();playerName=cleanNickname($('#name').value);if(!/^[A-Z2-9]{6}$/.test(room)||!playerName){toast('Enter the six-character room code and a nickname.');return}localStorage.setItem('italy-name',playerName);$('#joinbtn').disabled=true;$('#joinbtn').textContent='Joining…';try{await startPlayer()}catch(e){if(role!=='player')return;role='join';stopOnline();toast(e.message);joinForm()}}}
async function startPlayer(){
 stopOnline();const epoch=onlineEpoch;
 locked=false;choiceDraft.clear();lastRound=-1;lastRev=-1;role='player';state=null;drawDraft=[];drawDraftRound=-1;
 showConnecting(true);
 await api('message',{room,message:{type:'join',id:playerId,name:packName(playerName,playerAvatar)}});
 if(epoch!==onlineEpoch)return;
 const confirmed=new Promise((resolve,reject)=>{
  let timer=setTimeout(()=>{if(epoch!==onlineEpoch)return;joinAccepted=null;reject(Error('The room exists, but the host screen has not responded. Keep the host lobby open.'))},20000);
  joinAccepted=()=>{clearTimeout(timer);joinAccepted=null;resolve()}
 });
 void pollPlayer(epoch);await confirmed
}

function showConnecting(canCancel){
 app.innerHTML='<div class="controller">'+head(canCancel?'<button class="ghost" id="cancelJoin">Cancel</button>':'')+'<section class="panel center stack"><h2>Connecting to '+esc(room)+'…</h2><p>Keep the host lobby open on the TV. This may take a few seconds.</p></section></div>';
 if(canCancel)$('#cancelJoin').onclick=()=>{role='join';stopOnline();joinForm()}
}
async function pollPlayer(epoch=onlineEpoch){
 if(role!=='player'||epoch!==onlineEpoch)return;
 try{
  const d=await api('view?room='+room);
  if(epoch!==onlineEpoch||role!=='player')return;
  if(d.state)receive(d.state);
  if(pendingAnswer&&state?.phase==='question'&&Date.now()<state.deadline)await api('message',{room,message:pendingAnswer}).catch(()=>{});
  pollFailures=0
 }catch(e){
  if(epoch!==onlineEpoch)return;
  if(e.status===404){toast('Room ended or not found. Create a new room on the host.');stopOnline();joinForm();return}
  if(++pollFailures===3)toast('Connection interrupted. Reconnecting…')
 }finally{if(role==='player'&&epoch===onlineEpoch)pollTimer=setTimeout(()=>pollPlayer(epoch),mode==='lan'?450:700)}
}

let choiceDraft=new Set();
function receive(s){if(role!=='player'||!s||s.room!==room||!Array.isArray(s.players)||!Number.isFinite(s.rev)||s.rev<=lastRev)return;let oldPhase=state?.phase,oldRound=lastRound,lastPlayer=state?.players?.find(p=>p.id===playerId);s={...s,players:s.players.map(p=>({...p,...unpackName(p.name)}))};state=s;lastRev=s.rev;if(s.round!==lastRound){lastRound=s.round;locked=false;pendingAnswer=null;choiceDraft.clear()}let p=s.players.find(x=>x.id===playerId);if(p)joinAccepted?.();if(p?.answered){locked=true;pendingAnswer=null}if(s.phase!=='question')pendingAnswer=null;if(oldPhase===s.phase&&oldRound===s.round&&lastPlayer?.answered===p?.answered&&s.phase==='question'&&($('#answerForm')||$('#drawPad')||$('#submitChoices'))&&!locked)return;playerRender()}
function choiceControls(s){const multi=allState(s);return (multi?'<p class="multi-instruction">Select all correct answers, then lock them in.</p>':'')+'<div class="options">'+s.options.map((o,i)=>'<button class="choice" data-answer="'+i+'" '+(multi?'aria-pressed="'+choiceDraft.has(i)+'"':'')+'><span class="letter">'+ABC[i]+'</span><span class="answer-label">'+esc(o)+'</span>'+(multi?'<span class="selection-mark" aria-hidden="true">'+(choiceDraft.has(i)?'✓':'○')+'</span>':'')+'</button>').join('')+'</div>'+(multi?'<button type="button" class="primary full" id="submitChoices" '+(!choiceDraft.size?'disabled':'')+'>'+(choiceDraft.size?'Lock in '+choiceDraft.size+' selected →':'Select answers to continue')+'</button>':'')}
function playerRender(){app.dataset.view='controller';let s=state,p=s.players.find(x=>x.id===playerId),html=head('<span class="pill">'+room+'</span>');if(p&&s.phase!=='lobby')html+='<div class="controller-rankbar">'+mascot(p.avatar,'idle','small')+'<div><strong>'+esc(p.name)+'</strong><small>'+avatarInfo(p.avatar).name+'</small></div>'+personalRank(s.players,p,s.phase==='reveal'&&Number.isFinite(p.last))+'</div>';if(p&&isDrawState(s)&&(s.phase==='question'||s.phase==='reveal')){drawingPlayer(s,p,html);return}if(!p){html+='<section class="panel center stack"><h2>Joining…</h2><p>Waiting for your host.</p></section>'}else if(s.phase==='lobby'){html+='<section class="panel center stack">'+mascot(p.avatar,'happy','large')+'<h2>Benvenuto, '+esc(p.name)+'!</h2><p class="avatar-quip">'+avatarInfo(p.avatar).quip+'</p><p>You’re in. Look at the TV and wait for the game to start.</p><div class="status">'+s.players.length+' players connected</div></section>'}else if(s.phase==='question'){html+='<section class="panel stack"><div class="row between"><span class="eyebrow">ROUND '+(s.round+1)+' / '+s.total+'</span><span id="clock" class="stat">'+Math.max(0,Math.ceil((s.deadline-Date.now())/1000))+'</span></div><div class="timerbar"><i id="timebar"></i></div><h2>'+esc(allState(s)?s.question.slice(ALL_PREFIX.length):s.question)+'</h2><p class="muted">⚡ Answer quickly and correctly for up to 1,000 points.</p>'+(locked?'<div class="result center stack">'+mascot(p.avatar,'nervous','medium')+'<h3>Answer locked!</h3><p>Look at the TV for the reveal.</p></div>':s.kind==='choice'?choiceControls(s):'<form id="answerForm"><label for="answer">Your guess</label><input id="answer" maxlength="160" required autocomplete="off" placeholder="Type here…"><button class="primary full" style="margin-top:14px">Lock in answer</button></form>')+'</section>'}else if(s.phase==='reveal'){html+='<section class="panel center stack">'+mascot(p.avatar,rankMood(s.players,p),'large')+'<div class="reaction-quote">'+reactionPhrase(p)+'</div><div class="eyebrow">'+(p.correct?'Correct!':p.answered?'Not quite!':'Time ran out!')+'</div><h2>'+esc(shownAnswer(s))+'</h2><div class="stat">+'+(p.last||0)+' points</div>'+(p.correct?'<div class="status">100 accuracy + '+Math.max(0,(p.last||0)-100)+' speed bonus</div>':'')+'<p>'+esc(s.explanation)+'</p><div class="result">Total score: <strong>'+p.score+'</strong></div><p class="muted">Look at the TV for the next round.</p></section>'}else{let rank=rankOf(s.players,p);html+='<section class="panel center stack">'+mascot(p.avatar,rankMood(s.players,p,true),'large')+'<h2>'+(rank===1?'Campione!':rank<=3?'Sul podio!':'La prossima volta!')+'</h2><p>'+esc(p.name)+'</p><div class="stat">'+(s.players.filter(x=>x.score===p.score).length>1?'T':'')+'#'+rank+'</div><p>'+p.score.toLocaleString()+' points</p><button id="leave">Play again</button></section>'}app.innerHTML='<div class="controller">'+html+'</div>';for(let b of app.querySelectorAll('[data-answer]'))b.onclick=()=>{if(!allState(s)){sendAnswer(+b.dataset.answer);return}if(locked||Date.now()>=s.deadline)return;const i=+b.dataset.answer;if(choiceDraft.has(i))choiceDraft.delete(i);else choiceDraft.add(i);b.setAttribute('aria-pressed',String(choiceDraft.has(i)));const mark=b.querySelector('.selection-mark');if(mark)mark.textContent=choiceDraft.has(i)?'✓':'○';const submit=$('#submitChoices');submit.disabled=!choiceDraft.size;submit.textContent=choiceDraft.size?'Lock in '+choiceDraft.size+' selected →':'Select answers to continue'};if($('#submitChoices'))$('#submitChoices').onclick=()=>{if(choiceDraft.size)sendAnswer('M:'+Array.from(choiceDraft).sort((a,b)=>a-b).map(i=>ABC[i]).join(''))};if($('#answerForm'))$('#answerForm').onsubmit=e=>{e.preventDefault();let v=$('#answer').value.trim();if(v)sendAnswer(v)};if($('#leave'))$('#leave').onclick=()=>{clearTimeout(pollTimer);role='join';stopOnline();joinForm()};tick()}
async function sendAnswer(value){if(locked||state.phase!=='question'||Date.now()>=state.deadline)return;locked=true;let m={type:'answer',id:playerId,round:state.round,value};playerRender();try{pendingAnswer=m;await api('message',{room,message:m});if(mode==='lan')pendingAnswer=null}catch(e){pendingAnswer=null;locked=false;playerRender();toast(e.message||'Answer did not send. Try again.')} }
function photoBlur(remaining){return 52*Math.pow(Math.min(1,Math.max(0,remaining/20000)),1.35)}
function tick(){let active=role==='host'?phase==='question':role==='player'&&state?.phase==='question';if(!active)return;let end=role==='host'?deadline:state.deadline,secs=role==='host'?currentQuestion().seconds:state.seconds,left=Math.max(0,end-Date.now());if(role==='host'&&currentQuestion()?.photoMode==='appearing'&&$('#roundPhoto'))$('#roundPhoto').style.filter='blur('+photoBlur(left)+'px)';if($('#clock'))$('#clock').textContent=Math.ceil(left/1000);if($('#timebar'))$('#timebar').style.width=(100*left/(secs*1000))+'%';if(role==='player'&&isDrawState(state)&&!locked&&drawDraft.length&&left<=1400&&left>0){void sendAnswer(encodeDrawing(drawDraft));return}if(left<=0){if(role==='host'){if(mode==='lan'||Date.now()>=deadline+1600)reveal()}else if(!locked){locked=true;playerRender()}}}
setInterval(tick,200);
(async()=>{await detect();await loadDeck();if(requested)joinForm();else if(mode==='lan'&&!localHost)joinForm();else home();installGlobalDrop()})();

