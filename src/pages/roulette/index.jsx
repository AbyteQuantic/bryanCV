import { useEffect, useState } from 'react';
import CreateRoom from '@components/roulette/CreateRoom';
import Shell from '@components/roulette/Shell';

export default function RoulettePage() {
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(null), 3500);
    return () => clearTimeout(timer);
  }, [error]);

  return (
    <Shell
      title="La ruleta del karaoke"
      description="Crea una sala, invita a tus amigos y deja que la ruleta decida quién canta."
      toast={error}
    >
      <CreateRoom onError={setError} />
    </Shell>
  );
}
