// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// SVG → sketch: the outlines of an SVG drawing (a logo, a name plate) as sketch lines, cubic
// beziers and circles, so they can be pushed into a solid like any drawn profile. Arcs are
// followed with short lines. SVG's y runs down; the sketch's runs up, so the drawing is flipped.

import type { SketchData, SketchEntityData } from "./sketchModel";

type Point = [number, number];
type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const MM_PER_PX = 25.4 / 96;
const ARC_SEGMENT_RAD = Math.PI / 16;
const SAME_POINT = 1e-9;

function multiply(m: Matrix, n: Matrix): Matrix {
    return [
        m[0] * n[0] + m[2] * n[1],
        m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3],
        m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4],
        m[1] * n[4] + m[3] * n[5] + m[5],
    ];
}

function apply(m: Matrix, [x, y]: Point): Point {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** An SVG `transform` attribute as one matrix: translate, scale, rotate and matrix. */
export function parseTransform(text: string | null): Matrix {
    let result = IDENTITY;
    for (const [, name, args] of (text ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
        const v = (args.match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number);
        let m: Matrix = IDENTITY;
        if (name === "translate") m = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0];
        else if (name === "scale") m = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0];
        else if (name === "matrix" && v.length === 6) m = v as Matrix;
        else if (name === "rotate") {
            const a = ((v[0] ?? 0) * Math.PI) / 180;
            const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
            const turn: Matrix = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
            m = multiply(multiply([1, 0, 0, 1, cx, cy], turn), [1, 0, 0, 1, -cx, -cy]);
        }
        result = multiply(result, m);
    }
    return result;
}

/** Collects entities, joining each new piece to the exact end point of the one before. */
class Collector {
    readonly entities: SketchEntityData[] = [];

    constructor(private readonly place: (p: Point) => Point) {}

    line(a: Point, b: Point) {
        const [p, q] = [this.place(a), this.place(b)];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < SAME_POINT) return;
        this.add("line", [...p, ...q]);
    }

    bezier(a: Point, c1: Point, c2: Point, b: Point) {
        this.add(
            "bezier",
            [a, c1, c2, b].flatMap((p) => this.place(p)),
        );
    }

    circle(c: Point, r: number, scale: number) {
        if (r > 0) this.add("circle", [...this.place(c), r * scale]);
    }

    private add(type: SketchEntityData["type"], params: number[]) {
        this.entities.push({ id: this.entities.length + 1, type, params });
    }
}

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** The commands of a path's `d`, each with its numbers; repeated arguments become repeated commands. */
export function pathCommands(d: string): { op: string; args: number[] }[] {
    const commands: { op: string; args: number[] }[] = [];
    for (const [, op, body] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
        const numbers = (body.match(NUMBER) ?? []).map(Number);
        const count = ARGS[op.toUpperCase()];
        if (count === 0) {
            commands.push({ op, args: [] });
            continue;
        }
        for (let i = 0; i + count <= numbers.length; i += count) {
            // Extra pairs after a moveto are linetos.
            const repeat = i > 0 && op.toUpperCase() === "M" ? (op === "M" ? "L" : "l") : op;
            commands.push({ op: repeat, args: numbers.slice(i, i + count) });
        }
    }
    return commands;
}

/** The SVG arc from `from` to `to` (endpoint form) as points along it, `to` last. */
function arcPoints(from: Point, args: number[], to: Point): Point[] {
    let [rx, ry] = [Math.abs(args[0]), Math.abs(args[1])];
    if (rx === 0 || ry === 0) return [to];
    const phi = (args[2] * Math.PI) / 180;
    const [large, sweep] = [args[3] !== 0, args[4] !== 0];
    const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
    const dx = (from[0] - to[0]) / 2;
    const dy = (from[1] - to[1]) / 2;
    const x1 = cos * dx + sin * dy;
    const y1 = -sin * dx + cos * dy;
    const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (lambda > 1) [rx, ry] = [rx * Math.sqrt(lambda), ry * Math.sqrt(lambda)];
    const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
    const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
    const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
    const cx1 = (k * rx * y1) / ry;
    const cy1 = (-k * ry * x1) / rx;
    const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
    const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
    const angle = (ux: number, uy: number) => Math.atan2(uy, ux);
    const start = angle((x1 - cx1) / rx, (y1 - cy1) / ry);
    let delta = angle((-x1 - cx1) / rx, (-y1 - cy1) / ry) - start;
    if (sweep && delta < 0) delta += 2 * Math.PI;
    if (!sweep && delta > 0) delta -= 2 * Math.PI;
    const steps = Math.max(2, Math.ceil(Math.abs(delta) / ARC_SEGMENT_RAD));
    const points: Point[] = [];
    for (let i = 1; i < steps; i++) {
        const t = start + (delta * i) / steps;
        const [ex, ey] = [rx * Math.cos(t), ry * Math.sin(t)];
        points.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
    }
    points.push(to);
    return points;
}

