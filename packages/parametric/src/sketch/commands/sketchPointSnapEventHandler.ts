// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type AsyncController,
    GRID_PIXELS,
    gridStep,
    type IDocument,
    type IView,
    MeshDataUtils,
    type MessageType,
    PointSnapEventHandler,
    roundToGrid,
    type ShapeType,
    type SnapResult,
    VisualConfig,
    type XYZ,
} from "@chili3d/core";
import { type AlignmentLock, alignmentGuide, alignmentPoints } from "../alignmentGuides";
import { type DragSnap, snapConstraintKind, snapPosition } from "../autoConstraints";
import { applyConstraintIcon, badgeSymbol } from "../editor/sketchAnnotations";
import style from "../editor/sketchAnnotations.module.css";
import { SketchEditor } from "../editor/sketchEditor";
import { type ConstraintKind, toUV, toWorld } from "../sketchModel";
import type { SketchPointSnapData } from "./sketchPointStep";

/** The sketch's snap reach in px (`screenTolerance`). */
const SNAP_PIXELS = 8;
/** The grid's finest step is `GRID_PIXELS` px. */
const GRID_PIXELS_PER_SNAP_PIXELS = GRID_PIXELS / SNAP_PIXELS;
/**
 * An alignment guide's dashes, in px: the edge mesh's own dash is 30 mm, a single stroke at
 * sketch scale.
 */
const GUIDE_DASH_PX = 5;
const GUIDE_GAP_PX = 4;

/**
 * Point-snap handler for sketch drawing: snaps the cursor onto sketch targets
 * (origin, existing points, lines, axes, circles, arcs) before the core object
 * snap, and shows the constraint icon it would add as the float tip instead of a
 * text prompt. When the entity the probe would complete is about to come out
 * tangent, the hint shows that instead — the tangency is the constraint that
 * shapes the entity, the incidence it rides on is already implied by the snap.
 */
export class SketchPointSnapEventHandler extends PointSnapEventHandler {
    private sketchSnap?: DragSnap;
    /** Tangency the probe's entity would get: shown in place of the snap's own icon. */
    private sketchTangentKind?: ConstraintKind;
    /** The dashed guides on screen, and the document they are shown in. */
    private guideIds: number[] = [];
    private guideDocument?: IDocument;

    constructor(
        document: IDocument,
        controller: AsyncController,
        private readonly sketchData: SketchPointSnapData,
    ) {
        super(document, controller, sketchData);
    }

    protected override findSnapPoint(shapeType: ShapeType, view: IView, event: PointerEvent): void {
        this.removeGuides();
        const editor = SketchEditor.getActive();
        const hit = editor?.node.plane.intersectRay(view.rayAt(event.offsetX, event.offsetY));
        if (editor === undefined || hit === undefined) {
            this.sketchTangentKind = undefined;
            this.fallbackToCoreSnap(shapeType, view, event);
            return;
        }

        const probe = toUV(editor.node.plane, hit);
        const tolerance = editor.screenTolerance();
        const { position, snap, tangentKind } = snapPosition(
            editor.solver,
            probe,
            { pointTolerance: tolerance, lineTolerance: tolerance },
            (snapped) => this.sketchData.tentative?.(snapped),
        );
        // no snap under the cursor is still worth a tangency hint: the core snap
        // carries the prompt, and the entity comes out tangent all the same
        if (snap === undefined) {
            this.sketchTangentKind = tangentKind;
            this.fallbackToCoreSnap(shapeType, view, event);
            if (!event.altKey) {
                this.snapToGrid(editor, tolerance);
                this.alignToSketchPoints(editor, tolerance, view);
            }
            return;
        }

        const onLine = event.altKey ? undefined : this.roundedOnLine(editor, snap, position, tolerance);
        const point = toWorld(editor.node.plane, ...(onLine ?? position));
        // honour the step's validator (e.g. a circle radius point must not land on its center)
        if (this.data.validator !== undefined && !this.data.validator(point)) {
            this.sketchTangentKind = undefined;
            this.fallbackToCoreSnap(shapeType, view, event);
            return;
        }

        this.sketchSnap = snap;
        this.sketchTangentKind = tangentKind;
        this._snaped = { view, point, info: "", shapes: [], type: "feature" };
    }

