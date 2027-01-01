import FormField from "@/components/ui/FormField";

export function PersonWeight({ ids, draft, locked, update, p, errors }) {
  return (
    <section
      className="participants-person__section"
      aria-labelledby={`${ids}-results`}
    >
      <h3 id={`${ids}-results`} className="h6">
        In the results
      </h3>
      <div className="form-check">
        <input
          className="form-check-input"
          type="checkbox"
          id={`${ids}-included`}
          checked={draft.included}
          disabled={locked}
          onChange={(event) => update("included", event.target.checked)}
        />
        <label className="form-check-label" htmlFor={`${ids}-included`}>
          Count {p.name}&apos;s answers
        </label>
      </div>
      <FormField
        id={`${ids}-weight`}
        label="Weight"
        help={`At 0, ${p.name} counts only in the unweighted score.`}
        error={errors.weight || null}
        className="participants-person__weight"
      >
        <input
          type="number"
          className="form-control"
          inputMode="decimal"
          min="0"
          max="1"
          step="0.05"
          value={draft.weight}
          disabled={locked}
          onChange={(event) => update("weight", event.target.value)}
        />
      </FormField>
    </section>
  );
}
