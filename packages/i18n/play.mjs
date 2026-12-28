// The build embeds this function and the shared language registry in each static game.
export function installLanguage(languages, detect, languageKey, messages) {
  const labels = new Map()
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.data.includes('@@') && !node.parentElement.closest('script,style')) labels.set(node,node.data)
  }

  function localize(template, lang = document.documentElement.lang) {
    return template.replace(/@@(\w+)@@/g, (_, key) => messages[lang]?.[key] ?? messages.ru[key])
  }
  function syncLanguage(initial=false) {
    let saved
    try { saved = localStorage.getItem(languageKey) } catch {}
    const code = detect(saved, navigator.languages)
    if (!initial && document.documentElement.lang === code) return
    document.documentElement.lang = code
    for (const [node, template] of labels) node.data = localize(template)
    if (!initial) window.render?.()
  }
  syncLanguage(true)
  window.addEventListener('pageshow', () => syncLanguage())
  window.addEventListener('storage', event => {
    if (event.key === languageKey) syncLanguage()
  })
  window.localize = localize

  // Only migrate Russian text from the original prototypes. Never translate player input.
  window.upgradeSave = (save, snapshots, defaults, aliases = {}) => {
    if (save.messageVersion) return
    const keys = new Map(Object.entries(messages.ru).map(([key,text]) => [text,'@@'+key+'@@']))
    for (const [text,key] of Object.entries(aliases)) keys.set(text,'@@'+key+'@@')
    const phrases = [...keys.keys()].sort((a,b)=>b.length-a.length)
    const pattern = new RegExp(phrases.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g')
    function migrate(record, fields) {
      for (const field of fields) {
        if (record[field]) record[field] = record[field].replace(pattern, text=>keys.get(text))
      }
    }
    for (const snapshot of snapshots) snapshot.teams.forEach((team,i) => {
      if (team.name === localize(defaults[i],'ru')) team.name = defaults[i]
      else if (team.name !== defaults[i]) team.customName = true
      migrate(team,['action','outcome','event'])
      for (const step of team.steps ?? []) migrate(step,['note','choice','title'])
    })
    save.messageVersion = 1
  }
}
