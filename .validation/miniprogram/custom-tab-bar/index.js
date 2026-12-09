  pageLifetimes: {
    show() {
      this._tabVisible = true
      this._navigationPending = false
      this._navigationSerial = (this._navigationSerial || 0) + 1
      const pages = getCurrentPages()
      const page = pages && pages[pages.length - 1]
      const selected = this.data.list.findIndex(item => !item.plus && page && item.pagePath === '/' + page.route)
      // Native avatar picker can trigger a page hide/show without closing the sheet.
      const avatarSheetHidden = page?.route === 'pages/mine/mine' && page.data?.avatarSheet === true
      this.setData({ showPublishMenu: false, avatarSheetHidden, selected: selected >= 0 ? selected : this.data.selected })
      if (this._latestSummary) this.applyNotificationBadge(this._latestSummary)
      // 页面恢复时核对真实状态；10 秒内的重复 show 复用缓存/在途请求，避免 Tab 切换造成请求风暴。
      NotificationState.refresh({ maxAge: 10000 }).catch(error => console.warn('[底部导航] 页面恢复时刷新消息状态失败', error))
    },
    hide() {
      this._tabVisible = false
      this._navigationPending = false
      this._navigationSerial = (this._navigationSerial || 0) + 1
      this.setData({ showPublishMenu: false })
    }
  },

  methods: {
