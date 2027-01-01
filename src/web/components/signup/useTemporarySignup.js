import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { startTemporaryUpgradeRegistration } from "@/lib/api/auth";
import { fetchTempAccessSession } from "@/lib/api/tempAccess";
import { navigateTo } from "@/lib/shared/navigation";

const MISSING_UPGRADE_CODE_MESSAGE =
  "This upgrade link is incomplete. Reopen the event from your temporary access link.";

export function useTemporarySignup({ searchParams, next }) {
  const upgradeMode = true;
  const upgradeEventCode = (searchParams.get("code") || "").trim();
  const upgradeSessionKey = upgradeMode
    ? `temporary:${upgradeEventCode}`
    : "regular";
  const { verifySignup, loading: authLoading } = useAuth();
  const [step, setStep] = useState("details");
  const [upgradeSession, setUpgradeSession] = useState({
    key: upgradeSessionKey,
    state: upgradeMode
      ? upgradeEventCode
        ? "loading"
        : "error"
      : "not-required",
    email: "",
    error: upgradeMode && !upgradeEventCode ? MISSING_UPGRADE_CODE_MESSAGE : "",
  });
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    passwordConfirm: "",
    code: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const currentUpgradeSession =
    upgradeSession.key === upgradeSessionKey
      ? upgradeSession
      : {
          key: upgradeSessionKey,
          state: upgradeMode
            ? upgradeEventCode
              ? "loading"
              : "error"
            : "not-required",
          email: "",
          error:
            upgradeMode && !upgradeEventCode
              ? MISSING_UPGRADE_CODE_MESSAGE
              : "",
        };
  const upgradeSessionState = upgradeMode
    ? currentUpgradeSession.state
    : "not-required";
  const upgradeSessionError = upgradeMode ? currentUpgradeSession.error : "";
  const registrationEmail = upgradeMode
    ? currentUpgradeSession.email
    : form.email;
  const upgradeReady = !upgradeMode || upgradeSessionState === "ready";

  useEffect(() => {
    if (!upgradeMode || !upgradeEventCode) return;

    let active = true;

    async function loadTemporaryIdentity() {
      try {
        const payload = await fetchTempAccessSession(upgradeEventCode);
        const session =
          payload?.session && typeof payload.session === "object"
            ? payload.session
            : payload;
        const email = String(session?.email || "").trim();
        if (!email) throw new Error("Temporary access response is incomplete.");
        if (!active) return;
        setUpgradeSession({
          key: upgradeSessionKey,
          state: "ready",
          email,
          error: "",
        });
      } catch {
        if (!active) return;
        setUpgradeSession({
          key: upgradeSessionKey,
          state: "error",
          email: "",
          error:
            "We could not verify this temporary session. Reopen your event access link and try again.",
        });
      }
    }

    void loadTemporaryIdentity();
    return () => {
      active = false;
    };
  }, [upgradeEventCode, upgradeMode, upgradeSessionKey]);

  const setField = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const registrationDetails = () => ({
    password: form.password,
    password_confirm: form.passwordConfirm,
    first_name: form.firstName,
    last_name: form.lastName,
  });

  const submitDetails = async (event) => {
    event.preventDefault();
    if (authLoading) return;
    setError("");
    if (!upgradeReady) {
      setError(
        "Temporary access must be verified before you can create a full account.",
      );
      return;
    }
    if (form.password !== form.passwordConfirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await startTemporaryUpgradeRegistration(
        upgradeEventCode,
        registrationDetails(),
      );
      setStep("code");
    } catch (err) {
      setError(err.message || "Unable to start registration.");
    } finally {
      setLoading(false);
    }
  };

  const submitCode = async (event) => {
    event.preventDefault();
    if (authLoading) return;
    setError("");
    setLoading(true);
    try {
      const verification = {
        email: registrationEmail,
        code: form.code,
        registration: registrationDetails(),
      };
      const data = await verifySignup(verification);
      if (
        data?.requires_profile_completion ||
        data?.next_step === "complete_profile"
      ) {
        navigateTo(
          `/settings?complete_profile=1&next=${encodeURIComponent(next)}`,
        );
      } else {
        navigateTo(next);
      }
    } catch (err) {
      setError(err.message || "Unable to verify code.");
    } finally {
      setLoading(false);
    }
  };

  return {
    upgradeMode,
    authLoading,
    step,
    form,
    error,
    loading,
    upgradeSessionState,
    upgradeSessionError,
    registrationEmail,
    upgradeReady,
    setField,
    submitDetails,
    submitCode,
  };
}
