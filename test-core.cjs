const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,URL,URLSearchParams,structuredClone,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){}},document:{querySelector:()=>null},location:{search:''},setInterval(){},Date,Math});
let script=fs.readFileSync('game.js','utf8').replace(/\(async\(\)=>\{await detect\(\);await loadDeck\(\);[\s\S]*?\}\)\(\);\s*$/,'');
vm.runInContext(script,ctx);
vm.runInContext("hostRender=()=>{};publish=()=>{};role='host';room='TEST23';drawingEnabled=false;",ctx);
const run=s=>vm.runInContext(s,ctx);
const a='a'.repeat(24),b='b'.repeat(24);
run(`handle({type:'join',id:'${a}',name:'Marco'});handle({type:'join',id:'${b}',name:'Giulia'});advance()`);
assert.equal(run('phase'),'question');assert.equal(run('publicState().correct'),null);assert.equal(run('publicState().answer'),'');
run(`handle({type:'answer',id:'${a}',round:0,value:1});handle({type:'answer',id:'${a}',round:0,value:0});handle({type:'answer',id:'${b}',round:0,value:0})`);
assert.equal(run('phase'),'reveal');assert.equal(run('publicState().answer'),'Venice');assert(run(`players['${a}'].score`)>=500);assert.equal(run(`players['${b}'].score`),0);
run('advance();reveal();advance()');assert.equal(run('round'),2);
run(`handle({type:'answer',id:'${a}',round:2,value:'Toscána'});handle({type:'answer',id:'${b}',round:2,value:'Rome'})`);
assert.equal(run('phase'),'reveal');assert.equal(run(`answers['${a}'].correct`),true);assert.equal(run(`answers['${b}'].correct`),false);
run('advance();reveal();advance()');assert.equal(run('phase'),'finished');
const qrContext=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('qr.js','utf8'),qrContext);const QR=qrContext.window.LocalQRCode;const q=new QR(-1,1);q.addData('https://stevenwsharp-ctrl.github.io/Italy-Quest/?room=ABC123');q.make();assert(q.getModuleCount()>20);
console.log('PASS: joins, hidden answers, duplicate prevention, scoring, typed accents, rounds, QR matrix');

// Selecting only specific photos must exclude archived/incomplete rounds
// from scoring, totals, and reveal order without deleting the editor data.
run("deck=structuredClone(defaults);deck[0].enabled=false;deck[2].enabled=false;phase='lobby';round=-1;answers={};advance()");
assert.equal(run('activeDeck().length'),2);
assert.equal(run('publicState().total'),2);
assert.equal(run('publicState().question'),'Which city is home to the Colosseum?');
run('reveal();advance()');
assert.equal(run('publicState().question'),'Which Italian city is closely associated with the modern pizza?');
run('reveal();advance()');assert.equal(run('phase'),'finished');
assert.equal(run('deck.length'),4);
assert.equal(run("normalized({enabled:false,photoName:'Roma.jpg'}).enabled"),false);
assert.equal(run("normalized({photoName:'Roma.jpg'}).photoName"),'Roma.jpg');
assert.equal(run('normalized({}).enabled'),true);
console.log('PASS: round inclusion, saved photo names, legacy quiz defaults');

