import { io } from "socket.io-client";
import { getToken } from "./api";

// auth 寫成函式：每次連線都重新讀最新的 token
export const socket = io({ auth: (cb) => cb({ token: getToken() }) });

export function reconnectSocket() {
  socket.disconnect().connect();
}