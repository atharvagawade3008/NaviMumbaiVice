import type { InputSnapshot } from "../../shared/types.ts";

const PREVENT_SCROLL_CODES = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);

/**
 * Keyboard & mouse-look input handler with edge-triggered one-shot actions and blur safety.
 */
export class InputSystem {
  private readonly heldKeys = new Set<string>();
  private readonly previousOneShotKeys = new Set<string>();
  private readonly queuedOneShotKeys = new Set<string>();
  private attached = false;
  private isDraggingLook = false;
  private pendingLookX = 0;
  private pendingLookY = 0;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (PREVENT_SCROLL_CODES.has(event.code)) {
      event.preventDefault();
    }
    if (!this.heldKeys.has(event.code)) {
      this.queuedOneShotKeys.add(event.code);
    }
    this.heldKeys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (event.button === 0 || event.button === 2) {
      this.isDraggingLook = true;
    }
  };

  private readonly handleMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (this.isDraggingLook || document.pointerLockElement !== null) {
      this.pendingLookX += event.movementX;
      this.pendingLookY += event.movementY;
    }
  };

  private readonly handleBlur = (): void => {
    this.heldKeys.clear();
    this.previousOneShotKeys.clear();
    this.queuedOneShotKeys.clear();
    this.isDraggingLook = false;
    this.pendingLookX = 0;
    this.pendingLookY = 0;
  };

  attach(target: Window = window): void {
    if (this.attached) {
      return;
    }
    target.addEventListener("keydown", this.handleKeyDown);
    target.addEventListener("keyup", this.handleKeyUp);
    target.addEventListener("mousedown", this.handleMouseDown);
    target.addEventListener("mouseup", this.handleMouseUp);
    target.addEventListener("mousemove", this.handleMouseMove);
    target.addEventListener("blur", this.handleBlur);
    this.attached = true;
  }

  detach(target: Window = window): void {
    if (!this.attached) {
      return;
    }
    target.removeEventListener("keydown", this.handleKeyDown);
    target.removeEventListener("keyup", this.handleKeyUp);
    target.removeEventListener("mousedown", this.handleMouseDown);
    target.removeEventListener("mouseup", this.handleMouseUp);
    target.removeEventListener("mousemove", this.handleMouseMove);
    target.removeEventListener("blur", this.handleBlur);
    this.heldKeys.clear();
    this.previousOneShotKeys.clear();
    this.queuedOneShotKeys.clear();
    this.isDraggingLook = false;
    this.pendingLookX = 0;
    this.pendingLookY = 0;
    this.attached = false;
  }

  /**
   * Programmatic key state injection for unit testing.
   */
  setKeyState(code: string, pressed: boolean): void {
    if (pressed) {
      this.heldKeys.add(code);
    } else {
      this.heldKeys.delete(code);
    }
  }

  sample(): InputSnapshot {
    const throttle = this.isAnyHeld("KeyW", "ArrowUp") ? 1 : 0;
    const brake = this.isAnyHeld("KeyS", "ArrowDown") ? 1 : 0;
    const left = this.isAnyHeld("KeyA", "ArrowLeft") ? 1 : 0;
    const right = this.isAnyHeld("KeyD", "ArrowRight") ? 1 : 0;
    const steer = left - right;
    const handbrake = this.heldKeys.has("Space");

    const resetPressed = this.consumeEdge("KeyR");
    const pausePressed = this.consumeEdge("Escape");
    const cameraTogglePressed = this.consumeEdge("KeyC");

    const lookDeltaX = this.pendingLookX;
    const lookDeltaY = this.pendingLookY;
    this.pendingLookX = 0;
    this.pendingLookY = 0;

    return {
      throttle,
      brake,
      steer,
      handbrake,
      resetPressed,
      pausePressed,
      cameraTogglePressed,
      lookDeltaX,
      lookDeltaY,
    };
  }

  private isAnyHeld(...codes: string[]): boolean {
    return codes.some((code) => this.heldKeys.has(code));
  }

  private consumeEdge(code: string): boolean {
    const queued = this.queuedOneShotKeys.delete(code);
    const isDown = this.heldKeys.has(code);
    const wasDown = this.previousOneShotKeys.has(code);
    if (isDown) {
      this.previousOneShotKeys.add(code);
    } else {
      this.previousOneShotKeys.delete(code);
    }
    return queued || (isDown && !wasDown);
  }
}
