// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { colorDistance, matchPrinterSlots } from "../src/print/colorSlots";
import type { CfsSlot } from "../src/print/slicer";

const cfs: CfsSlot[] = [
    { slot: 1, kind: "PLA", color: "#ffffff" },
    { slot: 2, kind: "PLA", color: "#101010" },
    { slot: 3, kind: "", color: "#ff0000" },
    { slot: 4, kind: "PETG", color: "#e02020" },
];

describe("matchPrinterSlots", () => {
    test("picks the slot with the closest filament", () => {
        expect(matchPrinterSlots(["#000000", "#ff0000", "#f0f0f0"], cfs)).toEqual({
            "#000000": 2,
            "#ff0000": 4,
            "#f0f0f0": 1,
        });
    });

    test("never picks an empty slot", () => {
        expect(matchPrinterSlots(["#ff0000"], cfs)["#ff0000"]).toBe(4);
    });

    test("gives two colours different slots while slots are free", () => {
        const got = matchPrinterSlots(["#ffffff", "#eeeeee"], cfs);
        expect(got["#ffffff"]).toBe(1);
        expect(got["#eeeeee"]).not.toBe(1);
    });

    test("reuses the closest slot once every slot is taken", () => {
        const one: CfsSlot[] = [{ slot: 2, kind: "PLA", color: "#000000" }];
        expect(matchPrinterSlots(["#000000", "#ffffff"], one)).toEqual({ "#000000": 2, "#ffffff": 2 });
    });

    test("gives nothing when no slot holds filament", () => {
        expect(matchPrinterSlots(["#000000"], [{ slot: 1, kind: "", color: "#000000" }])).toEqual({});
    });

    test("a colour is no distance from itself", () => {
        expect(colorDistance("#123456", "#123456")).toBe(0);
        expect(colorDistance("#000000", "#ffffff")).toBeGreaterThan(colorDistance("#000000", "#808080"));
    });
});
