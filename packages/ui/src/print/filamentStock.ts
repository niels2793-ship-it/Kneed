// Part of the Kneed project, under the AGPL-3.0 License.
//
// "Filament in de printer": what each CFS slot holds and how much is left on its spool, with
// the spools taken out before they were empty on a shelf. The printer itself only counts
// Creality's RFID spools; Kneed counts every spool it prints from.

import {
    consume,
    DEFAULT_SPOOL_WEIGHT,
    I18n,
    type I18nKeys,
    Localize,
    lookAlikes,
    newSpoolIn,
    type PrinterSpool,
    PubSub,
    parseStock,
    refund,
    removeSpool,
    type Shortage,
    SPOOL_WEIGHTS,
    type SpoolStock,
    type StockSpool,
    shortages,
    spoolIn,
    swapIn,
    syncStock,
    updateSpool,
} from "@chili3d/core";
import { button, div, input, label, option, select, span } from "@chili3d/element";
import style from "./printPanel.module.css";
import { Slicer } from "./slicer";

export const STOCK_KEY = "kneed.spoolStock";

/** The materials the slot dialog offers, with the K2's usual nozzle range for each. */
export const MATERIALS: Record<string, [number, number]> = {
    PLA: [190, 230],
    "PLA-CF": [200, 230],
    PETG: [220, 260],
    "PETG-CF": [230, 260],
    ABS: [240, 280],
    ASA: [240, 280],
    TPU: [210, 240],
    PA: [260, 300],
    PC: [260, 300],
    PVA: [190, 220],
    HIPS: [220, 250],
};

export function loadStock(): SpoolStock {
    return parseStock(localStorage.getItem(STOCK_KEY));
}

export function saveStock(stock: SpoolStock) {
    localStorage.setItem(STOCK_KEY, JSON.stringify(stock));
    window.dispatchEvent(new CustomEvent(STOCK_KEY));
}

/** "≈ 640 g van 1000 g". */
export function describeLeft(spool: StockSpool): string {
    return I18n.translate("stock.left", Math.round(spool.remaining), spool.weight);
}

/** "PLA · eSun · zwart" for a spool, or "Leeg" for an empty slot. */
export function describeSpool(spool: Pick<StockSpool, "kind" | "vendor" | "name"> | undefined): string {
    if (!spool?.kind) return I18n.translate("print.slotEmpty");
    return [spool.kind, spool.vendor, spool.name].filter((v) => v && v.trim() !== "").join(" · ");
}

/** The warning lines for a print that needs more than its spools hold. */
export function shortageText(list: readonly Shortage[]): string[] {
    return list.map((s) =>
        I18n.translate(
            "stock.short",
            slotName(s.key),
            describeSpool(s.spool),
            Math.round(s.left),
            Math.round(s.needed),
        ),
    );
}

/** "Vak 2" for "1-2", "Spoelhouder" for box 0. */
export function slotName(key: string): string {
    const [box, slot] = key.split("-").map(Number);
    if (box === 0) return I18n.translate("print.fromSpoolHolder");
    return box === 1 ? I18n.translate("print.slot", slot) : I18n.translate("stock.boxSlot", box, slot);
}

/** Takes a print's grams off its spools; the shortfall (if any) is returned for a warning. */
export function bookPrint(usage: Record<string, number>): Shortage[] {
    const stock = loadStock();
    const short = shortages(stock, usage);
    saveStock(consume(stock, usage));
    return short;
}

export function unbookPrint(usage: Record<string, number>, printedPercent: number) {
    saveStock(refund(loadStock(), usage, printedPercent));
}

export class FilamentStock extends HTMLElement {
    private printer: PrinterSpool[] = [];
    private readonly list = div({ className: style.stockList });
    private readonly shelf = div({ className: style.stockList });
    private readonly message = span({ className: style.hint });
    private readonly refreshButton = button({ className: style.secondary });

    constructor(private readonly host: () => string) {
        super();
        this.className = style.stock;
        this.refreshButton.append(span({ textContent: new Localize("stock.refresh") }));
        this.refreshButton.onclick = () => void this.refresh();
        const title = span({ className: style.stockTitle, textContent: new Localize("stock.title") });
        this.append(title, this.list, this.refreshButton, this.message, this.shelf);
    }

    connectedCallback() {
        window.addEventListener(STOCK_KEY, this.render);
        this.render();
    }

