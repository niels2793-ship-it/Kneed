// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n, type I18nKeys, PubSub } from "@chili3d/core";
import style from "./cursorTip.module.css";

/** Below and right of the pointer, under the snap or size label that sits right beside it. */
const OFFSET_X = 18;
const OFFSET_Y = 50;

/**
 * The first part of a prompt — "Klik de andere hoek" out of "Klik de andere hoek, of typ breedte
 * Tab hoogte, Esc om te annuleren" — which is the part that says what to do next; the rest stays
 * in the status bar.
 */
export function cursorTipText(prompt: string): string {
    return prompt.split(", ")[0].trim();
}

/**
 * Whether the pointer is over the model: the canvas, or the label layer laid over it — but not
 * the viewport's own buttons and fields, which have text of their own.
 */
function isOverViewport(target: EventTarget | null): boolean {
    if (target instanceof HTMLCanvasElement) return true;
    if (!(target instanceof Element)) return false;
    return target.closest("chili-uiview") !== null && target.closest(INTERACTIVE) === null;
}

/** The sketch editor's solve state, which it publishes through the same channel as a prompt. */
export function isSketchState(tip: string): boolean {
    return tip.startsWith("sketch.");
}

const INTERACTIVE = "button, input, select, textarea, a, [role='button']";

/**
 * Shapr3D's hint at the pointer: while a tool waits for a click, what it waits for follows the
 * pointer over the viewport, so the eye need not leave the model for the status bar. Shown only
 * over a canvas (the viewport), and only while a tool's prompt stands — the idle navigation hint
 * stays in the status bar alone.
 */
export class CursorTip {
    readonly element: HTMLElement;
    private text = "";
    private overViewport = false;

    constructor(private readonly host: Document = document) {
        this.element = host.createElement("div");
        this.element.className = style.tip;
        this.element.hidden = true;
        host.body.appendChild(this.element);
        PubSub.default.sub("statusBarTip", this.onTip);
        PubSub.default.sub("clearStatusBarTip", this.onClear);
        host.addEventListener("pointermove", this.onPointerMove, { passive: true });
    }

    private readonly onTip = (tip: I18nKeys, ...args: any[]) => {
        // a sketch's solve state ("De schets ligt helemaal vast") is a state, not a next step:
        // it stays in the status bar instead of riding along with the pointer
        this.text = isSketchState(tip) ? "" : cursorTipText(I18n.translate(tip, ...args));
        this.element.textContent = this.text;
        this.sync();
    };

    private readonly onClear = () => {
        this.text = "";
        this.sync();
    };

    private readonly onPointerMove = (event: PointerEvent) => {
        this.overViewport = isOverViewport(event.target);
        this.element.style.left = `${event.clientX + OFFSET_X}px`;
        this.element.style.top = `${event.clientY + OFFSET_Y}px`;
        this.sync();
    };

    private sync(): void {
        this.element.hidden = this.text === "" || !this.overViewport;
    }

    dispose(): void {
        PubSub.default.remove("statusBarTip", this.onTip);
        PubSub.default.remove("clearStatusBarTip", this.onClear);
        this.host.removeEventListener("pointermove", this.onPointerMove);
        this.element.remove();
    }
}
