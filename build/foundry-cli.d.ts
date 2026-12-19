declare module "@foundryvtt/foundryvtt-cli" {
  /**
   * Compile editable documents into a Foundry compendium pack.
   *
   * @param source - Directory of editable documents.
   * @param destination - Output pack directory.
   * @param options - Whether to traverse subdirectories and log progress.
   */
  export function compilePack(
    source: string,
    destination: string,
    options?: { recursive?: boolean; log?: boolean },
  ): Promise<void>;
  /**
   * Extract a Foundry compendium into editable source files.
   *
   * @param source - Compiled pack directory.
   * @param destination - Directory for extracted documents.
   * @param options - Whether to clean the destination, omit volatile fields, and log progress.
   */
  export function extractPack(
    source: string,
    destination: string,
    options?: { clean?: boolean; omitVolatile?: boolean; log?: boolean },
  ): Promise<void>;
}
