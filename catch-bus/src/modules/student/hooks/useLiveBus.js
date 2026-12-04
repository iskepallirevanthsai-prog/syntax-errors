import { useEffect, useState } from 'react';
import { subscribeLiveBus } from '../services/studentService';
import { getStudentGpsFreshness } from '../utils/calculateDistance';

export function useLiveBus(busId) {
  const [liveBus, setLiveBus] = useState(null);
  const [loading, setLoading] = useState(Boolean(busId));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!busId) {
      setLiveBus(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = subscribeLiveBus(
      busId,
      (data) => {
        setLiveBus(data);
        setLoading(false);
      },
      (err) => {
        console.error('[useLiveBus Error]', err);
        setLoading(false);
      }
    );

    return () => {
      unsub();
    };
  }, [busId]);

  // Re-evaluate freshness every 2s so LIVE -> STALE -> OFFLINE transitions automatically
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  const freshness = getStudentGpsFreshness(liveBus?.lastUpdated, now);

  return {
    liveBus,
    freshness,
    loading,
    now,
  };
}

