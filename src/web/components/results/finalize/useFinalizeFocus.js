import { useEffect, useRef, useState } from "react";

function focusIsInFinalize() {
  if (typeof document === "undefined") return false;
  const section = document.getElementById("organizer-finalize");
  return Boolean(section?.contains(document.activeElement));
}

export function useFinalizeFocus({
  finalized,
  finalizeDialog,
  confirming,
  setFinalizeDialog,
  handOffFocusRef,
}) {
  const downloadRef = useRef(null);

  // Finalizing swaps the review workspace (and, above it, the Recommended
  // and Other times lists) for the confirmed meeting. Focus that was in
  // Finalize when that happened (this tab's Finalize meeting, or a chip when
  // the meeting was finalized elsewhere) would drop to the page: it moves to
  // the Download button instead. Focus anywhere else is never moved.
  const [seenFinalized, setSeenFinalized] = useState(finalized);
  const [focusWasInside, setFocusWasInside] = useState(false);
  if (finalized !== seenFinalized) {
    setSeenFinalized(finalized);
    // Read before the swap commits: the focused control is still there. The
    // review dialog is drawn on the page body, so focus in it counts as
    // focus in Finalize. A meeting finalized elsewhere while the dialog is
    // open closes it: its Finalize would now be refused.
    const dialogOpen = finalizeDialog !== null;
    setFocusWasInside(finalized && (dialogOpen || focusIsInFinalize()));
    if (finalized && dialogOpen && !confirming) setFinalizeDialog(null);
  }
  useEffect(() => {
    if (!finalized || !(handOffFocusRef.current || focusWasInside)) return;
    handOffFocusRef.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) downloadRef.current?.focus();
  }, [finalized, focusWasInside, handOffFocusRef]);

  return downloadRef;
}
