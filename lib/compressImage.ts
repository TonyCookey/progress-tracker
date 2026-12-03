import imageCompression from "browser-image-compression";

export async function compressImage(file: File): Promise<File> {
  //Compress the image to a max of 800KB and max dimensions of 800px, while maintaining quality of 80%
  const options = {
    maxSizeMB: 0.7,
    maxWidthOrHeight: 800,
    fileType: "image/jpeg",
    initialQuality: 0.8,
    // The worker loads its script from a third-party CDN; not worth depending on for 800px.
    useWebWorker: false,
  };

  const compressedFile = await imageCompression(file, options);
  return compressedFile;
}