    private fallbackToCoreSnap(shapeType: ShapeType, view: IView, event: PointerEvent): void {
        this.sketchSnap = undefined;
        super.findSnapPoint(shapeType, view, event);
    }

    /**
     * A plain hit on the sketch plane moves to the nearest grid point; any real snap (a point,
     * an edge, a tracking line) is left alone, and so is a step's validator saying no.
     */
    private snapToGrid(editor: SketchEditor, tolerance: number): void {
        const snapped = this._snaped;
        const step = gridStep(tolerance * GRID_PIXELS_PER_SNAP_PIXELS);
        if (snapped?.type !== "onSurface" || snapped.point === undefined || step === undefined) return;
        const plane = editor.node.plane;
        if (Math.abs(snapped.point.sub(plane.origin).dot(plane.normal)) > 1e-6) return;
        const point =
            this.roundedSize(snapped.point, step) ??
            toWorld(plane, ...roundToGrid(toUV(plane, snapped.point), step));
        if (this.data.validator !== undefined && !this.data.validator(point)) return;
        const distance = this.data.refPoint?.().distanceTo(point) ?? snapped.distance;
        this._snaped = { ...snapped, point, distance };
    }

    /**
     * For a step that asks one size from its reference point: `point` moved along its own
     * direction to where that size (as it is typed and shown, so a circle's diameter) is a
     * whole number of grid steps. Undefined for any other step, or a size that rounds to nothing.
     */
    private roundedSize(point: XYZ, step: number): XYZ | undefined {
        const ref = this.sketchData.roundDistance ? this.data.refPoint?.() : undefined;
        if (ref === undefined) return undefined;
        const scale = this.data.distanceScale ?? 1;
        const distance = ref.distanceTo(point);
        const size = Math.round(distance / scale / step) * step;
        if (!(size > 0) || distance < 1e-9) return undefined;
        return ref.add(point.sub(ref).multiply((size * scale) / distance));
    }

    /**
     * The same for a probe held on a line (an axis, an edge): the spot on that line, nearest the
     * probe, where the size from the reference point is a whole number of grid steps. Undefined
     * when the step asks no such size, or the line has no such spot near the probe.
     */
    private roundedOnLine(
        editor: SketchEditor,
        snap: DragSnap,
        position: [number, number],
        tolerance: number,
    ): [number, number] | undefined {
        if (snap.kind !== "line" || snap.midpoint || !this.sketchData.roundDistance) return undefined;
        const ref = this.data.refPoint?.();
        const step = gridStep(tolerance * GRID_PIXELS_PER_SNAP_PIXELS);
        if (ref === undefined || step === undefined) return undefined;
        const [cu, cv] = toUV(editor.node.plane, ref);
        const scale = this.data.distanceScale ?? 1;
        const radius =
            Math.round(Math.hypot(position[0] - cu, position[1] - cv) / scale / step) * step * scale;
        const [x1, y1] = editor.solver.pointOf(snap.lineRefs[0]);
        const [x2, y2] = editor.solver.pointOf(snap.lineRefs[1]);
        const length = Math.hypot(x2 - x1, y2 - y1);
        if (!(radius > 0) || length < 1e-9) return undefined;
        const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
        // the foot of the reference point on the line, and how far along it the circle crosses
        const along = (cu - x1) * dx + (cv - y1) * dy;
        const off = Math.hypot(cu - (x1 + along * dx), cv - (y1 + along * dy));
        if (off >= radius) return undefined;
        const reach = Math.sqrt(radius * radius - off * off);
        const probe = (position[0] - x1) * dx + (position[1] - y1) * dy;
        const t =
            Math.abs(along + reach - probe) <= Math.abs(along - reach - probe)
                ? along + reach
                : along - reach;
        return Math.abs(t - probe) <= step * scale + 1e-9 ? [x1 + t * dx, y1 + t * dy] : undefined;
    }

