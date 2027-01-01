import { useRef, useState } from "react";
import {
  deleteEvent,
  duplicateEvent,
  updateEventLifecycle,
} from "@/lib/api/events";

function newRequestKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random()}`;
}

export function useEventActions({ setOrganized, setError, getToken }) {
  const [status, setStatus] = useState("");
  const [actionCode, setActionCode] = useState("");
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteRequestKey, setDeleteRequestKey] = useState("");
  const duplicateRequestKeys = useRef(new Map());

  const replaceOrganizedEvent = (event) => {
    setOrganized((current) =>
      current.map((candidate) =>
        candidate.code === event.code ? event : candidate,
      ),
    );
  };

  const handleArchive = async (event) => {
    setActionCode(event.code);
    setError("");
    setStatus("");
    try {
      const token = await getToken();
      const data = await updateEventLifecycle(
        event.code,
        {
          status: "archived",
          expectedVersion: event.version,
          responseDeadline: event.responseDeadline,
        },
        token,
      );
      replaceOrganizedEvent(data.event);
      setStatus(`${event.name} was archived.`);
    } catch (err) {
      setError(err.message || "Unable to archive this event.");
    } finally {
      setActionCode("");
    }
  };

  const confirmArchive = async () => {
    const target = archiveTarget;
    await handleArchive(target);
    setArchiveTarget(null);
  };

  const handleDuplicate = async (event) => {
    const fingerprint = `${event.code}:${event.version}`;
    const idempotencyKey =
      duplicateRequestKeys.current.get(fingerprint) || newRequestKey();
    duplicateRequestKeys.current.set(fingerprint, idempotencyKey);
    setActionCode(event.code);
    setError("");
    setStatus("");
    try {
      const token = await getToken();
      const data = await duplicateEvent(
        event.code,
        {
          expectedVersion: event.version,
          idempotencyKey,
        },
        token,
      );
      duplicateRequestKeys.current.delete(fingerprint);
      setOrganized((current) => [
        data.event,
        ...current.filter((candidate) => candidate.code !== data.event.code),
      ]);
      setStatus(`${event.name} was duplicated as a new active event.`);
    } catch (err) {
      if (err.event) replaceOrganizedEvent(err.event);
      setError(err.message || "Unable to duplicate this event.");
    } finally {
      setActionCode("");
    }
  };

  const openDeletePanel = (event) => {
    setDeleteTarget(event);
    setDeleteConfirmation("");
    setDeleteRequestKey(newRequestKey());
    setError("");
    setStatus("");
  };

  const closeDeletePanel = () => {
    setDeleteTarget(null);
    setDeleteConfirmation("");
    setDeleteRequestKey("");
  };

  const handleDelete = async (submitEvent) => {
    submitEvent.preventDefault();
    if (!deleteTarget || deleteConfirmation !== deleteTarget.code) return;
    setActionCode(deleteTarget.code);
    setError("");
    setStatus("");
    try {
      const token = await getToken();
      await deleteEvent(
        deleteTarget.code,
        {
          expectedVersion: deleteTarget.version,
          idempotencyKey: deleteRequestKey,
          confirmation: deleteConfirmation,
        },
        token,
      );
      setOrganized((current) =>
        current.filter((candidate) => candidate.code !== deleteTarget.code),
      );
      setStatus(`${deleteTarget.name} was permanently deleted.`);
      closeDeletePanel();
    } catch (err) {
      if (err.event) {
        replaceOrganizedEvent(err.event);
        setDeleteTarget(err.event);
      }
      setError(err.message || "Unable to delete this event.");
    } finally {
      setActionCode("");
    }
  };

  return {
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
  };
}
