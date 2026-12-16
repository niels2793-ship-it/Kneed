// Part of the Kneed project, under the AGPL-3.0 License.

import type { IView } from "@chili3d/core";
import { describe, expect, rs, test } from "@rstest/core";
import { modelThumbnails } from "../src/print/thumbnails";

const TARGET = { x: 10, y: 0, z: 0 };
/** Straight above the target, √3·100 away: the front-right view sits 100 out on each axis. */
const EYE = { x: 10, y: 0, z: 100 * Math.sqrt(3) };
const UP = { x: 0, y: 1, z: 0 };

function mockView(toImage: (options: { width?: number }) => string) {
    const lookAt = rs.fn((_eye: unknown, _target: unknown, _up: unknown, _options?: unknown) => {});
    const fitContent = rs.fn((_options?: unknown) => {});
    const view = {
        cameraController: {
            cameraPosition: EYE,
            cameraTarget: TARGET,
            cameraUp: UP,
            fitContent,
            lookAt,
        },
        toImage,
        update: () => {},
    } as unknown as IView;
    return { view, lookAt, fitContent };
}

describe("modelThumbnails", () => {
    test("takes a square PNG per size with the whole model in view, then puts the camera back", () => {
        const { view, lookAt, fitContent } = mockView((o) => `data:image/png;base64,PNG${o.width}`);

        expect(modelThumbnails(view, [96, 300])).toEqual([
            { width: 96, height: 96, png: "PNG96" },
            { width: 300, height: 300, png: "PNG300" },
        ]);
        expect(fitContent).toHaveBeenCalledWith({ duration: 0 });
        expect(lookAt.mock.calls.at(-1)).toEqual([EYE, TARGET, UP, { duration: 0 }]);
    });

    test("pictures the model from the front right, Z up, whatever way the user looks", () => {
        const { view, lookAt } = mockView((o) => `data:image/png;base64,PNG${o.width}`);

        modelThumbnails(view, [96]);

        const [eye, target, up] = lookAt.mock.calls[0] as [
            { x: number; y: number; z: number },
            unknown,
            unknown,
        ];
        expect(eye.x).toBeCloseTo(110);
        expect(eye.y).toBeCloseTo(-100);
        expect(eye.z).toBeCloseTo(100);
        expect(target).toBe(TARGET);
        expect(up).toEqual({ x: 0, y: 0, z: 1 });
    });

    test("a failed capture gives no pictures and still restores the camera", () => {
        const { view, lookAt } = mockView(() => {
            throw new Error("no WebGL");
        });

        expect(modelThumbnails(view)).toEqual([]);
        expect(lookAt.mock.calls.at(-1)).toEqual([EYE, TARGET, UP, { duration: 0 }]);
        expect(modelThumbnails(undefined)).toEqual([]);
    });
});
