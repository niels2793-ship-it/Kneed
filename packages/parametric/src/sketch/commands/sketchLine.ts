// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    AsyncController,
    command,
    Dimensions,
    type IStep,
    Precision,
    PubSub,
    type ShapeMeshData,
    type SnapResult,
    type XYZ,
} from "@chili3d/core";
import type { TentativeEntity } from "../autoConstraints";
import { arcAngles, type SketchPointRef, toUV, toWorld } from "../sketchModel";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { type SketchPointSnapData, SketchPointStep } from "./sketchPointStep";
import { addTangentArc, type CurveEnd, curveEndAt, tangentArc } from "./sketchTangentArc";

/** Line params in sketch uv for the endpoints `start` and `end`. */
function lineParams(start: [number, number], end: [number, number]): [number, number, number, number] {
    return [start[0], start[1], end[0], end[1]];
}

/**
 * The line tool draws a chain: every pick after the first commits the segment from
 * the point picked before it and becomes the chain's new end, so the segments stay
 * connected without re-picking the point they share. A pick on the chain's start
 * closes the loop and ends the chain; Escape (or Enter) ends it too, without the
 * closing segment. Either way what is already committed stays, and the tool is left
 * armed for the next chain; the same key at a first point, which draws nothing,
 * leaves the tool instead. `stepDatas[0]` is the chain's end between picks, which
 * is what the step's reference point, preview and tentative read.
 *
 * `A` while a chain is under way makes the next segment an arc that runs on smoothly from
 * the last one, as Shapr3D's line tool bends into an arc; after that arc it draws lines again.
 */