    disconnectedCallback() {
        window.removeEventListener(STOCK_KEY, this.render);
    }

    /** Asks the printer what each slot holds and brings the count in line with it. */
    async refresh() {
        const host = this.host();
        if (host === "") {
            this.message.textContent = I18n.translate("print.fetchCfsNoHost");
            return;
        }
        this.message.textContent = I18n.translate("print.connecting");
        try {
            this.printer = await Slicer.printerCfs(host);
            saveStock(syncStock(loadStock(), this.printer));
            this.message.textContent = "";
        } catch (e) {
            this.message.textContent = String(e);
        }
    }

    private readonly render = () => {
        const stock = loadStock();
        const inPrinter = stock.spools.filter((s) => s.slot !== undefined);
        const keys = this.printer.length
            ? this.printer.map((p) => `${p.boxId}-${p.slot}`)
            : inPrinter.map((s) => s.slot!).sort();
        this.list.replaceChildren(...keys.map((key) => this.slotRow(stock, key)));
        if (keys.length === 0)
            this.list.append(span({ className: style.hint, textContent: new Localize("stock.none") }));
        const onShelf = stock.spools.filter((s) => s.slot === undefined);
        this.shelf.hidden = onShelf.length === 0;
        this.shelf.replaceChildren(
            span({ className: style.stockTitle, textContent: I18n.translate("stock.shelf", onShelf.length) }),
            ...onShelf.map((s) => this.shelfRow(s)),
        );
    };

    private slotRow(stock: SpoolStock, key: string) {
        const spool = spoolIn(stock, key);
        const swatch = span({ className: style.swatch });
        swatch.style.backgroundColor = spool?.color ?? "transparent";
        const bar = span({ className: style.stockBar });
        const fill = span();
        fill.style.width = spool ? `${Math.round((100 * spool.remaining) / spool.weight)}%` : "0";
        bar.append(fill);
        const low = spool !== undefined && spool.remaining < 100;
        const text = div(
            { className: style.stockText },
            span({ textContent: `${slotName(key)} · ${describeSpool(spool)}` }),
            span({
                className: low ? style.error : style.hint,
                textContent: spool ? describeLeft(spool) : "",
            }),
        );
        const edit = button({ className: style.secondary, onclick: () => this.editSlot(key) });
        edit.append(span({ textContent: new Localize("stock.edit") }));
        return div({ className: style.slotRow }, swatch, div({ className: style.stockMid }, text, bar), edit);
    }

    private shelfRow(spool: StockSpool) {
        const swatch = span({ className: style.swatch });
        swatch.style.backgroundColor = spool.color;
        const remove = button({
            className: style.secondary,
            title: I18n.translate("stock.remove"),
            onclick: () => saveStock(removeSpool(loadStock(), spool.id)),
        });
        remove.append(span({ textContent: "×" }));
        return div(
            { className: style.slotRow },
            swatch,
            span({
                className: style.stockText,
                textContent: `${describeSpool(spool)} · ${describeLeft(spool)}`,
            }),
            remove,
        );
    }

    /** The slot dialog: what the printer should say the slot holds, and Kneed's count for it. */
    private editSlot(key: string) {
        const [boxId, slot] = key.split("-").map(Number);
        const stock = loadStock();
        const spool = spoolIn(stock, key);
        const form = slotForm(spool, lookAlikes(stock, key));
        PubSub.default.pub("showDialog", "stock.editTitle", form.content, () => {
            void this.applyEdit(key, boxId, slot, spool, form);
        });
    }

    private async applyEdit(
        key: string,
        boxId: number,
        slot: number,
        before: StockSpool | undefined,
        form: SlotForm,
    ) {
        const printerChanged =
            form.kind.value !== (before?.kind ?? "") ||
            form.color.value.toLowerCase() !== (before?.color ?? "").toLowerCase() ||
            form.vendor.value.trim() !== (before?.vendor ?? "") ||
            form.name.value.trim() !== (before?.name ?? "");
        if (printerChanged) {
            const [minTemp, maxTemp] = MATERIALS[form.kind.value] ?? [];
            try {
                this.message.textContent = I18n.translate("stock.sending");
                await Slicer.printerSetSlot(this.host(), {
                    boxId,
                    slot,
                    kind: form.kind.value,
                    color: form.color.value,
                    vendor: form.vendor.value,
                    name: form.name.value,
                    minTemp,
                    maxTemp,
                });
                await this.refresh();
            } catch (e) {
                this.message.textContent = String(e);
                return;
            }
        }
        // a new material or colour is another spool: the old spool's count is not its count
        const keepCount = printerChanged && form.left.value === form.left.dataset["initial"];
        saveStock(applyCount(loadStock(), key, form, keepCount));
        this.message.textContent = I18n.translate(printerChanged ? "stock.sent" : "stock.saved");
    }
}

