// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { boltAndNut, EditableShapeNode, hinge, METRIC_SIZES, pitchRange, Transaction } from "@chili3d/core";
import type { ParametricOp, ProgramResult } from "@chili3d/parametric";
import type { Tool } from "../llm/types";
import { requireDocument } from "./documentContext";

/**
 * Loads the parametric module on first use. It must not be imported at module scope:
 * `buildTools()` is called by `buildSystemPrompt()` on every request, so a static import
 * would pull the whole parametric chunk — and with it the wasm-backed constraint solver —
 * into the resident prompt path.
 */
let parametricModule: Promise<typeof import("@chili3d/parametric")> | undefined;

function loadParametric(): Promise<typeof import("@chili3d/parametric")> {
    parametricModule ??= import("@chili3d/parametric");
    return parametricModule;
}

const OPS_SCHEMA = {
    type: "object",
    properties: {
        op: {
            type: "string",
            enum: ["sketch", "extrude", "revolve", "fillet", "chamfer", "boolean", "editFeature", "features"],
            description: "Which operation to run",
        },
        id: {
            type: "string",
            description:
                "Name for this op's result; later ops reference it. Required for sketch/extrude/revolve.",
        },
        name: { type: "string", description: "Optional display name for the resulting node" },
        plane: {
            description:
                'Sketch plane: "XY" (default), "YZ", "ZX", or { nodeId, faceIndex } to sketch on a planar face of an existing node',
        },
        entities: {
            type: "array",
            description:
                "Sketch geometry in sketch (u, v) coordinates: line params [x1,y1,x2,y2]; circle params [cx,cy,r]; arc params [cx,cy,sx,sy,ex,ey] (center, start, end; counter-clockwise); ellipse params [cx,cy,mx,my,nx,ny] (center, a point of the major axis, a point of the minor axis); ellipseArc params [cx,cy,mx,my,nx,ny,sx,sy,ex,ey] (an ellipse's frame, then the arc's start and end, counter-clockwise); conic params [sx,sy,cx,cy,ex,ey,rho] (start, control pole, end, and the shoulder ratio 0<rho<1: <0.5 an ellipse piece, 0.5 a parabola, >0.5 a hyperbola); bezier params [cp0x,cp0y,cp1x,cp1y,cp2x,cp2y,cp3x,cp3y] (the four control points of a cubic); nurbs params [cp0x,cp0y,...] (two or more control points of a spline: cubic where there are points enough for it, with unit weights). A closed profile needs its points in perimeter order, first point repeated as the last. Set construction: true on reference geometry (e.g. a symmetry or revolve axis) — it stays usable in constraints but is excluded from profiles and features.",
            items: {
                type: "object",
                properties: {
                    type: {
                        type: "string",
                        enum: ["line", "circle", "arc", "ellipse", "ellipseArc", "conic", "bezier", "nurbs"],
                    },
                    params: { type: "array", items: { type: "number" } },
                    construction: {
                        type: "boolean",
                        description:
                            "Construction geometry: a constraint reference only — excluded from profiles and features",
                    },
                },
                required: ["type", "params"],
            },
        },
        svgPath: {
            type: "string",
            description:
                "Sketch only: an SVG path d (M L H V C S Q T A Z) in sketch (u, v) millimetres, y up, added after entities. Easiest for logos and freeform outlines; close each loop with Z.",
        },
        constraints: {
            type: "array",
            description:
                "Optional sketch constraints. Omit entirely for a plain sketch of fixed coordinates — constraints are what makes the sketch re-solvable when a dimension changes. Entity ids are the 1-based index of the entity in `entities`; point indexes follow the entity type (line: 0=start 1=end; circle: 0=center; arc: 0=center 1=start 2=end; ellipse: 0=center 1=major-axis point 2=minor-axis point; ellipseArc: an ellipse's 0-2 plus 3=start 4=end; conic: 0=start 1=control 2=end; bezier and nurbs: the control point index).",
            items: {
                type: "object",
                properties: {
                    kind: {
                        type: "string",
                        description:
                            "P2PCoincident, Horizontal, Vertical, Parallel, Perpendicular, EqualLength, PointOnLine, PointOnCircle, PointOnArc, PointOnEllipse, PointOnConic, PointOnBezier, PointOnNurbs, Midpoint, Symmetric, TangentLineCircle, TangentCircleCircle, TangentLineArc, TangentArcArc, TangentCircleArc, TangentLineEllipse, TangentLineConic, TangentLineBezier, TangentLineNurbs, TangentCircleEllipse, TangentArcEllipse, TangentCircleConic, TangentArcConic, TangentCircleBezier, TangentArcBezier, TangentCircleNurbs, TangentArcNurbs, TangentEllipseEllipse, TangentEllipseConic, TangentEllipseBezier, TangentEllipseNurbs, TangentConicConic, TangentConicBezier, TangentConicNurbs, TangentBezierBezier, TangentBezierNurbs, TangentNurbsNurbs, P2PDistance, P2LDistance, Angle, Radius, ConicRho (datum = the conic's rho), HorizontalDistance, VerticalDistance, Fix, ...",
                    },
                    refs: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                entity: { type: "number", description: "1-based entity index" },
                                point: { type: "number", description: "Point index within the entity" },
                            },
                            required: ["entity", "point"],
                        },
                    },
                    datum: {
                        description:
                            "Value for dimension constraints — a number, or an expression over document variables",
                    },
                    datums: { description: "Multi-value datum, e.g. Fix = [x, y]" },
                },
                required: ["kind", "refs"],
            },
        },
        sketch: { type: "string", description: "The sketch op id (or an existing sketch's node id)" },
        depth: { description: "Extrude distance in mm — a number, or an expression over document variables" },
        symmetric: { type: "boolean", description: "Extrude by `depth` in both directions" },
        startOffset: { description: "Distance the extrusion starts away from the profile plane" },
        axis: {
            type: "object",
            description: "Revolve axis in world coordinates",
            properties: {
                point: { type: "object", properties: { x: {}, y: {}, z: {} }, required: ["x", "y", "z"] },
                direction: { type: "object", properties: { x: {}, y: {}, z: {} }, required: ["x", "y", "z"] },
            },
            required: ["point", "direction"],
        },
        angle: { description: "Revolve angle in degrees (default 360)" },
        body: { type: "string", description: "The body op id (or an existing body's node id)" },
        operation: {
            type: "string",
            enum: ["fuse", "cut", "common"],
            description:
                "Extrude only: how the new geometry combines with the target body's shape. Omit to start a new body. (Revolve has no join/cut form.)",
        },
        edgeIndexes: {
            type: "array",
            items: { type: "number" },
            description:
                "Indexes into the body's current edge list (findSubShapes order). Query them with run_program first: shape.findSubShapes on the body gives refs like e#3, whose number is the index.",
        },
        radius: { description: "Fillet radius in mm" },
        distance: { description: "Chamfer distance in mm" },
        tools: {
            type: "array",
            items: { type: "string" },
            description:
                "Boolean tool nodes (op ids or node ids). They are hidden under the body, not deleted.",
        },
        consumeTools: { type: "boolean", description: "Defaults to true" },
        action: {
            type: "string",
            enum: ["setParameter", "rename", "suppress", "moveTo", "remove"],
            description: "editFeature: what to do with the feature",
        },
        featureId: { type: "string", description: "The feature's id, as reported by the `features` op" },
        key: { type: "string", description: 'setParameter: the parameter name, e.g. "depth"' },
        value: { description: "setParameter: the new value; suppress: true/false; rename: the new name" },
        index: { type: "number", description: "moveTo: the feature's absolute index in the list" },
    },
    required: ["op"],
};

