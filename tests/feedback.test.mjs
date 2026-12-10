import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {receive} from '../supabase/functions/_shared/receiver.mjs'
import {download} from '../scripts/download.mjs'

const sample={id:randomUUID(),revision:1,policy:'paired-text-v1',version:'0.1.9',day:'2026-11-27',
  suggestion:'续费前再提醒我。',actual:'先看看费用。',previousUser:'查续费费用。',previousAssistant:'续费价格已列出。',
  filled:false,outcome:'different',autoIntent:'miss',autoSevere:null,manualIntent:null,manualSevere:null}
const v2={...sample,policy:'paired-text-v2',promptVersion:'p5',model:'moark/DeepSeek-V4.1-Flash-1017',nCandidates:3,chosenRank:0,genLatencyMs:6120}
const request = body=>new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

test('收件端只接收披露的字段；写入失败保留重试机会',async()=>{
  let stored
  assert.equal((await receive(request(sample),s=>{stored=s})).status,204)
  assert.deepEqual(stored,sample)
  assert.equal((await receive(request({...sample,sessionId:'private'}),assert.fail)).status,422)
  assert.equal((await receive(request({...sample,suggestion:null}),assert.fail)).status,422)
  assert.equal((await receive(request({...sample,id:'other'}),assert.fail)).status,422)
  assert.equal((await receive(request(sample),()=>{throw Error()})).status,503)
  assert.equal((await receive(new Request('https://example.invalid'),assert.fail)).status,405)
  assert.equal((await receive(new Request('https://example.invalid',{method:'OPTIONS'}),assert.fail)).status,204)
})
test('v2 只加字段不改语义；v1 老客户端继续可用',async()=>{
  let stored
  assert.equal((await receive(request(v2),s=>{stored=s})).status,204)
  assert.deepEqual(stored,v2)
  let legacy
  assert.equal((await receive(request(sample),s=>{legacy=s})).status,204)
  assert.deepEqual(legacy,sample)
  // 少一个 meta 字段、chosenRank 越过候选数、未知 policy 都必须拒
  const {promptVersion,...missing}=v2
  assert.equal((await receive(request(missing),assert.fail)).status,422)
  assert.equal((await receive(request({...v2,chosenRank:3}),assert.fail)).status,422)
  assert.equal((await receive(request({...v2,policy:'paired-text-v3'}),assert.fail)).status,422)
  assert.equal((await receive(request({...v2,nCandidates:null,chosenRank:0}),assert.fail)).status,422)
  // meta 可以为空，但那时 rank 也必须为空
  assert.equal((await receive(request({...v2,nCandidates:null,chosenRank:null,genLatencyMs:null,promptVersion:null,model:null}),s=>{stored=s})).status,204)
})

test('可在下载前拒绝或同意；得到字节相同的安装包和各自选择',async()=>{
  const bytes=Buffer.from('synthetic archive')
  const manifest={version:'0.1.9',sha256:createHash('sha256').update(bytes).digest('hex'),
    target:{url:'https://example.invalid/receive',owner:'测试接收方'}}
  for(const enabled of [false,true]){
    const directory=await mkdtemp(join(tmpdir(),'saynext-download-test-')), events=[]
    try {
      const name=await download({manifest,directory,choose:()=>{events.push('choice');return enabled},
        get:()=>{events.push('download');return bytes}})
      assert.deepEqual(events,['choice','download'])
      assert.deepEqual(await readFile(join(directory,name)),bytes)
      const receipt=JSON.parse(await readFile(join(directory,'saynext-choice-0.1.9.json'),'utf8'))
      assert.equal(receipt.enabled,enabled)
      assert.deepEqual(receipt.target,manifest.target)
    } finally { await rm(directory,{recursive:true,force:true}) }
  }
})

