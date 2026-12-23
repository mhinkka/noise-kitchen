// Work done in a worker, so that the page goes on running meanwhile, or in the page itself where no worker can run. Used for stretching recordings
// (fittedTakes.ts) and for analysing sound (soundAnalysis.ts).

/** What goes to a worker and what comes back, with the number of the job. */
interface Asked<J> { id: number; job: J }
interface Answered<R> { id: number; result: R }

/** Gives jobs to a worker, one after another (Proxy). start: starts the worker, at the first job; here: does a job in the page. */
export class WorkerRunner<J, R> {
  private worker?: Worker | null;
  private next = 1;
  private readonly jobs = new Map<number, { job: J; done(r: R): void; failed(e: unknown): void }>();

  constructor(private readonly start: () => Worker, private readonly here: (job: J) => R) {}

  run(job: J): Promise<R> {
    return new Promise((done, failed) => {
      const id = this.next++;
      this.jobs.set(id, { job, done, failed });
      if (this.worker === undefined) this.begin();
      if (this.worker) this.worker.postMessage({ id, job } satisfies Asked<J>); else this.runHere();
    });
  }

  private begin() {
    try {
      this.worker = typeof Worker === 'undefined' ? null : this.start();
    } catch { this.worker = null; }
    if (!this.worker) return;
    this.worker.onmessage = (e: MessageEvent<Answered<R>>) => { this.jobs.get(e.data.id)?.done(e.data.result); this.jobs.delete(e.data.id); };
    // Refused by the page's policy, or broken: what waits is done here
    this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.runHere(); };
  }

  private runHere() {
    for (const [id, { job, done, failed }] of [...this.jobs]) {
      this.jobs.delete(id);
      try { done(this.here(job)); } catch (e) { failed(e); }
    }
  }
}

/** The worker's side: does each job it is given. handOver: what of a result is moved to the page instead of copied. */
export function serveJobs<J, R>(work: (job: J) => R, handOver: (r: R) => Transferable[]) {
  const scope = self as unknown as { onmessage: (e: MessageEvent<Asked<J>>) => void; postMessage(m: Answered<R>, transfer: Transferable[]): void };
  scope.onmessage = ({ data: { id, job } }) => {
    const result = work(job);
    scope.postMessage({ id, result }, handOver(result));
  };
}
