// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// The grid on the plane you draw on, as Shapr3D shows it when you start a sketch on a face: the
// same zoom-following grid as the print bed, laid on the workplane and fading out around the
// plane's origin. The ground plane has the bed's own grid, so it gets none of its own.

import type { Plane } from "@chili3d/core";
import { Matrix4, Mesh, PlaneGeometry, type ShaderMaterial } from "three";
import { createGridMaterial } from "./gridMaterial";
import { currentBedLook } from "./printBed";

/** How far the grid reaches from the plane's origin before it has faded out, in millimetres. */
export const WORKPLANE_GRID_REACH = 160;

/** True for the ground plane (z = 0, facing up or down), which the bed's grid already covers. */
export function isGroundPlane(plane: Plane): boolean {
    return Math.abs(Math.abs(plane.normal.z) - 1) < 1e-6 && Math.abs(plane.origin.z) < 1e-6;
}

export class WorkplaneGrid {
    readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

    constructor() {
        const look = currentBedLook();
        const size = WORKPLANE_GRID_REACH * 2;
        this.mesh = new Mesh(
            new PlaneGeometry(size, size),
            createGridMaterial({ color: look.grid, opacity: look.gridOpacity, fade: WORKPLANE_GRID_REACH }),
        );
        this.mesh.name = "kneed-workplane-grid";
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = () => {};
        this.mesh.renderOrder = -1;
    }

    /** Lays the grid on `plane`, a hair above it so it stays visible on a face. */
    show(plane: Plane): void {
        if (isGroundPlane(plane)) {
            this.mesh.visible = false;
            return;
        }
        const { xvec, yvec, normal } = plane;
        const origin = plane.origin.add(normal.multiply(0.02));
        this.mesh.matrix.copy(
            new Matrix4().set(
                xvec.x,
                yvec.x,
                normal.x,
                origin.x,
                xvec.y,
                yvec.y,
                normal.y,
                origin.y,
                xvec.z,
                yvec.z,
                normal.z,
                origin.z,
                0,
                0,
                0,
                1,
            ),
        );
        this.mesh.matrixWorldNeedsUpdate = true;
        this.mesh.visible = true;
    }

    dispose(): void {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
