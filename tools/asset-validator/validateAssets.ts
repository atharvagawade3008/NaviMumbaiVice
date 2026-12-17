import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  parseAssetManifestList,
  parseChunkPayload,
  parseDistrictManifest,
} from "../../src/game/world/ManifestSchemas.ts";
import { validateGlbBuffer } from "./validateGlb.ts";

export interface AssetSuiteResult {
  valid: boolean;
  errors: string[];
  checkedSharedAssets: number;
  checkedDistricts: number;
  checkedChunks: number;
}

const PLACEHOLDER_HASH_RE = /^sha256:0{64}$/i;

function computeSha256(bytes: Uint8Array): string {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function resolvePublicUrl(publicDir: string, urlPath: string): string {
  const trimmed = urlPath.startsWith("/") ? urlPath.slice(1) : urlPath;
  return path.join(publicDir, trimmed);
}

/**
 * Validates shared asset manifests, district manifests, chunk payloads,
 * file existence, byte counts, SHA-256 hashes, and GLB structures.
 */
export async function validateAllAssets(publicDir: string): Promise<AssetSuiteResult> {
  const errors: string[] = [];
  let checkedSharedAssets = 0;
  let checkedDistricts = 0;
  let checkedChunks = 0;

  const sharedManifestPath = path.join(publicDir, "assets/shared/asset-manifest.json");
  const registeredIds = new Set<string>();

  if (!(await fileExists(sharedManifestPath))) {
    errors.push(`Missing shared asset manifest: ${sharedManifestPath}`);
    return { valid: false, errors, checkedSharedAssets, checkedDistricts, checkedChunks };
  }

  try {
    const rawShared = JSON.parse(await readFile(sharedManifestPath, "utf8")) as unknown;
    const entries = parseAssetManifestList(rawShared);

    for (const entry of entries) {
      checkedSharedAssets++;
      registeredIds.add(entry.id);

      if (PLACEHOLDER_HASH_RE.test(entry.contentHash)) {
        errors.push(`Asset "${entry.id}" has a placeholder all-zero contentHash.`);
      }

      const filePath = resolvePublicUrl(publicDir, entry.url);
      if (!(await fileExists(filePath))) {
        errors.push(`Missing file for asset "${entry.id}": ${filePath}`);
        continue;
      }

      const bytes = await readFile(filePath);
      if (bytes.byteLength !== entry.bytes) {
        errors.push(
          `Asset "${entry.id}" byte count mismatch: manifest=${String(entry.bytes)}, actual=${String(bytes.byteLength)}.`,
        );
      }

      const actualHash = computeSha256(bytes);
      if (actualHash.toLowerCase() !== entry.contentHash.toLowerCase()) {
        errors.push(
          `Asset "${entry.id}" SHA-256 mismatch: manifest=${entry.contentHash}, actual=${actualHash}.`,
        );
      }

      if (entry.format === "glb") {
        const glbResult = validateGlbBuffer(bytes);
        if (!glbResult.valid) {
          errors.push(`Asset "${entry.id}" GLB validation failed: ${glbResult.errors.join("; ")}`);
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    errors.push(`Shared asset manifest validation failed: ${message}`);
  }

  const nerulManifestPath = path.join(publicDir, "districts/nerul/district.manifest.json");
  if (!(await fileExists(nerulManifestPath))) {
    errors.push(`Missing Nerul district manifest: ${nerulManifestPath}`);
    return { valid: false, errors, checkedSharedAssets, checkedDistricts, checkedChunks };
  }

  try {
    const rawDistrict = JSON.parse(await readFile(nerulManifestPath, "utf8")) as unknown;
    const district = parseDistrictManifest(rawDistrict);
    checkedDistricts++;

    for (const sharedId of district.sharedAssetIds) {
      if (!registeredIds.has(sharedId)) {
        errors.push(
          `District "${district.districtId}" references unknown sharedAssetId "${sharedId}".`,
        );
      }
    }

    for (const chunkRef of district.chunks) {
      checkedChunks++;

      if (PLACEHOLDER_HASH_RE.test(chunkRef.contentHash)) {
        errors.push(`Chunk "${chunkRef.chunkId}" has a placeholder all-zero contentHash.`);
      }

      for (const depId of chunkRef.dependencies) {
        if (!registeredIds.has(depId)) {
          errors.push(`Chunk "${chunkRef.chunkId}" references unknown dependency "${depId}".`);
        }
      }

      const chunkPath = resolvePublicUrl(publicDir, chunkRef.url);
      if (!(await fileExists(chunkPath))) {
        errors.push(`Missing chunk file for "${chunkRef.chunkId}": ${chunkPath}`);
        continue;
      }

      const chunkBytes = await readFile(chunkPath);
      if (chunkBytes.byteLength !== chunkRef.estimatedBytes) {
        errors.push(
          `Chunk "${chunkRef.chunkId}" byte count mismatch: manifest=${String(chunkRef.estimatedBytes)}, actual=${String(chunkBytes.byteLength)}.`,
        );
      }

      const actualChunkHash = computeSha256(chunkBytes);
      if (actualChunkHash.toLowerCase() !== chunkRef.contentHash.toLowerCase()) {
        errors.push(
          `Chunk "${chunkRef.chunkId}" SHA-256 mismatch: manifest=${chunkRef.contentHash}, actual=${actualChunkHash}.`,
        );
      }

      try {
        const rawPayload = JSON.parse(chunkBytes.toString("utf8")) as unknown;
        const parsedPayload = parseChunkPayload(rawPayload);
        if (parsedPayload.chunkId !== chunkRef.chunkId) {
          errors.push(
            `Chunk "${chunkRef.chunkId}" payload chunkId mismatch: got "${parsedPayload.chunkId}".`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`Chunk "${chunkRef.chunkId}" payload schema invalid: ${message}`);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    errors.push(`District manifest validation failed: ${message}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    checkedSharedAssets,
    checkedDistricts,
    checkedChunks,
  };
}

async function runCli(): Promise<void> {
  const publicDir = path.resolve("public");
  const result = await validateAllAssets(publicDir);

  if (!result.valid) {
    console.error("Asset integrity validation FAILED:");
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `Asset integrity validation PASSED (${String(result.checkedSharedAssets)} shared assets, ${String(result.checkedDistricts)} district(s), ${String(result.checkedChunks)} chunk(s)).`,
  );
}

const invokedPath = process.argv[1];
if (invokedPath && import.meta.url === pathToFileURL(path.resolve(invokedPath)).href) {
  void runCli();
}
