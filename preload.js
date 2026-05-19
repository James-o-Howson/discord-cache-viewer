const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cacheAPI', {
  clearScanListeners: () => {
    ipcRenderer.removeAllListeners('scan-progress');
    ipcRenderer.removeAllListeners('scan-done');
  },
  startScan: (dir) => ipcRenderer.send('scan-cache-start', dir),
  onScanProgress: (cb) => ipcRenderer.on('scan-progress', (_, data) => cb(data)),
  onScanDone: (cb) => ipcRenderer.once('scan-done', (_, data) => cb(data)),
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  saveFile: (filename, ext) => ipcRenderer.invoke('save-file', filename, ext),
  getDefaultCacheDir: () => ipcRenderer.invoke('get-default-cache-dir'),
  saveLastDir: (dir) => ipcRenderer.invoke('save-last-dir', dir),
  // Favourites
  getFavs: () => ipcRenderer.invoke('get-favs'),
  toggleFav: (fileInfo) => ipcRenderer.invoke('toggle-fav', fileInfo),
  setItemCats: (filename, cats) => ipcRenderer.invoke('set-item-cats', filename, cats),
  addCategory: (name) => ipcRenderer.invoke('add-category', name),
  deleteCategory: (name) => ipcRenderer.invoke('delete-category', name),
  renameCategory: (old, nw) => ipcRenderer.invoke('rename-category', old, nw),
  onMenuCmd: (cb) => ipcRenderer.on('menu-cmd', (_, id) => cb(id)),
  backupAllFavs: () => ipcRenderer.invoke('backup-all-favs'),
  checkFileSource: (filename) => ipcRenderer.invoke('check-file-source', filename),
  // Backup
  getBackupDir: () => ipcRenderer.invoke('get-backup-dir'),
  changeBackupDir: () => ipcRenderer.invoke('change-backup-dir'),
  openBackupDir: () => ipcRenderer.invoke('open-backup-dir'),
  getBackupStats: () => ipcRenderer.invoke('get-backup-stats'),
});
