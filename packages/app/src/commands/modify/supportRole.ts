// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    type IApplication,
    type ICommand,
    PubSub,
    type SupportRole,
    toggleSupportRole,
} from "@chili3d/core";

/** Marks the selected parts as a support blocker or enforcer, or, when they are one already, unmarks them. */
function toggle(app: IApplication, role: SupportRole) {
    const document = app.activeView?.document;
    const nodes = document?.selection.getSelectedNodes() ?? [];
    if (!document || nodes.length === 0) {
        PubSub.default.pub("showToast", "toast.select.noSelected");
        return;
    }
    if (toggleSupportRole(document, nodes, role))
        PubSub.default.pub("showToast", `toast.supportRole.${role}`);
}

@command({ key: "modify.supportBlocker", icon: "icon-supportBlocker" })
export class SupportBlockerCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        toggle(app, "blocker");
    }
}

@command({ key: "modify.supportEnforcer", icon: "icon-supportEnforcer" })
export class SupportEnforcerCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        toggle(app, "enforcer");
    }
}
