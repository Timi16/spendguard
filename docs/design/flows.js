/* Prototype of the deposit and send flows. Nothing here touches a network. */
(()=>{
const INK="#16110c",C={cobalt:"#2b4bff",sky:"#c3d0ff",lime:"#c9f04f",pink:"#ffb0d6",tomato:"#ff6a4d",lilac:"#dfd0ff",paper:"#fff6e9"};
const fmt=n=>n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),short=n=>Number.isInteger(n)?n.toLocaleString("en-US"):fmt(n);
/* ---------- illustration kit ---------- */
const st=(w=4)=>`stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const ARM={L:{down:"M22 92c-12 4-16 16-10 24",up:"M21 82c-16-8-20-24-13-38",out:"M20 90c-12 4-20 2-28-6",hip:"M22 84c-20 4-20 22-2 26"},R:{down:"M108 92c12 4 16 16 10 24",up:"M109 82c16-8 20-24 13-38",out:"M110 90c12 4 20 2 28-6",hip:"M108 84c20 4 20 22 2 26"}};
const MTH={ok:`<path d="M49 85Q65 99 81 85" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,joy:`<path d="M46 82h38q-2 23-19 23T46 82z" fill="#fff" ${st(3.5)}/><path d="M55 98q10-8 20 0-4 7-10 7t-10-7z" fill="${C.tomato}"/>`,flat:`<path d="M53 90h24" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,sad:`<path d="M51 95Q65 84 79 95" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,oh:`<ellipse cx="65" cy="92" rx="7" ry="8.500" fill="#fff" ${st(3.5)}/>`};
const BRW={none:"",mad:`<path d="m33 43 24 8M97 43l-24 8" fill="none" ${st(6)}/>`,worry:`<path d="m34 46 20-7M96 46l-20-7" fill="none" ${st(5.5)}/>`,up:`<path d="M36 40q10-7 20 0M74 40q10-7 20 0" fill="none" ${st(5)}/>`};
const guard=({m="ok",b="none",l="down",r="down",look=[0,0],run=0,over=""}={})=>`<g>${run?`<g class="legA"><path d="M52 126l-14 14-12-2" fill="none" ${st(7)}/></g><g class="legB"><path d="M78 126l16 10 10-8" fill="none" ${st(7)}/></g>`:`<path d="M50 128v16M80 128v16M42 146h14M74 146h14" fill="none" ${st(7)}/>`}<g class="gL"><path d="${ARM.L[l]}" fill="none" ${st(7)}/></g><g class="gR"><path d="${ARM.R[r]}" fill="none" ${st(7)}/></g><path d="M65 8 112 26v40c0 32-19 53-47 66-28-13-47-34-47-66V26z" fill="${C.cobalt}" ${st(4.5)}/><path d="M65 8v124c-28-13-47-34-47-66V26z" fill="#fff" opacity=".13"/><circle cx="47" cy="60" r="12" fill="#fff" ${st(3.5)}/><circle cx="83" cy="60" r="12" fill="#fff" ${st(3.5)}/><g class="pup" transform="translate(${look})"><circle cx="47" cy="60" r="5" fill="${INK}"/><circle cx="83" cy="60" r="5" fill="${INK}"/></g>${BRW[b]}${MTH[m]}${over}</g>`;
const at=(g,x,s=.95,cls="")=>`<g transform="translate(${x} ${191-148*s}) scale(${s})"><g class="${cls}">${g}</g></g>`;
const coin=(x,y,r=15,cls="")=>`<g transform="translate(${x} ${y})"><g class="${cls}"><circle r="${r}" fill="${C.lime}" ${st(3)}/><circle r="${r*.7}" fill="none" ${st(1.8)}/><text y="${r*.37}" text-anchor="middle" font-family="Bricolage Grotesque,system-ui" font-weight="800" font-size="${r*1.05}" fill="${INK}">$</text></g></g>`;
const floor=`<path d="M0 191h400" ${st(4)}/><path d="M0 193h400v21H0z" fill="#fff"/>`;
const burst=(x,y,R,f,n=12,cls="")=>`<g transform="translate(${x} ${y})"><polygon class="${cls}" points="${Array.from({length:n*2},(_,k)=>{const r=k%2?R*.74:R,a=Math.PI*k/n;return (r*Math.sin(a)).toFixed(1)+","+(-r*Math.cos(a)).toFixed(1)}).join(" ")}" fill="${f}" ${st(3)}/></g>`;
const safe=(x,{open=0,w=112,h=104}={})=>`<g transform="translate(${x} ${191-h-9})"><path d="M14 ${h}v9M${w-14} ${h}v9" ${st(8)}/><rect width="${w}" height="${h}" rx="16" fill="${C.pink}" ${st(4)}/><rect x="11" y="11" width="${w-22}" height="${h-22}" rx="9" fill="#fff" ${st(3)}/><g transform="translate(${w/2} ${h/2})"><g class="dial"><circle r="20" fill="${C.lilac}" ${st(3.5)}/><path d="M0-20v40M-20 0h40" ${st(3)}/><circle r="6" fill="${INK}"/></g></g><rect x="${w/2-24}" y="-5" width="48" height="${open?10:9}" rx="5" fill="${INK}"/></g>`;
const person=(x,{joy=1,up=1}={})=>`<g transform="translate(${x} 74)"><path d="M2 117c0-38 16-54 42-54s42 16 42 54z" fill="${C.pink}" ${st(4)}/>${up?`<path d="M78 84c16-8 20-22 16-38" fill="none" ${st(7)}/>`:""}<circle cx="44" cy="32" r="29" fill="${C.paper}" ${st(4)}/><circle cx="35" cy="29" r="3.500" fill="${INK}"/><circle cx="54" cy="29" r="3.500" fill="${INK}"/><path d="${joy?"M32 40q12 13 25 0":"M34 43h20"}" fill="none" ${st(4)}/><path d="M16 22C18-4 70-6 72 22c-14-2-22-6-28-12-6 7-16 11-28 12z" fill="${INK}"/></g>`;
const svg=(inner,label)=>`<svg viewBox="0 0 400 214" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}">${inner}</svg>`;
const ART={
 gas:["sky",()=>svg(`<circle cx="352" cy="44" r="62" fill="${C.lilac}" ${st(3)}/>${floor}<g transform="translate(244 62)"><rect width="88" height="129" rx="14" fill="#fff" ${st(4)}/><rect x="13" y="15" width="62" height="36" rx="8" fill="${C.lime}" ${st(3)}/><text x="44" y="40" text-anchor="middle" font-family="Bricolage Grotesque,system-ui" font-weight="800" font-size="20" fill="${INK}">XLM</text><path d="M48 66 34 92h12l-5 22 19-30H47z" fill="${C.tomato}" ${st(3)}/></g><path d="M244 152c-30 4-20-38-39-24" fill="none" ${st(6)}/>${at(guard({m:"ok",r:"out",look:[4,2]}),72,.95,"bobA")}<g class="dripA"><path d="M214 128c7 9 9 13 9 17a9 9 0 0 1-18 0c0-4 2-8 9-17z" fill="${C.lime}" ${st(3)}/></g>`,"The guard filling up with XLM at a pump")],
 tap:["lilac",()=>svg(`${burst(150,36,34,C.lime,11,"spinA")}${floor}<path d="M400 26H262c-32 0-48 16-48 42v14h44V72c0-6 4-9 10-9h132z" fill="#fff" ${st(4)}/><path d="M318 26V8M296 6h44" ${st(8)}/><path d="M206 80h60v12h-60z" fill="${C.sky}" ${st(4)}/>${coin(236,118,14,"fallA")}${coin(236,118,14,"fallA")}${coin(236,118,14,"fallA")}<path d="M188 146h96l-10 45h-76z" fill="${C.pink}" ${st(4)}/><path d="M184 140h104v13H184z" fill="${C.pink}" ${st(4)}/>${at(guard({m:"joy",l:"hip",r:"out",look:[4,2]}),52,.95,"bobA")}`,"Coins falling from a tap into a bucket beside the guard")],
 vault:["sky",()=>svg(`<circle cx="196" cy="10" r="52" fill="${C.lilac}" ${st(3)}/>${floor}${safe(226)}${at(guard({m:"ok",r:"up",look:[4,-1]}),82,.95,"bobA")}${coin(202,80,19,"bobB")}`,"The guard holding a coin next to the vault")],
 sign:["lime",()=>svg(`${burst(340,52,50,"#fff",13,"spinA")}${floor}<g transform="translate(222 34)"><rect width="104" height="157" rx="18" fill="#fff" ${st(4)}/><path d="M42 12h20" ${st(4)}/><path d="M18 46q10-16 18 0t18 0 18 0" fill="none" ${st(4)}/><path d="M18 68h68M18 82h44" stroke="#d8cbb8" stroke-width="6" stroke-linecap="round"/><g class="pulseA"><rect x="14" y="104" width="76" height="34" rx="11" fill="${C.cobalt}" ${st(3.5)}/><path d="m40 121 8 8 15-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g></g>${at(guard({m:"oh",b:"up",r:"out",look:[4,1]}),78,.95,"bobA")}`,"The guard waiting for you to approve on your wallet")],
 goV:["sky",()=>svg(`${floor}<path d="M70 176h250" stroke="${INK}" stroke-width="3" stroke-dasharray="4 11" stroke-linecap="round"/>${safe(286,{w:88,h:88})}<g transform="translate(14 114)"><rect width="76" height="62" rx="14" fill="${C.lilac}" ${st(4)}/><rect x="46" y="20" width="36" height="24" rx="8" fill="#fff" ${st(3.5)}/><circle cx="60" cy="32" r="4" fill="${INK}"/></g><g class="runA">${at(guard({m:"ok",l:"up",r:"up",look:[4,0],run:1}),96,.74)}${coin(145,74,18)}</g>`,"The guard running a coin from your wallet to the vault")],
 goW:["lilac",()=>svg(`${floor}<path d="M70 176h250" stroke="${INK}" stroke-width="3" stroke-dasharray="4 11" stroke-linecap="round"/><g transform="translate(292 110)"><rect width="76" height="66" rx="14" fill="${C.pink}" ${st(4)}/><rect x="46" y="22" width="36" height="24" rx="8" fill="#fff" ${st(3.5)}/><circle cx="60" cy="34" r="4" fill="${INK}"/></g><g transform="translate(10 92)"><path d="M0 0h52c20 0 30 10 30 26v12H54V34c0-4-2-6-6-6H0z" fill="#fff" ${st(4)}/></g><g class="runA">${at(guard({m:"ok",l:"up",r:"up",look:[4,0],run:1}),96,.74)}${coin(145,74,18)}</g>`,"The guard running a coin to your wallet")],
 goP:["sky",()=>svg(`${floor}<path d="M90 176h220" stroke="${INK}" stroke-width="3" stroke-dasharray="4 11" stroke-linecap="round"/>${safe(8,{w:84,h:84})}${person(300,{joy:0,up:0})}<g class="runA">${at(guard({m:"ok",l:"up",r:"up",look:[4,0],run:1}),92,.74)}${coin(141,74,18)}</g>`,"The guard running a coin from the vault to the person you are paying")],
 got:["lime",()=>svg(`${burst(200,92,104,"#fff",16,"spinA")}${floor}<g transform="translate(226 112)"><rect width="104" height="79" rx="16" fill="${C.pink}" ${st(4)}/><rect x="66" y="26" width="48" height="30" rx="10" fill="#fff" ${st(3.5)}/><circle cx="84" cy="41" r="5" fill="${INK}"/></g>${coin(252,94,17,"popA")}${coin(290,90,17,"popA")}${coin(271,70,17,"popA")}${at(guard({m:"joy",l:"up",r:"up",look:[3,0]}),78,.95,"hopA")}`,"The guard celebrating beside a wallet full of coins")],
 doneV:["lime",()=>svg(`${burst(200,92,104,"#fff",16,"spinA")}${floor}${safe(222,{open:1})}${coin(278,38,19,"dropA")}${coin(246,66,15,"popA")}${coin(312,66,15,"popA")}${at(guard({m:"joy",l:"up",r:"up",look:[4,-1]}),74,.95,"hopA")}`,"Coins dropping into the vault while the guard cheers")],
 sent:["lime",()=>svg(`${burst(206,90,104,"#fff",16,"spinA")}${floor}${person(228)}${coin(324,104,20,"popA")}${at(guard({m:"joy",l:"hip",r:"up",look:[4,0]}),76,.95,"hopA")}`,"The person you paid holding up the coin beside the cheering guard")],
 cancel:["paper",()=>svg(`<circle cx="350" cy="40" r="50" fill="${C.sky}" ${st(3)}/>${floor}${at(guard({m:"flat",b:"up",l:"up",r:"up"}),136,.95,"shrugA")}${coin(292,171,18)}`,"The guard shrugging with the coin still on the floor")],
 fail:["tomato",()=>svg(`<circle cx="48" cy="38" r="54" fill="${C.pink}" ${st(3)}/>${floor}<path d="M338 112c14-44-38-70-80-44" fill="none" ${st(5)}/><path d="m276 54-20 13 10 20" fill="none" ${st(5)}/>${coin(240,118,20,"backA")}${at(guard({m:"sad",b:"worry",r:"out",look:[4,2]}),82,.95)}`,"The coin bouncing back to the guard")],
 blocked:["tomato",()=>svg(`<circle cx="44" cy="30" r="58" fill="${C.pink}" ${st(3)}/>${floor}<rect x="318" y="104" width="30" height="87" rx="7" fill="#fff" ${st(4)}/><g class="boomA"><rect x="196" y="116" width="140" height="24" rx="9" fill="#fff" ${st(4)}/><path d="M220 118l-12 20M250 118l-12 20M280 118l-12 20M310 118l-12 20" stroke="${C.tomato}" stroke-width="10"/></g>${at(guard({m:"sad",b:"mad",l:"hip",r:"out",look:[3,2]}),66,.95)}${coin(372,172,17)}`,"The guard at a closed barrier")],
 look:["pink",()=>svg(`<circle cx="344" cy="46" r="58" fill="${C.lilac}" ${st(3)}/>${floor}<g class="wobA"><path d="M250 138l26 34" ${st(9)}/><circle cx="232" cy="112" r="34" fill="#fff" ${st(5)}/><text x="232" y="128" text-anchor="middle" font-family="Bricolage Grotesque,system-ui" font-weight="800" font-size="44" fill="${INK}">?</text></g>${at(guard({m:"oh",b:"worry",r:"out",look:[4,3]}),74,.95,"bobA")}`,"The guard searching with a magnifying glass")],
 phone:["lilac",()=>svg(`${burst(56,44,42,C.pink,12)}${floor}${safe(150)}<path d="M206 84V24M188 42l18-18 18 18" fill="none" ${st(0)}/><path d="M206 26v44M190 54l16 18 16-18" fill="none" ${st(7)}/>${at(guard({m:"ok",l:"out",look:[-4,0]}),272,.8,"bobA")}`,"An arrow pointing into the vault")],
 review:["sky",()=>svg(`<circle cx="356" cy="36" r="58" fill="${C.lime}" ${st(3)}/>${floor}${person(246,{up:0})}${at(guard({m:"ok",b:"none",r:"up",look:[4,0]}),70,.95,"bobA")}${coin(190,80,20,"bobB")}`,"The guard ready to carry a coin to the person you are paying")],
};
/* ---------- state ---------- */
const db={vault:1240.5,wallet:0,spent:140,day:200,max:50,xlm:true,to:"Mum"};window.SG=db;
const s={kind:"",step:"",amt:100,ctx:""};
const left=()=>Math.max(0,db.day-db.spent),can=()=>Math.min(db.max,left(),db.vault);
const now=()=>new Date().toISOString().slice(11,16);
const btn=(t,go,c="p")=>`<button type="button" class="btn ${c}" data-go="${go}">${t}</button>`;
const amtBox=(id,v,max,chips)=>`<label class="fld" for="${id}" style="margin:0 0 -8px">Amount</label><div class="bigin"><input id="${id}" class="num" inputmode="decimal" autocomplete="off" value="${v}" aria-describedby="${id}-e"><b>USDC</b></div><div class="chips">${chips.map(c=>`<button type="button" data-set="${c[1]}" aria-pressed="${String(v)===String(c[1])}">${c[0]}</button>`).join("")}</div><div class="err" id="${id}-e" role="status"></div>`;
const receipt=(rows,tot,stamp)=>`<div><div class="slot"></div><div class="drop"><div class="rcp"><span class="rstamp">${stamp}</span>${rows.map(r=>`<div><span>${r[0]}</span><span>${r[1]}</span></div>`).join("")}<div class="tot"><span>Total</span><span>${tot}</span></div></div></div></div>`;
/* every view: [art, steps done/total, title, line, body, actions] */
const V={
 gas:()=>["gas",[1,3],"First, a little fuel","Stellar charges tiny fees in XLM. This is free test XLM.","",btn("Get free XLM","fuel")],
 fueling:()=>["gas",[1,3],"Filling up…","This takes a few seconds.",`<div class="track"><i></i></div>`,""],
 get:()=>["tap",[1,2],"Get test USDC","Free and for testing only. You swap some test XLM for it.",amtBox("g-in",s.amt,1000,[["50",50],["100",100],["500",500]]),btn("Get test USDC","sign:get")+`<button type="button" class="lnk" data-go="other">Send from another wallet</button>`],
 move:()=>["vault",[2,2],"Add to your vault",`You have ${fmt(db.wallet)} USDC in your wallet.`,amtBox("m-in",s.amt,db.wallet,[["Half",Math.floor(db.wallet*50)/100],["All",db.wallet]]),btn("Add to vault","sign:move")+`<button type="button" class="lnk" data-go="get">Get more test USDC</button>`],
 other:()=>["phone",null,"Send from another wallet","Send test USDC on Stellar Testnet to your vault.",`<div class="addr">CDEL…AMBC</div>`,btn("Copy address","copy")+btn("Back","back","q")],
 sign:()=>["sign",null,"Approve in your wallet",s.ctx==="get"?`Get ${short(s.amt)} test USDC`:s.ctx==="move"?`Add ${short(s.amt)} USDC to your vault`:`Send ${short(s.amt)} USDC to ${db.to}`,"",btn("Cancel","cancel","q")],
 going:()=>[s.ctx==="get"?"goW":s.ctx==="move"?"goV":"goP",null,s.ctx==="get"?"Getting your USDC…":s.ctx==="move"?"Moving it in…":`On its way to ${db.to}…`,"Usually about 5 seconds. You can close this.",`<div class="track"><i></i></div>`,""],
 got:()=>["got",[1,2],`${short(s.amt)} USDC in your wallet`,"One more step: put it in your vault.","",btn("Add it to my vault","move")+btn("Later","close","q")],
 added:()=>["doneV",null,`${short(s.amt)} USDC added`,"Adding money never uses up your limits.",`<div class="kv"><div><span>In your vault</span><b class="num" data-count="${db.vault-s.amt},${db.vault}">${fmt(db.vault)} USDC</b></div></div>`,btn("Done","close")+btn("Send USDC","tosend","q")],
 review:()=>["review",null,`Send ${short(s.amt)} USDC?`,`To ${db.to}`,`<div class="kv"><div><span>From</span><b>Your vault</b></div><div><span>Left today after</span><b class="num">${fmt(left()-s.amt)} USDC</b></div><div><span>Network fee</span><b>A fraction of 1 XLM</b></div></div>`,btn("Approve in wallet","sign:send")+btn("Back","close","q")],
 sent:()=>["sent",null,"Sent!",`${db.to} has it now.`,receipt([["To",db.to],["Time",now()+" UTC"],["Left today",fmt(left())]],`${fmt(s.amt)} USDC`,"Sent"),btn("Done","close")+`<button type="button" class="lnk" data-go="tx">See it on Stellar</button>`],
 cancelled:()=>["cancel",null,"You cancelled","Nothing moved.","",btn("Try again","retry")+btn("Close","close","q")],
 failed:()=>["fail",null,"It came back","Stellar turned it down. Your USDC didn't move. A small network fee was used.","",btn("Try again","retry")+`<button type="button" class="lnk" data-go="tx">See why on Stellar</button>`],
 blocked:()=>["blocked",null,"Your vault said no",`Only ${fmt(db.max<left()?db.max:left())} USDC can go right now. Nothing moved.`,"",btn("Change amount","close")+btn("See my rules","torules","q")],
 expired:()=>["cancel",null,"It didn't go through","Time ran out before Stellar picked it up. Nothing moved.","",btn("Try again","retry")+btn("Close","close","q")],
 unknown:()=>["look",null,"We can't tell yet","We lost touch with Stellar. It may have gone through, so check before you send again.","",btn("Check again","recheck")+`<button type="button" class="lnk" data-go="tx">Look it up on Stellar</button>`],
};
function html(step){const [art,n,t,l,body,acts]=V[step](),A=ART[art];
 return `${n?`<div class="steps" role="img" aria-label="Step ${n[0]} of ${n[1]}">${Array.from({length:n[1]},(_,k)=>`<i class="${k<n[0]?"on":""}"></i>`).join("")}</div>`:""}<div class="scene ${A[0]}" style="${A[0]==="paper"?"background:var(--paper)":""}">${A[1]()}</div><div class="fb"><h2 tabindex="-1">${t}</h2><p class="l">${l}</p>${body}${acts?`<div class="acts">${acts}</div>`:""}</div>`}
