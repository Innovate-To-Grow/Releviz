import { useId, useMemo, useRef, useState } from "react";
import { parsePastedTable } from "@/lib/rosterImport/pasteTable";
import { SOURCE_TABS } from "@/components/rosterImport/steps/phases";

export function useImportSource() {
  const [sourceType, setSourceType] = useState("file");
  const [file, setFile] = useState(null);
  const [pastedText, setPastedText] = useState("");
  const [sourceRows, setSourceRows] = useState(null);

  const sourceTabsId = useId();

  const sourceTabRefs = useRef({});

  const pasted = useMemo(() => parsePastedTable(pastedText), [pastedText]);

  const selectSourceType = (nextSource, { focus = false } = {}) => {
    setSourceType(nextSource);
    if (focus) sourceTabRefs.current[nextSource]?.focus();
  };

  const handleSourceTabKeyDown = (keyEvent) => {
    const sources = SOURCE_TABS.map((tab) => tab.key);
    const currentIndex = sources.indexOf(sourceType);
    let nextIndex;
    if (keyEvent.key === "ArrowRight" || keyEvent.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % sources.length;
    } else if (keyEvent.key === "ArrowLeft" || keyEvent.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + sources.length) % sources.length;
    } else if (keyEvent.key === "Home") {
      nextIndex = 0;
    } else if (keyEvent.key === "End") {
      nextIndex = sources.length - 1;
    } else {
      return;
    }
    keyEvent.preventDefault();
    selectSourceType(sources[nextIndex], { focus: true });
  };

  return {
    sourceType,
    file,
    setFile,
    pastedText,
    setPastedText,
    sourceRows,
    setSourceRows,
    sourceTabsId,
    sourceTabRefs,
    pasted,
    selectSourceType,
    handleSourceTabKeyDown,
  };
}
