// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type I18nKeys, type IApplication, Localize } from "@chili3d/core";
import { div, span } from "@chili3d/element";
import { isDatumEntityId, type SketchData } from "../sketchModel";
import style from "./sketchStartHint.module.css";

/** The keys that draw something in a fresh sketch, with what they draw. */
const DRAW_KEYS: readonly (readonly [string, I18nKeys])[] = [
    ["L", "command.create.line"],
    ["R", "command.create.rect"],
    ["C", "command.create.circle"],
    ["A", "command.sketch.drawArc"],
];

/** True while a sketch holds nothing of its own: only the datum origin and axes. */
export function isEmptySketch(data: SketchData): boolean {
    return data.entities.every((entity) => isDatumEntityId(entity.id)) && !data.externalRefs?.length;
}

/**
 * The empty sketch's counterpart of the empty bed's hint: which key draws what, and that a
 * size can be typed. Gone once the first line exists, and while a tool is drawing.
 */
export class SketchStartHint {
    readonly element: HTMLElement;

    constructor(
        private readonly host: HTMLElement | undefined,
        private readonly application: IApplication,
        private readonly data: () => SketchData,
    ) {
        this.element = div(
            { className: style.hint },
            div(
                { className: style.keys },
                ...DRAW_KEYS.map(([key, name]) =>
                    span(
                        { className: style.key },
                        span({ className: style.kbd, textContent: key }),
                        span({ textContent: new Localize(name) }),
                    ),
                ),
            ),
            div({ className: style.typing, textContent: new Localize("sketch.startHint.typing") }),
        );
        // drawing keys mean nothing while printing
        this.element.dataset["designOnly"] = "";
        host?.append(this.element);
        application.onPropertyChanged(this.onApplicationChanged);
        this.refresh();
    }

    readonly refresh = () => {
        const busy = this.application.executingCommand !== undefined;
        this.element.style.display = isEmptySketch(this.data()) && !busy ? "" : "none";
    };

    private readonly onApplicationChanged = (property: PropertyKey) => {
        if (property === "executingCommand") this.refresh();
    };

    dispose() {
        this.application.removePropertyChanged(this.onApplicationChanged);
        this.element.remove();
    }
}
