//Streamlining usage of the wabt library for parsing WAT into WASM binaries.
import wabtFactory from 'wabt';

let wabtInstance;

//I think new browsers have this native but this was fun and is safe.
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    //chunk to avoid the dreaded stack size exceeded
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

// compiles array of wat files in name:, content: form.
export async function compileWatFiles(files) {
  wabtInstance ??= wabtFactory();
  const wabt = await wabtInstance;
  return files.map((file) => {
    let module;
    try {
      module = wabt.parseWat(file.name, file.content);
      module.resolveNames();
      module.validate();
      const { buffer } = module.toBinary({
        canonicalize_lebs: true,
        write_debug_names: true,
      });
      return { name: file.name, base64: toBase64(buffer) };
    } catch (error) {
      throw new Error(
        `${file.name}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    } finally {
      module?.destroy();
    }
  });
}
