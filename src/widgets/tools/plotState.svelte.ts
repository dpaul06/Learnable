// State shared by every PlotRunner on the page: Matplotlib is downloaded once, so after the first run the
// "about 19 MB" note disappears from all of them. Runs are queued one at a time because Matplotlib keeps its
// figures in global state.
export const plotState = $state({ loaded: false });

let queue: Promise<unknown> = Promise.resolve();
export function enqueue(job: () => Promise<void>) {
  queue = queue.then(job, job);
}
