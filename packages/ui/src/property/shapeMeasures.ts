// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type IShape,
    Localize,
    type Matrix4,
    type PropertyChangedHandler,
    type Result,
    ShapeTypes,
} from "@chili3d/core";
import { div, Expander, span } from "@chili3d/element";
import commonStyle from "./common.module.css";
import style from "./propertyView.module.css";

/** PLA, the filament a fresh K2 profile prints with: grams per cm³. */
export const PLA_DENSITY = 1.24;

export interface ShapeStats {
    /** World-space size along x, y and z, in millimetres. */
    size: [number, number, number];
    /** Cubic millimetres; only for a solid (or a compound holding one). */
    volume?: number;
}

/** Shapr3D's at-a-glance readout of a body: how big it is and, for a solid, how much it holds. */
export function shapeStats(shape: IShape, transform: Matrix4): ShapeStats | undefined {
    const world = shape.transformedMul(transform);
    try {
        const box = world.boundingBox();
        const size: [number, number, number] = [
            box.max.x - box.min.x,
            box.max.y - box.min.y,
            box.max.z - box.min.z,
        ];
        if (!size.every(Number.isFinite)) return undefined;
        const solid = world.shapeType === ShapeTypes.solid || world.shapeType === ShapeTypes.compound;
        const volume = solid ? Math.abs(world.volume()) : 0;
        return volume > 1e-6 ? { size, volume } : { size };
    } catch {
        return undefined;
    } finally {
        world.dispose();
    }
}

function round(value: number, digits: number) {
    return Number(value.toFixed(digits)).toString();
}

export function formatSize(size: [number, number, number]) {
    return `${size.map((x) => round(x, 2)).join(" × ")} mm`;
}

/** cm³ reads better than mm³ for anything printable; tiny parts keep two decimals. */
export function formatVolume(volume: number) {
    const cm3 = volume / 1000;
    return `${round(cm3, cm3 < 10 ? 2 : 1)} cm³`;
}

export function formatWeight(volume: number) {
    const grams = (volume / 1000) * PLA_DENSITY;
    return `≈ ${round(grams, grams < 10 ? 1 : 0)} g (PLA)`;
}

interface Measurable {
    readonly shape: Result<IShape>;
    worldTransform(): Matrix4;
    onPropertyChanged(handler: PropertyChangedHandler<any, any>): void;
    removePropertyChanged(handler: PropertyChangedHandler<any, any>): void;
}

/** A shape node, told by what it does: the panel's tests stub the core classes away. */
function isMeasurable(node: unknown): node is Measurable {
    const candidate = node as Partial<Measurable> | undefined;
    return (
        typeof candidate?.worldTransform === "function" &&
        typeof candidate.onPropertyChanged === "function" &&
        typeof (candidate.shape as Result<IShape> | undefined)?.isOk === "boolean"
    );
}

function row(name: Localize, value: HTMLElement) {
    return div(
        { className: style.measureRow },
        span({ className: commonStyle.propertyName, textContent: name }),
        value,
    );
}

/**
 * The "Maten" group for one shape node. It follows the node: a push/pull that changes the body
 * updates the numbers in place. `dispose` stops listening when the panel moves on.
 */
export function shapeMeasures(node: unknown): { element: HTMLElement; dispose: () => void } | undefined {
    if (!isMeasurable(node)) return undefined;
    const sizeValue = span({ className: style.measureValue });
    const volumeValue = span({ className: style.measureValue });
    const weightValue = span({ className: style.measureValue });
    const volumeRow = row(new Localize("properties.measure.volume"), volumeValue);
    const weightRow = row(new Localize("properties.measure.weight"), weightValue);
    const expander = new Expander("properties.measure");
    expander.contenxtPanel.append(
        row(new Localize("properties.measure.size"), sizeValue),
        volumeRow,
        weightRow,
    );

    const refresh = () => {
        const stats = node.shape.isOk ? shapeStats(node.shape.value, node.worldTransform()) : undefined;
        expander.style.display = stats === undefined ? "none" : "";
        if (stats === undefined) return;
        sizeValue.textContent = formatSize(stats.size);
        volumeRow.style.display = weightRow.style.display = stats.volume === undefined ? "none" : "";
        if (stats.volume === undefined) return;
        volumeValue.textContent = formatVolume(stats.volume);
        weightValue.textContent = formatWeight(stats.volume);
    };
    const onChanged: PropertyChangedHandler<any, any> = (property) => {
        if (property === "shape" || property === "transform") refresh();
    };
    refresh();
    node.onPropertyChanged(onChanged);
    return { element: expander, dispose: () => node.removePropertyChanged(onChanged) };
}
