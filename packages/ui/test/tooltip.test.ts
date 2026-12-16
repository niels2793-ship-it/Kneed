// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

rs.mock("../src/tooltip.module.css", () => ({ default: { tooltip: "tt", key: "tt-key" } }));

import { installTooltips, TOOLTIP_DELAY } from "../src/tooltip";

function setup() {
    const root = document.createElement("div");
    const button = document.createElement("button");
    button.title = "Extrude (E)";
    const icon = document.createElement("span");
    button.append(icon);
    const outside = document.createElement("div");
    root.append(button, outside);
    document.body.append(root);
    const bubble = installTooltips(root);
    return { root, button, icon, outside, bubble };
}

const over = (target: Element, relatedTarget?: Element) =>
    target.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget }));
const out = (target: Element, relatedTarget?: Element) =>
    target.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget }));

describe("installTooltips", () => {
    beforeEach(() => {
        rs.useFakeTimers();
    });
    afterEach(() => {
        rs.useRealTimers();
        document.body.replaceChildren();
    });

    test("shows the name with the shortcut set apart after a short rest", () => {
        const { button, icon, bubble } = setup();
        over(icon);
        expect(bubble.hidden).toBe(true);
        // the OS tooltip must not show as well
        expect(button.title).toBe("");

        rs.advanceTimersByTime(TOOLTIP_DELAY);
        expect(bubble.hidden).toBe(false);
        expect(bubble.firstChild?.textContent).toBe("Extrude");
        expect(bubble.querySelector(".tt-key")?.textContent).toBe("E");
    });

    test("hands the title back when the pointer leaves", () => {
        const { button, icon, outside, bubble } = setup();
        over(icon);
        rs.advanceTimersByTime(TOOLTIP_DELAY);
        out(icon, outside);
        expect(bubble.hidden).toBe(true);
        expect(button.title).toBe("Extrude (E)");
    });

    test("moving within the control keeps it", () => {
        const { button, icon, bubble } = setup();
        over(button);
        out(button, icon);
        over(icon, button);
        rs.advanceTimersByTime(TOOLTIP_DELAY);
        expect(bubble.hidden).toBe(false);
    });

    test("a click hides it before it shows", () => {
        const { button, icon, bubble } = setup();
        over(icon);
        icon.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        rs.advanceTimersByTime(TOOLTIP_DELAY);
        expect(bubble.hidden).toBe(true);
        expect(button.title).toBe("Extrude (E)");
    });

    test("a title without a shortcut shows as plain text", () => {
        const { button, icon, bubble } = setup();
        button.title = "Home";
        over(icon);
        rs.advanceTimersByTime(TOOLTIP_DELAY);
        expect(bubble.textContent).toBe("Home");
        expect(bubble.querySelector(".tt-key")).toBeNull();
    });
});
