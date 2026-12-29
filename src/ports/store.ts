export interface Boundary {
  owner: string;
  project: string;
}

export interface Receipt {
  id: string;
  head: number;
  digest?: string;
  source?: string;
}

export interface Store {
  load(scope: Boundary, id: string): unknown;
  save(scope: Boundary, id: string, state: object): void;
  write(scope: Boundary, request: string, input: unknown, operation: () => Receipt): Receipt;
}
