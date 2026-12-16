// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { XYZ } from "../math";
import type { IShape, IShapeFactory } from "../shape";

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

/**
 * A threaded rod standing on z = `z0`, `length` long, its axis through (cx, 0): a core cylinder
 * at the thread's minor radius plus a 60° triangular ridge swept along a helix, cut to length.
 * `grow` widens everything by that much — the shape a nut's thread is cut with.
 */
export function threadedRod(
    f: IShapeFactory,
    m: MetricSize,
    length: number,
    z0: number,
    cx = 0,
    grow = 0,
): IShape {
    const major = m.diameter / 2 + grow;
    const minor = m.diameter / 2 - 0.6134 * m.pitch + grow;
    const base = minor - 0.1;
    const half = (major - base) * Math.tan(Math.PI / 6);
    // start a pitch below and run a pitch past the ends, then trim: full thread all the way
    const start = z0 - m.pitch;
    const helix = ok(
        f.helix(
            { x: cx, y: 0, z: start },
            Z,
            { x: 1, y: 0, z: 0 },
            base,
            m.pitch,
            ((length + 2 * m.pitch) / m.pitch) * 360,
        ),
        "helix",
    );
    const triangle = ok(
        f.polygon([
            { x: cx + base, y: 0, z: start - half },
            { x: cx + major, y: 0, z: start },
            { x: cx + base, y: 0, z: start + half },
            { x: cx + base, y: 0, z: start - half },
        ]),
        "profile",
    );
    const profile = ok(f.face([triangle]), "profile face");
    const ridge = ok(
        f.sweepWithMode?.([profile], helix, "fixed", false, Z) ?? f.sweep([profile], helix, false),
        "sweep",
    );
    const core = ok(f.cylinder(Z, { x: cx, y: 0, z: start }, minor, length + 2 * m.pitch), "core");
    const rod = ok(f.booleanFuse([core], [ridge], true), "fuse");
    const trim = ok(f.cylinder(Z, { x: cx, y: 0, z: z0 }, major + 1, length), "trim");
    return ok(f.booleanCommon([rod], [trim]), "trim");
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
