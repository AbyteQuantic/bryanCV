import Room from '@components/roulette/Room';
import Shell from '@components/roulette/Shell';
import { useRoom } from '@components/roulette/useRoom';

export default function RoomPage({ code }) {
  const { toast, ...room } = useRoom(code);
  return (
    <Shell
      title="Te invitaron a un karaoke"
      description="Escoge tus 3 canciones y deja que la ruleta decida cuándo te toca."
      toast={toast}
    >
      <Room {...room} />
    </Shell>
  );
}

export async function getServerSideProps({ params }) {
  const { isRoomCode } = await import('@library/roulette/store');
  const code = String(params.code).toUpperCase();
  return isRoomCode(code) ? { props: { code } } : { notFound: true };
}
