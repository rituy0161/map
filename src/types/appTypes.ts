import { Feature, Geometry } from 'geojson';

export type ShapeType = 'circle' | 'rectangle' | 'polygon' | 'linestring';

export interface DrawnFeatureProperties {
  id: string;
  shapeType: ShapeType;
  createdAt: number;
  [key: string]: any;
}

export type DrawnFeature = Feature<Geometry, DrawnFeatureProperties>;

export interface DrawLimits {
  circle: number;
  rectangle: number;
  polygon: number;
  linestring: number;
}

export type ToolMode = 'none' | ShapeType;
