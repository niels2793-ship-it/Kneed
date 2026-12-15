// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// Multi-colour printing on a CFS / AMS: every colour the drawn parts use is given a filament
// slot, remembered per colour, and shown as a swatch with a slot picker in the Printen panel.

import { I18n, type IDocument, type VisualNode } from "@chili3d/core";
import { div, option, select, span } from "@chili3d/element";
import style from "./printPanel.module.css";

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

function loadSaved(): Record<string, number> {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    } catch {
        return {};
    }
}

export class ColorSlots extends HTMLElement {
    private slots: Record<string, number> = {};

    constructor() {
        super();
        this.className = style.form;
    }

    /** Lists the colours of these parts, each with its slot. */
    show(document: IDocument, nodes: VisualNode[]) {
        const colors = [...new Set(nodes.map((n) => nodeColor(document, n)))];
        this.slots = assignSlots(colors, loadSaved());
        this.replaceChildren(...colors.map((color) => this.row(color)));
    }

    slotOf(color: string): number {
        return this.slots[color] ?? 1;
    }

    private row(color: string) {
        const picker = select({ className: style.select });
        for (let slot = 1; slot <= SLOT_COUNT; slot++) {
            picker.append(option({ value: String(slot), textContent: I18n.translate("print.slot", slot) }));
        }
        picker.value = String(this.slots[color]);
        picker.onchange = () => {
            this.slots[color] = Number(picker.value);
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadSaved(), ...this.slots }));
        };
        const swatch = span({ className: style.swatch, title: color });
        swatch.style.backgroundColor = color;
        return div({ className: style.slotRow }, swatch, picker);
    }
}

customElements.define("kneed-color-slots", ColorSlots);

/** The slot of each colour as the Printen panel last left them (new colours get free slots). */
export function savedSlots(colors: string[]): Record<string, number> {
    return assignSlots([...new Set(colors)], loadSaved());
}
