// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { assignSlots, SLOT_COUNT } from "../src/print/colorSlots";

describe("assignSlots", () => {
    test("gives new colours the lowest free slots", () => {
        expect(assignSlots(["#ff0000", "#00ff00"], {})).toEqual({ "#ff0000": 1, "#00ff00": 2 });
    });

    test("keeps a slot chosen before and fills around it", () => {
        expect(assignSlots(["#ff0000", "#00ff00"], { "#00ff00": 1 })).toEqual({
            "#ff0000": 2,
            "#00ff00": 1,
        });
    });

    test("ignores a stored slot out of range", () => {
        expect(assignSlots(["#ff0000"], { "#ff0000": 9 })).toEqual({ "#ff0000": 1 });
    });

    test("shares the last slot once all are used", () => {
        const colors = ["#1", "#2", "#3", "#4", "#5"];
        expect(assignSlots(colors, {})["#5"]).toBe(SLOT_COUNT);
    });
});
