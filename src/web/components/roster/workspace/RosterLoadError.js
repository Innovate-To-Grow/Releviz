import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";

export function RosterLoadError({ listing }) {
  const { error, loadRoster } = listing;

  return (
    <>
      {" "}
      {error && (
        <Alert
          variant="danger"
          role="alert"
          actions={
            <AppButton
              variant="outlined"
              size="sm"
              onClick={() => void loadRoster()}
            >
              Try again
            </AppButton>
          }
        >
          {error}
        </Alert>
      )}
    </>
  );
}
