import { afterEach, beforeEach } from 'vitest';
import { setTimeEconomyOverride } from '@/config/features';

// Existing time-economy unit tests run with the build flag forced on.
// A test that needs it off calls `setTimeEconomyOverride(false)` in its own beforeEach.
beforeEach(() => setTimeEconomyOverride(true));
afterEach(() => setTimeEconomyOverride(null));
