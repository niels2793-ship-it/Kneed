// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { entityPointCount, isDatumEntityId } from "./sketchModel";
import type { SketchSolver } from "./solver";
import { snapTargetEntities } from "./solverEntities";

type UV = readonly [number, number];

/** Where the probe lands once lined up, and the sketch points it lines up with. */
export interface AlignmentGuide {
    position: [number, number];
    /** One point per lined-up direction: the guide is drawn dashed from it to `position`. */
    sources: [number, number][];
}

/**
 * Which coordinate a probe may NOT move: "v" when it already rides a horizontal line (only its
 * u may line up), "u" when it rides a vertical one.
 */
export type AlignmentLock = "u" | "v";

/**
 * Shapr3D's dashed inference guides: a probe straight above, below or beside an existing
 * point within `tolerance` moves onto that point's u or v — both when it is near both. Of the
 * points on one line the nearest one is the guide's source, so its dash stays short. A probe
 * on the point itself is a point snap, not an alignment, and is left alone.
 */
export function alignmentGuide(
    points: readonly UV[],
    probe: UV,
    tolerance: number,
    lock?: AlignmentLock,
): AlignmentGuide | undefined {
    const near = (p: UV) => Math.abs(p[0] - probe[0]) <= tolerance && Math.abs(p[1] - probe[1]) <= tolerance;
    const candidates = points.filter((p) => !near(p));
    const vertical = lock === "u" ? undefined : closestOnLine(candidates, probe, 0, tolerance);
    const horizontal = lock === "v" ? undefined : closestOnLine(candidates, probe, 1, tolerance);
    if (vertical === undefined && horizontal === undefined) return undefined;
    const position: [number, number] = [vertical?.[0] ?? probe[0], horizontal?.[1] ?? probe[1]];
    const sources = [vertical, horizontal].filter((p): p is UV => p !== undefined).map((p) => [p[0], p[1]]);
    return { position, sources: sources as [number, number][] };
}

/**
 * The point whose `axis` coordinate is within `tolerance` of the probe's — the closest in that
 * coordinate first, then the closest along the guide.
 */
function closestOnLine(points: readonly UV[], probe: UV, axis: 0 | 1, tolerance: number): UV | undefined {
    const other = 1 - axis;
    let best: UV | undefined;
    for (const p of points) {
        const off = Math.abs(p[axis] - probe[axis]);
        if (off > tolerance) continue;
        if (best === undefined) {
            best = p;
            continue;
        }
        const bestOff = Math.abs(best[axis] - probe[axis]);
        const closer = off < bestOff - 1e-9;
        const tie = Math.abs(off - bestOff) <= 1e-9;
        if (closer || (tie && Math.abs(p[other] - probe[other]) < Math.abs(best[other] - probe[other])))
            best = p;
    }
    return best;
}

/**
 * The points a probe can line up with: every point of the sketch's own and external
 * entities. The origin is left out: the datum axes through it already snap.
 */
export function alignmentPoints(solver: SketchSolver): [number, number][] {
    return snapTargetEntities(solver)
        .filter((entity) => !isDatumEntityId(entity.id))
        .flatMap((entity) =>
            Array.from({ length: entityPointCount(entity) }, (_, pointIndex) =>
                solver.pointOf({ entityId: entity.id, pointIndex }),
            ),
        );
}
