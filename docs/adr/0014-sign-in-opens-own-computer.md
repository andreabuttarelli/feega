# 0014 Signing in opens your own computer

## Status

Accepted, 2027-01-02.

## Decision

On a person's own computer, signing in with the same account is the confirmation. A phone, tablet
or browser signed in to it gets the chats and the whole editor at once. This replaces the earlier
rule, where the editor stayed closed until the phone popover was opened on that computer.

Teammates, guests, other accounts and a computer with phone access turned off stay out.

## Consequences

The account is as powerful as the computer: files, terminal and agents.

The Feega app signs each editor session with the key it registered on that computer, so removing
it there closes its editor and keeps it out. A request that names no device is a signed-in
browser, which covers older apps, sites and relays. Removal therefore holds against the Feega app,
not against someone who has the account.
