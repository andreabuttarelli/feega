# 0012 One machine per person

## Status

Accepted, 2027-01-01. Replaces the machine per project in Feega Cloud.

## Decision

Each person has one machine and everything is inside it: chats without a project, every AI account
they connect, and all their projects as folders. There is no exception for shared projects.

It is one per person and not one per team because agents read the files of the machine they run on.
On a shared machine the agent of one person could reach the AI accounts of another.

A shared project is a copy on the machine of each person. Changes pass between copies by themselves.
When two people touch the same thing the agent merges both versions and asks when it is unsure.
Nothing is lost. The copies are not live in the same instant.

A chat never waits for the machine when Feega's AI can answer. The machine wakes when the app opens.
Until it is up the phone asks Feega's AI directly, and the conversation then moves into the machine.
An agent running on the person's own account needs the machine, because its program runs there.
Feega saves no messages on its servers, so until the move the chat is only on that phone.

## Teams and billing

A person has one machine in each team they belong to, and that team pays for it. Billing is never
per person. Every AI message and machine minute comes from the credits of the team. Inviting people
adds no credits. Who used them is recorded as a detail of the team's usage.

The plan limits how many projects one person keeps open at once. A chat without a project does not
count. When a new one needs room, the least recently used is saved and closed.

Until step 3 a shared project has one copy at a time. When a colleague opens it, the copy on the
first person's machine is saved and closed first. If it cannot be saved, nothing moves. Private files
(keys and chats) stay on the first person's machine and return when they open the project again.

## Data

The machine is the `cloud_sandboxes` row of the personal space, so billing, sleep and removal stay
there. `cloud_machine_projects` lists the other projects on it. `CLOUD_ONE_MACHINE` turns it on.

## Steps

1. One machine for chats and AI accounts, woken when the app opens, with the direct answer.
2. The person's own projects as folders in the same machine. Old machines stay until checked.
3. Shared projects as copies that exchange changes. Until then they keep a machine of their own.

## Update, 2027-01-01

Own AI accounts left Feega Cloud. One rule applies: the agent works where the project is.
On the person's computer their own Claude Code, Codex or OpenCode answers.
In Feega Cloud only Feega's AI answers, paid with the credits of the project's team.
