export function showDice(results,design,name,done){
function rollCard(t,i){
 if(!t?.roll)return ''
 const team=design(i)
 // Opposite faces sum to seven. End the tumble facing the committed roll.
 const angles=[[0,0],[-90,0],[0,90],[0,-90],[90,0],[0,180]]
 const [x,y]=angles[t.roll-1]
 const faces=['5','19','159','1379','13579','134679'].map((dots,n)=>{
   const [a,b]=angles[n]
   return `<div class="die-face" style="transform:rotateX(${a}deg) rotateY(${b}deg) translateZ(calc(var(--size)/2))">${[...dots].map(d=>`<i style="grid-area:${Math.ceil(d/3)}/${(d-1)%3+1}"></i>`).join('')}</div>`
 }).join('')
 return `<div class="roll-card" style="--accent:${team.light}">
   <b>${team.badge} ${name(i)}</b>
   <div class="die-space" aria-hidden="true"><div class="die" style="--x:${-x}deg;--y:${-y}deg">${faces}</div></div>
   <div class="roll-value"><strong>${t.roll}</strong> ${t.outcome}</div>
 </div>`
}
 const stage=document.getElementById('dice-stage'),main=document.querySelector('main')
 main.inert=true
 stage.innerHTML=localize(results.map(rollCard).join(''))
 stage.hidden=false
 setTimeout(()=>{
   stage.hidden=true
   stage.innerHTML=''
   main.inert=false
   done()
 },2300)
}
