export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// 放在所有路由最後面，任何地方 throw 的錯誤都會跑到這裡
export function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  if (err.name === "ZodError") {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "欄位格式不正確" } });
  }
  console.error(err);
  res.status(500).json({ error: { code: "SERVER_ERROR", message: "伺服器發生錯誤" } });
}