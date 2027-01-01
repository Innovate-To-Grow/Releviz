import { useLayoutEffect, useRef, useState } from "react";

/** Above the drawer and modal layers and the toast region (participants.css). */
export const MENU_Z_INDEX = 1060;

export function useMenuPosition({ open, triggerRef, align }) {
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState(null);

  // The menu is fixed to the viewport so it can open past the edge of a
  // scrolling table or drawer body instead of being clipped by it. It opens
  // upward when there is no room below, and follows the trigger on scroll.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const rect = trigger.getBoundingClientRect();
      const menuHeight = menu.offsetHeight;
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const below = rect.bottom + 4;
      const openUp =
        below + menuHeight > viewportHeight - 8 &&
        rect.top - menuHeight - 4 > 8;
      // Every edge is set so the stylesheet's absolute placement (top and
      // right for an end-aligned menu) cannot combine with these values.
      const style = { position: "fixed", zIndex: MENU_Z_INDEX };
      if (openUp) {
        style.bottom = viewportHeight - rect.top + 4;
        style.top = "auto";
      } else {
        style.top = below;
        style.bottom = "auto";
      }
      if (align === "end") {
        style.right = Math.max(8, viewportWidth - rect.right);
        style.left = "auto";
      } else {
        style.left = Math.max(8, rect.left);
        style.right = "auto";
      }
      setMenuStyle(style);
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      setMenuStyle(null);
    };
  }, [open, align, triggerRef]);

  return { menuRef, menuStyle };
}
