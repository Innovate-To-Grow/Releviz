import { useState } from "react";
import { navigateTo } from "@/lib/shared/navigation";
import { completionDestination } from "@/app/settings/destinations";

export function useProfileForm({
  user,
  updateProfile,
  completionActive,
  completionNext,
}) {
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const current = draft || {
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
  };

  const setField = (field, value) => {
    setDraft((existing) => ({ ...(existing || current), [field]: value }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await updateProfile({
        first_name: current.firstName,
        last_name: current.lastName,
      });
      setDraft(null);
      setSaved(true);
      if (completionActive) {
        navigateTo(completionDestination(completionNext));
        return;
      }
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message || "Unable to save profile.");
    }
  };

  return { saved, error, current, setField, handleSave };
}
