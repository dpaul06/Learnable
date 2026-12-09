// The time a widget may take to update under Chrome's 4x CPU throttling (a mid-range phone).
// 300 ms is the course's rule (docs/WRITING_A_LESSON.md, the writer brief); writers and reviewers check it on a
// developer machine when a lesson is written. GitHub's shared runners run several browsers at once on a few CPUs,
// and the same test measures up to about twice as slow there and varies from run to run (P6.10's "New samples":
// 166-173 ms locally; 177, 224, 265, 278 and 310 ms on five CI runs of the same code), so a 300 ms check there
// fails at random. On CI the budget is doubled: it still fails a widget that becomes much slower.
export const PHONE_MS = process.env.CI ? 600 : 300;
