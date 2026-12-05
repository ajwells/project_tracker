// Pins "today" for the browser tests (BUG-008), so tests with fixed dates read the same
// whatever day they run. The app takes today from the clock in two places, the server and
// the page, so the helpers pin both: the server loads this file with --import and reads
// TEST_TODAY, and each page gets pinToday before the app starts. Nothing in the app changes.

// The day every test sees unless it asks for another: the last day the whole suite passed
// before the clock was pinned.
export const DEFAULT_TODAY = '2026-12-03';

// Moves the clock to `today`, keeping the time of day running. Only "now" moves: a date
// built from a value, like new Date('2026-11-30'), is untouched. Self-contained, since
// puppeteer sends its source to the page.
export function pinToday(today) {
  const RealDate = Date;
  const [y, m, d] = today.split('-').map(Number);
  const now = new RealDate();
  const offset = new RealDate(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds()).getTime() - now.getTime();
  class PinnedDate extends RealDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(RealDate.now() + offset);
    }

    static now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = PinnedDate;
}

if (globalThis.process?.env?.TEST_TODAY) pinToday(globalThis.process.env.TEST_TODAY);
