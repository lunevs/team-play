import {z} from 'zod'
import {createDeck} from './deck.mjs'

const id=z.string().regex(/^[a-z][a-z0-9-]*$/)
const text=z.string().min(1).regex(/@@\w+@@/).regex(/^[^<>&"]+$/)
const delta=z.record(z.string(),z.int())
const outcome=z.strictObject({
  faces:z.array(z.int().min(1).max(6)).nonempty(),label:text,delta:delta.optional()
})
const choice=z.strictObject({
  id:z.enum(['A','B','C','D']),label:text,effect:text.optional(),delta:delta.optional(),
  chance:text.optional(),roll:z.array(outcome).length(3).optional()
})
const template=z.strictObject({rule:id,illustration:id,choices:z.array(choice).min(3).max(4)})
const requires=z.strictObject({
  active:z.int().min(1).max(5).optional(),building:id.optional(),resource:z.string().optional(),min:z.int().optional()
})
const scenario=z.strictObject({
  id,template:id,title:text,description:text,weight:z.int().min(1).max(1000),
  phase:z.enum(['opening','early','middle','late','penultimate','final','reserve']),
  difficulty:z.int().min(1).max(3),crisis:z.boolean(),requires:requires.optional()
})
export const schema=z.strictObject({
  $schema:z.string().optional(),version:z.int().positive(),legacyOrder:z.array(id).nonempty().optional(),
  templates:z.record(id,template),scenarios:z.array(scenario).nonempty()
})

export function validatePack(raw,registry,messages,maxRounds){
  const pack=schema.parse(raw)
  const fail=(where,why)=>{throw Error(where+': '+why)}
  const ids=new Set()
  for(const s of pack.scenarios){
    if(ids.has(s.id))fail(s.id,'duplicate scenario ID')
    ids.add(s.id)
    if(!Object.hasOwn(pack.templates,s.template))fail(s.id,'unknown template')
    const r=s.requires
    if(r && ((r.resource===undefined)!==(r.min===undefined) ||
        (r.resource!==undefined && !registry.resources.includes(r.resource))))fail(s.id,'invalid resource filter')
    if(r?.building && !registry.buildings?.includes(r.building))fail(s.id,'unknown building')
    if(r && !['early','middle','late'].includes(s.phase))fail(s.id,'conditional reserve or anchor')
  }
  if(pack.legacyOrder && (new Set(pack.legacyOrder).size!==pack.legacyOrder.length || pack.legacyOrder.some(key=>!ids.has(key))))
    fail('legacyOrder','unknown or repeated ID')
  for(const [name,t] of Object.entries(pack.templates)){
    const rule=registry.rules.indexOf(t.rule)
    if(rule<0)fail(name,'unknown rule')
    if(!registry.art.includes(t.illustration))fail(name,'unknown illustration')
    if(t.choices.map(c=>c.id).join('')!==(registry.choiceIds?.[t.rule]??'ABC'))fail(name,'invalid choice IDs')
    if(registry.deltas && pack.scenarios.some(s=>s.phase==='reserve' && s.template===name) &&
        !t.choices.some(c=>c.delta && Object.values(c.delta).every(v=>v>=0)))
      fail(name,'reserve requires a free choice')
    const field=registry.deltaRules?.includes(t.rule)??false
    const risky=t.choices.filter(c=>c.roll)
    if(risky.length!==1 || (!field && risky[0].id!==registry.risks[rule]))fail(name,'invalid risky choice')
    for(const c of t.choices){
      const at=name+'/'+c.id
      if(c.roll){
        if(c.effect || c.delta || (registry.chance!==!!c.chance))fail(at,'invalid roll fields')
        if(c.roll.flatMap(r=>r.faces).join(',')!=='1,2,3,4,5,6')fail(at,'die faces must cover 1–6 exactly once in order')
      }else if(!c.effect || c.chance)fail(at,'missing or invalid effect')
      for(const item of c.roll??[c]){
        const needsDelta=field || (registry.deltas && registry.joint[t.rule]!==c.id)
        const keys=Object.keys(item.delta??{})
        if(needsDelta!==!!keys.length || keys.some(k=>!registry.resources.includes(k)))fail(at,'invalid resource delta')
        if(needsDelta && c.roll && registry.resources.some(k=>(item.delta[k]??0)<(c.roll[0].delta[k]??0)))
          fail(at,'first outcome must cover the worst resource costs')
      }
    }
  }
  const rawText=JSON.stringify(pack)
  const tokens=[...rawText.matchAll(/@@(\w+)@@/g)]
  if(rawText.replace(/@@\w+@@/g,'').includes('@@'))fail('pack','invalid message token')
  for(const [,key] of tokens)if(!Object.hasOwn(messages.ru,key))fail(key,'unknown message')
  const params=s=>[...s.matchAll(/\{([a-zA-Z_]\w*)\}/g)].map(m=>m[1]).sort().join(',')
  for(const [lang,dict] of Object.entries(messages)){
    for(const key of Object.keys(dict))if(!Object.hasOwn(messages.ru,key))fail(lang+'/'+key,'unknown translation')
    for(const [key,text] of Object.entries(messages.ru)){
      const translation=dict[key]
      if(typeof translation!=='string'||!translation.trim()||/[<>&"]/.test(translation))
        fail(lang+'/'+key,'missing or unsafe translation')
      if(params(text)!==params(translation))fail(lang+'/'+key,'translation parameters differ')
    }
  }
  const deck=createDeck(pack,registry)
  for(const anchor of ['opening','penultimate','final']){
    const matches=deck.entries.filter(s=>s.phase===anchor)
    if(!matches.length || matches.some(s=>s.rule!==registry.anchors[anchor]))fail(anchor,'invalid anchor')
  }
  for(const s of deck.entries)if(!Object.hasOwn(registry.anchors,s.phase) && Object.values(registry.anchors).includes(s.rule))
    fail(s.id,'reserved rule outside its phase')
  // Conservative bound: even if every conditional scenario is excluded.
  const available=phase=>deck.entries.filter(s=>s.phase===phase&&!s.requires).length
  const phases=Array.from({length:maxRounds},(_,i)=>deck.phase(i,maxRounds))
  const deficit=['early','middle','late'].reduce((total,p)=>
    total+Math.max(0,phases.filter(x=>x===p).length-available(p)),0)
  if(available('reserve')<Math.max(1,deficit))fail('reserve','insufficient unconditional scenarios')
  return pack
}

export const jsonSchema=()=>z.toJSONSchema(schema,{target:'draft-2020-12'})
