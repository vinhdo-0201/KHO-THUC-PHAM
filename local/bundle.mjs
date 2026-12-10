import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
const root = fileURLToPath(new URL('../', import.meta.url));
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(b) {
  let crc = 0xffffffff;
  for (const byte of b) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
async function list(dir) {
  const out = [];
  for (const e of await readdir(path.join(root, dir), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...(await list(dir + '/' + e.name)));
    else if (e.isFile()) out.push(dir + '/' + e.name);
  }
  return out.sort();
}
export async function sourceZip() {
  const files = [
    'public/index.html',
    'public/robots.txt',
    'public/quan-tri.html',
    ...(await list('public/food')),
    'public/mark.svg',
    ...(await list('public/ui')),
    ...(await list('core')),
    ...(await list('drizzle')),
    ...(await list('local')),
    ...(await list('test')),
    '.vscode/launch.json',
  ];
  const entries = files.map((p) => [p, p]);
  entries.push(
    ['local/portable-package.json', 'package.json'],
    ['local/HUONG_DAN.md', 'README.md'],
    ['local/portable.gitignore', '.gitignore'],
  );
  const parts = [],
    index = [];
  let offset = 0;
  for (const [src, dest] of entries) {
    const name = Buffer.from('KhoThucPham/' + dest),
      data = await readFile(path.join(root, src)),
      zip = deflateRawSync(data),
      crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x800, 6);
    h.writeUInt16LE(8, 8);
    h.writeUInt16LE(33, 12);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(zip.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x800, 8);
    c.writeUInt16LE(8, 10);
    c.writeUInt16LE(33, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(zip.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    parts.push(h, name, zip);
    index.push(c, name);
    offset += h.length + name.length + zip.length;
  }
  const central = Buffer.concat(index),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, central, end]);
}
