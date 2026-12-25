export type GraphNodeKind = "file" | "symbol" | "package" | "module";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  metadata?: Record<string, unknown>;
}

export type RelationshipKind = "imports" | "exports" | "calls" | "references" | "contains";

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: RelationshipKind;
  metadata?: Record<string, unknown>;
}

export interface GraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
