/**
 * Tests for TransferDialog (Fase 1 / D-078 / D-084 + Fase 4 email/alias).
 *
 * Comportamientos críticos:
 * - Modo detalle (`vehicle` fijo): sin selector, envía el vehicle.id.
 * - Modo panel (`vehicles`): selector de vehículos propios (default = primero).
 * - Destinatario libre: email O alias (`parseTransferRecipient`).
 * - Validación zod: email/alias inválido → error y NO llama a la API.
 * - Toggle email ↔ QR siempre visible (Fase 4: ambos modos alcanzables).
 * - Errores normalizados (nunca mensaje crudo del backend):
 *   400 "self", 400 "pending" (RF-6 → link al panel), 403/404/genérico.
 * - Éxito: cierra el diálogo e invalida ["transfers"] y ["vehicle"].
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransferDialog } from "@/components/transfer/transfer-dialog";

const mockTransferVehicle = vi.fn();
const mockPreviewTransferRecipient = vi.fn();

vi.mock("@/lib/api", () => ({
  vehicleApi: {
    transferVehicle: (...args: unknown[]) => mockTransferVehicle(...args),
    previewTransferRecipient: (...args: unknown[]) =>
      mockPreviewTransferRecipient(...args),
  },
}));

// Sesión del usuario actual (self-check client-side email + alias).
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "u-me", email: "yo@autentia.com", alias: "yoalias" },
    status: "authenticated",
  }),
}));

// El Link real (next/link) necesita router context; en el diálogo hay un link
// al panel (caso pending) → mock funcional.
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

const VEHICLE = { id: "v1", licensePlate: "ABC123" };

/** Preview read-only del backend (nunca incluye el email del destinatario). */
const PREVIEW = {
  recipient: {
    id: "u-ana",
    firstName: "Ana",
    lastName: "Gómez",
    alias: null as string | null,
  },
  vehicle: {
    id: "v1",
    name: "Honda Civic",
    licensePlate: "ABC123",
    manufactureYear: 2020,
    modelYear: 2021,
    color: "Rojo",
  },
};

const RECIPIENT_LABEL = "Email o alias del nuevo titular";

function makeVehicle(overrides: Record<string, unknown> = {}) {
  return {
    id: "v1",
    licensePlate: "ABC123",
    manufactureYear: 2020,
    modelYear: 2021,
    color: "Rojo",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ownerships: [],
    ...overrides,
  };
}

function renderDialog({
  open = true,
  onOpenChange = vi.fn(),
  vehicle,
  vehicles,
  onSuccess = vi.fn(),
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  vehicle?: { id: string; licensePlate: string } | null;
  vehicles?: ReturnType<typeof makeVehicle>[];
  onSuccess?: () => void;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <TransferDialog
        open={open}
        onOpenChange={onOpenChange}
        vehicle={vehicle}
        vehicles={vehicles}
        onSuccess={onSuccess}
      />
    </QueryClientProvider>,
  );
  return { ...utils, invalidateSpy, onOpenChange, onSuccess, queryClient };
}

async function goToSummary(recipient = "ana@test.com", notes?: string) {
  await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), recipient);
  if (notes !== undefined) {
    await userEvent.type(screen.getByLabelText("Notas (opcional)"), notes);
  }
  // Alta en dos pasos: formulario → preview del destinatario → resumen.
  await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await screen.findByRole("button", { name: "Confirmar transferencia" });
}

