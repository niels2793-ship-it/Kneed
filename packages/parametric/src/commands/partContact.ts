// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { XYZLike } from "@chili3d/core";

/** An axis-aligned box: a part's bounding box in world millimetres. */
export interface ContactBox {
    min: XYZLike;
    max: XYZLike;
}

const KEYS = ["x", "y", "z"] as const;

/**
 * The slides along world axis `axis` (0 = X, 1 = Y, 2 = Z) that bring the moving box against or
 * flush with another part: its low side onto the other's high side and back (touching), and
 * low onto low, high onto high (lined up). Along Z the bed (z = 0) is one more place to land.
 * Values are slides of the box from where it stands now.
 */
export function contactOffsets(moving: ContactBox, others: readonly ContactBox[], axis: number): number[] {
    const k = KEYS[axis];
    const lo = moving.min[k];
    const hi = moving.max[k];
    const result: number[] = [];
    for (const other of others) {
        result.push(other.max[k] - lo, other.min[k] - hi, other.min[k] - lo, other.max[k] - hi);
    }
    if (axis === 2) result.push(-lo);
    return result;
}

/**
 * The contact slide nearest `value`, if one is within `tolerance` — the magnet a dragged part
 * feels when it comes close to another part. Undefined when none is that close.
 */
export function nearestContact(
    value: number,
    candidates: readonly number[],
    tolerance: number,
): number | undefined {
    let best: number | undefined;
    let bestDistance = tolerance;
    for (const candidate of candidates) {
        const distance = Math.abs(candidate - value);
        if (distance <= bestDistance) {
            best = candidate;
            bestDistance = distance;
        }
    }
    return best;
}
