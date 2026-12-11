import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * 404 global de la aplicación. Vive dentro del root layout, así que hereda
 * tema y fuentes; los links son explícitos (no se asume sesión).
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-md rounded-card bg-card p-8 ring-1 ring-foreground/10">
        <EmptyState
          icon={FileQuestion}
          title="Página no encontrada"
          description="La página que buscás no existe o fue movida a otra dirección."
          titleClassName="text-base"
          action={
            <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
              Volver al inicio
            </Link>
          }
        />
      </div>
    </main>
  );
}
