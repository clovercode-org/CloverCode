import { useState, useEffect } from 'react';

const badges = {
  firstGem: 'First gem',
  tenGates: 'Ten gates',
  kilometre: 'Kilometre club',
};

export default function Hangar({
  game,
  userId,
  revision,
  idle,
  purchasing,
  setPurchasing,
}) {
  const [pilot, setPilot] = useState(null);
  const [choice, setChoice] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    game
      .getPilot({ userId, signal })
      .then((data) => {
        if (signal.aborted) return;
        setPilot(data);
        setChoice(data.ship);
        setError('');
      })
      .catch(() => {
        if (!signal.aborted) setError('Could not load your hangar.');
      });
    return () => controller.abort();
  }, [game, userId, revision]);

  async function equip() {
    setPurchasing(true);
    try {
      setPilot(await game.equip({ userId, ship: choice }));
      setError('');
    } catch {
      setError('Could not equip this ship. Refresh to check your balance.');
    } finally {
      setPurchasing(false);
    }
  }

  if (!idle) return null;
  const owned = pilot?.owned.includes(choice);
  const price = pilot?.ships[choice]?.price;
  const equipped = pilot?.ship === choice;
  const trophies = Object.keys(badges).filter(
    (key) => pilot?.achievements[key],
  );
  return (
    <section className="arcade-card" aria-label="Hangar">
      <div className="arcade-card-title">
        <h2>Hangar</h2>
        {pilot && (
          <span>
            {pilot.flights} flights · {pilot.wallet} gems
          </span>
        )}
      </div>
      {pilot && (
        <div className="flight-hangar">
          <select
            aria-label="Ship"
            disabled={purchasing}
            value={choice}
            onChange={(e) => setChoice(Number(e.target.value))}
          >
            {pilot.ships.map(({ name, price }, i) => (
              <option key={name} value={i}>
                {name} · {pilot.owned.includes(i) ? 'Owned' : price + ' gems'}
              </option>
            ))}
          </select>
          <button
            className="arcade-play"
            disabled={
              purchasing || equipped || (!owned && pilot.wallet < price)
            }
            onClick={equip}
          >
            {purchasing
              ? 'Saving…'
              : equipped
                ? 'Equipped'
                : owned
                  ? 'Equip'
                  : 'Buy for ' + price + ' gems'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="arcade-note">
          {error}
        </p>
      )}
      {trophies.length > 0 && (
        <p className="arcade-note">
          {trophies.map((key) => badges[key]).join(' · ')}
        </p>
      )}
    </section>
  );
}
