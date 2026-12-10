"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useInviteWorkshopMember } from "@/hooks/workshop/use-workshop-role-mutations";
import { resolveInviteMemberError } from "@/lib/workshop-role-errors";
import type { WorkshopInvitationCreated, WorkshopRole } from "@/types/workshop";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workshopId: string;
  roles: WorkshopRole[];
  onInvited?: (message: string) => void;
}

export function WorkshopInviteMemberDialog({
  open,
  onOpenChange,
  workshopId,
  roles,
  onInvited,
}: Props) {
  const mutation = useInviteWorkshopMember(workshopId);
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [created, setCreated] = useState<WorkshopInvitationCreated | null>(null);
  const [copied, setCopied] = useState(false);

  const inviteLink =
    created?.token && typeof window !== "undefined"
      ? `${window.location.origin}/invitations/${created.token}`
      : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !roleId || mutation.isPending) return;
    mutation.mutate(
      { email: email.trim(), roleId },
      {
        onSuccess: (invitation) => {
          setCreated(invitation);
          onInvited?.(`Invitación enviada a ${invitation.email}.`);
        },
      },
    );
  };

  const close = () => {
    setEmail("");
    setRoleId("");
    setCreated(null);
    setCopied(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogPopup className="max-w-[min(36rem,calc(100vw-2rem))]">
        <DialogTitle>Invitar miembro</DialogTitle>
        <DialogDescription>
          Enviá una invitación por email para sumar a alguien al taller.
        </DialogDescription>

        {created ? (
          <div className="flex flex-col gap-4">
            <Callout variant="success" role="status">
              Invitación creada para <strong>{created.email}</strong>.
            </Callout>
            {inviteLink ? (
              <div className="flex flex-col gap-2 rounded-lg border p-3">
                <p className="text-sm font-medium">Link de invitación (se muestra una sola vez)</p>
                <p className="break-all font-mono text-xs text-muted-foreground">{inviteLink}</p>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(inviteLink);
                      setCopied(true);
                    }}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {copied ? "Copiado" : "Copiar link"}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                La invitación quedó registrada. El link no está disponible para volver a mostrarse.
              </p>
            )}
            <div className="flex justify-end">
              <Button type="button" onClick={close}>Listo</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="persona@ejemplo.com"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-role">Rol</Label>
              <select
                id="invite-role"
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                required
              >
                <option value="">Seleccioná un rol</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name} ({role.code})
                  </option>
                ))}
              </select>
            </div>

            {mutation.isError && (
              <Callout variant="destructive" role="alert">
                {resolveInviteMemberError(mutation.error)}
              </Callout>
            )}

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending || !email.trim() || !roleId}>
                {mutation.isPending ? "Enviando…" : "Enviar invitación"}
              </Button>
            </div>
          </form>
        )}
      </DialogPopup>
    </Dialog>
  );
}
