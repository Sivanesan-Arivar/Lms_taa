/**
 * Leaving this portal for another address (the login page of the welcome website).
 * An object, so tests can watch the call instead of navigating away.
 */
export const leave = {
  to(url: string): void {
    window.location.replace(url);
  },
};
