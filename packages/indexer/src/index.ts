import type { GraphSnapshot } from "@tracenest/shared";

export function createIndexerEntry(): GraphSnapshot {
  return {
    nodes: [],
    edges: [],
  };
}
