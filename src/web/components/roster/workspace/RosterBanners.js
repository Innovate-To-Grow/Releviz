import {
  DeadlineBanner,
  LeftOutBanner,
  NotInvitedBanner,
  ReadOnlyBanner,
} from "@/components/participants/actions/Banners";

export function RosterBanners({
  access,
  event,
  listing,
  summaryState,
  management,
  query,
  onEditDeadline,
  inviteAll,
}) {
  const { active, deadlinePassed, mutable } = access;
  const { notInvitedCount, inviteEveryoneNotInvited } = inviteAll;
  const { loaded } = listing;
  const { excludedCount } = summaryState;
  const { countingEveryone, countEveryone } = management;
  const { applyFilters } = query;

  return (
    <>
      {" "}
      {!active && <ReadOnlyBanner />}
      {deadlinePassed && (
        <DeadlineBanner
          deadline={event.responseDeadline}
          timezone={event.timezone}
          onEdit={onEditDeadline}
        />
      )}
      {mutable && event.accessMode !== "open_link" && (
        <NotInvitedBanner
          count={notInvitedCount}
          onSend={inviteEveryoneNotInvited}
        />
      )}
      {loaded && excludedCount > 0 && (
        <LeftOutBanner
          count={excludedCount}
          busy={countingEveryone}
          readOnly={!mutable}
          onShow={() => applyFilters({ included: "false" })}
          onCountEveryone={() => void countEveryone()}
        />
      )}
    </>
  );
}
