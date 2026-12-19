// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { XY, XYZ } from "../math";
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

/**
 * Solid cylinder shaft + cone head, starting at `start` and pointing along `direction`.
 *
 * The head is a share of the length, never a floor in millimetres: the length is pixel-sized
 * (`pxSizedArrowLength`), so zoomed in on a small part it drops under 15 mm, and a fixed 8 mm
 * head then left the shaft a negative height — a cylinder OCCT raises on, which aborts the
 * whole kernel (exception catching is off in the wasm build).
 */
export function arrowMeshes(start: XYZ, direction: XYZ, length: number, color: number): ShapeMeshData[] {
    if (!(length > 0) || !Number.isFinite(length)) return [];
    // slender, as Shapr3D draws its handles: a thin shaft and a narrow head, a third of the
    // length; the hover tolerance, not the thickness, keeps it easy to grab
    const headLength = length * 0.3;
    const shaftLength = length - headLength;
    return [
        shapeFactory.cylinder(direction, start, length * 0.03, shaftLength),
        shapeFactory.cone(direction, start.add(direction.multiply(shaftLength)), length * 0.1, 0, headLength),
    ].map((shape) => {
        if (!shape.isOk) throw shape.error;
        const mesh = shape.value.mesh.faces!;
        mesh.color = color;
        mesh.outline = { color: ARROW_OUTLINE_COLOR, width: length * OUTLINE_SHARE };
        shape.value.dispose();
        return mesh;
    });
}

const TUBE_SIDES = 10;
const ARC_STEPS = 28;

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
    // a head takes its length off the arc, never more than a third of it
    const headLength = Math.min(size * 0.32, (Math.abs(sweep) * radius) / 3);
    const headAngle = (sign * headLength) / radius;
    const tubeFrom = options.heads === "both" ? from + headAngle : from;
    const tubeTo = to - headAngle;
    const radial = (t: number) => ref.multiply(Math.cos(t)).add(side.multiply(Math.sin(t)));
    const at = (t: number) => center.add(radial(t).multiply(radius));
    const tangent = (t: number) =>
        side
            .multiply(Math.cos(t))
            .sub(ref.multiply(Math.sin(t)))
            .multiply(sign);
    const mesh = new HandMesh();
    const rings: number[] = [];
    for (let i = 0; i <= ARC_STEPS; i++) {
        const t = tubeFrom + ((tubeTo - tubeFrom) * i) / ARC_STEPS;
        rings.push(mesh.ring(at(t), radial(t), axis, size * 0.03));
    }
    for (let i = 0; i < ARC_STEPS; i++) mesh.band(rings[i], rings[i + 1]);
    const headRadius = size * 0.08;
    mesh.cone(at(tubeTo), tangent(tubeTo), radial(tubeTo), axis, headRadius, headLength);
    if (options.heads === "both") {
        mesh.cone(
            at(tubeFrom),
            tangent(tubeFrom).multiply(-1),
            radial(tubeFrom),
            axis,
            headRadius,
            headLength,
        );
    }
    return [mesh.build(color, size * OUTLINE_SHARE)];
}

/** A face mesh put together vertex by vertex: rings of `TUBE_SIDES` points, joined into bands and cones. */
class HandMesh {
    private readonly positions: number[] = [];
    private readonly normals: number[] = [];
    private readonly indices: number[] = [];

    private vertex(p: XYZ, n: XYZ): number {
        this.positions.push(p.x, p.y, p.z);
        this.normals.push(n.x, n.y, n.z);
        return this.positions.length / 3 - 1;
    }

    /** A circle of points round `center` in the plane of `u` and `v`; returns its first index. */
    ring(center: XYZ, u: XYZ, v: XYZ, radius: number, normal?: XYZ): number {
        const first = this.positions.length / 3;
        for (let k = 0; k < TUBE_SIDES; k++) {
            const phi = (2 * Math.PI * k) / TUBE_SIDES;
            const out = u.multiply(Math.cos(phi)).add(v.multiply(Math.sin(phi)));
            this.vertex(center.add(out.multiply(radius)), normal ?? out);
        }
        return first;
    }

    /** The strip of triangles between two rings. */
    band(a: number, b: number): void {
        for (let k = 0; k < TUBE_SIDES; k++) {
            const next = (k + 1) % TUBE_SIDES;
            this.indices.push(a + k, b + k, b + next, a + k, b + next, a + next);
        }
    }

    /** A cone on the disc round `base` (in the plane of `u` and `v`), its tip `length` along `direction`. */
    cone(base: XYZ, direction: XYZ, u: XYZ, v: XYZ, radius: number, length: number): void {
        const rim = this.ring(base, u, v, radius);
        const tip = this.vertex(base.add(direction.multiply(length)), direction);
        const back = direction.multiply(-1);
        const cap = this.ring(base, u, v, radius, back);
        const middle = this.vertex(base, back);
        for (let k = 0; k < TUBE_SIDES; k++) {
            const next = (k + 1) % TUBE_SIDES;
            this.indices.push(rim + k, rim + next, tip, cap + k, middle, cap + next);
        }
    }

    build(color: number, outlineWidth: number): FaceMeshData {
        return {
            position: new Float32Array(this.positions),
            normal: new Float32Array(this.normals),
            index: new Uint32Array(this.indices),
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
