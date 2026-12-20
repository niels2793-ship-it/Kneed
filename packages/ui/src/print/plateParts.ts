// Part of the Kneed project, under the AGPL-3.0 License.
//
// The parts on the plate, as a slicer lists its objects: tick a part off to leave it out of the
// print, click its name to pick it, and give it its own infill and walls.

import {
    getCurrentApplication,
    I18n,
    type I18nKeys,
    type IDocument,
    Localize,
    PART_SETTING_LIMITS,
    PLATE_EVENT,
    PubSub,
    partPrintSettings,
    plateParts,
    setPartPrintSettings,
    Transaction,
    type VisualNode,
} from "@chili3d/core";
import { button, div, input, label, option, select, span } from "@chili3d/element";
import style from "./plateParts.module.css";

const currentDocument = (): IDocument | undefined => getCurrentApplication().activeView?.document;

/** A typed own setting: a whole number, or null (follow the panel) when the box is empty. */
export function ownSetting(typed: string): number | null | undefined {
    const text = typed.trim();
    if (text === "") return null;
    return /^\d+$/.test(text) ? Number.parseInt(text, 10) : undefined;
}

export class PlateParts extends HTMLElement {
    constructor() {
        super();
        this.className = style.list;
        // typing a number must not fire the app's hotkeys
        this.addEventListener("keydown", (e) => e.stopPropagation());
    }

    connectedCallback() {
        window.addEventListener(PLATE_EVENT, this.render);
        PubSub.default.sub("activeViewChanged", this.render);
        // parts come and go while the panel is out of sight: look again when the mouse returns
        this.parentElement?.addEventListener("pointerenter", this.renderIdle);
        this.render();
    }

    disconnectedCallback() {
        window.removeEventListener(PLATE_EVENT, this.render);
        PubSub.default.remove("activeViewChanged", this.render);
        this.watch(undefined);
        this.parentElement?.removeEventListener("pointerenter", this.renderIdle);
    }

    /** Redraws unless a box in the list is being typed in. */
    private readonly renderIdle = () => {
        if (!this.contains(document.activeElement)) this.render();
    };

    private watched?: IDocument;

    /** Follows the picked parts of the document on screen. */
    private watch(doc: IDocument | undefined) {
        if (doc === this.watched) return;
        this.watched?.selection.onNodeChanged.remove(this.renderIdle);
        this.watched = doc;
        doc?.selection.onNodeChanged.sub(this.renderIdle);
    }

    readonly render = () => {
        const doc = currentDocument();
        this.watch(this.isConnected ? doc : undefined);
        const parts = doc ? plateParts(doc) : [];
        if (!doc || parts.length === 0) {
            this.replaceChildren(
                div({ className: style.none, textContent: new Localize("print.parts.none") }),
            );
            return;
        }
        const picked = new Set(doc.selection.getSelectedNodes());
        this.replaceChildren(
            div(
                { className: style.head },
                span({ textContent: new Localize("print.parts.part") }),
                span({ textContent: new Localize("print.parts.infill") }),
                span({ textContent: new Localize("print.parts.walls") }),
                span(),
            ),
            ...parts.map((part) => this.row(doc, part, picked.has(part))),
        );
    };

    private row(doc: IDocument, part: VisualNode, picked: boolean) {
        const own = partPrintSettings(part);
        const shown = input({ type: "checkbox", title: new Localize("print.parts.print") });
        shown.checked = part.visible;
        shown.onchange = () => {
            Transaction.execute(doc, "print part", () => {
                part.visible = shown.checked;
            });
            doc.visual.update();
            this.render();
        };
        const name = span({ className: style.name, textContent: part.name, title: part.name });
        name.onclick = () => doc.selection.setSelectedNodes([part], false);
        const extra = own.topLayers ?? own.bottomLayers ?? own.supports ?? own.brim;
        const more = button({
            className: style.more,
            textContent: "⋯",
            title: new Localize("print.parts.more"),
            onclick: () => {
                if (this.open.has(part)) this.open.delete(part);
                else this.open.add(part);
                this.render();
            },
        });
        more.classList.toggle(style.set, extra !== undefined);
        const row = div(
            { className: style.row },
            label({ className: style.part }, shown, name),
            this.box(doc, part, "infill", own.infill, "%"),
            this.box(doc, part, "walls", own.walls, ""),
            more,
        );
        row.classList.toggle(style.picked, picked);
        row.classList.toggle(style.off, !part.visible);
        if (!this.open.has(part)) return row;
        const field = (title: I18nKeys, control: HTMLElement) =>
            label({ className: style.field }, span({ textContent: new Localize(title) }), control);
        return div(
            { className: style.block },
            row,
            div(
                { className: style.extra },
                field("print.parts.topLayers", this.box(doc, part, "topLayers", own.topLayers, "")),
                field("print.parts.bottomLayers", this.box(doc, part, "bottomLayers", own.bottomLayers, "")),
                field("print.parts.supports", this.choice(doc, part, "supports", own.supports)),
                field("print.parts.brim", this.choice(doc, part, "brim", own.brim)),
            ),
        );
    }

    /** The rows whose extra settings are folded open. */
    private readonly open = new Set<VisualNode>();

    /** As set in the panel, on, or off. */
    private choice(doc: IDocument, part: VisualNode, field: "supports" | "brim", value: number | undefined) {
        const list = select(
            { className: style.choice },
            option({ value: "", textContent: new Localize("print.parts.asSet") }),
            option({ value: "1", textContent: new Localize("print.parts.on") }),
            option({ value: "0", textContent: new Localize("print.parts.off") }),
        );
        list.value = value === undefined ? "" : String(value);
        list.onchange = () =>
            setPartPrintSettings(doc, [part], { [field]: list.value === "" ? null : Number(list.value) });
        return list;
    }

    private box(
        doc: IDocument,
        part: VisualNode,
        field: "infill" | "walls" | "topLayers" | "bottomLayers",
        value: number | undefined,
        unit: string,
    ) {
        const box = input({ className: style.box, type: "text", inputMode: "numeric" });
        box.value = value === undefined ? "" : String(value);
        box.placeholder = I18n.translate("print.parts.same");
        const { min, max } = PART_SETTING_LIMITS[field];
        box.title = I18n.translate("print.parts.range{0}{1}", min, max);
        box.onchange = () => {
            const typed = ownSetting(box.value);
            box.classList.toggle(style.invalid, typed === undefined);
            if (typed === undefined) return;
            setPartPrintSettings(doc, [part], { [field]: typed });
            // a value outside the limits is not kept: show what is
            const kept = partPrintSettings(part)[field];
            box.value = kept === undefined ? "" : String(kept);
        };
        return div({ className: style.cell }, box, span({ className: style.unit, textContent: unit }));
    }
}

customElements.define("kneed-plate-parts", PlateParts);
