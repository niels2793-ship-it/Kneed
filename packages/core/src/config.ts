// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { ObjectStorage, Observable } from "./foundation";
import { I18n } from "./i18n";
import type { Navigation3DType } from "./navigation";
import { type SerializedData, Serializer, serialize } from "./serialize";
import { type ObjectSnapType, ObjectSnapTypes, ObjectSnapTypeUtils } from "./snapType";

/**
 * How a drag turns the camera. A turntable yaws about the world Z axis, so the scene stays
 * upright and a drag adds no roll; a trackball yaws about the camera's own up axis, so the
 * view can tilt and roll freely. Same two names as FreeCAD and Blender's orbit style.
 *
 * A turntable drag only declines to add roll; it does not straighten a view a trackball
 * already rolled. Changing the setting re-aims the drag, not the camera the user is looking
 * at — a standard view (or the view gizmo) re-levels it in one click.
 */
export const OrbitModes = ["turntable", "trackball"] as const;

export type OrbitMode = (typeof OrbitModes)[number];

export const DefaultLightEdgeColor = 0x333333;
export const DefaultDarkEdgeColor = 0xeeeeee;
/** A solid part's outline, in either theme (the part itself is light in both). */
export const PartEdgeColor = 0x3d4854;
/** `DefaultLightEdgeColor` mixed halfway into the light theme's viewport background (#888888). */
export const DefaultLightDrivenColor = 0x5e5e5e;
/** `DefaultDarkEdgeColor` mixed halfway into the dark theme's viewport background (#242424). */
export const DefaultDarkDrivenColor = 0x898989;
/**
 * A sketch entity that is not fully constrained, in the sketch editor — the SolidWorks
 * convention: an under-defined line reads blue until every one of its parameters is
 * pinned, at which point it falls back to `defaultEdgeColor`. The light theme's; the dark
 * theme lifts it (`DefaultDarkSketchFreeColor`).
 */
export const DefaultSketchFreeColor = 0x1c4eff;
/** The dark theme's: the same blue lifted, since the deep one sinks into a dark viewport. */
export const DefaultDarkSketchFreeColor = 0x6f9bff;

/** Shapr3D's part colour: a light blue-grey that keeps its faces apart under the studio light. */
export const DefaultPartColor = 0xc4d0d8;

export class VisualItemConfig extends Observable {
    defaultFaceColor = DefaultPartColor;
    // Shapr3D marks what the pointer is over in a light blue and what is picked in a deep one
    highlightEdgeColor = 0x5aa9ff;
    highlightFaceColor = 0x94c2ff;
    selectedEdgeColor = 0x1a73e8;
    selectedFaceColor = 0x5b9cf5;
    // a whole selected part: lighter than a picked face, deeper than the hover tint
    selectedBodyColor = 0xcfe1fb;
    editVertexSize = 7;
    editVertexColor = 0x1a73e8;
    hintVertexSize = 8;
    hintVertexColor = 0x1a73e8;
    trackingVertexSize = 7;
    trackingVertexColor = 0x1a73e8;
    temporaryVertexSize = 6;
    temporaryVertexColor = 0x1a73e8;
    temporaryEdgeColor = 0x1a73e8;

    get defaultEdgeColor() {
        return this.getPrivateValue("defaultEdgeColor", DefaultLightEdgeColor);
    }
    set defaultEdgeColor(value: number) {
        this.setProperty("defaultEdgeColor", value);
    }

    /**
     * The colour a driven (reference) sketch dimension draws in: a reference reads as the sketch's
     * own line colour muted into whatever it is drawn over, and the two themes put that in
     * different places — their backdrops are #888888 and #242424, which straddle a mid grey, so one
     * value cannot be quiet on the one and visible on the other (`DefaultLightDrivenColor` and
     * `DefaultDarkDrivenColor` are each their own theme's mix). No other annotation tone needs the
     * split: the conflicts' red, the redundancy's amber and the selection's blue all sit outside
     * the greys those backdrops swallow.
     */
    get drivenColor() {
        return this.getPrivateValue("drivenColor", DefaultLightDrivenColor);
    }
    set drivenColor(value: number) {
        this.setProperty("drivenColor", value);
    }

