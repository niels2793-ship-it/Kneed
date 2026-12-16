// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    Dimensions,
    type IStep,
    Precision,
    PubSub,
    type ShapeMeshData,
    type XYZ,
} from "@chili3d/core";
import { applyAutoConstraints } from "../autoConstraints";
import {
    arcAngles,
    ConstraintKind,
    type SketchEntityData,
    type SketchPointRef,
    toUV,
    toWorld,
} from "../sketchModel";
import type { SketchSolver } from "../solver";
import { tangentConstraintFor } from "../solverEntities";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { type SketchPointSnapData, SketchPointStep } from "./sketchPointStep";

type UV = [number, number];

/** An open end of a line or arc: where it is, which point it is, and the way it runs on. */
export interface CurveEnd {
    readonly ref: SketchPointRef;
    readonly type: "line" | "arc";
    readonly point: UV;
    readonly direction: UV;
}

function unit(x: number, y: number): UV | undefined {
    const length = Math.hypot(x, y);
    return length < Precision.Distance ? undefined : [x / length, y / length];
}

/** The ends of one line or arc, each with the direction the curve leaves it in. */
function endsOf(entity: SketchEntityData): CurveEnd[] {
    const p = entity.params;
    if (entity.type === "line") {
        const forward = unit(p[2] - p[0], p[3] - p[1]);
        if (forward === undefined) return [];
        const back: UV = [-forward[0], -forward[1]];
        return [
            {
                ref: { entityId: entity.id, pointIndex: 0 },
                type: "line",
                point: [p[0], p[1]],
                direction: back,
            },
            {
                ref: { entityId: entity.id, pointIndex: 1 },
                type: "line",
                point: [p[2], p[3]],
                direction: forward,
            },
        ];
    }
    if (entity.type === "arc") {
        const [cx, cy, sx, sy, ex, ey] = p;
        // counter-clockwise: the tangent at a point is the radius turned a quarter left
        const atStart = unit(sy - cy, -(sx - cx));
        const atEnd = unit(-(ey - cy), ex - cx);
        if (atStart === undefined || atEnd === undefined) return [];
        return [
            { ref: { entityId: entity.id, pointIndex: 1 }, type: "arc", point: [sx, sy], direction: atStart },
            { ref: { entityId: entity.id, pointIndex: 2 }, type: "arc", point: [ex, ey], direction: atEnd },
        ];
    }
    return [];
}

/** The line or arc end nearest `point` within `tolerance`, or undefined. */
export function curveEndAt(
    entities: readonly SketchEntityData[],
    point: UV,
    tolerance: number,
): CurveEnd | undefined {
    let best: CurveEnd | undefined;
    let bestDistance = tolerance;
    for (const entity of entities) {
        for (const end of endsOf(entity)) {
            const distance = Math.hypot(end.point[0] - point[0], end.point[1] - point[1]);
            if (distance <= bestDistance) {
                best = end;
                bestDistance = distance;
            }
        }
    }
    return best;
}

/**
 * The arc leaving `start` in `direction` that ends at `end`, as solver arc params (counter-clockwise
 * from params start to params end), and whether the arc's own START is `start`. Undefined when the
 * end lies straight ahead or on `start`: no circle is tangent there.
 */
export function tangentArc(
    start: UV,
    direction: UV,
    end: UV,
): { params: number[]; startsAtStart: boolean } | undefined {
    const [sx, sy] = start;
    const [dx, dy] = direction;
    const nx = -dy;
    const ny = dx;
    const wx = sx - end[0];
    const wy = sy - end[1];
    const across = nx * wx + ny * wy;
    const span2 = wx * wx + wy * wy;
    if (span2 < Precision.Distance ** 2 || Math.abs(across) < Precision.Distance * Math.sqrt(span2))
        return undefined;
    const k = -span2 / (2 * across);
    const cx = sx + nx * k;
    const cy = sy + ny * k;
    // a centre to the left turns counter-clockwise, which is the solver's own sense
    return k > 0
        ? { params: [cx, cy, sx, sy, end[0], end[1]], startsAtStart: true }
        : { params: [cx, cy, end[0], end[1], sx, sy], startsAtStart: false };
}

