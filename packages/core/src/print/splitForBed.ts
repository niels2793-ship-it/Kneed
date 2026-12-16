// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Matrix4, Plane, XYZ } from "../math";
import type { IShape, IShapeFactory } from "../shape";

/** Room left between the pieces so they can be told apart and picked one by one. */
export const SPLIT_GAP = 10;

export interface SplitPlan {
    /** 0 = x, 1 = y, 2 = z. */
    axis: 0 | 1 | 2;
    pieces: number;
}

/**
 * How a part of this size is cut so every piece stays within `max` mm: across its longest side,
 * into as few equal pieces as that takes. Undefined when the part already fits.
 */
export function splitPlan(size: readonly [number, number, number], max: number): SplitPlan | undefined {
    const axis = size.indexOf(Math.max(...size)) as 0 | 1 | 2;
    const pieces = Math.ceil(size[axis] / max - 1e-9);
    return pieces > 1 ? { axis, pieces } : undefined;
}

const component = (point: XYZ, axis: number) => [point.x, point.y, point.z][axis];
const along = (axis: number, value: number) =>
    new XYZ(axis === 0 ? value : 0, axis === 1 ? value : 0, axis === 2 ? value : 0);

/**
 * The part (already in world space) cut into equal slabs across `plan.axis`; each piece is moved
 * `SPLIT_GAP` further along that axis than the one before, so the cut stays easy to see.
 */
export function splitShape(factory: IShapeFactory, shape: IShape, plan: SplitPlan): Result<IShape[]> {
    const box = shape.boundingBox();
    const min = new XYZ(box.min.x, box.min.y, box.min.z);
    const max = new XYZ(box.max.x, box.max.y, box.max.z);
    const size = max.sub(min);
    const margin = 1;
    const step = component(size, plan.axis) / plan.pieces;
    const pieces: IShape[] = [];
    for (let i = 0; i < plan.pieces; i++) {
        const slabSize = [size.x + 2 * margin, size.y + 2 * margin, size.z + 2 * margin];
        slabSize[plan.axis] = step;
        const origin = min.sub(new XYZ(margin, margin, margin)).add(along(plan.axis, margin + i * step));
        const slab = factory.box(Plane.XY.translateTo(origin), slabSize[0], slabSize[1], slabSize[2]);
        if (!slab.isOk) return Result.err(slab.error);
        const piece = factory.booleanCommon([shape], [slab.value]);
        if (!piece.isOk) return Result.err(piece.error);
        const shift = along(plan.axis, i * SPLIT_GAP);
        pieces.push(piece.value.transformedMul(Matrix4.fromTranslation(shift.x, shift.y, shift.z)));
    }
    return Result.ok(pieces);
}
