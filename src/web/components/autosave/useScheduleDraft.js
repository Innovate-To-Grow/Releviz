import { useState, useRef } from "react";

export function useScheduleDraft() {
  const [scheduleInperson, setScheduleInperson] = useState([]);
  const [scheduleVirtual, setScheduleVirtual] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const [draftSaveState, setDraftSaveState] = useState("idle");
  const [draftSaveError, setDraftSaveError] = useState("");
  const [saveConflict, setSaveConflict] = useState(null);

  // Reads and writes can finish before React commits the latest paint stroke.
  // Keep the working arrays and the version used to save them together.
  const bufferRef = useRef({
    version: null,
    inperson: [],
    virtual: [],
    dirty: false,
    timer: null,
    inFlight: null,
    pending: false,
    runner: null,
    saveState: "idle",
    setSubmitted,
    setState: setDraftSaveState,
    setError: setDraftSaveError,
    setConflict: setSaveConflict,

    setInperson(values) {
      this.inperson = values;
      setScheduleInperson(values);
    },
    setVirtual(values) {
      this.virtual = values;
      setScheduleVirtual(values);
    },
    restore(participant, inperson, virtual) {
      this.version = participant.version;
      this.setInperson(inperson);
      this.setVirtual(virtual);
      this.dirty = false;
      this.pending = false;
      setSubmitted(Boolean(participant.submitted));
      setDraftSaveState(participant.submitted ? "submitted" : "saved");
      setDraftSaveError("");
      setSaveConflict(null);
    },
    clear() {
      if (this.timer) window.clearTimeout(this.timer);
      this.timer = null;
      this.dirty = false;
      this.pending = false;
      this.saveState = "idle";
      setDraftSaveState("idle");
      setDraftSaveError("");
      setSaveConflict(null);
    },
  });
  return {
    bufferRef,
    draft: {
      scheduleInperson,
      scheduleVirtual,
      submitted,
      draftSaveState,
      draftSaveError,
      saveConflict,
    },
  };
}
