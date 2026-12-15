// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type CommandKeys, PubSub } from "@chili3d/core";
import { createMockApplication } from "@chili3d/core/test-utils";
import { describe, expect, test } from "@rstest/core";
import {
    MULTI_PART_TOOLS,
    SelectionBar,
    SINGLE_PART_TOOLS,
    toolsFor,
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

    test("a button runs its command", () => {
        const bar = new SelectionBar(createMockApplication());
        bar.showTools(SINGLE_PART_TOOLS);
        const ran: CommandKeys[] = [];
        const original = PubSub.default.pub;
        PubSub.default.pub = ((event: string, key: CommandKeys) => {
            if (event === "executeCommand") ran.push(key);
        }) as typeof PubSub.default.pub;
        try {
            bar.querySelector<HTMLButtonElement>('button[data-command="modify.move"]')!.click();
        } finally {
            PubSub.default.pub = original;
        }
        expect(ran).toEqual(["modify.move"]);
    });
});
