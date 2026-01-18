import { useState, useCallback } from 'react';
import { DrawnFeature, DrawLimits, ShapeType } from '../types/appTypes';
import { validateSpatialConstraints } from '../utils/spatialUtils';

const DEFAULT_LIMITS: DrawLimits = {
    circle: 5,
    rectangle: 5,
    polygon: 10,
    linestring: 10,
};

export const useGeoState = () => {
    const [features, setFeatures] = useState<DrawnFeature[]>([]);
    const [limits, setLimits] = useState<DrawLimits>(DEFAULT_LIMITS);

    const getCount = (type: ShapeType) => features.filter(f => f.properties.shapeType === type).length;

    const canAdd = (type: ShapeType) => {
        return getCount(type) < limits[type];
    };

    const addFeature = useCallback((feature: DrawnFeature): { success: boolean; error?: string } => {
        // 1. Check Limits
        if (!canAdd(feature.properties.shapeType)) {
            return { success: false, error: `Limit reached for ${feature.properties.shapeType}` };
        }

        // 2. Spatial Checks
        const validation = validateSpatialConstraints(feature, features);

        if (!validation.isValid) {
            return { success: false, error: validation.error };
        }

        if (validation.trimmedFeature) {
            setFeatures(prev => [...prev, validation.trimmedFeature!]);
            return { success: true };
        }

        return { success: false, error: 'Unknown error adding feature' };
    }, [features, limits]);

    const removeFeature = (id: string) => {
        setFeatures(prev => prev.filter(f => f.properties.id !== id));
    };

    const clearAll = () => setFeatures([]);

    return {
        features,
        limits,
        setLimits, // For dynamic config
        addFeature,
        removeFeature,
        clearAll,
        canAdd,
        stats: {
            circle: getCount('circle'),
            rectangle: getCount('rectangle'),
            polygon: getCount('polygon'),
            linestring: getCount('linestring')
        }
    };
};
