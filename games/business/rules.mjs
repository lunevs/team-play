export function createRules(){
  const names=Array.from({length:10},(_,i)=>'@@company@@ '+(i+1))
  const actions=['1','2','3','4','5','6']
  const income=t=>t.tech*t.staff
  // Capital is stored in tenths, the share price in hundredths before division.
  const score=t=>(t.cash+500*t.tech+100*t.staff+800*t.rep)/100
  function resolve(position,commands){
    const count=id=>commands.filter(c=>c.action===id).length
    const taxes=count('5'),spies=count('6'),investors=count('3')
    for(const t of position.teams){
      const a=commands.find(c=>c.teamId===t.id).action
      const sales=income(t)
      switch(a){
        case '1':t.cash+=sales*(count(a)===1?15:10);t.rep++;break
        case '2':t.cash+=sales*(count(a)===1?16:11);t.staff+=3;break
        case '3':t.cash-=7*sales;t.tech+=2;t.staff+=4;break
        case '4':t.cash-=5*sales;t.staff+=8;t.rep++;break
        case '5':t.cash-=3*sales;t.rep+=spies?3:1;break
        case '6':
          if(taxes){t.staff=Math.max(0,t.staff-3*taxes);t.rep-=taxes}
          else{t.cash+=5*sales;t.tech+=3+investors}
          break
      }
      t.choice=null
    }
    position.month++
    return position
  }
  return {
    initial:({teams})=>({month:0,teams:names.slice(0,teams).map((name,id)=>({name,id,cash:500,tech:1,staff:10,rep:1,choice:null}))}),
    turn:p=>p.month,actions:()=>actions,commands:p=>p.teams.map(t=>({teamId:t.id,action:t.choice})),
    active:()=>true,eligible:()=>true,finished:()=>false,conflict:()=>null,resolve,score,
    view:{names,income,score,actions}
  }
}
