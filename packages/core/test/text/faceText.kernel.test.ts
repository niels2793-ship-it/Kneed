// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { afterAll, beforeAll, describe, expect, test } from "@rstest/core";
import { type FontOutline, Plane, XYZ } from "../../src";
import { faceTextTool, fittingSize, readingDirection } from "../../src/text/faceText";
import { parseFont } from "../../src/text/fontOutline";
import { textSolid } from "../../src/text/textSolid";

let factory: ShapeFactory;
let font: FontOutline;
// textSolid reaches the kernel through the global factory, which needs an application
const globalFactory = Object.getOwnPropertyDescriptor(globalThis, "shapeFactory");
afterAll(() => {
    if (globalFactory) Object.defineProperty(globalThis, "shapeFactory", globalFactory);
});
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
    Object.defineProperty(globalThis, "shapeFactory", { configurable: true, get: () => factory });
    const bytes = readFileSync("public/fonts/Roboto-Regular.ttf");
    font = (
        await parseFont(
            bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer,
            "Roboto",
        )
    ).value!;
});

describe("text on a face", () => {
    test.each([
        [new XYZ(0, -1, 0), new XYZ(1, 0, 0)],
        [new XYZ(1, 0, 0), new XYZ(0, 1, 0)],
        [new XYZ(0, 0, 1), new XYZ(1, 0, 0)],
        [new XYZ(0, 0, -1), new XYZ(1, 0, 0)],
    ])("reads level on a face facing %j", (out, right) => {
        expect(readingDirection(out).isEqualTo(right)).toBe(true);
    });

    test("engraves into the front of a block, centred, as deep as asked", () => {
        const block = factory.box(Plane.XY, 60, 20, 20).value;
        const options = { text: "AB", size: 8, depth: 1, mode: "engrave" as const };
        const tool = faceTextTool(font, new XYZ(30, 0, 10), new XYZ(0, -1, 0), options).value;
        const box = tool.boundingBox();
        expect((box.min.x + box.max.x) / 2).toBeCloseTo(30, 0);
        expect(box.max.y).toBeCloseTo(1, 2);
        expect(box.min.y).toBeLessThan(0);
        const cut = factory.booleanCut([block], [tool]).value;
        expect(cut.volume()).toBeLessThan(60 * 20 * 20 - 10);
        expect(cut.boundingBox().min.y).toBeCloseTo(0, 3);
    }, 60_000);

    test("raised text stands out of the top by its depth", () => {
        const block = factory.box(Plane.XY, 60, 20, 20).value;
        const options = { text: "Hi", size: 8, depth: 2, mode: "emboss" as const };
        const tool = faceTextTool(font, new XYZ(30, 10, 20), XYZ.unitZ, options).value;
        const fused = factory.booleanFuse([block], [tool], true).value;
        expect(fused.boundingBox().max.z).toBeCloseTo(22, 2);
        expect(fused.volume()).toBeGreaterThan(60 * 20 * 20 + 10);
    }, 60_000);

    test("every digit is a solid, the 6 and 9 too, whose one outline crosses itself", () => {
        for (const digit of "0123456789") {
            const solid = textSolid(font, { text: digit, size: 10, plane: Plane.XY, depth: 1 });
            expect(solid.isOk).toBe(true);
            expect(solid.value.volume()).toBeGreaterThan(7);
        }
    }, 60_000);

    test("picks a size that fits the face", () => {
        expect(fittingSize(font, "Kneed", 200, 100)).toBe(10);
        const small = fittingSize(font, "Kneed", 20, 100);
        expect(small).toBeLessThan(10);
        expect(small).toBeGreaterThan(1);
        expect(fittingSize(font, "A", 200, 5)).toBeCloseTo(3, 5);
    });
});
