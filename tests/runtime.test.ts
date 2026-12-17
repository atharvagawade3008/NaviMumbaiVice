import { describe, expect, it } from "vitest";
import { NaviMumbaiRuntime } from "../src/game/bootstrap/NaviMumbaiRuntime.ts";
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

    input.setKeyState("KeyW", false);
    input.setKeyState("KeyS", true);
    input.setKeyState("KeyA", false);
    input.setKeyState("KeyD", true);
    input.setKeyState("Space", false);

    const snap2 = input.sample();
    expect(snap2.throttle).toBe(0);
    expect(snap2.brake).toBe(1);
    expect(snap2.steer).toBe(-1);
    expect(snap2.handbrake).toBe(false);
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

  it("clears held keys on window blur and detaches cleanly", () => {
    const listeners = new Map<string, EventListener>();
    const fakeTarget = {
      addEventListener: (type: string, fn: EventListener) => {
        listeners.set(type, fn);
      },
      removeEventListener: (type: string) => {
        listeners.delete(type);
      },
    } as unknown as Window;

    const input = new InputSystem();
    input.attach(fakeTarget);
    expect(listeners.has("keydown")).toBe(true);
    expect(listeners.has("blur")).toBe(true);

    input.setKeyState("KeyW", true);
    expect(input.sample().throttle).toBe(1);

    // Simulate blur event
    listeners.get("blur")?.(new Event("blur"));
    expect(input.sample().throttle).toBe(0);

    input.detach(fakeTarget);
    expect(listeners.size).toBe(0);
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

    loop.tick(50, {
      onFixedUpdate: (dt) => {
        expect(dt).toBeCloseTo(FIXED_STEP_SECONDS, 6);
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(3);

    fixedCount = 0;
    loop.tick(5050, {
      onFixedUpdate: () => {
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(MAX_CATCHUP_STEPS);
  });

  it("resets clock cleanly across pause/resume without catch-up burst", () => {
    const loop = new FixedStepLoop();
    let fixedCount = 0;

    loop.tick(0, { onFixedUpdate: () => {}, onRender: () => {} });
    loop.tick(16.67, {
      onFixedUpdate: () => {
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(1);

    // Simulate 10 seconds paused, then resetClock() on resume
    loop.resetClock();
    fixedCount = 0;
    loop.tick(10000, {
      onFixedUpdate: () => {
        fixedCount++;
      },
      onRender: () => {},
    });
    expect(fixedCount).toBe(0);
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

describe("NaviMumbaiRuntime disposal safety", () => {
  it("handles repeated dispose() calls safely without throwing", async () => {
    const runtime = new NaviMumbaiRuntime();
    await expect(runtime.dispose()).resolves.toBeUndefined();
    await expect(runtime.dispose()).resolves.toBeUndefined();

    const telemetry = runtime.getTelemetry();
    expect(telemetry.loadedAssetBytes).toBe(0);
    expect(telemetry.drawCalls).toBe(0);
  });
});
