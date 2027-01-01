import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";

export function RowConflict({
  columns,
  onApplyAgain,
  p,
  onDismissConflict,
  conflict,
}) {
  return (
    <tr role="row" className="participants-row__notice">
      <td role="cell" colSpan={columns}>
        <Alert
          variant="warning"
          role="status"
          actions={
            <>
              <AppButton
                size="sm"
                variant="outlined"
                onClick={() => onApplyAgain?.(p)}
              >
                Apply again
              </AppButton>
              <AppButton
                size="sm"
                variant="text"
                onClick={() => onDismissConflict?.(p)}
              >
                Dismiss
              </AppButton>
            </>
          }
        >
          {conflict.message}
        </Alert>
      </td>
    </tr>
  );
}
