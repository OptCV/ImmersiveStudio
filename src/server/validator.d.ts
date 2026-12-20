declare module "gltf-validator" {
  export function validateBytes(
    bytes: Uint8Array,
    options: { format: "glb"; maxIssues: number },
  ): Promise<{
    issues: {
      numErrors: number;
      truncated: boolean;
      messages: { severity: number; message: string; pointer?: string }[];
    };
  }>;
}
