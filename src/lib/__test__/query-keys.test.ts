/**
 * Contrato de `src/lib/query-keys.ts`: el shape EXACTO de cada factory.
 *
 * Es la garantía de que centralizar claves no cambió ningún prefijo: las
 * invalidaciones por prefijo (p. ej. `["care-episode"]`, `["vehicle"]`,
 * `["admin-users"]`) dependen de que los segmentos sean idénticos a los
 * literales que había dispersos en la app.
 */
import { describe, it, expect, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  adminDealershipKeys,
  adminEntityKeys,
  adminEntitySearchKey,
  adminUserKeys,
  adminWorkshopKeys,
  careEpisodeKeys,
  dealershipKeys,
  dealershipRoleKeys,
  invalidateVehicleViews,
  permissionKeys,
  profileKeys,
  transferKeys,
  vehicleCatalogKeys,
  vehicleClaimKeys,
  vehicleKeys,
  workshopAssignablePermissionKeys,
  workshopInvitationKeys,
  workshopKeys,
  workshopMemberKeys,
  workshopRoleKeys,
} from "@/lib/query-keys";

describe("vehicleKeys", () => {
  it("mantiene el namespace jerárquico y las sub-claves del detalle", () => {
    expect(vehicleKeys.all).toEqual(["vehicles"]);
    expect(vehicleKeys.list({ page: 2, limit: 20, q: "abc" })).toEqual([
      "vehicles",
      "list",
      2,
      20,
      "abc",
    ]);
    // q ausente ⇒ "" (misma entrada que búsqueda vacía).
    expect(vehicleKeys.list({ page: 1, limit: 20 })).toEqual([
      "vehicles",
      "list",
      1,
      20,
      "",
    ]);
    expect(vehicleKeys.dashboard()).toEqual(["vehicles", "dashboard"]);
    expect(vehicleKeys.transfersOwned()).toEqual([
      "vehicles",
      "transfers",
      "owned",
    ]);
    expect(vehicleKeys.dealershipExhibition("d1")).toEqual([
      "vehicles",
      "dealership",
      "d1",
      1,
    ]);
    expect(vehicleKeys.dealershipExhibition("d1", 3)).toEqual([
      "vehicles",
      "dealership",
      "d1",
      3,
    ]);

    expect(vehicleKeys.detailAll()).toEqual(["vehicle"]);
    expect(vehicleKeys.detail("v1")).toEqual(["vehicle", "v1"]);
    expect(vehicleKeys.history("v1")).toEqual(["vehicle", "v1", "history"]);
    expect(vehicleKeys.history("v1", 2)).toEqual([
      "vehicle",
      "v1",
      "history",
      2,
    ]);
    expect(vehicleKeys.photos("v1")).toEqual(["vehicle", "v1", "photos"]);
    expect(vehicleKeys.documents("v1")).toEqual(["vehicle", "v1", "documents"]);
  });

  it("invalidateVehicleViews invalida exactamente el prefijo ['vehicles']", async () => {
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    await invalidateVehicleViews(queryClient);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["vehicles"] });
  });
});

describe("catálogo de vehículos", () => {
  it("expone marcas, modelos por marca y tipos de documento", () => {
    expect(vehicleCatalogKeys.brands()).toEqual(["vehicle-brands"]);
    expect(vehicleCatalogKeys.models("b1")).toEqual(["vehicle-models", "b1"]);
    expect(vehicleCatalogKeys.documentTypes()).toEqual([
      "vehicle-document-types",
    ]);
  });
});

describe("permisos y roles", () => {
  it("permissionKeys conserva listado por módulo y detalle", () => {
    expect(permissionKeys.all).toEqual(["permissions"]);
    expect(permissionKeys.list()).toEqual(["permissions", "list", ""]);
    expect(permissionKeys.list("vehicles")).toEqual([
      "permissions",
      "list",
      "vehicles",
    ]);
    expect(permissionKeys.detail("p1")).toEqual([
      "permissions",
      "detail",
      "p1",
    ]);
  });

  it("workshopRoleKeys separa admin de member bajo el mismo prefijo raíz", () => {
    expect(workshopRoleKeys("w1", "admin").all).toEqual([
      "workshop-roles",
      "w1",
    ]);
    expect(workshopRoleKeys("w1", "admin").list()).toEqual([
      "workshop-roles",
      "w1",
      "admin",
      "list",
    ]);
    expect(workshopRoleKeys("w1", "member").detail("r1")).toEqual([
      "workshop-roles",
      "w1",
      "member",
      "detail",
      "r1",
    ]);
  });

  it("dealershipRoleKeys mantiene su namespace", () => {
    expect(dealershipRoleKeys("d1").all).toEqual(["dealership-roles", "d1"]);
    expect(dealershipRoleKeys("d1").list()).toEqual([
      "dealership-roles",
      "d1",
      "list",
    ]);
    expect(dealershipRoleKeys("d1").detail("r1")).toEqual([
      "dealership-roles",
      "d1",
      "detail",
      "r1",
    ]);
  });

  it("keys de miembros, invitaciones y permisos asignables del taller", () => {
    expect(workshopMemberKeys("w1").list()).toEqual([
      "workshop-members",
      "w1",
      "list",
    ]);
    expect(workshopInvitationKeys("w1").list()).toEqual([
      "workshop-invitations",
      "w1",
      "list",
    ]);
    expect(workshopAssignablePermissionKeys("w1").list()).toEqual([
      "workshop-assignable-permissions",
      "w1",
      "list",
    ]);
  });
});