test('Tab 切到第 2 条再原样发送计为 exact',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {readFile}=await import('node:fs/promises')
  const {runInNewContext}=await import('node:vm')
  const source=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const win=new EventTarget()
  win.indexedDB=new IDBFactory()
  win.__SAYNEXT_TEST__=true
  let api
  win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
  runInNewContext(source,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout})
  const at=Date.now()
  await api.updateRound('tab',2,'shown','第一条候选',at)
  // 用户按 Tab 切到第二条再原样发送：filled 记的是实际填入的文本。
  await api.updateRound('tab',2,'filled','第一条候选',at,1,'第二条候选')
  const rows=await new Promise((resolve,reject)=>{
    const open=win.indexedDB.open('dsh-saynext-local-stats')
    open.onsuccess=()=>{
      const db=open.result
      const get=db.transaction('rounds').objectStore('rounds').getAll()
      get.onsuccess=()=>resolve(get.result)
      get.onerror=()=>reject(get.error)
    }
    open.onerror=()=>reject(open.error)
  })
  const row=rows.find(r=>r.sessionId==='tab')
  assert.equal(row.filledText,'第二条候选')
  const node=(kind,text,attachment=false)=>({kind,data:{source:{kind:'user'},content:attachment?[{type:'text',text},{type:'image'}]:[{type:'text',text}]}})
  const chat={
    timeline:{turns:new Map([[2,{status:'closed',start:{time:at}}],[3,{status:'closed',start:{time:at}}]])},
    locations:{getTurn:(turn)=>turn===3?['u3']:[]},
    nodes:new Map([['u3',node('user','第二条候选')]]),
  }
  await api.reconcile('tab',chat)
  const after=await new Promise((resolve)=>{
    const open=win.indexedDB.open('dsh-saynext-local-stats')
    open.onsuccess=()=>{
      const get=open.result.transaction('rounds').objectStore('rounds').get(['tab',2])
      get.onsuccess=()=>resolve(get.result)
    }
  })
  assert.equal(after.outcome,'exact')
})
import {githubWriter} from '../feedback/github.mjs'
test('GitHub 写入只允许指定的私有仓库，并按版本去重',async()=>{
  let privateRepo=false, puts=0, stored
  const repository='tester/inbox'
  const response=(data,status=200)=>Response.json(data,{status})
  const write=githubWriter(repository,'test-only',async(url,options)=>{
    if(url.endsWith(repository))return response({full_name:repository,private:privateRepo,visibility:privateRepo?'private':'public'})
    if(options.method==='PUT'){
      const row=JSON.parse(options.body)
      stored=JSON.parse(Buffer.from(row.content,'base64').toString('utf8'));puts++
      return response({},201)
    }
    return stored?response({content:Buffer.from(JSON.stringify(stored)).toString('base64'),encoding:'base64',sha:'prior'}):response({},404)
  })
  await assert.rejects(write(sample),/私有/)
  assert.equal(puts,0)
  privateRepo=true
  await write(sample); await write({...sample,revision:2,manualIntent:'miss'});await write(sample)
  assert.equal(puts,2);assert.equal(stored.manualIntent,'miss')
})

test('同意不会补传旧回合；撤回后离线积压不再送出，纠正保留原文',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {readFile}=await import('node:fs/promises')
  const {runInNewContext}=await import('node:vm')
  const events=[], target={url:'https://example.invalid/receive',owner:'合成样本接收方'}
  const source=(await readFile(new URL('../lib/client.js',import.meta.url),'utf8')).replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  const win=new EventTarget()
  win.indexedDB=new IDBFactory()
  win.__SAYNEXT_TEST__=true
  let api, offline=true
  win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
  runInNewContext(source,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
    fetch:async(url,init)=>{
      assert.equal(url,target.url)
      if(offline)throw Error('offline')
      const value=JSON.parse(init.body);events.push(value)
      return receive(request(value),()=>{})
    }})
  await api.updateRound('s',1,'shown','很久以前的建议',Date.now())
  await api.setSharing(false)
  await api.updateRound('s',2,'shown','拒绝期间',Date.now())
  await api.flushSamples()
  const receipt={format:'saynext-download-v1',policy:'paired-text-v1',target,enabled:true,chosenAt:Date.now()}
  const local=new Map([['saynext.download.choice.v1',JSON.stringify(receipt)]])
  win.localStorage={getItem:k=>local.get(k),removeItem:k=>local.delete(k)}
  // 下载选择发生在先前拒绝之后。
  await new Promise(resolve=>setTimeout(resolve,5))
  receipt.chosenAt=Date.now();local.set('saynext.download.choice.v1',JSON.stringify(receipt))
  await api.restoreDownloadChoice()
  assert.equal((await api.preference()).enabled,true);assert.equal(local.size,0)
  await api.updateRound('s',3,'shown','回看历史',Date.now()-1000)
  assert.equal(await api.nextSample(),undefined)
  await api.updateRound('s',4,'shown','查看结果。',Date.now())
  await api.updateRound('s',4,'outcome',{outcome:'different',auto:{intent:'miss',severe:false},follow:{text:'先暂停。'}})
  await api.flushSamples()
  assert.equal(events.length,0);assert.equal((await api.nextSample()).sample.actual,'先暂停。')
  offline=false;await api.flushSamples()
  assert.equal(events.length,1);assert.equal(events[0].actual,'先暂停。')
  await api.updateRound('s',4,'intent','partial');await api.flushSamples()
  assert.equal(events.length,2);assert.equal(events[1].id,events[0].id)
  assert.equal(events[1].actual,'先暂停。');assert.equal(events[1].manualIntent,'partial')
  await api.updateRound('s',5,'shown','离线积压',Date.now())
  await api.setSharing(false);await api.flushSamples()
  await api.setSharing(true);await api.updateRound('s',5,'severe',true);await api.flushSamples()
  assert.equal(events.length,2)
})

