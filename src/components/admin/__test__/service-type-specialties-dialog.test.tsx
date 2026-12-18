/**
 * ServiceTypeSpecialtiesDialog — vinculación de especialidades a un tipo de
 * atención (PUT reemplaza el set completo).
 *
 * Comportamientos críticos:
 * - Precarga las especialidades ya vinculadas.
 * - Toggle + submit entrega el set completo elegido ([] desvincula todo).
 * - La búsqueda filtra por nombre o código.
 * - Catálogo vacío: copy accionable, sin lista.
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServiceTypeSpecialtiesDialog } from "@/components/admin/service-type-specialties-dialog";
import type { AdminServiceTypeItem, AdminSpecialtyItem } from "@/types/admin";

const SPECIALTIES: AdminSpecialtyItem[] = [
  { id: "s1", code: "mecanica", name: "Mecánica general", description: null },
  { id: "s2", code: "electricidad", name: "Electricidad", description: null },
  { id: "s3", code: "chapa", name: "Chapa y pintura", description: null },
];

const SERVICE_TYPE: AdminServiceTypeItem = {
  id: "st1",
  code: "service",
  name: "Service oficial",
  description: null,
  isActive: true,
  usageCount: 0,
  specialties: [{ id: "s1", code: "mecanica", name: "Mecánica general" }],
};

function renderDialog(props: {
  serviceType?: AdminServiceTypeItem | null;
  specialties?: AdminSpecialtyItem[];
  onSubmit?: (ids: string[]) => void;
} = {}) {
  return render(
    <ServiceTypeSpecialtiesDialog
      open
      onOpenChange={vi.fn()}
      serviceType={
        props.serviceType === undefined ? SERVICE_TYPE : props.serviceType
      }
      specialties={props.specialties ?? SPECIALTIES}
      onSubmit={props.onSubmit ?? vi.fn()}
    />,
  );
}

describe("ServiceTypeSpecialtiesDialog", () => {
  it("precarga las especialidades vinculadas", () => {
    renderDialog();

    expect(
      screen.getByRole("checkbox", { name: /Mecánica general/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Electricidad/ }),
    ).not.toBeChecked();
    expect(screen.getByText("1 especialidad seleccionada de 3")).toBeInTheDocument();
  });

  it("entrega el set completo elegido al guardar", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderDialog({ onSubmit });

    await user.click(screen.getByRole("checkbox", { name: /Electricidad/ }));
    await user.click(
      screen.getByRole("checkbox", { name: /Mecánica general/ }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar vínculos" }));

    expect(onSubmit).toHaveBeenCalledWith(["s2"]);
  });

  it("permite desvincular todo con el set vacío", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderDialog({ onSubmit });

    await user.click(screen.getByRole("button", { name: "Limpiar selección" }));
    await user.click(screen.getByRole("button", { name: "Guardar vínculos" }));

    expect(onSubmit).toHaveBeenCalledWith([]);
  });

  it("filtra por nombre o código", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(
      screen.getByLabelText("Buscar especialidades"),
      "chapa",
    );

    expect(
      screen.getByRole("checkbox", { name: /Chapa y pintura/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /Electricidad/ }),
    ).not.toBeInTheDocument();
  });

  it("catálogo vacío: copy accionable sin lista", () => {
    renderDialog({ specialties: [] });

    expect(
      screen.getByText(/No hay especialidades cargadas/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
