'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../miniprogram')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

function rule(source, selector) {
  const escaped = selector.replace(/[.]/g, '\\.')
  const match = source.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'))
  assert.ok(match, 'missing CSS rule: ' + selector)
  return match[1]
}

test('mine avatar stays directly tappable without a separate edit icon', () => {
  const markup = read('pages/mine/mine.wxml')
  const styles = read('pages/mine/mine.wxss')
  assert.match(markup, /<view[^>]*class="userinfo-avatar"[^>]*bindtap="openMineAvatarSettings"/)
  assert.doesNotMatch(markup, /mine-avatar-edit/)
  assert.doesNotMatch(styles, /mine-avatar-edit/)
})

test('avatar sheet covers the viewport above the custom tab bar', () => {
  const markup = read('pages/mine/mine.wxml')
  const styles = read('pages/mine/mine.wxss')
  const tabBarStyles = read('custom-tab-bar/index.wxss')

  assert.match(markup, /class="mine-avatar-mask"[^>]*bindtap="closeMineAvatarSheet"[^>]*catchtouchmove="keepMineAvatarSheet"/)
  assert.match(markup, /class="mine-avatar-sheet"[^>]*catchtap="keepMineAvatarSheet"/)
  assert.match(markup, /class="mine-avatar-cancel"[^>]*bindtap="closeMineAvatarSheet"[^>]*>取消/)

  const mask = rule(styles, '.mine-avatar-mask')
  for (const edge of ['top', 'right', 'bottom', 'left']) {
    assert.match(mask, new RegExp(edge + ':\\s*0'))
  }
  assert.doesNotMatch(mask, /\binset\s*:/, 'use explicit edges supported by the mini-program WXSS runtime')
  const maskZ = Number(mask.match(/z-index:\s*(\d+)/)?.[1])
  const tabBarZ = Number(rule(tabBarStyles, '.tabBar').match(/z-index:\s*(\d+)/)?.[1])
  assert.ok(Number.isFinite(maskZ) && Number.isFinite(tabBarZ) && maskZ > tabBarZ,
    'the sheet mask must stack above the custom tab bar')

  const sheet = rule(styles, '.mine-avatar-sheet')
  assert.match(sheet, /max-height:\s*calc\(100vh - 80rpx\)/)
  assert.match(sheet, /padding-bottom:\s*calc\(24rpx \+ env\(safe-area-inset-bottom\)\)/)
  assert.match(styles, /\.mine-avatar-cancel\s*\{[^}]*width:100%/)
})

test('30-day avatar cooldown remains enforced while tests can use an isolated fresh-account fixture', () => {
  const actions = read('components/chat-avatar/self-actions.wxml')
  assert.match(actions, /wx:if="\{\{canEdit && canChange && token\}\}"/)
  assert.ok(actions.includes('距离上次更换未满30天'), 'the existing cooldown explanation must remain visible')

  const canChoose = state => state.canEdit === true && state.canChange === true && !!state.choiceToken
  const freshSyntheticAccount = { canEdit: true, canChange: true, choiceToken: 'fixture-choice-1' }
  const coolingDownAccount = { canEdit: true, canChange: false, choiceToken: 'fixture-choice-2' }
  assert.equal(canChoose(freshSyntheticAccount), true)
  assert.equal(canChoose(coolingDownAccount), false)
  assert.equal(canChoose({ ...freshSyntheticAccount, choiceToken: '' }), false)
})

test('mine avatar WXML and the shared action template compile', () => {
  const compiler = require('miniprogram-compiler')
  const result = compiler.wxmlToJs(root, {
    maxBuffer: 32 * 1024 * 1024,
    wxmlList: ['pages/mine/mine.wxml', 'components/chat-avatar/self-actions.wxml'],
  })
  assert.equal(typeof result, 'string')
  assert.ok(result.trim().length > 0)
})

test('mine avatar WXSS and its shared action styles compile', () => {
  const compiler = require('miniprogram-compiler')
  const result = compiler.wxssToJs(root, {
    maxBuffer: 32 * 1024 * 1024,
    wxssList: ['pages/mine/mine.wxss', 'components/chat-avatar/self-actions.wxss'],
  })
  assert.equal(typeof result, 'string')
  assert.ok(result.trim().length > 0)
})

test('avatar sheet explicitly hides the custom tab bar and restores it on close and identity reset', () => {
  const vm = require('node:vm')
  const source = read('pages/mine/mine.js')
  const extract = (a,b) => {
    const start=source.indexOf(a),end=source.indexOf(b,start)
    assert.ok(start>=0 && end>start)
    return source.slice(start,end)
  }
  const methods=vm.runInNewContext('({'+extract('  resetMineAvatar() {','  mineAvatarCurrent(')+extract('  syncMineAvatarTabBar(hidden) {','  keepMineAvatarSheet()')+'})',{
    AvatarEditor:{rotate(page){page._avatarChoice=null}},
    ChatIdentity:{avatars:{user:'default'}}
  })
  const bar={data:{avatarSheetHidden:false,showPublishMenu:true},setData(patch){Object.assign(this.data,patch)}}
  const page={...methods,data:{loginState:'ready',avatarBusy:false,avatarSheet:false},getTabBar:()=>bar,
    setData(patch){Object.assign(this.data,patch)},refreshMineAvatar(){},goAuth(){throw Error('unexpected login')}}
  page.openMineAvatarSettings()
  assert.equal(page.data.avatarSheet,true)
  assert.equal(bar.data.avatarSheetHidden,true)
  assert.equal(bar.data.showPublishMenu,false)
  page.data.avatarBusy=true
  page.closeMineAvatarSheet()
  assert.equal(bar.data.avatarSheetHidden,true)
  page.data.avatarBusy=false
  page.closeMineAvatarSheet()
  assert.equal(page.data.avatarSheet,false)
  assert.equal(bar.data.avatarSheetHidden,false)
  page.openMineAvatarSettings()
  page.resetMineAvatar()
  assert.equal(page.data.avatarSheet,false)
  assert.equal(bar.data.avatarSheetHidden,false)
  assert.equal(page.data.avatarBusy,false)
})

test('native picker return and other tab pages restore their own tab bar state', () => {
  const vm=require('node:vm')
  const source=read('custom-tab-bar/index.js')
  const start=source.indexOf('  pageLifetimes: {'),end=source.indexOf('  methods: {',start)
  assert.ok(start>=0&&end>start)
  let current={route:'pages/mine/mine',data:{avatarSheet:true}}
  const lifecycle=vm.runInNewContext('({'+source.slice(start,end)+'}).pageLifetimes',{
    getCurrentPages:()=>[current],NotificationState:{refresh:()=>Promise.resolve()},console
  })
  const bar={data:{list:[],selected:4},setData(patch){Object.assign(this.data,patch)}}
  lifecycle.hide.call(bar)
  lifecycle.show.call(bar)
  assert.equal(bar.data.avatarSheetHidden,true)
  current={route:'pages/orderHall/orderHall',data:{}}
  lifecycle.show.call(bar)
  assert.equal(bar.data.avatarSheetHidden,false)
  current={route:'pages/mine/mine',data:{avatarSheet:false}}
  lifecycle.show.call(bar)
  assert.equal(bar.data.avatarSheetHidden,false)
  const markup=read('custom-tab-bar/index.wxml')
  assert.ok(markup.includes('wx:if="{{!avatarSheetHidden}}" class="tabBar"'))
  assert.ok(markup.includes('wx:if="{{!avatarSheetHidden && showPublishMenu}}"'))
})