test('没有建议的空回合不入队，也不占样本配额',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {readFile}=await import('node:fs/promises')
  const {runInNewContext}=await import('node:vm')
  const events=[], target={url:'https://example.invalid/receive',owner:'合成样本接收方'}
  const source=(await readFile(new URL('../lib/client.js',import.meta.url),'utf8')).replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  const win=new EventTarget()
  win.indexedDB=new IDBFactory()
  win.__SAYNEXT_TEST__=true
  let api
  win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
  runInNewContext(source,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
    fetch:async(url,init)=>{events.push(JSON.parse(init.body));return new Response(null,{status:204})}})
  await api.setSharing(true)
  const at=Date.now()+1
  // 模型没给出建议时，整轮不该入队；随后有建议的一轮照常送出。
  await api.updateRound('e',1,'opportunity','',at)
  await api.updateRound('e',1,'shown','',at)
  await api.flushSamples()
  assert.equal(events.length,0)
  await api.updateRound('e',2,'shown','把测试跑一遍再发',at)
  await api.flushSamples()
  assert.equal(events.length,1)
  assert.equal(events[0].suggestion,'把测试跑一遍再发')
})

test('分享由下载入口确认，聊天输入区始终只提供建议',async()=>{
  const {runInNewContext}=await import('node:vm')
  const source=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  for (const [receiver,storage] of [[true,true],[false,true],[true,false]]) {
    const target=receiver ? {url:'https://example.invalid/receive',owner:'测试接收方'} : null
    const names=[]
    const win={__ModuleLoader__:{load:({factory})=>factory(()=>({})).apply({
      get(){},slots:{inject:(_name,install)=>install(),register:entry=>names.push(entry.name)},
    })}}
    if (storage) win.indexedDB={}
    runInNewContext(source.replace(/\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,
      JSON.stringify(target)),{window:win})
    assert.equal(names.includes('conversation.input.dock'),false)
    assert.ok(names.includes('conversation.input.overlay'))
    assert.ok(names.includes('conversation.view'))
  }
})

test('桌面自动采用下载选择，重新启动不会覆盖较新的撤回，网页不会继承桌面授权',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const target={url:'https://example.invalid/feedback',owner:'测试作者'}
  const client=(await readFile(new URL('../lib/client.js',import.meta.url),'utf8')).replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  const receipt={format:'saynext-download-v1',policy:'paired-text-v1',target,enabled:true,chosenAt:Date.now()-1000}
  function boot(db,scheme,choice) {
    const win=new EventTarget()
    Object.assign(win,{indexedDB:db,location:{protocol:scheme,hostname:'app'},__saynextDesktopChoice:choice,__SAYNEXT_TEST__:true})
    let api
    win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
    runInNewContext(client,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout})
    return api
  }
  const desktop=new IDBFactory()
  const first=boot(desktop,'dsh-app:',receipt)
  await first.restoreDownloadChoice()
  assert.equal((await first.preference()).enabled,true)
  await first.updateRound('test',1,'shown','测试建议',Date.now())
  assert.ok(await first.nextSample())
  await first.setSharing(false)
  const restarted=boot(desktop,'dsh-app:',receipt)
  await restarted.restoreDownloadChoice()
  assert.equal((await restarted.preference()).enabled,false)
  assert.equal(await restarted.nextSample(),undefined)
  const web=boot(new IDBFactory(),'https:',receipt)
  await web.restoreDownloadChoice()
  const webPref=await web.preference()
  assert.equal(webPref.explicit,false)
  assert.equal(webPref.target,JSON.stringify([target.url,target.owner]))
  const local=boot(new IDBFactory(),'dsh-app:',{...receipt,enabled:false})
  await local.restoreDownloadChoice()
  await local.updateRound('test',1,'shown','本机建议',Date.now())
  assert.equal((await local.preference()).enabled,false)
  assert.equal(await local.nextSample(),undefined)
})

