import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,cpSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {catalog} from '../apps/web/lib/catalog.ts'
import {detect,locales} from '../packages/i18n/languages.ts'

test('browser locales, saved choice and fallback',()=>{
  assert.equal(detect('en',['es-MX']),'en')
  assert.equal(detect('invalid',['de','es-MX']),'es')
  assert.equal(detect(null,['fr']),'ru')
})
test('every language has the same interface keys',()=>{
  const keys=locales.map(l=>Object.keys(JSON.parse(readFileSync('packages/i18n/locales/'+l+'/common.json','utf8'))).sort())
  keys.forEach(k=>assert.deepEqual(k,keys[0]))
})
test('new manifest discovered without a page edit, incomplete translation rejected',t=>{
  const root=mkdtempSync(join(tmpdir(),'party-catalog-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const fixture=join(root,'games','demo')
  cpSync('games/mars',fixture,{recursive:true})
  const game=JSON.parse(readFileSync('games/mars/manifest.json','utf8'))
  writeFileSync(join(fixture,'manifest.json'),JSON.stringify({...game,id:'demo'}))
  assert.deepEqual(catalog(root).map(g=>g.id),['demo'])
  writeFileSync(join(fixture,'locales/es/catalog.json'),'{}')
  assert.throws(()=>catalog(root),/title/)
})

test('every game links back to the main menu from the header',()=>{
  for(const {id,entry} of catalog(process.cwd())){
    const html=readFileSync('games/'+id+'/'+entry,'utf8')
    const header=html.split('<header>')[1].split('</header>')[0]
    assert.ok(header.includes("location.assign('/')"),id)
    assert.match(header,/@@mainMenu@@/)
  }
})
