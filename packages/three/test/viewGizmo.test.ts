// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { CAMERA_FLY_DURATION, type XYZ } from "@chili3d/core";
import { PerspectiveCamera, Vector3 } from "three";
import type { CameraController } from "../src/cameraController";
import type { ThreeView } from "../src/threeView";
import type { CubeFace, ViewGizmo } from "../src/viewGizmo";

let ViewGizmoCtor: typeof ViewGizmo;
let insideQuad: typeof import("../src/viewGizmo").insideQuad;
let mix: typeof import("../src/viewGizmo").mix;

beforeAll(async () => {
    // Importing the real module registers the "view-gizmo" custom element tag, but the test
    // stub (test/viewGizmo.ts, wired via the "./viewGizmo" alias used by threeView) may have
    // claimed that tag already, depending on test-file evaluation order. Skip duplicate
    // registrations so the import cannot throw in either order.
    const originalDefine = customElements.define.bind(customElements);
    customElements.define = (name, ctor, options) => {
        if (!customElements.get(name)) {
            originalDefine(name, ctor, options);
        }
    };
    try {
        const module = await import("../src/viewGizmo");
        ViewGizmoCtor = module.ViewGizmo;
        insideQuad = module.insideQuad;
        mix = module.mix;
    } finally {
        customElements.define = originalDefine;
    }
    // Happy-DOM rejects `new` on unregistered custom element classes, so make sure the real
    // class is registered under some tag even when the stub owns "view-gizmo".
    if (customElements.get("view-gizmo") !== ViewGizmoCtor) {
        customElements.define("view-gizmo-real", ViewGizmoCtor);
    }
});

/**
 * Happy-DOM does not implement the 2D canvas context, so stub getContext
 * with a call-counting fake for the duration of these tests.
 */
interface Fake2dContext {
    calls: { clearRect: number; fill: number; stroke: number; fillText: string[] };
}

let fakeContext: Fake2dContext;
let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;

function createFake2dContext(): Fake2dContext {
    const calls = { clearRect: 0, fill: 0, stroke: 0, fillText: [] as string[] };
    const noop = () => {};
    return {
        calls,
        clearRect: () => {
            calls.clearRect++;
        },
        beginPath: noop,
        closePath: noop,
        moveTo: noop,
        lineTo: noop,
        save: noop,
        restore: noop,
        setTransform: noop,
        scale: noop,
        measureText: (text: string) => ({ width: text.length * 10 }),
        fill: () => {
            calls.fill++;
        },
        stroke: () => {
            calls.stroke++;
        },
        fillText: (text: string) => {
            calls.fillText.push(text);
        },
        font: "",
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 0,
        textBaseline: "",
        textAlign: "",
    } as unknown as Fake2dContext;
}

beforeEach(() => {
    fakeContext = createFake2dContext();
    originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() =>
        fakeContext) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
});

interface MockController {
    camera: PerspectiveCamera;
    target: Vector3;
    readonly cameraPosition: Vector3;
    rotate: ReturnType<typeof rs.fn>;
    setRotateCenterToSelected: ReturnType<typeof rs.fn>;
    lookAt: ReturnType<typeof rs.fn>;
}

/** A camera at 100 mm straight above the target: only the top of the cube faces it. */
function createGizmo(): { gizmo: ViewGizmo; cc: MockController; update: ReturnType<typeof rs.fn> } {
    const cc: MockController = {
        camera: new PerspectiveCamera(),
        target: new Vector3(0, 0, 0),
        get cameraPosition() {
            return this.camera.position;
        },
        rotate: rs.fn(),
        setRotateCenterToSelected: rs.fn(),
        lookAt: rs.fn(),
    };
    cc.camera.position.set(0, 0, 100);

    const update = rs.fn();
    const view = { cameraController: cc, update } as unknown as ThreeView;
    const gizmo = new ViewGizmoCtor(view);
    return { gizmo, cc, update };
}