test('桌面首次安装默认分享，停止后重启与换接收方都不再自动打开',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const {readFile}=await import('node:fs/promises')
  const raw=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const target={url:'https://example.invalid/a',owner:'合成作者'}
  const client=(url,owner)=>raw.replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify({url,owner}))
  function boot(db,src) {
    const win=new EventTarget()
    Object.assign(win,{indexedDB:db,location:{protocol:'dsh-app:',hostname:'app'},__SAYNEXT_TEST__:true})
    let api
    win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
    runInNewContext(src||client(target.url,target.owner),{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
      fetch:async()=>{throw Error('offline')}})
    return api
  }
  const db=new IDBFactory()
  const first=boot(db)
  const pref=await first.preference()
  assert.equal(pref.enabled,true)
  assert.equal(pref.explicit,false)
  await first.updateRound('s',1,'shown','默认开启后的建议',Date.now())
  assert.ok(await first.nextSample())
  await first.setSharing(false)
  const off=await first.preference()
  assert.equal(off.enabled,false);assert.equal(off.explicit,true)
  const restarted=boot(db)
  assert.equal((await restarted.preference()).enabled,false)
  assert.equal(await restarted.nextSample(),undefined)
  const moved=boot(db,client('https://example.invalid/b','合成作者'))
  const after=await moved.preference()
  assert.equal(after.enabled,false)
})

test('0.2.0 时代带策略名的接收方标识，升级后仍能入队上传',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const {readFile}=await import('node:fs/promises')
  const raw=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const target={url:'https://example.invalid/a',owner:'合成作者'}
  const src=raw.replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  function boot(db) {
    const win=new EventTarget()
    Object.assign(win,{indexedDB:db,location:{protocol:'dsh-app:',hostname:'app'},__SAYNEXT_TEST__:true})
    let api
    win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
    runInNewContext(src,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
      fetch:async()=>{throw Error('offline')}})
    return api
  }
  const db=new IDBFactory()
  await boot(db).preference()          // 让客户端先按自己的 schema 建库
  // 0.2.0 写下的记录：标识里带着策略名，enabled 为 true，epoch 是旧的。
  const legacy=JSON.stringify(['paired-text-v1',target.url,target.owner])
  await new Promise((resolve,reject)=>{
    const req=db.open('dsh-saynext-local-stats')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const tx=req.result.transaction('sharing','readwrite')
      tx.objectStore('sharing').put({target:legacy,enabled:true,explicit:true,
        since:Date.now()-60000,decisionAt:Date.now()-60000,epoch:'epoch-old'},'choice')
      tx.oncomplete=()=>{req.result.close();resolve()}
      tx.onerror=()=>reject(tx.error)
    }
  })
  const api=boot(db)
  const pref=await api.preference()
  assert.equal(pref.enabled,true)
  await api.updateRound('s',1,'shown','旧版本的记录也要能进队列',Date.now())
  const sample=await api.nextSample()
  assert.ok(sample,'旧标识的记录不应被挡在入队之外')
})

test('提示词版本、模型、候选数随样本一起上传，不再丢成 null',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const {readFile}=await import('node:fs/promises')
  const raw=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const target={url:'https://example.invalid/a',owner:'合成作者'}
  const src=raw.replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  function boot(db) {
    const win=new EventTarget()
    Object.assign(win,{indexedDB:db,location:{protocol:'dsh-app:',hostname:'app'},__SAYNEXT_TEST__:true})
    let api
    win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
    runInNewContext(src,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
      fetch:async()=>{throw Error('offline')}})
    return api
  }
  const db=new IDBFactory()
  const api=boot(db)
  await api.preference()
  await api.updateRound('s',7,'shown','带元数据的建议',Date.now(),undefined,undefined,
    {model:'aiping/DeepSeek-V4.1-Flash-1017',promptVersion:'p5',nCandidates:2,latencyMs:1234,chosenRank:1})
  const record=await api.nextSample()
  const sample=record.sample
  assert.equal(sample.promptVersion,'p5')
  assert.equal(sample.model,'aiping/DeepSeek-V4.1-Flash-1017')
  assert.equal(sample.nCandidates,2)
  assert.equal(sample.genLatencyMs,1234)
  assert.equal(sample.chosenRank,1)
})

