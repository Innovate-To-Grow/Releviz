import { useState } from "react";
import { sendReminders } from "@/lib/api/events";
import {
  reminderDeliveryRequest,
  reminderResultMessage,
} from "@/components/roster/delivery/deliveryRequests";

export function useRosterReminders({
  getToken,
  event,
  notices,
  dialogs,
  onDeliveryRequestChange,
}) {
  const { pushToast, toastFailure, toastSuccess } = notices;
  const { setReminderDialog, reminderDialog } = dialogs;

  const [reminderBusy, setReminderBusy] = useState(false);

  const previewReminders = async () => {
    if (reminderBusy) return;
    setReminderBusy(true);
    try {
      const token = await getToken();
      const data = await sendReminders(event.code, { preview: true }, token);
      // The preview's count ignores the reminders setting, but a run with
      // reminders off queues nobody, so it is not offered. An older reply
      // without the flag defers to the event on screen.
      if (!(data?.remindersEnabled ?? event.remindersEnabled)) {
        pushToast({
          tone: "warning",
          sticky: true,
          message:
            "Reminders are off for this event, so nobody would be emailed. Turn them on in the event settings first.",
        });
        return;
      }
      setReminderDialog({ preview: data, busy: false, error: "" });
    } catch (requestError) {
      toastFailure(
        requestError.message || "Unable to check who can be reminded.",
      );
    } finally {
      setReminderBusy(false);
    }
  };

  // A failed run keeps the dialog open on its confirmation, with the error.
  const confirmReminders = async () => {
    setReminderDialog((current) => ({ ...current, busy: true, error: "" }));
    try {
      const token = await getToken();
      const data = await sendReminders(
        event.code,
        { idempotencyKey: crypto.randomUUID() },
        token,
      );
      const request = reminderDeliveryRequest(data);
      onDeliveryRequestChange?.(request);
      toastSuccess(reminderResultMessage(data));
      setReminderDialog(null);
    } catch (requestError) {
      setReminderDialog((current) =>
        current
          ? {
              ...current,
              busy: false,
              error: requestError.message || "Unable to queue reminders.",
            }
          : current,
      );
    }
  };

  const reminderCount = Number(reminderDialog?.preview?.wouldEnqueue ?? 0);
  const reminderSample =
    reminderDialog?.preview?.sample?.name ||
    reminderDialog?.preview?.sample?.email;

  return {
    reminderBusy,
    previewReminders,
    confirmReminders,
    reminderCount,
    reminderSample,
  };
}
