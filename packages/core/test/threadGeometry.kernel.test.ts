// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { type IFace, type IShape, Plane, ShapeTypes, XYZ } from "../src";
import {
    boltAndNut,
    METRIC_SIZES,
    nearestMetric,
    nutOffset,
    THREAD_CLEARANCE,
    threadAlong,
    threadCutTool,
    threadedRod,
    threadPlug,
    threadSeat,
} from "../src/print/threadGeometry";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

const M8 = METRIC_SIZES.find((m) => m.size === "M8")!;
const round = (v: number) => Math.round(v * 100) / 100 + 0;

describe("threadedRod", () => {
    test("an M8 rod lies between the minor and the major cylinder, cut to length", () => {
        const rod = threadedRod(factory, M8, 20, 0);
        const box = rod.boundingBox()!;
        expect([round(box.min.z), round(box.max.z)]).toEqual([0, 20]);
        expect(round(box.max.x)).toBeLessThanOrEqual(4.01);
        const minor = Math.PI * (4 - 0.6134 * 1.25) ** 2 * 20;
        const major = Math.PI * 4 ** 2 * 20;
        expect(rod.volume()).toBeGreaterThan(minor);
        expect(rod.volume()).toBeLessThan(major);
    }, 60_000);
});

describe("boltAndNut", () => {
    test("builds a bolt on its head and a nut beside it with a threaded hole", () => {
        const built = boltAndNut(factory, M8, 16, { bolt: true, nut: true });
        expect(built.isOk).toBe(true);
        const { bolt, nut } = built.value;
        const boltBox = bolt!.boundingBox()!;
        expect(round(boltBox.min.z)).toBe(0);
        expect(round(boltBox.max.z)).toBeCloseTo(0.7 * 8 + 16, 1);
        const nutBox = nut!.boundingBox()!;
        expect(round(nutBox.max.z)).toBeCloseTo(0.8 * 8, 1);
        expect((nutBox.min.x + nutBox.max.x) / 2).toBeCloseTo(nutOffset(M8), 1);
        // the hole: less material than a solid hex, more than a hex with a major-diameter bore
        const hexArea = (Math.sqrt(3) / 2) * 13 * 13;
        const solid = hexArea * 6.4;
        const bored = solid - Math.PI * (4 + THREAD_CLEARANCE) ** 2 * 6.4;
        expect(nut!.volume()).toBeLessThan(solid);
        expect(nut!.volume()).toBeGreaterThan(bored);
        // a slicer needs closed, valid solids
        expect(bolt!.checkShape()).toBe(true);
        expect(nut!.checkShape()).toBe(true);
    }, 60_000);
});

describe("threading a face", () => {
    const Z = new XYZ({ x: 0, y: 0, z: 1 });
    const cylinderFace = (shape: IShape) =>
        (shape.findSubShapes(ShapeTypes.face) as IFace[]).find((face) => threadSeat(face) !== undefined)!;

    test("a 7 mm hole through a block reads as an M8 hole and gets cut", () => {
        const block = factory.box(Plane.XY, 30, 30, 20).value;
        const hole = factory.cylinder(Z, new XYZ({ x: 15, y: 15, z: -1 }), 3.5, 22).value;
        const part = factory.booleanCut([block], [hole]).value;
        const seat = threadSeat(cylinderFace(part))!;
        expect(seat.inside).toBe(true);
        expect(round(seat.radius)).toBe(3.5);
        expect(round(seat.length)).toBe(20);
        expect(nearestMetric(seat).size).toBe("M8");

        const tool = threadCutTool(factory, seat, nearestMetric(seat));
        expect(tool.isOk).toBe(true);
        const threaded = factory.booleanCut([part], [tool.value]).value;
        expect(threaded.volume()).toBeLessThan(part.volume());
        expect(threaded.volume()).toBeGreaterThan(part.volume() - Math.PI * (4.2 ** 2 - 3.5 ** 2) * 20);
        expect(threaded.checkShape()).toBe(true);
    }, 60_000);

    test("an 8 mm pin reads as an M8 pin and gets a thread cut into it", () => {
        const pin = factory.cylinder(new XYZ({ x: 1, y: 0, z: 0 }), XYZ.zero, 4, 15).value;
        const seat = threadSeat(cylinderFace(pin))!;
        expect(seat.inside).toBe(false);
        expect(nearestMetric(seat).size).toBe("M8");
        expect(Math.abs(seat.axis.x)).toBeCloseTo(1);

        const tool = threadCutTool(factory, seat, nearestMetric(seat));
        expect(tool.isOk).toBe(true);
        const threaded = factory.booleanCut([pin], [tool.value]).value;
        const minor = Math.PI * (4 - 0.6134 * 1.25) ** 2 * 15;
        expect(threaded.volume()).toBeLessThan(pin.volume());
        expect(threaded.volume()).toBeGreaterThan(minor);
        expect(threaded.checkShape()).toBe(true);
    }, 60_000);

    test("an 8 mm hole reads as M8, is filled and gets a whole M8 x 1 thread", () => {
        const block = factory.box(Plane.XY, 30, 30, 20).value;
        const hole = factory.cylinder(Z, new XYZ({ x: 15, y: 15, z: -1 }), 4, 22).value;
        const part = factory.booleanCut([block], [hole]).value;
        const seat = threadSeat(cylinderFace(part))!;
        expect(nearestMetric(seat).size).toBe("M8");

        const plug = threadPlug(factory, seat);
        expect(plug.isOk && plug.value !== undefined).toBe(true);
        const filled = factory.booleanFuse([part], [plug.value!], true).value;
        expect(round(filled.volume())).toBeCloseTo(30 * 30 * 20, 0);
        const choice = { metric: M8, pitch: 1, clearance: 0.2, leftHand: false };
        const threaded = factory.booleanCut([filled], [threadCutTool(factory, seat, choice).value]).value;
        // more wall is left than the drawn 8 mm hole had: the thread's ridges stand inside it
        expect(threaded.volume()).toBeGreaterThan(part.volume() + 50);
        expect(threaded.volume()).toBeLessThan(filled.volume() - Math.PI * 3.4 ** 2 * 20);
        expect(threaded.checkShape()).toBe(true);
    }, 60_000);

    test("a left-hand thread is the right-hand one mirrored", () => {
        const frame = { origin: XYZ.zero, axis: Z, xDir: new XYZ({ x: 1, y: 0, z: 0 }) };
        const right = threadAlong(factory, M8, 12, frame);
        const left = threadAlong(factory, M8, 12, frame, 0, true);
        expect(left.volume()).toBeCloseTo(right.volume(), 1);
        expect(left.checkShape()).toBe(true);
        const both = factory.booleanCommon([right], [left]).value;
        expect(both.volume()).toBeLessThan(right.volume() - 1);
    }, 60_000);

    test("a pin needs no filling", () => {
        const pin = factory.cylinder(Z, XYZ.zero, 4, 10).value;
        const plug = threadPlug(factory, threadSeat(cylinderFace(pin))!);
        expect(plug.isOk && plug.value).toBeUndefined();
    });

    test("a flat face is no seat", () => {
        const block = factory.box(Plane.XY, 10, 10, 10).value;
        expect(threadSeat((block.findSubShapes(ShapeTypes.face) as IFace[])[0])).toBeUndefined();
    });
});
