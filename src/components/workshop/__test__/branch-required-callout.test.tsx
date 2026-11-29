/** Banner centralizado del gate de sucursales: copys, roles y id estable. */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BRANCH_REQUIRED_BANNER_ID,
  BranchRequiredCallout,
} from "@/components/workshop/branch-required-callout";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.ComponentProps<"a"> & { href: string }) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

describe("BranchRequiredCallout", () => {
  it("can-manage: status, copy exacto y acción por defecto al tab Sucursales", () => {
    render(<BranchRequiredCallout variant="can-manage" workshopId="w1" />);

    const banner = screen.getByRole("status");
    expect(banner).toHaveAttribute("id", BRANCH_REQUIRED_BANNER_ID);
    expect(
      screen.getByText("Tu taller no tiene sucursales activas"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Necesitás al menos una sucursal activa para registrar atenciones.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Agregar sucursal" }),
    ).toHaveAttribute("href", "/workshops/w1?tab=sucursales");
  });

  it("read-only: pide a un administrador y no ofrece alta", () => {
    render(<BranchRequiredCallout variant="read-only" workshopId="w1" />);

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Para registrar atenciones, pedile a un administrador del taller que agregue una.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver sucursales" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Agregar sucursal" }),
    ).not.toBeInTheDocument();
  });

  it("error: alert con Reintentar y sin afirmar que no hay sucursales", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<BranchRequiredCallout variant="error" onRetry={onRetry} />);

    expect(screen.getByRole("alert")).toHaveAttribute(
      "id",
      BRANCH_REQUIRED_BANNER_ID,
    );
    expect(
      screen.getByText("No pudimos verificar las sucursales del taller."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Tu taller no tiene sucursales activas"),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /reintentar/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("action={null} suprime el link (CTA primario ya lo hace)", () => {
    render(
      <BranchRequiredCallout
        variant="can-manage"
        workshopId="w1"
        action={null}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
