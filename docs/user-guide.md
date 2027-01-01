# User guide

How organizers and participants use Releviz, from creating an event to finalizing a meeting.

- [Create an event](#create-an-event)
- [Participants](participants.md)
- [Invitations and reminders](invitations.md)
- [Fill in availability](#fill-in-availability)
- [Organizer dashboard](organizer.md)

## Create an event

Sign in first, with either an emailed 6-digit code (which creates your account on first use) or an
email and password (set one through **Forgot password** at `/recover`). Then fill out the event form
on the home page:

- **Event Name**: the meeting title
- **Meeting Type**: In-Person (requires a location), Virtual, or Mixed
- **Time Range**: 15- or 30-minute slots; an end time earlier than the start makes an overnight
  window
- **Meeting Duration**: 15–480 minutes, a multiple of the slot size and within one time group
- **Days**: which days of the week are options (Mon–Fri by default)
- **Access**: Invite only (default) or Open link
- **Participants start as**: Available (default; people mark the times that do not work) or Busy
  (people mark the times that work)
- **Response Deadline**: optional, entered in the event's timezone. People can't respond after it;
  without one, responses stay open until you close them

**Advanced options** (folded away) holds the slot length and the automatic reminder emails, which
go out before the response deadline and so only apply to an event that has one.

New events are active immediately and accept responses as soon as participants join. Creating an
event does not send any email.

### Blocked times

Open the **Blocked times** step under the Time Table calendar: while it is open, the calendar
itself is the paint surface. Mark the parts of each day that are never available (a lunch break on
Mondays, a late start on Fridays) with the **Blocked** or **Open** brush, by clicking, dragging, or
Enter/Space from the keyboard, and save; the brush and Save sit in a bar under the calendar that
stays on screen while you paint. A mark on a weekday applies to that weekday in every week. Every
day then gets its own usable window within the event's shared start, end, and days.

Blocked slots stay visible in the schedule grid but are greyed out and cannot be painted by
participants. They count as 0 in the results, are never recommended, and cannot be finalized into.
You can change blocked times at any time without resetting responses; after finalization,
reactivate the event first.

## Participants

[Add or import participants](participants.md) to prepare your list. You can edit their details
and manage people who have no email address.

## Review before sending

[Review invitations and reminders](invitations.md) before sending them. This guide also explains
who can open the event and how to track delivery.

## Fill in availability

Each participant:

1. Signs in and clicks **Join as** (the button shows their display name).
2. Chooses **Busy**, **If needed**, or **Available** (scored 0, 0.5, and 1).
3. Paints slots on the **schedule grid** by clicking, dragging, touching, or using the keyboard.
4. Clicks **Submit Availability** when done.

If the organizer already added them, they skip **Join as** and see any schedule the organizer
entered. Their first save or submit makes the response theirs.

People without a Releviz account don't sign in at all. The invitation email carries a private link
that opens their own schedule directly: no account, no password, and no code to type or wait for.
The link is personal and grants access to that one event only, but anyone who has it can see the
event and change and submit that person's schedule, so it should not be forwarded. It works again
whenever it is opened, on the same device or another. It stops working, and shows **This invitation
link isn't active**, when the organizer changes the person's email address or replaces the whole
participant list (each files a new, unsent invitation with a new link) or when the person upgrades
to a full account. Resending an invitation sends the same link again. **Upgrade to full access** on
the schedule page still confirms the address with an emailed verification code. People who already
have a Releviz account sign in instead and use the event page, as described above.

By default every slot starts **Available**, so participants paint **Busy** over the times that do
not work. The brush starts on the opposite of the starting state, and **Mark all Available** resets
the grid. If the organizer sets **Participants start as** to Busy, slots start empty, the brush
starts on Available, and **Mark all Busy** is the reset. Changing this setting on an existing event
re-seeds only the schedules of people who have not touched theirs yet.

The grid uses color and text cues: hatched red (busy), yellow ◐ (if needed), and green ✓
(available). Virtual meetings use red, purple, and blue. Grey striped cells are blocked times: they
cannot be painted, **Apply to all** skips them, and anything marked there before the block was added
is ignored.

Participants only ever see their own schedule; group availability is visible to the organizer only.

## Organizer dashboard

Use the [organizer dashboard](organizer.md) to control response access, manage groups and weights, review results,
choose a meeting time, and finalize the event.
