export enum SubscriptionState {
  Free = 'free',
  Trial = 'trial',
  Active = 'active',
  PastDue = 'past_due',
  Locked = 'locked',
  Canceled = 'canceled'
}

export enum SubscriptionChange {
  Interval = 'interval',
  Cancel = 'cancel',
  Resume = 'resume'
}
