// Makes a picture small enough to attach, by drawing it again on a canvas: Claude sees no more of a larger one, and it would only cost more.
// Drawing it again also leaves out what the file tells beside the picture, such as where it was taken. See decision 75.
import { pictureSize, type BinaryContent, type PictureType } from '../../core/ai/attachments';
import { bytesToBase64 } from '../../core/base64';

/** Makes a picture of a file, or throws where the browser cannot read it. */
export type PictureMaker = (f: Blob) => Promise<BinaryContent & { kind: 'picture' }>;

/** How much of the picture's quality is kept: enough to read notes and small text. */
const QUALITY = 0.9;

/** The canvas as a file of a type, or null where the browser cannot write that type (it then writes another). */
const written = async (c: HTMLCanvasElement, type: PictureType) => {
  const blob = await new Promise<Blob | null>(res => c.toBlob(res, type, QUALITY));
  return blob?.type === type ? { type, blob } : null;
};

/** Draws a picture at the size that is sent, turned as its camera says. Of a moving one it takes the first frame. */
export const smallerPicture: PictureMaker = async f => {
  const bitmap = await createImageBitmap(f);
  try {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    if (!g) throw new Error('No canvas');
    const { width, height } = pictureSize(bitmap.width, bitmap.height);
    canvas.width = width;
    canvas.height = height;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, width, height);
    let made = await written(canvas, 'image/webp');
    if (!made) {
      // JPEG has no transparency: what shows through would turn black
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, width, height);
      made = await written(canvas, 'image/jpeg');
    }
    if (!made) throw new Error('The picture could not be written');
    return { kind: 'picture', type: made.type, data: bytesToBase64(new Uint8Array(await made.blob.arrayBuffer())) };
  } finally { bitmap.close(); }
};
