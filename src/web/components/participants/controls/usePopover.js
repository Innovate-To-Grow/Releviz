import { useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * Open/close state for a dropdown rendered by React (no Bootstrap JS): a
 * pointer press outside closes it, and `close()` gives focus back to the
 * trigger. Escape is handled on the root element so a popover inside a
 * drawer closes itself without also closing the drawer.
 */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const handleRootKeyDown = useCallback(
    (event) => {
      if (event.key !== "Escape" || !open) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    },
    [close, open],
  );

  return {
    open,
    setOpen,
    close,
    rootRef,
    triggerRef,
    id: `${id}-popover`,
    handleRootKeyDown,
  };
}
