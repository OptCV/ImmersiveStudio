declare module "pngjs" {
  type Bitmap = { width: number; height: number; data: Buffer };
  export const PNG: {
    sync: {
      read(input: Buffer): Bitmap;
      write(image: Bitmap): Buffer<ArrayBuffer>;
    };
  };
}
