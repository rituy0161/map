'use client';

import React, { useState, useRef, useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, Polyline, useMap, useMapEvents, Circle as LeafletCircle, GeoJSON } from 'react-leaflet';
import L from 'leaflet';
import * as turf from '@turf/turf';
import 'leaflet/dist/leaflet.css';
import { Circle as CircleIcon, Square, Hexagon, PenTool, Download, Trash2, MousePointer2 } from 'lucide-react';
import styles from '../../styles/MapEditor.module.css';
import { useGeoState } from '../../hooks/useGeoState';
import { DrawnFeature, ShapeType } from '../../types/appTypes';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Helper for generating IDs
const generateId = () => Math.random().toString(36).substr(2, 9);

const MapEditorContent = () => {
    const map = useMap();
    const { features, limits, setLimits, addFeature, removeFeature, clearAll, stats, canAdd } = useGeoState();

    const [activeTool, setActiveTool] = useState<ShapeType | 'none'>('none');
    const [drawingPoints, setDrawingPoints] = useState<L.LatLng[]>([]);
    const [tempMousePos, setTempMousePos] = useState<L.LatLng | null>(null); // For rubberbanding
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Clear error after 3s
    useEffect(() => {
        if (errorMsg) {
            const timer = setTimeout(() => setErrorMsg(null), 3000);
            return () => clearTimeout(timer);
        }
    }, [errorMsg]);

    // --- Drawing Logic ---

    const handleMapClick = (e: L.LeafletMouseEvent) => {
        if (activeTool === 'none') return;

        if (activeTool === 'polygon' || activeTool === 'linestring') {
            setDrawingPoints(prev => [...prev, e.latlng]);
        } else if (activeTool === 'rectangle' || activeTool === 'circle') {
            if (drawingPoints.length === 0) {
                setDrawingPoints([e.latlng]); // Start point
            } else {
                finishShape([drawingPoints[0], e.latlng]); // End point
            }
        }
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
        if (activeTool !== 'none' && drawingPoints.length > 0) {
            setTempMousePos(e.latlng);
        }
    };

    const handleDoubleClick = () => {
        if ((activeTool === 'polygon' || activeTool === 'linestring') && drawingPoints.length >= 2) { // Minimum 3 for poly, 2 for line
            finishShape(drawingPoints);
        }
    };

    useMapEvents({
        click: handleMapClick,
        mousemove: handleMouseMove,
        dblclick: handleDoubleClick, // Note: Leaflet dblclick can interfere with zoom. We might need to disable doubleClickZoom.
    });

    // Disable double click zoom when drawing
    useEffect(() => {
        if (activeTool !== 'none') {
            map.doubleClickZoom.disable();
            map.dragging.disable(); // Optional: disable panning while drawing rect/circle? Maybe better UX to keep panning enabled except when dragging. 
            // Actually standard map editors usually allow panning.
            // But for Rect/Circle "Two click" method, panning is fine.
            map.dragging.enable();
        } else {
            map.doubleClickZoom.enable();
            map.dragging.enable();
        }
    }, [activeTool, map]);


    const finishShape = (points: L.LatLng[]) => {
        if (points.length < 2) return;

        let geometry: any;
        const props = {
            id: generateId(),
            shapeType: activeTool,
            createdAt: Date.now(),
        };

        try {
            if (activeTool === 'linestring') {
                // LineString
                geometry = turf.lineString(points.map(p => [p.lng, p.lat])).geometry;
            } else if (activeTool === 'polygon') {
                // Polygon - needs to close loop
                if (points.length < 3) {
                    setErrorMsg("Polygon needs at least 3 points");
                    resetDraw();
                    return;
                }
                const coords = points.map(p => [p.lng, p.lat]);
                coords.push(coords[0]); // Close ring
                geometry = turf.polygon([coords]).geometry;
            } else if (activeTool === 'rectangle') {
                // Points: [Start, End]. Create bbox polygon.
                const p1 = points[0];
                const p2 = points[1] || tempMousePos || p1;
                const bbox = [
                    Math.min(p1.lng, p2.lng),
                    Math.min(p1.lat, p2.lat),
                    Math.max(p1.lng, p2.lng),
                    Math.max(p1.lat, p2.lat)
                ];
                geometry = turf.bboxPolygon(bbox as any).geometry;
            } else if (activeTool === 'circle') {
                // Points: [Center, Edge].
                const center = points[0];
                const edge = points[1] || tempMousePos || center;
                const radius = center.distanceTo(edge) / 1000; // km
                if (radius === 0) {
                    setErrorMsg("Radius too small");
                    resetDraw();
                    return;
                }
                const options = { steps: 64, units: 'kilometers' as const };
                geometry = turf.circle([center.lng, center.lat], radius, options).geometry;
            }

            const feature = turf.feature(geometry, props) as DrawnFeature;
            const result = addFeature(feature);

            if (!result.success) {
                setErrorMsg(result.error || "Failed to add feature");
            }
        } catch (e) {
            console.error(e);
            setErrorMsg("Invalid geometry");
        }

        resetDraw();
    };

    const resetDraw = () => {
        setDrawingPoints([]);
        setTempMousePos(null);
        // Keep active tool selected or unselect? "Inline tools" usually implies stay active?
        // Let's keep it active for convenience, or user can click tool to deactivate.
        // For now, let's keep active.
    };

    // --- Rendering Helpers ---

    const renderPreview = () => {
        if (activeTool === 'none' || drawingPoints.length === 0 || !tempMousePos) return null;

        if (activeTool === 'linestring') {
            return <Polyline positions={[...drawingPoints, tempMousePos]} color="#3b82f6" dashArray="5, 10" />;
        }
        if (activeTool === 'polygon') {
            return <Polygon positions={[...drawingPoints, tempMousePos]} color="#3b82f6" dashArray="5, 10" />;
        }
        if (activeTool === 'rectangle') {
            const p1 = drawingPoints[0];
            const p2 = tempMousePos;
            const bounds = L.latLngBounds(p1, p2);
            return <Polygon positions={[
                bounds.getNorthWest(),
                bounds.getNorthEast(),
                bounds.getSouthEast(),
                bounds.getSouthWest()
            ]} color="#3b82f6" dashArray="5, 10" />;
        }
        if (activeTool === 'circle') {
            const center = drawingPoints[0];
            const radius = center.distanceTo(tempMousePos);
            // Render actual circle for visual, even though we save polygon
            // Note: Leaflet Circle takes radius in meters.
            return <LeafletCircle center={center} radius={radius} pathOptions={{ color: '#3b82f6', dashArray: '5, 10' }} />;
        }
        return null;
    };

    // --- Export ---
    const handleExport = () => {
        const fc = turf.featureCollection(features);
        const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'map-data.geojson';
        a.click();
        URL.revokeObjectURL(url);
    };

    // Custom Styles for rendering existing features based on type
    const getStyle = (type: ShapeType) => {
        switch (type) {
            case 'circle': return { color: '#ec4899', fillColor: '#ec4899', fillOpacity: 0.4 }; // Pink
            case 'rectangle': return { color: '#8b5cf6', fillColor: '#8b5cf6', fillOpacity: 0.4 }; // Violet
            case 'polygon': return { color: '#10b981', fillColor: '#10b981', fillOpacity: 0.4 }; // Emerald
            case 'linestring': return { color: '#f59e0b', weight: 4 }; // Amber
            default: return { color: '#3388ff' };
        }
    };

    // Update cursor based on tool
    useEffect(() => {
        const container = map.getContainer();
        if (activeTool !== 'none') {
            container.classList.add(styles.crosshairCursor);
            container.classList.remove(styles.defaultCursor);
        } else {
            container.classList.remove(styles.crosshairCursor);
            container.classList.add(styles.defaultCursor);
        }
    }, [activeTool, map]);

    return (
        <>
            {/* Existing Features */}
            {features.map((f) => {
                const type = f.properties.shapeType as ShapeType;
                const style = getStyle(type);
                const key = f.properties.id; // stable key

                // Swap coords for Leaflet: GeoJSON is [lng, lat], Leaflet is [lat, lng]
                // Actually react-leaflet handles GeoJSON natively with <GeoJSON>, 
                // BUT updating it dynamically is cleaner if we render primitives.
                // However, our "trimmed" polygons might be complex / MultiPolygons.
                // The robust way is <GeoJSON key={key} data={f} ... />
                // We do NOT need to manually swap coords if we use the GeoJSON component.

                return <GeoJSON key={key} data={f} style={style} />;
            })}

            {/* Drawing Preview */}
            {renderPreview()}

            {/* UI Overlay - Outside Map Context but inside Provider? 
         Wait, MapEditorContent is inside MapContainer. 
         We are putting UI *inside* MapContainer here to access checking logic easily? 
         Or we use a portal. 
         Ideally UI is overlay on top of map.
         We can just yield it here.
       */}
            <div className={styles.toolbar}>
                <ToolBtn
                    active={activeTool === 'none'}
                    onClick={() => { setActiveTool('none'); setDrawingPoints([]); }}
                    icon={<MousePointer2 size={20} />}
                />
                <div style={{ height: 1, background: '#cbd5e1', margin: '4px 0' }} />

                <ToolBtn
                    active={activeTool === 'circle'}
                    onClick={() => setActiveTool('circle')}
                    disabled={!canAdd('circle')}
                    icon={<CircleIcon size={20} />}
                />
                <ToolBtn
                    active={activeTool === 'rectangle'}
                    onClick={() => setActiveTool('rectangle')}
                    disabled={!canAdd('rectangle')}
                    icon={<Square size={20} />}
                />
                <ToolBtn
                    active={activeTool === 'polygon'}
                    onClick={() => setActiveTool('polygon')}
                    disabled={!canAdd('polygon')}
                    icon={<Hexagon size={20} />}
                />
                <ToolBtn
                    active={activeTool === 'linestring'}
                    onClick={() => setActiveTool('linestring')}
                    disabled={!canAdd('linestring')}
                    icon={<PenTool size={20} />}
                />
            </div>

            <div className={styles.statsPanel}>
                <div className={styles.statsTitle}>
                    <span>Layer Limits</span>
                    <span style={{ fontSize: '0.7em', color: '#94a3b8' }}>Max Items</span>
                </div>
                {Object.keys(limits).map(k => {
                    const key = k as ShapeType;
                    return (
                        <div key={key} className={styles.statRow}>
                            <span style={{ textTransform: 'capitalize' }}>{key} ({stats[key]})</span>
                            <input
                                type="number"
                                className={styles.limitInput}
                                value={limits[key]}
                                onChange={(e) => setLimits({ ...limits, [key]: parseInt(e.target.value) || 0 })}
                            />
                        </div>
                    );
                })}
                <div style={{ marginTop: 10, fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>
                    Current Total: {features.length} features
                </div>
            </div>

            <button className={styles.exportButton} onClick={handleExport}>
                <Download size={18} /> Export GeoJSON
            </button>

            {errorMsg && (
                <div style={{
                    position: 'absolute', top: 20, left: '50%', transform: 'translateX(-50%)',
                    background: '#ef4444', color: 'white', padding: '8px 16px', borderRadius: 8,
                    zIndex: 2000, boxShadow: '0 4px 12px rgba(239, 68, 68, 0.4)', fontWeight: 500
                }}>
                    {errorMsg}
                </div>
            )}

            {activeTool !== 'none' && (
                <div className={styles.drawHint}>
                    {drawingPoints.length === 0 ? 'Click to start drawing' :
                        activeTool === 'polygon' || activeTool === 'linestring' ?
                            'Click to add points, Double-click to finish' :
                            'Move mouse, Click again to finish'}
                </div>
            )}

        </>
    );
};

const ToolBtn = ({ active, onClick, icon, disabled }: any) => (
    <button
        className={`${styles.toolButton} ${active ? styles.active : ''}`}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        disabled={disabled}
    >
        {icon}
    </button>
);

const MapEditor = () => {
    return (
        <div className={styles.mapContainer}>
            <MapContainer
                center={[51.505, -0.09]}
                zoom={13}
                scrollWheelZoom={true} // Prompt requested smooth zooming
                className={styles.map}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapEditorContent />
            </MapContainer>
        </div>
    );
};

export default MapEditor;
