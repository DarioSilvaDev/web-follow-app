/**
 * Tests de `transfer-errors` (Fases 1 y 4): mapeo de los errores del alta de
 * transferencia priorizando los subcódigos estables del backend
 * (`errors.code`) con fallback al texto del mensaje.
 *
 * Regla que protegen: la UI NUNCA muestra el mensaje crudo del backend
 * (anti-enumeración / PII) — solo copy propio en español.
 */
import { describe, it, expect } from "vitest";
import {
  createTransferErrorMessage,
  isPendingTransferError,
  transferErrorSubcode,
  GENERIC_TRANSFER_ERROR_MESSAGE,
  PENDING_TRANSFER_MESSAGE,
  TRANSFER_RECIPIENT_NOT_FOUND_MESSAGE,
  TRANSFER_SELF_MESSAGE,
} from "@/lib/transfer-errors";

describe("transferErrorSubcode", () => {
  it("lee errors.code del error normalizado por toApiError", () => {
    expect(
      transferErrorSubcode({ status: 400, errors: { code: "TRANSFER_SELF" } }),
    ).toBe("TRANSFER_SELF");
  });

  it("ignora errors.code ausente, vacío o no string", () => {
    expect(transferErrorSubcode({ status: 400 })).toBeUndefined();
    expect(transferErrorSubcode({ status: 400, errors: {} })).toBeUndefined();
    expect(
      transferErrorSubcode({ status: 400, errors: { code: "" } }),
    ).toBeUndefined();
    expect(
      transferErrorSubcode({ status: 400, errors: { code: 42 } }),
    ).toBeUndefined();
    expect(transferErrorSubcode(null)).toBeUndefined();
  });
});

describe("isPendingTransferError", () => {
  it("detecta por subcódigo estable TRANSFER_PENDING", () => {
    expect(
      isPendingTransferError({
        status: 400,
        errors: { code: "TRANSFER_PENDING" },
      }),
    ).toBe(true);
  });

  it("fallback: detecta por el texto actual cuando no hay subcódigo", () => {
    expect(
      isPendingTransferError({
        status: 400,
        message: "There is already a pending transfer for this vehicle",
      }),
    ).toBe(true);
  });

  it("no confunde otros 400 (self) ni errores ajenos con pending", () => {
    expect(
      isPendingTransferError({
        status: 400,
        message: "Cannot transfer vehicle to yourself",
        errors: { code: "TRANSFER_SELF" },
      }),
    ).toBe(false);
    expect(isPendingTransferError({ status: 500 })).toBe(false);
  });
});

describe("createTransferErrorMessage", () => {
  it("mapea TRANSFER_PENDING → copy de pendiente (link al panel)", () => {
    expect(
      createTransferErrorMessage({
        status: 400,
        errors: { code: "TRANSFER_PENDING" },
      }),
    ).toBe(PENDING_TRANSFER_MESSAGE);
  });

  it("mapea TRANSFER_SELF → copy de self", () => {
    expect(
      createTransferErrorMessage({
        status: 400,
        errors: { code: "TRANSFER_SELF" },
      }),
    ).toBe(TRANSFER_SELF_MESSAGE);
  });

  it("mapea TRANSFER_RECIPIENT_NOT_FOUND → copy anti-enumeración", () => {
    expect(
      createTransferErrorMessage({
        status: 400,
        errors: { code: "TRANSFER_RECIPIENT_NOT_FOUND" },
      }),
    ).toBe(TRANSFER_RECIPIENT_NOT_FOUND_MESSAGE);
  });

  it("prioriza el subcódigo sobre el texto del backend", () => {
    // Si el mensaje dijera "self" pero el subcódigo es NOT_FOUND, gana el código.
    expect(
      createTransferErrorMessage({
        status: 400,
        message: "Cannot transfer vehicle to yourself",
        errors: { code: "TRANSFER_RECIPIENT_NOT_FOUND" },
      }),
    ).toBe(TRANSFER_RECIPIENT_NOT_FOUND_MESSAGE);
  });

  it("fallback por mensaje: 400 self sin subcódigo", () => {
    expect(
      createTransferErrorMessage({
        status: 400,
        message: "Cannot transfer vehicle to yourself",
      }),
    ).toBe(TRANSFER_SELF_MESSAGE);
  });

  it("fallback por mensaje: 400 genérico → destinatario no encontrado", () => {
    expect(
      createTransferErrorMessage({
        status: 400,
        message: "Unable to transfer the vehicle to the specified recipient",
      }),
    ).toBe(TRANSFER_RECIPIENT_NOT_FOUND_MESSAGE);
  });

  it("nunca devuelve el mensaje crudo del backend", () => {
    const raw = "Unable to transfer the vehicle to the specified recipient";
    const mapped = createTransferErrorMessage({
      status: 400,
      message: raw,
    });
    expect(mapped).not.toBe(raw);
    expect(mapped).toBe(TRANSFER_RECIPIENT_NOT_FOUND_MESSAGE);
  });

  it("403 / 404 conservan su copy y 5xx/desconocido cae al genérico", () => {
    expect(createTransferErrorMessage({ status: 403 })).toContain("titular");
    expect(createTransferErrorMessage({ status: 404 })).toContain("no existe");
    expect(createTransferErrorMessage({ status: 409 })).toBe(
      GENERIC_TRANSFER_ERROR_MESSAGE,
    );
    expect(createTransferErrorMessage({ status: 500 })).toBe(
      GENERIC_TRANSFER_ERROR_MESSAGE,
    );
    expect(createTransferErrorMessage({})).toBe(
      GENERIC_TRANSFER_ERROR_MESSAGE,
    );
  });
});
