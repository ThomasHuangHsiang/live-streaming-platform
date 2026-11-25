import { io } from "socket.io-client";
import { getToken } from "./api";

// auth is a function so every (re)connection sends the current token.
export const socket = io({ auth: (cb) => cb({ token: getToken() }) });

export function reconnectSocket() {
  socket.disconnect().connect();
}
