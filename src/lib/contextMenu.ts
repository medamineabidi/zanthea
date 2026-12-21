/**
 * Suppresses the native browser/webview context menu.
 *
 * In the installed Tauri desktop application, right-clicking opens the
 * default browser context menu (Share, Print, Save as HTML, etc.).
 * This single global listener prevents that behavior.
 *
 * Zanthea's own dropdown menus (ZantheaContextMenu) are triggered by
 * hover/click, not by the browser's contextmenu event, so they are
 * unaffected by this suppression.
 */
export function installContextMenuSuppression(): void {
    document.addEventListener("contextmenu", (event) => {
        event.preventDefault();
    });
}
