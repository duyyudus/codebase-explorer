export const send = (id: string) => fetch(`/rooms/${id}/messages`, { method: "POST" });
