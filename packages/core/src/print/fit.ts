// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Matrix4 } from "../math";
import type { IFace, IShape, IShapeFactory } from "../shape";
import { ShapeTypes } from "../shape";

/**
 * Fits: how much room a part gets in the hole it goes into. A press fit holds by itself, a sliding
 * fit moves by hand, a loose fit falls in. The numbers suit a K2 with PLA; the tolerance test
 * (a calibration print) shows what a printer really needs, and the user's own numbers are kept.
 */
export const FIT_TYPES = ["press", "slide", "loose"] as const;
export type FitType = (typeof FIT_TYPES)[number];

export const DEFAULT_FITS: Record<FitType, number> = { press: 0.1, slide: 0.2, loose: 0.3 };

/** "press=0.15;slide=0.25" → the clearances in it, the defaults for the rest. */
export function parseFits(text: string | null | undefined): Record<FitType, number> {
    const fits = { ...DEFAULT_FITS };
    for (const entry of (text ?? "").split(";")) {
        const [type, value] = entry.split("=");
        const mm = Number(value);
        if ((FIT_TYPES as readonly string[]).includes(type) && mm >= 0 && mm <= 2) fits[type as FitType] = mm;
    }
    return fits;
}

export function formatFits(fits: Record<FitType, number>): string {
    return FIT_TYPES.map((type) => `${type}=${fits[type]}`).join(";");
}

/** A part grown by `clearance` all round, and whether that is exact or the fallback. */
export interface GrownPart {
    shape: IShape;
    exact: boolean;
}

/**
 * The part grown by `clearance` on every face: cutting it out of another part leaves a hole the
 * part fits in with that much room. Where the kernel cannot offset the part (a rounded edge
 * running into a sharp one, say), the part is swept by `clearance` along the three axes instead:
 * the room is then exact on faces square to an axis and a little less on slanted ones.
 */
export function growPart(f: IShapeFactory, shape: IShape, clearance: number): Result<GrownPart> {
    if (clearance <= 0) return Result.ok({ shape, exact: true });
    const faces = shape.findSubShapes(ShapeTypes.face) as IFace[];
    const offset = f.offsetFacesTracked?.(shape, faces, clearance);
    if (offset?.isOk) return Result.ok({ shape: offset.value.shape, exact: true });
    const copies: IShape[] = [];
    for (const axis of [0, 1, 2]) {
        for (const sign of [-1, 1]) {
            const d = [0, 0, 0];
            d[axis] = sign * clearance;
            copies.push(shape.transformedMul(Matrix4.fromTranslation(d[0], d[1], d[2])));
        }
    }
    const swept = f.booleanFuse([shape], copies, true);
    return swept.isOk ? Result.ok({ shape: swept.value, exact: false }) : Result.err(swept.error);
}
