export enum ShareItem {
  Share = 'share',
  Invite = 'invite',
  Handoff = 'handoff',
  Phone = 'phone'
}

export enum ShareLook {
  Label = 'label',
  Icon = 'icon',
  Round = 'round'
}

export const SHARE_ITEM_LABEL: Record<ShareItem, string> = {
  [ShareItem.Share]: 'Share project',
  [ShareItem.Invite]: 'Invite people',
  [ShareItem.Handoff]: 'Hand off to client',
  [ShareItem.Phone]: 'Your phone'
};
