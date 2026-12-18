/**
 * Etiquetas en español de los módulos de permisos.
 *
 * Por qué existe: `module` es una clave técnica del backend ("appointment",
 * "care-episode") y la UI se muestra en español. La descripción de cada
 * permiso, en cambio, NO se duplica acá: viene del backend en español y es la
 * fuente de verdad.
 *
 * Fallback: si aparece un módulo nuevo, se muestra su clave técnica.
 */
export const PERMISSION_MODULE_LABELS: Record<string, string> = {
  admin: "Plataforma",
  appointment: "Turnos",
  "care-episode": "Atenciones",
  dealership: "Concesionaria",
  estimate: "Presupuestos",
  history: "Historial",
  member: "Miembros",
  "service-record": "Registros de servicio",
  subscription: "Suscripción",
  vehicle: "Vehículos",
  "vehicle-claim": "Reclamos de vehículo",
  workorder: "Órdenes de trabajo",
  workshop: "Taller",
};

/** Nombre legible de un módulo (fallback: la clave técnica). */
export function permissionModuleLabel(module: string): string {
  return PERMISSION_MODULE_LABELS[module] ?? module;
}
