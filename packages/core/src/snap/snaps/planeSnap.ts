// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { Plane, XYZ } from "../../math";
import { ViewUtils } from "../../visual";
import { GRID_PIXELS, gridStep, roundToGrid } from "../grid";
import type { ISnap, MouseAndDetected, SnapResult } from "../snap";

export abstract class PlaneSnapBase implements ISnap {
    removeDynamicObject(): void {}
    clear(): void {}
    abstract snap(data: MouseAndDetected): SnapResult | undefined;

    constructor(readonly refPoint?: () => XYZ) {}

    protected snapAtPlane(plane: Plane, data: MouseAndDetected): SnapResult | undefined {
        plane = ViewUtils.ensurePlane(data.view, plane);
        const ray = data.view.rayAt(data.mx, data.my);
        const hit = plane.intersectRay(ray);
        if (!hit) return undefined;
        const point = data.free ? hit : onGrid(plane, hit, data);

        const distance = this.refPoint ? this.refPoint().distanceTo(point) : undefined;

        return {
            view: data.view,
            point,
            distance,
            shapes: [],
            type: "onSurface",
        };
    }
}

/** The hit moved to the nearest grid point of the plane, the step following the zoom. */
function onGrid(plane: Plane, hit: XYZ, data: MouseAndDetected): XYZ {
    const pixel = ViewUtils.worldPerPixel(data.view, plane, data.mx, data.my);
    const step = pixel === undefined ? undefined : gridStep(pixel * GRID_PIXELS);
    if (step === undefined) return hit;
    const offset = hit.sub(plane.origin);
    const [u, v] = roundToGrid([offset.dot(plane.xvec), offset.dot(plane.yvec)], step);
    return plane.origin.add(plane.xvec.multiply(u)).add(plane.yvec.multiply(v));
}

export class WorkplaneSnap extends PlaneSnapBase {
    snap(data: MouseAndDetected): SnapResult | undefined {
        return this.snapAtPlane(data.view.workplane, data);
    }
}

export class PlaneSnap extends PlaneSnapBase {
    constructor(
        readonly plane: (point: XYZ) => Plane,
        refPoint?: () => XYZ,
    ) {
        super(refPoint);
    }

    snap(data: MouseAndDetected): SnapResult | undefined {
        const point = data.view.screenToWorld(data.mx, data.my);
        const plane = this.plane(point);
        const result = this.snapAtPlane(plane, data);
        if (result) {
            result.plane = plane;
        }
        return result;
    }
}
