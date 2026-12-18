// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type ICameraController, type INode, Plane, XYZ } from "@chili3d/core";
import {
    createMockApplication,
    createMockSelection,
    createMockView,
    createMockVisualWithDocument,
    TestDocument,
} from "@chili3d/core/test-utils";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { rs } from "@rstest/core";
import { type SketchData, SketchNode } from "../src/sketch";
import { SketchEditor } from "../src/sketch/editor/sketchEditor";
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

const CIRCLE: SketchData = { entities: [{ id: 1, type: "circle", params: [0, 0, 5] }], constraints: [] };
const OPEN_LINE: SketchData = { entities: [{ id: 1, type: "line", params: [0, 0, 10, 0] }], constraints: [] };

function sketchWith(data: SketchData) {
    const camera = {
        cameraPosition: new XYZ({ x: 0, y: -200, z: 200 }),
        cameraTarget: XYZ.zero,
        cameraUp: XYZ.unitZ,
        cameraType: "perspective",
        lookAt: rs.fn(),
        fitContent: rs.fn(),
    };
    const app = createMockApplication();
    const doc = new TestDocument({ application: app, selection: createMockSelection() });
    doc.visual = createMockVisualWithDocument(doc, { viewHandler: { canRotate: true } as any }) as any;
    (app as any).activeView = createMockView({
        document: doc,
        cameraController: camera as unknown as ICameraController,
    });
    const sketch = new SketchNode({ document: doc, plane: Plane.XY, data });
    doc.modelManager.addNode(sketch);
    const select = rs.spyOn(doc.selection, "setSelectedNodes");
    return { sketch, select };
}

test("finishing a sketch with a closed profile leaves it selected for the next extrude", () => {
    const { sketch, select } = sketchWith(CIRCLE);
    SketchEditor.enter(sketch).finish();
    expect(SketchEditor.getActive()).toBeUndefined();
    expect(select.mock.calls).toEqual([[[sketch as INode], false]]);
});

test("finishing a sketch without a closed profile selects nothing", () => {
    const { sketch, select } = sketchWith(OPEN_LINE);
    SketchEditor.enter(sketch).finish();
    expect(SketchEditor.getActive()).toBeUndefined();
    expect(select).not.toHaveBeenCalled();
});

test("an exit forced by another command leaves the selection alone", () => {
    const { sketch, select } = sketchWith(CIRCLE);
    SketchEditor.enter(sketch).exit();
    expect(select).not.toHaveBeenCalled();
});
