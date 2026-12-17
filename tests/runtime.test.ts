import { describe, expect, it } from "vitest";
import {
  FIXED_STEP_SECONDS,
  FixedStepLoop,
  MAX_CATCHUP_STEPS,
} from "../src/game/core/FixedStepLoop.ts";
import { InputSystem } from "../src/game/input/InputSystem.ts";

describe("InputSystem", () => {
  it("maps throttle, brake, steer, and handbrake", () => {
    const input = new InputSystem();
    input.setKeyState("KeyW", true);
    input.setKeyState("KeyA", true);
    input.setKeyState("Space", true);

    const snap = input.sample();
    expect(snap.throttle).toBe(1);
    expect(snap.brake).toBe(0);
    expect(snap.steer).toBe(1);
    expect(snap.handbrake).toBe(true);
  });

  it("triggers one-shot actions only on rising edge", () => {
    const input = new InputSystem();
    input.setKeyState("KeyR", true);
    input.setKeyState("KeyC", true);

    const first = input.sample();
    expect(first.resetPressed).toBe(true);
    expect(first.cameraTogglePressed).toBe(true);

    const second = input.sample();
    expect(second.resetPressed).toBe(false);
    expect(second.cameraTogglePressed).toBe(false);

    input.setKeyState("KeyR", false);
    input.sample();
    input.setKeyState("KeyR", true);

    const third = input.sample();
    expect(third.resetPressed).toBe(true);
  });
});

describe("FixedStepLoop", () => {
  it("runs fixed steps matching elapsed time and clamps large deltas", () => {
    const loop = new FixedStepLoop();
    let fixedCount = 0;

    loop.tick(0, {
      onFixedUpdate: () => {
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(0);

    // 50ms -> 3 steps of 16.666ms
    loop.tick(50, {
      onFixedUpdate: (dt) => {
        expect(dt).toBeCloseTo(FIXED_STEP_SECONDS, 6);
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(3);

    // 5000ms tab suspension -> clamped to MAX_CATCHUP_STEPS
    fixedCount = 0;
    loop.tick(5050, {
      onFixedUpdate: () => {
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(MAX_CATCHUP_STEPS);
  });

  it("computes fps and p95 frame time metrics", () => {
    const loop = new FixedStepLoop();
    loop.tick(0, { onFixedUpdate: () => {}, onRender: () => {} });
    for (let i = 1; i <= 20; i++) {
      loop.tick(i * 16, { onFixedUpdate: () => {}, onRender: () => {} });
    }
    const metrics = loop.getMetrics();
    expect(metrics.fps).toBeGreaterThan(55);
    expect(metrics.p95FrameTimeMs).toBeCloseTo(16, 1);
  });
});
