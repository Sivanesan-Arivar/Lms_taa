import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The whole suite runs in parallel; on a busy machine a first render can take over the default
// second, so findBy and waitFor wait up to five seconds before failing.
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
});
