// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { OVERHANG_EVENT, THIN_WALL_EVENT } from "@chili3d/core";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from "three";

/** Triangles a print check found, announced on `event`, painted over the model in one colour. */
export class TriangleOverlay extends Group {
    private readonly material: MeshBasicMaterial;

    constructor(
        private readonly event: string,
        color: number,
    ) {
        super();
        this.name = event;
        this.material = new MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.75,
            side: DoubleSide,
            depthWrite: false,
            // drawn just in front of the model's own faces, which lie in the same plane
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
        });
        window.addEventListener(event, this.onTriangles);
    }

    private readonly onTriangles = (event: Event) => {
        this.clear();
        const triangles = (event as CustomEvent<Float32Array | undefined>).detail;
        if (!triangles || triangles.length === 0) return;
        const geometry = new BufferGeometry();
        geometry.setAttribute("position", new Float32BufferAttribute(triangles, 3));
        const mesh = new Mesh(geometry, this.material);
        mesh.raycast = () => {};
        this.add(mesh);
    };

    override clear() {
        for (const child of [...this.children]) {
            if (child instanceof Mesh) child.geometry.dispose();
        }
        return super.clear();
    }

    override dispose() {
        window.removeEventListener(this.event, this.onTriangles);
        this.clear();
        this.material.dispose();
    }
}

/** The overhangs the print panel found, painted red over the model, as a slicer shows them. */
export class OverhangOverlay extends TriangleOverlay {
    constructor() {
        super(OVERHANG_EVENT, 0xe53935);
        this.name = "kneed-overhang";
    }
}

/** Walls too thin to print well, painted purple: red is the overhangs' already. */
export class ThinWallOverlay extends TriangleOverlay {
    constructor() {
        super(THIN_WALL_EVENT, 0x8e24aa);
    }
}
