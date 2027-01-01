# Participants

[User guide](user-guide.md) · [Invitations and reminders](invitations.md)

The **Participants** section of the organizer workspace is one list: each person on one row with
their name, a contact line, their groups, and one **Response** badge that says where they are, from
**Not invited** through **Invited** and **Started** to **Submitted** (all seven are listed under
[Send invitations](invitations.md#send-invitations)). The line under the heading counts people, submitted and
not submitted responses, and groups. Adding people and sending invitations are separate steps, and
nobody is emailed until you have seen the email and confirmed it: **Add and send invitation**,
**Review and send invitations** at the end of an import, **Send invitation…** (in the selection bar
or a row's **⋯** menu), and the **Email** menu all open the email review (see
[Review before sending](invitations.md#review-before-sending)). In an invite-only event a banner above the list
says how many people haven't been invited yet (see [Send invitations](invitations.md#send-invitations)). Closed,
finalized, and archived events show the list read-only until they are reactivated.

Above the list, the search box matches names, emails, phones, and groups; **Group:** narrows the
list to one group (or **No group**); and **Filter** narrows it by **Response** (one choice from
**Any**, **Submitted**, **Not submitted**, **Not invited yet**, **Sending invite**, **Invite
failed**, **Invited**, or **Started**; see [Send invitations](invitations.md#send-invitations)) and by
**Results** (**Any**, **Counted**, or **Left out**, for whether the person counts in the
results). Active filters show as chips such as **Response: Invited**, with **Clear all**, and the
counts line then reads **Showing n of N people**.

Once an active event's response deadline has passed, a banner says so: people can't be added,
invited, or changed, and your own schedule is locked, but you can still enter schedules for the
people you answer for. **Change deadline** opens the event settings in the Overview with the
**Response Deadline** field ready to edit.

## Add people

**+ Add person** opens a side panel with **Full name**, **Email**, and an optional **Phone**
(never used to contact anyone). Two actions save it:

- **Add** (or pressing Enter) puts the person on the list without sending email. The panel stays
  open with a result line and an **Open** link, so several people can be entered one after
  another; **Done** closes it.
- **Add and send invitation** adds the person the same way, then opens the review of their
  invitation above the panel. The invitation goes out only once you confirm it, and the result
  line then says it is queued. Closing the review leaves the person on the list without an
  invitation, and the result line offers **Send invitation** for later.

If the email already belongs to a Releviz account, that account is added. Until the person
responds themselves, you can still enter their schedule with **Edit schedule**. An email that is
already on the list adds nothing, and the result says so.

**Add myself** (in the empty list, or at the bottom of the add panel) puts you, the organizer, on
your own participant list under your account's name and address, and opens your schedule. Your
row reads **your name (you)** with **From your account**, and **Edit my schedule** enters or
changes your answers, which count in the results like everyone else's. You are never sent an
invitation, reminder, or final notification for your own row.

## People without an email

To add someone who has no email of their own, open **+ Add person**, enter their name and an
optional phone number, and tick **They have no email. I'll enter their schedule.** The email
field goes away and **Add** files them under your account's primary verified address (an import
can use another of your verified addresses).

These people never sign in or receive links, no invitation, reminder, or final notification is
sent for them, and you enter their availability with **Edit schedule** (the add panel offers
**Enter their schedule** straight away). Their row reads **No email · you enter their schedule**,
its **Response** badge reads **Not submitted** until you submit their schedule (then **Submitted**),
and the filing address is never shown. Several people can share your address and are told apart by
name, so give different people distinct names (for example "John Smith (Team B)"). Entering an
identical name again returns the existing row.

Typing one of your own addresses into the add panel without ticking the box is refused, with a
hint pointing to the checkbox or to **Add myself**.

## Edit or remove people

Clicking a person's name (or **Details** in the row's **⋯** menu) opens their panel, with **‹ ›**
arrows to move to the previous or next person on the page. It says how the row is answered
(invited by email, has a Releviz account, answers with their own account, no email of their own,
or your own row), offers **Edit schedule**, and groups everything about the person:

- **Contact**: **Full name**, **Email**, and **Phone**. A name can be changed for anyone whose
  schedule you still enter; a person who answers under their own account keeps their account's
  name. An email can be changed only until the person has opened their link (someone without a
  Releviz account), joined, or answered. The row then moves to the account behind the new address
  (or a new temporary identity) and keeps its name, groups, weight, and any schedule you entered;
  it gets a fresh invitation, so the row reads **Not invited**, the old link stops working, and
  any queued email to the old address is canceled. Adding an email to a person without one makes
  them an ordinary person you can invite. After saving a new address, the notice offers **Send
  invitation** for it.
- **Groups**: the person's group chips and **+ Add to group**, which opens the group picker.
- **In the results**: whether their answers are counted (**Count Ada's answers**, for someone
  called Ada) and their **Weight** (0 to 1).
- **Invitation**: the current state with **Send invitation** or **Resend**, which open the email
  review.

**Save** sends only what changed, and closing with unsaved edits asks first. If someone else
changed the row in the meantime, the row shows the latest values with **Apply again** and
**Dismiss**.

**Remove from event…** (in the row's **⋯** menu or at the bottom of the person panel) asks for
confirmation, then deletes the person along with their schedule, group memberships, and
invitation (a link already sent stops working). It waits if an email to them is being handed to
the provider at that moment. To keep someone's answers but leave them out of the results, use
**Leave out of results** instead.

## Import participants

**Import** opens a sheet that accepts `.xlsx`, `.csv`, or cells pasted from a spreadsheet, in four
steps:

1. **Source**: **Upload a file** or **Paste from a spreadsheet**, then **Continue**.
2. **Columns**: check which column fills each field. The required **Name** and **Email** columns
   and the optional **Group**, **Phone**, **Weight**, and **Included** columns are matched by
   header, singular or plural (`Group`, `Groups`, `Team`, `Organization`, `Mail`, `Tel`, ...), and
   the sheet shows what the first data row gives each field. A field with no column takes the
   default shown beside it (a default group, weight, and whether people are counted); **change**
   picks another worksheet or header row. **Preview rows** validates the sheet.
3. **Review**: every row with its status (**Ready**, **Needs fixing**, **Merged into row n**, or
   **Skipped**). Fix cells in place, untick rows to skip them, and use **Show** to see only the
   rows that need fixing. Then choose **Add and update people** (merge) or **Replace the whole
   list** (rebuild) and click **Import N people** (or **Replace the list with N people**).
   - Merging adds or updates people and keeps existing schedules and delivery history. A row's
     groups are added to the person's existing groups; an import never removes anyone from a
     group.
   - Rebuilding destructively replaces the participant list, schedules, invitations, temporary
     sessions, and pending deliveries, and everyone starts as **Not invited**. You must type the
     event code to confirm.
4. **Done**: what was imported, ending with **No invitations were sent.** When the import put
   people on the list who can be invited (those a merge added, or everyone a rebuild imported),
   **Review and send invitations (N)…** closes the sheet and opens the invitation review for
   exactly those people. **Back to participants** returns to the list without inviting anyone,
   and **Import another list** starts over.

An import never emails anyone itself. People already on the participant list are not offered an
invitation after a merge, and people without an email of their own and your own row are never
emailed at all.

Column rules:

- **group**: blank means unassigned, and `ALL` means every group, including groups created later.
  Separate several groups with `;` or `,` (for example `Faculty; Team 3`), so group names cannot
  contain either character.
- **email**: a blank email, or one of your own addresses, adds a person without an email of their
  own (see above), matched by name so re-importing the sheet updates them instead of adding
  duplicates. The review step marks these rows. A blank email needs a verified address on your
  account to file it under.
- **phone** (also `phone number`, `mobile`, `cell`, `telephone`, or `tel`): digits, spaces, and
  `+ - ( ) .`, with at least 7 digits and at most 32 characters. Phones are shown and editable in
  the person panel; Releviz never uses them to send anything.

Two rows for the same person (the same email, or the same name without an email) are combined when
they are identical or differ only in their groups; the combined row gets all of those groups.
Otherwise they are flagged as a conflicting duplicate.
