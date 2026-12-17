// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, type CommandKeys, I18n, PubSub } from "@chili3d/core";
import { createMockApplication } from "@chili3d/core/test-utils";
import { describe, expect, test } from "@rstest/core";
import {
    formatSize,
    formatVolume,
    MULTI_PART_TOOLS,
    SelectionBar,
    SINGLE_PART_TOOLS,
    splitTools,
    toolsFor,
    VISIBLE_TOOLS,
} from "../src/selectionBar/selectionBar";

describe("SelectionBar", () => {
    test("starts hidden and empty", () => {
        const bar = new SelectionBar(createMockApplication());
        expect(bar.hidden).toBe(true);
        expect(bar.querySelectorAll("button").length).toBe(0);
    });

    test("shapes one part, combines several", () => {
        expect(toolsFor(1)).toBe(SINGLE_PART_TOOLS);
        expect(toolsFor(1)).toContain("feature.pressPull");
        expect(toolsFor(2)).toBe(MULTI_PART_TOOLS);
        expect(toolsFor(3)).toContain("feature.fuse");
    });

    test("the colour row names each filament in the user's language and ends in a free picker", () => {
        const bar = new SelectionBar(createMockApplication());
        bar.showTools(SINGLE_PART_TOOLS);
        const swatches = [...bar.querySelectorAll<HTMLButtonElement>("button")].filter(
            (x) => x.style.backgroundColor !== "",
        );
        expect(swatches).toHaveLength(8);
        expect(swatches[3].title).toBe(I18n.translate("filament.red"));
        const picker = bar.querySelector<HTMLInputElement>('input[type="color"]');
        expect(picker).not.toBeNull();
        expect(picker!.title).toBe(I18n.translate("filament.custom"));
    });

    test("a button runs its command", () => {
        const bar = new SelectionBar(createMockApplication());
        bar.showTools(SINGLE_PART_TOOLS);
        const ran: CommandKeys[] = [];
        const original = PubSub.default.pub;
        PubSub.default.pub = ((event: string, key: CommandKeys) => {
            if (event === "executeCommand") ran.push(key);
        }) as typeof PubSub.default.pub;
        try {
            bar.querySelector<HTMLButtonElement>('button[data-command="modify.moveArrows"]')!.click();
        } finally {
            PubSub.default.pub = original;
        }
        expect(ran).toEqual(["modify.moveArrows"]);
    });

    test.each([
        [2000, false],
        [400, true],
    ])("in a view %i px wide, labels hidden: %s", (viewWidth, compact) => {
        const view = document.createElement("div");
        Object.defineProperty(view, "clientWidth", { value: viewWidth });
        const bar = new SelectionBar(createMockApplication());
        view.append(bar);
        bar.showTools(SINGLE_PART_TOOLS);
        Object.defineProperty(bar, "scrollWidth", { value: 1000 });

        bar.fit();

        const tool = bar.querySelector<HTMLButtonElement>('button[data-command="modify.moveArrows"]')!;
        expect(tool).not.toBeNull();
        // icons only: the name moves to the tooltip
        expect(tool.hasAttribute("title")).toBe(compact);
        expect(bar.classList.length).toBe(compact ? 2 : 1);
        view.remove();
    });
});

describe("formatVolume", () => {
    test.each([
        [[24000], "24 cm³"],
        [[1234], "1.23 cm³"],
        [[1000, 500.4], "1.5 cm³"],
    ])("sums %p mm³ into %s", (volumes, text) => {
        expect(formatVolume(volumes)).toBe(text);
    });

    test("says nothing when a part is no closed solid", () => {
        expect(formatVolume([24000, 0])).toBe("");
        expect(formatVolume([])).toBe("");
    });
});

describe("formatSize", () => {
    test("gives the size of the box in millimetres, to a tenth", () => {
        const box = new BoundingBox({ x: 10, y: 0, z: 0 }, { x: 50, y: 20.04, z: 15.25 });

        expect(formatSize(box)).toBe("40 × 20 × 15.3 mm");
    });

    test("says nothing without a box", () => {
        expect(formatSize(undefined)).toBe("");
    });
});

describe("SelectionBar overflow", () => {
    test("keeps the bar short: the rest of the tools sit behind Meer", () => {
        const [inBar, rest] = splitTools(SINGLE_PART_TOOLS);
        expect(inBar).toHaveLength(VISIBLE_TOOLS);
        expect([...inBar, ...rest]).toEqual(SINGLE_PART_TOOLS);
    });

    test("one leftover tool stays in the bar instead of a list of one", () => {
        const tools = SINGLE_PART_TOOLS.slice(0, VISIBLE_TOOLS + 1);
        expect(splitTools(tools)).toEqual([tools, []]);
    });

    test("Meer opens the list, and a tool in it runs its command and closes it", () => {
        const bar = new SelectionBar(createMockApplication());
        bar.showTools(SINGLE_PART_TOOLS);
        const more = bar.querySelector<HTMLButtonElement>('button[data-command="more"]')!;
        expect(more).not.toBeNull();
        const item = bar.querySelector<HTMLButtonElement>('button[data-command="modify.deleteNode"]')!;
        const menu = item.parentElement!;
        expect(menu.hidden).toBe(true);
        more.click();
        expect(menu.hidden).toBe(false);

        const ran: CommandKeys[] = [];
        const original = PubSub.default.pub;
        PubSub.default.pub = ((event: string, key: CommandKeys) => {
            if (event === "executeCommand") ran.push(key);
        }) as typeof PubSub.default.pub;
        try {
            item.click();
        } finally {
            PubSub.default.pub = original;
        }
        expect(ran).toEqual(["modify.deleteNode"]);
        expect(menu.hidden).toBe(true);
    });
});
