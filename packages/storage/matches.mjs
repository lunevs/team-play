// A synchronous pending copy covers reloads between the last input and IDB commit.
export function matchStore(id, host=globalThis) {
  const key='rollio.pending.'+id
  let db
  function pending(){
    try { return host.localStorage.getItem(key) } catch { return null }
  }
  function transaction(mode,operation){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('matches',mode)
      const request=operation(tx.objectStore('matches'))
      tx.oncomplete=()=>resolve(request.result)
      tx.onabort=()=>reject(tx.error)
    })
  }
  function open(){
    return new Promise((resolve,reject)=>{
      const request=host.indexedDB.open('rollio',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('matches')
      request.onerror=()=>reject(request.error)
      request.onblocked=()=>reject(Error('Storage blocked'))
      request.onsuccess=()=>{
        db=request.result
        db.onversionchange=()=>{ db.close(); db=null }
        resolve()
      }
    })
  }
  function load(start){
    const local=()=>{
      try { return JSON.parse(pending()) } catch { return null }
    }
    let available
    try { available=host.indexedDB } catch {}
    if(!available)return start(local())
    return open().then(()=>local() ?? transaction('readonly',store=>store.get(id)))
      .catch(()=>local()).then(start)
  }
  function save(data){
    const json=JSON.stringify(data)
    let fallback=false
    try {host.localStorage.setItem(key,json);fallback=true} catch {}
    if(!db)return Promise.resolve(fallback)
    return transaction('readwrite',store=>store.put(data,id)).then(()=>{
      try {if(pending()===json)host.localStorage.removeItem(key)} catch {}
      return true
    },()=>fallback)
  }
  return {load,save}
}

// Keep the field inert until the first read. Replace an incompatible save only when the player asks.
export function mountMatch(game, migrate, ready) {
  const store=matchStore(game.manifest.id)
  const board=document.querySelector('main')
  const notice=document.getElementById('storage-error')
  board.inert=true
  const report=key=>{
    notice.textContent=localize(key)
    notice.hidden=false
  }
  function start(match,fresh){
    board.inert=false
    return ready(match,data=>store.save(data).then(ok=>{
      if(!ok)report('@@saveError@@')
    }),fresh)
  }
  // The board and its menu stay inert, so the way out lives in the notice.
  function offer(label,action){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=localize(label)
    button.onclick=action
    notice.append(button)
  }
  return store.load(saved=>{
    let match,old
    try {
      if(!saved){
        try { old=localStorage.getItem(game.manifest.id+'KidsV1') } catch {}
      }
      match=createMatch(game,{saved,legacy:old?migrate(JSON.parse(old)):undefined})
    } catch(error){
      console.error(error)
      report('@@restoreError@@')
      offer('← @@mainMenu@@',()=>location.assign('/'))
      offer('@@restartMatch@@',()=>{
        if(!confirm(localize('@@replaceMatch@@')))return
        notice.hidden=true
        start(createMatch(game),true)
      })
      return
    }
    start(match,!saved&&!old)
  })
}
