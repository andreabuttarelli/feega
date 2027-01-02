import { countOf } from '../swipes/count';

export const REMIND_SECONDS = 1800;
const AT_ONCE = 0;

export enum ArrivalNotice {
  Local = 'local',
  Push = 'push'
}

export type NoticePort = {
  badge: (count: number) => void;
  show: (text: string, seconds: number) => void;
  clear: () => void;
};

export class DecisionNotice {
  private count = 0;
  private away = false;
  private arrival = ArrivalNotice.Local;

  constructor(private readonly port: NoticePort) {}

  setArrival(mode: ArrivalNotice): void {
    this.arrival = mode;
  }

  counted(count: number): void {
    const rose = count > this.count;
    this.count = count;
    this.port.badge(count);

    if (this.away) {
      const immediate = rose && this.arrival === ArrivalNotice.Local;
      this.tell(immediate ? AT_ONCE : REMIND_SECONDS);
    }
  }

  leave(): void {
    this.away = true;
    this.tell(REMIND_SECONDS);
  }

  back(): void {
    this.away = false;
    this.port.clear();
  }

  private tell(seconds: number): void {
    if (this.count === 0) {
      this.port.clear();

      return;
    }

    this.port.show(`You have ${countOf(this.count)}`, seconds);
  }
}
