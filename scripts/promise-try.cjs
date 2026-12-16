// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

// Node 22 has no Promise.try (CI runs a newer Node). Loaded with
// NODE_OPTIONS="--require ./scripts/promise-try.cjs" so local test runs match CI.
if (typeof Promise.try !== "function") {
    Promise.try = (fn, ...args) => new Promise((resolve) => resolve(fn(...args)));
}
