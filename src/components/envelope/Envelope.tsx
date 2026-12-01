"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { animate, motion, usePresence } from "motion/react";
import {
  entranceSpring,
  envelopeIdle,
  envelopeSettle,
  flapSpring,
  hintPulse,
  uiSpring,
} from "@/lib/motion";
import { useShouldAnimate } from "@/lib/use-should-animate";

type EnvelopeProps = {
  venueName: string;
  logo?: string;
  onOpen: () => void;
};

type Phase = "idle" | "opening" | "expanding" | "fading";

const PAPER = "bg-[#f6e7d8]";

// Secuencia de salida (~2 s, solo transform y opacity):
// solapa + carta asoma (0.9 s) → la carta crece hasta cubrir el viewport (0.7 s)
// → el overlay entero se disuelve y deja ver la página (0.45 s, solapado).
const LETTER_RISE = { fraction: 0.38, delay: 0.3, duration: 0.6 } as const;
const EXPAND = { duration: 0.7, ease: [0.65, 0, 0.35, 1] } as const;
const DISSOLVE = { duration: 0.45, overlap: 0.15 } as const;
const REDUCED_FADE = 0.25;
// Margen para que el borde redondeado y la sombra de la carta queden fuera de pantalla.
const COVER_MARGIN = 1.04;

// Al desmontarse dentro de AnimatePresence corre la secuencia de salida; el componente
// avisa con `safeToRemove` cuando termina para que el overlay deje de interceptar toques.
export function Envelope({ venueName, logo, onOpen }: EnvelopeProps) {
  // Loop idle y pulso: MotionConfig reducedMotion="user" no frena loops infinitos.
  const shouldAnimate = useShouldAnimate();
  const [isPresent, safeToRemove] = usePresence();
  const [phase, setPhase] = useState<Phase>("idle");
  const overlayRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLSpanElement>(null);
  const flapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (isPresent) return;
    const overlay = overlayRef.current;
    const letter = letterRef.current;
    const flap = flapRef.current;
    if (!overlay || !letter || !flap) {
      safeToRemove?.();
      return;
    }
    let cancelled = false;
    const controls: { stop: () => void }[] = [];
    const run = async (c: ReturnType<typeof animate>) => {
      controls.push(c);
      await c;
    };

    async function sequence() {
      if (!shouldAnimate) {
        setPhase("fading");
        await run(animate(overlay!, { opacity: 0 }, { duration: REDUCED_FADE, ease: "easeOut" }));
        return;
      }
      setPhase("opening");
      const rise = -letter!.getBoundingClientRect().height * LETTER_RISE.fraction;
      controls.push(animate(flap!, { rotateX: 180 }, flapSpring));
      letter!.style.opacity = "1";
      await run(
        animate(
          letter!,
          { opacity: [0, 1], y: rise },
          { y: { ...entranceSpring, delay: LETTER_RISE.delay }, opacity: { duration: 0.2, delay: LETTER_RISE.delay } },
        ),
      );
      if (cancelled) return;
      // La carta ya asomó: la medimos y calculamos la transformación que cubre el viewport.
      setPhase("expanding");
      const rect = letter!.getBoundingClientRect();
      const scale =
        Math.max(window.innerWidth / (rect.width || 1), window.innerHeight / (rect.height || 1)) * COVER_MARGIN;
      const dx = window.innerWidth / 2 - (rect.left + rect.width / 2);
      const dy = window.innerHeight / 2 - (rect.top + rect.height / 2);
      const grow = run(animate(letter!, { x: dx, y: rise + dy, scale }, { duration: EXPAND.duration, ease: EXPAND.ease }));
      await new Promise((resolve) => setTimeout(resolve, (EXPAND.duration - DISSOLVE.overlap) * 1000));
      if (cancelled) return;
      setPhase("fading");
      await Promise.all([
        grow,
        run(animate(overlay!, { opacity: 0 }, { duration: DISSOLVE.duration, ease: "easeOut" })),
      ]);
    }

    sequence().finally(() => {
      if (!cancelled) safeToRemove?.();
    });
    return () => {
      cancelled = true;
      controls.forEach((c) => c.stop());
    };
    // La secuencia corre una sola vez, cuando el sobre deja de estar presente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  return (
    <div
      ref={overlayRef}
      data-testid="envelope-overlay"
      data-phase={phase}
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary p-6"
    >
      <motion.button
        type="button"
        onClick={onOpen}
        aria-label={`Abrir la invitación de ${venueName}`}
        className="relative aspect-[4/3] w-full max-w-sm rounded-lg text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-accent"
        whileTap={{ scale: 0.97, transition: uiSpring }}
      >
        {/* El botón (área de toque) queda quieto y flota solo la capa visual: un
            blanco en movimiento perpetuo es difícil de tocar y nunca está "estable". */}
        <motion.span
          data-testid="envelope-body"
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 [perspective:800px]"
          animate={isPresent ? (shouldAnimate ? envelopeIdle.animate : undefined) : { y: 0, rotate: 0 }}
          transition={isPresent ? (shouldAnimate ? envelopeIdle.transition : undefined) : envelopeSettle}
        >
          {/* Dorso del sobre */}
          <span aria-hidden="true" className={`absolute inset-0 rounded-lg shadow-2xl ${PAPER}`} />
          {/* Carta: oculta detrás del frente hasta que asoma al abrir; luego crece sobre todo */}
          <span
            ref={letterRef}
            data-testid="envelope-letter"
            aria-hidden="true"
            style={{ opacity: 0 }}
            className={`absolute inset-x-6 top-4 h-3/4 rounded-md bg-white shadow-md will-change-transform ${
              phase === "expanding" || phase === "fading" ? "z-20" : ""
            }`}
          />
          {/* Frente: tapa la mitad inferior de la carta */}
          <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-3/5 rounded-b-lg ${PAPER}`} />
          {/* Solapa: al pasar los 90° muestra su dorso oculto y desaparece */}
          <span
            ref={flapRef}
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1/2 origin-top rounded-t-lg bg-accent [backface-visibility:hidden] [clip-path:polygon(0_0,100%_0,50%_100%)]"
          />
          {logo ? (
            <Image
              src={logo}
              alt={`Logo de ${venueName}`}
              width={96}
              height={96}
              className="relative z-10 rounded-full"
              priority
            />
          ) : (
            <span className="relative z-10 font-heading text-2xl">{venueName}</span>
          )}
          <motion.span
            className="relative z-10 text-sm uppercase tracking-widest"
            animate={isPresent ? (shouldAnimate ? hintPulse.animate : undefined) : { opacity: 0 }}
            transition={isPresent ? (shouldAnimate ? hintPulse.transition : undefined) : { duration: 0.25 }}
          >
            tocá para abrir
          </motion.span>
        </motion.span>
      </motion.button>
    </div>
  );
}
