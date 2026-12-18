// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Matrix4, Plane, XYZ, type XYZLike } from "../math";
import type { ICylindricalSurface, IFace, IShape, IShapeFactory } from "../shape";
import { type MetricSize, recognizeMetric, THREAD_CLEARANCE, type ThreadChoice } from "./threadSpec";

export * from "./threadSpec";

/** Head height of a hex bolt and height of a nut, as a share of the diameter. */
const HEAD_RATIO = 0.7;
const NUT_RATIO = 0.8;

const Z = { x: 0, y: 0, z: 1 };

const ok = <T>(r: Result<T>, what: string): T => {
    if (!r.isOk) throw new Error(`${what}: ${r.error}`);
    return r.value;
};

/** Where a thread runs: from `origin` along the unit `axis`; `xDir` is any unit vector across it. */
export interface ThreadFrame {
    origin: XYZLike;
    axis: XYZLike;
    xDir: XYZLike;
}

const UPRIGHT = (x: number, z: number): ThreadFrame => ({
    origin: { x, y: 0, z },
    axis: Z,
    xDir: { x: 1, y: 0, z: 0 },
});

/** A point `radial` mm out along `xDir` and `along` mm up the axis. */
function at(frame: ThreadFrame, radial: number, along: number): XYZLike {
    const { origin: o, axis: a, xDir: x } = frame;
    return {
        x: o.x + x.x * radial + a.x * along,
        y: o.y + x.y * radial + a.y * along,
        z: o.z + x.z * radial + a.z * along,
    };
}

/**
 * A threaded rod `length` long, starting at the frame's origin: a core cylinder at the thread's
 * minor radius plus a 60° triangular ridge swept along a helix, cut to length. `grow` widens
 * everything by that much — the shape a nut's (or a hole's) thread is cut with. `leftHand`
 * mirrors the helix, for a thread that tightens anticlockwise.
 */
export function threadAlong(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    frame: ThreadFrame,
    grow = 0,
    leftHand = false,
): IShape {
    const major = m.diameter / 2 + grow;
    const minor = m.diameter / 2 - 0.6134 * m.pitch + grow;
    const base = minor - 0.1;
    const half = (major - base) * Math.tan(Math.PI / 6);
    // start a pitch before and run a pitch past the ends, then trim: full thread all the way
    const start = -m.pitch;
    const turns = (length + 2 * m.pitch) / m.pitch;
    const helix = ok(
        f.helix(at(frame, 0, start), frame.axis, frame.xDir, base, m.pitch, turns * 360),
        "helix",
    );
    const triangle = ok(
        f.polygon([
            at(frame, base, start - half),
            at(frame, major, start),
            at(frame, base, start + half),
            at(frame, base, start - half),
        ]),
        "profile",
    );
    const profile = ok(f.face([triangle]), "profile face");
    const ridge = ok(
        f.sweepWithMode?.([profile], helix, "fixed", false, frame.axis) ?? f.sweep([profile], helix, false),
        "sweep",
    );
    const core = ok(f.cylinder(frame.axis, at(frame, 0, start), minor, length + 2 * m.pitch), "core");
    const rod = ok(f.booleanFuse([core], [ridge], true), "fuse");
    const trim = ok(f.cylinder(frame.axis, at(frame, 0, 0), major + 1, length), "trim");
    const right = ok(f.booleanCommon([rod], [trim]), "trim");
    return leftHand ? right.transformedMul(mirrorAcross(frame)) : right;
}

/** The mirror in the plane through the axis and `xDir`: it turns a right-hand helix left. */
function mirrorAcross(frame: ThreadFrame): Matrix4 {
    const axis = new XYZ(frame.axis);
    const xDir = new XYZ(frame.xDir);
    const normal = axis.cross(xDir).normalize() ?? new XYZ({ x: 0, y: 1, z: 0 });
    return Matrix4.createMirrorWithPlane(new Plane({ origin: new XYZ(frame.origin), normal, xvec: xDir }));
}

/** `threadAlong` standing upright on z = `z0` at (cx, 0). */
export function threadedRod(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    z0: number,
    cx = 0,
    grow = 0,
    leftHand = false,
): IShape {
    return threadAlong(f, m, length, UPRIGHT(cx, z0), grow, leftHand);
}

/** A hex prism `height` high on z = `z0`, across the flats `across`, centred on (cx, 0). */
export function hexPrism(f: IShapeFactory, across: number, height: number, z0: number, cx = 0): IShape {
    const r = across / Math.sqrt(3);
    const points = Array.from({ length: 7 }, (_, i) => {
        const a = (Math.PI / 3) * (i % 6) + Math.PI / 6;
        return { x: cx + r * Math.cos(a), y: r * Math.sin(a), z: z0 };
    });
    const face = ok(f.face([ok(f.polygon(points), "hex")]), "hex face");
    return ok(f.prism(face, new XYZ({ x: 0, y: 0, z: height })), "hex prism");
}

/** A hex-head bolt standing on its head on the bed: head z 0..k, threaded shank above it. */
export function bolt(f: IShapeFactory, m: MetricSize, length: number, leftHand = false): IShape {
    const head = HEAD_RATIO * m.diameter;
    const shank = threadedRod(f, m, length, head - 0.01, 0, 0, leftHand);
    return ok(f.booleanFuse([hexPrism(f, m.hex, head, 0)], [shank], true), "bolt");
}

