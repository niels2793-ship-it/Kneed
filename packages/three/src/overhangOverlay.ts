// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { OVERHANG_EVENT } from "@chili3d/core";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from "three";

/** The overhangs the print panel found, painted red over the model, as a slicer shows them. */
export class OverhangOverlay extends Group {
    private readonly material = new MeshBasicMaterial({
        color: 0xe53935,
        transparent: true,
        opacity: 0.75,
        side: DoubleSide,
        depthWrite: false,
        // drawn just in front of the model's own faces, which lie in the same plane
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
    });

    constructor() {
        super();
        this.name = "kneed-overhang";
        window.addEventListener(OVERHANG_EVENT, this.onOverhang);
    }

    private readonly onOverhang = (event: Event) => {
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
        window.removeEventListener(OVERHANG_EVENT, this.onOverhang);
        this.clear();
        this.material.dispose();
    }
}
