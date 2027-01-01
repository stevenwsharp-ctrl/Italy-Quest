// Dedicated HTTPS multiplayer integration. For the real Worker, set
// ROOM_WORKER=/path/to/worker/index.js (Node 22+ and its sibling drizzle schema).
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const game=fs.readFileSync('game.js','utf8').replace(/setInterval\(tick,200\);[\s\S]*$/,'');
const rooms=new Map();
function mock(req){
 const u=new URL(req.url),p=u.pathname.split('/').pop(),data=req.body?req.json():Promise.resolve({});
 return data.then(d=>{
  const code=d.room||u.searchParams.get('room'),r=rooms.get(code),reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
  if(p==='create'){rooms.set(code,{key:d.secret,state:null,queue:[],dedupe:new Set()});return reply({ok:true})}
  if(!r)return reply({error:'Room missing'},404);
  if(p==='state'){if(d.secret!==r.key)return reply({},403);r.state=d.state;return reply({ok:true})}
  if(p==='view')return reply({state:r.state});
  if(p==='host'){if(req.headers.get('X-Host-Secret')!==r.key)return reply({},403);return reply({messages:r.queue.filter(m=>m.seq>Number(u.searchParams.get('after'))),cursor:r.queue.length})}
  if(p==='message'){const m=d.message,k=m.type+':'+m.id+':'+(m.round??'');if(m.type==='answer'&&(typeof m.value==='string'&&m.value.length>(r.state?.kind==='gif'?1000:160)||r.state?.phase!=='question'||r.state.round!==m.round))return reply({error:'Invalid answer'},400);if(!r.dedupe.has(k)){r.dedupe.add(k);r.queue.push({...m,receivedAt:Date.now(),seq:r.queue.length+1})}return reply({ok:true})}
  if(p==='end'){rooms.delete(code);return reply({ok:true})}
  return reply({},404)
 })
}
async function getFetch(){
 if(!process.env.ROOM_WORKER)return (url,opts)=>mock(new Request(url,opts));
 const worker=(await import(require('node:url').pathToFileURL(process.env.ROOM_WORKER))).default;
 const db=new (require('node:sqlite').DatabaseSync)(':memory:');
 db.exec(fs.readFileSync(path.resolve(path.dirname(process.env.ROOM_WORKER),'../drizzle/0000_rooms.sql'),'utf8'));
 const env={DB:{prepare(sql){return {bind(...args){const s=db.prepare(sql);return {run:async()=>({meta:{changes:Number(s.run(...args).changes)}}),first:async()=>s.get(...args),all:async()=>({results:s.all(...args)})}}}}}};
 return (url,opts)=>worker.fetch(new Request(url,opts),env)
}
function context(id,fetch){
 const app={dataset:{},querySelectorAll:()=>[],innerHTML:''},elements=new Map([['#app',app]]);
 const document={querySelector:s=>{if(!elements.has(s))elements.set(s,{style:{},append(){},dataset:{}});return elements.get(s)},createElement:()=>({}),head:{append(){}}};
 const storage=new Map([['italy-player',id]]);const ctx=vm.createContext({document,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},location:{search:'',origin:'https://stevenwsharp-ctrl.github.io',pathname:'/Italy-Quest/'},URL,URLSearchParams,crypto:webcrypto,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,Date,fetch,AbortSignal});
 vm.runInContext(game,ctx);
 vm.runInContext("hostRender=()=>{};playerRender=()=>{};showConnecting=()=>{};deck=[deck[0],newRound('draw-italy'),newRound('draw-flag'),newRound('draw-david'),normalized({...deck[1],correctChoices:[0,2],choiceMode:'all',reveal:''}),normalized({...deck[3],correctChoices:[0,1],choiceMode:'any',reveal:''}),normalized({question:'Name the city',photo:'data:image/jpeg;base64,AAAA',kind:'text',photoMode:'appearing',aliases:'Rome | Roma',reveal:'Rome'})];while(deck.length<LIBRARY_LIMIT)deck.push(normalized({...defaults[0],lineupVersion:4}));",ctx);
 return s=>vm.runInContext(s,ctx)
}
async function until(fn){for(let i=0;i<60;i++){if(fn())return;await new Promise(r=>setTimeout(r,100))}throw Error('Timed out waiting for room sync')}
(async()=>{
 const fetch=await getFetch(),h=context('a'.repeat(24),fetch),p=context('b'.repeat(24),fetch),q=context('c'.repeat(24),fetch);
 try{
 await h('startHost()');const room=h('room');
 for(const [r,name] of [[p,'Marco'],[q,'Giulia']])r(`room='${room}';playerName='${name}';playerAvatar='${name==='Marco'?'swallow':'espresso'}'`);
 await Promise.all([p('startPlayer()'),q('startPlayer()')]);
 assert.equal(h('Object.keys(players).length'),2);
 assert.equal(h('Object.values(players).find(p=>p.name==="Marco").avatar'),'swallow');
 assert.equal(q('state.players.find(p=>p.name==="Marco").avatar'),'swallow');
 assert.equal(p('state.players.find(p=>p.id===playerId).name'),'Marco');
 h('advance()');await until(()=>p("state.phase==='question'")&&q("state.phase==='question'"));
 await Promise.all([p('sendAnswer(1)'),q('sendAnswer(0)')]);
 await until(()=>h("phase==='reveal'")&&p("state.phase==='reveal'"));
 assert(p('state.players.find(x=>x.id===playerId).score')>=500);
 h('advance()');await until(()=>p('isDrawState(state)')&&q('isDrawState(state)'));
 await Promise.all([p('sendAnswer(encodeDrawing(REFERENCE))'),q('sendAnswer(encodeDrawing([[[0,0],[1,1],[0,1]]]))')]);
 await until(()=>h("drawStage==='gallery'")&&p("state.phase==='reveal'"));
 assert.equal(h('drawGallery.length'),2);
 assert.equal(p('state.answer'),'Gallery time!');
 h('drawIndex=1;judgeDrawing()');await until(()=>p("state.answer==='Winner: Marco'"));
 assert(h('drawGallery[0].accuracy')>80);assert(p('state.players.find(x=>x.id===playerId).last')>800);
 h('advance()');await until(()=>p("drawStateType(state)==='flag'")&&q("drawStateType(state)==='flag'"));
 await Promise.all([p("resetFlag();flagPaintLine(flagBoard,[7,0],[7,13],2);flagPaintLine(flagBoard,[14,0],[14,13],3);flagFlood(flagBoard,0,0,1);flagFlood(flagBoard,8,0,2);flagFlood(flagBoard,15,0,3);sendAnswer(encodeFlag(flagBoard))"),q("sendAnswer(encodeDrawing([Object.assign([[.1,.3],[.6,.7]],{color:4})]))")]);
 await until(()=>h("drawStage==='gallery'")&&p("state.phase==='reveal'"));
 assert.equal(h('Object.values(answers).find(a=>a.sketch.flagCells).sketch.flagCells[0]'),1);
 h('drawIndex=1;judgeDrawing()');await until(()=>p("state.answer==='Winner: Marco'"));
 h('advance()');await until(()=>p("drawStateType(state)==='david'")&&q("drawStateType(state)==='david'"));
 await Promise.all([p('sendAnswer(encodeDrawing(DAVID_REFERENCE))'),q('sendAnswer(encodeDrawing([[[0,0],[1,1]]]))')]);
 await until(()=>h("drawStage==='gallery'")&&p("state.phase==='reveal'"));
 h('drawIndex=1;judgeDrawing()');await until(()=>p("state.answer==='Winner: Marco'"));
 h('advance()');await until(()=>p("state.round===4&&state.phase==='question'")&&q("state.round===4&&state.phase==='question'"));
 assert.equal(p('state.total'),150);
 assert.equal(p('allState(state)'),true);
 assert.equal(p('state.answer'),'');
 await Promise.all([p("sendAnswer('M:AC')"),q("sendAnswer('M:A')")]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 assert.equal(p('shownAnswer(state)'),'Milan · Rome');
 assert.equal(p('state.players.find(x=>x.id===playerId).correct'),true);
 assert(q('state.players.find(x=>x.id===playerId).last')>0);
 assert(p('state.players.find(x=>x.id===playerId).last')>1000);
 assert.equal(p('state.players.find(x=>x.id===playerId).units'),2);
 assert.equal(q('state.players.find(x=>x.id===playerId).units'),1);
 h('advance()');await until(()=>p("state.round===5&&state.phase==='question'")&&q("state.round===5&&state.phase==='question'"));
 await Promise.all([p('sendAnswer(0)'),q('sendAnswer(1)')]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 assert.equal(p('state.players.find(x=>x.id===playerId).correct'),true);
 assert.equal(q('state.players.find(x=>x.id===playerId).correct'),true);
 h('advance()');await until(()=>p("state.round===6&&state.phase==='question'")&&q("state.round===6&&state.phase==='question'"));
 assert.equal(p('state.kind'),'text');
 assert.equal(p('state.seconds'),20);
 assert.equal(p('state.options.length'),0);
 assert.equal(p('state.answer'),'');
 await Promise.all([p("sendAnswer('ROMA')"),q("sendAnswer('Florence')")]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 assert.equal(p('state.players.find(x=>x.id===playerId).correct'),true);
 assert.equal(q('state.players.find(x=>x.id===playerId).last'),0);
 // Exercise the online protocol at its upper boundary (zero-based round 149).
 h('round=147;advance()');
 await until(()=>p("state.round===148&&state.phase==='question'")&&q("state.round===148&&state.phase==='question'"));
 assert.equal(p('state.total'),150);
 await Promise.all([p('sendAnswer(1)'),q('sendAnswer(0)')]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 h('advance()');
 await until(()=>p("state.round===149&&state.phase==='question'")&&q("state.round===149&&state.phase==='question'"));
 await Promise.all([p('sendAnswer(1)'),q('sendAnswer(0)')]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 h('advance()');
 await until(()=>p("state.phase==='finished'")&&q("state.phase==='finished'"));
 assert.equal(p('state.total'),150);
 console.log('PASS: round 150 and final rankings over room protocol');
 // Practice uses the same room and monotonically increasing wire rounds.
 await h("api('end',{room,secret})");for(const r of [h,p,q])r("role='';stopOnline()");
 h("deck=[normalized({kind:'location',question:'Tap the landmark',photo:'data:image/png;base64,iVBORw0KGgo=',pin:{x:.25,y:.5,aspect:2},pinRadius:.1,reveal:'Landmark',seconds:30})]");
 await h('startHost()');const newRoom=h('room');
 for(const [r,name] of [[p,'Marco'],[q,'Giulia']])r(`room='${newRoom}';playerName='${name}'`);
 await Promise.all([p('startPlayer()'),q('startPlayer()')]);
 h("practiceDeck=makePracticeDeck(()=> 'data:image/png;base64,iVBORw0KGgo=',()=>({photo:'data:image/png;base64,iVBORw0KGgo=',markers:[{label:'A',x:.25,y:.5,aspect:2}]}));advance()");
 await until(()=>p("state.practice&&state.round===0"));
 const correctIndex=h('correctChoices(currentQuestion())[0]');
 await Promise.all([p(`sendAnswer(${correctIndex})`),q(`sendAnswer(${correctIndex})`)]);
 await until(()=>p("state.phase==='reveal'"));
 assert.equal(p('state.players.find(x=>x.id===playerId).score'),0);
 h('round=12;advance()');
 await until(()=>p("state.round===13&&state.kind==='location'")&&q("state.round===13"));
 assert.equal(p('state.practice'),false);assert.equal(p('playerRoundLabel(state)'),'Round 1 / 1');
 if(process.env.ROOM_WORKER){
  assert.equal(p('state.image'),undefined);assert.equal(p('state.pin'),undefined);
  const good=await fetch('https://example.com/api/image?room='+newRoom+'&round=13');
  assert.equal(good.status,200);assert.equal(good.headers.get('content-type'),'image/png');assert.equal((await good.arrayBuffer()).byteLength,8);
  const bad=await fetch('https://example.com/api/image?room='+newRoom+'&round=14');assert.equal(bad.status,404);
 }
 await Promise.all([p("sendAnswer('P:250,500')"),q("sendAnswer('P:950,950')")]);
 await until(()=>p("state.phase==='reveal'")&&q("state.phase==='reveal'"));
 assert.equal(p('state.players.find(x=>x.id===playerId).correct'),true);
 assert(p('state.players.find(x=>x.id===playerId).score')>0);
 assert.equal(q('state.players.find(x=>x.id===playerId).score'),0);
 if(process.env.ROOM_WORKER){const persisted=await fetch('https://example.com/api/image?room='+newRoom+'&round=13');assert.equal(persisted.status,200)}
 h('advance()');await until(()=>p("state.phase==='finished'"));
 console.log('PASS: same-room unscored practice prefix, photo delivery to independent phones, pin submission and scoring');

 // Run the full GIF submission/vote lifecycle on the same dedicated server.
 await h("api('end',{room,secret})");for(const r of [h,p,q])r("role='';stopOnline()");
 h("deck=[normalized({kind:'gif',question:'React to the photo!',photo:'data:image/png;base64,iVBORw0KGgo=',seconds:90})];localStorage.setItem('italy-giphy-web-key','TestWebKey12345')");
 await h('startHost()');const gifRoom=h('room');
 for(const [r,name] of [[p,'Marco'],[q,'Giulia']])r(`room='${gifRoom}';playerName='${name}'`);
 await Promise.all([p('startPlayer()'),q('startPlayer()')]);
 h('advance()');await until(()=>p("state.gifStage==='submit'")&&q("state.gifStage==='submit'"));
 assert.equal(p('state.gifEntries.length'),0);assert.equal(p('state.gifSearchKey'),'TestWebKey12345');assert.equal(q('state.gifSearchKey'),'TestWebKey12345');
 const providerURL='https://media3.giphy.com/media/v1.Y2lkPTc5MGI3NjExYWJj/AbCd123/200.gif?cid=abc&rid=200.gif&ct=g';
 await p(`sendAnswer('${providerURL}')`);
 await until(()=>p('state.players.find(x=>x.id===playerId).answered'));
 assert.equal(q('state.gifEntries.length'),0);
 await q("sendAnswer('https://media.giphy.com/media/ZzYy123/giphy.gif')");
 await until(()=>p("state.gifStage==='gallery'")&&q("state.gifStage==='gallery'"));assert.equal(p('state.gifEntries.length'),2);assert.equal(p('state.gifSearchKey'),undefined);assert.equal(p(`state.gifEntries.some(e=>e.url==='${providerURL}')`),true);
 h('startGifVoting()');await until(()=>p("state.gifStage==='vote'")&&q("state.gifStage==='vote'"));
 assert.equal(p('locked'),false);assert.equal(q('locked'),false);assert.equal(p('state.gifEntries[0].votes'),undefined);
 const pid=p('playerId'),qid=q('playerId');
 if(process.env.ROOM_WORKER){const bad=await p(`api('message',{room,message:{type:'vote',id:playerId,round:state.round,value:playerId}}).then(()=>0,e=>e.status)`);assert.equal(bad,400)}
 await Promise.all([p(`sendAnswer('${qid}','vote')`),q(`sendAnswer('${pid}','vote')`)]);
 await until(()=>p("state.gifStage==='results'")&&q("state.gifStage==='results'"));
 assert.equal(p('state.players.find(x=>x.id===playerId).score'),1);assert.equal(q('state.players.find(x=>x.id===playerId).score'),1);
 assert.equal(p('state.gifEntries.every(e=>e.votes===1)'),true);
 console.log('PASS: GIF search submission transport, anonymous gallery, self-vote rejection, independent voting and per-vote points');
 console.log('PASS: dedicated HTTPS room protocol, two independent players, quiz answer, drawing submissions, gallery and judging'+(process.env.ROOM_WORKER?' (actual Worker + SQLite)':' (mock transport)'));
 }finally{for(const r of [h,p,q])r("role='';stopOnline()")}
})().catch(e=>{console.error(e);process.exitCode=1});
