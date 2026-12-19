// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type XY, XYZ } from "../math";
import type { FaceMeshData, IFace, ISurface, ShapeMeshData } from "../shape";
import type { IView } from "./view";

/**
 * The pixel-sized drag arrow value handles draw: the extrude drag and the
 * fillet/chamfer drag show the same handle, so its constants and its pure geometry
 * live here instead of in either step. What each handler does with the arrow — when to
 * show it, hover and drag state, camera tracking — stays in the handler.
 */

/** A quiet white handle, as Shapr3D draws its own: it sits on the model without shouting over it. */
export const ARROW_COLOR = 0xffffff;

/** The accent blue, shown while the pointer hovers the arrow or drags it. */
export const ARROW_HOVER_COLOR = 0x3b82f6;

/** The thin rim round a handle, so white stays readable on a light part and a light background. */
export const ARROW_OUTLINE_COLOR = 0x4b5563;

/** The rim's width as a share of the arrow's length: about a pixel at the usual 60 px. */
const OUTLINE_SHARE = 0.018;

/** Canonical arrow length (mm); geometry is meshed at this size and scaled on display. */
export const ARROW_LENGTH = 40;

/** Target on-screen arrow length (px); the world length adapts so zooming never resizes the arrow. */
const ARROW_LENGTH_PX = 60;

export const ARROW_HOVER_TOLERANCE = 10; // px, screen-space distance to the arrow shaft

/** Baseline (world units) for the px/mm measurement; long enough to beat worldToScreen rounding. */
const SCALE_MEASURE_BASELINE = 100;

/** Half the width of the arrow's strokes, and the plate's thickness, as shares of its length. */
const STROKE_SHARE = 0.06;
const PLATE_SHARE = 0.05;
/** How far each side of the head reaches back and out from the tip. */
const HEAD_SHARE = 0.26;

/**
 * The drag arrow, starting at `start` and pointing along `direction`: its tip is `length` away.
 *
 * A flat plate with round ends everywhere, like an arrow icon: a stem and the two sides of its
 * head, each a stroke with round caps. `toward` is where the viewer is looking from (the view's
 * direction); the plate turns about its own axis to lie flat to it, so it never shows its edge
 * unless the arrow points straight at the camera.
 *
 * Built by hand, not by the kernel: every size is a share of the length, so the pixel-sized
 * arrow of a zoomed-in view (a few mm long) can never ask for a shape with a negative height —
 * which OCCT raises on, and a raise aborts the whole wasm module.
 */
export function arrowMeshes(
    start: XYZ,
    direction: XYZ,
    length: number,
    color: number,
    toward?: XYZ,
): ShapeMeshData[] {
    if (!(length > 0) || !Number.isFinite(length)) return [];
    const axis = direction.normalize();
    if (axis === undefined) return [];
    const normal = plateNormal(axis, toward);
    const side = normal.cross(axis);
    const stroke = length * STROKE_SHARE;
    const at = (along: number, out: number) =>
        start.add(axis.multiply(along * length)).add(side.multiply(out * length));
    const tip = at(1 - STROKE_SHARE, 0);
    const back = 1 - STROKE_SHARE - HEAD_SHARE;
    const mesh = new HandMesh();
    const plate = { normal, halfWidth: stroke, thickness: length * PLATE_SHARE };
    mesh.stroke(at(0.12, 0), tip, plate);
    mesh.stroke(tip, at(back, HEAD_SHARE), plate);
    mesh.stroke(tip, at(back, -HEAD_SHARE), plate);
    return [mesh.build(color, length * OUTLINE_SHARE)];
}

/** The plate's face normal: square to `axis`, as near to facing the viewer as that allows. */
function plateNormal(axis: XYZ, toward: XYZ | undefined): XYZ {
    const facing = toward?.sub(axis.multiply(toward.dot(axis))).normalize();
    if (facing !== undefined) return facing.multiply(-1);
    const any = Math.abs(axis.z) < 0.9 ? XYZ.unitZ : XYZ.unitX;
    return any.sub(axis.multiply(any.dot(axis))).normalize() ?? XYZ.unitY;
}

/** Points on each round end of a stroke. */
const CAP_STEPS = 8;
const ARC_STEPS = 14;

/** What `turnArrowMeshes` draws: an arc about `axis` through `center`, from angle `from` to `to`. */
export interface TurnArrowOptions {
    center: XYZ;
    /** Unit vector the turn is about. */
    axis: XYZ;
    /** Unit vector from the centre to the arc's zero angle, normal to `axis`. */
    ref: XYZ;
    radius: number;
    /** Radians, from `ref` towards `axis × ref`; `to` below `from` turns the other way. */
    from: number;
    to: number;
    /** The straight arrow's length this handle stands beside: sets its thickness and its heads. */
    size: number;
    color: number;
    /** A head on both ends says "turn either way"; one on `to` says which way a drag goes. */
    heads: "both" | "end";
}

