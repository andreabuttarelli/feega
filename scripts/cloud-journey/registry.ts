import { editAndSave, firstOpen, leave, reopen } from './steps';
import { failedBoot, freeTeam, missingKeys, newCommits, oddRepos, olderTemplate } from './steps-more';
import { capReached, idleThenSleep, reopenAtZero, restartMidOpen, smallTouches, twoDevices } from './steps-long';
import { editMatrix } from './steps-edits';
import { comeBackStopped } from './steps-return';
import { comeBackStopping } from './steps-stopping';
import { tryAgainAfterStop } from './steps-retry';
import { diskBeforeTheFix, firstEditIsSaved, publicStopLeavesNoRefs, removedOnPurpose, rebuildKeepsPrivate, stopWhileFetchingKeepsCopy, stoppedFetchingNoSave } from './steps-saving';
import { phoneOpen } from './steps-phone';
import { cutOffWhileEditing, lockedPastStop, phoneSheetStays, saveDelay, saveInCloud, untouchedTabSleeps } from './steps-cloud-back';
import { joinElsewhere, lostMachine } from './steps-restore';
import type { Step } from './stage';

export const REGISTRY: Record<number, Step | undefined> = {
  1: firstOpen,
  2: editAndSave,
  3: leave,
  4: reopen,
  5: newCommits,
  6: olderTemplate,
  7: twoDevices,
  8: smallTouches,
  9: idleThenSleep,
  10: failedBoot,
  11: restartMidOpen,
  12: capReached,
  13: missingKeys,
  14: oddRepos,
  15: freeTeam,
  16: phoneOpen,
  17: editMatrix,
  18: reopenAtZero,
  19: comeBackStopped,
  20: comeBackStopping,
  21: lostMachine,
  22: joinElsewhere,
  23: tryAgainAfterStop,
  24: stopWhileFetchingKeepsCopy,
  25: publicStopLeavesNoRefs,
  26: firstEditIsSaved,
  27: stoppedFetchingNoSave,
  28: diskBeforeTheFix,
  29: removedOnPurpose,
  30: rebuildKeepsPrivate,
  31: lockedPastStop,
  32: phoneSheetStays,
  33: saveInCloud,
  34: saveDelay,
  35: cutOffWhileEditing,
  36: untouchedTabSleeps
};
