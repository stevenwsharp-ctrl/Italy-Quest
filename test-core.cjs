const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,URLSearchParams,structuredClone,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){}},document:{querySelector:()=>null},location:{search:''},setInterval(){},Date,Math});
let script=fs.readFileSync('game.js','utf8').replace(/\(async\(\)=>\{await detect\(\);await loadDeck\(\);[\s\S]*?\}\)\(\);\s*$/,'');
vm.runInContext(script,ctx);
vm.runInContext("hostRender=()=>{};publish=()=>{};role='host';room='TEST23';",ctx);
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
 const dropCtx=vm.createContext({console,URLSearchParams,structuredClone,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){}},document:{querySelector(s){return s==='#app'?dummyApp:s==='#dropOverlay'?overlay:s==='#toast'?toastEl:null}},window:{addEventListener:(name,fn)=>{handlers[name]=fn}},location:{search:''},setInterval(){},setTimeout(){return 1},clearTimeout(){},Date,Math});
 vm.runInContext(script,dropCtx);
 vm.runInContext("editor=()=>{role='editor';app.dataset.view='editor'};renderEdits=()=>{};renderGallery=()=>{};saveDeck=async()=>true;photoData=async()=> 'data:image/jpeg;base64,AAAA';deck=[];installGlobalDrop()",dropCtx);
 const evt={dataTransfer:{types:['Files'],files:[{name:'Rome.JPG',type:'image/jpeg'},{name:'Florence.png',type:'image/png'}]},preventDefault(){this.prevented=true},stopPropagation(){}};
 handlers.drop(evt);
 assert.equal(evt.prevented,true);
 assert.equal(dummyApp.dataset.view,'editor');
 await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),2);
 assert.equal(vm.runInContext('deck[1].photoName',dropCtx),'Florence.png');
 const queue=vm.runInContext("bulkUpload([{name:'Napoli.jpg',type:'image/jpeg'}]);bulkUpload([{name:'Sicilia.jpg',type:'image/jpeg'}]);",dropCtx);
 await queue;await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),4);
 dummyApp.dataset.view='host';handlers.drop(evt);
 await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('deck.length',dropCtx),4);
 console.log('PASS: global drop auto-import, queued second batch, gameplay protection');
})().catch(e=>{console.error(e);process.exitCode=1});
// Gallery selection is distinct from inclusion and stays attached to round
// objects across reorder. Deleting all photos must preserve text-only rounds.
run("deck=[normalized({photo:'data:image/jpeg;base64,AAAA',question:'Rome',enabled:true}),normalized({photo:'data:image/jpeg;base64,BBBB',question:'Venice',enabled:false}),normalized({question:'Text round',kind:'text',aliases:'Italy'})];selectPhoto(deck[0]);selectPhoto(deck[1])");
assert.equal(run('selectedPhotoRounds.size'),2);assert.equal(run('activeDeck().length'),2);
run('selectPhoto(deck[1]);[deck[0],deck[1]]=[deck[1],deck[0]]');
assert.equal(run('selectedPhotoRounds.has(deck[1])'),true);
assert.equal(run('removePhotoRounds([...selectedPhotoRounds])'),1);
assert.equal(run('deck.length'),2);assert.equal(run('deck[0].question'),'Venice');
assert.equal(run('removePhotoRounds(photoEntries().map(x=>x.q))'),1);
assert.equal(run('deck.length'),1);assert.equal(run('deck[0].question'),'Text round');
assert.equal(run('selectedPhotoRounds.size'),0);
console.log('PASS: multi-photo selection, reorder, selected deletion, delete-all preserves text rounds');