/** A hex nut on the bed at (cx, 0), its thread cut with `clearance` of play. */
export function nut(
    f: IShapeFactory,
    m: MetricSize,
    cx: number,
    clearance = THREAD_CLEARANCE,
    leftHand = false,
): IShape {
    const height = NUT_RATIO * m.diameter;
    const tool = threadedRod(f, m, height + 2, -1, cx, clearance, leftHand);
    return ok(f.booleanCut([hexPrism(f, m.hex, height, 0, cx)], [tool]), "nut");
}

/** Where the nut goes beside a bolt of size `m`: clear of the head, with a gap. */
export const nutOffset = (m: MetricSize) => m.hex * 1.2 + 10;

/** Bolt and/or nut as shapes, or the kernel's complaint. */
export function boltAndNut(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    parts: { bolt: boolean; nut: boolean; clearance?: number; leftHand?: boolean },
): Result<{ bolt?: IShape; nut?: IShape }> {
    const hand = parts.leftHand ?? false;
    try {
        return Result.ok({
            bolt: parts.bolt ? bolt(f, m, length, hand) : undefined,
            nut: parts.nut ? nut(f, m, parts.bolt ? nutOffset(m) : 0, parts.clearance, hand) : undefined,
        });
    } catch (error) {
        return Result.err(String(error));
    }
}

/** A cylindrical face as a thread sees it: its axis, radius, the stretch it covers, and which side. */
export interface ThreadSeat {
    radius: number;
    axis: XYZ;
    /** On the axis, where the face starts; the face covers `length` mm from there along `axis`. */
    start: XYZ;
    length: number;
    /** A hole (the face looks at its axis) rather than a pin. */
    inside: boolean;
}

/** Reads a cylindrical face (in world coordinates); undefined for any other face. */
export function threadSeat(face: IFace): ThreadSeat | undefined {
    const surface = face.surface() as Partial<ICylindricalSurface> & {
        semiAngle?: unknown;
        volume?: unknown;
    };
    if (
        typeof surface.radius !== "number" ||
        surface.axis === undefined ||
        surface.location === undefined ||
        surface.volume !== undefined ||
        surface.semiAngle !== undefined
    )
        return undefined;
    const axis = surface.axis.normalize();
    if (!axis) return undefined;
    const location = surface.location;
    const along = (p: XYZLike) => new XYZ(p).sub(location).dot(axis);
    const positions = face.mesh.faces?.position ?? new Float32Array();
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < positions.length; i += 3) {
        const t = along({ x: positions[i], y: positions[i + 1], z: positions[i + 2] });
        min = Math.min(min, t);
        max = Math.max(max, t);
    }
    if (!(max - min > 1e-6)) return undefined;
    const [point, normal] = face.normal(0, 0);
    const radial = new XYZ(point).sub(location.add(axis.multiply(along(point))));
    return {
        radius: surface.radius,
        axis,
        start: location.add(axis.multiply(min)),
        length: max - min,
        inside: normal.dot(radial) < 0,
    };
}

/** The metric size the face is meant for: see `recognizeMetric` (an 8 mm hole or pin is M8). */
export function nearestMetric(seat: ThreadSeat): MetricSize {
    return recognizeMetric(seat.radius * 2, seat.inside).metric;
}

const asChoice = (c: ThreadChoice | MetricSize): ThreadChoice =>
    "metric" in c ? c : { metric: c, pitch: c.pitch, clearance: THREAD_CLEARANCE, leftHand: false };

/**
 * What to fill a hole with before its thread is cut: the hole itself, so the thread's ridges
 * come out whole whatever the hole was drawn at — an 8 mm hole becomes an M8 tapped hole, not
 * a hole with a scratch of thread at its wall. Undefined for a pin.
 */
export function threadPlug(f: IShapeFactory, seat: ThreadSeat): Result<IShape | undefined> {
    if (!seat.inside) return Result.ok(undefined);
    return f.cylinder(seat.axis, seat.start, seat.radius + 0.001, seat.length);
}

/** Any unit vector square to `axis`. */
function across(axis: XYZ): XYZ {
    const pick = Math.abs(axis.z) < 0.9 ? new XYZ({ x: 0, y: 0, z: 1 }) : new XYZ({ x: 1, y: 0, z: 0 });
    return axis.cross(pick).normalize() ?? new XYZ({ x: 1, y: 0, z: 0 });
}

/**
 * What to cut from the part to thread this face. A hole: the thread of a bolt grown by
 * `THREAD_CLEARANCE`, a millimetre past both ends so it opens cleanly. A pin: the ring between a
 * cylinder well outside the pin and the thread, over the face's length.
 */
export function threadCutTool(
    f: IShapeFactory,
    seat: ThreadSeat,
    choice: ThreadChoice | MetricSize,
): Result<IShape> {
    try {
        const { metric, pitch, clearance, leftHand } = asChoice(choice);
        const m = { ...metric, pitch };
        const xDir = across(seat.axis);
        if (seat.inside) {
            const frame = { origin: seat.start.sub(seat.axis), axis: seat.axis, xDir };
            return Result.ok(threadAlong(f, m, seat.length + 2, frame, clearance, leftHand));
        }
        const frame = { origin: seat.start, axis: seat.axis, xDir };
        const rod = threadAlong(f, m, seat.length, frame, 0, leftHand);
        const outer = ok(
            f.cylinder(seat.axis, seat.start, Math.max(seat.radius, m.diameter / 2) + 2, seat.length),
            "ring",
        );
        return Result.ok(ok(f.booleanCut([outer], [rod]), "ring"));
    } catch (error) {
        return Result.err(String(error));
    }
}
