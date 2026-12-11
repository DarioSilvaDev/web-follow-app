/**
 * Editor del rol de taller — D-8.
 *
 * - Rol isSystem: se renderiza el editor con identidad de solo lectura, se
 *   muestra el copy preciso y el PATCH recibe SOLO `permissionCodes`.
 * - Rol custom: sin cambios de comportamiento (PATCH parcial completo).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminWorkshopRoleEditPage from "../page";

const state = vi.hoisted(() => ({
  roles: [] as Array<Record<string, unknown>>,
  formProps: null as Record<string, unknown> | null,
  updateMutate: null as unknown,
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "w1", roleId: state.roles[0]?.id }),
  useRouter: () => ({ replace: vi.fn() }),
}));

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

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "root-1", roles: [{ type: "super_admin", permissions: ["*"] }] },
    status: "authenticated",
  }),
}));

vi.mock("@/hooks/admin", () => {
  const mutate = vi.fn();
  state.updateMutate = mutate;
  return {
    useWorkshopRoles: () => ({
      data: state.roles,
      isLoading: false,
      isError: false,
    }),
    usePermissions: () => ({ data: [], isLoading: false }),
    useUpdateWorkshopRole: () => ({
      mutate,
      isSuccess: false,
      isError: false,
      error: null,
    }),
  };
});

vi.mock("@/components/admin", () => ({
  AdminBackLink: () => <div data-testid="back-link" />,
  EntityNotFoundState: () => <div>No encontrado</div>,
  RoleFormDialog: (props: Record<string, unknown>) => {
    state.formProps = props;
    return (
      <button
        type="button"
        onClick={() =>
          (props.onSubmit as (data: Record<string, unknown>) => void)({
            code: "owner",
            name: "Dueño modificado",
            description: "Modificado",
            priority: 100,
            permissionCodes: ["member.invite", "member.list"],
          })
        }
      >
        Guardar simulado
      </button>
    );
  },
}));

const systemRole = {
  id: "r-owner",
  code: "owner",
  name: "Dueño",
  description: null,
  priority: 100,
  permissionCodes: ["member.invite", "member.list"],
  isSystem: true,
};

const customRole = {
  id: "r-custom",
  code: "supervisor",
  name: "Supervisor",
  description: null,
  priority: 50,
  permissionCodes: ["vehicles.read"],
};

const mutateSpy = () => state.updateMutate as ReturnType<typeof vi.fn>;

beforeEach(() => {
  state.formProps = null;
  state.roles = [systemRole];
  mutateSpy().mockClear();
});

describe("AdminWorkshopRoleEditPage — D-8", () => {
  it("isSystem: editor con identidad de solo lectura y copy preciso", async () => {
    render(<AdminWorkshopRoleEditPage />);

    await waitFor(() =>
      expect(state.formProps).not.toBeNull(),
    );
    expect(state.formProps?.identityReadOnly).toBe(true);
    expect(
      screen.getByText(
        "Rol del sistema: podés cambiar sus permisos. Su identidad no se puede modificar.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Los permisos de recuperación del Owner no se pueden quitar.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no se puede editar/i)).not.toBeInTheDocument();
  });

  it("isSystem: el PATCH recibe únicamente permissionCodes", async () => {
    render(<AdminWorkshopRoleEditPage />);
    await waitFor(() => expect(state.formProps).not.toBeNull());

    await userEvent.click(screen.getByRole("button", { name: "Guardar simulado" }));

    expect(mutateSpy()).toHaveBeenCalledWith({
      roleId: "r-owner",
      input: { permissionCodes: ["member.invite", "member.list"] },
    });
    const input = mutateSpy().mock.calls[0][0].input as Record<string, unknown>;
    expect(input).not.toHaveProperty("code");
    expect(input).not.toHaveProperty("name");
    expect(input).not.toHaveProperty("description");
    expect(input).not.toHaveProperty("priority");
  });

  it("rol custom: sin cambios (editor normal y PATCH con identidad)", async () => {
    state.roles = [customRole];
    render(<AdminWorkshopRoleEditPage />);
    await waitFor(() => expect(state.formProps).not.toBeNull());

    expect(state.formProps?.identityReadOnly).toBe(false);
    expect(screen.queryByText(/Rol del sistema/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Guardar simulado" }));

    expect(mutateSpy()).toHaveBeenCalledWith({
      roleId: "r-custom",
      input: {
        code: "owner",
        name: "Dueño modificado",
        description: "Modificado",
        priority: 100,
        permissionCodes: ["member.invite", "member.list"],
      },
    });
  });
});