/* ---------- sheet ---------- */
const M=window.gsap&&!matchMedia("(prefers-reduced-motion:reduce)").matches,g=window.gsap;
const dlg=document.createElement("dialog");dlg.className="flow";dlg.setAttribute("aria-label","Money panel");dlg.innerHTML=`<div class="flowin"><div class="sheet"><button type="button" class="x" aria-label="Close"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="rain" aria-hidden="true"></div><div class="view" aria-live="polite"></div></div><div class="ctl"></div></div>`;document.body.append(dlg);
const q=x=>dlg.querySelector(x),view=q(".view"),ctl=q(".ctl"),sheet=q(".sheet");let timer=0,ctx=null,opener=null;
const ani=f=>{if(!M)return;ctx?.revert();ctx=g.context(f,dlg)};
function rain(){if(!M)return;const r=q(".rain");r.innerHTML=Array.from({length:22},()=>`<svg viewBox="-17 -17 34 34">${coin(0,0,15)}</svg>`).join("");r.querySelectorAll("svg").forEach((e,i)=>{e.style.left=(4+Math.random()*88)+"%";g.fromTo(e,{y:0,rotation:Math.random()*360},{y:sheet.offsetHeight+80,rotation:"+="+(180+Math.random()*360)*(i%2?1:-1),duration:1.1+Math.random()*1.1,delay:Math.random()*.55,ease:"power1.in",onComplete:()=>e.remove()})})}
function motion(step){ani(()=>{
 const has=c=>q(c);
 has(".bobA")&&g.to(".bobA",{y:-7,duration:1.1,yoyo:true,repeat:-1,ease:"sine.inOut"});
 has(".bobB")&&g.to(".bobB",{y:-11,rotation:10,duration:.9,yoyo:true,repeat:-1,ease:"sine.inOut"});
 has(".spinA")&&g.to(".spinA",{rotation:360,duration:24,repeat:-1,ease:"none",svgOrigin:"0 0"});
 has(".fallA")&&g.fromTo(".fallA",{y:-34,opacity:1},{y:36,duration:.85,repeat:-1,ease:"power1.in",stagger:{each:.28,repeat:-1}});
 has(".dripA")&&g.fromTo(".dripA",{scale:0,svgOrigin:"214 128"},{scale:1,duration:.9,repeat:-1,repeatDelay:.3,ease:"back.out(2)"});
 has(".pulseA")&&g.to(".pulseA",{scale:1.13,svgOrigin:"52 121",duration:.55,yoyo:true,repeat:-1,ease:"sine.inOut"});
 if(has(".runA")){g.fromTo(".runA",{x:-34},{x:92,duration:2.5,ease:"power1.inOut"});g.to(".runA",{y:-9,duration:.17,yoyo:true,repeat:-1});g.to(".legA",{rotation:40,svgOrigin:"52 126",duration:.17,yoyo:true,repeat:-1});g.to(".legB",{rotation:-40,svgOrigin:"78 126",duration:.17,yoyo:true,repeat:-1})}
 has(".track i")&&g.fromTo(".track i",{width:"0%"},{width:"92%",duration:2.6,ease:"power2.out"});
 has(".hopA")&&g.to(".hopA",{y:-20,duration:.28,yoyo:true,repeat:5,ease:"power2.out"});
 has(".popA")&&g.from(".popA",{scale:0,rotation:-160,duration:.5,stagger:.1,delay:.15,ease:"back.out(2.6)"});
 has(".dropA")&&g.fromTo(".dropA",{y:-70},{y:52,opacity:0,duration:.75,repeat:3,ease:"power2.in"});
 has(".dial")&&g.from(".dial",{rotation:-200,svgOrigin:"0 0",duration:1.2,ease:"power2.out"});
 has(".shrugA")&&g.fromTo(".shrugA",{y:7},{y:0,duration:.4,ease:"back.out(4)"});
 has(".backA")&&g.fromTo(".backA",{x:110,y:-46,rotation:220},{x:0,y:0,rotation:0,duration:.75,ease:"bounce.out"});
 has(".boomA")&&g.fromTo(".boomA",{rotation:62,svgOrigin:"333 128"},{rotation:0,duration:.6,ease:"bounce.out"});
 has(".wobA")&&g.fromTo(".wobA",{x:-9,rotation:-5},{x:9,rotation:6,duration:1,yoyo:true,repeat:-1,ease:"sine.inOut",transformOrigin:"50% 50%"});
 g.from(".fb>*",{y:14,opacity:0,duration:.26,stagger:.045,ease:"power2.out",clearProps:"transform,opacity"});
 if(step==="failed"||step==="blocked")g.fromTo(sheet,{x:0},{keyframes:{x:[0,-10,9,-6,4,0]},duration:.42,ease:"none"});
 if(step==="sent"){g.set(".rstamp",{opacity:0});g.fromTo(".rcp",{yPercent:-104},{yPercent:0,duration:1.15,delay:.25,ease:"steps(9)"});g.fromTo(".rstamp",{opacity:0,scale:2.6,rotation:-34},{opacity:1,scale:1,rotation:-12,duration:.26,delay:1.5,ease:"power3.in"})}
 const c=q("[data-count]");if(c){const[a,b]=c.dataset.count.split(",").map(Number),o={v:a};g.to(o,{v:b,duration:1.1,delay:.3,ease:"power2.out",onUpdate:()=>c.textContent=fmt(o.v)+" USDC"})}
});if(step==="sent"||step==="added")rain()}
function controls(step){const b=(t,k)=>`<button type="button" data-mock="${k}">${t}</button>`;
 ctl.hidden=false;
 if(step==="sign")ctl.innerHTML=`<span>Prototype: what does the wallet do?</span>`+b("Approve","ok")+b("Reject","no");
 else if(step==="going")ctl.innerHTML=`<span>Prototype: what does Stellar say?</span>`+b("Confirmed","yes")+b("Failed","fail")+(s.ctx==="send"?b("Vault blocks it","block"):"")+b("Timed out","exp")+b("No answer","unk");
 else if(s.kind==="dep"&&["gas","get","move"].includes(step))ctl.innerHTML=`<span>Prototype: start as</span>`+b("New wallet","new")+b("No USDC","empty")+b("Has 250 USDC","has");
 else ctl.hidden=true}
