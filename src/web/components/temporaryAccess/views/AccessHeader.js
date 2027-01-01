import Link from "next/link";
import AppButton from "@/components/ui/AppButton";
import BrandLogo from "@/components/layout/BrandLogo";
import { SignOutIcon, UpgradeIcon } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";

export function AccessHeader({ exit }) {
  const { logoutPending, leavingPage, logout } = exit;
  return (
    <header className="app-header">
      <nav className="navbar navbar-expand flex-wrap" aria-label="Site">
        <div className="app-header-identity">
          <BrandLogo
            alt="Releviz"
            className="brand-logo brand-logo--header"
            priority
          />
          <span className="badge rounded-pill text-bg-primary">
            Temporary event access
          </span>
        </div>
        <AppButton
          variant="outlined"
          icon={<SignOutIcon />}
          className="ms-auto flex-shrink-0"
          busy={logoutPending}
          disabled={leavingPage}
          onClick={() => void logout()}
        >
          {logoutPending ? "Signing out…" : "Sign out"}
        </AppButton>
      </nav>
    </header>
  );
}
export function ResponseHeading({ exit, event, participant, startsAvailable }) {
  const { upgradeHref, leavingPage, upgradeToFullAccess, upgradePending } =
    exit;
  return (
    <PageHeader
      eyebrow={`You are responding as ${participant.name}`}
      title={event.name}
      lede={
        startsAvailable
          ? "Every time starts as Available. Paint Busy over the times that do not work for you."
          : "Choose a status, then click or drag across the times that work for you."
      }
      actions={
        upgradeHref ? (
          <Link
            className={`btn btn-outline-primary app-btn${leavingPage ? " disabled" : ""}`}
            href={upgradeHref}
            aria-disabled={leavingPage}
            onClick={(clickEvent) => void upgradeToFullAccess(clickEvent)}
          >
            <span className="app-btn-icon" aria-hidden="true">
              <UpgradeIcon />
            </span>
            <span className="app-btn-label">
              {upgradePending
                ? "Saving before upgrade…"
                : "Upgrade to full access"}
            </span>
          </Link>
        ) : null
      }
    />
  );
}