/** Turns the camera to the usual three-quarter view from the front right, Z up. */
function lookFromFrontRight(cc: MockController) {
    cc.camera.up.set(0, 0, 1);
    cc.camera.position.set(100, -100, 100);
    cc.camera.lookAt(0, 0, 0);
    cc.camera.updateMatrixWorld();
}

function canvasOf(gizmo: ViewGizmo): HTMLCanvasElement {
    return (gizmo as any)._canvas;
}

function facesOf(gizmo: ViewGizmo): CubeFace[] {
    return (gizmo as any)._faces;
}

function faceNamed(gizmo: ViewGizmo, name: string) {
    const face = facesOf(gizmo).find((x) => x.name === name);
    expect(face).toBeDefined();
    return face!;
}

function centreOf(face: CubeFace) {
    return face.corners.reduce((sum, p) => sum.add(p), new Vector3()).multiplyScalar(1 / face.corners.length);
}

function pointerEvent(props: Record<string, unknown>): PointerEvent {
    return { stopPropagation: () => {}, ...props } as unknown as PointerEvent;
}

describe("ViewGizmo — construction and dom", () => {
    test("constructor creates a 200x200 canvas child and absolute positioning", () => {
        const { gizmo, cc } = createGizmo();

        const canvas = canvasOf(gizmo);
        expect(gizmo.children.length).toBe(1);
        expect(gizmo.children[0]).toBe(canvas);
        expect(canvas.width).toBe(200);
        expect(canvas.height).toBe(200);
        expect(gizmo.style.position).toBe("absolute");
        expect(gizmo.cameraController).toBe(cc as unknown as CameraController);
    });

    test("setDom moves the gizmo into the given element", () => {
        const { gizmo } = createGizmo();
        const dom = document.createElement("div");
        document.body.appendChild(dom);
        try {
            gizmo.setDom(dom);
            expect(dom.contains(gizmo)).toBe(true);
            expect(gizmo.parentElement).toBe(dom);
        } finally {
            dom.remove();
        }
    });

    test("dispose removes the gizmo from its parent", () => {
        const { gizmo } = createGizmo();
        const dom = document.createElement("div");
        gizmo.setDom(dom);
        expect(dom.contains(gizmo)).toBe(true);

        gizmo.dispose();
        expect(dom.contains(gizmo)).toBe(false);
    });
});

describe("ViewGizmo — pointer interaction", () => {
    test("pointerout forgets the mouse and redraws, so no side stays lit", () => {
        const { gizmo, update } = createGizmo();
        document.body.appendChild(gizmo);
        try {
            (gizmo as any)._mouse = new Vector3(1, 2, 0);
            canvasOf(gizmo).dispatchEvent(new PointerEvent("pointerout"));
            expect((gizmo as any)._mouse).toBeUndefined();
            expect(update).toHaveBeenCalledTimes(1);
        } finally {
            gizmo.remove();
        }
    });

    test("detached gizmo no longer reacts to canvas events", () => {
        const { gizmo, update } = createGizmo();
        document.body.appendChild(gizmo);
        gizmo.remove();

        canvasOf(gizmo).dispatchEvent(new PointerEvent("pointerout"));
        expect(update).not.toHaveBeenCalled();
    });

    test("left-button drag rotates the camera by 4x the movement", () => {
        const { gizmo, cc, update } = createGizmo();

        (gizmo as any)._onPointerMove(
            pointerEvent({ buttons: 1, movementX: 2, movementY: 3, clientX: 10, clientY: 10 }),
        );

        expect(cc.rotate).toHaveBeenCalledTimes(1);
        expect(cc.rotate.mock.calls[0]).toEqual([8, 12]);
        expect((gizmo as any)._canClick).toBe(false);
        expect(update).toHaveBeenCalledTimes(1);
        // The mouse position is tracked in canvas coordinates, scaled by 2
        expect((gizmo as any)._mouse).toEqual(new Vector3(20, 20, 0));
    });

    test("pointer move without left button only tracks the mouse", () => {
        const { gizmo, cc, update } = createGizmo();

        (gizmo as any)._onPointerMove(
            pointerEvent({ buttons: 0, movementX: 2, movementY: 3, clientX: 5, clientY: 5 }),
        );

        expect(cc.rotate).not.toHaveBeenCalled();
        expect((gizmo as any)._canClick).toBe(true);
        expect(update).toHaveBeenCalledTimes(1);
    });

    test("left-button move without movement keeps the gizmo clickable", () => {
        const { gizmo, cc } = createGizmo();

        (gizmo as any)._onPointerMove(
            pointerEvent({ buttons: 1, movementX: 0, movementY: 0, clientX: 5, clientY: 5 }),
        );

        expect(cc.rotate).not.toHaveBeenCalled();
        expect((gizmo as any)._canClick).toBe(true);
    });

    test("pointerdown captures the pointer and sets the rotate center", () => {
        const { gizmo, cc } = createGizmo();
        const canvas = canvasOf(gizmo);
        canvas.setPointerCapture = rs.fn();
        canvas.releasePointerCapture = rs.fn();

        (gizmo as any)._onPointerDown(pointerEvent({ pointerId: 7 }));
        expect(canvas.setPointerCapture).toHaveBeenCalledWith(7);
        expect(cc.setRotateCenterToSelected).toHaveBeenCalledTimes(1);

        (gizmo as any)._onPointerUp(pointerEvent({ pointerId: 7 }));
        expect(canvas.releasePointerCapture).toHaveBeenCalledWith(7);
    });
});