customElements.define("kneed-filament-stock", FilamentStock);

export interface SlotForm {
    content: HTMLElement;
    kind: HTMLSelectElement;
    color: HTMLInputElement;
    vendor: HTMLInputElement;
    name: HTMLInputElement;
    left: HTMLInputElement;
    weight: HTMLSelectElement;
    fresh: HTMLInputElement;
    which: HTMLSelectElement;
}

const stop = (e: KeyboardEvent) => e.stopPropagation();

function row(title: I18nKeys, control: HTMLElement) {
    return label({ className: style.field }, span({ textContent: new Localize(title) }), control);
}

/** The fields of the slot dialog, filled from the spool in the slot. */
export function slotForm(spool: StockSpool | undefined, alike: StockSpool[]): SlotForm {
    const kind = select({ className: style.select, onkeydown: stop });
    const kinds = Object.keys(MATERIALS);
    if (spool?.kind && !kinds.includes(spool.kind)) kinds.unshift(spool.kind);
    for (const k of kinds) kind.append(option({ value: k, textContent: k }));
    kind.value = spool?.kind || "PLA";
    const color = input({ type: "color", value: spool?.color ?? "#ffffff", onkeydown: stop });
    const vendor = input({
        className: style.number,
        type: "text",
        value: spool?.vendor ?? "",
        onkeydown: stop,
    });
    const name = input({ className: style.number, type: "text", value: spool?.name ?? "", onkeydown: stop });
    const left = input({
        className: style.number,
        type: "number",
        min: "0",
        value: String(Math.round(spool?.remaining ?? DEFAULT_SPOOL_WEIGHT)),
        onkeydown: stop,
    });
    const weight = select({ className: style.select, onkeydown: stop });
    const weights = [...new Set([...SPOOL_WEIGHTS, spool?.weight ?? DEFAULT_SPOOL_WEIGHT])].sort(
        (a, b) => a - b,
    );
    for (const w of weights) weight.append(option({ value: String(w), textContent: `${w} g` }));
    weight.value = String(spool?.weight ?? DEFAULT_SPOOL_WEIGHT);
    left.dataset["initial"] = left.value;
    const fresh = input({ type: "checkbox" });
    const which = select({ className: style.select, onkeydown: stop });
    which.append(option({ value: "", textContent: I18n.translate("stock.thisSpool") }));
    for (const s of alike) which.append(option({ value: s.id, textContent: describeLeft(s) }));
    const content = div(
        { className: style.form, style: { width: "340px" } },
        span({ className: style.stockTitle, textContent: new Localize("stock.onPrinter") }),
        row("stock.material", kind),
        row("stock.color", color),
        row("stock.vendor", vendor),
        row("stock.name", name),
        span({ className: style.stockTitle, textContent: new Localize("stock.count") }),
        row("stock.leftGrams", left),
        row("stock.weight", weight),
        label({ className: style.check }, fresh, span({ textContent: new Localize("stock.fresh") })),
    );
    if (alike.length > 0) content.append(row("stock.which", which));
    content.append(span({ className: style.hint, textContent: new Localize("stock.hint") }));
    return { content, kind, color, vendor, name, left, weight, fresh, which };
}

/** Kneed's count after the dialog: another shelf spool, a new full one, or a corrected count. */
export function applyCount(
    stock: SpoolStock,
    key: string,
    form: Pick<SlotForm, "left" | "weight" | "fresh" | "which">,
    keepCount = false,
) {
    const weight = Number(form.weight.value) || DEFAULT_SPOOL_WEIGHT;
    if (form.which.value) return swapIn(stock, key, form.which.value);
    if (form.fresh.checked) return newSpoolIn(stock, key, weight);
    const spool = spoolIn(stock, key);
    if (!spool) return stock;
    const left = Number(form.left.value.replace(",", "."));
    const remaining = keepCount || !Number.isFinite(left) ? undefined : left;
    return updateSpool(stock, spool.id, remaining === undefined ? { weight } : { weight, remaining });
}
