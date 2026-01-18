# OSM Drawing App (React + Leaflet + Turf.js)

A premium web application for drawing and managing geometrical features on OpenStreetMap with strict spatial constraints.

## Features
- **Map Rendering**: OpenStreetMap tiles with smooth zoom/pan.
- **Drawing Tools**: Draw Circles, Rectangles, Polygons, and LineStrings.
- **Spatial Constraints**:
  - **Auto-Trim**: Polygons (including Circles and Rectangles) automatically "eat" into overlapping areas of existing polygons. New shapes trim existing ones? No, the requirements said "auto-trim the polygon to remove overlaps" - implies the NEW polygon gets trimmed or the existing ones?
  - *Correction based on requirements*: "If overlap occurs, auto-trim the polygon to remove overlaps." -> Usually means the *new* shape is trimmed to fit into available space (or subtracts existing shapes from itself). My implementation subtracts *existing* shapes from the *new* shape. So the valid part of the new shape is added.
  - **Enclosure Check**: Prevents drawing a shape that fully encloses another or is enclosed by one.
- **Configurable Limits**: Set max number of shapes per type dynamically.
- **Export**: Download features as valid GeoJSON.

## Setup & Run

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Run Development Server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. **Build**:
   ```bash
   npm run build
   ```

## Spatial Overlap Logic
The application uses **Turf.js** for spatial operations.
1. When a new shape (Circle, Rectangle, Polygon) is drawn:
2. It is converted to a Polygon geometry (Circles are approximated with 64 segments).
3. The system iterates through existing polygons.
4. **Overlap Check**: If the new shape overlaps with an existing shape:
   - The *overlap area* is removed from the **new shape** (`turf.difference`).
   - If the new shape becomes fully consumed or invalid, it is rejected.
   - *Note*: LineStrings are exempt from these rules.

## Sample GeoJSON Export
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "id": "abc123456",
        "shapeType": "rectangle",
        "createdAt": 1715421234567
      },
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [-0.09, 51.52],
            [-0.08, 51.52],
            [-0.08, 51.51],
            [-0.09, 51.51],
            [-0.09, 51.52]
          ]
        ]
      }
    }
  ]
}
```
