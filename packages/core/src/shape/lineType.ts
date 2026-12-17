// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * How an edge is drawn. "smooth" marks an edge where two faces meet tangentially — a fillet's
 * border, a cylinder's seam — which a part draws fainter than its sharp edges, as Shapr3D does:
 * the shading already shows the shape there, and a hard line would cut a round in two.
 */
export type LineType = "solid" | "dash" | "smooth";
