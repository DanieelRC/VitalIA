"use client";
import { useLayoutEffect, type RefObject } from "react";

/**
 * Ajusta la altura de un panel (chat) al espacio visible real: descuenta el encabezado fijo del móvil,
 * el relleno inferior del <main> (barra de navegación inferior) y el teclado (visualViewport).
 * Así el campo de texto queda siempre a la vista sin desplazar la página.
 */
export function useFitHeight(ref: RefObject<HTMLElement | null>, min = 280) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const main = el.closest("main");
      const padBottom = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const aside = document.querySelector("aside");
      const header = aside && getComputedStyle(aside).position === "sticky" && window.innerWidth < 768 ? aside.offsetHeight : 0;
      // Si cabe con la altura mínima debajo de lo que hay arriba, el campo de texto se ve sin desplazar;
      // si no, el panel ocupa la pantalla al llegar a él
      const top = el.getBoundingClientRect().top + window.scrollY;
      const offset = vh - top - padBottom >= min ? top : header + 8;
      el.style.height = `${Math.max(min, Math.floor(vh - offset - padBottom))}px`;
    };
    fit();
    const vv = window.visualViewport;
    window.addEventListener("resize", fit);
    vv?.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); vv?.removeEventListener("resize", fit); };
  }, [ref, min]);
}

/**
 * Mantiene la lista de mensajes pegada al final sin desplazar la página (a diferencia de scrollIntoView).
 * Si el usuario subió a leer, no lo jala hacia abajo. Devuelve el manejador de onScroll y la función para desplazar.
 */
export function bottomPin() {
  let pinned = true;
  return {
    onScroll: (e: { currentTarget: HTMLElement }) => {
      const l = e.currentTarget;
      pinned = l.scrollHeight - l.scrollTop - l.clientHeight < 80;
    },
    scroll: (list: HTMLElement | null, force = false) => {
      if (!list || !(force || pinned)) return;
      list.scrollTop = list.scrollHeight;
      pinned = true;
    },
  };
}

/** Textarea que crece con el texto hasta un máximo. */
export function autoGrow(t: HTMLTextAreaElement, max = 160) {
  t.style.height = "auto";
  t.style.height = `${Math.min(max, t.scrollHeight)}px`;
}
