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
import type { TentativeEntity } from "../autoConstraints";
import { arcAngles, toUV, toWorld } from "../sketchModel";
import { arcRadiusSize } from "./draftSizes";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { type SketchPointSnapData, SketchPointStep } from "./sketchPointStep";

type UV = [number, number];

/**
 * The arc from `start` to `end` that passes through `through`, as the solver's arc params
 * (centre, start, end; counter-clockwise from start to end). Undefined when the three points
 * are (nearly) on one line — there is no circle through them.
 */
export function threePointArc(start: UV, end: UV, through: UV): number[] | undefined {
    const [ax, ay] = start;
    const [bx, by] = end;
    const [mx, my] = through;
    const d = 2 * (ax * (my - by) + mx * (by - ay) + bx * (ay - my));
    const span = Math.hypot(bx - ax, by - ay);
    if (span < Precision.Distance || Math.abs(d) < Precision.Distance * span) return undefined;
    const a2 = ax * ax + ay * ay;
    const b2 = bx * bx + by * by;
    const m2 = mx * mx + my * my;
    const cx = (a2 * (my - by) + m2 * (by - ay) + b2 * (ay - my)) / d;
    const cy = (a2 * (bx - mx) + m2 * (ax - bx) + b2 * (mx - ax)) / d;
    // Counter-clockwise from start to end passes `through` when it lies left of start→end.
    const left = (mx - ax) * (by - ay) - (my - ay) * (bx - ax) > 0;
    return left ? [cx, cy, ax, ay, bx, by] : [cx, cy, bx, by, ax, ay];
}

/** Arc through three points, as Shapr3D draws one: its two ends, then a point on the bend. */
@command({ key: "sketch.arc3Point", icon: "icon-arc" })
export class SketchArc3PointCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickArcEnd", this.getEndData),
            new SketchPointStep("prompt.pickArcThrough", this.getThroughData),
        ];
    }

    protected executeMainTask(): void {
        const params = threePointArc(this.uvOf(0), this.uvOf(1), this.uvOf(2));
        if (params === undefined) {
            PubSub.default.pub("displayValidation", "The three points are on one line");
            return;
        }
        const [cx, cy, sx, sy, ex, ey] = params;
        this.commitNewEntity(this.editor.solver.addArc(cx, cy, sx, sy, ex, ey));
    }

    private readonly getEndData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        preview: (point) => {
            const start = this.stepDatas[0].point!;
            if (point === undefined) {
                this.showDraftSizes([]);
                return [this.meshPoint(start)];
            }
            const plane = this.editor.node.plane;
            this.showDraftSizes([{ kind: "edge", p1: this.uvOf(0), p2: toUV(plane, point) }]);
            return [this.meshPoint(start), this.meshLine(start, point)];
        },
    });

    private readonly getThroughData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[1].point!,
        preview: this.arcPreview,
        tentative: (probe): TentativeEntity | undefined => {
            const params = threePointArc(this.uvOf(0), this.uvOf(1), probe);
            return params === undefined ? undefined : { type: "arc", params };
        },
    });

    private readonly arcPreview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const start = this.stepDatas[0].point!;
        const end = this.stepDatas[1].point!;
        const meshes: ShapeMeshData[] = [this.meshPoint(start), this.meshPoint(end)];
        const params = point && threePointArc(this.uvOf(0), this.uvOf(1), toUV(plane, point));
        // the radius the arc through the cursor would have, read out through the cursor
        this.showDraftSizes(
            params && point ? [arcRadiusSize([params[0], params[1]], toUV(plane, point))] : [],
        );
        if (point === undefined) return meshes;
        if (params === undefined) return [...meshes, this.meshLine(start, end)];
        const [cx, cy, sx, sy] = params;
        const [, sweep] = arcAngles(params);
        const center = toWorld(plane, cx, cy);
        const from = toWorld(plane, sx, sy);
        meshes.push(this.meshCreatedShape("arc", plane.normal, center, from, (sweep * 180) / Math.PI));
        return meshes;
    };
}
