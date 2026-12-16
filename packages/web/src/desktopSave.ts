// Part of the Kneed project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n, Logger, PubSub, setDownloadHandler } from "@chili3d/core";

type DesktopInvoke = (
    command: string,
    args?: unknown,
    options?: { headers: Record<string, string> },
) => Promise<unknown>;

/** The file type a name's extension names, for the dialog's filter. */
export function saveFilter(name: string): { name: string; extensions: string[] }[] {
    const dot = name.lastIndexOf(".");
    if (dot < 0 || dot === name.length - 1) return [];
    const extension = name.slice(dot + 1).toLowerCase();
    return [{ name: extension.toUpperCase(), extensions: [extension] }];
}

/** The last part of a path, whichever separator it uses. */
export function fileNameOf(path: string): string {
    return path.split(/[\\/]/).pop() ?? path;
}

async function saveWithDialog(invoke: DesktopInvoke, blob: Blob, name: string): Promise<void> {
    const target = (await invoke("plugin:dialog|save", {
        options: { defaultPath: name, filters: saveFilter(name) },
    })) as string | null;
    if (!target) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await invoke("save_bytes", bytes, { headers: { "x-path": encodeURIComponent(target) } });
    PubSub.default.pub("showToast", "toast.fileSaved{0}", fileNameOf(target));
}

/**
 * In the desktop app a download becomes Windows' own "Save as": the user picks the folder and
 * the name, rather than finding the file in Downloads afterwards.
 */
export function installDesktopSave(): void {
    const invoke = (globalThis as { __TAURI_INTERNALS__?: { invoke: DesktopInvoke } }).__TAURI_INTERNALS__
        ?.invoke;
    if (!invoke) return;
    setDownloadHandler((blob, name) => {
        saveWithDialog(invoke, blob, name).catch((error) => {
            Logger.warn("saving the file failed", error);
            PubSub.default.pub("displayError", I18n.translate("toast.document.saveFailed{0}", String(error)));
        });
    });
}
