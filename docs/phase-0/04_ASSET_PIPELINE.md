# 04 --- 3D Asset Pipeline

## 1. Objective

Create a repeatable, licence-safe pipeline for producing browser-ready
assets. The project may use AI-generated assets, purchased/free assets,
procedural geometry and manual Blender work. No asset is considered
production-ready merely because it looks good in a preview.

## 2. Asset categories

  -----------------------------------------------------------------------------
  Category                Preferred approach            Runtime priority
  ----------------------- ----------------------------- -----------------------
  Player vehicles         High-quality                  High
                          sourced/AI-assisted model,    
                          Blender cleanup               

  Traffic vehicles        Reusable medium-detail models Medium

  Buildings               Procedural archetypes +       High near player
                          selected hero models          

  Road network            Generated from geographic     Critical
                          data                          

  Terrain                 Geographic elevation +        Critical
                          authored corrections          

  Pedestrians             Rigged models + reusable      Medium
                          animation sets                

  Trees/vegetation        Instanced, varied models      Medium

  Street props            Modular reusable library      Low/medium

  Interiors               Hero locations only initially Selective

  Audio                   Recorded/licensed/generated   Medium
                          original sounds               
  -----------------------------------------------------------------------------

## 3. Asset lifecycle

``` text
SPECIFICATION
  -> SOURCE OR GENERATE
  -> LICENCE REVIEW
  -> IMPORT TO BLENDER
  -> CLEAN GEOMETRY
  -> UV / MATERIAL REVIEW
  -> COLLISION / RIG SETUP
  -> LOD GENERATION
  -> EXPORT GLB
  -> AUTOMATED VALIDATION
  -> IN-ENGINE VISUAL REVIEW
  -> APPROVED ASSET LIBRARY
```

Every asset must have a provenance record before approval.

## 4. AI-generated model workflow

AI tools may generate an initial mesh from a prompt or reference image.
The output must be reviewed for: - correct proportions and scale -
manifold/usable geometry where required - normals and topology - UV
quality - material/texture consistency - polygon count - missing or
duplicated geometry - rig compatibility for animated models -
copyright/training/reference restrictions in the tool terms

AI models often need Blender cleanup, retopology, UV correction, texture
baking and LOD generation.

## 5. Vehicle asset requirements

Player vehicle: - consistent forward axis and origin/pivot - body and
wheel hierarchy - four wheel pivots with correct orientation - cockpit
camera anchor - optional steering wheel and dashboard animation -
headlights/brake/reverse light meshes or material hooks - simplified
collision shapes - separate visual and physics representation -
LOD0/LOD1/LOD2 where justified

Traffic vehicle: - simpler interior or no visible interior - reduced
polygon and material count - collision proxy - wheel animation support -
no unnecessary animated dashboard

## 6. Building asset requirements

-   Real-world footprint and approximate height should be retained where
    data is trustworthy.
-   Missing height data must be marked as inferred.
-   Modular facade pieces should support material/colour variation.
-   Hero landmarks can use custom models.
-   Background buildings should use simpler geometry and baked details.
-   Windows should not all be separate expensive objects.
-   Use trim sheets/atlases where practical.
-   Interiors are not required for inaccessible buildings.

## 7. Character asset requirements

-   Rigged skeleton compatible with the selected animation workflow.
-   Consistent scale and forward axis.
-   Retargetable idle/walk/run/turn animations.
-   Reasonable material count and texture resolution.
-   LOD or simplified distant representation.
-   Avoid large crowds until NPC performance is measured.

Mixamo may be used for compatible rigging/animation, but check its
current terms and asset redistribution conditions. Do not assume a
character or animation is automatically cleared for every distribution
scenario.

## 8. Texture and geometry optimisation

-   Use power-of-two texture dimensions where appropriate.
-   Prefer 1K/2K for most assets; reserve larger textures for hero
    assets after profiling.
-   Use texture atlases and shared materials.
-   Use KTX2/Basis texture compression if the runtime pipeline is
    configured and tested.
-   Consider meshopt/Draco compression based on measured download and
    decode costs.
-   Generate LODs and inspect silhouette quality.
-   Remove hidden geometry and unused materials.
-   Use instancing for repeated objects.
-   Do not over-compress hero assets until visual quality is reviewed.

## 9. GLB export conventions

-   Apply transforms and verify scale before export.
-   Use a documented axis convention.
-   Name nodes semantically.
-   Avoid unsupported Blender-only material nodes.
-   Pack textures or use a deterministic external asset packaging
    process.
-   Verify the model in a clean glTF viewer and in the actual game.
-   Export a lightweight test asset before batch conversion.

## 10. Asset manifest example

``` json
{
  "id": "vehicle.player.sedan01",
  "type": "model",
  "url": "/assets/shared/vehicles/sedan01.glb",
  "format": "glb",
  "bytes": 4200000,
  "contentHash": "sha256:REPLACE_WITH_REAL_HASH",
  "licenceId": "licence-record-001",
  "tags": ["vehicle", "player", "sedan"],
  "lod": 0,
  "dependencies": []
}
```

The values above are illustrative. Never commit fake hashes or
unverified licence IDs.

## 11. Licence and attribution policy

Maintain `ASSET_CATALOG.csv` or equivalent with: - asset ID and
filename - creator/author - source URL - licence name and version -
required attribution text - modification status - commercial-use
permission - redistribution permission - date acquired - reviewer and
approval status

Rules: - Do not download models from sites that prohibit redistribution
or game use. - Do not remove creator attribution where required. - Check
AI tool output ownership and commercial terms. - OSM attribution must be
visible in an appropriate credits/about screen and comply with ODbL
obligations. - Keep source data and generated derivative database
provenance documented. - When in doubt, do not ship the asset until
rights are clear.

## 12. Automated validation

The asset validator should check: - file exists and parses - file size
is below category threshold - node names and transforms are valid -
bounding box is non-zero and within expected scale - material/texture
references resolve - texture dimensions and formats are supported -
triangle/material counts are reported - LOD variants exist where
required - licence metadata is present - duplicate asset IDs are
rejected

Automated checks do not replace visual review.

## 13. District packaging

Each district package should include: - district manifest - chunk
manifests - environment GLBs - collision data - road graph/navigation
data - asset references - source attribution - build version and content
hashes

Shared assets should not be duplicated in every district package. Use a
shared asset registry and immutable versioned URLs.
