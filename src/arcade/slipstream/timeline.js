// Geometry arrives once per obstacle. The flight clock runs at 120 Hz, with a pose every four ticks.
export function timeline() {
  const refs = new Map();
  const course = {
    items: [],
    upcoming() {
      return this.items.find((i) => i.kind === 'row' && !i.done);
    },
  };
  let older,
    latest,
    arrived,
    lastFrame,
    particles = [],
    blasts = [];
  const trail = [];
  return {
    push(frame, now) {
      for (const [id, patch] of frame.changes ?? []) {
        if (!refs.has(id)) refs.set(id, {});
        const item = Object.assign(refs.get(id), patch);
        if (patch.shattered) item.land.broken = true;
      }
      if (frame.order) {
        course.origin = frame.origin;
        course.items = frame.order.map((id) => refs.get(id));
        for (const item of course.items)
          if (item.ref) item.row = refs.get(item.ref);
        for (const id of refs.keys())
          if (!frame.order.includes(id)) refs.delete(id);
      }
      if (frame.burst) particles.push(...frame.burst);
      if (frame.blasts) blasts = frame.blasts;
      older = latest ?? frame.pose;
      latest = frame.pose;
      latest.mode = frame.mode;
      latest.ship = frame.ship;
      arrived = now;
    },
    sample(now) {
      if (!latest) return null;
      const dt = Math.min(0.06, (now - (lastFrame ?? now)) / 1000);
      lastFrame = now;
      const t = Math.min(1, Math.max(0, (now - arrived) * 0.03));
      const pose = { ...latest, course, trail, blasts };
      for (const field of [
        'x',
        'y',
        'viewX',
        'viewY',
        'distance',
        'clock',
        'bank',
        'pitch',
        'speed',
        'deadTime',
      ]) {
        pose[field] = older[field] + (latest[field] - older[field]) * t;
      }
      if (!trail.length || pose.distance > trail[0].d)
        trail.unshift({ x: pose.x, y: pose.y, d: pose.distance });
      while (trail.length > 1 && pose.distance - trail.at(-1).d > 4.38)
        trail.pop();
      for (const p of particles) {
        p.life -= dt;
        p.x += p.dx * dt;
        p.y += p.dy * dt;
        p.dy += 225 * dt;
      }
      for (const b of blasts) b.age += dt;
      particles = particles.filter((p) => p.life > 0);
      return { ...pose, particles };
    },
  };
}
