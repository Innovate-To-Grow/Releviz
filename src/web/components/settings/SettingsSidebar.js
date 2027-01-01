import { SETTINGS_SECTIONS } from "@/app/settings/useSettingsLocation";

export function SettingsSidebar({ user, activeSection }) {
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
  const initials =
    [user.firstName, user.lastName]
      .filter(Boolean)
      .map((part) => part.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || user.email.charAt(0).toUpperCase();

  return (
    <aside className="col-lg-3">
      <div className="sticky-lg-top" style={{ top: "1.5rem", zIndex: 1 }}>
        <div className="card panel">
          <div className="card-body d-flex align-items-center gap-3">
            <span
              className="rounded-circle bg-primary-subtle text-primary-emphasis fw-semibold d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: "3rem", height: "3rem" }}
              aria-hidden="true"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <span className="eyebrow mb-0">Signed in as</span>
              <strong className="d-block text-truncate">{displayName}</strong>
              <span className="d-block small text-secondary text-truncate">
                {user.email}
              </span>
            </div>
          </div>
          <div className="card-body border-top">
            <nav
              aria-label="Settings sections"
              className="nav nav-pills flex-lg-column gap-1"
            >
              {SETTINGS_SECTIONS.map((section) => {
                const isActive = section.id === activeSection;
                return (
                  <a
                    key={section.id}
                    className={`nav-link${isActive ? " active" : ""}`}
                    aria-current={isActive ? "location" : undefined}
                    href={`#${section.id}`}
                  >
                    {section.label}
                  </a>
                );
              })}
            </nav>
          </div>
          <div className="card-footer small text-secondary">
            <span className="d-block">Account ID</span>
            <code className="text-body wrap-anywhere">{user.id}</code>
          </div>
        </div>
      </div>
    </aside>
  );
}
