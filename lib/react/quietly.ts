/**
 * Runs a client action from an event handler. A rejection means the bridge is missing or main
 * refused the call; the state main publishes says what happened, so there is nothing to show.
 */
const quietly = (work: Promise<unknown>): void => {
  work.catch(() => undefined);
};

export default quietly;
