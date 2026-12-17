import type { WorldBounds } from "../../shared/types.ts";
import { isDrivableHighway, type WorldRoadData } from "../world/RoadBuilder.ts";

export interface RoadGraphNode {
  id: string;
  x: number;
  z: number;
  outgoingEdgeIds: string[];
  incomingEdgeIds: string[];
}

export interface RoadGraphEdge {
  id: string;
  osmId: number;
  fromNodeId: string;
  toNodeId: string;
  highwayType: string;
  lengthMeters: number;
  speedLimitMs: number;
  laneOffsetMeters: number;
  dirX: number;
  dirZ: number;
}

export interface RoadGraphStats {
  nodeCount: number;
  edgeCount: number;
  intersectionCount: number;
}

function getSpeedLimitMs(highwayType: string): number {
  switch (highwayType) {
    case "trunk":
    case "primary":
      return 14.0; // ~50 km/h
    case "secondary":
      return 11.5; // ~41 km/h
    case "tertiary":
      return 9.5; // ~34 km/h
    default:
      return 7.5; // ~27 km/h
  }
}

function makeNodeId(x: number, z: number): string {
  return `${x.toFixed(1)},${z.toFixed(1)}`;
}

/**
 * Directed road graph built from OSM drivable road centrelines and shared junction nodes.
 */
export class RoadGraph {
  private readonly nodes = new Map<string, RoadGraphNode>();
  private readonly edges = new Map<string, RoadGraphEdge>();

  constructor(roads: WorldRoadData[]) {
    let edgeSeq = 0;

    for (const road of roads) {
      if (!isDrivableHighway(road.highwayType) || road.points.length < 2) {
        continue;
      }

      const speedLimitMs = getSpeedLimitMs(road.highwayType);
      const isOneway = Boolean(road.oneway);
      // India drives on the left (-1.5m lateral offset from centreline on two-way roads)
      const laneOffset = isOneway ? 0 : -1.5;

      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        if (!a || !b) {
          continue;
        }

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.0) {
          continue;
        }

        const dirX = dx / len;
        const dirZ = dz / len;

        const nodeA = this.getOrCreateNode(a.x, a.z);
        const nodeB = this.getOrCreateNode(b.x, b.z);

        const fwdId = `e-${String(edgeSeq++)}`;
        const fwdEdge: RoadGraphEdge = {
          id: fwdId,
          osmId: road.osmId,
          fromNodeId: nodeA.id,
          toNodeId: nodeB.id,
          highwayType: road.highwayType,
          lengthMeters: len,
          speedLimitMs,
          laneOffsetMeters: laneOffset,
          dirX,
          dirZ,
        };
        this.edges.set(fwdId, fwdEdge);
        nodeA.outgoingEdgeIds.push(fwdId);
        nodeB.incomingEdgeIds.push(fwdId);

        if (!isOneway) {
          const revId = `e-${String(edgeSeq++)}`;
          const revEdge: RoadGraphEdge = {
            id: revId,
            osmId: road.osmId,
            fromNodeId: nodeB.id,
            toNodeId: nodeA.id,
            highwayType: road.highwayType,
            lengthMeters: len,
            speedLimitMs,
            laneOffsetMeters: laneOffset,
            dirX: -dirX,
            dirZ: -dirZ,
          };
          this.edges.set(revId, revEdge);
          nodeB.outgoingEdgeIds.push(revId);
          nodeA.incomingEdgeIds.push(revId);
        }
      }
    }
  }

  getNode(id: string): RoadGraphNode | undefined {
    return this.nodes.get(id);
  }

  getEdge(id: string): RoadGraphEdge | undefined {
    return this.edges.get(id);
  }

  getOutgoingEdges(nodeId: string): RoadGraphEdge[] {
    const node = this.nodes.get(nodeId);
    if (!node) {
      return [];
    }
    const result: RoadGraphEdge[] = [];
    for (const edgeId of node.outgoingEdgeIds) {
      const edge = this.edges.get(edgeId);
      if (edge) {
        result.push(edge);
      }
    }
    return result;
  }

  getEdgesInBounds(bounds: WorldBounds): RoadGraphEdge[] {
    const result: RoadGraphEdge[] = [];
    for (const edge of this.edges.values()) {
      const from = this.nodes.get(edge.fromNodeId);
      if (
        from &&
        from.x >= bounds.minX &&
        from.x <= bounds.maxX &&
        from.z >= bounds.minZ &&
        from.z <= bounds.maxZ
      ) {
        result.push(edge);
      }
    }
    return result;
  }

  getAllEdges(): RoadGraphEdge[] {
    return Array.from(this.edges.values());
  }

  getStats(): RoadGraphStats {
    let intersectionCount = 0;
    for (const node of this.nodes.values()) {
      if (node.outgoingEdgeIds.length >= 3) {
        intersectionCount++;
      }
    }
    return {
      nodeCount: this.nodes.size,
      edgeCount: this.edges.size,
      intersectionCount,
    };
  }

  private getOrCreateNode(x: number, z: number): RoadGraphNode {
    const id = makeNodeId(x, z);
    const existing = this.nodes.get(id);
    if (existing) {
      return existing;
    }
    const node: RoadGraphNode = {
      id,
      x,
      z,
      outgoingEdgeIds: [],
      incomingEdgeIds: [],
    };
    this.nodes.set(id, node);
    return node;
  }
}
