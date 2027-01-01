# Invitations and reminders

[User guide](user-guide.md) · [Participants](participants.md) · [Organizer dashboard](organizer.md)

## Review before sending

Every email you send to participants opens the same two-step dialog first: invitations,
reminders, the confirmation sent when you finalize a meeting, the cancellation sent when you
reopen a finalized event, and failed emails sent again. Nothing is sent until you have passed
both steps, and closing the dialog at either step (**Cancel**, **×**, or Escape) sends nothing.
Sign-in codes and other account emails are sent without it.

1. **Review** says who gets the email and shows it exactly as the first of them receives it: the
   **From**, **To**, **Subject**, and **Attachments** (such as the calendar file) lines, then the
   email itself on the **Email** tab and its plain-text version on the **Plain text** tab. A note
   under the envelope names the person it is shown for, for example **Shown for Ada Lovelace.
   Each person gets their own private link.** In the preview that private link is a stand-in
   ending in `invitation=preview`, so it never shows anyone's real link. **Continue** is
   unavailable while the preview loads or when nobody would be emailed.
2. **Confirm** asks once more, for example **Send 3 invitations now?**, with the subject and the
   number of recipients. **Back** returns to the review, and the send button (**Send 3
   invitations**) sends. Emails go out right away and can't be recalled. If sending fails, the
   dialog stays on this step with the error, so you can try again or go back.

## Send invitations

Invitations go to a selection or to everyone still uninvited:

- Tick people in the list (the header checkbox selects the page, and **Select all N matching**
  extends that to everyone matching the filter), then click **Send invitation…** in the selection
  bar. One person's **⋯** menu has **Send invitation** or **Resend invitation** too.
- The **Email** menu offers **Invite everyone not invited yet (N)…**. In an invite-only event the
  Participants list also says so above the list, as long as anyone is left: **N people haven't been
  invited yet. Nobody is emailed until you send invitations.** Its **Send invitations…** does the
  same, and the notice goes away once everyone is invited. Open link events don't show it, since
  the link works without an invitation, and neither does a list that can't be changed.
- **Add and send invitation** in the add panel, and **Review and send invitations (N)…** at the
  end of an import, invite the people just added.

Each of these opens the [review](#review-before-sending). It says who gets an invitation now, who
was already invited (tick **Email them again too** to include them; a resend keeps any custom
message), who has no email of their own, and who is being emailed right now, above the invitation
the first of them gets. **Send N invitations** on the confirmation step sends them. Sending
returns as soon as the invitation jobs are queued: a notice counts what was queued and skipped,
with **View progress**, and the delivery card at the top of the workspace follows the run.

The **Response** badge on each row is the one place that says where a person is. It shows the
first of these that applies, and the **Response** filter offers the same stages:

- **Submitted**: their response is in, whether they submitted it or you did for them. This wins
  over every invitation stage below, so someone you answered for before ever emailing them reads
  **Submitted**: the notice above the list still counts them until they are invited, and their
  person panel's **Invitation** section says **Not sent**.
- **Not submitted**: a person who is never invited (someone without an email of their own, or your
  own row) and has not submitted.
- **Invite failed**: the provider refused their latest invitation email for good. The delivery
  card's **Show failed** filters the list to these people. **Retry failed recipients** opens the
  review with how many failed emails will be sent again and the first of them exactly as it was
  written; failed emails the event has moved past (to someone since removed, for a meeting time
  since changed, or for an event no longer active) are canceled instead. **Send N again** on the
  confirmation step queues them.
- **Sending invite…**: their latest invitation email is queued or being handed to the provider.
- **Started**: after the email, the person joined or saved a response of their own, and it is not
  submitted (a response they took back to a draft counts too). Opening the link is not enough, and
  a response you enter for them does not count.
- **Invited**: emailed, including people who have opened their link. Opening the link does not
  make them **Started**.
- **Not invited**: no email yet. These people get no reminders until they are invited. In an
  open-link event nobody needs an invitation, so someone who joined with the event code and has
  not submitted reads **Not submitted** instead.

In the **Response** filter, **Not submitted** lists everyone who has not submitted, whatever their
invitation stage. **Not invited yet**, **Invited**, and **Started** list the people at that stage
who have not submitted. A person counts as not invited until their first email is delivered, so
**Not invited yet** also lists people whose first email reads **Sending invite…** or **Invite
failed**, and people who are never invited (or, in an open-link event, joined with the event code),
whose badge reads **Not submitted**. **Sending invite** and **Invite failed** look only at the
latest invitation email, so they can include someone whose badge already reads **Submitted**, and
a resend that fails shows **Invite failed** over the earlier **Invited** or **Started**.

The delivery card counts recipients that are sent, queued, or failed. It keeps itself current
while recipients are queued (only while the tab is visible), stops once everyone is sent or
failed, and can then be dismissed.

## Reminders

**Send reminders (N)…** in the **Email** menu emails everyone who was invited and has not
submitted. It opens the [review](#review-before-sending) with how many get a reminder, how many
were already reminded for this deadline and are skipped, and the reminder the first of them gets;
**Send N reminders** on the confirmation step sends them. People never invited, people without an
email, and you are skipped, as is anyone already reminded since the deadline was set. A response
you submitted for someone counts as submitted. The menu also says when the next automatic
reminder goes out (**Next automatic reminder: date**) or that **Reminders are off**. While
reminders are turned off in the event settings, **Send reminders** is unavailable too. Automatic
reminders go out on their schedule without a review.

## Who can open an event

Invite-only events are visible only to the organizer, existing participants, invited people opening
their emailed private link (see [Fill in availability](user-guide.md#fill-in-availability)), and signed-in
accounts whose verified email matches an invitation. Open-link events let anyone join with the
event code, up to the 1,000-person limit.
