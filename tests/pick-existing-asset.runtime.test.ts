import assert from "node:assert/strict";
import {
  applyPickedAsset,
  fileNameFromUrl,
  toPickFileType,
} from "../src/lib/utils/pickExistingAsset";

// fileNameFromUrl
assert.equal(
  fileNameFromUrl("https://cdn.example.com/a/b/movie.mp4?v=1#t=3"),
  "movie.mp4",
);
assert.equal(
  fileNameFromUrl("https://cdn.example.com/a/%E5%86%99%E7%9C%9F.jpg"),
  "写真.jpg",
);
assert.equal(fileNameFromUrl("https://cdn.example.com/dir/"), "dir");
assert.equal(fileNameFromUrl("/x/bad%E0%A4.png"), "bad%E0%A4.png");
assert.equal(fileNameFromUrl(""), "");

// toPickFileType
assert.equal(toPickFileType("video"), "video");
assert.equal(toPickFileType("document"), "file");
assert.equal(toPickFileType("file"), "file");

const makeHandlers = () => {
  const calls: Record<string, unknown[]> = {
    setCurrentValue: [],
    setSelectedFileName: [],
    onChange: [],
    onUploadComplete: [],
  };
  return {
    calls,
    handlers: {
      setCurrentValue: (v: string) => calls.setCurrentValue.push(v),
      setSelectedFileName: (v: string) => calls.setSelectedFileName.push(v),
      onChange: (v: string) => calls.onChange.push(v),
      onUploadComplete: (v: unknown) => calls.onUploadComplete.push(v),
    },
  };
};

// null (picker closed) -> nothing changes
{
  const { calls, handlers } = makeHandlers();
  assert.equal(applyPickedAsset(null, handlers), false);
  assert.equal(applyPickedAsset({ url: "" }, handlers), false);
  for (const list of Object.values(calls)) assert.equal(list.length, 0);
}

// picked without fileName -> derived from URL, mimeType left undefined
{
  const { calls, handlers } = makeHandlers();
  const url = "https://cdn.example.com/u/clip%20one.mp4?sig=abc";
  assert.equal(applyPickedAsset({ url }, handlers), true);
  assert.deepEqual(calls.setCurrentValue, [url]);
  assert.deepEqual(calls.onChange, [url]);
  assert.deepEqual(calls.setSelectedFileName, ["clip one.mp4"]);
  assert.deepEqual(calls.onUploadComplete, [
    { fileName: "clip one.mp4", fileUrl: url, mimeType: undefined },
  ]);
}

// picked with fileName and mimeType -> passed through
{
  const { calls, handlers } = makeHandlers();
  const url = "https://cdn.example.com/u/abc123.png";
  applyPickedAsset(
    { url, fileName: "family.png", mimeType: "image/png" },
    handlers,
  );
  assert.deepEqual(calls.onUploadComplete, [
    { fileName: "family.png", fileUrl: url, mimeType: "image/png" },
  ]);
}

// array items: no onUploadComplete handler is fine
{
  const changes: string[] = [];
  assert.equal(
    applyPickedAsset(
      { url: "https://cdn.example.com/a.mp3" },
      { onChange: (v) => changes.push(v) },
    ),
    true,
  );
  assert.deepEqual(changes, ["https://cdn.example.com/a.mp3"]);
}

console.log("pick existing asset runtime tests passed");
