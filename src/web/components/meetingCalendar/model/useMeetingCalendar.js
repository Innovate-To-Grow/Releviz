import { useCalendarRange } from "@/components/meetingCalendar/model/useCalendarRange";
import { useCalendarBlocks } from "@/components/meetingCalendar/model/useCalendarBlocks";
import { useCalendarCells } from "@/components/meetingCalendar/model/useCalendarCells";
import { useCalendarPositions } from "@/components/meetingCalendar/model/useCalendarPositions";
import { useWindowPreview } from "@/components/meetingCalendar/model/useWindowPreview";
import { useCalendarScroll } from "@/components/meetingCalendar/controls/useCalendarScroll";
import { useCalendarPaint } from "@/components/meetingCalendar/controls/useCalendarPaint";
import { useCalendarFocus } from "@/components/meetingCalendar/controls/useCalendarFocus";
import { useCalendarInput } from "@/components/meetingCalendar/controls/useCalendarInput";

export function useMeetingCalendar({
  event,
  defaultMetric,
  results,
  blockedEditing,
  pickLock,
  selection,
  channel,
  now,
  showRankedWindows,
  previewWindow,
  focusColumn,
  highlightRank,
  ref,
  onSelect,
}) {
  const range = useCalendarRange({
    event,
    defaultMetric,
    results,
    blockedEditing,
    pickLock,
    selection,
    channel,
    now,
  });

  const blocksView = useCalendarBlocks({
    showRankedWindows,
    range,
    channel,
    now,
    selection,
  });

  const cellModels = useCalendarCells({
    blocksView,
    range,
    results,
    channel,
    now,
    pickLock,
  });

  const cells = useCalendarPositions({ blocksView, range, cellModels });

  const preview = useWindowPreview({
    range,
    previewWindow,
    cellModels,
    blocksView,
    focusColumn,
    cells,
  });

  const scroll = useCalendarScroll({
    highlightRank,
    blocksView,
    preview,
    range,
    ref,
    now,
  });

  const paint = useCalendarPaint({ range, cells, blockedEditing, scroll });

  const moveFocus = useCalendarFocus({ range, scroll, cells });

  const inputs = useCalendarInput({
    range,
    cells,
    cellModels,
    channel,
    results,
    event,
    onSelect,
    paint,
    scroll,
    moveFocus,
  });

  return {
    range,
    blocksView,
    preview,
    cellModels,
    cells,
    paint,
    inputs,
    scroll,
  };
}
