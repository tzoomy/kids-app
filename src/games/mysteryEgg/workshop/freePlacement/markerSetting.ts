// Free placement: the parent switch "always show markers", as the scene reads it. No Phaser.
// Spec: docs/specs/workshop-free-placement.md (AC-09).
import { isAlwaysShowMarkers } from '../../../../core/storage/schema';

/** True only when the parent turned the switch on; a missing or malformed value reads as off. */
export const alwaysShowMarkers = isAlwaysShowMarkers;