/** Arc that runs on smoothly from the end of a line or arc, as Shapr3D's tangent arc does. */
@command({ key: "sketch.tangentArc", icon: "icon-arc" })
export class SketchTangentArcCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickCurveEnd"),
            new SketchPointStep("prompt.pickArcEnd", this.getEndData),
        ];
    }

    private startEnd(): CurveEnd | undefined {
        const solver = this.editor.solver;
        return curveEndAt(solver.entities(), this.uvOf(0), Math.max(this.editor.screenTolerance(), 1e-6));
    }

    protected executeMainTask(): void {
        const from = this.startEnd();
        if (from === undefined) {
            PubSub.default.pub("displayValidation", "Start the tangent arc on the end of a line or arc");
            return;
        }
        const arc = tangentArc(from.point, from.direction, this.uvOf(1));
        if (arc === undefined) {
            PubSub.default.pub(
                "displayValidation",
                "The arc end lies straight ahead: no arc is tangent there",
            );
            return;
        }
        addTangentArc(this.editor.solver, from, arc, this.editor.screenTolerance(), this.construction);
        this.solveAndCommit();
    }

    private readonly getEndData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D2,
        preview: this.preview,
    });

    private readonly preview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const start = this.stepDatas[0].point!;
        const meshes: ShapeMeshData[] = [this.meshPoint(start)];
        const from = this.startEnd();
        if (point === undefined || from === undefined) return meshes;
        const arc = tangentArc(from.point, from.direction, toUV(plane, point));
        if (arc === undefined) return [...meshes, this.meshLine(start, point)];
        const [cx, cy, sx, sy] = arc.params;
        const [, sweep] = arcAngles(arc.params);
        meshes.push(
            this.meshCreatedShape(
                "arc",
                plane.normal,
                toWorld(plane, cx, cy),
                toWorld(plane, sx, sy),
                (sweep * 180) / Math.PI,
            ),
        );
        return meshes;
    };
}

/**
 * Adds `arc` (from `tangentArc`) to the sketch, joined and tangent to `from`, and returns its
 * id. Only its free end takes the drawing hints' snaps; the joined end is stated here.
 */
export function addTangentArc(
    solver: SketchSolver,
    from: CurveEnd,
    arc: { params: number[]; startsAtStart: boolean },
    pointTolerance: number,
    construction: boolean,
): number {
    const [cx, cy, sx, sy, ex, ey] = arc.params;
    const id = solver.addArc(cx, cy, sx, sy, ex, ey);
    if (construction) solver.setConstruction(id, true);
    applyAutoConstraints(solver, id, { pointTolerance }, [arc.startsAtStart ? 2 : 1]);
    joinTangent(solver, from, { entityId: id, pointIndex: arc.startsAtStart ? 1 : 2 });
    return id;
}

/** Joins the arc's end onto the curve's end and makes the two tangent there. */
function joinTangent(solver: SketchSolver, from: CurveEnd, arcEnd: SketchPointRef): void {
    const refs: [SketchPointRef, SketchPointRef] = [from.ref, arcEnd];
    if (
        !solver.hasConstraint(ConstraintKind.P2PCoincident, refs) &&
        !solver.hasConstraint(ConstraintKind.P2PCoincident, [arcEnd, from.ref])
    ) {
        solver.addConstraint({ kind: ConstraintKind.P2PCoincident, refs });
    }
    const tangent = tangentConstraintFor(from.type, from.ref.entityId, "arc", arcEnd.entityId);
    // the hints may already have inferred the tangency at the joint
    if (
        tangent !== undefined &&
        solver.constraintKindsOn(arcEnd.entityId).every((kind) => kind !== tangent.kind)
    ) {
        solver.addConstraint(tangent);
    }
}
