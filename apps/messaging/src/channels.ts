export function roomChannel(roomId: string) {
  return `room:${roomId}`;
}

export function userChannel(userId: string) {
  return `user:${userId}`;
}
