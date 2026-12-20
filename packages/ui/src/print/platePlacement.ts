// Part of the Kneed project, under the AGPL-3.0 License.
//
// Under the parts list: where the picked parts stand on the bed, as numbers that can be typed,
// and a turn by any angle. Scaling and mirroring are the same commands Ontwerpen has.

import {
    type CommandKeys,
    getCurrentApplication,
    I18n,
    type I18nKeys,
    type IDocument,
    Localize,
    movePartsTo,
    PubSub,
    placementCentre,
    turnParts,
    VisualNode,
} from "@chili3d/core";
import { button, div, input, label, span } from "@chili3d/element";
import style from "./platePlacement.module.css";

/** A typed number of mm or degrees ("12,5"); undefined when it is none. */
export function typedNumber(text: string): number | undefined {
    const clean = text.trim().replace(",", ".");
    return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : undefined;
}

const shown = (value: number) => String(Math.round(value * 100) / 100);

export class PlatePlacement extends HTMLElement {
    private readonly xInput = input({ className: style.box, type: "text", inputMode: "decimal" });
    private readonly yInput = input({ className: style.box, type: "text", inputMode: "decimal" });
    private readonly angleInput = input({ className: style.box, type: "text", inputMode: "decimal" });
    private readonly hint = div({ className: style.hint, textContent: new Localize("print.place.pick") });
    private readonly fields = div({ className: style.fields });
    private watched?: IDocument;

    constructor() {
        super();
        this.className = style.root;
        // typing a number must not fire the app's hotkeys
        this.addEventListener("keydown", (e) => e.stopPropagation());
        this.xInput.onchange = () => this.move();
        this.yInput.onchange = () => this.move();
        this.angleInput.placeholder = "0";
        this.angleInput.onchange = () => this.turn();
        const field = (title: I18nKeys, control: HTMLElement, unit: string) =>
            label(
                { className: style.field },
                span({ textContent: new Localize(title) }),
                control,
                span(unit),
            );
        const tool = (key: CommandKeys) =>
            button({
                className: style.tool,
                textContent: new Localize(`command.${key}` as I18nKeys),
                onclick: () => PubSub.default.pub("executeCommand", key),
            });
        this.fields.append(
            field("print.place.x", this.xInput, "mm"),
            field("print.place.y", this.yInput, "mm"),
            field("print.place.turn", this.angleInput, "°"),
            div({ className: style.tools }, tool("modify.scale"), tool("modify.mirror")),
        );
        this.append(this.hint, this.fields);
    }

    connectedCallback() {
        PubSub.default.sub("activeViewChanged", this.render);
        this.parentElement?.addEventListener("pointerenter", this.renderIdle);
        this.render();
    }

    disconnectedCallback() {
        PubSub.default.remove("activeViewChanged", this.render);
        this.parentElement?.removeEventListener("pointerenter", this.renderIdle);
        this.watch(undefined);
    }

    private watch(doc: IDocument | undefined) {
        if (doc === this.watched) return;
        this.watched?.selection.onNodeChanged.remove(this.render);
        this.watched = doc;
        doc?.selection.onNodeChanged.sub(this.render);
    }

    private picked(): VisualNode[] {
        const nodes = this.watched?.selection.getSelectedNodes() ?? [];
        return nodes.filter((node): node is VisualNode => node instanceof VisualNode);
    }

    private readonly renderIdle = () => {
        if (!this.contains(document.activeElement)) this.render();
    };

    /** Shows where the picked parts stand now. */
    readonly render = () => {
        this.watch(this.isConnected ? getCurrentApplication().activeView?.document : undefined);
        const centre = placementCentre(this.picked());
        this.hint.hidden = centre !== undefined;
        this.fields.hidden = centre === undefined;
        if (centre === undefined) return;
        this.xInput.value = shown(centre.x);
        this.yInput.value = shown(centre.y);
        this.angleInput.value = "";
    };

    private move() {
        const [x, y] = [typedNumber(this.xInput.value), typedNumber(this.yInput.value)];
        this.xInput.classList.toggle(style.invalid, x === undefined);
        this.yInput.classList.toggle(style.invalid, y === undefined);
        if (x === undefined || y === undefined || !this.watched) return;
        this.report(movePartsTo(this.watched, this.picked(), x, y));
    }

    private turn() {
        const degrees = typedNumber(this.angleInput.value);
        this.angleInput.classList.toggle(style.invalid, degrees === undefined);
        if (degrees === undefined || !this.watched) return;
        this.report(turnParts(this.watched, this.picked(), degrees));
    }

    private report(moved: boolean) {
        if (!moved) PubSub.default.pub("showToast", "toast.node.transformRefused");
        this.render();
    }
}

customElements.define("kneed-plate-placement", PlatePlacement);
