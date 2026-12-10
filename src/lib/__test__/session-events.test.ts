import { describe, expect, it, vi } from "vitest";
import { emitForbidden, subscribeForbidden } from "@/lib/session-events";

describe("session-events", () => {
  it("entrega el evento a los suscriptores y deja de hacerlo tras unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeForbidden(listener);

    emitForbidden("care-episodes");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toMatchObject({ path: "care-episodes" });

    unsubscribe();
    emitForbidden("care-episodes");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("un listener que lanza no bloquea a los demás", () => {
    const bad = vi.fn(() => {
      throw new Error("boom");
    });
    const good = vi.fn();
    const offBad = subscribeForbidden(bad);
    const offGood = subscribeForbidden(good);

    expect(() => emitForbidden("vehicles")).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);

    offBad();
    offGood();
  });
});
