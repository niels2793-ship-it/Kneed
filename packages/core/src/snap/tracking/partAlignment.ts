// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument } from "../../document";
import { I18n } from "../../i18n";
import { type Plane, XYZ, type XYZLike } from "../../math";
import { GeometryNode } from "../../model";
import { Axis } from "./axis";

/** Parts further down the list than this are not aligned to: a busy scene would line every pixel. */
const MAX_PARTS = 24;

export interface PartAlignmentAxes {
    axes: Axis[];
    /** What the guide reads beside the cursor: "Uitgelijnd met Lichaam 1". */
    info: string;
}

/**
 * Shapr3D's automatic guides: each part in view offers its footprint's corners and centre, seen
 * from above the plane being drawn on, and a point being placed lines up with them along the
 * plane's two directions — no hover needed first, unlike object tracking. Hidden parts, and
 * nodes without a box, offer nothing.
 */
export function partAlignmentAxes(document: IDocument, plane: Plane): PartAlignmentAxes[] {
    const result: PartAlignmentAxes[] = [];
    const parts = document.modelManager.findNodes(
        (node) => node instanceof GeometryNode && node.visible && node.parentVisible,
    );
    for (const node of parts.slice(0, MAX_PARTS)) {
        const box = (node as GeometryNode).boundingBox();
        if (box === undefined) continue;
        const info = I18n.translate("snap.alignedWith", node.name);
        for (const point of footprintPoints(box.min, box.max, plane)) {
            result.push({ axes: Axis.getAxiesAtPlane(point, plane, false), info });
        }
    }
    return result;
}

/** The four corners and the centre of the box's shadow on `plane`, lying in the plane. */
export function footprintPoints(min: XYZLike, max: XYZLike, plane: Plane): XYZ[] {
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
            for (const z of [min.z, max.z]) {
                const offset = new XYZ(x, y, z).sub(plane.origin);
                const u = offset.dot(plane.xvec);
                const v = offset.dot(plane.yvec);
                [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
            }
        }
    }
    const at = (u: number, v: number) => plane.origin.add(plane.xvec.multiply(u)).add(plane.yvec.multiply(v));
    return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), at((u0 + u1) / 2, (v0 + v1) / 2)];
}