const RUN_PARAMETRIC_PARAMETERS = {
    type: "object",
    properties: {
        ops: { type: "array", items: OPS_SCHEMA, description: "Operations, run in order" },
    },
    required: ["ops"],
};

export function buildParametricTools(): Tool[] {
    return [
        {
            name: "run_parametric",
            description:
                "Build a parametric body — a sketch plus an ordered feature list the user can re-edit later. Same calling shape as run_program: { ops: [...] }, ops run in order, later ops reference earlier ids, and one call is one undo step. The difference: run_program produces throwaway geometry, run_parametric produces a feature tree the user can change a dimension in afterwards, so use it whenever the model should stay editable and run_program for one-off shapes. Ops: sketch, extrude, revolve, fillet, chamfer, boolean, editFeature, features — load_skill parametric-modeling for the full catalog. Nothing is ever deleted: a boolean's tool nodes become hidden children of the body.",
            parameters: RUN_PARAMETRIC_PARAMETERS,
            handler: runParametric,
        },
        {
            name: "make_box",
            description:
                "Printable box, optional lid/round corners/compartments. Outside sizes in mm; a lid fits with 0.2 mm play; editable afterwards like any parametric body.",
            parameters: MAKE_BOX_PARAMETERS,
            handler: makeBox,
        },
        {
            name: "make_bolt",
            description:
                "Printable bolt/nut, real M thread. ISO metric coarse; the nut has 0.2 mm play; plain shapes on the bed, the bolt on its head; takes a few seconds.",
            parameters: MAKE_BOLT_PARAMETERS,
            handler: makeBolt,
        },
        {
            name: "make_hinge",
            description: "Print-in-place hinge, printed flat in one go, 0.4 mm play. Sizes in mm.",
            parameters: MAKE_HINGE_PARAMETERS,
            handler: makeHinge,
        },
    ];
}

