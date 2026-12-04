const HALF_QUARTER_TURN = Math.PI / 2;
const CHECKPOINTS_PER_LAP = 3;
const TOTAL_LAPS = 3;

function getAngle(position, track) {
  const angle = Math.atan2(position.z / track.radiusZ, position.x / track.radiusX);
  return angle < 0 ? angle + Math.PI * 2 : angle;
}

function isOnRoad(position, track) {
  const x = position.x / track.radiusX;
  const z = position.z / track.radiusZ;
  const radial = Math.sqrt(x * x + z * z);
  const margin = track.halfWidth / Math.min(track.radiusX, track.radiusZ);
  return Math.abs(radial - 1) <= margin;
}

export function createRaceProgress(track, startPosition) {
  let previousAngle = getAngle(startPosition, track);
  let unwrappedAngle = previousAngle;
  let nextGate = Math.floor(previousAngle / HALF_QUARTER_TURN + 1e-7) + 1;
  let lap = 1;
  let passedCheckpoints = 0;
  let finished = false;

  function snapshot() {
    return { lap, totalLaps: TOTAL_LAPS, passedCheckpoints, totalCheckpoints: CHECKPOINTS_PER_LAP, finished, progressAngle: unwrappedAngle };
  }

  function reset(position) {
    previousAngle = getAngle(position, track);
    unwrappedAngle = previousAngle;
    nextGate = Math.floor(previousAngle / HALF_QUARTER_TURN + 1e-7) + 1;
    lap = 1;
    passedCheckpoints = 0;
    finished = false;
    return snapshot();
  }

  function update(position, speed) {
    if (finished) return { ...snapshot(), changed: false };
    const angle = getAngle(position, track);
    let delta = angle - previousAngle;
    if (delta < -Math.PI) delta += Math.PI * 2;
    else if (delta > Math.PI) delta -= Math.PI * 2;
    previousAngle = angle;
    if (speed < 0.2 || delta <= 0 || !isOnRoad(position, track)) {
      return { ...snapshot(), changed: false };
    }

    unwrappedAngle += delta;
    let changed = false;
    while (nextGate * HALF_QUARTER_TURN <= unwrappedAngle) {
      changed = true;
      const onRoad = isOnRoad(position, track);
      if (nextGate % 4 === 3) {
        if (onRoad && passedCheckpoints === CHECKPOINTS_PER_LAP) {
          if (lap >= TOTAL_LAPS) {
            finished = true;
          } else {
            lap += 1;
          }
        }
        passedCheckpoints = 0;
      } else if (onRoad) {
        passedCheckpoints += 1;
      } else {
        passedCheckpoints = 0;
      }
      nextGate += 1;
    }
    return { ...snapshot(), changed };
  }

  return { update, reset, snapshot };
}
