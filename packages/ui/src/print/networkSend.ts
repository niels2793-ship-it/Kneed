// Part of the Kneed project, under the AGPL-3.0 License.
//
// Sends the sliced G-code to a Klipper printer on the network (Moonraker), from the Printen panel.

import { I18n, Localize, PubSub } from "@chili3d/core";
import { button, div, input, option, select, span } from "@chili3d/element";
import style from "./printPanel.module.css";
import { formatDuration, type PrinterKind, type PrintProgress, type SliceResult, Slicer } from "./slicer";

const HOST_KEY = "kneed.printerHost";

/** The printer address last entered in the Printen panel; empty when none was. */
export function printerHost(): string {
    return localStorage.getItem(HOST_KEY) ?? "";
}
const KIND_KEY = "kneed.printerKind";
const SOURCE_KEY = "kneed.printerSource";
/** "0" is the spool holder; "1".."4" a CFS slot. */
const SPOOL_HOLDER = "0";

const WATCH_INTERVAL_MS = 10_000;

/** One line for where the print stands; empty when the printer does not say. */
export function describeProgress(progress: PrintProgress): string {
    const percent = Math.round(progress.percent ?? 0);
    switch (progress.state) {
        case "printing": {
            const left = progress.secondsLeft === undefined ? "?" : formatDuration(progress.secondsLeft);
            return I18n.translate("print.progressPrinting", percent, left);
        }
        case "paused":
            return I18n.translate("print.progressPaused", percent);
        case "done":
            return I18n.translate("print.progressDone");
        case "idle":
            return I18n.translate("print.progressIdle");
        default:
            return "";
    }
}

export class NetworkSend extends HTMLElement {
    private watching?: ReturnType<typeof setInterval>;
    private result?: SliceResult;
    private name = "kneed";
    private readonly hostInput = input({
        className: style.number,
        type: "text",
        value: localStorage.getItem(HOST_KEY) ?? "",
    });
    private readonly kindSelect = select(
        { className: style.select },
        option({ value: "creality", textContent: new Localize("print.kindCreality") }),
        option({ value: "moonraker", textContent: new Localize("print.kindMoonraker") }),
    );
    private readonly sourceSelect = select({ className: style.select });
    private readonly testButton = button({ className: style.secondary });
    private readonly sendButton = button({ className: style.primary });
    private readonly status = div({ className: style.hint });

    constructor() {
        super();
        this.className = `${style.form} ${style.network}`;
        this.hostInput.placeholder = I18n.translate("print.hostPlaceholder");
        this.testButton.append(span({ textContent: new Localize("print.test") }));
        this.sendButton.append(span({ textContent: new Localize("print.send") }));
        this.sendButton.disabled = true;
        this.fillSources();
        this.kindSelect.value = localStorage.getItem(KIND_KEY) === "moonraker" ? "moonraker" : "creality";
        this.hostInput.onchange = () => localStorage.setItem(HOST_KEY, this.hostInput.value.trim());
        this.kindSelect.onchange = () => {
            localStorage.setItem(KIND_KEY, this.kindSelect.value);
            this.updateSource();
        };
        this.sourceSelect.onchange = () => localStorage.setItem(SOURCE_KEY, this.sourceSelect.value);
        this.testButton.onclick = () => void this.test();
        this.sendButton.onclick = () => void this.send();
        this.append(
            div(
                { className: style.field },
                span({ textContent: new Localize("print.network") }),
                this.kindSelect,
                this.hostInput,
                this.sourceSelect,
            ),
            div({ className: style.buttons }, this.testButton, this.sendButton),
            this.status,
        );
    }

    /** The G-code a send would upload; none while slicing or after a failure. */
    setResult(result: SliceResult | undefined, name: string) {
        this.result = result;
        this.name = name;
        this.sendButton.disabled = result === undefined;
        this.updateSource();
    }

    private fillSources() {
        for (let slot = 1; slot <= 4; slot++) {
            this.sourceSelect.append(
                option({ value: String(slot), textContent: I18n.translate("print.fromSlot", slot) }),
            );
        }
        this.sourceSelect.append(
            option({ value: SPOOL_HOLDER, textContent: new Localize("print.fromSpoolHolder") }),
        );
        this.sourceSelect.value = localStorage.getItem(SOURCE_KEY) ?? "1";
    }

    /** The source picker is for one colour on a Creality printer; several colours map slot for slot. */
    private updateSource() {
        this.sourceSelect.hidden = this.kind() !== "creality" || this.filamentCount() > 1;
    }

    private filamentCount() {
        return this.result?.slotGrams?.length ?? 1;
    }

    /** Several colours: filament n prints from CFS slot n. One: from the slot picked here. */
    cfsSlots(): number[] {
        const count = this.filamentCount();
        if (count > 1) return Array.from({ length: count }, (_, i) => i + 1);
        const source = this.sourceSelect.value;
        return source === SPOOL_HOLDER ? [] : [Number(source)];
    }

    private kind(): PrinterKind {
        return this.kindSelect.value === "moonraker" ? "moonraker" : "creality";
    }

    private host() {
        return this.hostInput.value.trim();
    }

    private async test() {
        this.say(I18n.translate("print.connecting"));
        try {
            const info = await Slicer.printerStatus(this.host(), this.kind());
            this.say(I18n.translate("print.connected", info.hostname || this.host(), info.state));
            await this.checkProgress(false);
        } catch (e) {
            this.say(String(e), true);
        }
    }

    private async send() {
        if (!this.result) return;
        this.sendButton.disabled = true;
        this.say(I18n.translate("print.sending"));
        try {
            await Slicer.printerSend(
                this.host(),
                this.kind(),
                this.result.gcodePath,
                this.name,
                true,
                this.cfsSlots(),
            );
            this.say(I18n.translate("print.sent"));
            PubSub.default.pub("showToast", "print.sent");
            this.watch();
        } catch (e) {
            this.say(String(e), true);
        } finally {
            this.sendButton.disabled = this.result === undefined;
        }
    }

    disconnectedCallback() {
        this.stopWatching();
    }

    /** Follows the print every few seconds until it is done, or the panel closes. */
    private watch() {
        this.stopWatching();
        this.watching = setInterval(() => void this.checkProgress(true), WATCH_INTERVAL_MS);
    }

    private stopWatching() {
        if (this.watching !== undefined) clearInterval(this.watching);
        this.watching = undefined;
    }

    /** Shows where a print stands; `quietIdle` keeps the last line while the printer warms up. */
    private async checkProgress(quietIdle: boolean) {
        try {
            const progress = await Slicer.printerProgress(this.host(), this.kind());
            if (progress.state === "done") this.stopWatching();
            if (quietIdle && progress.state === "idle") return;
            const line = describeProgress(progress);
            if (line) this.say(line);
        } catch {
            // a missed poll is no news: the next one tries again
        }
    }

    private say(text: string, error = false) {
        this.status.classList.toggle(style.error, error);
        this.status.textContent = text;
    }
}

customElements.define("kneed-network-send", NetworkSend);
