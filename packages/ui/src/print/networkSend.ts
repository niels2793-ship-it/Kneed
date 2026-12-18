// Part of the Kneed project, under the AGPL-3.0 License.
//
// Sends the sliced G-code to a Klipper printer on the network (Moonraker), from the Printen panel.

import {
    I18n,
    type I18nKeys,
    Localize,
    loadPrintSettings,
    PubSub,
    printUsage,
    shortages,
    spoolIn,
} from "@chili3d/core";
import { button, div, input, option, select, span } from "@chili3d/element";
import { bookPrint, FilamentStock, loadStock, STOCK_KEY, shortageText, unbookPrint } from "./filamentStock";
import { PrinterCamera } from "./printerCamera";
import { recordPrint } from "./printHistory";
import style from "./printPanel.module.css";
import { printWatcher } from "./printWatcher";
import {
    type FoundPrinter,
    formatDuration,
    type PrintControl,
    type PrinterKind,
    type PrinterTemperatures,
    type PrintProgress,
    type SliceResult,
    Slicer,
} from "./slicer";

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

/** True when a print the panel saw running has just finished. */
export function justFinished(
    before: PrintProgress["state"] | undefined,
    now: PrintProgress["state"],
): boolean {
    return now === "done" && (before === "printing" || before === "paused");
}

/** "215/220 °C", or "215 °C" when the heater is off; empty without a reading. */
function heater(now?: number | null, target?: number | null): string {
    if (now === undefined || now === null) return "";
    const wanted = target !== undefined && target !== null && target > 0 ? `/${Math.round(target)}` : "";
    return `${Math.round(now)}${wanted} °C`;
}

/** "Nozzle 215/220 °C · Bed 60/60 °C · Chamber 35 °C", with only what the printer reports. */
export function describeTemperatures(t: PrinterTemperatures | undefined): string {
    if (!t) return "";
    const parts: [I18nKeys, string][] = [
        ["print.temp.nozzle", heater(t.nozzle, t.nozzleTarget)],
        ["print.temp.bed", heater(t.bed, t.bedTarget)],
        ["print.temp.chamber", heater(t.chamber)],
    ];
    return parts
        .filter(([, value]) => value !== "")
        .map(([key, value]) => I18n.translate(key, value))
        .join(" · ");
}

/** Where the print stands, with the heaters on a second line when the printer reports them. */
export function describeProgress(progress: PrintProgress): string {
    const line = describeState(progress);
    const heaters = describeTemperatures(progress.temperatures);
    return line && heaters ? `${line}\n${heaters}` : line;
}

