// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { fitRibbon, markScrollEdges, wheelScroll } from "../src/ribbon/ribbon";

/**
 * A 1000 px window with one tab of groups `[full, iconOnly]` px wide; spacing tightens all by
 * 50 px. A second, hidden tab must never be touched.
 */
function ribbon(groups: [number, number][]) {
    const panel = document.createElement("div");
    const tab = document.createElement("div");
    const hidden = document.createElement("div");
    hidden.style.display = "none";
    hidden.append(document.createElement("div"));
    const elements = groups.map(([full]) => {
        const group = document.createElement("div");
        Object.defineProperty(group, "offsetWidth", { value: full });
        return group;
    });
    tab.append(...elements);
    panel.append(tab, hidden);
    const width = () =>
        groups.reduce((sum, [full, icons], i) => sum + (elements[i].classList.length ? icons : full), 0) -
        (panel.classList.contains("ribbon-compact") ? 50 : 0);
    Object.defineProperty(panel, "clientWidth", { value: 1000 });
    Object.defineProperty(panel, "scrollWidth", { get: width });
    return { panel, elements, hidden };
}

const iconGroups = (elements: HTMLElement[]) => elements.map((x) => x.classList.contains("ribbon-icons"));

describe("fitRibbon", () => {
    test("leaves a ribbon that fits alone", () => {
        const { panel, elements } = ribbon([
            [400, 200],
            [500, 300],
        ]);
        fitRibbon(panel);
        expect(panel.classList.contains("ribbon-compact")).toBe(false);
        expect(iconGroups(elements)).toEqual([false, false]);
    });

    test("tightens the spacing before it drops any words", () => {
        const { panel, elements } = ribbon([
            [500, 200],
            [530, 300],
        ]);
        fitRibbon(panel);
        expect(panel.classList.contains("ribbon-compact")).toBe(true);
        expect(iconGroups(elements)).toEqual([false, false]);
    });

    test("turns the widest groups to icons, only as many as it takes", () => {
        const { panel, elements, hidden } = ribbon([
            [300, 200],
            [600, 300],
            [400, 250],
        ]);
        fitRibbon(panel);
        // 1300 - 50 = 1250; the 600 group as icons gives 950
        expect(iconGroups(elements)).toEqual([false, true, false]);
        expect(hidden.firstElementChild?.classList.length).toBe(0);
    });

    test("when icons alone are not enough, the big buttons narrow too", () => {
        const { panel, elements } = ribbon([
            [600, 550],
            [600, 550],
        ]);
        fitRibbon(panel);
        expect(iconGroups(elements)).toEqual([true, true]);
        expect(panel.classList.contains("ribbon-narrow")).toBe(true);
    });

    test("a ribbon that fits with icons is not narrowed", () => {
        const { panel } = ribbon([
            [300, 200],
            [600, 300],
            [400, 250],
        ]);
        fitRibbon(panel);
        expect(panel.classList.contains("ribbon-narrow")).toBe(false);
    });

    test("a wider window gives the words back", () => {
        const { panel, elements } = ribbon([
            [300, 200],
            [400, 300],
        ]);
        panel.classList.add("ribbon-compact", "ribbon-narrow");
        for (const group of elements) group.classList.add("ribbon-icons");
        fitRibbon(panel);
        expect(panel.classList.contains("ribbon-compact")).toBe(false);
        expect(panel.classList.contains("ribbon-narrow")).toBe(false);
        expect(iconGroups(elements)).toEqual([false, false]);
    });
});

describe("markScrollEdges", () => {
    function scroller(scrollLeft: number) {
        const panel = document.createElement("div");
        Object.defineProperty(panel, "clientWidth", { value: 1000 });
        Object.defineProperty(panel, "scrollWidth", { value: 1300 });
        Object.defineProperty(panel, "scrollLeft", { value: scrollLeft });
        markScrollEdges(panel);
        return [panel.classList.contains("ribbon-more-left"), panel.classList.contains("ribbon-more-right")];
    }

    test.each([
        [0, [false, true]],
        [150, [true, true]],
        [300, [true, false]],
    ])("scrolled %i px: fades on the sides with more behind them", (left, expected) => {
        expect(scroller(left)).toEqual(expected);
    });

    test("a ribbon that fits has no fade", () => {
        const { panel } = ribbon([[400, 200]]);
        fitRibbon(panel);
        expect(panel.classList.contains("ribbon-more-right")).toBe(false);
    });
});

describe("wheelScroll", () => {
    function panel(scrollWidth: number) {
        const el = document.createElement("div");
        Object.defineProperty(el, "clientWidth", { value: 1000 });
        Object.defineProperty(el, "scrollWidth", { value: scrollWidth });
        let left = 0;
        Object.defineProperty(el, "scrollLeft", { get: () => left, set: (v: number) => (left = v) });
        return el;
    }

    test("the wheel scrolls an overflowing ribbon sideways", () => {
        const el = panel(1300);
        const event = new WheelEvent("wheel", { deltaY: 120, cancelable: true });
        wheelScroll(el, event);
        expect(el.scrollLeft).toBe(120);
        expect(event.defaultPrevented).toBe(true);
    });

    test("a ribbon that fits leaves the wheel alone", () => {
        const el = panel(900);
        const event = new WheelEvent("wheel", { deltaY: 120, cancelable: true });
        wheelScroll(el, event);
        expect(el.scrollLeft).toBe(0);
        expect(event.defaultPrevented).toBe(false);
    });
});
