'use strict'
const assert = require('assert')
const readErrorCode = (raw, allowCode) => {
  if (raw == null) return 0
  if (raw.errCode != null) return raw.errCode
  if (raw.errcode != null) return raw.errcode
  if (allowCode && raw.code != null) return raw.code
  return 0
}
assert.strictEqual(readErrorCode(null,true),0)
assert.strictEqual(readErrorCode({errCode:0,errcode:7,code:9},true),0)
assert.strictEqual(readErrorCode({errCode:null,errcode:7,code:9},true),7)
assert.strictEqual(readErrorCode({errcode:null,code:9},true),9)
assert.strictEqual(readErrorCode({code:9},false),0)
assert.strictEqual(readErrorCode({errCode:false,errcode:7},true),false)
const textOrEmpty = value => String(value == null ? '' : value)
assert.strictEqual(textOrEmpty(undefined),'')
assert.strictEqual(textOrEmpty(null),'')
assert.strictEqual(textOrEmpty(0),'0')
assert.strictEqual(textOrEmpty(false),'false')
assert.strictEqual(textOrEmpty(''),'')
assert.deepStrictEqual(Object.assign(false ? {extra:'x'} : {}, {value:0}),{value:0})
assert.deepStrictEqual(Object.assign(true ? {extra:'x'} : {}, {value:0}),{extra:'x',value:0})
console.log('PASS 13 runtime-independent semantic assertions')

assert.strictEqual(({a:0})?.a ?? 1, 0)
