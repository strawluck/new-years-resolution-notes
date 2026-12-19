// The small, safe bridge between the page and the desktop window.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("deskApp", {
  getPinned: () => ipcRenderer.invoke("get-pinned"),
  setPinned: (pinned) => ipcRenderer.send("set-pinned", pinned),
  close: () => ipcRenderer.send("close"),
  saved: () => ipcRenderer.send("saved"),
  onPinned: (cb) => {
    const listener = (_e, pinned) => cb(pinned);
    ipcRenderer.on("pinned", listener);
    return () => ipcRenderer.removeListener("pinned", listener);
  },
  onSavePicture: (cb) => {
    const listener = () => cb();
    ipcRenderer.on("save-picture", listener);
    return () => ipcRenderer.removeListener("save-picture", listener);
  },
});