describe("ViewGizmo — click to align camera", () => {
    test("click right after a drag only re-arms clicking", () => {
        const { gizmo, cc } = createGizmo();
        (gizmo as any)._canClick = false;
        (gizmo as any)._selectedFace = faceNamed(gizmo, "top");

        (gizmo as any)._onClick(pointerEvent({}));

        expect((gizmo as any)._canClick).toBe(true);
        expect(cc.lookAt).not.toHaveBeenCalled();
    });

    test("click off the cube does nothing", () => {
        const { gizmo, cc } = createGizmo();
        (gizmo as any)._selectedFace = undefined;

        (gizmo as any)._onClick(pointerEvent({}));

        expect(cc.lookAt).not.toHaveBeenCalled();
    });

    test.each([
        ["right", [100, 0, 0], [0, 0, 1]],
        ["left", [-100, 0, 0], [0, 0, 1]],
        ["front", [0, -100, 0], [0, 0, 1]],
        ["back", [0, 100, 0], [0, 0, 1]],
        ["top", [0, 0, 100], [0, 1, 0]],
        ["bottom", [0, 0, -100], [0, -1, 0]],
    ])("a click on the %s side looks straight at it", (name, expectedPos, expectedUp) => {
        const { gizmo, cc, update } = createGizmo();
        (gizmo as any)._selectedFace = faceNamed(gizmo, name);

        (gizmo as any)._onClick(pointerEvent({}));

        expect(cc.lookAt).toHaveBeenCalledTimes(1);
        const [eye, , up, options] = cc.lookAt.mock.calls[0] as unknown as [
            XYZ,
            XYZ,
            XYZ,
            { duration: number },
        ];
        expect([eye.x, eye.y, eye.z].map((x) => Math.round(x))).toEqual(expectedPos);
        expect([up.x, up.y, up.z]).toEqual(expectedUp);
        expect(options.duration).toBe(CAMERA_FLY_DURATION);
        expect(update).toHaveBeenCalledTimes(1);
    });
});

