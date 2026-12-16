// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { AppBuilder } from "@chili3d/builder";
import { type IApplication, Logger, PubSub, pendingWork, quietFrames } from "@chili3d/core";
import { installDesktopSave } from "./desktopSave";
import { installApplicationErrorCapture } from "./errorCapture";
import { Loading } from "./loading";
import { registerServiceWorker } from "./pwa";
import { parseStartupParams } from "./startupParams";

installApplicationErrorCapture();
installDesktopSave();
// The desktop build (Tauri) serves the files itself; a service worker would only cache stale copies.
registerServiceWorker(__IS_PRODUCTION__ && !("__TAURI_INTERNALS__" in window));

const loading = new Loading();
document.body.appendChild(loading);

/**
 * The handle a scripted run drives the app through (`scripts/scenario.mjs`). Only the dev
 * and preview builds have it: the runner asks the page whether anything is still in
 * flight instead of sleeping on a guess, and there is no reason for a production build to
 * carry the door.
 */
function exposeTestSurface(): void {
    if (__IS_PRODUCTION__) return;
    Object.defineProperty(globalThis, "__chiliTest", {
        value: {
            pendingWork,
            quietFrames,
            settled: () => pendingWork.whenIdle().then(() => quietFrames()),
            // The same door a ribbon button knocks on. A scripted run names commands
            // rather than hunting for the button, so re-arranging the ribbon cannot break
            // a scenario that was not about the ribbon.
            dispatch: (commandName: string) => PubSub.default.pub("executeCommand", commandName as never),
        },
        configurable: true,
    });
}

type Invoke = (command: string) => Promise<unknown>;

/** The model Windows opened Kneed with (double-clicked in Explorer), imported once the app is up. */
async function openStartupModel(app: IApplication) {
    const invoke = (globalThis as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__?.invoke;
    if (!invoke) return;
    try {
        const name = (await invoke("startup_file_name")) as string | null;
        if (!name) return;
        const bytes = (await invoke("startup_file_bytes")) as ArrayBuffer;
        await (app as IApplication & { importFiles(files: File[]): Promise<void> }).importFiles([
            new File([bytes], name),
        ]);
    } catch (error) {
        Logger.warn("the model Kneed was opened with could not be read", error);
    }
}

async function handleApplicaionBuilt(app: IApplication) {
    document.body.removeChild(loading);

    const { plugins, fileUrl } = parseStartupParams(window.location.search);
    // A `?url=`/`?plugin=` load is async work like a command's, so it is marked BEFORE the
    // test surface appears: a scripted run that starts on such a page would otherwise ask
    // a page whose document is still loading and be told it had settled.
    const released = pendingWork.begin();
    try {
        exposeTestSurface();
        for (const plugin of plugins) {
            Logger.info(`loading plugin from: ${plugin}`);
            await app.pluginManager.loadFromUrl(plugin);
        }
        if (fileUrl) {
            Logger.info(`loading file from: ${fileUrl}`);
            await app.loadFileFromUrl(fileUrl);
        }
        await openStartupModel(app);
    } finally {
        released();
    }
}

// prettier-ignore
new AppBuilder()
    .useIndexedDB()
    .useWasmOcc()
    .useParametric()
    .useThree()
    .useUI()
    .build()
    .then(handleApplicaionBuilt)
    .catch((err) => {
        alert(err.message);
    });
