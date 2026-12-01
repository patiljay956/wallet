export class ApiResponse<T> {
  readonly success = true;

  constructor(
    public readonly data: T,
    public readonly message?: string,
  ) {}
}