/** Follows one path's `d` into the collector. */
function walkPath(d: string, out: Collector) {
    let current: Point = [0, 0];
    let start: Point = [0, 0];
    let lastControl: Point | undefined;
    let lastQuad: Point | undefined;
    for (const { op, args } of pathCommands(d)) {
        const rel = op === op.toLowerCase();
        const at = (i: number): Point =>
            rel ? [current[0] + args[i], current[1] + args[i + 1]] : [args[i], args[i + 1]];
        const upper = op.toUpperCase();
        let next = current;
        let control: Point | undefined;
        let quad: Point | undefined;
        if (upper === "M") {
            next = at(0);
            start = next;
        } else if (upper === "L" || upper === "H" || upper === "V") {
            if (upper === "L") next = at(0);
            else if (upper === "H") next = [rel ? current[0] + args[0] : args[0], current[1]];
            else next = [current[0], rel ? current[1] + args[0] : args[0]];
            out.line(current, next);
        } else if (upper === "C" || upper === "S") {
            const c1: Point =
                upper === "C"
                    ? at(0)
                    : lastControl
                      ? [2 * current[0] - lastControl[0], 2 * current[1] - lastControl[1]]
                      : current;
            const c2 = upper === "C" ? at(2) : at(0);
            next = upper === "C" ? at(4) : at(2);
            out.bezier(current, c1, c2, next);
            control = c2;
        } else if (upper === "Q" || upper === "T") {
            const q: Point =
                upper === "Q"
                    ? at(0)
                    : lastQuad
                      ? [2 * current[0] - lastQuad[0], 2 * current[1] - lastQuad[1]]
                      : current;
            next = upper === "Q" ? at(2) : at(0);
            const c1: Point = [
                current[0] + (2 / 3) * (q[0] - current[0]),
                current[1] + (2 / 3) * (q[1] - current[1]),
            ];
            const c2: Point = [next[0] + (2 / 3) * (q[0] - next[0]), next[1] + (2 / 3) * (q[1] - next[1])];
            out.bezier(current, c1, c2, next);
            quad = q;
        } else if (upper === "A") {
            next = rel ? [current[0] + args[5], current[1] + args[6]] : [args[5], args[6]];
            let from = current;
            for (const p of arcPoints(current, args, next)) {
                out.line(from, p);
                from = p;
            }
        } else if (upper === "Z") {
            out.line(current, start);
            next = start;
        }
        current = next;
        lastControl = control;
        lastQuad = quad;
    }
}

function number(element: Element, name: string): number {
    return Number.parseFloat(element.getAttribute(name) ?? "0") || 0;
}

function polyline(element: Element, out: Collector, closed: boolean) {
    const v = (element.getAttribute("points")?.match(NUMBER) ?? []).map(Number);
    const points: Point[] = [];
    for (let i = 0; i + 1 < v.length; i += 2) points.push([v[i], v[i + 1]]);
    for (let i = 1; i < points.length; i++) out.line(points[i - 1], points[i]);
    if (closed && points.length > 2) out.line(points[points.length - 1], points[0]);
}

