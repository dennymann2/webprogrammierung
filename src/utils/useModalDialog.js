/**
 * @fileoverview Öffnet die nativen Dialoge beider Oberflächen und verwaltet
 * ihren Fokus sowie die Scrollsperre der darunterliegenden Seite.
 */

import { useEffect, useRef } from "react";

/**
 * Verbindet Escape und den Klick auf den Hintergrund mit derselben Aktion.
 * @param {function(): void} onClose Schließt den Dialog im Elternzustand.
 * @return {!Object} Referenz für das dialog-Element.
 */
export default function useModalDialog(onClose) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    function cancel(event) {
      event.preventDefault();
      closeRef.current();
    }
    function dismissBackdrop(event) {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom)
        closeRef.current();
    }
    dialog.showModal();
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("click", dismissBackdrop);
    document.body.style.overflow = "hidden";
    return () => {
      dialog.removeEventListener("cancel", cancel);
      dialog.removeEventListener("click", dismissBackdrop);
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);
  return ref;
}
