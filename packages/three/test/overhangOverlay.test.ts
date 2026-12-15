// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { publishOverhang } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { Mesh } from "three";
import { OverhangOverlay } from "../src/overhangOverlay";

describe("OverhangOverlay", () => {
    test("draws the triangles it is told about and clears on none", () => {
        const overlay = new OverhangOverlay();
        try {
            publishOverhang(new Float32Array([0, 0, 10, 1, 0, 10, 0, 1, 10]));
            expect(overlay.children.length).toBe(1);
            const mesh = overlay.children[0] as Mesh;
            expect(mesh).toBeInstanceOf(Mesh);
            expect(mesh.geometry.getAttribute("position").count).toBe(3);

            publishOverhang(undefined);
            expect(overlay.children.length).toBe(0);
        } finally {
            overlay.dispose();
        }
    });

    test("stops listening once disposed", () => {
        const overlay = new OverhangOverlay();
        overlay.dispose();
        publishOverhang(new Float32Array([0, 0, 10, 1, 0, 10, 0, 1, 10]));
        expect(overlay.children.length).toBe(0);
    });
});
