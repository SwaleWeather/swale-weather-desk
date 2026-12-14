const { contextBridge, ipcRenderer: r } = require('electron');
contextBridge.exposeInMainWorld('api', {
  getConfig: () => r.invoke('cfg:get'),
  getWeather: (id) => r.invoke('weather:get', id),
  onConfig: (cb) => r.on('config', (_e, v) => cb(v)),
  onWeather: (cb) => r.on('weather', (_e, v) => cb(v)),
  refresh: () => r.send('weather:refresh'),
  hideWidget: (id) => r.send('widget:hide', id),
  openPanel: (hash) => r.send('panel:open', hash),
  resizeStart: (id) => r.send('resize:start', id),
  resizeEnd: () => r.send('resize:end'),
  pillSize: (id, w) => r.send('pill:size', id, w),
  pillClick: () => r.send('pill:click'),
  pillMenu: (id) => r.send('pill:menu', id)
});
