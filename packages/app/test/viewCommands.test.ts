// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IApplication, Matrix4, PubSub, ShapeTypes, type VisualShapeData, XYZ } from "@chili3d/core";
import { afterEach, describe, expect, test } from "@rstest/core";
import { FitViewCommand, faceFacing, LookAtFaceCommand, upFor } from "../src/commands/viewCommands";

function faceData(normal: XYZ, transform = Matrix4.identity()): VisualShapeData {
    const face = {
        shapeType: ShapeTypes.face,
        surface: () => ({ bounds: () => ({ u1: 0, u2: 10, v1: 0, v2: 4 }) }),
        normal: (u: number, v: number) => [new XYZ(u, v, 0), normal],
    };
    return { shape: face, transform } as unknown as VisualShapeData;
}

function fakeApp(selected: VisualShapeData[]) {
    const calls: string[] = [];
    const camera = {
        cameraPosition: new XYZ(0, 0, 100),
        cameraTarget: new XYZ(0, 0, 0),
        lookAt: (eye: XYZ, target: XYZ, up: XYZ) =>
            calls.push(
                `lookAt ${[eye.x, eye.y, eye.z]} ${[target.x, target.y, target.z]} ${[up.x, up.y, up.z]}`,
            ),
        fitContent: () => calls.push("fit"),
    };
    const app = {
        activeView: {
            cameraController: camera,
            document: { selection: { getSelectedShapes: () => selected } },
        },
    } as unknown as IApplication;
    return { app, calls };
}

describe("faceFacing", () => {
    test("is the middle of the face and its normal, moved with the part", () => {
        const f = faceFacing(faceData(XYZ.unitZ, Matrix4.fromTranslation(1, 2, 3)))!;
        expect([f.point.x, f.point.y, f.point.z]).toEqual([6, 4, 3]);
        expect([f.normal.x, f.normal.y, f.normal.z]).toEqual([0, 0, 1]);
    });

    test("is undefined for an edge", () => {
        const edge = { shape: { shapeType: ShapeTypes.edge } } as unknown as VisualShapeData;
        expect(faceFacing(edge)).toBeUndefined();
    });
});

describe("upFor", () => {
    test.each([
        [XYZ.unitZ, XYZ.unitY],
        [XYZ.unitX, XYZ.unitZ],
        [new XYZ(0, -1, 0), XYZ.unitZ],
    ])("a view along %o keeps %o up", (normal, up) => {
        expect(upFor(normal)).toBe(up);
    });
});

describe("LookAtFaceCommand", () => {
    const pub = PubSub.default.pub;
    afterEach(() => {
        PubSub.default.pub = pub;
    });

    test("turns the camera to face the picked face head-on, then frames the part", async () => {
        const { app, calls } = fakeApp([faceData(XYZ.unitX)]);
        await new LookAtFaceCommand().execute(app);
        expect(calls).toEqual(["lookAt 105,2,0 5,2,0 0,0,1", "fit"]);
    });

    test("asks for a face when none is picked", async () => {
        const toasts: unknown[][] = [];
        PubSub.default.pub = ((...args: unknown[]) => {
            toasts.push(args);
        }) as typeof PubSub.default.pub;
        const { app, calls } = fakeApp([]);
        await new LookAtFaceCommand().execute(app);
        expect(calls).toEqual([]);
        expect(toasts).toEqual([["showToast", "toast.lookAt.pickFace"]]);
    });
});

describe("FitViewCommand", () => {
    test("frames the content", async () => {
        const { app, calls } = fakeApp([]);
        await new FitViewCommand().execute(app);
        expect(calls).toEqual(["fit"]);
    });
});
