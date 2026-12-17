import { describe, expect, it } from "vitest";
import { AssetRegistry } from "../src/game/core/AssetRegistry.ts";

describe("AssetRegistry", () => {
  const sampleManifest = [
    {
      id: "prop.bollard.nerul01",
      type: "model",
      url: "/assets/shared/props/nerul_bollard01.glb",
      format: "glb",
      bytes: 1588,
      contentHash: "sha256:31a18a5f4b0a962cc01336812794adc751fceb768d53930f213c724ca08d29b5",
      licenceId: "project-authored-cc0",
      tags: ["prop"],
      lod: 0,
      dependencies: [],
    },
  ];

  it("registers validated manifests and rejects duplicate IDs", () => {
    const registry = new AssetRegistry();
    registry.registerManifest(sampleManifest);
    expect(registry.has("prop.bollard.nerul01")).toBe(true);
    expect(registry.getEntry("prop.bollard.nerul01")?.bytes).toBe(1588);

    expect(() => {
      registry.registerManifest(sampleManifest);
    }).toThrow(/Duplicate asset ID/);
  });

  it("throws when loading an unregistered asset", async () => {
    const registry = new AssetRegistry();
    await expect(registry.load("missing.asset")).rejects.toThrow(/not registered/);
  });
});
