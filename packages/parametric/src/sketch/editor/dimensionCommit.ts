// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { ParameterValue } from "@chili3d/core";
import { ConstraintKind, datumUnitSpec, type SketchConstraintData } from "../sketchModel";
import type { DimensionAnchor } from "./dimensionLayout";
import type { SketchEditor } from "./sketchEditor";

/**
 * Creates the constraint right away so the dimension stays visible while the
 * input is open, but commits only on confirm — creation + datum land in a
 * single undo step; cancelling rolls the constraint back from the solver.
 *
 * Resolves once the input dialog is gone. A tool that places dimensions one after
 * another awaits it: the dialog is modal, so asking for the next pick while it is still
 * open would leave that pick waiting behind a dialog the viewport cannot reach through.
 * A one-shot tool does not, and says so with `void`: it is done either way, and awaiting
 * would hold its command — and the ribbon's idea of what is running — open behind a dialog
 * the user has not answered yet.
 *
 * What was typed is stored as typed: `setDatumSource` is the whole conversion, because
 * the constraint carries the reading it is written in (`SketchConstraintData.display`).
 *
 * A reference asks for no value at all — the tool's own `driven` option, or the solve
 * finding the reading redundant — because a reference has none of its own: the solver
 * measures it, so there is nothing to decide and nothing to type.
 */
export async function commitDimension(
    editor: SketchEditor,
    constraint: Omit<SketchConstraintData, "id">,
    anchor: DimensionAnchor,
    initial: ParameterValue,
    options?: { positiveOnly?: boolean; driven?: boolean },
): Promise<void> {
    const placed = options?.driven === true ? { ...constraint, driven: true } : constraint;
    const id = editor.solver.addConstraint(placed);
    editor.dimensionAnchors.set(id, anchor);
    editor.solve(true);
    if (placed.driven === true || autoReference(editor, id)) {
        editor.commit();
        return;
    }
    return editor.promptDatum(
        initial,
        (value) => editor.writeDatum(id, value),
        datumUnitSpec(constraint.kind),
        () => {
            editor.solver.removeConstraint(id);
            editor.dimensionAnchors.delete(id);
            editor.solve(true);
        },
        {
            positiveOnly: options?.positiveOnly,
            // a conic's rho is a ratio in (0, 1) — the one datum with a ceiling
            ...(constraint.kind === ConstraintKind.ConicRho ? { maxExclusive: 1 } : {}),
        },
    );
}

/**
 * Turns a just-added dimension into a reference if the solve says the sketch already
 * holds it, and answers whether it did. Onshape's behaviour, and the whole of what the
 * over-constraint case needs: a dimension is added as the user asked, and if it turns
 * out to restate what is there, it measures the value instead of asserting it.
 *
 * Only garlic's *redundant* verdict counts, and both of the other candidates are wrong.
 * *Conflicting* cannot arise for a dimension placed this way — it is added carrying the
 * geometry's own measurement, so it agrees with the sketch by construction — and a sketch
 * that was already conflicting must not have its new dimension quietly disarmed by it.
 * A repeat of kind and refs is not special-cased ahead of the solve either: garlic flags
 * that as redundant too, so one rule covers the repeat, the implied distance and the
 * angle the other two already fix.
 */
export function autoReference(editor: SketchEditor, id: number): boolean {
    if (!editor.diagnostics.redundant.includes(id)) return false;
    if (!editor.solver.setDriven(id, true)) return false;
    editor.solve(true);
    return true;
}
