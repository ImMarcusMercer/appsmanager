import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
async function check(directory: string): Promise<number> {
  let count = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      count += await check(file);
      continue;
    }
    if (!entry.name.endsWith(".nft.json")) continue;
    count++;
    const trace = JSON.parse(await readFile(file, "utf8"));
    for (const dependency of trace.files) {
      const relative = path.relative(
        process.cwd(),
        path.resolve(directory, dependency),
      );
      if (
        /^(?:\.data(?:[/\\]|$)|\.env[^/\\]*(?:[/\\]|$)|\.vercel(?:[/\\]|$))/.test(
          relative,
        )
      )
        throw new Error(
          "Private local files were included in a deployment trace. Deployment blocked.",
        );
    }
  }
  return count;
}
check(".next")
  .then((count) => {
    if (!count)
      throw new Error(
        "No build traces found; build Next.js before checking packaging.",
      );
    console.log(
      `PASS: ${count} deployment traces exclude local data, environment files and Vercel credentials.`,
    );
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
