import { z } from "zod";

export const SUPPORTED_MANIFEST_SCHEMA_VERSION = 1;

export const WorldBoundsSchema = z
  .object({
    minX: z.number(),
    minZ: z.number(),
    maxX: z.number(),
    maxZ: z.number(),
  })
  .refine((b) => b.maxX > b.minX && b.maxZ > b.minZ, {
    error: "Bounds maxX/maxZ must be greater than minX/minZ.",
  });

export const ChunkManifestRefSchema = z.object({
  chunkId: z.string().min(1),
  url: z.string().min(1),
  bounds: WorldBoundsSchema,
  lodLevels: z.array(z.number().int().nonnegative()).min(1),
  priority: z.number().int().nonnegative(),
  critical: z.boolean(),
  dependencies: z.array(z.string()),
  contentHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i, "Expected sha256:<hex> contentHash"),
  estimatedBytes: z.number().int().nonnegative(),
});

export const DistrictConnectionSchema = z.object({
  connectionId: z.string().min(1),
  targetDistrictId: z.string().min(1),
  roadNodeId: z.string().min(1),
  boundaryPosition: z.tuple([z.number(), z.number(), z.number()]),
});

export const AttributionRecordSchema = z.object({
  source: z.string().min(1),
  licence: z.string().min(1),
  attributionText: z.string().min(1),
  sourceUrl: z.url().optional(),
});

export const DistrictManifestSchema = z
  .object({
    schemaVersion: z.number().int(),
    districtId: z.string().min(1),
    displayName: z.string().min(1),
    districtVersion: z.string().min(1),
    coordinateSystem: z.string().min(1),
    worldOrigin: z.object({
      longitude: z.number().min(-180).max(180),
      latitude: z.number().min(-90).max(90),
    }),
    bounds: WorldBoundsSchema,
    chunks: z.array(ChunkManifestRefSchema).min(1),
    sharedAssetIds: z.array(z.string().min(1)),
    connections: z.array(DistrictConnectionSchema),
    attribution: z.array(AttributionRecordSchema).min(1),
  })
  .refine((m) => m.schemaVersion === SUPPORTED_MANIFEST_SCHEMA_VERSION, {
    error: `Unsupported district manifest schemaVersion; expected ${String(SUPPORTED_MANIFEST_SCHEMA_VERSION)}.`,
  });

export const AssetManifestEntrySchema = z.object({
  id: z.string().min(1),
  type: z.enum(["model", "texture", "audio", "data"]),
  url: z.string().min(1),
  format: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  contentHash: z.string().regex(/^sha256:[a-f0-9]{64}$/i, "Expected sha256:<hex> contentHash"),
  licenceId: z.string().min(1),
  tags: z.array(z.string()),
  lod: z.number().int().nonnegative().optional(),
  dependencies: z.array(z.string()).optional(),
});

export const AssetManifestListSchema = z
  .array(AssetManifestEntrySchema)
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();
    for (const [index, entry] of entries.entries()) {
      if (seen.has(entry.id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: `Duplicate asset ID "${entry.id}" in asset manifest.`,
        });
      }
      seen.add(entry.id);
    }
  });

export const LocalPoint2DSchema = z.object({
  x: z.number(),
  z: z.number(),
});

export const ChunkRoadSchema = z.object({
  osmId: z.number().int(),
  highwayType: z.string().min(1),
  name: z.string().nullable(),
  lanes: z.number().int().positive().nullable(),
  oneway: z.boolean().optional(),
  points: z.array(LocalPoint2DSchema).min(2),
});

export const ChunkBuildingSchema = z.object({
  osmId: z.number().int(),
  buildingType: z.string().min(1),
  name: z.string().nullable(),
  heightMeters: z.number().positive(),
  heightInferred: z.boolean(),
  footprint: z.array(LocalPoint2DSchema).min(3),
});

export const ChunkPayloadSchema = z.object({
  chunkId: z.string().min(1),
  districtId: z.string().min(1),
  roadCount: z.number().int().nonnegative(),
  buildingCount: z.number().int().nonnegative(),
  roads: z.array(ChunkRoadSchema),
  buildings: z.array(ChunkBuildingSchema),
  notes: z.string().optional(),
});

export type DistrictManifest = z.infer<typeof DistrictManifestSchema>;
export type ChunkManifestRef = z.infer<typeof ChunkManifestRefSchema>;
export type AssetManifestEntry = z.infer<typeof AssetManifestEntrySchema>;
export type ChunkPayload = z.infer<typeof ChunkPayloadSchema>;

export function parseDistrictManifest(raw: unknown): DistrictManifest {
  return DistrictManifestSchema.parse(raw);
}

export function parseAssetManifestList(raw: unknown): AssetManifestEntry[] {
  return AssetManifestListSchema.parse(raw);
}

export function parseChunkPayload(raw: unknown): ChunkPayload {
  return ChunkPayloadSchema.parse(raw);
}
