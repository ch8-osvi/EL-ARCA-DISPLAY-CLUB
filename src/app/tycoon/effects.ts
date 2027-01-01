// Short synthesized cues. A single gain bus is silenced on pause and page hide.
const cues = [
  [370, 620],
  [420, 530, 720],
  [1310, 1760],
  [660, 880, 1110, 1320],
  [440, 350],
  [300, 600, 900],
  [392, 494, 587],
  [185, 265, 340],
  [240, 180],
  [910, 490, 950],
  [180, 280, 460, 720, 350],
  [870, 1320],
  [330, 185, 630],
  [440, 720, 880],
  [600, 1160, 770, 1270],
  [225, 315],
  [524, 790, 1048],
  [172, 345, 519],
];
export class Effects {
  context?: AudioContext;
  active?: GainNode;
  unlock() {
    try {
      this.context ??= new AudioContext();
      if (this.context.state === "suspended")
        void this.context.resume().catch(() => {});
    } catch {}
  }
  stop() {
    if (this.active) {
      this.active.disconnect();
      this.active = undefined;
    }
  }
  close() {
    this.stop();
    void this.context?.close();
    this.context = undefined;
  }
  play(id: number, volume: number) {
    const a = this.context;
    if (!a || a.state !== "running" || !volume || document.hidden) return;
    this.stop();
    const bus = a.createGain();
    bus.gain.value = (volume / 100) * 0.12;
    bus.connect(a.destination);
    this.active = bus;
    const notes = cues[id];
    notes.forEach((hz, k) => {
      const t = a.currentTime + k * 0.055,
        osc = a.createOscillator(),
        env = a.createGain();
      osc.type = id === 10 || id === 7 ? "triangle" : "sine";
      osc.frequency.value = hz;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(1, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
      osc.connect(env).connect(bus);
      osc.start(t);
      osc.stop(t + 0.054);
    });
  }
}
