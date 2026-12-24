import { BrowserWindow, ipcMain } from 'electron'
import { IpcChannels } from '@shared/ipcChannels'

/** Where a Mac's own close, minimize and zoom buttons go: in the title bar, or in the middle of the
 *  taller bar of a theme without one. */
export const MAC_BUTTONS = { x: 14, y: 9 }
const MAC_BUTTONS_TALL = { x: 18, y: 24 }

// The window is frameless (the renderer draws its own themed title bar), so the
// caption buttons need these to do what the native ones used to.
export function registerWindowIpc(): void {
  ipcMain.handle(IpcChannels.windowMinimize, (event): void => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle(IpcChannels.windowToggleMaximize, (event): void => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })

  ipcMain.handle(IpcChannels.windowClose, (event): void => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle(IpcChannels.windowIsMaximized, (event): boolean => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })

  ipcMain.on(IpcChannels.windowTallBar, (event, tall: boolean): void => {
    if (process.platform !== 'darwin') return
    BrowserWindow.fromWebContents(event.sender)?.setWindowButtonPosition(tall ? MAC_BUTTONS_TALL : MAC_BUTTONS)
  })
}