    /**
     * The colour an under-constrained sketch entity draws in while the sketch editor is
     * open. Baked into the mesh's vertex colours rather than read per frame, so a node
     * that is currently colouring listens for changes here and rebuilds (see
     * `SketchNode.syncConstraintColorWatch`). Re-picked per theme (`applyTheme`).
     */
    get sketchFreeColor() {
        return this.getPrivateValue("sketchFreeColor", DefaultSketchFreeColor);
    }
    set sketchFreeColor(value: number) {
        this.setProperty("sketchFreeColor", value);
    }

    applyTheme(theme: "light" | "dark") {
        this.defaultEdgeColor = theme === "light" ? DefaultLightEdgeColor : DefaultDarkEdgeColor;
        this.drivenColor = theme === "light" ? DefaultLightDrivenColor : DefaultDarkDrivenColor;
        this.sketchFreeColor = theme === "light" ? DefaultSketchFreeColor : DefaultDarkSketchFreeColor;
    }
}

export const VisualConfig = new VisualItemConfig();

export class Config extends Observable {
    static readonly #instance = new Config();

    static get instance() {
        return Config.#instance;
    }

    readonly SnapDistance: number = 10;

    get snapType() {
        return this.getPrivateValue(
            "snapType",
            ObjectSnapTypeUtils.combine(
                ObjectSnapTypes.midPoint,
                ObjectSnapTypes.endPoint,
                ObjectSnapTypes.center,
                ObjectSnapTypes.perpendicular,
                ObjectSnapTypes.intersection,
                ObjectSnapTypes.onCurve,
                ObjectSnapTypes.onSurface,
                ObjectSnapTypes.vertex,
                ObjectSnapTypes.tangent,
            ),
        );
    }
    set snapType(snapType: ObjectSnapType) {
        this.setProperty("snapType", snapType);
    }

    get enableSnapTracking() {
        return this.getPrivateValue("enableSnapTracking", true);
    }
    set enableSnapTracking(value: boolean) {
        this.setProperty("enableSnapTracking", value);
    }

    get enableSnap() {
        return this.getPrivateValue("enableSnap", true);
    }
    set enableSnap(value: boolean) {
        this.setProperty("enableSnap", value);
    }

    get dynamicWorkplane() {
        return this.getPrivateValue("dynamicWorkplane", true);
    }
    set dynamicWorkplane(value: boolean) {
        this.setProperty("dynamicWorkplane", value);
    }

    @serialize()
    get orbitMode(): OrbitMode {
        return this.getPrivateValue("orbitMode", "turntable");
    }
    set orbitMode(value: OrbitMode) {
        this.setProperty("orbitMode", value);
    }

    @serialize()
    get language() {
        return this.getPrivateValue("language", I18n.defaultLanguage());
    }
    set language(value: string) {
        this.setProperty("language", value);
    }

    @serialize()
    get navigation3D() {
        return this.getPrivateValue("navigation3D", "Chili3d");
    }
    set navigation3D(value: Navigation3DType) {
        this.setProperty("navigation3D", value);
    }

    @serialize()
    get themeMode() {
        return this.getPrivateValue("themeMode", "system");
    }
    set themeMode(value: "light" | "dark" | "system") {
        this.setProperty("themeMode", value, () => this.applyTheme(value));
    }

    @serialize()
    get trustedDomains() {
        return this.getPrivateValue("trustedDomains", []);
    }
    set trustedDomains(value: string[]) {
        this.setProperty("trustedDomains", value);
    }

    #storageKey: string = "config";
    get storageKey() {
        return this.#storageKey;
    }

    private constructor() {
        super();
    }

    init(storageKey: string) {
        this.#storageKey = storageKey;
        this.readFromStorage();
        this.applyTheme(this.themeMode);
    }

    private readonly applyTheme = (value: "light" | "dark" | "system") => {
        if (value === "system") {
            VisualConfig.applyTheme(
                window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light",
            );
        } else {
            VisualConfig.applyTheme(value);
        }
    };

    readFromStorage() {
        const data = ObjectStorage.default.value<SerializedData>(this.storageKey);
        for (const key in data) {
            const thisKey = key as keyof Config;
            this.setPrivateValue(thisKey, (data as any)[key]);
        }
    }

    saveToStorage() {
        const json = Serializer.serializeProperties(this);
        ObjectStorage.default.setValue(this.storageKey, json);
    }
}
