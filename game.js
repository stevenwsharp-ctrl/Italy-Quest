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
// Original animated Italian mascots. The existing 24-character nickname field
// carries one private-use character as the avatar code; older rooms still work.
// Each new mascot has its own original miniature vector sculpture. Shared
// expressive faces, arms and feet animate alongside the custom silhouettes.
const ink='#34443a';
const P=(d,f='none',stroke=ink,w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>';
const R=(x,y,w,h,f,rx=4,stroke=ink)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="2"/>';
const C=(x,y,r,f,stroke=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="2"/>';
const E=(x,y,rx,ry,f,stroke=ink)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="2"/>';
const D=(d,f=ink,w=2)=>P(d,'none',f,w);
const A=(id,name,category,quip,good,bad,art,face=[50,48])=>({id,name,category,quip,good,bad,art,face});
const EXTRA_AVATARS=[
 // Food & drink
 A('spaghetti','Serafina Spaghetti','Kitchen','Long noodles, short fuse.','I’m on a roll!','Out of sauce!',E(50,61,33,22,'#faf0d9')+P('M20 55 Q15 35 35 28 Q32 13 51 23 Q69 12 74 34 Q88 37 80 57 Q78 72 50 75 Q27 73 20 55Z','#f5cf70')+D('M29 34Q60 15 70 42 M24 46Q47 26 76 53 M28 59Q48 82 76 58','#c58a36',2.5)+P('M38 27 Q52 15 64 30 L62 39 Q47 43 35 35Z','#c95843')+P('M44 25L50 14 56 26','#48804c'),[50,48]),
 A('risotto','Rita Risotto','Kitchen','Stirs up trouble.','Rice to the occasion!','A little mushy.',E(50,42,31,18,'#fff1b5')+P('M19 42Q50 62 81 42L74 72Q50 86 26 72Z','#ca794d')+E(50,42,31,13,'#f2d98b')+D('M27 39l8 3m8 -7l8 2m10 3l8 -2m-28 13l7 -2','#b28b49',2)+P('M51 27l14 -7 -5 12','#71974c'),[50,58]),
 A('tiramisu','Tito Tiramisù','Kitchen','Powered by dessert.','Pick me up!','I’ve hit the bottom layer.',P('M18 32L35 19 81 29 81 68 64 83 18 72Z','#d6a26b')+P('M18 32L64 43 81 29 35 19Z','#825531')+P('M18 43L64 53 81 42 81 49 64 62 18 51Z','#fff0cf')+P('M18 61L64 71 81 58 81 65 64 79 18 69Z','#f8e3b6')+D('M64 43V82','#75533c'),[46,54]),
 A('focaccia','Fiona Focaccia','Kitchen','Fluffy, salty, fearless.','Bread champion!','I’m feeling flat.',P('M19 24Q25 17 75 21L83 71Q61 85 19 74Q12 54 19 24Z','#e6ac56')+P('M22 28Q49 20 75 27L79 63Q51 77 22 69Z','#f5d08b')+D('M30 31l4 5m29 -5l4 6m-35 28l7 -3m26 1l4 -5','#ac783b',3)+P('M38 22L30 14 45 18 M68 22l8 -11 -13 8','#56804a'),[50,47]),
 A('mozzarella','Mona Mozzarella','Kitchen','Stretching the competition.','That’s grate!','I’m curdled.',P('M35 23Q26 10 50 12Q74 11 65 24Q85 36 80 59Q76 81 50 82Q22 82 19 59Q15 39 35 23Z','#fff7e8')+D('M38 22Q50 29 62 21 M24 62Q43 79 65 72','#d7c5aa',3)+P('M48 14l6 -7 8 7','#4e8d62'),[50,47]),
 A('prosciutto','Piero Prosciutto','Kitchen','Master of the meat board.','A cut above!','I’m sliced.',P('M26 27Q55 11 74 37Q92 62 68 76Q43 90 23 62Q8 44 26 27Z','#e2a18e')+P('M29 30Q48 23 60 31L76 52 65 68 39 73 23 49Z','#f5c0aa')+D('M30 34Q43 40 40 62 M65 36Q57 49 68 62 M29 60Q43 53 53 72','#fff0d4',4),[50,49]),
 A('pesto','Paolo Pesto','Kitchen','Basil-powered brilliance.','Sauce boss!','Too much garlic.',R(23,29,54,48,'#8eb65f',12)+E(50,31,27,11,'#456f43')+P('M47 30Q24 16 39 9Q55 13 47 30Z','#6abc61')+P('M53 29Q76 9 77 23Q71 37 53 29Z','#438b51')+R(32,42,36,25,'#e5e8ac',7),[50,49]),
 A('arancini','Ari Arancini','Kitchen','Golden ball of ambition.','Crunch time!','I got fried.',P('M50 13Q67 26 78 48Q91 73 50 82Q9 73 22 48Q33 26 50 13Z','#d99542')+P('M50 20Q69 42 72 53Q76 72 50 75Q24 73 28 53Q31 42 50 20Z','#f0bf6e')+D('M32 44l3 2m26 -7l3 3m6 25l3 -3m-34 7l3 -1','#aa702e',3),[50,50]),
 A('biscotti','Bianca Biscotti','Kitchen','Dunking expert.','Crisp victory!','I crumbled.',P('M30 73L18 29Q19 16 31 17L75 27Q86 34 80 73Q55 88 30 73Z','#e5bd7e')+P('M24 30Q46 21 75 33L71 72Q48 79 34 69Z','#f5d7a0')+E(34,36,4,7,'#95663f')+E(68,41,4,7,'#95663f')+E(45,72,4,6,'#95663f'),[50,48]),
 A('balsamic','Berto Balsamico','Kitchen','Aged to perfection.','A splash of genius!','I’m in a sour mood.',R(41,12,18,17,'#bc9b59',2)+P('M40 28H60L60 35Q80 40 78 61L73 82H27L22 61Q20 40 40 35Z','#594638')+R(29,43,42,31,'#e5c587',5)+D('M40 77H60','#b08e62',3),[50,52]),
 // Places & landmarks
 A('colosseum','Cleo Colosseo','Landmarks','Always ready for an arena.','Are you entertained?','The crowd has spoken.',P('M16 35L29 19 77 23 84 37V77H16Z','#dfba88')+P('M16 35L27 29H84V43H16Z','#ebd1a6')+D('M16 49H84M16 65H84','#9f815a',2)+P('M25 76V65Q33 55 41 65V76M59 76V65Q67 55 75 65V76','#99714e')+D('M28 31V38 M50 30V38 M72 30V38','#8d6e4b',3),[50,46]),
 A('pisa','Pino Pisa','Landmarks','A little off balance.','Still standing!','I’m leaning into defeat.',P('M29 76L42 18 59 14 75 25 63 81Z','#f1debc')+D('M39 33L72 39 M36 45L69 51 M33 58L66 64 M30 70L64 76','#b69f7e',2)+D('M49 21l-2 8m14 -8l-2 11m-22 36l2 -11m19 15l2 -10','#927e63',3),[52,46]),
 A('duomo','Dina Duomo','Landmarks','Dome sweet dome.','Dome-inating!','A cathedral catastrophe.',P('M19 79V45L50 21 81 45V79Z','#f2e5c9')+P('M22 46Q19 21 50 12Q81 21 78 46Z','#c77353')+D('M50 13V44 M35 21L31 43 M65 21L69 43','#f3bb8c',2)+P('M46 12V6H54V12','#d0a15e')+D('M20 70H80 M24 47V78 M76 47V78','#789778',2),[50,54]),
 A('gondola','Gianni Gondola','Landmarks','Rows before bros.','Smooth sailing!','I’m up a canal.',P('M14 50L24 67Q52 83 80 66L88 47 81 51 79 60Q51 70 24 61Z','#33494a')+P('M28 57L35 33H67L74 58Z','#b67450')+R(33,40,34,20,'#f0cd96',4)+D('M77 19L58 70','#8a5c37',5)+P('M26 61Q52 67 78 60','#e1b25d'),[50,43]),
 A('trevi','Tessa Trevi','Landmarks','Spends wishes recklessly.','Wish granted!','There goes my coin.',P('M18 74Q50 88 82 74L78 64H22Z','#77bfc0')+P('M25 63V29H75V63Z','#e3d6bf')+P('M19 29L50 13 81 29Z','#f2e4c9')+D('M33 32V65 M67 32V65','#9b967f',4)+E(26,75,10,4,'#baebd6')+E(74,75,10,4,'#baebd6')+C(79,16,6,'#e3b85e'),[50,43]),
 A('venice-mask','Vera Venezia','Landmarks','Mysterious by design.','Bella masquerade!','The mask has slipped.',P('M13 32Q31 17 50 29Q69 17 87 32L78 61 55 75 50 78 45 75 22 61Z','#b587c6')+P('M16 33L31 26 48 35 27 43Z','#dec07e')+P('M84 33L69 26 52 35 73 43Z','#dec07e')+P('M64 26Q70 7 85 7L77 31','#d17682')+D('M22 59L36 64 M78 59L64 64','#f7dca4',2),[50,43]),
 A('amalfi','Alma Amalfi','Landmarks','A hillside full of sunshine.','Coast to coast champ!','On the wrong terrace.',P('M20 38L33 27 33 17 50 17 50 29 63 20 80 32V77H20Z','#f2b17c')+R(25,42,20,36,'#e7ca77',3)+R(55,34,20,43,'#dc8b7b',3)+R(40,32,21,45,'#f4daca',3)+D('M29 47h7m28 -7h7M30 62h8m26 -3h7','#657d70',3)+P('M18 77Q50 70 82 77L76 83H23Z','#75b4b1'),[50,46]),
 A('etna','Etta Etna','Landmarks','Quiet until she erupts.','I’m on fire!','My lava ran out.',P('M15 76L38 29 62 29 85 76Z','#9a7867')+P('M38 29L46 23 54 28 62 29 66 39 58 42 53 34 44 44 37 39Z','#e7a35b')+P('M47 25Q31 10 43 9Q50 13 53 6Q66 13 55 25Z','#d69d89')+D('M27 68L39 56 M73 68L63 56','#d0b7a0',3),[50,55]),
 A('trullo','Trudi Trullo','Landmarks','Cone-shaped confidence.','Roof over the rest!','My roof’s caving in.',R(24,42,52,39,'#f5ead6',5)+P('M17 44L50 8 83 44Z','#9eaaa1')+D('M24 36H76 M31 28H69 M38 20H62','#657e72',2)+P('M47 8V2H53V8','#c8b690')+R(44,66,12,15,'#8f7358',3),[50,50]),
 A('campanile','Carlo Campanile','Landmarks','Always rings in first.','Ding ding!','That rings hollow.',P('M29 25L50 8 71 25Z','#b97755')+R(31,24,38,58,'#e4d0a7',3)+R(38,30,24,15,'#917c62',4)+P('M44 43L42 41 45 33 55 33 58 41 56 43Z','#e0ad55')+D('M31 48H69 M31 73H69','#a28e6e',2),[50,54]),
 // Everyday Italy
 A('vespa','Vincenzo Vespa','Dolce vita','Parking is optional.','Ciao, traffic!','Out of petrol.',C(29,76,11,'#384942')+C(72,76,11,'#384942')+P('M21 67Q20 46 39 45L53 51 66 44 62 27 75 27 80 61 75 69Z','#8db8af')+P('M25 46L49 46 54 55 28 55Z','#4d5244')+C(69,30,10,'#f7d994')+D('M65 22h15','#53665a',4),[48,51]),
 A('suitcase','Sofia Valigia','Dolce vita','Packed for a grand tour.','First class!','Lost luggage.',R(35,15,30,16,'none',5)+R(22,27,56,55,'#ce9566',10)+R(31,29,6,51,'#edd0a6',1)+R(63,29,6,51,'#edd0a6',1)+P('M22 43L36 37 40 47 27 54Z','#74a8a4')+R(59,61,15,9,'#e4bd63',2),[50,48]),
 A('moka','Marta Moka','Dolce vita','Bubbles with opinions.','Percolation celebration!','My coffee is cold.',P('M34 13H66L72 26 65 43 76 79H24L35 43 28 26Z','#d7d3c4')+P('M24 79L35 43H65L76 79Z','#b1bfb5')+P('M28 26L34 13 66 13 72 26Z','#f0ede2')+P('M26 27L12 20 10 35 29 40Z','#3f5149')+P('M72 34Q91 32 86 53L75 55','#3f5149')+R(44,8,12,6,'#354b42',2),[50,54]),
 A('chef','Ciro Cuoco','Dolce vita','Seasoned competitor.','Chef’s kiss!','Back to the kitchen.',P('M27 37Q10 17 29 12Q37 2 50 12Q65 2 74 16Q89 23 73 37Z','#fffaf0')+R(28,30,44,48,'#e6bb91',17)+R(28,30,44,10,'#f5f0de',3)+P('M29 70L50 77 71 70 76 82 24 82Z','#faf2e0')+P('M43 73L50 81 57 73','#bd5b4c'),[50,48]),
 A('nonna','Nina Nonna','Dolce vita','Knows when you’re hungry.','Bravissimo, tesoro!','You need more pasta.',C(50,17,13,'#b1b2a6')+E(50,45,27,31,'#e1b491')+P('M23 37Q23 11 50 21Q77 11 77 37L66 30 50 34 34 30Z','#d9d6cc')+P('M28 65L50 79 72 65 78 82H22Z','#c77d77')+D('M32 46h12m12 0h12m-23 0h10','#594c4e',2),[50,44]),
 A('opera','Allegra Aria','Dolce vita','Never uses an indoor voice.','Standing ovation!','A tragic finale.',P('M25 63Q15 24 35 14Q50 5 65 14Q85 24 75 63L50 76Z','#3f4845')+E(50,43,23,26,'#edc0a0')+P('M24 65Q50 73 76 65L80 82H20Z','#b45c73')+P('M33 21Q46 6 70 22L75 35Q50 18 29 35Z','#4e4248')+C(76,56,6,'#dabb70'),[50,39]),
 A('soccer','Sandro Calcio','Dolce vita','Goal-oriented personality.','Gooooool!','Offside!',C(50,46,33,'#f6f0de')+P('M50 14L61 22 57 34 43 34 39 22Z','#55615c')+P('M20 36L32 34 38 45 29 57 18 51Z','#55615c')+P('M80 36L68 34 62 45 71 57 82 51Z','#55615c')+P('M50 69L62 75 50 79 38 75Z','#55615c')+D('M43 34L38 45 M57 34L62 45 M29 57L38 75 M71 57L62 75','#626b63',2),[50,43]),
 A('bicycle','Bice Bicicletta','Dolce vita','Pedals to the medal.','Two-tired? Never!','I got a flat.',C(25,67,18,'#f7f0dc')+C(75,67,18,'#f7f0dc')+C(25,67,13,'#b9d1c4')+C(75,67,13,'#b9d1c4')+P('M25 67L46 34 59 67H25L70 38 75 67 67 25H77','none','#bd6d49',4)+D('M36 31h15','#506052',5)+R(38,40,25,23,'#f0c783',7),[50,44]),
 A('camera','Cami Camera','Dolce vita','Always catches your bad angle.','Picture perfect!','Out of focus.',R(16,30,68,46,'#637f77',8)+R(26,21,18,12,'#d3c8a8',3)+C(50,53,23,'#d8b675')+C(50,53,16,'#a1c5be')+R(70,36,9,5,'#e7e3ca',2)+D('M22 36H36','#d0dfcf',3),[50,48]),
 A('umbrella','Ombra Ombrello','Dolce vita','Rain or shine, born to win.','Under my umbrella!','Stormy forecast.',P('M13 48Q15 17 50 14Q85 17 87 48Q70 39 63 49Q50 38 37 49Q30 39 13 48Z','#d57d66')+P('M37 49Q50 38 63 49L50 14Z','#f4d099')+D('M50 15V74Q50 88 62 80','#536c60',4)+R(32,39,36,26,'#efb98e',13),[50,44]),
 // History, design & music
 A('david','Dario David','Art & history','Sculpted to succeed.','A masterpiece!','I’ve turned to stone.',P('M26 77L34 54 42 50 40 42 60 42 58 50 66 54 74 77Z','#ded9cb')+E(50,35,17,22,'#e6ddd0')+P('M32 26Q29 10 47 10Q68 7 69 27L58 20 49 24 40 20Z','#b9b4a8')+D('M44 63l-4 8 M56 63l4 8','#b8b0a2',3)+R(23,75,54,8,'#c5bfb2',2),[50,29]),
 A('leo','Leo Leonardo','Art & history','Inventions before breakfast.','Genius at work!','Back to the notebook.',E(50,43,26,33,'#c9a28b')+P('M24 32Q18 8 50 12Q82 8 76 32Z','#8e6251')+P('M30 58Q38 50 50 59Q62 50 70 58L50 83Z','#b6b0a3')+D('M39 63l11 12 11 -12','#e2d2b5',2),[50,40]),
 A('mona','Lisa Gioconda','Art & history','Smiles, never explains.','Enigmatic victory!','Still smiling. Sort of.',P('M22 80Q12 26 28 17Q50 7 72 17Q88 26 78 80Z','#5e5546')+E(50,43,23,27,'#e3bd92')+P('M26 23Q50 9 74 23L70 34 50 21 30 34Z','#67564b')+P('M28 64L50 73 72 64 79 82H21Z','#859779'),[50,38]),
 A('gladiator','Gino Gladiatore','Art & history','Fights for the last slice.','Victory in the arena!','I surrender.',P('M27 31Q18 11 50 11Q82 11 73 31Z','#b2804c')+P('M43 12Q50 1 57 12L56 30H44Z','#bc6154')+E(50,46,23,27,'#d7b18b')+P('M25 33L35 30 35 60 25 68Z M75 33L65 30 65 60 75 68Z','#b38b55')+P('M29 71L50 79 71 71 77 82H23Z','#b17e55'),[50,43]),
 A('roman-coin','Romy Romano','Art & history','Worth every denarius.','Mint condition!','I’ve lost my value.',C(50,48,34,'#d2a85e')+C(50,48,28,'#eacb84')+D('M50 23l7 7 -7 6 -7 -6Z M29 61l7 4 M63 65l7 -4','#a17a36',2)+D('M35 19L30 24 M64 19L70 24 M20 49h5m50 0h5','#917139',2),[50,42]),
 A('violin','Violetta Violino','Art & history','Stringing victories together.','Bravo, maestro!','That was flat.',P('M42 14H58L56 36Q77 35 71 52Q62 60 76 70Q75 84 50 84Q25 84 24 70Q38 60 29 52Q23 35 44 36Z','#b9754f')+R(47,5,6,32,'#77543d',2)+D('M46 36V78 M54 36V78','#e0be88',1.5)+D('M34 54q8 4 1 10m30 -10q-8 4 -1 10','#754735',2),[50,49]),
 A('accordion','Aldo Fisarmonica','Art & history','Full of air and answers.','Bellows of joy!','Deflated.',R(16,23,20,57,'#cd7a60',4)+R(64,23,20,57,'#cd7a60',4)+P('M36 28H64V75H36Z','#d4bca0')+D('M40 28V75 M47 28V75 M54 28V75 M61 28V75','#7f7866',2)+D('M19 30h14m-14 9h14m-14 9h14m-14 9h14m-14 9h14','#f9ebdb',3)+C(73,38,3,'#eedeae')+C(73,64,3,'#eedeae'),[50,43]),
 A('paintbrush','Piero Pennello','Art & history','Color outside the lines.','A stroke of genius!','Paint me disappointed.',P('M42 39L43 82H57L58 39Z','#b57a4c')+R(38,29,24,16,'#c0c4b5',3)+P('M38 29Q30 16 50 4Q70 16 62 29Z','#bf805b')+P('M41 8Q49 2 56 9L61 17 42 17Z','#729d90')+R(34,43,32,27,'#e1b48a',11),[50,46]),
 A('mosaic','Milo Mosaico','Art & history','Individual pieces, big picture.','Tile by tile!','I’m falling to pieces.',R(18,17,64,64,'#d7c4a0',10)+R(23,22,17,17,'#d08e70',2)+R(43,22,34,17,'#88a69b',2)+R(23,42,17,34,'#8ea65f',2)+R(43,42,34,34,'#e9cb8c',3)+D('M43 64H77 M61 42V76','#c0a66b',2),[59,45]),
 A('fountain-pen','Fia Penna','Art & history','Writes her own history.','A fine point!','Inkredibly wrong.',P('M40 10H60L70 54 50 82 30 54Z','#687986')+P('M30 54L50 82 70 54 59 46 41 46Z','#d9bd81')+D('M50 66V80','#66563a',2)+R(34,31,32,26,'#dbe0c6',7)+D('M56 14h6v13','#d4b67d',3),[50,35]),
 // Animals, sea, mountains & adventure
 A('wolf','Lupo Lupetto','Nature','Rome’s loyal little wolf.','Top of the pack!','Howl of defeat.',P('M21 38L18 11 39 26 61 26 82 11 79 38Q86 67 50 81Q14 67 21 38Z','#a6aea3')+P('M27 31L24 19 35 28 M73 31L76 19 65 28','#c8a095')+P('M30 58Q50 43 70 58L50 78Z','#e6dfcf')+C(50,64,5,'#485b51'),[50,39]),
 A('cat','Gatto Giacomo','Nature','Sleeps through the hard questions.','Purr-fetto!','I demand a recount.',P('M20 37L17 12 39 29H61L83 12 80 37Q85 77 50 82Q15 77 20 37Z','#deaf74')+P('M23 33L24 20 35 30 M77 33L76 20 65 30','#e6b5a7')+D('M17 56l13 2m-13 6l13 -2m40 -4l13 -2m-13 8l13 2','#745c48',2)+P('M43 26l7 10 7 -10','#b88353'),[50,43]),
 A('donkey','Dante Asinello','Nature','Stubborn as a mountain trail.','Hee-haw, I win!','Not my finest bray.',E(50,51,25,31,'#b5ac9d')+P('M32 31Q13 2 25 8Q41 10 43 30 M57 30Q59 10 75 8Q87 2 68 31Z','#9e9f93')+E(50,67,20,13,'#e3c6ad')+D('M34 32l10 -5 6 5 6 -5 10 5','#766e62',3),[50,45]),
 A('dolphin','Delfina Delfino','Nature','Makes a splash.','Fin-tastic!','I’m all washed up.',P('M20 52Q24 24 57 26L70 14 68 30Q87 44 80 58L93 65 82 75 69 66Q48 79 25 65L12 57Z','#91c7ce')+P('M27 57Q49 73 70 62L62 80 35 76Z','#d4e3d7')+D('M27 37Q49 25 62 33','#d8efeb',3),[50,42]),
 A('octopus','Otto Polpo','Nature','Eight arms, one answer.','Eight ways to win!','I’m ink-redibly sad.',P('M18 53Q19 13 50 13Q81 13 82 53Q84 66 89 68Q92 80 78 80L67 68Q66 87 54 82L50 68Q42 87 33 80L30 68Q17 85 10 75Q18 66 18 53Z','#bb8bc3')+D('M24 70l5 3m9 1l3 4m19 -1l4 -4m10 -3l4 2','#e9c8d8',3),[50,40]),
 A('owl','Ornella Gufo','Nature','Night shift scholar.','Who’s the winner?','A hoot of shame.',P('M23 31L19 12 39 24H61L81 12 77 31Q88 76 50 83Q12 76 23 31Z','#ad8055')+E(50,52,25,29,'#e5c594')+E(37,43,13,17,'#eee1c4')+E(63,43,13,17,'#eee1c4')+P('M44 53L50 61 56 53Z','#d19748'),[50,38]),
 A('goat','Gigi Capra','Nature','King of the Dolomites.','Peak performance!','I’m feeling sheepish.',P('M29 25Q18 13 27 4Q28 15 43 23 M57 23Q72 15 73 4Q82 13 71 25Z','#b19878')+P('M28 35L13 31 19 45 30 47 M72 35L87 31 81 45 70 47Z','#c1ad92')+E(50,50,25,30,'#e3d6bf')+P('M42 71L50 84 58 71','#bcb4a1')+D('M36 32q14 -8 28 0','#b6aa90',3),[50,43]),
 A('mountain','Milo Monte','Nature','Summits are his specialty.','On top of the world!','Downhill from here.',P('M12 78L33 37 45 52 64 12 88 78Z','#819a8e')+P('M49 43L64 12 78 49 68 41 61 48 56 38Z','#edf1e1')+P('M20 62L33 37 45 52 40 56 32 50 29 59Z','#d8e5d7')+D('M21 78H80','#648377',3),[54,56]),
 A('starfish','Stella Marina','Nature','A seaside superstar.','I’m a star!','Lost my sparkle.',P('M50 9L61 33 88 35 69 55 76 82 50 68 24 82 31 55 12 35 39 33Z','#e8a27d')+D('M50 16l-2 13 M20 38l13 7m46 -7l-12 7m-35 19l-5 10m42 -10l5 10','#f5d6b5',3),[50,43]),
 A('swallow','Rina Rondine','Nature','Flying high above the piazza.','I’m soaring!','Grounded again.',P('M15 26L41 39 50 16 59 39 85 26 76 48 65 61 74 82 50 69 26 82 35 61 24 48Z','#527b85')+E(50,48,23,30,'#e5e7d7')+P('M36 29Q50 17 64 29L58 35 42 35Z','#b86b5c')+P('M45 59L50 64 55 59Z','#d5a65d'),[50,42])
];

const AVATARS=[
 {id:'pizza',name:'Pietro Pizza',quip:'Extra cheese, extra confidence.',good:'That’s amore!',bad:'I’ve been sliced!',mark:'✦'},
 {id:'espresso',name:'Enzo Espresso',quip:'Tiny cup. Big energy.',good:'Espressissimo!',bad:'Out of steam!',mark:'☕'},
 {id:'gelato',name:'Gina Gelato',quip:'Cool under pressure.',good:'Sweet victory!',bad:'I’m melting!',mark:'✦'},
 {id:'lemon',name:'Luigi Limone',quip:'The zest of the Amalfi Coast.',good:'Simply the zest!',bad:'That was sour!',mark:'✿'},
 {id:'tomato',name:'Tina Pomodoro',quip:'Saucy and unstoppable.',good:'Perfetto!',bad:'I’m tomato paste!',mark:'✦'},
 {id:'olive',name:'Olivia Oliva',quip:'Small but mighty.',good:'Olive this game!',bad:'In a pickle!',mark:'✧'},
 {id:'ravioli',name:'Rocco Ravioli',quip:'Stuffed with knowledge.',good:'Pasta la vista!',bad:'That’s im-pasta-ble!',mark:'✦'},
 {id:'cannoli',name:'Nico Cannoli',quip:'A very filling personality.',good:'Holy cannoli!',bad:'Crumbs!',mark:'✧'},
 ...EXTRA_AVATARS
];
const avatarInfo=id=>AVATARS.find(a=>a.id===id)||AVATARS[0];
let rankScreen=false;
let playerAvatar=avatarInfo(localStorage.getItem('italy-avatar')||AVATARS[parseInt(playerId.slice(-2),16)%AVATARS.length]?.id).id;
function cleanNickname(name){return String(name||'').replace(/[\uE000-\uF8FF]/g,'').trim().slice(0,23)}
function packName(name,avatar){return cleanNickname(name)+String.fromCharCode(0xE000+AVATARS.indexOf(avatarInfo(avatar)))}
function unpackName(raw){raw=String(raw||'');const code=raw.charCodeAt(raw.length-1)-0xE000;return {name:AVATARS[code]?cleanNickname(raw):raw.replace(/[\uE000-\uF8FF]/g,'').trim().slice(0,24),avatar:AVATARS[code]?.id||'pizza'}}
function mascot(id,mood='idle',size='medium'){
 const a=avatarInfo(id),motion=['happy','sad','champion','proud','nervous'].includes(mood)?mood:'idle',scale=['small','medium','large','picker'].includes(size)?size:'medium';
 return '<span class="mascot mascot-'+a.id+' '+(a.art?'mascot-custom ':'')+'mascot-'+motion+' mascot-'+scale+'" role="img" aria-label="'+a.name+(motion==='idle'?'':', '+(motion==='sad'?'disappointed':motion==='nervous'?'nervous':'celebrating'))+'"><span class="mascot-ground"></span><span class="mascot-puppet"><span class="mascot-arm left"></span><span class="mascot-arm right"></span><span class="mascot-foot left"></span><span class="mascot-foot right"></span>'+(a.art?'<svg class="mascot-art" viewBox="0 0 100 100" aria-hidden="true">'+a.art+'</svg>':'<span class="mascot-body"><span class="mascot-detail"></span></span>')+'<span class="mascot-face" '+(a.art?'style="--fx:'+a.face[0]+'%;--fy:'+a.face[1]+'%"':'')+'><i class="eye left"></i><i class="eye right"></i><i class="cheek left"></i><i class="cheek right"></i><i class="mouth"></i></span><span class="mascot-accent"></span></span>'+(motion==='happy'||motion==='champion'?'<span class="mascot-spark one">✦</span><span class="mascot-spark two">✧</span>':motion==='sad'?'<span class="mascot-tear">💧</span>':'')+'</span>';
}
function rankOf(list,p,before=false){
 const points=x=>x.score-(before?(x.last||0):0);
 return 1+list.filter(x=>points(x)>points(p)).length;
}
function rankShift(list,p){return rankOf(list,p,true)-rankOf(list,p)}
function rankMovement(list,p){
 const diff=rankShift(list,p);return diff>0?'<span class="rank-move up">↑ '+diff+'</span>':diff<0?'<span class="rank-move down">↓ '+(-diff)+'</span>':'<span class="rank-move steady">—</span>';
}
function rankMood(list,p,final=false){const rank=rankOf(list,p);if(final)return rank===1?'champion':rank<=3?'proud':'sad';return p.correct?(rankShift(list,p)<0?'nervous':'happy'):p.last>0?'proud':'sad'}
function rankDisplay(list,p,showMove=false){const rank=rankOf(list,p),tied=list.filter(x=>x.score===p.score).length>1;return '<span class="rank-number">'+(tied?'T':'')+'#'+rank+'</span>'+(showMove?rankMovement(list,p):'')}
function mascotCard(p,mood='idle',sub=''){return '<div class="player mascot-member">'+mascot(p.avatar,mood,'small')+'<div><strong>'+esc(p.name)+'</strong><small>'+esc(sub||avatarInfo(p.avatar).name)+'</small></div></div>'}
function reactionPhrase(p){return !p.correct&&p.last>0?'Not bad!':avatarInfo(p.avatar)[p.correct?'good':'bad']}
function personalRank(list,p,showMove=false){return '<div class="rank-personal">'+rankDisplay(list,p,showMove)+'<span>of '+list.length+'<small>'+p.score.toLocaleString()+' total pts</small></span></div>'}
function podiumView(list){
 const sorted=[...list].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)),top=sorted.slice(0,3);
 return '<div class="character-podium">'+top.map(p=>{let rank=rankOf(list,p);return '<div class="podium-person place-'+Math.min(rank,3)+'">'+mascot(p.avatar,rank===1?'champion':'proud','large')+'<div class="podium-plinth"><span class="podium-medal">'+(rank===1?'🥇':rank===2?'🥈':'🥉')+'</span><strong>'+esc(p.name)+'</strong><span>'+p.score.toLocaleString()+' pts</span></div></div>'}).join('')+'</div>'
}

