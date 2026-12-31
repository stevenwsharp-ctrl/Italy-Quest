/* Small MQTT 3.1.1 WebSocket client for the optional encrypted party-game relay.
   No third-party script or account required. Public broker is best-effort only. */
'use strict';
(() => {
 const enc=new TextEncoder(),dec=new TextDecoder();
 const bytes=(...parts)=>{let n=parts.reduce((s,p)=>s+p.length,0),out=new Uint8Array(n),i=0;for(const p of parts){out.set(p,i);i+=p.length}return out};
 const word=n=>Uint8Array.of(n>>8,n&255);
 const str=s=>{let b=enc.encode(s);return bytes(word(b.length),b)};
 const packet=(type,...parts)=>{let body=bytes(...parts),n=body.length,head=[type];do{let d=n%128;n=Math.floor(n/128);head.push(d+(n?128:0))}while(n);return bytes(Uint8Array.from(head),body)};
 const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
 async function roomKeys(room){
  if(!globalThis.crypto?.subtle)throw Error('Encrypted relay requires a secure browser connection.');
  let key=await crypto.subtle.importKey('raw',enc.encode(room),'PBKDF2',false,['deriveBits']);
  let material=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('Italy Quest v2 party relay'),iterations:180000,hash:'SHA-256'},key,384));
  return {topic:'italyquest/v2/'+hex(material.slice(32)),key:await crypto.subtle.importKey('raw',material.slice(0,32),{name:'AES-GCM'},false,['encrypt','decrypt'])};
 }
 class PartyRelay {
  constructor(room,role,id,onMessage,onReady=()=>{},endpoint='wss://broker.emqx.io:8084/mqtt'){
   Object.assign(this,{room,role,id,onMessage,onReady,endpoint,ready:false,closed:false,buffer:new Uint8Array(0),socket:null,seq:1});
  }
  async start(){
   const k=await roomKeys(this.room);Object.assign(this,k);
   if(this.closed)throw Error('Relay closed');
   return new Promise((resolve,reject)=>{this.firstResolve=resolve;this.firstReject=reject;this.connect()});
  }
  topics(){return this.role==='host'?[this.topic+'/up']:[this.topic+'/all',this.topic+'/to/'+this.id]}
  connect(){
   if(this.closed)return;
   this.ready=false;this.buffer=new Uint8Array(0);
   let socket;
   try{socket=new WebSocket(this.endpoint,'mqtt')}catch(e){this.failed(e);return}
   this.socket=socket;socket.binaryType='arraybuffer';
   const fail=()=>{if(this.socket===socket){try{socket.close()}catch{}this.disconnected(socket)}};
   this.connectTimer=setTimeout(fail,9500);
   socket.onopen=()=>{
    if(this.closed||this.socket!==socket)return;
    const id='iq'+hex(crypto.getRandomValues(new Uint8Array(10)));
    this.write(packet(0x10,str('MQTT'),Uint8Array.of(4,2,0,25),str(id)));
   };
   socket.onmessage=e=>{if(this.socket===socket&&!this.closed){try{this.parse(new Uint8Array(e.data))}catch(err){console.warn('Italy Quest relay packet error',err);fail()}}};
   socket.onerror=fail;
   socket.onclose=()=>this.disconnected(socket);
  }
  disconnected(socket){
   if(this.socket!==socket)return;
   this.socket=null;this.ready=false;clearTimeout(this.connectTimer);clearInterval(this.keepAlive);
   if(!this.closed)this.failed(Error('Encrypted online relay unavailable.'));
  }
  failed(error){
   if(this.firstReject){this.firstReject(error);this.firstReject=null;this.firstResolve=null}
   if(!this.closed){clearTimeout(this.retry);this.retry=setTimeout(()=>this.connect(),3000)}
  }
  write(data){if(this.socket?.readyState===1){try{this.socket.send(data);return true}catch{}}return false}
  parse(chunk){
   this.buffer=bytes(this.buffer,chunk);
   let b=this.buffer,at=0;
   while(b.length-at>=2){
    let length=0,mul=1,i=at+1,d;
    do{if(i>=b.length){this.buffer=b.slice(at);return}d=b[i++];length+=(d&127)*mul;mul*=128;if(mul>268435456)throw Error('Invalid MQTT length')}while(d&128);
    if(length>512000)throw Error('MQTT packet too large');
    if(i+length>b.length){this.buffer=b.slice(at);return}
    this.handle(b[at],b.slice(i,i+length));at=i+length;
   }
   this.buffer=b.slice(at);
  }
  handle(type,p){
   switch(type>>4){
    case 2:
     if(p.length<2||p[1]!==0)throw Error('MQTT connection refused');
     this.subId=this.seq++;
     this.write(packet(0x82,word(this.subId),...this.topics().map(t=>bytes(str(t),Uint8Array.of(0)))));
     break;
    case 9:
     if(p.length!==2+this.topics().length||((p[0]<<8)|p[1])!==this.subId||p.slice(2).some(x=>x!==0))throw Error('MQTT subscription refused');
     clearTimeout(this.connectTimer);this.ready=true;
     clearInterval(this.keepAlive);this.keepAlive=setInterval(()=>{
      if(this.pingOutstanding){this.socket?.close();return}
      this.pingOutstanding=true;this.write(packet(0xc0));
     },12000);
     this.pingOutstanding=false;
     this.firstResolve?.(this);this.firstResolve=null;this.firstReject=null;
     this.onReady();break;
    case 13:this.pingOutstanding=false;break;
    case 3:{
     if(p.length<2)break;const n=(p[0]<<8)|p[1],topic=dec.decode(p.slice(2,2+n)),offset=2+n+(((type>>1)&3)?2:0);
     if(!this.topics().includes(topic))break;
     void this.decrypt(topic,p.slice(offset));break;
    }
   }
  }
  async decrypt(topic,p){
   if(p.length<29)return;
   try{
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:p.slice(0,12),additionalData:enc.encode(topic)},this.key,p.slice(12));
    const msg=JSON.parse(dec.decode(plain));if(!this.closed)this.onMessage(msg);
   }catch{} // noise or traffic from other applications is never rendered
  }
  async send(msg,player){
   if(!this.ready||this.closed)return false;
   const topic=this.topic+(this.role==='host'?(player?'/to/'+player:'/all'):'/up');
   try{
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const sealed=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(topic)},this.key,enc.encode(JSON.stringify(msg))));
    return !this.closed&&this.ready&&this.write(packet(0x30,str(topic),iv,sealed));
   }catch{return false}
  }
  close(){
   this.closed=true;this.ready=false;clearTimeout(this.retry);clearTimeout(this.connectTimer);clearInterval(this.keepAlive);
   this.firstReject?.(Error('Relay closed'));this.firstResolve=null;this.firstReject=null;
   this.write(packet(0xe0));try{this.socket?.close()}catch{}this.socket=null;
  }
 }
 globalThis.PartyRelay=PartyRelay;
})();
