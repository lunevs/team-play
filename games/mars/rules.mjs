const rules=['landing','aid','storm','signal','subsidy','illness','research','rescue','independence','meteors']
const fieldRules=['power','water','food','crew','trade']
export const registry={
  buildings:['solar','water','farm','mine','shield','house'],
  rules:[...rules,...fieldRules],deltaRules:fieldRules,art:rules,risks:'CBAAABCAAC',resources:['m','p','e','w','f'],
  choiceIds:{landing:'ABCD'},
  anchors:{opening:0,penultimate:8,final:9},low:[['w',30],['e',30],['f',30]],chance:true,deltas:false
}
export function createRules(deck) {
  const buildings=[['solar','@@solarPlant@@',250,'+25 @@power@@'],['water','@@waterExtractor@@',250,'+25 @@water@@'],['farm','@@greenhouse@@',250,'+25 @@food@@'],['mine','@@mine@@',350,'@@mineYield@@'],['shield','@@shieldDome@@',250,'@@blocksStormsAndMeteors@@'],['house','@@habitat@@',150,'+25 @@residents50Coins@@, −5 @@ofEachResource@@ / @@day@@']];
  const ids=buildings.map(b=>b[0]),keys=['e','w','f'],labels=['@@powerLabel@@','@@waterLabel@@','@@foodLabel@@'],letters=['@@choiceA@@','@@choiceB@@','@@choiceC@@','@@choiceD@@'],colors=['#55caff','#ff994b','#72e690'];
  const names=['@@bluePhoenix@@','@@blazingComet@@','@@greenDragon@@','@@teamFour@@','@@teamFive@@'];
  const rounds=deck.entries.map(s=>[s.title,s.description,s.choices.map(c=>c.label)])
  const info=deck.entries.map(s=>s.choices.map(c=>c.effect??''))
  const risk=deck.entries.map(s=>s.risk)
  const odds=deck.entries.map(s=>s.roll.map(o=>o.label))
  const chance=deck.entries.map(s=>s.choices[s.risk].chance)
  const ranges=deck.entries.map(s=>s.ranges)
  const scene=(s,day=s.day)=>deck.index(s,day)
  const mechanic=index=>deck.entries[index].rule
  const illustration=index=>deck.entries[index].illustration
  const fresh=({teams})=>({day:0,teams:names.slice(0,teams).map((name,id)=>({id,name,m:1000,p:100,e:100,w:100,f:100,b:[],site:-1,tech:-1,upgrade:'',food:0})),picks:Array.from({length:teams},()=>({}))});
  const demand=t=>20+5*Math.max(0,Math.ceil((t.p-100)/25));
  const aidDays=rounds=>rounds-2
  const income=(t,s)=>{
    const rounds=s.schedule?.ids.length??s.route?.length??10
    return (s.day<aidDays(rounds)?100:0)+(demand(t)-20)*10
  }
  // Every mine uses power, but only the first three pay. An upgrade counts as one more.
  const PAID_MINES=3
  const count=(t,k)=>t.b.filter(x=>x===k).length;
  function prod(t){
   const n=k=>count(t,k)+(t.upgrade===k?1:0);
   return {e:n('solar')*(t.site===0?40:25)+(t.tech===1?20:0),w:n('water')*(t.site===1?40:25)+(t.tech===0?20:0),f:n('farm')*(t.site===3?40:25)+t.food,m:Math.min(PAID_MINES,n('mine'))*(t.site===2?125:100)};
  }
  const specialty=['e','w',null,'f']
  const consumption=(t,k)=>demand(t)+(k==='e'?5*count(t,'mine'):0)
  function productionDay(t,stop=false){
   const output=prod(t),net={}
   for(const k of keys)net[k]=(stop?0:output[k])-consumption(t,k)
   return {net,coins:stop?0:output.m}
  }
  const checks=t=>[...keys.map(k=>prod(t)[k]>=consumption(t,k)),t.p>=50];
  const ready=t=>checks(t).every(Boolean),score=t=>t.m+20*t.p;
  function fate(random,teams){
    return {
      teams:teams.map(({id})=>({
        die:1+Math.floor(random('die',id)*6),
        event:Math.floor(random('event',id)*100),
        target:random('target',id),guard:random('guard',id)
      }))
    }
  }
  function incident(t,z){
   const shield=t.b.includes('shield'),v=z.event;
   if(v<5){t.m+=500;return '@@artifact500Coins@@'}
   if(v<11){t.m+=300;return '@@mineralVein300Coins@@'}
   if(v<17){keys.forEach(k=>t[k]+=30);return '@@delivery30OfEachResource@@'}
   if(v<23){t.p+=15;return '@@value15SpecialistsArrived@@'}
   if(v<29){t.f+=50;return '@@harvest50Food@@'}
   if(v<35){t.e+=50;return '@@solarFlare50Power@@'}
   if(v<41){if(shield&&z.guard<.5)return '@@domeProtectedEquipment@@';t.m-=150;return '@@repair@@ −150 @@coinsPlural@@'}
   if(v<47){t.w-=40;return '@@leak@@ −40 @@water@@'}
   if(v<53){t.e-=50;return '@@shortCircuit@@ −50 @@power@@'}
   if(v<59){t.f-=40;return '@@mold@@ −40 @@food@@'}
   if(v<65){
    if(shield)return '@@domeBlockedAMeteor@@';
    const [k]=t.b.splice(Math.floor(z.target*t.b.length),1);
    const residents=k==='house'?Math.min(25,t.p):0;
    t.p-=residents;
    if(!t.b.includes(t.upgrade))t.upgrade='';
    return '@@meteorDestroyed@@ «'+buildings[ids.indexOf(k)][1]+'»'+(residents?' (−'+residents+' @@residents@@)':'');
   }
   return '@@quietDay@@';
  }
  // Split costs and rewards separately. Stable team IDs break remainder ties.
  function rescuePlan(s){
   const participants=s.teams.filter((_,i)=>s.picks[i].c===1).sort((a,b)=>a.id-b.id)
   const n=participants.length
   const shares=new Map()
   for(const [i,t] of participants.entries()){
    const share=sum=>Math.floor(sum/n)+Number(i<sum%n)
    const resources=share(40)
    if(keys.some(k=>t[k]<resources))return null
    shares.set(t.id,{resources,cost:share(400),reward:share(600)})
   }
   return shares
  }
  function resolve(s,z){
   const next=structuredClone(s),index=scene(s),r=mechanic(index);
   const plan=r===7?rescuePlan(s):null
   next.teams.forEach((t,i)=>{
    const {c,b,u}=s.picks[i],roll=z.teams[i].die,l=deck.entries[index].roll.findIndex(o=>o.faces.includes(roll));
    delete t.rescue
    const add=v=>keys.forEach(k=>t[k]+=v);
    t.b.push(b);t.m-=buildings[ids.indexOf(b)][2];if(b==='house')t.p+=25;
    const shield=t.b.includes('shield');let stop=false;
    t.roll=c===risk[index]?roll:0;t.action=letters[c]+' · '+rounds[index][2][c];t.outcome=t.roll?odds[index][l]:info[index][c];
    const choice=deck.entries[index].choices[c]
    const delta=(choice.roll?.[l]??choice).delta
    if(delta){
     for(const [key,value] of Object.entries(delta))t[key]+=value
    }else switch(r){
     case 0:t.site=c;if(c===2)t.m+=[-250,0,400][l];break;
     case 1:if(c===1)add([10,40,100][l]);else{t.m+=c===0?300:150;if(c===2)add(20)}break;
     case 2:if(c===0){if(!l&&!shield){t.m-=300;t.e-=80}if(!l&&shield)t.outcome='@@domeProtectedTheBase@@';if(l===2)t.m+=500}
      if(c===1){t.m-=100;if(!shield)t.e-=15}stop=c===2;break;
     case 3:if(!c){t.m+=[-150,250,450][l];if(!l)t.p-=10}if(c===1)t.m+=50;break;
     case 4:if(!c)t.m+=[-100,300,800][l];if(c===1)t.m+=Math.min(300,100*t.b.filter(k=>ids.indexOf(k)<4).length);if(c===2)add(40);break;
     case 5:t.m-=[200,100,0][c];t.p+=[0,[-15,-5,15][l],-10][c];break;
     case 6:t.tech=c;t.m-=300;if(c===2)t.food=[5,20,50][l];break;
     case 7:if(c!==2){
      const mission=c===0
       ? {resources:40,cost:400,reward:[100,600,1200][l]}
       : plan?.get(t.id)
      if(mission && keys.every(k=>t[k]>=mission.resources)){
       t.rescue=mission
       t.m+=mission.reward-mission.cost
       add(-mission.resources)
       t.outcome='−'+mission.cost+' 🪙 · −'+mission.resources+' ⚡ 💧 🌱 · +'+mission.reward+' 🪙'
      }else{t.roll=0;t.outcome='@@rescueCanceledDueToLow@@'}
     }break;
     case 8:if(!c){t.m-=300;add([15,50,120][l])}if(c===1){t.m-=200;t.upgrade=u}break;
     case 9:if(!c)t.m-=300;if(c===1){stop=true;t.w-=30;t.f-=30}
      if(c===2){if(!l&&!shield){t.p-=20;t.e-=50;t.w-=50}if(!l&&shield)t.outcome='@@domeProtectedTheBase@@';if(l===2)t.m+=600}break;
    }
    t.p=Math.max(0,t.p);
    const {net,coins}=productionDay(t,stop)
    delete t.sale // Previous saves may include a sale from the last turn.
    t.m+=income(t,s)+coins
    keys.forEach(k=>t[k]+=net[k]);
    t.event=incident(t,z.teams[i]);let lost=0;
    keys.forEach(k=>{if(t[k]<0){lost+=10;t[k]=0}});
    lost=Math.min(t.p,lost);t.p-=lost;if(lost)t.event+=' · @@shortage@@ −'+lost+' @@peopleShort@@.';
   });
   delete next.market;delete next.price;
   next.day++;next.picks=s.teams.map(()=>({}));return next;
  }

  function actions(s,i){
   const options=[]
   for(const b of ids){
    if(b==='shield' && s.teams[i].b.includes(b))continue
    for(const c of rounds[scene(s)][2].keys()){
     if(mechanic(scene(s))===8 && c===1){
      for(const u of ids.slice(0,4))
       if(u===b || s.teams[i].b.includes(u))options.push([c,b,u].join('/'))
     }else options.push([c,b].join('/'))
    }
   }
   return options
  }
  function command(s,i){
   const {c,b,u}=s.picks[i]
   const parts=[c,b]
   if(mechanic(scene(s))===8 && c===1)parts.push(u)
   return {teamId:s.teams[i].id,action:parts.join('/')}
  }
  function play(s,commands,random){
   const outcome=s.forecast ?? fate(random,s.teams)
   delete s.forecast
   s.picks=s.teams.map(t=>{
    const [c,b,u]=commands.find(x=>x.teamId===t.id).action.split('/')
    return u?{c:Number(c),b,u}:{c:Number(c),b}
   })
   return resolve(s,outcome)
  }
  return {
   commands:s=>s.teams.map((_,i)=>command(s,i)),initial:fresh,turn:s=>s.day,active:()=>true,finished:()=>false,actions,conflict:()=>null,resolve:play,score,eligible:ready,
   view:{productionDay,consumption,specialty,aidDays,income,scene,mechanic,illustration,ranges,command,buildings,rounds,info,ids,keys,labels,letters,colors,names,risk,odds,chance,demand,count,prod,checks,ready,score}
  }
}
