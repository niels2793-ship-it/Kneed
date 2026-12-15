// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type CommandKeys, PubSub } from "@chili3d/core";
import { createMockApplication } from "@chili3d/core/test-utils";
import { describe, expect, test } from "@rstest/core";
import { SELECTION_TOOLS, SelectionBar } from "../src/selectionBar/selectionBar";

describe("SelectionBar", () => {
    test("offers one button per tool and starts hidden", () => {
        const bar = new SelectionBar(createMockApplication());
        const buttons = bar.querySelectorAll("button");
        expect(buttons.length).toBe(SELECTION_TOOLS.length);
        expect(bar.hidden).toBe(true);
    });

    test("a button runs its command", () => {
        const bar = new SelectionBar(createMockApplication());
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
