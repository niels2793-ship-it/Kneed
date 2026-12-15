// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type IFace, Plane, ShapeTypes } from "@chili3d/core";
import { createMockApplication, createMockVisualWithDocument, TestDocument } from "@chili3d/core/test-utils";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { captureProfileRef } from "../src/features/profileRef";
import { ParametricBodyNode } from "../src/parametricBodyNode";
import { SketchNode, svgToSketch } from "../src/sketch";
import "./sketch/setup";

const WASM_BINARY = readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../wasm/lib/chili-wasm.wasm"),
);

beforeAll(async () => {
    await initWasm({ wasmBinary: WASM_BINARY });
    Object.defineProperty(globalThis, "shapeFactory", {
        value: new ShapeFactory(),
        writable: true,
        configurable: true,
    });
});

const NAME_PLATE = `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="30mm" viewBox="0 0 120 60">
  <rect width="120" height="60"/>
  <circle cx="30" cy="30" r="18"/>
  <path d="M60 15 L80 45 Q 90 30 100 15 Z"/>
</svg>`;

test("an imported SVG name plate is a sketch whose regions extrude into a solid", () => {
    const doc = new TestDocument({ application: createMockApplication() });
    doc.visual = createMockVisualWithDocument(doc) as any;
    const data = svgToSketch(NAME_PLATE);
    expect(data).toBeDefined();
    const sketch = new SketchNode({ document: doc, plane: Plane.XY, data: data! });
    doc.modelManager.addNode(sketch);

    // the plate with two holes, the circle and the triangle-with-a-curve
    const faces = sketch.mesh.faces?.range.filter((x) => x.shape.shapeType === ShapeTypes.face) ?? [];
    expect(faces.length).toBe(3);

    const profiles = faces.map((x) => captureProfileRef(x.shape as unknown as IFace));
    const body = new ParametricBodyNode({
        document: doc,
        features: [{ id: "e1", type: "extrude", sketchId: sketch.id, depth: 3, profiles }],
    });
    doc.modelManager.addNode(body);
    expect(body.shape.isOk).toBe(true);
    const box = body.shape.unchecked()!.boundingBox();
    expect(box.max.x - box.min.x).toBeCloseTo(60, 3);
    expect(box.max.y - box.min.y).toBeCloseTo(30, 3);
    expect(box.max.z - box.min.z).toBeCloseTo(3, 3);
});
