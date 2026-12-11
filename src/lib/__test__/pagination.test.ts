import { describe, expect, it } from "vitest";
import { combinedPageMeta, emptyPage, toPage } from "@/lib/pagination";
import type { Paginated } from "@/types/pagination";

const meta = {
  total: 42,
  page: 2,
  limit: 20,
  totalPages: 3,
};

describe("toPage", () => {
  it("deja pasar el envelope nuevo sin tocarlo", () => {
    const page: Paginated<{ id: string }> = {
      data: [{ id: "a" }],
      meta,
    };

    expect(toPage(page)).toBe(page);
  });

  it("normaliza el array plano viejo a una única página", () => {
    expect(toPage([{ id: "a" }, { id: "b" }])).toEqual({
      data: [{ id: "a" }, { id: "b" }],
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
  });

  it("array vacío → totalPages 0 (mismo criterio que el backend)", () => {
    expect(toPage([]).meta).toEqual({
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });
  });

  it("null/undefined → página vacía", () => {
    expect(toPage(null)).toEqual(emptyPage());
    expect(toPage(undefined)).toEqual(emptyPage());
  });

  it("respeta el limit de fallback cuando no hay meta", () => {
    expect(toPage([1, 2, 3], 100).meta.limit).toBe(100);
  });
});

describe("combinedPageMeta", () => {
  it("suma totales y toma el máximo totalPages (historial de 4 fuentes)", () => {
    const pages: Paginated<unknown>[] = [
      { data: [], meta: { total: 10, page: 1, limit: 20, totalPages: 1 } },
      { data: [], meta: { total: 25, page: 1, limit: 20, totalPages: 2 } },
      { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } },
      { data: [], meta: { total: 5, page: 1, limit: 20, totalPages: 1 } },
    ];

    expect(combinedPageMeta(pages)).toEqual({
      total: 40,
      page: 1,
      limit: 20,
      totalPages: 2,
    });
  });

  it("sin fuentes definidas → meta vacía", () => {
    expect(combinedPageMeta([])).toEqual({
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });
  });
});
