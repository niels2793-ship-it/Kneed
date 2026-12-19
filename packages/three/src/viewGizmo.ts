// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { CAMERA_FLY_DURATION, I18n, type I18nKeys, type IViewGizmo, XYZ } from "@chili3d/core";
import { Matrix4, Vector3 } from "three";
import type { CameraController } from "./cameraController";
import type { ThreeView } from "./threeView";

const MOUSE_LEFT = 1;

/** The canvas is drawn at twice its CSS size, so it stays sharp on a high-DPI screen. */
const CANVAS_SIZE = 200;
/** Half the cube's edge, in canvas pixels: a corner reaches √3 of it from the centre. */
const HALF = 46;
const FONT = "600 21px system-ui, -apple-system, 'Segoe UI', sans-serif";

/**
 * One side of the view cube: the direction it faces (and the camera flies to), and the
 * directions its label runs along, so the word lies flat on the side as it turns.
 */
export interface CubeFace {
    name: string;
    normal: Vector3;
    right: Vector3;
    down: Vector3;
    label: I18nKeys;
    /** Screen corners and depth from the last `update`; only facing sides are drawn. */
    corners: Vector3[];
    depth: number;
}

const face = (name: string, normal: number[], right: number[], down: number[], label: I18nKeys) => ({
    name,
    normal: new Vector3(...normal),
    right: new Vector3(...right),
    down: new Vector3(...down),
    label,
    corners: [] as Vector3[],
    depth: 0,
});

/** Z is up and the front looks along +Y, as on the print bed. */
function cubeFaces(): CubeFace[] {
    return [
        face("top", [0, 0, 1], [1, 0, 0], [0, -1, 0], "view.top"),
        face("bottom", [0, 0, -1], [1, 0, 0], [0, 1, 0], "view.bottom"),
        face("front", [0, -1, 0], [1, 0, 0], [0, 0, -1], "view.front"),
        face("back", [0, 1, 0], [-1, 0, 0], [0, 0, -1], "view.back"),
        face("right", [1, 0, 0], [0, 1, 0], [0, 0, -1], "view.right"),
        face("left", [-1, 0, 0], [0, -1, 0], [0, 0, -1], "view.left"),
    ];
}

interface CubeLook {
    fill: string;
    shade: string;
    edge: string;
    text: string;
    hover: string;
    hoverText: string;
}

const LOOKS: Record<"light" | "dark", CubeLook> = {
    light: {
        fill: "#ffffff",
        shade: "#cdd6e0",
        edge: "#b3bec9",
        text: "#4a5561",
        hover: "#d2e3fc",
        hoverText: "#1a73e8",
    },
    dark: {
        fill: "#4a525c",
        shade: "#353b42",
        edge: "#6b7785",
        text: "#e6e9ed",
        hover: "#2c4a6e",
        hoverText: "#8ab4f8",
    },
};

/** How far an arrow sits from the centre, and how big it is, in canvas pixels. */
const ARROW_REACH = HALF + 30;
const ARROW_SIZE = 11;
/** A face this square-on counts as a straight view, the one the arrows turn from. */
const STRAIGHT = 0.999;

/** A turn arrow beside a straight-on side: its screen direction and where it is drawn. */
export interface CubeArrow {
    dx: number;
    dy: number;
    tip: Vector3;
}

/** The four arrows around the centre: right, left, up, down on the screen. */
export function cubeArrows(center: Vector3): CubeArrow[] {
    return [
        [1, 0],
        [-1, 0],
        [0, -1],
        [0, 1],
    ].map(([dx, dy]) => ({
        dx,
        dy,
        tip: new Vector3(center.x + dx * ARROW_REACH, center.y + dy * ARROW_REACH, 0),
    }));
}

const currentLook = () => LOOKS[document.documentElement.getAttribute("theme") === "dark" ? "dark" : "light"];

/** Is `p` inside the convex quad `q` (in either winding)? */
export function insideQuad(p: Vector3, q: Vector3[]) {
    let sign = 0;
    for (let i = 0; i < q.length; i++) {
        const a = q[i];
        const b = q[(i + 1) % q.length];
        const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
        if (cross === 0) continue;
        if (sign === 0) sign = Math.sign(cross);
        else if (Math.sign(cross) !== sign) return false;
    }
    return true;
}

/**
 * Shapr3D's view cube: the camera's turn shown on a cube whose sides are named; a click on a
 * side flies the camera to look straight at it, and a drag on the cube turns the view.
 */
export class ViewGizmo extends HTMLElement implements IViewGizmo {
    private readonly _faces: CubeFace[];
    private readonly _center: Vector3;
    private readonly _canvas: HTMLCanvasElement;
    private readonly _context: CanvasRenderingContext2D;
    readonly cameraController: CameraController;
    private _canClick: boolean = true;
    private _selectedFace?: CubeFace;
    private _selectedArrow?: CubeArrow;
    private _arrows: CubeArrow[] = [];
    private readonly _allArrows: CubeArrow[];
    private _mouse?: Vector3;