/** One line for where the print stands; empty when the printer does not say. */
function describeState(progress: PrintProgress): string {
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

/** "Creality K2 met CFS (192.168.1.50)", or just the address when the printer gave no name. */
export function printerLabel(printer: FoundPrinter): string {
    return printer.name ? `${printer.name} (${printer.host})` : printer.host;
}

export class NetworkSend extends HTMLElement {
    private watching?: ReturnType<typeof setInterval>;
    private lastState?: PrintProgress["state"];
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
    private readonly findButton = button({ className: style.secondary });
    private readonly found = div({ className: style.buttons });
    private readonly testButton = button({ className: style.secondary });
    private readonly sendButton = button({ className: style.primary });
    private readonly status = div({ className: style.hint });
    private readonly pauseButton = button({ className: style.secondary });
    private readonly resumeButton = button({ className: style.secondary });
    private readonly stopButton = button({ className: style.secondary });
    private readonly controls = div({ className: style.buttons });
    private readonly camera = new PrinterCamera(() => this.host());
    private readonly stock = new FilamentStock(() => this.host());
    private readonly shortWarning = div({ className: style.warning });
    /** The grams the last print sent from here took off each slot, until it is done or stopped. */
    private booked?: Record<string, number>;
    private lastPercent = 0;
    /** A first click on Stop only arms it; the second, within a few seconds, stops the print. */
    private stopArmed?: ReturnType<typeof setTimeout>;

    constructor() {
        super();
        this.className = `${style.form} ${style.network}`;
        this.hostInput.placeholder = I18n.translate("print.hostPlaceholder");
        this.findButton.append(span({ textContent: new Localize("print.find") }));
        this.findButton.onclick = () => void this.find();
        this.testButton.append(span({ textContent: new Localize("print.test") }));
        this.sendButton.append(span({ textContent: new Localize("print.send") }));
        this.sendButton.disabled = true;
        this.fillSources();
        this.kindSelect.value = localStorage.getItem(KIND_KEY) === "moonraker" ? "moonraker" : "creality";
        this.hostInput.onchange = () => localStorage.setItem(HOST_KEY, this.hostInput.value.trim());
        this.camera.hidden = this.kindSelect.value !== "creality";
        this.stock.hidden = this.camera.hidden;
        this.kindSelect.onchange = () => {
            localStorage.setItem(KIND_KEY, this.kindSelect.value);
            // the camera speaks Creality's signalling; a Klipper webcam is another story
            this.camera.hidden = this.kindSelect.value !== "creality";
            this.stock.hidden = this.camera.hidden;
            if (this.camera.hidden) this.camera.stop();
            this.updateSource();
        };
        this.sourceSelect.onchange = () => {
            localStorage.setItem(SOURCE_KEY, this.sourceSelect.value);
            this.checkStock();
        };
        this.testButton.onclick = () => void this.test();
        this.pauseButton.append(span({ textContent: new Localize("print.pause") }));
        this.resumeButton.append(span({ textContent: new Localize("print.resume") }));
        this.stopButton.append(span({ textContent: new Localize("print.stop") }));
        this.pauseButton.onclick = () => void this.control("pause");
        this.resumeButton.onclick = () => void this.control("resume");
        this.stopButton.onclick = () => this.stopClicked();
        this.controls.append(this.pauseButton, this.resumeButton, this.stopButton);
        this.showControls(undefined);
        this.sendButton.onclick = () => void this.send();
        this.append(
            div(
                { className: style.field },
                span({ textContent: new Localize("print.network") }),
                this.kindSelect,
                this.hostInput,
                this.sourceSelect,
            ),
            this.found,
            this.shortWarning,
            div({ className: style.buttons }, this.findButton, this.testButton, this.sendButton),
            this.status,
            this.controls,
            this.camera,
            this.stock,
        );
    }

    connectedCallback() {
        window.addEventListener(STOCK_KEY, this.checkStock);
    }

    /** The grams the sliced print takes from each slot it prints from. */
    usage(): Record<string, number> {
        if (!this.result || this.kind() !== "creality") return {};
        return printUsage(this.result.slotGrams ?? [], this.result.filamentGrams, this.cfsSlots());
    }

    /** Warns when a spool the print uses has less left than the print needs. */
    private readonly checkStock = () => {
        const lines = shortageText(shortages(loadStock(), this.usage()).filter((s) => s.spool !== undefined));
        this.shortWarning.replaceChildren(...lines.map((text) => span({ textContent: text })));
    };

    /** The G-code a send would upload; none while slicing or after a failure. */
    setResult(result: SliceResult | undefined, name: string) {
        this.result = result;
        this.name = name;
        this.sendButton.disabled = result === undefined;
        this.updateSource();
        this.checkStock();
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

    /** Looks for printers on the network; one is picked at once, several are offered as buttons. */
    private async find() {
        this.findButton.disabled = true;
        this.found.replaceChildren();
        this.say(I18n.translate("print.finding"));
        try {
            const printers = await Slicer.printerDiscover();
            if (printers.length === 0) this.say(I18n.translate("print.foundNone"));
            else if (printers.length === 1) this.choose(printers[0]);
            else {
                this.say(I18n.translate("print.foundSeveral"));
                this.found.replaceChildren(...printers.map((p) => this.foundButton(p)));
            }
        } catch (e) {
            this.say(String(e), true);
        } finally {
            this.findButton.disabled = false;
        }
    }

    private foundButton(printer: FoundPrinter) {
        const choice = button({ className: style.secondary, onclick: () => this.choose(printer) });
        choice.append(span({ textContent: printerLabel(printer) }));
        return choice;
    }

    private choose(printer: FoundPrinter) {
        this.found.replaceChildren();
        this.hostInput.value = printer.host;
        this.kindSelect.value = printer.kind;
        localStorage.setItem(HOST_KEY, printer.host);
        localStorage.setItem(KIND_KEY, printer.kind);
        this.updateSource();
        this.say(I18n.translate("print.foundOne", printerLabel(printer)));
    }

    private async test() {
        this.say(I18n.translate("print.connecting"));
        try {
            const info = await Slicer.printerStatus(this.host(), this.kind());
            this.say(I18n.translate("print.connected", info.hostname || this.host(), info.state));
            await this.checkProgress(false);
            if (this.kind() === "creality") await this.stock.refresh();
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
            await this.book();
            this.followInBackground();
            this.watch();
        } catch (e) {
            this.say(String(e), true);
        } finally {
            this.sendButton.disabled = this.result === undefined;
        }
    }

    /** Notes the print in the history and follows it, also once this panel is closed. */
    private followInBackground() {
        const usage = this.usage();
        const stock = loadStock();
        const historyId = recordPrint({
            name: this.name,
            seconds: this.result?.printSeconds,
            grams: this.result?.filamentGrams,
            slots: Object.entries(usage).map(([key, grams]) => {
                const spool = spoolIn(stock, key);
                return { key, grams, kind: spool?.kind, color: spool?.color };
            }),
            settings: loadPrintSettings(),
        });
        const booked = this.booked;
        printWatcher.watch({
            host: this.host(),
            kind: this.kind(),
            name: this.name,
            historyId,
            onEnd: (outcome, percent) => {
                // what was never printed goes back on the spools
                if (outcome === "stopped" && booked) unbookPrint(booked, percent);
            },
        });
    }

    /** Takes the print's grams off its spools, after reading what the CFS holds now. */
    private async book() {
        const usage = this.usage();
        if (Object.keys(usage).length === 0) return;
        await this.stock.refresh();
        bookPrint(usage);
        this.booked = usage;
        this.lastPercent = 0;
        const grams = Object.values(usage).reduce((a, b) => a + b, 0);
        this.say(`${this.status.textContent}\n${I18n.translate("stock.booked", `${Math.round(grams)} g`)}`);
    }

    disconnectedCallback() {
        this.stopWatching();
        window.removeEventListener(STOCK_KEY, this.checkStock);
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
            this.showControls(progress.state);
            if (progress.percent !== undefined) this.lastPercent = progress.percent;
            if (progress.state === "done") this.booked = undefined;
            // the background watcher announces the end when it follows this print
            if (justFinished(this.lastState, progress.state) && !printWatcher.active)
                PubSub.default.pub("showToast", "print.finished");
            this.lastState = progress.state;
            if (progress.state === "done") this.stopWatching();
            if (quietIdle && progress.state === "idle") return;
            const line = describeProgress(progress);
            if (line) this.say(line);
        } catch {
            // a missed poll is no news: the next one tries again
        }
    }

    /** Pause while printing, resume while paused, stop in both; nothing otherwise. */
    private showControls(state: PrintProgress["state"] | undefined) {
        const running = state === "printing" || state === "paused";
        this.controls.hidden = !running;
        this.pauseButton.hidden = state !== "printing";
        this.resumeButton.hidden = state !== "paused";
    }

    private stopClicked() {
        if (this.stopArmed === undefined) {
            this.stopButton.firstElementChild!.textContent = I18n.translate("print.stopSure");
            this.stopArmed = setTimeout(() => this.disarmStop(), 4000);
            return;
        }
        this.disarmStop();
        void this.control("stop");
    }

    private disarmStop() {
        if (this.stopArmed !== undefined) clearTimeout(this.stopArmed);
        this.stopArmed = undefined;
        this.stopButton.firstElementChild!.textContent = I18n.translate("print.stop");
    }

    private async control(action: PrintControl) {
        try {
            await Slicer.printerControl(this.host(), this.kind(), action);
            this.say(I18n.translate(`print.control.${action}`));
            if (action === "stop") {
                if (printWatcher.active) printWatcher.stoppedByUser(this.lastPercent);
                else if (this.booked) unbookPrint(this.booked, this.lastPercent);
                this.booked = undefined;
            }
            this.watch();
            setTimeout(() => void this.checkProgress(false), 2000);
        } catch (e) {
            this.say(String(e), true);
        }
    }

    private say(text: string, error = false) {
        this.status.classList.toggle(style.error, error);
        this.status.textContent = text;
    }
}

customElements.define("kneed-network-send", NetworkSend);