function show(step,focus=true){clearTimeout(timer);s.step=step;q(".rain").innerHTML="";view.innerHTML=html(step);controls(step);motion(step);check();
 if(focus)view.querySelector("h2").focus({preventScroll:true});
 if(step==="fueling")timer=setTimeout(()=>{db.xlm=true;show("get")},M?2400:700);
 if(step==="going")timer=setTimeout(()=>settle("yes"),M?6500:4000)}
function open(kind,step){s.kind=kind;opener=document.activeElement;dlg.showModal();show(step);
 if(M)g.fromTo(sheet,innerWidth<=560?{y:420}:{y:-innerHeight*.75,rotation:-4},{y:0,rotation:0,duration:.6,ease:innerWidth<=560?"power3.out":"bounce.out",clearProps:"transform"})}
function close(then){clearTimeout(timer);const fin=()=>{ctx?.revert();ctx=null;if(dlg.open)dlg.close();paint();then?.();opener?.isConnected&&opener.focus?.()};
 M?g.to(sheet,{y:innerWidth<=560?400:60,opacity:0,duration:.18,ease:"power2.in",onComplete:()=>{g.set(sheet,{clearProps:"all"});fin()}}):fin()}
const num=i=>{const t=i.value.trim().replace(/,/g,"");return /^\d+(\.\d{0,7})?$/.test(t)?parseFloat(t):NaN};
function check(){const i=view.querySelector(".bigin input");if(!i)return;const v=num(i),max=s.step==="get"?1000:db.wallet,e=view.querySelector(".err"),go=view.querySelector("[data-go^=sign]");
 const m=i.value.trim()===""?"":!(v>0)?"Type an amount like 25 or 25.50.":v>max?(s.step==="get"?"1,000 at a time.":`You have ${fmt(max)} USDC.`):"";e.textContent=m;go.disabled=!!m||!(v>0);if(v>0)s.amt=v;
 go.textContent=s.step==="get"?(go.disabled?"Get test USDC":`Get ${short(v)} test USDC`):(go.disabled?"Add to vault":`Add ${short(v)} to vault`);
 view.querySelectorAll("[data-set]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.set)===v))}
function startDep(){if(!db.xlm)return"gas";if(db.wallet>0){s.amt=db.wallet;return"move"}s.amt=100;return"get"}
function settle(k){if(s.step!=="going")return;
 if(k==="yes"){const A=window.SG_ACT;
  if(s.ctx==="get"){db.wallet+=s.amt;return show("got")}
  if(s.ctx==="move"){db.wallet-=s.amt;db.vault+=s.amt;A?.(["in","sky","Added USDC",now(),"+"+fmt(s.amt),"Received"]);paint();return show("added")}
  db.vault-=s.amt;db.spent+=s.amt;A?.(["out","lime","Sent to "+db.to,now(),"−"+fmt(s.amt),"Sent"]);paint();return show("sent")}
 show({fail:"failed",block:"blocked",exp:"expired",unk:"unknown"}[k])}
view.addEventListener("input",check);
view.addEventListener("click",e=>{const set=e.target.closest("[data-set]");if(set){const i=view.querySelector(".bigin input");i.value=set.dataset.set;check();return}
 const b=e.target.closest("[data-go]");if(!b)return;const go=b.dataset.go;
 if(go.startsWith("sign:")){s.ctx=go.slice(5);return show("sign")}
 if(go==="fuel")return show("fueling");if(go==="get"){s.amt=100;return show("get")}if(go==="move"){s.amt=Math.min(s.amt,db.wallet)||db.wallet;return show("move")}
 if(go==="other")return show("other");if(go==="back")return show(startDep());
 if(go==="cancel")return show("cancelled");if(go==="retry")return show(s.ctx==="send"?"review":s.ctx==="move"?"move":"get");
 if(go==="recheck"){show("going");return}
 if(go==="copy"){const done=()=>{b.textContent="Copied"};navigator.clipboard?.writeText("CDEL…AMBC").then(done,done)??done();return}
 if(go==="tx"){b.textContent="Opens stellar.expert in the real app";return}
 if(go==="close")return close();if(go==="tosend")return close(()=>location.hash="send");if(go==="torules")return close(()=>location.hash="rules")});
ctl.addEventListener("click",e=>{const k=e.target.dataset?.mock;if(!k)return;if(k==="ok")return show("going");if(k==="no")return show("cancelled");
 if(k==="new"){db.xlm=false;db.wallet=0;return show("gas")}if(k==="empty"){db.xlm=true;db.wallet=0;s.amt=100;return show("get")}if(k==="has"){db.xlm=true;db.wallet=250;s.amt=250;return show("move")}settle(k)});
q(".x").onclick=()=>close();dlg.addEventListener("cancel",e=>{e.preventDefault();close()});dlg.addEventListener("click",e=>{if(e.target.classList.contains("flowin"))close()});
/* ---------- wire into the screens ---------- */
function paint(){const set=(id,t)=>{const e=document.getElementById(id);if(e)e.textContent=t};set("h-left",fmt(left()));set("h-vault",fmt(db.vault));set("h-spent",`${short(db.spent)} of ${short(db.day)} spent`);const m=document.getElementById("h-meter");if(m){m.style.width=Math.min(100,db.spent/db.day*100)+"%";m.parentElement.setAttribute("aria-label",`${short(db.spent)} of ${short(db.day)} USDC spent today`)}document.querySelectorAll(".side .left b").forEach(b=>b.textContent=fmt(left()));window.SG_SEND?.()}
document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>open("dep",startDep()));
document.getElementById("s-go").onclick=()=>{s.amt=num(document.getElementById("s-amt"));s.ctx="send";open("send","review")};
document.querySelectorAll("[data-to]").forEach(b=>b.onclick=()=>{db.to=b.dataset.to;document.querySelectorAll("[data-to]").forEach(x=>{x.classList.toggle("lime",x===b);x.setAttribute("aria-pressed",x===b)});window.SG_SEND?.()});
paint();
/* storyboard of every state */
const B=document.getElementById("board");if(B){const keep={...db},ks={...s};const card=(cap,step,setup={})=>{Object.assign(s,{amt:40,ctx:"send"},setup.s);Object.assign(db,keep,setup.db);const h=html(step).replace(/ id="[^"]*"/g,"").replace(/ for="[^"]*"/g,"").replace(/ tabindex="-1"/g,"").replace(/<(button|input)/g,'<$1 tabindex="-1"').replace(/role="status"/g,"");return `<figure><figcaption>${cap}</figcaption><div class="sheet" inert>${h}</div></figure>`};
 const D={amt:100,ctx:"get"},Mv={amt:100,ctx:"move"};
 const sec=(t,x)=>`<h2 class="sec">${t}</h2><div class="board">${x.join("")}</div>`;
 B.innerHTML=sec("Add USDC",[card("New wallet, no XLM","gas"),card("Getting XLM","fueling"),card("No USDC yet","get",{s:D}),card("Has USDC","move",{s:Mv,db:{wallet:100}}),card("Another wallet","other"),card("Wallet is asking","sign",{s:Mv}),card("Getting it","going",{s:D}),card("In your wallet","got",{s:D}),card("Moving it in","going",{s:Mv}),card("Added","added",{s:Mv,db:{vault:1340.5}})])+sec("Send USDC",[card("Review","review"),card("Wallet is asking","sign"),card("On its way","going"),card("Sent","sent",{db:{spent:180}})])+sec("When things go wrong",[card("You rejected it","cancelled"),card("Vault blocked it","blocked"),card("Stellar rejected it","failed"),card("Timed out","expired"),card("No answer","unknown")]);
 Object.assign(db,keep);Object.assign(s,ks);B.querySelectorAll(".track i").forEach(i=>i.style.width="60%")}
window.SG_FLOW={open,show,settle,state:s};
})();