/**
 * A curved arrow: the handle for a turn looks like a turn, where a straight arrow says slide.
 * Built by hand rather than by the kernel — a swept tube is a lot to ask for on every frame of
 * a hover, and a mesh this simple needs no topology.
 */
export function turnArrowMeshes(options: TurnArrowOptions): FaceMeshData[] {
    const { center, axis, ref, radius, from, to, size, color } = options;
    const sweep = to - from;
    if (!(size > 0) || !(radius > 0) || Math.abs(sweep) < 1e-6) return [];
    const side = axis.cross(ref);
    const sign = Math.sign(sweep);
    const radial = (t: number) => ref.multiply(Math.cos(t)).add(side.multiply(Math.sin(t)));
    const at = (t: number) => center.add(radial(t).multiply(radius));
    const tangent = (t: number) =>
        side
            .multiply(Math.cos(t))
            .sub(ref.multiply(Math.sin(t)))
            .multiply(sign);
    const mesh = new HandMesh();
    // the same flat, round-ended plate as the straight arrow, lying in the plane of the turn
    const plate = { normal: axis, halfWidth: size * STROKE_SHARE, thickness: size * PLATE_SHARE };
    for (let i = 0; i < ARC_STEPS; i++) {
        mesh.stroke(at(from + (sweep * i) / ARC_STEPS), at(from + (sweep * (i + 1)) / ARC_STEPS), plate);
    }
    // a head reaches back along the arc and out to both sides, never over more than a third of it
    const reach = Math.min(size * HEAD_SHARE, (Math.abs(sweep) * radius) / 3);
    const head = (t: number, forward: XYZ) => {
        for (const out of [1, -1]) {
            mesh.stroke(
                at(t),
                at(t)
                    .sub(forward.multiply(reach))
                    .add(radial(t).multiply(out * reach)),
                plate,
            );
        }
    };
    head(to, tangent(to));
    if (options.heads === "both") head(from, tangent(from).multiply(-1));
    return [mesh.build(color, size * OUTLINE_SHARE)];
}

/** How a stroke is laid: flat to `normal`, `halfWidth` to each side, `thickness` through. */
interface Plate {
    normal: XYZ;
    halfWidth: number;
    thickness: number;
}

/** A face mesh put together vertex by vertex, one round-ended stroke at a time. */
class HandMesh {
    private readonly positions: number[] = [];
    private readonly normals: number[] = [];
    /**
     * The walls and the flat faces, kept apart: a handle is drawn with the depth test off, so
     * triangles land in the order they are listed, and the flat faces must come last — or the
     * wall of one stroke shows through the face of the stroke it runs into.
     */
    private readonly walls: number[] = [];
    private readonly faces: number[] = [];

    private vertex(p: XYZ, n: XYZ): number {
        this.positions.push(p.x, p.y, p.z);
        this.normals.push(n.x, n.y, n.z);
        return this.positions.length / 3 - 1;
    }

    /** A bar from `a` to `b` with round ends: a top, a bottom and the wall between them. */
    stroke(a: XYZ, b: XYZ, plate: Plate): void {
        const along = b.sub(a).normalize();
        if (along === undefined) return;
        const across = plate.normal.cross(along);
        const lift = plate.normal.multiply(plate.thickness / 2);
        const rim: { point: XYZ; out: XYZ }[] = [];
        for (const [end, turn] of [
            [b, -Math.PI / 2],
            [a, Math.PI / 2],
        ] as const) {
            for (let k = 0; k <= CAP_STEPS; k++) {
                const angle = turn + (Math.PI * k) / CAP_STEPS;
                const out = along.multiply(Math.cos(angle)).add(across.multiply(Math.sin(angle)));
                rim.push({ point: end.add(out.multiply(plate.halfWidth)), out });
            }
        }
        const middle = a.add(b).multiply(0.5);
        const down = plate.normal.multiply(-1);
        const top = this.vertex(middle.add(lift), plate.normal);
        const bottom = this.vertex(middle.sub(lift), down);
        const first = this.positions.length / 3;
        for (const { point, out } of rim) {
            this.vertex(point.add(lift), plate.normal);
            this.vertex(point.sub(lift), down);
            this.vertex(point.add(lift), out);
            this.vertex(point.sub(lift), out);
        }
        for (let k = 0; k < rim.length; k++) {
            const i = first + k * 4;
            const j = first + ((k + 1) % rim.length) * 4;
            this.faces.push(top, i, j, bottom, j + 1, i + 1);
            this.walls.push(i + 2, i + 3, j + 3, i + 2, j + 3, j + 2);
        }
    }

