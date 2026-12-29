---
title: Billing and subscription
description: What your team pays for, what the trial and a failed payment do, and how to change the plan.
sidebar:
  order: 10
---

The subscription lives in **Settings > Billing** at [oh.feega.app](https://oh.feega.app/app/settings/billing). Only the owner of the workspace changes it. Everyone else sees the status.

## What you pay for

Feega Teams is priced per editor in bands, each editor at the price of its band. Editors are the members with the owner, admin or developer role. Content editors and viewers are free, and the local editor stays free.

| Editor | Per month |
|---|---|
| 1st to 3rd | €15 |
| 4th to 10th | €13 |
| 11th to 25th | €11 |
| 26th and more | €9 |

12 editors cost €158 a month. Billing yearly takes 20% off every band. In US dollars the numbers are the same with $. Prices exclude tax.

## Who sells Feega Teams

Stripe is the merchant of record. Stripe sells the subscription to you, collects and pays VAT and sales tax in more than 80 countries, handles disputes and refund requests, and sends the receipts. The charge on your statement comes from Stripe, not from Feega.

The first subscription of a workspace has a 7-day free trial. Billing shows the days left.

## Editors and billing

The number of editors billed follows the team. Adding or promoting an editor raises it right away and Stripe charges the rest of the period. Removing or demoting an editor lowers it, with no refund for the current period. The list of billed editors on the billing page links to team management.

## Next invoice

The page shows the date of the next invoice, one line for each band your editors reach, and the subtotal, tax and total. Tax depends on your billing address, and Stripe calculates and collects it. Before you switch interval, cancel or resume, Feega shows the change: "Your next invoice goes from €158 to €1,516.80". Nothing changes until you confirm.

## Change the plan

- **Switch to annual or monthly.** The change happens at the next renewal. Until then the page shows the pending switch, and switching back cancels it.
- **Cancel.** The plan stays on until the end of the period you paid for. **Resume plan** undoes it before then.
- **Card and invoices.** **Manage billing** opens the Stripe customer portal, where you update the card and download invoices.

## When a payment fails

The page and an email tell the owner. Paid features stay on for 7 days while Stripe retries the card. After that they lock: live sharing, Cloud and extra editors stop. The free local editor never locks. Updating the card in **Manage billing** restores everything at the next successful charge.
