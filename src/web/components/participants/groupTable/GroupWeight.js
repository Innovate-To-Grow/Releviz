import { useState } from "react";
import { weightError } from "@/lib/roster/participants";
import { keyOf } from "@/components/participants/groupTable/groupState";

export function useGroupWeights({ run, onSetWeight }) {
  const [weightDrafts, setWeightDrafts] = useState({});
  const [weightErrors, setWeightErrors] = useState({});
  const commitWeight = async (group) => {
    const key = keyOf(group);
    const draft = weightDrafts[key];
    if (draft === undefined) return;
    setWeightDrafts((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    if (draft === "") return;
    const message = weightError(draft);
    if (message) {
      setWeightErrors((current) => ({ ...current, [key]: message }));
      return;
    }
    setWeightErrors((current) => ({ ...current, [key]: "" }));
    const weight = Number(draft);
    if (weight === group.weight) return;
    await run(() => onSetWeight(group, weight));
  };
  return {
    weightDrafts,
    weightErrors,
    setWeightDrafts,
    setWeightErrors,
    commitWeight,
  };
}
export function GroupWeight({ group, label, locked, empty, weights }) {
  const {
    weightDrafts,
    weightErrors,
    setWeightDrafts,
    setWeightErrors,
    commitWeight,
  } = weights;
  const key = keyOf(group);
  const mixedWeight = group.weight === null && !empty;
  const draft = weightDrafts[key];
  return (
    <td className="participants-groups-table__weight">
      <input
        type="number"
        className={`form-control form-control-sm${weightErrors[key] ? " is-invalid" : ""}`}
        aria-label={`Weight for ${label}`}
        aria-describedby={weightErrors[key] ? `${key}-weight-error` : undefined}
        min="0"
        max="1"
        step="0.05"
        placeholder={mixedWeight ? "mixed" : ""}
        value={draft ?? group.weight ?? ""}
        disabled={locked || empty}
        onChange={(event) => {
          const next = event.target.value;
          setWeightDrafts((current) => ({
            ...current,
            [key]: next,
          }));
          setWeightErrors((current) => ({
            ...current,
            [key]: "",
          }));
        }}
        onBlur={() => void commitWeight(group)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      {weightErrors[key] && (
        <span
          id={`${key}-weight-error`}
          className="small text-danger d-block"
          role="alert"
        >
          {weightErrors[key]}
        </span>
      )}
    </td>
  );
}
