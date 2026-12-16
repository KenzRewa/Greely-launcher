const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('greery', {
  info: () => ipcRenderer.invoke('app:info'),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  addProfile: name => ipcRenderer.invoke('profiles:add', name),
  removeProfile: id => ipcRenderer.invoke('profiles:remove', id),
  chooseFolder: id => ipcRenderer.invoke('profiles:choose-folder', id),
  getManifest: () => ipcRenderer.invoke('minecraft:manifest'),
  searchMods: query => ipcRenderer.invoke('modrinth:search', query),
  getModVersions: id => ipcRenderer.invoke('modrinth:versions', id),
  installMod: payload => ipcRenderer.invoke('modrinth:install', payload),
  openJava: () => ipcRenderer.invoke('minecraft:open-java'),
  openBedrock: () => ipcRenderer.invoke('minecraft:open-bedrock'),
  openLink: url => ipcRenderer.invoke('links:open', url)
});
