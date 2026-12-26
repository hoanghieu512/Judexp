const lastJobs = new WeakMap<object, Promise<unknown>>();

export function inTurn<T>(owner: object, job: () => Promise<T>): Promise<T> {
  const run = (lastJobs.get(owner) ?? Promise.resolve()).then(job);
  lastJobs.set(
    owner,
    run.catch(() => undefined),
  );
  return run;
}
