# Organizer dashboard

[User guide](user-guide.md) · [Participants](participants.md) · [Invitations and reminders](invitations.md)

Open the organizer view from the account that created the event. It is one page with three
sections, **Overview**, **Time Table**, and **Participants**; finalizing is a step inside the Time
Table.

## Event status

An event is **active**, **closed**, **finalized**, or **archived**, and the line at the top of the
page says which in plain words, next to the buttons that change it:

- **Close responses** stops people from submitting or changing schedules and makes the participant
  list read-only. You can still pick and finalize a time. Invitation and reminder emails still
  waiting to go out are canceled and automatic reminders stop.
- **Archive event** (from an active, closed, or finalized event) makes the event read-only and
  moves it to **Archived** on your dashboard. An archived event that had a confirmed meeting keeps
  it, and nobody is emailed until you reactivate the event.
- **Reactivate event** opens a closed, finalized, or archived event again. Reopening one with a
  confirmed meeting cancels the meeting and emails the people the confirmation reached, after you
  have reviewed that email (see [Time Table and finalizing](#time-table-and-finalizing)).

Closing and archiving ask for confirmation first and say what they do; nobody is emailed about
either. The **Archive** button on the account dashboard asks the same question. When an active
event's response deadline passes, the line says people can no longer respond and offers **Change
deadline**, which opens the event settings in the Overview with the **Response Deadline** field
ready to edit; the same button is on the Participants banner. An active event needs a deadline in
the future or none, so reactivating an event whose deadline has passed removes it, says so, and
offers **Set a new deadline**.

## Editing the event

**Edit event** in the Overview opens the event settings in place. The **Response Deadline** is
entered in the event's timezone, which the field says. Changing the days, time window, slot length,
or timezone gives everyone a fresh schedule for the new grid, because their old marks no longer
line up. Invitations and membership stay. If anyone has submitted or painted availability, the
editor first asks you to confirm **Schedule changes require a response reset** and says how many
people will lose theirs; people who have only joined or left the starting schedule untouched are not
counted, and when nobody has answered anything the change saves straight away. Every other setting
(name, location, meeting type, duration, access, deadline, reminders) saves without touching
anyone's answers.

## Participants and schedules

- Search and filter the participant list (50 rows per page by default, up to 100).
- Enter, save, or submit anyone's schedule with **Edit schedule** (on the row or in the person
  panel) while the event is active. For people without an email and temporary people this is
  always possible. For someone with a full account, it is possible until they respond themselves
  (join, save or submit their own response, or upgrade a temporary identity to a full account);
  after that the row shows **Answers themselves** and only they can change their answers.
  Conflicting edits are never silently overwritten: the editor asks you to reload the latest
  response. Saving a submitted response as a draft asks first, since it leaves the results until
  it is submitted again. Someone who is left out of the results keeps an editable schedule, which
  counts once you **Count them again**.

## Groups

Groups are labels for filtering and for changing many people at once; results use each person's
weight and whether they count. Create one from the **Group:** menu (**+ New group**), inside the
group picker, or in the **Groups** panel (**Manage groups…**), even before anyone is on the list.

- To change one person's groups, open their panel and use **+ Add to group**.
- To change many at once, select them and click **Groups…** in the selection bar. The picker
  shows each group with how many of the selected people are in it: tick a group to add everyone,
  untick it to remove everyone, and leave a mixed box alone to keep things as they are. **Every
  group, including groups added later** puts people in every group, present and future.
- The **Groups** panel lists every group with its head count, shared **Weight** (blank when
  mixed), and how many of its people are **Counted**, plus the people in **No group**. A group's
  menu offers **Select these N people**, **Rename**, **Count only this group…**, and **Delete
  group…** (the group's people stay on the participant list).

## Weights and inclusion

Each person has a weight between 0 and 1 and either counts in the results or is left out. Rows
show **Weight w** when the weight is not 1 and **Left out of results** when the person is not
counted, and a banner above the list counts everyone left out, with **Show them** and **Count
everyone again**. Leaving someone out changes only the results: they can still save and submit
their schedule, and it counts as soon as they are counted again.

- One person: **Leave out of results** or **Count in results** in the **⋯** menu, or the **In the
  results** section of their panel.
- A selection: **More** in the selection bar offers **Set weight…**, **Count in results**, and
  **Leave out of results**. A change to more than a page of people, or to everyone matching the
  filter, is confirmed first.
- A group: the **Groups** panel's **Weight** field and **Counted** box apply to everyone in the
  group. **Count only this group…** leaves everyone else out without touching weights, to show
  that group's best times; **Count everyone again** brings everyone back.
- People in several groups follow the most recent change.

## Time Table and finalizing

The Time Table shows the meeting-time calendar, with two collapsible steps under it, both closed by
default: **Blocked times** (see above) and **Finalize**. Picking a time on the calendar opens
Finalize. Inside Finalize:

- **Recommended times** lists the recommended windows of the meeting's length as chips, each with
  the weighted share of the group who could attend all of it. The calendar outlines them only while
  the list is open, and pointing at a chip highlights its time.
- **Other times** picks any open time, recommended or not: choose a day (weekly events offer the
  next four weeks, a week at a time), then click one of its start times, shown with its weighted
  share and the rank when the time is also recommended. A recommended time shows its exact share,
  the one on its chip under Recommended times; any other time shows up to its lowest slot's share,
  since the share who can attend all of it can only be lower.

While either list is open and in view, the calendar stays pinned under the section nav (on screens
with room for it, with a shorter grid; scrolled past the lists, it goes with the page). Opening
Other times or browsing its days takes the calendar to that day and highlights its column, and the
time under the pointer or focus is drawn on the calendar before it is picked.

Recommended times are ranked by weighted availability, then unweighted availability, then the
number of fully available people, then time order. For a window spanning several slots, each
person's score is their lowest availability in that window. The weighted score is
`sum(person_score * weight) / sum(positive weights)` over included people who have submitted; people
with weight zero still count toward the unweighted score. There are no required participants.

The list is as long as the good options are, at most ten: a window is listed only if someone with a
weight above 0 can attend all of it, it scores at least half of the best window, and it shares no
slot with a better listed window in the same format (so a long free stretch tiles into separate
hours). The list says why it ends where it does, points to **Other times** when it stops at ten or
before the next option would fall under half of the best, and an empty list names the reason (no
responses yet, nobody free for a whole window, no upcoming times). Results cached under an older
ranking rule are recomputed on the next read.

On the meeting-time calendar, a cell's percentage is the share of counted responses free in that one
slot (a cell says so when read out, and the legend says "free in a slot"). A meeting covers several
slots and counts each person by their lowest slot in it, so a recommended time's share can be lower
than the shading of the cells it covers; a window picked on the calendar that is not recommended is
summarized as "Up to" its lowest slot's share for the same reason. Blocked times are hatched, show
no percentage, and cannot be picked.
An open slot whose meeting window would run into a blocked time shows its percentage but cannot
start a meeting. Until at least one response is counted the calendar is not shaded at all (a wall of
0% would read as "nobody is free" when nobody has answered), and says so under the calendar; any
window can still be picked, and its summary says that no responses have been counted yet.

**Finalize** fixes one continuous meeting time, emails an iCalendar invitation to participants, and
offers the calendar file for download. As soon as a window is picked, Finalize counts who could
attend it (available, partial, unavailable, unanswered and left out of the results) and lists each
person below the counts: **Fully available**, **Available if needed** (free for all of it, but only
if needed somewhere), **Available for part of it**, or **Not available** for people who answered,
and **Not submitted** or the reason someone was left out for the rest. It says when that reading is
current and reads it again whenever the results change; **Finalize meeting** waits for it, and a
failed reading offers **Try again**. The **Location or meeting link** you type stays put while you
compare other times.

Then click **Finalize meeting**: it asks what the confirmation would say for the meeting as it
stands, location included, and the [review](invitations.md#review-before-sending) counts the invited people who
will receive the confirmation and shows the one the first of them gets, for the picked time and with
its calendar file attached. Nothing is finalized until **Finalize and send N emails** on the
confirmation step, and it finalizes exactly the meeting that was reviewed. Only people who were sent
an invitation get the confirmation; when nobody was, the review says no confirmation emails will be
sent, and **Finalize meeting** on the confirmation step finalizes without emailing anyone. Once a
meeting is finalized, picking is locked until the event is reactivated: Finalize shows the confirmed
meeting without the two lists, and the calendar draws the confirmed meeting alone and ignores
clicks.

Reactivating a finalized event (**Reactivate event**) cancels the meeting and emails a matching
cancellation to everyone the confirmation reached. That email is reviewed first in the same way,
and the event reopens only with **Reopen and send N emails**. When nobody received the
confirmation, it reopens at once.

While new responses are being processed, the Time Table says it is updating and keeps showing the
last calculated results; the notice goes away by itself once they are current. A calculation that
fails is retried automatically, and the last calculated results stay on screen meanwhile.

## Live updates

The workspace updates itself; there is no Refresh button. While the tab is visible it holds one
event stream open (`GET /events/stream`, Server-Sent Events), and the server announces every change
to the event: a participant saving, an email being sent, results being recomputed, or an edit made
in another session. Each announcement arrives well under a second after the change and reloads just
the parts of the workspace that changed, without disturbing a selected time, a selection, unsaved
edits in a panel, or an open drawer. A check once a minute remains as a safety net, and a check
that fails is retried within seconds.

When the stream is unavailable (local development on SQLite, a proxy that buffers responses, or the
`LIVE_STREAM_ENABLED=0` switch) the workspace falls back to checking on its own. While the event is
active it checks about every 3 seconds while things are changing and slows to every 15 seconds when
idle. While the event is closed, finalized, or archived it checks every 15 seconds, slowing to once
a minute, which is enough to notice a reactivation made elsewhere. Either way it checks immediately
when you return to the tab, the window regains focus, or you reconnect. While the event is active
the header shows a **Live** badge with the last update time, or **Live updates paused** with the
reason if a check fails; checking continues on its own.
