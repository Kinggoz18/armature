# three-mesh-bvh 0.10.0: patched `closestPointToGeometry`

Two files of three-mesh-bvh 0.10.0 (MIT, Garrett Johnson; see `LICENSE`) with a 12-line fix. The page build
(`scripts/build-page.ts`) loads these in place of the package's own copies, and refuses to build if the
package's originals no longer match `ORIGINAL-SHA256SUMS`, so an upgrade cannot apply a stale patch.

The bug: `closestPointToGeometry` prunes its inner search with a module-level box that is set only in
`intersectsBounds`. When the BVH's root node is itself a leaf (a mesh of a few triangles), that callback never
runs, the box from an earlier query is reused, and the true closest triangles are pruned away. The fix sets
the box from the range's own bounds, which `shapecast` passes to `intersectsRange`.

Measured on 2026-12-05: on 400 random mesh pairs checked against brute force, the original was wrong 53 times
and the patched copy 0 times, at the same speed. Not yet reported upstream.
