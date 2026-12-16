// Part of the Kneed project, under the AGPL-3.0 License.
//
// The layer preview after slicing: every extruding move of the G-code drawn as lines, with a
// slider that shows the print up to a chosen layer — the top layer in orange.

import { I18n } from "@chili3d/core";
import { div, input, span } from "@chili3d/element";
import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    LineBasicMaterial,
    LineSegments,
    PerspectiveCamera,
    Scene,
    Vector3,
    WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { GcodeLayer } from "./gcode";
import style from "./gcodePreview.module.css";

const LOWER_COLOR = 0x6f8fb0;
const TOP_COLOR = 0xff7a33;

export class GcodePreview extends HTMLElement {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(40, 1, 0.1, 5000);
    private readonly controls: OrbitControls;
    private readonly lower: LineSegments;
    private readonly top: LineSegments;
    private readonly slider = input({ className: style.slider, type: "range", min: "1" });
    private readonly label = span({ className: style.label });
    private readonly resizeObserver: ResizeObserver;
    private frame = 0;

    constructor(private readonly layers: GcodeLayer[]) {
        super();
        this.className = style.root;
        const canvasHost = div({ className: style.canvas });
        this.append(canvasHost, div({ className: style.bar }, this.slider, this.label));

        this.renderer = new WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.scene.background = new Color(0x24272c);
        canvasHost.append(this.renderer.domElement);
        this.camera.up.set(0, 0, 1);
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.addEventListener("change", this.requestRender);

        this.lower = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: LOWER_COLOR }));
        this.top = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: TOP_COLOR }));
        this.scene.add(this.lower, this.top);

        this.slider.max = String(Math.max(1, layers.length));
        this.slider.value = this.slider.max;
        this.slider.oninput = () => this.showUpTo(Number(this.slider.value));
        this.resizeObserver = new ResizeObserver(this.resize);
        this.resizeObserver.observe(canvasHost);

        this.frameAll();
        this.showUpTo(layers.length);
    }

    private frameAll() {
        const min = new Vector3(Infinity, Infinity, Infinity);
        const max = new Vector3(-Infinity, -Infinity, -Infinity);
        for (const layer of this.layers) {
            const s = layer.segments;
            for (let i = 0; i < s.length; i += 3) {
                min.min(new Vector3(s[i], s[i + 1], s[i + 2]));
                max.max(new Vector3(s[i], s[i + 1], s[i + 2]));
            }
        }
        if (!Number.isFinite(min.x)) return;
        const center = min.clone().add(max).multiplyScalar(0.5);
        const size = max.clone().sub(min).length() || 50;
        this.controls.target.copy(center);
        this.camera.position.copy(center).add(new Vector3(size * 0.9, -size * 1.1, size * 0.8));
        this.controls.update();
    }

    private showUpTo(count: number) {
        const below = this.layers.slice(0, Math.max(0, count - 1));
        const current = this.layers[count - 1];
        this.setPoints(this.lower, below);
        this.setPoints(this.top, current ? [current] : []);
        const z = current ? current.z.toFixed(2) : "0";
        const pause = current?.pauseAfter ? ` · ${I18n.translate("print.pauseAfterLayer")}` : "";
        this.label.textContent = `${I18n.translate("print.layer")} ${count} / ${this.layers.length} · Z ${z} mm${pause}`;
        this.requestRender();
    }

    private setPoints(lines: LineSegments, layers: GcodeLayer[]) {
        const total = layers.reduce((sum, l) => sum + l.segments.length, 0);
        const merged = new Float32Array(total);
        let offset = 0;
        for (const layer of layers) {
            merged.set(layer.segments, offset);
            offset += layer.segments.length;
        }
        lines.geometry.dispose();
        lines.geometry = new BufferGeometry();
        lines.geometry.setAttribute("position", new Float32BufferAttribute(merged, 3));
    }

    private readonly resize = () => {
        const host = this.renderer.domElement.parentElement;
        if (!host) return;
        const width = Math.max(1, host.clientWidth);
        const height = Math.max(1, host.clientHeight);
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.requestRender();
    };

    private readonly requestRender = () => {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            this.renderer.render(this.scene, this.camera);
        });
    };

    disconnectedCallback() {
        this.dispose();
    }

    dispose() {
        if (this.frame) cancelAnimationFrame(this.frame);
        this.resizeObserver.disconnect();
        this.controls.dispose();
        this.lower.geometry.dispose();
        this.top.geometry.dispose();
        (this.lower.material as LineBasicMaterial).dispose();
        (this.top.material as LineBasicMaterial).dispose();
        this.renderer.dispose();
    }
}

customElements.define("kneed-gcode-preview", GcodePreview);
