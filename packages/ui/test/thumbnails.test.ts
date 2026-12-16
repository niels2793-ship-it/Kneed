// Part of the Kneed project, under the AGPL-3.0 License.

import type { IView } from "@chili3d/core";
import { describe, expect, rs, test } from "@rstest/core";
import { modelThumbnails } from "../src/print/thumbnails";

function mockView(toImage: (options: { width?: number }) => string) {
    const lookAt = rs.fn((_eye: unknown, _target: unknown, _up: unknown, _options?: unknown) => {});
    const fitContent = rs.fn((_options?: unknown) => {});
    const view = {
        cameraController: {
            cameraPosition: "eye",
            cameraTarget: "target",
            cameraUp: "up",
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
        expect(lookAt).toHaveBeenCalledWith("eye", "target", "up", { duration: 0 });
    });

    test("a failed capture gives no pictures and still restores the camera", () => {
        const { view, lookAt } = mockView(() => {
            throw new Error("no WebGL");
        });

        expect(modelThumbnails(view)).toEqual([]);
        expect(lookAt).toHaveBeenCalledTimes(1);
        expect(modelThumbnails(undefined)).toEqual([]);
    });
});
