"use client";

/**
 * use-tour — envoltura sobre Driver.js para tours de onboarding bajo demanda.
 *
 * - Carga diferida REAL: `driver.js` y su CSS se importan recién cuando el
 *   usuario inicia el tour (`start()`), no al montar el hook. Así las páginas
 *   que solo muestran el botón "Ver tutorial" no descargan la librería.
 * - Los pasos se resuelven contra selectores `data-tour` del DOM real.
 * - Destruye el driver al desmontar (evita popovers huérfanos y listeners sueltos).
 * - Respeta `prefers-reduced-motion` y Escape (Driver.js ya los cubre por defecto,
 *   pero se expone `close()` para cerrar programáticamente).
 *
 * Uso:
 *   const { start, next, prev, close, isActive } = useTour({ steps, onComplete });
 *   <button onClick={() => start()}>Ver cómo</button>
 */

import { useCallback, useEffect, useRef, useState } from "react";

/** Instancia mínima de Driver.js (tipado estructural para evitar depender de sus tipos). */
interface DriverInstance {
  setSteps(steps: unknown[]): void;
  drive(): void;
  destroy(): void;
  moveNext(): void;
  movePrevious(): void;
}

interface UseTourProps {
  /** Pasos del tour (targets con `data-tour`). */
  steps: Array<{
    id: string;
    target: string;
    title: string;
    body: string;
    before?: () => void;
    optional?: boolean;
  }>;
  /** Se dispara cuando el usuario termina el tour (último paso). */
  onComplete?: () => void;
  /** Índice del paso inicial (default 0). */
  initialStep?: number;
}

export function useTour({ steps, onComplete, initialStep = 0 }: UseTourProps) {
  const driverRef = useRef<DriverInstance | null>(null);
  /** Carga en curso/completada del chunk de driver.js (evita imports duplicados). */
  const driverLoadRef = useRef<Promise<DriverInstance | null> | null>(null);
  /** Evita disparar dos cargas mientras el chunk está en vuelo. */
  const loadingRef = useRef(false);
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(initialStep);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);
  const stepsRef = useRef(steps);

  // Mantener stepsRef actualizado.
  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  // Mantener la referencia actualizada de onComplete.
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const destroy = useCallback(() => {
    if (driverRef.current) {
      try {
        driverRef.current.destroy();
      } catch {
        // ignore: driver ya destruido
      }
      driverRef.current = null;
    }
    setIsActive(false);
    setCurrentStep(initialStep);
  }, [initialStep]);

  const startInternal = useCallback((instance: DriverInstance) => {
    // Resetear el flag de completado al iniciar un nuevo tour.
    completedRef.current = false;

    // Filtra pasos opcionales cuyo target no existe en el DOM (evita que
    // Driver.js falle al intentar resaltar un elemento ausente en este rol).
    const availableSteps = stepsRef.current.filter((s) => {
      if (!s.optional) return true;
      return Boolean(document.querySelector(s.target));
    });

    if (availableSteps.length === 0) {
      console.warn("use-tour: no hay pasos disponibles en el DOM");
      return;
    }

    const driverSteps = availableSteps.map((s, index) => ({
      ...s,
      element: s.target,
      popover: {
        title: s.title,
        description: s.body,
        showButtons: ["next", "previous", "close"],
        nextBtnText: "Siguiente",
        prevBtnText: "Anterior",
        closeBtnText: "Cerrar",
      },
      onFocused: () => {
        s.before?.();
        setCurrentStep(index);
      },
    }));

    instance.setSteps(driverSteps);
    instance.drive();
    setIsActive(true);
    setCurrentStep(0);
  }, []);

  /**
   * Carga driver.js + su CSS una sola vez, solo cuando hace falta.
   * El CSS viaja con el chunk del tour: no se descarga al navegar el shell.
   */
  const ensureDriver = useCallback((): Promise<DriverInstance | null> => {
    if (driverRef.current) return Promise.resolve(driverRef.current);
    if (driverLoadRef.current) return driverLoadRef.current;

    driverLoadRef.current = (async () => {
      try {
        const [mod] = await Promise.all([
          import("driver.js"),
          import("driver.js/dist/driver.css"),
        ]);
        const driverFactory =
          (mod as { driver?: unknown }).driver ??
          (mod as { default?: unknown }).default;
        if (typeof driverFactory !== "function") {
          console.warn(
            "use-tour: driver.js no exportó 'driver' ni un default",
            Object.keys(mod ?? {}),
          );
          return null;
        }
        // driver() es la factory; la llamamos para obtener la instancia.
        // onDestroyed detecta cuando el tour termina o se cierra.
        const instance = (driverFactory as (config?: unknown) => DriverInstance)({
          onDestroyed: () => {
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current?.();
            }
          },
        });
        if (!instance || typeof instance.setSteps !== "function") {
          console.warn(
            "use-tour: la instancia de driver.js no tiene setSteps",
            Object.keys(instance ?? {}),
          );
          return null;
        }
        driverRef.current = instance;
        return instance;
      } catch (err) {
        console.warn("use-tour: error al cargar driver.js", err);
        return null;
      }
    })();

    // Si la carga falló, permitir reintentar en el próximo start().
    void driverLoadRef.current.then((instance) => {
      if (!instance) driverLoadRef.current = null;
    });

    return driverLoadRef.current;
  }, []);

  // Cleanup al desmontar: destruye el driver y descarta la carga pendiente.
  useEffect(() => {
    return () => {
      destroy();
      driverLoadRef.current = null;
      loadingRef.current = false;
    };
  }, [destroy]);

  // Si los pasos cambian y el tour está activo, reiniciamos para evitar pasos huérfanos.
  useEffect(() => {
    if (driverRef.current && isActive && steps.length === 0) {
      destroy();
    }
  }, [steps.length, isActive, destroy]);

  const start = useCallback(() => {
    if (driverRef.current) {
      startInternal(driverRef.current);
      return;
    }
    if (loadingRef.current) return;
    loadingRef.current = true;
    void ensureDriver().then((instance) => {
      loadingRef.current = false;
      if (instance) startInternal(instance);
    });
  }, [ensureDriver, startInternal]);

  const next = useCallback(() => {
    if (!driverRef.current) return;
    driverRef.current.moveNext();
  }, []);

  const prev = useCallback(() => {
    if (!driverRef.current) return;
    driverRef.current.movePrevious();
  }, []);

  const close = useCallback(() => {
    if (driverRef.current) {
      // destroy() dispara onDestroyed → onComplete se llama desde ahí.
      destroy();
    } else if (!completedRef.current) {
      // El driver ya fue destruido (ej: al llegar al último paso).
      // Notificar onComplete si no se notificó ya.
      completedRef.current = true;
      onCompleteRef.current?.();
    }
  }, [destroy]);

  return {
    start,
    next,
    prev,
    close,
    isActive,
    currentStep,
    totalSteps: steps.length,
    markCompleted: () => onCompleteRef.current?.(),
  };
}
