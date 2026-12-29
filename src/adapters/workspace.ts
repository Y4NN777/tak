import { randomUUID } from "node:crypto";
import { chmodSync, closeSync, constants, fstatSync, openSync, realpathSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sourcePath } from "../domain/intent.js";
import { digest } from "../application/missions.js";

const limit = 24 * 1024;

function validate(body: string) {
  if (!body.trim() || body.includes("\0") || Buffer.byteLength(body) > limit) throw Error("INVALID_SOURCE");
  return body;
}

export function source(root: string, file: string) {
  const path = join(root, sourcePath.parse(file));
  if (realpathSync(path) !== path) throw Error("INVALID_SOURCE");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || stat.uid !== process.getuid?.()) {
      throw Error("INVALID_SOURCE");
    }
    const bytes = Buffer.alloc(stat.size + 1);
    if (readSync(fd, bytes) !== stat.size) throw Error("SOURCE_CHANGED");
    const text = new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0,stat.size));
    return { text: validate(text), mode: stat.mode & 0o777, inode: stat.ino, device: stat.dev };
  } finally { closeSync(fd); }
}

export function install(root: string, file: string, before: ReturnType<typeof source>, text: string) {
  const temp = join(root, ".tak-" + randomUUID());
  writeFileSync(temp, validate(text), { flag: "wx", mode: 0o600 });
  try {
    chmodSync(temp, before.mode);
    if (digest(source(root,file)) !== digest(before)) throw Error("SOURCE_CHANGED");
    renameSync(temp,join(root,file));
  } finally { rmSync(temp,{ force:true }); }
}
