"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@/components/feedback/Alert";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import PageHeader from "@/components/layout/PageHeader";
import { AddIcon } from "@/components/ui/icons";
import { useAuth } from "@/components/auth/AuthContext";
import LifecycleConfirmDialog from "@/components/event/LifecycleConfirmDialog";
import { fetchDashboardEvents } from "@/lib/api/dashboard";
import { navigateTo } from "@/lib/shared/navigation";
import { useEventActions } from "@/components/dashboard/useEventActions";
import { EventCodePanel } from "@/components/dashboard/EventCodePanel";
import { EventLists } from "@/components/dashboard/EventLists";
import { DeleteEventDialog } from "@/components/dashboard/DeleteEventDialog";

function DashboardPage() {
  const { user, loading: authLoading, getToken } = useAuth();
  const [organized, setOrganized] = useState([]);
  const [participating, setParticipating] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventCode, setEventCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      navigateTo("/login?next=/dashboard");
      return;
    }
    if (authLoading || !user) return;
    getToken()
      .then((token) => fetchDashboardEvents(token))
      .then((data) => {
        setOrganized(data.organized || []);
        setParticipating(data.participating || []);
      })
      .catch(() =>
        setError("Failed to load your events. Please refresh and try again."),
      )
      .finally(() => setLoading(false));
  }, [user, authLoading, getToken]);

  const {
    status,
    actionCode,
    deleteTarget,
    deleteConfirmation,
    setDeleteConfirmation,
    archiveTarget,
    setArchiveTarget,
    confirmArchive,
    handleDuplicate,
    openDeletePanel,
    closeDeletePanel,
    handleDelete,
  } = useEventActions({ setOrganized, setError, getToken });

  if (authLoading || loading) {
    return <LoadingState page label="Loading..." />;
  }

  return (
    <>
      <AppHeader pageTitle="My Dashboard" />
      <main className="page-shell dashboard-shell">
        <PageHeader
          title="My Dashboard"
          lede="Events you organize and events you have been invited to, all in one place."
          actions={
            <Link href="/create" className="btn btn-primary app-btn">
              <span className="app-btn-icon" aria-hidden="true">
                <AddIcon />
              </span>
              <span className="app-btn-label">Create New Event</span>
            </Link>
          }
        />

        <div className="d-flex flex-column gap-4">
          {/* Opening the delete dialog clears feedback, so any error while it
              is open belongs to the delete attempt and is shown inside the
              dialog instead of behind its backdrop. */}
          {error && !deleteTarget && (
            <Alert variant="danger" role="alert">
              {error}
            </Alert>
          )}
          {status && (
            <Alert variant="success" role="status">
              {status}
            </Alert>
          )}

          <EventCodePanel eventCode={eventCode} setEventCode={setEventCode} />

          <EventLists
            organized={organized}
            actionCode={actionCode}
            onArchive={setArchiveTarget}
            handleDuplicate={handleDuplicate}
            openDeletePanel={openDeletePanel}
            participating={participating}
          />
        </div>

        {archiveTarget && (
          <LifecycleConfirmDialog
            action="archived"
            event={archiveTarget}
            busy={actionCode === archiveTarget.code}
            onConfirm={() => void confirmArchive()}
            onClose={() => {
              if (actionCode !== archiveTarget.code) setArchiveTarget(null);
            }}
          />
        )}

        {deleteTarget && (
          <DeleteEventDialog
            deleteTarget={deleteTarget}
            actionCode={actionCode}
            deleteConfirmation={deleteConfirmation}
            handleDelete={handleDelete}
            closeDeletePanel={closeDeletePanel}
            error={error}
            setDeleteConfirmation={setDeleteConfirmation}
          />
        )}
      </main>
    </>
  );
}

export default DashboardPage;
