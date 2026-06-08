import { Menu, shell, type BrowserWindow, type MenuItemConstructorOptions } from "electron";

export function buildWindowContextMenu(window: BrowserWindow): Menu {
  const template: MenuItemConstructorOptions[] = [
    {
      label: "Open Settings",
      click: () => {
        window.show();
        window.focus();
        window.webContents.send("ui:open-settings");
      }
    },
    { type: "separator" },
    {
      label: window.isVisible() ? "Hide Pawdesk" : "Show Pawdesk",
      click: () => {
        if (window.isVisible()) {
          window.hide();
        } else {
          window.show();
        }
      }
    },
    {
      label: window.isAlwaysOnTop() ? "Disable Always On Top" : "Enable Always On Top",
      click: () => {
        window.setAlwaysOnTop(!window.isAlwaysOnTop(), "floating");
      }
    },
    { type: "separator" },
    {
      label: "Open Project Folder",
      click: async () => {
        await shell.openPath(process.cwd());
      }
    },
    { type: "separator" },
    {
      label: "Quit Pawdesk",
      role: "quit"
    }
  ];

  return Menu.buildFromTemplate(template);
}
