export const whatsappUrl = (room, link) =>
  `https://wa.me/?text=${encodeURIComponent(
    `🎤 ${room.name}\nInscríbete en la ruleta del karaoke y escoge tus 3 canciones:\n${link}\nLa palabra para entrar la damos en la reunión.`
  )}`;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const karaokeUrl = (song) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song.title} ${song.artist} karaoke`)}`;
