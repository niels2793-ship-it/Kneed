// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { PartEdgeColor, VisualConfig, type VisualItemConfig } from "@chili3d/core";
import { DoubleSide, MeshLambertMaterial, PointsMaterial } from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { ThreeHelper } from "./threeHelper";

export const defaultVertexMaterial = new PointsMaterial({
    color: ThreeHelper.fromColor(VisualConfig.defaultEdgeColor),
    sizeAttenuation: false,
    size: 3,
});

export const highlightVertexMaterial = new PointsMaterial({
    color: ThreeHelper.fromColor(VisualConfig.highlightEdgeColor),
    sizeAttenuation: false,
    size: 5,
});

export const selectedVertexMaterial = new PointsMaterial({
    color: ThreeHelper.fromColor(VisualConfig.selectedEdgeColor),
    sizeAttenuation: false,
    size: 5,
});

const defaultEdgeMaterialOptions = {
    color: VisualConfig.defaultEdgeColor,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
};

export const defaultEdgeMaterial = new LineMaterial({
    ...defaultEdgeMaterialOptions,
    linewidth: 1,
});

const edgeMaterialsByWidth = new Map<number, LineMaterial>([[1, defaultEdgeMaterial]]);

/**
 * Shared edge material for a pixel `lineWidth` — `undefined`/1 maps to
 * `defaultEdgeMaterial`, anything else is cached per width so mesh data can carry a
 * `lineWidth` without every visual owning a material instance. The cache is
 * deliberately unbounded and never disposed: widths come from a small set of UI
 * constants and from document mesh data (`MeshData.lineWidth` is serialized), so
 * the key space stays bounded by the handful of widths real documents carry, and
 * sharing keeps the `defaultEdgeColor` listener below O(1) per material.
 * `ThreeGeometryFactory.createEdgeMaterial` is a separate source on purpose — it
 * builds per-visual materials at a different z-layer.
 */
export function edgeMaterialOfWidth(lineWidth: number | undefined): LineMaterial {
    const width = lineWidth ?? 1;
    let material = edgeMaterialsByWidth.get(width);
    if (material === undefined) {
        material = new LineMaterial({
            ...defaultEdgeMaterialOptions,
            linewidth: width,
        });
        edgeMaterialsByWidth.set(width, material);
    }
    return material;
}

/**
 * The outline of a solid part: dark in either theme, because the part is light in either theme —
 * the dark theme's light line colour vanished against it. Loose curves keep `defaultEdgeColor`,
 * which must stand out from the viewport instead.
 */
export const partEdgeMaterial = new LineMaterial({
    ...defaultEdgeMaterialOptions,
    color: PartEdgeColor,
    linewidth: 1,
});

/** A part's tangent edges (`LineType` "smooth"): the outline colour, mostly faded into the face. */
export const partSmoothEdgeMaterial = new LineMaterial({
    ...defaultEdgeMaterialOptions,
    color: PartEdgeColor,
    linewidth: 1,
    transparent: true,
    opacity: 0.22,
});

VisualConfig.onPropertyChanged((property: keyof VisualItemConfig) => {
    if (property === "defaultEdgeColor") {
        defaultEdgeMaterial.color.set(VisualConfig.defaultEdgeColor);
        defaultVertexMaterial.color.set(VisualConfig.defaultEdgeColor);
        edgeMaterialsByWidth.forEach((material) => material.color.set(VisualConfig.defaultEdgeColor));
    }
});

// Outlines sit one step nearer than the tinted faces (-4) they border, or a selected part's
// tint covers its own inner edges.
export const hilightEdgeMaterial = new LineMaterial({
    linewidth: 3,
    color: ThreeHelper.fromColor(VisualConfig.highlightEdgeColor),
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -12,
});

export const hilightDashedEdgeMaterial = new LineMaterial({
    linewidth: 3,
    color: ThreeHelper.fromColor(VisualConfig.highlightEdgeColor),
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -12,
    dashed: true,
    dashScale: 100,
    dashSize: 100,
    gapSize: 100,
});

export const selectedEdgeMaterial = new LineMaterial({
    linewidth: 2,
    color: ThreeHelper.fromColor(VisualConfig.selectedEdgeColor),
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -12,
});

/**
 * A tangent edge of a hovered or selected part: the state's colour, but as faint as the edge is
 * at rest — a rounded part keeps reading as one smooth surface while it is picked.
 */
function smoothVariant(of: LineMaterial): LineMaterial {
    return new LineMaterial({
        linewidth: 1.5,
        color: of.color.clone(),
        side: DoubleSide,
        transparent: true,
        opacity: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -12,
    });
}

export const hilightSmoothEdgeMaterial = smoothVariant(hilightEdgeMaterial);
export const selectedSmoothEdgeMaterial = smoothVariant(selectedEdgeMaterial);

/** The faint stand-in a smooth edge takes for a state's edge material, or the material itself. */
export function smoothEdgeMaterialOf(material: LineMaterial): LineMaterial {
    if (material === hilightEdgeMaterial) return hilightSmoothEdgeMaterial;
    if (material === selectedEdgeMaterial) return selectedSmoothEdgeMaterial;
    return material;
}

export const faceTransparentMaterial = new MeshLambertMaterial({
    transparent: true,
    side: DoubleSide,
    color: ThreeHelper.fromColor(VisualConfig.selectedFaceColor),
    opacity: 0.1,
    // A ghost behind a live preview: both draw in the transparent pass, in either order, and a
    // ghost drawn first would write its (offset-forward) depth over the preview's own faces
    // wherever they coincide with the original's, leaving the preview see-through.
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
});

export const selectedFaceColoredMaterial = new MeshLambertMaterial({
    side: DoubleSide,
    color: ThreeHelper.fromColor(VisualConfig.selectedFaceColor),
    // its own glow: lit like the part alone, a light tint read as dull grey-blue
    emissive: ThreeHelper.fromColor(VisualConfig.selectedFaceColor),
    emissiveIntensity: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
});

export const highlightFaceMaterial = new MeshLambertMaterial({
    color: ThreeHelper.fromColor(VisualConfig.highlightFaceColor),
    // its own glow: lit like the part alone, a light tint read as dull grey-blue
    emissive: ThreeHelper.fromColor(VisualConfig.highlightFaceColor),
    emissiveIntensity: 0.45,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
});

/**
 * A whole part when it is selected: Shapr3D tints the body a soft blue, so the selection
 * reads from its faces as well as from its blue outline.
 */
export const selectedBodyFaceMaterial = new MeshLambertMaterial({
    color: ThreeHelper.fromColor(VisualConfig.selectedBodyColor),
    emissive: ThreeHelper.fromColor(VisualConfig.selectedBodyColor),
    emissiveIntensity: 0.3,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
});

export const lockFaceMaterial = new MeshLambertMaterial({
    color: 0x6a6a6a,
    transparent: true,
    opacity: 0.5,
});

export const lockLineMaterial = new LineMaterial({
    color: 0x6a6a6a,
    transparent: true,
    opacity: 0.5,
});
