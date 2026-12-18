// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Plane, XYZ } from "../math";
import type { IShape } from "../shape";
import type { FontOutline } from "./fontOutline";
import { layoutLine } from "./layout";
import { textSolid } from "./textSolid";

/** Text cut into a face, or standing out of it. */
export type FaceTextMode = "engrave" | "emboss";

export interface FaceTextOptions {
    text: string;
    /** Letter height in mm. */
    size: number;
    /** How deep the text goes in, or how far it stands out, in mm. */
    depth: number;
    mode: FaceTextMode;
}

/** What a cut text sticks out past the face, so the cut leaves no skin. */
const CLEAR = 0.2;
/** What raised text reaches into the face, so the fuse makes one solid. */
const ROOT = 0.01;

/**
 * Which way a line of text on a face with outward normal `out` reads: level with the floor on an
 * upright face, along +x on a flat one, so the text is never written sideways or upside down.
 */
export function readingDirection(out: XYZ): XYZ {
    const level = XYZ.unitZ.cross(out).normalize();
    return level && Math.abs(out.z) < 0.99 ? level : XYZ.unitX;
}

/** The text tool, centred on `centre` of a flat face with outward normal `out`. */
export function faceTextTool(
    font: FontOutline,
    centre: XYZ,
    out: XYZ,
    options: FaceTextOptions,
): Result<IShape> {
    const text = options.text.trim();
    if (text.length === 0) return Result.err("empty text");
    const normal = out.normalize();
    if (!normal) return Result.err("no face normal");
    const right = readingDirection(normal);
    const up = normal.cross(right).normalize() ?? XYZ.unitZ;
    const width = layoutLine(font, text, options.size).width;
    const engrave = options.mode === "engrave";
    const start = engrave ? -options.depth : -ROOT;
    const origin = centre
        .add(normal.multiply(start))
        .sub(right.multiply(width / 2))
        .sub(up.multiply(options.size * 0.35));
    const plane = new Plane({ origin, normal, xvec: right });
    const depth = options.depth + (engrave ? CLEAR : ROOT);
    return textSolid(font, { text, size: options.size, plane, depth });
}

/** The largest letter height that keeps `text` within `room` mm across and `height` mm up. */
export function fittingSize(font: FontOutline, text: string, room: number, height: number): number {
    const perMm = layoutLine(font, text.trim() || "A", 1).width;
    const across = perMm > 0 ? (room * 0.85) / perMm : height;
    return Math.max(1, Math.min(10, height * 0.6, across));
}
