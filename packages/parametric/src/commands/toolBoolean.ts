// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { EditableShapeNode, Id, type IShape, Result, type ShapeNode, type VisualNode } from "@chili3d/core";
import { captureBooleanToolFeatureCounts } from "../features/boolean";
import { ParametricBodyNode } from "../parametricBodyNode";

/** A world-space tool shape fused into, or cut out of, a part. */
export interface ToolStep {
    tool: IShape;
    name: string;
    operation: "fuse" | "cut";
}

/**
 * Applies the tools in turn. On a parametric body each lands as a boolean feature (the tool a
 * hidden child, like any boolean); on a plain shape the shape itself changes, and a shape that
 * cannot be edited is replaced by one that can. Throws on a failed boolean, so the transaction
 * around it rolls back.
 */
export function applyTools(node: ShapeNode, steps: readonly ToolStep[]) {
    if (node instanceof ParametricBodyNode) {
        node.setFeaturesEmitShapeChanged([...node.features, ...steps.map((s) => booleanFeature(node, s))]);
    } else {
        applyToShape(node, steps);
    }
}

function booleanFeature(body: ParametricBodyNode, { tool, name, operation }: ToolStep) {
    const document = body.document;
    const toolNode = new EditableShapeNode({ document, name, shape: tool });
    document.modelManager.addNode(toolNode);
    const counts = captureBooleanToolFeatureCounts([toolNode]);
    if (!counts.isOk) throw new Error(counts.error);
    return {
        id: Id.generate(),
        type: "boolean" as const,
        operation,
        toolIds: [toolNode.id],
        toolFeatureCounts: counts.value,
        consumeTools: true,
    };
}

function applyToShape(node: ShapeNode, steps: readonly ToolStep[]) {
    if (!node.shape.isOk) return;
    const toLocal = (node as unknown as VisualNode).worldTransform().invert()!;
    let shape = node.shape.value;
    for (const { tool, operation } of steps) {
        const local = [tool.transformedMul(toLocal)];
        const next =
            operation === "fuse"
                ? shapeFactory.booleanFuse([shape], local, true)
                : shapeFactory.booleanCut([shape], local);
        if (!next.isOk) throw new Error(next.error);
        shape = next.value;
    }
    if (node instanceof EditableShapeNode) {
        node.shape = Result.ok(shape);
        return;
    }
    const replacement = new EditableShapeNode({ document: node.document, name: node.name, shape });
    replacement.transform = node.transform;
    node.parent?.add(replacement);
    node.parent?.remove(node);
}
