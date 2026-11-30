import { mkdir, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import sharp from "sharp";

/** Generate browser assets from the original PNGs, mirroring the images directory. */
export async function optimizeImages(sourceDir: string, targetDir: string): Promise<void> {
  const entries = await readdir(sourceDir, { recursive: true, withFileTypes: true });
  const images = entries.filter(entry => entry.isFile() && /\.png$/i.test(entry.name));
  const pending = images.values();
  const webp = { quality: 83 };

  async function convertImages() {
    for (const file of pending) {
      const input = join(file.parentPath, file.name);
      const folder = relative(sourceDir, file.parentPath);
      const output = join(targetDir, folder, file.name.slice(0, -4));
      await mkdir(dirname(output), { recursive: true });

      const image = sharp(input);
      if (folder === "home") {
        await image.clone().resize({ height: 480, withoutEnlargement: true })
          .webp(webp).toFile(`${output}.small.webp`);
        image.resize({ height: 720, withoutEnlargement: true });
      }
      await image.webp(webp).toFile(`${output}.webp`);
    }
  }

  await Promise.all(Array.from({ length: Math.min(4, images.length) }, convertImages));
}