const MAKE_HINGE_PARAMETERS = {
    type: "object",
    properties: {
        width: { type: "number", description: "Along the pin (40)" },
        leaf: { type: "number", description: "Leaf depth (20)" },
        thickness: { type: "number", description: "2.5-20 (3)" },
        knuckles: { type: "integer", description: "Odd, >= 3 (5)" },
    },
};

const HINGE_PROBLEMS: Record<string, string> = {
    positive: "width, leaf and thickness must be above 0",
    thickness: "thickness must be 2.5-20 mm",
    knuckles: "knuckles must be an odd whole number, at least 3",
    narrow: "too many knuckles for this width: each needs at least 2 mm",
};

async function makeHinge(args: Record<string, unknown>): Promise<string> {
    const document = requireDocument();
    if (typeof document === "string") return document;
    const num = (key: string, fallback: number) =>
        typeof args[key] === "number" ? (args[key] as number) : fallback;
    const options = {
        width: num("width", 40),
        leaf: num("leaf", 20),
        thickness: num("thickness", 3),
        knuckles: num("knuckles", 5),
    };
    const built = hinge(shapeFactory, options);
    if (!built.isOk) return JSON.stringify({ error: HINGE_PROBLEMS[built.error] ?? built.error });
    const created: { nodeId: string; name: string }[] = [];
    Transaction.execute(document, "make_hinge", () => {
        for (const [name, shape] of [
            ["Hinge A", built.value.a],
            ["Hinge B", built.value.b],
        ] as const) {
            const node = new EditableShapeNode({ document, name, shape });
            document.modelManager.addNode(node);
            created.push({ nodeId: node.id, name });
        }
        document.visual.update();
    });
    return JSON.stringify({ created });
}

const MAKE_BOLT_PARAMETERS = {
    type: "object",
    properties: {
        size: { type: "string", enum: METRIC_SIZES.map((m) => m.size), description: "Thread size" },
        length: { type: "number", description: "Bolt length under the head, mm (4-200)" },
        bolt: { type: "boolean", description: "Build the bolt (default true)" },
        nut: { type: "boolean", description: "Build the nut (default true)" },
        pitch: { type: "number", description: "Pitch, mm (default the coarse one)" },
        leftHand: { type: "boolean", description: "Left-hand thread" },
    },
    required: ["size", "length"],
};