async function submitValidForm(recipient = "ana@test.com", notes?: string) {
  await goToSummary(recipient, notes);
  await userEvent.click(
    screen.getByRole("button", { name: "Confirmar transferencia" }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPreviewTransferRecipient.mockResolvedValue(PREVIEW);
});

describe("TransferDialog", () => {
  it("modo detalle: muestra email/alias + notas y envía el vehicle.id fijo", async () => {
    renderDialog({ vehicle: VEHICLE });

    expect(screen.getByText("Transferir vehículo")).toBeInTheDocument();
    expect(
      screen.getByText("Transferí la titularidad de ABC123 a otro usuario de Autentia."),
    ).toBeInTheDocument();
    // Modo detalle NO tiene selector de vehículo.
    expect(screen.queryByLabelText("Vehículo")).not.toBeInTheDocument();

    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });

    await submitValidForm("ana@test.com", "Entrega de llaves");

    expect(mockPreviewTransferRecipient).toHaveBeenCalledWith("v1", {
      recipient: { type: "email", value: "ana@test.com" },
    });
    await waitFor(() => {
      expect(mockTransferVehicle).toHaveBeenCalledWith("v1", {
        recipient: { type: "email", value: "ana@test.com" },
        notes: "Entrega de llaves",
        confirmation: true,
      });
    });
  });

  it("modo panel: selector con vehículos propios y default = primero", async () => {
    const vehicles = [
      makeVehicle({ finance: undefined }),
      makeVehicle({ id: "v2", licensePlate: "XYZ789" }),
    ];
    renderDialog({ vehicles });

    expect(screen.getByLabelText("Vehículo")).toBeInTheDocument();
    const select = screen.getByLabelText("Vehículo") as HTMLSelectElement;
    expect(select.value).toBe("v1");

    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });
    await userEvent.selectOptions(select, "v2");
    await submitValidForm();

    await waitFor(() => {
      expect(mockTransferVehicle).toHaveBeenCalledWith("v2", {
        recipient: { type: "email", value: "ana@test.com" },
        notes: undefined,
        confirmation: true,
      });
    });
  });

  it("alias válido: envía { type: 'alias', value } normalizado (sin @, lowercase)", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });

    await submitValidForm("@Ana.2026");

    expect(mockPreviewTransferRecipient).toHaveBeenCalledWith("v1", {
      recipient: { type: "alias", value: "ana.2026" },
    });
    await waitFor(() => {
      expect(mockTransferVehicle).toHaveBeenCalledWith("v1", {
        recipient: { type: "alias", value: "ana.2026" },
        notes: undefined,
        confirmation: true,
      });
    });
  });

  it("email inválido: error zod y NO llama a la API", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "juan@");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText("Ingresá un email válido."),
    ).toBeInTheDocument();
    expect(mockPreviewTransferRecipient).not.toHaveBeenCalled();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("alias inválido: error zod y NO llama a la API", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "@ab");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "El alias debe tener entre 3 y 30 caracteres y solo puede contener letras, números, puntos, guiones y guiones bajos.",
      ),
    ).toBeInTheDocument();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("destinatario vacío: error de campo requerido y NO llama a la API", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText("Ingresá el email o el @alias del destinatario."),
    ).toBeInTheDocument();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("notas vacías se omiten del payload (undefined)", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.type(screen.getByLabelText("Notas (opcional)"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar transferencia" }),
    );

    await waitFor(() => {
      expect(mockTransferVehicle).toHaveBeenCalledWith("v1", {
        recipient: { type: "email", value: "ana@test.com" },
        notes: undefined,
        confirmation: true,
      });
    });
  });

  // ── Confirmación en dos pasos: resumen antes del POST ────────────────────

  it("paso de resumen: muestra vehículo y destinatario del preview; NO hace POST hasta confirmar", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.type(
      screen.getByLabelText("Notas (opcional)"),
      "Entrega de llaves",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText("Revisá los datos antes de enviar la solicitud."),
    ).toBeInTheDocument();
    // Vehículo y destinatario salen del preview, no del input tipeado.
    expect(screen.getByText("Honda Civic")).toBeInTheDocument();
    expect(
      screen.getByText("ABC123 · 2020 · 2021 · Rojo"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ana Gómez")).toBeInTheDocument();
    expect(screen.getByText("Entrega de llaves")).toBeInTheDocument();
    expect(
      screen.getByText(/cuando acepte la solicitud/i),
    ).toBeInTheDocument();
    // El formulario ya no está visible y todavía no se envió nada.
    expect(screen.queryByLabelText(RECIPIENT_LABEL)).not.toBeInTheDocument();
    expect(mockPreviewTransferRecipient).toHaveBeenCalledWith("v1", {
      recipient: { type: "email", value: "ana@test.com" },
    });
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("resumen sin notas: muestra 'Sin notas'", async () => {
    renderDialog({ vehicle: VEHICLE });

    await goToSummary();

    expect(await screen.findByText("Sin notas")).toBeInTheDocument();
  });

  it("resumen con alias: muestra nombre/apellido y el alias del preview con @", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockPreviewTransferRecipient.mockResolvedValue({
      ...PREVIEW,
      recipient: { ...PREVIEW.recipient, alias: "ana.2026" },
    });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "@Ana.2026");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Ana Gómez (@ana.2026)")).toBeInTheDocument();
  });

  it("Volver desde el resumen regresa al formulario con los datos intactos", async () => {
    renderDialog({ vehicle: VEHICLE });

    await goToSummary();
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));

    expect(
      (screen.getByLabelText(RECIPIENT_LABEL) as HTMLInputElement).value,
    ).toBe("ana@test.com");
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  // ── Preview del destinatario (nombre/apellido) antes del resumen ─────────

  it("preview exitoso: muestra nombre y apellido aunque se tipee el email", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Ana Gómez")).toBeInTheDocument();
    // El resumen nunca expone el email del destinatario.
    expect(screen.queryByText("ana@test.com")).not.toBeInTheDocument();
  });

  it("error del preview: mensaje normalizado, NO envía el POST y vuelve al formulario intacto", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockPreviewTransferRecipient.mockRejectedValue({
      status: 400,
      errors: { code: "TRANSFER_RECIPIENT_NOT_FOUND" },
    });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "nadie@test.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "No se pudo enviar la solicitud. Verificá que el destinatario tenga una cuenta e intentá nuevamente.",
      ),
    ).toBeInTheDocument();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
    expect(
      (screen.getByLabelText(RECIPIENT_LABEL) as HTMLInputElement).value,
    ).toBe("nadie@test.com");
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
  });

  it("403 del preview: mismo mapeo que el alta (ya no sos titular)", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockPreviewTransferRecipient.mockRejectedValue({
      status: 403,
      message: "You do not own this vehicle",
    });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "Ya no sos el titular de este vehículo. La transferencia no se pudo realizar.",
      ),
    ).toBeInTheDocument();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("loading del preview: 'Continuar' se deshabilita mientras verifica", async () => {
    renderDialog({ vehicle: VEHICLE });
    let resolvePreview!: (value: unknown) => void;
    mockPreviewTransferRecipient.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePreview = resolve;
        }),
    );

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    await waitFor(() => {
      expect(
        (
          screen.getByRole("button", {
            name: /verificando/i,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
    });
    // Sin cambio de modo mientras hay un preview en vuelo (evita resumen stale).
    expect(screen.getByRole("button", { name: "QR" })).toBeDisabled();

    resolvePreview(PREVIEW);
    expect(
      await screen.findByRole("button", { name: "Confirmar transferencia" }),
    ).toBeInTheDocument();
  });

  it("confirmation: true se envía recién al confirmar el resumen", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "ana@test.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByRole("button", { name: "Confirmar transferencia" });

    expect(mockPreviewTransferRecipient).toHaveBeenCalledTimes(1);
    expect(mockTransferVehicle).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar transferencia" }),
    );

    await waitFor(() => {
      expect(mockTransferVehicle).toHaveBeenCalledWith("v1", {
        recipient: { type: "email", value: "ana@test.com" },
        notes: undefined,
        confirmation: true,
      });
    });
  });

  it("error del POST: vuelve al formulario con los datos intactos y el mensaje normalizado", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockRejectedValue({
      status: 400,
      message: "Cannot transfer vehicle to yourself",
    });

    await submitValidForm();

    expect(
      await screen.findByText(
        "No podés transferir el vehículo a vos mismo. Ingresá el email o alias de otra persona.",
      ),
    ).toBeInTheDocument();
    // De vuelta en el formulario editable, con los datos intactos.
    expect(
      (screen.getByLabelText(RECIPIENT_LABEL) as HTMLInputElement).value,
    ).toBe("ana@test.com");
    expect(
      screen.getByRole("button", { name: "Continuar" }),
    ).toBeInTheDocument();
  });

  it("400 self: mensaje normalizado sin exponer el texto del backend", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockRejectedValue({
      status: 400,
      message: "Cannot transfer vehicle to yourself",
    });

    await submitValidForm();

    expect(
      await screen.findByText(
        "No podés transferir el vehículo a vos mismo. Ingresá el email o alias de otra persona.",
      ),
    ).toBeInTheDocument();
    expect(mockTransferVehicle).toHaveBeenCalledTimes(1);
  });

  it("Ajuste 3a UX: email propio detectado client-side (sin llamar a la API)", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "YO@autentia.com");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "No podés transferir el vehículo a vos mismo. Ingresá el email o alias de otra persona.",
      ),
    ).toBeInTheDocument();
    expect(mockPreviewTransferRecipient).not.toHaveBeenCalled();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
    // El diálogo permanece abierto con los datos intactos.
    expect(
      (screen.getByLabelText(RECIPIENT_LABEL) as HTMLInputElement).value,
    ).toBe("YO@autentia.com");
  });

  it("Fase 4: alias propio detectado client-side (sin llamar a la API)", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.type(screen.getByLabelText(RECIPIENT_LABEL), "@YOALIAS");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "No podés transferir el vehículo a vos mismo. Ingresá el email o alias de otra persona.",
      ),
    ).toBeInTheDocument();
    expect(mockPreviewTransferRecipient).not.toHaveBeenCalled();
    expect(mockTransferVehicle).not.toHaveBeenCalled();
  });

  it("Ajuste 8 UX: helper de email/alias (cuenta en Autentia)", async () => {
    renderDialog({ vehicle: VEHICLE });

    expect(
      screen.getByText(
        "El destinatario debe tener una cuenta en Autentia. Podés identificarlo por su email o por su alias (por ej. @juan).",
      ),
    ).toBeInTheDocument();
  });

  it("400 pending (RF-6): CTA 'Ver solicitud' al panel y NO cierra el diálogo", async () => {
    const { onOpenChange } = renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockRejectedValue({
      status: 400,
      message: "There is already a pending transfer for this vehicle",
    });

    await submitValidForm();

    expect(
      await screen.findByText(/ya existe una solicitud pendiente/i),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Ver solicitud" });
    expect(link).toHaveAttribute("href", "/transferencias#enviadas");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("403 ya-no-owner: mensaje de titular normalizado", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockRejectedValue({
      status: 403,
      message: "You do not own this vehicle",
    });

    await submitValidForm();

    expect(
      await screen.findByText(
        "Ya no sos el titular de este vehículo. La transferencia no se pudo realizar.",
      ),
    ).toBeInTheDocument();
  });

  it("404: vehículo inexistente", async () => {
    renderDialog({ vehicle: VEHICLE });
    mockTransferVehicle.mockRejectedValue({ status: 404, message: "Vehicle" });

    await submitValidForm();

    expect(
      await screen.findByText("El vehículo ya no existe o fue eliminado."),
    ).toBeInTheDocument();
  });

  it("Ajuste 4 UX (§6.7): sin vehículos propios → estado guiado + link a /vehicles/new", async () => {
    const { onOpenChange } = renderDialog({ vehicles: [] });

    expect(
      screen.getByText("No tenés vehículos para transferir"),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", {
      name: "Registrar un vehículo",
    });
    expect(link).toHaveAttribute("href", "/vehicles/new");
    // Sin email ni submit: no hay nada que enviar.
    expect(
      screen.queryByLabelText(RECIPIENT_LABEL),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continuar" }),
    ).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("éxito: cierra, invalida ['transfers'] y ['vehicle'], y llama onSuccess", async () => {
    const { invalidateSpy, onOpenChange, onSuccess } = renderDialog({
      vehicle: VEHICLE,
    });
    mockTransferVehicle.mockResolvedValue({ id: "t1", status: "pending" });

    await submitValidForm();

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["transfers"] }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["vehicle"] }),
    );
  });

  it("deshabilitado mientras envía (isSubmitting)", async () => {
    const { onOpenChange } = renderDialog({ vehicle: VEHICLE });
    let resolveTransfer!: (value: unknown) => void;
    mockTransferVehicle.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveTransfer = resolve;
        }),
    );

    await submitValidForm();

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: /enviando/i }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });

    resolveTransfer({ id: "t1", status: "pending" });
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  // ── Fase 4 (b): toggle email ↔ QR siempre visible ─────────────────────────

  it("toggle visible en modo email (ambos modos alcanzables)", () => {
    renderDialog({ vehicle: VEHICLE });

    expect(
      screen.getByRole("button", { name: "Email o alias" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "QR" })).toBeInTheDocument();
    // Modo inicial = email.
    expect(screen.getByLabelText(RECIPIENT_LABEL)).toBeInTheDocument();
  });

  it("click en QR muestra el panel QR y volver a Email restaura el formulario", async () => {
    renderDialog({ vehicle: VEHICLE });

    await userEvent.click(screen.getByRole("button", { name: "QR" }));

    expect(
      await screen.findByText("Origen de la transferencia"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generar QR" })).toBeInTheDocument();
    expect(screen.queryByLabelText(RECIPIENT_LABEL)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Email o alias" }),
    );

    expect(await screen.findByLabelText(RECIPIENT_LABEL)).toBeInTheDocument();
    expect(
      screen.queryByText("Origen de la transferencia"),
    ).not.toBeInTheDocument();
  });

  it("regresión: en modo panel el selector de vehículo sigue visible con QR", async () => {
    renderDialog({
      vehicles: [makeVehicle(), makeVehicle({ id: "v2", licensePlate: "XYZ789" })],
    });

    await userEvent.click(screen.getByRole("button", { name: "QR" }));

    expect(await screen.findByText("Origen de la transferencia")).toBeInTheDocument();
    expect(screen.getByLabelText("Vehículo")).toBeInTheDocument();
  });
});