    build(color: number, outlineWidth: number): FaceMeshData {
        return {
            position: new Float32Array(this.positions),
            normal: new Float32Array(this.normals),
            index: new Uint32Array([...this.walls, ...this.faces]),
            uv: new Float32Array((this.positions.length / 3) * 2),
            range: [],
            groups: [],
            color,
            outline: { color: ARROW_OUTLINE_COLOR, width: outlineWidth },
        };
    }
}

/**
 * The handle nearest the pointer, within the hover tolerance. Ties go to the FIRST one in
 * the list: handles that share an anchor (a triad's root, a pattern's two directions) must
 * resolve to a stable one, and the first is the one the tool draws first.
 */
export function nearestHandle<Role extends string, Handle extends { readonly role: Role }>(
    handles: readonly Handle[],
    distanceOf: (handle: Handle) => number,
): Role | undefined {
    let nearest: Role | undefined;
    let best = Number.POSITIVE_INFINITY;
    for (const handle of handles) {
        const distance = distanceOf(handle);
        if (distance <= ARROW_HOVER_TOLERANCE && distance < best) {
            best = distance;
            nearest = handle.role;
        }
    }
    return nearest;
}

/** Screen-space distance from point (`x`, `y`) to the segment `a`–`b`. */
export function distanceToSegment(x: number, y: number, a: XY, b: XY): number {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSq = abx * abx + aby * aby;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / lengthSq));
    return Math.hypot(x - a.x - t * abx, y - a.y - t * aby);
}

/**
 * The world length at which an arrow anchored at `anchor` along `axis` renders at
 * ARROW_LENGTH_PX, or undefined when the view degenerates at that anchor.
 */
export function pxSizedArrowLength(view: IView, anchor: XYZ, axis: XYZ): number | undefined {
    // A screen-parallel unit vector: perpendicular to both the view and the arrow
    // direction, falling back to the view's up when the arrow points at the camera.
    const side = view.direction().cross(axis).normalize() ?? view.up();
    const a = view.worldToScreen(anchor);
    const b = view.worldToScreen(anchor.add(side.multiply(SCALE_MEASURE_BASELINE)));
    const pxPerUnit = a.distanceTo(b) / SCALE_MEASURE_BASELINE;
    return pxPerUnit > 1e-6 ? ARROW_LENGTH_PX / pxPerUnit : undefined;
}

/**
 * `face`'s outward normal at the parameter point nearest `point`, as a UNIT vector — undefined for
 * a face that will not answer either query (a degenerate surface has no direction to offer, and no
 * arrow beats an arrow in the wrong place).
 *
 * Asked at the point the arrow stands on, not at the face's own (0, 0): `planeOfFace` answers with
 * the normal at that parameter, which on a cylinder is its seam and on a sphere is arbitrary — an
 * arrow anchored at the pick and drawn along that sticks out sideways from the pointer.
 *
 * Normalized here rather than by each caller because the kernel hands back the raw `D1U × D1V`
 * (`BRepGProp_Face::Normal`), whose LENGTH follows the surface's parametrization: a cylinder of
 * radius r answers a vector of length r, a sphere r², a plane 1. An arrow is drawn along its
 * direction and its handle travels one unit per unit of value, so a fillet's would outrun the
 * pointer by the radius — which is exactly what a planar face, at length 1, hides.
 */
export function outwardNormalAt(face: IFace, point: XYZ): XYZ | undefined {
    const surface = face.surface();
    // A viewport pick reports the MESH intersection, which sits off the analytic surface by
    // the mesh deflection (0.5% of the bounding box — 0.011 mm measured on an r=10 cylinder),
    // far past the 1e-3 `parameter` tolerance: asked directly, nearly every real pick falls
    // back to the (0, 0) normal — on a cylinder, the seam's. Project first instead; the
    // projected point meets the tolerance, and an already-exact point projects to itself.
    const uv = surface.parameter(point, 1e-3) ?? projectedUV(surface, point);
    const normal = uv === undefined ? face.normal(0, 0)[1] : face.normal(uv.u, uv.v)[1];
    return normal.normalize();
}

/** `point`'s (u, v) read off its projection on `surface`, undefined when it will not project. */
function projectedUV(surface: ISurface, point: XYZ) {
    const nearest = surface.nearestPoint(point);
    return nearest === undefined ? undefined : surface.parameter(nearest[0], 1e-3);
}
