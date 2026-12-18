// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Plane, XYZ } from "../math";
import type { IShape, IShapeFactory } from "../shape";
import type { FontOutline } from "../text/fontOutline";
import { layoutLine } from "../text/layout";
import { textSolid } from "../text/textSolid";

/**
 * Calibration prints: a temperature tower (each block printed hotter or cooler, to find the
 * temperature a filament prints best at), a tolerance test (holes with growing clearance around
 * one pin, to find the clearance that fits) and an overhang test (fins leaning ever further).
 * Labels are engraved when a font is given.
 */

export interface CalibrationPart {
    name: string;
    shape: IShape;
}

export interface Calibration {
    parts: CalibrationPart[];
    /** For a temperature tower: from which height (mm) each temperature applies. */
    temperatureSteps?: { height: number; temperature: number }[];
}

/** Where the document keeps a temperature tower's steps, for the slicer to set them. */
export const TEMPERATURE_STEPS_KEY = "kneed.temperatureSteps";

/** The towers' usual ranges, hottest first, in 5 °C steps. */
export const TOWER_RANGES: Record<string, [number, number]> = {
    PLA: [230, 190],
    PETG: [260, 220],
    ABS: [270, 230],
    ASA: [270, 230],
    TPU: [240, 210],
};

export const TOWER_BLOCK = { width: 30, depth: 10, height: 10 };
export const TOLERANCE_CLEARANCES = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5] as const;
export const TOLERANCE_PIN = 10;
export const OVERHANG_ANGLES = [30, 40, 50, 60, 70] as const;

const LABEL_SIZE = 5;
const LABEL_DEPTH = 0.6;

const ok = <T>(r: Result<T>, what: string): T => {
    if (!r.isOk) throw new Error(`${what}: ${r.error}`);
    return r.value;
};

/** Temperatures from `hot` down to `cold` in 5 °C steps. */
export function towerTemperatures(hot: number, cold: number): number[] {
    const list: number[] = [];
    for (let t = hot; t >= cold; t -= 5) list.push(t);
    return list;
}

/** Text engraved `LABEL_DEPTH` into a face: `centre` on the face, `out` the face's normal. */
function engrave(f: IShapeFactory, body: IShape, font: FontOutline | undefined, text: string, at: Label) {
    if (!font) return body;
    const width = layoutLine(font, text, LABEL_SIZE).width;
    const out = new XYZ(at.out);
    const right = new XYZ(at.right);
    const up = out.cross(right).normalize() ?? XYZ.unitZ;
    const origin = new XYZ(at.centre)
        .sub(out.multiply(LABEL_DEPTH))
        .sub(right.multiply(width / 2))
        .sub(up.multiply(LABEL_SIZE * 0.35));
    const plane = new Plane({ origin, normal: out, xvec: right });
    const label = textSolid(font, { text, size: LABEL_SIZE, plane, depth: LABEL_DEPTH + 0.2 });
    if (!label.isOk) return body;
    const cut = f.booleanCut([body], [label.value]);
    return cut.isOk ? cut.value : body;
}

interface Label {
    centre: { x: number; y: number; z: number };
    out: { x: number; y: number; z: number };
    right: { x: number; y: number; z: number };
}

/**
 * A tower of blocks, the hottest at the bottom, each labelled on its front with its temperature;
 * every block has a 45° overhang on its right, which shows stringing and sagging best.
 */
export function temperatureTower(
    f: IShapeFactory,
    temps: readonly number[],
    font?: FontOutline,
): Result<Calibration> {
    try {
        const { width, depth, height } = TOWER_BLOCK;
        let tower: IShape | undefined;
        temps.forEach((temp, i) => {
            const z = i * height;
            const block = ok(
                f.box(
                    new Plane({ origin: new XYZ(0, 0, z), normal: XYZ.unitZ, xvec: XYZ.unitX }),
                    width,
                    depth,
                    height,
                ),
                "block",
            );
            const wedge = ok(
                f.face([
                    ok(
                        f.polygon([
                            { x: width, y: 0, z: z + 1 },
                            { x: width + height - 2, y: 0, z: z + height - 1 },
                            { x: width, y: 0, z: z + height - 1 },
                            { x: width, y: 0, z: z + 1 },
                        ]),
                        "wedge",
                    ),
                ]),
                "wedge face",
            );
            const overhang = ok(f.prism(wedge, new XYZ(0, depth, 0)), "overhang");
            let piece = ok(f.booleanFuse([block], [overhang], true), "segment");
            piece = engrave(f, piece, font, String(temp), {
                centre: { x: width / 2, y: 0, z: z + height / 2 },
                out: { x: 0, y: -1, z: 0 },
                right: { x: 1, y: 0, z: 0 },
            });
            tower = tower ? ok(f.booleanFuse([tower], [piece], true), "tower") : piece;
        });
        if (!tower) return Result.err("no temperatures");
        return Result.ok({
            parts: [{ name: `Temperatuurtoren ${temps[0]}-${temps[temps.length - 1]}`, shape: tower }],
            temperatureSteps: temps.map((temperature, i) => ({ height: i * height, temperature })),
        });
    } catch (error) {
        return Result.err(String(error));
    }
}

