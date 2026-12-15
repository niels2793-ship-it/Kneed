// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type CommandKeys,
    CommandStore,
    type IApplication,
    type IDocument,
    type INode,
    type IView,
    Localize,
    PubSub,
    VisualNode,
} from "@chili3d/core";
import { button, createIcon, span } from "@chili3d/element";
import style from "./selectionBar.module.css";

/** The tools Shapr3D-style offers right where you are once a part is picked. */
export const SELECTION_TOOLS: CommandKeys[] = [
    "modify.move",
    "modify.rotate",
    "modify.mirror",
    "modify.array",
    "modify.deleteNode",
];

/** Shows a row of tools for the picked parts while nothing else runs; hides itself otherwise. */
export class SelectionBar extends HTMLElement {
    private document?: IDocument;

    constructor(readonly app: IApplication) {
        super();
        this.className = style.root;
        this.append(...SELECTION_TOOLS.map((key) => this.tool(key)));
        this.hidden = true;
    }

    private tool(key: CommandKeys) {
        const icon = createIcon(CommandStore.getComandData(key)?.icon ?? "icon-select");
        icon.classList.add(style.icon);
        return button(
            {
                className: style.tool,
                dataset: { command: key },
                onclick: () => PubSub.default.pub("executeCommand", key),
            },
            icon,
            span({ textContent: new Localize(`command.${key}`) }),
        );
    }

    connectedCallback() {
        PubSub.default.sub("activeViewChanged", this.onActiveViewChanged);
        this.app.onPropertyChanged(this.onAppChanged);
        this.onActiveViewChanged(this.app.activeView);
    }

    disconnectedCallback() {
        PubSub.default.remove("activeViewChanged", this.onActiveViewChanged);
        this.app.removePropertyChanged(this.onAppChanged);
        this.watch(undefined);
    }

    private readonly onActiveViewChanged = (view: IView | undefined) => {
        this.watch(view?.document);
        this.update();
    };

    private readonly onAppChanged = (property: keyof IApplication) => {
        if (property === "executingCommand") this.update();
    };

    private readonly onSelection = () => this.update();

    private watch(document: IDocument | undefined) {
        this.document?.selection.onNodeChanged.remove(this.onSelection);
        this.document = document;
        this.document?.selection.onNodeChanged.sub(this.onSelection);
    }

    private update() {
        const nodes: INode[] = this.document?.selection.getSelectedNodes() ?? [];
        const parts = nodes.filter((node) => node instanceof VisualNode);
        this.hidden = parts.length === 0 || this.app.executingCommand !== undefined;
    }
}

customElements.define("kneed-selection-bar", SelectionBar);
