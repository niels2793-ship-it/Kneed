// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import {
    boltAndNut,
    METRIC_SIZES,
    nutOffset,
    THREAD_CLEARANCE,
    threadedRod,
} from "../../../src/commands/create/threadGeometry";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../../../wasm/lib/chili-wasm.wasm")),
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
