// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { FaceMeshData, XYZ } from "@chili3d/core";
import { REGION_TINT_COLOR } from "../editor/regionTint";

/**
 * The region a closed shape being drawn will bound, as one flat fan of triangles over its
 * outline (`outline` convex and in order: a rectangle's corners, points around a circle) — the
 * same faint tint the sketch gives a closed region once it is committed, shown while drawing.
 * Undefined below three points.
 */
export function draftFillMesh(outline: readonly XYZ[], normal: XYZ): FaceMeshData | undefined {
    if (outline.length < 3) return undefined;
    const position = new Float32Array(outline.length * 3);
    const normals = new Float32Array(outline.length * 3);
    outline.forEach((point, i) => {
        position.set([point.x, point.y, point.z], i * 3);
        normals.set([normal.x, normal.y, normal.z], i * 3);
    });
    const index = new Uint32Array((outline.length - 2) * 3);
    for (let i = 1; i < outline.length - 1; i++) index.set([0, i, i + 1], (i - 1) * 3);
    return {
        position,
        normal: normals,
        uv: new Float32Array(outline.length * 2),
        index,
        range: [],
        groups: [],
        color: REGION_TINT_COLOR,
    };
}
