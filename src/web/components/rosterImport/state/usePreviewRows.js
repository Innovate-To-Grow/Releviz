import { useState } from "react";
import { configureRosterImport, fetchRosterImportRows } from "@/lib/api/roster";
import { importFrom } from "@/components/rosterImport/state/summary";
import { matchesShow } from "@/components/rosterImport/preview/rowStatus";

const PAGE_SIZE = 50;

export function usePreviewRows({ event, sheet, session, getToken }) {
  const { setRecord, record } = sheet;
  const { setError, setBusy, failWith } = session;

  const [rows, setRows] = useState([]);
  const [rowDrafts, setRowDrafts] = useState({});
  const [rowsEdited, setRowsEdited] = useState(false);
  const [pagination, setPagination] = useState(null);
  const [show, setShow] = useState("all");

  const loadRows = async (importRecord, page, token, showValue = show) => {
    const data = await fetchRosterImportRows(
      event.code,
      importRecord.id,
      {
        page,
        pageSize: PAGE_SIZE,
        show: showValue === "all" ? undefined : showValue,
      },
      token,
    );
    setRecord(importFrom(data) || importRecord);
    // The page is filtered here too, so an API that ignores `show` still
    // shows only the rows asked for.
    setRows((data.rows || []).filter((row) => matchesShow(row, showValue)));
    setRowDrafts({});
    setPagination(
      data.pagination || {
        page,
        pageSize: PAGE_SIZE,
        total: data.rows?.length || 0,
        pages: 1,
      },
    );
  };

  const applyRowUpdates = async (rowUpdates, fallback) => {
    setError("");
    setBusy(true);
    try {
      const token = await getToken();
      const data = await configureRosterImport(
        event.code,
        record.id,
        { rowUpdates },
        token,
      );
      setRowsEdited(true);
      await loadRows(importFrom(data), pagination?.page || 1, token);
      return true;
    } catch (requestError) {
      failWith(requestError, fallback);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const updateRow = (row, updates) =>
    applyRowUpdates([{ id: row.id, ...updates }], "Unable to update this row.");

  const selectPage = (selected) =>
    applyRowUpdates(
      rows.map((row) => ({ id: row.id, selected })),
      "Unable to update these rows.",
    );

  const changePage = (page) => {
    setError("");
    setBusy(true);
    getToken()
      .then((token) => loadRows(record, page, token))
      .catch((requestError) =>
        failWith(requestError, "Unable to load this page."),
      )
      .finally(() => setBusy(false));
  };

  const changeShow = (value) => {
    setShow(value);
    setError("");
    setBusy(true);
    getToken()
      .then((token) => loadRows(record, 1, token, value))
      .catch((requestError) =>
        failWith(requestError, "Unable to load these rows."),
      )
      .finally(() => setBusy(false));
  };

  const selectedOnPage = rows.filter((row) => row.selected).length;
  const allOnPageSelected = rows.length > 0 && selectedOnPage === rows.length;

  return {
    rows,
    setRows,
    rowDrafts,
    setRowDrafts,
    rowsEdited,
    setRowsEdited,
    setPagination,
    show,
    setShow,
    loadRows,
    updateRow,
    selectPage,
    changeShow,
    selectedOnPage,
    allOnPageSelected,
    pagination,
    changePage,
  };
}
