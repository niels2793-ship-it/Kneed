// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    ArrayRecord,
    DimensionAnnotation,
    type IDocument,
    type IHistoryRecord,
    type INode,
    type ISelection,
    type IView,
    type IVisualObject,
    type MouseAndDetected,
    type ObjectSnap,
    PubSub,
    type ShapeType,
    ShapeTypes,
    type Signal,
    VisualNode,
    type VisualShapeData,
    XYZ,
} from "@chili3d/core";
import { createMockDocument, createMockView } from "@chili3d/core/test-utils";
import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import { ShowPropertyEventHandler } from "../src/showPropertyEventHandler";

describe("ShowPropertyEventHandler", () => {
    let document: IDocument;
    let listeners: ((selected: INode[]) => void)[];
    let shapeListeners: ((selected: VisualShapeData[]) => void)[];
    let selectedNodeCount: number;
    let collectedEvents: { event: string; args: any[] }[];
    let handler: ShowPropertyEventHandler;

    beforeEach(() => {
        listeners = [];
        shapeListeners = [];
        selectedNodeCount = 0;
        collectedEvents = [];

        // Collect events via subscription
        const cb = (...args: any[]) => {
            collectedEvents.push({ event: "showProperties", args });
        };
        PubSub.default.sub("showProperties", cb);

        const onNodeChangedSignal: Signal<(selected: INode[]) => void> = {
            sub: (listener: (selected: INode[]) => void) => {
                listeners.push(listener);
            },
            remove: (listener: (selected: INode[]) => void) => {
                listeners = listeners.filter((l) => l !== listener);
            },
            emit: (..._args: any[]) => {},
            dispose: () => {
                listeners = [];
            },
        } as unknown as Signal<(selected: INode[]) => void>;

        document = {
            id: "test-doc",
            name: "test",
            selection: {
                onNodeChanged: onNodeChangedSignal,
                onShapeChanged: {
                    sub: (listener: (selected: VisualShapeData[]) => void) => shapeListeners.push(listener),
                    remove: (listener: (selected: VisualShapeData[]) => void) => {
                        shapeListeners = shapeListeners.filter((l) => l !== listener);
                    },
                },
                getSelectedNodeLength: () => selectedNodeCount,
            } as unknown as ISelection,
            visual: {
                update: () => {},
                eventHandler: {
                    isEnabled: true,
                    pointerMove: () => {},
                    pointerDown: () => {},
                    pointerUp: () => {},
                    keyDown: () => {},
                    dispose: () => {},
                },
                context: {} as any,
                highlighter: {} as any,
                meshExporter: {} as any,
                viewHandler: {} as any,
                defaultEventHandler: {} as any,
                createView: () => ({}) as any,
                dispose: () => {},
                document: undefined as unknown as IDocument,
            },
        } as unknown as IDocument;

        (document.visual as any).document = document;

        handler = new ShowPropertyEventHandler(document);
    });

    afterEach(() => {
        handler.dispose();
        PubSub.default.removeAll("showProperties");
    });

    // ── constructor ───────────────────────────────────────────────

    describe("constructor", () => {
        test("should subscribe to selection.onNodeChanged", () => {
            expect(listeners.length).toBe(1);
        });

        test("should be an instance of ShowPropertyEventHandler", () => {
            expect(handler).toBeInstanceOf(ShowPropertyEventHandler);
        });
    });

    // ── handleSelectionChanged ────────────────────────────────────

    describe("handleSelectionChanged", () => {
        test("should publish showProperties event when selection changes", () => {
            const selectedNodes: INode[] = [{ id: "node-1" } as INode];

            // Trigger the subscription callback
            listeners[0](selectedNodes);

            // We should have received at least 1 showProperties event
            const showPropsEvents = collectedEvents.filter((e) => e.event === "showProperties");
            expect(showPropsEvents.length).toBeGreaterThanOrEqual(1);

            // The latest event should have the right args
            const latest = showPropsEvents.at(-1)!;
            expect(latest.args[0]).toBe(document);
            expect(latest.args[1]).toBe(selectedNodes);
        });

        test("should publish showProperties with all selected nodes", () => {
            const nodes: INode[] = [{ id: "a" } as INode, { id: "b" } as INode, { id: "c" } as INode];

            listeners[0](nodes);

            const showPropsEvents = collectedEvents.filter((e) => e.event === "showProperties");
            const latest = showPropsEvents.at(-1)!;
            expect(latest.args[1]).toEqual(nodes);
            expect(latest.args[1].length).toBe(3);
        });

        test("should handle empty selection", () => {
            listeners[0]([]);

            const showPropsEvents = collectedEvents.filter((e) => e.event === "showProperties");
            const latest = showPropsEvents.at(-1)!;
            expect(latest.args[1]).toEqual([]);
        });

        test("should publish event each time selection changes", () => {
            const before = collectedEvents.length;

            listeners[0]([{ id: "1" } as INode]);
            listeners[0]([{ id: "2" } as INode]);
            listeners[0]([{ id: "3" } as INode]);

            const newEvents = collectedEvents.length - before;
            expect(newEvents).toBe(3);
        });
    });

    describe("picking faces or edges", () => {
        const pick = (node: INode) => ({ owner: { node } }) as unknown as VisualShapeData;

        test("shows the part the picked faces or edges belong to, once each", () => {
            const part = { id: "part" } as INode;
            shapeListeners[0]([pick(part), pick(part)]);
            expect(collectedEvents.at(-1)!.args[1]).toEqual([part]);
        });

        test("empties the panel when the pick is cleared", () => {
            shapeListeners[0]([]);
            expect(collectedEvents.at(-1)!.args[1]).toEqual([]);
        });

        test("leaves the panel alone while whole parts are selected", () => {
            selectedNodeCount = 1;
            shapeListeners[0]([pick({ id: "part" } as INode)]);
            expect(collectedEvents).toHaveLength(0);
        });
    });

    // ── disposeInternal ───────────────────────────────────────────

    describe("disposeInternal", () => {
        test("should remove onNodeChanged listener on dispose", () => {
            expect(listeners.length).toBe(1);

            handler.dispose();

            expect(listeners.length).toBe(0);
        });

        test("should not keep any listeners after dispose", () => {
            handler.dispose();

            expect(listeners.length).toBe(0);
        });
    });
});

