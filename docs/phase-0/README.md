# NAVI MUMBAI VICE --- Phase 0 Foundation Pack

**Status:** Architecture baseline\
**Platform:** Desktop browsers first\
**World:** Geographically grounded, district-streamed Navi Mumbai\
**First playable district:** Nerul

## Included documents

1.  `01_PRD.md` --- product vision, scope, users, gameplay, requirements
    and acceptance criteria.
2.  `02_HLD.md` --- system architecture, runtime boundaries, world
    streaming and data flow.
3.  `03_LLD.md` --- module contracts, interfaces, data models,
    coordinate conventions and state machines.
4.  `04_ASSET_PIPELINE.md` --- sourcing, AI generation, Blender
    processing, validation, optimisation and licensing.
5.  `05_AI_AGENT_PLAYBOOK.md` --- coding-agent roles, guardrails, task
    workflow and handoff rules.
6.  `06_PHASE_0_EXECUTION_PLAN.md` --- foundation tasks, repository
    structure, tests, risks and Phase 1 exit gate.
7.  `07_DECISION_LOG.md` --- locked decisions, assumptions and decisions
    intentionally deferred.

## How to use this pack

-   Put this folder at the root of the repository under
    `/docs/phase-0/`, or copy the files into the existing `docs/`
    folder.
-   Give an AI coding agent `05_AI_AGENT_PLAYBOOK.md` first, then the
    relevant specification for its task.
-   Ask agents to inspect the current repository before creating or
    replacing files.
-   Treat `07_DECISION_LOG.md` as the architecture authority. Any
    proposed change must be documented there before implementation.
-   Do not start full city production in Phase 0. Phase 0 creates the
    technical foundation and a small verified vertical slice of the
    pipeline.

## Non-goals for Phase 0

No full city, multiplayer, mobile support, full mission campaign,
economy, online accounts, AI dialogue service, or production-scale
traffic simulation. Those are later milestones.

## Important data and licensing note

OpenStreetMap data is available under the Open Database License (ODbL)
and requires attribution; derivative database obligations may apply.
Third-party 3D models, textures, sounds, fonts and animations must each
be checked against their individual licences. Maintain an asset manifest
and attribution record from day one.