function shape(element: Element, out: Collector, scale: number) {
    switch (element.localName) {
        case "path":
            walkPath(element.getAttribute("d") ?? "", out);
            break;
        case "rect": {
            const [x, y, w, h] = ["x", "y", "width", "height"].map((n) => number(element, n));
            if (w > 0 && h > 0) walkPath(`M${x},${y}h${w}v${h}h${-w}z`, out);
            break;
        }
        case "circle":
            out.circle([number(element, "cx"), number(element, "cy")], number(element, "r"), scale);
            break;
        case "ellipse": {
            const [cx, cy, rx, ry] = ["cx", "cy", "rx", "ry"].map((n) => number(element, n));
            walkPath(
                `M${cx - rx},${cy}A${rx},${ry} 0 1 0 ${cx + rx},${cy}A${rx},${ry} 0 1 0 ${cx - rx},${cy}z`,
                out,
            );
            break;
        }
        case "line":
            out.line(
                [number(element, "x1"), number(element, "y1")],
                [number(element, "x2"), number(element, "y2")],
            );
            break;
        case "polyline":
        case "polygon":
            polyline(element, out, element.localName === "polygon");
            break;
    }
}

/** Millimetres per SVG user unit, from the root's width (with its unit) against its viewBox. */
export function unitScale(root: Element): number {
    const width = root.getAttribute("width") ?? "";
    const value = Number.parseFloat(width);
    const unit = width.replace(/[\d.\s-]/g, "") || "px";
    const perUnit: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: MM_PER_PX };
    const mm = Number.isFinite(value) ? value * (perUnit[unit] ?? MM_PER_PX) : undefined;
    const viewBox = (root.getAttribute("viewBox")?.match(NUMBER) ?? []).map(Number);
    if (mm !== undefined && viewBox.length === 4 && viewBox[2] > 0) return mm / viewBox[2];
    return perUnit[unit] ?? MM_PER_PX;
}

function walk(element: Element, matrix: Matrix, visit: (element: Element, matrix: Matrix) => void) {
    for (const child of Array.from(element.children)) {
        const name = child.localName;
        if (name === "defs" || name === "clipPath" || name === "mask" || name === "style") continue;
        const m = multiply(matrix, parseTransform(child.getAttribute("transform")));
        visit(child, m);
        walk(child, m, visit);
    }
}

/**
 * The outlines of an SVG drawing as sketch data, in millimetres, flipped so it reads the right
 * way up and moved so its lower-left corner is at the origin. Undefined when nothing was found.
 */
export function svgToSketch(text: string): SketchData | undefined {
    const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
    if (root?.localName !== "svg") return undefined;
    const scale = unitScale(root);
    const placed: SketchEntityData[] = [];
    walk(root, IDENTITY, (element, matrix) => {
        const local = new Collector((p) => apply(matrix, p));
        const factor = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
        shape(element, local, factor);
        placed.push(...local.entities);
    });
    if (placed.length === 0) return undefined;
    return { entities: normalize(placed, scale), constraints: [] };
}

/**
 * The outline an SVG path `d` draws, taken as sketch (u, v) millimetres exactly as written —
 * no flip, no move — for a caller that writes the path in sketch coordinates (the assistant).
 */
export function svgPathEntities(d: string): SketchEntityData[] {
    const out = new Collector((p) => p);
    walkPath(d, out);
    return out.entities;
}

/** Scales to millimetres, flips y and puts the lower-left corner at the origin. */
function normalize(entities: SketchEntityData[], scale: number): SketchEntityData[] {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const e of entities) {
        if (e.type === "circle") {
            xs.push(e.params[0] - e.params[2], e.params[0] + e.params[2]);
            ys.push(e.params[1] - e.params[2], e.params[1] + e.params[2]);
        } else
            for (let i = 0; i + 1 < e.params.length; i += 2) {
                xs.push(e.params[i]);
                ys.push(e.params[i + 1]);
            }
    }
    const [minX, maxY] = [Math.min(...xs), Math.max(...ys)];
    const round = (v: number) => Math.round(v * 1e6) / 1e6;
    return entities.map((e, index) => {
        const params =
            e.type === "circle"
                ? [
                      round((e.params[0] - minX) * scale),
                      round((maxY - e.params[1]) * scale),
                      round(e.params[2] * scale),
                  ]
                : e.params.map((v, i) => round(i % 2 === 0 ? (v - minX) * scale : (maxY - v) * scale));
        return { id: index + 1, type: e.type, params };
    });
}