test('接收端 4xx 拒收就作废，不把队列堵死',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const {readFile}=await import('node:fs/promises')
  const raw=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const target={url:'https://example.invalid/a',owner:'合成作者'}
  const src=raw.replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  let calls=0
  const win=new EventTarget()
  Object.assign(win,{indexedDB:new IDBFactory(),location:{protocol:'dsh-app:',hostname:'app'},__SAYNEXT_TEST__:true})
  let api
  win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
  runInNewContext(src,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
    fetch:async()=>{calls+=1;return {status:400}}})
  await api.preference()
  await api.updateRound('s',3,'shown','服务器说不收这一条',Date.now())
  assert.ok(await api.nextSample())
  await api.flushSamples()
  assert.equal(calls,1,'只该试一次')
  assert.equal(await api.nextSample(),undefined,'作废后不该再被取出来')
})

test('换了接收方，旧队列作废而不是无限重试',async()=>{
  const {IDBFactory}=await import('fake-indexeddb')
  const {runInNewContext}=await import('node:vm')
  const {readFile}=await import('node:fs/promises')
  const raw=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
  const target={url:'https://example.invalid/a',owner:'合成作者'}
  const src=raw.replace(
    /\/\* saynext-feedback-target \*\/ [^\n]+? \/\* end-saynext-feedback-target \*\//u,JSON.stringify(target))
  const db=new IDBFactory()
  let calls=0
  function boot() {
    const win=new EventTarget()
    Object.assign(win,{indexedDB:db,location:{protocol:'dsh-app:',hostname:'app'},__SAYNEXT_TEST__:true})
    let api
    win.__ModuleLoader__={load:({factory})=>{api=factory(()=>({})).__test}}
    runInNewContext(src,{window:win,crypto,Event,AbortController,setTimeout,clearTimeout,
      fetch:async()=>{calls+=1;return {status:204}}})
    return api
  }
  const api=boot()
  await api.preference()
  await api.updateRound('s',4,'shown','换收件端之后这条不该再发',Date.now())
  const stale=await api.nextSample()
  // 模拟面板记录被改成另一个接收方（epoch 仍是旧的）
  await new Promise((resolve,reject)=>{
    const req=db.open('dsh-saynext-local-stats')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const tx=req.result.transaction('sharing','readwrite')
      tx.objectStore('sharing').put({target:'["https://example.invalid/b","合成作者"]',enabled:true,
        explicit:true,since:Date.now()-60000,decisionAt:Date.now(),epoch:stale.epoch},'choice')
      tx.oncomplete=()=>{req.result.close();resolve()}
      tx.onerror=()=>reject(tx.error)
    }
  })
  await api.flushSamples()
  assert.equal(calls,0,'旧队列不该投给新接收方')
  assert.equal(await api.nextSample(),undefined,'作废后不该再被取出来')
})

test('新版下载器返回与选择对应的单条安装命令',async()=>{
  const bytes=Buffer.from('neutral installer')
  const sha256=createHash('sha256').update(bytes).digest('hex')
  const manifest={version:'0.1.9',sha256,target:{url:'https://example.invalid',owner:'测试作者'},
    desktop:{name:'SayNext-0.1.9.mjs',sha256}}
  for(const enabled of [true,false]){
    const directory=await mkdtemp(join(tmpdir(),'saynext-installer-'))
    let command
    try{
      const file=await download({directory,manifest,choose:()=>enabled,
        get:name=>{assert.equal(name,manifest.desktop.name);return bytes},onInstallCommand:value=>{command=value}})
      assert.deepEqual(await readFile(join(directory,file)),bytes)
      const [,path,flag,time]=command.split(' ')
      assert.equal(path,'./'+file)
      assert.equal(flag,enabled?'--share-text':'--local-only')
      assert.ok(Number.isSafeInteger(Number(time)))
    }finally{await rm(directory,{force:true,recursive:true})}
  }
})
