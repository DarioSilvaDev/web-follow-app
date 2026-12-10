"use client";

import { useState } from "react";
import { Info, Mail, UserMinus, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  WorkshopListError,
  WorkshopListSkeleton,
} from "@/components/workshop/workshop-list-states";
import { WorkshopInviteMemberDialog } from "@/components/workshop/workshop-invite-member-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useWorkshopInvitations } from "@/hooks/workshop/use-workshop-invitations";
import { useWorkshopMembers } from "@/hooks/workshop/use-workshop-members";
import { useWorkshopMemberRoles } from "@/hooks/workshop/use-workshop-roles";
import {
  useRemoveWorkshopMember,
  useUpdateWorkshopMemberRole,
} from "@/hooks/workshop/use-workshop-role-mutations";
import { PERMISSIONS } from "@/constants/permissions";
import { canInWorkshop } from "@/lib/admin-access";
import { findSoleActiveOwnerMemberId } from "@/lib/workshop-access";
import { formatDate } from "@/lib/format-date";
import {
  resolveRemoveMemberError,
  resolveUpdateMemberRoleError,
  resolveWorkshopInvitationsError,
  resolveWorkshopMembersError,
} from "@/lib/workshop-role-errors";
import type { SessionUser } from "@/types/auth";
import type { WorkshopMember } from "@/types/workshop";

const MEMBER_STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  pending: "Pendiente",
  inactive: "Inactivo",
  suspended: "Suspendido",
};

const INVITATION_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptada",
  expired: "Vencida",
  revoked: "Revocada",
};

type Membership = SessionUser["workshopMemberships"][number];

function MembershipCard({ membership }: { membership: Membership }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tu membresía</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{membership.workshop.name}</p>
          <p className="text-xs text-muted-foreground">
            Rol: {membership.role.name} ({membership.role.code})
          </p>
        </div>
        <StatusBadge status="active" label="Activa" />
      </CardContent>
    </Card>
  );
}

interface Props {
  workshopId: string;
  isWorkshopAdmin: boolean;
}

function memberFullName(member: WorkshopMember): string {
  const name = [member.user?.firstName, member.user?.lastName].filter(Boolean).join(" ");
  return name || "Miembro del taller";
}

function MemberStatus({ status }: { status: string }) {
  if (status === "active" || status === "pending" || status === "inactive") {
    return <StatusBadge status={status} />;
  }
  return <Badge variant="secondary">{MEMBER_STATUS_LABELS[status] ?? "Estado desconocido"}</Badge>;
}

function InvitationStatus({ status }: { status: string }) {
  const label = INVITATION_STATUS_LABELS[status] ?? "Estado desconocido";
  if (status === "pending") return <StatusBadge status="pending" label={label} />;
  if (status === "accepted") return <Badge variant="success">{label}</Badge>;
  if (status === "revoked") return <Badge variant="destructive">{label}</Badge>;
  return <Badge variant="secondary">{label}</Badge>;
}