    constructor(readonly view: ThreeView) {
        super();
        this.cameraController = view.cameraController;
        this._faces = cubeFaces();
        this._center = new Vector3(CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.5, 0);
        this._allArrows = cubeArrows(this._center);
        this._canvas = this._initCanvas();
        this._context = this._canvas.getContext("2d")!;
        this._initStyle();
    }
    setDom(dom: HTMLElement): void {
        this.remove();
        dom.appendChild(this);
    }

    dispose(): void {
        this.remove();
    }

    private _initStyle() {
        this.style.zIndex = "999";
        this.style.position = "absolute";
        this.style.top = "12px";
        this.style.right = "16px";
        this.style.cursor = "pointer";
        this.style.filter = "drop-shadow(0 3px 6px rgba(20, 40, 70, 0.16))";
        this.style.userSelect = "none";
        this.style.webkitUserSelect = "none";
    }

    private _initCanvas() {
        const canvas = document.createElement("canvas");
        canvas.width = CANVAS_SIZE;
        canvas.height = CANVAS_SIZE;
        canvas.style.width = `${CANVAS_SIZE * 0.5}px`;
        canvas.style.height = `${CANVAS_SIZE * 0.5}px`;
        this.append(canvas);
        return canvas;
    }

    connectedCallback() {
        this._canvas.addEventListener("pointermove", this._onPointerMove);
        this._canvas.addEventListener("pointerenter", this._onPointerEnter);
        this._canvas.addEventListener("pointerout", this._onPointerOut);
        this._canvas.addEventListener("click", this._onClick);
        this._canvas.addEventListener("pointerdown", this._onPointerDown);
        this._canvas.addEventListener("pointerup", this._onPointerUp);
    }

    disconnectedCallback() {
        this._canvas.removeEventListener("pointermove", this._onPointerMove);
        this._canvas.removeEventListener("pointerenter", this._onPointerEnter);
        this._canvas.removeEventListener("pointerout", this._onPointerOut);
        this._canvas.removeEventListener("click", this._onClick);
        this._canvas.removeEventListener("pointerdown", this._onPointerDown);
        this._canvas.removeEventListener("pointerup", this._onPointerUp);
    }

    private readonly _onPointerMove = (e: PointerEvent) => {
        e.stopPropagation();
        if (e.buttons === MOUSE_LEFT && !(e.movementX === 0 && e.movementY === 0)) {
            this.cameraController.rotate(e.movementX * 4, e.movementY * 4);
            this._canClick = false;
        }
        const rect = this._canvas.getBoundingClientRect();
        this._mouse = new Vector3(e.clientX - rect.left, e.clientY - rect.top, 0).multiplyScalar(2);
        this.view.update();
    };

    private readonly _onPointerDown = (e: PointerEvent) => {
        e.stopPropagation();
        this._canvas.setPointerCapture(e.pointerId);
        this.cameraController.setRotateCenterToSelected();
    };

    private readonly _onPointerUp = (e: PointerEvent) => {
        e.stopPropagation();
        this._canvas.releasePointerCapture(e.pointerId);
    };

    private readonly _onPointerOut = (e: PointerEvent) => {
        e.stopPropagation();
        this._mouse = undefined;
        this.view.update();
    };

    private readonly _onPointerEnter = (e: PointerEvent) => {
        e.stopPropagation();
    };

    private readonly _onClick = (e: MouseEvent) => {
        e.stopPropagation();
        if (!this._canClick) {
            this._canClick = true;
            return;
        }
        const face = this._selectedArrow ? this.faceBeside(this._selectedArrow) : this._selectedFace;
        if (!face) return;
        this.flyTo(face);
    };

    /** The side next to the one in view, in the arrow's direction on the screen. */
    private faceBeside(arrow: CubeArrow) {
        const q = this.cameraController.camera.quaternion;
        // the screen's y runs down, the camera's up runs up
        const direction = new Vector3(arrow.dx, -arrow.dy, 0).applyQuaternion(q);
        let best = this._faces[0];
        for (const face of this._faces) {
            if (face.normal.dot(direction) > best.normal.dot(direction)) best = face;
        }
        return best;
    }

    private flyTo(face: CubeFace) {
        // the controller's own distance: an orthographic camera is drawn from further back
        const from = this.cameraController.cameraPosition;
        const to = this.cameraController.target;
        const distance = Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
        const position = face.normal.clone().multiplyScalar(distance).add(this.cameraController.target);
        // looking down or up, the screen's up is the bed's back (or front): the top reads as a plan
        let up = new XYZ({ x: 0, y: 0, z: 1 });
        if (face.name === "top") up = new XYZ({ x: 0, y: 1, z: 0 });
        else if (face.name === "bottom") up = new XYZ({ x: 0, y: -1, z: 0 });
        this.cameraController.lookAt(position, this.cameraController.target, up, {
            duration: CAMERA_FLY_DURATION,
        });
        this.view.update();
    }

