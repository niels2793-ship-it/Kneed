// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// Multi-colour printing on a CFS / AMS: every colour the drawn parts use is given a filament
// slot, remembered per colour, and shown as a swatch with a slot picker in the Printen panel.

import { I18n, type IDocument, type VisualNode } from "@chili3d/core";
import { button, div, option, select, span } from "@chili3d/element";
import { printerHost } from "./networkSend";
import style from "./printPanel.module.css";
import { type CfsSlot, Slicer } from "./slicer";

export const SLOT_COUNT = 4;
const STORAGE_KEY = "kneed.colorSlots";

function toHex(color: number | string | undefined): string {
    if (typeof color === "number") return `#${color.toString(16).padStart(6, "0")}`;
    if (typeof color === "string" && color.trim() !== "") return color.trim().toLowerCase();
    return "#cccccc";
}

/** The colour a part shows: its (first) material's colour. */
export function nodeColor(document: IDocument, node: VisualNode): string {
    const raw = (node as { materialId?: string | string[] }).materialId;
    const id = Array.isArray(raw) ? raw[0] : raw;
    const material = document.modelManager.materials.find((m) => m.id === id);
    return toHex(material?.color);
}

/** Keeps a slot already chosen for a colour; gives new colours the lowest free slots. */
export function assignSlots(colors: string[], saved: Record<string, number>): Record<string, number> {
    const slots: Record<string, number> = {};
    const taken = new Set<number>();
    for (const color of colors) {
        const slot = saved[color];
        if (slot >= 1 && slot <= SLOT_COUNT) {
            slots[color] = slot;
            taken.add(slot);
        }
    }
    let next = 1;
    for (const color of colors) {
        if (slots[color] !== undefined) continue;
        while (taken.has(next) && next < SLOT_COUNT) next++;
        slots[color] = next;
        taken.add(next);
    }
    return slots;
}

function rgb(hex: string): [number, number, number] {
    const value = Number.parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** How far apart two colours look: RGB distance, weighted for the eye. */
export function colorDistance(a: string, b: string): number {
    const [r1, g1, b1] = rgb(a);
    const [r2, g2, b2] = rgb(b);
    return Math.sqrt(2 * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + 3 * (b1 - b2) ** 2);
}

/**
 * Gives each colour the CFS slot whose filament looks most like it: the closest pairs first, each
 * slot once while free slots last. Empty slots are never picked; no loaded slot gives nothing.
 */
export function matchPrinterSlots(colors: string[], printer: CfsSlot[]): Record<string, number> {
    const loaded = printer.filter((s) => s.kind !== "" && s.slot >= 1 && s.slot <= SLOT_COUNT);
    const result: Record<string, number> = {};
    if (loaded.length === 0) return result;
    const pairs = colors.flatMap((color) =>
        loaded.map((s) => ({ color, slot: s.slot, distance: colorDistance(color, s.color) })),
    );
    pairs.sort((a, b) => a.distance - b.distance);
    const used = new Set<number>();
    for (const pair of pairs) {
        if (result[pair.color] !== undefined || used.has(pair.slot)) continue;
        result[pair.color] = pair.slot;
        used.add(pair.slot);
    }
    for (const pair of pairs) {
        if (result[pair.color] === undefined) result[pair.color] = pair.slot;
    }
    return result;
}

function loadSaved(): Record<string, number> {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    } catch {
        return {};
    }
}

export class ColorSlots extends HTMLElement {
    private slots: Record<string, number> = {};
    private colors: string[] = [];
    private printer: CfsSlot[] = [];
    private readonly message = span({ className: style.hint });

    constructor() {
        super();
        this.className = style.form;
    }

    /** Lists the colours of these parts, each with its slot. */
    show(document: IDocument, nodes: VisualNode[]) {
        this.colors = [...new Set(nodes.map((n) => nodeColor(document, n)))];
        this.slots = assignSlots(this.colors, loadSaved());
        this.render();
    }

    private render() {
        const fetch = button({
            className: style.secondary,
            textContent: I18n.translate("print.fetchCfs"),
            onclick: () => this.fetchPrinter(),
        });
        this.replaceChildren(...this.colors.map((color) => this.row(color)), fetch, this.message);
    }

    /** Reads which filament the CFS holds and picks the closest slot for every colour. */
    private async fetchPrinter() {
        const host = printerHost();
        if (host === "") {
            this.message.textContent = I18n.translate("print.fetchCfsNoHost");
            return;
        }
        this.message.textContent = I18n.translate("print.connecting");
        try {
            this.printer = await Slicer.printerSlots(host);
            const matched = matchPrinterSlots(this.colors, this.printer);
            Object.assign(this.slots, matched);
            this.save();
            this.render();
            const found = Object.keys(matched).length > 0;
            this.message.textContent = I18n.translate(found ? "print.fetchCfsDone" : "print.fetchCfsEmpty");
        } catch (e) {
            this.message.textContent = String(e);
        }
    }

    private save() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadSaved(), ...this.slots }));
    }

    slotOf(color: string): number {
        return this.slots[color] ?? 1;
    }

    private row(color: string) {
        const picker = select({ className: style.select });
        for (let slot = 1; slot <= SLOT_COUNT; slot++) {
            picker.append(option({ value: String(slot), textContent: this.slotLabel(slot) }));
        }
        picker.value = String(this.slots[color]);
        const loaded = span({ className: style.swatch });
        const showLoaded = () => {
            const filament = this.printer.find((s) => s.slot === this.slots[color]);
            loaded.hidden = !filament?.kind;
            loaded.style.backgroundColor = filament?.color ?? "";
            loaded.title = filament ? `${filament.kind} ${filament.color}` : "";
        };
        picker.onchange = () => {
            this.slots[color] = Number(picker.value);
            this.save();
            showLoaded();
        };
        showLoaded();
        const swatch = span({ className: style.swatch, title: color });
        swatch.style.backgroundColor = color;
        return div({ className: style.slotRow }, swatch, picker, loaded);
    }

    /** "Slot 2", with the filament the printer reported in it once it was asked. */
    private slotLabel(slot: number) {
        const text = I18n.translate("print.slot", slot);
        const filament = this.printer.find((s) => s.slot === slot);
        if (!filament) return text;
        return `${text} · ${filament.kind || I18n.translate("print.slotEmpty")}`;
    }
}

customElements.define("kneed-color-slots", ColorSlots);

/** The slot of each colour as the Printen panel last left them (new colours get free slots). */
export function savedSlots(colors: string[]): Record<string, number> {
    return assignSlots([...new Set(colors)], loadSaved());
}
