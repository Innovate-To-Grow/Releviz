"use client";

import { useAuth } from "@/components/auth/AuthContext";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import PageHeader from "@/components/layout/PageHeader";
import {
  usePasswordForm,
  PasswordPanel,
} from "@/components/settings/PasswordPanel";
import {
  useDeleteAccount,
  DeleteAccountPanel,
} from "@/components/settings/DeleteAccountPanel";
import {
  useSettingsLocation,
  useLoginRedirect,
} from "@/app/settings/useSettingsLocation";
import { useSessionList } from "@/app/settings/useSessionList";
import { useProfileForm } from "@/app/settings/useProfileForm";
import { CompleteProfile } from "@/components/settings/CompleteProfile";
import { SettingsSidebar } from "@/components/settings/SettingsSidebar";
import { ProfilePanel } from "@/components/settings/ProfilePanel";
import { SessionsPanel } from "@/components/settings/SessionsPanel";

export {
  completionDestination,
  isEventDestination,
} from "@/app/settings/destinations";

export default function SettingsPage() {
  const {
    user,
    loading,
    updateProfile,
    listSessions,
    revokeSession,
    logoutAll,
    changePassword,
    deleteAccount,
  } = useAuth();

  const password = usePasswordForm({ changePassword });
  const deletion = useDeleteAccount({ deleteAccount });
  const {
    completionResolved,
    completionActive,
    completionNext,
    activeSection,
  } = useSettingsLocation();
  const {
    sessions,
    sessionsLoading,
    sessionError,
    sessionAction,
    handleRevokeSession,
    handleLogoutAll,
  } = useSessionList({
    completionResolved,
    completionActive,
    loading,
    user,
    listSessions,
    revokeSession,
    logoutAll,
  });

  const securityActionInProgress =
    Boolean(sessionAction) || password.passwordAction || deletion.deleteAction;

  useLoginRedirect({
    completionResolved,
    loading,
    user,
    securityActionInProgress,
    completionActive,
    completionNext,
  });

  const { saved, error, current, setField, handleSave } = useProfileForm({
    user,
    updateProfile,
    completionActive,
    completionNext,
  });

  if (!completionResolved || loading || !user) {
    return <LoadingState label="Loading..." page />;
  }

  if (completionActive) {
    return (
      <CompleteProfile
        completionNext={completionNext}
        handleSave={handleSave}
        error={error}
        user={user}
        current={current}
        setField={setField}
      />
    );
  }

  return (
    <>
      <AppHeader pageTitle="Account settings" />
      <main className="page-shell settings-shell">
        <div className="row g-4">
          <SettingsSidebar user={user} activeSection={activeSection} />

          <div className="col-lg-9">
            <PageHeader
              eyebrow="Your account"
              title="Account settings"
              lede="Manage your profile, signed-in devices, and account security."
            />

            <div className="d-flex flex-column gap-4">
              <ProfilePanel
                handleSave={handleSave}
                error={error}
                current={current}
                setField={setField}
                saved={saved}
              />

              <SessionsPanel
                sessionError={sessionError}
                sessionsLoading={sessionsLoading}
                sessions={sessions}
                sessionAction={sessionAction}
                handleRevokeSession={handleRevokeSession}
                handleLogoutAll={handleLogoutAll}
              />

              <PasswordPanel {...password} />

              <DeleteAccountPanel {...deletion} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