    clear() {
        this._context.clearRect(0, 0, this._canvas.width, this._canvas.height);
    }

    update() {
        this.clear();
        const toView = new Matrix4().makeRotationFromEuler(this.cameraController.camera.rotation).invert();
        const visible = this._faces.filter((face) => this.project(face, toView));
        visible.sort((a, b) => a.depth - b.depth);
        this._selectedFace = this.faceUnderMouse(visible);
        const look = currentLook();
        const straight = visible.length > 0 && visible[visible.length - 1].depth > STRAIGHT;
        this._arrows = straight ? this._allArrows : [];
        this._selectedArrow = this.arrowUnderMouse();
        if (this._selectedArrow) this._selectedFace = undefined;
        for (const face of visible) this.drawFace(face, toView, look);
        for (const arrow of this._arrows) this.drawArrow(arrow, look);
    }

    private arrowUnderMouse() {
        const mouse = this._mouse;
        if (!mouse || !this._canClick) return undefined;
        return this._arrows.find((a) => a.tip.distanceTo(mouse) < ARROW_SIZE * 1.6);
    }

    /** A small triangle pointing away from the cube, toward the side it turns to. */
    private drawArrow(arrow: CubeArrow, look: CubeLook) {
        const ctx = this._context;
        const { dx, dy, tip } = arrow;
        const base = ARROW_SIZE;
        ctx.beginPath();
        ctx.moveTo(tip.x + dx * base * 0.6, tip.y + dy * base * 0.6);
        ctx.lineTo(tip.x - dx * base * 0.4 + dy * base, tip.y - dy * base * 0.4 + dx * base);
        ctx.lineTo(tip.x - dx * base * 0.4 - dy * base, tip.y - dy * base * 0.4 - dx * base);
        ctx.closePath();
        ctx.fillStyle = this._selectedArrow === arrow ? look.hoverText : look.edge;
        ctx.fill();
    }

    /** Lays `face` out on screen; false when it faces away from the camera. */
    private project(face: CubeFace, toView: Matrix4) {
        const normal = face.normal.clone().applyMatrix4(toView);
        face.depth = normal.z;
        if (normal.z <= 1e-3) return false;
        const centre = face.normal.clone().multiplyScalar(HALF);
        const r = face.right.clone().multiplyScalar(HALF);
        const d = face.down.clone().multiplyScalar(HALF);
        face.corners = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ].map(([i, j]) => this.toScreen(centre.clone().addScaledVector(r, i).addScaledVector(d, j), toView));
        return true;
    }

    private toScreen(point: Vector3, toView: Matrix4) {
        const v = point.clone().applyMatrix4(toView);
        return new Vector3(this._center.x + v.x, this._center.y - v.y, v.z);
    }

    private faceUnderMouse(visible: CubeFace[]) {
        if (!this._mouse || !this._canClick) return undefined;
        // nearest first: the sides do not overlap, but a hit on a shared edge goes to the front one
        for (let i = visible.length - 1; i >= 0; i--) {
            if (insideQuad(this._mouse, visible[i].corners)) return visible[i];
        }
        return undefined;
    }

    private drawFace(face: CubeFace, toView: Matrix4, look: CubeLook) {
        const ctx = this._context;
        const hovered = this._selectedFace === face;
        ctx.beginPath();
        face.corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        // a side turned away from the viewer reads a shade darker, so the cube looks solid
        ctx.fillStyle = hovered ? look.hover : mix(look.shade, look.fill, face.depth);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.lineJoin = "round";
        ctx.strokeStyle = look.edge;
        ctx.stroke();
        if (face.depth < 0.25) return;
        this.drawLabel(face, toView, hovered ? look.hoverText : look.text);
    }

    /** The side's name, lying flat on it: the text axes follow the side's own directions. */
    private drawLabel(face: CubeFace, toView: Matrix4, color: string) {
        const ctx = this._context;
        const centre = this.toScreen(face.normal.clone().multiplyScalar(HALF), toView);
        const r = face.right.clone().applyMatrix4(toView);
        const d = face.down.clone().applyMatrix4(toView);
        ctx.save();
        ctx.setTransform(r.x, -r.y, d.x, -d.y, centre.x, centre.y);
        ctx.font = FONT;
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const text = I18n.translate(face.label);
        const width = ctx.measureText(text).width;
        const room = HALF * 1.7;
        if (width > room) ctx.scale(room / width, room / width);
        ctx.fillText(text, 0, 0);
        ctx.restore();
    }
}

/** `a` blended toward `b` by `t` (0–1), both "#rrggbb". */
export function mix(a: string, b: string, t: number) {
    const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    const clamped = Math.min(1, Math.max(0, t));
    const parts = [0, 1, 2].map((i) =>
        Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * clamped)
            .toString(16)
            .padStart(2, "0"),
    );
    return `#${parts.join("")}`;
}

customElements.define("view-gizmo", ViewGizmo);
