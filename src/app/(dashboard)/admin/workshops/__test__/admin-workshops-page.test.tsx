/**
 * Tests de /admin/workshops: el FAB "Nuevo taller" es la única CTA
 * (reemplaza al botón superior y al del empty state) y linkea al alta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminWorkshopsPage from "../page";

const mockListWorkshops = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listWorkshops: (...args: unknown[]) => mockListWorkshops(...args),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: {
      id: "root-1",
      roles: [{ type: "super_admin", permissions: ["*"] }],
    },
    status: "authenticated",
  }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminWorkshopsPage />
    </QueryClientProvider>,
  );
}

describe("AdminWorkshopsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListWorkshops.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });
  });

  it("muestra un único FAB 'Nuevo taller' que linkea al alta", async () => {
    renderPage();

    await waitFor(() => {
      expect(mockListWorkshops).toHaveBeenCalled();
    });

    const ctas = screen.getAllByRole("link", { name: "Nuevo taller" });
    expect(ctas).toHaveLength(1);
    expect(ctas[0]).toHaveAttribute("href", "/admin/workshops/nueva");
    expect(ctas[0]).toHaveClass("fixed");
  });
});
