"use client";

import { useEffect, useRef } from "react";
import AppButton from "@/components/ui/AppButton";
import { ChevronDownIcon } from "@/components/ui/icons";
import { usePopover } from "@/components/participants/controls/usePopover";
import { useMenuPosition } from "@/components/participants/controls/useMenuPosition";

export { usePopover } from "@/components/participants/controls/usePopover";
export { MENU_Z_INDEX } from "@/components/participants/controls/useMenuPosition";

const MENU_ITEM = '[role="menuitem"]:not([disabled])';

/**
 * Generic dropdown menu on the pattern of the account menu: the trigger
 * announces `aria-haspopup="menu"`, ArrowDown/ArrowUp open it with the
 * first/last item focused, arrows and Home/End move between items, Escape
 * closes and refocuses the trigger, and choosing an item closes the menu
 * before calling its `onSelect`.
 */
export default function MenuButton({
  label,
  icon = null,
  variant = "outlined",
  size = "md",
  ariaLabel,
  align = "end",
  items = [],
  header = null,
  disabled = false,
  busy = false,
  className = "",
  menuClassName = "",
  caret = true,
}) {
  const { open, setOpen, close, rootRef, triggerRef, id, handleRootKeyDown } =
    usePopover();
  const focusOnOpenRef = useRef(null);

  const visibleItems = items.filter((item) => item && !item.hidden);

  const { menuRef, menuStyle } = useMenuPosition({ open, triggerRef, align });

  useEffect(() => {
    if (!open || !focusOnOpenRef.current) return;
    const position = focusOnOpenRef.current;
    focusOnOpenRef.current = null;
    const menuItems = rootRef.current?.querySelectorAll(MENU_ITEM) ?? [];
    const target =
      position === "last" ? menuItems[menuItems.length - 1] : menuItems[0];
    target?.focus();
  }, [open, rootRef]);

  const handleTriggerKeyDown = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const position = event.key === "ArrowDown" ? "first" : "last";
    if (open) {
      const menuItems = rootRef.current?.querySelectorAll(MENU_ITEM) ?? [];
      const target =
        position === "first" ? menuItems[0] : menuItems[menuItems.length - 1];
      target?.focus();
      return;
    }
    focusOnOpenRef.current = position;
    setOpen(true);
  };

  const handleMenuKeyDown = (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const menuItems = [...(rootRef.current?.querySelectorAll(MENU_ITEM) ?? [])];
    if (!menuItems.length) return;
    event.preventDefault();
    const currentIndex = menuItems.indexOf(document.activeElement);
    let nextIndex;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = menuItems.length - 1;
    else if (event.key === "ArrowDown")
      nextIndex = (currentIndex + 1) % menuItems.length;
    else
      nextIndex = currentIndex <= 0 ? menuItems.length - 1 : currentIndex - 1;
    menuItems[nextIndex].focus();
  };

  return (
    <div
      ref={rootRef}
      className={`dropdown participants-menu${open ? " show" : ""} ${className}`.trim()}
      onKeyDown={handleRootKeyDown}
    >
      <AppButton
        ref={triggerRef}
        variant={variant}
        size={size}
        icon={icon}
        busy={busy}
        disabled={disabled || busy}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        {label}
        {caret && (
          <span className="app-btn-icon ms-1" aria-hidden="true">
            <ChevronDownIcon size="0.75em" />
          </span>
        )}
      </AppButton>
      {open && (
        <div
          id={id}
          ref={menuRef}
          style={menuStyle || undefined}
          className={`dropdown-menu${align === "end" ? " dropdown-menu-end" : ""} show ${menuClassName}`.trim()}
          role="menu"
          aria-label={typeof label === "string" ? label : ariaLabel}
          onKeyDown={handleMenuKeyDown}
        >
          {header && (
            <>
              <div className="dropdown-header participants-menu__header">
                {header}
              </div>
              <div className="dropdown-divider" />
            </>
          )}
          {visibleItems.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={`dropdown-item d-flex align-items-start gap-2${item.danger ? " text-danger" : ""}`}
              disabled={item.disabled}
              onClick={() => {
                close();
                item.onSelect?.();
              }}
            >
              {item.icon && (
                <span className="app-btn-icon mt-1" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="min-w-0">
                {item.label}
                {item.description && (
                  <span className="d-block small text-secondary text-wrap">
                    {item.description}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The ⋯ menu at the end of a row: a text button whose name is `ariaLabel`. */
export function IconMenuButton({
  ariaLabel,
  size = "sm",
  className = "",
  ...props
}) {
  return (
    <MenuButton
      variant="text"
      size={size}
      ariaLabel={ariaLabel}
      caret={false}
      className={`participants-menu--icon ${className}`.trim()}
      label={
        <span className="participants-menu__glyph" aria-hidden="true">
          ⋯
        </span>
      }
      {...props}
    />
  );
}
