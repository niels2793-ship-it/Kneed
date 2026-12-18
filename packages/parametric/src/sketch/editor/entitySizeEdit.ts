// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { inferDimension } from "../dimensionInference";
import {
    entityRadius,
    isDatumEntityId,
    pointRefKey,
    type SketchConstraintData,
    type SketchEntityData,
} from "../sketchModel";
import { allowsConstraintOnRefs } from "../solverEntities";
import { commitDimension } from "./dimensionCommit";
import type { SketchEditor } from "./sketchEditor";

/** How far beside a line its new length label sits, in screen tolerances (8 px each). */
const LABEL_OFFSET_TOLERANCES = 4;

/**
 * What double-clicking a line, circle or arc does, as in Shapr3D: type its size. A size it
 * already has opens that dimension's value; otherwise the dimension the Dimension tool would
 * place on it is placed beside it and its value asked for (cancelling takes it away again).
 * Answers whether the entity had a size to type — a free curve, a point or a datum axis has none.
 */
export function editEntitySize(editor: SketchEditor, entityId: number): boolean {
    const plan = inferDimension([{ kind: "entity", entityId }], editor.solver);
    const entity = editor.solver.entity(entityId);
    if (plan === undefined || entity === undefined) return false;
    const resolved = plan.resolve(defaultLabel(editor, entity));
    if (resolved === undefined) return false;
    const { constraint } = resolved;

    const existing = editor.solver
        .toData()
        .constraints.find((held) => held.driven !== true && sameReading(held, constraint));
    if (existing !== undefined) {
        editor.editDatum(existing.id);
        return true;
    }
    if (!allowsConstraintOnRefs(editor.solver, constraint.kind, constraint.refs)) return false;
    void commitDimension(editor, constraint, resolved.anchor, resolved.initial, {
        positiveOnly: resolved.positiveOnly,
    });
    return true;
}

/** Same kind over the same points, whichever way round they were picked. */
function sameReading(held: SketchConstraintData, wanted: Omit<SketchConstraintData, "id">): boolean {
    if (held.kind !== wanted.kind || held.refs.length !== wanted.refs.length) return false;
    const keys = new Set(held.refs.map(pointRefKey));
    return wanted.refs.every((ref) => keys.has(pointRefKey(ref)));
}

/**
 * Where the new label goes: beside a line, on the side away from the rest of the sketch (so a
 * rectangle's lengths read outside it); out along the diagonal of a circle or arc.
 */
export function defaultLabel(editor: SketchEditor, entity: SketchEntityData): [number, number] {
    const p = entity.params;
    if (entity.type !== "line") {
        const r = entityRadius(entity);
        return [p[0] + r * 0.9, p[1] + r * 0.9];
    }
    const mid: [number, number] = [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2];
    const length = Math.hypot(p[2] - p[0], p[3] - p[1]) || 1;
    let normal: [number, number] = [-(p[3] - p[1]) / length, (p[2] - p[0]) / length];
    const centre = sketchCentre(editor);
    if ((mid[0] - centre[0]) * normal[0] + (mid[1] - centre[1]) * normal[1] < 0) {
        normal = [-normal[0], -normal[1]];
    }
    const offset = editor.screenTolerance() * LABEL_OFFSET_TOLERANCES || length * 0.15;
    return [mid[0] + normal[0] * offset, mid[1] + normal[1] * offset];
}

/** The average of the sketch's line ends and curve centres: which side of a line is "inside". */
function sketchCentre(editor: SketchEditor): [number, number] {
    let u = 0;
    let v = 0;
    let n = 0;
    for (const entity of editor.solver.entities()) {
        if (isDatumEntityId(entity.id) || entity.construction === true) continue;
        if (entity.type === "line") {
            u += entity.params[0] + entity.params[2];
            v += entity.params[1] + entity.params[3];
            n += 2;
        } else if (entity.type === "circle" || entity.type === "arc") {
            u += entity.params[0];
            v += entity.params[1];
            n += 1;
        }
    }
    return n === 0 ? [0, 0] : [u / n, v / n];
}
