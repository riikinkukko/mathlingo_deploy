import { createHash } from "node:crypto";

// Content pins are stable across whitespace changes on the server. For uploads
// also require the exact byte stream from the approved private package.
type Release = { plots: number; content: string; upload?: string };
const releases = new Map<number, Release>([
  [5, {
    plots: 9,
    content: "d89013f7f97d5ebc8c9bf22b846ec8bb12a55d9cbab38923b71c2b18f0368742",
  }],
  [10, {
    plots: 18,
    content: "cb4572dc3ec9278bdb67891c2d8d0d08bcc65fc4a072986d3e304e878f33b147",
    upload: "5cbe5b9fa8690f5e7aa2403ddb5a92bd58124ff47a7c6423e3c43420a0ec99b5",
  }],
  [15, {
    plots: 28,
    content: "378489928f68b76335330b4f12572c7c3af4bfb2ee24445fe8b5c8b8e686e0a2",
    upload: "f883d47c7627e910dc9b300fe0d6dc30b16f229eb9bd13ed636ab848e871250a",
  }],
  [20, {
    plots: 38,
    content: "7b6d2c018e5eeb0528cb2b9f34c61d824bbc8a7a78e2b4f5a7aa525c2c142d41",
    upload: "a83afe9922df35d8d58e04f211e30d18e6ded8eeac82660797d282def1e97685",
  }],
]);

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

export function approvedCatalog(bytes: Buffer, upload = false) {
  const data = JSON.parse(bytes.toString("utf8"));
  const count: number = data?.variants?.length;
  const release = releases.get(count);
  if (!release || sha256(JSON.stringify(data)) !== release.content) {
    throw Error("Содержимое каталога отличается от проверенной редакции");
  }
  if (upload && sha256(bytes) !== release.upload) {
    throw Error("Контрольная сумма SHA-256 нового файла не совпала");
  }
  return { data, count, plots: release.plots };
}
