import type { Vehicle } from "@/types/vehicle";

/**
 * D-039 / RF-1: only the OWNER can edit. The list/detail endpoints return
 * active ownerships (`endsAt === null`) with `userId` y `type`. We match the
 * ownership to the CURRENT user id (not just any "owner" row) so a future
 * co_owner/company holder does not get the Edit button for the real owner's row.
 */
export function isVehicleOwner(
  vehicle: Pick<Vehicle, "ownerships">,
  userId: string | undefined,
): boolean {
  if (!userId) return false;
  return (
    vehicle.ownerships?.some(
      (o) => o.userId === userId && o.type === "owner" && !o.endsAt,
    ) ?? false
  );
}