    /**
     * A probe in line with an existing point moves onto that line, with a dashed guide from the
     * point — on top of the grid, and along a tracking axis only in the direction it leaves free.
     */
    private alignToSketchPoints(editor: SketchEditor, tolerance: number, view: IView): void {
        const snapped = this._snaped;
        if (snapped?.point === undefined || (snapped.type !== "onSurface" && snapped.type !== "trace"))
            return;
        const plane = editor.node.plane;
        if (Math.abs(snapped.point.sub(plane.origin).dot(plane.normal)) > 1e-6) return;
        const probe = toUV(plane, snapped.point);
        const lock = snapped.type === "trace" ? traceLock(probe, snapped.refPoint, plane) : undefined;
        if (lock === null) return;
        const guide = alignmentGuide(alignmentPoints(editor.solver), probe, tolerance, lock);
        if (guide === undefined) return;
        const point = toWorld(plane, guide.position[0], guide.position[1]);
        if (this.data.validator !== undefined && !this.data.validator(point)) return;
        const distance = this.data.refPoint?.().distanceTo(point) ?? snapped.distance;
        this._snaped = { ...snapped, point, distance };
        const pixel = tolerance / SNAP_PIXELS;
        this.showGuides(
            view,
            guide.sources.map((uv) => toWorld(plane, uv[0], uv[1])),
            point,
            pixel,
        );
    }

    private showGuides(view: IView, sources: XYZ[], point: XYZ, pixel: number): void {
        const context = view.document.visual.context;
        this.guideDocument = view.document;
        for (const source of sources) {
            const position = dashes(source, point, GUIDE_DASH_PX * pixel, GUIDE_GAP_PX * pixel);
            if (position.length === 0) continue;
            const mesh = MeshDataUtils.createEdgeMesh(
                source,
                point,
                VisualConfig.temporaryEdgeColor,
                "solid",
            );
            this.guideIds.push(context.displayMesh([{ ...mesh, position }]));
        }
    }

    private removeGuides(): void {
        if (this.guideIds.length === 0) return;
        const context = this.guideDocument?.visual.context;
        for (const id of this.guideIds) context?.removeMesh(id);
        this.guideIds = [];
    }

    override dispose(): void {
        this.removeGuides();
        super.dispose();
    }

    protected override formatSnapPrompt(
        snaped: SnapResult,
    ): HTMLElement | { level: MessageType; msg: string } | undefined {
        const icon = this.sketchSnapIcon();
        if (icon) return icon;
        // the sizes already stand along the shape: the tip keeps only what was snapped to
        if (SketchEditor.getActive()?.annotations.showsDimensionPreview)
            return snaped.info ? { level: "info", msg: snaped.info } : undefined;
        return super.formatSnapPrompt(snaped);
    }

    private sketchSnapIcon(): HTMLElement | undefined {
        const snap = this.sketchSnap;
        const kind = this.sketchTangentKind ?? (snap === undefined ? undefined : snapConstraintKind(snap));
        if (kind === undefined) return undefined;
        const symbol = badgeSymbol(kind);
        if (symbol === undefined) return undefined;

        const element = document.createElement("div");
        element.className = style.badge;
        applyConstraintIcon(element, symbol);
        return element;
    }
}

/**
 * The coordinate a tracking axis holds: "v" along a horizontal one, "u" along a vertical one,
 * undefined with nothing to tell, and null along a slanted axis, which no guide may move off.
 */
function traceLock(
    probe: [number, number],
    refPoint: XYZ | undefined,
    plane: Parameters<typeof toUV>[0],
): AlignmentLock | undefined | null {
    if (refPoint === undefined) return undefined;
    const [u, v] = toUV(plane, refPoint);
    if (Math.abs(v - probe[1]) < 1e-6) return "v";
    if (Math.abs(u - probe[0]) < 1e-6) return "u";
    return null;
}

/** Segment pairs (x, y, z, x, y, z, …) for a line from `start` to `end` in dashes. */
export function dashes(start: XYZ, end: XYZ, dash: number, gap: number): Float32Array {
    const length = start.distanceTo(end);
    if (!(dash > 0) || !(length > 0)) return new Float32Array();
    const direction = end.sub(start).multiply(1 / length);
    const out: number[] = [];
    // never more than a thousand dashes, whatever the zoom
    const step = Math.max(dash + gap, length / 1000);
    for (let at = 0; at < length; at += step) {
        const a = start.add(direction.multiply(at));
        const b = start.add(direction.multiply(Math.min(at + dash, length)));
        out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    return new Float32Array(out);
}
