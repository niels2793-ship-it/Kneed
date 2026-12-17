// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { checkStl, copiesPerBed, fitsBed, needsSupports, overhangTriangles } from "../src/print/printCheck";
import { filamentCost, matchLayerHeight, matchMaterial } from "../src/print/printSettings";

type Tri = number[];

function stl(triangles: Tri[]): Uint8Array {
    const bytes = new Uint8Array(84 + triangles.length * 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, triangles.length, true);
    triangles.forEach((t, i) => {
        t.forEach((v, j) => view.setFloat32(84 + i * 50 + 12 + j * 4, v, true));
    });
    return bytes;
}

/** A 10 × 10 square at height z, wound to face down (normal -z). */
function downSquare(z: number): Tri[] {
    return [
        [0, 0, z, 0, 10, z, 10, 10, z],
        [0, 0, z, 10, 10, z, 10, 0, z],
    ];
}

describe("checkStl", () => {
    test("a face resting on the bed is not an overhang", () => {
        const check = checkStl(stl(downSquare(0)));
        expect(check).not.toBeUndefined();
        expect(check!.overhangArea).toBe(0);
        expect(check!.totalArea).toBeCloseTo(100);
    });

    test("a downward face above the bed is an overhang", () => {
        const check = checkStl(stl([...downSquare(0), ...downSquare(20)]));
        expect(check!.overhangArea).toBeCloseTo(100);
        expect(check!.size).toEqual([10, 10, 20]);
        expect(needsSupports(check!)).toBe(false);
    });

    test("an upward face above the bed is not an overhang", () => {
        const up: Tri[] = [[0, 0, 20, 10, 10, 20, 0, 10, 20]];
        const check = checkStl(stl([...downSquare(0), ...up]));
        expect(check!.overhangArea).toBe(0);
    });

    test("hands back exactly the overhanging triangles", () => {
        const triangles = overhangTriangles(stl([...downSquare(0), ...downSquare(20)]));
        expect(triangles.length).toBe(18);
        expect(Array.from(triangles).filter((_, i) => i % 3 === 2)).toEqual([20, 20, 20, 20, 20, 20]);
    });

    test("rejects a truncated file", () => {
        const bytes = stl(downSquare(0));
        expect(checkStl(bytes.slice(0, 120))).toBeUndefined();
    });
});

describe("fitsBed", () => {
    const bed = { width: 220, depth: 220 };

    test.each([
        [[200, 100, 50], undefined, true],
        [[230, 100, 50], undefined, false],
        [[100, 200, 300], 250, false],
        [[100, 200, 240], 250, true],
    ] as const)("size %j, height %s → %s", (size, height, fits) => {
        expect(fitsBed([...size] as [number, number, number], bed, height)).toBe(fits);
    });

    test("a long part fits when turned on a long bed", () => {
        expect(fitsBed([100, 300, 10], { width: 350, depth: 200 })).toBe(true);
    });
});

describe("matchMaterial", () => {
    const names = [
        "Bambu PETG @K2",
        "Generic PLA CF @K2",
        "Generic PLA @K2",
        "Generic PETG @K2",
        "Creality Hyper PLA @K2",
        "CR-PETG @K2",
    ];

    test.each([
        ["PLA", 4],
        ["petg", 5],
        ["PLA-CF", 1],
        ["Hyper", 4],
        ["ASA", -1],
        ["", -1],
    ])("%s picks profile %i", (material, expected) => {
        expect(matchMaterial(names, material)).toBe(expected);
    });
});

describe("matchLayerHeight", () => {
    const names = [
        "0.08mm HueForge @Creality K2 0.4 nozzle",
        "0.08mm SuperDetail @Creality K2 0.4 nozzle",
        "0.12mm Detail @Creality K2 0.4 nozzle",
        "0.16mm Optimal @Creality K2 0.4 nozzle",
        "0.20mm Standard @Creality K2 0.4 nozzle",
        "0.24mm Draft @Creality K2 0.4 nozzle",
        "Custom profile",
    ];

    test.each([
        [0.12, 2],
        [0.2, 4],
        [0.3, 5],
        [0.05, 0],
        [0.17, 3],
    ])("%f mm picks profile %i", (mm, expected) => {
        expect(matchLayerHeight(names, mm)).toBe(expected);
    });

    test("prefers a standard profile on a tie", () => {
        expect(matchLayerHeight(["0.20mm Speed @K2", "0.20mm Standard @K2"], 0.2)).toBe(1);
    });

    test("finds nothing without layer heights", () => {
        expect(matchLayerHeight(["Custom"], 0.2)).toBe(-1);
    });
});

describe("filamentCost", () => {
    test("prices grams at the price per kilogram", () => {
        expect(filamentCost(250, 20)).toBeCloseTo(5);
    });

    test("never turns a negative price into a refund", () => {
        expect(filamentCost(250, -20)).toBe(0);
    });
});

describe("copiesPerBed", () => {
    const bed = { width: 260, depth: 260 };

    test("counts a plain grid with the slicer's spacing", () => {
        // (260 + 6) / (40 + 6) = 5 per row, 5 rows
        expect(copiesPerBed([40, 40, 10], bed)).toBe(25);
    });

    test("turns a long part the way that fits more", () => {
        expect(copiesPerBed([200, 50, 10], { width: 260, depth: 120 })).toBe(2);
        expect(copiesPerBed([50, 200, 10], { width: 260, depth: 120 })).toBe(2);
    });

    test("one part that only just fits counts as one", () => {
        expect(copiesPerBed([250, 250, 10], bed)).toBe(1);
    });
});
