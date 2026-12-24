export class HttpError extends Error {
  constructor(status, message, code) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.expose = status < 500
  }
}

export class ValidationError extends HttpError {
  constructor(message, code = 'VALIDATION_ERROR') {
    super(400, message, code)
    this.name = 'ValidationError'
    this.expose = true
  }
}
