declare module "@foundryvtt/foundryvtt-cli" {
  export function compilePack(
    source: string,
    destination: string,
    options?: { recursive?: boolean; log?: boolean },
  ): Promise<void>;
  export function extractPack(
    source: string,
    destination: string,
    options?: { clean?: boolean; omitVolatile?: boolean; log?: boolean },
  ): Promise<void>;
}