export function WorkshopTeamSection({ workshopId, isWorkshopAdmin }: Props) {
  const { user } = useAuth();
  const membersQuery = useWorkshopMembers(workshopId, isWorkshopAdmin);
  const invitationsQuery = useWorkshopInvitations(workshopId, isWorkshopAdmin);
  const rolesQuery = useWorkshopMemberRoles(workshopId, isWorkshopAdmin);
  const updateRoleMutation = useUpdateWorkshopMemberRole(workshopId);
  const removeMutation = useRemoveWorkshopMember(workshopId);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<WorkshopMember | null>(null);
  const [memberToChangeRole, setMemberToChangeRole] = useState<WorkshopMember | null>(null);
  const [nextRoleId, setNextRoleId] = useState("");

  if (!isWorkshopAdmin) {
    const membership = (user?.workshopMemberships ?? []).find((item) => item.workshopId === workshopId);
    return (
      <div className="flex flex-col gap-5">
        <Callout variant="info" icon={Info}>
          <p className="font-medium">Solo los administradores del taller pueden ver el equipo.</p>
          <p className="mt-1 font-normal">Si necesitás ver o invitar a alguien, pedile al dueño del taller que lo haga.</p>
        </Callout>
        {membership && <MembershipCard membership={membership} />}
      </div>
    );
  }

  const canInvite = canInWorkshop(user, workshopId, PERMISSIONS.memberInvite);
  const canChangeRole = canInWorkshop(user, workshopId, PERMISSIONS.memberRoleUpdate);
  const canRemove = canInWorkshop(user, workshopId, PERMISSIONS.memberRemove);
  const members = membersQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];
  const roles = [...(rolesQuery.data ?? [])].sort((a, b) => b.priority - a.priority);
  // Único owner activo: no ofrecer quitarlo (el backend lo rechaza para no
  // dejar el taller sin dueño). Gate de UX: el backend vuelve a verificar.
  const soleActiveOwnerMemberId = findSoleActiveOwnerMemberId(members, roles);

  return (
    <div className="flex flex-col gap-5">
      {banner && <Callout variant="success" role="status">{banner}</Callout>}
      {actionError && <Callout variant="destructive" role="alert">{actionError}</Callout>}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Miembros</CardTitle>
            {membersQuery.data !== undefined && (
              <Badge variant="secondary" aria-label={`${members.length} miembros`}>{members.length}</Badge>
            )}
          </CardHeader>
          <CardContent>
            {membersQuery.isLoading && <WorkshopListSkeleton label="Cargando miembros…" />}
            {membersQuery.isError && (
              <WorkshopListError
                message={resolveWorkshopMembersError(membersQuery.error)}
                onRetry={() => membersQuery.refetch()}
              />
            )}
            {membersQuery.isSuccess && members.length === 0 && (
              <EmptyState compact icon={Users} title="Todavía no hay miembros" description="Cuando alguien se sume al taller, va a aparecer acá con su rol." />
            )}
            {membersQuery.isSuccess && members.length > 0 && (
              <ul aria-label="Miembros del taller" className="flex flex-col gap-2">
                {members.map((member) => {
                  const fullName = memberFullName(member);
                  const isSoleActiveOwner = member.id === soleActiveOwnerMemberId;
                  return (
                    <li key={member.id} aria-label={`Miembro: ${fullName}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{fullName}</p>
                        {member.user?.email && <p className="truncate text-xs text-muted-foreground">{member.user.email}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {member.role && <Badge variant="outline">{member.role.name}</Badge>}
                        <MemberStatus status={member.status} />
                        {canChangeRole && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11"
                            onClick={() => {
                              setBanner(null); setActionError(null); updateRoleMutation.reset();
                              setMemberToChangeRole(member);
                              setNextRoleId(member.roleId);
                            }}
                          >
                            Cambiar rol
                          </Button>
                        )}
                        {canRemove && !isSoleActiveOwner && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11 text-destructive hover:text-destructive"
                            onClick={() => { setBanner(null); setActionError(null); setMemberToRemove(member); }}
                            aria-label={`Quitar a ${fullName}`}
                          >
                            <UserMinus className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base">Invitaciones</CardTitle>
              {invitationsQuery.data !== undefined && (
                <Badge variant="secondary" aria-label={`${invitations.length} invitaciones`}>{invitations.length}</Badge>
              )}
            </div>
            {canInvite && (
              <Button type="button" size="sm" onClick={() => { setBanner(null); setActionError(null); setInviteOpen(true); }}>
                <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Invitar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {invitationsQuery.isLoading && <WorkshopListSkeleton label="Cargando invitaciones…" />}
            {invitationsQuery.isError && (
              <WorkshopListError
                message={resolveWorkshopInvitationsError(invitationsQuery.error)}
                onRetry={() => invitationsQuery.refetch()}
              />
            )}
            {invitationsQuery.isSuccess && invitations.length === 0 && (
              <EmptyState compact icon={Mail} title="No hay invitaciones" description="Las invitaciones que envíes van a aparecer acá hasta que se acepten o venzan." />
            )}
            {invitationsQuery.isSuccess && invitations.length > 0 && (
              <ul aria-label="Invitaciones del taller" className="flex flex-col gap-2">
                {invitations.map((invitation) => (
                  <li key={invitation.id} aria-label={`Invitación: ${invitation.email}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{invitation.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {invitation.role ? `${invitation.role.name} · ` : ""}Vence: {formatDate(invitation.expiresAt)}
                      </p>
                    </div>
                    <InvitationStatus status={invitation.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <WorkshopInviteMemberDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        workshopId={workshopId}
        roles={roles}
        onInvited={(message) => setBanner(message)}
      />

      <ConfirmDialog
        open={memberToRemove !== null}
        onOpenChange={(open) => { if (!open) setMemberToRemove(null); }}
        title="Quitar miembro"
        description={memberToRemove ? `¿Seguro que querés quitar a ${memberFullName(memberToRemove)} del taller?` : undefined}
        confirmLabel="Quitar"
        variant="destructive"
        isPending={removeMutation.isPending}
        onConfirm={() => {
          if (!memberToRemove) return;
          removeMutation.mutate(memberToRemove.id, {
            onSuccess: () => { setBanner(`${memberFullName(memberToRemove)} ya no es miembro del taller.`); setMemberToRemove(null); },
            onError: (error) => { setActionError(resolveRemoveMemberError(error)); setMemberToRemove(null); },
          });
        }}
      />

      <Dialog open={memberToChangeRole !== null} onOpenChange={(open) => { if (!open) setMemberToChangeRole(null); }}>
        <DialogPopup className="max-w-[min(32rem,calc(100vw-2rem))]">
          <DialogTitle>Cambiar rol</DialogTitle>
          <DialogDescription>
            {memberToChangeRole ? `Elegí el nuevo rol para ${memberFullName(memberToChangeRole)}.` : ""}
          </DialogDescription>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="member-role" className="text-sm font-medium">Rol</label>
              <select
                id="member-role"
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={nextRoleId}
                onChange={(e) => setNextRoleId(e.target.value)}
              >
                <option value="">Seleccioná un rol</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>{role.name} ({role.code})</option>
                ))}
              </select>
            </div>
            {updateRoleMutation.isError && (
              <Callout variant="destructive" role="alert">{resolveUpdateMemberRoleError(updateRoleMutation.error)}</Callout>
            )}
            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setMemberToChangeRole(null)} disabled={updateRoleMutation.isPending}>Cancelar</Button>
              <Button
                type="button"
                disabled={!nextRoleId || updateRoleMutation.isPending}
                onClick={() => {
                  if (!memberToChangeRole || !nextRoleId) return;
                  updateRoleMutation.mutate(
                    { memberId: memberToChangeRole.id, roleId: nextRoleId },
                    {
                      onSuccess: () => { setBanner(`Rol actualizado para ${memberFullName(memberToChangeRole)}.`); setMemberToChangeRole(null); },
                    },
                  );
                }}
              >
                {updateRoleMutation.isPending ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </div>
        </DialogPopup>
      </Dialog>
    </div>
  );
}
