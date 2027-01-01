import { useToasts } from "@/components/participants/actions/Toasts";

export function useRosterToasts() {
  const { toasts, push: pushToast, dismiss: dismissToast } = useToasts();

  const toastSuccess = (message, action = null) =>
    pushToast({ tone: "success", message, action });
  const toastFailure = (message) => pushToast({ tone: "danger", message });

  return { pushToast, toastSuccess, toastFailure, toasts, dismissToast };
}
