// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { XYZ, type XYZLike } from "../math";
import type { ICylindricalSurface, IFace, IShape, IShapeFactory } from "../shape";

/** An ISO metric coarse thread and the hex head and nut that go with it, in mm. */
export interface MetricSize {
    size: string;
    diameter: number;
    pitch: number;
    /** Hex width across the flats (ISO 4017 / 4032). */
    hex: number;
}

export const METRIC_SIZES: readonly MetricSize[] = [
    { size: "M4", diameter: 4, pitch: 0.7, hex: 7 },
    { size: "M5", diameter: 5, pitch: 0.8, hex: 8 },
    { size: "M6", diameter: 6, pitch: 1.0, hex: 10 },
    { size: "M8", diameter: 8, pitch: 1.25, hex: 13 },
    { size: "M10", diameter: 10, pitch: 1.5, hex: 16 },
    { size: "M12", diameter: 12, pitch: 1.75, hex: 18 },
    { size: "M16", diameter: 16, pitch: 2.0, hex: 24 },
    { size: "M20", diameter: 20, pitch: 2.5, hex: 30 },
];

/**
 * Play a printed nut gets on every side of the bolt's thread. Printed threads come out fat;
 * 0.2 mm lets an M8 nut run on an M8 bolt printed on a 0.4 mm nozzle.
 */
export const THREAD_CLEARANCE = 0.2;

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
 * everything by that much — the shape a nut's (or a hole's) thread is cut with.
 */
export function threadAlong(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    frame: ThreadFrame,
    grow = 0,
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
    return ok(f.booleanCommon([rod], [trim]), "trim");
}

/** `threadAlong` standing upright on z = `z0` at (cx, 0). */
export function threadedRod(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    z0: number,
    cx = 0,
    grow = 0,
): IShape {
    return threadAlong(f, m, length, UPRIGHT(cx, z0), grow);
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
export function bolt(f: IShapeFactory, m: MetricSize, length: number): IShape {
    const head = HEAD_RATIO * m.diameter;
    const shank = threadedRod(f, m, length, head - 0.01);
    return ok(f.booleanFuse([hexPrism(f, m.hex, head, 0)], [shank], true), "bolt");
}

/** A hex nut on the bed at (cx, 0), its thread cut with `THREAD_CLEARANCE` of play. */
export function nut(f: IShapeFactory, m: MetricSize, cx: number): IShape {
    const height = NUT_RATIO * m.diameter;
    const tool = threadedRod(f, m, height + 2, -1, cx, THREAD_CLEARANCE);
    return ok(f.booleanCut([hexPrism(f, m.hex, height, 0, cx)], [tool]), "nut");
}

/** Where the nut goes beside a bolt of size `m`: clear of the head, with a gap. */
export const nutOffset = (m: MetricSize) => m.hex * 1.2 + 10;

/** Bolt and/or nut as shapes, or the kernel's complaint. */
export function boltAndNut(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    parts: { bolt: boolean; nut: boolean },
): Result<{ bolt?: IShape; nut?: IShape }> {
    try {
        return Result.ok({
            bolt: parts.bolt ? bolt(f, m, length) : undefined,
            nut: parts.nut ? nut(f, m, parts.bolt ? nutOffset(m) : 0) : undefined,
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

/** The metric size whose diameter is nearest the face's: a pin's own, a hole's nominal size. */
export function nearestMetric(seat: ThreadSeat): MetricSize {
    const target = seat.inside ? seat.radius * 2 + 1 : seat.radius * 2;
    return METRIC_SIZES.reduce((best, m) =>
        Math.abs(m.diameter - target) < Math.abs(best.diameter - target) ? m : best,
    );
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
export function threadCutTool(f: IShapeFactory, seat: ThreadSeat, m: MetricSize): Result<IShape> {
    try {
        const xDir = across(seat.axis);
        if (seat.inside) {
            const frame = { origin: seat.start.sub(seat.axis), axis: seat.axis, xDir };
            return Result.ok(threadAlong(f, m, seat.length + 2, frame, THREAD_CLEARANCE));
        }
        const frame = { origin: seat.start, axis: seat.axis, xDir };
        const rod = threadAlong(f, m, seat.length, frame);
        const outer = ok(
            f.cylinder(seat.axis, seat.start, Math.max(seat.radius, m.diameter / 2) + 2, seat.length),
            "ring",
        );
        return Result.ok(ok(f.booleanCut([outer], [rod]), "ring"));
    } catch (error) {
        return Result.err(String(error));
    }
}
