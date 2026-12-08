// Ends the current task so the browser can handle input and paint in between: long work split this way does not
// count as one long blocking task (Lighthouse TBT). scheduler.yield() resumes ahead of other queued tasks; elsewhere a timer.
export const yieldToMain = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve)));
