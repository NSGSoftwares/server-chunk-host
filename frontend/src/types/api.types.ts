export interface ApiResponse<T> {
  data:    T;
  message: string;
  status:  "success" | "error";
}

export interface PaginatedResponse<T> {
  results:      T[];
  count:        number;
  next:         string | null;
  previous:     string | null;
  total_pages:  number;
  current_page: number;
}

export interface ApiError {
  message: string;
  code:    string;
  details?: Record<string, string[]>;
}