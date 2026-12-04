export class LampSimulation {
  constructor(timeoutSeconds) {
    this.timeoutSeconds = timeoutSeconds;
    this.reset();
  }

  reset() {
    this.dark = true;
    this.now = 0;
    this.lastMotion = null;
  }

  get remaining() {
    return this.lastMotion === null ? 0 : this.lastMotion + this.timeoutSeconds - this.now;
  }

  get on() { return this.remaining > 0; }

  setDark(dark) { this.dark = dark; }

  setTimeout(seconds) {
    this.timeoutSeconds = seconds;
    if (!this.on) this.lastMotion = null;
  }

  triggerMotion() {
    if (!this.dark) return false;
    this.lastMotion = this.now;
    return true;
  }

  advance(seconds) {
    this.now += seconds;
    if (!this.on) this.lastMotion = null;
  }
}

export function runScenarios(timeoutSeconds) {
  const daylight = new LampSimulation(timeoutSeconds);
  daylight.setDark(false);
  daylight.triggerMotion();

  const timeout = new LampSimulation(timeoutSeconds);
  timeout.triggerMotion();
  const started = timeout.on;
  timeout.advance(timeoutSeconds - 1);
  const stayedOn = timeout.on;
  timeout.advance(1);

  const repeated = new LampSimulation(timeoutSeconds);
  repeated.triggerMotion();
  repeated.advance(1);
  repeated.triggerMotion();
  repeated.advance(timeoutSeconds - 1);
  const heldPastOriginalDeadline = repeated.on;
  repeated.advance(1);

  return [
    { label: 'Daylight motion leaves the lamp off', pass: !daylight.on },
    { label: `Dark motion turns on and times out at ${timeoutSeconds} s`, pass: started && stayedOn && !timeout.on },
    { label: 'Repeated motion restarts the timer', pass: heldPastOriginalDeadline && !repeated.on },
  ];
}