// Test a desktop file drop on the home screen, automatic navigation,
// and additional batches arriving while the importer is processing.
(async()=>{
 const dummyApp={dataset:{view:'home'}};
 const overlay={classList:{add(){},remove(){}}};
 const toastEl={style:{},textContent:''};
 const handlers={};
 const dropCtx=vm.createContext({console,URL,URLSearchParams,structuredClone,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){}},document:{querySelector(s){return s==='#app'?dummyApp:s==='#dropOverlay'?overlay:s==='#toast'?toastEl:null}},window:{addEventListener:(name,fn)=>{handlers[name]=fn}},location:{search:''},setInterval(){},setTimeout(){return 1},clearTimeout(){},Date,Math});
 vm.runInContext(script,dropCtx);
 vm.runInContext("editor=()=>{role='editor';app.dataset.view='editor'};renderEdits=()=>{};renderGallery=()=>{};saveDeck=async()=>true;photoData=async()=> 'data:image/jpeg;base64,AAAA';deck=[];installGlobalDrop()",dropCtx);
 const evt={dataTransfer:{types:['Files'],files:[{name:'Rome.JPG',type:'image/jpeg'},{name:'Florence.png',type:'image/png'}]},preventDefault(){this.prevented=true},stopPropagation(){}};
 handlers.drop(evt);
 assert.equal(evt.prevented,true);
 assert.equal(dummyApp.dataset.view,'editor');
 await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),2);
 assert.equal(vm.runInContext('activeDeck().length',dropCtx),0);
 assert.equal(vm.runInContext('deck[1].photoName',dropCtx),'Florence.png');
 const queue=vm.runInContext("bulkUpload([{name:'Napoli.jpg',type:'image/jpeg'}]);bulkUpload([{name:'Sicilia.jpg',type:'image/jpeg'}]);",dropCtx);
 await queue;await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),4);
 dummyApp.dataset.view='host';handlers.drop(evt);
 await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),4);
 console.log('PASS: global drop auto-import, queued second batch, gameplay protection');
})().catch(e=>{console.error(e);process.exitCode=1});
// Selecting photos is the lineup itself. Legacy data migration keeps
// photos and answers but removes default sample rounds from a photo quiz.
run("deck=upgradeDeck([...structuredClone(defaults),...Array.from({length:51},(_,i)=>normalized({photo:'data:image/jpeg;base64,AAAA',question:'Photo '+i,enabled:true,aliases:'Italy'}))])");
assert.equal(run('photoEntries().length'),51);
assert.equal(run('activeDeck().length'),0);
run('selectPhoto(deck[4]);selectPhoto(deck[12]);selectPhoto(deck[45])');
assert.equal(run('activeDeck().length'),3);
assert.equal(run('selectedPhotos().length'),3);
assert.equal(run('activeDeck()[0].question'),'Photo 0');
assert.equal(run('activeDeck()[0].photo'),'data:image/jpeg;base64,AAAA');
// Confirm the rendered editor contains exactly the active photo cards.
const editList={innerHTML:'',querySelectorAll(){return []}};
ctx.document.querySelector=s=>s==='#editList'?editList:null;
run('renderGallery=()=>{};renderEdits()');
assert.equal((editList.innerHTML.match(/data-i="/g)||[]).length,3);
assert(editList.innerHTML.includes('Round 1'));
assert(editList.innerHTML.includes('Photo 0'));
assert(!editList.innerHTML.includes('Colosseum'));
run("deck[4].aliases='Roma';selectPhoto(deck[4]);renderEdits()");
assert.equal((editList.innerHTML.match(/data-i="/g)||[]).length,2);
run('selectPhoto(deck[4]);renderEdits()');
assert.equal(run('activeDeck()[0].aliases'),'Roma');
assert.equal((editList.innerHTML.match(/data-i="/g)||[]).length,3);
run('moveRound(4,1)');
assert.equal(run('activeDeck()[0].question'),'Photo 8');
assert.equal(run('removePhotoRounds(selectedPhotos())'),3);
assert.equal(run('photoEntries().length'),48);
assert.equal(run('activeDeck().length'),0);
assert.equal(run('removePhotoRounds(photoEntries().map(x=>x.q))'),48);
assert.equal(run('deck.length'),4);
assert.equal(run('activeDeck().length'),0);
console.log('PASS: 51-photo migration, exactly 3 question cards, first photo display, retained settings, ordering, deletion');

// Drawing challenge is separate from the editable photo lineup, and uses
// the existing max-160-character answer protocol for both network modes.
run("deck=[structuredClone(defaults)[0],newRound('draw-italy')];drawingEnabled=true;phase='lobby';round=-1;answers={};players={};drawStage='';drawingScored=false");
run(`handle({type:'join',id:'${a}',name:'Marco'});handle({type:'join',id:'${b}',name:'Giulia'});advance();reveal();advance()`);
assert.equal(run('isDrawing()'),true);
assert.equal(run('publicState().total'),2);
assert.equal(run('publicState().question'),run('DRAW_PROMPT'));
assert.equal(run('publicState().kind'),'text');
assert.equal(run('publicState().answer'),'');
assert.equal(run('drawingAccuracy(REFERENCE)'),100);
assert(run('drawingAccuracy([[[0,0],[1,1]]])')<65);
const good=run('encodeDrawing(REFERENCE)'),bad=run('encodeDrawing([[[0,0],[1,1],[1,0],[0,0]]])');
assert(good.length<=160);
assert(run('drawingAccuracy(decodeDrawing(encodeDrawing(REFERENCE)))')>80);
assert.equal(run("decodeDrawing('D:bad!')"),null);
run(`handle({type:'answer',id:'${a}',round:1,value:'${good}'});handle({type:'answer',id:'${a}',round:1,value:'${bad}'});handle({type:'answer',id:'${b}',round:1,value:'${bad}'})`);
assert.equal(run('drawStage'),'gallery');
assert.equal(run('drawGallery.length'),2);
assert.equal(run(`players['${a}'].score`),0);
assert.equal(run('publicState().players[0].last'),undefined);
run('judgeDrawing()');assert.equal(run('drawStage'),'gallery');
run('drawIndex=1;judgeDrawing()');
assert.equal(run('drawStage'),'judged');
assert.equal(run('drawGallery[0].name'),'Marco');
assert(run(`players['${a}'].score>players['${b}'].score`));
const score=run(`players['${a}'].score`);run('judgeDrawing()');assert.equal(run(`players['${a}'].score`),score);
assert(run('publicState().answer').includes('Marco'));
assert(!JSON.stringify(run('publicState()')).includes(good));
console.log('PASS: separate sketch round, compact network payload, hidden scores, one-by-one reveal gate, accuracy and bonus points');

assert.equal(run('speedPoints(true,25000,25000)'),1000);
assert.equal(run('speedPoints(true,20000,25000)'),820);
assert.equal(run('speedPoints(true,12500,25000)'),550);
assert.equal(run('speedPoints(true,0,25000)'),100);
assert.equal(run('speedPoints(true,-250,25000)'),100);
assert.equal(run('speedPoints(false,25000,25000)'),0);
// A fast correct answer outranks a slow correct answer using server receipt time.
run("deck=structuredClone(defaults).slice(0,1);drawingEnabled=false;phase='lobby';round=-1;answers={};players={};mode='internet'");
run(`handle({type:'join',id:'${a}',name:'Fast'});handle({type:'join',id:'${b}',name:'Slow'});advance();handle({type:'answer',id:'${a}',round:0,value:1,receivedAt:deadline-20000});handle({type:'answer',id:'${b}',round:0,value:1,receivedAt:deadline-5000})`);
assert.equal(run(`answers['${a}'].points`),820);
assert.equal(run(`answers['${b}'].points`),280);
assert.equal(run('fastestCorrect().name'),'Fast');
assert.equal(run('fastestCorrect().elapsedMs'),5000);
console.log('PASS: 90% speed-dependent correct-answer scoring, fastest-correct ranking and server receipt time');

// Character metadata survives the room server's existing nickname field and
// cannot introduce markup. Rankings use competition ranking with shared ties.
assert.equal(run('AVATARS.length'),58);
assert.equal(run('EXTRA_AVATARS.length'),50);
assert.equal(run('new Set(AVATARS.map(a=>a.id)).size'),58);
assert.equal(run('new Set(EXTRA_AVATARS.map(a=>a.art)).size'),50);
assert.equal(run("AVATARS.every(a=>unpackName(packName('Marco',a.id)).avatar===a.id)"),true);
assert.equal(run("AVATARS.every(a=>packName('123456789012345678901234567890',a.id).length===24)"),true);
assert.equal(run("filteredAvatars('Landmarks').length"),10);
assert.equal(run("filteredAvatars('Kitchen').length"),18);
assert.equal(run("filteredAvatars('All','Vespa')[0].id"),'vespa');
assert.equal(run("filteredAvatars('Nature','polpo')[0].id"),'octopus');
assert.equal(run("filteredAvatars('Landmarks','no result').length"),0);
assert.equal(run("EXTRA_AVATARS.every(a=>mascot(a.id,'happy','large').includes('mascot-art')&&mascot(a.id,'sad','large').includes('mascot-sad'))"),true);
assert(run("avatarWorkshop().includes('58 to discover')"));
for(const id of ['pizza','espresso','gelato','lemon','tomato','olive','ravioli','cannoli']){
 assert.equal(run(`unpackName(packName('Marco','${id}')).avatar`),id);
 assert.equal(run(`unpackName(packName('Marco','${id}')).name`),'Marco');
 assert.equal(run(`packName('123456789012345678901234567890','${id}').length`),24);
 assert(run(`mascot('${id}','happy','large')`).includes('mascot-'+id));
}
assert.equal(run("unpackName('Legacy').name"),'Legacy');
assert.equal(run("unpackName('Legacy').avatar"),'pizza');
assert.equal(run("rankOf([{score:1000},{score:1000},{score:500}],{score:1000})"),1);
assert.equal(run("rankOf([{score:1000},{score:1000},{score:500}],{score:500})"),3);
assert.equal(run("rankShift([{score:800,last:800},{score:600,last:0}],{score:800,last:800})"),1);
assert.equal(run("rankShift([{score:800,last:800},{score:600,last:0}],{score:600,last:0})"),-1);
assert.equal(run("rankMood([{score:20},{score:10}],{score:10,correct:false})"),'sad');
assert.equal(run("rankMood([{score:20},{score:10}],{score:20,correct:true},true)"),'champion');
console.log('PASS: 58 characters, legacy nicknames, secure bounded wire format, ties, rank movement and reactions');

// All round types share a single order; migration adds the requested three
// drawing challenges without losing selected photographs or question settings.
run("deck=migrateLineup([normalized({question:'Photo 1',photo:'data:image/jpeg;base64,AAAA',enabled:true,selectionMode:true,options:['A','B','C','D']}),normalized({question:'Photo 2',photo:'data:image/jpeg;base64,BBBB',enabled:true,selectionMode:true,options:['A','B','C','D']})])");
assert.equal(run('gameTotal()'),5);assert.equal(run('activeDeck().filter(drawingType).length'),3);
assert.equal(run('migrateLineup(deck).length'),5);
run("moveTo(2,1)");assert.equal(run('activeDeck()[1].drawType'),'italy');assert.equal(run('activeDeck()[2].question'),'Photo 2');
run("setPhotoMode(deck[0],'appearing')");
assert.equal(run('deck[0].seconds'),20);assert.equal(run('deck[0].kind'),'choice');assert.equal(run('valid(deck[0])'),true);
assert.equal(run('pixelPlan(20000).clear.length'),0);assert.equal(run('pixelPlan(0).clear.length'),96);assert(run('pixelPlan(10000).clear.length')>0&&run('pixelPlan(10000).clear.length')<96);assert.equal(run('pixelPlan(10000,7).clear.join()'),run('pixelPlan(10000,7).clear.join()'));assert.notEqual(run('pixelPlan(10000,7).clear.join()'),run('pixelPlan(10000,8).clear.join()'));
assert.equal(run("valid(newRound('appearing'))"),false);
assert.equal(run("drawingAccuracy(DAVID_REFERENCE,'david')"),100);
const colorGood=run("(()=>{let strokes=[[[.1,.3],[.3,.3],[.3,.7],[.1,.7]],[[.3,.3],[.5,.3],[.5,.7],[.3,.7]],[[.5,.3],[.7,.3],[.7,.7],[.5,.7]]];strokes.forEach((s,i)=>s.color=i+1);return encodeDrawing(strokes)})()");
assert(colorGood.startsWith('C:'));assert(colorGood.length<=160);
assert.equal(run(`decodeDrawing('${colorGood}')[1].color`),2);
assert(run(`drawingAccuracy(decodeDrawing('${colorGood}'),'flag')`)>run(`(()=>{const s=decodeDrawing('${colorGood}');s.forEach(l=>l.color=4);return drawingAccuracy(s,'flag')})()`));
run("phase='lobby';round=-1;answers={};drawStage='';advance();reveal();advance()");
assert.equal(run('isDrawing()'),true);assert.equal(run('publicState().round'),1);assert.equal(run('publicState().total'),5);
run('reveal();judgeDrawing();advance()');assert.equal(run('isDrawing()'),false);assert.equal(run('publicState().question'),'Photo 2');
run('reveal();advance()');assert.equal(run('currentQuestion().drawType'),'flag');assert.equal(run('drawingScored'),false);
run('reveal();judgeDrawing();advance()');assert.equal(run('currentQuestion().drawType'),'david');assert.equal(run('drawingScored'),false);
run('reveal();judgeDrawing();advance()');assert.equal(run('phase'),'finished');
console.log('PASS: mixed interleaved round order, persistent 3 challenges, appearing photo timer, colored flag payload and per-drawing reset');

// Existing save format remains compatible, and new choices survive normalization.
assert.equal(run("correctChoices(normalized(defaults[0])).join('')"),'1');
run("deck=[normalized({...defaults[0],reveal:'',correctChoices:[0,2],choiceMode:'all'})];round=-1;phase='lobby';answers={};advance()");
assert.equal(run("publicState().question.startsWith(ALL_PREFIX)"),true);
assert.equal(run("publicState().correct"),null);
assert.equal(run("publicState().answer"),'');
assert.equal(run("publicState().options.length"),4);
assert.equal(run("scoreChoice(deck[0],'M:AC')"),true);
assert.equal(run("scoreChoice(deck[0],'M:A')"),false);
assert.equal(run("scoreChoice(deck[0],'M:ABC')"),false);
assert.equal(run("scoreChoice(deck[0],0)"),null);
assert.equal(run("scoreChoice(deck[0],'M:AA')"),null);
assert.equal(run("choiceResult(deck[0],'M:A').units"),1);
assert.equal(run("choiceResult(deck[0],'M:ABC').units"),1);
assert.equal(run("choiceResult(deck[0],'M:ABCD').units"),0);
assert.equal(run("choiceResult(deck[0],'M:AC').units"),2);
assert(run("choiceControls(publicState()).includes('submitChoices')"));
run(`handle({type:'answer',id:'${a}',round:0,value:'M:AC'});handle({type:'answer',id:'${b}',round:0,value:'M:A'})`);
assert.equal(run("phase"),'reveal');
assert.equal(run("shownAnswer(publicState())"),'Rome · Florence');
assert.equal(run(`answers['${a}'].correct`),true);
assert(run(`answers['${b}'].points`)>0);
assert(run(`answers['${a}'].points`)>1000);
assert.equal(run(`answers['${b}'].units`),1);
run("deck[0].choiceMode='any';round=-1;phase='lobby';advance()");
assert.equal(run("allState(publicState())"),false);
run(`handle({type:'answer',id:'${a}',round:0,value:0});handle({type:'answer',id:'${b}',round:0,value:2})`);
assert.equal(run("phase"),'reveal');
assert.equal(run(`answers['${a}'].correct&&answers['${b}'].correct`),true);
run("toggleCorrect(deck[0],0,false);toggleCorrect(deck[0],2,false)");
assert.equal(run("!!valid(deck[0])"),false);
assert.equal(run("correctChoices(normalized(deck[0])).length"),0);
run("toggleCorrect(deck[0],1,true);toggleCorrect(deck[0],3,true);renderEdits()");
assert(editList.innerHTML.includes('type="checkbox" data-field="correct" value="1" checked'));
assert(editList.innerHTML.includes('type="checkbox" data-field="correct" value="3" checked'));
assert(editList.innerHTML.includes('Any one correct answer earns points'));
assert.equal(run("correctChoices(normalized(JSON.parse(JSON.stringify(deck[0])))).join('')"),'13');
console.log('PASS: multiple answer checkboxes, legacy compatibility, exact-match and any-answer rules, hidden correct answers, scoring, and persistence');

// Appearing Photo is an independent reveal mode, not an answer type.
run("deck=[normalized({question:'Name the location',photo:'data:image/jpeg;base64,AAAA',kind:'text',photoMode:'appearing',aliases:'Florence | Firenze',seconds:45,lineupVersion:4})];renderEdits()");
assert.equal(run("deck[0].kind"),'text');
assert.equal(run("deck[0].seconds"),20);
assert.equal(run("!!valid(deck[0])"),true);
assert(editList.innerHTML.includes('<select data-field="kind" aria-label="Answer type">'));
assert(editList.innerHTML.includes('<option value="text" selected>Type the answer'));
assert(editList.innerHTML.includes('Accepted answers'));
run("setPhotoMode(deck[0],'instant');setPhotoMode(deck[0],'appearing')");
assert.equal(run("deck[0].kind"),'text');
assert.equal(run("normalized(JSON.parse(JSON.stringify(deck[0]))).kind"),'text');
run("round=-1;phase='lobby';answers={};advance()");
assert.equal(run("publicState().question"),'Appearing Photo · Name the location');
assert.equal(run("publicState().kind"),'text');
assert.equal(run("publicState().options.length"),0);
assert.equal(run("publicState().answer"),'');
assert.equal(run("publicState().seconds"),20);
run(`handle({type:'answer',id:'${a}',round:0,value:'FIRÉNZE'});handle({type:'answer',id:'${b}',round:0,value:'Rome'})`);
assert.equal(run("phase"),'reveal');
assert.equal(run(`answers['${a}'].correct`),true);
assert(run(`answers['${a}'].points`)>100);
assert.equal(run(`answers['${b}'].points`),0);
console.log('PASS: appearing photo typed answers, editor selector, persistence, hidden answers, aliases and speed scoring');

// The gallery and workshop must allow more than 20 active entries.
run("saveDeck=async()=>true;deck=Array.from({length:51},(_,i)=>normalized({question:'Photo '+i,photo:'data:image/jpeg;base64,AAAA',kind:'text',aliases:'Roma',enabled:false,selectionMode:true,lineupVersion:4}));deck.forEach(selectPhoto)");
assert.equal(run('activeDeck().length'),51);
assert.equal(run('addRound("draw-italy",20)'),true);
assert.equal(run('activeDeck().length'),52);
assert.equal(run('activeDeck()[21].drawType'),'italy');
run("moveTo(21,51);renderEdits()");
assert.equal(run('activeDeck()[51].drawType'),'italy');
assert.equal((editList.innerHTML.match(/data-i="/g)||[]).length,52);
assert(editList.innerHTML.includes('Round 52'));
run("deck=Array.from({length:LIBRARY_LIMIT},()=>normalized({...defaults[0],lineupVersion:4}));round=-1;phase='lobby';answers={};advance()");
assert.equal(run('publicState().total'),150);
for(let i=0;i<150;i++){
 assert.equal(run('round'),i);assert.equal(run('phase'),'question');
 run('reveal();advance()');
}
assert.equal(run('phase'),'finished');
assert.equal(run('publicState().total'),150);
console.log('PASS: 51 photo selections, insertion and rearrangement beyond round 20, full 150-round game progression');

// The true fill bucket paints a connected region, retaining all color changes.
run("resetFlag();flagPaintLine(flagBoard,[7,0],[7,13],2);flagPaintLine(flagBoard,[14,0],[14,13],3);flagFlood(flagBoard,0,0,1);flagFlood(flagBoard,8,0,2);flagFlood(flagBoard,15,0,3)");
assert.equal(run("flagBoard[0]"),1);
assert.equal(run("flagBoard[8]"),2);
assert.equal(run("flagBoard[20]"),3);
assert.equal(run("flagCellsAccuracy(flagBoard)"),100);
assert.equal(run("encodeFlag(flagBoard).length"),149);
assert.equal(run("decodeDrawing(encodeFlag(flagBoard)).flagCells.join()"),run("flagBoard.join()"));
assert.equal(run("drawingAccuracy(decodeDrawing(encodeFlag(flagBoard)),'flag')"),100);
assert(run("sketchSVG(decodeDrawing(encodeFlag(flagBoard))).includes('#009246')"));
assert(run("sketchSVG(decodeDrawing(encodeFlag(flagBoard))).includes('#ffffff')"));
assert(run("sketchSVG(decodeDrawing(encodeFlag(flagBoard))).includes('#ce2b37')"));
run("saveFlagUndo();flagFlood(flagBoard,0,0,4);flagBoard=flagUndo.pop()");
assert.equal(run("flagBoard[0]"),1);
assert(run("referenceArt('david').includes('assets/david-reference.jpg')"));
assert(run("referenceArt('david').includes('CC BY 3.0')"));
assert(run("DAVID_CONTOURS[0].length")>100);
assert.equal(run("drawingAccuracy(DAVID_REFERENCE,'david')"),100);
console.log('PASS: switchable colors, connected flood fill, full flag wire round-trip, randomized image tiles and detailed David reference');

// The flag drawing challenge must not reveal the answer in the header,
// browser tab or adjacent paint swatches.
assert.equal(run("flagChallenge('flag','question')"),true);
assert.equal(run("flagChallenge('flag','reveal')"),true);
assert.equal(run("flagChallenge('flag','finished')"),false);
assert.equal(run("flagChallenge('david','question')"),false);
assert(!run("brand(true)").includes('class="flag"'));
assert(run("brand(false)").includes('class="flag"'));
assert(!run("head('',true)").includes('Italian flag'));
assert(run("head()").includes('Italian flag'));
assert.equal(run("FLAG_PALETTE_ORDER.slice().sort().join()"),'1,2,3,4,5,6');
assert(!run("FLAG_PALETTE_ORDER.join()").includes('1,2,3'));
assert.equal(run("resetFlag();drawColor"),6);
const fakeIcon={href:'original-flag',getAttribute(){return this.href},setAttribute(k,val){this.href=val}};
const oldQuery=ctx.document.querySelector;
ctx.document.querySelector=s=>s==='link[rel="icon"]'?fakeIcon:null;
run("head('',true)");assert.notEqual(fakeIcon.href,'original-flag');
run("head('',true)");assert.notEqual(fakeIcon.href,'original-flag');
run("head()");assert.equal(fakeIcon.href,'original-flag');
ctx.document.querySelector=oldQuery;
console.log('PASS: flag privacy and normal branding restoration');

// Practice is a transient prefix; never mutates the selected quiz or scores.
run("deck=[normalized({...defaults[0],lineupVersion:4})];practiceDeck=makePracticeDeck(()=> 'data:image/jpeg;base64,AAAA',()=>({photo:'data:image/jpeg;base64,AAAA',markers:[{label:'A',x:.25,y:.5,aspect:1.5}]}));round=-1;phase='lobby';players={};answers={};");
assert.equal(run('practiceDeck.length'),13);
assert.equal(run('practiceDeck.every(valid)'),true);
assert.equal(run('practiceDeck.filter(q=>q.photoMode==="appearing").length'),2);
assert.equal(run('practiceDeck.filter(q=>q.kind==="location").length'),1);
assert.equal(run('activeDeck().length'),1);
assert.equal(run('gameTotal()'),14);
assert.equal(run('practiceDeck.some(q=>MAIN_DRAW_TYPES.includes(q.drawType))'),false);
run(`handle({type:'join',id:'${a}',name:'Marco'});advance();handle({type:'answer',id:'${a}',round:0,value:correctChoices(currentQuestion())[0]})`);
assert.equal(run('phase'),'reveal');assert.equal(run(`players['${a}'].score`),0);
assert.equal(run('publicState().practice'),true);assert.equal(run('publicState().practiceCount'),13);
run('round=8;phase="question";answers={};deadline=Date.now()+25000');
assert.equal(run('publicState().kind'),'location');assert.equal(run('publicState().answer'),'');assert.equal(run('publicState().pin'),undefined);
assert.equal(run('decodePin("P:1001,10")'),null);
assert.equal(run('decodePin("P:1,-1")'),null);
assert.equal(run('encodePin({x:.125,y:.999})'),'P:125,999');
assert.equal(run('pinScore(currentQuestion(),{x:.25,y:.5},25000).points'),1000);
assert.equal(run('pinScore(currentQuestion(),{x:.95,y:.95},25000).points'),0);
run(`handle({type:'answer',id:'${a}',round:8,value:'P:250,500'})`);
assert.equal(run('phase'),'reveal');assert.equal(run(`players['${a}'].score`),0);
run('round=12;advance()');
assert.equal(run('hostRoundLabel()'),'Round 1 / 1');assert.equal(run('publicState().practice'),false);
run(`handle({type:'answer',id:'${a}',round:13,value:1})`);
assert(run(`players['${a}'].score`)>0);
assert.equal(run("newRound('location').kind"),'location');
assert.equal(run("valid(newRound('location'))"),false);
assert.equal(run("normalizePin({x:2,y:0})"),null);
assert(run("insertControl(0).includes('Spot the Location')"));
assert(run("pinZone({pin:{x:.5,y:.5,aspect:2},pinRadius:.1}).includes('width:10%;height:20%')"));
run('practiceDeck=[];phase="finished"');
console.log('PASS: randomized 13-round practice, zero score carryover, real round numbering, pin validation, distance and speed scores');
assert.equal(run("(()=>{const old={...defaults[0]};setPhotoMode(old,'location');return old.pinRadius})()"),.10);
console.log('PASS: existing saved photo rounds receive a default target radius when converted');

run(`practiceDeck=[];deck=[normalized({kind:'gif',photo:'data:image/png;base64,AAAA',question:'React!',seconds:90})];players={};round=-1;phase='lobby';handle({type:'join',id:'${a}',name:'Marco'});handle({type:'join',id:'${b}',name:'Giulia'});advance()`);
assert.equal(run("gifStage"),'submit');
assert.equal(run("publicState().kind"),'gif');
assert.equal(run("publicState().gifEntries.length"),0);
assert.equal(run("gifURL('https://giphy.com/gifs/funny-cat-AbCd123')"),'https://media.giphy.com/media/AbCd123/giphy.gif');
assert.equal(run("gifURL('https://evil.test/tracker.gif')"),'');
run(`handle({type:'answer',id:'${a}',round:0,value:'https://media.giphy.com/media/AbCd123/giphy.gif'})`);
assert.equal(run("publicState().gifEntries.length"),0);
run(`handle({type:'answer',id:'${b}',round:0,value:'https://media.giphy.com/media/ZzYy123/giphy.gif'})`);
assert.equal(run("gifStage"),'gallery');assert.equal(run("publicState().gifEntries.length"),2);
run(`startGifVoting();handle({type:'vote',id:'${a}',round:0,value:'${a}'})`);
assert.equal(run("Object.keys(gifVotes).length"),0);
run(`handle({type:'vote',id:'${a}',round:0,value:'${b}'});handle({type:'vote',id:'${a}',round:0,value:'${b}'});handle({type:'vote',id:'${b}',round:0,value:'${a}'})`);
assert.equal(run("gifStage"),'results');assert.equal(run(`players['${a}'].score`),1);assert.equal(run(`players['${b}'].score`),1);
run('finishGifVoting()');assert.equal(run(`players['${a}'].score`),1);
assert.equal(run("newRound('gif').kind"),'gif');assert.equal(run("valid(newRound('gif'))"),false);
assert(run("insertControl(0).includes('GIF Reaction')"));
console.log('PASS: GIF round editor, private submission, reveal, vote eligibility, duplicate prevention, tie scoring and idempotent results');

// Independent local preview: use the original synchronous public-state path.
// Reuse actual game logic with DOM rendering stubbed; any API request fails.
const soloContext=vm.createContext({console,URL,URLSearchParams,structuredClone,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){}},document:{querySelector:()=>null},location:{search:''},setInterval(){},clearTimeout(){},Date,Math});
vm.runInContext(script,soloContext);
const sr=s=>vm.runInContext(s,soloContext);
sr("hostRender=()=>{};playerRender=()=>{};api=()=>{throw Error('Solo mode must never contact room server')};editor=()=>{};setup=()=>{};soloSetup=()=>{}");
sr("deck=[normalized({...defaults[0],photo:'data:image/jpeg;base64,AAAA'}),normalized({kind:'text',question:'Name the capital',aliases:'Rome | Roma',seconds:30}),newRound('draw-italy'),newRound('draw-flag'),normalized({kind:'location',question:'Tap the target',photo:'data:image/jpeg;base64,AAAA',pin:{x:.5,y:.5,aspect:1},seconds:30,pinRadius:.1}),normalized({kind:'gif',question:'React!',photo:'data:image/jpeg;base64,AAAA',seconds:90}),normalized({...defaults[1],enabled:false})];");
const original=sr('JSON.stringify(deck)');
assert(sr("startSoloTest(activeDeck(),'editor')"));assert.equal(sr("gameTotal()"),6);assert.equal(sr("role"),'player');assert.equal(sr("room"),'SOLO');assert.equal(sr("state.phase"),'question');assert.equal(sr("state.round"),0);
sr("sendAnswer(correctChoices(currentQuestion())[0])");assert.equal(sr("state.phase"),'reveal');assert(sr("players[playerId].score")>0);
sr("soloJump(0)");assert.equal(sr("state.phase"),'question');assert.equal(sr("players[playerId].score"),0);sr("sendAnswer(correctChoices(currentQuestion())[0])");
sr("advance();sendAnswer('Roma')");assert.equal(sr("state.phase"),'reveal');assert.equal(sr("answers[playerId].correct"),true);
sr("advance();sendAnswer(encodeDrawing(REFERENCE))");assert.equal(sr("drawStage"),'gallery');sr("judgeDrawing()");assert.equal(sr("drawStage"),'judged');assert(sr("answers[playerId].points")>0);
sr("advance();{const board=new Uint8Array(FLAG_SIZE);for(let y=0;y<FLAG_H;y++)for(let x=0;x<FLAG_W;x++)board[y*FLAG_W+x]=x<7?1:x<14?2:3;sendAnswer(encodeFlag(board))}");assert.equal(sr("drawStage"),'gallery');sr("judgeDrawing()");assert(sr("answers[playerId].points")>0);
sr("advance();sendAnswer('P:500,500')");assert.equal(sr("state.phase"),'reveal');assert.equal(sr("answers[playerId].correct"),true);assert(sr("state.image.startsWith('data:image/')"));
sr("advance();sendAnswer('demo:surprised')");assert.equal(sr("gifStage"),'gallery');assert.equal(sr("gifEntries.length"),3);sr("startGifVoting()");assert.equal(sr("gifStage"),'vote');assert.equal(sr("locked"),false);
sr("sendAnswer(gifEntries.find(e=>e.demo).id,'vote')");assert.equal(sr("gifStage"),'results');assert.equal(sr("answers[playerId].points"),2);
sr("advance()");assert.equal(sr("phase"),'finished');assert.equal(sr("Object.keys(soloTest.results).length"),6);
assert.equal(sr('JSON.stringify(deck)'),original);sr("exitSolo()");assert.equal(sr("soloTest"),null);assert.equal(sr("gifURL('demo:surprised')"),'');
assert.equal(sr('JSON.stringify(deck)'),original);
assert(sr("startSoloTest([deck[1]],'editor')"));assert.equal(sr("gameTotal()"),1);sr("deadline=Date.now()-1;state.deadline=deadline;tick()");assert.equal(sr("phase"),'reveal');assert.equal(sr("players[playerId].score"),0);sr("exitSolo()");
console.log('PASS: complete local solo quiz, every question type, timed reveal, demo voting, score reset on retry, single-round testing and zero multiplayer requests or saved-deck changes');


// Search picker and provider URL validation (no real API key needed).
assert.equal(sr("quickReactionResults('denzel').length"),4);
assert(sr("quickReactionResults('cat').length")>=3);
assert(sr("quickReactionResults('funny reaction').length")>10);
assert.equal(sr("quickReactionResults('unmatchedrandomword').length"),0);
assert.equal(sr("cleanGiphyKey('bad key')"),'');
assert(sr("gifPickerMarkup({}).includes('Quick Picks')"));
assert(sr("gifPickerMarkup({gifSearchKey:'TestWebKey12345'}).includes('data-gif-mode=\"giphy\"')"));
const rendition='https://media3.giphy.com/media/v1.Y2lkPTc5MGI3NjExYWJj/AbCd123/200.gif?cid=abc&rid=200.gif&ct=g';
assert.equal(sr(`gifURL('${rendition}')`),rendition);
assert.equal(sr(`giphyResult({title:'test',images:{fixed_width:{url:'${rendition}',width:'200',height:'150'},downsized:{url:'${rendition}'}}}).url`),rendition);
assert.equal(sr("gifURL('https://evil.example/giphy.gif')"),'');
console.log('PASS: keyboard-style picker, Denzel and category search, optional GIPHY provider key, exact rendition URLs and URL validation');

// Deep library search: preserve search phrases, request the full page, and
// provide a real complete-library website fallback when no host key exists.
const deepURL=new URL(sr("giphySearchParams('TestWebKey12345','Denzel Training Day side eye',96)"));
assert.equal(deepURL.pathname,'/v1/gifs/search');
assert.equal(deepURL.searchParams.get('q'),'Denzel Training Day side eye');
assert.equal(deepURL.searchParams.get('limit'),'48');
assert.equal(deepURL.searchParams.get('offset'),'96');
assert.equal(new URL(sr("giphySearchParams('TestWebKey12345','',0,1)")).pathname,'/v1/gifs/trending');
assert.equal(new URL(sr("giphySearchParams('TestWebKey12345','obscure',6000,99)")).searchParams.get('offset'),'4999');
assert.equal(sr("giphyWebsite('Denzel Training Day side eye')"),'https://giphy.com/search/Denzel-Training-Day-side-eye');
assert(sr("gifPickerMarkup({}).includes('data-gif-mode=\"web\" aria-pressed=\"true\"')"));
assert(sr("gifPickerMarkup({gifSearchKey:'TestWebKey12345'}).includes('All GIFs')"));
assert.equal(sr("extractGifLink('Check this out! https://giphy.com/gifs/funny-cat-AbCd123')"),'https://media.giphy.com/media/AbCd123/giphy.gif');
assert.equal(sr("extractGifLink('https://giphy.com/search/denzel')"),'');
console.log('PASS: full-library website fallback, clipboard link import, larger search pages and deep phrase query parameters');
