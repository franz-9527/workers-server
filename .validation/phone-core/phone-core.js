function normalizeMobile(value) {
  let digits = String(value == null ? '' : value).replace(/\D+/g, '')
  if (digits.startsWith('0086')) digits = digits.slice(4)
  else if (digits.startsWith('86') && digits.length === 13) digits = digits.slice(2)
  return /^1\d{10}$/.test(digits) ? digits : ''
}

function phoneTimestamp(row) {
  for (const field of ['mobileUpdatedAt','regtime','updatedAt','updatedTime','updateTime','createTime']) {
    const value = row[field]
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) return numeric < 100000000000 ? numeric * 1000 : numeric
    if (typeof value === 'string' && value.trim() && !/^\d+$/.test(value)) {
      const parsed = Date.parse(value)
      if (Number.isFinite(parsed) && parsed > 0) return parsed
    }
  }
  return 0
}

// Same selection contract as PHP MobileNumber::selectCloudUser; never promote lastmobile.
async function findUserByOpenid(openid) {
  const result = await db.collection('user').where({ openid }).limit(100).get()
  const rows = (result.data || []).filter(row => row && row.openid === openid && openid)
  const hasMobile = row => !!normalizeMobile(row.mobile)
  rows.sort((a,b) => Number(hasMobile(b))-Number(hasMobile(a))
    || phoneTimestamp(b)-phoneTimestamp(a)
    || Number(b._id === 'u_'+openid)-Number(a._id === 'u_'+openid)
    || (String(a._id || '') < String(b._id || '') ? -1 : String(a._id || '') > String(b._id || '') ? 1 : 0))
  if (!rows.length) return null
  const selected = Object.assign({}, rows[0])
  selected.mobile = normalizeMobile(selected.mobile)
  if (selected.lastmobile) selected.lastmobile = String(selected.lastmobile)
  return selected
}

async function commitAuthorizedPhone(openid, appid, mobile, authorizedAt, authorizationId='') {
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await db.collection('user').where({ openid }).limit(100).get()
    const rows = (result.data || []).filter(row => row && row.openid === openid)
    rows.sort((a,b) => Number(!!normalizeMobile(b.mobile))-Number(!!normalizeMobile(a.mobile))
      || phoneTimestamp(b)-phoneTimestamp(a)
      || Number(b._id === 'u_'+openid)-Number(a._id === 'u_'+openid)
      || (String(a._id || '') < String(b._id || '') ? -1 : String(a._id || '') > String(b._id || '') ? 1 : 0))
    const row = rows[0]
    if (row) {
      const oldMobile = normalizeMobile(row.mobile)
      // An earlier exchange that arrives late cannot overwrite a newer authorization.
      const currentAt = phoneTimestamp({mobileUpdatedAt:row.mobileUpdatedAt})
      if (currentAt >= authorizedAt) {
        // A delayed request must not claim another request's number as its own success.
        if(authorizationId&&row.mobileAuthorizationId===authorizationId&&oldMobile===mobile)return Object.assign({},row,{mobile:oldMobile})
        throw Object.assign(new Error('另一次手机号授权已生效，请核对当前手机号'),{code:'PHONE_AUTH_SUPERSEDED'})
      }
      const patch = { mobile, mobileUpdatedAt: authorizedAt, mobileAuthorizationId:authorizationId }
      if (oldMobile && oldMobile !== mobile) patch.lastmobile = oldMobile
      const expected = { _id: row._id, openid }
      for (const key of ['mobile','mobileUpdatedAt']) expected[key] = row[key] === undefined ? db.command.exists(false) : row[key]
      const changed = await db.collection('user').where(expected).update({ data: patch })
      if (Number(changed && changed.stats && changed.stats.updated || 0) === 1) return Object.assign({}, row, patch)
      continue
    }
    const data = { _id: 'u_'+openid, openid, appid, mobile, regtime: authorizedAt, mobileUpdatedAt: authorizedAt, mobileAuthorizationId:authorizationId }
    try {
      // add with deterministic _id is insert-only; set could overwrite a concurrent first authorization.
      await db.collection('user').add({ data })
      return data
    } catch (error) {
      const raced = await db.collection('user').where({ openid }).limit(1).get()
      if (!(raced.data || []).length) throw error
    }
  }
  throw new Error('手机号授权状态已变化，请先刷新账号状态')
}
