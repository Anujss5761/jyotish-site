// Kundli calculator (runs in the browser). Saved data goes to the account through window.KV / window.kvSave.
(function(){
// North Indian chart houses (polygons in a 400×400 square): house 1 = top diamond, then anticlockwise
const NH=[[[200,0],[300,100],[200,200],[100,100]],[[0,0],[200,0],[100,100]],[[0,0],[100,100],[0,200]],[[0,200],[100,100],[200,200],[100,300]],[[0,200],[100,300],[0,400]],[[0,400],[100,300],[200,400]],[[200,400],[100,300],[200,200],[300,300]],[[400,400],[200,400],[300,300]],[[400,400],[300,300],[400,200]],[[400,200],[300,300],[200,200],[300,100]],[[400,0],[400,200],[300,100]],[[400,0],[300,100],[200,0]]];
const C=[["Shikohabad",27.11,78.58],["Firozabad",27.15,78.4],["Agra",27.18,78.01],["Mathura",27.49,77.67],["Aligarh",27.88,78.08],["Etawah",26.78,79.02],["Bareilly",28.37,79.43],["Kanpur",26.45,80.35],["Lucknow",26.85,80.95],["Prayagraj",25.43,81.85],["Varanasi",25.32,82.97],["Gorakhpur",26.76,83.37],["Meerut",28.98,77.71],["Noida",28.57,77.32],["Delhi",28.61,77.21],["Jaipur",26.91,75.79],["Chandigarh",30.73,76.78],["Dehradun",30.32,78.03],["Patna",25.59,85.14],["Ranchi",23.34,85.31],["Kolkata",22.57,88.36],["Bhopal",23.26,77.41],["Indore",22.72,75.86],["Nagpur",21.15,79.09],["Mumbai",19.08,72.88],["Tarapur",19.85,72.72],["Vapi",20.37,72.9],["Surat",21.17,72.83],["Vadodara",22.31,73.18],["Ankleshwar",21.63,73.0],["Ahmedabad",23.02,72.57],["Pune",18.52,73.86],["Hyderabad",17.39,78.49],["Bengaluru",12.97,77.59],["Chennai",13.08,80.27]];
const SIGNS=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const SL=["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const NAK=["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"];
const DL=["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"],DY=[7,20,6,10,7,18,16,19,17];
const P=["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
const AB={Sun:"Su",Moon:"Mo",Mars:"Ma",Mercury:"Me",Jupiter:"Ju",Venus:"Ve",Saturn:"Sa",Rahu:"Ra",Ketu:"Ke"};
const EX={Sun:0,Moon:1,Mars:9,Mercury:5,Jupiter:3,Venus:11,Saturn:6};
const OWN={Sun:[4],Moon:[3],Mars:[0,7],Mercury:[2,5],Jupiter:[8,11],Venus:[1,6],Saturn:[9,10]};
const FIELD={Sun:"government, administration, leadership",Moon:"care, food and liquids, hospitality, hygiene and quality work",Mars:"engineering, plant and field operations, defence, construction",Mercury:"analysis, software, accounts, writing, communication",Jupiter:"teaching, advisory, finance, law, training",Venus:"pharma, design, arts, cosmetics, hospitality",Saturn:"manufacturing, infrastructure, process discipline, chemicals",Rahu:"technology, foreign-linked or unconventional work",Ketu:"research, specialised technical niches, behind-the-scenes work"};
const REM={Sun:["Om Suryaya Namah","Sunday","wheat or jaggery","orange","wheat, jaggery"],Moon:["Om Chandraya Namah","Monday","rice or milk","white","milk, curd, rice"],Mars:["Om Angarakaya Namah","Tuesday","red lentils","red","masoor dal"],Mercury:["Om Budhaya Namah","Wednesday","green moong","green","moong dal, green vegetables"],Jupiter:["Om Brihaspataye Namah","Thursday","chana dal or turmeric","yellow","banana, chana, turmeric milk"],Venus:["Om Shukraya Namah","Friday","white sweets or rice","white or pink","kheer, curd"],Saturn:["Om Shanicharaya Namah","Saturday","black sesame or urad dal","dark blue","til, urad dal"]};
const $=id=>document.getElementById(id),norm=x=>((x%360)+360)%360;
const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt=ms=>new Date(ms).toLocaleDateString("en-IN",{month:"short",year:"numeric"});
const ord=n=>n+(["th","st","nd","rd"][n%10>3||(n>10&&n<14)?0:n%10]);
// birth place: pick a state to list its cities and towns; picking a listed place fills latitude and longitude
const ST=window.JK_PLACES||[],stSel=$("st"),escA=x=>String(x).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
if(stSel)stSel.insertAdjacentHTML("beforeend",ST.map(x=>`<option value="${escA(x[0])}">${escA(x[0])}</option>`).join(""));
const stPlaces=()=>{const x=ST.find(y=>y[0]===(stSel&&stSel.value));return x?x[1]:null};
function fillCities(q){const list=stPlaces();let opts;
 if(list)opts=list.map(c=>`<option value="${escA(c[0])}">`);
 else{q=(q||"").trim().toLowerCase();const seen=new Set(C.map(c=>c[0].toLowerCase()));opts=C.map(c=>`<option value="${escA(c[0])}">`);
  if(q.length>=2)for(const [sn,cs] of ST)for(const c of cs){if(opts.length>=60)break;const k=c[0].toLowerCase();if(k.startsWith(q)&&!seen.has(k)){seen.add(k);opts.push(`<option value="${escA(c[0])}" label="${escA(c[0]+", "+sn)}">`)}}}
 $("cl").innerHTML=opts.join("")}
window.jkFillCities=fillCities;fillCities("");
if(stSel)stSel.addEventListener("change",()=>{fillCities("");const v=$("p").value.trim().toLowerCase(),l=stPlaces();if(l&&v&&!l.some(c=>c[0].toLowerCase()===v))$("p").value=""});
$("p").addEventListener("input",e=>{const v=e.target.value.trim().toLowerCase();if(!stPlaces())fillCities(v);
 let c=(stPlaces()||[]).find(x=>x[0].toLowerCase()===v),sn=stSel&&stSel.value;
 if(!c&&!stPlaces()){for(const [n,cs] of ST){const f=cs.find(x=>x[0].toLowerCase()===v);if(f){c=f;sn=n;break}}if(!c){c=C.find(x=>x[0].toLowerCase()===v);sn=null}}
 if(c){$("la").value=c[1];$("lo").value=c[2];$("tz").value=5.5;if(sn&&stSel&&!stSel.value)stSel.value=sn}});
$("f").addEventListener("reset",()=>setTimeout(()=>fillCities(""),0));
// Rahu and Ketu: the true (osculating) lunar node, or the mean node. The choice is remembered on this device.
const ndSel=$("nd");try{const v=localStorage.getItem("jk-node");if(ndSel&&(v==="true"||v==="mean"))ndSel.value=v}catch(e){}
if(ndSel)ndSel.addEventListener("change",()=>{try{localStorage.setItem("jk-node",ndSel.value)}catch(e){}});
const eclJ=v=>({x:v.x,y:v.y*Math.cos(23.4392911*Math.PI/180)+v.z*Math.sin(23.4392911*Math.PI/180),z:-v.y*Math.sin(23.4392911*Math.PI/180)+v.z*Math.cos(23.4392911*Math.PI/180)});
function trueNode(t){const dt=1/1440,r=eclJ(Astronomy.GeoMoon(t)),a=eclJ(Astronomy.GeoMoon(t.AddDays(-dt))),b=eclJ(Astronomy.GeoMoon(t.AddDays(dt)));
 const v={x:(b.x-a.x)/(2*dt),y:(b.y-a.y)/(2*dt),z:(b.z-a.z)/(2*dt)},hx=r.y*v.z-r.z*v.y,hy=r.z*v.x-r.x*v.z;
 return norm(Math.atan2(hx,-hy)*180/Math.PI-23.853)}

function calc(dt,lat,lon,tz){
 const u=new Date(dt-tz*36e5),t=Astronomy.MakeTime(u);
 const T=(u/864e5+2440587.5-2451545)/36525,ay=23.853+1.39697*T,e0=23.4392911*Math.PI/180,L={};
 for(const n of P){const v=Astronomy.GeoVector(Astronomy.Body[n],t,true);L[n]=norm(Math.atan2(v.y*Math.cos(e0)+v.z*Math.sin(e0),v.x)*180/Math.PI-23.853)}
 L.Rahu=ndSel&&ndSel.value==="mean"?norm(125.04452-1934.136261*T-ay):trueNode(t);L.Ketu=norm(L.Rahu+180);
 const r=norm(Astronomy.SiderealTime(t)*15+lon)*Math.PI/180,ob=(23.4393-.013*T)*Math.PI/180,f=lat*Math.PI/180;
 const asc=norm(Math.atan2(Math.cos(r),-(Math.sin(r)*Math.cos(ob)+Math.tan(f)*Math.sin(ob)))*180/Math.PI-ay);
 return {L,asc,u};
}
function dasha(moon,u){
 const w=360/27,ni=Math.floor(moon/w),fr=(moon%w)/w,Y=365.25*864e5;let i=ni%9,e=u.getTime()+(1-fr)*DY[i]*Y;
 const list=[{l:DL[i],i,s:u.getTime()-fr*DY[i]*Y,e}];
 for(let k=1;k<10;k++){i=(i+1)%9;const s=e;e=s+DY[i]*Y;list.push({l:DL[i],i,s,e})}
 return list;
}
const ants=m=>{let s=m.s;return Array.from({length:9},(_,k)=>{const j=(m.i+k)%9,d=DY[m.i]*DY[j]/120*365.25*864e5,a={l:DL[j],s,e:s+d,m:m.l};s+=d;return a})};
const dig=(n,s)=>EX[n]===undefined?"—":EX[n]===s?"Exalted":(EX[n]+6)%12===s?"Debilitated":OWN[n].includes(s)?"Own sign":"Neutral";
const SUP=[1,4,5,7,9,10],HARD=[6,8,12];

function report(nm,gd,r){
 const {L,asc}=r,lg=Math.floor(asc/30),now=Date.now(),pos={},hs=Array.from({length:13},()=>[]);
 for(const n of [...P,"Rahu","Ketu"]){const s=Math.floor(L[n]/30),h=(s-lg+12)%12+1;pos[n]={s,h,d:L[n]%30,dg:dig(n,s),nk:Math.floor(L[n]/(360/27))};hs[h].push(n)}
 const lord=h=>SL[(lg+h-1)%12],sg=h=>SIGNS[(lg+h-1)%12],sc=n=>({Exalted:3,"Own sign":2,Debilitated:-2}[pos[n].dg]||0)+(SUP.includes(pos[n].h)?1:0)-(HARD.includes(pos[n].h)?1:0);
 const where=n=>`${n} is in ${SIGNS[pos[n].s]}, house ${pos[n].h}${pos[n].dg!=="—"?" ("+pos[n].dg.toLowerCase()+")":""}`;
 const tone=n=>{const p=pos[n],g=p.dg;return (HARD.includes(p.h)?"It sits in a challenging house, so results tend to come through effort and patience":SUP.includes(p.h)?"It sits in a supportive house":"It sits in a neutral house")+(g==="Exalted"||g==="Own sign"?", and its strong dignity helps.":g==="Debilitated"?", and its weak dignity asks for extra care.":".")};
 const D=dasha(L.Moon,r.u),ANT=D.flatMap(ants);
 const win=(set,n=4)=>"<ul>"+(ANT.filter(a=>a.e>now&&set.includes(a.l)).slice(0,n).map(a=>`<li>${a.m} period, ${a.l} sub-period: ${fmt(Math.max(a.s,now))} to ${fmt(a.e)}</li>`).join("")||"<li>No matching sub-period in the calculated span.</li>")+"</ul>";
 const tags=a=>[...new Set(a)].map(x=>`<span class="tag">${x}</span>`).join(" ");
 const card=(q,b)=>`<article class="card"><h3>${q}</h3>${b}</article>`;
 const rank=[...P].sort((a,b)=>sc(b)-sc(a)),strong=rank.slice(0,2),weak=rank.slice(-2).reverse();
 const cm=D.find(m=>m.s<=now&&now<m.e)||D[0],ca=ANT.find(a=>a.s<=now&&now<a.e)||ANT[0];
 const nx=ANT.filter(a=>a.s>now).slice(0,3);
 const kar=gd==="Female"?["Jupiter"]:gd==="Male"?["Venus"]:["Venus","Jupiter"];
 const c10=[lord(10),...hs[10]].filter(n=>FIELD[n]);
 const fl=(pos.Rahu.h===3||pos.Rahu.h===9||pos.Rahu.h===12)+(pos[lord(12)].h===9||pos[lord(12)].h===12)+(pos[lord(9)].h===12||pos[lord(9)].h===3);
 const mn=pos.Moon.nk,pada=Math.floor((L.Moon%(360/27))/(360/108))+1;
 // South Indian chart
 const g=[[11,0,0],[0,0,1],[1,0,2],[2,0,3],[3,1,3],[4,2,3],[5,3,3],[6,3,2],[7,3,1],[8,3,0],[9,2,0],[10,1,0]];
 const cells=g.map(([s,rw,cl])=>`<div class="${s===lg?"lg":""}" style="grid-area:${rw+1}/${cl+1}"><i>${SIGNS[s].slice(0,3)}</i>${s===lg?" <b>Asc</b>":""}<br>${[...P,"Rahu","Ketu"].filter(n=>pos[n].s===s).map(n=>AB[n]).join(" ")}</div>`).join("");
 // North Indian chart: fixed houses in a diamond (house 1 = top diamond, then anticlockwise); numbers show the sign in each house
 const nhouse=NH.map((pts,h)=>{const sg=(lg+h)%12,pl=[...P,"Rahu","Ketu"].filter(n=>pos[n].s===sg).map(n=>AB[n]);return {sg,pl,pts}});
 const nsvg=(()=>{let o='';nhouse.forEach(({sg,pl,pts},h)=>{const cx=pts.reduce((a,p)=>a+p[0],0)/pts.length,cy=pts.reduce((a,p)=>a+p[1],0)/pts.length;
   const inner=pts.reduce((b,p)=>Math.hypot(p[0]-200,p[1]-200)<Math.hypot(b[0]-200,b[1]-200)?p:b),dia=pts.length===4;
   const nx=cx+(inner[0]-cx)*(dia?.62:.6),ny=cy+(inner[1]-cy)*(dia?.62:.6)+4;
   const side=!dia&&(h===2||h===4||h===8||h===10),items=(h===0?["Asc"]:[]).concat(pl),per=dia?3:side?1:2,lines=[];for(let i=0;i<items.length;i+=per)lines.push(items.slice(i,i+per));
   const f=dia?-.12:side?.16:-.18,px=cx+(inner[0]-cx)*f,py=cy+(inner[1]-cy)*f-(lines.length-1)*8.5+5;
   o+=`<polygon class="${h===0?"h1":""}" points="${pts.map(p=>p.join(",")).join(" ")}"/><text class="nc-n" x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" text-anchor="middle">${sg+1}</text>`;
   lines.forEach((ln,i)=>{o+=`<text class="nc-p" x="${px.toFixed(1)}" y="${(py+i*17).toFixed(1)}" text-anchor="middle">${ln.map(w=>w==="Asc"?`<tspan class="nc-a">Asc</tspan>`:w).join(" ")}</text>`})});
  return `<svg viewBox="-2 -2 404 404" role="img" aria-label="North Indian chart">${o}<path class="nc-l" d="M0 0L400 400M400 0L0 400M200 0L400 200L200 400L0 200Z"/><rect class="nc-l" x="0" y="0" width="400" height="400" rx="6"/></svg>`})();
 const ndata=esc(JSON.stringify(nhouse.map(x=>[x.sg+1,x.pl.join(" ")])));
 const cstyle=(()=>{try{return localStorage.getItem("jk-chart")==="north"?"north":"south"}catch(e){return "south"}})();
 const rows=[`<tr><td>Ascendant</td><td>${SIGNS[lg]}</td><td>${(asc%30).toFixed(1)}°</td><td>1</td><td>—</td><td>—</td></tr>`,...[...P,"Rahu","Ketu"].map(n=>`<tr><td>${n}</td><td>${SIGNS[pos[n].s]}</td><td>${pos[n].d.toFixed(1)}°</td><td>${pos[n].h}</td><td>${NAK[pos[n].nk]}</td><td>${pos[n].dg}</td></tr>`)].join("");
 const rem=weak.map(n=>{const x=REM[n];return `<li><b>${n}</b>: mantra “${x[0]}”, focus on ${x[1]}, donate ${x[2]}, wear ${x[3]}, favour ${x[4]}.</li>`}).join("");
 const tb=(h,rs)=>`<div class="card sc"><table><tr>${h.map(x=>`<th>${x}</th>`).join("")}</tr>${rs.map(a=>`<tr>${a.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
 const rl=n=>Array.from({length:12},(_,i)=>i+1).filter(h=>lord(h)===n);
 const vd=n=>{const s=sc(n);return s>=3?"Strong":s>=1?"Good":s===0?"Average":"Weak"};
 const TH=["Self and body","Wealth, family, speech","Courage, siblings, effort","Home, mother, peace of mind","Education, children, creativity","Work, health, debts","Marriage, partnerships","Transformation, research, longevity","Fortune, father, higher learning","Career and status","Gains and networks","Expenses, foreign lands, sleep"];
 const nxw=set=>ANT.filter(a=>a.e>now&&set.includes(a.l)).slice(0,2).map(a=>`${a.l}: ${fmt(Math.max(a.s,now))} to ${fmt(a.e)}`).join("<br>")||"None found";
 const bt=tb(["Detail","Value"],[["Name",esc(nm)],["Gender",gd],["Born",`${$("d").value} at ${$("t").value}`],["Place",`${esc($("p").value)}${$("st")&&$("st").value?", "+esc($("st").value):""} (lat ${$("la").value}, lon ${$("lo").value}, UTC ${$("tz").value})`],["Rahu and Ketu",$("nd")&&$("nd").value==="mean"?"Mean node":"True node"],["Ayanamsa (Lahiri)",(23.853+1.39697*((r.u/864e5+2440587.5-2451545)/36525)).toFixed(3)+"°"],["Rising sign",`${SIGNS[lg]} ${(asc%30).toFixed(1)}°, ruler ${lord(1)}`],["Moon sign and nakshatra",`${SIGNS[pos.Moon.s]}, ${NAK[mn]} pada ${pada}, ruler ${DL[mn%9]}`],["Sun sign (sidereal)",SIGNS[pos.Sun.s]],["Current period",`${cm.l} major, ${ca.l} sub-period until ${fmt(ca.e)}`]]);
 const th=tb(["House","Sign","Lord","Lord placed in","Planets here","Themes"],Array.from({length:12},(_,i)=>{const h=i+1,l=lord(h);return [h,sg(h),l,`${SIGNS[pos[l].s]}, house ${pos[l].h}`,hs[h].join(", ")||"—",TH[i]]}));
 const ts=tb(["Planet","Sign","House","Dignity","Rules houses","Score","Verdict"],[...P].sort((a,b)=>sc(b)-sc(a)).map(n=>[n,SIGNS[pos[n].s],pos[n].h,pos[n].dg,rl(n).join(", ")||"—",sc(n),vd(n)]));
 const AREA=[["Career",10,[lord(10),lord(11),lord(6),lord(2)]],["Money",2,[lord(2),lord(11),lord(9)]],["Marriage",7,[lord(7),...kar]],["Education",5,[lord(5)]],["Foreign",12,[lord(12),lord(9),"Rahu"]]];
 const tl=tb(["Area","House","Lord and placement","Strength","Likely active periods"],AREA.map(([a,h,s])=>[a,`${ord(h)} (${sg(h)})`,`${lord(h)} in ${SIGNS[pos[lord(h)].s]}, house ${pos[lord(h)].h}`,vd(lord(h)),nxw(s)]));
 const tc=tb(["Source","Planet","Traditional fields"],[...new Set(c10)].map(n=>[n===lord(10)?`${ord(10)} lord`:`In ${ord(10)} house`,n,FIELD[n]]));
 const td=tb(["Major period","Starts","Ends","Years","Status"],D.map(m=>[m.l,m.s<r.u?"Birth":fmt(m.s),fmt(m.e),DY[m.i],m===cm?"<b>Current</b>":m.e<now?"Past":"Upcoming"]));
 const tsub=tb(["Sub-period","Starts","Ends","Rules houses","Status"],ants(cm).map(a=>[a.l,fmt(a.s),fmt(a.e),rl(a.l).join(", ")||"Node",(a.s<=now&&now<a.e)?"<b>Current</b>":a.e<now?"Past":"Upcoming"]));
 const KEY={Career:[10,6,11],Finance:[2,11,9],Education:[5,4,9],Relationship:[7,5,2]},AR=Object.keys(KEY),KAR={Career:["Sun","Saturn"],Finance:["Jupiter"],Education:["Mercury","Jupiter"],Relationship:kar};
 const con=(n,A)=>{const K=KEY[A],ru=rl(n);let s=0;if(ru.some(h=>K.includes(h)))s+=2;if(KAR[A].includes(n))s+=1;if(ru.length&&ru.every(h=>HARD.includes(h)))s-=1;s+=(n==="Rahu"||n==="Ketu")?(K.includes(pos[n].h)?1:0):(sc(n)>=3?1:sc(n)<0?-1:0);return s};
 const fM=s=>(s-pos.Moon.s+12)%12+1,fL=s=>(s-lg+12)%12+1,touch=(h,K)=>K.some(k=>k===h||[5,7,9].some(a=>(h+a-2)%12+1===k));
 const Y0=new Date().getFullYear(),YRS=Array.from({length:Math.max(2050-Y0+1,1)},(_,i)=>Y0+i);
 const YS=YRS.map(y=>{const acc={Career:0,Finance:0,Education:0,Relationship:0};for(let i=0;i<12;i++){const ms=Date.UTC(y,i,15),a=ANT.find(x=>x.s<=ms&&ms<x.e),m=D.find(x=>x.s<=ms&&ms<x.e),js=Math.floor(sidLon("Jupiter",ms)/30),ss=Math.floor(sidLon("Saturn",ms)/30),jm=fM(js),sm=fM(ss),st=[3,6,11].includes(sm)?1:[12,1,2,8,4].includes(sm)?-1:0;for(const A of AR){const dd=(a&&m)?(0.6*con(a.l,A)+0.4*con(m.l,A)):0;acc[A]+=dd+([2,5,7,9,11].includes(jm)?1:-0.5)+(touch(fL(js),KEY[A])?1:0)+st}}const o={y};for(const A of AR)o[A]=Math.min(10,Math.max(1,+(5+acc[A]/12*0.8).toFixed(1)));return o});
 YSD=YS;
 const lb=v=>v>=7?"Very good":v>=6?"Good":v>=4.5?"Mixed":v>=3?"Hard":"Very hard",cell=v=>`<span class="${v>=6?"gd":v<4.5?"hd":""}">${v} ${lb(v)}</span>`;
 const ty=tb(["Year","Age","Career","Finance","Education","Relationship","Running period"],YS.map(o=>{const ms=Date.UTC(o.y,5,30),a=ANT.find(x=>x.s<=ms&&ms<x.e);return [o.y,o.y-r.u.getUTCFullYear(),...AR.map(A=>cell(o[A])),a?`${a.m}-${a.l}`:"-"]}));
 const tby=tb(["Area","Most beneficial year","Hardest year"],AR.map(A=>{const s=[...YS].sort((p,q)=>q[A]-p[A]);return [A,`${s[0].y} (${s[0][A]})`,`${s[s.length-1].y} (${s[s.length-1][A]})`]}));
 const gs=`<div class="card gr ch" id="ychart"></div>`;
 const DAILY={Sun:["Sunrise","Offer water to the rising Sun, then Aditya Hridayam or Gayatri 21 times","Respect or help your father or a senior","Skipping breakfast and morning light"],Moon:["Before sleep","Om Namah Shivaya 108 times; warm milk; sleep before 10:30 PM","Call or help your mother; give water to someone","Late nights and alcohol"],Mars:["Evening","Hanuman Chalisa once; 20 minutes of exercise","Help with a physical task or share food","Anger and arguments"],Mercury:["Morning, before study","Saraswati Vandana; read aloud for 10 minutes","Teach or explain something to a student","Careless speech; signing unread papers"],Jupiter:["Morning","Vishnu Sahasranama, or Om Namo Bhagavate Vasudevaya 108 times","Feed someone; respect a teacher","Wasting food; skipping meals"],Venus:["Evening","Shri Sukta or a Lakshmi mantra; tidy your space","Help a woman or a family member at home","Impulse spending"],Saturn:["Evening","Hanuman Chalisa or Shani mantra; finish one pending task","Help an elder or a worker; feed a stray dog","Laziness and cutting corners"]};
 const dr=(role,n,k)=>[role,n,`${REM[n][0]}, ${k} times`,DAILY[n][0],DAILY[n][1],DAILY[n][2],DAILY[n][3]];
 const tdy=tb(["Role","Planet","Mantra","Best time","Daily practice","Help someone","Avoid"],[...weak.map(n=>dr("Weakest",n,108)),...strong.map(n=>dr("Strongest",n,21))]);
 const NUM={Sun:1,Moon:2,Jupiter:3,Rahu:4,Mercury:5,Venus:6,Ketu:7,Saturn:8,Mars:9},PN=Object.fromEntries(Object.entries(NUM).map(([k,v])=>[v,k]));
 const red=n=>{while(n>9)n=[...String(n)].reduce((a,b)=>a+ +b,0);return n};
 const dsx=$("d").value.split("-"),bn=red(+dsx[2]),dn=red([...dsx.join("")].reduce((a,b)=>a+ +b,0));
 const DAYS=[["Sunday","Sun","leadership, health routines, dealing with authority"],["Monday","Moon","family time, rest, emotional and caring work"],["Tuesday","Mars","exercise, tough tasks, negotiations"],["Wednesday","Mercury","study, exams, writing, contracts"],["Thursday","Jupiter","learning, interviews, advice, money decisions"],["Friday","Venus","relationships, creativity, shopping"],["Saturday","Saturn","discipline, routine, long projects"]];
 const dyRole=n=>n===rank[0]?"Strongest day":n===rank[6]?"Weakest day":strong.includes(n)?"Strong":weak.includes(n)?"Weak":"Average",dayOf=n=>DAYS.find(x=>x[1]===n)[0];
 const tdw=tb(["Day","Planet (number)","Verdict","Role","Best for","Colour","Remedy"],DAYS.map(([dy,n,bf])=>{const k=(n===rank[6]||n===rank[5])?108:(n===rank[0]||n===rank[1])?21:11;return [dy,`${n} (${NUM[n]})`,`${vd(n)} (${sc(n)})`,dyRole(n),bf,REM[n][3],`Mantra “${REM[n][0]}” ${k} times; donate ${REM[n][2]}; ${DAILY[n][2].toLowerCase()}`]}));
 const tnm=tb(["Number","Value","Planet","What it means"],[["Birth number",bn,PN[bn],"Reduced day of birth: how you naturally act"],["Destiny number",dn,PN[dn],"Reduced full date of birth: the direction of your growth"],["Lucky numbers",strong.map(n=>NUM[n]).join(", "),strong.join(", "),"Numbers of your strongest planets; use them for dates or any pick you like"],["Numbers needing support",weak.map(n=>NUM[n]).join(", "),weak.join(", "),"Numbers of your weakest planets; balance with the daily remedies"],["Good days",strong.map(dayOf).join(", "),strong.join(", "),"Plan important work on these days"],["Harder days",weak.map(dayOf).join(", "),weak.join(", "),"Keep these days light and do the remedy"],["Supportive colours",strong.map(n=>REM[n][3]).join(", "),strong.join(", "),"Colours of your strongest planets"]]);
 const nowT=Date.now(),mLon=sidLon("Moon",nowT),mS=Math.floor(mLon/30),tNk=Math.floor(mLon/(360/27)),tara=(tNk-pos.Moon.nk+27)%9+1,dl=DAYS[new Date().getDay()][1],dN=DAYS[new Date().getDay()][0];
 const TA=[["Job and workplace",[6,10,2],["Saturn","Mars"]],["Career and growth",[10,11,9],["Sun","Saturn"]],["Finance",[2,11,9],["Jupiter"]],["Relationship",[7,5,2],kar],["Education and focus",[5,4,9],["Mercury","Jupiter"]],["Health and energy",[1,6,8],["Sun","Moon"]]];
 const cn=(n,K,R)=>{const q=rl(n);let s=0;if(q.some(h=>K.includes(h)))s+=2;if(R.includes(n))s+=1;if(q.length&&q.every(h=>HARD.includes(h)))s-=1;return s+((n==="Rahu"||n==="Ketu")?(K.includes(pos[n].h)?1:0):(sc(n)>=3?1:sc(n)<0?-1:0))};
 const jT=Math.floor(sidLon("Jupiter",nowT)/30),smT=fM(Math.floor(sidLon("Saturn",nowT)/30)),stT=[3,6,11].includes(smT)?1:[12,1,2,8,4].includes(smT)?-1:0,aN=ANT.find(x=>x.s<=nowT&&nowT<x.e),mN=D.find(x=>x.s<=nowT&&nowT<x.e),mG=[1,3,6,7,10,11].includes(fM(mS))?1:-0.5,tG=[2,4,6,8,9].includes(tara)?1:[3,5,7].includes(tara)?-1:0;
 const TD=TA.map(([A,K,R])=>{const dd=(aN&&mN)?(0.6*cn(aN.l,K,R)+0.4*cn(mN.l,K,R)):0,jv=([2,5,7,9,11].includes(fM(jT))?1:-0.5)+(touch(fL(jT),K)?1:0)+stT,mv=mG+tG+((K.includes(fL(mS))||K.includes((fL(mS)+5)%12+1))?1:0),dv=(sc(dl)>=3?1:sc(dl)<0?-1:0)+(rl(dl).some(h=>K.includes(h))?1:0);return {A,p:Math.round(Math.min(95,Math.max(8,50+(dd+jv+mv+dv)*4.5))),dd,jv,mv,dv}});
 const rs=o=>{const c=[["your running "+(aN?aN.l:"")+" sub-period",o.dd],["the Jupiter and Saturn transits",o.jv],["today\u2019s Moon and birth-star match",o.mv],["the ruler of "+dN+", "+dl,o.dv]].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))[0];return c[0]+(c[1]>=0?" supports this":" weighs on this")};
 const lbT=p=>p>=70?"Very favourable":p>=58?"Favourable":p>=45?"Balanced":p>=32?"Needs care":"Difficult",ov=Math.round(TD.reduce((s,o)=>s+o.p,0)/TD.length),bst=[...TD].sort((a,b)=>b.p-a.p),tn=["Janma","Sampat","Vipat","Kshema","Pratyak","Sadhaka","Naidhana","Mitra","Ati-mitra"];
 const tsk=tb(["Today","Reading"],[["Date",new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"})],["Day ruler",`${dl}, ${vd(dl)} in your chart`],["Moon today",`${SIGNS[mS]}, house ${fM(mS)} from your Moon, in ${NAK[tNk]}`],["Birth-star match",`${tn[tara-1]} (${[2,4,6,8,9].includes(tara)?"supportive":[3,5,7].includes(tara)?"challenging":"neutral"})`],["Running period",`${mN?mN.l:"-"} major, ${aN?aN.l:"-"} sub-period`],["Overall day",`${ov}%`],["Best focus today",bst[0].A],["Go gently with",bst[bst.length-1].A]]);
 const tdp=tb(["Aspect","Today","Why"],[...TD.map(o=>[o.A,`<span class="${o.p>=58?"gd":o.p<45?"hd":""}"><b>${o.p}%</b> ${lbT(o.p)}</span><span style="display:block;height:5px;margin-top:4px;border-radius:3px;background:var(--acc);width:${o.p}%"></span>`,rs(o)]),["Whole day",`<b>${ov}%</b> ${lbT(ov)}`,"Average of the aspects above"]]);
 const scAt=ms=>{const ml=sidLon("Moon",ms),ms_=Math.floor(ml/30),tk=Math.floor(ml/(360/27)),ta=(tk-pos.Moon.nk+27)%9+1,wd=DAYS[new Date(ms).getDay()][1],an=ANT.find(x=>x.s<=ms&&ms<x.e),mn_=D.find(x=>x.s<=ms&&ms<x.e),jt=Math.floor(sidLon("Jupiter",ms)/30),sm=fM(Math.floor(sidLon("Saturn",ms)/30)),st=[3,6,11].includes(sm)?1:[12,1,2,8,4].includes(sm)?-1:0,mg=[1,3,6,7,10,11].includes(fM(ms_))?1:-0.5,tg=[2,4,6,8,9].includes(ta)?1:[3,5,7].includes(ta)?-1:0;
  return TA.map(([A,K,R])=>{const dd=(an&&mn_)?(0.6*cn(an.l,K,R)+0.4*cn(mn_.l,K,R)):0,jv=([2,5,7,9,11].includes(fM(jt))?1:-0.5)+(touch(fL(jt),K)?1:0)+st,mv=mg+tg+((K.includes(fL(ms_))||K.includes((fL(ms_)+5)%12+1))?1:0),dv=(sc(wd)>=3?1:sc(wd)<0?-1:0)+(rl(wd).some(h=>K.includes(h))?1:0);return Math.round(Math.min(95,Math.max(8,50+(dd+jv+mv+dv)*4.5)))})};
 const nw=new Date(),yr=nw.getFullYear(),mo=nw.getMonth(),nd=new Date(yr,mo+1,0).getDate(),mname=nw.toLocaleDateString("en-IN",{month:"long"});
 const MD=Array.from({length:nd},(_,i)=>{const p=scAt(new Date(yr,mo,i+1,12).getTime());return {d:i+1,p,o:Math.round(p.reduce((a,b)=>a+b,0)/p.length)}});
 MSD=MD.map(x=>({d:x.d,Overall:x.o,Career:x.p[1],Finance:x.p[2],Relationship:x.p[3]}));
 const cellP=v=>`<span class="${v>=58?"gd":v<45?"hd":""}"><b>${v}%</b> ${lbT(v)}</span>`,mavg=Math.round(MD.reduce((a,x)=>a+x.o,0)/nd),so=[...MD].sort((a,b)=>b.o-a.o),dd3=x=>`${x.d} ${mname} (${x.o}%)`;
 const tmb=tb(["Month at a glance","Reading"],[["Month average",cellP(mavg)],["Strongest days overall",so.slice(0,3).map(dd3).join(", ")],["Hardest days overall",so.slice(-3).reverse().map(dd3).join(", ")]]);
 const tmo=tb(["Aspect","Month average","Best day","Hardest day","Trend"],TA.map(([A],i)=>{const s=[...MD].sort((a,b)=>b.p[i]-a.p[i]),h=Math.floor(nd/2),f=MD.slice(0,h).reduce((a,x)=>a+x.p[i],0)/h,l=MD.slice(h).reduce((a,x)=>a+x.p[i],0)/(nd-h),v=Math.round(MD.reduce((a,x)=>a+x.p[i],0)/nd);return [A,cellP(v),`${s[0].d} ${mname} (${s[0].p[i]}%)`,`${s[nd-1].d} ${mname} (${s[nd-1].p[i]}%)`,l-f>3?"Rising":f-l>3?"Easing":"Steady"]}));
 const wk=[[1,7],[8,14],[15,21],[22,nd]].map(([a,b])=>{const xs=MD.filter(x=>x.d>=a&&x.d<=b),av=TA.map((_,i)=>Math.round(xs.reduce((s,x)=>s+x.p[i],0)/xs.length)),o=Math.round(av.reduce((s,x)=>s+x,0)/av.length);return {a,b,o,bi:TA[av.indexOf(Math.max(...av))][0],li:TA[av.indexOf(Math.min(...av))][0]}});
 const twk=tb(["Week","Dates","Overall","Best focus","Go gently with"],wk.map((w,i)=>[`Week ${i+1}`,`${w.a}-${w.b} ${mname}`,cellP(w.o),w.bi,w.li]));
 const gm=`<div class="card gm ch" id="mchart"></div>`;DAYSC=scAt;
 const w0=weak[0],w1=weak[1],s0=strong[0],s1=strong[1];
 // ---- day-by-day table for this month, with a remedy for each day ----
 const TARA_N=["Janma","Sampat","Vipat","Kshema","Pratyak","Sadhaka","Naidhana","Mitra","Ati-mitra"],TARA_D={3:"jaggery",5:"salt",7:"black sesame"};
 const RK={0:"4:30-6:00 PM",1:"7:30-9:00 AM",2:"3:00-4:30 PM",3:"12:00-1:30 PM",4:"1:30-3:00 PM",5:"10:30 AM-12:00 PM",6:"9:00-10:30 AM"};
 const AT={"Job and workplace":["Saturn","Finish one pending task before starting new ones; avoid arguments with seniors"],"Career and growth":["Sun","Keep a low profile; prepare quietly instead of pitching or applying"],"Finance":["Jupiter","Avoid lending, big purchases and new investments; note every expense"],"Relationship":["Venus","Speak softly, listen more, and postpone difficult conversations"],"Education and focus":["Mercury","Revise what you know rather than starting new topics; read slowly"],"Health and energy":["Moon","Eat light, drink water, rest well and avoid risky travel or sport"]};
 const dayInfo=x=>{const ms=new Date(yr,mo,x.d,12).getTime(),dt=new Date(ms),wi=dt.getDay(),wd=DAYS[wi][1],ml=sidLon("Moon",ms),mh=fM(Math.floor(ml/30)),ta=(Math.floor(ml/(360/27))-pos.Moon.nk+27)%9+1,ord_=TA.map(([A],i)=>[A,x.p[i]]).sort((a,b)=>b[1]-a[1]);return {dt,wi,wd,mh,ta,best:ord_[0],low:ord_[ord_.length-1]}};
 const dayRem=(x,I)=>{const out=[],hard=x.o<45,good=x.o>=58,wdW=weak.includes(I.wd)||sc(I.wd)<0;
  if(good){out.push(["Make the most of it",`Good day for ${I.best[0].toLowerCase()} (${I.best[1]}%). ${I.wd}'s day suits ${DAYS[I.wi][2]}.`]);out.push(["Keep it strong",`Chant “${REM[strong[0]]?REM[strong[0]][0]:"Om Namah Shivaya"}” 21 times in the morning.`]);}
  else{
   out.push([hard?"Main remedy":"Light remedy",`Chant “${REM[I.wd]?REM[I.wd][0]:"Om Namah Shivaya"}” ${hard?108:21} times${DAILY[I.wd]?" ("+DAILY[I.wd][0].toLowerCase()+")":""}${REM[I.wd]?`; wear ${REM[I.wd][3]} and donate ${REM[I.wd][2]}`:""}.`]);
   const a=AT[I.low[0]];if(a)out.push([`Protect ${I.low[0].toLowerCase()} (${I.low[1]}%)`,a[1]+"."+(a[0]!==I.wd&&REM[a[0]]?` Add “${REM[a[0]][0]}” 11 times.`:"")]);
  }
  if([3,5,7].includes(I.ta))out.push(["Birth-star caution",`Moon is in your ${TARA_N[I.ta-1]} star today: donate a little ${TARA_D[I.ta]} and avoid signing or starting anything major.`]);
  if(I.mh===8)out.push(["Moon in your 8th",`Emotionally sensitive day: chant Om Namah Shivaya 108 times, keep plans simple and avoid confrontations.`]);
  else if(!good&&[6,12].includes(I.mh))out.push(["Moon in your "+ord(I.mh),`Lower energy: get enough sleep, avoid overspending and keep your evening calm.`]);
  if(!good&&wdW&&DAILY[I.wd])out.push(["Help someone",DAILY[I.wd][2]+"."]);
  if(!good&&DAILY[I.wd])out.push(["Avoid",DAILY[I.wd][3]+"."]);
  out.push(["Timing",`Start important work outside Rahu Kaal, roughly ${RK[I.wi]} (shifts with local sunrise).`]);
  return out};
 const nG=MD.filter(x=>x.o>=58).length,nH=MD.filter(x=>x.o<45).length,nB=nd-nG-nH,pcD=n=>Math.round(n/nd*100),tdN=nw.getDate();
 const tmc=`<div class="mcount"><div class="gd"><b>${pcD(nG)}%</b><span>Good days (${nG})</span></div><div><b>${pcD(nB)}%</b><span>Balanced days (${nB})</span></div><div class="hd"><b>${pcD(nH)}%</b><span>Hard days (${nH})</span></div></div>`;
 const tdd=`<div class="card sc mdays"><table><tr><th>Date</th><th>Good</th><th>Hard</th><th>Verdict</th><th><span class="vh">Remedy</span></th></tr>${MD.map(x=>{const I=dayInfo(x),id="dx"+x.d,open=x.d===tdN,cls=x.o>=58?"gd":x.o<45?"hd":"";
  return `<tr class="drow${x.d===tdN?" today":""}${x.d<tdN?" past":""}" data-dx="${id}" tabindex="0" role="button" aria-expanded="${open}" aria-controls="${id}"><td><b>${x.d} ${I.dt.toLocaleDateString("en-IN",{month:"short"})}</b> <span class="mut small wkd">${I.dt.toLocaleDateString("en-IN",{weekday:"short"})}</span>${x.d===tdN?' <span class="tag">Today</span>':""}</td><td><b class="gd">${x.o}%</b></td><td><b class="hd">${100-x.o}%</b></td><td class="${cls}">${lbT(x.o)}</td><td class="chev" aria-hidden="true"><span>›</span></td></tr><tr class="dxr" id="${id}"${open?"":" hidden"}><td colspan="5"><div class="dxb"><p class="small mut">${I.wd}'s day · Moon in house ${I.mh} from your Moon · ${TARA_N[I.ta-1]} star · strongest: ${I.best[0]} ${I.best[1]}% · weakest: ${I.low[0]} ${I.low[1]}%</p><ul>${dayRem(x,I).map(([h,t])=>`<li><b>${h}:</b> ${esc(t)}</li>`).join("")}</ul></div></td></tr>`}).join("")}</table></div>`;
 if(!window.__dxWired){window.__dxWired=1;const tg=r=>{const el=document.getElementById(r.dataset.dx);if(!el)return;const o=el.hidden;el.hidden=!o;r.setAttribute("aria-expanded",String(o))};document.addEventListener("click",e=>{const r=e.target.closest&&e.target.closest("tr[data-dx]");if(r)tg(r)});document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("tr[data-dx]")){e.preventDefault();tg(e.target)}})}
 TODOI=[["Morning","Offer water to the rising Sun and chant Om Suryaya Namah 11 times","Surya Arghya"],["Morning","Read Aditya Hridayam, or chant the Gayatri Mantra 21 times","Sun"],["Morning",`Chant “${REM[w0][0]}” 108 times`,`${w0}, weakest`],["Morning",`Chant “${REM[w1][0]}” 108 times`,`${w1}, weak`],["Morning","Touch your parents’ feet or call them for a blessing","Moon, Jupiter"],["Day",`${dN} remedy: chant “${REM[dl][0]}” and donate ${REM[dl][2]}`,`${dl} day`],["Day",`Help someone today: ${DAILY[w0][2].toLowerCase()}`,w0],["Day",`Help someone today: ${DAILY[w1][2].toLowerCase()}`,w1],["Day",`Eat something that supports ${w0}: ${REM[w0][4]}`,"Food"],["Day",`Chant “${REM[s0][0]}” 21 times`,`${s0}, strongest`],["Day",`Chant “${REM[s1][0]}” 21 times`,`${s1}, strong`],["Evening","Read the Hanuman Chalisa once","Mars, Saturn"],["Evening","Light a ghee diya and chant Om Namo Bhagavate Vasudevaya 11 times","Jupiter"],["Evening",`${dN} special: ${DAILY[dl][1]}`,`${dl} day`],["Night","Chant Om Namah Shivaya 108 times","Moon"],["Night","Write down three things you are grateful for","Mercury"],["Night","Drink warm milk, keep the phone away and sleep by 10:30 PM","Moon"]];
 const LW={};[...P,"Rahu","Ketu"].forEach(n=>LW[n]=Math.max(0,sc(n)+3));[[lord(1),2],[SL[pos.Moon.s],2],[PN[bn],2],[PN[dn],2],[cm.l,1],[ca.l,1]].forEach(([n,b])=>{if(n in LW)LW[n]+=b});
 const fit=(rows,lim)=>{const a=rows.map(([o,ps])=>({o,s:ps.reduce((t,n)=>t+LW[n],0)/ps.length,top:[...ps].sort((x,y)=>LW[y]-LW[x])[0]})),mx=Math.max(...a.map(x=>x.s)),mi=Math.min(...a.map(x=>x.s));return a.map(x=>({...x,p:Math.round(35+60*(x.s-mi)/((mx-mi)||1))})).sort((x,y)=>y.p-x.p).slice(0,lim)};
 const pc=p=>`<b>${p}%</b><span style="display:block;height:5px;margin-top:4px;border-radius:3px;background:var(--acc);width:${p}%"></span>`;
 const ft=(rows,ex)=>tb(["Rank","Suggestion","Match","Why",...(ex?[ex[0]]:[])],rows.map((x,i)=>[`#${i+1}`,x.o,pc(x.p),`${x.top} (number ${NUM[x.top]})`,...(ex?[ex[1](x)]:[])]));
 const MU=[["Devotional, bhajan and mantra music",["Jupiter","Moon","Ketu"]],["Indian classical and instrumental",["Venus","Mercury","Moon"]],["Romantic Bollywood melodies",["Venus","Moon"]],["Sufi and ghazal",["Moon","Ketu","Venus"]],["Lo-fi and focus music",["Mercury","Saturn","Moon"]],["Punjabi and Bollywood dance (energetic)",["Mars","Sun","Venus"],1],["Rap and hip-hop (energetic)",["Rahu","Mars","Mercury"],1],["EDM and workout beats (energetic)",["Rahu","Mars","Saturn"],1],["Rock and motivational anthems (energetic)",["Sun","Mars","Saturn"],1]];
 const HB=[["Gym, running or a sport",["Mars","Sun"]],["Yoga and meditation",["Jupiter","Ketu","Moon"]],["Reading, writing or journaling",["Mercury","Jupiter"]],["Coding and tech side projects",["Mercury","Rahu","Saturn"]],["Singing or learning an instrument",["Venus","Moon"]],["Cooking new recipes",["Moon","Venus"]],["Travel and trekking",["Jupiter","Rahu","Mars"]],["Photography or design",["Venus","Rahu","Mercury"]],["Gardening or volunteering",["Moon","Saturn","Jupiter"]],["Chess, puzzles and strategy games",["Mercury","Saturn"]]];
 const CLO=[["Ethnic and festive wear (kurtas)",["Jupiter","Venus","Moon"]],["Formal office wear",["Saturn","Sun","Mercury"]],["Smart casual (polos, chinos)",["Mercury","Venus","Sun"]],["Sportswear and athleisure",["Mars","Rahu"]],["Streetwear (oversized tees, sneakers)",["Rahu","Mars","Mercury"]],["Minimal basics in solid colours",["Saturn","Ketu","Moon"]],["Premium quality pieces, fewer but better",["Venus","Sun"]]];
 const APP=[["YouTube for learning and long videos",["Jupiter","Mercury","Rahu"]],["LinkedIn for career networking",["Saturn","Sun","Mercury"]],["Instagram for visuals and reels",["Venus","Rahu","Moon"]],["X (Twitter) for news and quick takes",["Mercury","Mars","Rahu"]],["Reddit or Quora for communities and Q&A",["Mercury","Ketu","Jupiter"]],["Spotify or a music app",["Venus","Moon"]],["Duolingo or a learning app",["Mercury","Jupiter"]],["Pinterest for ideas and design",["Venus","Moon"]]];
 const mu=fit(MU,9),en=fit(MU.filter(x=>x[2]),4)[0],hb=fit(HB,10),cl=fit(CLO,7),ap=fit(APP,8);
 const tls=tb(["Your lifestyle profile","Pick"],[["Top music",`${mu[0].o} (${mu[0].p}%)`],["Most energetic match",en.o.replace(" (energetic)","")],["Top hobby",`${hb[0].o} (${hb[0].p}%)`],["Top clothing style",`${cl[0].o} (${cl[0].p}%)`],["Top app",`${ap[0].o} (${ap[0].p}%)`],["Power colours",strong.map(n=>REM[n][3]).join(", ")],["Lucky numbers",strong.map(n=>NUM[n]).join(", ")]]);
 const pk=(rk,raw)=>rk.filter(x=>raw.find(r=>r[0]===x.o)[1].includes(dl))[0]||rk[new Date().getDay()%Math.min(3,rk.length)],lt=x=>`${x.p}% match, no. ${NUM[x.top]}`,mT=(dl==="Mars"||dl==="Sun")?en:pk(mu,MU),hT=pk(hb,HB),cT=pk(cl,CLO),aT=pk(ap,APP);
 TODOI.push(["Lifestyle",`Music: ${mT.o.replace(" (energetic)","")}, 20 minutes`,lt(mT)],["Lifestyle",`Hobby: ${hT.o}, 30 minutes`,lt(hT)],["Lifestyle",`Wear ${REM[dl][3]}: ${cT.o.toLowerCase()}`,lt(cT)],["Lifestyle",`App: ${aT.o.replace(/ for .*/,"")} with purpose, up to ${aT.p>=80?45:aT.p>=60?30:15} minutes`,lt(aT)]);
 const FD={Sun:{b:"wheat dalia with jaggery",l:"wheat roti, masoor dal and carrot sabzi",d:"light roti with a little ghee and jaggery",s:"orange or papaya",a:"skipping breakfast"},Moon:{b:"poha with a glass of milk",l:"curd rice, or rice with moong dal and lauki",d:"khichdi with a small bowl of kheer",s:"coconut water or a banana",a:"very spicy food and late dinners"},Mars:{b:"besan chilla and a red apple",l:"rajma or masoor dal with roti and beetroot salad",d:"vegetable dal with roti",s:"pomegranate or dates",a:"fried food"},Mercury:{b:"moong dal chilla with mint chutney",l:"moong dal, spinach and roti or rice",d:"moong khichdi with green vegetables",s:"sprouts or a green apple",a:"eating while scrolling"},Jupiter:{b:"banana with turmeric milk",l:"chana dal or kadhi with rice and a little ghee",d:"yellow moong dal with roti",s:"roasted chana or seasonal mango",a:"wasting food"},Venus:{b:"curd with fruit, or milk with cardamom",l:"paneer curry with rice or roti",d:"light rice and dal with a small kheer",s:"seasonal fruit or a few almonds",a:"too many sweets"},Saturn:{b:"sesame chikki or sesame toast",l:"urad dal with roti and a dark leafy green",d:"simple dal and roti, eaten early",s:"roasted chana",a:"stale or leftover food"}};
 const FG=[["Milk, curd and rice","Moon"],["Green moong dal and leafy greens","Mercury"],["Turmeric, banana and chana dal","Jupiter"],["Wheat, jaggery and carrots","Sun"],["Red lentils, beetroot and pomegranate","Mars"],["Paneer, white rice and seasonal fruit","Venus"],["Sesame, urad dal and millets","Saturn"]];
 const fp=FG.map(([o,n])=>({o,n,s:10-Math.min(LW[n],10)+((n===PN[bn]||n===PN[dn])?3:0)})),fmx=Math.max(...fp.map(x=>x.s)),fmi=Math.min(...fp.map(x=>x.s));fp.forEach(x=>x.p=Math.round(35+60*(x.s-fmi)/((fmx-fmi)||1)));fp.sort((a,b)=>b.p-a.p);
 const tfp=tb(["Rank","Food group","Planet (number)","Priority","How often"],fp.map((x,i)=>[`#${i+1}`,x.o,`${x.n} (${NUM[x.n]})`,pc(x.p),x.p>=80?"Daily":x.p>=60?"4-5 days a week":"2-3 days a week"]));
 const tfw=tb(["Day","Planet","Breakfast","Lunch","Dinner","Snack","Avoid"],DAYS.map(([dy,n])=>{const f=FD[n];return [dy===dN?`<b>${dy} (today)</b>`:dy,n,f.b,f.l,f.d,f.s,f.a]}));
 const F=FD[dl];TODOI.push(["Food","Morning water from a copper or steel vessel","Sun, Mercury"],["Food",`Breakfast: ${F.b}`,`${dl} day`],["Food",`Lunch: ${F.l}`,`${dl} day`],["Food",`Dinner: ${F.d}`,`${dl} day`],["Food",`Snack: ${F.s}`,`${dl} day`],["Food",`Add your top priority food: ${fp[0].o.toLowerCase()}`,`${fp[0].p}% priority, no. ${NUM[fp[0].n]}`],["Food",`Avoid today: ${F.a}`,dl]);
 const tr=tb(["Priority","Planet","Mantra","Day","Donate","Colour","Food"],[...P].sort((a,b)=>sc(a)-sc(b)).map((n,i)=>[i<2?"High":"Routine",n,REM[n][0],REM[n][1],REM[n][2],REM[n][3],REM[n][4]]));
 return `<div class="card" id="todo"></div><h2>Today’s prediction</h2>${tsk}${tdp}<p class="mut small">Calculated when you tapped Calculate, from your device clock. Percentages combine today’s Moon position, how today’s star matches your birth star, the ruler of the weekday, your running dasha and the Jupiter and Saturn transits. They describe the tone of the day, not specific events.</p><h2>This month’s trend: ${mname} ${yr}</h2>${tmb}${tmc}${tmo}${twk}${gm}<h3 style="margin-top:1.2em">Every day this month: good and hard chances</h3><p class="mut small">Tap a day to see its remedy and how to balance it. Good is the day’s overall score; Hard is the rest out of 100. Days of 58% or more count as good and below 45% as hard.</p>${tdd}<p class="mut small">Each day of the month is scored with the same method as today’s prediction, then averaged. Trend compares the first half of the month with the second. These describe the tone of the days, not specific events.</p><h2>Birth details</h2>${bt}<h2>Chart for ${esc(nm)}</h2>
 <div class="cs-sw seg" role="group" aria-label="Chart style"><button type="button" data-cs="south" aria-pressed="${cstyle==="south"}">South Indian</button><button type="button" data-cs="north" aria-pressed="${cstyle==="north"}">North Indian</button></div>
 <div class="chart"${cstyle==="north"?" hidden":""}>${cells}<div class="c"><b>${SIGNS[lg]} rising</b><span class="mut small">Moon in ${SIGNS[pos.Moon.s]}</span></div></div>
 <div class="nchart"${cstyle==="south"?" hidden":""} data-nc="${ndata}">${nsvg}<p class="nc-cap"><b>${SIGNS[lg]} rising</b><span class="mut small">Moon in ${SIGNS[pos.Moon.s]}</span></p><p class="mut small nc-note">Houses are fixed: house 1 (the ascendant) is the top diamond and the rest follow anticlockwise. Numbers show the sign in each house: 1 Aries, 2 Taurus … 12 Pisces.</p></div>
 <div class="card sc"><table><tr><th>Point</th><th>Sign</th><th>Degree</th><th>House</th><th>Nakshatra</th><th>Dignity</th></tr>${rows}</table></div>
 <h2>Houses</h2>${th}<h2>Planet strength</h2>${ts}<h2>Life areas at a glance</h2>${tl}<h2>Career fields</h2>${tc}<h2>Dasha timeline</h2>${td}<h2>Sub-periods in your current major period</h2>${tsub}<h2>Year-by-year outlook: career, finance, education, relationship</h2>${ty}${tby}${gs}<p class="mut small">Scores run from 1 (very hard) to 10 (very good). They come from a simple rule-based model: your running dasha lords, how they relate to each area’s key houses and their own strength, plus Jupiter and Saturn transits from your Moon and rising sign. Read them as tendencies, not predictions, and treat years far ahead as broad trends rather than precise guidance.</p><h2>Best and hardest days of the week</h2>${tdw}<h2>Your numbers</h2>${tnm}<p class="mut small">Day strength is the strength score of the planet that rules that day, taken from your chart. Numbers follow the traditional numerology map: 1 Sun, 2 Moon, 3 Jupiter, 4 Rahu, 5 Mercury, 6 Venus, 7 Ketu, 8 Saturn, 9 Mars. Both are optional traditional frameworks, and the remedy counts are 108 for the two weakest days, 21 for the two strongest and 11 for the rest.</p><h2>Modern lifestyle picks</h2>${tls}<p class="mut small">Match percentages compare options with each other using your planet strengths, rising-sign and Moon-sign rulers, birth and destiny numbers and running dasha. The number in Why is the numerology number of the planet behind the match. These are playful, tradition-based ideas, not scientific advice, so keep what you genuinely enjoy.</p><h2>Music for you</h2>${ft(mu)}<h2>Hobbies for you</h2>${ft(hb)}<h2>Clothing style for you</h2>${ft(cl)}<h2>Apps and social media for you</h2>${ft(ap,["Suggested daily time",x=>x.p>=80?"30-45 min":x.p>=60?"15-30 min":"10-15 min"])}<h2>Food for you</h2>${tfp}<p class="mut small">Priority is higher for foods linked to your weaker planets and to your birth and destiny number planets. These are traditional food ideas for a balanced Indian diet, not medical or diet advice, so adjust them for allergies, health conditions and your doctor’s advice.</p><h2>Weekly food plan</h2>${tfw}<h2>Daily remedies for your strongest and weakest planets</h2>${tdy}<p class="mut small">Weakest planets get the full 108 repetitions; strongest planets just need a light daily 21 to stay supported. These are optional traditional practices.</p><h2>Weekly remedies by priority</h2>${tr}<h2>Your questions, answered</h2>
 ${card("Who am I astrologically?",`<p>Your rising sign is <b>${SIGNS[lg]}</b>, ruled by ${lord(1)}. Your Moon is in <b>${SIGNS[pos.Moon.s]}</b> in the nakshatra <b>${NAK[mn]}</b> (pada ${pada}), and your Sun is in <b>${SIGNS[pos.Sun.s]}</b>. In Vedic astrology the rising sign describes how you meet the world, the Moon how you feel and react, and the Sun your core drive.</p><p class="mut small">The Sun sign here is sidereal, so it is usually about 24 degrees behind the Western sign.</p>`)}
 ${card("Which planets are my strongest and weakest?",`<p>Strongest: ${tags(strong)} Weakest: ${tags(weak)}</p><p>Strength combines dignity (exalted, own sign, debilitated) with house placement. ${where(strong[0])}. ${where(weak[0])}.</p>`)}
 ${card("What career suits me?",`<p>Your ${ord(10)} house is <b>${sg(10)}</b>, ruled by ${lord(10)}. ${where(lord(10))}. ${tone(lord(10))}</p>${hs[10].length?`<p>Planets in your ${ord(10)} house: ${tags(hs[10])}</p>`:""}<p>Traditional indicators point to: ${[...new Set(c10.map(n=>FIELD[n]))].join("; ")}.</p><p class="mut small">These are tendencies, not job guarantees.</p>`)}
 ${card("When are good windows to change jobs?",`<p>Sub-periods ruled by the lords of your ${ord(10)}, ${ord(11)}, ${ord(6)} and ${ord(2)} houses (${tags([lord(10),lord(11),lord(6),lord(2)])}) are traditionally read as active for work and gains:</p>${win([lord(10),lord(11),lord(6),lord(2)])}<p class="mut small">Treat these as windows to prepare for, not fixed dates.</p>`)}
 ${card("What does my money picture look like?",`<p>${ord(2)} house (savings): ${sg(2)}, lord ${lord(2)}. ${where(lord(2))}. ${tone(lord(2))}</p><p>${ord(11)} house (gains): ${sg(11)}, lord ${lord(11)}. ${where(lord(11))}. ${tone(lord(11))}</p><p>Periods connected with money:</p>${win([lord(2),lord(11),lord(9)],3)}`)}
 ${card("When might marriage or a serious relationship come up?",`<p>Your ${ord(7)} house is <b>${sg(7)}</b>, ruled by ${lord(7)}. ${where(lord(7))}. ${tone(lord(7))}</p><p>Relationship significator (${kar.join(" and ")}): ${kar.map(where).join("; ")}.</p>${hs[7].length?`<p>Planets in your ${ord(7)} house: ${tags(hs[7])}</p>`:""}<p>Periods traditionally linked with partnership:</p>${win([lord(7),...kar],3)}`)}
 ${card("How is my education and learning?",`<p>${ord(5)} house lord ${lord(5)}: ${where(lord(5))}. ${tone(lord(5))}</p><p>Mercury (analysis) is ${pos.Mercury.dg.toLowerCase()}; Jupiter (wisdom) is ${pos.Jupiter.dg.toLowerCase()}.</p>`)}
 ${card("Is foreign travel or work indicated?",`<p>Rahu is in house ${pos.Rahu.h}; the ${ord(12)} lord ${lord(12)} is in house ${pos[lord(12)].h}; the ${ord(9)} lord ${lord(9)} is in house ${pos[lord(9)].h}.</p><p>${fl>=2?"Several indications support foreign links.":fl===1?"There is one indication of foreign links.":"There are few classical indications of foreign links."}</p>${win([lord(12),lord(9),"Rahu"],3)}`)}
 ${card("What about health, mood and food?",`<p>The Moon (mood, sleep): ${where("Moon")}. The lagna lord ${lord(1)} (vitality): ${where(lord(1))}.</p><p>Traditional food support for your weaker planets: ${weak.map(n=>REM[n][4]).join("; ")}. Regular sleep and fresh food help everyone.</p><p class="mut small">This is not medical advice.</p>`)}
 ${card("Which period of life am I in now?",`<p>You are in the <b>${cm.l}</b> major period (${fmt(cm.s)} to ${fmt(cm.e)}), and the <b>${ca.l}</b> sub-period (${fmt(ca.s)} to ${fmt(ca.e)}).</p><p>Next sub-periods:</p><ul>${nx.map(a=>`<li>${a.m} – ${a.l}: ${fmt(a.s)} to ${fmt(a.e)}</li>`).join("")}</ul><p class="mut small">Based on the Vimshottari system from your Moon’s nakshatra.</p>`)}
 ${card("What remedies are traditionally suggested?",`<ul>${rem}</ul><p class="mut small">These are optional traditional practices. Steady work, sleep and relationships matter more.</p>`)}`;
}
$("f").addEventListener("submit",e=>{
 e.preventDefault();const o=$("out");
 try{
  if(typeof Astronomy==="undefined")throw new Error("The astronomy library did not load. Check your connection and reload.");
  const [y,m,d]=$("d").value.split("-").map(Number),[hh,mm]=$("t").value.split(":").map(Number),la=+$("la").value,lo=+$("lo").value,tz=+$("tz").value;
  if(Math.abs(la)>90||Math.abs(lo)>180)throw new Error("Latitude must be within ±90 and longitude within ±180.");
  const dt=Date.UTC(y,m-1,d,hh,mm),cr=calc(dt,la,lo,tz);
  o.innerHTML='<button type="button" id="dl" hidden>Download PDF report</button><p id="dlm" class="small err"></p><section id="life" class="ln"></section>'+report($("n").value.trim(),$("g").value,cr)+(GUIDE?'<section id="career" class="cg" aria-live="polite"></section>':"");
  drawCharts(cr.u.getUTCFullYear());syncDl();todoInit2();navCur=-1;navSync();o.scrollIntoView({behavior:"smooth"});
  // hand the finished chart to the Career & City Guidance section (guidance.js)
  window.JK_CHART={L:cr.L,asc:cr.asc,birthUT:cr.u.getTime(),dt,lat:la,lon:lo,tz,name:$("n").value.trim(),dob:$("d").value,tob:$("t").value,place:$("p").value.trim(),state:$("st")?$("st").value:"",nd:$("nd")?$("nd").value:"true",ta:$("ta")?$("ta").value:"exact"};
  document.dispatchEvent(new CustomEvent("jk:chart",{detail:window.JK_CHART}));
 }catch(x){o.innerHTML=`<p class="err">${esc(x.message)}</p>`}
});
let DLN=null,YSD=[],MSD=[],TODOI=[],DAYSC=null;
// the two interactive charts (drawn by charts.js) from the same scores as the tables
function drawCharts(birthYear){
 if(!window.JKCharts)return;const now=new Date(),Y=now.getFullYear(),Mo=now.getMonth(),sc=DAYSC,memo={},avg=a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length);
 const days=(y,m)=>memo[y+"-"+m]=memo[y+"-"+m]||Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{const p=sc(new Date(y,m,i+1,12).getTime());return {d:i+1,v:{Overall:avg(p),Career:p[1],Finance:p[2],Relationship:p[3]}}});
 const mn=(y,m,s)=>new Date(y,m,1).toLocaleDateString("en-IN",{month:s?"short":"long"}).replace(/^Sept$/,"Sep");
 const word=v=>v>=70?"Very favourable":v>=58?"Favourable":v>=45?"Balanced":v>=32?"Needs care":"Difficult";
 if($("mchart"))JKCharts.mount($("mchart"),{areas:{Overall:"var(--ink)",Career:"var(--acc)",Finance:"var(--gold)",Relationship:"#d6457a"},max:100,good:58,low:45,unit:v=>v+"%",word,start:"month",aria:"Chart of daily or monthly scores",now:{month:"Today",year:"This month"},
  views:[["month","Days of a month"],["year","Months of a year"]],hint:"Higher is better. Tap any part of the chart to read it. Zoom in with + and slide sideways.",
  get(st){
   if(st.view==="month"){const t=new Date(Y,Mo+st.off,1),y=t.getFullYear(),m=t.getMonth();return {title:`${mn(y,m)} ${y}`,first:t.getDay(),prev:y>Y-5||m>0,next:y<Y+10,items:days(y,m).map(x=>({id:"d"+x.d,label:String(x.d),short:`${x.d} ${mn(y,m,1)}`,full:new Date(y,m,x.d).toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"}),v:x.v,now:!st.off&&x.d===now.getDate(),action:st.off?"":"See this day’s remedy",act(){const r=document.querySelector(`tr[data-dx="dx${x.d}"]`);if(r){if(r.getAttribute("aria-expanded")!=="true")r.click();r.scrollIntoView({block:"center",behavior:"smooth"})}}}))}}
   const y=Y+st.off;return {title:String(y),prev:y>Y-5,next:y<Y+10,items:Array.from({length:12},(_,m)=>{const D=days(y,m),v={};for(const a of["Overall","Career","Finance","Relationship"])v[a]=avg(D.map(x=>x.v[a]));const g=D.filter(x=>x.v.Overall>=58).length,b=D.filter(x=>x.v.Overall<45).length;
    return {id:"m"+m,label:mn(y,m,1),full:`${mn(y,m)} ${y}`,v,now:y===Y&&m===Mo,more:`<span>${g} good days and ${b} days to go gently.</span>`,action:"Open this month",act:()=>({view:"month",off:(y-Y)*12+m-Mo})}})}
  }});
 if($("ychart"))JKCharts.mount($("ychart"),{areas:{Overall:"var(--ink)",Career:"var(--acc)",Finance:"var(--gold)",Education:"#1f9e8f",Relationship:"#d6457a"},max:10,good:6,low:4.5,unit:v=>v+" / 10",word:v=>v>=7?"Very good":v>=6?"Good":v>=4.5?"Mixed":v>=3?"Hard":"Very hard",start:"years",aria:"Chart of yearly scores",now:{years:"This year"},views:[["years","Years"]],
  ranges:[{id:"5",label:"5 years"},{id:"10",label:"10 years"},{id:"all",label:"All years"}],hint:"Higher is better. Tap any part of the chart to read it. Zoom in with + and slide sideways.",
  get(st){const L=st.range==="all"?YSD:YSD.slice(0,+st.range);return {title:`${L[0].y} to ${L[L.length-1].y}`,items:L.map(o=>{const A=["Career","Finance","Education","Relationship"];return {id:"y"+o.y,label:String(o.y),full:String(o.y),now:o.y===Y,v:{Overall:+(A.reduce((x,a)=>x+o[a],0)/4).toFixed(1),...Object.fromEntries(A.map(a=>[a,o[a]]))},more:o.y>birthYear?`<span>You will be about ${o.y-birthYear} years old.</span>`:""}})}}});
}
const sidLon=(n,ms)=>{const v=Astronomy.GeoVector(Astronomy.Body[n],Astronomy.MakeTime(new Date(ms)),true),e0=23.4392911*Math.PI/180;return norm(Math.atan2(v.y*Math.cos(e0)+v.z*Math.sin(e0),v.x)*180/Math.PI-23.853)};
const syncDl=()=>{const b=$("dl");if(b)b.hidden=!DLN};
DLN={save:async({filename,data})=>{const a=document.createElement("a"),u=URL.createObjectURL(data);a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return{status:"saved"}}};
const clean=s=>String(s).replace(/[\u2013\u2014]/g,"-").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[^\S\n]+/g," ").replace(/ ?\n ?/g,"\n").trim();
function makePdf(){
 const {jsPDF}=window.jspdf,doc=new jsPDF({unit:"mm",format:"a4"}),W=210,H=297,M=12,CW=W-2*M;
 const IND=[58,63,168],GOLD=[184,122,0],BG=[238,241,247],INK=[22,26,51],MUT=[90,97,128],HI=[232,234,252],LINE=[217,222,236],WH=[255,255,255];
 const painted=new Set(),paint=()=>{const n=doc.internal.getCurrentPageInfo().pageNumber;if(painted.has(n))return;painted.add(n);doc.setFillColor(...BG);doc.rect(0,0,W,H,"F")};
 paint();let y=M;
 const ensure=h=>{if(y+h>H-M){doc.addPage();paint();y=M}};
 doc.setFillColor(...IND);doc.rect(0,0,W,30,"F");doc.setFillColor(...GOLD);doc.rect(0,30,W,1.2,"F");
 doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(20);doc.text("Jyotish Kundli Report",M,14);
 doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text(clean($("n").value+"  |  "+$("d").value+" "+$("t").value+"  |  "+$("p").value),M,22);y=40;
 const chart=el=>{const S=27,x0=(W-4*S)/2;ensure(4*S+6);
  for(const c of el.children){const ce=c.classList.contains("c"),lg=c.classList.contains("lg"),ga=c.style.gridArea.split("/").map(s=>parseInt(s)),r=ce?1:ga[0]-1,cl=ce?1:ga[1]-1,w=ce?2*S:S,x=x0+cl*S,yy=y+r*S;
   doc.setFillColor(...(ce?HI:WH));doc.setDrawColor(...(lg?GOLD:LINE));doc.setLineWidth(lg?.8:.3);doc.rect(x,yy,w,w,"FD");
   doc.setFont("helvetica",ce?"bold":"normal");doc.setFontSize(ce?10:8);doc.setTextColor(...(ce?IND:INK));
   let ty=ce?yy+w/2-3:yy+4;for(const ln of clean(c.innerText).split("\n"))for(const l of doc.splitTextToSize(ln,w-3)){ce?doc.text(l,x+w/2,ty,{align:"center"}):doc.text(l,x+1.5,ty);ty+=ce?5:3.8}}
  y+=4*S+6};
 const nchart=el=>{const S=108,x0=(W-S)/2,k=S/400,data=JSON.parse(el.dataset.nc);ensure(S+8);const X=v=>x0+v*k,Y=v=>y+v*k;
  doc.setFillColor(...WH);doc.setDrawColor(...LINE);doc.setLineWidth(.4);doc.rect(x0,y,S,S,"FD");
  doc.setFillColor(...HI);doc.triangle(X(200),Y(0),X(300),Y(100),X(200),Y(200),"F");doc.triangle(X(200),Y(0),X(100),Y(100),X(200),Y(200),"F");
  doc.setDrawColor(...INK);doc.setLineWidth(.35);doc.rect(x0,y,S,S);doc.line(X(0),Y(0),X(400),Y(400));doc.line(X(400),Y(0),X(0),Y(400));
  doc.line(X(200),Y(0),X(400),Y(200));doc.line(X(400),Y(200),X(200),Y(400));doc.line(X(200),Y(400),X(0),Y(200));doc.line(X(0),Y(200),X(200),Y(0));
  NH.forEach((pts,h)=>{const cx=pts.reduce((a,p)=>a+p[0],0)/pts.length,cy=pts.reduce((a,p)=>a+p[1],0)/pts.length,inner=pts.reduce((b,p)=>Math.hypot(p[0]-200,p[1]-200)<Math.hypot(b[0]-200,b[1]-200)?p:b),dia=pts.length===4;
   doc.setFont("helvetica","normal");doc.setFontSize(7);doc.setTextColor(...MUT);doc.text(String(data[h][0]),X(cx+(inner[0]-cx)*(dia?.62:.6)),Y(cy+(inner[1]-cy)*(dia?.62:.6)+4),{align:"center"});
   const side=!dia&&(h===2||h===4||h===8||h===10),f=dia?-.12:side?.16:-.18,items=(h===0?["Asc"]:[]).concat(data[h][1]?data[h][1].split(" "):[]),per=dia?3:side?1:2,ls=[];for(let i=0;i<items.length;i+=per)ls.push(items.slice(i,i+per).join(" "));
   doc.setFont("helvetica","bold");doc.setFontSize(8);doc.setTextColor(...INK);
   ls.forEach((l,i)=>doc.text(l,X(cx+(inner[0]-cx)*f),Y(cy+(inner[1]-cy)*f-(ls.length-1)*8.5+5+i*17),{align:"center"}))});
  y+=S+8};
 const ygraph=()=>{const d=YSD,h=62,x0=M+9,w=CW-14;ensure(h+24);const top=y+3,Yp=v=>top+h-(v-1)/9*h,X=i=>x0+i*w/(d.length-1),CL={Career:IND,Finance:GOLD,Education:[31,158,143],Relationship:[214,69,122]};
  doc.setFillColor(...WH);doc.setDrawColor(...LINE);doc.setLineWidth(.3);doc.rect(M,y,CW,h+17,"FD");doc.setFontSize(7);doc.setFont("helvetica","normal");doc.setTextColor(...MUT);
  for(const v of [1,3,5,7,10]){doc.setDrawColor(...LINE);doc.line(x0,Yp(v),x0+w,Yp(v));doc.text(String(v),x0-2,Yp(v)+1.2,{align:"right"})}
  d.forEach((o,i)=>{if(i%2===0)doc.text(String(o.y),X(i),top+h+5,{align:"center"})});
  Object.keys(CL).forEach((A,k)=>{doc.setDrawColor(...CL[A]);doc.setFillColor(...CL[A]);doc.setLineWidth(.7);for(let i=1;i<d.length;i++)doc.line(X(i-1),Yp(d[i-1][A]),X(i),Yp(d[i][A]));d.forEach((o,i)=>doc.circle(X(i),Yp(o[A]),.8,"F"));doc.rect(x0+k*40,top+h+9,3,3,"F");doc.setTextColor(...INK);doc.text(A,x0+k*40+5,top+h+11.6)});
  y+=h+23};
 const mgraph=()=>{const d=MSD,h=58,x0=M+9,w=CW-14,K4={Overall:INK,Career:IND,Finance:GOLD,Relationship:[214,69,122]};ensure(h+24);const top=y+3,Yp=v=>top+h-v/100*h,X=i=>x0+i*w/(d.length-1);
  doc.setFillColor(...WH);doc.setDrawColor(...LINE);doc.setLineWidth(.3);doc.rect(M,y,CW,h+17,"FD");doc.setFontSize(7);doc.setFont("helvetica","normal");doc.setTextColor(...MUT);
  for(const v of [20,40,60,80]){doc.setDrawColor(...LINE);doc.line(x0,Yp(v),x0+w,Yp(v));doc.text(String(v),x0-2,Yp(v)+1.2,{align:"right"})}
  d.forEach((o,i)=>{if(o.d===1||o.d%5===0)doc.text(String(o.d),X(i),top+h+5,{align:"center"})});
  Object.keys(K4).forEach((A,k)=>{doc.setDrawColor(...K4[A]);doc.setFillColor(...K4[A]);doc.setLineWidth(.6);for(let i=1;i<d.length;i++)doc.line(X(i-1),Yp(d[i-1][A]),X(i),Yp(d[i][A]));doc.rect(x0+k*40,top+h+9,3,3,"F");doc.setTextColor(...INK);doc.text(A,x0+k*40+5,top+h+11.6)});
  y+=h+23};
 const qa=el=>{ensure(18);doc.setFillColor(...GOLD);doc.rect(M,y,1.2,5,"F");doc.setFont("helvetica","bold");doc.setFontSize(10);doc.setTextColor(...IND);
  const tl=doc.splitTextToSize(clean(el.querySelector("h3").textContent),CW-6);doc.text(tl,M+4,y+3.8);y+=tl.length*4.6+2;
  for(const n of el.children){if(n.tagName==="H3")continue;const sm=n.classList.contains("mut"),items=n.tagName==="UL"?[...n.children].map(li=>"- "+clean(li.innerText)):[clean(n.innerText)];
   doc.setFont("helvetica","normal");doc.setFontSize(sm?8:9);doc.setTextColor(...(sm?MUT:INK));
   for(const t of items){for(const ln of doc.splitTextToSize(t,CW-6)){ensure(5);doc.text(ln,M+4,y+3);y+=4.4}y+=1}}
  y+=4};
 for(const el of $("out").children){
  if(el.id==="career"||el.id==="life")continue;
  if(el.tagName==="H2"){ensure(16);doc.setFont("helvetica","bold");doc.setFontSize(13);doc.setTextColor(...IND);doc.text(clean(el.textContent),M,y+5);doc.setDrawColor(...GOLD);doc.setLineWidth(.5);doc.line(M,y+7,M+CW,y+7);y+=12}
  else if(el.classList.contains("chart")){if(!el.hidden)chart(el)}
  else if(el.classList.contains("nchart")){if(!el.hidden)nchart(el)}
  else if(el.classList.contains("cs-sw")){}
  else if(el.classList.contains("gr"))ygraph();
  else if(el.classList.contains("gm"))mgraph();
  else if(el.classList.contains("sc")){const rs=[...el.querySelector("table").rows].map(r=>[...r.cells].map(c=>clean(c.innerText)));
   doc.autoTable({head:[rs[0]],body:rs.slice(1),startY:y,margin:{left:M,right:M,top:M,bottom:M},theme:"grid",willDrawPage:paint,styles:{font:"helvetica",fontSize:8,cellPadding:1.8,textColor:INK,lineColor:LINE,lineWidth:.2,fillColor:WH,overflow:"linebreak"},headStyles:{fillColor:IND,textColor:255,fontStyle:"bold"},alternateRowStyles:{fillColor:HI},didParseCell:d=>{if(d.section==="body"){const t=String(d.cell.raw);if(/^\d/.test(t)){if(/good|favourable/i.test(t))d.cell.styles.textColor=[27,122,58];else if(/hard|difficult|needs care/i.test(t))d.cell.styles.textColor=[179,38,30]}}}});y=doc.lastAutoTable.finalY+6}
  else if(el.tagName==="ARTICLE")qa(el);
 }
 const N=doc.getNumberOfPages();for(let i=1;i<=N;i++){doc.setPage(i);doc.setFont("helvetica","normal");doc.setFontSize(7);doc.setTextColor(...MUT);doc.text("Jyotish Kundli Calculator - for reflection and entertainment only",M,H-6);doc.text(i+" / "+N,W-M,H-6,{align:"right"})}
 return doc.output("blob");
}
const lsG=k=>{const v=(window.KV||{})[k];return v===undefined?null:JSON.parse(JSON.stringify(v))},lsS=(k,v)=>window.kvSave(k,v),tdk=()=>new Date().toLocaleDateString("en-CA");
function todoInit(){
 const box=$("todo");if(!box)return;
 const key="jk-todo-"+tdk()+"-"+($("n").value.trim().toLowerCase().replace(/\W+/g,"")||"u"),st=lsG(key)||{done:{},custom:[]};
 const hist=()=>{const h=lsG("jk-hist")||{};return Array.from({length:7},(_,i)=>{const d=new Date(Date.now()-(6-i)*864e5),v=h[d.toLocaleDateString("en-CA")];return `<div><small>${v===undefined?"-":v+"%"}</small><span style="height:${Math.max((v||0)*0.5,2)}px"></span><small>${d.toLocaleDateString("en-IN",{weekday:"short"}).slice(0,2)}</small></div>`}).join("")};
 const draw=()=>{
  const it=[...TODOI.map((x,i)=>({id:"d"+i,g:x[0],t:x[1],h:x[2]})),...st.custom.map((t,i)=>({id:"c"+i,g:"Your own tasks",t,h:""}))],n=it.filter(x=>st.done[x.id]).length,p=it.length?Math.round(n/it.length*100):0;
  const H=lsG("jk-hist")||{};H[tdk()]=p;lsS("jk-hist",H);lsS(key,st);
  box.innerHTML=`<h2 style="margin-top:.2em">Daily remedy checklist</h2><p class="mut small">${new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}. Ticks are saved on this device for today.</p><div class="pg"><div style="width:${p}%"></div></div><p><b>${p}% complete</b> <span class="mut">(${n} of ${it.length} done)</span></p>`+[...new Set(it.map(x=>x.g))].map(g=>`<div class="tg">${g}</div>`+it.filter(x=>x.g===g).map(x=>`<label class="ti${st.done[x.id]?" dn":""}"><input type="checkbox" data-id="${x.id}"${st.done[x.id]?" checked":""}><span>${esc(x.t)}</span>${x.h?`<i>${esc(x.h)}</i>`:""}</label>`).join("")).join("")+`<form class="ad"><input id="nt" placeholder="Add your own task" maxlength="80" aria-label="New task"><button type="submit">Add</button></form><div class="hs">${hist()}</div><p class="mut small">Last 7 days, completion per day.</p><button type="button" id="rs" class="gh">Reset today</button>`;
 };
 box.addEventListener("change",e=>{const id=e.target.dataset&&e.target.dataset.id;if(!id)return;st.done[id]=e.target.checked;draw()});
 box.addEventListener("submit",e=>{e.preventDefault();const v=$("nt").value.trim();if(v){st.custom.push(v);draw()}});
 box.addEventListener("click",e=>{if(e.target.id==="rs"){st.done={};st.custom=[];draw()}});
 draw();
}
function todoInit2(){
 const box=$("todo");if(!box)return;
 const nm=$("n").value.trim(),key="jk-t-"+(nm.toLowerCase().replace(/\W+/g,"")||"u"),S=lsG(key)||{custom:[],days:{}},td=tdk();
 S.custom=S.custom||[];S.days=S.days||{};const day=S.days[td]=S.days[td]||{done:{},p:0};
 const pv=i=>(S.days[new Date(Date.now()-i*864e5).toLocaleDateString("en-CA")]||{}).p;
 const hist=()=>Array.from({length:7},(_,i)=>{const v=pv(6-i);return `<div><small>${v===undefined?"-":v+"%"}</small><span style="height:${Math.max((v||0)*0.5,2)}px"></span><small>${new Date(Date.now()-(6-i)*864e5).toLocaleDateString("en-IN",{weekday:"short"}).slice(0,2)}</small></div>`}).join("");
 const streak=()=>{let n=0;for(let i=0;i<365;i++){if(pv(i)>=70)n++;else if(i>0)break}return n};
 // mantra counters and dropdown readings: day.c[id] is today's count, `open` the panels shown now
 const MT=window.JK_MANTRAS,open=new Set();day.c=day.c||{};
 const allT=TODOI.map(x=>x[1]),info=x=>MT?MT.parse(x.t,allT):null;
 const mcHtml=x=>{const a=info(x);if(!a)return"";const o=open.has(x.id),pid="mp-"+x.id;
  if(a.read){const R=MT.READ[a.read];return `<div class="mc" data-mc="${x.id}"><button type="button" class="mc-b" data-mo="${x.id}" aria-expanded="${o}" aria-controls="${pid}"><span>Read ${R.name}</span><span class="mc-v" aria-hidden="true">▾</span></button><div class="mc-p" id="${pid}"${o?"":" hidden"}><div class="mc-read" translate="no" lang="hi" tabindex="0" role="region" aria-label="${R.name}">${R.parts.map(([h,t,num])=>(h?`<h4>${h}</h4>`:"")+(num?"<ol>"+t.split("\n").map(l=>`<li>${l.replace("। ","।<br>")}</li>`).join("")+"</ol>":`<p>${t.replace(/\n/g,"<br>")}</p>`)).join("")}</div>${day.done[x.id]?'<p class="ok small">Done for today</p>':`<button type="button" class="btn-s" data-mr="${x.id}">Finished reading</button>`}</div></div>`}
  const c=Math.min(day.c[x.id]||0,a.n),full=c>=a.n,dv=MT.DEV[a.m];
  return `<div class="mc" data-mc="${x.id}"><button type="button" class="mc-b" data-mo="${x.id}" aria-expanded="${o}" aria-controls="${pid}"><span class="mc-s">${full?"Chant complete":c?"Continue":"Start"}</span><b class="mc-n" translate="no">${c} / ${a.n}</b><span class="mc-v" aria-hidden="true">▾</span></button><div class="mc-p" id="${pid}"${o?"":" hidden"}><p class="mc-t"${dv?' translate="no" lang="sa"':""}>${dv?dv.replace(/\n/g,"<br>"):esc(a.m)}</p><button type="button" class="mc-tap" data-mt="${x.id}" aria-label="Count one chant"${full?" disabled":""}><b translate="no">${c}</b><small translate="no">/ ${a.n}</small></button><p class="small mut mc-h" role="status">${full?(a.more?"Chant complete. Tick the task when you finish the rest of it.":"Chant complete"):"Tap the circle after each chant"}</p><div class="pg"><div style="width:${c/a.n*100}%"></div></div><div class="mc-a"><button type="button" class="btn-ghost btn-s" data-mu="${x.id}"${c?"":" disabled"}>Undo one</button><button type="button" class="btn-ghost btn-s" data-mz="${x.id}"${c?"":" disabled"}>Start again</button></div></div></div>`};
 const items=()=>[...TODOI.map((x,i)=>({id:"d"+i,t:x[1]})),...S.custom];
 // redraw one counter without rebuilding the whole checklist
 const mcDraw=(id,sel)=>{const x=items().find(y=>y.id===id),el=box.querySelector(`[data-mc="${id}"]`);if(!x||!el)return;el.outerHTML=mcHtml(x);const f=box.querySelector(sel);if(f&&!f.disabled)f.focus({preventScroll:true});else{const b=box.querySelector(`[data-mo="${id}"]`);if(b)b.focus({preventScroll:true})}};
 const tick=id=>{const cb=box.querySelector(`input[data-id="${id}"]`);if(cb&&!cb.checked)cb.click()};
 const mcClick=e=>{const b=e.target.closest&&e.target.closest("[data-mo],[data-mt],[data-mu],[data-mz],[data-mr]");if(!b)return false;const D=b.dataset,id=D.mo||D.mt||D.mu||D.mz||D.mr;
  if(D.mo){if(open.has(id))open.delete(id);else open.add(id);const p=$("mp-"+id),o=open.has(id);p.hidden=!o;b.setAttribute("aria-expanded",String(o));return true}
  if(D.mr){open.delete(id);tick(id);mcDraw(id,`[data-mo="${id}"]`);return true}
  const x=items().find(y=>y.id===id),a=x&&info(x);if(!a)return true;const c=day.c[id]||0;
  day.c[id]=D.mz?0:Math.max(0,Math.min(a.n,c+(D.mt?1:-1)));lsS(key,S);
  const full=!!D.mt&&day.c[id]>=a.n;if(D.mt&&navigator.vibrate)try{navigator.vibrate(full?[80,60,80]:12)}catch(_){}
  if(full&&!a.more)tick(id);
  mcDraw(id,D.mt?`[data-mt="${id}"]`:D.mu?`[data-mu="${id}"]`:`[data-mt="${id}"]`);return true};
 const draw=()=>{
  const it=[...TODOI.map((x,i)=>({id:"d"+i,g:x[0],t:x[1],h:x[2]})),...S.custom.map(c=>({id:c.id,g:"Your own tasks",t:c.t,h:"",c:1}))],n=it.filter(x=>day.done[x.id]).length,p=it.length?Math.round(n/it.length*100):0;
  // Each day's record: percent, done/total, per-group counts, and (for recent days) the tasks ticked.
  const grp={};it.forEach(x=>{const g=grp[x.g]=grp[x.g]||[0,0];g[1]++;if(day.done[x.id])g[0]++});
  day.p=p;day.n=n;day.t=it.length;day.g=grp;day.k=it.filter(x=>day.done[x.id]).map(x=>x.t.slice(0,90));day.u=Date.now();
  const cut=new Date(Date.now()-45*864e5).toLocaleDateString("en-CA"),drop=new Date(Date.now()-730*864e5).toLocaleDateString("en-CA");
  for(const d of Object.keys(S.days)){if(d<drop)delete S.days[d];else if(d<cut){delete S.days[d].k;delete S.days[d].done;delete S.days[d].c}}
  lsS(key,S);
  const l7=Array.from({length:7},(_,i)=>pv(i)).filter(v=>v!==undefined),av=l7.length?Math.round(l7.reduce((a,b)=>a+b,0)/l7.length):0;
  box.innerHTML=`<h2 style="margin-top:.2em">Daily remedy checklist</h2><p class="mut small">${new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}. Checklist for ${esc(nm)}, saved to your account every day.</p><div class="pg"><div style="width:${p}%"></div></div><p><b>${p}% complete</b> <span class="mut">(${n} of ${it.length} done)</span></p><p class="small mut">Streak (70% or more): <b>${streak()}</b> days. Last 7 days average: <b>${av}%</b>. Days tracked: ${Object.keys(S.days).length}.</p>`+[...new Set(it.map(x=>x.g))].map(g=>`<div class="tg">${g}</div>`+it.filter(x=>x.g===g).map(x=>`<label class="ti${day.done[x.id]?" dn":""}"><input type="checkbox" data-id="${x.id}"${day.done[x.id]?" checked":""}><span>${esc(x.t)}</span>${x.h?`<i>${esc(x.h)}</i>`:""}${x.c?`<button type="button" class="rm" data-rm="${x.id}" aria-label="Remove task">×</button>`:""}</label>${mcHtml(x)}`).join("")).join("")+`<form class="ad"><input id="nt" placeholder="Add your own task (kept every day)" maxlength="80" aria-label="New task"><button type="submit">Add</button></form><div class="hs">${hist()}</div><p class="mut small">Last 7 days, completion per day. <button type="button" class="link" data-goto="prog">See full history</button></p><button type="button" id="rs" class="gh">Clear today’s ticks</button>`;
 };
 box.addEventListener("change",e=>{const id=e.target.dataset&&e.target.dataset.id;if(!id)return;day.done[id]=e.target.checked;draw()});
 box.addEventListener("submit",e=>{e.preventDefault();const v=$("nt").value.trim();if(v){S.custom.push({id:"c"+Date.now(),t:v});draw()}});
 box.addEventListener("click",e=>{if(mcClick(e))return;const r=e.target.dataset&&e.target.dataset.rm;if(r){S.custom=S.custom.filter(c=>c.id!==r);Object.values(S.days).forEach(d=>delete d.done[r]);draw();return}if(e.target.id==="rs"){day.done={};day.c={};draw()}});
 // used by "Life now" to add a remedy to this checklist
 window.jkHasTask=t=>TODOI.some(x=>x[1]===t)||S.custom.some(c=>c.t===t);
 window.jkAddTask=t=>{if(window.jkHasTask(t))return false;S.custom.push({id:"c"+Date.now(),t:String(t).slice(0,120)});draw();return true};
 draw();
}
const PF="jk-profiles",PI=["n","g","d","t","ta","st","p","la","lo","tz","nd"],pfAll=()=>lsG(PF)||[],pfMsg=t=>{$("pm").textContent=t},pfFill=o=>{PI.forEach(i=>{if(o[i]!==undefined&&$(i))$(i).value=o[i]});if(window.jkFillCities)jkFillCities("")};
const pfList=sel=>{const a=pfAll();$("pf").innerHTML=a.length?'<option value="">Choose a profile</option>'+a.map((x,i)=>`<option value="${i}">${esc(x.n)} (${esc(x.d)})</option>`).join(""):'<option value="">None saved yet</option>';if(sel!==undefined)$("pf").value=sel};
$("sp").onclick=()=>{const o=Object.fromEntries(PI.map(i=>[i,$(i).value]));if(!o.n.trim()||!o.d||!o.t||!o.p.trim()||o.la===""||o.lo===""){pfMsg("Fill in name, date, time and place first.");return}const a=pfAll(),i=a.findIndex(x=>x.n.trim().toLowerCase()===o.n.trim().toLowerCase()),k=i>=0?i:a.length;a[k]=o;lsS(PF,a);lsS("jk-active",o.n.trim().toLowerCase());pfList(String(k));pfMsg("Profile saved to your account.")};
$("pf").onchange=()=>{const x=pfAll()[$("pf").value];if(x){pfFill(x);lsS("jk-active",x.n.trim().toLowerCase());$("f").requestSubmit();pfMsg("Loaded "+x.n+".")}};
$("dp").onclick=()=>{const i=$("pf").value;if(i===""){pfMsg("Choose a saved profile first.");return}const a=pfAll(),n=a[i].n;a.splice(i,1);lsS(PF,a);pfList();pfMsg("Deleted the profile for "+n+". Its checklist history stays on this device.")};
$("rf").onclick=()=>{$("f").reset();$("pf").value="";$("out").innerHTML="";navCur=-1;navSync();pfMsg("Form cleared. Saved profiles are kept.")};
const GUIDE=!!(window.JK_FEATURES&&window.JK_FEATURES.guidance);
const Hh=s=>[...$("out").querySelectorAll("h2")].find(h=>(window.I18N?window.I18N.enText(h):h.textContent).startsWith(s)),NV=[["Profile",()=>$("profile")],["Life now",()=>$("life")],["Checklist",()=>$("todo")],["Today",()=>Hh("Today")],["Month",()=>Hh("This month")],["Chart",()=>Hh("Chart for")],["Year",()=>Hh("Year-by-year")],["Days",()=>Hh("Best and hardest days")],["Lifestyle",()=>Hh("Modern lifestyle")],["Food",()=>Hh("Food for you")],["Remedies",()=>Hh("Daily remedies")],["Q&A",()=>Hh("Your questions")],...(GUIDE?[["Career & City",()=>$("career")]]:[])];
let navCur=-1;
const navSync=()=>{const nv=$("nv"),bs=[...nv.children],has=!!$("out").querySelector("h2"),off=nv.offsetHeight+14;bs.forEach((b,i)=>{b.disabled=i>0&&!has});let cur=0;NV.forEach((x,i)=>{const el=x[1]();if(el&&el.getBoundingClientRect().top-off<=6)cur=i});if(cur!==navCur){navCur=cur;bs.forEach((b,i)=>b.classList.toggle("on",i===cur));const a=bs[cur];if(a)nv.scrollLeft=a.offsetLeft-nv.clientWidth/2+a.offsetWidth/2}};
$("nv").innerHTML=NV.map((x,i)=>`<button type="button" data-i="${i}">${x[0]}</button>`).join("");
$("nv").onclick=e=>{const b=e.target.closest("button");if(!b||b.disabled)return;const el=NV[b.dataset.i][1]();if(!el)return;window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-$("nv").offsetHeight-12,behavior:"smooth"})};
addEventListener("scroll",()=>requestAnimationFrame(navSync),{passive:true});
navSync();pfList();{const a=pfAll(),k=lsG("jk-active"),i=a.findIndex(x=>x.n.trim().toLowerCase()===k);if(i>=0){pfFill(a[i]);pfList(String(i));pfMsg("Loaded your saved profile for "+a[i].n+".");setTimeout(()=>$("f").requestSubmit(),0)}}
$("out").addEventListener("click",async e=>{
 if(e.target.id!=="dl")return;const m=$("dlm");m.textContent="";
 try{
  if(!window.jspdf||!window.jspdf.jsPDF||!window.jspdf.jsPDF.API.autoTable)throw new Error("The PDF library did not load. Reload the page and try again.");
  const nm=($("n").value.trim()||"kundli").replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"")||"kundli";
  await DLN.save({filename:nm+"-kundli.pdf",data:(window.I18N?window.I18N.englishSync(makePdf):makePdf())});
 }catch(x){if(x&&x.code==="declined")return;m.textContent=x&&x.code==="host_unavailable"?"This app can’t save files. Open the page in a browser to download the PDF.":(x&&x.message)||"The PDF could not be saved."}
});
// South / North Indian chart switch (remembered on this device)
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-cs]");if(!b)return;const v=b.dataset.cs,box=b.closest("#out")||document;
 try{localStorage.setItem("jk-chart",v)}catch(x){}
 box.querySelectorAll("[data-cs]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.cs===v)));
 const sc=box.querySelector(".chart"),nc=box.querySelector(".nchart");if(sc)sc.hidden=v!=="south";if(nc)nc.hidden=v!=="north";});
window.JKCalc={calc,dasha,ants,SIGNS,sidLon,DL,DY,REM};
})();