describe("talleres y concesionarias", () => {
  it("workshopKeys conserva detalle y secciones por taller", () => {
    expect(workshopKeys.detail("w1")).toEqual(["workshop", "w1"]);
    expect(workshopKeys.detail(null)).toEqual(["workshop", null]);
    expect(workshopKeys.mine()).toEqual(["workshops-mine"]);
    expect(workshopKeys.search("abc")).toEqual(["workshops-search", "abc"]);
    expect(workshopKeys.catalogSuggestions()).toEqual([
      "workshops-catalog",
      "suggestions",
    ]);
    expect(workshopKeys.catalogSheet("abc")).toEqual([
      "workshops-catalog",
      "sheet",
      "abc",
    ]);
    expect(workshopKeys.overviewEpisodes("w1")).toEqual([
      "workshop-overview-episodes",
      "w1",
    ]);
    expect(workshopKeys.overviewVerifications("w1")).toEqual([
      "workshop-overview-verifications",
      "w1",
    ]);
    expect(workshopKeys.specialties("w1")).toEqual([
      "workshop-specialties",
      "w1",
    ]);
    expect(workshopKeys.specialtyCatalog()).toEqual(["specialty-catalog"]);
  });

  it("dealershipKeys conserva detalle, listado y miembros", () => {
    expect(dealershipKeys.detail("d1")).toEqual(["dealership", "d1"]);
    expect(dealershipKeys.mine()).toEqual(["dealerships-mine"]);
    expect(dealershipKeys.members("d1")).toEqual(["dealership-members", "d1"]);
  });
});

describe("careEpisodeKeys", () => {
  it("distingue query completa, prefijo por taller y prefijos de invalidación", () => {
    // Query completa del listado (taller null = contexto PERSONAL).
    expect(careEpisodeKeys.list(null, 1, "")).toEqual([
      "care-episode-list",
      null,
      1,
      "",
    ]);
    expect(careEpisodeKeys.list("w1", 2, "abc")).toEqual([
      "care-episode-list",
      "w1",
      2,
      "abc",
    ]);
    // Prefijo por taller.
    expect(careEpisodeKeys.listForWorkshop("w1")).toEqual([
      "care-episode-list",
      "w1",
    ]);
    expect(careEpisodeKeys.listAll()).toEqual(["care-episode-list"]);
    expect(careEpisodeKeys.verificationsAll()).toEqual([
      "care-episode-verifications",
    ]);
    expect(careEpisodeKeys.verifications("w1")).toEqual([
      "care-episode-verifications",
      "w1",
    ]);
    expect(careEpisodeKeys.serviceTypesAll()).toEqual([
      "care-episode-service-types",
    ]);
    expect(careEpisodeKeys.serviceTypes("w1")).toEqual([
      "care-episode-service-types",
      "w1",
    ]);
  });
});

describe("reclamos, transferencias y perfil", () => {
  it("vehicleClaimKeys mantiene listado/detalle y prefijo", () => {
    expect(vehicleClaimKeys.all).toEqual(["vehicle-claims"]);
    expect(vehicleClaimKeys.list("w1")).toEqual([
      "vehicle-claims",
      "list",
      "w1",
    ]);
    expect(vehicleClaimKeys.list(null)).toEqual([
      "vehicle-claims",
      "list",
      null,
    ]);
    expect(vehicleClaimKeys.detail("c1")).toEqual([
      "vehicle-claims",
      "detail",
      "c1",
    ]);
  });

  it("transferKeys y profileKeys", () => {
    expect(transferKeys.all).toEqual(["transfers"]);
    expect(transferKeys.incoming()).toEqual(["transfers", "incoming", 1]);
    expect(transferKeys.incoming(2)).toEqual(["transfers", "incoming", 2]);
    expect(transferKeys.outgoing()).toEqual(["transfers", "outgoing", 1]);
    expect(profileKeys.alias()).toEqual(["my-alias"]);
  });
});

describe("admin keys", () => {
  it("adminUserKeys incluye TODOS los filtros (q undefined también)", () => {
    expect(adminUserKeys.all).toEqual(["admin-users"]);
    expect(
      adminUserKeys.list(1, "all", "all", "all", undefined),
    ).toEqual(["admin-users", 1, "all", "all", "all", undefined]);
    expect(adminUserKeys.list(2, "active", "r1", "workshop", "abc")).toEqual([
      "admin-users",
      2,
      "active",
      "r1",
      "workshop",
      "abc",
    ]);
    expect(adminUserKeys.detail("u1")).toEqual(["admin-user", "u1"]);
    expect(adminUserKeys.roles()).toEqual(["admin-roles"]);
  });

  it("adminWorkshopKeys y adminDealershipKeys", () => {
    expect(adminWorkshopKeys.all).toEqual(["admin-workshops"]);
    expect(adminWorkshopKeys.list(1, "all")).toEqual([
      "admin-workshops",
      1,
      "all",
    ]);
    expect(adminWorkshopKeys.detail("w1")).toEqual(["admin-workshop", "w1"]);

    expect(adminDealershipKeys.all).toEqual(["admin-dealerships"]);
    expect(adminDealershipKeys.list(1, "all")).toEqual([
      "admin-dealerships",
      1,
      "all",
    ]);
    expect(adminDealershipKeys.detail("d1")).toEqual([
      "admin-dealership",
      "d1",
    ]);
  });

  it("adminEntityKeys y adminEntitySearchKey", () => {
    expect(adminEntityKeys("workshop", "w1").members()).toEqual([
      "admin-entity-members",
      "workshop",
      "w1",
    ]);
    expect(adminEntityKeys("dealership", "d1").roles()).toEqual([
      "admin-entity-roles",
      "dealership",
      "d1",
    ]);
    expect(adminEntitySearchKey("workshop", "abc")).toEqual([
      "admin-entity-search",
      "workshop",
      "abc",
    ]);
  });
});
