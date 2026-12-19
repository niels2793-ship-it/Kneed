// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IDocument, type INode, Localize } from "@chili3d/core";
import { div, span } from "@chili3d/element";
import style from "./viewport.module.css";

/** The keys that start something on an empty bed, with what they make. */
const START_KEYS = [
    ["K", "command.sketch.create"],
    ["R", "command.create.rect"],
    ["C", "command.create.circle"],
] as const;

/** True while the document holds nothing at all: the moment a first-time hint helps. */
export function isEmptyDocument(document: IDocument): boolean {
    const root: INode | undefined = document.modelManager.rootNode;
    return (root as unknown as { count?: number } | undefined)?.count === 0;
}

/**
 * A quiet hint on an empty bed — which key makes what, and that a file can be dropped in —
 * gone as soon as the first part or sketch exists (and while a tool runs), back when the last
 * is removed.
 */
export class EmptyHint {
    readonly element: HTMLElement;

    constructor(private readonly document: IDocument) {
        this.element = div(
            { className: style.emptyHint },
            div(
                // drawing shortcuts have no place on the slicer's page; the drop line below stays
                { className: style.emptyHintKeys },
                ...START_KEYS.map(([key, name]) =>
                    span(
                        { className: style.emptyHintKey },
                        span({ className: style.kbd, textContent: key }),
                        span({ textContent: new Localize(name) }),
                    ),
                ),
            ),
            div({ className: style.emptyHintDrop, textContent: new Localize("viewport.emptyHint.drop") }),
        );
        const keys = this.element.firstElementChild;
        if (keys instanceof HTMLElement) keys.dataset["designOnly"] = "";
    }

    /** Hidden while a tool runs, so it never sits under what is being drawn. */
    readonly refresh = () => {
        const busy = this.document.application?.executingCommand !== undefined;
        this.element.style.display = isEmptyDocument(this.document) && !busy ? "" : "none";
    };

    private readonly onApplicationChanged = (property: PropertyKey) => {
        if (property === "executingCommand") this.refresh();
    };

    attach() {
        this.document.modelManager.addNodeObserver(this.refresh);
        this.document.application?.onPropertyChanged?.(this.onApplicationChanged);
        this.refresh();
    }

    detach() {
        this.document.modelManager.removeNodeObserver(this.refresh);
        this.document.application?.removePropertyChanged?.(this.onApplicationChanged);
    }
}
