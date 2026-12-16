// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** The box generator builds a hollow box and a lid whose lip fits the opening. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Transaction } from "@chili3d/core";
import { createMockApplication, createMockVisualWithDocument, TestDocument } from "@chili3d/core/test-utils";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import type { ParametricBodyNode } from "../../src/parametricBodyNode";
import { boxProblem, boxProgram, LID_CLEARANCE, LID_LIP } from "../../src/program/boxProgram";
import { runParametricProgram } from "../../src/program/parametricProgram";
import "../sketch/setup";

const WASM_BINARY = readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../wasm/lib/chili-wasm.wasm"),
);

beforeAll(async () => {
    await initWasm({ wasmBinary: WASM_BINARY });
    Object.defineProperty(globalThis, "shapeFactory", {
        value: new ShapeFactory(),
        writable: true,
        configurable: true,
    });
});

function newDoc(): TestDocument {
    const doc = new TestDocument({ application: createMockApplication() });
    doc.visual = createMockVisualWithDocument(doc) as any;
    return doc;
}

function build(lid: boolean, corner = 0) {
    const doc = newDoc();
    let result: ReturnType<typeof runParametricProgram> | undefined;
    Transaction.execute(doc, "box", () => {
        result = runParametricProgram(
            doc,
            boxProgram({ length: 60, width: 40, height: 30, wall: 2, lid, corner }),
        );
    });
    const body = (id: string) =>
        doc.modelManager.findNodes(
            (n) => n.id === result!.created.find((c) => c.id === id)!.nodeId,
        )[0] as ParametricBodyNode;
    return { body, result: result! };
}

const round = (v: number) => Math.round(v * 100) / 100;

describe("boxProgram", () => {
    test("a hollow box with an open top, standing on the bed", () => {
        const { body } = build(false);
        const shape = body("box").shape.unchecked()!;
        const box = shape.boundingBox()!;
        expect([box.min.z, box.max.z, box.max.x - box.min.x, box.max.y - box.min.y].map(round)).toEqual([
            0, 30, 60, 40,
        ]);
        expect(round(shape.volume())).toBe(round(60 * 40 * 30 - 56 * 36 * 28));
    });

    test("the lid's lip fits inside the opening with clearance", () => {
        const { body, result } = build(true);
        const lid = body("lid").shape.unchecked()!;
        const box = lid.boundingBox()!;
        expect(round(box.max.z)).toBe(2 + LID_LIP);
        const lip = { l: 56 - 2 * LID_CLEARANCE, w: 36 - 2 * LID_CLEARANCE };
        const plate = 60 * 40 * 2;
        const ring = (lip.l * lip.w - (lip.l - 4) * (lip.w - 4)) * LID_LIP;
        expect(round(lid.volume())).toBe(round(plate + ring));
        expect(result.bodies.every((b) => b.features.every((f) => !f.error))).toBe(true);
    });
});

describe("rounded corners", () => {
    /** Area of a rounded rectangle: the square corners lose (4 − π)·r². */
    const area = (l: number, w: number, r: number) => l * w - (4 - Math.PI) * r * r;

    test("the walls follow the rounded outline", () => {
        const { body, result } = build(true, 5);
        const shape = body("box").shape.unchecked()!;
        const expected = area(60, 40, 5) * 30 - area(56, 36, 3) * 28;
        expect(Math.abs(shape.volume() - expected)).toBeLessThan(1);
        expect(result.bodies.every((b) => b.features.every((f) => !f.error))).toBe(true);
    });

    test("a corner smaller than the wall leaves the inside sharp", () => {
        const { body } = build(false, 1);
        const shape = body("box").shape.unchecked()!;
        const expected = area(60, 40, 1) * 30 - 56 * 36 * 28;
        expect(Math.abs(shape.volume() - expected)).toBeLessThan(1);
    });
});

describe("boxProblem", () => {
    test.each([
        [{ length: 60, width: 40, height: 30, wall: 2, lid: true }, undefined],
        [{ length: 0, width: 40, height: 30, wall: 2, lid: false }, "positive"],
        [{ length: 60, width: 4, height: 30, wall: 2, lid: false }, "wall"],
        [{ length: 60, width: 40, height: 2, wall: 2, lid: false }, "wall"],
        [{ length: 60, width: 40, height: 30, wall: 2, lid: false, corner: 21 }, "corner"],
        [{ length: 60, width: 40, height: 30, wall: 2, lid: false, corner: -1 }, "corner"],
    ])("%o", (options, problem) => {
        expect(boxProblem(options)).toBe(problem);
    });
});