const toast=t=>{const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',3400)};
const brand=(hideFlag=false)=>'<div class="brand">'+(hideFlag?'':'<span class="flag" aria-label="Italian flag"></span>')+'<span>ITALY <b>QUEST</b></span></div>';
const flagChallenge=(type,phase)=>type==='flag'&&(phase==='question'||phase==='reveal');
const neutralFavicon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="8" fill="#143d38"/><text x="24" y="34" text-anchor="middle" font-family="Georgia,serif" font-size="34" fill="#fffaf0">Q</text></svg>');
let regularFavicon;
function setFlagPrivacy(hideFlag){const icon=$('link[rel="icon"]');if(!icon)return;regularFavicon??=icon.getAttribute('href');const href=hideFlag?neutralFavicon:regularFavicon;if(icon.getAttribute('href')!==href)icon.setAttribute('href',href)}
const head=(extra='',hideFlag=false)=>{setFlagPrivacy(hideFlag);return '<header>'+brand(hideFlag)+'<div class="row">'+extra+'</div></header>'};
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
function choiceResult(q,value){
 if(allRequired(q)){if(typeof value!=='string'||!/^M:[A-D]{1,4}$/.test(value))return null;const letters=[...value.slice(2)];if(new Set(letters).size!==letters.length)return null;const key=choiceLetters(q),hits=letters.filter(c=>key.includes(c)).length,misses=letters.length-hits;return {correct:hits===key.length&&misses===0,units:Math.max(0,hits-misses)}}
 if(!Number.isInteger(value)||value<0||value>3)return null;const correct=correctChoices(q).includes(value);return {correct,units:correct?1:0}
}
function scoreChoice(q,value){return choiceResult(q,value)?.correct??null}
function normalized(q){return {lineupVersion:q.lineupVersion===4?4:undefined,drawType:Object.hasOwn(DRAW_TYPES,q.drawType)?q.drawType:'',photoMode:!['location','gif'].includes(q.kind)&&q.photoMode==='appearing'?'appearing':'instant',enabled:q.enabled!==false,selectionMode:q.selectionMode===true,photoName:String(q.photoName||'').slice(0,200),question:String(q.question||'').slice(0,240),kind:['gif','location','text'].includes(q.kind)?q.kind:'choice',pin:normalizePin(q.pin),pinRadius:Math.min(.30,Math.max(.025,Number(q.pinRadius)||.10)),options:Array.from({length:4},(_,i)=>String(q.options?.[i]||'').slice(0,120)),correct:correctChoices(q)[0]??0,correctChoices:correctChoices(q),choiceMode:q.choiceMode==='any'?'any':'all',seconds:!['location','gif'].includes(q.kind)&&q.photoMode==='appearing'?20:Math.min(180,Math.max(10,Number(q.seconds)||(q.kind==='gif'?90:30)))|0,photo:safePhoto(q.photo),reveal:String(q.reveal||'').slice(0,160),fact:String(q.fact||'').slice(0,500),aliases:String(q.aliases||'').slice(0,400)}}
function valid(q){if(drawingType(q))return true;if(q.kind==='gif')return !!(q.photo&&q.question.trim());if(q.kind==='location')return !!(q.photo&&q.question.trim()&&normalizePin(q.pin));if(q.photoMode==='appearing'&&!q.photo)return false;return q.question.trim()&&(q.kind==='choice'?correctChoices(q).length>0&&q.options.every(x=>x.trim())&&new Set(q.options.map(x=>x.trim().toLowerCase())).size===4:!!(q.aliases.trim()||q.reveal.trim()))}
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
let soloTest=null;
let practiceDeck=[],sessionPinPhotos=new Map(),lastPinImageRound=-1;
const gameDeck=()=>soloTest?soloTest.deck:[...practiceDeck,...activeDeck()];
const practicing=()=>round>=0&&round<practiceDeck.length;
const hostRoundLabel=()=>practicing()?'Practice '+(round+1)+' / '+practiceDeck.length:'Round '+(round-practiceDeck.length+1)+' / '+activeDeck().length;
const playerRoundLabel=s=>s.practice?'Practice '+(s.round+1)+' / '+s.practiceCount:'Round '+(s.round-(s.practiceCount||0)+1)+' / '+(s.total-(s.practiceCount||0));
function blank(){return normalized({question:'',seconds:30,options:['','','',''],correct:0,enabled:true,selectionMode:true})}
function home(){role='';practiceDeck=[];sessionPinPhotos.clear();stopOnline();app.dataset.view='home';app.innerHTML=head()+'<section class="panel hero"><div><div class="eyebrow">IL GRANDE VIAGGIO</div><h1>Italy<br><em>Quest.</em></h1><p>One big screen. Everyone’s phone. How well do you know the places, people and stories behind the pictures?</p><div class="row"><button class="accent" id="host">Host a game →</button><button id="join">Join a game</button><button class="ghost" id="edit">Build your quiz</button><button id="soloHome">Test quiz</button></div><div class="home-drop-hint"><span class="drop-mini-icon">＋</span> Drag photos anywhere on this page to build your quiz.</div></div><div class="map-poster"><div class="map-title"><span>ITALIA</span><small>47° N — 36° N</small></div>'+italyMap()+'<div class="map-caption"><strong>La dolce vita.</strong><span>From the Alps to Sicily</span></div></div></section><footer>'+ (mode==='lan'?'Local Wi-Fi mode • no internet needed':'Online mode • dedicated room server')+'</footer>';$('#host').onclick=setup;$('#join').onclick=joinForm;$('#edit').onclick=editor;$('#soloHome').onclick=soloSetup}
function setup(){app.dataset.view='setup';app.innerHTML=head('<button id="back" class="ghost">Home</button>')+'<section class="panel stack"><h2>Ready for game night?</h2><div class="grid2"><div class="panel stack"><h3>Your lineup</h3><div class="stat">'+activeDeck().length+' rounds</div><p class="muted">'+activeDeck().filter(q=>q.photoMode==='appearing').length+' appearing photos · '+activeDeck().filter(drawingType).length+' drawing challenges</p><button id="edit">Edit & arrange rounds</button><button id="soloSetup">Test quiz on this device</button></div><div class="panel stack"><h3>Connect your players</h3><p>Players join with their phones. Wi-Fi or cellular internet works in online mode.</p><button class="primary" id="start">Create room</button></div></div></section>';$('#back').onclick=home;$('#edit').onclick=editor;$('#soloSetup').onclick=()=>startSoloTest(activeDeck(),'setup');$('#start').onclick=async()=>{if(!activeDeck().length||!activeDeck().every(valid)){toast('Include at least one round and complete the answers for every included round.');editor();return}$('#start').disabled=true;$('#start').textContent='Creating room…';try{await startHost()}catch(e){role='';stopOnline();toast(e.message);setup()}}}
function editor(){role='editor';app.dataset.view='editor';app.innerHTML=head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><div class="row between"><div><div class="eyebrow">Quiz workshop</div><h2>Make it personal.</h2></div><div class="row"><button id="jumpOrder" class="primary">Arrange rounds ↓</button><button class="accent" id="soloEditor">Test quiz</button><button id="import">Import quiz</button><button id="export">Export quiz</button><input type="file" id="importFile" accept=".json,application/json" class="hidden"></div></div><p class="muted">Select the photos to play, choose their reveal mode, then arrange your rounds below. Photos stay on this device except Spot the Location and GIF Reaction images, which are shared with players during those rounds.</p><details class="gif-provider-settings" id="gifProviderSettings" '+(!giphyWebKey()&&deck.some(q=>q.kind==='gif')?'open':'')+'><summary>GIF search settings — '+(giphyWebKey()?'Full library enabled':'Unlock the full GIF library')+'</summary><div class="stack"><p>Give everyone the complete GIPHY catalog inside the game: millions of GIFs, actors, movie moments and niche reactions. <a href="https://developers.giphy.com/dashboard/" target="_blank" rel="noopener noreferrer">Create a free GIPHY Web API key</a> (choose API, not SDK), then paste it here once. A free beta key allows 100 API calls per hour; players do not need accounts. This public browser key is visible to active room participants; never enter a password or private server key.</p><label for="gifApiKey">GIPHY Web API key</label><div class="gif-key-row"><input id="gifApiKey" type="password" autocomplete="off" placeholder="Enter your Web API key" value="'+esc(giphyWebKey())+'"><button id="gifSaveKey" class="primary">Test &amp; enable</button><button id="gifClearKey" class="ghost">Remove</button></div><small id="gifKeyState">'+(giphyWebKey()?'Full GIPHY search enabled for this host.':'Full website search and link import available; enable a key for in-game results.')+'</small></div></details><section id="gallery" class="photo-library"></section><section id="roundOrder" class="round-order"></section><div id="editList"></div><div class="toolbar row"><button class="primary" id="add">+ Add text question</button><button id="save">Save quiz</button><button class="accent" id="play">Play this quiz</button><button id="soloBottom">Test quiz on this device</button><button class="danger" id="reset">Restore sample</button></div></section>';$('#soloEditor').onclick=$('#soloBottom').onclick=()=>startSoloTest(activeDeck(),'editor');$('#gifSaveKey').onclick=async()=>{const key=cleanGiphyKey($('#gifApiKey').value),btn=$('#gifSaveKey'),status=$('#gifKeyState');if(!key){toast('Enter a GIPHY Web API key, not a password.');return}btn.disabled=true;status.textContent='Checking GIPHY connection…';try{await fetchGiphy(key,'denzel',0,1,typeof AbortSignal.timeout==='function'?AbortSignal.timeout(10000):undefined);localStorage.setItem('italy-giphy-web-key',key);status.textContent='Connected! Full GIPHY catalog enabled for all players.';$('#gifProviderSettings summary').textContent='GIF search settings — Full library enabled';toast('Full GIF search enabled.')}catch(e){status.textContent=e.message||'Could not connect. Check the key and internet connection.'}finally{btn.disabled=false}};$('#gifClearKey').onclick=()=>{localStorage.removeItem('italy-giphy-web-key');$('#gifApiKey').value='';$('#gifKeyState').textContent='Full website search and link import available; enable a key for in-game results.';$('#gifProviderSettings summary').textContent='GIF search settings — Unlock the full GIF library'};$('#jumpOrder').onclick=()=>$('#roundOrder').scrollIntoView({behavior:'smooth',block:'start'});$('#back').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}saveDeck();home()};$('#add').onclick=()=>{if(addRound('choice'))$('#editList').lastElementChild.scrollIntoView({behavior:'smooth',block:'start'})};$('#save').onclick=async()=>{if(await saveDeck())toast('Quiz saved on this device.')};$('#play').onclick=async()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}await saveDeck();setup()};$('#reset').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}if(confirm('Replace your current quiz with the sample? Export a copy first if needed.')){deck=sampleLineup();renderEdits();saveDeck()}};$('#export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:4,title:'Italy Quest',rounds:deck})],{type:'application/json'}));a.download='italy-quest-quiz.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$('#import').onclick=()=>{if(batchUploading){toast('Wait for the photo upload to finish.');return}$('#importFile').click()};$('#importFile').onchange=async e=>{try{let file=e.target.files[0];if(!file)return;if(file.size>250e6)throw Error('Quiz file is too large.');let obj=JSON.parse(await file.text());let rounds=Array.isArray(obj)?obj:obj.rounds;if(!Array.isArray(rounds)||rounds.length>LIBRARY_LIMIT)throw Error('Invalid quiz file.');deck=obj.version===4?rounds.map(normalized):migrateLineup(rounds.map(normalized));renderEdits();await saveDeck();toast('Quiz imported!')}catch(e){toast(e.message)}};renderEdits()}
const LIBRARY_LIMIT=150;
const DRAW_TYPES={italy:{title:'Draw Italy',prompt:'Draw Italy from memory!',hint:'Sketch the boot, Sicily and Sardinia. North at the top.'},flag:{title:'Draw the Italian Flag',prompt:'Draw the Italian flag from memory!',hint:'Draw the flag from memory. Switch colors freely, paint with Brush or fill areas using the Fill bucket.'},david:{title:'Draw the Statue of David',prompt:'Draw the Statue of David from memory!',hint:'Sketch Michelangelo’s David: pose, silhouette and proportions. No need for fine detail.'}};
const MAIN_DRAW_TYPES=Object.keys(DRAW_TYPES);
Object.assign(DRAW_TYPES,{practiceHouse:{title:'Draw a little house',prompt:'Practice: draw a little house!',hint:'Sketch a house with a triangular roof, a door and a window.'},practiceBoat:{title:'Draw a sailboat',prompt:'Practice: draw a sailboat!',hint:'Sketch the hull, mast and two sails.'},practiceFlag:{title:'Draw the French Flag',prompt:'Practice: draw the French flag!',hint:'Draw the French flag from memory. Try switching colors and the Fill bucket.'}});
const isFlagType=t=>t==='flag'||t==='practiceFlag';
const drawingType=q=>Object.hasOwn(DRAW_TYPES,q?.drawType)?q.drawType:'';
const roundLabel=q=>drawingType(q)?DRAW_TYPES[q.drawType].title:q.kind==='gif'?'GIF Reaction':q.kind==='location'?'Spot the Location':q.photoMode==='appearing'?'Appearing Photo':q.photo?'Photo question':q.kind==='text'?'Write-in question':'Multiple choice';
const roundTitle=q=>drawingType(q)?DRAW_TYPES[q.drawType].title:q.question||q.photoName||'Untitled question';
function newRound(type='choice'){
 if(type.startsWith('draw-')){const t=type.slice(5);if(Object.hasOwn(DRAW_TYPES,t))return normalized({drawType:t,kind:'text',question:DRAW_TYPES[t].prompt,seconds:60,enabled:true,selectionMode:true,lineupVersion:4})}
 return normalized({kind:type==='gif'?'gif':type==='location'?'location':type==='text'?'text':'choice',question:type==='gif'?'Find the funniest GIF reaction to this photo!':type==='appearing'?'What is this a photo of?':'',photoMode:type==='appearing'?'appearing':'instant',seconds:type==='gif'?90:type==='appearing'?20:30,enabled:true,selectionMode:true,lineupVersion:4})
}
function migrateLineup(rounds){
 let base=upgradeDeck(rounds);if(base.some(q=>q.lineupVersion===4))return base;
 return [...base.map(q=>({...q,lineupVersion:4})),...MAIN_DRAW_TYPES.map(t=>newRound('draw-'+t))]
}
function sampleLineup(){return migrateLineup(structuredClone(defaults))}
function addRound(type,after){
 if(deck.length>=LIBRARY_LIMIT){toast('The library is full. Delete an unused entry first.');return false}
 
 const q=newRound(type),index=after===undefined?deck.length:after+1;deck.splice(index,0,q);renderEdits();saveDeck();return true
}
function moveTo(i,position){
 const indices=deck.map((q,j)=>q.enabled!==false?j:-1).filter(j=>j>=0),at=indices.indexOf(i);if(at<0||!Number.isInteger(position)||position<0||position>=indices.length||position===at)return;
 const ordered=indices.map(j=>deck[j]);ordered.splice(position,0,ordered.splice(at,1)[0]);indices.forEach((j,k)=>deck[j]=ordered[k]);
}
function insertControl(after){return '<select class="insert-round" data-after="'+after+'" aria-label="Insert round"><option value="">＋ Insert round here</option><option value="choice">Multiple choice</option><option value="text">Write-in question</option><option value="appearing">Appearing Photo (upload photo)</option><option value="location">Spot the Location (tap image)</option><option value="gif">GIF Reaction (photo + voting)</option><option value="draw-italy">Draw Italy</option><option value="draw-flag">Draw Italian Flag</option><option value="draw-david">Draw Statue of David</option></select>'}
function photoModeSelect(q,attr='data-field="photoMode"'){return '<select '+attr+' aria-label="Photo reveal mode"><option value="gif" '+(q.kind==='gif'?'selected':'')+'>GIF Reaction</option><option value="location" '+(q.kind==='location'?'selected':'')+'>Spot the Location</option><option value="instant" '+(!['location','gif'].includes(q.kind)&&q.photoMode!=='appearing'?'selected':'')+'>Instant photo</option><option value="appearing" '+(q.photoMode==='appearing'?'selected':'')+'>Appearing Photo</option></select>'}
function setPhotoMode(q,mode){if(mode==='gif'){if(q.kind!=='gif'){q.seconds=90;q.question='Find the funniest GIF reaction to this photo!'}q.kind='gif';q.photoMode='instant';return}if(mode==='location'){q.kind='location';q.photoMode='instant';q.pin=normalizePin(q.pin);q.pinRadius=Math.min(.30,Math.max(.025,Number(q.pinRadius)||.10));return}if(['location','gif'].includes(q.kind))q.kind='choice';q.photoMode=mode==='appearing'?'appearing':'instant';if(q.photoMode==='appearing'){q.seconds=20;if(!q.question.trim())q.question='What is this a photo of?'}}
function renderEdits(){
 const list=$('#editList'),lineup=deck.map((q,i)=>({q,i})).filter(({q})=>q.enabled!==false);
 const order=$('#roundOrder');if(order){
 order.innerHTML='<div class="lineup-heading row between"><div><h2>Game lineup</h2><p class="muted">Drag the handle or use the position menu. Insert any type between rounds.</p></div><span class="round-count">'+lineup.length+' '+(lineup.length===1?'round':'rounds')+'</span></div>'+insertControl(-1)+lineup.map(({q,i},j)=>'<div class="lineup-row" data-order="'+i+'"><button class="drag-handle" draggable="true" aria-label="Drag round '+(j+1)+'">⠿</button><span class="lineup-number">'+String(j+1).padStart(2,'0')+'</span>'+(q.photo?'<img src="'+q.photo+'" alt="" loading="lazy">':'<span class="lineup-icon">'+(drawingType(q)?'✎':'?')+'</span>')+'<div class="lineup-title"><small>'+roundLabel(q)+' · '+q.seconds+'s</small><strong>'+esc(roundTitle(q))+'</strong></div><select class="move-position" data-move="'+i+'" aria-label="Move round '+(j+1)+' to position">'+lineup.map((_,k)=>'<option value="'+k+'" '+(k===j?'selected':'')+'>#'+(k+1)+'</option>').join('')+'</select><button class="ghost" data-edit="'+i+'">Edit</button><button class="ghost" data-skip="'+i+'" aria-label="Remove round '+(j+1)+' from lineup">×</button></div>'+insertControl(i)).join('');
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
 const draw=drawingType(q),appear=q.photoMode==='appearing',pin=q.kind==='location',gif=q.kind==='gif';
 return '<article class="editrow" data-i="'+i+'"><div class="row between"><div class="row"><h3>Round '+(j+1)+' · '+roundLabel(q)+'</h3><span class="round-state '+(valid(q)?'is-ready':'is-draft')+'">'+(valid(q)?'Ready':'Needs answer')+'</span></div><div class="row"><button data-action="up" '+(j===0?'disabled':'')+'>↑</button><button data-action="down" '+(j===lineup.length-1?'disabled':'')+'>↓</button><button data-action="test" class="ghost">Test round</button><button data-action="toggle" class="ghost">Remove from lineup</button><button class="danger" data-action="remove">Delete</button></div></div>'+(draw?'<div class="editor-grid"><div class="draw-config"><span class="lineup-icon">✎</span><h3>'+esc(DRAW_TYPES[draw].title)+'</h3><p>'+esc(DRAW_TYPES[draw].hint)+'</p></div><div><label>Drawing challenge</label><select data-field="drawType">'+MAIN_DRAW_TYPES.map(t=>'<option value="'+t+'" '+(t===draw?'selected':'')+'>'+DRAW_TYPES[t].title+'</option>').join('')+'</select><label>Time limit (seconds)</label><input type="number" min="10" max="180" data-field="seconds" value="'+q.seconds+'"><p class="muted">Everyone draws on their phones, then the TV presents each entry and judges accuracy.</p></div></div>':'<div class="editor-grid"><div><label>Photo '+(pin||gif?'(required)':'(optional)')+'</label>'+(q.photo?(pin?pinEditorPhoto(q):'<img class="thumb" src="'+q.photo+'" alt="Round photo">')+'<button data-action="clear">Remove photo</button>':'<div class="thumb center" style="display:grid;place-items:center">No photo yet</div>')+'<input type="file" data-field="photo" accept="image/*,.heic,.heif,.img">'+(q.photo||appear||gif?'<label>Photo reveal mode</label>'+photoModeSelect(q):'')+'<label>Time limit (seconds)</label><input type="number" min="10" max="180" data-field="seconds" value="'+(appear?20:q.seconds)+'" '+(appear?'disabled':'')+'>'+(appear?'<p class="muted">The picture starts pixelated; random sections become clear over 20 seconds. Fast correct guesses earn more points.</p>':'')+'</div><div><label>Question</label><input data-field="question" maxlength="240" value="'+esc(q.question)+'"><label>Answer type</label><select data-field="kind" aria-label="Answer type"><option value="choice" '+(q.kind==='choice'?'selected':'')+'>Multiple choice</option><option value="text" '+(q.kind==='text'?'selected':'')+'>Type the answer</option><option value="location" '+(pin?'selected':'')+'>Spot the Location (tap image)</option><option value="gif" '+(gif?'selected':'')+'>GIF Reaction</option></select>'+(gif?'<div class="result"><strong>Find · reveal · vote</strong><p>Players pick one animated GIF for this photo, see everyone’s anonymous entries on the TV, then vote for a favorite. One point per vote; no self-votes.</p><p class="muted">Selection uses the time limit at left. Voting lasts 30 seconds. GIF search requires internet.</p></div>':pin?'<label>Target tolerance</label><input type="range" min="2.5" max="30" step="0.5" data-field="pinRadius" value="'+(q.pinRadius*100)+'"><small id="pinTolerance">'+Math.round(q.pinRadius*100)+'% of the shorter image side</small><p class="muted">Tap the photo to set the correct location. This photo is shared with players in the room during the round.</p>':q.kind==='choice'?q.options.map((x,j)=>'<label>Option '+ABC[j]+'</label><div class="row correct-option"><label class="answer-check"><input type="checkbox" data-field="correct" value="'+j+'" '+(correctChoices(q).includes(j)?'checked':'')+' aria-label="Option '+ABC[j]+' is correct"><span>Correct</span></label><input data-option="'+j+'" aria-label="Option '+ABC[j]+' text" value="'+esc(x)+'" maxlength="120"></div>').join('')+'<small>Check one or more correct answers.</small><label>When multiple answers are correct</label><select data-field="choiceMode" aria-label="Multiple correct answer rule"><option value="all" '+(q.choiceMode!=='any'?'selected':'')+'>Select all that apply (points per correct answer)</option><option value="any" '+(q.choiceMode==='any'?'selected':'')+'>Any one correct answer earns points</option></select>' :'<label>Accepted answers (separate variants with |)</label><input data-field="aliases" placeholder="Florence | Firenze" value="'+esc(q.aliases)+'">')+(gif?'':'<label>Reveal title (optional)</label><input data-field="reveal" value="'+esc(q.reveal)+'"><label>Fun fact or explanation (optional)</label><textarea data-field="fact" rows="2">'+esc(q.fact)+'</textarea>')+'</div></div>')+'</article>'
 }).join(''):'<div class="empty-lineup"><h3>No rounds selected yet</h3><p>Choose photos or insert a new round above.</p></div>');
 for(const el of list.querySelectorAll('[data-i]')){
  let i=+el.dataset.i,q=deck[i];el.oninput=e=>{let f=e.target.dataset.field,o=e.target.dataset.option;if(o!==undefined)q.options[+o]=e.target.value;else if(f&&!['photo','kind','correct','photoMode','drawType','choiceMode'].includes(f))q[f]=f==='pinRadius'?+e.target.value/100:f==='seconds'?+e.target.value:e.target.value;if(f==='pinRadius'){updateEditorPin(el,q);const label=el.querySelector('#pinTolerance');if(label)label.textContent=Math.round(q.pinRadius*100)+'% of the shorter image side'}};
  el.onchange=async e=>{let f=e.target.dataset.field;if(f==='kind'){if(e.target.value==='gif')setPhotoMode(q,'gif');else{q.kind=e.target.value;if(q.kind==='location')setPhotoMode(q,'location')}renderEdits()}else if(f==='photoMode'){setPhotoMode(q,e.target.value);renderEdits()}else if(f==='drawType'){q.drawType=e.target.value;q.question=DRAW_TYPES[q.drawType].prompt;renderEdits()}else if(f==='correct')toggleCorrect(q,+e.target.value,e.target.checked);else if(f==='choiceMode')q.choiceMode=e.target.value;else if(f==='seconds'){q.seconds=normalized(q).seconds;e.target.value=q.seconds}else if(f==='photo'&&e.target.files[0]){try{q.photo=await photoData(e.target.files[0]);q.pin=null;q.selectionMode=true;q.photoName=e.target.files[0].name;renderEdits();toast('Photo added.')}catch(err){toast(err.message)}}refreshRoundStatus(el,i);const row=order?.querySelector('[data-order="'+i+'"]');if(row){row.querySelector('.lineup-title strong').textContent=roundTitle(q);row.querySelector('.lineup-title small').textContent=roundLabel(q)+' · '+q.seconds+'s'}renderGallery();await saveDeck()};
  const pinImage=el.querySelector('[data-pin-editor]');if(pinImage)pinImage.onclick=e=>{if(!pinImage.naturalWidth)return;q.pin=pointOnImage(e,pinImage);q.pin.aspect=pinImage.naturalWidth/pinImage.naturalHeight;updateEditorPin(el,q);refreshRoundStatus(el,i);renderGallery();saveDeck()};if(pinImage)pinImage.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)){e.preventDefault();if(!pinImage.naturalWidth)return;const k=q.pin||{x:.5,y:.5};q.pin={x:clamp01(k.x+({ArrowLeft:-.02,ArrowRight:.02}[e.key]||0)),y:clamp01(k.y+({ArrowUp:-.02,ArrowDown:.02}[e.key]||0)),aspect:pinImage.naturalWidth/pinImage.naturalHeight};updateEditorPin(el,q);refreshRoundStatus(el,i);renderGallery();saveDeck()}};
  el.onclick=e=>{const a=e.target.dataset.action;if(!a)return;if(a==='test'){startSoloTest([q],'editor');return}if(a==='remove'){if(!confirm('Delete this round and its photo from your quiz?'))return;deck.splice(i,1)}if(a==='toggle')q.enabled=false;if(a==='up')moveRound(i,-1);if(a==='down')moveRound(i,1);if(a==='clear'){q.photo='';q.pin=null;q.photoName='';q.photoMode='instant'}renderEdits();saveDeck()}
 }
 renderGallery();
}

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
 return '<article class="contact-card '+(marked?'selected-photo':'')+'"><button class="contact-image" data-gallery="select" data-index="'+i+'" aria-label="'+(marked?'Remove from game':'Add to game')+' photo '+(i+1)+'" aria-pressed="'+marked+'"><img src="'+q.photo+'" alt="'+esc(q.photoName||'Photo for round '+(i+1))+'" loading="lazy"><span class="selection-check">'+(marked?'✓':'')+'</span>'+(marked?'<span class="photo-round-number">'+number+'</span>':'')+'</button><div class="contact-meta"><div class="photo-name" title="'+esc(q.photoName||'Photo '+(i+1))+'">'+esc(q.photoName||'Photo '+(i+1))+'</div><div class="row gallery-card-state"><span class="round-state '+(marked?(valid(q)?'is-ready':'is-draft'):'is-off')+'">'+(marked?(valid(q)?'Ready':'Needs answer'):'Not selected')+'</span></div>'+(marked?photoModeSelect(q,'data-gallery-mode="'+i+'"'):'')+'<div class="row contact-actions"><button data-gallery="edit" data-index="'+i+'">'+(marked?'Edit round '+number:'Use photo')+'</button><button class="danger" data-gallery="delete" data-index="'+i+'" '+(batchUploading?'disabled':'')+' aria-label="Delete photo '+(i+1)+'">Delete</button></div></div></article>'
 }).join('')+'</div>':'<p class="muted empty-gallery">Your uploaded photographs appear here. Select any photo to create a round.</p>')+
 (textEntries.length?'<details id="textLibrary" class="text-library" '+(textLibraryOpen?'open':'')+'><summary>Optional non-photo rounds ('+textEntries.filter(({q})=>q.enabled!==false).length+' included)</summary><div class="stack">'+textEntries.map(({q,i})=>'<div class="row between"><span>'+esc(roundTitle(q))+'</span><button data-text-round="'+i+'" aria-pressed="'+(q.enabled!==false)+'" class="'+(q.enabled!==false?'primary':'ghost')+'">'+(q.enabled!==false?'✓ Included':'Include')+'</button></div>').join('')+'</div></details>':'');
 $('#bulkButton').onclick=()=>$('#bulkPhotos').click();$('#bulkPhotos').onchange=e=>{bulkUpload([...e.target.files]);e.target.value=''};
 function update(){renderEdits();saveDeck()}
 function remove(targets){if(batchUploading||!targets.length)return;if(!confirm('Delete '+targets.length+' photo(s) and any associated questions? Your original files and text-only questions stay safe.'))return;const n=removePhotoRounds(targets);renderEdits();saveDeck().then(saved=>{if(saved)toast(n+' photo(s) deleted.')})}
 if(entries.length){
  $('#selectAll').onclick=()=>{entries.forEach(({q})=>{q.enabled=true;q.selectionMode=true});update()};
  $('#clearSelection').onclick=()=>{entries.forEach(({q})=>{q.enabled=false;q.selectionMode=true});update()};
  $('#deleteSelected').onclick=()=>remove(selectedPhotos());
  $('#deleteAllPhotos').onclick=()=>remove(entries.map(({q})=>q));
  gallery.querySelectorAll('[data-gallery]').forEach(button=>button.onclick=()=>{let i=+button.dataset.index,q=deck[i];if(!q)return;switch(button.dataset.gallery){case'select':selectPhoto(q);update();break;case'edit':if(q.enabled===false){selectPhoto(q);update()}document.querySelector('[data-i="'+i+'"]')?.scrollIntoView({behavior:'smooth',block:'start'});break;case'delete':remove([q]);break}})
 }
 for(const el of gallery.querySelectorAll('[data-gallery-mode]'))el.onchange=()=>{setPhotoMode(deck[+el.dataset.galleryMode],el.value);update()};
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
  if(deck.length>=LIBRARY_LIMIT){overLimit+=uploadQueue.length;uploadQueue.length=0;break}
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
const isDrawing=()=>!!drawingType(gameDeck()[round]);
const gameTotal=()=>gameDeck().length;
const currentQuestion=()=>gameDeck()[round];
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
const FLAG_PALETTE_ORDER=[4,3,5,2,6,1]; // Never display the answer as adjacent swatches.
// A flag is a 21 × 14 art board with a palette index in each cell. Two
// 3-bit indices fit each wire character, so a complete painted flag is 149 chars.
const FLAG_W=21, FLAG_H=14, FLAG_SIZE=FLAG_W*FLAG_H;
let flagBoard=new Uint8Array(FLAG_SIZE),flagUndo=[],flagTool='brush';
function flagInk(board=flagBoard){return board.some(c=>c!==0)}
function flagCell(x,y){return [Math.min(FLAG_W-1,Math.max(0,Math.floor(x*FLAG_W))),Math.min(FLAG_H-1,Math.max(0,Math.floor(y*FLAG_H)))]}
function flagPaintLine(board,a,b,color){let [x,y]=a,[x2,y2]=b,dx=Math.abs(x2-x),dy=-Math.abs(y2-y),sx=x<x2?1:-1,sy=y<y2?1:-1,err=dx+dy;for(;;){board[y*FLAG_W+x]=color;if(x===x2&&y===y2)break;const e=2*err;if(e>=dy){err+=dy;x+=sx}if(e<=dx){err+=dx;y+=sy}}}
function flagFlood(board,x,y,color){const i=y*FLAG_W+x,old=board[i];if(old===color)return false;const queue=[i];board[i]=color;for(let j=0;j<queue.length;j++){const p=queue[j],px=p%FLAG_W,py=Math.floor(p/FLAG_W);for(const n of [px>0?p-1:-1,px<FLAG_W-1?p+1:-1,py>0?p-FLAG_W:-1,py<FLAG_H-1?p+FLAG_W:-1])if(n>=0&&board[n]===old){board[n]=color;queue.push(n)}}return true}
function encodeFlag(board){let out='F:';for(let i=0;i<FLAG_SIZE;i+=2)out+=DRAW_ALPHABET[(board[i]<<3)|board[i+1]];return out}
function decodeFlag(value){if(value.length!==2+FLAG_SIZE/2||!/^F:[A-Za-z0-9_-]+$/.test(value))return null;const board=new Uint8Array(FLAG_SIZE);for(let i=0;i<FLAG_SIZE;i+=2){const n=DRAW_ALPHABET.indexOf(value[2+i/2]);board[i]=n>>3;board[i+1]=n&7;if(board[i]>6||board[i+1]>6)return null}return flagInk(board)?Object.assign([],{flagCells:board}):null}
function resetFlag(){flagBoard=new Uint8Array(FLAG_SIZE);flagUndo=[];flagTool='brush';drawColor=6}
function saveFlagUndo(){flagUndo.push(flagBoard.slice());if(flagUndo.length>60)flagUndo.shift()}
function flagCellsAccuracy(board,palette=[1,2,3]){let xmin=FLAG_W,xmax=-1,ymin=FLAG_H,ymax=-1;for(let y=0;y<FLAG_H;y++)for(let x=0;x<FLAG_W;x++)if(board[y*FLAG_W+x]){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)}
 const w=xmax-xmin+1,h=ymax-ymin+1;if(w<3||h<2)return 0;let correct=0,used=0;for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){const color=board[y*FLAG_W+x],expected=palette[Math.min(2,Math.floor((x-xmin+.5)*3/w))];if(color)used++;if(color===expected)correct++}
 const ratio=Math.exp(-Math.abs(Math.log((w/h)/1.5))*.8),accuracy=correct/(w*h),coverage=used/(w*h);
 return Math.round(1000*(.15*ratio+.75*accuracy+.1*coverage)*(correct?1:.2))/10
}
function flagSVG(board){let rects='';for(let y=0;y<FLAG_H;y++)for(let x=0;x<FLAG_W;){const color=board[y*FLAG_W+x];let end=x+1;while(end<FLAG_W&&board[y*FLAG_W+end]===color)end++;if(color)rects+='<rect x="'+x+'" y="'+y+'" width="'+(end-x)+'" height="1" fill="'+DRAW_COLORS[color]+'"/>';x=end}return '<svg viewBox="0 0 '+FLAG_W+' '+FLAG_H+'" class="sketch-art flag-art colored-sketch" role="img" aria-label="Player flag drawing" shape-rendering="crispEdges"><rect width="'+FLAG_W+'" height="'+FLAG_H+'" fill="#e6e1d4"/>'+rects+'</svg>'}
function hasCurrentDrawing(s=state){return isFlagType(drawStateType(s))?flagInk():drawDraft.length>0}
function currentDrawingPayload(s=state){return isFlagType(drawStateType(s))?encodeFlag(flagBoard):encodeDrawing(drawDraft)}
function wireFlagPad(c,s){
 const ctx=c.getContext('2d');let pointer=null,last=null;const toolbar=$('#flagControls');
 function paint(){const w=c.width/FLAG_W,h=c.height/FLAG_H;ctx.fillStyle='#e6e1d4';ctx.fillRect(0,0,c.width,c.height);for(let y=0;y<FLAG_H;y++)for(let x=0;x<FLAG_W;x++){const col=flagBoard[y*FLAG_W+x];if(col){ctx.fillStyle=DRAW_COLORS[col];ctx.fillRect(x*w,y*h,w,h)}}$('#submitSketch').disabled=!flagInk();$('#undoSketch').disabled=!flagUndo.length}
 const cell=e=>{const r=c.getBoundingClientRect();return flagCell((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)};
 toolbar.onclick=e=>{const color=e.target.closest('[data-color]'),tool=e.target.closest('[data-flag-tool]');if(color){drawColor=Number(color.dataset.color);for(const b of toolbar.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',String(Number(b.dataset.color)===drawColor));$('#flagActiveColor').textContent=COLOR_NAMES[drawColor]}if(tool){flagTool=tool.dataset.flagTool;for(const b of toolbar.querySelectorAll('[data-flag-tool]'))b.setAttribute('aria-pressed',String(b.dataset.flagTool===flagTool));$('#flagToolHint').textContent=flagTool==='fill'?'Tap an area to fill it with the selected color.':'Drag to paint. Draw borders before using Fill.'}};
 c.onpointerdown=e=>{if(pointer!==null||locked||Date.now()>=s.deadline)return;e.preventDefault();const p=cell(e);if(flagTool==='fill'){if(flagBoard[p[1]*FLAG_W+p[0]]!==drawColor){saveFlagUndo();flagFlood(flagBoard,p[0],p[1],drawColor);paint()}return}saveFlagUndo();pointer=e.pointerId;c.setPointerCapture(pointer);last=p;flagPaintLine(flagBoard,p,p,drawColor);paint()};
 c.onpointermove=e=>{if(pointer!==e.pointerId||locked)return;e.preventDefault();const p=cell(e);flagPaintLine(flagBoard,last,p,drawColor);last=p;paint()};
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{pointer=null;last=null};
 $('#undoSketch').onclick=()=>{pointer=null;if(flagUndo.length){flagBoard=flagUndo.pop();paint()}};
 $('#clearSketch').onclick=()=>{pointer=null;if(flagInk()){saveFlagUndo();flagBoard.fill(0);paint()}};
 $('#submitSketch').onclick=()=>{if(flagInk())sendAnswer(encodeFlag(flagBoard))};paint()
}

// Traced and simplified from Jörg Bittner Unna's front-view photograph
// (CC BY 3.0). Actual contrapposto: raised left elbow, lowered right hand,
// weight-bearing right leg, and relaxed left leg angled outward.
const DAVID_CONTOURS=[
 [[310,28],[292,32],[279,35],[265,44],[253,58],[246,76],[246,94],[252,111],[255,132],[264,153],[270,162],[269,191],[260,208],[244,220],[224,230],[210,242],[201,259],[198,282],[198,305],[191,331],[185,358],[181,386],[174,410],[171,435],[168,460],[160,480],[157,500],[161,526],[169,544],[177,563],[191,578],[213,584],[232,581],[235,569],[227,552],[222,538],[231,564],[238,601],[247,630],[256,658],[260,691],[263,712],[270,736],[278,766],[288,798],[298,827],[306,852],[307,876],[297,890],[285,899],[269,906],[258,914],[259,922],[285,925],[315,923],[342,918],[349,908],[344,881],[340,855],[337,819],[335,786],[333,754],[328,728],[324,705],[326,685],[335,663],[345,654],[352,678],[362,696],[375,721],[391,744],[404,767],[416,795],[424,823],[433,851],[438,872],[444,889],[443,908],[447,927],[459,939],[472,941],[485,936],[496,923],[501,909],[496,894],[487,878],[475,867],[469,841],[462,809],[455,779],[450,750],[444,718],[430,687],[413,660],[398,638],[390,619],[386,591],[390,563],[389,533],[390,502],[389,470],[391,432],[390,410],[393,377],[398,347],[405,313],[407,283],[421,295],[442,308],[458,312],[473,304],[481,290],[481,272],[470,250],[449,229],[430,207],[415,191],[398,179],[381,176],[370,160],[361,147],[349,138],[349,123],[353,108],[356,93],[364,82],[362,65],[353,48],[339,34],[324,27],[310,28]],
 [[270,163],[285,175],[302,178],[323,170],[334,160],[324,146],[338,139],[350,151],[365,167],[378,181],[382,201],[368,214],[354,221],[340,214],[332,202],[327,184],[329,166]],
 [[238,258],[238,290],[244,321],[249,349],[244,380],[235,410],[229,442],[226,475],[230,512],[231,546]],
 [[251,430],[271,441],[290,457],[304,480],[306,511],[310,548],[321,593],[331,626],[345,651]],
 [[272,239],[295,247],[316,240],[348,237],[373,249],[385,265]],
 [[287,355],[297,371],[301,399],[296,420],[288,440]],
 [[265,650],[281,660],[303,658],[313,644]],[[348,637],[365,644],[380,638]],
 [[281,88],[296,82],[308,86]],[[328,82],[342,86]],[[307,93],[304,115],[317,119]],[[304,137],[327,134]],[[280,152],[295,160],[316,158]],
 [[170,496],[187,509],[197,531],[205,550],[216,557]],[[188,516],[191,543],[201,564],[213,567]],[[348,156],[358,170],[364,182]]
];
const DAVID_REFERENCE=normalizeSketch(DAVID_CONTOURS);
function normalizeColored(strokes){const n=normalizeSketch(strokes);return n.map((s,i)=>Object.assign(s,{color:strokes[i].color||0}))}
function flagAccuracy(strokes){
 const norm=normalizeColored(strokes);if(!norm.length)return 0;const pts=norm.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);if(w<.1||h<.1)return 0;
 const xmin=Math.min(...xs),ymin=Math.min(...ys),marks=[];
 for(const line of norm)for(const p of sampleSketch([line]))marks.push({x:(p[0]-xmin)/w,y:(p[1]-ymin)/h,color:line.color});
 const correct=marks.filter(m=>m.color===([1,2,3][Math.min(2,Math.floor(m.x*3))])).length/Math.max(1,marks.length);
 let coverage=0;for(let k=0;k<3;k++){const zone=marks.filter(m=>m.color===k+1&&m.x>=k/3&&m.x<=(k+1)/3);if(zone.length){const zx=zone.map(m=>m.x),zy=zone.map(m=>m.y);coverage+=(Math.min(1,3*(Math.max(...zx)-Math.min(...zx)))*.5+Math.min(1,Math.max(...zy)-Math.min(...zy))*.5)/3}}
 const ratio=Math.exp(-Math.abs(Math.log((w/h)/1.5))*.8);return Math.round(1000*(.15*ratio+.6*correct+.25*coverage)*(correct>0?1:.2))/10;
}
const HOUSE_REFERENCE=normalizeSketch([[[.12,.42],[.5,.12],[.88,.42],[.78,.42],[.78,.87],[.22,.87],[.22,.42],[.12,.42]],[[.44,.87],[.44,.60],[.58,.60],[.58,.87]],[[.29,.51],[.4,.51],[.4,.64],[.29,.64],[.29,.51]]]);
const BOAT_REFERENCE=normalizeSketch([[[.12,.66],[.88,.66],[.73,.84],[.27,.84],[.12,.66]],[[.5,.66],[.5,.12],[.18,.59],[.5,.59]],[[.55,.18],[.82,.59],[.55,.59],[.55,.18]]]);
function targetReference(type){return type==='practiceHouse'?HOUSE_REFERENCE:type==='practiceBoat'?BOAT_REFERENCE:type==='david'?DAVID_REFERENCE:REFERENCE}
function referenceArt(type){if(type==='practiceFlag')return '<div class="reference-flag" style="background:linear-gradient(90deg,#204dbe 0 33.33%,#fff 33.33% 66.66%,#ce2b37 66.66%)" role="img" aria-label="French flag: blue white red"></div>';if(type==='flag')return '<div class="reference-flag" role="img" aria-label="Italian flag: green white red vertical stripes"></div>';if(type==='david')return '<div class="david-reference"><figure><img class="david-photo" src="assets/david-reference.jpg" alt="Michelangelo’s David, original marble sculpture in Florence, full-body photograph"><figcaption>Actual statue</figcaption></figure><figure>'+sketchSVG(DAVID_REFERENCE,true,type)+'<figcaption>Judging outline</figcaption></figure></div><small class="david-credit">Photo: <a href="https://commons.wikimedia.org/wiki/File:%27David%27_by_Michelangelo_JBU05.JPG" target="_blank" rel="noopener">Jörg Bittner Unna</a> · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>. Outline simplified from the photo.</small>';return sketchSVG(targetReference(type),true,type)}

function drawingAccuracy(strokes,type='italy'){
 if(isFlagType(type))return strokes.flagCells?flagCellsAccuracy(strokes.flagCells,type==='practiceFlag'?[4,2,3]:[1,2,3]):flagAccuracy(strokes);
 const norm=normalizeSketch(strokes),pts=sampleSketch(norm);if(pts.length<5)return 0;
 // Symmetric coverage: missing coast/islands and excess/random marks both cost points.
 const similarity=(a,b)=>a.reduce((sum,p)=>{let d=Infinity;for(const q of b)d=Math.min(d,(p[0]-q[0])**2+(p[1]-q[1])**2);return sum+Math.exp(-d/(2*.058**2))},0)/a.length;
 const reference=type==='italy'?REFERENCE_POINTS:sampleSketch(targetReference(type)),coverage=similarity(reference,pts),precision=similarity(pts,reference);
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
 if(typeof value==='string'&&value.startsWith('F:'))return decodeFlag(value);
 if(typeof value!=='string'||value.length>160||!(/^[DC]:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(value)))return null;
 const colored=value.startsWith('C:'),chunks=value.slice(2).split('.');if(chunks.length>25||chunks.some(s=>colored?(!/^[0-6]/.test(s)||s.length<3||s.length%2!==1):s.length%2))return null;
 return chunks.map(chunk=>{const s=colored?chunk.slice(1):chunk,line=Array.from({length:s.length/2},(_,i)=>[DRAW_ALPHABET.indexOf(s[2*i])/63,DRAW_ALPHABET.indexOf(s[2*i+1])/63]);if(colored)line.color=+chunk[0];return line});
}
function sketchSVG(strokes,reference=false,type='italy'){
 if(strokes.flagCells)return flagSVG(strokes.flagCells);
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
 if(!drawingScored){for(const entry of drawGallery){let a=answers[entry.id];a.points=Math.round(entry.accuracy*10);a.correct=entry.accuracy===drawGallery[0]?.accuracy;if(!practicing())players[entry.id].score+=a.points}drawingScored=true}
 hostRender();publish();
}
function drawingHost(top,list){
 const done=Object.values(answers).filter(a=>a.sketch).length;
 if(drawStage==='draw'){
  app.innerHTML=top+'<section class="panel draw-intro center stack"><div class="eyebrow">'+hostRoundLabel()+' · Drawing</div><div class="draw-pencil" aria-hidden="true">✎</div><h1>'+esc(DRAW_TYPES[currentQuestion().drawType].title)+'<br><em>from memory.</em></h1><p>'+esc(DRAW_TYPES[currentQuestion().drawType].hint)+' No peeking!</p><div class="draw-live"><div><span id="clock" class="stat">'+Math.max(0,Math.ceil((deadline-Date.now())/1000))+'</span><span> seconds</span></div><div><span class="stat">'+done+'/'+list.length+'</span><span> submitted</span></div></div><div class="timerbar"><i id="timebar"></i></div><div class="players">'+list.map(p=>mascotCard(p,answers[p.id]?'happy':'idle',answers[p.id]?'✓ Submitted':'Still drawing…')).join('')+'</div><button class="accent" id="closeDrawing">Finish drawing & reveal →</button></section>';
  $('#closeDrawing').onclick=()=>{if(done===list.length||confirm('End the drawing time now? Unsubmitted sketches will not be included.'))closeDrawing()};tick();return;
 }
 if(drawStage==='gallery'){
  const item=drawGallery[drawIndex],last=drawIndex>=drawGallery.length-1;
  app.innerHTML=top+'<section class="panel draw-gallery stack"><div class="row between"><div class="eyebrow">'+hostRoundLabel()+' · La galleria</div><span class="status">'+(item?(drawIndex+1)+' / '+drawGallery.length:'0 drawings')+'</span></div>'+(item?'<div class="row">'+mascot(players[item.id]?.avatar,'nervous','small')+'<h2>'+esc(item.name)+'’s sketch</h2></div><div class="draw-frame">'+sketchSVG(item.sketch)+'</div>':'<h2>No drawings submitted</h2><p>The gallery is empty.</p>')+'<div class="row between"><button class="ghost" id="prevSketch" '+(drawIndex===0?'disabled':'')+'>← Previous</button><button class="primary" id="nextSketch">'+(last?'Judge the drawings →':'Next masterpiece →')+'</button></div><p class="muted center">Accuracy scores are hidden until every drawing has been shown.</p></section>';
  $('#prevSketch').onclick=()=>{if(drawIndex>0){drawIndex--;hostRender()}};
  $('#nextSketch').onclick=()=>{if(last)judgeDrawing();else{drawIndex++;hostRender()}};return;
 }
 const winner=drawGallery[0],winners=drawGallery.filter(e=>e.accuracy===winner?.accuracy);
 app.innerHTML=top+'<section class="panel draw-gallery stack"><div class="eyebrow">'+hostRoundLabel()+' · Il verdetto</div><h2>'+(winner?(winners.length>1?'Tie! '+winners.map(e=>esc(e.name)).join(' & '):'🏆 '+esc(winner.name)+' wins!'):'No winner this time')+'</h2>'+(winner?'<div class="draw-compare"><div><h3>Winning sketch · '+winner.accuracy.toFixed(1)+'%</h3><div class="draw-frame">'+sketchSVG(winner.sketch)+'</div></div><div><h3>'+(currentQuestion().drawType==='david'?'Real statue & judging outline':'Reference outline')+'</h3><div class="draw-frame">'+referenceArt(currentQuestion().drawType)+'</div></div></div>':'')+'<div class="draw-rankings">'+drawGallery.map(e=>'<div class="rank-card">'+mascot(players[e.id]?.avatar,e.accuracy===winner?.accuracy?'champion':'proud','small')+'<div class="rank-main"><strong>'+ (1+drawGallery.filter(x=>x.accuracy>e.accuracy).length)+'. '+esc(e.name)+'</strong></div><div class="rank-points"><strong>'+e.accuracy.toFixed(1)+'%</strong><small>+'+answers[e.id].points+' pts</small></div></div>').join('')+'</div><p class="muted">'+(currentQuestion().drawType==='flag'?'Scores reward the correct color order, flag proportions and stripe coverage.':'Scores compare the sketch to a reference outline, rewarding overall shape, pose and proportions.')+'</p><button class="primary" id="finishGame">'+(practicing()&&round===practiceDeck.length-1?'Start real game':round===gameTotal()-1?'Overall final rankings':'Next round')+' →</button></section>';
 $('#finishGame').onclick=advance;
}
function drawingPlayer(s,p,html){
 if(drawDraftRound!==s.round){drawDraft=[];drawDraftRound=s.round;resetFlag()}const flag=isFlagType(drawStateType(s));
 const seconds=Math.max(0,Math.ceil((s.deadline-Date.now())/1000));
 app.innerHTML='<div class="controller">'+html+'<section class="panel draw-phone stack"><div class="row between"><span class="eyebrow">'+playerRoundLabel(s)+' · Drawing</span><span class="stat" id="clock">'+seconds+'</span></div><div class="timerbar"><i id="timebar"></i></div>'+(s.phase==='reveal'?'<div class="center stack">'+mascot(p.avatar,Number.isFinite(p.last)?(p.correct?'champion':'proud'):'nervous','large')+'<h2>'+esc(s.answer)+'</h2><p>'+esc(s.explanation)+'</p>'+(Number.isFinite(p.last)?'<div class="stat">+'+p.last+' points</div>':'')+'<p>Look at the TV.</p></div>':locked?'<div class="result center stack"><h2>'+(hasCurrentDrawing(s)?'Sketch locked!':'Time’s up!')+'</h2><p>Watch the TV for the gallery.</p>'+(hasCurrentDrawing(s)?'<div class="draw-frame">'+sketchSVG(decodeDrawing(currentDrawingPayload(s))||[])+'</div>':'')+'</div>':'<p>'+esc(DRAW_TYPES[drawStateType(s)].hint)+'</p>'+(flag?'<div id="flagControls" class="flag-controls"><div class="row between"><strong>Color: <span id="flagActiveColor">'+COLOR_NAMES[drawColor]+'</span></strong><div class="flag-tool-toggle"><button type="button" data-flag-tool="brush" aria-pressed="'+(flagTool==='brush')+'">Brush</button><button type="button" data-flag-tool="fill" aria-pressed="'+(flagTool==='fill')+'">Fill bucket</button></div></div><div class="draw-palette" aria-label="Choose marker color">'+FLAG_PALETTE_ORDER.map(i=>'<button type="button" data-color="'+i+'" aria-label="'+COLOR_NAMES[i]+'" aria-pressed="'+(drawColor===i)+'" style="--swatch:'+DRAW_COLORS[i]+'"><span></span>'+COLOR_NAMES[i]+'</button>').join('')+'</div><small id="flagToolHint">'+(flagTool==='fill'?'Tap an area to fill it with the selected color.':'Drag to paint. Draw borders before using Fill.')+'</small></div>':'')+'<canvas id="drawPad" class="'+(flag?'flag-pad':'')+'" width="'+(flag?630:600)+'" height="'+(flag?420:600)+'" aria-label="'+(flag?'Flag drawing pad':'Blank sketch pad')+'"></canvas><div class="draw-tools"><button class="ghost" id="undoSketch">↶ Undo</button><button class="ghost" id="clearSketch">Clear</button><button class="primary" id="submitSketch">Submit sketch →</button></div><small>Your sketch is automatically submitted near the end of the timer.</small>')+'</section></div>';
 if(s.phase!=='question'||locked)return;
 const c=$('#drawPad');if(flag){wireFlagPad(c,s);return}const ctx=c.getContext('2d');let pointer=null;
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

// Image location: normalized coordinates are independent of phone/TV size.
const clamp01=n=>Math.max(0,Math.min(1,n));
function normalizePin(p){return p&&typeof p.x==='number'&&typeof p.y==='number'&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?{x:p.x,y:p.y,aspect:Math.max(.05,Math.min(20,Number(p.aspect)||1))}:null}
function pointOnImage(e,img){const b=img.getBoundingClientRect();return {x:clamp01((e.clientX-b.left)/b.width),y:clamp01((e.clientY-b.top)/b.height)}}
function encodePin(p){return 'P:'+Math.round(p.x*1000)+','+Math.round(p.y*1000)}
function decodePin(s){const m=typeof s==='string'&&/^P:(\d{1,4}),(\d{1,4})$/.exec(s);return m&&+m[1]<=1000&&+m[2]<=1000?{x:+m[1]/1000,y:+m[2]/1000}:null}
function pinDistance(q,p){const a=q.pin.aspect;return Math.hypot((p.x-q.pin.x)*Math.max(1,a),(p.y-q.pin.y)*Math.max(1,1/a))}
function pinScore(q,p,remaining){const distance=pinDistance(q,p),correct=distance<=q.pinRadius,accuracy=correct?1:Math.max(0,1-(distance-q.pinRadius)/(2*q.pinRadius));return {correct,distance,points:Math.round(accuracy*speedPoints(true,remaining,q.seconds*1000))}}
function pinMarker(p,content='',cls='pin-dot'){return p?'<span class="'+cls+'" style="left:'+(100*p.x)+'%;top:'+(100*p.y)+'%">'+content+'</span>':''}
function pinZone(q){if(!q.pin)return '';const a=q.pin.aspect,r=q.pinRadius;return '<span class="pin-zone" style="left:'+(100*q.pin.x)+'%;top:'+(100*q.pin.y)+'%;width:'+(200*r/Math.max(1,a))+'%;height:'+(200*r/Math.max(1,1/a))+'%"></span>'+pinMarker(q.pin,'✓','pin-target')}
function pinEditorPhoto(q){return '<div class="pin-image-wrap pin-editor"><img data-pin-editor tabindex="0" src="'+q.photo+'" alt="Tap the image or use arrow keys to mark the correct location"><div class="pin-overlay">'+pinZone(q)+'</div></div><small data-pin-status>'+ (q.pin?'Target set. Tap again to move it.':'Tap the correct location on the image.')+'</small>'}
function updateEditorPin(el,q){const o=el.querySelector('.pin-overlay'),status=el.querySelector('[data-pin-status]');if(o)o.innerHTML=pinZone(q);if(status)status.textContent=q.pin?'Target set. Tap again to move it.':'Tap the correct location on the image.'}
async function compactPinPhoto(photo){if(photo.length<=380000)return photo;return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');let size=1150,data='';for(let i=0;i<6;i++){const f=Math.min(1,size/Math.max(im.naturalWidth,im.naturalHeight));c.width=Math.max(1,Math.round(im.naturalWidth*f));c.height=Math.max(1,Math.round(im.naturalHeight*f));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);data=c.toDataURL('image/jpeg',.78-i*.06);if(data.length<=380000){resolve(data);return}size*=.75}reject(Error('This location image is too large. Try a smaller photo.'))}catch(e){reject(e)}};im.onerror=()=>reject(Error('Could not load a location image.'));im.src=photo})}
function locationHost(top,q,list){const shown=phase==='reveal',pins=list.filter(p=>answers[p.id]?.pin).sort((a,b)=>answers[a.id].distance-answers[b.id].distance);
 app.innerHTML=top+'<div class="row between"><span class="eyebrow">'+hostRoundLabel()+' · Spot the Location</span><span class="stat" id="clock">'+(shown?'✓':Math.max(0,Math.ceil((deadline-Date.now())/1000)))+'</span></div><div class="timerbar"><i id="timebar"></i></div><div class="pin-host-layout"><section class="panel pin-host-photo"><div class="pin-image-wrap"><img src="'+q.photo+'" alt="Location challenge image"><div class="pin-overlay">'+(shown?pinZone(q)+pins.map((p,i)=>pinMarker(answers[p.id].pin,String(i+1),'pin-guess')).join(''):'')+'</div></div></section><section class="panel stack"><h2>'+esc(q.question)+'</h2>'+(shown?'<div class="status">✓ Correct target · numbered pins are player guesses</div><h3>'+esc(q.reveal||'Closest guesses')+'</h3>'+pins.map((p,i)=>'<div class="rank-card">'+mascot(p.avatar,'proud','small')+'<div class="rank-main"><strong>'+ (i+1)+'. '+esc(p.name)+'</strong><small>'+ (answers[p.id].correct?'Inside target':Math.round(100*answers[p.id].distance)+'% image distance')+'</small></div><strong>+'+answers[p.id].points+' pts</strong></div>').join('')+(!pins.length?'<p>No guesses submitted.</p>':'')+'<p>'+esc(q.fact)+'</p><button class="primary" id="next">'+(round===gameTotal()-1?'Final rankings':'Next round')+' →</button>':'<p>Tap the matching place on your phone, then lock in your pin. The closer and faster, the better.</p><div class="stat">'+pins.length+' / '+list.length+'</div><span class="muted">guesses submitted</span><button class="ghost" id="reveal">Reveal now</button>')+'</section></div>';
 if(shown)$('#next').onclick=advance;else $('#reveal').onclick=reveal;tick()}
let pinDraft=null;
function locationPlayer(s,p,html){const shown=s.phase==='reveal',url=s.image||((mode==='lan'?'':CLOUD_BASE)+'/api/image?room='+encodeURIComponent(room)+'&round='+s.round);
 app.innerHTML='<div class="controller">'+html+'<section class="panel stack"><div class="row between"><span class="eyebrow">'+playerRoundLabel(s)+' · Spot the Location</span><span class="stat" id="clock">'+(shown?'✓':Math.max(0,Math.ceil((s.deadline-Date.now())/1000)))+'</span></div><div class="timerbar"><i id="timebar"></i></div><h2>'+esc(s.question)+'</h2>'+(shown?'<div class="result center stack">'+mascot(p.avatar,p.correct?'happy':'proud','medium')+'<h3>'+(p.correct?'On target!':p.last>0?'Close!':'Look at the TV')+'</h3><div class="stat">+'+(p.last||0)+' points</div><p>'+esc(s.answer)+'</p></div>': '<p>'+(locked?'Pin locked. Watch the TV for the reveal.':'Tap the image to place your pin. Move it if needed, then lock it in.')+'</p><div class="pin-image-wrap"><img id="pinImage" tabindex="'+(locked?-1:0)+'" src="'+esc(url)+'" alt="Tap the image to choose a spot, or use arrow keys"><div id="pinOverlay" class="pin-overlay">'+pinMarker(pinDraft,'●')+'</div></div><button id="pinSubmit" class="primary full" '+(locked||!pinDraft?'disabled':'')+'>'+(locked?'✓ Pin locked':'Lock in pin →')+'</button><small id="pinLoadStatus" role="status"></small>')+'</section></div>';
 if(!shown&&!locked){const im=$('#pinImage'),set=p=>{pinDraft=p;$('#pinOverlay').innerHTML=pinMarker(p,'●');$('#pinSubmit').disabled=false};im.onclick=e=>{if(im.naturalWidth&&!locked)set(pointOnImage(e,im))};im.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)||!im.naturalWidth)return;e.preventDefault();const p=pinDraft||{x:.5,y:.5};set({x:clamp01(p.x+({ArrowLeft:-.02,ArrowRight:.02}[e.key]||0)),y:clamp01(p.y+({ArrowUp:-.02,ArrowDown:.02}[e.key]||0))})};im.onerror=()=>{$('#pinLoadStatus').textContent='Image could not load. Tap to retry.';im.onclick=()=>{im.src=url+(url.includes('?')?'&':'?')+'retry='+Date.now()}};$('#pinSubmit').onclick=()=>{if(pinDraft)sendAnswer(encodePin(pinDraft))}}tick()}
function shuffled(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const pick=a=>a[Math.floor(Math.random()*a.length)];
function practiceCard(symbol){const c=document.createElement('canvas');c.width=720;c.height=480;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,720,480);g.addColorStop(0,'#efe3ba');g.addColorStop(1,'#d89460');x.fillStyle=g;x.fillRect(0,0,720,480);x.fillStyle='#fff7dc';x.beginPath();x.arc(360,240,178,0,Math.PI*2);x.fill();x.textAlign='center';x.textBaseline='middle';x.font='220px Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif';x.fillText(symbol,360,240);return c.toDataURL('image/jpeg',.78)}
function practiceMap(){const c=document.createElement('canvas');c.width=720;c.height=480;const x=c.getContext('2d');x.fillStyle='#9bcac9';x.fillRect(0,0,720,480);x.fillStyle='#ece1b5';x.beginPath();x.moveTo(80,90);x.lineTo(250,52);x.lineTo(405,105);x.lineTo(640,72);x.lineTo(665,280);x.lineTo(500,430);x.lineTo(235,398);x.lineTo(65,300);x.closePath();x.fill();const markers=[{label:'A',x:.24,y:.27,aspect:1.5},{label:'B',x:.71,y:.25,aspect:1.5},{label:'C',x:.52,y:.69,aspect:1.5},{label:'D',x:.20,y:.58,aspect:1.5}];for(const m of markers){x.fillStyle='#174f43';x.beginPath();x.arc(m.x*720,m.y*480,25,0,Math.PI*2);x.fill();x.fillStyle='#fff';x.font='bold 26px sans-serif';x.textBaseline='middle';x.textAlign='center';x.fillText(m.label,m.x*720,m.y*480)}return {photo:c.toDataURL('image/jpeg',.8),markers}}
function makePracticeDeck(card=practiceCard,map=practiceMap){const pool=[['Which animal says “meow”?','Cat','Dog','Cow','Duck'],['How many days are in a week?','Seven','Five','Eight','Ten'],['Which planet do we live on?','Earth','Mars','Venus','Jupiter'],['Which season comes after spring?','Summer','Winter','Autumn','None']];
 const multi=pick([['Select the two fruits',['Apple','Carrot','Pear','Potato'],['Apple','Pear']],['Select the two musical instruments',['Guitar','Spoon','Piano','Chair'],['Guitar','Piano']],['Select the two shapes with three or four straight sides',['Triangle','Circle','Square','Oval'],['Triangle','Square']]]);
 const any=pick([['Select any ocean',['Atlantic','Sahara','Pacific','Alps'],['Atlantic','Pacific']],['Select any animal',['Rabbit','Table','Fox','Lamp'],['Rabbit','Fox']]]);
 const food=[['🍋','Lemon'],['🍕','Pizza'],['🍦','Ice cream'],['☕','Coffee'],['🍇','Grapes'],['🍉','Watermelon']];
 const images=shuffled(food).slice(0,4);
 const choice=(question,items,correct,other={})=>{const options=shuffled(items);return normalized({question,options,correctChoices:options.map((v,i)=>correct.includes(v)?i:-1).filter(i=>i>=0),seconds:20,...other})};
 const typed=pick([['What is 3 + 4?','7 | Seven'],['What is the opposite of cold?','Hot | Warm'],['What color is a clear daytime sky?','Blue']]);
 const imageQ=(index,appearing,text)=>{const [symbol,answer]=images[index],photo=card(symbol),question=appearing?'What is appearing in the picture?':'What is in the picture?';return text?normalized({question,kind:'text',photo,photoMode:appearing?'appearing':'instant',aliases:answer,reveal:answer,seconds:20}):choice(question,[answer,...shuffled(food.filter(f=>f[1]!==answer)).slice(0,3).map(f=>f[1])],[answer],{photo,photoMode:appearing?'appearing':'instant'})};
 const [question,correct,...wrong]=pick(pool),m=map(),target=pick(m.markers);
 return [choice(question,[correct,...wrong],[correct]),choice(multi[0],multi[1],multi[2]),choice(any[0],any[1],any[2],{choiceMode:'any'}),normalized({kind:'text',question:typed[0],aliases:typed[1],reveal:typed[1].split('|')[0].trim(),seconds:20}),imageQ(0,false,false),imageQ(1,false,true),imageQ(2,true,false),imageQ(3,true,true),normalized({kind:'location',question:'Tap marker '+target.label+' on the practice island.',photo:m.photo,pin:target,pinRadius:.085,reveal:'Marker '+target.label,seconds:25}),...shuffled(['practiceHouse','practiceBoat']).map(t=>normalized({drawType:t,kind:'text',question:DRAW_TYPES[t].prompt,seconds:35})),normalized({drawType:'practiceFlag',kind:'text',question:DRAW_TYPES.practiceFlag.prompt,seconds:40}),normalized({kind:'gif',question:'Practice: find the funniest reaction to this picture!',photo:card(pick(['🍕','🍦','🍋','🍉'])),seconds:60})]}

// GIF Reaction: one photo, private submissions, anonymous gallery, one vote per player.
const GIF_VOTE_SECONDS=30;
let gifStage='',gifEntries=[],gifVotes={},gifDraft='',gifQuery='',gifSearchEpoch=0;
function gifURL(raw){
 if(soloTest&&SOLO_DEMOS.some(x=>x.url===raw))return raw;
 if(typeof raw!=='string'||raw.length>1000)return '';
 try{
  const u=new URL(raw.trim());if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return '';
  const h=u.hostname.toLowerCase(),path=u.pathname;
  if(['giphy.com','www.giphy.com'].includes(h)){
   const m=/^\/(?:gifs|embed)\/([A-Za-z0-9_-]+)\/?$/.exec(path);if(!m)return '';
   const id=m[1].split('-').at(-1);return /^[A-Za-z0-9]{5,40}$/.test(id)?'https://media.giphy.com/media/'+id+'/giphy.gif':'';
  }
  if(h==='i.giphy.com'){const m=/^\/([A-Za-z0-9]{5,40})\.gif$/.exec(path);if(m)return 'https://media.giphy.com/media/'+m[1]+'/giphy.gif'}
  if(/^media\d*\.giphy\.com$/.test(h)||h==='i.giphy.com'){
   const m=/^\/media\/(?:v1\.[^/]+\/)?([A-Za-z0-9]{5,40})\/(?:[^/]+\.gif)$/.exec(path);
   return m&&!/[<>\"'\s]/.test(u.href)?u.href:'';
  }
  if((h==='media.tenor.com'||h==='upload.wikimedia.org'||h==='i.gifer.com')&&/\.gif$/i.test(path)&&!/[<>"'\s]/.test(path)){
   const clean='https://'+h+path;return clean.length<=300?clean:'';
  }
 }catch{}
 return '';
}
function gifCredit(url){
 try{const u=new URL(url);if(/^media\d*\.giphy\.com$/.test(u.hostname)||u.hostname==='i.giphy.com')return {name:'GIPHY',url:'https://giphy.com/gifs/'+u.pathname.split('/').at(-2)};if(u.hostname==='upload.wikimedia.org'){const parts=u.pathname.split('/');return {name:'Wikimedia Commons · creator & license',url:'https://commons.wikimedia.org/wiki/File:'+parts.at(-1)}}if(u.hostname==='media.tenor.com')return {name:'Tenor',url:'https://tenor.com/'};return {name:'GIF source',url}}catch{return {name:'GIF source',url}}
}
function gifArt(url,alt='Animated GIF reaction'){
 const demo=soloTest&&SOLO_DEMOS.find(x=>x.url===url);if(demo)return '<div class="solo-demo-art '+demo.motion+'" role="img" aria-label="'+esc(demo.title)+'"><span>'+demo.emoji+'</span></div>';
 const valid=gifURL(url);if(!valid)return '<div class="gif-unavailable">GIF unavailable</div>';
 return '<img class="gif-art" src="'+esc(valid)+'" alt="'+esc(alt)+'" referrerpolicy="no-referrer" loading="eager" onerror="this.alt=\'GIF unavailable — open source link\'">';
}
function gifSource(url){if(soloTest&&SOLO_DEMOS.some(x=>x.url===url))return '<small class="gif-credit">Built-in test reaction</small>';const c=gifCredit(url);return '<a class="gif-credit" href="'+esc(c.url)+'" target="_blank" rel="noopener noreferrer">'+esc(c.name)+'</a>'}
function startGifRound(){gifStage='submit';gifEntries=[];gifVotes={};answers={};phase='question';deadline=Date.now()+currentQuestion().seconds*1000;hostRender();publish()}
function gifEligible(id){return gifEntries.some(e=>e.id!==id)}
function closeGifEntries(){
 if(gifStage!=='submit')return;
 gifEntries=shuffled(Object.entries(answers).filter(([,a])=>a.gif).map(([id,a])=>({id,url:a.gif})));
 if(soloTest){gifEntries=shuffled([...gifEntries,...SOLO_DEMOS.filter(x=>x.url!==answers[playerId]?.gif).slice(0,2).map((d,i)=>({id:'demo-'+i,url:d.url,demo:'Demo reaction '+(i+1)}))]);}
 gifStage='gallery';phase='reveal';deadline=0;hostRender();publish();
}
function startGifVoting(){
 if(gifStage!=='gallery')return;
 if(!Object.keys(players).some(gifEligible)){finishGifVoting();return}
 if(soloTest&&answers[playerId]?.gif)gifEntries.filter(e=>e.demo).forEach(e=>{gifVotes[e.id]=playerId});
 gifStage='vote';phase='question';deadline=Date.now()+GIF_VOTE_SECONDS*1000;hostRender();publish();
}
function finishGifVoting(){
 if(!['gallery','vote'].includes(gifStage))return;
 gifStage='results';phase='reveal';deadline=0;
 const tally={};for(const target of Object.values(gifVotes))tally[target]=(tally[target]||0)+1;
 const high=Math.max(0,...Object.values(tally));
 if(soloTest)for(const e of gifEntries.filter(e=>e.demo))answers[e.id]={points:tally[e.id]||0};
 for(const id of Object.keys(players)){const points=tally[id]||0;answers[id]={...(answers[id]||{}),points,correct:points>0&&points===high,units:points};if(!practicing())players[id].score+=points}
 hostRender();publish();
}
function handleGif(m,receivedAt){
 if(m.round!==round||!players[m.id]||phase!=='question'||receivedAt>deadline+250)return;
 if(gifStage==='submit'&&m.type==='answer'&&!answers[m.id]){
  const url=gifURL(m.value);if(!url)return;
  answers[m.id]={gif:url,points:0,correct:false};if(Object.keys(answers).length===Object.keys(players).length)closeGifEntries();else{hostRender();publish()}
 }else if(gifStage==='vote'&&m.type==='vote'&&!gifVotes[m.id]&&typeof m.value==='string'&&m.value!==m.id&&gifEntries.some(e=>e.id===m.value)){
  gifVotes[m.id]=m.value;
  if(Object.keys(players).filter(gifEligible).every(id=>gifVotes[id]))finishGifVoting();else{hostRender();publish()}
 }
}
function gifPublicState(){
 const q=currentQuestion(),show=gifStage==='results';
 return {room,rev,phase,round,total:gameTotal(),practice:practicing(),practiceCount:practiceDeck.length,deadline,seconds:gifStage==='vote'?GIF_VOTE_SECONDS:q.seconds,question:q.question,kind:'gif',options:[],image:sessionPinPhotos.get(q)||q.photo,gifStage,gifSearchKey:gifStage==='submit'?(giphyWebKey()||undefined):undefined,gifEntries:gifStage==='submit'?[]:gifEntries.map(e=>({...e,...(show?{votes:answers[e.id]?.points||0}: {})})),players:Object.values(players).map(p=>({id:p.id,name:packName(p.name,p.avatar),score:p.score,answered:gifStage==='submit'?!!answers[p.id]:gifStage==='vote'?!!gifVotes[p.id]:show,last:show?(answers[p.id]?.points||0):undefined,correct:show?!!answers[p.id]?.correct:undefined})),answer:show?'GIF voting results':'',correct:null,explanation:''};
}
function gifGalleryMarkup(entries,results=false,player=false){
 const max=results?Math.max(0,...entries.map(e=>e.votes||0)):0;
 return '<div class="gif-gallery '+(player?'gif-phone-gallery':'')+'">'+entries.map((e,i)=>{
  const name=results?(e.demo||(player?state.players.find(p=>p.id===e.id)?.name:players[e.id]?.name)):'GIF '+(i+1),winner=results&&max>0&&e.votes===max;
  const own=player&&e.id===playerId;
  return '<article class="gif-card '+(winner?'gif-winner':'')+'"><div class="gif-card-top"><strong>'+esc(name||'Player')+'</strong>'+(results?'<span class="status">'+(winner?'🏆 ': '')+(e.votes||0)+' '+((e.votes||0)===1?'vote':'votes')+'</span>':own?'<span class="status">Yours</span>':'')+'</div>'+gifArt(e.url,'GIF '+(i+1))+gifSource(e.url)+(player&&!results&&state.gifStage==='vote'?'<button class="primary full" data-gif-vote="'+esc(e.id)+'" '+(own||locked?'disabled':'')+'>'+(own?'Your GIF — no self-vote':'Vote for GIF '+(i+1))+'</button>':'')+'</article>';
 }).join('')+'</div>';
}
function gifHost(top,q,list){
 const submit=gifStage==='submit',vote=gifStage==='vote',results=gifStage==='results',gallery=gifStage==='gallery';
 const submitted=Object.keys(answers).length,eligible=list.filter(p=>gifEligible(p.id)).length,voted=Object.keys(gifVotes).length;
 const timed=submit||vote,high=results?Math.max(0,...gifEntries.map(e=>answers[e.id]?.points||0)):0;
 const winners=results&&high>0?gifEntries.filter(e=>answers[e.id]?.points===high).map(e=>players[e.id]?.name).filter(Boolean):[];
 app.innerHTML=top+'<section class="panel stack gif-host"><div class="row between"><div><div class="eyebrow">'+hostRoundLabel()+' · GIF Reaction</div><h2>'+esc(submit?q.question:gallery?'The GIF gallery':vote?'Vote for your favorite!':winners.length?winners.join(' & ')+' win'+(winners.length===1?'s':'')+'!':'GIF round complete')+'</h2></div>'+(timed?'<div class="gif-timer"><span id="clock" class="stat">'+Math.max(0,Math.ceil((deadline-Date.now())/1000))+'</span> sec</div>':'')+'</div>'+(timed?'<div class="timerbar"><i id="timebar"></i></div>':'')+'<div class="gif-prompt '+(submit?'gif-prompt-big':'')+'"><img src="'+q.photo+'" alt="Round photo"><div><h3>'+esc(submit?'Find a hilarious reaction':q.question)+'</h3><p>'+esc(submit?'Search for a GIF on your phone and lock in one choice. Everyone’s entries stay hidden until the reveal.':gallery?'Enjoy the reactions! They are anonymous until the voting results.':vote?'Pick a GIF other than your own on your phone. One point per vote.':'One point per person who voted for each GIF.')+'</p><span class="status">'+(submit?submitted+' / '+list.length+' submitted':vote?voted+' / '+eligible+' voted':gifEntries.length+' GIFs')+'</span></div></div>'+
  (submit?'<div class="players">'+list.map(p=>mascotCard(p,answers[p.id]?'happy':'idle',answers[p.id]?'GIF locked in':'Searching…')).join('')+'</div><button id="gifReveal" class="primary">Reveal GIFs'+(submitted?' ('+submitted+')':'')+'</button>':(gifEntries.length?gifGalleryMarkup(gifEntries.map(e=>({...e,votes:answers[e.id]?.points||0})),results):'<div class="result">No GIFs were submitted.</div>')+
  (gallery?'<button id="gifOpenVote" class="primary">'+(eligible?'Open voting on phones':'Show results')+'</button>':vote?'<button id="gifFinish" class="ghost">End voting & show results</button>':'<div class="row"><button id="showRanks" class="primary">Show rankings</button><button id="next" class="ghost">'+(round===gameTotal()-1?'Final rankings':'Next round')+'</button></div>'))+'</section>';
 if(submit)$('#gifReveal').onclick=closeGifEntries;if(gallery)$('#gifOpenVote').onclick=startGifVoting;if(vote)$('#gifFinish').onclick=finishGifVoting;if(results){$('#showRanks').onclick=()=>{rankScreen=true;hostRender()};$('#next').onclick=advance}tick();
}
function gifPhotoURL(s){return s.image||((mode==='lan'?'':CLOUD_BASE)+'/api/image?room='+encodeURIComponent(room)+'&round='+s.round)}
function gifPlayer(s,p,html){
 const submit=s.gifStage==='submit',vote=s.gifStage==='vote',results=s.gifStage==='results',gallery=s.gifStage==='gallery';
 const image='<img class="gif-phone-prompt" src="'+esc(gifPhotoURL(s))+'" alt="Photo to react to">';
 html+='<section class="panel stack gif-player"><div class="row between"><span class="eyebrow">'+playerRoundLabel(s)+' · GIF Reaction</span>'+((submit||vote)?'<span id="clock" class="stat">'+Math.max(0,Math.ceil((s.deadline-Date.now())/1000))+'</span>':'')+'</div>'+((submit||vote)?'<div class="timerbar"><i id="timebar"></i></div>':'')+image;
 if(submit){html+='<h2>'+esc(s.question)+'</h2>'+(locked?'<div class="result center stack"><h3>GIF locked in!</h3><p>Look at the TV for the big reveal.</p></div>':gifPickerMarkup(s));}
 else if(gallery){html+='<h2>The big reveal!</h2><p class="muted">Look at the TV. Voting will open shortly.</p>'+gifGalleryMarkup(s.gifEntries||[],false,true)}
 else if(vote){const choices=(s.gifEntries||[]).filter(e=>e.id!==playerId);html+='<h2>'+(!choices.length?'No other GIFs to vote for':locked?'Vote locked in!':'Which GIF is funniest?')+'</h2><p class="muted">'+(locked?'Look at the TV for the results.':'You get one vote, and cannot vote for your own GIF.')+'</p>'+gifGalleryMarkup(s.gifEntries||[],false,true)}
 else if(results){html+='<h2>GIF voting results</h2><div class="stat">+'+(p.last||0)+' '+((p.last||0)===1?'point':'points')+'</div><p>'+esc(s.practice?'Practice points do not count toward your score.':'One point for each vote your GIF received.')+'</p>'+gifGalleryMarkup(s.gifEntries||[],true,true)+'<p class="muted">Look at the TV for the next round.</p>'}
 app.innerHTML='<div class="controller">'+html+'</section></div>';
 if(submit&&!locked){wireGifSearch(s);if(soloTest){const list=document.createElement('div');list.className='solo-demo-picker';list.innerHTML='<small>Try a built-in reaction (test only)</small><div class="solo-demo-grid">'+SOLO_DEMOS.map(d=>'<button type="button" data-solo-demo="'+d.url+'">'+gifArt(d.url, d.title)+'<strong>'+esc(d.title)+'</strong></button>').join('')+'</div>';$('#gifSelected').before(list);for(const b of list.querySelectorAll('[data-solo-demo]'))b.onclick=()=>{gifDraft=b.dataset.soloDemo;$('#gifSelected').innerHTML=gifArt(gifDraft)+gifSource(gifDraft);$('#gifSubmit').disabled=false}}}
 if(vote&&!locked)for(const b of app.querySelectorAll('[data-gif-vote]'))b.onclick=()=>{if(!b.disabled)sendAnswer(b.dataset.gifVote,'vote')};
 tick();
}
// These are manually selected public GIPHY share links, not a live API cache.
// The local keyword collection gives every room useful reactions without credentials.
const QUICK_REACTIONS=[
 ['CGoiAnv23GNBoKKQnx','Denzel Washington — My man','denzel washington smile laugh yes handshake funny approval'],
 ['xT77Y81Ho2TlemA2fm','Denzel Washington — serious look','denzel washington golden globes serious stare side eye reaction'],
 ['pcKnpFrumIM7TtzayE','Denzel Washington — smirk','denzel washington smirk side eye smile funny yes movie'],
 ['l3vRd9v7VWebdyUSI','Denzel Washington — Dani','denzel washington reaction celebrity movie'],
 ['QUENDfi6DEMLzQ0CKt','Samuel L. Jackson — speechless','surprised shock wow samuel jackson shaft no way funny'],
 ['1rOVfYAmatiYgLsxmK','Jimmy Fallon — awkward clap','clap applause bravo congratulations proud jimmy fallon sarcastic funny'],
 ['PfuA9TWZ4Y01LjJzgg','Confused kitty','cat animal kitten side eye suspicious confused funny'],
 ['cFTC7n3MYXi50O22lm','Can’t stop laughing','laugh laughing funny giggle chuckle hilarious lol'],
 ['1SDdArIUzNYvRV8dZD','Facepalm','facepalm face palm embarrassed annoyed oh no awkward funny'],
 ['4FHZoAiwRXGTFwUjn4','Shocked blue cat','cat animal shocked surprised confused scared funny'],
 ['QhRQVL6Zxtc8NPScUA','Confused kitten','cat animal kitten confused what huh funny'],
 ['uFimtvDocz9N9xEp9i','Wait a minute!','cat animal wait what shocked surprise confused funny'],
 ['yiKBMDbHFSXCGonHYu','Parks and Recreation — wow','surprised shocked wow omg parks recreation funny'],
 ['28cgfMfx8GVQRQxVYq','Schitt’s Creek — oh my god','surprised shocked wow comedy sitcom funny'],
 ['Wzi7LhGiIOoAGHv7jQ','Steve Harvey — what are you doing?','steve harvey shocked confused funny what side eye game show'],
 ['I04LL3MO4DkF7ujoKR','Jimmy Fallon and Kenan — applause','clap applause bravo congratulations celebration jimmy fallon funny'],
 ['NN0gpFB1AECsB12WH4','Oh no, facepalm','facepalm embarrassed funny oh no cringe'],
 ['XFGNdmE1YM5MIySen4','Clap, OMG','clap applause surprised shocked confused bravo'],
 ['443ktFTTij66kPJMQM','Rodney Dangerfield — surprised','surprised shocked wow rodney dangerfield funny'],
 ['JZ3kvNJzDpd59N30Bi','Kevin Hart — happy','kevin hart laugh happy smile funny comedian'],
 ['artj92V8o75VPL7AeQ','Heidi Klum — well done','happy party celebration yes excited clap bravo heidi klum'],
 ['l4pTfx2qLszoacZRS','Sherlock Gnomes — happy dance','happy celebrate celebration dance dancing excited party'],
 ['2mEfLz2zLRJZH0iMfq','Cheers and celebration','happy celebrate celebration excited cheers laugh party'],
 ['wNMSYqxoix0GyeiW5h','Football fan — good vibes','soccer football happy party celebration excited cheering sports'],
 ['TfUo42ULCPsdjAWDpA','Speechless stare','stare shocked confused side eye game reaction'],
 ['2xPS5yG3UZYDTLaJFz','Jimmy Fallon — surprised','jimmy fallon shocked surprised okay wow reaction'],
 ['G8fdMD3ZGB2krS3w7E','Wait, what?','what question surprised wow shock confused'],
 ['EjxufvRhvX0YyhcjTv','Wide-eyed shock','wow shock surprised awkward whoa'],
 ['du19pfO3auGiQDM3XY','Awkward waiting','confused waiting nervous anxious awkward cat'],
 ['fV8GbAh4cmNl3cBKe9','Noah Centineo — chef','chef cooking food kitchen Noah Centineo Italy']
];
function cleanGiphyKey(v){const k=String(v||'').trim();return /^[A-Za-z0-9_-]{10,100}$/.test(k)?k:''}
function giphyWebKey(){return cleanGiphyKey(localStorage.getItem('italy-giphy-web-key'))}
function quickReactionResults(term=''){
 const tokens=String(term).toLowerCase().trim().split(/\s+/).filter(Boolean),aliases={laughing:'laugh',laughter:'laugh',lol:'laugh',shocked:'shock',surprising:'surprise',italian:'italy',cats:'cat',clapping:'clap',celebrating:'celebration'};
 return QUICK_REACTIONS.filter(([id,title,tags])=>tokens.every(t=>(title+' '+tags+' reaction gif').toLowerCase().includes(aliases[t]||t))).map(([id,title,tags])=>({url:'https://media.giphy.com/media/'+id+'/giphy.gif',preview:'https://media.giphy.com/media/'+id+'/200.gif',title,ratio:1.32})); 
}
function giphyResult(item){
 const im=item?.images||{},preview=im.fixed_width||im.fixed_height,selected=im.downsized||im.original||preview;
 const url=gifURL(selected?.url),thumb=gifURL(preview?.url);if(!url||!thumb)return null;
 const ratio=Number(preview?.width)/Number(preview?.height);
 return {url,preview:thumb,title:String(item.title||'Animated GIF').slice(0,160),ratio:Number.isFinite(ratio)?Math.max(.62,Math.min(2.2,ratio)):1.33};
}
// GIPHY queries stay on the client. Search only with the host-provided
// public Web API key; the no-key mode opens the provider's public website.
const GIPHY_PAGE_SIZE=48,GIPHY_MAX_OFFSET=4999;
function giphySearchParams(key,term='',offset=0,limit=GIPHY_PAGE_SIZE){
 const qs=new URLSearchParams({api_key:key,limit:String(Math.min(50,Math.max(1,limit))),offset:String(Math.min(GIPHY_MAX_OFFSET,Math.max(0,offset))),rating:'pg-13',lang:'en'});
 if(term)qs.set('q',term);
 return 'https://api.giphy.com/v1/gifs/'+(term?'search':'trending')+'?'+qs;
}
async function fetchGiphy(key,term,offset,limit,signal){
 const r=await fetch(giphySearchParams(key,term,offset,limit),{signal});
 if(!r.ok)throw Error(r.status===429?'GIPHY search quota reached. Use the full website search below.':r.status===401||r.status===403?'GIPHY rejected the Web API key. Ask the builder to check GIF search settings.':'Could not connect to GIPHY. Use the full website search below.');
 const d=await r.json();if(!Array.isArray(d.data)||!d.pagination)throw Error('GIPHY returned an unexpected response. Try again.');
 return d;
}
function giphyWebsite(term=''){return 'https://giphy.com/search/'+encodeURIComponent(term.trim().replace(/\s+/g,'-')||'funny-reaction')}
function extractGifLink(text){const raw=String(text||'').trim();return gifURL(raw)||([...raw.matchAll(/https:\/\/[^\s<>"']+/g)].map(x=>gifURL(x[0])).find(Boolean)||'')}
function gifPickerMarkup(s){
 const key=cleanGiphyKey(s.gifSearchKey||(soloTest?giphyWebKey():''));
 return '<div class="gif-keyboard" id="gifKeyboard"><div class="gif-keyboard-top"><div class="row between"><strong class="gif-keyboard-heading">Find your GIF</strong><span class="gif-keyboard-pill">GIF</span></div><form id="gifSearch" class="gif-keyboard-search"><label class="sr-only" for="gifQuery">Search GIFs</label><span aria-hidden="true" class="gif-search-icon">⌕</span><input id="gifQuery" type="search" placeholder="Actor, movie, phrase, reaction…" value="'+esc(gifQuery)+'" autocomplete="off" enterkeyhint="search" maxlength="50"><button id="gifClear" type="button" aria-label="Clear search">×</button><button type="submit" class="gif-search-go">Search</button></form><div class="gif-chips" aria-label="Search suggestions">'+['Funny','Denzel','Laugh','Surprised','Side eye','Cats','Clap','Facepalm','Celebration','Italy'].map(v=>'<button type="button" data-gif-chip="'+esc(v)+'">'+esc(v)+'</button>').join('')+'</div><div class="gif-provider-tabs" aria-label="GIF sources">'+(key?'<button type="button" data-gif-mode="giphy" aria-pressed="true">All GIFs</button>':'<button type="button" data-gif-mode="web" aria-pressed="true">All GIFs ↗</button>')+'<button type="button" data-gif-mode="quick" aria-pressed="false">Quick Picks</button><button type="button" data-gif-mode="commons" aria-pressed="false">Commons</button></div></div><div id="gifSearchResults" class="gif-keyboard-results" aria-live="polite"></div><div class="gif-keyboard-bottom"><div class="gif-selected-strip" id="gifSelected">'+(gifDraft?gifArt(gifDraft)+gifSource(gifDraft):'<span class="gif-selection-hint">Tap a GIF to preview it</span>')+'</div><button class="primary full gif-lock" id="gifSubmit" '+(!gifDraft?'disabled':'')+'>Lock in my GIF</button><details class="gif-link-fallback" id="gifLinkFallback" '+(!key?'open':'')+'><summary>Search the full website / paste a GIF link</summary><a class="gif-external" id="giphySearch" href="'+giphyWebsite()+'" target="_blank" rel="noopener noreferrer">Search all of GIPHY ↗</a><div class="gif-search-row"><input id="gifPaste" type="url" placeholder="Paste a GIPHY link"><button type="button" id="gifPreview">Preview</button><button type="button" id="gifClipboard">Paste</button></div><small>On GIPHY, open a GIF and copy its link. Return here and paste it to select.</small></details></div></div>';
}
function wireGifSearch(s){
 const query=$('#gifQuery'),results=$('#gifSearchResults'),giphy=$('#giphySearch'),picker=$('#gifKeyboard'),key=cleanGiphyKey(s.gifSearchKey||(soloTest?giphyWebKey():''));
 let source=key?'giphy':'web',request=null,debounce=null,offset=0,items=[],hasMore=false,activeTerm='',total=0,busy=false,lastQuery=null;
 const live=()=>picker.isConnected&&state?.round===s.round&&state?.gifStage==='submit'&&!locked;
 function choose(raw,title='Your reaction'){
  const url=extractGifLink(raw);if(!url){toast('Copy a GIF link from GIPHY, not the search page.');return}
  gifDraft='';const selected=$('#gifSelected'),submit=$('#gifSubmit');selected.innerHTML=gifArt(url,title)+'<div class="gif-chosen-copy"><strong>'+esc(title)+'</strong>'+gifSource(url)+'</div>';submit.disabled=true;
  const img=selected.querySelector('img');const ready=()=>{if(!live()||selected.querySelector('img')!==img)return;gifDraft=url;submit.disabled=false;for(const b of results.querySelectorAll('[data-gif-pick]'))b.setAttribute('aria-pressed',String(b.dataset.gifPick===url))};
  const fail=()=>{if(!live()||selected.querySelector('img')!==img)return;gifDraft='';submit.disabled=true;toast('That GIF could not load. Try another.')};
  img.onload=ready;img.onerror=fail;if(img.complete){if(img.naturalWidth)ready();else fail()}
 }
 function updateQuery(){gifQuery=query.value;giphy.href=giphyWebsite(query.value);$('#gifClear').disabled=!gifQuery;for(const chip of picker.querySelectorAll('[data-gif-chip]'))chip.setAttribute('aria-pressed',String(chip.dataset.gifChip.toLowerCase()===gifQuery.trim().toLowerCase()));const link=$('#gifWebOpen');if(link){link.href=giphy.href;link.textContent=query.value.trim()?'Search GIPHY for “'+query.value.trim()+'” ↗':'Explore all GIFs on GIPHY ↗'}}
 function tile(g,i){return '<div class="gif-keyboard-tile-wrap"><button type="button" class="gif-keyboard-tile" data-gif-pick="'+esc(g.url)+'" data-gif-index="'+i+'" aria-label="'+esc(g.title)+'" aria-pressed="'+String(gifDraft===g.url)+'" style="--gif-ratio:'+g.ratio+'"><img src="'+esc(g.preview||g.url)+'" alt="'+esc(g.title)+'" loading="lazy" referrerpolicy="no-referrer"><span class="gif-tile-selected" aria-hidden="true">✓</span></button>'+(source==='commons'?gifSource(g.url):'')+'</div>'}
 function grid(){return '<div class="gif-keyboard-grid">'+items.map(tile).join('')+'</div>'}
 function render(message='',keepScroll=false){
  const prev=keepScroll?results.scrollTop:0;
  if(source==='web'){results.innerHTML='<div class="gif-web-mode"><div class="gif-web-illustration" aria-hidden="true">GIF</div><strong>Search the entire GIPHY library</strong><p>Find obscure scenes, actors and reactions, not just preset GIFs.</p><a id="gifWebOpen" href="'+esc(giphyWebsite(query.value))+'" target="_blank" rel="noopener noreferrer" class="gif-web-button">Explore all GIFs on GIPHY ↗</a><small>Opens GIPHY in a new tab. Copy the GIF link, return here, then tap Paste below. An in-game library can be enabled by the quiz builder.</small></div>';updateQuery();return}
  const attribution=source==='giphy'?'Powered by GIPHY':source==='quick'?'Curated reactions · Quick Picks':'Wikimedia Commons';
  const count=source==='giphy'&&total?' · '+items.length.toLocaleString()+' of '+total.toLocaleString()+' GIFs':items.length?' · '+items.length+' GIFs':'';
  results.innerHTML='<div class="gif-results-meta"><span>'+esc(activeTerm?activeTerm:(source==='giphy'?'Trending':source==='quick'?'Popular reactions':'Search animated images'))+esc(count)+'</span><small>'+esc(attribution)+'</small></div>'+(items.length?grid():'')+(message?'<p class="gif-keyboard-message">'+esc(message)+'</p>':'')+(!items.length&&!message?'<div class="gif-keyboard-empty"><strong>No GIFs found</strong><p>Try a different phrase or search the full website.</p></div>':'')+(hasMore?'<button type="button" id="gifMore" class="gif-load-more">More GIFs ↓</button>':'')+((source==='quick'||message&&source==='giphy')?'<a class="gif-web-inline" href="'+esc(giphyWebsite(query.value))+'" target="_blank" rel="noopener noreferrer">Search the full GIPHY website ↗</a>':'');
  results.scrollTop=prev;
  for(const b of results.querySelectorAll('[data-gif-pick]')){const im=b.querySelector('img');im.onload=()=>{if(source==='quick'&&im.naturalWidth&&im.naturalHeight)b.style.setProperty('--gif-ratio',String(Math.max(.65,Math.min(2.0,im.naturalWidth/im.naturalHeight))))};im.onerror=()=>{const g=items[+b.dataset.gifIndex];if(source==='quick'&&im.src!==g.url){im.src=g.url;return}b.classList.add('gif-tile-unavailable');im.alt='GIF unavailable';};b.onclick=()=>choose(b.dataset.gifPick,items[+b.dataset.gifIndex]?.title)}
  if($('#gifMore'))$('#gifMore').onclick=()=>search(true);
 }
 async function search(append=false,force=false){
  if(!live()||append&&(busy||!hasMore||query.value.trim()!==activeTerm))return;
  const term=query.value.trim(),signature=source+'|'+term;
  if(!append&&!force&&signature===lastQuery)return;
  clearTimeout(debounce);request?.abort();request=new AbortController();const controller=request,epoch=++gifSearchEpoch;
  if(!append){lastQuery=signature;items=[];offset=0;hasMore=false;activeTerm=term;total=0;results.scrollTop=0}
  busy=false;
  if(source==='web'){render();return}
  if(source==='quick'){items=quickReactionResults(term);render(items.length?'':'No saved reactions match. Search the full GIPHY website instead.');return}
  if(source==='commons'&&!term){render('Type a keyword to search Wikimedia Commons.');return}
  busy=true;
  if(append){const more=$('#gifMore');if(more){more.disabled=true;more.textContent='Loading…'}}else render('Searching animated GIFs…');
  const stillCurrent=()=>live()&&epoch===gifSearchEpoch&&!controller.signal.aborted;
  const signal=typeof AbortSignal.any==='function'?AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]):controller.signal;
  try{
   let batch=[];
   if(source==='giphy'){
    const d=await fetchGiphy(key,term,offset,GIPHY_PAGE_SIZE,signal);if(!stillCurrent())return;batch=d.data.map(giphyResult).filter(Boolean);offset+=Number(d.pagination.count??d.data.length);total=Number(d.pagination.total_count||0);hasMore=offset<total&&offset<=GIPHY_MAX_OFFSET&&d.data.length>0&&batch.length>0;
   }else{
    const qs=new URLSearchParams({action:'query',format:'json',origin:'*',generator:'search',gsrnamespace:'6',gsrsearch:term+' filemime:image/gif',gsrlimit:'48',gsroffset:String(offset),prop:'imageinfo',iiprop:'url|mime'});
    const r=await fetch('https://commons.wikimedia.org/w/api.php?'+qs,{signal});if(!r.ok)throw Error('GIF search is temporarily unavailable. Try the full GIPHY website.');
    const d=await r.json();if(!stillCurrent())return;batch=Object.values(d.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0)).map(p=>({url:gifURL(p.imageinfo?.[0]?.url),title:p.title?.replace(/^File:/,'').replace(/\.gif$/i,''),ratio:1.32})).filter(x=>x.url);offset=Number(d.continue?.gsroffset||offset+48);hasMore=!!d.continue&&batch.length>0;
   }
   items=append?[...items,...batch]:batch;render('',append);
  }catch(e){if(stillCurrent()){hasMore=false;lastQuery=null;render(e.name==='TimeoutError'?'GIF search timed out. Search the full GIPHY website or retry.':e.message||'GIF search unavailable. Try the full website.',append)}}finally{if(stillCurrent())busy=false}
 }
 function switchSource(next){source=next;for(const b of picker.querySelectorAll('[data-gif-mode]'))b.setAttribute('aria-pressed',String(b.dataset.gifMode===next));search(false,true)}
 for(const b of picker.querySelectorAll('[data-gif-mode]'))b.onclick=()=>switchSource(b.dataset.gifMode);
 for(const b of picker.querySelectorAll('[data-gif-chip]'))b.onclick=()=>{query.value=b.dataset.gifChip;updateQuery();search()};
 query.oninput=()=>{updateQuery();clearTimeout(debounce);if(source==='web'||source==='quick')search();else {request?.abort();busy=false;lastQuery=null;hasMore=false;debounce=setTimeout(()=>search(),900)}};
 $('#gifClear').onclick=()=>{query.value='';updateQuery();search();query.focus()};
 $('#gifSearch').onsubmit=e=>{e.preventDefault();updateQuery();if(source==='web')window.open(giphyWebsite(query.value),'_blank','noopener,noreferrer');else search();query.blur()};
 $('#gifPreview').onclick=()=>choose($('#gifPaste').value);
 $('#gifPaste').onpaste=e=>{const url=extractGifLink(e.clipboardData?.getData('text')||'');if(url){e.preventDefault();$('#gifPaste').value=url;choose(url)}};
 $('#gifClipboard').onclick=async()=>{try{const text=await navigator.clipboard.readText();if(!live())return;$('#gifPaste').value=text;choose(text)}catch{toast('Press and hold the link field to paste.');$('#gifPaste').focus()}};
 $('#gifSubmit').onclick=()=>{if(gifDraft)sendAnswer(gifDraft)};
 results.onscroll=()=>{if(source==='giphy'&&hasMore&&!busy&&results.scrollHeight-results.scrollTop-results.clientHeight<180)search(true)};
 updateQuery();search();
}

// Local builder test session. It runs the same answer engine and player
// renderer but never creates, joins, publishes or polls an online room.
const SOLO_DEMOS=[
 {url:'demo:surprised',title:'Plot twist!',emoji:'😲',motion:'solo-demo-shake'},
 {url:'demo:laugh',title:'Can’t stop laughing',emoji:'🤣',motion:'solo-demo-roll'},
 {url:'demo:clap',title:'Bravo!',emoji:'👏',motion:'solo-demo-bounce'}
];
function soloSetup(){
 role='';app.dataset.view='setup';
 app.innerHTML=head('<button id="soloBackHome" class="ghost">Home</button>')+'<section class="panel stack solo-start"><div class="eyebrow">Builder test</div><h1>Try your quiz.</h1><p>Play on this device without creating a room. See photos, questions, score previews and every round’s reveal.</p><div class="result"><strong>'+activeDeck().length+' selected rounds on this device</strong><p class="muted">Your test will not change the saved quiz or any multiplayer scores.</p></div><button class="primary full" id="soloSaved">Test saved quiz</button><button id="soloEdit">Build or edit quiz</button><div class="solo-import"><h3>Built on another device?</h3><p>Export your quiz from the builder, send the JSON file to this phone, then import it here for a one-time test. It will not replace the quiz saved on your phone.</p><button id="soloImport">Import quiz to test</button><input type="file" id="soloFile" accept=".json,application/json" class="hidden"></div></section>';
 $('#soloBackHome').onclick=home;$('#soloSaved').onclick=()=>startSoloTest(activeDeck(),'soloSetup');$('#soloEdit').onclick=editor;$('#soloImport').onclick=()=>$('#soloFile').click();
 $('#soloFile').onchange=async e=>{
  try{const f=e.target.files[0];if(!f)return;if(f.size>250e6)throw Error('Quiz file is too large.');const obj=JSON.parse(await f.text());let qs=Array.isArray(obj)?obj:obj.rounds;if(!Array.isArray(qs)||qs.length>LIBRARY_LIMIT)throw Error('Invalid Italy Quest quiz file.');qs=obj.version===4?qs.map(normalized):migrateLineup(qs.map(normalized));startSoloTest(qs.filter(q=>q.enabled!==false),'soloSetup')}catch(err){toast(err.message||'Could not open that quiz.')}finally{e.target.value=''}
 };
}
function startSoloTest(rounds=activeDeck(),origin='editor'){
 if(batchUploading){toast('Wait for photos to finish uploading.');return false}
 const selected=rounds.filter(q=>q.enabled!==false);
 if(!selected.length){toast('Include at least one round before testing.');return false}
 const bad=selected.findIndex(q=>!valid(q));if(bad!==-1){toast('Round '+(bad+1)+' needs a photo or completed answer before it can be tested.');return false}
 stopOnline();practiceDeck=[];sessionPinPhotos=new Map();soloTest={deck:structuredClone(selected),origin,results:{}};room='SOLO';secret='';role='player';players={[playerId]:{id:playerId,name:'Quiz tester',avatar:playerAvatar,score:0}};answers={};state=null;lastRound=-1;lastRev=-1;rev=0;phase='lobby';round=-1;deadline=0;rankScreen=false;gifSearchEpoch++;drawDraft=[];drawDraftRound=-1;resetFlag();choiceDraft.clear();pinDraft=null;gifDraft='';gifQuery='';locked=false;advance();return true;
}
function soloResultReady(){return phase==='reveal'&&(!isDrawing()||drawStage==='judged')&&(currentQuestion()?.kind!=='gif'||gifStage==='results')}
function publishSolo(){
 if(soloResultReady()){soloTest.results[round]=answers[playerId]?.points||0;players[playerId].score=Object.values(soloTest.results).reduce((a,b)=>a+b,0)}
 receive(publicState());
}
function soloJump(index){
 if(!soloTest||!Number.isInteger(index)||index<0||index>=gameTotal())return;
 delete soloTest.results[index];players[playerId].score=Object.values(soloTest.results).reduce((a,b)=>a+b,0);round=index-1;state=null;lastRound=-1;locked=false;gifSearchEpoch++;drawDraft=[];drawDraftRound=-1;resetFlag();choiceDraft.clear();pinDraft=null;gifDraft='';gifQuery='';advance();
}
function exitSolo(){
 const origin=soloTest?.origin;soloTest=null;state=null;room='';players={};answers={};phase='lobby';round=-1;deadline=0;locked=false;stopOnline();
 if(origin==='editor')editor();else if(origin==='setup')setup();else soloSetup();
}
function soloResults(){
 app.dataset.view='controller';const total=Object.values(soloTest.results).reduce((a,b)=>a+b,0);
 app.innerHTML='<div class="controller">'+head('<span class="pill">SOLO TEST</span>')+'<section class="panel center stack"><div class="eyebrow">Test complete</div>'+mascot(playerAvatar,'happy','large')+'<h1>Bravo!</h1><div class="stat">'+total.toLocaleString()+' pts</div><p>'+Object.keys(soloTest.results).length+' of '+gameTotal()+' rounds reviewed.</p><p class="muted">This is a private test score. Your quiz and multiplayer scores are unchanged.</p><button class="primary full" id="soloReplay">Test again</button><button class="ghost full" id="soloExit">Return '+(soloTest.origin==='editor'?'to builder':'to test menu')+'</button></section></div>';
 $('#soloReplay').onclick=()=>startSoloTest(soloTest.deck,soloTest.origin);$('#soloExit').onclick=exitSolo;
}
function soloExtra(){
 const q=currentQuestion();if(!q||phase!=='reveal')return '';
 if(isDrawing()){
  const sketch=answers[playerId]?.sketch;
  return '<section class="panel stack solo-review"><h3>'+(drawStage==='gallery'?'Your drawing':'Drawing result')+'</h3>'+(sketch?'<div class="draw-frame">'+sketchSVG(sketch)+'</div>':'<p>No drawing submitted.</p>')+(drawStage==='judged'?'<h3>Reference</h3><div class="draw-frame">'+referenceArt(q.drawType)+'</div>':'')+'</section>';
 }
 if(q.kind==='location')return '<section class="panel stack solo-review"><h3>Target and your guess</h3><div class="pin-image-wrap"><img src="'+q.photo+'" alt="Location result"><div class="pin-overlay">'+pinZone(q)+pinMarker(answers[playerId]?.pin,'●','pin-guess')+'</div></div><p>'+esc(q.fact||'The green area shows the correct location.')+'</p></section>';
 if(q.kind==='choice')return '<section class="panel stack solo-review"><h3>Answer choices</h3><div class="options">'+q.options.map((o,i)=>'<div class="choice '+(correctChoices(q).includes(i)?'correct':'wrong')+'"><span class="letter">'+ABC[i]+'</span>'+esc(o)+'</div>').join('')+'</div></section>';
 return '';
}
function wireSoloToolbar(){
 // The actual mobile controller remains intact; these controls replace the
 // missing TV/host controls and provide fast navigation while testing.
 if($('#soloControls'))return;
 const c=app.querySelector('.controller');if(!c)return;
 const header=c.querySelector('header');
 header?.insertAdjacentHTML('afterend','<div class="solo-test-bar"><div class="row between"><strong>Private test · no room</strong><button class="ghost" id="soloExit">Exit test</button></div><label for="soloJump">Jump to round</label><select id="soloJump">'+soloTest.deck.map((q,i)=>'<option value="'+i+'" '+(round===i?'selected':'')+'>'+String(i+1)+'. '+esc(roundLabel(q))+' — '+esc(roundTitle(q).slice(0,80))+'</option>').join('')+'</select></div>');
 const gallery=phase==='reveal'&&currentQuestion()?.kind==='gif'&&gifStage==='gallery',judge=phase==='reveal'&&isDrawing()&&drawStage==='gallery';
 const question=phase==='question';
 const action=gallery?'Open voting':judge?'Judge drawing':question?(currentQuestion()?.kind==='gif'?(gifStage==='vote'?'Show voting results':'Reveal GIFs now'):'Reveal / skip answer'):(round===gameTotal()-1?'Finish test':'Next round');
 c.insertAdjacentHTML('beforeend',soloExtra()+'<section class="solo-controls" id="soloControls"><button class="primary full" id="soloContinue">'+action+'</button><div class="row between"><button class="ghost" id="soloPrev" '+(round===0?'disabled':'')+'>Previous round</button><button class="ghost" id="soloRetry">Retry this round</button></div></section>');
 $('#soloExit').onclick=exitSolo;$('#soloJump').onchange=e=>soloJump(+e.target.value);$('#soloPrev').onclick=()=>soloJump(round-1);$('#soloRetry').onclick=()=>soloJump(round);
 $('#soloContinue').onclick=()=>{if(gallery)startGifVoting();else if(judge){drawIndex=Math.max(0,drawGallery.length-1);judgeDrawing()}else if(question)reveal();else advance()};
 // In solo mode nothing is waiting on a TV. Replace only system status text.
 const messages={
 'Look at the TV.':'Review the preview below.',
 'Look at the TV for the next round.':'Use Next round to continue.',
 'Look at the TV for the reveal.':'Your answer is being revealed here.',
 'Look at the TV for the big reveal.':'The GIF gallery will appear here.',
 'Watch the TV for the gallery.':'Your drawing will appear here.',
 'Look at the TV. Voting will open shortly.':'Review these reactions, then open voting.',
 'Look at the TV for the results.':'Your voting results will appear here.',
 'Pin locked. Watch the TV for the reveal.':'Pin locked. Your result will appear here.'
 };
 for(const el of c.querySelectorAll('p'))if(messages[el.textContent.trim()])el.textContent=messages[el.textContent.trim()];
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

function joinURL(){return mode==='lan'?serverBase+'/?room='+room:location.origin+location.pathname+'?v=23&room='+room}
function qrCanvas(url){let canvas=document.createElement('canvas');try{let q=new LocalQRCode(-1,1);q.addData(url);q.make();let n=q.getModuleCount(),scale=8;canvas.width=canvas.height=(n+8)*scale;let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#162d27';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);canvas.className='qr';canvas.setAttribute('aria-label','Join game QR code');return canvas}catch{return document.createTextNode('Use the join address below.')}}
async function startHost(){
 stopOnline();const epoch=onlineEpoch;
 practiceDeck=[];sessionPinPhotos=new Map();lastPinImageRound=-1;for(const q of activeDeck().filter(q=>['location','gif'].includes(q.kind)))sessionPinPhotos.set(q,await compactPinPhoto(q.photo));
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
function basePublicState(){const q=currentQuestion();if(isDrawing()&&phase!=='finished'){const judged=drawStage==='judged',win=drawGallery[0],winners=drawGallery.filter(e=>e.accuracy===win?.accuracy);return {room,rev,phase,round,total:gameTotal(),deadline,seconds:q.seconds,question:DRAW_TYPES[q.drawType].prompt,kind:'text',options:[],players:Object.values(players).map(p=>({id:p.id,name:packName(p.name,p.avatar),score:p.score,answered:!!answers[p.id],last:judged?(answers[p.id]?.points||0):undefined,correct:judged?!!answers[p.id]?.correct:undefined})),answer:phase==='reveal'?(judged?(win?'Winner: '+winners.map(e=>e.name).join(' & ').slice(0,350):'No submissions'):'Gallery time!'):'',correct:null,explanation:phase==='reveal'?(judged?(win?'Best accuracy: '+win.accuracy.toFixed(1)+'%. See the TV for the rankings.' : 'No sketches were submitted.'):'Watch every drawing on the TV. Scores will be revealed at the end.') : ''}}return {room,rev,phase,round,total:gameTotal(),deadline,seconds:q?.seconds||0,question:phase==='question'||phase==='reveal'?(q.kind==='choice'?choiceQuestion(q):((q.photoMode==='appearing'?'Appearing Photo · ':'')+q.question).slice(0,240)):'',kind:q?.kind||'choice',options:q?.kind==='choice'?q.options:[],players:Object.values(players).map(p=>({id:p.id,name:packName(p.name,p.avatar),score:p.score,answered:!!answers[p.id],last:phase==='reveal'?(answers[p.id]?.points??0):undefined,units:phase==='reveal'?(answers[p.id]?.units??0):undefined,correct:phase==='reveal'?!!answers[p.id]?.correct:undefined})),answer:phase==='reveal'?(q.kind==='choice'?choiceReveal(q):(q.reveal||q.aliases.split('|')[0])):'',correct:phase==='reveal'&&q.kind==='choice'?(correctChoices(q)[0]??null):null,explanation:phase==='reveal'?q.fact:''}}
function publicState(){if(currentQuestion()?.kind==='gif'&&['question','reveal'].includes(phase))return gifPublicState();const s={...basePublicState(),practice:practicing(),practiceCount:practiceDeck.length};const q=currentQuestion();if(q?.kind==='location'&&(phase==='question'||phase==='reveal')){s.image=sessionPinPhotos.get(q)||q.photo;s.options=[];s.answer=phase==='reveal'?(q.reveal||'Target location revealed on TV'):'';s.explanation=phase==='reveal'?q.fact:'';s.correct=null}return s}
let publishChain=Promise.resolve();
function publish(required=false){
 rev++;if(soloTest){publishSolo();return Promise.resolve()}return syncState(required)
}
function syncState(required=false){
 const current=publicState(),code=room,key=secret,epoch=onlineEpoch;
 const task=publishChain.catch(()=>{}).then(async()=>{
  if(epoch!==onlineEpoch||role!=='host'||current.rev<=lastSyncedRev)return;
  const payload={...current};if(mode!=='lan'&&current.image&&lastPinImageRound===current.round)delete payload.image;
  await api('state',{room:code,secret:key,state:payload});if(current.image)lastPinImageRound=current.round;
  if(epoch===onlineEpoch)lastSyncedRev=Math.max(lastSyncedRev,current.rev)
 });
 publishChain=task.catch(()=>{});
 return required?task:task.catch(()=>{})
}

function cleanAnswer(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
// Correct answers receive a small accuracy floor and a large decaying speed bonus.
function speedPoints(correct,remainingMs,durationMs){return correct?100+Math.round(900*Math.min(1,Math.max(0,remainingMs)/Math.max(1,durationMs))):0}
function fastestCorrect(){return Object.entries(answers).filter(([,a])=>a.correct&&Number.isFinite(a.elapsedMs)).map(([id,a])=>({name:players[id].name,...a})).sort((a,b)=>a.elapsedMs-b.elapsedMs)[0]}
function handle(m){if(!m||typeof m.id!=='string'||!/^[a-f0-9]{24}$/.test(m.id))return;if(m.type==='join'){if(!players[m.id]&&Object.keys(players).length<60){let {name,avatar}=unpackName(m.name);if(!name)return;players[m.id]={id:m.id,name,avatar,score:0};hostRender();publish()}return}const receivedAt=mode==='lan'?Date.now():Number(m.receivedAt)||Date.now();if(currentQuestion()?.kind==='gif'&&['question','reveal'].includes(phase)){handleGif(m,receivedAt);return}if(m.type==='answer'&&phase==='question'&&m.round===round&&players[m.id]&&!answers[m.id]&&receivedAt<=deadline+250){if(isDrawing()){const sketch=decodeDrawing(m.value);if(!sketch||sketch.flagCells&&!isFlagType(currentQuestion().drawType))return;answers[m.id]={sketch,points:0,correct:false};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length)closeDrawing();return}const q=currentQuestion();let correct=false,units=0;if(q.kind==='location'){const pin=decodePin(m.value);if(!pin)return;const result=pinScore(q,pin,deadline-receivedAt);answers[m.id]={...result,pin,units:result.correct?1:0,elapsedMs:Math.max(0,receivedAt-(deadline-q.seconds*1000))};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length)reveal();return}if(q.kind==='choice'){const result=choiceResult(q,m.value);if(!result)return;({correct,units}=result)}else{if(typeof m.value!=='string'||!m.value.trim()||m.value.length>160)return;let accepted=[...q.aliases.split('|'),q.reveal].map(cleanAnswer).filter(Boolean);correct=accepted.includes(cleanAnswer(m.value));units=correct?1:0}let points=units*speedPoints(true,deadline-receivedAt,q.seconds*1000);const elapsedMs=Math.max(0,Math.min(q.seconds*1000,receivedAt-(deadline-q.seconds*1000)));answers[m.id]={correct,points,elapsedMs,units};hostRender();publish();if(Object.keys(answers).length===Object.keys(players).length&&Object.keys(players).length>0)reveal()}}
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

function advance(){rankScreen=false;if(phase==='lobby'&&Object.keys(players).length===0){toast('At least one player needs to join.');return}round++;if(currentQuestion()?.kind==='gif'){startGifRound();return}if(isDrawing()){answers={};phase='question';drawStage='draw';drawGallery=[];drawIndex=0;drawingScored=false;deadline=Date.now()+currentQuestion().seconds*1000;hostRender();publish();return}if(round>=gameTotal()){phase='finished';deadline=0;hostRender();publish();return}answers={};phase='question';deadline=Date.now()+currentQuestion().seconds*1000;hostRender();publish()}
function reveal(){if(phase!=='question')return;if(currentQuestion()?.kind==='gif'){if(gifStage==='submit')closeGifEntries();else if(gifStage==='vote')finishGifVoting();return}if(isDrawing()){closeDrawing();return}phase='reveal';deadline=0;if(!practicing())for(const [id,a] of Object.entries(answers))players[id].score+=a.points;hostRender();publish()}
function leaderboard(){
 const showReveal=phase==='reveal'&&!practicing()&&(!isDrawing()||drawStage==='judged'),final=phase==='finished',list=Object.values(players).map(p=>({...p,last:showReveal?(answers[p.id]?.points||0):0,correct:showReveal?!!answers[p.id]?.correct:false}));
 return list.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)).map(p=>{
  const mood=final||showReveal?rankMood(list,p,final):answers[p.id]?'nervous':'idle';
  return '<div class="rank-card '+(final&&rankOf(list,p)===1?'rank-winner':'')+'">'+mascot(p.avatar,mood,'small')+'<div class="rank-main"><div class="rank-top">'+rankDisplay(list,p,showReveal)+'<strong>'+esc(p.name)+'</strong></div><small>'+esc(showReveal?(currentQuestion()?.kind==='gif'?(p.last+' '+(p.last===1?'vote':'votes')+' received'):isDrawing()?(p.correct?'Top artist!':'Drawing bonus'):reactionPhrase(p)):avatarInfo(p.avatar).name)+'</small></div><div class="rank-points"><strong>'+p.score.toLocaleString()+'</strong>'+(showReveal?'<small class="'+(p.correct?'earned':'')+'">+'+(p.last||0)+' pts</small>':'<small>pts</small>')+'</div></div>'
 }).join('')
}
function hostRender(){if(role!=='host')return;app.dataset.view='host';app.dataset.phase=phase;const q=currentQuestion(),list=Object.values(players),done=Object.keys(answers).length;let top=head('<span class="pill">ROOM '+room+'</span><button class="ghost" id="fs">⛶ Full screen</button><button class="ghost" id="end">End game</button>',flagChallenge(q?.drawType,phase));
if(practicing())top+='<div class="practice-banner"><strong>Practice · scores do not count</strong><button class="ghost" id="skipPractice">Skip remaining practice</button></div>';if(isDrawing()&&phase!=='finished'){drawingHost(top,list)}else if(q?.kind==='gif'&&(phase==='question'||phase==='reveal')&&!rankScreen){gifHost(top,q,list)}else if(q?.kind==='location'&&(phase==='question'||phase==='reveal')){locationHost(top,q,list)}else if(phase==='reveal'&&rankScreen){app.innerHTML=top+'<section class="panel stack"><div class="row between"><div><div class="eyebrow">La classifica · Rankings</div><h2>Live rankings</h2></div><span class="status">'+hostRoundLabel()+'</span></div><div class="rank-grid rank-stage">'+leaderboard()+'</div><div class="row between"><button class="ghost" id="backReveal">← Answer reveal</button><button class="primary" id="next">'+(round===gameTotal()-1?'Final rankings':'Next round')+' →</button></div></section>';$('#backReveal').onclick=()=>{rankScreen=false;hostRender()};$('#next').onclick=advance}else if(phase==='lobby'){app.innerHTML=top+'<div class="grid2"><section class="panel stack"><div class="eyebrow">Scan to join</div><h2>Grab your phone!</h2><div class="row"><div id="qr"></div><div><div class="muted">ROOM CODE</div><div class="joincode">'+room+'</div></div></div><div class="joinurl">'+esc(joinURL())+'</div><button id="copy">Copy join link</button></section><section class="panel stack"><div class="row between"><h2>Players</h2><span class="status">'+list.length+' joined</span></div><div class="players">'+(list.map(p=>mascotCard(p)).join('')||'<p class="muted">Waiting for players…</p>')+'</div><button class="primary" id="next" '+(!list.length?'disabled':'')+'>Start '+activeDeck().length+'-round game →</button><button id="practice" '+(!list.length?'disabled':'')+'>Practice all question types</button><small>Random warm-up rounds; no points carry into the real game.</small></section></div>';$('#qr').append(qrCanvas(joinURL()));$('#copy').onclick=()=>copyText(joinURL());$('#next').onclick=advance;$('#practice').onclick=()=>{if(!list.length)return;practiceDeck=makePracticeDeck();advance()}}
else if(phase==='finished'){app.innerHTML=top+'<section class="panel center"><div class="eyebrow">La vittoria!</div><h1>'+esc(list.filter(p=>rankOf(list,p)===1).map(p=>p.name).join(' & ')||'Everyone')+'</h1><p class="muted">Italy Quest final rankings</p>'+podiumView(list)+'<div class="podium">'+leaderboard()+'</div><button class="primary" id="restart">Return to home</button></section>';$('#restart').onclick=endHost}
else{let shown=phase==='reveal',fastest=shown?fastestCorrect():null,title=q.kind==='choice'?correctTitle(q):(q.reveal||q.aliases.split('|')[0]);app.innerHTML=top+'<div class="row between" style="margin-bottom:12px"><div class="progress">'+hostRoundLabel()+'</div><div class="answercount">'+done+' / '+list.length+' answered</div><div class="row"><span id="clock" class="stat">'+(shown?'✓':Math.max(0,Math.ceil((deadline-Date.now())/1000)))+'</span><span>'+(!shown?'sec':'revealed')+'</span></div></div><div class="timerbar" style="margin-bottom:18px"><i id="timebar" style="width:100%"></i></div><div class="round"><div class="photo '+(!q.photo?'nophoto':'')+'">'+(q.photo?roundPhotoMarkup(q,shown):'<div class="symbol">'+(shown?'✦':'?')+'</div><div class="eyebrow">'+(shown?'The answer':'Mystery round')+'</div><h2>'+esc(shown?title:'Think Italian.')+'</h2>')+'</div><section class="panel stack"><h2>'+esc(q.question)+'</h2>'+(q.photoMode==='appearing'?'<div class="status">Appearing Photo · 20-second reveal</div>':'')+(q.kind==='choice'&&choiceGuide(q)?'<div class="status">'+choiceGuide(q)+'</div>':'')+(q.kind==='choice'?'<div class="options">'+q.options.map((o,i)=>'<div class="choice '+(shown?(correctChoices(q).includes(i)?'correct':'wrong'):'')+'"><span class="letter">'+ABC[i]+'</span>'+esc(o)+'</div>').join('')+'</div>':'<p class="muted">'+(shown?'':'Type your answer on your phone.')+'</p>')+(shown?'<div class="result"><div class="eyebrow">The answer</div><div class="bigtext">'+esc(title)+'</div>'+(q.kind==='choice'&&correctChoices(q).length>1&&q.reveal?'<p>'+esc(q.reveal)+'</p>':'')+'<p>'+esc(q.fact)+'</p></div>'+(fastest?'<div class="status">⚡ Fastest correct: '+esc(fastest.name)+' · '+(fastest.elapsedMs/1000).toFixed(1)+'s · +'+fastest.points+' pts</div>':'')+'<button class="primary" id="showRanks">Show rankings →</button><button class="ghost" id="next">'+(round===gameTotal()-1?'Final rankings':'Next round')+' →</button>':'<button class="ghost" id="reveal">Reveal now</button>')+'</section></div><section class="panel" style="margin-top:18px"><div class="row between"><h3>Leaderboard</h3><span class="muted">Per correct answer: 100 points + up to 900 speed bonus</span></div><div class="rank-grid" style="margin-top:12px">'+leaderboard()+'</div></section>';if(shown){$('#next').onclick=advance;$('#showRanks').onclick=()=>{rankScreen=true;hostRender()}}else $('#reveal').onclick=reveal;tick()}
if($('#skipPractice'))$('#skipPractice').onclick=()=>{if(confirm('Skip the remaining practice rounds and begin the real quiz?')){round=practiceDeck.length-1;advance()}};$('#fs').onclick=full;$('#end').onclick=()=>{if(confirm('End this game and return to the home screen?'))endHost()}}
async function endHost(){const code=room,key=secret;role='';stopOnline();home();await api('end',{room:code,secret:key}).catch(()=>{})}
const AVATAR_CATEGORIES=['All','Kitchen','Landmarks','Dolce vita','Art & history','Nature'];
const avatarCategory=a=>a.category||'Kitchen';
function filteredAvatars(category='All',query=''){const needle=cleanAnswer(query);return AVATARS.filter(a=>(category==='All'||avatarCategory(a)===category)&&(!needle||cleanAnswer(a.name+' '+a.id+' '+avatarCategory(a)+' '+a.quip).includes(needle)))}
function avatarCards(list){return list.length?list.map(a=>'<button type="button" class="avatar-choice" data-avatar="'+a.id+'" aria-pressed="'+(a.id===playerAvatar)+'">'+mascot(a.id,'idle','picker')+'<strong>'+esc(a.name)+'</strong><small>'+esc(a.quip)+'</small></button>').join(''):'<p class="empty-avatars">No characters match your search.</p>'}
function selectedAvatarCard(){const a=avatarInfo(playerAvatar);return mascot(a.id,'happy','medium')+'<div><small>YOUR CHARACTER · '+esc(avatarCategory(a))+'</small><strong>'+esc(a.name)+'</strong><p>'+esc(a.quip)+'</p></div>'}
function avatarWorkshop(){return '<fieldset class="avatar-fieldset"><legend>Choose your character <small>'+AVATARS.length+' to discover</small></legend><div id="avatarSelected" class="avatar-selected" aria-live="polite">'+selectedAvatarCard()+'</div><div class="avatar-tools"><label class="avatar-search"><span>Search characters</span><input id="avatarSearch" type="search" placeholder="Try Vespa or gelato…" autocomplete="off"></label><label class="avatar-category"><span>Theme</span><select id="avatarCategory">'+AVATAR_CATEGORIES.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label><button type="button" class="ghost avatar-random" id="randomAvatar">Surprise me</button></div><div id="avatarCount" class="avatar-count" role="status">'+AVATARS.length+' characters</div><div id="avatarPicker" class="avatar-picker" tabindex="0" aria-label="Character choices">'+avatarCards(AVATARS)+'</div></fieldset>'}
function wireAvatarWorkshop(){
 const picker=$('#avatarPicker'),search=$('#avatarSearch'),category=$('#avatarCategory');
 function choose(id){playerAvatar=avatarInfo(id).id;localStorage.setItem('italy-avatar',playerAvatar);$('#avatarSelected').innerHTML=selectedAvatarCard();for(const c of picker.querySelectorAll('[data-avatar]'))c.setAttribute('aria-pressed',String(c.dataset.avatar===playerAvatar))}
 function filter(){const list=filteredAvatars(category.value,search.value);picker.innerHTML=avatarCards(list);picker.scrollTop=0;$('#avatarCount').textContent=list.length+' character'+(list.length===1?'':'s')}
 picker.onclick=e=>{const b=e.target.closest('[data-avatar]');if(b)choose(b.dataset.avatar)};
 search.oninput=filter;category.onchange=filter;$('#randomAvatar').onclick=()=>{const list=filteredAvatars(category.value,search.value).filter(a=>a.id!==playerAvatar);const pool=list.length?list:AVATARS.filter(a=>a.id!==playerAvatar);const next=pool[crypto.getRandomValues(new Uint16Array(1))[0]%pool.length];choose(next.id);if(!filteredAvatars(category.value,search.value).some(a=>a.id===next.id)){category.value='All';search.value='';filter()}picker.querySelector('[data-avatar="'+next.id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})}
}
function joinForm(){role='join';app.dataset.view='controller';app.innerHTML='<div class="controller">'+head('<button class="ghost" id="back">Home</button>')+'<section class="panel stack"><h1>Join the quest.</h1><form id="joinform"><label for="code">Room code</label><input id="code" placeholder="ABC123" maxlength="6" required autocomplete="off" autocapitalize="characters" value="'+esc(room||requested)+'"><label for="name">Your nickname</label><input id="name" placeholder="e.g. The Roman" maxlength="23" required autocomplete="nickname" value="'+esc(localStorage.getItem('italy-name')||'')+'">'+avatarWorkshop()+'<button class="primary full" style="margin-top:17px" id="joinbtn">Join game →</button></form><p class="muted">Look at the TV for the room code. No account needed. Use the same join link as the host.</p></section></div>';wireAvatarWorkshop();$('#back').onclick=home;$('#joinform').onsubmit=async e=>{e.preventDefault();room=$('#code').value.trim().toUpperCase();playerName=cleanNickname($('#name').value);if(!/^[A-Z2-9]{6}$/.test(room)||!playerName){toast('Enter the six-character room code and a nickname.');return}localStorage.setItem('italy-name',playerName);$('#joinbtn').disabled=true;$('#joinbtn').textContent='Joining…';try{await startPlayer()}catch(e){if(role!=='player')return;role='join';stopOnline();toast(e.message);joinForm()}}}
async function startPlayer(){
 stopOnline();const epoch=onlineEpoch;
 locked=false;choiceDraft.clear();lastRound=-1;lastRev=-1;role='player';state=null;drawDraft=[];drawDraftRound=-1;resetFlag();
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
function receive(s){if(role!=='player'||!s||s.room!==room||!Array.isArray(s.players)||!Number.isFinite(s.rev)||s.rev<=lastRev)return;let oldGifStage=state?.gifStage,oldPhase=state?.phase,oldRound=lastRound,lastPlayer=state?.players?.find(p=>p.id===playerId);s={...s,players:s.players.map(p=>({...p,...unpackName(p.name)}))};state=s;lastRev=s.rev;if(s.round!==lastRound){lastRound=s.round;locked=false;pendingAnswer=null;choiceDraft.clear();pinDraft=null;gifDraft='';gifQuery=''}if(oldGifStage!==s.gifStage){locked=false;pendingAnswer=null;}let p=s.players.find(x=>x.id===playerId);if(p)joinAccepted?.();if(p?.answered){locked=true;pendingAnswer=null}if(s.phase!=='question')pendingAnswer=null;if(oldGifStage===s.gifStage&&oldPhase===s.phase&&oldRound===s.round&&lastPlayer?.answered===p?.answered&&s.phase==='question'&&($('#answerForm')||$('#drawPad')||$('#submitChoices')||$('#pinSubmit')||$('#gifSearch'))&&!locked)return;playerRender()}
function choiceControls(s){const multi=allState(s);return (multi?'<p class="multi-instruction">Select all correct answers, then lock them in. Each correct choice earns points; each incorrect choice cancels one correct choice.</p>':'')+'<div class="options">'+s.options.map((o,i)=>'<button class="choice" data-answer="'+i+'" '+(multi?'aria-pressed="'+choiceDraft.has(i)+'"':'')+'><span class="letter">'+ABC[i]+'</span><span class="answer-label">'+esc(o)+'</span>'+(multi?'<span class="selection-mark" aria-hidden="true">'+(choiceDraft.has(i)?'✓':'○')+'</span>':'')+'</button>').join('')+'</div>'+(multi?'<button type="button" class="primary full" id="submitChoices" '+(!choiceDraft.size?'disabled':'')+'>'+(choiceDraft.size?'Lock in '+choiceDraft.size+' selected →':'Select answers to continue')+'</button>':'')}
function renderPlayerScreen(){app.dataset.view='controller';let s=state,p=s.players.find(x=>x.id===playerId),html=head('<span class="pill">'+(soloTest?'SOLO TEST':room)+'</span>',flagChallenge(drawStateType(s),s.phase));if(s.practice)html+='<div class="practice-banner">Practice · scores do not count</div>';if(soloTest&&['question','reveal'].includes(s.phase)&&currentQuestion()?.photo&&!['gif','location'].includes(s.kind)&&!isDrawState(s))html+='<div class="solo-photo">'+roundPhotoMarkup(currentQuestion(),s.phase==='reveal')+'</div>';if(p&&s.phase!=='lobby')html+='<div class="controller-rankbar">'+mascot(p.avatar,'idle','small')+'<div><strong>'+esc(p.name)+'</strong><small>'+avatarInfo(p.avatar).name+'</small></div>'+personalRank(s.players,p,!s.practice&&s.phase==='reveal'&&Number.isFinite(p.last))+'</div>';if(p&&s.kind==='gif'&&['question','reveal'].includes(s.phase)){gifPlayer(s,p,html);return}if(p&&s.kind==='location'&&(s.phase==='question'||s.phase==='reveal')){locationPlayer(s,p,html);return}if(p&&isDrawState(s)&&(s.phase==='question'||s.phase==='reveal')){drawingPlayer(s,p,html);return}if(!p){html+='<section class="panel center stack"><h2>Joining…</h2><p>Waiting for your host.</p></section>'}else if(s.phase==='lobby'){html+='<section class="panel center stack">'+mascot(p.avatar,'happy','large')+'<h2>Benvenuto, '+esc(p.name)+'!</h2><p class="avatar-quip">'+avatarInfo(p.avatar).quip+'</p><p>You’re in. Look at the TV and wait for the game to start.</p><div class="status">'+s.players.length+' players connected</div></section>'}else if(s.phase==='question'){html+='<section class="panel stack"><div class="row between"><span class="eyebrow">'+playerRoundLabel(s)+'</span><span id="clock" class="stat">'+Math.max(0,Math.ceil((s.deadline-Date.now())/1000))+'</span></div><div class="timerbar"><i id="timebar"></i></div><h2>'+esc(allState(s)?s.question.slice(ALL_PREFIX.length):s.question)+'</h2><p class="muted">⚡ Answer quickly for up to 1,000 points per correct answer.</p>'+(locked?'<div class="result center stack">'+mascot(p.avatar,'nervous','medium')+'<h3>Answer locked!</h3><p>Look at the TV for the reveal.</p></div>':s.kind==='choice'?choiceControls(s):'<form id="answerForm"><label for="answer">Your guess</label><input id="answer" maxlength="160" required autocomplete="off" placeholder="Type here…"><button class="primary full" style="margin-top:14px">Lock in answer</button></form>')+'</section>'}else if(s.phase==='reveal'){html+='<section class="panel center stack">'+mascot(p.avatar,rankMood(s.players,p),'large')+'<div class="reaction-quote">'+reactionPhrase(p)+'</div><div class="eyebrow">'+(p.correct?'Correct!':p.last>0?'Partial credit!':p.answered?'Not quite!':'Time ran out!')+'</div><h2>'+esc(shownAnswer(s))+'</h2><div class="stat">+'+(p.last||0)+' points</div>'+(p.last>0?'<div class="status">'+100*(p.units||1)+' accuracy + '+Math.max(0,p.last-100*(p.units||1))+' speed bonus</div>':'')+'<p>'+esc(s.explanation)+'</p><div class="result">Total score: <strong>'+p.score+'</strong></div><p class="muted">Look at the TV for the next round.</p></section>'}else{let rank=rankOf(s.players,p);html+='<section class="panel center stack">'+mascot(p.avatar,rankMood(s.players,p,true),'large')+'<h2>'+(rank===1?'Campione!':rank<=3?'Sul podio!':'La prossima volta!')+'</h2><p>'+esc(p.name)+'</p><div class="stat">'+(s.players.filter(x=>x.score===p.score).length>1?'T':'')+'#'+rank+'</div><p>'+p.score.toLocaleString()+' points</p><button id="leave">Play again</button></section>'}app.innerHTML='<div class="controller">'+html+'</div>';for(let b of app.querySelectorAll('[data-answer]'))b.onclick=()=>{if(!allState(s)){sendAnswer(+b.dataset.answer);return}if(locked||Date.now()>=s.deadline)return;const i=+b.dataset.answer;if(choiceDraft.has(i))choiceDraft.delete(i);else choiceDraft.add(i);b.setAttribute('aria-pressed',String(choiceDraft.has(i)));const mark=b.querySelector('.selection-mark');if(mark)mark.textContent=choiceDraft.has(i)?'✓':'○';const submit=$('#submitChoices');submit.disabled=!choiceDraft.size;submit.textContent=choiceDraft.size?'Lock in '+choiceDraft.size+' selected →':'Select answers to continue'};if($('#submitChoices'))$('#submitChoices').onclick=()=>{if(choiceDraft.size)sendAnswer('M:'+Array.from(choiceDraft).sort((a,b)=>a-b).map(i=>ABC[i]).join(''))};if($('#answerForm'))$('#answerForm').onsubmit=e=>{e.preventDefault();let v=$('#answer').value.trim();if(v)sendAnswer(v)};if($('#leave'))$('#leave').onclick=()=>{clearTimeout(pollTimer);role='join';stopOnline();joinForm()};tick()}
function playerRender(){if(soloTest&&state?.phase==='finished'){soloResults();return}renderPlayerScreen();if(soloTest)wireSoloToolbar()}
async function sendAnswer(value,type='answer'){if(locked||state.phase!=='question'||Date.now()>=state.deadline)return;locked=true;let m={type,id:playerId,round:state.round,value};if(soloTest){const prev=rev;handle({...m,receivedAt:Date.now()});if(rev===prev){locked=false;playerRender();toast('Choose a valid answer first.')}return}playerRender();try{pendingAnswer=m;await api('message',{room,message:m});if(mode==='lan')pendingAnswer=null}catch(e){pendingAnswer=null;locked=false;playerRender();toast(e.message||'Answer did not send. Try again.')} }
function pixelPlan(remaining,seed=1,cols=12,rows=8){const progress=1-Math.min(1,Math.max(0,remaining/20000)),order=Array.from({length:cols*rows},(_,i)=>i);let n=seed>>>0;for(let i=order.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[order[i],order[j]]=[order[j],order[i]]}return {resolution:Math.round(7+41*Math.pow(progress,1.65)),clear:order.slice(0,Math.floor(order.length*Math.pow(progress,1.8))),progress}}
function roundPhotoMarkup(q,shown){return q.photoMode==='appearing'&&!shown?'<img id="pixelSource" class="pixel-source" src="'+q.photo+'" alt="" aria-hidden="true"><canvas id="pixelPhoto" class="pixel-photo" role="img" aria-label="Mystery photograph gradually revealed in randomized pixels"></canvas>':'<img id="roundPhoto" src="'+q.photo+'" alt="Mystery location photograph">'}
function paintPixelPhoto(left){const c=$('#pixelPhoto'),im=$('#pixelSource');if(!c||!im||!im.complete||!im.naturalWidth)return;const width=Math.min(1200,im.naturalWidth),height=Math.max(1,Math.round(width*im.naturalHeight/im.naturalWidth));if(c.width!==width||c.height!==height){c.width=width;c.height=height}const ctx=c.getContext('2d'),seed=[...room].reduce((n,ch)=>(Math.imul(n,31)+ch.charCodeAt(0))>>>0,round+1),cols=12,rows=8,plan=pixelPlan(left,seed,cols,rows);if(plan.progress>=1){ctx.imageSmoothingEnabled=true;ctx.drawImage(im,0,0,width,height);return}const small=c.pixelBuffer||(c.pixelBuffer=document.createElement('canvas')),ratio=width/height;small.width=Math.max(1,Math.round(plan.resolution*Math.min(1,ratio)));small.height=Math.max(1,Math.round(plan.resolution/Math.max(1,ratio)));const sc=small.getContext('2d');sc.imageSmoothingEnabled=true;sc.drawImage(im,0,0,small.width,small.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,width,height);ctx.imageSmoothingEnabled=true;for(const i of plan.clear){const x=i%cols,y=Math.floor(i/cols),x0=Math.floor(x*width/cols),y0=Math.floor(y*height/rows),x1=Math.floor((x+1)*width/cols),y1=Math.floor((y+1)*height/rows);ctx.drawImage(im,x0*im.naturalWidth/width,y0*im.naturalHeight/height,(x1-x0)*im.naturalWidth/width,(y1-y0)*im.naturalHeight/height,x0,y0,x1-x0,y1-y0)}}
function tick(){let active=role==='host'?phase==='question':role==='player'&&state?.phase==='question';if(!active)return;let end=role==='host'?deadline:state.deadline,secs=role==='host'?(currentQuestion()?.kind==='gif'&&gifStage==='vote'?GIF_VOTE_SECONDS:currentQuestion().seconds):state.seconds,left=Math.max(0,end-Date.now());if((role==='host'||soloTest)&&currentQuestion()?.kind!=='gif'&&currentQuestion()?.photoMode==='appearing')paintPixelPhoto(left);if($('#clock'))$('#clock').textContent=Math.ceil(left/1000);if($('#timebar'))$('#timebar').style.width=(100*left/(secs*1000))+'%';if(role==='player'&&isDrawState(state)&&!locked&&hasCurrentDrawing(state)&&left<=1400&&left>0){void sendAnswer(currentDrawingPayload(state));return}if(left<=0){if(soloTest){reveal()}else if(role==='host'){if(mode==='lan'||Date.now()>=deadline+1600)reveal()}else if(!locked){locked=true;playerRender()}}}
setInterval(tick,200);
(async()=>{await detect();await loadDeck();if(requested)joinForm();else if(mode==='lan'&&!localHost)joinForm();else home();installGlobalDrop()})();

