// Part of the Kneed project, under the AGPL-3.0 License.
//
// Follows a print sent from Kneed in the background, also with the Printen panel closed: when it
// is done Kneed says so (a toast, and a Windows notification), and the history notes how it ended.

import { I18n, type I18nKeys, PubSub } from "@chili3d/core";
import { markPrint } from "./printHistory";
import { type PrinterKind, type PrintProgress, Slicer } from "./slicer";

export const WATCH_MS = 30_000;
/** The watcher gives up on a printer that has not answered for this long. */
const GIVE_UP_MS = 6 * 60 * 60 * 1000;

type Invoke = (command: string, args?: unknown) => Promise<unknown>;

/** Shows a system notification: Windows' own in the desktop app, the browser's otherwise. */
export async function notify(title: string, body: string) {
    const invoke = (globalThis as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__?.invoke;
    try {
        if (invoke) {
            await invoke("plugin:notification|notify", { options: { title, body } });
            return;
        }
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(title, { body });
        }
    } catch {
        // a notification is a nicety; the toast already said it
    }
}

export interface Watched {
    host: string;
    kind: PrinterKind;
    name: string;
    historyId?: string;
    /** Called once when the print ends: done, or stopped at `percent`. */
    onEnd?: (outcome: "done" | "stopped", percent: number) => void;
}

/** How a print ended, judged from two polls in a row; undefined while it runs on. */
export function endOf(
    before: PrintProgress["state"] | undefined,
    now: PrintProgress["state"],
): "done" | "stopped" | undefined {
    const running = before === "printing" || before === "paused";
    if (!running) return undefined;
    if (now === "done") return "done";
    return now === "idle" ? "stopped" : undefined;
}

class PrintWatcher {
    private timer?: ReturnType<typeof setInterval>;
    private watched?: Watched;
    private last?: PrintProgress["state"];
    private percent = 0;
    private lastAnswer = 0;

    watch(watched: Watched) {
        this.stop();
        this.watched = watched;
        this.last = "printing";
        this.percent = 0;
        this.lastAnswer = Date.now();
        this.timer = setInterval(() => void this.poll(), WATCH_MS);
    }

    stop() {
        if (this.timer !== undefined) clearInterval(this.timer);
        this.timer = undefined;
        this.watched = undefined;
    }

    /** The user stopped the print from Kneed: it ends now, at the last percentage seen. */
    stoppedByUser(percent?: number) {
        if (percent !== undefined) this.percent = percent;
        if (this.watched) this.finish(this.watched, "stopped");
    }

    get active() {
        return this.watched !== undefined;
    }

    async poll() {
        const watched = this.watched;
        if (!watched) return;
        try {
            const progress = await Slicer.printerProgress(watched.host, watched.kind);
            this.lastAnswer = Date.now();
            if (progress.percent !== undefined) this.percent = progress.percent;
            const end = endOf(this.last, progress.state);
            if (progress.state !== "unknown") this.last = progress.state;
            if (end) this.finish(watched, end);
        } catch {
            if (Date.now() - this.lastAnswer > GIVE_UP_MS) this.stop();
        }
    }

    private finish(watched: Watched, end: "done" | "stopped") {
        this.stop();
        if (watched.historyId) markPrint(watched.historyId, end, end === "stopped" ? this.percent : 100);
        watched.onEnd?.(end, this.percent);
        const key: I18nKeys = end === "done" ? "print.finished" : "print.stoppedNotice";
        PubSub.default.pub("showToast", key);
        void notify(I18n.translate("print.notifyTitle"), `${watched.name}: ${I18n.translate(key)}`);
    }
}

/** The one watcher of the app: a print goes on when the panel that sent it closes. */
export const printWatcher = new PrintWatcher();