describe("ShowPropertyEventHandler dimension dragging", () => {
    // The mock view maps screen (mx,my) to world (mx-400, 300-my, 0) on the z=0 plane,
    // which is exactly the plane this annotation lies in.
    const start = new XYZ(0, 0, 0);
    const end = new XYZ(10, 0, 0);
    const text = new XYZ(5, 8, 0);
    const GRIP_START = { x: 400, y: 300 };

    let document: IDocument;
    let view: IView;
    let handler: ShowPropertyEventHandler;
    let node: DimensionAnnotation;
    let historyAdds: IHistoryRecord[];
    let updateCalls: number;
    let clearSelectionCalls: number;

    const pointer = (x: number, y: number) =>
        ({
            button: 0,
            isPrimary: true,
            offsetX: x,
            offsetY: y,
            pointerId: 1,
            preventDefault: () => {},
        }) as unknown as PointerEvent;

    beforeEach(() => {
        historyAdds = [];
        updateCalls = 0;
        clearSelectionCalls = 0;
        document = createMockDocument({
            history: { add: (record: IHistoryRecord) => void historyAdds.push(record) },
            selection: { clearSelection: () => clearSelectionCalls++ },
        });
        node = new DimensionAnnotation({
            document,
            annotationType: "dimension",
            name: "dim",
            startPoint: start,
            endPoint: end,
            textPoint: text,
        });
        const visualObj = {} as IVisualObject;
        document.visual.context.getNode = (v) => (v === visualObj ? node : undefined);
        view = createMockView({
            document,
            detectVisual: () => [visualObj],
            update: () => updateCalls++,
        });
        handler = new ShowPropertyEventHandler(document);
    });

    afterEach(() => {
        handler.dispose();
    });

    test("drags the text point when the press misses both grips", () => {
        handler.pointerDown(view, pointer(500, 400));
        handler.pointerMove(view, pointer(520, 380));
        handler.pointerUp(view, pointer(520, 380));

        expect(node.textPoint).toEqual(new XYZ(120, -80, 0));
        expect(node.startPoint).toEqual(start);
        expect(updateCalls).toBeGreaterThan(0);
    });

    test("drags the start grip when the press lands on it", () => {
        handler.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        handler.pointerMove(view, pointer(450, 350));
        handler.pointerUp(view, pointer(450, 350));

        expect(node.startPoint).toEqual(new XYZ(50, -50, 0));
        expect(node.endPoint).toEqual(end);
        expect(node.textPoint).toEqual(text);
    });

    test("dragging one end of a bound linear dimension detaches only that end", () => {
        node.association = {
            kind: "pointPair",
            start: { nodeId: "body", ref: {}, point: { x: 0, y: 0, z: 0 } },
            end: { nodeId: "body", ref: {}, point: { x: 10, y: 0, z: 0 } },
            placement: { along: 5, lateral: 8, normal: { x: 0, y: 0, z: 1 } },
        };

        handler.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        handler.pointerMove(view, pointer(450, 350));
        handler.pointerUp(view, pointer(450, 350));

        const association = node.association;
        expect(association?.kind).toBe("pointPair");
        if (association?.kind !== "pointPair") return;
        expect(association.start.nodeId).toBeUndefined();
        expect(association.end.nodeId).toBe("body");
    });

    test("dragging an attachment point of a radial dimension drops the association", () => {
        node.dimensionType = "radial";
        node.planeNormal = XYZ.unitZ;
        node.association = {
            kind: "circleEdge",
            nodeId: "body",
            edge: {},
            axis: { x: 0, y: 0, z: 1 },
            leader: { x: 1, y: 0, z: 0 },
            distance: 10,
        };

        handler.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        handler.pointerMove(view, pointer(450, 350));
        handler.pointerUp(view, pointer(450, 350));

        expect(node.association).toBeUndefined();
    });

    test("a press without movement stays a plain click: no drag, no history", () => {
        handler.pointerDown(view, pointer(500, 400));
        handler.pointerUp(view, pointer(500, 400));

        expect(node.textPoint).toEqual(text);
        expect(historyAdds).toHaveLength(0);
        // the normal selection path still ran
        expect(clearSelectionCalls).toBe(1);
    });

    test("a drag commits as a single undo step that restores the original point", () => {
        handler.pointerDown(view, pointer(500, 400));
        handler.pointerMove(view, pointer(520, 380));
        handler.pointerMove(view, pointer(540, 360));
        handler.pointerMove(view, pointer(560, 340));
        handler.pointerUp(view, pointer(560, 340));

        expect(node.textPoint).toEqual(new XYZ(160, -40, 0));
        expect(historyAdds).toHaveLength(1);
        expect(historyAdds[0]).toBeInstanceOf(ArrayRecord);

        document.history.disabled = true;
        (historyAdds[0] as ArrayRecord).undo();
        document.history.disabled = false;
        expect(node.textPoint).toEqual(text);
    });

    test("Escape mid-drag rolls back and records nothing", () => {
        handler.pointerDown(view, pointer(500, 400));
        handler.pointerMove(view, pointer(520, 380));
        expect(node.textPoint).not.toEqual(text);

        handler.keyDown(view, { key: "Escape" } as KeyboardEvent);
        handler.pointerUp(view, pointer(520, 380));

        expect(node.textPoint).toEqual(text);
        expect(historyAdds).toHaveLength(0);
    });

    test("a degenerate dimension cannot be dragged and falls back to selection", () => {
        const flat = new DimensionAnnotation({
            document,
            annotationType: "dimension",
            name: "flat",
            startPoint: XYZ.zero,
            endPoint: XYZ.zero,
            textPoint: XYZ.zero,
        });
        document.visual.context.getNode = () => flat;

        handler.pointerDown(view, pointer(400, 300));
        handler.pointerMove(view, pointer(450, 350));
        handler.pointerUp(view, pointer(450, 350));

        expect(flat.startPoint).toEqual(XYZ.zero);
        expect(historyAdds).toHaveLength(0);
    });

    test("dispose mid-drag rolls back", () => {
        handler.pointerDown(view, pointer(500, 400));
        handler.pointerMove(view, pointer(520, 380));
        expect(node.textPoint).not.toEqual(text);

        handler.dispose();

        expect(node.textPoint).toEqual(text);
        expect(historyAdds).toHaveLength(0);
    });

    /** A handler whose object snap is a scripted stub: `point` is the snap it reports. */
    function handlerWithSnap(point: XYZ | undefined) {
        const clear = rs.fn();
        const snap = rs.fn(() => (point ? { view, point, shapes: [], type: "end" as const } : undefined));
        const stub = { snap, clear, removeDynamicObject: () => {} } as unknown as ObjectSnap;
        const h = new (class extends ShowPropertyEventHandler {
            protected override createObjectSnap(): ObjectSnap {
                return stub;
            }
        })(document);
        return { h, snap, clear };
    }

    test("an endpoint drag lands on the snapped feature point, not the plane", () => {
        const snapPoint = new XYZ(99, 88, 7);
        const { h, snap, clear } = handlerWithSnap(snapPoint);

        h.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        h.pointerMove(view, pointer(450, 350));
        h.pointerUp(view, pointer(450, 350));

        expect(snap).toHaveBeenCalled();
        expect(node.startPoint).toEqual(snapPoint);
        expect(clear).toHaveBeenCalledTimes(1);
        h.dispose();
    });

    test("an endpoint drag falls back to the drag plane when nothing is snapped", () => {
        const { h } = handlerWithSnap(undefined);

        h.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        h.pointerMove(view, pointer(450, 350));
        h.pointerUp(view, pointer(450, 350));

        expect(node.startPoint).toEqual(new XYZ(50, -50, 0));
        h.dispose();
    });

    test("a text drag never consults the object snap", () => {
        const createSnap = rs.fn();
        const h = new (class extends ShowPropertyEventHandler {
            protected override createObjectSnap(): ObjectSnap {
                createSnap();
                return super.createObjectSnap();
            }
        })(document);

        h.pointerDown(view, pointer(500, 400));
        h.pointerMove(view, pointer(520, 380));
        h.pointerUp(view, pointer(520, 380));

        expect(createSnap).not.toHaveBeenCalled();
        expect(node.textPoint).toEqual(new XYZ(120, -80, 0));
        h.dispose();
    });

    test("the object snap is cleared when a drag is cancelled", () => {
        const { h, clear } = handlerWithSnap(undefined);

        h.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        h.pointerMove(view, pointer(450, 350));
        h.keyDown(view, { key: "Escape" } as KeyboardEvent);

        expect(clear).toHaveBeenCalledTimes(1);
        h.dispose();
    });

    test("detection includes faces for the occlusion filter, handed to the snap last", () => {
        const snap = rs.fn((_data: MouseAndDetected) => undefined);
        const stub = { snap, clear: () => {}, removeDynamicObject: () => {} } as unknown as ObjectSnap;
        const h = new (class extends ShowPropertyEventHandler {
            protected override createObjectSnap(): ObjectSnap {
                return stub;
            }
        })(document);

        const face = { shape: { shapeType: ShapeTypes.face } } as VisualShapeData;
        const edge = { shape: { shapeType: ShapeTypes.edge } } as VisualShapeData;
        let seenMask: ShapeType | undefined;
        view.detectShapes = (mask: ShapeType) => {
            seenMask = mask;
            return [face, edge];
        };

        h.pointerDown(view, pointer(GRIP_START.x + 2, GRIP_START.y - 1));
        h.pointerMove(view, pointer(450, 350));
        h.pointerUp(view, pointer(450, 350));

        expect(seenMask).toBe((ShapeTypes.edge | ShapeTypes.vertex | ShapeTypes.face) as ShapeType);
        expect(snap).toHaveBeenCalledTimes(1);
        // snapOnShape reads feature points from the front shapes; a face has none, so it
        // must not shadow the edge there.
        expect(snap.mock.calls[0][0].shapes).toEqual([edge, face]);
        h.dispose();
    });
});

