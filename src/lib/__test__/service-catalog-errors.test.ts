/**
 * Mapeo de errores del catálogo de atención (admin).
 * Regla clave: el 409 al borrar un tipo de atención en uso sugiere
 * desactivarlo en lugar de eliminarlo; nunca se muestra texto crudo.
 */
import { describe, it, expect } from "vitest";
import {
  resolveCreateServiceTypeError,
  resolveCreateSpecialtyError,
  resolveDeleteServiceTypeError,
  resolveDeleteSpecialtyError,
  resolveServiceTypesListError,
  resolveSetServiceTypeSpecialtiesError,
  resolveSpecialtiesListError,
  resolveUpdateServiceTypeError,
  resolveUpdateSpecialtyError,
} from "@/lib/service-catalog-errors";

describe("errores de especialidades", () => {
  it("409 al crear/editar → código duplicado", () => {
    expect(resolveCreateSpecialtyError({ status: 409 })).toBe(
      "Ya existe una especialidad con ese código.",
    );
    expect(resolveUpdateSpecialtyError({ status: 409 })).toBe(
      "Ya existe otra especialidad con ese código.",
    );
  });

  it("403 → permisos; 404 al editar → ya no existe", () => {
    expect(resolveCreateSpecialtyError({ status: 403 })).toBe(
      "No tenés permisos para crear especialidades.",
    );
    expect(resolveUpdateSpecialtyError({ status: 404 })).toBe(
      "La especialidad ya no existe o fue eliminada.",
    );
    expect(resolveDeleteSpecialtyError({ status: 404 })).toBe(
      "La especialidad ya no existe o fue eliminada.",
    );
  });

  it("listado y fallback genérico", () => {
    expect(resolveSpecialtiesListError()).toBe(
      "No se pudieron cargar las especialidades. Intentá nuevamente.",
    );
    expect(resolveDeleteSpecialtyError(new Error("boom"))).toBe(
      "No se pudo eliminar la especialidad. Intentá nuevamente.",
    );
  });
});

describe("errores de tipos de atención", () => {
  it("409 al eliminar → en uso, sugiere desactivar", () => {
    expect(resolveDeleteServiceTypeError({ status: 409 })).toBe(
      "El tipo de atención está en uso por atenciones registradas. Desactivalo en lugar de eliminarlo.",
    );
  });

  it("409 al crear/editar → código duplicado", () => {
    expect(resolveCreateServiceTypeError({ code: "CONFLICT" })).toBe(
      "Ya existe un tipo de atención con ese código.",
    );
    expect(resolveUpdateServiceTypeError({ status: 409 })).toBe(
      "Ya existe otro tipo de atención con ese código.",
    );
  });

  it("500 → error interno; listado y fallback genéricos", () => {
    expect(resolveUpdateServiceTypeError({ status: 500 })).toBe(
      "Error interno del servidor. Intentá más tarde.",
    );
    expect(resolveServiceTypesListError()).toBe(
      "No se pudieron cargar los tipos de atención. Intentá nuevamente.",
    );
    expect(resolveCreateServiceTypeError(new Error("boom"))).toBe(
      "No se pudo crear el tipo de atención. Intentá nuevamente.",
    );
  });

  it("404 al vincular → tipo o especialidad inexistente", () => {
    expect(resolveSetServiceTypeSpecialtiesError({ status: 404 })).toContain(
      "ya no existe",
    );
  });
});
