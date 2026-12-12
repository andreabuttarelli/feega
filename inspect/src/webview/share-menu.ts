export enum ShareItem {
  Share = 'share',
  Invite = 'invite',
  Handoff = 'handoff'
}

export enum ShareLook {
  Label = 'label',
  Icon = 'icon'
}

export const SHARE_ITEM_LABEL: Record<ShareItem, string> = {
  [ShareItem.Share]: 'Share live link',
  [ShareItem.Invite]: 'Invite people',
  [ShareItem.Handoff]: 'Handoff'
};