/**
 * A plate with a hole per clearance, each `TOLERANCE_PIN` + 2 × clearance across and labelled,
 * and the pin that goes with them: the tightest hole the pin still slides into is the clearance
 * to draw fits with.
 */
export function toleranceTest(f: IShapeFactory, font?: FontOutline): Result<Calibration> {
    try {
        const pitch = TOLERANCE_PIN + 6;
        const length = pitch * TOLERANCE_CLEARANCES.length + 4;
        const plate0 = ok(f.box(Plane.XY, length, 26, 5), "plate");
        let plate = plate0;
        TOLERANCE_CLEARANCES.forEach((c, i) => {
            const x = 2 + pitch / 2 + i * pitch;
            const hole = ok(f.cylinder(XYZ.unitZ, new XYZ(x, 9, -1), TOLERANCE_PIN / 2 + c, 7), "hole");
            plate = ok(f.booleanCut([plate], [hole]), "hole");
            plate = engrave(f, plate, font, String(c).replace("0.", "."), {
                centre: { x, y: 21, z: 5 },
                out: { x: 0, y: 0, z: 1 },
                right: { x: 1, y: 0, z: 0 },
            });
        });
        const pin = ok(f.cylinder(XYZ.unitZ, new XYZ(length + 12, 13, 0), TOLERANCE_PIN / 2, 12), "pin");
        return Result.ok({
            parts: [
                { name: "Tolerantietest", shape: plate },
                { name: `Tolerantietest pen ${TOLERANCE_PIN} mm`, shape: pin },
            ],
        });
    } catch (error) {
        return Result.err(String(error));
    }
}

/** A row of fins on a strip, each leaning further from upright (30° … 70°) and labelled. */
export function overhangTest(f: IShapeFactory, font?: FontOutline): Result<Calibration> {
    try {
        const pitch = 18;
        const height = 12;
        const length = pitch * OVERHANG_ANGLES.length + 4;
        let strip = ok(f.box(Plane.XY, length, 24, 2), "strip");
        OVERHANG_ANGLES.forEach((angle, i) => {
            const x = 4 + i * pitch;
            const lean = height * Math.tan((angle * Math.PI) / 180);
            const solid = ok(finSolid(f, x, lean, height), "fin");
            strip = ok(f.booleanFuse([strip], [solid], true), "fins");
            strip = engrave(f, strip, font, `${angle}`, {
                centre: { x: x + 3, y: 20.5, z: 2 },
                out: { x: 0, y: 0, z: 1 },
                right: { x: 1, y: 0, z: 0 },
            });
        });
        return Result.ok({ parts: [{ name: "Overhangtest 30-70°", shape: strip }] });
    } catch (error) {
        return Result.err(String(error));
    }
}

/** One fin: a 3 mm thick slab standing on y = 12, its top leaning `lean` mm toward -y. */
function finSolid(f: IShapeFactory, x: number, lean: number, height: number): Result<IShape> {
    const side = f.polygon([
        { x, y: 12, z: 2 },
        { x, y: 16, z: 2 },
        { x, y: 16 - lean, z: 2 + height },
        { x, y: 12 - lean, z: 2 + height },
        { x, y: 12, z: 2 },
    ]);
    if (!side.isOk) return Result.err(side.error);
    const face = f.face([side.value]);
    if (!face.isOk) return Result.err(face.error);
    return f.prism(face.value, new XYZ(6, 0, 0));
}

/** "0:230;10:225": the steps as the document keeps them. */
export function formatTemperatureSteps(steps: readonly { height: number; temperature: number }[]): string {
    return steps.map((s) => `${s.height}:${s.temperature}`).join(";");
}

export function parseTemperatureSteps(text: string | undefined): { height: number; temperature: number }[] {
    return (text ?? "")
        .split(";")
        .map((entry) => entry.split(":").map(Number))
        .filter(([h, t]) => Number.isFinite(h) && h >= 0 && t >= 150 && t <= 320)
        .map(([height, temperature]) => ({ height, temperature }));
}

/** The temperature steps of the first tower among the parts to print, if one is there. */
export function towerStepsOf(nodes: readonly { userData: { get<T>(key: string): T | undefined } }[]) {
    for (const node of nodes) {
        const steps = parseTemperatureSteps(node.userData.get<string>(TEMPERATURE_STEPS_KEY));
        if (steps.length > 0) return steps;
    }
    return [];
}
