import * as turf from '@turf/turf';
import { DrawnFeature } from '../types/appTypes';
import { Feature, Polygon, MultiPolygon } from 'geojson';

/**
 * Checks constraints for a new feature against existing features.
 * Rules:
 * - LineStrings are ignored for overlap checks.
 * - Polygons (Circle, Rect, Poly) must not overlap.
 * - If overlap -> Trim (Difference).
 * - If Enclosed -> Error.
 */
export const validateSpatialConstraints = (
    newFeature: DrawnFeature,
    existingFeatures: DrawnFeature[]
): {
    isValid: boolean;
    trimmedFeature?: DrawnFeature;
    error?: string;
} => {
    // 1. LineStrings have no constraints
    if (newFeature.properties.shapeType === 'linestring') {
        return { isValid: true, trimmedFeature: newFeature };
    }

    // We are dealing with a Polygon (Circle, Rect, Polygon)
    const newPoly = newFeature as Feature<Polygon | MultiPolygon>;

    // Filter relevant existing shapes (Polygons)
    const existingPolys = existingFeatures.filter(
        (f) => f.properties.shapeType !== 'linestring'
    ) as Feature<Polygon | MultiPolygon>[];

    let currentGeometry = newPoly.geometry;

    for (const existing of existingPolys) {
        // Check if new feature is fully enclosed by an existing one    
        // booleanWithin(A, B) -> true if A is inside B
        const isInside = booleanWithin(newPoly, existing);
        if (isInside) {
            return { isValid: false, error: 'New shape is fully enclosing or inside an existing shape.' };
        }

        // Also check if existing is inside new (New fully encloses existing)
        const isExistingInside = booleanWithin(existing, newPoly);
        if (isExistingInside) {
            return { isValid: false, error: 'New shape implies fully enclosing an existing shape.' };
        }

        // Check overlap/intersection
        // Turf v7: intersect takes FeatureCollection
        const intersectResult = turf.intersect(turf.featureCollection([
            turf.feature(currentGeometry),
            existing
        ]));

        if (intersectResult) {
            // Overlap detected. We need to trim "newPoly" by subtracting "existing".
            // Turf v7: difference takes FeatureCollection([base, subtract])
            const differenceResult = turf.difference(turf.featureCollection([
                turf.feature(currentGeometry),
                existing
            ]));

            if (!differenceResult) {
                // If result is null, the base polygon was fully removed
                return { isValid: false, error: 'Shape overlaps completely and would be removed.' };
            }

            currentGeometry = differenceResult.geometry;
        }
    }

    // If we got here, we have a potentially modified geometry
    return {
        isValid: true,
        trimmedFeature: {
            ...newFeature,
            geometry: currentGeometry
        }
    };
};

// Helper: Check if feature A is roughly inside B
function booleanWithin(f1: Feature<any>, f2: Feature<any>) {
    try {
        return turf.booleanContains(f2, f1) || turf.booleanWithin(f1, f2);
    } catch (e) {
        return false;
    }
}
