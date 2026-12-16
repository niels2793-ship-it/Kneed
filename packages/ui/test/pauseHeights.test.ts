// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { parsePauseHeights, parseWalls } from "../src/print/slicer";

describe("parsePauseHeights", () => {
    test("reads one height, with a Dutch decimal comma", () => {
        expect(parsePauseHeights("12,4")).toEqual([12.4]);
    });

    test("reads several, parted by a semicolon or a space, sorted and once each", () => {
        expect(parsePauseHeights("12; 5 5")).toEqual([5, 12]);
    });

    test("leaves out empty, zero and non-numbers", () => {
        expect(parsePauseHeights("")).toEqual([]);
        expect(parsePauseHeights("0; abc; -3")).toEqual([]);
    });
});

describe("parseWalls", () => {
    test("reads a whole number within 1-10, and empty as the profile's own", () => {
        expect(parseWalls("3")).toBe(3);
        expect(parseWalls("25")).toBe(10);
        expect(parseWalls("0")).toBe(1);
        expect(parseWalls("")).toBeUndefined();
    });
});
