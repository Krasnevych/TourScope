export interface ApiResponse<T> {
  data: T
  meta: {
    total: number
    page: number
    limit: number
  }
}

export interface ErrorResponse {
  message: string
  statusCode: number
  error: string
}