async function makeBolt(args: Record<string, unknown>): Promise<string> {
    const document = requireDocument();
    if (typeof document === "string") return document;
    const size = METRIC_SIZES.find((m) => m.size === args["size"]);
    const length = typeof args["length"] === "number" ? args["length"] : Number.NaN;
    if (!size || !(length >= 4 && length <= 200))
        return JSON.stringify({ error: "size must be one of M2-M30 and length 4-200 mm" });
    const pitch = typeof args["pitch"] === "number" ? args["pitch"] : size.pitch;
    const range = pitchRange(size);
    if (!(pitch >= range.min && pitch <= range.max))
        return JSON.stringify({ error: `pitch must be ${range.min}-${range.max} mm` });
    const metric = { ...size, pitch };
    const parts = {
        bolt: args["bolt"] !== false,
        nut: args["nut"] !== false,
        leftHand: args["leftHand"] === true,
    };
    const built = boltAndNut(shapeFactory, metric, length, parts);
    if (!built.isOk) return JSON.stringify({ error: built.error });
    const created: { nodeId: string; name: string }[] = [];
    Transaction.execute(document, "make_bolt", () => {
        for (const [name, shape] of [
            [`Bolt ${metric.size}x${length}`, built.value.bolt],
            [`Nut ${metric.size}`, built.value.nut],
        ] as const) {
            if (!shape) continue;
            const node = new EditableShapeNode({ document, name, shape });
            document.modelManager.addNode(node);
            created.push({ nodeId: node.id, name });
        }
        document.visual.update();
    });
    return JSON.stringify({ created });
}

const MAKE_BOX_PARAMETERS = {
    type: "object",
    properties: {
        length: { type: "number", description: "Outside length (x), mm" },
        width: { type: "number", description: "Outside width (y), mm" },
        height: { type: "number", description: "Outside height, mm" },
        wall: { type: "number", description: "Wall and floor thickness, mm (default 2)" },
        lid: { type: "boolean", description: "Add a lid beside the box (default true)" },
        corner: { type: "number", description: "Outside corner radius, mm (default 0 = sharp)" },
        cellsX: { type: "integer", description: "Compartments along the length (default 1)" },
        cellsY: { type: "integer", description: "Compartments along the width (default 1)" },
    },
    required: ["length", "width", "height"],
};

async function makeBox(args: Record<string, unknown>): Promise<string> {
    const document = requireDocument();
    if (typeof document === "string") return document;
    const num = (key: string, fallback: number) =>
        typeof args[key] === "number" ? (args[key] as number) : fallback;
    const options = {
        length: num("length", Number.NaN),
        width: num("width", Number.NaN),
        height: num("height", Number.NaN),
        wall: num("wall", 2),
        lid: args["lid"] !== false,
        corner: num("corner", 0),
        cellsX: num("cellsX", 1),
        cellsY: num("cellsY", 1),
    };
    const parametric = await loadParametric();
    const problem = parametric.boxProblem(options);
    if (problem !== undefined) return JSON.stringify({ error: `box not possible: ${problem}`, options });
    let result: ProgramResult | undefined;
    Transaction.execute(document, "make_box", () => {
        result = parametric.runParametricProgram(document, parametric.boxProgram(options));
        document.visual.update();
    });
    return JSON.stringify({
        created: result?.created.filter((c) => c.name === "Doos" || c.name === "Deksel"),
    });
}

async function runParametric(args: Record<string, unknown>): Promise<string> {
    const document = requireDocument();
    if (typeof document === "string") return document;

    const ops = (args as { ops?: unknown }).ops;
    if (!Array.isArray(ops) || ops.length === 0) {
        throw new Error('run_parametric requires a non-empty "ops" array');
    }

    const parametric = await loadParametric();
    // Only a sketch carrying constraints needs the solver; a plain sketch of fixed
    // coordinates never touches garlic, so those programs pay nothing for it.
    const needsSolver = ops.some(
        (op) =>
            Array.isArray((op as { constraints?: unknown }).constraints) &&
            (op as { constraints: unknown[] }).constraints.length > 0,
    );
    if (needsSolver) await parametric.initGarlic();

    let result: ProgramResult | undefined;
    // Synchronous by construction: the solver is initialized above, and a throw here
    // rolls the whole program back, so a half-built body never survives.
    Transaction.execute(document, "run_parametric", () => {
        result = parametric.runParametricProgram(document, ops as ParametricOp[]);
        document.selection.clearSelection();
        document.visual.update();
    });
    // Serialized outside the transaction on purpose: a fault here is a reporting fault,
    // and it must not discard a build that has already committed to history.
    return JSON.stringify(result);
}
