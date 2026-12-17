// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * The sizes a draw tool shows along the shape it is drawing, as Shapr3D shows them: dimension
 * previews in the sketch's uv, handed to `SketchMultistepCommand.showDraftSizes`.
 */

import type { DimensionPreview } from "../editor/sketchAnnotations";

/**
 * A circle's live diameter, read across it with the label just outside the far side from the
 * cursor — where the pointer is not.
 */
export function diameterSize(center: [number, number], cursor: [number, number]): DimensionPreview {
    return { kind: "diameter", center, ...beyondFarSide(center, cursor) };
}

/** A circle's live radius, drawn out from the centre away from the cursor. */
export function radiusSize(center: [number, number], cursor: [number, number]): DimensionPreview {
    return { kind: "radius", center, ...beyondFarSide(center, cursor) };
}

/**
 * An arc's live radius, drawn out from the centre through the cursor — the arc is on the cursor's
 * side of its centre, and the other side is empty.
 */
export function arcRadiusSize(center: [number, number], cursor: [number, number]): DimensionPreview {
    return { kind: "radius", center, ...beyondFarSide(center, cursor, -ARC_LABEL_REACH) };
}

/** The circle's radius, and a label spot just outside it on the far side from the cursor. */
function beyondFarSide(
    center: [number, number],
    cursor: [number, number],
    reach = DIAMETER_LABEL_REACH,
): { radius: number; position: [number, number] } {
    const [cx, cy] = center;
    const [dx, dy] = [cursor[0] - cx, cursor[1] - cy];
    return {
        radius: Math.hypot(dx, dy),
        position: [cx - dx * reach, cy - dy * reach],
    };
}

/** Where an arc's live radius label sits, in radii from the centre, past the cursor. */
const ARC_LABEL_REACH = 1.35;

/** Where a live diameter's or radius's label sits, in radii from the centre. */
const DIAMETER_LABEL_REACH = 1.25;
