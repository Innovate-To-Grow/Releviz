export function importFrom(data) {
  return data?.import || data?.rosterImport || data || null;
}

export function count(number, singular, plural = `${singular}s`) {
  return `${number} ${number === 1 ? singular : plural}`;
}

export function people(number) {
  return count(number, "person", "people");
}

// The redesigned summary keys, with the older total/selected/valid/invalid
// keys as a fallback while the API still sends only those.
export function summaryCounts(summary) {
  const values = summary || {};
  const total = values.total || 0;
  const selected = values.selected || 0;
  const mergedDuplicates = values.mergedDuplicates ?? 0;
  return {
    ready: values.ready ?? values.valid ?? 0,
    needsFix: values.needsFix ?? values.invalid ?? 0,
    mergedDuplicates,
    skipped: values.skipped ?? Math.max(total - selected - mergedDuplicates, 0),
  };
}

export function summaryLine({ ready, needsFix, mergedDuplicates, skipped }) {
  return [
    `${ready} ready`,
    `${needsFix} ${needsFix === 1 ? "needs" : "need"} fixing`,
    `${count(mergedDuplicates, "duplicate")} merged`,
    `${skipped} skipped`,
  ].join(" · ");
}
