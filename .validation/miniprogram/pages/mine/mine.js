  resetMineAvatar() {
    this._avatarSerial = (this._avatarSerial || 0) + 1
    this._avatarUploadSerial = (this._avatarUploadSerial || 0) + 1
    this._avatarScope = null
    AvatarEditor.rotate(this)
    this._avatarRead = null
    if (!this._mineDisposed) {
      this.setData({ avatarPath: ChatIdentity.avatars.user, avatarFallback: ChatIdentity.avatars.user, avatarCanChange: false, avatarBusy: false, avatarRefreshing: false, avatarSheet:false, avatarCanEdit:false, avatarHasCustom:false, avatarLocked:false })
      this.syncMineAvatarTabBar(false)
    }
  },
  mineAvatarCurrent(
  syncMineAvatarTabBar(hidden) {
    const tab = typeof this.getTabBar === 'function' ? this.getTabBar() : null
    if (tab) tab.setData(hidden ? {avatarSheetHidden:true,showPublishMenu:false} : {avatarSheetHidden:false})
  },
  openMineAvatarSettings() {
    if (this.data.avatarBusy || this.data.avatarSheet) return
    if (this.data.loginState !== 'ready') { this.goAuth(); return }
    AvatarEditor.rotate(this)
    this.syncMineAvatarTabBar(true)
    this.setData({avatarSheet:true})
    this.refreshMineAvatar()
  },
  closeMineAvatarSheet(){
    if(this.data.avatarBusy)return
    AvatarEditor.rotate(this)
    this.setData({avatarSheet:false})
    this.syncMineAvatarTabBar(false)
  },
  keepMineAvatarSheet()
