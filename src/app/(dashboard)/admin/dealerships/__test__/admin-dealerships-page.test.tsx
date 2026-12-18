/**
 * Tests de /admin/dealerships: el FAB "Nueva concesionaria" es la única CTA
 * (reemplaza al botón superior y al del empty state) y linkea al alta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminDealershipsPage from "../page";

const mockListDealerships = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listDealerships: (...args: unknown[]) => mockListDealerships(...args),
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
      <AdminDealershipsPage />
    </QueryClientProvider>,
  );
}

describe("AdminDealershipsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListDealerships.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });
  });

  it("muestra un único FAB 'Nueva concesionaria' que linkea al alta", async () => {
    renderPage();

    await waitFor(() => {
      expect(mockListDealerships).toHaveBeenCalled();
    });

    const ctas = screen.getAllByRole("link", { name: "Nueva concesionaria" });
    expect(ctas).toHaveLength(1);
    expect(ctas[0]).toHaveAttribute("href", "/admin/dealerships/nueva");
    expect(ctas[0]).toHaveClass("fixed");
  });
});
