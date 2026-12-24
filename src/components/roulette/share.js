export const whatsappUrl = (room, link) =>
  `https://wa.me/?text=${encodeURIComponent(
    `🎤 ${room.name}\nInscríbete en la ruleta del karaoke y escoge tus 3 canciones:\n${link}`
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
