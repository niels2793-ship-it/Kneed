// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { Plane } from "../src";
import {
    addPegs,
    drillPinHoles,
    PEG_SHORT,
    PIN,
    pinPoints,
    pinShapes,
    SPLIT_GAP,
    splitPlan,
    splitShape,
} from "../src/print/splitForBed";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

describe("split for the bed", () => {
    test.each([
        [[100, 50, 20], 250, undefined],
        [[300, 50, 20], 250, { axis: 0, pieces: 2 }],
        [[50, 600, 20], 250, { axis: 1, pieces: 3 }],
        [[50, 50, 500], 250, { axis: 2, pieces: 2 }],
        [[250, 50, 20], 250, undefined],
    ] as const)("plan for %j within %i", (size, max, expected) => {
        expect(splitPlan(size, max)).toEqual(expected);
    });

    test("cuts a 300 mm bar into two 150 mm pieces with a gap between them", () => {
        const bar = factory.box(Plane.XY, 300, 40, 10).value;
        const pieces = splitShape(factory, bar, { axis: 0, pieces: 2 });
        expect(pieces.isOk).toBe(true);
        const boxes = pieces.value.map((piece) => piece.boundingBox());
        expect(boxes[0].max.x - boxes[0].min.x).toBeCloseTo(150, 0);
        expect(boxes[1].max.x - boxes[1].min.x).toBeCloseTo(150, 0);
        expect(boxes[1].min.x - boxes[0].max.x).toBeCloseTo(SPLIT_GAP, 0);
        expect(boxes[0].max.y - boxes[0].min.y).toBeCloseTo(40, 0);
    });

    test("drills two pin holes across the cut of a wide bar, one of each half deep on both sides", () => {
        const bar = factory.box(Plane.XY, 300, 40, 10).value;
        const plan = { axis: 0, pieces: 2 } as const;
        const points = pinPoints(bar, 0, 150);
        expect(points).toHaveLength(2);
        expect(points.every((point) => point.x === 150 && point.z > 3 && point.z < 7)).toBe(true);
        expect(Math.abs(points[0].y - points[1].y)).toBeGreaterThan(20);

        const drilled = drillPinHoles(factory, bar, plan);
        expect(drilled.isOk).toBe(true);
        expect(drilled.value.pins).toBe(2);
        const hole = Math.PI * (PIN.hole / 2) ** 2 * 2 * PIN.depth;
        expect(drilled.value.shape.volume()).toBeCloseTo(300 * 40 * 10 - 2 * hole, 0);
        const pieces = splitShape(factory, drilled.value.shape, plan).value;
        expect(pieces[0].volume()).toBeCloseTo(150 * 40 * 10 - hole, 0);
    });

    test("fixed pins: the piece below carries them, the piece above has the holes", () => {
        const bar = factory.box(Plane.XY, 300, 40, 10).value;
        const plan = { axis: 0, pieces: 2 } as const;
        const drilled = drillPinHoles(factory, bar, plan, true).value;
        expect(drilled.pins).toBe(2);
        expect(drilled.cuts[0]).toHaveLength(2);
        const hole = Math.PI * (PIN.hole / 2) ** 2 * PIN.depth;
        const peg = Math.PI * (PIN.pin / 2) ** 2 * (PIN.depth - PEG_SHORT);
        const pieces = splitShape(factory, drilled.shape, plan).value;
        expect(pieces[0].volume()).toBeCloseTo(150 * 40 * 10, 0);
        const pegged = addPegs(factory, pieces, plan, drilled.cuts).value;
        expect(pegged[0].volume()).toBeCloseTo(150 * 40 * 10 + 2 * peg, 0);
        expect(pegged[0].boundingBox().max.x).toBeCloseTo(150 + PIN.depth - PEG_SHORT, 1);
        expect(pegged[1].volume()).toBeCloseTo(150 * 40 * 10 - 2 * hole, 0);
        expect(pegged[0].checkShape()).toBe(true);
    });

    test("finds no room for a pin in a cut too thin to hold one", () => {
        const strip = factory.box(Plane.XY, 300, 40, 2).value;
        expect(pinPoints(strip, 0, 150)).toEqual([]);
        expect(drillPinHoles(factory, strip, { axis: 0, pieces: 2 }).value.pins).toBe(0);
    });

    test("lays the loose pins down in a row in front of the part, each fitting the holes", () => {
        const pins = pinShapes(factory, 2, { min: { x: 0, y: 0, z: 0 } }).value;
        expect(pins).toHaveLength(2);
        const box = pins[0].boundingBox();
        expect(box.min.z).toBeCloseTo(0, 1);
        expect(box.max.x - box.min.x).toBeCloseTo(2 * PIN.depth - 1, 1);
        expect(box.max.y).toBeLessThan(0);
        expect(pins[1].boundingBox().max.y).toBeLessThan(box.min.y);
    });
});
