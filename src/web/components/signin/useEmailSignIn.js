import { codeRequest } from "./codeRequest";
import { useEffect, useRef, useState } from "react";
import useCodeResendCooldown from "@/components/auth/useCodeResendCooldown";
import { useAuth } from "@/components/auth/AuthContext";
import { EMAIL_PATTERN } from "@/lib/account/email";
import { navigateTo } from "@/lib/shared/navigation";
import { destinationAfterAuthentication } from "@/components/signin/destination";

export function useEmailSignIn({ initialStatus, next }) {
  const {
    user,
    login,
    requestEmailAuthCode,
    verifyEmailAuthCode,
    loading: authLoading,
    nextStep,
    requiresProfileCompletion,
  } = useAuth();
  const redirectStarted = useRef(false);
  const codeRequestPending = useRef(false);
  const [mode, setMode] = useState("code");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState({});
  const [status, setStatus] = useState(initialStatus);
  const [loading, setLoading] = useState(false);

  const recipient = (sentEmail || email).trim().toLowerCase();
  const { secondsRemaining, startCooldown } = useCodeResendCooldown(recipient);

  useEffect(() => {
    if (authLoading || !user || redirectStarted.current) return;
    redirectStarted.current = true;
    navigateTo(
      destinationAfterAuthentication(next, {
        next_step: nextStep,
        requires_profile_completion: requiresProfileCompletion,
      }),
    );
  }, [authLoading, next, nextStep, requiresProfileCompletion, user]);

  const clearFeedback = () => {
    setError("");
    setFieldError({});
    setInfoMessage("");
  };

  const cannotRequestCode = () =>
    loading || secondsRemaining > 0 || authLoading || redirectStarted.current;

  const sendCode = async (address) => {
    if (codeRequestPending.current || secondsRemaining > 0) return;
    codeRequestPending.current = true;
    setLoading(true);
    try {
      const response = await requestEmailAuthCode(codeRequest(address, next));
      startCooldown(address.toLowerCase(), response?.resend_after ?? 60);
      setInfoMessage(
        typeof response?.message === "string" ? response.message : "",
      );
      setSentEmail(address);
    } catch (err) {
      if (err.status === 429) {
        startCooldown(address.toLowerCase(), err.retryAfterSeconds ?? 60);
        // A code from an earlier request may still be usable while resending
        // is limited, including when this page was just reopened.
        setSentEmail(address);
      }
      setError(err.message || "Unable to send a verification code.");
    } finally {
      codeRequestPending.current = false;
      setLoading(false);
    }
  };

  const handleCodeRequest = (event) => {
    event.preventDefault();
    if (cannotRequestCode()) return;
    clearFeedback();
    setStatus("");
    const address = email.trim();
    if (!EMAIL_PATTERN.test(address)) {
      setFieldError({ email: "Please enter a valid email address." });
      return;
    }
    sendCode(address);
  };

  const resendCode = () => {
    if (cannotRequestCode()) return;
    clearFeedback();
    sendCode(sentEmail);
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (authLoading || redirectStarted.current) return;
    clearFeedback();
    setStatus("");
    setLoading(true);
    try {
      const data = await verifyEmailAuthCode({ email: sentEmail, code });
      redirectStarted.current = true;
      navigateTo(destinationAfterAuthentication(next, data));
    } catch (err) {
      setError(err.message || "Unable to verify the code.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    if (authLoading || redirectStarted.current) return;
    clearFeedback();
    setStatus("");
    if (!email.trim()) {
      setFieldError({ email: "Please enter your email." });
      return;
    }
    if (!password) {
      setFieldError({ password: "Please enter your password." });
      return;
    }
    setLoading(true);
    try {
      const data = await login({ email: email.trim(), password });
      redirectStarted.current = true;
      navigateTo(destinationAfterAuthentication(next, data));
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setPassword("");
    setCode("");
    setSentEmail("");
    clearFeedback();
  };

  const backToEmail = () => {
    setSentEmail("");
    setCode("");
    clearFeedback();
  };

  const enterExistingCode = () => {
    setSentEmail(email.trim());
    clearFeedback();
  };

  const updateCode = (event) => {
    setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
    setError("");
  };

  const updateEmail = (event) => {
    setEmail(event.target.value);
    clearFeedback();
  };

  return {
    user,
    authLoading,
    mode,
    email,
    password,
    setPassword,
    code,
    sentEmail,
    infoMessage,
    error,
    fieldError,
    status,
    loading,
    clearFeedback,
    handleCodeRequest,
    resendCode,
    secondsRemaining,
    enterExistingCode,
    handleVerify,
    handlePasswordSubmit,
    switchMode,
    backToEmail,
    updateCode,
    updateEmail,
  };
}
