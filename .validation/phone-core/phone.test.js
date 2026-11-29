const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const owner='fixture-owner', absent=Symbol('absent')
function fixture(rows, hook){
 let writes=0
 const db={command:{exists:()=>absent},collection(name){
  assert.equal(name,'user')
  return {where(q){return {limit(){return this},get:async()=>({data:rows.map(r=>({...r}))}),update:async({data})=>{
   if(hook)await hook()
   const r=rows.find(r=>Object.keys(q).every(k=>q[k]===absent?r[k]===undefined:r[k]===q[k]))
   if(!r)return {stats:{updated:0}}
   Object.assign(r,data);writes++;return {stats:{updated:1}}
  }}},add:async({data})=>{if(rows.some(r=>r._id===data._id))throw Error('duplicate');rows.push({...data});writes++}}
 }}
 const ctx={db,Date};vm.runInNewContext(fs.readFileSync(__dirname+'/phone-core.js','utf8'),ctx)
 return {ctx,rows,writes:()=>writes}
}
test('normalize mainland mobile; never promote history or foreign identity',async()=>{
 const f=fixture([{_id:'history',openid:owner,lastmobile:'13800000001'},{_id:'foreign',openid:'other',mobile:'13900000002'}])
 assert.equal(f.ctx.normalizeMobile('+86 13800000001'),'13800000001')
 assert.equal(f.ctx.normalizeMobile('12345'),'')
 assert.equal((await f.ctx.findUserByOpenid(owner)).mobile,'')
})
test('newest authorized current number selected across legacy timestamp units',async()=>{
 const f=fixture([{_id:'u_'+owner,openid:owner,mobile:'13800000001',mobileUpdatedAt:1700000000000},{_id:'newer',openid:owner,mobile:13900000002,mobileUpdatedAt:1700000001},{_id:'history',openid:owner,lastmobile:'13600000004',mobileUpdatedAt:1900000000000}])
 assert.equal((await f.ctx.findUserByOpenid(owner)).mobile,'13900000002')
})
test('first authorization, same number and subsequent change preserve only previous number',async()=>{
 const f=fixture([])
 let r=await f.ctx.commitAuthorizedPhone(owner,'fixture-app','13800000001',1800000000000,'fixture-first')
 assert.equal(r.mobile,'13800000001')
 assert.equal(r.lastmobile,undefined)
 r=await f.ctx.commitAuthorizedPhone(owner,'fixture-app','13900000002',1800000000001,'fixture-second')
 assert.equal(r.lastmobile,'13800000001')
 r=await f.ctx.commitAuthorizedPhone(owner,'fixture-app','13900000002',1800000000002,'fixture-third')
 assert.equal(r.lastmobile,'13800000001');assert.equal(r.mobileAuthorizationId,'fixture-third')
})
test('late or equal-time request cannot overwrite or claim newer authorization',async()=>{
 const f=fixture([{_id:'u_'+owner,openid:owner,mobile:'13900000002',mobileUpdatedAt:1800000000002,mobileAuthorizationId:'fixture-new'}])
 await assert.rejects(f.ctx.commitAuthorizedPhone(owner,'fixture-app','13800000001',1800000000001,'fixture-old'),{code:'PHONE_AUTH_SUPERSEDED'})
 await assert.rejects(f.ctx.commitAuthorizedPhone(owner,'fixture-app','13600000004',1800000000002,'fixture-tie'),{code:'PHONE_AUTH_SUPERSEDED'})
 assert.equal(f.rows[0].mobile,'13900000002');assert.equal(f.writes(),0)
})
test('concurrent first insert retains one document and latest authorization',async()=>{
 const f=fixture([])
 const a=f.ctx.commitAuthorizedPhone(owner,'fixture-app','13800000001',1800000000001,'fixture-old')
 const b=f.ctx.commitAuthorizedPhone(owner,'fixture-app','13900000002',1800000000002,'fixture-new')
 const results=await Promise.allSettled([a,b])
 assert.equal(results[1].status,'fulfilled');assert.equal(f.rows.length,1);assert.equal(f.rows[0].mobile,'13900000002')
})
test('conditional write detects a concurrent newer update',async()=>{
 let release,first=true
 const f=fixture([{_id:'u_'+owner,openid:owner,mobile:'13800000001',mobileUpdatedAt:1800000000000}],()=>{if(first){first=false;return new Promise(r=>release=r)}})
 const old=f.ctx.commitAuthorizedPhone(owner,'fixture-app','13600000004',1800000000001,'fixture-old')
 while(!release)await Promise.resolve()
 await f.ctx.commitAuthorizedPhone(owner,'fixture-app','13900000002',1800000000002,'fixture-new')
 release()
 await assert.rejects(old,{code:'PHONE_AUTH_SUPERSEDED'})
 assert.equal(f.rows[0].mobile,'13900000002');assert.equal(f.rows[0].lastmobile,'13800000001')
})
