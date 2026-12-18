// Part of the Kneed project, under the AGPL-3.0 License.
//
// Which plate the Printen panel works on, and moving parts to a plate: a project too big for
// one print is split over plates, each sliced and printed on its own.

import {
    activePlate,
    getCurrentApplication,
    I18n,
    type IDocument,
    Localize,
    PLATE_EVENT,
    PubSub,
    plateCounts,
    plateOf,
    printableNodes,
    putOnPlate,
    setActivePlate,
    Transaction,
} from "@chili3d/core";
import { button, div, label, option, select, span } from "@chili3d/element";
import style from "./printPanel.module.css";

const NEW_PLATE = "new";

const currentDocument = (): IDocument | undefined => {
    try {
        return getCurrentApplication().activeView?.document;
    } catch {
        return undefined;
    }
};

/** Shows only the active plate's parts (in the view only; the parts' own visibility stays). */
export function showPlate(document: IDocument, onlyActive: boolean) {
    const plate = activePlate(document);
    for (const node of printableNodes(document, true)) {
        const visual = document.visual.context.getVisual(node);
        if (!visual) continue;
        visual.visible = node.visible && node.parentVisible && (!onlyActive || plateOf(node) === plate);
    }
    document.visual.update();
}

/** The plates to offer: every plate with parts, the active one, and "new plate". */
export function plateChoices(document: IDocument): { plate: number; parts: number }[] {
    const counts = plateCounts(printableNodes(document, true));
    const active = activePlate(document);
    if (!counts.has(active)) counts.set(active, 0);
    return [...counts].sort(([a], [b]) => a - b).map(([plate, parts]) => ({ plate, parts }));
}

export class PlatePicker extends HTMLElement {
    private readonly picker = select({ className: style.select });
    private readonly moveButton = button({ className: style.secondary });
    private document?: IDocument;

    constructor() {
        super();
        this.className = style.field;
        this.moveButton.append(span({ textContent: new Localize("plate.moveHere") }));
        this.moveButton.onclick = () => this.moveSelection();
        this.picker.onchange = () => this.choose();
        this.append(
            label(
                { className: style.field },
                span({ textContent: new Localize("plate.title") }),
                this.picker,
            ),
            div({ className: style.buttons }, this.moveButton),
        );
    }

    connectedCallback() {
        window.addEventListener(PLATE_EVENT, this.render);
        PubSub.default.sub("activeViewChanged", this.render);
        this.render();
    }

    disconnectedCallback() {
        window.removeEventListener(PLATE_EVENT, this.render);
        PubSub.default.remove("activeViewChanged", this.render);
        if (this.document) showPlate(this.document, false);
    }

    private readonly render = () => {
        const document = currentDocument();
        if (this.document && this.document !== document) showPlate(this.document, false);
        this.document = document;
        if (!document) return;
        const choices = plateChoices(document);
        this.picker.replaceChildren(
            ...choices.map(({ plate, parts }) =>
                option({ value: String(plate), textContent: I18n.translate("plate.option", plate, parts) }),
            ),
            option({ value: NEW_PLATE, textContent: I18n.translate("plate.new") }),
        );
        this.picker.value = String(activePlate(document));
        showPlate(document, true);
    };

    private choose() {
        const document = this.document;
        if (!document) return;
        const plates = plateChoices(document).map((c) => c.plate);
        const plate = this.picker.value === NEW_PLATE ? Math.max(...plates) + 1 : Number(this.picker.value);
        // a part on another plate disappears from view, so it should not stay selected
        document.selection.clearSelection();
        setActivePlate(document, plate);
    }

    /** Puts the selected parts on the plate shown, so they print with it. */
    private moveSelection() {
        const document = this.document;
        if (!document) return;
        const nodes = document.selection.getSelectedNodes();
        if (nodes.length === 0) {
            PubSub.default.pub("showToast", "plate.selectFirst");
            return;
        }
        const plate = activePlate(document);
        Transaction.execute(document, "excute plate.moveHere", () => putOnPlate(nodes, plate));
        PubSub.default.pub("showToast", "plate.moved", plate);
        this.render();
    }
}

customElements.define("kneed-plate-picker", PlatePicker);
