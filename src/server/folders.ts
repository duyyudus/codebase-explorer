import { opendir, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, parse } from "node:path";

export async function directory(value: unknown) {
	if (
		typeof value !== "string" ||
		!isAbsolute(value) ||
		(process.platform === "win32" && !/^[a-z]:[\\/]/i.test(value))
	)
		throw Error("Enter an absolute local folder path.");
	const root = await realpath(value);
	if (!(await stat(root)).isDirectory()) throw Error("Expected a folder.");
	return root;
}

export async function folders(value: unknown) {
	const path = await directory(value);
	const children = [];
	for await (const entry of await opendir(path)) {
		if (entry.isDirectory() && !entry.isSymbolicLink() && entry.name !== ".git")
			children.push({ name: entry.name, path: join(path, entry.name) });
	}
	children.sort((a, b) => a.name.localeCompare(b.name));
	return {
		path,
		parent: path === parse(path).root ? null : dirname(path),
		children,
	};
}