@command({ key: "sketch.line", icon: "icon-line" })
export class SketchLineCommand extends SketchMultistepCommand {
    /** The chain being drawn — the one thing a later segment needs to know about the first. */
    private chain?: { start: SketchPointRef; segments: number; last: number };
    /** The next segment is a tangent arc rather than a line (`A` toggles it). */
    private arcMode = false;

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickNextPointOrFinish", this.getNextPointData),
        ];
    }

    protected override async executeAsync(): Promise<void> {
        if (!(await this.canExcute())) return;

        const steps = this.getSteps();
        while (true) {
            this.chain = undefined;
            const start = await this.pick(steps[0]);
            if (start === undefined) return;

            this.stepDatas = [start];
            await this.extendChain(steps[1]);
            // the panel's ✗ ends the tool, while Escape/Enter only ends the chain
            if (this.isCanceled) return;
        }
    }

    /** Commits the segment from the chain's end (`stepDatas[0]`) to the point just picked. */
    protected executeMainTask(): void {
        this.commitSegment();
    }

    /** Commits the next segment; false when an arc was asked for and none fits there. */
    private commitSegment(): boolean {
        if (this.arcMode && this.chain !== undefined) return this.commitArc();
        const id = this.editor.solver.addLine(...lineParams(this.uvOf(0), this.uvOf(1)));
        this.addToChain(id, { entityId: id, pointIndex: 0 });
        this.commitNewEntity(id);
        return true;
    }

    private commitArc(): boolean {
        const from = this.chainEnd();
        const arc = from && tangentArc(from.point, from.direction, this.uvOf(1));
        if (from === undefined || arc === undefined) {
            PubSub.default.pub(
                "displayValidation",
                "The arc end lies straight ahead: no arc is tangent there",
            );
            return false;
        }
        const solver = this.editor.solver;
        const id = addTangentArc(solver, from, arc, this.editor.screenTolerance(), this.construction);
        this.addToChain(id, { entityId: id, pointIndex: 1 });
        this.arcMode = false;
        this.solveAndCommit();
        return true;
    }

    private addToChain(id: number, start: SketchPointRef): void {
        // the chain starts at the first segment's first point, held as a ref so it can
        // be read back wherever a later solve has moved it
        this.chain ??= { start, segments: 0, last: id };
        this.chain.segments++;
        this.chain.last = id;
    }

    /** The open end of the chain's last segment, and the way it runs on. */
    private chainEnd(): CurveEnd | undefined {
        if (this.chain === undefined) return undefined;
        const last = this.editor.solver.entities().filter((e) => e.id === this.chain!.last);
        return curveEndAt(last, this.uvOf(0), Math.max(this.editor.screenTolerance(), 1e-6));
    }

    /** Adds segments from `step`'s picks until one is cancelled or closes the loop. */
    private async extendChain(step: IStep): Promise<void> {
        this.arcMode = false;
        window.addEventListener("keydown", this.onKey, true);
        try {
            await this.addSegments(step);
        } finally {
            window.removeEventListener("keydown", this.onKey, true);
        }
    }

    private async addSegments(step: IStep): Promise<void> {
        while (true) {
            const next = await this.pick(step);
            if (next === undefined) return;

            const closes = this.closesChain(next.point!);
            // a one-segment chain has no loop to close: the closing copy would only
            // repeat the segment already drawn, so the pick just ends the chain
            if (closes && this.chain!.segments < 2) return;

            this.stepDatas.push(next);
            if (!this.commitSegment()) {
                this.stepDatas.pop();
                continue;
            }
            this.stepDatas = [next];
            if (closes) return;
        }
    }

    /**
     * Whether the pick landed on the chain's start point — as it is now, not as it was
     * picked: the snap resolves onto the point's current position, and a solve may
     * have moved it since.
     */
    private closesChain(point: XYZ): boolean {
        if (this.chain === undefined) return false;

        const [u, v] = toUV(this.editor.node.plane, point);
        const [su, sv] = this.editor.solver.pointOf(this.chain.start);
        return Math.hypot(u - su, v - sv) <= Precision.Distance;
    }

    /** `A` with a segment drawn: the next one bends (or, pressed again, goes straight). */
    private readonly onKey = (event: KeyboardEvent) => {
        if (event.key.toLowerCase() !== "a" || event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.chain === undefined || isTypingIntoField()) return;
        event.preventDefault();
        event.stopPropagation();
        this.arcMode = !this.arcMode;
        PubSub.default.pub("showToast", this.arcMode ? "toast.sketch.lineArc" : "toast.sketch.lineStraight");
    };

    private async pick(step: IStep): Promise<SnapResult | undefined> {
        this.controller = new AsyncController();
        try {
            return await step.execute(this.document, this.controller);
        } finally {
            this.clearDraftSizes();
        }
    }

    private readonly getNextPointData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1D2,
        preview: this.linePreview,
        tentative: (probe): TentativeEntity | undefined => {
            if (!this.arcMode) return { type: "line", params: lineParams(this.uvOf(0), probe) };
            const from = this.chainEnd();
            const arc = from && tangentArc(from.point, from.direction, probe);
            return arc === undefined ? undefined : { type: "arc", params: arc.params };
        },
    });

    private readonly linePreview = (point: XYZ | undefined) => {
        const end = this.stepDatas[0].point!;
        if (point === undefined || this.arcMode) this.showDraftSizes([]);
        if (point === undefined) {
            return [this.meshPoint(end)];
        }
        if (this.arcMode) return this.arcPreview(end, point);
        const plane = this.editor.node.plane;
        this.showDraftSizes([{ kind: "edge", p1: toUV(plane, end), p2: toUV(plane, point) }]);
        return [this.meshPoint(end), this.meshLine(end, point)];
    };

    private arcPreview(end: XYZ, point: XYZ): ShapeMeshData[] {
        const plane = this.editor.node.plane;
        const from = this.chainEnd();
        const arc = from && tangentArc(from.point, from.direction, toUV(plane, point));
        if (arc === undefined) return [this.meshPoint(end), this.meshLine(end, point)];
        const [cx, cy, sx, sy] = arc.params;
        const [, sweep] = arcAngles(arc.params);
        return [
            this.meshPoint(end),
            this.meshCreatedShape(
                "arc",
                plane.normal,
                toWorld(plane, cx, cy),
                toWorld(plane, sx, sy),
                (sweep * 180) / Math.PI,
            ),
        ];
    }
}

function isTypingIntoField(): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (active === null) return false;
    return active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable;
}