describe("ShowPropertyEventHandler — picking faces and edges", () => {
    class Drill extends ShowPropertyEventHandler {
        pick(view: IView, x: number, y: number) {
            this.mouse = { isDown: false, x, y };
            return this.select(view, { offsetX: x, offsetY: y, shiftKey: false } as PointerEvent);
        }
    }

    test("asks for edges and faces in one pick, so a face in front hides the edges behind it", () => {
        const part = { name: "part" } as INode;
        const setSelectedShapes = rs.fn((_shapes: VisualShapeData[], _state: number, _toggle: boolean) => 1);
        const document = createMockDocument({
            selection: {
                getSelectedNodes: () => [part],
                getSelectedShapes: () => [],
                getSelectedNodeLength: () => 0,
                setSelectedShapes,
            },
        });
        const owner = { node: part };
        const front = { shape: { shapeType: ShapeTypes.face }, owner } as unknown as VisualShapeData;
        const behind = { shape: { shapeType: ShapeTypes.edge }, owner } as unknown as VisualShapeData;
        const masks: ShapeType[] = [];
        const view = createMockView({
            detectShapes: (mask: ShapeType) => {
                masks.push(mask);
                // nearest first, as the raycast orders them
                return mask & ShapeTypes.face ? [front, behind] : [behind];
            },
        } as Partial<IView>);

        new Drill(document).pick(view, 10, 10);

        // the sketch-region check looks at faces alone; the pick itself asks for both at once
        expect(masks).toEqual([ShapeTypes.face, (ShapeTypes.edge | ShapeTypes.face) as ShapeType]);
        expect(setSelectedShapes.mock.calls[0][0]).toEqual([front]);
    });

    /** A stand-in node: a sketch when it cannot be placed, a part otherwise. */
    function nodeOf(transformMode: "none" | "transform"): VisualNode {
        const node = Object.create(VisualNode.prototype) as VisualNode;
        Object.defineProperty(node, "transformMode", { value: transformMode });
        return node;
    }

    function hitOn(node: INode, z: number): VisualShapeData {
        return {
            shape: { shapeType: ShapeTypes.face },
            owner: { node },
            point: new XYZ({ x: 0, y: 0, z }),
        } as unknown as VisualShapeData;
    }

    function pickWithNothingSelected(hits: VisualShapeData[]) {
        const setSelectedShapes = rs.fn((_shapes: VisualShapeData[], _state: number, _toggle: boolean) => 1);
        const document = createMockDocument({
            selection: {
                getSelectedNodes: () => [],
                getSelectedShapes: () => [],
                getSelectedNodeLength: () => 0,
                setSelectedShapes,
            },
        });
        const view = createMockView({ detectShapes: () => hits } as Partial<IView>);
        new Drill(document).pick(view, 10, 10);
        return setSelectedShapes;
    }

    test("the first click on a sketch picks the region under the pointer, as Shapr3D does", () => {
        const region = hitOn(nodeOf("none"), 0);
        const setSelectedShapes = pickWithNothingSelected([region]);
        expect(setSelectedShapes.mock.calls[0][0]).toEqual([region]);
    });

    test("a sketch on a face is picked through that face, level with it", () => {
        const face = hitOn(nodeOf("transform"), 0);
        const region = hitOn(nodeOf("none"), 0.0001);
        const setSelectedShapes = pickWithNothingSelected([face, region]);
        expect(setSelectedShapes.mock.calls[0][0]).toEqual([region]);
    });

    test("a sketch behind a part is not picked through it: the part's face is", () => {
        const face = hitOn(nodeOf("transform"), 0);
        const region = hitOn(nodeOf("none"), -5);
        const setSelectedShapes = pickWithNothingSelected([face, region]);
        expect(setSelectedShapes.mock.calls[0][0]).toEqual([face]);
    });

    test("the first click on a part picks the face under the pointer, with nothing picked before", () => {
        const face = hitOn(nodeOf("transform"), 0);
        const setSelectedShapes = pickWithNothingSelected([face]);
        expect(setSelectedShapes.mock.calls[0][0]).toEqual([face]);
    });
});
