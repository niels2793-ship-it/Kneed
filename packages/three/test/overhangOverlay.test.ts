// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { publishOverhang, publishThinWalls } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { Mesh, type MeshBasicMaterial } from "three";
import { OverhangOverlay, ThinWallOverlay } from "../src/overhangOverlay";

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

describe("ThinWallOverlay", () => {
    test("draws thin walls in purple, apart from the overhangs", () => {
        const thin = new ThinWallOverlay();
        const overhang = new OverhangOverlay();
        try {
            publishThinWalls(new Float32Array([0, 0, 1, 1, 0, 1, 0, 1, 1]));
            expect(thin.children.length).toBe(1);
            expect(overhang.children.length).toBe(0);
            const material = (thin.children[0] as Mesh).material as MeshBasicMaterial;
            expect(material.color.getHex()).toBe(0x8e24aa);
        } finally {
            thin.dispose();
            overhang.dispose();
        }
    });
});
