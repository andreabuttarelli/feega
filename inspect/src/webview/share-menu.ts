export enum ShareItem {
  Share = 'share',
  Invite = 'invite',
  Handoff = 'handoff'
}

export const SHARE_ITEM_LABEL: Record<ShareItem, string> = {
  [ShareItem.Share]: 'Share live link',
  [ShareItem.Invite]: 'Invite people',
  [ShareItem.Handoff]: 'Handoff'
};
