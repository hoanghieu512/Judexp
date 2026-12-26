export type InTurn = <T>(task: () => Promise<T>) => Promise<T>;

export function createWriteQueue(): InTurn {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const turn = last.then(task);
    last = turn.catch(() => {});
    return turn;
  };
}
