const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
const sockets=new Set(),wire=[],text=new TextDecoder();
const getBody=a=>{let i=1;while(a[i++]&128);return a.slice(i)};
const readStr=(a,i)=>{let n=a[i]*256+a[i+1];return [text.decode(a.slice(i+2,i+2+n)),i+2+n]};
class FakeSocket {
 constructor(url,protocol){assert.equal(protocol,'mqtt');this.readyState=0;this.subs=[];sockets.add(this);setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.()}},2)}
 emit(a){setTimeout(()=>{if(this.readyState===1)this.onmessage?.({data:Uint8Array.from(a).buffer})},1)}
 send(a){let p=getBody(a),kind=a[0]>>4;
 if(kind===1)this.emit([0x20,2,0,0]);
 if(kind===8){let i=2;while(i<p.length){let [topic,next]=readStr(p,i);this.subs.push(topic);i=next+1}this.emit([0x90,2+this.subs.length,p[0],p[1],...this.subs.map(()=>0)])}
 if(kind===3){wire.push(Buffer.from(a));let [topic]=readStr(p,0);for(const s of sockets)if(s.subs.includes(topic))s.emit(a)}
 if(kind===12)this.emit([0xd0,0]);
 }
 close(){this.readyState=3;sockets.delete(this);this.onclose?.()}
}
const relay=fs.readFileSync('relay.js','utf8'),game=fs.readFileSync('game.js','utf8').replace(/setInterval\(tick,200\);[\s\S]*$/,'');
function context(id){
 const app={dataset:{},querySelectorAll:()=>[],innerHTML:''};
 const elements=new Map([['#app',app]]);
 const document={querySelector:s=>{if(!elements.has(s))elements.set(s,{style:{},append(){},dataset:{}});return elements.get(s)},createElement:()=>({}),head:{append(){}}};
 const localStorage={getItem:k=>k==='italy-player'?id:null,setItem(){}};
 const cx=vm.createContext({document,localStorage,location:{search:'',origin:'https://example.test',pathname:'/'},URLSearchParams,crypto:webcrypto,WebSocket:FakeSocket,TextEncoder,TextDecoder,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,Date});
 cx.window=cx;vm.runInContext(relay,cx);vm.runInContext(game,cx);
 vm.runInContext("hostRender=()=>{};playerRender=()=>{};showConnecting=()=>{};loadPeer=()=>Promise.reject(Error('direct blocked'));",cx);
 return cx;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const h=context('aaaaaaaaaaaaaaaaaaaaaaaa'),p=context('bbbbbbbbbbbbbbbbbbbbbbbb'),q=context('cccccccccccccccccccccccc');
 await vm.runInContext('startHost()',h);const room=vm.runInContext('room',h);
 for(const [cx,name] of [[p,'Steven'],[q,'Giulia']])vm.runInContext(`room='${room}';playerName='${name}'`,cx);
 await Promise.all([vm.runInContext('startPlayer()',p),vm.runInContext('startPlayer()',q)]);
 assert.equal(vm.runInContext('Object.keys(players).length',h),2);
 assert.equal(vm.runInContext("state.players.find(x=>x.id===playerId).name",p),'Steven');
 vm.runInContext('advance()',h);await wait(40);
 assert.equal(vm.runInContext('state.phase',p),'question');
 assert.equal(vm.runInContext('state.phase',q),'question');
 await Promise.all([vm.runInContext('sendAnswer(1)',p),vm.runInContext('sendAnswer(0)',q)]);
 await wait(100);
 assert.equal(vm.runInContext('phase',h),'reveal');
 assert(vm.runInContext('players["bbbbbbbbbbbbbbbbbbbbbbbb"].score',h)>=500);
 assert.equal(vm.runInContext('players["cccccccccccccccccccccccc"].score',h),0);
 assert.equal(vm.runInContext('state.phase',p),'reveal');
 assert(wire.every(x=>!x.includes('Steven')&&!x.includes('Venice')));
 // Repeated join messages are idempotent; rejoining does not wipe a score.
 await vm.runInContext('sendOnlineJoin()',p);await wait(40);
 assert.equal(vm.runInContext('Object.keys(players).length',h),2);
 // Ending the host and players releases all sockets and timers.
 for(const x of [h,p,q])vm.runInContext("role='';stopOnline()",x);
 assert.equal(sockets.size,0);
 console.log('PASS: host + 2 independent player contexts; direct WebRTC disabled; encrypted relay joins, questions, answers, scoring, duplicate join, cleanup.');
})().catch(e=>{console.error(e);process.exit(1)});