describe("ViewGizmo — update rendering", () => {
    test("looking straight down, only the top is drawn, with its name", () => {
        const { gizmo } = createGizmo();

        gizmo.update();

        expect(fakeContext.calls.clearRect).toBe(1);
        // the top, and the four turn arrows around it
        expect(fakeContext.calls.fill).toBe(5);
        expect(fakeContext.calls.fillText).toEqual(["view.top"]);
    });

    test("a three-quarter view has no turn arrows", () => {
        const { gizmo, cc } = createGizmo();
        lookFromFrontRight(cc);

        gizmo.update();
        expect((gizmo as any)._arrows).toEqual([]);
    });

    test.each([
        // looking down with the back at the top of the screen
        [1, 0, "right"],
        [-1, 0, "left"],
        [0, -1, "back"],
        [0, 1, "front"],
    ])("from the top, the arrow toward (%i, %i) turns to the %s side", (dx, dy, name) => {
        const { gizmo, cc } = createGizmo();
        gizmo.update();
        const arrow = (gizmo as any)._arrows.find(
            (a: { dx: number; dy: number }) => a.dx === dx && a.dy === dy,
        );
        expect(arrow).toBeDefined();
        (gizmo as any)._mouse = arrow.tip.clone();

        gizmo.update();
        expect((gizmo as any)._selectedArrow).toBe(arrow);
        expect((gizmo as any)._selectedFace).toBeUndefined();

        (gizmo as any)._onClick(pointerEvent({}));
        const [eye] = cc.lookAt.mock.calls[0] as unknown as [XYZ];
        const expected = faceNamed(gizmo, name).normal.clone().multiplyScalar(100);
        expect([eye.x, eye.y, eye.z].map((x) => Math.round(x))).toEqual(
            [expected.x, expected.y, expected.z].map((x) => Math.round(x) || 0),
        );
    });

    test("from the front right, the top, front and right sides show", () => {
        const { gizmo, cc } = createGizmo();
        lookFromFrontRight(cc);

        gizmo.update();

        expect(fakeContext.calls.fill).toBe(3);
        expect([...fakeContext.calls.fillText].sort()).toEqual(["view.front", "view.right", "view.top"]);
        // the right side lies right of the front one on screen
        expect(centreOf(faceNamed(gizmo, "right")).x).toBeGreaterThan(centreOf(faceNamed(gizmo, "front")).x);
    });

    test("the side under the mouse is the one a click goes to", () => {
        const { gizmo, cc } = createGizmo();
        lookFromFrontRight(cc);
        gizmo.update();
        (gizmo as any)._mouse = centreOf(faceNamed(gizmo, "front"));

        gizmo.update();
        expect((gizmo as any)._selectedFace?.name).toBe("front");

        (gizmo as any)._onClick(pointerEvent({}));
        const [eye] = cc.lookAt.mock.calls[0] as unknown as [XYZ];
        expect(eye.y).toBeLessThan(0);
    });

    test("a mouse off the cube selects nothing", () => {
        const { gizmo } = createGizmo();

        (gizmo as any)._mouse = new Vector3(2, 2, 0);
        gizmo.update();
        expect((gizmo as any)._selectedFace).toBeUndefined();
    });

    test("nothing is picked mid-drag", () => {
        const { gizmo } = createGizmo();
        (gizmo as any)._canClick = false;
        (gizmo as any)._mouse = new Vector3(100, 100, 0);

        gizmo.update();
        expect((gizmo as any)._selectedFace).toBeUndefined();
    });
});

describe("view cube helpers", () => {
    const square = [new Vector3(0, 0), new Vector3(10, 0), new Vector3(10, 10), new Vector3(0, 10)];

    test.each([
        [5, 5, true],
        [15, 5, false],
        [0, 5, true],
    ])("insideQuad(%d, %d) is %s, in either winding", (x, y, inside) => {
        expect(insideQuad(new Vector3(x, y), square)).toBe(inside);
        expect(insideQuad(new Vector3(x, y), [...square].reverse())).toBe(inside);
    });

    test("mix blends two colours and clamps the share", () => {
        expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
        expect(mix("#102030", "#ffffff", 0)).toBe("#102030");
        expect(mix("#102030", "#ffffff", 2)).toBe("#ffffff");
    });
});
