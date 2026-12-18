// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { PubSub } from "@chili3d/core";
import { CursorTip, cursorTipText } from "../src/statusbar/cursorTip";

function moveOver(target: EventTarget, x: number, y: number) {
    const event = new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true });
    target.dispatchEvent(event);
}

describe("CursorTip", () => {
    test("keeps the part of a prompt that says what to do", () => {
        expect(cursorTipText("Klik de andere hoek, of typ breedte Tab hoogte, Esc om te annuleren")).toBe(
            "Klik de andere hoek",
        );
        expect(cursorTipText("Selecteer vlakken")).toBe("Selecteer vlakken");
    });

    test("leaves a sketch's solve state in the status bar", () => {
        const tip = new CursorTip();
        const canvas = document.createElement("canvas");
        document.body.appendChild(canvas);
        try {
            moveOver(canvas, 100, 50);
            PubSub.default.pub("statusBarTip", "prompt.pickFistPoint");
            expect(tip.element.hidden).toBe(false);
            PubSub.default.pub("statusBarTip", "sketch.dofs{0}", 3);
            expect(tip.element.hidden).toBe(true);
        } finally {
            tip.dispose();
            canvas.remove();
        }
    });

    test("follows the pointer over the viewport while a tool's prompt stands", () => {
        const tip = new CursorTip();
        const canvas = document.createElement("canvas");
        document.body.appendChild(canvas);
        try {
            PubSub.default.pub("statusBarTip", "prompt.pickFistPoint");
            expect(tip.element.hidden).toBe(true); // not over the viewport yet
            moveOver(canvas, 100, 50);
            expect(tip.element.hidden).toBe(false);
            expect(tip.element.textContent).toBe("prompt.pickFistPoint");
            expect(tip.element.style.left).toBe("118px");
            expect(tip.element.style.top).toBe("100px");

            moveOver(document.body, 5, 5); // off the viewport: the panels have their own text
            expect(tip.element.hidden).toBe(true);

            moveOver(canvas, 100, 50);
            PubSub.default.pub("clearStatusBarTip");
            expect(tip.element.hidden).toBe(true); // the tool is done
        } finally {
            tip.dispose();
            canvas.remove();
        }
    });
});

describe("CursorTip over the viewport's own layers", () => {
    test("shows over the label layer, not over the viewport's buttons", () => {
        const tip = new CursorTip();
        const view = document.createElement("chili-uiview");
        const layer = document.createElement("div");
        const button = document.createElement("button");
        view.append(layer, button);
        document.body.appendChild(view);
        try {
            PubSub.default.pub("statusBarTip", "prompt.pickFistPoint");
            moveOver(layer, 10, 10);
            expect(tip.element.hidden).toBe(false);
            moveOver(button, 10, 10);
            expect(tip.element.hidden).toBe(true);
        } finally {
            tip.dispose();
            view.remove();
        }
    });
});
