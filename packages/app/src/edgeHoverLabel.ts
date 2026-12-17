// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { CurveUtils, type IEdge, type IFace, type Matrix4, XYZ } from "@chili3d/core";

const round = (value: number) => String(Math.round(value * 10) / 10);

/**
 * What Shapr3D shows beside an edge under the pointer: "⌀ 10 mm" for a whole circle,
 * "R 3 mm" for an arc, otherwise the edge's length. `scale` is the part's stretch, so a
 * scaled part reads its real size. Undefined for an edge the kernel cannot measure.
 */
export function edgeHoverText(edge: IEdge, scale = 1): string | undefined {
    try {
        const trimmed = edge.curve;
        const curve = CurveUtils.isTrimmed(trimmed) ? trimmed.basisCurve : trimmed;
        if (CurveUtils.isCircle(curve)) {
            const [start, end] = edge.ends();
            const whole = start.distanceTo(end) < 1e-6;
            const r = curve.radius * scale;
            return whole ? `⌀ ${round(2 * r)} mm` : `R ${round(r)} mm`;
        }
        const length = edge.length() * scale;
        return length > 1e-6 ? `${round(length)} mm` : undefined;
    } catch {
        return undefined;
    }
}

/** Where that text goes: the middle of the edge, in world space. */
export function edgeHoverPoint(edge: IEdge, transform: Matrix4): XYZ {
    const mid = (edge.firstParameter() + edge.lastParameter()) / 2;
    return transform.ofPoint(edge.pointAt(mid));
}

/** The part's stretch along X — the uniform scale a part transform carries. */
export function transformScale(transform: Matrix4): number {
    return transform.ofVector(XYZ.unitX).length();
}

/**
 * "⌀ 5 mm" for a round face — a hole's wall or a cylinder's side — which is the size a 3D
 * print is checked by; undefined for any other face.
 */
export function faceHoverText(face: IFace, scale = 1): string | undefined {
    try {
        const surface = face.surface() as unknown as {
            radius?: unknown;
            semiAngle?: unknown;
            volume?: unknown;
        };
        // a cone has a semi-angle and a sphere a volume; only a cylinder is left with a radius
        if (typeof surface.radius !== "number" || surface.semiAngle !== undefined) return undefined;
        if (surface.volume !== undefined) return undefined;
        return `⌀ ${round(2 * surface.radius * scale)} mm`;
    } catch {
        return undefined;
    }
}
