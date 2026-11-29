'use strict'
// Conservative syntax floors derived from cloudbaserc.json, not the frontend Node version.
// Run only in authorized isolation. --native checks actual Node parser for one configured runtime.
const fs = require('fs')
const path = require('path')
const cp = require('child_process')
const assert = require('assert')
const floors = { 'Nodejs8.9': 2017, 'Nodejs10.15': 2018, 'Nodejs16.13': 2021 }
function walk(dir) {
  return fs.readdirSync(dir).sort().reduce((out, name) => {
    if (name === 'node_modules' || name === '.git') return out
    const file = path.join(dir, name)
    const stat = fs.lstatSync(file)
    if (stat.isSymbolicLink()) throw Error('Unexpected symlink: ' + file)
    if (stat.isDirectory()) return out.concat(walk(file))
    if (/\.(js|cjs|mjs)$/.test(name)) out.push(file)
    return out
  }, [])
}
function parse(source, runtime) {
  if (!Object.prototype.hasOwnProperty.call(floors, runtime)) throw Error('Unknown runtime: ' + runtime)
  require('acorn').parse(source, { ecmaVersion: floors[runtime], sourceType: 'script', allowHashBang: true })
}
if (process.argv[2] === '--self-test') {
  assert.doesNotThrow(() => parse('async function f(x){return x == null ? 0 : x.code}', 'Nodejs8.9'))
  for (const source of ['const x = a?.b', 'const x = a ?? 0', 'const x = {...a}', 'try {} catch {}', 'const x = 1_000']) {
    assert.throws(() => parse(source, 'Nodejs8.9'))
  }
  assert.throws(() => parse('const x = a?.b', 'Nodejs10.15'))
  assert.doesNotThrow(() => parse('const x = a?.b ?? 0', 'Nodejs16.13'))
  assert.throws(() => parse('const x = 1', 'Nodejs99'))
  console.log('PASS cloud function runtime syntax gate self-test')
} else {
  const root = path.resolve(process.env.CLOUD_RUNTIME_CHECK_ROOT || path.join(__dirname, '..'))
  const config = JSON.parse(fs.readFileSync(path.join(root, 'cloudbaserc.json'), 'utf8'))
  const functionsRoot = path.resolve(root, config.functionRoot)
  const native = process.argv[2] === '--native'
  const only = native ? process.argv[3] : ''
  if (native && (!floors[only] || !process.versions.node.startsWith(only.slice(6) + '.'))) throw Error('Use actual ' + only + ' runtime; current ' + process.version)
  if (!native && process.argv.length > 2) throw Error('Unknown arguments')
  let count = 0, errors = 0
  const seen = new Set()
  for (const fn of config.functions) {
    if (!Object.prototype.hasOwnProperty.call(floors, fn.runtime)) throw Error('Unsupported runtime for ' + fn.name + ': ' + fn.runtime)
    const dir = path.resolve(functionsRoot, fn.dir || fn.name)
    if (path.dirname(dir) !== functionsRoot || seen.has(dir)) throw Error('Invalid or duplicate function root: ' + dir)
    seen.add(dir)
    if (native && only !== fn.runtime) continue
    const files = walk(dir)
    if (!files.length) throw Error('No source files: ' + fn.name)
    for (const file of files) {
      count++
      try {
        if (native) cp.execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
        else parse(fs.readFileSync(file, 'utf8'), fn.runtime)
      } catch (error) {
        errors++
        console.error(path.relative(root, file) + ' [' + fn.runtime + ']: ' + String(error.stderr || error.message))
      }
    }
  }
  for (const name of fs.readdirSync(functionsRoot)) {
    const dir = path.join(functionsRoot, name)
    if (fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, 'index.js')) && !seen.has(dir)) throw Error('Unconfigured cloud function: ' + name)
  }
  if (!count || errors) process.exit(1)
  console.log('PASS ' + count + ' cloud function JS files (' + (native ? 'native ' + process.version : 'configured conservative syntax floors') + ')')
}
