// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { BackSide, FrontSide, Group, type Mesh, type MeshBasicMaterial, Vector3 } from "three";
import { SECTION_CAP_COLOR, SectionCaps } from "../src/sectionCaps";
import { ThreeGeometry } from "../src/threeGeometry";
import { createTestGeometryNode, createThreeMockVisualContext } from "./mocks";

function scene() {
    const root = new Group();
    const geo = new ThreeGeometry(createTestGeometryNode(), createThreeMockVisualContext());
    root.add(geo);
    return { root, geo };
}

const section = { origin: new XYZ({ x: 0.5, y: 0, z: 0 }), normal: new XYZ({ x: 1, y: 0, z: 0 }) };

describe("SectionCaps", () => {
    test("draws nothing without a section", () => {
        const { root } = scene();
        const caps = new SectionCaps();
        caps.sync(root, undefined);
        expect(caps.group.visible).toBe(false);
        expect(caps.count).toBe(0);
    });

    test("a section gives every solid a back and a front stencil copy", () => {
        const { root, geo } = scene();
        const caps = new SectionCaps();
        caps.sync(root, section);

        expect(caps.group.visible).toBe(true);
        expect(caps.count).toBe(1);
        const copies = caps.group.children.filter((x) => x !== caps.cap) as Mesh[];
        expect(copies.map((x) => (x.material as MeshBasicMaterial).side).sort()).toEqual(
            [FrontSide, BackSide].sort(),
        );
        for (const copy of copies) {
            expect(copy.geometry).toBe(geo.faces()?.geometry);
            const material = copy.material as MeshBasicMaterial;
            expect(material.colorWrite).toBe(false);
            expect(material.stencilWrite).toBe(true);
        }
    });

    test("the copies stay out of the visuals' tree and out of picking", () => {
        const { root, geo } = scene();
        const before = geo.children.length;
        const caps = new SectionCaps();
        caps.sync(root, section);
        expect(geo.children.length).toBe(before);
        const hits: unknown[] = [];
        for (const x of caps.group.children) x.raycast({} as any, hits as any);
        expect(hits).toEqual([]);
    });

    test("the cap lies on the cut, facing along its normal, a hair inside what is kept", () => {
        const { root } = scene();
        const caps = new SectionCaps();
        caps.sync(root, section);

        const facing = new Vector3(0, 0, 1).applyQuaternion(caps.cap.quaternion);
        expect(facing.x).toBeCloseTo(1);
        // the cut lies a hair past the asked position, so a face lying in it stays whole
        const cut = -caps.plane.constant / caps.plane.normal.x;
        expect(cut).toBeGreaterThan(0.5);
        expect(cut).toBeCloseTo(0.5, 2);
        expect(caps.cap.position.x).toBeGreaterThan(0.5);
        expect(caps.cap.position.x).toBeLessThan(cut);
        expect((caps.cap.material as MeshBasicMaterial).color.getHex()).toBe(SECTION_CAP_COLOR);
    });

    test("a hidden body and a cleared section drop their copies", () => {
        const { root, geo } = scene();
        const caps = new SectionCaps();
        caps.sync(root, section);
        geo.visible = false;
        caps.sync(root, section);
        expect(caps.count).toBe(0);
        expect(caps.group.visible).toBe(false);

        geo.visible = true;
        caps.sync(root, section);
        expect(caps.count).toBe(1);
        caps.sync(root, undefined);
        expect(caps.count).toBe(0);
        expect(caps.group.children).toEqual([caps.cap]);
    });
});

describe("SectionCaps clipping", () => {
    test("the parts' materials take the cut; a material that leaves the parts is whole again", () => {
        const { root, geo } = scene();
        const caps = new SectionCaps();
        caps.sync(root, section);
        const material = geo.faces()!.material as MeshBasicMaterial;
        expect(material.clippingPlanes).toEqual([caps.plane]);
        expect(material.clipShadows).toBe(true);
        // three keeps the side the plane's normal points to: here the half below x = 0.5
        expect(caps.plane.distanceToPoint(new Vector3(0, 0, 0))).toBeGreaterThan(0);
        expect(caps.plane.distanceToPoint(new Vector3(1, 0, 0))).toBeLessThan(0);

        caps.sync(root, undefined);
        expect(material.clippingPlanes).toBeNull();
        expect(material.clipShadows).toBe(false);
    });
});
